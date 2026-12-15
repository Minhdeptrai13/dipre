import os
import json

EFFECTS_FILE = os.path.join(os.path.dirname(__file__), 'discord_effects_data.json')
_EFFECTS_CACHE = None
_LIVE_EFFECTS_CACHE = None


def resolve_profile_effect_live(effect_id: str, token: str = None) -> dict:
    """Resolve effect từ JSON local hoặc nạp trực tiếp từ Discord /user-profile-effects nếu là effect mới."""
    res = resolve_profile_effect(effect_id)
    if res or not effect_id:
        return res
    global _LIVE_EFFECTS_CACHE
    eff_id_str = str(effect_id).strip()
    if (not _LIVE_EFFECTS_CACHE) and token:
        fetched = {}
        try:
            import requests
            r = requests.get(
                'https://discord.com/api/v9/user-profile-effects',
                headers={
                    'Authorization': token,
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                },
                timeout=6,
            )
            if r.status_code == 200:
                body = r.json() or {}
                configs = body.get('profile_effect_configs') if isinstance(body, dict) else (body if isinstance(body, list) else [])
                for cfg in (configs or []):
                    if not isinstance(cfg, dict):
                        continue
                    cid = str(cfg.get('id') or '')
                    sku = str(cfg.get('sku_id') or '')
                    effs = cfg.get('effects') or []
                    intro_u = ''
                    loop_u = ''
                    for e in effs:
                        if not isinstance(e, dict):
                            continue
                        src = e.get('src') or ''
                        if src and not intro_u:
                            intro_u = src
                        if src and e.get('loop'):
                            loop_u = src
                    entry = {
                        'id': cid or sku,
                        'title': cfg.get('title') or 'Discord Profile Effect',
                        'intro': intro_u or loop_u,
                        'loop': loop_u or intro_u,
                        'reduced': cfg.get('reduced_motion_src') or intro_u or loop_u,
                    }
                    if cid:
                        fetched[cid] = entry
                    if sku:
                        fetched[sku] = entry
        except Exception:
            pass
        if fetched:
            _LIVE_EFFECTS_CACHE = fetched
    if isinstance(_LIVE_EFFECTS_CACHE, dict) and eff_id_str in _LIVE_EFFECTS_CACHE:
        return _LIVE_EFFECTS_CACHE[eff_id_str]
    return None

def load_effects():
    global _EFFECTS_CACHE
    if _EFFECTS_CACHE is not None:
        return _EFFECTS_CACHE
    if os.path.exists(EFFECTS_FILE):
        try:
            with open(EFFECTS_FILE, 'r', encoding='utf-8') as f:
                _EFFECTS_CACHE = json.load(f)
                return _EFFECTS_CACHE
        except Exception:
            pass
    _EFFECTS_CACHE = {}
    return _EFFECTS_CACHE

def resolve_profile_effect(effect_id: str) -> dict:
    """Chuyển đổi SKU ID / Effect ID của Discord thành URL APNG động thực tế 1:1"""
    if not effect_id:
        return None
        
    eff_id_str = str(effect_id).strip()
    effects = load_effects()
    
    if eff_id_str in effects:
        item = effects[eff_id_str]
        return {
            'id': eff_id_str,
            'title': item.get('title', 'Discord Profile Effect'),
            'intro': item.get('intro') or item.get('loop'),
            'loop': item.get('loop') or item.get('intro'),
            'reduced': item.get('reduced')
        }
        
    for k, v in effects.items():
        if eff_id_str.lower() in v.get('title', '').lower():
            return {
                'id': k,
                'title': v.get('title'),
                'intro': v.get('intro') or v.get('loop'),
                'loop': v.get('loop') or v.get('intro'),
                'reduced': v.get('reduced')
            }
            
    if eff_id_str.startswith('http'):
        return {
            'id': 'custom',
            'title': 'Custom Effect',
            'intro': eff_id_str,
            'loop': eff_id_str,
            'reduced': eff_id_str
        }

    return None
