import asyncio
import hashlib
import json
import queue
import threading
import time
from collections import deque
from typing import Any, Dict, List, Optional, Set, Tuple

import aiohttp

_GATEWAY_URL = 'wss://gateway.discord.gg/?v=9&encoding=json'


def _tok_hash(token: str) -> str:
    t = (token or '').strip()
    return hashlib.sha256(t.encode('utf-8')).hexdigest()[:16] if t else 'empty'


def _extract_activity(acts: list) -> Tuple[str, str, str]:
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


def _resolve_activity_asset(img_key: str, app_id: str) -> str:
    """Chuyển đổi asset key Discord activity (spotify:/mp:external:/asset_id) thành HTTPS URL."""
    key = str(img_key or '').strip()
    if not key:
        return ''
    if key.startswith('spotify:'):
        return f"https://i.scdn.co/image/{key.split(':', 1)[1]}"
    if key.startswith('mp:external/'):
        return f"https://media.discordapp.net/external/{key[len('mp:external/'):]}"
    if key.startswith('http://') or key.startswith('https://'):
        return key
    if app_id:
        return f"https://cdn.discordapp.com/app-assets/{app_id}/{key}.png"
    return ''


def _extract_rich_activity(acts: list) -> Dict[str, Any]:
    """Trích xuất metadata chi tiết cho Active Now (app_name, details, state, images, started_at, party)."""
    empty = {
        'app_name': '',
        'details': '',
        'state': '',
        'large_image': '',
        'small_image': '',
        'started_at': 0,
        'app_id': '',
        'party_size': [],
    }
    if not isinstance(acts, list):
        return empty
    for a in acts:
        if not isinstance(a, dict):
            continue
        atype = a.get('type', 0)
        if atype == 4:
            continue
        aname = str(a.get('name') or '')
        details = str(a.get('details') or '')
        state_txt = str(a.get('state') or '')
        assets = a.get('assets') or {}
        app_id = str(a.get('application_id') or '')
        lg_url = _resolve_activity_asset(assets.get('large_image') or '', app_id)
        sm_url = _resolve_activity_asset(assets.get('small_image') or '', app_id)
        ts_obj = a.get('timestamps') or {}
        try:
            started_at = int(ts_obj.get('start') or 0)
        except Exception:
            started_at = 0
        party_obj = a.get('party') or {}
        raw_ps = party_obj.get('size') if isinstance(party_obj.get('size'), list) else []
        party_size = [int(x) for x in raw_ps[:2] if isinstance(x, (int, float))]
        if aname or details or state_txt:
            return {
                'app_name': aname,
                'details': details,
                'state': state_txt,
                'large_image': lg_url,
                'small_image': sm_url,
                'started_at': started_at,
                'app_id': app_id,
                'party_size': party_size,
            }
    return empty


class _DiscordGatewayHub:
    """Worker Gateway chuẩn Discord Web: giữ WS theo Token để chạy Opcode 14 Member List, Opcode 4 Voice, Presence, Ephemeral & Modal."""

    def __init__(self):
        self._lock = threading.RLock()
        self._loop = None
        self._thread = None
        self._workers: Dict[str, str] = {}
        self._ws: Dict[str, Any] = {}
        self._sessions: Dict[str, str] = {}
        self._self_user_ids: Dict[str, str] = {}
        self._ready_events: Dict[str, threading.Event] = {}
        self._presences: Dict[str, Dict[str, Dict[str, Any]]] = {}
        self._typers: Dict[str, Dict[str, Dict[str, Tuple[str, float]]]] = {}
        self._voice_states: Dict[str, Dict[str, Dict[str, Dict[str, Any]]]] = {}
        self._guild_roles: Dict[str, Dict[str, Dict[str, Dict[str, Any]]]] = {}
        self._guild_member_lists: Dict[str, Dict[str, Dict[str, Any]]] = {}
        self._guild_list_events: Dict[str, Dict[str, threading.Event]] = {}
        self._ephemeral_msgs: Dict[str, Dict[str, deque]] = {}
        self._pending_modals: Dict[str, deque] = {}
        self._interact_events: Dict[str, threading.Event] = {}
        self._streams: Dict[str, Dict[str, Dict[str, Any]]] = {}
        self._stream_events: Dict[str, Dict[str, threading.Event]] = {}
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
            if th in self._workers or len(self._workers) >= 8:
                return
            self._workers[th] = t
            self._ready_events.setdefault(th, threading.Event())
            self._interact_events.setdefault(th, threading.Event())
            self._presences.setdefault(th, {})
            self._typers.setdefault(th, {})
            self._voice_states.setdefault(th, {})
            self._guild_roles.setdefault(th, {})
            self._guild_member_lists.setdefault(th, {})
            self._guild_list_events.setdefault(th, {})
            self._ephemeral_msgs.setdefault(th, {})
            self._pending_modals.setdefault(th, deque(maxlen=5))
            self._events.setdefault(th, deque(maxlen=60))
        self._ensure_loop()
        if self._loop and not self._loop.is_closed():
            asyncio.run_coroutine_threadsafe(self._run_token_gateway(th, t), self._loop)

    def wait_ready(self, token: str, timeout: float = 2.0) -> str:
        t = (token or '').strip()
        if not t or t.startswith('fake_'):
            return ''
        self.ensure_gateway(t)
        th = _tok_hash(t)
        ev = self._ready_events.get(th)
        if ev and not self._sessions.get(th):
            ev.wait(timeout=timeout)
        return self.get_session_id(t)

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
        rich = _extract_rich_activity(p.get('activities') or [])
        with self._lock:
            self._presences.setdefault(th, {})[uid] = {
                'status': status,
                'mobile': mobile,
                'activity': act_txt,
                'activity_type': act_type,
                'activity_emoji': act_emoji,
                'activity_app_name': rich['app_name'],
                'activity_details': rich['details'],
                'activity_state': rich['state'],
                'activity_large_image': rich['large_image'],
                'activity_small_image': rich['small_image'],
                'activity_started_at': rich['started_at'],
                'activity_app_id': rich['app_id'],
                'activity_party_size': rich['party_size'],
            }

    def _parse_member_entry(self, th: str, gid: str, m: dict) -> Dict[str, Any]:
        u = m.get('user') or {}
        uid = str(u.get('id') or m.get('user_id') or '')
        av = u.get('avatar') or ''
        av_ext = 'gif' if str(av).startswith('a_') else 'png'
        dec = (u.get('avatar_decoration_data') or {}).get('asset') or ''
        pres = m.get('presence') or {}
        st = str(pres.get('status') or 'offline').lower()
        if st not in ('online', 'idle', 'dnd', 'offline'):
            st = 'offline'
        cs = pres.get('client_status') or {}
        mobile = bool(cs.get('mobile')) and not bool(cs.get('desktop')) and not bool(cs.get('web'))
        act_txt, act_type, _ = _extract_activity(pres.get('activities') or [])
        role_color = ''
        member_roles = []
        with self._lock:
            rmap = self._guild_roles.get(th, {}).get(gid, {})
        best_pos = -1
        for rid in (m.get('roles') or []):
            rinfo = rmap.get(str(rid))
            if rinfo:
                rcol = f"#{int(rinfo['color']):06x}" if rinfo.get('color') else '#99aab5'
                member_roles.append({
                    'id': str(rid),
                    'name': rinfo.get('name') or 'Role',
                    'color': rcol,
                    'position': int(rinfo.get('position') or 0),
                })
                if rinfo.get('color') and int(rinfo.get('position') or 0) >= best_pos:
                    best_pos = int(rinfo.get('position') or 0)
                    role_color = f"#{int(rinfo['color']):06x}"
        member_roles.sort(key=lambda r: r['position'], reverse=True)
        member_roles = [{'id': r['id'], 'name': r['name'], 'color': r['color']} for r in member_roles[:6]]
        pg = u.get('primary_guild') or {}
        np_asset = ((u.get('collectibles') or {}).get('nameplate') or {}).get('asset') or ''
        np_clean = str(np_asset).lstrip('/') if np_asset else ''
        return {
            'id': uid,
            'name': m.get('nick') or u.get('global_name') or u.get('username') or 'User',
            'username': u.get('username') or '',
            'avatar': f"https://cdn.discordapp.com/avatars/{uid}/{av}.{av_ext}?size=64" if (uid and av) else "https://cdn.discordapp.com/embed/avatars/0.png",
            'decoration': f"https://cdn.discordapp.com/avatar-decoration-presets/{dec}.png?size=96&passthrough=true" if dec else '',
            'bot': bool(u.get('bot')),
            'status': st,
            'mobile': mobile,
            'activity': act_txt,
            'activity_type': act_type,
            'role_color': role_color,
            'roles': member_roles,
            'clan_tag': pg.get('tag') or '',
            'nameplate_static': f"https://cdn.discordapp.com/assets/collectibles/{np_clean}static.png" if np_clean else '',
            'nameplate_video': f"https://cdn.discordapp.com/assets/collectibles/{np_clean}asset.webm" if np_clean else '',
        }

    def _apply_guild_member_list_update(self, th: str, d: dict):
        gid = str(d.get('guild_id') or '')
        if not gid:
            return
        raw_groups = d.get('groups') or []
        ops = d.get('ops') or []
        with self._lock:
            roles_map = self._guild_roles.get(th, {}).get(gid, {})
            cur = self._guild_member_lists.setdefault(th, {}).setdefault(gid, {'groups': [], 'items': [], 'members': [], 'ts': 0.0})
            if raw_groups:
                parsed_groups = []
                for g in raw_groups:
                    if not isinstance(g, dict):
                        continue
                    g_id = str(g.get('id') or '')
                    if g_id == 'online':
                        g_name = 'Trực tuyến'
                    elif g_id == 'offline':
                        g_name = 'Ngoại tuyến'
                    else:
                        g_name = (roles_map.get(g_id) or {}).get('name') or 'Thành viên'
                    parsed_groups.append({'id': g_id, 'name': g_name, 'count': int(g.get('count') or 0)})
                cur['groups'] = parsed_groups

            items = list(cur.get('items') or [])
            for op in ops:
                if not isinstance(op, dict):
                    continue
                op_name = op.get('op')
                if op_name == 'SYNC' and isinstance(op.get('items'), list):
                    rng = op.get('range') or [0, 99]
                    start = int(rng[0]) if rng else 0
                    if start == 0:
                        items = list(op['items'])
                    else:
                        while len(items) < start:
                            items.append({})
                        items[start:start + len(op['items'])] = op['items']
                elif op_name == 'INSERT' and isinstance(op.get('item'), dict):
                    idx = int(op.get('index') or 0)
                    items.insert(max(0, min(len(items), idx)), op['item'])
                elif op_name == 'UPDATE' and isinstance(op.get('item'), dict):
                    idx = int(op.get('index') or 0)
                    if 0 <= idx < len(items):
                        items[idx] = op['item']
                elif op_name == 'DELETE':
                    idx = int(op.get('index') or 0)
                    if 0 <= idx < len(items):
                        items.pop(idx)
            cur['items'] = items[:150]

            # Xây danh sách members + gắn group_id hiện tại
            members_out = []
            cur_group = 'online'
            for it in cur['items']:
                if not isinstance(it, dict):
                    continue
                if 'group' in it and isinstance(it['group'], dict):
                    cur_group = str(it['group'].get('id') or 'online')
                elif 'member' in it and isinstance(it['member'], dict):
                    mb = self._parse_member_entry(th, gid, it['member'])
                    mb['group_id'] = cur_group
                    members_out.append(mb)
            cur['members'] = members_out
            cur['ts'] = time.time()
            ev = self._guild_list_events.get(th, {}).get(gid)
            if ev:
                ev.set()

    async def _run_token_gateway(self, th: str, token: str):
        backoff = 2.0
        while True:
            hb_task = None
            try:
                timeout = aiohttp.ClientTimeout(total=None, sock_connect=10)
                async with aiohttp.ClientSession(timeout=timeout) as sess:
                    async with sess.ws_connect(_GATEWAY_URL, max_msg_size=16 * 1024 * 1024) as ws:
                        with self._lock:
                            self._ws[th] = ws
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
                                        'capabilities': 30717,
                                        'properties': {
                                            'os': 'Windows',
                                            'browser': 'Chrome',
                                            'device': '',
                                        },
                                        'presence': {'status': 'unknown', 'since': 0, 'activities': [], 'afk': False},
                                        'compress': False,
                                        'client_state': {'guild_versions': {}},
                                    }
                                })
                            elif op == 0 and t_evt:
                                if t_evt == 'READY' and isinstance(d, dict):
                                    with self._lock:
                                        if d.get('session_id'):
                                            self._sessions[th] = str(d['session_id'])
                                        self_uid = str((d.get('user') or {}).get('id') or '')
                                        if self_uid:
                                            self._self_user_ids[th] = self_uid
                                        ev = self._ready_events.get(th)
                                        if ev:
                                            ev.set()
                                        for g in (d.get('guilds') or []):
                                            gid = str(g.get('id') or '')
                                            if gid:
                                                self._guild_roles.setdefault(th, {})[gid] = {
                                                    str(r.get('id')): {
                                                        'name': r.get('name') or '',
                                                        'color': int(r.get('color') or 0),
                                                        'position': int(r.get('position') or 0),
                                                    }
                                                    for r in (g.get('roles') or []) if isinstance(r, dict) and r.get('id')
                                                }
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
                                elif t_evt == 'GUILD_MEMBER_LIST_UPDATE' and isinstance(d, dict):
                                    self._apply_guild_member_list_update(th, d)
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
                                elif t_evt == 'STREAM_CREATE' and isinstance(d, dict):
                                    skey = str(d.get('stream_key') or '')
                                    if skey:
                                        with self._lock:
                                            st = self._streams.setdefault(th, {}).setdefault(skey, {})
                                            st.update({
                                                'stream_key': skey,
                                                'rtc_server_id': str(d.get('rtc_server_id') or ''),
                                                'region': str(d.get('region') or ''),
                                                'paused': bool(d.get('paused')),
                                                'viewer_ids': d.get('viewer_ids') or [],
                                            })
                                        self._broadcast(th, 'stream_create', st)
                                elif t_evt == 'STREAM_UPDATE' and isinstance(d, dict):
                                    skey = str(d.get('stream_key') or '')
                                    if skey:
                                        with self._lock:
                                            st = self._streams.setdefault(th, {}).setdefault(skey, {})
                                            st.update({
                                                'stream_key': skey,
                                                'paused': bool(d.get('paused')),
                                                'viewer_ids': d.get('viewer_ids') or [],
                                            })
                                        self._broadcast(th, 'stream_update', st)
                                elif t_evt == 'STREAM_SERVER_UPDATE' and isinstance(d, dict):
                                    skey = str(d.get('stream_key') or '')
                                    if skey:
                                        with self._lock:
                                            st = self._streams.setdefault(th, {}).setdefault(skey, {})
                                            st.update({
                                                'stream_key': skey,
                                                'endpoint': str(d.get('endpoint') or ''),
                                                'token': str(d.get('token') or ''),
                                            })
                                            ev_obj = self._stream_events.get(th, {}).get(skey)
                                            if ev_obj:
                                                ev_obj.set()
                                        self._broadcast(th, 'stream_server_update', {'stream_key': skey, 'endpoint': st.get('endpoint')})
                                elif t_evt == 'STREAM_DELETE' and isinstance(d, dict):
                                    skey = str(d.get('stream_key') or '')
                                    if skey:
                                        with self._lock:
                                            self._streams.get(th, {}).pop(skey, None)
                                        self._broadcast(th, 'stream_delete', {'stream_key': skey, 'reason': d.get('reason')})
                                elif t_evt == 'CHANNEL_CREATE' and isinstance(d, dict):
                                    self._broadcast(th, 'channel_create', d)
                                elif t_evt == 'CHANNEL_UPDATE' and isinstance(d, dict):
                                    self._broadcast(th, 'channel_update', d)
                                elif t_evt == 'CHANNEL_DELETE' and isinstance(d, dict):
                                    self._broadcast(th, 'channel_delete', d)
                                elif t_evt == 'INTERACTION_MODAL_CREATE' and isinstance(d, dict):
                                    with self._lock:
                                        self._pending_modals.setdefault(th, deque(maxlen=5)).append(d)
                                        iev = self._interact_events.get(th)
                                        if iev:
                                            iev.set()
                                    self._broadcast(th, 'interaction_modal', d)
                                elif t_evt == 'MESSAGE_UPDATE' and isinstance(d, dict):
                                    self._broadcast(th, 'message_update', d)
                                elif t_evt == 'MESSAGE_DELETE' and isinstance(d, dict):
                                    self._broadcast(th, 'message_delete', d)
                                elif t_evt == 'MESSAGE_CREATE' and isinstance(d, dict):
                                    cid = str(d.get('channel_id') or '')
                                    is_ephem = bool(int(d.get('flags') or 0) & 64)
                                    with self._lock:
                                        self._events.setdefault(th, deque(maxlen=60)).append({'t': t_evt, 'd': d, 'ts': time.time()})
                                        if is_ephem and cid:
                                            self._ephemeral_msgs.setdefault(th, {}).setdefault(cid, deque(maxlen=20)).append((d, time.time() + 600.0))
                                            iev = self._interact_events.get(th)
                                            if iev:
                                                iev.set()
                                    self._broadcast(th, 'message_create', d)
                                    uid = str((d.get('author') or {}).get('id') or '')
                                    if cid and uid:
                                        with self._lock:
                                            ch_t = self._typers.get(th, {}).get(cid)
                                            if ch_t and uid in ch_t:
                                                ch_t.pop(uid, None)
            except Exception:
                pass
            finally:
                with self._lock:
                    if th in self._ws:
                        self._ws.pop(th, None)
                if hb_task:
                    hb_task.cancel()
            await asyncio.sleep(backoff)
            backoff = min(30.0, backoff * 1.6)

    def subscribe_guild(self, token: str, guild_id: str, channel_id: str = '', wait_sec: float = 1.2) -> Dict[str, Any]:
        gid = str(guild_id or '').strip()
        cid = str(channel_id or '').strip()
        if not gid:
            return {'groups': [], 'members': []}
        self.wait_ready(token, timeout=1.5)
        th = _tok_hash(token)
        with self._lock:
            cached = self._guild_member_lists.get(th, {}).get(gid)
            if cached and cached.get('members') and (time.time() - cached.get('ts', 0)) < 25.0:
                return {'groups': list(cached.get('groups') or []), 'members': list(cached.get('members') or [])}
            ws = self._ws.get(th)
            ev = self._guild_list_events.setdefault(th, {}).setdefault(gid, threading.Event())
            ev.clear()

        if ws and self._loop and not self._loop.is_closed() and cid:
            sub_payload = {
                'op': 14,
                'd': {
                    'guild_id': gid,
                    'typing': True,
                    'threads': True,
                    'activities': True,
                    'members': [],
                    'channels': {cid: [[0, 99]]},
                }
            }
            try:
                asyncio.run_coroutine_threadsafe(ws.send_json(sub_payload), self._loop)
                ev.wait(timeout=wait_sec)
            except Exception:
                pass

        with self._lock:
            cur = self._guild_member_lists.get(th, {}).get(gid) or {}
            return {'groups': list(cur.get('groups') or []), 'members': list(cur.get('members') or [])}

    def send_voice_state(self, token: str, guild_id: str, channel_id: Optional[str], self_mute: bool = True, self_deaf: bool = True) -> bool:
        th = _tok_hash(token)
        with self._lock:
            ws = self._ws.get(th)
        if not ws or not self._loop or self._loop.is_closed():
            return False
        payload = {
            'op': 4,
            'd': {
                'guild_id': str(guild_id) if guild_id else None,
                'channel_id': str(channel_id) if channel_id else None,
                'self_mute': bool(self_mute),
                'self_deaf': bool(self_deaf),
                'self_video': False,
            }
        }
        try:
            fut = asyncio.run_coroutine_threadsafe(ws.send_json(payload), self._loop)
            fut.result(timeout=1.5)
            return True
        except Exception:
            return False

    def _send_gateway_op(self, token: str, op: int, d: dict) -> bool:
        th = _tok_hash(token)
        with self._lock:
            ws = self._ws.get(th)
        if not ws or not self._loop or self._loop.is_closed():
            return False
        try:
            fut = asyncio.run_coroutine_threadsafe(ws.send_json({'op': op, 'd': d}), self._loop)
            fut.result(timeout=1.5)
            return True
        except Exception:
            return False

    def send_stream_watch(self, token: str, stream_key: str) -> bool:
        th = _tok_hash(token)
        with self._lock:
            ev = threading.Event()
            self._stream_events.setdefault(th, {})[stream_key] = ev
            st = self._streams.get(th, {}).get(stream_key)
            if st:
                st.pop('endpoint', None)
                st.pop('token', None)
        return self._send_gateway_op(token, 20, {'stream_key': stream_key})

    def send_stream_create(self, token: str, guild_id: str, channel_id: str) -> bool:
        th = _tok_hash(token)
        uid = self.get_self_user_id(token)
        skey = f'guild:{guild_id}:{channel_id}:{uid}' if guild_id else f'call:{channel_id}:{uid}'
        with self._lock:
            self._stream_events.setdefault(th, {})[skey] = threading.Event()
        return self._send_gateway_op(token, 18, {
            'type': 'guild' if guild_id else 'call',
            'guild_id': str(guild_id) if guild_id else None,
            'channel_id': str(channel_id),
            'preferred_region': None,
        })

    def send_stream_delete(self, token: str, stream_key: str) -> bool:
        th = _tok_hash(token)
        with self._lock:
            self._streams.get(th, {}).pop(stream_key, None)
        return self._send_gateway_op(token, 19, {'stream_key': stream_key})

    def wait_stream_server(self, token: str, stream_key: str, timeout: float = 6.0) -> Optional[Dict[str, Any]]:
        th = _tok_hash(token)
        with self._lock:
            st = self._streams.get(th, {}).get(stream_key)
            if st and st.get('endpoint') and st.get('token') and st.get('rtc_server_id'):
                return dict(st)
            ev = self._stream_events.setdefault(th, {}).setdefault(stream_key, threading.Event())
        ev.wait(timeout=timeout)
        with self._lock:
            st = self._streams.get(th, {}).get(stream_key)
            if st and st.get('endpoint') and st.get('token'):
                return dict(st)
            return None

    def clear_interact_signal(self, token: str) -> None:
        th = _tok_hash(token)
        with self._lock:
            ev = self._interact_events.setdefault(th, threading.Event())
            ev.clear()

    def pop_ephemeral_and_modal(self, token: str, channel_id: str, wait_sec: float = 0.0) -> Tuple[List[dict], Optional[dict]]:
        th = _tok_hash(token)
        cid = str(channel_id or '')
        if wait_sec > 0:
            ev = self._interact_events.setdefault(th, threading.Event())
            ev.wait(timeout=wait_sec)
        now = time.time()
        ephs = []
        modal = None
        with self._lock:
            dq = self._ephemeral_msgs.get(th, {}).get(cid)
            if dq:
                while dq:
                    m_obj, exp = dq.popleft()
                    if exp > now:
                        ephs.append(m_obj)
            mdq = self._pending_modals.get(th)
            if mdq:
                modal = mdq.popleft()
        return ephs, modal

    def get_ephemeral_messages(self, token: str, channel_id: str) -> List[dict]:
        th = _tok_hash(token)
        cid = str(channel_id or '')
        now = time.time()
        with self._lock:
            dq = self._ephemeral_msgs.get(th, {}).get(cid)
            if not dq:
                return []
            return [m_obj for (m_obj, exp) in list(dq) if exp > now]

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
                vs_sid = str(vs.get('session_id') or '')
                self_uid = str(self._self_user_ids.get(th) or '')
                cur_sid = str(self._sessions.get(th) or '')
                is_other_device = bool(self_uid and uid == self_uid and vs_sid and cur_sid and vs_sid != cur_sid)
                member_info = {
                    'id': uid,
                    'guild_id': guild_id,
                    'channel_id': cid,
                    'session_id': vs_sid,
                    'other_device': is_other_device,
                    'name': mem.get('nick') or uobj.get('global_name') or uobj.get('username') or f'User {uid[-4:]}',
                    'avatar': f"https://cdn.discordapp.com/avatars/{uid}/{av}.png?size=128" if av else '',
                    'decoration': f"https://cdn.discordapp.com/avatar-decoration-presets/{dec}.png?size=96&passthrough=true" if dec else '',
                    'clan_tag': pg.get('tag') or '',
                    'clan_badge_url': f"https://cdn.discordapp.com/clan-badges/{pg_gid}/{pg_b}.png?size=16" if (pg_gid and pg_b) else '',
                    'mute': bool(vs.get('self_mute') or vs.get('mute')),
                    'deaf': bool(vs.get('self_deaf') or vs.get('deaf')),
                    'stream': bool(vs.get('self_stream')),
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
        th = _tok_hash(token)
        if event_type == 'message_create' and isinstance(payload, dict):
            cid = str(payload.get('channel_id') or '')
            if bool(int(payload.get('flags') or 0) & 64) and cid:
                with self._lock:
                    self._ephemeral_msgs.setdefault(th, {}).setdefault(cid, deque(maxlen=20)).append((payload, time.time() + 600.0))
                    iev = self._interact_events.get(th)
                    if iev:
                        iev.set()
        elif event_type == 'interaction_modal' and isinstance(payload, dict):
            with self._lock:
                self._pending_modals.setdefault(th, deque(maxlen=5)).append(payload)
                iev = self._interact_events.get(th)
                if iev:
                    iev.set()
        self._broadcast(th, event_type, payload)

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

    def get_guild_voice_map(self, token: str) -> Dict[str, List[Dict[str, Any]]]:
        th = _tok_hash(token)
        with self._lock:
            th_vs = self._voice_states.get(th, {})
            return {cid: list(mmap.values()) for cid, mmap in th_vs.items() if mmap}

    def get_self_user_id(self, token: str) -> str:
        th = _tok_hash(token)
        with self._lock:
            return self._self_user_ids.get(th, '')

    def get_self_voice_channel(self, token: str) -> str:
        th = _tok_hash(token)
        with self._lock:
            uid = str(self._self_user_ids.get(th) or '')
            if not uid:
                return ''
            th_vs = self._voice_states.get(th, {})
            for cid, mmap in th_vs.items():
                if uid in mmap:
                    return str(cid)
            return ''

    def get_guild_roles(self, token: str, guild_id: str) -> List[Dict[str, Any]]:
        th = _tok_hash(token)
        gid = str(guild_id or '').strip()
        if not gid:
            return []
        with self._lock:
            rmap = self._guild_roles.get(th, {}).get(gid) or {}
            out = []
            for rid, info in rmap.items():
                if not info.get('name') or info.get('name') == '@everyone':
                    continue
                col_int = int(info.get('color') or 0)
                out.append({
                    'id': str(rid),
                    'name': info.get('name') or 'Role',
                    'color': f"#{col_int:06x}" if col_int else '#99aab5',
                    'position': int(info.get('position') or 0),
                    'mentionable': True,
                })
        out.sort(key=lambda r: r['position'], reverse=True)
        return out


_HUB = _DiscordGatewayHub()


def ensure_gateway(token: str) -> None:
    _HUB.ensure_gateway(token)


def wait_ready(token: str, timeout: float = 2.0) -> str:
    return _HUB.wait_ready(token, timeout=timeout)


def subscribe_guild(token: str, guild_id: str, channel_id: str = '', wait_sec: float = 1.2) -> Dict[str, Any]:
    return _HUB.subscribe_guild(token, guild_id, channel_id, wait_sec=wait_sec)


def send_voice_state(token: str, guild_id: str, channel_id: Optional[str], self_mute: bool = True, self_deaf: bool = True) -> bool:
    return _HUB.send_voice_state(token, guild_id, channel_id, self_mute=self_mute, self_deaf=self_deaf)


def clear_interact_signal(token: str) -> None:
    _HUB.clear_interact_signal(token)


def pop_ephemeral_and_modal(token: str, channel_id: str, wait_sec: float = 0.0) -> Tuple[List[dict], Optional[dict]]:
    return _HUB.pop_ephemeral_and_modal(token, channel_id, wait_sec=wait_sec)


def get_ephemeral_messages(token: str, channel_id: str) -> List[dict]:
    return _HUB.get_ephemeral_messages(token, channel_id)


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


def get_self_user_id(token: str) -> str:
    return _HUB.get_self_user_id(token)


def get_self_voice_channel(token: str) -> str:
    return _HUB.get_self_voice_channel(token)


def send_stream_watch(token: str, stream_key: str) -> bool:
    return _HUB.send_stream_watch(token, stream_key)


def send_stream_create(token: str, guild_id: str, channel_id: str) -> bool:
    return _HUB.send_stream_create(token, guild_id, channel_id)


def send_stream_delete(token: str, stream_key: str) -> bool:
    return _HUB.send_stream_delete(token, stream_key)


def wait_stream_server(token: str, stream_key: str, timeout: float = 6.0) -> Optional[Dict[str, Any]]:
    return _HUB.wait_stream_server(token, stream_key, timeout=timeout)


def get_guild_roles(token: str, guild_id: str) -> List[Dict[str, Any]]:
    return _HUB.get_guild_roles(token, guild_id)


def subscribe(token: str) -> Tuple[str, queue.Queue]:
    return _HUB.subscribe(token)


def unsubscribe(th: str, q: queue.Queue) -> None:
    _HUB.unsubscribe(th, q)


def push_event(token: str, event_type: str, payload: Any) -> None:
    _HUB.push_event(token, event_type, payload)
