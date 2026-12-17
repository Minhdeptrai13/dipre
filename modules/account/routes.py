import os
import json
import logging
import uuid
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
import requests
from requests.adapters import HTTPAdapter
from flask import Blueprint, request, jsonify, session, Response, stream_with_context
from werkzeug.security import generate_password_hash

_DISCORD_HTTP = requests.Session()
_DISCORD_HTTP.mount('https://', HTTPAdapter(pool_connections=16, pool_maxsize=32))
_LOTTIE_CACHE = {}
_USER_GUILDS_CACHE = {}
_INVITE_INFO_CACHE = {}
_NITRO_CACHE = {}
_ALL_EMOJIS_CACHE = {}
_SHOP_CACHE = {}


def _get_user_nitro_status(token: str):
    """Kiểm tra premium_type của token Discord (cache 5 phút) để khóa đúng quyền Nitro."""
    import hashlib
    import time as _time
    t = (token or '').strip()
    if not t:
        return 0, False
    th = hashlib.sha256(t.encode('utf-8')).hexdigest()[:16]
    cached = _NITRO_CACHE.get(th)
    if cached and (_time.time() - cached[0]) < 300:
        return cached[1], cached[1] in (1, 2, 3)
    prem = 0
    try:
        r = _DISCORD_HTTP.get(
            'https://discord.com/api/v9/users/@me',
            headers={'Authorization': t, 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'},
            timeout=5,
        )
        if r.status_code == 200:
            prem = int((r.json() or {}).get('premium_type') or 0)
    except Exception:
        pass
    _NITRO_CACHE[th] = (_time.time(), prem)
    return prem, prem in (1, 2, 3)


def _extract_discord_captcha(res, default_msg='Discord yêu cầu bạn xác minh CAPTCHA trực tiếp trên trình duyệt.'):
    """Kiểm tra phản hồi lỗi Discord xem có yêu cầu CAPTCHA client-side hay không (không bao giờ bypass phía server)."""
    try:
        body = res.json() if getattr(res, 'content', None) else {}
    except Exception:
        body = {}
    if getattr(res, 'status_code', 0) == 400 and isinstance(body, dict) and (body.get('captcha_sitekey') or body.get('captcha_key')):
        return jsonify({
            'success': False,
            'captcha_required': True,
            'captcha_service': body.get('captcha_service') or 'hcaptcha',
            'captcha_sitekey': body.get('captcha_sitekey') or '',
            'captcha_rqdata': body.get('captcha_rqdata') or '',
            'captcha_rqtoken': body.get('captcha_rqtoken') or '',
            'message': default_msg,
        }), 400
    return None


def _get_live_presence_map(token: str) -> dict:
    """Lấy map trạng thái & hoạt động (Game/Spotify/Custom Status) từ Gateway siêu nhẹ + Live UserBot."""
    out = {}
    try:
        from modules.account import gateway_presence
        gateway_presence.ensure_gateway(token)
        gw_map = gateway_presence.get_presence_map(token)
        if gw_map:
            out.update(gw_map)
    except Exception:
        pass
    try:
        from apps.user_discord.core import runtime
        bot = runtime.get_live(token) if runtime.is_live(token) else None
        if not bot or bot.is_closed():
            return out
        for g in list(getattr(bot, 'guilds', []) or []):
            for m in list(getattr(g, 'members', []) or []):
                mid = str(getattr(m, 'id', '') or '')
                if not mid:
                    continue
                st = str(getattr(m, 'status', 'offline') or 'offline').lower()
                if st not in ('online', 'idle', 'dnd', 'offline'):
                    st = 'online'
                mobile = bool(getattr(m, 'is_on_mobile', lambda: False)()) if callable(getattr(m, 'is_on_mobile', None)) else False
                act_text = ''
                act_type = ''
                act_emoji = ''
                acts = getattr(m, 'activities', None) or []
                for a in acts:
                    atype = str(getattr(a, 'type', '') or '').lower()
                    aname = getattr(a, 'name', '') or ''
                    if 'custom' in atype:
                        state_txt = getattr(a, 'state', '') or ''
                        if state_txt:
                            act_text = state_txt
                            act_type = 'custom'
                    elif 'listening' in atype or (aname and aname.lower() == 'spotify'):
                        title = getattr(a, 'title', '') or getattr(a, 'details', '') or aname
                        act_text = f'Spotify: {title}' if title else 'Spotify'
                        act_type = 'listening'
                        break
                    elif aname:
                        act_text = aname
                        act_type = 'playing'
                        break
                prev = out.get(mid)
                if not prev or (prev.get('status') == 'offline' and st != 'offline') or (not prev.get('activity') and act_text):
                    out[mid] = {'status': st, 'mobile': mobile, 'activity': act_text, 'activity_type': act_type, 'activity_emoji': act_emoji}
    except Exception:
        pass
    return out

from core.database import get_db
from core.discord_guard import discord_guard
from core.logger import log_event
from core.security import clear_failed_attempts, get_client_ip
from core.registry import registry, SubModule
from modules.auth.helpers import login_required
from modules.account.services import fetch_discord_profile
from modules.account.discord_effects import load_effects, resolve_profile_effect, resolve_profile_effect_live, resolve_profile_frame_live


def _extract_collectibles_meta(pdata: dict, u_data: dict, u_prof: dict, token: str = None) -> tuple:
    """Trích xuất Profile Effect & Profile Frame từ toàn bộ khả năng cấu trúc của Discord API."""
    pdata = pdata if isinstance(pdata, dict) else {}
    u_data = u_data if isinstance(u_data, dict) else {}
    u_prof = u_prof if isinstance(u_prof, dict) else {}
    p_user = pdata.get('user') if isinstance(pdata.get('user'), dict) else {}

    p_user_col = p_user.get('collectibles') if isinstance(p_user.get('collectibles'), dict) else {}
    u_data_col = u_data.get('collectibles') if isinstance(u_data.get('collectibles'), dict) else {}
    u_prof_col = u_prof.get('collectibles') if isinstance(u_prof.get('collectibles'), dict) else {}

    eff_obj = (
        u_prof.get('profile_effect')
        or pdata.get('profile_effect')
        or u_data.get('profile_effect')
        or p_user.get('profile_effect')
        or p_user_col.get('profile_effect')
        or u_data_col.get('profile_effect')
        or u_prof_col.get('profile_effect')
    )
    if not eff_obj:
        for coll_src in (u_data.get('collectibles'), p_user.get('collectibles'), u_prof.get('collectibles'), pdata.get('collectibles')):
            if isinstance(coll_src, list):
                for item in coll_src:
                    if isinstance(item, dict) and item.get('type') == 1:
                        eff_obj = item
                        break
            if eff_obj:
                break

    eff_id = str(eff_obj.get('id') or eff_obj.get('sku_id') or '') if isinstance(eff_obj, dict) else (str(eff_obj) if isinstance(eff_obj, str) else '')
    eff_data = resolve_profile_effect_live(eff_id, token) if eff_id else None
    if not eff_data and isinstance(eff_obj, dict):
        inline_anim = eff_obj.get('animated_image_url') or eff_obj.get('src') or ''
        inline_stat = eff_obj.get('static_image_url') or eff_obj.get('thumbnail_preview_src') or inline_anim
        if inline_anim or inline_stat:
            eff_data = {
                'id': eff_id,
                'sku_id': eff_id,
                'title': eff_obj.get('title') or eff_obj.get('label') or 'Discord Profile Effect',
                'intro': inline_anim or inline_stat,
                'loop': inline_anim or inline_stat,
                'reduced': inline_stat,
                'thumbnail': inline_stat,
            }

    frame_obj = (
        u_prof.get('profile_frame')
        or pdata.get('profile_frame')
        or u_data.get('profile_frame')
        or p_user.get('profile_frame')
        or p_user_col.get('profile_frame')
        or u_data_col.get('profile_frame')
        or u_prof_col.get('profile_frame')
    )
    if not frame_obj:
        for coll_src in (u_data.get('collectibles'), p_user.get('collectibles'), u_prof.get('collectibles'), pdata.get('collectibles')):
            if isinstance(coll_src, list):
                for item in coll_src:
                    if isinstance(item, dict) and item.get('type') == 3:
                        frame_obj = item
                        break
            if frame_obj:
                break

    frame_id = str(frame_obj.get('sku_id') or frame_obj.get('id') or '') if isinstance(frame_obj, dict) else (str(frame_obj) if isinstance(frame_obj, str) else '')
    frame_data = resolve_profile_frame_live(frame_obj, token) if frame_obj else None
    return eff_id, eff_data, frame_id, frame_data

account_bp = Blueprint('account', __name__)

@account_bp.route('/api/account/quick_oauth', methods=['POST'])
def api_account_quick_oauth():
    """Hỗ trợ đăng nhập nhanh bằng tài khoản Discord / Google"""
    data = request.get_json() or {}
    provider = data.get('provider')
    username = data.get('username', '').strip()
    
    if not username:
        username = 'User_' + uuid.uuid4().hex[:6]

    with get_db() as conn:
        cursor = conn.cursor()
        if provider == 'discord':
            cursor.execute('SELECT * FROM users WHERE username = ?', (username,))
            user = cursor.fetchone()
            if not user:
                pwd_dummy = generate_password_hash(uuid.uuid4().hex)
                cursor.execute('INSERT INTO users (username, password_hash) VALUES (?, ?)', (username, pwd_dummy))
                user_id = cursor.lastrowid
            else:
                user_id = user['id']
            conn.commit()

            session['user_id'] = user_id
            session['username'] = username
            clear_failed_attempts(get_client_ip())
            log_event(f'Đăng nhập tài khoản qua Discord OAuth2: {username}', 'success')
            return jsonify({'success': True, 'message': f'Chào mừng {username}!'})

        elif provider == 'google':
            email = data.get('email', '').strip()
            cursor.execute('SELECT * FROM users WHERE username = ?', (username,))
            user = cursor.fetchone()
            if not user:
                pwd_dummy = generate_password_hash(uuid.uuid4().hex)
                cursor.execute('INSERT INTO users (username, password_hash) VALUES (?, ?)', (username, pwd_dummy))
                user_id = cursor.lastrowid
            else:
                user_id = user['id']
            conn.commit()

            session['user_id'] = user_id
            session['username'] = username
            clear_failed_attempts(get_client_ip())
            log_event(f'Đăng nhập tài khoản qua Google OAuth2: {username} ({email})', 'success')
            return jsonify({'success': True, 'message': f'Chào mừng {username}!'})

        else:
            return jsonify({'success': False, 'message': 'Phương thức đăng nhập không hợp lệ'}), 400

@account_bp.route('/api/account/info', methods=['GET'])
@login_required
def api_account_info():
    user_id = session['user_id']
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute('SELECT username, discord_token, discord_id, discord_username, discord_avatar, auth_provider, avatar_url, google_avatar, profile_effect, avatar_decoration, banner FROM users WHERE id = ?', (user_id,))
        u = cursor.fetchone()
        if not u:
            username = session.get('username') or f'User_{user_id}'
            cursor.execute('INSERT OR IGNORE INTO users (id, username, password_hash) VALUES (?, ?, ?)', (user_id, username, 'autogen'))
            conn.commit()
            cursor.execute('SELECT username, discord_token, discord_id, discord_username, discord_avatar, auth_provider, avatar_url, google_avatar, profile_effect, avatar_decoration, banner FROM users WHERE id = ?', (user_id,))
            u = cursor.fetchone()
        
        main_discord_id = (u['discord_id'] if u else '') or ''
        if main_discord_id:
            cursor.execute('''
                SELECT * FROM discord_accounts 
                WHERE user_id = ? AND discord_id != ?
                ORDER BY is_active DESC, id DESC
            ''', (user_id, str(main_discord_id)))
        else:
            cursor.execute('''
                SELECT * FROM discord_accounts 
                WHERE user_id = ?
                ORDER BY is_active DESC, id DESC
            ''', (user_id,))
        accounts = [dict(r) for r in cursor.fetchall()]

    u_dict = dict(u) if u else {}
    token = u_dict.get('discord_token') or ''
    has_token = bool(token and len(token) > 20) or bool(accounts)
    masked = (token[:10] + '...' + token[-6:]) if (token and len(token) > 20) else ''

    active_acc = next((a for a in accounts if a.get('is_active') == 1), None) or (accounts[0] if accounts else None)

    return jsonify({
        'success': True,
        'username': u_dict.get('username') or session.get('username', 'User'),
        'auth_provider': u_dict.get('auth_provider') or 'local',
        'avatar_url': u_dict.get('avatar_url') or u_dict.get('google_avatar') or '',
        'google_avatar': u_dict.get('google_avatar') or '',
        'has_token': has_token,
        'discord_id': u_dict.get('discord_id') or (active_acc['discord_id'] if active_acc else ''),
        'discord_username': u_dict.get('discord_username') or (active_acc['discord_username'] if active_acc else ''),
        'discord_avatar': u_dict.get('discord_avatar') or (active_acc['discord_avatar'] if active_acc else ''),
        'avatar_decoration': u_dict.get('avatar_decoration') or (active_acc.get('avatar_decoration') if active_acc else ''),
        'banner': u_dict.get('banner') or (active_acc.get('banner') if active_acc else ''),
        'profile_effect': u_dict.get('profile_effect') or (active_acc.get('profile_effect') if active_acc else ''),
        'masked_token': masked,
        'accounts': accounts
    })


@account_bp.route('/api/account/settings', methods=['GET'])
@login_required
def api_account_settings():
    user_id = session['user_id']
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute('''
            SELECT username, created_at, auth_provider, avatar_url, google_avatar,
                   google_id, google_email, google_email_verified, discord_id,
                   discord_username, discord_avatar, discord_email, discord_token
            FROM users WHERE id = ?
        ''', (user_id,))
        user = cursor.fetchone()
        if not user:
            return jsonify({'success': False, 'message': 'Không tìm thấy tài khoản DIPRE.'}), 404
        cursor.execute('SELECT COUNT(*) AS count FROM discord_accounts WHERE user_id = ?', (user_id,))
        token_accounts = cursor.fetchone()['count']

    google_linked = bool(user['google_id']) or (
        (user['auth_provider'] or '') == 'google' and bool(user['google_avatar'])
    )
    discord_linked = bool(user['discord_id'])
    return jsonify({
        'success': True,
        'username': user['username'],
        'created_at': user['created_at'],
        'auth_provider': user['auth_provider'] or 'local',
        'avatar_url': user['avatar_url'] or user['google_avatar'] or user['discord_avatar'] or '',
        'has_local_password': (user['auth_provider'] or 'local') == 'local',
        'connections': {
            'google': {
                'linked': google_linked,
                'email': user['google_email'] or '',
                'verified': bool(user['google_email_verified']),
                'available': bool(os.environ.get('GOOGLE_CLIENT_ID') and os.environ.get('GOOGLE_CLIENT_SECRET'))
            },
            'discord': {
                'linked': discord_linked,
                'username': user['discord_username'] or '',
                'email': user['discord_email'] or '',
                'available': bool(os.environ.get('DISCORD_CLIENT_ID') and os.environ.get('DISCORD_CLIENT_SECRET'))
            },
            'discord_tokens': {
                'linked': bool((user['discord_token'] or '') and len(user['discord_token']) > 20) or token_accounts > 0,
                'count': token_accounts
            }
        }
    })

@account_bp.route('/api/account/bind_token', methods=['POST'])
@login_required
def api_account_bind_token():
    data = request.get_json() or {}
    token = data.get('token', '').strip()
    if not token:
        return jsonify({'success': False, 'message': 'Vui lòng cung cấp Discord User Token'}), 400
    try:
        profile = fetch_discord_profile(token)
        if not profile:
            return jsonify({'success': False, 'message': 'Token Discord không hợp lệ hoặc đã hết hạn.'}), 400

        user_id = session['user_id']
        with get_db() as conn:
            cursor = conn.cursor()
            cursor.execute('SELECT * FROM users WHERE id = ?', (user_id,))
            u = cursor.fetchone()
            if not u:
                username = session.get('username') or f'User_{user_id}'
                cursor.execute('INSERT OR IGNORE INTO users (id, username, password_hash) VALUES (?, ?, ?)', (user_id, username, 'autogen'))
                conn.commit()
                cursor.execute('SELECT * FROM users WHERE id = ?', (user_id,))
                u = cursor.fetchone()

            # Luôn cập nhật đầy đủ profile Discord chính chủ vào users để avatar và hiệu ứng hiển thị ngay lập tức
            cursor.execute('''
                UPDATE users 
                SET discord_token = ?,
                    discord_id = ?,
                    discord_username = ?,
                    discord_avatar = ?,
                    avatar_decoration = ?,
                    banner = ?,
                    profile_effect = ?,
                    bio = ?,
                    badges = ?
                WHERE id = ?
            ''', (
                token,
                profile['id'],
                profile['username'],
                profile['avatar'],
                profile['decoration'],
                profile['banner'],
                profile.get('profile_effect', ''),
                profile.get('bio', ''),
                json.dumps(profile.get('badges', []), ensure_ascii=False),
                user_id
            ))

            # Quản lý tài khoản trong bảng discord_accounts
            cursor.execute('UPDATE discord_accounts SET is_active = 0 WHERE user_id = ?', (user_id,))
            cursor.execute('SELECT id FROM discord_accounts WHERE user_id = ? AND (token = ? OR discord_id = ?)', (user_id, token, profile['id']))
            existing = cursor.fetchone()
            if existing:
                cursor.execute('''
                    UPDATE discord_accounts
                    SET token = ?, discord_id = ?, discord_username = ?, discord_avatar = ?, avatar_decoration = ?, banner = ?, profile_effect = ?, is_active = 1
                    WHERE id = ?
                ''', (token, profile['id'], profile['username'], profile['avatar'], profile['decoration'], profile['banner'], profile.get('profile_effect', ''), existing['id']))
            else:
                cursor.execute('''
                    INSERT INTO discord_accounts (user_id, token, discord_id, discord_username, discord_avatar, avatar_decoration, banner, profile_effect, is_active)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
                ''', (user_id, token, profile['id'], profile['username'], profile['avatar'], profile['decoration'], profile['banner'], profile.get('profile_effect', '')))
            conn.commit()

        session['discord_token'] = token
        log_event(f'Tài khoản {session.get("username")} đã kết nối Discord thành công: {profile["username"]} ({profile["id"]})', 'success')
        return jsonify({
            'success': True,
            'message': f'Đã liên kết tài khoản Discord thành công: {profile["username"]}!',
            'username': profile['username'],
            'avatar': profile['avatar'],
            'discord_id': profile['id'],
            'discord_username': profile['username'],
            'discord_avatar': profile['avatar'],
            'avatar_decoration': profile['decoration'],
            'banner': profile['banner'],
            'profile_effect': profile.get('profile_effect', ''),
            'badges': profile.get('badges', []),
            'bio': profile.get('bio', '')
        })
    except Exception as e:
        return jsonify({'success': False, 'message': f'Lỗi kết nối xác minh Discord: {str(e)}'}), 500

@account_bp.route('/api/accounts/list', methods=['GET'])
@login_required
def api_accounts_list():
    """Trả về toàn bộ danh sách tài khoản Discord đã nạp trong Vault (cả chính và phụ)"""
    user_id = session['user_id']
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute('''
            SELECT id, discord_token, discord_id, discord_username, discord_avatar, avatar_decoration, banner, profile_effect, bio 
            FROM users WHERE id = ?
        ''', (user_id,))
        u_row = cursor.fetchone()

        cursor.execute('''
            SELECT id, token, discord_id, discord_username, discord_avatar, avatar_decoration, banner, profile_effect, is_active, created_at 
            FROM discord_accounts 
            WHERE user_id = ?
            ORDER BY is_active DESC, id DESC
        ''', (user_id,))
        sub_rows = [dict(r) for r in cursor.fetchall()]

    all_accounts = []
    seen_discord_ids = set()

    for r in sub_rows:
        d_id = str(r['discord_id']) if r['discord_id'] else str(r['id'])
        if d_id not in seen_discord_ids:
            seen_discord_ids.add(d_id)
            all_accounts.append({
                'id': str(r['id']),
                'db_id': r['id'],
                'discord_id': r['discord_id'] or '',
                'discord_username': r['discord_username'] or 'Discord User',
                'discord_avatar': r['discord_avatar'] or '',
                'avatar_decoration': r['avatar_decoration'] or '',
                'banner': r['banner'] or '',
                'profile_effect': r['profile_effect'] or '',
                'profile_effect_data': resolve_profile_effect(r['profile_effect']) if r['profile_effect'] else None,
                'is_active': 1 if r.get('is_active') == 1 else 0,
                'main': r.get('is_active') == 1 or len(all_accounts) == 0,
                'has_token': bool(r.get('token') and len(r['token']) > 20)
            })

    if u_row and (u_row['discord_token'] or u_row['discord_username']):
        u_did = str(u_row['discord_id']) if u_row['discord_id'] else 'main'
        if u_did not in seen_discord_ids:
            seen_discord_ids.add(u_did)
            all_accounts.insert(0, {
                'id': 'main',
                'db_id': 'main',
                'discord_id': u_row['discord_id'] or '',
                'discord_username': u_row['discord_username'] or 'Discord User',
                'discord_avatar': u_row['discord_avatar'] or '',
                'avatar_decoration': u_row['avatar_decoration'] or '',
                'banner': u_row['banner'] or '',
                'profile_effect': u_row['profile_effect'] or '',
                'profile_effect_data': resolve_profile_effect(u_row['profile_effect']) if u_row['profile_effect'] else None,
                'is_active': 1 if not any(a.get('is_active') == 1 for a in all_accounts) else 0,
                'main': True,
                'has_token': bool(u_row['discord_token'] and len(u_row['discord_token']) > 20)
            })

    if all_accounts and not any(a.get('main') for a in all_accounts):
        all_accounts[0]['main'] = True

    return jsonify({'success': True, 'accounts': all_accounts})

@account_bp.route('/api/accounts/switch', methods=['POST'])
@login_required
def api_accounts_switch():
    user_id = session['user_id']
    data = request.get_json() or {}
    account_id = data.get('account_id')
    if not account_id:
        return jsonify({'success': False, 'message': 'Thiếu account_id'}), 400
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute('SELECT * FROM discord_accounts WHERE id = ? AND user_id = ?', (account_id, user_id))
        target = cursor.fetchone()
        if not target:
            return jsonify({'success': False, 'message': 'Không tìm thấy tài khoản này'}), 404

        cursor.execute('UPDATE discord_accounts SET is_active = 0 WHERE user_id = ?', (user_id,))
        cursor.execute('UPDATE discord_accounts SET is_active = 1 WHERE id = ?', (account_id,))
        cursor.execute('UPDATE users SET discord_token = ? WHERE id = ?', (target['token'], user_id))
        conn.commit()

    session['discord_token'] = target['token']
    log_event(f'Đã chuyển sang tài khoản Discord phụ: {target["discord_username"]}', 'info')
    return jsonify({
        'success': True,
        'message': f'Đã chuyển sang tài khoản phụ: {target["discord_username"]}',
        'username': target['discord_username'],
        'avatar': target['discord_avatar'],
        'discord_id': target['discord_id'],
        'discord_username': target['discord_username'],
        'discord_avatar': target['discord_avatar'],
        'avatar_decoration': target['avatar_decoration'],
        'banner': target['banner'],
        'profile_effect': target['profile_effect']
    })

@account_bp.route('/api/accounts/delete', methods=['POST'])
@login_required
def api_accounts_delete():
    user_id = session['user_id']
    data = request.get_json() or {}
    account_id = data.get('account_id')
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute('SELECT is_active FROM discord_accounts WHERE id = ? AND user_id = ?', (account_id, user_id))
        row = cursor.fetchone()
        if not row:
            return jsonify({'success': False, 'message': 'Không tìm thấy tài khoản'}), 404
        was_active = row['is_active'] == 1
        cursor.execute('DELETE FROM discord_accounts WHERE id = ? AND user_id = ?', (account_id, user_id))
        
        if was_active:
            cursor.execute('SELECT * FROM discord_accounts WHERE user_id = ? ORDER BY id DESC LIMIT 1', (user_id,))
            next_acc = cursor.fetchone()
            if next_acc:
                cursor.execute('UPDATE discord_accounts SET is_active = 1 WHERE id = ?', (next_acc['id'],))
                cursor.execute('UPDATE users SET discord_token = ? WHERE id = ?', (next_acc['token'], user_id))
                session['discord_token'] = next_acc['token']
            else:
                cursor.execute('UPDATE users SET discord_token = "" WHERE id = ?', (user_id,))
                session.pop('discord_token', None)
        conn.commit()
    return jsonify({'success': True, 'message': 'Đã xóa tài khoản khỏi danh sách'})

@account_bp.route('/api/account/unbind_token', methods=['POST'])
@login_required
def api_account_unbind_token():
    user_id = session['user_id']
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute('SELECT auth_provider FROM users WHERE id = ?', (user_id,))
        u = cursor.fetchone()
        if u and u['auth_provider'] == 'discord':
            cursor.execute('UPDATE users SET discord_token = "" WHERE id = ?', (user_id,))
        else:
            cursor.execute('UPDATE users SET discord_token = "", discord_id = "", discord_username = "", discord_avatar = "" WHERE id = ?', (user_id,))
        cursor.execute('UPDATE discord_accounts SET is_active = 0 WHERE user_id = ?', (user_id,))
        conn.commit()
    session.pop('discord_token', None)
    log_event(f'Đã hủy liên kết Discord Token cho tài khoản {session.get("username")}', 'info')
    return jsonify({'success': True, 'message': 'Đã hủy liên kết token thành công'})


def _resolve_active_token(user_id, account_id=None):
    with get_db() as conn:
        cursor = conn.cursor()
        if account_id and str(account_id) != 'main':
            cursor.execute('SELECT token FROM discord_accounts WHERE id = ? AND user_id = ?', (account_id, user_id))
            r = cursor.fetchone()
            if r and r['token']:
                return r['token']
        cursor.execute('SELECT token FROM discord_accounts WHERE user_id = ? AND is_active = 1 LIMIT 1', (user_id,))
        acc_r = cursor.fetchone()
        if acc_r and acc_r['token']:
            return acc_r['token']
        cursor.execute('SELECT discord_token FROM users WHERE id = ?', (user_id,))
        row = cursor.fetchone()
        if row and row['discord_token']:
            return row['discord_token']
    return session.get('discord_token', '')

def _snowflake_to_time_str(snowflake_id) -> str:
    try:
        import datetime
        ms = (int(snowflake_id) >> 22) + 1420070400000
        dt = datetime.datetime.fromtimestamp(ms / 1000.0)
        return dt.strftime('%H:%M %d/%m')
    except Exception:
        return ''

@account_bp.route('/api/discord/inbox', methods=['GET'])
@login_required
def api_discord_inbox():
    """Đọc 100% thật danh sách DM, Nhóm chat, Servers (đúng thứ tự + Folder) & hoạt động live."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    try:
        headers = {
            'Authorization': token,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }

        def _fetch(url):
            return _DISCORD_HTTP.get(url, headers=headers, timeout=8)

        with ThreadPoolExecutor(max_workers=4) as pool:
            f_ch = pool.submit(_fetch, 'https://discord.com/api/v9/users/@me/channels')
            f_gd = pool.submit(_fetch, 'https://discord.com/api/v9/users/@me/guilds')
            f_st = pool.submit(_fetch, 'https://discord.com/api/v9/users/@me/settings')
            f_me = pool.submit(_fetch, 'https://discord.com/api/v9/users/@me')
            res = f_ch.result()
            g_res = f_gd.result()
            st_res = f_st.result()
            me_res = f_me.result()

        if res.status_code != 200:
            return jsonify({'success': False, 'message': f'Lỗi Discord API ({res.status_code})'}), 400

        live_presences = _get_live_presence_map(token)
        channels = res.json() if isinstance(res.json(), list) else []
        channels.sort(key=lambda ch: int(ch.get('last_message_id') or 0), reverse=True)

        formatted = []
        for ch in channels[:40]:
            ch_type = ch.get('type')  # 1 = DM, 3 = Group DM
            recipients = ch.get('recipients', [])
            rec_id = ''
            dec_url = ''
            nameplate_url = ''
            nameplate_video = ''
            clan_tag = ''
            clan_badge_url = ''
            is_bot = False
            is_system = False
            live_info = {}
            if ch_type == 3:
                name = ch.get('name') or (', '.join([r.get('global_name') or r.get('username', '') for r in recipients[:3]]) or 'Nhóm Chat')
                item_type = 'group'
                icon_hash = ch.get('icon')
                avatar = f"https://cdn.discordapp.com/channel-icons/{ch.get('id')}/{icon_hash}.png?size=64" if icon_hash else ''
            else:
                name = ', '.join([r.get('global_name') or r.get('username', '') for r in recipients]) if recipients else 'Direct Message'
                item_type = 'dm'
                avatar = ''
                if recipients:
                    r0 = recipients[0]
                    rec_id = str(r0.get('id') or '')
                    is_bot = bool(r0.get('bot'))
                    is_system = bool(r0.get('system'))
                    av_hash = r0.get('avatar')
                    avatar = f"https://cdn.discordapp.com/avatars/{rec_id}/{av_hash}.png?size=64" if (rec_id and av_hash) else "https://cdn.discordapp.com/embed/avatars/0.png"
                    dec_asset = (r0.get('avatar_decoration_data') or {}).get('asset') or ''
                    if dec_asset:
                        dec_url = f"https://cdn.discordapp.com/avatar-decoration-presets/{dec_asset}.png?size=96&passthrough=true"
                    np_asset = ((r0.get('collectibles') or {}).get('nameplate') or {}).get('asset') or ''
                    if np_asset:
                        np_asset_clean = str(np_asset).lstrip('/')
                        nameplate_url = f"https://cdn.discordapp.com/assets/collectibles/{np_asset_clean}static.png"
                        nameplate_video = f"https://cdn.discordapp.com/assets/collectibles/{np_asset_clean}asset.webm"
                    pg_obj = r0.get('primary_guild') or {}
                    clan_tag = pg_obj.get('tag') or ''
                    c_gid = pg_obj.get('identity_guild_id') or ''
                    c_badge = pg_obj.get('badge') or ''
                    if c_gid and c_badge:
                        clan_badge_url = f"https://cdn.discordapp.com/clan-badges/{c_gid}/{c_badge}.png?size=16"
                    live_info = live_presences.get(rec_id, {})

            last_msg_id = ch.get('last_message_id')
            formatted.append({
                'id': ch.get('id'),
                'channel_id': ch.get('id'),
                'recipient_id': rec_id,
                'name': name or ('Nhóm' if item_type == 'group' else 'DM'),
                'avatar': avatar,
                'decoration': dec_url,
                'nameplate': nameplate_url,
                'nameplate_video': nameplate_video,
                'clan_tag': clan_tag,
                'clan_badge_url': clan_badge_url,
                'bot': is_bot,
                'system': is_system,
                'status': live_info.get('status', 'offline'),
                'mobile': bool(live_info.get('mobile')),
                'activity': live_info.get('activity', ''),
                'activity_type': live_info.get('activity_type', ''),
                'activity_emoji': live_info.get('activity_emoji', ''),
                'last_message_id': last_msg_id,
                'last_time': _snowflake_to_time_str(last_msg_id) if last_msg_id else 'Trống',
                'type': item_type,
                'raw_type': ch_type,
                'recipients_count': len(recipients) + (1 if ch_type == 3 else 0),
                'unread': bool(last_msg_id)
            })

        me_data = {}
        try:
            me_raw = me_res.json() if (me_res and me_res.status_code == 200 and isinstance(me_res.json(), dict)) else {}
            if me_raw:
                my_id = str(me_raw.get('id') or '')
                my_av = me_raw.get('avatar') or ''
                my_av_ext = 'gif' if str(my_av).startswith('a_') else 'png'
                my_dec = (me_raw.get('avatar_decoration_data') or {}).get('asset') or ''
                my_np = ((me_raw.get('collectibles') or {}).get('nameplate') or {}).get('asset') or ''
                my_np_clean = str(my_np).lstrip('/') if my_np else ''
                my_banner = me_raw.get('banner') or ''
                my_banner_ext = 'gif' if str(my_banner).startswith('a_') else 'png'
                me_data = {
                    'id': my_id,
                    'username': me_raw.get('username') or '',
                    'global_name': me_raw.get('global_name') or '',
                    'avatar': f"https://cdn.discordapp.com/avatars/{my_id}/{my_av}.{my_av_ext}?size=128" if (my_id and my_av) else '',
                    'decoration': f"https://cdn.discordapp.com/avatar-decoration-presets/{my_dec}.png?size=96&passthrough=true" if my_dec else '',
                    'nameplate': f"https://cdn.discordapp.com/assets/collectibles/{my_np_clean}static.png" if my_np_clean else '',
                    'nameplate_video': f"https://cdn.discordapp.com/assets/collectibles/{my_np_clean}asset.webm" if my_np_clean else '',
                    'banner': f"https://cdn.discordapp.com/banners/{my_id}/{my_banner}.{my_banner_ext}?size=480" if (my_id and my_banner) else '',
                    'clan_tag': ((me_raw.get('primary_guild') or {}).get('tag')) or '',
                }
        except Exception:
            me_data = {}

        settings_json = st_res.json() if (st_res and st_res.status_code == 200 and isinstance(st_res.json(), dict)) else {}
        guild_positions = [str(gid) for gid in (settings_json.get('guild_positions') or [])]
        raw_folders = settings_json.get('guild_folders') or []
        guild_folders = []
        folder_order = []
        for idx, fl in enumerate(raw_folders):
            if not isinstance(fl, dict):
                continue
            gids = [str(x) for x in (fl.get('guild_ids') or []) if x]
            folder_order.extend(gids)
            if fl.get('id') is not None or len(gids) > 1:
                guild_folders.append({
                    'id': str(fl.get('id') if fl.get('id') is not None else f'f_{idx}'),
                    'name': fl.get('name') or 'Folder',
                    'color': fl.get('color'),
                    'guild_ids': gids,
                })

        ref_order = folder_order or guild_positions
        pos_map = {gid: i for i, gid in enumerate(ref_order)}

        guilds_raw = g_res.json() if (g_res and g_res.status_code == 200 and isinstance(g_res.json(), list)) else []
        guilds_list = []
        for g in guilds_raw:
            gid = str(g.get('id') or '')
            gicon = g.get('icon')
            try:
                perms_int = int(g.get('permissions') or 0)
            except Exception:
                perms_int = 0
            is_owner = bool(g.get('owner'))
            is_admin = is_owner or ((perms_int & 0x8) != 0)
            guilds_list.append({
                'id': gid,
                'name': g.get('name', 'Server'),
                'icon': f"https://cdn.discordapp.com/icons/{gid}/{gicon}.png?size=64" if gicon else '',
                'owner': is_owner,
                'permissions': str(perms_int),
                'is_admin': is_admin,
                'can_manage_guild': is_admin or ((perms_int & 0x20) != 0),
                'can_manage_channels': is_admin or ((perms_int & 0x10) != 0),
            })

        # Chuẩn Discord: server mới chưa nằm trong guild_positions xếp lên trên (int id giảm dần), rồi tới thứ tự user sắp
        def _guild_sort_key(item):
            gid = item['id']
            if gid in pos_map:
                return (1, pos_map[gid], 0)
            try:
                return (0, 0, -int(gid))
            except Exception:
                return (0, 0, 0)

        guilds_list.sort(key=_guild_sort_key)

        return jsonify({
            'success': True,
            'channels': formatted,
            'conversations': formatted,
            'guilds': guilds_list,
            'guild_folders': guild_folders,
            'guilds_count': len(guilds_list),
            'me': me_data
        })
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

@account_bp.route('/api/discord/ack_channel', methods=['POST'])
@login_required
def api_discord_ack_channel():
    """Đánh dấu đã đọc 1 kênh DM hoặc Group DM cụ thể"""
    user_id = session['user_id']
    data = request.get_json() or {}
    channel_id = str(data.get('channel_id', '')).strip()
    message_id = str(data.get('message_id', '')).strip()
    account_id = data.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token or not channel_id:
        return jsonify({'success': False, 'message': 'Thiếu token hoặc channel_id'}), 400
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    try:
        if not message_id:
            r_ch = requests.get(f'https://discord.com/api/v9/channels/{channel_id}', headers=headers, timeout=6)
            if r_ch.status_code == 200:
                message_id = str(r_ch.json().get('last_message_id') or '')
        if message_id:
            r = requests.post(f'https://discord.com/api/v9/channels/{channel_id}/messages/{message_id}/ack', headers=headers, json={'token': None}, timeout=6)
            return jsonify({'success': r.status_code in (200, 204), 'status_code': r.status_code})
        return jsonify({'success': True, 'message': 'Kênh chưa có tin nhắn'})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

@account_bp.route('/api/discord/read_all', methods=['POST'])
@login_required
def api_discord_read_all():
    """Đánh dấu đã đọc toàn bộ DM, Nhóm (Group DM) và/hoặc Server (tham khảo logic read.py của userdis)"""
    import time
    user_id = session['user_id']
    data = request.get_json() or {}
    scope = str(data.get('scope', 'all')).strip().lower()  # 'dms', 'groups', 'dm_group', 'guilds', 'all'
    account_id = data.get('account_id')
    token = _resolve_active_token(user_id, account_id)

    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400

    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }

    read_dms = 0
    read_groups = 0
    read_guilds = 0
    failed = 0

    try:
        # 1. Đánh dấu đã đọc DM & Group DM (channels)
        if scope in ('dms', 'groups', 'dm_group', 'all'):
            r_ch = requests.get('https://discord.com/api/v9/users/@me/channels', headers=headers, timeout=10)
            if r_ch.status_code == 200 and isinstance(r_ch.json(), list):
                for ch in r_ch.json():
                    ch_type = ch.get('type')
                    last_id = ch.get('last_message_id')
                    if not last_id:
                        continue
                    if scope == 'dms' and ch_type != 1:
                        continue
                    if scope == 'groups' and ch_type != 3:
                        continue
                    if scope in ('dm_group', 'all') and ch_type not in (1, 3):
                        continue
                    try:
                        allowed, reason = discord_guard.wait_if_needed(token, action='ack')
                        if not allowed:
                            return jsonify({
                                'success': True,
                                'message': f'Anti-Ban Shield đã tạm dừng Read All ({reason}) — đã đọc {read_dms} DM, {read_groups} Nhóm.',
                                'read_dms': read_dms, 'read_groups': read_groups, 'read_guilds': read_guilds, 'failed': failed, 'anti_ban_paused': True
                            })
                        r_ack = requests.post(
                            f"https://discord.com/api/v9/channels/{ch['id']}/messages/{last_id}/ack",
                            headers=headers,
                            json={'token': None},
                            timeout=6
                        )
                        discord_guard.record_response(token, r_ack.status_code, r_ack.headers, r_ack.text)
                        if r_ack.status_code in (200, 204):
                            if ch_type == 3:
                                read_groups += 1
                            else:
                                read_dms += 1
                        else:
                            failed += 1
                            if r_ack.status_code == 429:
                                break
                    except Exception:
                        failed += 1

        # 2. Đánh dấu đã đọc toàn bộ Server (Guilds Ack - giống read.py ack_guild)
        if scope in ('guilds', 'all'):
            r_g = requests.get('https://discord.com/api/v9/users/@me/guilds', headers=headers, timeout=10)
            if r_g.status_code == 200 and isinstance(r_g.json(), list):
                for g in r_g.json():
                    gid = g.get('id')
                    if not gid:
                        continue
                    try:
                        allowed, reason = discord_guard.wait_if_needed(token, action='ack')
                        if not allowed:
                            return jsonify({
                                'success': True,
                                'message': f'Anti-Ban Shield đã tạm dừng Read All ({reason}) — đã đọc {read_guilds} Server.',
                                'read_dms': read_dms, 'read_groups': read_groups, 'read_guilds': read_guilds, 'failed': failed, 'anti_ban_paused': True
                            })
                        r_ack_g = requests.post(
                            f'https://discord.com/api/v9/guilds/{gid}/ack',
                            headers=headers,
                            json={},
                            timeout=6
                        )
                        discord_guard.record_response(token, r_ack_g.status_code, r_ack_g.headers, r_ack_g.text)
                        if r_ack_g.status_code in (200, 204):
                            read_guilds += 1
                        else:
                            failed += 1
                            if r_ack_g.status_code == 429:
                                break
                    except Exception:
                        failed += 1

        msg_parts = []
        if read_dms:
            msg_parts.append(f'{read_dms} DM')
        if read_groups:
            msg_parts.append(f'{read_groups} Nhóm')
        if read_guilds:
            msg_parts.append(f'{read_guilds} Server')
        summary = ', '.join(msg_parts) if msg_parts else '0 mục cần đánh dấu'

        log_event(f'Read All ({scope}): Đã đánh dấu đã đọc {summary} (Lỗi: {failed})', 'success')
        return jsonify({
            'success': True,
            'message': f'Đã đánh dấu đã đọc: {summary}!',
            'read_dms': read_dms,
            'read_groups': read_groups,
            'read_guilds': read_guilds,
            'failed': failed
        })
    except Exception as e:
        return jsonify({'success': False, 'message': f'Lỗi Read All: {str(e)}'}), 500

def _format_discord_message(m: dict) -> dict:
    """Chuẩn hoá tin nhắn Discord kèm attachments, embeds, reply reference và reactions."""
    author = m.get('author') or {}
    a_id = author.get('id')
    a_av = author.get('avatar')
    av_url = f"https://cdn.discordapp.com/avatars/{a_id}/{a_av}.png?size=64" if (a_id and a_av) else "https://cdn.discordapp.com/embed/avatars/0.png"
    dec_asset = (author.get('avatar_decoration_data') or {}).get('asset') or ''
    dec_url = f"https://cdn.discordapp.com/avatar-decoration-presets/{dec_asset}.png?size=96&passthrough=true" if dec_asset else ''
    np_asset = ((author.get('collectibles') or {}).get('nameplate') or {}).get('asset') or ''
    np_clean = str(np_asset).lstrip('/') if np_asset else ''
    np_url = f"https://cdn.discordapp.com/assets/collectibles/{np_clean}static.png" if np_clean else ''
    np_video = f"https://cdn.discordapp.com/assets/collectibles/{np_clean}asset.webm" if np_clean else ''
    clan_tag = ((author.get('primary_guild') or {}).get('tag')) or ''

    sticker_items = []
    for st in (m.get('sticker_items') or m.get('stickers') or []):
        if isinstance(st, dict) and st.get('id'):
            sid = str(st.get('id'))
            fmt = int(st.get('format_type') or 1)
            # Discord format_type: 1=PNG, 2=APNG, 3=LOTTIE, 4=GIF
            ext = 'gif' if fmt == 4 else ('png' if fmt in (1, 2, 3) else 'webp')
            sticker_items.append({
                'id': sid,
                'name': st.get('name') or 'Sticker',
                'format_type': fmt,
                'is_lottie': fmt == 3,
                'lottie_url': f"/api/discord/sticker_lottie/{sid}" if fmt == 3 else '',
                'url': f"https://media.discordapp.net/stickers/{sid}.{ext}?size=160"
            })

    poll_obj = None
    raw_poll = m.get('poll')
    if isinstance(raw_poll, dict):
        q_text = (raw_poll.get('question') or {}).get('text') or ''
        ans_list = []
        res_block = raw_poll.get('results') or {}
        counts_map = {}
        me_voted_map = {}
        for c in (res_block.get('answer_counts') or []):
            if isinstance(c, dict):
                cid = str(c.get('id') or '')
                counts_map[cid] = int(c.get('count') or 0)
                me_voted_map[cid] = bool(c.get('me_voted'))
        total_votes = 0
        for ans in (raw_poll.get('answers') or []):
            if not isinstance(ans, dict):
                continue
            aid_raw = ans.get('answer_id')
            aid = str(aid_raw or '')
            pm = ans.get('poll_media') or {}
            em = pm.get('emoji') or {}
            em_id = em.get('id')
            em_anim = bool(em.get('animated'))
            cnt = counts_map.get(aid, 0)
            total_votes += cnt
            ans_list.append({
                'id': aid,
                'answer_id': int(aid_raw) if str(aid_raw).isdigit() else aid,
                'text': pm.get('text') or '',
                'emoji': em.get('name') or '',
                'emoji_url': f"https://cdn.discordapp.com/emojis/{em_id}.{'gif' if em_anim else 'webp'}?size=32" if em_id else '',
                'count': cnt,
                'me_voted': me_voted_map.get(aid, False),
            })
        if q_text:
            poll_obj = {
                'question': q_text,
                'answers': ans_list,
                'total_votes': total_votes,
                'expiry': raw_poll.get('expiry') or '',
                'allow_multiselect': bool(raw_poll.get('allow_multiselect')),
                'is_finalized': bool(res_block.get('is_finalized')),
            }

    attachments = []
    for att in (m.get('attachments') or []):
        if isinstance(att, dict) and att.get('url'):
            attachments.append({
                'id': att.get('id'),
                'filename': att.get('filename') or 'file',
                'url': att.get('url'),
                'proxy_url': att.get('proxy_url') or att.get('url'),
                'content_type': att.get('content_type') or '',
                'size': att.get('size') or 0,
            })

    embeds = []
    for emb in (m.get('embeds') or [])[:6]:
        if isinstance(emb, dict):
            img_obj = emb.get('image') or {}
            th_obj = emb.get('thumbnail') or {}
            vid_obj = emb.get('video') or {}
            prov_obj = emb.get('provider') or {}
            raw_color = emb.get('color')
            hex_color = f"#{int(raw_color):06x}" if isinstance(raw_color, int) and raw_color >= 0 else ''
            auth_obj = emb.get('author') or {}
            foot_obj = emb.get('footer') or {}
            video_meta = None
            if isinstance(vid_obj, dict) and (vid_obj.get('url') or vid_obj.get('proxy_url')):
                video_meta = {
                    'url': vid_obj.get('url') or '',
                    'proxy_url': vid_obj.get('proxy_url') or vid_obj.get('url') or '',
                    'width': vid_obj.get('width') or 0,
                    'height': vid_obj.get('height') or 0,
                }
            embeds.append({
                'type': emb.get('type') or 'rich',
                'provider': (prov_obj.get('name') or '') if isinstance(prov_obj, dict) else '',
                'title': emb.get('title') or '',
                'description': (emb.get('description') or '')[:1800],
                'url': emb.get('url') or '',
                'color': hex_color,
                'author': {'name': auth_obj.get('name') or '', 'icon_url': auth_obj.get('icon_url') or ''} if auth_obj.get('name') else None,
                'footer': {'text': foot_obj.get('text') or '', 'icon_url': foot_obj.get('icon_url') or ''} if foot_obj.get('text') else None,
                'fields': [{'name': f.get('name') or '', 'value': f.get('value') or '', 'inline': bool(f.get('inline'))} for f in (emb.get('fields') or [])[:8] if isinstance(f, dict)],
                'thumbnail': th_obj.get('proxy_url') or th_obj.get('url') or '',
                'image': img_obj.get('proxy_url') or img_obj.get('url') or th_obj.get('proxy_url') or th_obj.get('url') or '',
                'video': video_meta,
            })

    components = []
    for row in (m.get('components') or [])[:5]:
        if not isinstance(row, dict):
            continue
        row_items = []
        for c in (row.get('components') or []):
            if not isinstance(c, dict):
                continue
            ctype = c.get('type')
            if ctype == 2:
                em = c.get('emoji') or {}
                em_name = em.get('name') or ''
                em_id = em.get('id') or ''
                row_items.append({
                    'type': 2,
                    'style': int(c.get('style') or 2),
                    'label': c.get('label') or '',
                    'custom_id': c.get('custom_id') or '',
                    'url': c.get('url') or '',
                    'disabled': bool(c.get('disabled')),
                    'emoji': em_name,
                    'emoji_url': f"https://cdn.discordapp.com/emojis/{em_id}.{'gif' if em.get('animated') else 'png'}?size=32" if em_id else '',
                })
        if row_items:
            components.append(row_items)

    pg_auth = author.get('primary_guild') or {}
    c_gid = pg_auth.get('identity_guild_id') or ''
    c_badge = pg_auth.get('badge') or ''
    clan_badge_url = f"https://cdn.discordapp.com/clan-badges/{c_gid}/{c_badge}.png?size=16" if (c_gid and c_badge) else ''

    ref_msg = None
    ref = m.get('referenced_message')
    if isinstance(ref, dict):
        ref_auth = ref.get('author') or {}
        ref_msg = {
            'id': ref.get('id'),
            'author_name': ref_auth.get('global_name') or ref_auth.get('username') or 'User',
            'content': (ref.get('content') or ('[Đính kèm]' if ref.get('attachments') else ''))[:120],
        }

    reactions = []
    for rx in (m.get('reactions') or []):
        if not isinstance(rx, dict):
            continue
        em = rx.get('emoji') or {}
        em_id = em.get('id')
        em_name = em.get('name') or ''
        em_anim = bool(em.get('animated'))
        reactions.append({
            'emoji': em_name,
            'id': str(em_id) if em_id else None,
            'animated': em_anim,
            'url': f"https://cdn.discordapp.com/emojis/{em_id}.{'gif' if em_anim else 'webp'}?size=32" if em_id else '',
            'key': f"{em_name}:{em_id}" if em_id else em_name,
            'count': rx.get('count', 1),
            'me': bool(rx.get('me')),
        })

    mentions_map = {}
    for mu in (m.get('mentions') or []):
        if isinstance(mu, dict) and mu.get('id'):
            muid = str(mu.get('id'))
            mentions_map[muid] = mu.get('global_name') or mu.get('username') or 'User'
    if ref and isinstance(ref, dict):
        ra = ref.get('author') or {}
        if ra.get('id'):
            mentions_map.setdefault(str(ra.get('id')), ra.get('global_name') or ra.get('username') or 'User')
    if a_id:
        mentions_map.setdefault(str(a_id), author.get('global_name') or author.get('username') or 'User')

    return {
        'id': m.get('id'),
        'content': m.get('content', ''),
        'author_name': author.get('global_name') or author.get('username', 'User'),
        'author_id': a_id,
        'author_avatar': av_url,
        'author_decoration': dec_url,
        'author_nameplate': np_url,
        'author_nameplate_video': np_video,
        'author_clan': clan_tag,
        'author_clan_badge': clan_badge_url,
        'author_bot': bool(author.get('bot')),
        'author_system': bool(author.get('system')),
        'application_id': str(m.get('application_id') or a_id or ''),
        'channel_id': str(m.get('channel_id') or ''),
        'ephemeral': bool(int(m.get('flags') or 0) & 64),
        'interaction_user': ((m.get('interaction') or {}).get('user') or {}).get('global_name') or '',
        'mentions_map': mentions_map,
        'mention_roles': [str(r) for r in (m.get('mention_roles') or [])],
        'timestamp': m.get('timestamp', ''),
        'edited': bool(m.get('edited_timestamp')),
        'attachments': attachments,
        'embeds': embeds,
        'components': components,
        'sticker_items': sticker_items,
        'poll': poll_obj,
        'referenced_message': ref_msg,
        'reactions': reactions,
    }


@account_bp.route('/api/discord/guild_channels/<guild_id>', methods=['GET'])
@login_required
def api_discord_guild_channels(guild_id):
    """Lấy danh sách kênh của Server và quyền hiệu lực của tài khoản hiện tại."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400

    try:
        headers = {
            'Authorization': token,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        res = _DISCORD_HTTP.get(f'https://discord.com/api/v9/guilds/{guild_id}/channels', headers=headers, timeout=8)
        if res.status_code != 200:
            return jsonify({'success': False, 'message': f'Discord API trả về {res.status_code}'}), 400
        raw_chs = res.json() if isinstance(res.json(), list) else []
        permission_state = {'known': False, 'user_id': '', 'role_ids': set(), 'role_permissions': {}}
        try:
            me_res = _DISCORD_HTTP.get('https://discord.com/api/v9/users/@me', headers=headers, timeout=6)
            if me_res.status_code == 200:
                user_id_discord = str((me_res.json() or {}).get('id') or '')
                if user_id_discord:
                    member_res = _DISCORD_HTTP.get(
                        f'https://discord.com/api/v9/guilds/{guild_id}/members/{user_id_discord}',
                        headers=headers, timeout=6,
                    )
                    roles_res = _DISCORD_HTTP.get(
                        f'https://discord.com/api/v9/guilds/{guild_id}/roles',
                        headers=headers, timeout=6,
                    )
                    if member_res.status_code == 200 and roles_res.status_code == 200:
                        member = member_res.json() or {}
                        role_ids = {str(role_id) for role_id in (member.get('roles') or [])}
                        role_ids.add(str(guild_id))
                        permission_state = {
                            'known': True,
                            'user_id': user_id_discord,
                            'role_ids': role_ids,
                            'role_permissions': {
                                str(role.get('id')): int(role.get('permissions') or 0)
                                for role in (roles_res.json() or [])
                                if isinstance(role, dict) and role.get('id')
                            },
                        }
        except (requests.RequestException, ValueError, TypeError):
            pass
        if not permission_state['known']:
            try:
                from apps.user_discord.core import runtime
                bot = runtime.get_live(token) if runtime.is_live(token) else None
                guild = bot.get_guild(int(guild_id)) if bot and bot.user else None
                member = guild.get_member(bot.user.id) if guild else None
                if guild and member:
                    permission_state = {
                        'known': True,
                        'user_id': str(member.id),
                        'role_ids': {str(role.id) for role in member.roles},
                        'role_permissions': {
                            str(role.id): int(role.permissions.value)
                            for role in guild.roles
                        },
                    }
            except (AttributeError, TypeError, ValueError):
                pass
        gw_voice_map = {}
        try:
            from modules.account import gateway_presence
            gateway_presence.ensure_gateway(token)
            gw_voice_map = gateway_presence.get_guild_voice_map(token)
        except Exception:
            pass
        cats = {}
        for c in raw_chs:
            if c.get('type') == 4:
                cats[str(c.get('id'))] = {
                    'id': str(c.get('id')),
                    'name': c.get('name', ''),
                    'position': int(c.get('position') or 0),
                    'permission_overwrites': c.get('permission_overwrites') or [],
                }
        chs = []
        for ch in raw_chs:
            ctype = ch.get('type')
            if ctype in (0, 5, 2, 13, 15, 16):  # Text, Announcement, Voice, Stage, Forum, Media
                ch_id_str = str(ch.get('id'))
                pid = str(ch.get('parent_id') or '')
                cinfo = cats.get(pid)
                is_v = ctype in (2, 13)
                raw_ows = ch.get('permission_overwrites') or []
                if ch.get('permissions_synced') and cinfo:
                    raw_ows = cinfo['permission_overwrites']
                can_view = False
                can_send = False
                can_send_in_threads = False
                can_create_threads = False
                can_read_history = False
                can_connect = False
                can_speak = False
                can_manage_channels = False
                can_manage_roles = False
                effective_permissions = 0
                everyone_ow = next(
                    (ow for ow in raw_ows if isinstance(ow, dict) and str(ow.get('id') or '') == str(guild_id)),
                    None,
                )
                everyone_deny_bits = int((everyone_ow or {}).get('deny') or 0)
                is_locked_for_everyone = bool(everyone_deny_bits & (0x100000 if is_v else 1024))
                if permission_state['known']:
                    base_permissions = 0
                    for role_id in permission_state['role_ids']:
                        base_permissions |= permission_state['role_permissions'].get(role_id, 0)
                    if base_permissions & 8:
                        effective_permissions = (1 << 53) - 1
                    else:
                        everyone_allow = everyone_deny = 0
                        role_allow = role_deny = 0
                        member_allow = member_deny = 0
                        for overwrite in raw_ows:
                            if not isinstance(overwrite, dict):
                                continue
                            overwrite_id = str(overwrite.get('id') or '')
                            overwrite_type = int(overwrite.get('type') or 0)
                            allow = int(overwrite.get('allow') or 0)
                            deny = int(overwrite.get('deny') or 0)
                            if overwrite_type == 0 and overwrite_id == str(guild_id):
                                everyone_allow, everyone_deny = allow, deny
                            elif overwrite_type == 0 and overwrite_id in permission_state['role_ids']:
                                role_allow |= allow
                                role_deny |= deny
                            elif overwrite_type == 1 and overwrite_id == permission_state['user_id']:
                                member_allow, member_deny = allow, deny
                        effective_permissions = (base_permissions & ~everyone_deny) | everyone_allow
                        effective_permissions = (effective_permissions & ~role_deny) | role_allow
                        effective_permissions = (effective_permissions & ~member_deny) | member_allow
                    can_view = bool(effective_permissions & 1024)
                    can_send = can_view and bool(effective_permissions & (32768 if ctype in (15, 16) else 2048))
                    can_send_in_threads = can_view and (
                        bool(effective_permissions & (1 << 38)) or bool(effective_permissions & 2048)
                    )
                    can_create_threads = can_view and bool(effective_permissions & (1 << 35))
                    can_read_history = can_view and bool(effective_permissions & 0x10000)
                    can_connect = can_view and bool(effective_permissions & 0x100000)
                    can_speak = can_connect and bool(effective_permissions & 0x200000)
                    can_manage_channels = bool((effective_permissions & 0x10) or (effective_permissions & 8))
                    can_manage_roles = bool((effective_permissions & 0x10000000) or (effective_permissions & 8))
                chs.append({
                    'id': ch_id_str,
                    'name': ch.get('name', 'channel'),
                    'topic': ch.get('topic') or '',
                    'type': ctype,
                    'is_voice': is_v,
                    'is_announcement': ctype == 5,
                    'is_forum': ctype in (15, 16),
                    'is_private': permission_state['known'] and not can_view,
                    'is_locked_for_everyone': is_locked_for_everyone,
                    'permissions_known': permission_state['known'],
                    'permissions_synced': bool(ch.get('permissions_synced')),
                    'effective_permissions': str(effective_permissions),
                    'can_view': can_view,
                    'can_send_messages': can_send,
                    'can_send_messages_in_threads': can_send_in_threads,
                    'can_create_threads': can_create_threads,
                    'can_read_history': can_read_history,
                    'can_connect': can_connect,
                    'can_speak': can_speak,
                    'can_manage_channels': can_manage_channels,
                    'can_manage_roles': can_manage_roles,
                    'nsfw': bool(ch.get('nsfw')),
                    'rate_limit_per_user': int(ch.get('rate_limit_per_user') or 0),
                    'permission_overwrites': raw_ows[:50] if isinstance(raw_ows, list) else [],
                    'parent_id': pid,
                    'parent_name': cinfo['name'] if cinfo else '',
                    'parent_position': cinfo['position'] if cinfo else -1,
                    'position': int(ch.get('position') or 0),
                    'last_message_id': ch.get('last_message_id') or '',
                    'voice_members': gw_voice_map.get(ch_id_str, []) if is_v else [],
                })
        # Sắp xếp chuẩn Discord: không có category lên đầu, rồi theo category.position, text trước voice, rồi channel.position
        chs.sort(key=lambda x: (
            0 if not x['parent_id'] else 1,
            x['parent_position'],
            x['parent_id'],
            1 if x['is_voice'] else 0,
            x['position'],
        ))
        return jsonify({'success': True, 'channels': chs})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/forum_posts/<channel_id>', methods=['GET'])
@login_required
def api_discord_forum_posts(channel_id):
    """Lấy các bài đăng đang hoạt động trong một kênh Forum/Media."""
    user_id = session['user_id']
    guild_id = (request.args.get('guild_id') or '').strip()
    token = _resolve_active_token(user_id, request.args.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    if not guild_id:
        return jsonify({'success': False, 'message': 'Thiếu guild_id'}), 400

    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    }
    try:
        active = _DISCORD_HTTP.get(
            f'https://discord.com/api/v9/guilds/{guild_id}/threads/active',
            headers=headers, timeout=8,
        )
        if active.status_code != 200:
            return jsonify({'success': False, 'message': f'Discord API trả về {active.status_code} khi tải bài Forum'}), 400
        posts = {
            str(thread.get('id')): thread
            for thread in (active.json() or {}).get('threads', [])
            if isinstance(thread, dict) and str(thread.get('parent_id') or '') == str(channel_id)
        }
        archived = _DISCORD_HTTP.get(
            f'https://discord.com/api/v9/channels/{channel_id}/threads/archived/public',
            headers=headers, params={'limit': 50}, timeout=8,
        )
        if archived.status_code == 200:
            for thread in (archived.json() or {}).get('threads', []):
                if isinstance(thread, dict) and str(thread.get('parent_id') or '') == str(channel_id):
                    posts.setdefault(str(thread.get('id')), thread)
        formatted = [{
            'id': str(post.get('id') or ''),
            'name': post.get('name') or 'Bài đăng không có tiêu đề',
            'owner_id': str(post.get('owner_id') or ''),
            'message_count': int(post.get('message_count') or 0),
            'member_count': int(post.get('member_count') or 0),
            'last_message_id': str(post.get('last_message_id') or ''),
            'archived': bool((post.get('thread_metadata') or {}).get('archived')),
        } for post in posts.values()]
        formatted.sort(key=lambda post: (post['archived'], post['id']), reverse=False)
        return jsonify({'success': True, 'posts': formatted})
    except (requests.RequestException, ValueError, TypeError) as e:
        return jsonify({'success': False, 'message': str(e)}), 502


@account_bp.route('/api/discord/channel_messages/<channel_id>', methods=['GET'])
@login_required
def api_discord_channel_messages(channel_id):
    """Lấy danh sách tin nhắn giàu định dạng của channel/DM (hỗ trợ before, after, account_id)."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    before_id = (request.args.get('before') or '').strip()
    after_id = (request.args.get('after') or '').strip()
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400

    try:
        headers = {
            'Authorization': token,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        params = {'limit': 30}
        if before_id:
            params['before'] = before_id
        elif after_id:
            params['after'] = after_id
        res = _DISCORD_HTTP.get(f'https://discord.com/api/v9/channels/{channel_id}/messages', headers=headers, params=params, timeout=8)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        if res.status_code == 200:
            msgs = res.json() if isinstance(res.json(), list) else []
            formatted = []
            for m in reversed(msgs):
                fm = _format_discord_message(m)
                if not fm.get('channel_id'):
                    fm['channel_id'] = str(channel_id)
                formatted.append(fm)
            typers = []
            ephemeral_messages = []
            try:
                from modules.account import gateway_presence
                typers = gateway_presence.get_typers(token, channel_id)
                for e in gateway_presence.get_ephemeral_messages(token, channel_id):
                    fe = _format_discord_message(e)
                    if str(fe.get('channel_id') or '') == str(channel_id):
                        ephemeral_messages.append(fe)
            except Exception:
                pass
            return jsonify({'success': True, 'messages': formatted, 'typers': typers, 'ephemeral_messages': ephemeral_messages})
        return jsonify({'success': False, 'message': f'Discord API trả về {res.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/send_message', methods=['POST'])
@login_required
def api_discord_send_message():
    """Gửi tin nhắn / Reply / Upload file qua Discord REST có Anti-Ban Guard bảo vệ."""
    user_id = session['user_id']
    is_multipart = bool(request.content_type and 'multipart/form-data' in request.content_type)
    if is_multipart:
        channel_id = (request.form.get('channel_id') or '').strip()
        content = (request.form.get('content') or '').strip()
        account_id = request.form.get('account_id')
        reply_to_id = (request.form.get('reply_to_id') or '').strip()
        sticker_ids = []
        poll_data = None
        up_file = request.files.get('file')
    else:
        data = request.get_json(silent=True) or {}
        channel_id = str(data.get('channel_id') or '').strip()
        content = str(data.get('content') or '').strip()
        account_id = data.get('account_id')
        reply_to_id = str(data.get('reply_to_id') or '').strip()
        raw_stickers = data.get('sticker_ids')
        sticker_ids = [str(s).strip() for s in raw_stickers if s] if isinstance(raw_stickers, list) else []
        poll_data = data.get('poll') if isinstance(data.get('poll'), dict) else None
        up_file = None

    if not channel_id or (not content and not up_file and not sticker_ids and not poll_data):
        return jsonify({'success': False, 'message': 'Thiếu channel_id hoặc nội dung/file/sticker/poll gửi'}), 400

    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400

    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429

    try:
        headers = {
            'Authorization': token,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        if not is_multipart:
            if data.get('captcha_key'):
                headers['X-Captcha-Key'] = str(data.get('captcha_key')).strip()
            if data.get('captcha_rqtoken'):
                headers['X-Captcha-Rqtoken'] = str(data.get('captcha_rqtoken')).strip()
        payload = {}
        if content:
            payload['content'] = content
        if sticker_ids:
            payload['sticker_ids'] = sticker_ids[:3]
        if poll_data:
            payload['poll'] = poll_data
        if reply_to_id:
            payload['message_reference'] = {
                'message_id': reply_to_id,
                'channel_id': channel_id,
                'fail_if_not_exists': False,
            }

        if up_file and up_file.filename:
            files = {
                'files[0]': (up_file.filename, up_file.read(), up_file.mimetype or 'application/octet-stream')
            }
            res = _DISCORD_HTTP.post(
                f'https://discord.com/api/v9/channels/{channel_id}/messages',
                headers=headers,
                data={'payload_json': json.dumps(payload)},
                files=files,
                timeout=15,
            )
        else:
            headers['Content-Type'] = 'application/json'
            res = _DISCORD_HTTP.post(
                f'https://discord.com/api/v9/channels/{channel_id}/messages',
                headers=headers,
                json=payload,
                timeout=8,
            )

        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        if res.status_code in (200, 201):
            return jsonify({'success': True, 'message': 'Đã gửi tin nhắn thành công', 'data': _format_discord_message(res.json())})
        cap = _extract_discord_captcha(res, 'Discord yêu cầu bạn xác minh CAPTCHA để gửi tin nhắn.')
        if cap:
            return cap
        return jsonify({'success': False, 'message': f'Lỗi Discord API ({res.status_code})'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/message/<channel_id>/<message_id>', methods=['DELETE', 'PATCH'])
@login_required
def api_discord_manage_message(channel_id, message_id):
    """Xoá hoặc sửa tin nhắn của chính mình trong Discord Lite (qua Anti-Ban Guard)."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    account_id = request.args.get('account_id') or data.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400

    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429

    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    try:
        url = f'https://discord.com/api/v9/channels/{channel_id}/messages/{message_id}'
        if request.method == 'DELETE':
            res = requests.delete(url, headers=headers, timeout=8)
            discord_guard.record_response(token, res.status_code, res.headers, res.text)
            if res.status_code in (200, 204):
                return jsonify({'success': True, 'message': 'Đã xoá tin nhắn'})
            return jsonify({'success': False, 'message': f'Lỗi xoá tin nhắn ({res.status_code})'}), 400
        else:
            new_content = str(data.get('content') or '').strip()
            if not new_content:
                return jsonify({'success': False, 'message': 'Nội dung sửa không được trống'}), 400
            res = requests.patch(url, headers=headers, json={'content': new_content}, timeout=8)
            discord_guard.record_response(token, res.status_code, res.headers, res.text)
            if res.status_code == 200:
                return jsonify({'success': True, 'message': 'Đã sửa tin nhắn', 'data': _format_discord_message(res.json())})
            return jsonify({'success': False, 'message': f'Lỗi sửa tin nhắn ({res.status_code})'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/react/<channel_id>/<message_id>', methods=['POST'])
@login_required
def api_discord_react_message(channel_id, message_id):
    """Thả hoặc gỡ reaction emoji (qua Anti-Ban Guard)."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    emoji = str(data.get('emoji') or '👍').strip()
    remove = bool(data.get('remove', False))
    account_id = data.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400

    allowed, guard_reason = discord_guard.wait_if_needed(token, action='react')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429

    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    try:
        enc_emoji = urllib.parse.quote(emoji, safe=':')
        url = f'https://discord.com/api/v9/channels/{channel_id}/messages/{message_id}/reactions/{enc_emoji}/@me'
        res = requests.delete(url, headers=headers, timeout=8) if remove else requests.put(url, headers=headers, timeout=8)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        if res.status_code in (200, 204):
            return jsonify({'success': True})
        return jsonify({'success': False, 'message': f'Discord API trả về {res.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

@account_bp.route('/api/discord/set_status', methods=['POST'])
@login_required
def api_discord_set_status():
    """Đổi trạng thái hoạt động Discord (online, idle, dnd, invisible) qua Anti-Ban Guard."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    status = str(data.get('status') or '').strip().lower()
    if status not in ('online', 'idle', 'dnd', 'invisible'):
        return jsonify({'success': False, 'message': 'Trạng thái không hợp lệ'}), 400
    account_id = data.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400

    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429

    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    try:
        res = requests.patch(
            'https://discord.com/api/v9/users/@me/settings',
            headers=headers,
            json={'status': status},
            timeout=8,
        )
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        if res.status_code == 200:
            return jsonify({'success': True, 'status': status})
        return jsonify({'success': False, 'message': f'Discord API trả về {res.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/profile', methods=['GET', 'PATCH'])
@login_required
def api_discord_profile():
    """Đọc hoặc cập nhật đầy đủ hồ sơ Discord (@me & @me/profile): avatar, banner,
    avatar decoration, profile effect, theme_colors, bio, pronouns. Trả CAPTCHA về client nếu cần."""
    user_id = session['user_id']
    headers_base = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }

    def _build_available_effects(tok: str = None):
        from modules.account.discord_effects import _extract_effect_urls_from_dict
        by_id = {}
        owned_skus = set()
        if tok:
            try:
                rp_own = _DISCORD_HTTP.get(
                    'https://discord.com/api/v9/users/@me/collectibles-purchases',
                    headers={**headers_base, 'Authorization': tok},
                    timeout=5,
                )
                if rp_own.status_code == 200 and isinstance(rp_own.json(), list):
                    for item in rp_own.json():
                        if isinstance(item, dict):
                            for key in ('sku_id', 'id'):
                                if item.get(key):
                                    owned_skus.add(str(item[key]))
                            pe = item.get('profile_effect') if isinstance(item.get('profile_effect'), dict) else item
                            entry = _extract_effect_urls_from_dict(pe)
                            if entry:
                                entry['owned'] = True
                                eid = str(entry.get('sku_id') or entry.get('id') or '')
                                if eid:
                                    owned_skus.add(eid)
                                    by_id[eid] = entry
            except Exception:
                pass
            try:
                rp_cat = _DISCORD_HTTP.get(
                    'https://discord.com/api/v9/user-profile-effects',
                    headers={**headers_base, 'Authorization': tok},
                    timeout=6,
                )
                if rp_cat.status_code == 200:
                    body = rp_cat.json() or {}
                    cfgs = body.get('profile_effect_configs') if isinstance(body, dict) else (body if isinstance(body, list) else [])
                    for cfg in (cfgs or []):
                        entry = _extract_effect_urls_from_dict(cfg)
                        if not entry:
                            continue
                        eid = str(cfg.get('id') or entry.get('id') or '')
                        sku = str(cfg.get('sku_id') or entry.get('sku_id') or eid)
                        is_own = (eid in owned_skus) or (sku in owned_skus)
                        entry['owned'] = is_own
                        entry['id'] = eid or sku
                        entry['sku_id'] = sku or eid
                        key = entry['id']
                        if key not in by_id or is_own:
                            by_id[key] = entry
            except Exception:
                pass
        raw = load_effects() or {}
        for k, v in raw.items():
            if isinstance(v, dict):
                sk = str(k)
                if sk not in by_id:
                    by_id[sk] = {
                        'id': sk,
                        'sku_id': sk,
                        'title': v.get('title') or f'Effect {sk}',
                        'intro': v.get('intro') or v.get('loop') or '',
                        'loop': v.get('loop') or v.get('intro') or '',
                        'reduced': v.get('reduced') or v.get('loop') or '',
                        'thumbnail': v.get('thumbnail') or v.get('reduced') or v.get('loop') or '',
                        'owned': sk in owned_skus,
                    }
        out = list(by_id.values())
        out.sort(key=lambda x: (0 if x.get('owned') else 1, str(x.get('title') or '').lower()))
        return out[:80]

    if request.method == 'GET':
        account_id = request.args.get('account_id')
        token = _resolve_active_token(user_id, account_id)
        if not token:
            return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
        try:
            res = _DISCORD_HTTP.get(
                'https://discord.com/api/v9/users/@me',
                headers={**headers_base, 'Authorization': token},
                timeout=8,
            )
            discord_guard.record_response(token, res.status_code, res.headers, res.text)
            if res.status_code != 200:
                return jsonify({'success': False, 'message': f'Discord API trả về {res.status_code}'}), 400
            u = res.json() or {}
            uid = str(u.get('id') or '')
            av = u.get('avatar')
            av_ext = 'gif' if str(av or '').startswith('a_') else 'png'
            av_url = f"https://cdn.discordapp.com/avatars/{uid}/{av}.{av_ext}?size=256" if (uid and av) else ''
            dec_asset = (u.get('avatar_decoration_data') or {}).get('asset') or ''
            dec_url = f"https://cdn.discordapp.com/avatar-decoration-presets/{dec_asset}.png?size=160&passthrough=true" if dec_asset else ''
            banner_hash = u.get('banner') or ''
            banner_ext = 'gif' if str(banner_hash).startswith('a_') else 'png'
            banner_url = f"https://cdn.discordapp.com/banners/{uid}/{banner_hash}.{banner_ext}?size=600" if (uid and banner_hash) else ''

            user_prof = {}
            pdata = {}
            try:
                rp = _DISCORD_HTTP.get(
                    f'https://discord.com/api/v9/users/{uid}/profile?type=popout&with_mutual_guilds=false',
                    headers={**headers_base, 'Authorization': token},
                    timeout=6,
                )
                if rp.status_code != 200:
                    rp = _DISCORD_HTTP.get(
                        f'https://discord.com/api/v9/users/{uid}/profile',
                        headers={**headers_base, 'Authorization': token},
                        timeout=6,
                    )
                if rp.status_code == 200:
                    pdata = rp.json() or {}
                    user_prof = pdata.get('user_profile') or {}
            except Exception:
                pass

            p_user = pdata.get('user') if isinstance(pdata.get('user'), dict) else {}
            if not dec_asset:
                dec_asset = (p_user.get('avatar_decoration_data') or {}).get('asset') or ''
                if dec_asset:
                    dec_url = f"https://cdn.discordapp.com/avatar-decoration-presets/{dec_asset}.png?size=160&passthrough=true"
            if not banner_url:
                banner_hash = p_user.get('banner') or user_prof.get('banner') or ''
                banner_ext = 'gif' if str(banner_hash).startswith('a_') else 'png'
                banner_url = f"https://cdn.discordapp.com/banners/{uid}/{banner_hash}.{banner_ext}?size=600" if (uid and banner_hash) else ''

            eff_id, eff_data, frame_id, frame_data = _extract_collectibles_meta(pdata, u, user_prof, token)
            u_col = u.get('collectibles') if isinstance(u.get('collectibles'), dict) else {}
            pu_col = p_user.get('collectibles') if isinstance(p_user.get('collectibles'), dict) else {}
            my_np_asset = (u_col.get('nameplate') or pu_col.get('nameplate') or {}).get('asset') or ''
            my_np_clean = str(my_np_asset).lstrip('/') if my_np_asset else ''
            my_clan = u.get('primary_guild') or p_user.get('primary_guild') or {}
            my_clan_gid = my_clan.get('identity_guild_id') or ''
            my_clan_b = my_clan.get('badge') or ''
            my_badges = [
                {
                    'id': b.get('id') or '',
                    'description': b.get('description') or '',
                    'icon': b.get('icon') or '',
                    'url': f"https://cdn.discordapp.com/badge-icons/{b.get('icon')}.png" if b.get('icon') else '',
                }
                for b in (pdata.get('badges') or []) if isinstance(b, dict) and b.get('icon')
            ]
            my_conns = [
                {'type': c.get('type') or '', 'name': c.get('name') or '', 'verified': bool(c.get('verified'))}
                for c in (pdata.get('connected_accounts') or []) if isinstance(c, dict)
            ]
            my_created_at = ''
            try:
                from datetime import datetime
                ts_ms = (int(uid) >> 22) + 1420070400000
                my_created_at = datetime.fromtimestamp(ts_ms / 1000.0).strftime('%d/%m/%Y')
            except Exception:
                my_created_at = ''

            return jsonify({
                'success': True,
                'profile': {
                    'id': uid,
                    'username': u.get('username') or '',
                    'global_name': u.get('global_name') or '',
                    'email': u.get('email') or '',
                    'phone': u.get('phone') or '',
                    'mfa_enabled': bool(u.get('mfa_enabled')),
                    'verified': bool(u.get('verified')),
                    'premium_type': int(u.get('premium_type') or 0),
                    'bio': user_prof.get('bio') if user_prof.get('bio') is not None else (u.get('bio') or ''),
                    'pronouns': user_prof.get('pronouns') if user_prof.get('pronouns') is not None else (u.get('pronouns') or ''),
                    'accent_color': user_prof.get('accent_color') or u.get('accent_color') or p_user.get('accent_color'),
                    'banner_color': u.get('banner_color') or p_user.get('banner_color') or '',
                    'theme_colors': user_prof.get('theme_colors') or p_user.get('theme_colors') or [],
                    'avatar_url': av_url,
                    'banner_url': banner_url,
                    'avatar_decoration_url': dec_url,
                    'avatar_decoration_asset': dec_asset,
                    'nameplate_static': f"https://cdn.discordapp.com/assets/collectibles/{my_np_clean}static.png" if my_np_clean else '',
                    'nameplate_video': f"https://cdn.discordapp.com/assets/collectibles/{my_np_clean}asset.webm" if my_np_clean else '',
                    'clan_tag': my_clan.get('tag') or '',
                    'clan_badge': my_clan_b,
                    'clan_badge_url': f"https://cdn.discordapp.com/clan-badges/{my_clan_gid}/{my_clan_b}.png?size=16" if (my_clan_gid and my_clan_b) else '',
                    'badges': my_badges,
                    'connected_accounts': my_conns,
                    'created_at': my_created_at,
                    'public_flags': int(u.get('public_flags') or 0),
                    'profile_effect_id': eff_id,
                    'profile_effect_data': eff_data,
                    'profile_frame_id': frame_id,
                    'profile_frame_data': frame_data,
                },
                'available_effects': _build_available_effects(token),
            })
        except Exception as e:
            return jsonify({'success': False, 'message': str(e)}), 500

    data = request.get_json(silent=True) or {}
    account_id = data.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400

    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429

    me_payload = {}
    if 'global_name' in data and data.get('global_name') is not None:
        me_payload['global_name'] = str(data.get('global_name')).strip()
    if data.get('accent_color') is not None and data.get('accent_color') != '':
        try:
            me_payload['accent_color'] = int(data.get('accent_color'))
        except Exception:
            pass
    if data.get('avatar_data_uri'):
        me_payload['avatar'] = str(data.get('avatar_data_uri'))
    if data.get('banner_data_uri'):
        me_payload['banner'] = str(data.get('banner_data_uri'))

    prof_payload = {}
    if 'bio' in data and data.get('bio') is not None:
        prof_payload['bio'] = str(data.get('bio'))
    if 'pronouns' in data and data.get('pronouns') is not None:
        prof_payload['pronouns'] = str(data.get('pronouns')).strip()
    if isinstance(data.get('theme_colors'), list) and len(data.get('theme_colors')) == 2:
        try:
            prof_payload['theme_colors'] = [int(data['theme_colors'][0]), int(data['theme_colors'][1])]
        except Exception:
            pass
    if 'profile_effect_id' in data and data.get('profile_effect_id') is not None:
        eff_val = str(data.get('profile_effect_id')).strip()
        prof_payload['profile_effect_id'] = eff_val if eff_val else None

    req_headers = {
        **headers_base,
        'Authorization': token,
        'Content-Type': 'application/json',
    }
    if data.get('captcha_key'):
        req_headers['X-Captcha-Key'] = str(data.get('captcha_key')).strip()
    if data.get('captcha_rqtoken'):
        req_headers['X-Captcha-Rqtoken'] = str(data.get('captcha_rqtoken')).strip()

    def _captcha_resp(body_dict):
        return jsonify({
            'success': False,
            'captcha_required': True,
            'captcha_service': body_dict.get('captcha_service') or 'hcaptcha',
            'captcha_sitekey': body_dict.get('captcha_sitekey') or '',
            'captcha_rqdata': body_dict.get('captcha_rqdata') or '',
            'captcha_rqtoken': body_dict.get('captcha_rqtoken') or '',
            'message': 'Discord yêu cầu bạn xác minh CAPTCHA để lưu thay đổi.'
        }), 400

    try:
        latest_me = {}
        if me_payload:
            res = requests.patch('https://discord.com/api/v9/users/@me', headers=req_headers, json=me_payload, timeout=10)
            discord_guard.record_response(token, res.status_code, res.headers, res.text)
            body = res.json() if res.content else {}
            if res.status_code == 400 and isinstance(body, dict) and (body.get('captcha_sitekey') or body.get('captcha_key')):
                return _captcha_resp(body)
            if res.status_code != 200:
                return jsonify({'success': False, 'message': (body.get('message') if isinstance(body, dict) else '') or f'Discord API trả về {res.status_code}'}), 400
            latest_me = body if isinstance(body, dict) else {}

        if prof_payload:
            rp = requests.patch('https://discord.com/api/v9/users/@me/profile', headers=req_headers, json=prof_payload, timeout=10)
            discord_guard.record_response(token, rp.status_code, rp.headers, rp.text)
            pbody = rp.json() if rp.content else {}
            if rp.status_code == 400 and isinstance(pbody, dict) and 'profile_effect_id' in prof_payload and not (pbody.get('captcha_sitekey') or pbody.get('captcha_key')):
                alt_payload = {k: v for k, v in prof_payload.items() if k != 'profile_effect_id'}
                eff_v = prof_payload['profile_effect_id']
                alt_payload['profile_effect'] = {'sku_id': eff_v} if eff_v else None
                rp = requests.patch('https://discord.com/api/v9/users/@me/profile', headers=req_headers, json=alt_payload, timeout=10)
                discord_guard.record_response(token, rp.status_code, rp.headers, rp.text)
                pbody = rp.json() if rp.content else {}
            if rp.status_code == 400 and isinstance(pbody, dict) and (pbody.get('captcha_sitekey') or pbody.get('captcha_key')):
                return _captcha_resp(pbody)
            if rp.status_code != 200:
                return jsonify({'success': False, 'message': (pbody.get('message') if isinstance(pbody, dict) else '') or f'Discord Profile API trả về {rp.status_code}'}), 400

        uid = str(latest_me.get('id') or '')
        av = latest_me.get('avatar')
        av_url = f"https://cdn.discordapp.com/avatars/{uid}/{av}.png?size=256" if (uid and av) else ''
        disp_name = latest_me.get('global_name') or latest_me.get('username') or me_payload.get('global_name') or ''
        if disp_name or av_url:
            with get_db() as conn:
                if av_url and disp_name:
                    conn.execute('UPDATE users SET discord_username = ?, discord_avatar = ? WHERE id = ? AND discord_token = ?', (disp_name, av_url, user_id, token))
                    conn.execute('UPDATE discord_accounts SET discord_username = ?, discord_avatar = ? WHERE user_id = ? AND token = ?', (disp_name, av_url, user_id, token))
                elif disp_name:
                    conn.execute('UPDATE users SET discord_username = ? WHERE id = ? AND discord_token = ?', (disp_name, user_id, token))
                    conn.execute('UPDATE discord_accounts SET discord_username = ? WHERE user_id = ? AND token = ?', (disp_name, user_id, token))
                conn.commit()
        return jsonify({'success': True, 'profile': {'id': uid, 'global_name': disp_name, 'avatar_url': av_url}})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/guild_members/<guild_id>', methods=['GET'])
@login_required
def api_discord_guild_members(guild_id):
    """Lấy danh sách thành viên Server đầy đủ (Role Groups, Online, Apps, Offline) qua Gateway Opcode 14 + UserBot."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    channel_id = (request.args.get('channel_id') or '').strip()
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'members': [], 'groups': []})

    members = []
    groups = []
    # 1) Primary: Discord Gateway Opcode 14 lazy guild subscription (full online + offline + role groups)
    try:
        from modules.account import gateway_presence
        sub = gateway_presence.subscribe_guild(token, guild_id, channel_id=channel_id, wait_sec=1.35)
        if sub and isinstance(sub, dict):
            members = sub.get('members') or []
            groups = sub.get('groups') or []
    except Exception:
        pass

    # 2) Fallback: Live UserBot cache nếu Gateway vừa khởi tạo
    if not members:
        try:
            from apps.user_discord.core import runtime
            bot = runtime.get_live(token) if runtime.is_live(token) else None
            if bot and not bot.is_closed():
                guild = bot.get_guild(int(guild_id))
                if guild:
                    pres_map = _get_live_presence_map(token)
                    st_rank = {'online': 0, 'idle': 1, 'dnd': 2, 'offline': 3}
                    raw_m = list(getattr(guild, 'members', []) or [])
                    for m in raw_m:
                        mid = str(getattr(m, 'id', '') or '')
                        info = pres_map.get(mid, {'status': 'offline', 'activity': '', 'activity_type': ''})
                        av = str(m.display_avatar.url) if getattr(m, 'display_avatar', None) else ''
                        dec = ''
                        try:
                            if getattr(m, 'avatar_decoration', None):
                                dec = str(m.avatar_decoration.url)
                        except Exception:
                            pass
                        top_role = getattr(m, 'top_role', None)
                        role_color = f"#{top_role.color.value:06x}" if (top_role and getattr(top_role, 'color', None) and top_role.color.value) else ''
                        members.append({
                            'id': mid,
                            'name': getattr(m, 'display_name', '') or getattr(m, 'name', 'User'),
                            'avatar': av,
                            'decoration': dec,
                            'bot': bool(getattr(m, 'bot', False)),
                            'status': info['status'],
                            'activity': info['activity'],
                            'activity_type': info['activity_type'],
                            'role_color': role_color,
                            'group_id': 'offline' if info['status'] == 'offline' else 'online',
                        })
                    members.sort(key=lambda x: (0 if x['activity'] else 1, st_rank.get(x['status'], 3), x['name'].lower()))
                    members = members[:150]
        except Exception:
            pass
    return jsonify({'success': True, 'members': members, 'groups': groups})


@account_bp.route('/api/discord/create_guild', methods=['POST'])
@login_required
def api_discord_create_guild():
    """Tạo máy chủ Discord mới qua Anti-Ban Guard (hỗ trợ CAPTCHA passthrough nếu Discord yêu cầu)."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    name = str(data.get('name') or '').strip()
    if len(name) < 2 or len(name) > 100:
        return jsonify({'success': False, 'message': 'Tên Server phải từ 2 đến 100 ký tự'}), 400
    account_id = data.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400

    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429

    payload = {'name': name}
    if data.get('icon_data_uri'):
        payload['icon'] = str(data.get('icon_data_uri'))
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    if data.get('captcha_key'):
        headers['X-Captcha-Key'] = str(data.get('captcha_key')).strip()
    if data.get('captcha_rqtoken'):
        headers['X-Captcha-Rqtoken'] = str(data.get('captcha_rqtoken')).strip()

    try:
        res = _DISCORD_HTTP.post('https://discord.com/api/v9/guilds', headers=headers, json=payload, timeout=10)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        body = res.json() if res.content else {}
        if res.status_code in (200, 201):
            gid = str(body.get('id') or '')
            gicon = body.get('icon')
            return jsonify({
                'success': True,
                'guild': {
                    'id': gid,
                    'name': body.get('name', name),
                    'icon': f"https://cdn.discordapp.com/icons/{gid}/{gicon}.png?size=64" if gicon else ''
                }
            })
        if res.status_code == 400 and isinstance(body, dict) and (body.get('captcha_sitekey') or body.get('captcha_key')):
            return jsonify({
                'success': False,
                'captcha_required': True,
                'captcha_service': body.get('captcha_service') or 'hcaptcha',
                'captcha_sitekey': body.get('captcha_sitekey') or '',
                'captcha_rqdata': body.get('captcha_rqdata') or '',
                'captcha_rqtoken': body.get('captcha_rqtoken') or '',
                'message': 'Discord yêu cầu xác minh CAPTCHA để tạo Server mới.'
            }), 400
        return jsonify({'success': False, 'message': (body.get('message') if isinstance(body, dict) else '') or f'Discord API trả về {res.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/user_profile/<target_id>', methods=['GET'])
@login_required
def api_discord_target_user_profile(target_id):
    """Lấy đầy đủ Profile (Avatar Decor, Banner, Profile Effect APNG, Nameplate WebM, Bio, Clan, Mutuals) của 1 người dùng Discord."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400

    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    u_data = {}
    u_prof = {}
    pdata = {}
    mutual_guilds = []
    mutual_friends_cnt = None
    try:
        rp = _DISCORD_HTTP.get(
            f'https://discord.com/api/v9/users/{target_id}/profile?with_mutual_guilds=true&with_mutual_friends_count=true',
            headers=headers,
            timeout=6,
        )
        if rp.status_code == 200:
            pdata = rp.json() or {}
            u_data = pdata.get('user') or {}
            u_prof = pdata.get('user_profile') or {}
            mutual_guilds = pdata.get('mutual_guilds') or []
            mutual_friends_cnt = pdata.get('mutual_friends_count')
        else:
            ru = _DISCORD_HTTP.get(f'https://discord.com/api/v9/users/{target_id}', headers=headers, timeout=6)
            if ru.status_code == 200:
                u_data = ru.json() or {}
            else:
                return jsonify({'success': False, 'message': f'Discord API trả về {ru.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

    uid = str(u_data.get('id') or target_id)
    av = u_data.get('avatar') or ''
    av_ext = 'gif' if str(av).startswith('a_') else 'png'
    av_url = f"https://cdn.discordapp.com/avatars/{uid}/{av}.{av_ext}?size=256" if (uid and av) else "https://cdn.discordapp.com/embed/avatars/0.png"
    dec_asset = (u_data.get('avatar_decoration_data') or {}).get('asset') or ''
    dec_url = f"https://cdn.discordapp.com/avatar-decoration-presets/{dec_asset}.png?size=160&passthrough=true" if dec_asset else ''
    banner_hash = u_data.get('banner') or u_prof.get('banner') or ''
    banner_ext = 'gif' if str(banner_hash).startswith('a_') else 'png'
    banner_url = f"https://cdn.discordapp.com/banners/{uid}/{banner_hash}.{banner_ext}?size=600" if (uid and banner_hash) else ''
    np_asset = ((u_data.get('collectibles') or {}).get('nameplate') or {}).get('asset') or ''
    np_clean = str(np_asset).lstrip('/') if np_asset else ''
    eff_id, eff_data, frame_id, frame_data = _extract_collectibles_meta(pdata, u_data, u_prof, token)

    # Enrich mutual guilds with name & icon from user's guild cache
    guilds_map = {}
    if mutual_guilds:
        import time as _time, hashlib as _hashlib
        th_g = _hashlib.sha256(token.encode('utf-8', 'ignore')).hexdigest()[:16]
        c_entry = _USER_GUILDS_CACHE.get(th_g)
        if not c_entry or (_time.time() - c_entry.get('ts', 0)) > 120:
            try:
                rg = _DISCORD_HTTP.get('https://discord.com/api/v9/users/@me/guilds', headers=headers, timeout=6)
                if rg.status_code == 200 and isinstance(rg.json(), list):
                    gmap = {}
                    for g in rg.json():
                        gid_s = str(g.get('id') or '')
                        gic = g.get('icon')
                        if gid_s:
                            gmap[gid_s] = {
                                'name': g.get('name') or f'Server {gid_s[:6]}',
                                'icon': f"https://cdn.discordapp.com/icons/{gid_s}/{gic}.png?size=64" if gic else ''
                            }
                    _USER_GUILDS_CACHE[th_g] = {'ts': _time.time(), 'map': gmap}
                    guilds_map = gmap
            except Exception:
                pass
        else:
            guilds_map = c_entry.get('map') or {}

    live_pmap = _get_live_presence_map(token)
    live_info = live_pmap.get(uid) or {}

    badges_list = [
        {
            'id': b.get('id') or '',
            'description': b.get('description') or '',
            'icon': b.get('icon') or '',
            'url': f"https://cdn.discordapp.com/badge-icons/{b.get('icon')}.png" if b.get('icon') else '',
        }
        for b in (pdata.get('badges') or []) if isinstance(b, dict) and b.get('icon')
    ]
    conn_list = [
        {'type': c.get('type') or '', 'name': c.get('name') or '', 'verified': bool(c.get('verified'))}
        for c in (pdata.get('connected_accounts') or []) if isinstance(c, dict)
    ]
    pg = u_data.get('primary_guild') or {}
    pg_gid = pg.get('identity_guild_id') or ''
    pg_b = pg.get('badge') or ''
    clan_badge_url = f"https://cdn.discordapp.com/clan-badges/{pg_gid}/{pg_b}.png?size=16" if (pg_gid and pg_b) else ''

    created_at = ''
    try:
        from datetime import datetime
        ts_ms = (int(uid) >> 22) + 1420070400000
        created_at = datetime.fromtimestamp(ts_ms / 1000.0).strftime('%d/%m/%Y')
    except Exception:
        created_at = ''

    return jsonify({
        'success': True,
        'profile': {
            'id': uid,
            'username': u_data.get('username') or '',
            'global_name': u_data.get('global_name') or u_data.get('username') or 'Discord User',
            'avatar_url': av_url,
            'avatar_decoration_url': dec_url,
            'banner_url': banner_url,
            'banner_color': u_data.get('banner_color') or '',
            'accent_color': u_prof.get('accent_color') or u_data.get('accent_color'),
            'theme_colors': u_prof.get('theme_colors') or [],
            'bio': u_prof.get('bio') if u_prof.get('bio') is not None else (u_data.get('bio') or ''),
            'pronouns': u_prof.get('pronouns') or '',
            'clan_tag': pg.get('tag') or '',
            'clan_badge_url': clan_badge_url,
            'badges': badges_list,
            'connected_accounts': conn_list,
            'nameplate_static': f"https://cdn.discordapp.com/assets/collectibles/{np_clean}static.png" if np_clean else '',
            'nameplate_video': f"https://cdn.discordapp.com/assets/collectibles/{np_clean}asset.webm" if np_clean else '',
            'profile_effect_id': eff_id,
            'profile_effect_data': eff_data,
            'profile_frame_id': frame_id,
            'profile_frame_data': frame_data,
            'mutual_guilds_count': len(mutual_guilds),
            'mutual_guilds': [
                {
                    'id': str(mg.get('id') or ''),
                    'nick': mg.get('nick') or '',
                    'name': (guilds_map.get(str(mg.get('id') or '')) or {}).get('name') or f"Server {str(mg.get('id') or '')[:8]}",
                    'icon': (guilds_map.get(str(mg.get('id') or '')) or {}).get('icon') or '',
                }
                for mg in mutual_guilds[:12] if isinstance(mg, dict)
            ],
            'mutual_friends_count': mutual_friends_cnt,
            'status': live_info.get('status') or 'offline',
            'activity': live_info.get('activity') or '',
            'activity_type': live_info.get('activity_type') or '',
            'created_at': created_at,
        }
    })


_CURATED_DISCOVER_GUILDS = [
    {'id': '662267976984297473', 'name': 'Midjourney', 'category': 'science', 'verified': True, 'invite': 'midjourney',
     'description': 'The official server for Midjourney, a text-to-image AI where your imagination is the only limit.',
     'online': 669432, 'members': 18069689,
     'icon': 'https://cdn.discordapp.com/icons/662267976984297473/39127f66094d1e2d393593a7562f9d5a.png?size=128',
     'splash': 'https://cdn.discordapp.com/discovery-splashes/662267976984297473/1a4a2b5dc0402f59e0de63291940f92b.jpg?size=600'},
    {'id': '1191019036094058516', 'name': 'Marvel Rivals', 'category': 'gaming', 'verified': True, 'invite': 'marvelrivals',
     'description': 'The official Discord server for Marvel Rivals. Find the latest news and discuss the game!',
     'online': 623072, 'members': 4613700,
     'icon': 'https://cdn.discordapp.com/embed/avatars/1.png',
     'splash': 'https://images.unsplash.com/photo-1612287230202-1ff1d85d1bdf?auto=format&fit=crop&w=600&q=70'},
    {'id': '302094807046684672', 'name': 'MINECRAFT', 'category': 'gaming', 'verified': True, 'invite': 'minecraft',
     'description': 'The official Minecraft Discord! Find players, share builds, and explore blocky worlds.',
     'online': 430862, 'members': 4428641,
     'icon': 'https://cdn.discordapp.com/icons/302094807046684672/a_662a42f0180fd0318ee6f57d4d25343f.png?size=128',
     'splash': 'https://images.unsplash.com/photo-1587573089734-09cb69c0f2b4?auto=format&fit=crop&w=600&q=70'},
    {'id': '995965664734957638', 'name': 'Honkai: Star Rail Official', 'category': 'gaming', 'verified': True, 'invite': 'honkaistarrail',
     'description': 'Honkai: Star Rail is a space fantasy RPG by HoYoverse. Hop aboard the Astral Express!',
     'online': 405271, 'members': 1845725,
     'icon': 'https://cdn.discordapp.com/embed/avatars/2.png',
     'splash': 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=70'},
    {'id': '522681957373575168', 'name': 'Genshin Impact Official', 'category': 'gaming', 'verified': True, 'invite': 'genshinimpact',
     'description': 'Step into Teyvat, a vast world teeming with life and flowing with elemental energy.',
     'online': 518240, 'members': 2150400,
     'icon': 'https://cdn.discordapp.com/embed/avatars/3.png',
     'splash': 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=600&q=70'},
    {'id': '679875946597056683', 'name': 'VALORANT', 'category': 'gaming', 'verified': True, 'invite': 'valorant',
     'description': 'The official VALORANT Discord server. Squad up, discuss tactics, and watch VCT!',
     'online': 285100, 'members': 1620900,
     'icon': 'https://cdn.discordapp.com/embed/avatars/4.png',
     'splash': 'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=600&q=70'},
    {'id': '267624335836053506', 'name': 'Python', 'category': 'education', 'verified': True, 'invite': 'python',
     'description': 'Community for the Python programming language — help channels, async, web, AI/ML and events.',
     'online': 95400, 'members': 415800,
     'icon': 'https://cdn.discordapp.com/embed/avatars/5.png',
     'splash': 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=600&q=70'},
    {'id': '613425648685547541', 'name': 'Discord Developers', 'category': 'science', 'verified': True, 'invite': 'discord-developers',
     'description': 'Official server for bot builders, SDK creators, RPC & Gateway hackers on Discord.',
     'online': 72300, 'members': 320100,
     'icon': 'https://cdn.discordapp.com/embed/avatars/0.png',
     'splash': 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=600&q=70'},
]


@account_bp.route('/api/discord/discover', methods=['GET'])
@login_required
def api_discord_discover():
    """Khám phá cộng đồng công khai trên Discord (Discovery API + curated fallback)."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    category = str(request.args.get('category') or 'all').strip().lower()
    query = str(request.args.get('q') or '').strip()
    token = _resolve_active_token(user_id, account_id)

    cat_id_map = {'gaming': 1, 'music': 2, 'education': 3, 'science': 5, 'entertainment': 14}
    guilds_out = []
    source = 'curated'

    if token and not token.startswith('fake_'):
        headers = {
            'Authorization': token,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        try:
            if query:
                res = _DISCORD_HTTP.get(
                    'https://discord.com/api/v9/discovery/search',
                    headers=headers,
                    params={'query': query, 'limit': 24},
                    timeout=6,
                )
            else:
                params = {'limit': 24}
                if category in cat_id_map:
                    params['categories'] = cat_id_map[category]
                res = _DISCORD_HTTP.get(
                    'https://discord.com/api/v9/discoverable-guilds',
                    headers=headers,
                    params=params,
                    timeout=6,
                )
            if res.status_code == 200:
                body = res.json() or {}
                raw_list = body.get('guilds') or (body if isinstance(body, list) else [])
                for g in raw_list[:24]:
                    if not isinstance(g, dict) or not g.get('id'):
                        continue
                    gid = str(g['id'])
                    ic = g.get('icon') or ''
                    sp = g.get('discovery_splash') or g.get('splash') or g.get('banner') or ''
                    splash_url = ''
                    if sp and g.get('discovery_splash'):
                        splash_url = f"https://cdn.discordapp.com/discovery-splashes/{gid}/{sp}.jpg?size=600"
                    elif sp and g.get('splash'):
                        splash_url = f"https://cdn.discordapp.com/splashes/{gid}/{sp}.jpg?size=600"
                    elif sp and g.get('banner'):
                        splash_url = f"https://cdn.discordapp.com/banners/{gid}/{sp}.jpg?size=600"
                    feats = g.get('features') or []
                    guilds_out.append({
                        'id': gid,
                        'name': g.get('name') or 'Community',
                        'description': g.get('description') or '',
                        'icon': f"https://cdn.discordapp.com/icons/{gid}/{ic}.png?size=128" if ic else 'https://cdn.discordapp.com/embed/avatars/0.png',
                        'splash': splash_url,
                        'online': int(g.get('approximate_presence_count') or 0),
                        'members': int(g.get('approximate_member_count') or 0),
                        'verified': ('VERIFIED' in feats) or ('PARTNERED' in feats),
                        'invite': g.get('vanity_url_code') or '',
                        'category': category,
                    })
                if guilds_out:
                    source = 'discord'
        except Exception:
            pass

    if not guilds_out:
        ql = query.lower()
        for item in _CURATED_DISCOVER_GUILDS:
            if category not in ('', 'all', 'home') and item.get('category') != category:
                continue
            if ql and ql not in item['name'].lower() and ql not in item['description'].lower():
                continue
            guilds_out.append(dict(item))

    return jsonify({'success': True, 'guilds': guilds_out, 'source': source})


@account_bp.route('/api/discord/join_invite', methods=['POST'])
@login_required
def api_discord_join_invite():
    """Tham gia máy chủ Discord bằng mã hoặc link lời mời (Anti-Ban Guard + CAPTCHA passthrough)."""
    import re as _re
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    raw_inv = str(data.get('invite') or '').strip()
    m = _re.search(r'(?:discord\.gg/|discord\.com/invite/)([A-Za-z0-9-]+)', raw_inv)
    code = m.group(1) if m else _re.sub(r'[^A-Za-z0-9-]', '', raw_inv)
    if not code:
        return jsonify({'success': False, 'message': 'Mã hoặc link lời mời không hợp lệ'}), 400

    token = _resolve_active_token(user_id, data.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400

    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429

    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    if data.get('captcha_key'):
        headers['X-Captcha-Key'] = str(data.get('captcha_key')).strip()
    if data.get('captcha_rqtoken'):
        headers['X-Captcha-Rqtoken'] = str(data.get('captcha_rqtoken')).strip()

    try:
        res = _DISCORD_HTTP.post(f'https://discord.com/api/v9/invites/{code}', headers=headers, json={}, timeout=10)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        body = res.json() if res.content else {}
        if res.status_code in (200, 201):
            gobj = body.get('guild') or {}
            return jsonify({
                'success': True,
                'guild_id': str(gobj.get('id') or ''),
                'guild_name': gobj.get('name') or code,
                'message': f"Đã tham gia máy chủ {gobj.get('name') or code}!"
            })
        if res.status_code == 400 and isinstance(body, dict) and (body.get('captcha_sitekey') or body.get('captcha_key')):
            return jsonify({
                'success': False,
                'captcha_required': True,
                'captcha_service': body.get('captcha_service') or 'hcaptcha',
                'captcha_sitekey': body.get('captcha_sitekey') or '',
                'captcha_rqdata': body.get('captcha_rqdata') or '',
                'captcha_rqtoken': body.get('captcha_rqtoken') or '',
                'message': 'Discord yêu cầu xác minh CAPTCHA để tham gia máy chủ.'
            }), 400
        return jsonify({'success': False, 'message': (body.get('message') if isinstance(body, dict) else '') or f'Discord API trả về {res.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/gifs', methods=['GET'])
@login_required
def api_discord_gifs():
    """Tìm kiếm hoặc lấy GIF thịnh hành (Discord API + Tenor Fallback siêu ổn định)."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    q = str(request.args.get('q') or '').strip()
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'gifs': []})
    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }

    def _media_url(value):
        if isinstance(value, dict):
            return str(value.get('url') or '')
        return str(value or '')

    def _video_url(item):
        for key in ('nanomp4', 'tinymp4', 'mp4', 'loopedmp4', 'webm', 'mp4_src', 'webm_src', 'video', 'src', 'gif_src'):
            candidate = _media_url(item.get(key))
            if candidate.lower().split('?')[0].endswith(('.mp4', '.webm')):
                return candidate
        return ''

    gifs = []
    # 1. Thử Discord GIF Endpoint trước (ưu tiên .gif/.webp để render mượt)
    try:
        if q:
            enc_q = urllib.parse.quote(q)
            url = f'https://discord.com/api/v9/gifs/search?q={enc_q}&media_format=mp4&provider=tenor&locale=vi&limit=24'
            res = _DISCORD_HTTP.get(url, headers=headers, timeout=5)
            if res.status_code == 200 and isinstance(res.json(), list):
                for g in res.json()[:24]:
                    gif_src = g.get('gif_src') or g.get('src') or g.get('url') or ''
                    if gif_src:
                        preview_src = _media_url(g.get('preview') or g.get('preview_src'))
                        gifs.append({
                            'id': str(g.get('id') or ''),
                            'title': g.get('title') or q,
                            'url': g.get('url') or gif_src,
                            'preview': preview_src,
                            'video': _video_url(g),
                        })
        else:
            url = 'https://discord.com/api/v9/gifs/trending?provider=tenor&locale=vi&media_format=mp4'
            res = _DISCORD_HTTP.get(url, headers=headers, timeout=5)
            if res.status_code == 200:
                body = res.json()
                raw_gifs = body.get('gifs') if isinstance(body, dict) else (body if isinstance(body, list) else [])
                for g in (raw_gifs or [])[:24]:
                    gif_src = g.get('gif_src') or g.get('src') or g.get('url') or ''
                    if gif_src:
                        preview_src = _media_url(g.get('preview') or g.get('preview_src'))
                        gifs.append({
                            'id': str(g.get('id') or ''),
                            'title': g.get('title') or 'Trending',
                            'url': g.get('url') or gif_src,
                            'preview': preview_src,
                            'video': _video_url(g),
                        })
    except Exception:
        pass

    # 2. Fallback tự động qua Tenor Public API nếu Discord chặn/trả rỗng
    if not gifs:
        try:
            tenor_url = (
                f'https://g.tenor.com/v1/search?q={urllib.parse.quote(q)}&key=LIVDSRZULELA&limit=24&media_filter=minimal'
                if q else
                'https://g.tenor.com/v1/trending?key=LIVDSRZULELA&limit=24&media_filter=minimal'
            )
            tr = _DISCORD_HTTP.get(tenor_url, timeout=5)
            if tr.status_code == 200:
                results = (tr.json() or {}).get('results') or []
                for item in results[:24]:
                    media = (item.get('media') or [{}])[0]
                    gif_obj = media.get('gif') or {}
                    preview_obj = media.get('preview') or media.get('nanogif') or media.get('tinygif') or gif_obj
                    preview_url = _media_url(preview_obj)
                    gif_url = _media_url(gif_obj)
                    video_url = _video_url(media)
                    if preview_url or gif_url or video_url:
                        gifs.append({
                            'id': str(item.get('id') or ''),
                            'title': item.get('title') or q or 'GIF',
                            'url': item.get('itemurl') or gif_url or video_url or preview_url,
                            'preview': preview_url,
                            'video': video_url if video_url.lower().split('?')[0].endswith(('.mp4', '.webm')) else '',
                        })
        except Exception:
            pass
    return jsonify({'success': True, 'gifs': gifs})


@account_bp.route('/api/discord/stickers', methods=['GET'])
@login_required
def api_discord_stickers():
    """Lấy Sticker Server hiện tại, các Server khác và Standard Discord Sticker Packs kèm quyền Nitro."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    guild_id = str(request.args.get('guild_id') or '').strip()
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'packs': [], 'has_nitro': False, 'premium_type': 0})
    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    prem_type, has_nitro = _get_user_nitro_status(token)

    def _format_sticker(sticker, include_availability=False):
        sticker_id = str(sticker.get('id') or '')
        format_type = int(sticker.get('format_type') or 1)
        extension = 'gif' if format_type == 4 else ('png' if format_type in (1, 2, 3) else 'webp')
        return {
            'id': sticker_id,
            'name': sticker.get('name') or 'Sticker',
            'format_type': format_type,
            'is_lottie': format_type == 3,
            'lottie_url': f"/api/discord/sticker_lottie/{sticker_id}" if format_type == 3 else '',
            'url': f"https://media.discordapp.net/stickers/{sticker_id}.{extension}?size=160",
            'available': bool(sticker.get('available', True)) if include_availability else True,
        }

    def _get_guild_sticker_packs():
        out = []
        guilds_to_fetch = []
        try:
            rg = _DISCORD_HTTP.get('https://discord.com/api/v9/users/@me/guilds', headers=headers, timeout=5)
            g_list = rg.json() if (rg.status_code == 200 and isinstance(rg.json(), list)) else []
            g_map = {str(g.get('id')): g for g in g_list if g.get('id')}
            if guild_id:
                guilds_to_fetch.append(g_map.get(guild_id, {'id': guild_id, 'name': 'Server hiện tại', 'icon': ''}))
            for g in g_list:
                if len(guilds_to_fetch) >= 4:
                    break
                gid = str(g.get('id') or '')
                if gid and gid != guild_id:
                    guilds_to_fetch.append(g)
        except Exception:
            if guild_id:
                guilds_to_fetch.append({'id': guild_id, 'name': 'Server hiện tại', 'icon': ''})

        for g in guilds_to_fetch:
            gid = str(g.get('id') or '')
            if not gid:
                continue
            try:
                response = _DISCORD_HTTP.get(f'https://discord.com/api/v9/guilds/{gid}/stickers', headers=headers, timeout=5)
                stickers = response.json() if response.status_code == 200 else []
                if isinstance(stickers, list) and stickers:
                    gicon = g.get('icon') or ''
                    out.append({
                        'id': f'guild_{gid}',
                        'guild_id': gid,
                        'name': g.get('name') or 'Server Stickers',
                        'guild_icon': f"https://cdn.discordapp.com/icons/{gid}/{gicon}.png?size=64" if gicon else '',
                        'stickers': [_format_sticker(sticker, include_availability=True) for sticker in stickers if sticker.get('id')],
                    })
            except Exception:
                continue
        return out

    def _get_standard_sticker_packs():
        response = _DISCORD_HTTP.get(
            'https://discord.com/api/v9/sticker-packs',
            headers=headers,
            timeout=6,
        )
        if response.status_code != 200:
            return []
        body = response.json() or {}
        raw_packs = body.get('sticker_packs') if isinstance(body, dict) else (body if isinstance(body, list) else [])
        packs = []
        for pack in (raw_packs or [])[:12]:
            stickers = [
                _format_sticker(sticker)
                for sticker in (pack.get('stickers') or [])[:16]
                if sticker.get('id')
            ]
            if stickers:
                packs.append({
                    'id': str(pack.get('id') or ''),
                    'guild_id': '',
                    'name': pack.get('name') or 'Discord Pack',
                    'guild_icon': '',
                    'stickers': stickers,
                })
        return packs

    packs = []
    with ThreadPoolExecutor(max_workers=2) as pool:
        guild_future = pool.submit(_get_guild_sticker_packs)
        standard_future = pool.submit(_get_standard_sticker_packs)
        try:
            packs.extend(guild_future.result() or [])
        except Exception:
            logging.getLogger(__name__).exception('Failed to load guild stickers')
        try:
            packs.extend(standard_future.result() or [])
        except Exception:
            logging.getLogger(__name__).exception('Failed to load standard Discord sticker packs')
    return jsonify({'success': True, 'packs': packs, 'has_nitro': has_nitro, 'premium_type': prem_type})


@account_bp.route('/api/discord/sticker_lottie/<sticker_id>', methods=['GET'])
@login_required
def api_discord_sticker_lottie(sticker_id):
    """Proxy & cache JSON hoạt ảnh Lottie cho Sticker Discord format_type=3."""
    sid = str(sticker_id or '').strip()
    if not sid.isdigit():
        return jsonify({'success': False, 'message': 'Sticker ID không hợp lệ'}), 400
    cached = _LOTTIE_CACHE.get(sid)
    if cached is not None:
        return Response(cached, mimetype='application/json', headers={'Cache-Control': 'public, max-age=86400'})
    ua = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    for url in (f'https://discord.com/stickers/{sid}.json', f'https://cdn.discordapp.com/stickers/{sid}.json'):
        try:
            r = _DISCORD_HTTP.get(url, headers=ua, timeout=6)
            if r.status_code == 200 and r.text.lstrip().startswith('{'):
                raw_bytes = r.content
                if len(_LOTTIE_CACHE) >= 200:
                    _LOTTIE_CACHE.pop(next(iter(_LOTTIE_CACHE)), None)
                _LOTTIE_CACHE[sid] = raw_bytes
                return Response(raw_bytes, mimetype='application/json', headers={'Cache-Control': 'public, max-age=86400'})
        except Exception:
            continue
    return jsonify({'success': False, 'message': 'Không tìm thấy dữ liệu Lottie sticker'}), 404


@account_bp.route('/api/discord/emojis', methods=['GET'])
@login_required
def api_discord_emojis():
    """Lấy Custom Emojis của Server hiện tại."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    guild_id = str(request.args.get('guild_id') or '').strip()
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'emojis': [], 'message': 'Chưa liên kết token Discord'}), 400
    if not guild_id:
        return jsonify({'success': False, 'emojis': [], 'message': 'Thiếu guild_id'}), 400
    emojis = []
    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    try:
        res = _DISCORD_HTTP.get(f'https://discord.com/api/v9/guilds/{guild_id}/emojis', headers=headers, timeout=6)
        if res.status_code != 200:
            return jsonify({'success': False, 'emojis': [], 'message': f'Discord API trả về {res.status_code} khi tải Emoji'}), 400
        raw_emojis = res.json()
        if not isinstance(raw_emojis, list):
            return jsonify({'success': False, 'emojis': [], 'message': 'Discord trả về dữ liệu Emoji không hợp lệ'}), 502
        for em in raw_emojis:
            eid = str(em.get('id') or '')
            ename = em.get('name') or 'emoji'
            if not eid:
                continue
            anim = bool(em.get('animated'))
            emojis.append({
                'id': eid,
                'name': ename,
                'animated': anim,
                'url': f"https://cdn.discordapp.com/emojis/{eid}.{'gif' if anim else 'webp'}?size=48",
                'code': f"<{'a' if anim else ''}:{ename}:{eid}>"
            })
    except (requests.RequestException, ValueError) as e:
        return jsonify({'success': False, 'emojis': [], 'message': str(e)}), 502
    return jsonify({'success': True, 'emojis': emojis})


@account_bp.route('/api/discord/all_emojis', methods=['GET'])
@login_required
def api_discord_all_emojis():
    """Lấy Custom Emojis từ Server hiện tại + tối đa 25 Server của tài khoản (cache 5 phút)."""
    import hashlib
    import time as _time
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    guild_id = str(request.args.get('guild_id') or '').strip()
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'groups': []})
    th = hashlib.sha256(token.encode('utf-8')).hexdigest()[:16]
    cache_key = (th, guild_id)
    cached = _ALL_EMOJIS_CACHE.get(cache_key)
    prem_type, has_nitro = _get_user_nitro_status(token)
    if cached and (_time.time() - cached[0]) < 300:
        return jsonify({'success': True, 'groups': cached[1], 'has_nitro': has_nitro, 'premium_type': prem_type})
    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    targets = []
    try:
        rg = _DISCORD_HTTP.get('https://discord.com/api/v9/users/@me/guilds', headers=headers, timeout=6)
        guilds_list = rg.json() if (rg.status_code == 200 and isinstance(rg.json(), list)) else []
        g_map = {str(g.get('id')): g for g in guilds_list if g.get('id')}
        if guild_id:
            g0 = g_map.get(guild_id, {'id': guild_id, 'name': 'Server', 'icon': ''})
            targets.append(g0)
        for g in guilds_list:
            if len(targets) >= 25:
                break
            gid = str(g.get('id') or '')
            if gid and gid != guild_id:
                targets.append(g)
    except Exception:
        if guild_id:
            targets.append({'id': guild_id, 'name': 'Server', 'icon': ''})

    def _fetch_guild_em(g):
        gid = str(g.get('id') or '')
        if not gid:
            return None
        try:
            r = _DISCORD_HTTP.get(f'https://discord.com/api/v9/guilds/{gid}/emojis', headers=headers, timeout=5)
            if r.status_code == 200 and isinstance(r.json(), list) and r.json():
                ems = []
                for em in r.json()[:60]:
                    eid = str(em.get('id') or '')
                    ename = em.get('name') or 'emoji'
                    if not eid:
                        continue
                    anim = bool(em.get('animated'))
                    ems.append({
                        'id': eid,
                        'name': ename,
                        'animated': anim,
                        'url': f"https://cdn.discordapp.com/emojis/{eid}.{'gif' if anim else 'webp'}?size=48",
                        'code': f"<{'a' if anim else ''}:{ename}:{eid}>"
                    })
                if ems:
                    gicon = g.get('icon')
                    return {
                        'guild_id': gid,
                        'guild_name': g.get('name') or 'Server',
                        'guild_icon': f"https://cdn.discordapp.com/icons/{gid}/{gicon}.png?size=64" if gicon else '',
                        'emojis': ems
                    }
        except Exception:
            pass
        return None

    groups = []
    if targets:
        with ThreadPoolExecutor(max_workers=min(8, len(targets))) as pool:
            for grp in pool.map(_fetch_guild_em, targets):
                if grp:
                    groups.append(grp)
    if len(_ALL_EMOJIS_CACHE) >= 30:
        _ALL_EMOJIS_CACHE.pop(next(iter(_ALL_EMOJIS_CACHE)), None)
    _ALL_EMOJIS_CACHE[cache_key] = (_time.time(), groups)
    return jsonify({'success': True, 'groups': groups, 'has_nitro': has_nitro, 'premium_type': prem_type})


@account_bp.route('/api/discord/relationships', methods=['GET'])
@login_required
def api_discord_relationships():
    """Lấy danh sách Bạn bè / Đang chờ / Đã chặn kèm trạng thái online thật."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'friends': []})
    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    friends = []
    try:
        res = _DISCORD_HTTP.get('https://discord.com/api/v9/users/@me/relationships', headers=headers, timeout=8)
        if res.status_code == 200 and isinstance(res.json(), list):
            pres_map = _get_live_presence_map(token)
            for rel in res.json()[:150]:
                if not isinstance(rel, dict):
                    continue
                u = rel.get('user') or {}
                uid = str(u.get('id') or rel.get('id') or '')
                if not uid:
                    continue
                av = u.get('avatar') or ''
                dec = (u.get('avatar_decoration_data') or {}).get('asset') or ''
                info = pres_map.get(uid, {})
                pg_u = u.get('primary_guild') or {}
                pg_gid = pg_u.get('identity_guild_id') or ''
                pg_badge = pg_u.get('badge') or ''
                friends.append({
                    'id': uid,
                    'username': u.get('username') or '',
                    'global_name': u.get('global_name') or u.get('username') or 'User',
                    'avatar': f"https://cdn.discordapp.com/avatars/{uid}/{av}.png?size=64" if av else "https://cdn.discordapp.com/embed/avatars/0.png",
                    'decoration': f"https://cdn.discordapp.com/avatar-decoration-presets/{dec}.png?size=96&passthrough=true" if dec else '',
                    'clan_tag': pg_u.get('tag') or '',
                    'clan_badge': f"https://cdn.discordapp.com/clan-badges/{pg_gid}/{pg_badge}.png?size=16" if (pg_gid and pg_badge) else '',
                    'type': int(rel.get('type') or 1),
                    'status': info.get('status', 'offline'),
                    'mobile': bool(info.get('mobile')),
                    'activity': info.get('activity', ''),
                    'activity_type': info.get('activity_type', ''),
                    'activity_app_name': info.get('activity_app_name', ''),
                    'activity_details': info.get('activity_details', ''),
                    'activity_state': info.get('activity_state', ''),
                    'activity_large_image': info.get('activity_large_image', ''),
                    'activity_small_image': info.get('activity_small_image', ''),
                    'activity_started_at': info.get('activity_started_at', 0),
                    'activity_app_id': info.get('activity_app_id', ''),
                    'activity_party_size': info.get('activity_party_size', []),
                })
    except Exception:
        pass
    return jsonify({'success': True, 'friends': friends})


@account_bp.route('/api/discord/pins/<channel_id>', methods=['GET'])
@login_required
def api_discord_pins(channel_id):
    """Lấy danh sách tin nhắn đã ghim trong DM hoặc Kênh."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'pins': []})
    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    pins = []
    try:
        res = _DISCORD_HTTP.get(f'https://discord.com/api/v9/channels/{channel_id}/pins', headers=headers, timeout=6)
        if res.status_code == 200 and isinstance(res.json(), list):
            pins = [_format_discord_message(m) for m in res.json()[:20]]
    except Exception:
        pass
    return jsonify({'success': True, 'pins': pins})


@account_bp.route('/api/discord/interact', methods=['POST'])
@login_required
def api_discord_component_interact():
    """Kích hoạt Button/Component Interaction trên tin nhắn Bot Discord thật."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    channel_id = str(data.get('channel_id') or '').strip()
    message_id = str(data.get('message_id') or '').strip()
    custom_id = str(data.get('custom_id') or '').strip()
    application_id = str(data.get('application_id') or '').strip()
    guild_id = str(data.get('guild_id') or '').strip() or None
    account_id = data.get('account_id')
    if not channel_id or not message_id or not custom_id:
        return jsonify({'success': False, 'message': 'Thiếu channel_id, message_id hoặc custom_id'}), 400
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='interact')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason}), 429

    sess_id = uuid.uuid4().hex
    gw = None
    try:
        from modules.account import gateway_presence
        gw = gateway_presence
        gw.ensure_gateway(token)
        gw.wait_ready(token, timeout=2.0)
        gw.clear_interact_signal(token)
        gw_sid = gw.get_session_id(token)
        if gw_sid:
            sess_id = gw_sid
    except Exception:
        pass

    payload = {
        'type': 3,
        'nonce': str(int(uuid.uuid4().int % (10 ** 18))),
        'guild_id': guild_id,
        'channel_id': channel_id,
        'message_id': message_id,
        'application_id': application_id or message_id,
        'session_id': sess_id,
        'data': {
            'component_type': 2,
            'custom_id': custom_id,
        }
    }
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    try:
        res = _DISCORD_HTTP.post('https://discord.com/api/v9/interactions', headers=headers, json=payload, timeout=8)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        if res.status_code in (200, 204):
            ephemeral_messages = []
            modal = None
            if gw:
                try:
                    raw_ephs, modal = gw.pop_ephemeral_and_modal(token, channel_id, wait_sec=1.25)
                    ephemeral_messages = [_format_discord_message(e) for e in raw_ephs]
                except Exception:
                    pass
            return jsonify({'success': True, 'ephemeral_messages': ephemeral_messages, 'modal': modal})
        return jsonify({'success': False, 'message': f'Interaction trả về {res.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


_DEFAULT_DISCORD_SOUNDS = [
    {'sound_id': '1', 'name': 'quack', 'emoji_name': '🦆', 'emoji_id': '', 'guild_id': '', 'available': True, 'audio_url': 'https://cdn.discordapp.com/soundboard-sounds/1'},
    {'sound_id': '2', 'name': 'airhorn', 'emoji_name': '📣', 'emoji_id': '', 'guild_id': '', 'available': True, 'audio_url': 'https://cdn.discordapp.com/soundboard-sounds/2'},
    {'sound_id': '3', 'name': 'cricket', 'emoji_name': '🦗', 'emoji_id': '', 'guild_id': '', 'available': True, 'audio_url': 'https://cdn.discordapp.com/soundboard-sounds/3'},
    {'sound_id': '4', 'name': 'golf clap', 'emoji_name': '👏', 'emoji_id': '', 'guild_id': '', 'available': True, 'audio_url': 'https://cdn.discordapp.com/soundboard-sounds/4'},
    {'sound_id': '5', 'name': 'sad horn', 'emoji_name': '🎺', 'emoji_id': '', 'guild_id': '', 'available': True, 'audio_url': 'https://cdn.discordapp.com/soundboard-sounds/5'},
    {'sound_id': '6', 'name': 'ba dum tss', 'emoji_name': '🥁', 'emoji_id': '', 'guild_id': '', 'available': True, 'audio_url': 'https://cdn.discordapp.com/soundboard-sounds/6'},
]

_OFFICIAL_DISCORD_ACTIVITIES = [
    {'id': '880218394199220334', 'name': 'Watch Together', 'description': 'Tạo phòng xem YouTube cùng bạn bè trên Discord.', 'icon_url': 'https://cdn.discordapp.com/app-icons/880218394199220334/ec0ebaa404a33dc8f12c9a6e82b47c24.png', 'max_participants': 0, 'is_official': True},
    {'id': '945737671223947305', 'name': 'Putt Party', 'description': 'Chơi golf mini nhiều người trực tiếp trong phòng thoại.', 'icon_url': 'https://cdn.discordapp.com/app-icons/945737671223947305/b34c3cb7cf9c7a4e67be67b2e7e77ef0.png', 'max_participants': 8, 'is_official': True},
    {'id': '755827207812677713', 'name': 'Poker Night', 'description': 'Bàn Texas Hold’em Poker chính thức của Discord.', 'icon_url': 'https://cdn.discordapp.com/app-icons/755827207812677713/0f92b36e3edbe3c4a46a4a1b5f0a5c8d.png', 'max_participants': 7, 'is_official': True},
    {'id': '832012774040141894', 'name': 'Chess in the Park', 'description': 'Đấu Cờ Vua trực tuyến trong kênh thoại.', 'icon_url': 'https://cdn.discordapp.com/app-icons/832012774040141894/53e140f921678f24d4f7b0cf26c62b5c.png', 'max_participants': 2, 'is_official': True},
    {'id': '1007373802981822582', 'name': 'Gartic Phone', 'description': 'Tam sao thất bản vẽ hình hài hước cùng bạn bè.', 'icon_url': 'https://cdn.discordapp.com/app-icons/1007373802981822582/6a40b3d00cc62d31b8ee90e6e7d8b58f.png', 'max_participants': 14, 'is_official': True},
    {'id': '902271654783242291', 'name': 'Sketch Heads', 'description': 'Đoán từ qua hình vẽ tốc độ cao.', 'icon_url': 'https://cdn.discordapp.com/app-icons/902271654783242291/21d542d401e63b4b5f9cf7e967aa2a06.png', 'max_participants': 16, 'is_official': True},
    {'id': '879863686565621790', 'name': 'Letter League', 'description': 'Xếp chữ đối kháng cùng thành viên Voice.', 'icon_url': 'https://cdn.discordapp.com/app-icons/879863686565621790/3d4b8c30b427180c2495ef9ef756721b.png', 'max_participants': 8, 'is_official': True},
    {'id': '832025144389533716', 'name': 'Blazing 8s', 'description': 'Đánh bài Blazing 8s phiên bản Discord Activity.', 'icon_url': 'https://cdn.discordapp.com/app-icons/832025144389533716/b3b659346f85cf864f9df00705f0a214.png', 'max_participants': 5, 'is_official': True},
    {'id': '947957217959759964', 'name': 'Bobble League', 'description': 'Đá bóng chiến thuật theo lượt trên Discord.', 'icon_url': 'https://cdn.discordapp.com/app-icons/947957217959759964/9b0fb05a74d8ef4c8fd559d4bf7e10fa.png', 'max_participants': 8, 'is_official': True},
]


def _format_soundboard_item(s: dict) -> dict:
    sid = str(s.get('sound_id') or s.get('id') or '')
    return {
        'sound_id': sid,
        'name': str(s.get('name') or f'Sound {sid}'),
        'emoji_name': str(s.get('emoji_name') or '🔊'),
        'emoji_id': str(s.get('emoji_id') or ''),
        'volume': float(s.get('volume') if s.get('volume') is not None else 1.0),
        'guild_id': str(s.get('guild_id') or ''),
        'available': bool(s.get('available', True)),
        'audio_url': f'https://cdn.discordapp.com/soundboard-sounds/{sid}' if sid else '',
    }


@account_bp.route('/api/discord/soundboard', methods=['GET'])
@login_required
def api_discord_get_soundboard():
    """Lấy danh sách biểu cảm tiếng (mặc định, Server hiện tại & Server khác) thật từ Discord."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    guild_id = str(request.args.get('guild_id') or '').strip()
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': True, 'default_sounds': list(_DEFAULT_DISCORD_SOUNDS), 'guild_sounds': [], 'other_guild_sounds': [], 'has_nitro': False, 'premium_type': 0})
    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    prem_type, has_nitro = _get_user_nitro_status(token)
    default_sounds = []
    guild_sounds = []
    other_guild_sounds = []
    try:
        r_def = _DISCORD_HTTP.get('https://discord.com/api/v9/soundboard-default-sounds', headers=headers, timeout=6)
        if r_def.status_code == 200 and isinstance(r_def.json(), list):
            default_sounds = [_format_soundboard_item(s) for s in r_def.json() if isinstance(s, dict) and s.get('sound_id')]
    except Exception:
        pass
    if guild_id:
        try:
            r_g = _DISCORD_HTTP.get(f'https://discord.com/api/v9/guilds/{guild_id}/soundboard-sounds', headers=headers, timeout=6)
            if r_g.status_code == 200:
                raw_g = r_g.json()
                items = raw_g.get('items') if isinstance(raw_g, dict) else (raw_g if isinstance(raw_g, list) else [])
                guild_sounds = [_format_soundboard_item(s) for s in (items or []) if isinstance(s, dict) and s.get('sound_id')]
        except Exception:
            pass
    try:
        rg = _DISCORD_HTTP.get('https://discord.com/api/v9/users/@me/guilds', headers=headers, timeout=5)
        g_list = rg.json() if (rg.status_code == 200 and isinstance(rg.json(), list)) else []
        for g in g_list:
            if len(other_guild_sounds) >= 3:
                break
            ogid = str(g.get('id') or '')
            if not ogid or ogid == guild_id:
                continue
            rs = _DISCORD_HTTP.get(f'https://discord.com/api/v9/guilds/{ogid}/soundboard-sounds', headers=headers, timeout=4)
            if rs.status_code == 200:
                raw_s = rs.json()
                items = raw_s.get('items') if isinstance(raw_s, dict) else (raw_s if isinstance(raw_s, list) else [])
                fmts = [_format_soundboard_item(s) for s in (items or []) if isinstance(s, dict) and s.get('sound_id')]
                if fmts:
                    gicon = g.get('icon') or ''
                    other_guild_sounds.append({
                        'guild_id': ogid,
                        'guild_name': g.get('name') or 'Server',
                        'guild_icon': f"https://cdn.discordapp.com/icons/{ogid}/{gicon}.png?size=64" if gicon else '',
                        'sounds': fmts[:12],
                    })
    except Exception:
        pass
    if not default_sounds:
        default_sounds = list(_DEFAULT_DISCORD_SOUNDS)
    return jsonify({'success': True, 'default_sounds': default_sounds, 'guild_sounds': guild_sounds, 'other_guild_sounds': other_guild_sounds, 'has_nitro': has_nitro, 'premium_type': prem_type})


@account_bp.route('/api/discord/soundboard', methods=['POST'])
@account_bp.route('/api/discord/send_soundboard', methods=['POST'])
@login_required
def api_discord_soundboard():
    """Phát hiệu ứng Soundboard thật vào phòng Voice hiện tại trên Discord."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    channel_id = str(data.get('channel_id') or '').strip()
    sound_id = str(data.get('sound_id') or '').strip()
    source_guild_id = str(data.get('source_guild_id') or '').strip()
    emoji_id = str(data.get('emoji_id') or '').strip()
    emoji_name = str(data.get('emoji_name') or '').strip()
    account_id = data.get('account_id')
    if not channel_id or not sound_id:
        return jsonify({'success': False, 'message': 'Thiếu channel_id hoặc sound_id'}), 400
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    payload = {'sound_id': sound_id}
    if source_guild_id:
        payload['source_guild_id'] = source_guild_id
    if emoji_id:
        payload['emoji_id'] = emoji_id
    elif emoji_name:
        payload['emoji_name'] = emoji_name
    try:
        res = _DISCORD_HTTP.post(f'https://discord.com/api/v9/channels/{channel_id}/send-soundboard-sound', headers=headers, json=payload, timeout=6)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        body = res.json() if (res.content and res.headers.get('content-type', '').startswith('application/json')) else {}
        return jsonify({
            'success': res.status_code in (200, 204),
            'status_code': res.status_code,
            'message': body.get('message') or ('' if res.status_code in (200, 204) else f'Discord trả về {res.status_code}')
        })
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/activities', methods=['GET'])
@login_required
def api_discord_get_activities():
    """Lấy danh sách Hoạt động (Embedded Activities) thật từ Discord API."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    guild_id = str(request.args.get('guild_id') or '').strip()
    token = _resolve_active_token(user_id, account_id)
    activities = []
    if token:
        headers = {
            'Authorization': token,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        try:
            url = f'https://discord.com/api/v9/activities/shelf?guild_id={urllib.parse.quote(guild_id)}' if guild_id else 'https://discord.com/api/v9/activities/shelf'
            res = _DISCORD_HTTP.get(url, headers=headers, timeout=6)
            if res.status_code == 200:
                body = res.json()
                apps = body.get('applications') if isinstance(body, dict) else (body if isinstance(body, list) else [])
                for app in (apps or []):
                    if not isinstance(app, dict) or not app.get('id'):
                        continue
                    aid = str(app.get('id'))
                    ic = app.get('icon') or ''
                    activities.append({
                        'id': aid,
                        'name': app.get('name') or f'Activity {aid}',
                        'description': app.get('description') or app.get('summary') or 'Hoạt động chính thức trên Discord Voice.',
                        'icon_url': f'https://cdn.discordapp.com/app-icons/{aid}/{ic}.png?size=128' if ic else '',
                        'max_participants': int((app.get('embedded_activity_config') or {}).get('max_participants') or 0),
                        'is_official': True,
                    })
        except Exception:
            pass
    if not activities:
        activities = list(_OFFICIAL_DISCORD_ACTIVITIES)
    return jsonify({'success': True, 'activities': activities})


@account_bp.route('/api/discord/create_invite', methods=['POST'])
@login_required
def api_discord_create_invite():
    """Tạo link mời thật (https://discord.gg/<code>) cho kênh thoại hoặc kênh text."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    channel_id = str(data.get('channel_id') or '').strip()
    if not channel_id:
        return jsonify({'success': False, 'message': 'Thiếu channel_id'}), 400
    token = _resolve_active_token(user_id, data.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    payload = {
        'max_age': int(data.get('max_age') if data.get('max_age') is not None else 2592000),
        'max_uses': int(data.get('max_uses') or 0),
        'temporary': bool(data.get('temporary', False)),
    }
    try:
        res = _DISCORD_HTTP.post(f'https://discord.com/api/v9/channels/{channel_id}/invites', headers=headers, json=payload, timeout=8)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        body = res.json() if res.content else {}
        if res.status_code in (200, 201) and body.get('code'):
            code = body['code']
            return jsonify({'success': True, 'code': code, 'url': f'https://discord.gg/{code}', 'expires_at': body.get('expires_at') or ''})
        cap = _extract_discord_captcha(res, 'Discord yêu cầu xác minh CAPTCHA để tạo link mời.')
        if cap:
            return cap
        return jsonify({'success': False, 'message': body.get('message') or f'Discord API {res.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/invite_info/<code>', methods=['GET'])
@login_required
def api_discord_invite_info(code):
    """Lấy thông tin chi tiết lời mời discord.gg/<code> để dựng Rich Invite Card."""
    import time as _time
    clean_code = ''.join(ch for ch in str(code or '') if ch.isalnum() or ch in ('-', '_'))
    if not clean_code:
        return jsonify({'success': False, 'message': 'Mã lời mời không hợp lệ'}), 400
    cached = _INVITE_INFO_CACHE.get(clean_code)
    if cached and (_time.time() - cached[0]) < 120:
        return jsonify({'success': True, 'invite': cached[1]})

    user_id = session['user_id']
    token = _resolve_active_token(user_id, request.args.get('account_id'))
    headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    if token:
        headers['Authorization'] = token
    try:
        res = _DISCORD_HTTP.get(f'https://discord.com/api/v9/invites/{clean_code}?with_counts=true&with_expiration=true', headers=headers, timeout=6)
        if res.status_code != 200:
            return jsonify({'success': False, 'message': f'Invite trả về {res.status_code}'}), 404
        b = res.json() or {}
        g = b.get('guild') or {}
        ch = b.get('channel') or {}
        inv = b.get('inviter') or {}
        gid = str(g.get('id') or '')
        g_icon = g.get('icon') or ''
        inv_id = str(inv.get('id') or '')
        inv_av = inv.get('avatar') or ''
        info = {
            'code': clean_code,
            'url': f'https://discord.gg/{clean_code}',
            'guild': {
                'id': gid,
                'name': g.get('name') or clean_code,
                'icon': f'https://cdn.discordapp.com/icons/{gid}/{g_icon}.png?size=128' if (gid and g_icon) else '',
            },
            'channel': {
                'id': str(ch.get('id') or ''),
                'name': ch.get('name') or 'chat',
                'type': int(ch.get('type') or 0),
            },
            'inviter': {
                'id': inv_id,
                'name': inv.get('global_name') or inv.get('username') or '',
                'avatar': f'https://cdn.discordapp.com/avatars/{inv_id}/{inv_av}.png?size=128' if (inv_id and inv_av) else '',
            } if inv_id else None,
            'approximate_member_count': int(b.get('approximate_member_count') or 0),
            'approximate_presence_count': int(b.get('approximate_presence_count') or 0),
            'target_application': b.get('target_application') or None,
        }
        _INVITE_INFO_CACHE[clean_code] = (_time.time(), info)
        return jsonify({'success': True, 'invite': info})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/send_dm_invite', methods=['POST'])
@login_required
def api_discord_send_dm_invite():
    """Mở DM với người dùng đích và gửi link mời phòng thoại/server thật."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    recipient_id = str(data.get('recipient_id') or '').strip()
    invite_url = str(data.get('invite_url') or '').strip()
    if not recipient_id or not invite_url:
        return jsonify({'success': False, 'message': 'Thiếu recipient_id hoặc invite_url'}), 400
    token = _resolve_active_token(user_id, data.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    if data.get('captcha_key'):
        headers['X-Captcha-Key'] = str(data.get('captcha_key')).strip()
    if data.get('captcha_rqtoken'):
        headers['X-Captcha-Rqtoken'] = str(data.get('captcha_rqtoken')).strip()
    try:
        r_dm = _DISCORD_HTTP.post('https://discord.com/api/v9/users/@me/channels', headers=headers, json={'recipient_id': recipient_id}, timeout=8)
        if r_dm.status_code not in (200, 201):
            cap = _extract_discord_captcha(r_dm, 'Discord yêu cầu xác minh CAPTCHA để mở DM.')
            return cap if cap else (jsonify({'success': False, 'message': f'Không mở được DM ({r_dm.status_code})'}), 400)
        dm_id = str((r_dm.json() or {}).get('id') or '')
        r_msg = _DISCORD_HTTP.post(f'https://discord.com/api/v9/channels/{dm_id}/messages', headers=headers, json={'content': invite_url}, timeout=8)
        discord_guard.record_response(token, r_msg.status_code, r_msg.headers, r_msg.text)
        if r_msg.status_code in (200, 201):
            return jsonify({'success': True, 'channel_id': dm_id, 'data': _format_discord_message(r_msg.json())})
        cap = _extract_discord_captcha(r_msg, 'Discord yêu cầu xác minh CAPTCHA để gửi lời mời.')
        return cap if cap else (jsonify({'success': False, 'message': f'Gửi lời mời thất bại ({r_msg.status_code})'}), 400)
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/guild_roles/<guild_id>', methods=['GET'])
@login_required
def api_discord_guild_roles(guild_id):
    """Lấy danh sách Vai trò (Roles) của Server phục vụ autocomplete @Role và tô màu mention."""
    user_id = session['user_id']
    token = _resolve_active_token(user_id, request.args.get('account_id'))
    if not token:
        return jsonify({'success': False, 'roles': []})
    roles = []
    try:
        from modules.account import gateway_presence
        gateway_presence.ensure_gateway(token)
        roles = gateway_presence.get_guild_roles(token, guild_id)
    except Exception:
        pass
    if not roles:
        try:
            headers = {'Authorization': token, 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
            res = _DISCORD_HTTP.get(f'https://discord.com/api/v9/guilds/{guild_id}/roles', headers=headers, timeout=6)
            if res.status_code == 200 and isinstance(res.json(), list):
                for r in res.json():
                    if not isinstance(r, dict) or not r.get('id') or r.get('name') == '@everyone':
                        continue
                    col = int(r.get('color') or 0)
                    roles.append({
                        'id': str(r['id']),
                        'name': r.get('name') or 'Role',
                        'color': f'#{col:06x}' if col else '#99aab5',
                        'position': int(r.get('position') or 0),
                        'mentionable': bool(r.get('mentionable', True)),
                    })
                roles.sort(key=lambda x: x['position'], reverse=True)
        except Exception:
            pass
    return jsonify({'success': True, 'roles': roles})


@account_bp.route('/api/discord/add_friend', methods=['POST'])
@login_required
def api_discord_add_friend():
    """Gửi lời mời kết bạn theo username Discord thật (hỗ trợ CAPTCHA handoff về client)."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    raw_user = str(data.get('username') or '').strip()
    if not raw_user:
        return jsonify({'success': False, 'message': 'Vui lòng nhập tên người dùng Discord.'}), 400
    token = _resolve_active_token(user_id, data.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    if data.get('captcha_key'):
        headers['X-Captcha-Key'] = str(data.get('captcha_key')).strip()
    if data.get('captcha_rqtoken'):
        headers['X-Captcha-Rqtoken'] = str(data.get('captcha_rqtoken')).strip()
    if '#' in raw_user:
        uname, discrim = raw_user.split('#', 1)
        payload = {'username': uname.strip(), 'discriminator': discrim.strip()}
    else:
        payload = {'username': raw_user, 'discriminator': None}
    try:
        res = _DISCORD_HTTP.post('https://discord.com/api/v9/users/@me/relationships', headers=headers, json=payload, timeout=8)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        if res.status_code in (200, 204):
            return jsonify({'success': True, 'message': f'Đã gửi lời mời kết bạn tới {raw_user}!'})
        cap = _extract_discord_captcha(res, 'Discord yêu cầu bạn xác minh CAPTCHA để gửi lời mời kết bạn.')
        if cap:
            return cap
        body = res.json() if res.content else {}
        return jsonify({'success': False, 'message': body.get('message') or f'Không thể kết bạn ({res.status_code})'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/relationship_action', methods=['POST'])
@login_required
def api_discord_relationship_action():
    """Chấp nhận / Từ chối / Huỷ kết bạn / Chặn / Bỏ chặn bạn bè."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    target_id = str(data.get('target_id') or '').strip()
    action = str(data.get('action') or '').strip().lower()
    if not target_id or action not in ('accept', 'remove', 'decline', 'unblock', 'block'):
        return jsonify({'success': False, 'message': 'Thiếu target_id hoặc action không hợp lệ'}), 400
    token = _resolve_active_token(user_id, data.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    url = f'https://discord.com/api/v9/users/@me/relationships/{target_id}'
    try:
        if action == 'accept':
            res = _DISCORD_HTTP.put(url, headers=headers, json={}, timeout=8)
        elif action == 'block':
            res = _DISCORD_HTTP.put(url, headers=headers, json={'type': 2}, timeout=8)
        else:
            res = _DISCORD_HTTP.delete(url, headers=headers, timeout=8)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        if res.status_code in (200, 204):
            return jsonify({'success': True})
        body = res.json() if res.content else {}
        return jsonify({'success': False, 'message': body.get('message') or f'Discord trả về {res.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/voice_activity', methods=['POST'])
@login_required
def api_discord_voice_activity():
    """Tạo Invite Hoạt động / Trò chơi Discord trong phòng Voice."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    channel_id = str(data.get('channel_id') or '').strip()
    application_id = str(data.get('application_id') or '').strip()
    account_id = data.get('account_id')
    if not channel_id or not application_id:
        return jsonify({'success': False, 'message': 'Thiếu channel_id hoặc application_id'}), 400
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    try:
        res = _DISCORD_HTTP.post(
            f'https://discord.com/api/v9/channels/{channel_id}/invites',
            headers=headers,
            json={'max_age': 3600, 'max_uses': 0, 'target_application_id': application_id, 'target_type': 2, 'temporary': False},
            timeout=6,
        )
        body = res.json() if res.content else {}
        if res.status_code in (200, 201) and body.get('code'):
            return jsonify({'success': True, 'invite_url': f"https://discord.gg/{body['code']}", 'code': body['code']})
        return jsonify({'success': False, 'message': body.get('message') or f'Discord API {res.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/stream', methods=['GET'])
@login_required
def api_discord_sse_stream():
    """Luồng SSE thời gian thực đẩy MESSAGE_CREATE (gồm cả Ephemeral), INTERACTION_MODAL_CREATE, VOICE_STATE_UPDATE, CHANNEL_CREATE về client (<15ms)."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa có token'}), 400
    from modules.account import gateway_presence
    gateway_presence.ensure_gateway(token)
    th, q = gateway_presence.subscribe(token)

    def _gen():
        try:
            yield 'event: ready\ndata: {"ok": true}\n\n'
            while True:
                try:
                    evt = q.get(timeout=18.0)
                    etype = evt.get('type')
                    raw = evt.get('data') or {}
                    if etype == 'message_create':
                        out = _format_discord_message(raw)
                        yield f"event: message_create\ndata: {json.dumps(out, ensure_ascii=False)}\n\n"
                    elif etype in ('channel_create', 'channel_update', 'channel_delete'):
                        cdata = {
                            'id': str(raw.get('id') or ''),
                            'guild_id': str(raw.get('guild_id') or ''),
                            'name': raw.get('name') or 'channel',
                            'type': int(raw.get('type') or 0),
                            'is_voice': raw.get('type') in (2, 13),
                            'parent_id': str(raw.get('parent_id') or ''),
                            'position': int(raw.get('position') or 0),
                        }
                        yield f"event: {etype}\ndata: {json.dumps(cdata, ensure_ascii=False)}\n\n"
                    else:
                        yield f"event: {etype}\ndata: {json.dumps(raw, ensure_ascii=False)}\n\n"
                except Exception:
                    yield ': ping\n\n'
        finally:
            gateway_presence.unsubscribe(th, q)

    return Response(
        stream_with_context(_gen()),
        mimetype='text/event-stream',
        headers={'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no'}
    )


@account_bp.route('/api/discord/modal_submit', methods=['POST'])
@login_required
def api_discord_modal_submit():
    """Gửi phản hồi Modal (Type 5 MODAL_SUBMIT) từ Interactive Bot Modal lên Discord."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    channel_id = str(data.get('channel_id') or '').strip()
    guild_id = str(data.get('guild_id') or '').strip() or None
    application_id = str(data.get('application_id') or '').strip()
    modal_id = str(data.get('id') or '').strip()
    custom_id = str(data.get('custom_id') or '').strip()
    components = data.get('components') or []
    account_id = data.get('account_id')
    if not channel_id or not application_id or not custom_id:
        return jsonify({'success': False, 'message': 'Thiếu thông tin modal'}), 400
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token'}), 400
    from modules.account import gateway_presence
    sess_id = gateway_presence.get_session_id(token) or uuid.uuid4().hex
    payload = {
        'type': 5,
        'nonce': str(int(uuid.uuid4().int % (10 ** 18))),
        'guild_id': guild_id,
        'channel_id': channel_id,
        'application_id': application_id,
        'session_id': sess_id,
        'data': {
            'id': modal_id or str(int(uuid.uuid4().int % (10 ** 18))),
            'custom_id': custom_id,
            'components': components,
        }
    }
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    try:
        res = _DISCORD_HTTP.post('https://discord.com/api/v9/interactions', headers=headers, json=payload, timeout=8)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        return jsonify({'success': res.status_code in (200, 204)})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/search', methods=['GET'])
@login_required
def api_discord_search():
    """Tìm kiếm tin nhắn thật qua Discord Search API kèm bộ lọc từ:/trong:/có:/đề cập:/trước:/sau:."""
    import re as _re
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    raw_q = str(request.args.get('q') or '').strip()
    guild_id = str(request.args.get('guild_id') or '').strip()
    channel_id = str(request.args.get('channel_id') or '').strip()
    in_channel_id = str(request.args.get('in_channel_id') or '').strip()
    author_id = str(request.args.get('author_id') or '').strip()
    has_filter = str(request.args.get('has') or '').strip()
    mentions_id = str(request.args.get('mentions') or '').strip()

    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'total_results': 0, 'messages': [], 'message': 'Chưa liên kết token'})

    # Dịch token tiếng Việt / tiếng Anh sang tham số query của Discord
    has_map = {
        'link': 'link', 'liên kết': 'link',
        'embed': 'embed', 'nhúng': 'embed', 'tệp nhúng': 'embed',
        'file': 'file', 'tệp': 'file',
        'image': 'image', 'hình ảnh': 'image', 'ảnh': 'image',
        'video': 'video',
        'sound': 'sound', 'âm thanh': 'sound',
        'sticker': 'sticker', 'nhãn dán': 'sticker',
    }
    params = []
    if author_id:
        params.append(('author_id', author_id))
    if in_channel_id:
        params.append(('channel_id', in_channel_id))
    if has_filter:
        params.append(('has', has_map.get(has_filter.lower(), has_filter.lower())))
    if mentions_id:
        params.append(('mentions', mentions_id))

    def _consume_token(m):
        key = m.group(1).lower()
        val = (m.group(2) or '').strip()
        if not val:
            return ''
        if key in ('từ', 'tu', 'from') and val.isdigit():
            params.append(('author_id', val))
        elif key in ('trong', 'in') and val.isdigit():
            params.append(('channel_id', val))
        elif key in ('có', 'co', 'has'):
            params.append(('has', has_map.get(val.lower(), val.lower())))
        elif key in ('đề cập', 'de cap', 'mentions') and val.isdigit():
            params.append(('mentions', val))
        return ''

    leftover = _re.sub(
        r'(?i)\b(từ|tu|from|trong|in|có|co|has|đề cập|de cap|mentions)\s*:\s*("[^"]+"|\S+)',
        lambda m: _consume_token(type('M', (), {'group': lambda _s, i: m.group(i).strip('"')})()),
        raw_q,
    ).strip()
    if leftover:
        params.append(('content', leftover))

    if not params:
        return jsonify({'success': True, 'total_results': 0, 'messages': []})

    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    if guild_id:
        url = f'https://discord.com/api/v9/guilds/{guild_id}/messages/search'
    elif channel_id:
        url = f'https://discord.com/api/v9/channels/{channel_id}/messages/search'
    else:
        return jsonify({'success': False, 'total_results': 0, 'messages': [], 'message': 'Thiếu guild_id hoặc channel_id'}), 400

    try:
        res = _DISCORD_HTTP.get(url, headers=headers, params=params, timeout=10)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        if res.status_code == 202:
            return jsonify({'success': True, 'indexing': True, 'total_results': 0, 'messages': [], 'message': 'Discord đang lập chỉ mục tìm kiếm, thử lại sau 2 giây.'})
        if res.status_code != 200:
            body = res.json() if res.content else {}
            return jsonify({'success': False, 'total_results': 0, 'messages': [], 'message': body.get('message') or f'Discord Search {res.status_code}'}), 400
        body = res.json() or {}
        out_msgs = []
        for group in (body.get('messages') or [])[:25]:
            if isinstance(group, list) and group:
                hit = next((m for m in group if isinstance(m, dict) and m.get('hit')), group[len(group) // 2])
                if isinstance(hit, dict):
                    out_msgs.append(_format_discord_message(hit))
            elif isinstance(group, dict):
                out_msgs.append(_format_discord_message(group))
        return jsonify({'success': True, 'total_results': int(body.get('total_results') or len(out_msgs)), 'messages': out_msgs})
    except Exception as e:
        return jsonify({'success': False, 'total_results': 0, 'messages': [], 'message': str(e)}), 500


@account_bp.route('/api/discord/guild_commands/<guild_id>', methods=['GET'])
@login_required
def api_discord_guild_commands(guild_id):
    """Lấy danh sách Slash Command (/) thật của Bot trong Server."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': True, 'commands': []})
    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    commands = []
    try:
        res = _DISCORD_HTTP.get(f'https://discord.com/api/v9/guilds/{guild_id}/application-command-index', headers=headers, timeout=8)
        if res.status_code == 200:
            body = res.json() or {}
            app_map = {}
            for app in (body.get('applications') or []):
                if isinstance(app, dict) and app.get('id'):
                    aid = str(app['id'])
                    ic = app.get('icon') or ''
                    app_map[aid] = {
                        'name': app.get('name') or 'Bot App',
                        'icon': f"https://cdn.discordapp.com/app-icons/{aid}/{ic}.png?size=64" if ic else '',
                    }
            for cmd in (body.get('application_commands') or []):
                if not isinstance(cmd, dict) or int(cmd.get('type') or 1) != 1:
                    continue
                aid = str(cmd.get('application_id') or '')
                ainfo = app_map.get(aid, {'name': 'Discord App', 'icon': ''})
                opts = []
                for op in (cmd.get('options') or [])[:8]:
                    if isinstance(op, dict) and op.get('name'):
                        opts.append({
                            'name': op.get('name'),
                            'description': op.get('description') or '',
                            'type': int(op.get('type') or 3),
                            'required': bool(op.get('required', False)),
                        })
                commands.append({
                    'id': str(cmd.get('id') or ''),
                    'name': cmd.get('name') or '',
                    'description': cmd.get('description') or '',
                    'version': str(cmd.get('version') or cmd.get('id') or ''),
                    'application_id': aid,
                    'app_name': ainfo['name'],
                    'app_icon': ainfo['icon'],
                    'options': opts,
                })
                if len(commands) >= 60:
                    break
    except Exception:
        pass
    return jsonify({'success': True, 'commands': commands})


@account_bp.route('/api/discord/send_slash_command', methods=['POST'])
@login_required
def api_discord_send_slash_command():
    """Thực thi lệnh Slash Bot (/) thật qua Discord Interactions API (type=2)."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    channel_id = str(data.get('channel_id') or '').strip()
    guild_id = str(data.get('guild_id') or '').strip() or None
    application_id = str(data.get('application_id') or '').strip()
    command_id = str(data.get('command_id') or '').strip()
    command_name = str(data.get('command_name') or '').strip()
    command_version = str(data.get('command_version') or command_id).strip()
    raw_options = data.get('options') if isinstance(data.get('options'), list) else []
    account_id = data.get('account_id')
    if not channel_id or not application_id or not command_id or not command_name:
        return jsonify({'success': False, 'message': 'Thiếu thông tin Slash Command'}), 400
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='interact')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429

    sess_id = uuid.uuid4().hex
    gw = None
    try:
        from modules.account import gateway_presence
        gw = gateway_presence
        gw.ensure_gateway(token)
        gw.wait_ready(token, timeout=2.0)
        gw.clear_interact_signal(token)
        gw_sid = gw.get_session_id(token)
        if gw_sid:
            sess_id = gw_sid
    except Exception:
        pass

    clean_opts = []
    for op in raw_options:
        if isinstance(op, dict) and op.get('name') and op.get('value') not in (None, ''):
            clean_opts.append({
                'type': int(op.get('type') or 3),
                'name': str(op['name']),
                'value': op['value'],
            })

    payload = {
        'type': 2,
        'application_id': application_id,
        'guild_id': guild_id,
        'channel_id': channel_id,
        'session_id': sess_id,
        'nonce': str(int(uuid.uuid4().int % (10 ** 18))),
        'data': {
            'version': command_version,
            'id': command_id,
            'name': command_name,
            'type': 1,
            'options': clean_opts,
        }
    }
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    if data.get('captcha_key'):
        headers['X-Captcha-Key'] = str(data.get('captcha_key')).strip()
    if data.get('captcha_rqtoken'):
        headers['X-Captcha-Rqtoken'] = str(data.get('captcha_rqtoken')).strip()
    try:
        res = _DISCORD_HTTP.post('https://discord.com/api/v9/interactions', headers=headers, json=payload, timeout=8)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        if res.status_code in (200, 204):
            ephemeral_messages = []
            modal = None
            if gw:
                try:
                    raw_ephs, modal = gw.pop_ephemeral_and_modal(token, channel_id, wait_sec=1.5)
                    ephemeral_messages = [_format_discord_message(e) for e in raw_ephs if str(e.get('channel_id') or channel_id) == str(channel_id)]
                except Exception:
                    pass
            return jsonify({'success': True, 'ephemeral_messages': ephemeral_messages, 'modal': modal})
        cap = _extract_discord_captcha(res, 'Discord yêu cầu xác minh CAPTCHA để chạy lệnh bot.')
        if cap:
            return cap
        return jsonify({'success': False, 'message': f'Slash Command trả về {res.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/guild_events/<guild_id>', methods=['GET', 'POST'])
@login_required
def api_discord_guild_events(guild_id):
    """Đọc hoặc tạo Sự kiện Máy chủ (Scheduled Events) trực tiếp qua Discord REST."""
    user_id = session['user_id']
    headers_base = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    if request.method == 'GET':
        account_id = request.args.get('account_id')
        token = _resolve_active_token(user_id, account_id)
        if not token:
            return jsonify({'success': False, 'events': []})
        events = []
        try:
            r = _DISCORD_HTTP.get(
                f'https://discord.com/api/v9/guilds/{guild_id}/scheduled-events?with_user_count=true',
                headers={**headers_base, 'Authorization': token},
                timeout=8,
            )
            if r.status_code == 200 and isinstance(r.json(), list):
                for ev in r.json():
                    if not isinstance(ev, dict):
                        continue
                    eid = str(ev.get('id') or '')
                    img = ev.get('image') or ''
                    events.append({
                        'id': eid,
                        'name': ev.get('name') or 'Sự kiện',
                        'description': ev.get('description') or '',
                        'scheduled_start_time': ev.get('scheduled_start_time') or '',
                        'scheduled_end_time': ev.get('scheduled_end_time') or '',
                        'entity_type': int(ev.get('entity_type') or 3),
                        'entity_metadata': ev.get('entity_metadata') or {},
                        'channel_id': str(ev.get('channel_id') or ''),
                        'user_count': int(ev.get('user_count') or 0),
                        'status': int(ev.get('status') or 1),
                        'image': f"https://cdn.discordapp.com/guild-events/{eid}/{img}.png?size=512" if (eid and img) else '',
                    })
        except Exception:
            pass
        return jsonify({'success': True, 'events': events})

    data = request.get_json(silent=True) or {}
    token = _resolve_active_token(user_id, data.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429

    name = (data.get('name') or '').strip()
    start_time = (data.get('scheduled_start_time') or '').strip()
    if not name or not start_time:
        return jsonify({'success': False, 'message': 'Cần nhập tên sự kiện và thời gian bắt đầu.'}), 400

    entity_type = int(data.get('entity_type') or 3)
    payload = {
        'name': name[:100],
        'privacy_level': 2,
        'scheduled_start_time': start_time,
        'description': (data.get('description') or '')[:1000],
        'entity_type': entity_type,
    }
    if entity_type == 3:
        loc = (data.get('location') or 'Discord Stage').strip()[:100]
        payload['entity_metadata'] = {'location': loc}
        if data.get('scheduled_end_time'):
            payload['scheduled_end_time'] = str(data.get('scheduled_end_time')).strip()
    elif data.get('channel_id'):
        payload['channel_id'] = str(data.get('channel_id')).strip()

    req_headers = {**headers_base, 'Authorization': token, 'Content-Type': 'application/json'}
    if data.get('captcha_key'):
        req_headers['X-Captcha-Key'] = str(data.get('captcha_key')).strip()
    if data.get('captcha_rqtoken'):
        req_headers['X-Captcha-Rqtoken'] = str(data.get('captcha_rqtoken')).strip()
    try:
        res = _DISCORD_HTTP.post(f'https://discord.com/api/v9/guilds/{guild_id}/scheduled-events', headers=req_headers, json=payload, timeout=8)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        if res.status_code in (200, 201):
            return jsonify({'success': True, 'event': res.json()})
        cap = _extract_discord_captcha(res, 'Discord yêu cầu xác minh CAPTCHA để tạo sự kiện.')
        if cap:
            return cap
        return jsonify({'success': False, 'message': f'Không thể tạo sự kiện (HTTP {res.status_code})'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/connections', methods=['GET'])
@login_required
def api_discord_connections():
    """Lấy danh sách tài khoản đã kết nối (Spotify, GitHub, Steam, YouTube...) của người dùng."""
    user_id = session['user_id']
    account_id = request.args.get('account_id')
    token = _resolve_active_token(user_id, account_id)
    if not token:
        return jsonify({'success': False, 'connections': []})
    connections = []
    try:
        r = _DISCORD_HTTP.get(
            'https://discord.com/api/v9/users/@me/connections',
            headers={'Authorization': token, 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'},
            timeout=6,
        )
        if r.status_code == 200 and isinstance(r.json(), list):
            for c in r.json():
                if not isinstance(c, dict):
                    continue
                connections.append({
                    'id': str(c.get('id') or ''),
                    'type': c.get('type') or '',
                    'name': c.get('name') or '',
                    'verified': bool(c.get('verified')),
                    'visibility': int(c.get('visibility') or 0),
                    'show_activity': bool(c.get('show_activity', True)),
                })
    except Exception:
        pass
    return jsonify({'success': True, 'connections': connections})


@account_bp.route('/api/discord/poll_vote', methods=['POST'])
@login_required
def api_discord_poll_vote():
    """Bỏ phiếu hoặc xoá phiếu bầu trực tiếp trên Discord Poll thật."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    channel_id = str(data.get('channel_id') or '').strip()
    message_id = str(data.get('message_id') or '').strip()
    token = _resolve_active_token(user_id, data.get('account_id'))
    if not token or not channel_id or not message_id:
        return jsonify({'success': False, 'message': 'Thiếu thông tin Poll'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429

    raw_ids = data.get('answer_ids') or []
    answer_ids = []
    for x in raw_ids:
        try:
            answer_ids.append(int(x))
        except Exception:
            pass
    remove_id = data.get('remove_answer_id')
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    if data.get('captcha_key'):
        headers['X-Captcha-Key'] = str(data.get('captcha_key')).strip()
    if data.get('captcha_rqtoken'):
        headers['X-Captcha-Rqtoken'] = str(data.get('captcha_rqtoken')).strip()
    try:
        url = f'https://discord.com/api/v9/channels/{channel_id}/polls/{message_id}/answers'
        res = _DISCORD_HTTP.put(url, headers=headers, json={'answer_ids': answer_ids}, timeout=8)
        if res.status_code in (404, 405) and not answer_ids and remove_id is not None:
            res = _DISCORD_HTTP.delete(f'{url}/{remove_id}/@me', headers=headers, timeout=8)
        discord_guard.record_response(token, res.status_code, res.headers, res.text)
        if res.status_code in (200, 204):
            return jsonify({'success': True, 'answer_ids': answer_ids})
        cap = _extract_discord_captcha(res, 'Discord yêu cầu xác minh CAPTCHA để bỏ phiếu.')
        if cap:
            return cap
        return jsonify({'success': False, 'message': f'Poll vote trả về {res.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/quests', methods=['GET'])
@login_required
def api_discord_quests():
    """Lấy danh sách Nhiệm Vụ Discord thật (/quests/@me) và số dư Orbs."""
    user_id = session['user_id']
    token = _resolve_active_token(user_id, request.args.get('account_id'))
    if not token:
        return jsonify({'success': False, 'quests': [], 'orbs': 0, 'message': 'Hãy liên kết tài khoản Discord để tải nhiệm vụ và số dư Orbs.'})
    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    quests = []
    orbs = 0
    orbs_loaded = False
    try:
        r_bal = _DISCORD_HTTP.get('https://discord.com/api/v9/users/@me/virtual-currency/balance', headers=headers, timeout=5)
        if r_bal.status_code == 200:
            balance_payload = r_bal.json()
            if isinstance(balance_payload, dict):
                orbs = int(balance_payload.get('balance') or 0)
                orbs_loaded = True
            else:
                log_event('[Quest] Discord trả số dư Orbs không đúng định dạng.', 'warning')
        else:
            log_event(f'[Quest] Discord trả HTTP {r_bal.status_code} khi tải số dư Orbs.', 'warning')
    except Exception as error:
        log_event(f'[Quest] Không thể tải số dư Orbs: {error}', 'warning')
    try:
        r_q = _DISCORD_HTTP.get('https://discord.com/api/v9/quests/@me', headers=headers, timeout=8)
        if r_q.status_code != 200:
            log_event(f'[Quest] Discord trả HTTP {r_q.status_code} khi tải danh sách nhiệm vụ.', 'warning')
            message = 'Token Discord không hợp lệ hoặc đã hết hạn.' if r_q.status_code in (401, 403) else f'Discord trả HTTP {r_q.status_code} khi tải nhiệm vụ.'
            return jsonify({'success': False, 'quests': [], 'orbs': orbs, 'message': message}), 502
        quest_payload = r_q.json()
        if not isinstance(quest_payload, dict):
            raise ValueError('Discord trả dữ liệu nhiệm vụ không hợp lệ.')
        for q in (quest_payload.get('quests') or []):
            if not isinstance(q, dict):
                continue
            qid = str(q.get('id') or '')
            cfg = q.get('config') or {}
            msgs = cfg.get('messages') or {}
            assets = cfg.get('assets') or {}
            rewards_cfg = cfg.get('rewards_config') or {}
            rw_list = rewards_cfg.get('rewards') or []
            first_rw = rw_list[0] if (isinstance(rw_list, list) and rw_list) else {}
            orbs_amt = 0
            if isinstance(first_rw, dict):
                orbs_amt = int(first_rw.get('orb_quantity') or 0)
            hero_assets = [
                assets.get('quest_bar_hero'),
                assets.get('hero'),
                assets.get('quest_bar_tile'),
                assets.get('quest_bar_image'),
            ]
            hero_images = []
            for hero in hero_assets:
                if isinstance(hero, dict):
                    hero = hero.get('url') or hero.get('src') or ''
                hero = str(hero or '').strip()
                if not hero:
                    continue
                if hero.startswith('//'):
                    hero_url = f'https:{hero}'
                elif hero.startswith(('https://', 'http://')):
                    hero_url = hero.replace('http://', 'https://', 1)
                elif hero.startswith('/'):
                    hero_url = f'https://cdn.discordapp.com{hero}'
                elif hero.startswith('quests/'):
                    hero_url = f'https://cdn.discordapp.com/{hero}'
                else:
                    hero_url = f'https://cdn.discordapp.com/quests/{qid}/{hero}'
                if hero_url not in hero_images:
                    hero_images.append(hero_url)
            application = cfg.get('application') or {}
            if not isinstance(application, dict):
                application = {}
            application_id = str(application.get('id') or q.get('application_id') or '')
            application_icon = str(application.get('icon') or application.get('icon_hash') or '')
            application_image = ''
            if application_icon.startswith(('https://', 'http://')):
                application_image = application_icon.replace('http://', 'https://', 1)
            elif application_icon and application_id:
                icon_ext = 'gif' if application_icon.startswith('a_') else 'png'
                application_image = f'https://cdn.discordapp.com/app-icons/{application_id}/{application_icon}.{icon_ext}?size=128'
            rw_name = ((first_rw.get('messages') or {}).get('name') or '') if isinstance(first_rw, dict) else ''
            us = q.get('user_status') or {}
            prog_map = us.get('progress') or {}
            tasks_v2 = (cfg.get('task_config_v2') or cfg.get('task_config') or {}).get('tasks') or {}
            pct = 0
            task_lines = []
            if isinstance(tasks_v2, dict):
                vals = []
                for tname, tinfo in tasks_v2.items():
                    if not isinstance(tinfo, dict):
                        continue
                    target = max(1, int(tinfo.get('target') or 1))
                    cur_v = int(((prog_map.get(tname) or {}).get('value')) or 0) if isinstance(prog_map, dict) else 0
                    vals.append(min(100, int(cur_v * 100 / target)))
                    task_lines.append({'name': tname.replace('_', ' ').title(), 'value': cur_v, 'target': target, 'done': cur_v >= target})
                if vals:
                    pct = int(sum(vals) / len(vals))
            if us.get('completed_at'):
                pct = 100
            quests.append({
                'id': qid,
                'title': msgs.get('quest_name') or application.get('name') or 'Discord Quest',
                'game_title': msgs.get('game_title') or '',
                'game_publisher': msgs.get('game_publisher') or '',
                'hero_image': hero_images[0] if hero_images else '',
                'hero_images': hero_images,
                'application_image': application_image,
                'reward_name': rw_name or (f'{orbs_amt} Orbs' if orbs_amt else 'Phần thưởng Discord'),
                'orbs_amount': orbs_amt,
                'expires_at': cfg.get('expires_at') or '',
                'enrolled_at': us.get('enrolled_at') or '',
                'completed_at': us.get('completed_at') or '',
                'claimed_at': us.get('claimed_at') or '',
                'progress_pct': pct,
                'tasks': task_lines,
            })
    except Exception as error:
        log_event(f'[Quest] Không thể phân tích danh sách nhiệm vụ Discord: {error}', 'warning')
        return jsonify({'success': False, 'quests': [], 'orbs': orbs, 'message': 'Không thể tải nhiệm vụ Discord. Vui lòng kiểm tra kết nối và thử lại.'}), 502
    return jsonify({'success': True, 'quests': quests, 'orbs': orbs, 'orbs_loaded': orbs_loaded})


@account_bp.route('/api/discord/quests/<quest_id>/enroll', methods=['POST'])
@login_required
def api_discord_quest_enroll(quest_id):
    """Nhận nhiệm vụ Discord (/quests/{id}/enroll)."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    token = _resolve_active_token(user_id, data.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    try:
        r = _DISCORD_HTTP.post(
            f'https://discord.com/api/v9/quests/{quest_id}/enroll',
            headers=headers,
            json={'location': 11, 'is_targeted': False},
            timeout=8,
        )
        discord_guard.record_response(token, r.status_code, r.headers, r.text)
        if r.status_code in (200, 201, 204):
            return jsonify({'success': True})
        cap = _extract_discord_captcha(r, 'Discord yêu cầu CAPTCHA để nhận nhiệm vụ.')
        if cap:
            return cap
        return jsonify({'success': False, 'message': f'Nhận nhiệm vụ trả về {r.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/quests/<quest_id>/claim', methods=['POST'])
@login_required
def api_discord_quest_claim(quest_id):
    """Nhận phần thưởng Nhiệm vụ Discord đã hoàn thành."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    token = _resolve_active_token(user_id, data.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429
    headers = {
        'Authorization': token,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    if data.get('captcha_key'):
        headers['X-Captcha-Key'] = str(data.get('captcha_key')).strip()
    if data.get('captcha_rqtoken'):
        headers['X-Captcha-Rqtoken'] = str(data.get('captcha_rqtoken')).strip()
    try:
        r = _DISCORD_HTTP.post(
            f'https://discord.com/api/v9/quests/{quest_id}/claim-reward',
            headers=headers,
            json={'platform': 0},
            timeout=8,
        )
        discord_guard.record_response(token, r.status_code, r.headers, r.text)
        if r.status_code in (200, 201, 204):
            return jsonify({'success': True})
        cap = _extract_discord_captcha(r, 'Discord yêu cầu CAPTCHA để nhận thưởng nhiệm vụ.')
        if cap:
            return cap
        return jsonify({'success': False, 'message': f'Nhận thưởng trả về {r.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/shop', methods=['GET'])
@login_required
def api_discord_shop():
    """Lấy danh mục Cửa hàng Collectibles Discord thật + số dư Orbs."""
    import hashlib
    import time as _time
    user_id = session['user_id']
    token = _resolve_active_token(user_id, request.args.get('account_id'))
    if not token:
        return jsonify({'success': False, 'categories': [], 'orbs': 0})
    th = hashlib.sha256(token.encode('utf-8')).hexdigest()[:16]
    cached = _SHOP_CACHE.get(th)
    if cached and (_time.time() - cached[0]) < 300:
        return jsonify(cached[1])
    headers = {
        'Authorization': token,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    orbs = 0
    try:
        rb = _DISCORD_HTTP.get('https://discord.com/api/v9/users/@me/virtual-currency/balance', headers=headers, timeout=5)
        if rb.status_code == 200 and isinstance(rb.json(), dict):
            orbs = int(rb.json().get('balance') or 0)
    except Exception:
        pass
    categories = []
    try:
        rs = _DISCORD_HTTP.get(
            'https://discord.com/api/v9/collectibles-categories?include_bundles=true&country_code=VN',
            headers=headers,
            timeout=8,
        )
        if rs.status_code == 200:
            raw_cats = rs.json()
            if isinstance(raw_cats, dict):
                raw_cats = raw_cats.get('categories') or []
            for cat in (raw_cats or [])[:12]:
                if not isinstance(cat, dict):
                    continue
                prods = []
                for prod in (cat.get('products') or [])[:16]:
                    if not isinstance(prod, dict):
                        continue
                    items = prod.get('items') or []
                    first_it = items[0] if (isinstance(items, list) and items) else {}
                    asset = first_it.get('asset') or prod.get('banner') or ''
                    preview_url = ''
                    if isinstance(asset, str) and asset:
                        if asset.startswith('http'):
                            preview_url = asset
                        elif first_it.get('type') == 0 or prod.get('type') == 0:
                            preview_url = f"https://cdn.discordapp.com/avatar-decoration-presets/{asset}.png?size=160&passthrough=true"
                        else:
                            clean_a = asset.lstrip('/')
                            preview_url = f"https://cdn.discordapp.com/assets/collectibles/{clean_a}static.png"
                    prices = prod.get('prices') or {}
                    p_vnd = ((prices.get('0') or {}).get('country_prices') or {}).get('prices') or []
                    p_amt = int(p_vnd[0].get('amount') or 0) if (isinstance(p_vnd, list) and p_vnd) else 0
                    p_cur = (p_vnd[0].get('currency') or 'vnd') if (isinstance(p_vnd, list) and p_vnd) else 'vnd'
                    orb_p = int(((prices.get('4') or {}).get('orb_price')) or prod.get('orb_price') or 0)
                    prods.append({
                        'sku_id': str(prod.get('sku_id') or prod.get('id') or ''),
                        'name': prod.get('name') or 'Vật phẩm Discord',
                        'summary': prod.get('summary') or '',
                        'type': int(prod.get('type') or 0),
                        'preview_url': preview_url,
                        'price_amount': p_amt,
                        'price_currency': p_cur,
                        'orb_price': orb_p,
                    })
                if prods:
                    categories.append({
                        'sku_id': str(cat.get('sku_id') or ''),
                        'name': cat.get('name') or 'Bộ sưu tập',
                        'summary': cat.get('summary') or '',
                        'products': prods,
                    })
    except Exception:
        pass
    payload = {'success': True, 'categories': categories, 'orbs': orbs}
    if len(_SHOP_CACHE) >= 20:
        _SHOP_CACHE.pop(next(iter(_SHOP_CACHE)), None)
    _SHOP_CACHE[th] = (_time.time(), payload)
    return jsonify(payload)


@account_bp.route('/api/discord/guild_settings/<guild_id>', methods=['GET', 'PATCH'])
@login_required
def api_discord_guild_settings(guild_id):
    """Đọc hoặc cập nhật Cài Đặt Máy Chủ (Hồ sơ máy chủ, Vai trò, Lời mời, Chặn, Audit Log)."""
    user_id = session['user_id']
    headers_base = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    if request.method == 'GET':
        token = _resolve_active_token(user_id, request.args.get('account_id'))
        if not token:
            return jsonify({'success': False, 'message': 'Chưa liên kết token'}), 400
        h = {**headers_base, 'Authorization': token}
        guild_info = {}
        invites = []
        bans = []
        audit_logs = []
        try:
            rg = _DISCORD_HTTP.get(f'https://discord.com/api/v9/guilds/{guild_id}?with_counts=true', headers=h, timeout=6)
            if rg.status_code == 200 and isinstance(rg.json(), dict):
                gd = rg.json()
                gicon = gd.get('icon') or ''
                gbnr = gd.get('banner') or ''
                guild_info = {
                    'id': str(gd.get('id') or guild_id),
                    'name': gd.get('name') or 'Server',
                    'description': gd.get('description') or '',
                    'icon': f"https://cdn.discordapp.com/icons/{guild_id}/{gicon}.png?size=256" if gicon else '',
                    'banner': f"https://cdn.discordapp.com/banners/{guild_id}/{gbnr}.png?size=600" if gbnr else '',
                    'verification_level': int(gd.get('verification_level') or 0),
                    'default_message_notifications': int(gd.get('default_message_notifications') or 0),
                    'explicit_content_filter': int(gd.get('explicit_content_filter') or 0),
                    'approximate_member_count': int(gd.get('approximate_member_count') or 0),
                    'approximate_presence_count': int(gd.get('approximate_presence_count') or 0),
                    'premium_tier': int(gd.get('premium_tier') or 0),
                    'premium_subscription_count': int(gd.get('premium_subscription_count') or 0),
                }
        except Exception:
            pass
        try:
            ri = _DISCORD_HTTP.get(f'https://discord.com/api/v9/guilds/{guild_id}/invites', headers=h, timeout=5)
            if ri.status_code == 200 and isinstance(ri.json(), list):
                invites = [{'code': x.get('code'), 'uses': x.get('uses', 0), 'max_uses': x.get('max_uses', 0), 'inviter': ((x.get('inviter') or {}).get('username')) or ''} for x in ri.json()[:20]]
        except Exception:
            pass
        try:
            rb = _DISCORD_HTTP.get(f'https://discord.com/api/v9/guilds/{guild_id}/bans?limit=20', headers=h, timeout=5)
            if rb.status_code == 200 and isinstance(rb.json(), list):
                bans = [{'user_id': str((b.get('user') or {}).get('id') or ''), 'username': (b.get('user') or {}).get('username') or 'User', 'reason': b.get('reason') or ''} for b in rb.json()[:20]]
        except Exception:
            pass
        try:
            ra = _DISCORD_HTTP.get(f'https://discord.com/api/v9/guilds/{guild_id}/audit-logs?limit=15', headers=h, timeout=5)
            if ra.status_code == 200 and isinstance(ra.json(), dict):
                umap = {str(u.get('id')): (u.get('global_name') or u.get('username') or 'User') for u in (ra.json().get('users') or []) if isinstance(u, dict)}
                for ent in (ra.json().get('audit_log_entries') or [])[:15]:
                    audit_logs.append({'id': ent.get('id'), 'action_type': ent.get('action_type'), 'user': umap.get(str(ent.get('user_id') or ''), 'Moderator'), 'reason': ent.get('reason') or ''})
        except Exception:
            pass
        return jsonify({'success': True, 'guild': guild_info, 'invites': invites, 'bans': bans, 'audit_logs': audit_logs})

    data = request.get_json(silent=True) or {}
    token = _resolve_active_token(user_id, data.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429
    patch_body = {}
    for k in ('name', 'description', 'verification_level', 'default_message_notifications', 'explicit_content_filter', 'icon', 'banner'):
        if k in data and data[k] is not None:
            patch_body[k] = data[k]
    h = {**headers_base, 'Authorization': token, 'Content-Type': 'application/json'}
    if data.get('captcha_key'):
        h['X-Captcha-Key'] = str(data['captcha_key']).strip()
    if data.get('captcha_rqtoken'):
        h['X-Captcha-Rqtoken'] = str(data['captcha_rqtoken']).strip()
    try:
        r = _DISCORD_HTTP.patch(f'https://discord.com/api/v9/guilds/{guild_id}', headers=h, json=patch_body, timeout=10)
        discord_guard.record_response(token, r.status_code, r.headers, r.text)
        if r.status_code == 200:
            return jsonify({'success': True, 'guild': r.json()})
        cap = _extract_discord_captcha(r, 'Discord yêu cầu CAPTCHA để lưu cài đặt máy chủ.')
        if cap:
            return cap
        return jsonify({'success': False, 'message': f'Không đủ quyền Quản Trị hoặc lỗi HTTP {r.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/guild_leave/<guild_id>', methods=['DELETE'])
@login_required
def api_discord_guild_leave(guild_id):
    """Rời khỏi một máy chủ Discord."""
    user_id = session['user_id']
    token = _resolve_active_token(user_id, request.args.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token'}), 400
    try:
        r = _DISCORD_HTTP.delete(
            f'https://discord.com/api/v9/users/@me/guilds/{guild_id}',
            headers={'Authorization': token, 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'},
            timeout=8,
        )
        discord_guard.record_response(token, r.status_code, r.headers, r.text)
        if r.status_code in (200, 204):
            return jsonify({'success': True})
        return jsonify({'success': False, 'message': f'Rời máy chủ trả về {r.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/guild_channels/<guild_id>', methods=['POST'])
@login_required
def api_discord_create_channel(guild_id):
    """Tạo Kênh / Danh mục mới trong máy chủ Discord."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    token = _resolve_active_token(user_id, data.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429
    name = (data.get('name') or '').strip()
    if not name:
        return jsonify({'success': False, 'message': 'Cần nhập tên kênh'}), 400
    payload = {'name': name[:100], 'type': int(data.get('type') or 0)}
    if data.get('topic'):
        payload['topic'] = str(data['topic'])[:1024]
    if data.get('parent_id'):
        payload['parent_id'] = str(data['parent_id'])
    h = {'Authorization': token, 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    try:
        r = _DISCORD_HTTP.post(f'https://discord.com/api/v9/guilds/{guild_id}/channels', headers=h, json=payload, timeout=8)
        discord_guard.record_response(token, r.status_code, r.headers, r.text)
        if r.status_code in (200, 201):
            return jsonify({'success': True, 'channel': r.json()})
        cap = _extract_discord_captcha(r, 'Discord yêu cầu CAPTCHA để tạo kênh.')
        if cap:
            return cap
        return jsonify({'success': False, 'message': f'Không đủ quyền Quản Lý Kênh hoặc lỗi HTTP {r.status_code}'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/channel/<channel_id>', methods=['PATCH', 'DELETE'])
@login_required
def api_discord_channel_manage(channel_id):
    """Cập nhật hoặc Xoá một kênh Discord (cần quyền Quản Lý Kênh)."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    token = _resolve_active_token(user_id, data.get('account_id') or request.args.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429
    h = {'Authorization': token, 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    try:
        if request.method == 'DELETE':
            r = _DISCORD_HTTP.delete(f'https://discord.com/api/v9/channels/{channel_id}', headers=h, timeout=8)
            discord_guard.record_response(token, r.status_code, r.headers, r.text)
            if r.status_code in (200, 204):
                return jsonify({'success': True})
            return jsonify({'success': False, 'message': f'Không đủ quyền xoá kênh (HTTP {r.status_code})'}), 400
        patch_body = {}
        for k in ('name', 'topic', 'rate_limit_per_user', 'nsfw'):
            if k in data and data[k] is not None:
                patch_body[k] = data[k]
        r = _DISCORD_HTTP.patch(f'https://discord.com/api/v9/channels/{channel_id}', headers=h, json=patch_body, timeout=8)
        discord_guard.record_response(token, r.status_code, r.headers, r.text)
        if r.status_code == 200:
            return jsonify({'success': True, 'channel': r.json()})
        cap = _extract_discord_captcha(r, 'Discord yêu cầu CAPTCHA để lưu cài đặt kênh.')
        if cap:
            return cap
        return jsonify({'success': False, 'message': f'Không đủ quyền Quản Lý Kênh (HTTP {r.status_code})'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/channel/<channel_id>/permissions/<overwrite_id>', methods=['PUT', 'DELETE'])
@login_required
def api_discord_channel_permissions(channel_id, overwrite_id):
    """Cập nhật hoặc xoá Permission Overwrite của Role/Member trên kênh."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    token = _resolve_active_token(user_id, data.get('account_id') or request.args.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429
    h = {'Authorization': token, 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    try:
        if request.method == 'DELETE':
            r = _DISCORD_HTTP.delete(f'https://discord.com/api/v9/channels/{channel_id}/permissions/{overwrite_id}', headers=h, timeout=8)
            discord_guard.record_response(token, r.status_code, r.headers, r.text)
            if r.status_code in (200, 204):
                return jsonify({'success': True})
            return jsonify({'success': False, 'message': f'Không đủ quyền xoá overwrite (HTTP {r.status_code})'}), 400
        payload = {
            'type': int(data.get('type', 0)),
            'allow': str(data.get('allow', '0')),
            'deny': str(data.get('deny', '0')),
        }
        r = _DISCORD_HTTP.put(f'https://discord.com/api/v9/channels/{channel_id}/permissions/{overwrite_id}', headers=h, json=payload, timeout=8)
        discord_guard.record_response(token, r.status_code, r.headers, r.text)
        if r.status_code in (200, 204):
            return jsonify({'success': True})
        cap = _extract_discord_captcha(r, 'Discord yêu cầu CAPTCHA để lưu quyền kênh.')
        if cap:
            return cap
        return jsonify({'success': False, 'message': f'Không đủ quyền Quản Lý Quyền Kênh (HTTP {r.status_code})'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/guild_roles/<guild_id>/<role_id>', methods=['PATCH'])
@login_required
def api_discord_guild_role_update(guild_id, role_id):
    """Cập nhật thông tin & quyền hạn của một Role trong máy chủ."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    token = _resolve_active_token(user_id, data.get('account_id') or request.args.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429
    h = {'Authorization': token, 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    patch_body = {}
    for k in ('name', 'color', 'hoist', 'mentionable', 'permissions'):
        if k in data and data[k] is not None:
            patch_body[k] = data[k]
    try:
        r = _DISCORD_HTTP.patch(f'https://discord.com/api/v9/guilds/{guild_id}/roles/{role_id}', headers=h, json=patch_body, timeout=8)
        discord_guard.record_response(token, r.status_code, r.headers, r.text)
        if r.status_code == 200:
            return jsonify({'success': True, 'role': r.json()})
        cap = _extract_discord_captcha(r, 'Discord yêu cầu CAPTCHA để lưu vai trò.')
        if cap:
            return cap
        return jsonify({'success': False, 'message': f'Không đủ quyền Quản Lý Vai Trò (HTTP {r.status_code})'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/discord/guild_members/<guild_id>/<member_id>', methods=['PATCH', 'DELETE'])
@login_required
def api_discord_guild_member_manage(guild_id, member_id):
    """Cập nhật (nickname/roles/timeout) hoặc Kick/Ban thành viên trong máy chủ."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    token = _resolve_active_token(user_id, data.get('account_id') or request.args.get('account_id'))
    if not token:
        return jsonify({'success': False, 'message': 'Chưa liên kết token'}), 400
    allowed, guard_reason = discord_guard.wait_if_needed(token, action='write')
    if not allowed:
        return jsonify({'success': False, 'message': guard_reason, 'rate_limited': True}), 429
    h = {'Authorization': token, 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    try:
        if request.method == 'DELETE':
            action = str(data.get('action') or request.args.get('action') or 'kick')
            url = (f'https://discord.com/api/v9/guilds/{guild_id}/bans/{member_id}'
                   if action == 'ban' else
                   f'https://discord.com/api/v9/guilds/{guild_id}/members/{member_id}')
            r = _DISCORD_HTTP.put(url, headers=h, json={'delete_message_seconds': 0}, timeout=8) if action == 'ban' else _DISCORD_HTTP.delete(url, headers=h, timeout=8)
            discord_guard.record_response(token, r.status_code, r.headers, r.text)
            if r.status_code in (200, 204):
                return jsonify({'success': True})
            return jsonify({'success': False, 'message': f'Không đủ quyền thực hiện {action} (HTTP {r.status_code})'}), 400
        patch_body = {}
        for k in ('nick', 'roles', 'communication_disabled_until'):
            if k in data:
                patch_body[k] = data[k]
        r = _DISCORD_HTTP.patch(f'https://discord.com/api/v9/guilds/{guild_id}/members/{member_id}', headers=h, json=patch_body, timeout=8)
        discord_guard.record_response(token, r.status_code, r.headers, r.text)
        if r.status_code in (200, 204):
            return jsonify({'success': True})
        return jsonify({'success': False, 'message': f'Không đủ quyền cập nhật thành viên (HTTP {r.status_code})'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/extension/dipretoken.zip', methods=['GET'])
@login_required
def api_download_dipretoken_extension():
    """Đóng gói và tải xuống Chrome/Edge Extension DipreToken (Liquid Glass)."""
    import io
    import zipfile
    from flask import send_file
    ext_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'extensions', 'dipretoken'))
    if not os.path.isdir(ext_dir):
        return jsonify({'success': False, 'message': 'Không tìm thấy thư mục extension DipreToken'}), 404
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as zf:
        for root, _, files in os.walk(ext_dir):
            for fn in files:
                fp = os.path.join(root, fn)
                arcname = os.path.relpath(fp, ext_dir)
                zf.write(fp, arcname=os.path.join('DipreToken', arcname))
    buf.seek(0)
    return send_file(buf, mimetype='application/zip', as_attachment=True, download_name='DipreToken.zip')


@account_bp.route('/api/discord/channel_follow/<channel_id>', methods=['POST'])
@login_required
def api_discord_channel_follow(channel_id):
    """Theo dõi một Kênh Thông Báo (Announcement Channel) vào kênh đích của bạn."""
    user_id = session['user_id']
    data = request.get_json(silent=True) or {}
    webhook_ch = str(data.get('webhook_channel_id') or '').strip()
    token = _resolve_active_token(user_id, data.get('account_id'))
    if not token or not webhook_ch:
        return jsonify({'success': False, 'message': 'Cần chọn kênh đích để nhận tin theo dõi'}), 400
    h = {'Authorization': token, 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    try:
        r = _DISCORD_HTTP.post(f'https://discord.com/api/v9/channels/{channel_id}/followers', headers=h, json={'webhook_channel_id': webhook_ch}, timeout=8)
        discord_guard.record_response(token, r.status_code, r.headers, r.text)
        if r.status_code in (200, 201):
            return jsonify({'success': True, 'follower': r.json()})
        return jsonify({'success': False, 'message': f'Không thể theo dõi kênh (HTTP {r.status_code})'}), 400
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@account_bp.route('/api/dashboard/stats', methods=['GET'])
@login_required
def api_dashboard_stats():
    """Lấy dữ liệu thống kê tổng hợp phục vụ hiển thị Dashboard Command Center"""
    user_id = session.get('user_id')
    from core.database import get_dashboard_stats
    stats = get_dashboard_stats(user_id)
    return jsonify({'success': True, 'stats': stats})

registry.register_module(SubModule(
    key='multi_account',
    category_key='account',
    title='Multi-Token Account Manager & Inbox',
    blueprint=account_bp
))
