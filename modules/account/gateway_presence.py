import asyncio
import hashlib
import json
import queue
import threading
import time
from collections import deque
from typing import Any, Dict, List, Set, Tuple

import aiohttp

_GATEWAY_URL = 'wss://gateway.discord.gg/?v=9&encoding=json'


def _tok_hash(token: str) -> str:
    t = (token or '').strip()
    return hashlib.sha256(t.encode('utf-8')).hexdigest()[:16] if t else 'empty'


def _extract_activity(acts: list) -> tuple[str, str, str]:
    """Trích xuất (activity_text, activity_type, activity_emoji) từ danh sách activities."""
    if not isinstance(acts, list):
        return '', '', ''
    custom_txt = ''
    custom_emoji = ''
    for a in acts:
        if not isinstance(a, dict):
            continue
        atype = a.get('type', 0)
        aname = a.get('name') or ''
        if atype == 4:
            st = (a.get('state') or '').strip()
            em = (a.get('emoji') or {}).get('name') or ''
            if st or em:
                custom_txt = st or ''
                custom_emoji = em
        elif atype == 2 or (aname and aname.lower() == 'spotify'):
            title = a.get('details') or aname
            artist = a.get('state') or ''
            txt = f"{title} - {artist}" if (title and artist and artist != title) else (title or 'Spotify')
            return txt, 'listening', ''
        elif atype == 1:
            return (a.get('details') or aname or 'Streaming'), 'streaming', ''
        elif aname:
            return aname, 'playing', ''
    if custom_txt or custom_emoji:
        return custom_txt, 'custom', custom_emoji
    return '', '', ''


class _DiscordGatewayHub:
    """Worker Gateway siêu nhẹ qua aiohttp: giữ kết nối WSS theo từng Token để đọc Presence, Typing, Voice State, Message theo thời gian thực."""

    def __init__(self):
        self._lock = threading.Lock()
        self._loop = None
        self._thread = None
        self._workers: Dict[str, str] = {}
        self._sessions: Dict[str, str] = {}
        self._presences: Dict[str, Dict[str, Dict[str, Any]]] = {}
        self._typers: Dict[str, Dict[str, Dict[str, float]]] = {}
        self._voice_states: Dict[str, Dict[str, Dict[str, Dict[str, Any]]]] = {}
        self._events: Dict[str, deque] = {}
        self._subscribers: Dict[str, Set[queue.Queue]] = {}

    def _ensure_loop(self):
        if self._thread and self._thread.is_alive() and self._loop:
            return
        ready_ev = threading.Event()

        def _runner():
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            self._loop = loop
            ready_ev.set()
            loop.run_forever()

        self._thread = threading.Thread(target=_runner, name='DipreGatewayHub', daemon=True)
        self._thread.start()
        ready_ev.wait(timeout=2.0)

    def ensure_gateway(self, token: str) -> None:
        t = (token or '').strip()
        if not t or t.startswith('fake_'):
            return
        th = _tok_hash(t)
        with self._lock:
            if th in self._workers or len(self._workers) >= 4:
                return
            self._workers[th] = t
            self._presences.setdefault(th, {})
            self._typers.setdefault(th, {})
            self._voice_states.setdefault(th, {})
            self._events.setdefault(th, deque(maxlen=60))
        self._ensure_loop()
        if self._loop and not self._loop.is_closed():
            asyncio.run_coroutine_threadsafe(self._run_token_gateway(th, t), self._loop)

    def _apply_presence(self, th: str, p: dict):
        if not isinstance(p, dict):
            return
        user_obj = p.get('user') or {}
        uid = str(user_obj.get('id') or p.get('user_id') or '')
        if not uid:
            return
        status = str(p.get('status') or 'offline').lower()
        if status not in ('online', 'idle', 'dnd', 'offline'):
            status = 'online'
        cs = p.get('client_status') or {}
        mobile = bool(cs.get('mobile')) and not bool(cs.get('desktop')) and not bool(cs.get('web'))
        act_txt, act_type, act_emoji = _extract_activity(p.get('activities') or [])
        with self._lock:
            self._presences.setdefault(th, {})[uid] = {
                'status': status,
                'mobile': mobile,
                'activity': act_txt,
                'activity_type': act_type,
                'activity_emoji': act_emoji,
            }

    async def _run_token_gateway(self, th: str, token: str):
        backoff = 2.0
        while True:
            hb_task = None
            try:
                timeout = aiohttp.ClientTimeout(total=None, sock_connect=10)
                async with aiohttp.ClientSession(timeout=timeout) as sess:
                    async with sess.ws_connect(_GATEWAY_URL, max_msg_size=16 * 1024 * 1024) as ws:
                        seq = [None]

                        async def _heartbeat(interval_sec: float):
                            try:
                                while True:
                                    await asyncio.sleep(interval_sec)
                                    await ws.send_json({'op': 1, 'd': seq[0]})
                            except asyncio.CancelledError:
                                pass
                            except Exception:
                                pass

                        async for msg in ws:
                            if msg.type != aiohttp.WSMsgType.TEXT:
                                if msg.type in (aiohttp.WSMsgType.CLOSED, aiohttp.WSMsgType.ERROR):
                                    break
                                continue
                            payload = json.loads(msg.data)
                            op = payload.get('op')
                            t_evt = payload.get('t')
                            d = payload.get('d')
                            if payload.get('s') is not None:
                                seq[0] = payload['s']

                            if op == 10 and isinstance(d, dict):
                                backoff = 2.0
                                hb_ms = int(d.get('heartbeat_interval') or 41250)
                                hb_task = asyncio.create_task(_heartbeat(max(10.0, hb_ms / 1000.0)))
                                await ws.send_json({
                                    'op': 2,
                                    'd': {
                                        'token': token,
                                        'capabilities': 16381,
                                        'properties': {
                                            'os': 'Windows',
                                            'browser': 'Chrome',
                                            'device': '',
                                        },
                                        'compress': False,
                                    }
                                })
                            elif op == 11:
                                pass
                            elif op == 0 and t_evt:
                                if t_evt == 'READY' and isinstance(d, dict):
                                    with self._lock:
                                        if d.get('session_id'):
                                            self._sessions[th] = str(d['session_id'])
                                    for p in (d.get('presences') or []):
                                        self._apply_presence(th, p)
                                    mp = d.get('merged_presences') or {}
                                    for p in (mp.get('friends') or []):
                                        self._apply_presence(th, p)
                                    for g in (d.get('guilds') or []):
                                        gid = str(g.get('id') or '')
                                        for vs in (g.get('voice_states') or []):
                                            self._update_voice_state(th, gid, vs)
                                elif t_evt == 'READY_SUPPLEMENTAL' and isinstance(d, dict):
                                    mp = d.get('merged_presences') or {}
                                    for p in (mp.get('friends') or []):
                                        self._apply_presence(th, p)
                                    for g in (d.get('guilds') or []):
                                        gid = str(g.get('id') or '')
                                        for vs in (g.get('voice_states') or []):
                                            self._update_voice_state(th, gid, vs)
                                elif t_evt == 'PRESENCE_UPDATE':
                                    self._apply_presence(th, d)
                                elif t_evt == 'TYPING_START' and isinstance(d, dict):
                                    cid = str(d.get('channel_id') or '')
                                    uid = str(d.get('user_id') or '')
                                    mem = d.get('member') or {}
                                    uobj = mem.get('user') or {}
                                    uname = mem.get('nick') or uobj.get('global_name') or uobj.get('username') or ''
                                    if cid and uid:
                                        with self._lock:
                                            ch_t = self._typers.setdefault(th, {}).setdefault(cid, {})
                                            ch_t[uid] = (uname or 'Ai đó', time.time() + 8.0)
                                        self._broadcast(th, 'typing_start', {'channel_id': cid, 'user_id': uid, 'username': uname or 'Ai đó'})
                                elif t_evt == 'VOICE_STATE_UPDATE' and isinstance(d, dict):
                                    self._update_voice_state(th, str(d.get('guild_id') or ''), d, broadcast=True)
                                elif t_evt == 'CHANNEL_CREATE' and isinstance(d, dict):
                                    self._broadcast(th, 'channel_create', d)
                                elif t_evt == 'CHANNEL_UPDATE' and isinstance(d, dict):
                                    self._broadcast(th, 'channel_update', d)
                                elif t_evt == 'CHANNEL_DELETE' and isinstance(d, dict):
                                    self._broadcast(th, 'channel_delete', d)
                                elif t_evt == 'INTERACTION_MODAL_CREATE' and isinstance(d, dict):
                                    self._broadcast(th, 'interaction_modal', d)
                                elif t_evt == 'MESSAGE_UPDATE' and isinstance(d, dict):
                                    self._broadcast(th, 'message_update', d)
                                elif t_evt == 'MESSAGE_DELETE' and isinstance(d, dict):
                                    self._broadcast(th, 'message_delete', d)
                                elif t_evt == 'MESSAGE_CREATE' and isinstance(d, dict):
                                    with self._lock:
                                        self._events.setdefault(th, deque(maxlen=60)).append({'t': t_evt, 'd': d, 'ts': time.time()})
                                    self._broadcast(th, 'message_create', d)
                                    cid = str(d.get('channel_id') or '')
                                    uid = str((d.get('author') or {}).get('id') or '')
                                    if cid and uid:
                                        with self._lock:
                                            ch_t = self._typers.get(th, {}).get(cid)
                                            if ch_t and uid in ch_t:
                                                ch_t.pop(uid, None)
            except Exception:
                pass
            finally:
                if hb_task:
                    hb_task.cancel()
            await asyncio.sleep(backoff)
            backoff = min(30.0, backoff * 1.6)

    def _broadcast(self, th: str, event_type: str, payload: Any) -> None:
        with self._lock:
            subs = list(self._subscribers.get(th) or ())
        if not subs:
            return
        evt = {'type': event_type, 'data': payload}
        for q in subs:
            try:
                q.put_nowait(evt)
            except queue.Full:
                try:
                    q.get_nowait()
                    q.put_nowait(evt)
                except Exception:
                    pass

    def _update_voice_state(self, th: str, guild_id: str, vs: dict, broadcast: bool = False):
        if not isinstance(vs, dict):
            return
        uid = str(vs.get('user_id') or '')
        cid = str(vs.get('channel_id') or '')
        if not uid:
            return
        member_info = None
        affected_cids = []
        with self._lock:
            th_vs = self._voice_states.setdefault(th, {})
            for old_cid, mmap in list(th_vs.items()):
                if uid in mmap and old_cid != cid:
                    mmap.pop(uid, None)
                    affected_cids.append(old_cid)
            if cid:
                mem = vs.get('member') or {}
                uobj = mem.get('user') or {}
                av = uobj.get('avatar') or ''
                dec = (uobj.get('avatar_decoration_data') or {}).get('asset') or ''
                pg = uobj.get('primary_guild') or {}
                pg_gid = pg.get('identity_guild_id') or ''
                pg_b = pg.get('badge') or ''
                member_info = {
                    'id': uid,
                    'guild_id': guild_id,
                    'channel_id': cid,
                    'name': mem.get('nick') or uobj.get('global_name') or uobj.get('username') or f'User {uid[-4:]}',
                    'avatar': f"https://cdn.discordapp.com/avatars/{uid}/{av}.png?size=128" if av else '',
                    'decoration': f"https://cdn.discordapp.com/avatar-decoration-presets/{dec}.png?size=96&passthrough=true" if dec else '',
                    'clan_tag': pg.get('tag') or '',
                    'clan_badge_url': f"https://cdn.discordapp.com/clan-badges/{pg_gid}/{pg_b}.png?size=16" if (pg_gid and pg_b) else '',
                    'mute': bool(vs.get('self_mute') or vs.get('mute')),
                    'deaf': bool(vs.get('self_deaf') or vs.get('deaf')),
                    'speaking': False,
                }
                th_vs.setdefault(cid, {})[uid] = member_info
                affected_cids.append(cid)
            snapshot = {c: list((th_vs.get(c) or {}).values()) for c in set(affected_cids)}
        if broadcast:
            self._broadcast(th, 'voice_state_update', {
                'guild_id': guild_id,
                'channel_id': cid or None,
                'user_id': uid,
                'member': member_info,
                'channels': snapshot,
            })

    def subscribe(self, token: str) -> Tuple[str, queue.Queue]:
        th = _tok_hash(token)
        q: queue.Queue = queue.Queue(maxsize=120)
        with self._lock:
            self._subscribers.setdefault(th, set()).add(q)
        return th, q

    def unsubscribe(self, th: str, q: queue.Queue) -> None:
        with self._lock:
            subs = self._subscribers.get(th)
            if subs and q in subs:
                subs.discard(q)

    def push_event(self, token: str, event_type: str, payload: Any) -> None:
        self._broadcast(_tok_hash(token), event_type, payload)

    def get_guild_voice_map(self, token: str) -> Dict[str, List[Dict[str, Any]]]:
        th = _tok_hash(token)
        with self._lock:
            th_vs = self._voice_states.get(th, {})
            return {cid: list(mmap.values()) for cid, mmap in th_vs.items() if mmap}

    def get_presence_map(self, token: str) -> Dict[str, Dict[str, Any]]:
        th = _tok_hash(token)
        with self._lock:
            return dict(self._presences.get(th, {}))

    def get_session_id(self, token: str) -> str:
        th = _tok_hash(token)
        with self._lock:
            return self._sessions.get(th, '')

    def get_typers(self, token: str, channel_id: str) -> List[str]:
        th = _tok_hash(token)
        cid = str(channel_id or '')
        now = time.time()
        out = []
        with self._lock:
            ch_t = self._typers.get(th, {}).get(cid)
            if not ch_t:
                return out
            expired = []
            for uid, pair in ch_t.items():
                uname, exp = pair
                if exp > now:
                    out.append(uname)
                else:
                    expired.append(uid)
            for uid in expired:
                ch_t.pop(uid, None)
        return out

    def get_voice_states(self, token: str, channel_id: str) -> List[Dict[str, Any]]:
        th = _tok_hash(token)
        cid = str(channel_id or '')
        with self._lock:
            return list((self._voice_states.get(th, {}).get(cid) or {}).values())


_HUB = _DiscordGatewayHub()


def ensure_gateway(token: str) -> None:
    _HUB.ensure_gateway(token)


def get_presence_map(token: str) -> Dict[str, Dict[str, Any]]:
    return _HUB.get_presence_map(token)


def get_session_id(token: str) -> str:
    return _HUB.get_session_id(token)


def get_typers(token: str, channel_id: str) -> List[str]:
    return _HUB.get_typers(token, channel_id)


def get_voice_states(token: str, channel_id: str) -> List[Dict[str, Any]]:
    return _HUB.get_voice_states(token, channel_id)


def get_guild_voice_map(token: str) -> Dict[str, List[Dict[str, Any]]]:
    return _HUB.get_guild_voice_map(token)


def subscribe(token: str) -> Tuple[str, queue.Queue]:
    return _HUB.subscribe(token)


def unsubscribe(th: str, q: queue.Queue) -> None:
    _HUB.unsubscribe(th, q)


def push_event(token: str, event_type: str, payload: Any) -> None:
    _HUB.push_event(token, event_type, payload)
