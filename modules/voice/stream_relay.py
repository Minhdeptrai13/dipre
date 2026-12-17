"""
Discord Go Live / Watch Stream WebRTC Relay Engine.
Kết nối Discord Stream Media Gateway (v8, protocol=webrtc) và relay trực tiếp
luồng Video/Audio sang trình duyệt qua aiortc RTCPeerConnection.
"""
import asyncio
import json
import ssl
import threading
import time
import uuid
from typing import Any, Dict, Optional

import websockets
from aiortc import RTCPeerConnection, RTCSessionDescription
from aiortc.contrib.media import MediaRelay


class _StreamSession:
    def __init__(self, session_id: str, token: str, stream_key: str, mode: str = 'watch'):
        self.id = session_id
        self.token = token
        self.stream_key = stream_key
        self.mode = mode  # 'watch' | 'golive'
        self.discord_pc: Optional[RTCPeerConnection] = None
        self.browser_pc: Optional[RTCPeerConnection] = None
        self.ws = None
        self.hb_task: Optional[asyncio.Task] = None
        self.ws_task: Optional[asyncio.Task] = None
        self.relay = MediaRelay()
        self.closed = False
        self.created_at = time.time()

    async def close(self):
        if self.closed:
            return
        self.closed = True
        for t in (self.hb_task, self.ws_task):
            if t and not t.done():
                t.cancel()
        if self.ws:
            try:
                await self.ws.close()
            except Exception:
                pass
        for pc in (self.discord_pc, self.browser_pc):
            if pc:
                try:
                    await pc.close()
                except Exception:
                    pass


class _StreamRelayManager:
    def __init__(self):
        self._lock = threading.RLock()
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._thread: Optional[threading.Thread] = None
        self._sessions: Dict[str, _StreamSession] = {}

    def _ensure_loop(self):
        if self._thread and self._thread.is_alive() and self._loop:
            return
        ev = threading.Event()

        def _runner():
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            self._loop = loop
            ev.set()
            loop.run_forever()

        self._thread = threading.Thread(target=_runner, name='DipreStreamRelay', daemon=True)
        self._thread.start()
        ev.wait(timeout=2.0)

    def _run_coro(self, coro, timeout: float = 15.0):
        self._ensure_loop()
        fut = asyncio.run_coroutine_threadsafe(coro, self._loop)
        return fut.result(timeout=timeout)

    def start_watch(
        self,
        token: str,
        user_id: str,
        gw_session_id: str,
        stream_key: str,
        rtc_server_id: str,
        endpoint: str,
        stream_token: str,
    ) -> Dict[str, Any]:
        return self._run_coro(
            self._async_start_watch(
                token, user_id, gw_session_id, stream_key, rtc_server_id, endpoint, stream_token
            ),
            timeout=18.0,
        )

    def complete_browser_answer(self, relay_id: str, answer_sdp: str, answer_type: str = 'answer') -> bool:
        return self._run_coro(self._async_set_answer(relay_id, answer_sdp, answer_type), timeout=10.0)

    def start_golive(
        self,
        token: str,
        user_id: str,
        gw_session_id: str,
        stream_key: str,
        rtc_server_id: str,
        endpoint: str,
        stream_token: str,
        browser_offer_sdp: str,
    ) -> Dict[str, Any]:
        return self._run_coro(
            self._async_start_golive(
                token, user_id, gw_session_id, stream_key, rtc_server_id, endpoint, stream_token, browser_offer_sdp
            ),
            timeout=18.0,
        )

    def stop_session(self, relay_id: str = '', stream_key: str = ''):
        try:
            self._run_coro(self._async_stop(relay_id, stream_key), timeout=5.0)
        except Exception:
            pass

    async def _async_stop(self, relay_id: str = '', stream_key: str = ''):
        targets = []
        with self._lock:
            for sid, sess in list(self._sessions.items()):
                if (relay_id and sid == relay_id) or (stream_key and sess.stream_key == stream_key):
                    targets.append(self._sessions.pop(sid))
        for sess in targets:
            await sess.close()

    async def _async_set_answer(self, relay_id: str, sdp: str, sdp_type: str) -> bool:
        with self._lock:
            sess = self._sessions.get(relay_id)
        if not sess or not sess.browser_pc:
            return False
        await sess.browser_pc.setRemoteDescription(RTCSessionDescription(sdp=sdp, type=sdp_type))
        return True

    async def _connect_discord_media(
        self,
        sess: _StreamSession,
        endpoint: str,
        rtc_server_id: str,
        user_id: str,
        gw_session_id: str,
        stream_token: str,
        is_golive: bool,
    ):
        clean_ep = endpoint.replace('https://', '').replace('wss://', '').split(':')[0].strip('/')
        wss_url = f'wss://{clean_ep}/?v=8'
        ssl_ctx = ssl.create_default_context()
        ws = await websockets.connect(wss_url, ssl=ssl_ctx, open_timeout=8)
        sess.ws = ws

        # Op 0: Identify
        await ws.send(json.dumps({
            'op': 0,
            'd': {
                'server_id': str(rtc_server_id),
                'user_id': str(user_id),
                'session_id': str(gw_session_id),
                'token': str(stream_token),
                'video': True,
                'streams': [{'type': 'screen', 'rid': '100', 'quality': 100}],
            }
        }))

        hb_interval = 13.75
        ready_ev = asyncio.Event()
        sdp_ev = asyncio.Event()
        remote_sdp_holder = {'sdp': ''}

        async def _heartbeat_loop():
            try:
                while not sess.closed:
                    await asyncio.sleep(hb_interval)
                    await ws.send(json.dumps({'op': 3, 'd': int(time.time() * 1000)}))
            except Exception:
                pass

        async def _ws_reader():
            nonlocal hb_interval
            try:
                async for raw in ws:
                    msg = json.loads(raw)
                    op = msg.get('op')
                    d = msg.get('d') or {}
                    if op == 8:  # Hello
                        hb_interval = max(5.0, float(d.get('heartbeat_interval', 13750)) / 1000.0 * 0.9)
                        sess.hb_task = asyncio.create_task(_heartbeat_loop())
                    elif op == 2:  # Ready
                        ready_ev.set()
                    elif op == 4:  # Session Description
                        if d.get('sdp'):
                            remote_sdp_holder['sdp'] = d['sdp']
                            sdp_ev.set()
            except Exception:
                pass

        sess.ws_task = asyncio.create_task(_ws_reader())
        await asyncio.wait_for(ready_ev.wait(), timeout=8.0)

        # Tạo Offer SDP từ discord_pc (protocol = webrtc)
        offer = await sess.discord_pc.createOffer()
        await sess.discord_pc.setLocalDescription(offer)

        await ws.send(json.dumps({
            'op': 1,
            'd': {
                'protocol': 'webrtc',
                'data': sess.discord_pc.localDescription.sdp,
                'sdp': sess.discord_pc.localDescription.sdp,
                'rtc_connection_id': str(uuid.uuid4()),
                'codecs': [
                    {'name': 'opus', 'type': 'audio', 'priority': 1000, 'payload_type': 111},
                    {'name': 'VP8', 'type': 'video', 'priority': 1000, 'payload_type': 96, 'rtx_payload_type': 97},
                    {'name': 'H264', 'type': 'video', 'priority': 2000, 'payload_type': 101, 'rtx_payload_type': 102},
                ],
            }
        }))

        await asyncio.wait_for(sdp_ev.wait(), timeout=8.0)
        ans_sdp = remote_sdp_holder['sdp']
        await sess.discord_pc.setRemoteDescription(RTCSessionDescription(sdp=ans_sdp, type='answer'))

        if is_golive:
            # Op 12: Video notify speaking/video active
            await ws.send(json.dumps({
                'op': 12,
                'd': {
                    'audio_ssrc': 0,
                    'video_ssrc': 1,
                    'rtx_ssrc': 2,
                    'streams': [{'type': 'screen', 'rid': '100', 'ssrc': 1, 'rtx_ssrc': 2, 'active': True, 'max_bitrate': 2500000, 'max_framerate': 30}],
                }
            }))

    async def _async_start_watch(
        self,
        token: str,
        user_id: str,
        gw_session_id: str,
        stream_key: str,
        rtc_server_id: str,
        endpoint: str,
        stream_token: str,
    ) -> Dict[str, Any]:
        # Đóng session cũ cùng stream_key nếu có
        await self._async_stop(stream_key=stream_key)

        relay_id = uuid.uuid4().hex[:16]
        sess = _StreamSession(relay_id, token, stream_key, mode='watch')
        sess.discord_pc = RTCPeerConnection()
        sess.browser_pc = RTCPeerConnection()

        sess.discord_pc.addTransceiver('audio', direction='recvonly')
        sess.discord_pc.addTransceiver('video', direction='recvonly')

        browser_video_sender = sess.browser_pc.addTransceiver('video', direction='sendonly')
        browser_audio_sender = sess.browser_pc.addTransceiver('audio', direction='sendonly')

        @sess.discord_pc.on('track')
        def on_discord_track(track):
            relayed = sess.relay.subscribe(track)
            if track.kind == 'video':
                browser_video_sender.sender.replaceTrack(relayed)
            elif track.kind == 'audio':
                browser_audio_sender.sender.replaceTrack(relayed)

        await self._connect_discord_media(
            sess, endpoint, rtc_server_id, user_id, gw_session_id, stream_token, is_golive=False
        )

        # Tạo Offer gửi xuống trình duyệt
        b_offer = await sess.browser_pc.createOffer()
        await sess.browser_pc.setLocalDescription(b_offer)

        with self._lock:
            self._sessions[relay_id] = sess

        return {
            'relay_id': relay_id,
            'offer': {
                'sdp': sess.browser_pc.localDescription.sdp,
                'type': sess.browser_pc.localDescription.type,
            },
        }

    async def _async_start_golive(
        self,
        token: str,
        user_id: str,
        gw_session_id: str,
        stream_key: str,
        rtc_server_id: str,
        endpoint: str,
        stream_token: str,
        browser_offer_sdp: str,
    ) -> Dict[str, Any]:
        await self._async_stop(stream_key=stream_key)

        relay_id = uuid.uuid4().hex[:16]
        sess = _StreamSession(relay_id, token, stream_key, mode='golive')
        sess.browser_pc = RTCPeerConnection()
        sess.discord_pc = RTCPeerConnection()

        discord_video_tx = sess.discord_pc.addTransceiver('video', direction='sendonly')
        discord_audio_tx = sess.discord_pc.addTransceiver('audio', direction='sendonly')

        @sess.browser_pc.on('track')
        def on_browser_track(track):
            relayed = sess.relay.subscribe(track)
            if track.kind == 'video':
                discord_video_tx.sender.replaceTrack(relayed)
            elif track.kind == 'audio':
                discord_audio_tx.sender.replaceTrack(relayed)

        await sess.browser_pc.setRemoteDescription(RTCSessionDescription(sdp=browser_offer_sdp, type='offer'))
        b_answer = await sess.browser_pc.createAnswer()
        await sess.browser_pc.setLocalDescription(b_answer)

        await self._connect_discord_media(
            sess, endpoint, rtc_server_id, user_id, gw_session_id, stream_token, is_golive=True
        )

        with self._lock:
            self._sessions[relay_id] = sess

        return {
            'relay_id': relay_id,
            'answer': {
                'sdp': sess.browser_pc.localDescription.sdp,
                'type': sess.browser_pc.localDescription.type,
            },
        }


stream_relay_manager = _StreamRelayManager()
