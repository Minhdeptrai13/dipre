import io
import os

import pytest
from flask import Flask

from modules.account import routes as account_routes
from modules.rpc import routes as rpc_routes


@pytest.fixture
def app(tmp_path, monkeypatch):
    app = Flask(__name__)
    app.secret_key = 'route-test'
    app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024
    app.config['UPLOAD_FOLDER'] = str(tmp_path)
    app.register_blueprint(rpc_routes.rpc_bp)
    app.register_blueprint(account_routes.account_bp)
    monkeypatch.setattr(rpc_routes, 'UPLOAD_FOLDER', str(tmp_path))
    return app


@pytest.fixture
def client(app):
    client = app.test_client()
    with client.session_transaction() as session:
        session['user_id'] = 'test-user'
    return client


@pytest.mark.parametrize(
    ('filename', 'video_bytes'),
    [
        ('wallpaper.mp4', b'\x00\x00\x00\x18ftypisomvideo'),
        ('wallpaper.webm', b'\x1a\x45\xdf\xa3video'),
    ],
)
def test_video_wallpaper_upload_saves_supported_video(app, client, filename, video_bytes):
    response = client.post(
        '/api/wallpaper/video',
        data={'video': (io.BytesIO(video_bytes), filename)},
        content_type='multipart/form-data',
    )

    assert response.status_code == 200
    result = response.get_json()
    assert result['success'] is True
    assert result['url'].endswith(f".{filename.rsplit('.', 1)[1]}")
    with open(os.path.join(app.config['UPLOAD_FOLDER'], result['filename']), 'rb') as saved:
        assert saved.read() == video_bytes


def test_video_wallpaper_upload_rejects_invalid_signature(client):
    response = client.post(
        '/api/wallpaper/video',
        data={'video': (io.BytesIO(b'not a video'), 'wallpaper.mp4')},
        content_type='multipart/form-data',
    )

    assert response.status_code == 400


def test_video_wallpaper_upload_enforces_size_limit(client):
    video_bytes = b'\x00\x00\x00\x18ftypisom' + b'x' * (12 * 1024 * 1024)
    response = client.post(
        '/api/wallpaper/video',
        data={'video': (io.BytesIO(video_bytes), 'wallpaper.mp4')},
        content_type='multipart/form-data',
    )

    assert response.status_code == 413


def test_video_wallpaper_upload_requires_login(app):
    response = app.test_client().post('/api/wallpaper/video')

    assert response.status_code == 401


class FakeResponse:
    def __init__(self, status_code, payload):
        self.status_code = status_code
        self.payload = payload

    def json(self):
        return self.payload


class FakeDiscord:
    def __init__(self, quest_status=200):
        self.quest_status = quest_status

    def get(self, url, **kwargs):
        if 'virtual-currency/balance' in url:
            return FakeResponse(200, {'balance': 780})
        if self.quest_status != 200:
            return FakeResponse(self.quest_status, {})
        return FakeResponse(200, {
            'quests': [{
                'id': 'quest-1',
                'application_id': '123',
                'config': {
                    'application': {'id': '123', 'name': 'Sample Game', 'icon': 'abc123'},
                    'messages': {'quest_name': 'Sample Quest', 'game_title': 'Sample Game'},
                    'assets': {'quest_bar_hero': 'hero.png', 'hero': 'backup.png'},
                    'task_config_v2': {'tasks': {'PLAY_ON_DESKTOP': {'target': 3}}},
                    'rewards_config': {'rewards': [{'orb_quantity': 200}]},
                },
                'user_status': {'progress': {'PLAY_ON_DESKTOP': {'value': 3}}},
            }],
        })


def test_quest_api_returns_artwork_orbs_and_claimable_progress(client, monkeypatch):
    monkeypatch.setattr(account_routes, '_resolve_active_token', lambda *_args: 'test-token')
    monkeypatch.setattr(account_routes, '_DISCORD_HTTP', FakeDiscord())

    response = client.get('/api/discord/quests')

    assert response.status_code == 200
    result = response.get_json()
    quest = result['quests'][0]
    assert result['success'] is True
    assert result['orbs'] == 780
    assert result['orbs_loaded'] is True
    assert quest['hero_images'][0].endswith('/quests/quest-1/hero.png')
    assert quest['application_image'].endswith('/app-icons/123/abc123.png?size=128')
    assert quest['progress_pct'] == 100
    assert quest['completed_at'] == ''


def test_quest_api_reports_discord_auth_errors(client, monkeypatch):
    monkeypatch.setattr(account_routes, '_resolve_active_token', lambda *_args: 'test-token')
    monkeypatch.setattr(account_routes, '_DISCORD_HTTP', FakeDiscord(403))

    response = client.get('/api/discord/quests')

    assert response.status_code == 502
    assert response.get_json()['success'] is False
    assert 'Token Discord' in response.get_json()['message']
