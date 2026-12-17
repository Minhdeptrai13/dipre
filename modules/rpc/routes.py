import os
import re
import json
import uuid
import requests
from flask import Blueprint, request, jsonify, session, redirect

from core.config import UPLOAD_FOLDER, UPLOAD_PATH_MAP
from core.database import get_db, track_feature_use
from core.discord_guard import discord_guard
from core.logger import log_event, LOG_BUFFER
from core.registry import registry, SubModule
from modules.auth.helpers import login_required
from modules.rpc.helpers import allowed_file, normalize_rpc_config
from modules.rpc.worker import rpc_worker

rpc_bp = Blueprint('rpc', __name__)

@rpc_bp.route('/api/youtube/meta', methods=['GET'])
@login_required
def api_youtube_meta():
    """Trích xuất ID, Thumbnail và Title của video YouTube từ link"""
    url = request.args.get('url', '').strip()
    if not url:
        return jsonify({'success': False, 'message': 'Thiếu tham số url'}), 400
    video_id = None
    m = re.search(r'(?:v=|\/|youtu\.be\/)([0-9A-Za-z_-]{11})', url)
    if m:
        video_id = m.group(1)
    if not video_id:
        return jsonify({'success': False, 'message': 'Không nhận diện được ID video YouTube'}), 400

    thumb = f"https://img.youtube.com/vi/{video_id}/maxresdefault.jpg"
    title = f"YouTube Video ({video_id})"
    try:
        r = requests.get(f"https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={video_id}&format=json", timeout=5)
        if r.status_code == 200:
            title = r.json().get('title', title)
    except Exception:
        pass

    return jsonify({
        'success': True,
        'video_id': video_id,
        'title': title,
        'thumbnail': thumb,
        'watch_url': f"https://www.youtube.com/watch?v={video_id}"
    })

@rpc_bp.route('/api/status', methods=['GET'])
@login_required
def api_status():
    return jsonify(rpc_worker.get_status_data())

@rpc_bp.route('/api/start', methods=['POST'])
@login_required
def api_start():
    raw_data = request.get_json() or {}
    data = normalize_rpc_config(raw_data)
    user_id = session.get('user_id')
    account_id = raw_data.get('account_id') or data.get('account_id')
    token = data.get('token', '').strip()

    account_ids = raw_data.get('account_ids') or []
    if not account_ids and account_id:
        account_ids = [account_id]

    tokens_list = []
    if account_ids and user_id:
        with get_db() as conn:
            cursor = conn.cursor()
            for aid in account_ids:
                if str(aid) == 'main':
                    cursor.execute('SELECT token FROM discord_accounts WHERE user_id = ? AND is_active = 1 LIMIT 1', (user_id,))
                    acc_r = cursor.fetchone()
                    if acc_r and acc_r['token']:
                        tokens_list.append(acc_r['token'])
                    else:
                        cursor.execute('SELECT discord_token FROM users WHERE id = ?', (user_id,))
                        r = cursor.fetchone()
                        if r and r['discord_token']:
                            tokens_list.append(r['discord_token'])
                else:
                    cursor.execute('SELECT token FROM discord_accounts WHERE id = ? AND user_id = ?', (aid, user_id))
                    r = cursor.fetchone()
                    if r and r['token']:
                        tokens_list.append(r['token'])

    if not tokens_list:
        if token:
            tokens_list.append(token)
        elif user_id:
            with get_db() as conn:
                cursor = conn.cursor()
                cursor.execute('SELECT token FROM discord_accounts WHERE user_id = ? AND is_active = 1 LIMIT 1', (user_id,))
                acc_row = cursor.fetchone()
                if acc_row and acc_row['token']:
                    tokens_list.append(acc_row['token'])
                else:
                    cursor.execute('SELECT token FROM discord_accounts WHERE user_id = ? ORDER BY id DESC LIMIT 1', (user_id,))
                    acc_row = cursor.fetchone()
                    if acc_row and acc_row['token']:
                        tokens_list.append(acc_row['token'])
                    else:
                        cursor.execute('SELECT discord_token FROM users WHERE id = ?', (user_id,))
                        row = cursor.fetchone()
                        if row and row['discord_token']:
                            tokens_list.append(row['discord_token'])

        if not tokens_list and 'discord_token' in session:
            tokens_list.append(session['discord_token'])

        if not tokens_list:
            showcase_token = os.environ.get('DISCORD_SHOWCASE_TOKEN', '').strip()
            if showcase_token:
                tokens_list.append(showcase_token)

    if not tokens_list:
        return (jsonify({'success': False, 'message': 'Chưa có token. Vui lòng liên kết Discord Token tại mục Quản Lý Tài Khoản trước!'}), 400)

    unique_tokens = list(dict.fromkeys(tokens_list))

    activity_name = data.get('activityName', '').strip() or 'Visual Studio Code'
    data['activityName'] = activity_name

    configs_to_run = []
    for tok in unique_tokens:
        cfg = data.copy()
        cfg['token'] = tok
        configs_to_run.append(cfg)

    if user_id:
        track_feature_use(user_id, 'rpc_custom')

    rpc_worker.start_accounts(configs_to_run)
    st = rpc_worker.get_status_data()
    if st.get('status') == 'error':
        return jsonify({
            'success': False,
            'message': st.get('error_message') or 'Lỗi kết nối Discord RPC Gateway',
            'status': st
        }), 400

    log_event(f'Khởi động Discord RPC song song cho {len(configs_to_run)} tài khoản: {activity_name} ({st.get("status")})', 'success')
    return jsonify({
        'success': True,
        'message': f'Đã kích hoạt Rich Presence ({st.get("status", "running")}) trên {len(configs_to_run)} tài khoản!',
        'count': len(configs_to_run),
        'status': st
    })

@rpc_bp.route('/api/custom_status', methods=['POST'])
@login_required
def api_custom_status():
    """Cập nhật hoặc xóa Custom Status trực tiếp lên Discord qua User Settings API"""
    user_id = session.get('user_id')
    data = request.get_json() or {}
    text = str(data.get('text', '')).strip()
    emoji = str(data.get('emoji', '')).strip()
    clear_flag = bool(data.get('clear', False)) or (not text and not emoji)
    account_ids = data.get('account_ids') or []

    tokens = []
    with get_db() as conn:
        cursor = conn.cursor()
        if account_ids:
            for aid in account_ids:
                if str(aid) == 'main':
                    cursor.execute('SELECT token FROM discord_accounts WHERE user_id = ? AND is_active = 1 LIMIT 1', (user_id,))
                    r = cursor.fetchone()
                    if r and r['token']:
                        tokens.append(r['token'])
                    else:
                        cursor.execute('SELECT discord_token FROM users WHERE id = ?', (user_id,))
                        ru = cursor.fetchone()
                        if ru and ru['discord_token']:
                            tokens.append(ru['discord_token'])
                else:
                    cursor.execute('SELECT token FROM discord_accounts WHERE id = ? AND user_id = ?', (aid, user_id))
                    r = cursor.fetchone()
                    if r and r['token']:
                        tokens.append(r['token'])
        if not tokens:
            cursor.execute('SELECT token FROM discord_accounts WHERE user_id = ? AND is_active = 1 LIMIT 1', (user_id,))
            acc = cursor.fetchone()
            if acc and acc['token']:
                tokens.append(acc['token'])
            cursor.execute('SELECT discord_token FROM users WHERE id = ?', (user_id,))
            r = cursor.fetchone()
            if r and r['discord_token']:
                tokens.append(r['discord_token'])
            if not tokens and 'discord_token' in session:
                tokens.append(session['discord_token'])

    if not tokens:
        return jsonify({'success': False, 'message': 'Chưa liên kết token Discord'}), 400

    updated = 0
    last_err = ''
    for tok in list(dict.fromkeys(tokens)):
        try:
            allowed, reason, _ = discord_guard.can_call(tok, action='write')
            if not allowed:
                last_err = reason
                continue
            headers = {
                'Authorization': tok,
                'Content-Type': 'application/json',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
            if clear_flag:
                payload = {'custom_status': None}
            else:
                cs_obj = {'text': text}
                if emoji:
                    cs_obj['emoji_name'] = emoji
                payload = {'custom_status': cs_obj}
            res = requests.patch('https://discord.com/api/v9/users/@me/settings', headers=headers, json=payload, timeout=8)
            discord_guard.record_response(tok, res.status_code, res.headers, res.text)
            if res.status_code == 200:
                updated += 1
            else:
                last_err = f'HTTP {res.status_code}'
        except Exception as e:
            last_err = str(e)

    if updated == 0:
        return jsonify({'success': False, 'message': f'Không thể cập nhật Custom Status lên Discord ({last_err})'}), 400

    if clear_flag:
        log_event(f'Đã xóa sạch Custom Status trên Discord ({updated} tài khoản)', 'info')
        return jsonify({'success': True, 'message': f'Đã xóa Custom Status trên Discord ({updated} tài khoản)!', 'count': updated})

    log_event(f'Đã cập nhật Custom Status: "{emoji} {text}" trên {updated} tài khoản', 'success')
    return jsonify({
        'success': True,
        'message': f'Đã cập nhật Custom Status thành công trên {updated} tài khoản!',
        'count': updated
    })

@rpc_bp.route('/api/update', methods=['POST'])
@login_required
def api_update():
    raw_data = request.get_json() or {}
    data = normalize_rpc_config(raw_data)
    user_id = session.get('user_id')
    account_id = raw_data.get('account_id') or data.get('account_id')
    token = data.get('token', '').strip()

    if not token and user_id:
        with get_db() as conn:
            cursor = conn.cursor()
            if account_id and str(account_id) != 'main':
                cursor.execute('SELECT token FROM discord_accounts WHERE id = ? AND user_id = ?', (account_id, user_id))
                acc_row = cursor.fetchone()
                if acc_row and acc_row['token']:
                    token = acc_row['token']

            if not token:
                cursor.execute('SELECT token FROM discord_accounts WHERE user_id = ? AND is_active = 1 LIMIT 1', (user_id,))
                acc_row = cursor.fetchone()
                if acc_row and acc_row['token']:
                    token = acc_row['token']

            if not token:
                cursor.execute('SELECT token FROM discord_accounts WHERE user_id = ? ORDER BY id DESC LIMIT 1', (user_id,))
                acc_row = cursor.fetchone()
                if acc_row and acc_row['token']:
                    token = acc_row['token']

            if not token:
                cursor.execute('SELECT discord_token FROM users WHERE id = ?', (user_id,))
                row = cursor.fetchone()
                if row and row['discord_token']:
                    token = row['discord_token']

    if not token and 'discord_token' in session:
        token = session['discord_token']

    if not token:
        showcase_token = os.environ.get('DISCORD_SHOWCASE_TOKEN', '').strip()
        if showcase_token:
            token = showcase_token
    if token:
        data['token'] = token
    activity_name = data.get('activityName', '').strip()
    if not activity_name:
        data['activityName'] = 'Visual Studio Code'
    try:
        rpc_worker.update_presence(data)
        log_event(f'Cập nhật Discord RPC: {data["activityName"]}', 'info')
        return jsonify({'success': True, 'message': 'Đã cập nhật trạng thái Discord thành công!'})
    except Exception as e:
        return (jsonify({'success': False, 'message': f'Lỗi khi cập nhật: {str(e)}'}), 500)

@rpc_bp.route('/api/save_config', methods=['POST'])
@login_required
def api_save_config():
    user_id = session['user_id']
    data = request.get_json() or {}
    cfg = normalize_rpc_config(data)
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute('UPDATE users SET config = ? WHERE id = ?', (json.dumps(cfg), user_id))
        conn.commit()
    log_event('Đã lưu cấu hình RPC thành công', 'success')
    return jsonify({'success': True, 'message': 'Đã lưu cấu hình thành công!'})

@rpc_bp.route('/api/get_config', methods=['GET'])
@login_required
def api_get_config():
    user_id = session['user_id']
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute('SELECT config FROM users WHERE id = ?', (user_id,))
        row = cursor.fetchone()
    cfg_raw = (row['config'] if row and row['config'] else '')
    if cfg_raw:
        try:
            return jsonify({'success': True, 'config': json.loads(cfg_raw)})
        except Exception:
            pass
    return jsonify({'success': True, 'config': None})

@rpc_bp.route('/api/stop', methods=['POST'])
@login_required
def api_stop():
    rpc_worker.stop()
    return jsonify({'success': True, 'message': 'Đã dừng Discord RPC'})

@rpc_bp.route('/bot_avatar')
def serve_bot_avatar():
    return redirect('https://cdn.jsdelivr.net/gh/devicons/devicon/icons/vscode/vscode-original.svg')

@rpc_bp.route('/api/portal_app_info', methods=['GET', 'POST'])
@login_required
def api_portal_app_info():
    token = ''
    if request.is_json:
        data = request.get_json() or {}
        token = data.get('token', '').strip()
    if not token:
        token = request.args.get('token', '').strip()
    if not token:
        user_id = session.get('user_id')
        if user_id:
            with get_db() as conn:
                cursor = conn.cursor()
                cursor.execute('SELECT discord_token FROM users WHERE id = ?', (user_id,))
                row = cursor.fetchone()
                if row and row['discord_token']:
                    token = row['discord_token']
    if not token and 'discord_token' in session:
        token = session['discord_token']
    if not token and rpc_worker and rpc_worker.current_config:
        token = rpc_worker.current_config.get('token', '').strip()
    if not token:
        return (jsonify({'success': True, 'apps': [], 'message': 'Chưa liên kết Discord Token tại mục Tài Khoản'}), 200)
    try:
        session['discord_token'] = token
        headers = {'Authorization': token, 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
        res = requests.get('https://discord.com/api/v9/applications?with_team_applications=true', headers=headers, timeout=8)
        if res.status_code != 200:
            return (jsonify({'success': False, 'apps': [], 'message': f'Discord API trả về mã {res.status_code} (Kiểm tra lại Token)'}), 200)
        raw_apps = res.json()
        result = []
        for item in raw_apps:
            app_id = str(item.get('id', ''))
            app_name = item.get('name', 'Chưa đặt tên')
            bot_data = item.get('bot')
            bot_avatar_url = None
            if bot_data and bot_data.get('avatar'):
                bot_id = bot_data.get('id')
                bot_av = bot_data.get('avatar')
                bot_avatar_url = f"https://cdn.discordapp.com/avatars/{bot_id}/{bot_av}.png?size=256"
            app_icon_url = None
            if item.get('icon'):
                icon_hash = item.get('icon')
                app_icon_url = f"https://cdn.discordapp.com/app-icons/{app_id}/{icon_hash}.png?size=256"
            display_avatar = bot_avatar_url or app_icon_url or 'https://cdn.discordapp.com/embed/avatars/0.png'
            result.append({'id': app_id, 'name': app_name, 'bot_avatar': bot_avatar_url, 'app_icon': app_icon_url, 'display_avatar': display_avatar, 'has_bot': bool(bot_data)})
        return jsonify({'success': True, 'apps': result})
    except Exception as e:
        return (jsonify({'success': False, 'apps': [], 'message': f'Lỗi kết nối Discord: {str(e)}'}), 200)

@rpc_bp.route('/api/logs', methods=['GET', 'DELETE'])
@login_required
def api_logs():
    if request.method == 'DELETE':
        LOG_BUFFER.clear()
        log_event('Đã làm mới nhật ký bảng điều khiển.', 'info')
        return jsonify({'success': True, 'message': 'Đã xóa nhật ký'})
    return jsonify({'success': True, 'logs': LOG_BUFFER})

@rpc_bp.route('/api/upload', methods=['POST'])
@login_required
def api_upload():
    if 'image' not in request.files:
        return (jsonify({'success': False, 'message': 'Không tìm thấy file ảnh'}), 400)
    file = request.files['image']
    if file.filename == '':
        return (jsonify({'success': False, 'message': 'Chưa chọn file nào'}), 400)
    if file and allowed_file(file.filename):
        ext = file.filename.rsplit('.', 1)[1].lower()
        unique_name = f'{uuid.uuid4().hex}.{ext}'
        filepath = os.path.join(UPLOAD_FOLDER, unique_name)
        file.save(filepath)
        local_url = f'/static/uploads/{unique_name}'
        UPLOAD_PATH_MAP[unique_name] = filepath
        UPLOAD_PATH_MAP[local_url] = filepath
        UPLOAD_PATH_MAP[filepath] = filepath
        return jsonify({'success': True, 'filename': unique_name, 'url': local_url})
    return (jsonify({'success': False, 'message': 'Định dạng file không được hỗ trợ (chỉ chấp nhận PNG, JPG, GIF, WEBP)'}), 400)

_VIDEO_COMPRESS_JOBS = {}


def _run_ffmpeg_compress_job(job_id, raw_path, out_path, out_name, file_size, trim_start, trim_duration, extension):
    import subprocess
    job = _VIDEO_COMPRESS_JOBS[job_id]
    try:
        cmd = [
            'ffmpeg', '-y',
            '-ss', f'{trim_start:.2f}',
            '-t', f'{trim_duration:.2f}',
            '-i', raw_path,
            '-an',
            '-r', '30',
            '-vf', "scale='min(1280,iw)':-2:force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2",
            '-c:v', 'libx264',
            '-preset', 'ultrafast',
            '-crf', '30',
            '-maxrate', '900k',
            '-bufsize', '1800k',
            '-pix_fmt', 'yuv420p',
            '-threads', '0',
            '-movflags', '+faststart',
            '-progress', 'pipe:1',
            '-nostats',
            out_path
        ]
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding='utf-8', errors='replace')
        total_us = max(1.0, trim_duration * 1_000_000.0)
        for line in proc.stdout:
            line = line.strip()
            if line.startswith('out_time_us='):
                try:
                    us = float(line.split('=', 1)[1])
                    pct = min(99, max(1, int((us / total_us) * 100)))
                    job['progress'] = pct
                except ValueError:
                    pass
            elif line == 'progress=end':
                job['progress'] = 100
        proc.wait(timeout=180)
        if proc.returncode != 0 or not os.path.exists(out_path) or os.path.getsize(out_path) == 0:
            if extension in {'mp4', 'webm'} and file_size <= 15 * 1024 * 1024:
                fallback_name = f'{uuid.uuid4().hex}.{extension}'
                os.replace(raw_path, os.path.join(UPLOAD_FOLDER, fallback_name))
                job.update({
                    'status': 'done',
                    'progress': 100,
                    'url': f'/static/uploads/{fallback_name}',
                    'original_size': file_size,
                    'compressed_size': file_size,
                    'compressed': False,
                })
                return
            job.update({'status': 'error', 'message': 'FFmpeg không thể nén video này.'})
            return

        compressed_size = os.path.getsize(out_path)
        try:
            if os.path.exists(raw_path):
                os.remove(raw_path)
        except OSError:
            pass
        job.update({
            'status': 'done',
            'progress': 100,
            'url': f'/static/uploads/{out_name}',
            'original_size': file_size,
            'compressed_size': compressed_size,
            'compressed': True,
        })
    except Exception as e:
        try:
            if os.path.exists(raw_path):
                os.remove(raw_path)
        except OSError:
            pass
        job.update({'status': 'error', 'message': f'Lỗi nén video: {e}'})


@rpc_bp.route('/api/wallpaper/video', methods=['POST'])
@login_required
def api_upload_wallpaper_video():
    import threading
    file = request.files.get('video')
    if not file or not file.filename:
        return jsonify({'success': False, 'message': 'Chưa chọn video nền'}), 400

    extension = file.filename.rsplit('.', 1)[-1].lower()
    if extension not in {'mp4', 'webm', 'mov', 'mkv'}:
        return jsonify({'success': False, 'message': 'Chỉ hỗ trợ video MP4, WebM, MOV hoặc MKV'}), 400

    file.stream.seek(0, os.SEEK_END)
    file_size = file.stream.tell()
    file.stream.seek(0)
    if file_size <= 0 or file_size > 150 * 1024 * 1024:
        return jsonify({'success': False, 'message': 'Video gốc tối đa 150 MB'}), 413

    try:
        trim_start = max(0.0, float(request.form.get('trim_start', 0) or 0))
    except (TypeError, ValueError):
        trim_start = 0.0
    try:
        trim_duration = float(request.form.get('trim_duration', 0) or 0)
    except (TypeError, ValueError):
        trim_duration = 0.0
    if trim_duration <= 0 or trim_duration > 30.0:
        trim_duration = 30.0

    raw_name = f'{uuid.uuid4().hex}_raw.{extension}'
    raw_path = os.path.join(UPLOAD_FOLDER, raw_name)
    out_name = f'{uuid.uuid4().hex}.mp4'
    out_path = os.path.join(UPLOAD_FOLDER, out_name)
    file.save(raw_path)

    job_id = uuid.uuid4().hex
    _VIDEO_COMPRESS_JOBS[job_id] = {'status': 'processing', 'progress': 0}
    t = threading.Thread(
        target=_run_ffmpeg_compress_job,
        args=(job_id, raw_path, out_path, out_name, file_size, trim_start, trim_duration, extension),
        daemon=True,
    )
    t.start()
    return jsonify({'success': True, 'job_id': job_id})


@rpc_bp.route('/api/wallpaper/video/status/<job_id>', methods=['GET'])
@login_required
def api_wallpaper_video_status(job_id):
    job = _VIDEO_COMPRESS_JOBS.get(job_id)
    if not job:
        return jsonify({'success': False, 'status': 'error', 'message': 'Không tìm thấy tiến trình nén'}), 404
    return jsonify({'success': True, **job})

@rpc_bp.route('/api/presets', methods=['GET', 'POST'])
@login_required
def api_presets():
    user_id = session['user_id']
    if request.method == 'GET':
        with get_db() as conn:
            cursor = conn.cursor()
            cursor.execute('SELECT id, name, config, created_at FROM presets WHERE user_id = ? ORDER BY id DESC', (user_id,))
            rows = cursor.fetchall()
            presets = []
            for row in rows:
                try:
                    cfg = json.loads(row['config'])
                except Exception:
                    cfg = {}
                presets.append({'id': row['id'], 'name': row['name'], 'config': cfg, 'created_at': row['created_at']})
        return jsonify({'success': True, 'presets': presets})
    elif request.method == 'POST':
        data = request.get_json() or {}
        name = data.get('name', '').strip()
        config = data.get('config', {})
        if not name:
            return (jsonify({'success': False, 'message': 'Vui lòng cung cấp tên Preset'}), 400)
        with get_db() as conn:
            cursor = conn.cursor()
            cursor.execute('INSERT INTO presets (user_id, name, config) VALUES (?, ?, ?)', (user_id, name, json.dumps(config)))
            conn.commit()
            new_id = cursor.lastrowid
        return jsonify({'success': True, 'id': new_id, 'message': 'Đã lưu Preset thành công'})

@rpc_bp.route('/api/presets/<int:preset_id>', methods=['DELETE'])
@login_required
def api_delete_preset(preset_id):
    user_id = session['user_id']
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute('DELETE FROM presets WHERE id = ? AND user_id = ?', (preset_id, user_id))
        conn.commit()
    return jsonify({'success': True, 'message': 'Đã xóa Preset'})

registry.register_module(SubModule(
    key='rich_presence',
    category_key='rpc',
    title='Discord Rich Presence Master Engine',
    blueprint=rpc_bp,
    worker=rpc_worker,
    cleanup_handler=lambda: rpc_worker.stop()
))
