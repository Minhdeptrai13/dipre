import os
import json
import re


def _clean_snowflake_id(raw) -> str:
    if not raw:
        return ''
    if isinstance(raw, dict):
        raw = raw.get('sku_id') or raw.get('id') or ''
    s = str(raw).strip()
    if not s or s.startswith('http'):
        return s
    if s.isdigit():
        return s
    m = re.search(r'\b(\d{17,20})\b', s)
    return m.group(1) if m else s

EFFECTS_FILE = os.path.join(os.path.dirname(__file__), 'discord_effects_data.json')
_EFFECTS_CACHE = None
_LIVE_EFFECTS_CACHE = None
_LIVE_PRODUCTS_CACHE = {}
_LIVE_FRAMES_CACHE = {}
_LIVE_SHOP_CATALOG = None


def _fetch_collectibles_catalog(token: str = None) -> dict:
    """Fetch và cache catalog /collectibles-categories làm fallback cho Profile Effects & Frames."""
    global _LIVE_SHOP_CATALOG
    if _LIVE_SHOP_CATALOG is not None:
        return _LIVE_SHOP_CATALOG
    if not token:
        return {}
    indexed = {}
    try:
        import requests
        r = requests.get(
            'https://discord.com/api/v9/collectibles-categories?include_bundles=false',
            headers={
                'Authorization': token,
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            timeout=6,
        )
        if r.status_code == 200:
            cats = r.json() or []
            if isinstance(cats, dict):
                cats = cats.get('categories') or []
            for cat in (cats or []):
                if not isinstance(cat, dict):
                    continue
                for prod in (cat.get('products') or []):
                    if not isinstance(prod, dict):
                        continue
                    psku = str(prod.get('sku_id') or prod.get('id') or '').strip()
                    if psku:
                        indexed[psku] = prod
                    for it in (prod.get('items') or []):
                        if isinstance(it, dict):
                            isku = str(it.get('sku_id') or it.get('id') or '').strip()
                            if isku:
                                indexed[isku] = it
    except Exception:
        pass
    _LIVE_SHOP_CATALOG = indexed
    return _LIVE_SHOP_CATALOG


def _fetch_collectibles_product(sku_id: str, token: str = None) -> dict:
    """Fetch và cache JSON từ Discord /collectibles-products/{sku_id}."""
    sid = str(sku_id or '').strip()
    if not sid or not token:
        return None
    if sid in _LIVE_PRODUCTS_CACHE:
        return _LIVE_PRODUCTS_CACHE[sid]
    try:
        import requests
        r = requests.get(
            f'https://discord.com/api/v9/collectibles-products/{sid}',
            headers={
                'Authorization': token,
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            timeout=6,
        )
        if r.status_code == 200:
            data = r.json() or {}
            if isinstance(data, dict):
                _LIVE_PRODUCTS_CACHE[sid] = data
                return data
    except Exception:
        pass
    _LIVE_PRODUCTS_CACHE[sid] = None
    return None


def _extract_effect_urls_from_dict(cfg: dict) -> dict:
    """Chuẩn hoá object effect config/item thành dict media {id, sku_id, title, intro, loop, reduced, thumbnail}."""
    if not isinstance(cfg, dict):
        return None
    cid = str(cfg.get('id') or '')
    sku = str(cfg.get('sku_id') or cid or '')
    effs = cfg.get('effects') or []
    intro_u = ''
    loop_u = ''
    for e in effs:
        if not isinstance(e, dict):
            continue
        src = e.get('src') or e.get('animated_image_url') or e.get('static_image_url') or ''
        if src and not intro_u:
            intro_u = src
        if src and e.get('loop'):
            loop_u = src
    anim_u = cfg.get('animated_image_url') or ''
    stat_u = cfg.get('static_image_url') or ''
    thumb_u = cfg.get('thumbnail_preview_src') or cfg.get('reduced_motion_src') or stat_u or intro_u or loop_u
    intro_final = intro_u or anim_u or loop_u or thumb_u
    loop_final = loop_u or anim_u or intro_u or thumb_u
    if not (intro_final or loop_final or thumb_u):
        return None
    return {
        'id': cid or sku,
        'sku_id': sku or cid,
        'title': cfg.get('title') or cfg.get('name') or 'Discord Profile Effect',
        'intro': intro_final,
        'loop': loop_final,
        'reduced': cfg.get('reduced_motion_src') or stat_u or thumb_u or intro_final,
        'thumbnail': thumb_u,
    }


def resolve_profile_effect_live(effect_id: str, token: str = None) -> dict:
    """Resolve effect từ JSON local, /user-profile-effects hoặc /collectibles-products/{sku_id}."""
    res = resolve_profile_effect(effect_id)
    if res or not effect_id:
        return res
    global _LIVE_EFFECTS_CACHE
    eff_id_str = _clean_snowflake_id(effect_id)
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
                    entry = _extract_effect_urls_from_dict(cfg)
                    if not entry:
                        continue
                    cid = str(cfg.get('id') or '')
                    sku = str(cfg.get('sku_id') or '')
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

    prod = _fetch_collectibles_product(eff_id_str, token)
    if not prod:
        prod = _fetch_collectibles_catalog(token).get(eff_id_str)
    if isinstance(prod, dict):
        candidates = [prod] + ([it for it in (prod.get('items') or []) if isinstance(it, dict)])
        for c in candidates:
            if isinstance(c.get('profile_effect'), dict):
                entry = _extract_effect_urls_from_dict(c.get('profile_effect'))
                if entry:
                    return entry
            entry = _extract_effect_urls_from_dict(c)
            if entry:
                return entry
    return None


def _asset_hash_to_cdn(asset_val: str, filename: str = 'asset.png') -> str:
    val = str(asset_val or '').strip()
    if not val:
        return ''
    if val.startswith('http'):
        return val
    clean = val.lstrip('/')
    if clean.endswith('.png') or clean.endswith('.webp') or clean.endswith('.webm') or clean.endswith('.gif'):
        return f'https://cdn.discordapp.com/assets/collectibles/{clean}'
    if not clean.endswith('/'):
        clean += '/'
    return f'https://cdn.discordapp.com/assets/collectibles/{clean}{filename}'


def _normalize_frame_layers(raw_layers) -> list:
    out = []
    for idx, ly in enumerate(raw_layers or []):
        if not isinstance(ly, dict):
            continue
        assets_d = ly.get('assets') if isinstance(ly.get('assets'), dict) else {}
        src = (
            ly.get('animated_image_url')
            or assets_d.get('animated')
            or ly.get('src')
            or ly.get('asset_url')
            or ly.get('url')
            or _asset_hash_to_cdn(ly.get('asset'), 'asset.png')
            or ''
        )
        static_src = (
            ly.get('static_image_url')
            or assets_d.get('static')
            or ly.get('static_src')
            or _asset_hash_to_cdn(ly.get('asset'), 'static.png')
            or src
        )
        if not (src or static_src):
            continue
        out.append({
            'id': str(ly.get('id') or idx),
            'src': src or static_src,
            'static_src': static_src or src,
            'type': ly.get('type', 1),
            'order': ly.get('order', idx),
            'anchor': ly.get('anchor', 0),
            'responsive': bool(ly.get('responsive', False)),
        })
    out.sort(key=lambda x: x.get('order', 0))
    return out


def _extract_frame_from_dict(fobj: dict, fallback_sku: str = '') -> dict:
    if not isinstance(fobj, dict):
        return None
    sku = str(fobj.get('sku_id') or fobj.get('id') or fallback_sku or '').strip()
    layers = _normalize_frame_layers(fobj.get('layers'))
    assets_d = fobj.get('assets') if isinstance(fobj.get('assets'), dict) else {}
    raw_asset = fobj.get('asset') or ''
    anim_u = (
        fobj.get('animated_image_url')
        or assets_d.get('animated')
        or fobj.get('asset_url')
        or _asset_hash_to_cdn(raw_asset, 'asset.png')
        or ''
    )
    stat_u = (
        fobj.get('static_image_url')
        or assets_d.get('static')
        or fobj.get('thumbnail_preview_src')
        or _asset_hash_to_cdn(raw_asset, 'static.png')
        or ''
    )
    if not anim_u and layers:
        anim_u = layers[0].get('src') or ''
    if not stat_u and layers:
        stat_u = layers[0].get('static_src') or anim_u
    if not (anim_u or stat_u or layers):
        return None
    return {
        'sku_id': sku,
        'title': fobj.get('label') or fobj.get('accessibility_label') or fobj.get('title') or fobj.get('name') or 'Discord Profile Frame',
        'static_url': stat_u or anim_u,
        'animated_url': anim_u or stat_u,
        'inner_width': fobj.get('inner_width') or 300,
        'overflow_top': fobj.get('overflow_top') or 16,
        'overflow_bottom': fobj.get('overflow_bottom') or 12,
        'overflow_horizontal': fobj.get('overflow_horizontal') or 12,
        'layers': layers,
    }


def resolve_profile_frame_live(frame_obj, token: str = None) -> dict:
    """Resolve Profile Frame (Viền/Khung hồ sơ) từ inline payload, /collectibles-products/{sku_id} hoặc /collectibles-categories."""
    if not frame_obj:
        return None
    if isinstance(frame_obj, str):
        sku = frame_obj.strip()
        fdict = {'sku_id': sku}
    elif isinstance(frame_obj, dict):
        fdict = frame_obj
        sku = str(fdict.get('sku_id') or fdict.get('id') or '').strip()
    else:
        return None

    inline = _extract_frame_from_dict(fdict, sku)
    if inline:
        return inline
    if not sku:
        return None
    if sku in _LIVE_FRAMES_CACHE:
        return _LIVE_FRAMES_CACHE[sku]

    prod = _fetch_collectibles_product(sku, token)
    if not prod:
        prod = _fetch_collectibles_catalog(token).get(sku)
    if isinstance(prod, dict):
        candidates = []
        for it in (prod.get('items') or []):
            if isinstance(it, dict):
                if isinstance(it.get('profile_frame'), dict):
                    candidates.append(it.get('profile_frame'))
                if it.get('type') == 3 or it.get('layers') or it.get('inner_width') or it.get('static_image_url') or it.get('animated_image_url') or it.get('asset_url') or it.get('asset'):
                    candidates.append(it)
        if isinstance(prod.get('profile_frame'), dict):
            candidates.append(prod.get('profile_frame'))
        candidates.append(prod)
        for c in candidates:
            parsed = _extract_frame_from_dict(c, sku)
            if parsed:
                _LIVE_FRAMES_CACHE[sku] = parsed
                return parsed

    _LIVE_FRAMES_CACHE[sku] = None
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

    eff_id_str = _clean_snowflake_id(effect_id)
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
