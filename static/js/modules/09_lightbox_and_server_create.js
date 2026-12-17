    /* ---------- IN-APP IMAGE LIGHTBOX & CREATE SERVER MODAL ---------- */
    let lbScale = 1;
    function openImageLightbox(url, authorName, authorAvatar, ts) {
      const box = document.getElementById('dc-image-lightbox');
      const img = document.getElementById('lb-main-img');
      const av = document.getElementById('lb-author-avatar');
      const nm = document.getElementById('lb-author-name');
      const tm = document.getElementById('lb-timestamp');
      const orig = document.getElementById('lb-open-orig');
      if (!box || !img) return;
      lbScale = 1;
      img.style.transform = 'scale(1)';
      img.src = url;
      if (av) av.src = authorAvatar || 'https://cdn.discordapp.com/embed/avatars/0.png';
      if (nm) nm.textContent = authorName || 'Discord';
      if (tm) tm.textContent = ts || '';
      if (orig) orig.href = url;
      box.classList.remove('hidden');
      refreshIcons();
    }
    function closeImageLightbox() {
      const box = document.getElementById('dc-image-lightbox');
      if (box) box.classList.add('hidden');
    }
    function zoomImageLightbox(delta) {
      const img = document.getElementById('lb-main-img');
      if (!img) return;
      lbScale = Math.max(0.5, Math.min(3, lbScale + delta));
      img.style.transform = `scale(${lbScale})`;
    }

    let newGuildIconDataUri = '';
    function setCreateGuildStep(step) {
      ['cg-step-1', 'cg-step-2', 'cg-step-3', 'cg-step-join'].forEach(id => {
        document.getElementById(id)?.classList.add('hidden');
      });
      const targetId = step === 'join' ? 'cg-step-join' : `cg-step-${step}`;
      document.getElementById(targetId)?.classList.remove('hidden');
      if (step === 3) {
        const nm = document.getElementById('dc-new-guild-name');
        if (nm && !nm.value.trim()) {
          const dName = (state.myDiscordProfile && (state.myDiscordProfile.global_name || state.myDiscordProfile.username)) || getMainAccount()?.name || 'Minh';
          nm.value = `Máy chủ của ${dName}`;
        }
      }
      refreshIcons();
    }
    function chooseGuildTemplate(tpl) {
      setCreateGuildStep(2);
    }
    function openCreateGuildModal() {
      newGuildIconDataUri = '';
      const nm = document.getElementById('dc-new-guild-name');
      if (nm) nm.value = '';
      const prev = document.getElementById('dc-new-guild-icon-preview');
      const ph = document.getElementById('dc-new-guild-icon-ph');
      if (prev) { prev.src = ''; prev.classList.add('hidden'); }
      if (ph) ph.classList.remove('hidden');
      setCreateGuildStep(1);
      const m = document.getElementById('dc-create-guild-modal');
      if (m) m.classList.remove('hidden');
      refreshIcons();
    }
    function closeCreateGuildModal() {
      const m = document.getElementById('dc-create-guild-modal');
      if (m) m.classList.add('hidden');
    }
    function handleNewGuildIconFile(inp) {
      const f = inp && inp.files && inp.files[0];
      if (!f) return;
      _resizeImageClient(f, 256, 256, (uri) => {
        newGuildIconDataUri = uri;
        const prev = document.getElementById('dc-new-guild-icon-preview');
        const ph = document.getElementById('dc-new-guild-icon-ph');
        if (prev) { prev.src = uri; prev.classList.remove('hidden'); }
        if (ph) ph.classList.add('hidden');
      });
    }
    async function submitJoinGuildInvite(explicitInvite = '', captchaKey = '', captchaRqtoken = '') {
      const inv = explicitInvite || (document.getElementById('dc-join-invite-input')?.value?.trim() || '');
      if (!inv) { showToast('Vui lòng nhập mã hoặc link lời mời Discord'); return; }
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      showToast(`Đang tham gia máy chủ (${inv})...`);
      try {
        const res = await fetch('/api/discord/join_invite', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ invite: inv, account_id: accIdParam, captcha_key: captchaKey, captcha_rqtoken: captchaRqtoken })
        });
        const data = await res.json();
        if (data && data.success) {
          closeDiscordCaptchaModal();
          closeCreateGuildModal();
          showToast(data.message || 'Đã tham gia máy chủ!');
          await syncRealInbox();
        } else if (data && data.captcha_required) {
          openDiscordCaptchaModal(data, (tok, rq) => submitJoinGuildInvite(inv, tok, rq));
        } else {
          showToast((data && data.message) || 'Không thể tham gia máy chủ');
        }
      } catch (e) { showToast('Lỗi kết nối khi tham gia máy chủ'); }
    }
    async function submitCreateGuild(captchaKey = '', captchaRqtoken = '') {
      const nm = document.getElementById('dc-new-guild-name')?.value?.trim() || '';
      if (nm.length < 2) { showToast('Vui lòng nhập tên Server (ít nhất 2 ký tự)'); return; }
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      showToast('Đang tạo máy chủ mới...');
      try {
        const res = await fetch('/api/discord/create_guild', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: nm, icon_data_uri: newGuildIconDataUri, account_id: accIdParam, captcha_key: captchaKey, captcha_rqtoken: captchaRqtoken })
        });
        const data = await res.json();
        if (data && data.success) {
          closeDiscordCaptchaModal();
          closeCreateGuildModal();
          showToast(`Đã tạo máy chủ "${nm}"!`);
          await syncRealInbox();
        } else if (data && data.captcha_required) {
          openDiscordCaptchaModal(data, (tok, rq) => submitCreateGuild(tok, rq));
        } else {
          showToast((data && data.message) || 'Không thể tạo máy chủ');
        }
      } catch (e) {
        showToast('Lỗi kết nối khi tạo máy chủ');
      }
    }

    function renderProfileEffectPickerGrid(q = '') {
      const grid = document.getElementById('dc-prof-effect-grid');
      const sel = document.getElementById('dc-prof-effect-select');
      if (!grid) return;
      const needle = (q || '').trim().toLowerCase();
      const curVal = sel ? String(sel.value || '') : '';
      const filtered = (availableDiscordEffects || []).filter(ef => !needle || (ef.title || '').toLowerCase().includes(needle));
      const noneActive = !curVal;
      const tilesHtml = filtered.slice(0, 36).map(ef => {
        const eid = String(ef.id || ef.sku_id || '');
        const on = eid && eid === curVal;
        const imgSrc = ef.thumbnail || ef.reduced || ef.loop || ef.intro || '';
        return `
          <button type="button" data-eff-id="${escapeHtmlAi(eid)}" onclick="selectProfileEffectTile(this.dataset.effId)" title="${escapeHtmlAi(ef.title)}"
            class="relative h-14 rounded-[6px] overflow-hidden border ${on ? 'border-[#5865F2] ring-2 ring-[#5865F2]/50' : 'border-white/10 hover:border-white/30'} bg-[#111214] text-left group">
            ${imgSrc ? `<img src="${escapeHtmlAi(imgSrc)}" class="w-full h-full object-cover opacity-80 group-hover:opacity-100" loading="lazy" />` : ''}
            ${ef.owned ? `<span class="absolute top-0.5 right-0.5 px-1 rounded bg-[#23A55A] text-[8.5px] font-bold text-white">Có</span>` : ''}
            <span class="absolute inset-x-0 bottom-0 px-1 py-0.5 bg-black/70 text-[9px] text-white truncate">${escapeHtmlAi(ef.title)}</span>
          </button>`;
      }).join('');
      grid.innerHTML = `
        <button type="button" onclick="selectProfileEffectTile('')"
          class="h-14 rounded-[6px] border ${noneActive ? 'border-[#5865F2] ring-2 ring-[#5865F2]/50' : 'border-white/10 hover:border-white/30'} bg-[#2B2D31] flex flex-col items-center justify-center text-[10px] text-[#DBDEE1]">
          <i data-lucide="ban" class="w-3.5 h-3.5 mb-0.5"></i><span>Không</span>
        </button>${tilesHtml}`;
      refreshIcons();
    }

    function selectProfileEffectTile(effId) {
      const sel = document.getElementById('dc-prof-effect-select');
      if (sel) {
        if (effId && !Array.from(sel.options).some(o => String(o.value) === String(effId))) {
          const ef = availableDiscordEffects.find(x => String(x.id || x.sku_id) === String(effId));
          if (ef) sel.add(new Option(ef.title || effId, effId));
        }
        sel.value = effId || '';
      }
      updateDcProfileLivePreview();
      renderProfileEffectPickerGrid(document.getElementById('dc-prof-effect-search')?.value || '');
    }

    function filterDiscordEffectOptions(q) {
      const sel = document.getElementById('dc-prof-effect-select');
      if (sel) {
        const needle = (q || '').trim().toLowerCase();
        const curVal = sel.value;
        const filtered = availableDiscordEffects.filter(ef => !needle || (ef.title || '').toLowerCase().includes(needle));
        sel.innerHTML = '<option value="">Không dùng hiệu ứng hồ sơ</option>' +
          filtered.map(ef => `<option value="${escapeHtmlAi(ef.id)}">${escapeHtmlAi(ef.title)}${ef.owned ? ' (Đã sở hữu)' : ''}</option>`).join('');
        if (curVal) sel.value = curVal;
      }
      renderProfileEffectPickerGrid(q);
    }

    async function toggleBrowserMicMonitor() {
      const btn = document.getElementById('voice-mic-live-btn');
      const bar = document.getElementById('voice-mic-meter-bar');
      const sBar = document.getElementById('settings-mic-meter');
      if (voiceStageStream) {
        if (voiceStageRaf) cancelAnimationFrame(voiceStageRaf);
        voiceStageStream.getTracks().forEach(t => t.stop());
        voiceStageStream = null;
        if (bar) bar.style.width = '0%';
        if (sBar) sBar.style.width = '0%';
        if (btn) btn.innerHTML = '<i data-lucide="mic" class="w-3.5 h-3.5 text-emerald-400"></i><span>Bật Mic Trình Duyệt</span>';
        refreshIcons();
        return;
      }
      try {
        voiceStageStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        const actx = new (window.AudioContext || window.webkitAudioContext)();
        const src = actx.createMediaStreamSource(voiceStageStream);
        const analyser = actx.createAnalyser();
        analyser.fftSize = 128;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!voiceStageStream) return;
          analyser.getByteFrequencyData(buf);
          const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
          const pct = Math.min(100, Math.round(avg * 2.2));
          if (bar) bar.style.width = `${pct}%`;
          if (sBar) sBar.style.width = `${pct}%`;
          voiceStageRaf = requestAnimationFrame(tick);
        };
        tick();
        if (btn) btn.innerHTML = '<i data-lucide="mic" class="w-3.5 h-3.5 text-rose animate-pulse"></i><span>Đang thu Mic (Tắt)</span>';
        refreshIcons();
      } catch (err) {
        showToast('Trình duyệt chưa cấp quyền Micro.');
      }
    }

    async function startPushToTalk() {
      if (!voiceStageStream) await toggleBrowserMicMonitor();
      if (!voiceStageStream || (voiceRecorder && voiceRecorder.state === 'recording')) return;
      try {
        voiceRecChunks = [];
        voiceRecorder = new MediaRecorder(voiceStageStream);
        voiceRecorder.ondataavailable = (ev) => { if (ev.data.size > 0) voiceRecChunks.push(ev.data); };
        voiceRecorder.onstop = async () => {
          if (!voiceRecChunks.length) return;
          const blob = new Blob(voiceRecChunks, { type: 'audio/webm' });
          const fd = new FormData();
          fd.append('audio', blob, 'ptt.webm');
          if (state.activeVoiceChannelId) fd.append('channel_id', state.activeVoiceChannelId);
          try {
            const res = await fetch('/api/voice/speak', { method: 'POST', body: fd });
            const d = await res.json();
            showToast((d && d.message) || 'Đã xử lý đoạn thoại');
          } catch (e) { }
        };
        voiceRecorder.start();
        const pttBtn = document.getElementById('voice-ptt-btn');
        if (pttBtn) pttBtn.classList.add('ring-2', 'ring-teal');
      } catch (e) { }
    }

    function stopPushToTalk() {
      const pttBtn = document.getElementById('voice-ptt-btn');
      if (pttBtn) pttBtn.classList.remove('ring-2', 'ring-teal');
      if (voiceRecorder && voiceRecorder.state === 'recording') {
        voiceRecorder.stop();
      }
    }

    function toggleInboxStatusPopover(e) {
      if (e) e.stopPropagation();
      const pop = document.getElementById('inbox-status-popover');
      if (!pop) return;
      // Portal out of Col 2 overflow-hidden onto document.body so Nitro card is never clipped
      if (pop.parentElement !== document.body) {
        document.body.appendChild(pop);
      }
      const willOpen = pop.classList.contains('hidden');
      pop.classList.toggle('hidden');
      if (willOpen) {
        const dock = document.getElementById('inbox-user-dock');
        if (dock) {
          const r = dock.getBoundingClientRect();
          pop.style.left = `${Math.max(12, Math.round(r.left))}px`;
          pop.style.bottom = `${Math.max(12, Math.round(window.innerHeight - r.top + 8))}px`;
          pop.style.top = 'auto';
        }
        if (!state.myDiscordProfile || (!state.myDiscordProfile.profile_effect_data && !state.myDiscordProfile.theme_colors)) {
          syncMyDiscordDockProfile();
        } else {
          applyMyDockBranding(state.myDiscordProfile);
        }
      }
    }

    async function setDiscordPresenceStatus(status) {
      const pop = document.getElementById('inbox-status-popover');
      if (pop) pop.classList.add('hidden');
      const map = {
        online: { text: 'Trực tuyến', cls: 'bg-emerald-400' },
        idle: { text: 'Chờ', cls: 'bg-amber-400' },
        dnd: { text: 'Không làm phiền', cls: 'bg-rose-500' },
        invisible: { text: 'Ẩn', cls: 'bg-zinc-400' },
      };
      const meta = map[status] || map.online;
      const dot = document.getElementById('inbox-dock-status-dot');
      const lbl = document.getElementById('inbox-dock-status-label');
      if (dot) dot.className = `absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ${meta.cls} ring-2 ring-[#232428]`;
      if (lbl) lbl.textContent = meta.text;

      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch('/api/discord/set_status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status, account_id: accIdParam })
        });
        const data = await res.json();
        if (data && data.success) {
          showToast(`Đã đổi trạng thái sang ${meta.text}`);
        } else {
          showToast((data && data.message) || 'Không thể đổi trạng thái Discord');
        }
      } catch (e) {
        showToast('Lỗi kết nối khi đổi trạng thái Discord');
      }
    }

    const DISCORD_EMOJI_CATALOG = [
      { id: 'freq', label: 'Thường dùng', icon: '🕒', emojis: ['😀', '😂', '🥹', '😍', '🥰', '😘', '😎', '🥳', '🤩', '🤔', '🤫', '🫡', '😭', '😤', '😡', '🤬', '😱', '😳', '🥺', '😏', '😒', '🙄', '😬', '😴', '🤤', '🤮', '🤧', '🤯', '🥴', '🤠', '🤡', '👻', '💀', '👽', '🤖', '💩', '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💔', '❤️‍🔥', '💖', '💘', '👍', '👎', '👏', '🙌', '🤝', '🙏', '✌️', '🤞', '🤟', '🤘', '👌', '🤌', '🤏', '👈', '👉', '👆', '👇', '🔥', '✨', '⚡', '💥', '💫', '🎉', '🎊', '🎁', '🏆', '💎', '💯', '🚀', '✅', '❌', '⚠️', '🎮', '🎵', '🔊', '📌', '💻', '🌙', '☀️', '🍀'] },
      { id: 'faces', label: 'Mặt cười & Cảm xúc', icon: '😀', emojis: ['😃', '😄', '😁', '😆', '😅', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😌', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🫣', '🫢', '🫠', '🫤', '😑', '😐', '😶', '🫥', '😮', '😯', '😲', '🥱', '😵', '🤐', '😷', '🤒', '🤕', '😈', '👿', '👹', '👺'] },
      { id: 'animals', label: 'Động vật & Tự nhiên', icon: '🐱', emojis: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🙈', '🙉', '🙊', '🐔', '🐧', '🐦', '🦆', '🦅', '🦉', '🐺', '🐗', '🐴', '🦄', '🐝', '🦋', '🐢', '🐍', '🐉', '🦖', '🐳', '🐬', '🦈', '🐙', '🌸', '🌹', '🌺', '🌻', '🌲', '🔥', '🌊', '❄️'] },
      { id: 'food', label: 'Đồ ăn & Thức uống', icon: '🍔', emojis: ['🍕', '🍔', '🍟', '🌭', '🥪', '🌮', '🌯', '🍜', '🍝', '🍣', '🍤', '🥟', '🍩', '🍪', '🎂', '🍰', '🧁', '🍫', '🍬', '🍭', '☕', '🍵', '🧋', '🍺', '🍻', '🥂', '🍷', '🥃', '🍸'] },
      { id: 'activities', label: 'Hoạt động & Đối tượng', icon: '⚽', emojis: ['⚽', '🏀', '🏈', '⚾', '🎾', '🏐', '🎱', '🏓', '🏸', '🥊', '🎮', '🕹️', '🎲', '🧩', '♟️', '🎭', '🎨', '🎬', '🎤', '🎧', '🎼', '🎹', '🥁', '🎷', '🎸', '🎺', '🎻', '🚗', '✈️', '🛸', '⌚', '📱', '💻', '⌨️', '🖥️', '📷', '💡', '🔑', '🔒', '🛡️', '⚔️'] }
    ];
    const QUICK_EMOJIS = DISCORD_EMOJI_CATALOG[0].emojis;
    let activeMediaTab = 'emoji';
    let mpSearchTimer = null;
    let cachedAllEmojiGroups = null;
    const mediaPickerStickerCache = new Map();
    const mediaPickerEmojiCache = new Map();
    const mediaPickerGifCache = new Map();
    let mediaPickerRenderId = 0;
    let mediaPickerResultLimit = 48;
    let mediaPickerLastQuery = '';
    const GIF_CATEGORY_TILES = [
      { label: '⭐ Ưa thích', query: '__fav__', bg: 'from-[#5865F2] to-[#3B449E]' },
      { label: '📈 Xu hướng', query: '__trending__', bg: 'from-zinc-700 to-zinc-900' },
      { label: 'hello', query: 'hello anime', bg: 'from-slate-700 to-slate-900' },
      { label: 'lol', query: 'funny meme', bg: 'from-zinc-800 to-black' },
      { label: 'love', query: 'love heart cute', bg: 'from-rose-900/70 to-amber-900/60' },
      { label: 'vibe', query: 'anime vibe', bg: 'from-teal-800/70 to-indigo-900/70' },
    ];

    function toggleMediaPicker(tab = null, e = null) {
      if (e) e.stopPropagation();
      const picker = document.getElementById('dc-media-picker');
      const mpop = document.getElementById('inbox-mention-popover');
      const pmenu = document.getElementById('inbox-plus-menu');
      if (mpop) mpop.classList.add('hidden');
      if (pmenu) pmenu.classList.add('hidden');
      if (!picker) return;
      const wasHidden = picker.classList.contains('hidden');
      if (!wasHidden && tab && activeMediaTab === tab) {
        picker.classList.add('hidden');
        return;
      }
      picker.classList.remove('hidden');
      switchMediaPickerTab(tab || activeMediaTab);
      refreshIcons();
    }

    function switchMediaPickerTab(tab) {
      clearTimeout(mpSearchTimer);
      activeMediaTab = tab || 'emoji';
      mediaPickerResultLimit = 48;
      mediaPickerLastQuery = '';
      document.querySelectorAll('#dc-media-picker .mp-tab').forEach(btn => {
        const on = btn.dataset.mpTab === activeMediaTab;
        btn.className = on
          ? 'mp-tab px-3 py-1 rounded-lg text-[12px] font-semibold text-white bg-white/15 transition-colors'
          : 'mp-tab px-3 py-1 rounded-lg text-[12px] font-semibold text-zinc-400 hover:text-white transition-colors';
      });
      const inp = document.getElementById('dc-mp-search');
      if (inp) {
        inp.value = '';
        inp.placeholder = activeMediaTab === 'gif' ? 'Tìm kiếm GIF (Tenor / Discord)...' : (activeMediaTab === 'sticker' ? 'Tìm kiếm Sticker...' : 'Tìm kiếm Emoji hoặc Server...');
      }
      renderMediaPickerBody('');
    }

    function onMediaPickerSearch(q) {
      clearTimeout(mpSearchTimer);
      mediaPickerResultLimit = 48;
      mediaPickerLastQuery = q || '';
      mpSearchTimer = setTimeout(() => renderMediaPickerBody(q), activeMediaTab === 'gif' ? 250 : 90);
    }

    async function fetchMediaPickerData(cache, key, url, field) {
      if (!cache.has(key)) {
        const request = fetch(url)
          .then(res => {
            if (!res.ok) throw new Error(`Media request failed (${res.status})`);
            return res.json();
          })
          .then(data => {
            if (data && typeof data.has_nitro === 'boolean') state.hasNitro = data.has_nitro;
            return data && Array.isArray(data[field]) ? data[field] : [];
          })
          .catch(err => {
            cache.delete(key);
            throw err;
          });
        if (cache.size >= 24) cache.delete(cache.keys().next().value);
        cache.set(key, request);
      }
      return cache.get(key);
    }

    function loadMoreMediaPickerItems() {
      mediaPickerResultLimit += 48;
      renderMediaPickerBody(mediaPickerLastQuery);
    }

    function _renderGifItemTile(g) {
      const videoUrl = g.video || (/\.(mp4|webm)(\?|$)/i.test(g.url || '') ? g.url : '');
      const poster = g.preview && !/\.(mp4|webm)(\?|$)/i.test(g.preview) && g.preview !== g.url ? g.preview : '';
      return `
        <button type="button" data-gif-url="${escapeHtmlAi(g.url)}" data-gif-prev="${escapeHtmlAi(poster)}" data-gif-video="${escapeHtmlAi(videoUrl)}"
          onmouseenter="document.getElementById('dc-mp-hover-label').textContent='${escapeHtmlAi(g.title || 'GIF')}'"
          onclick="sendMediaGif(this.dataset.gifUrl, this.dataset.gifPrev, this.dataset.gifVideo)"
          class="group relative rounded-xl overflow-hidden bg-black/40 border border-white/10 hover:border-[#5865F2] transition-all">
          ${poster && !videoUrl ? `<img src="${escapeHtmlAi(poster)}" alt="${escapeHtmlAi(g.title || 'GIF')}" class="absolute inset-0 w-full h-full object-cover" loading="lazy" decoding="async" fetchpriority="low" />` : !poster ? `<span class="${videoUrl ? 'absolute inset-0' : 'relative'} w-full h-24 flex items-center justify-center text-zinc-400"><i data-lucide="film" class="w-5 h-5"></i></span>` : ''}
          ${videoUrl ? `<video data-src="${escapeHtmlAi(videoUrl)}" ${poster ? `poster="${escapeHtmlAi(poster)}"` : ''} loop muted playsinline preload="none" onmouseenter="startGifPreview(this)" onmouseleave="stopGifPreview(this)" class="relative w-full h-24 object-cover"></video>` : ''}
        </button>`;
    }

    function startGifPreview(video) {
      const source = video.dataset.src || '';
      if (!source) return;
      if (video.getAttribute('src') !== source) {
        video.src = source;
        video.load();
      }
      video.play().catch(() => { });
    }

    function stopGifPreview(video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }

    async function renderMediaPickerBody(q) {
      const body = document.getElementById('dc-mp-body');
      if (!body) return;
      const needle = (q || '').trim().toLowerCase();
      mediaPickerLastQuery = q || '';
      const renderId = ++mediaPickerRenderId;
      const expectedSearch = needle === '__trending__' ? '' : needle;
      const isCurrentRender = () =>
        renderId === mediaPickerRenderId &&
        activeMediaTab === renderedTab &&
        (document.getElementById('dc-mp-search')?.value || '').trim().toLowerCase() === expectedSearch;
      const renderedTab = activeMediaTab;
      const mainAcc = getMainAccount();
      const accParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const accCacheKey = mainAcc ? (mainAcc.db_id || mainAcc.id || accParam) : accParam;

      if (activeMediaTab === 'gif') {
        if (needle === '__fav__') {
          let favs = [];
          try { favs = JSON.parse(localStorage.getItem('dipre_fav_gifs') || '[]'); } catch (e) { }
          body.innerHTML = favs.length
            ? `<div class="w-full p-2.5 grid grid-cols-2 gap-2 overflow-y-auto content-start">${favs.slice(0, mediaPickerResultLimit).map(_renderGifItemTile).join('')}</div>`
            : `<div class="w-full flex items-center justify-center text-[12px] text-zinc-400">Chưa có GIF ưa thích. Gửi 1 GIF bất kỳ để tự động lưu vào đây!</div>`;
          return;
        }
        if (!needle) {
          body.innerHTML = `
            <div class="w-full p-3 space-y-3 overflow-y-auto">
              <div class="grid grid-cols-2 gap-2">
                ${GIF_CATEGORY_TILES.map(t => `
                  <button type="button" onclick="document.getElementById('dc-mp-search').value='${t.query === '__trending__' ? '' : escapeHtmlAi(t.query)}'; renderMediaPickerBody('${escapeHtmlAi(t.query)}')"
                    class="h-20 rounded-xl bg-gradient-to-br ${t.bg} border border-white/15 hover:border-[#5865F2] flex items-center justify-center p-2 text-[13px] font-bold text-white shadow transition-all">
                    <span>${escapeHtmlAi(t.label)}</span>
                  </button>`).join('')}
              </div>
              <div id="dc-gif-trending-inline" class="space-y-1.5">
                <div class="text-[10.5px] font-mono uppercase text-zinc-400">GIF Đang Thịnh Hành</div>
                <div class="text-[11.5px] text-zinc-400">Đang tải GIF từ Tenor...</div>
              </div>
            </div>`;
          try {
            const gifs = await fetchMediaPickerData(mediaPickerGifCache, `${accCacheKey}:trending`,
              `/api/discord/gifs?account_id=${encodeURIComponent(accParam)}`, 'gifs');
            if (!isCurrentRender()) return;
            const box = document.getElementById('dc-gif-trending-inline');
            if (box && activeMediaTab === 'gif') {
              box.innerHTML = gifs.length
                ? `<div class="text-[10.5px] font-mono uppercase text-zinc-400">GIF Đang Thịnh Hành (${Math.min(gifs.length, 8)})</div><div class="grid grid-cols-2 gap-2">${gifs.slice(0, 8).map(_renderGifItemTile).join('')}</div>`
                : `<div class="text-[11.5px] text-zinc-400">Nhập từ khóa ở ô tìm kiếm phía trên để tìm GIF.</div>`;
            }
          } catch (e) {
            const box = document.getElementById('dc-gif-trending-inline');
            if (box && isCurrentRender()) box.innerHTML = `<div class="text-[11.5px] text-rose">Không tải được GIF xu hướng.</div>`;
          }
          return;
        }
        const searchTerm = needle === '__trending__' ? '' : needle;
        body.innerHTML = `<div class="w-full flex items-center justify-center text-[12px] text-zinc-400">Đang tìm GIF...</div>`;
        try {
          const gifs = await fetchMediaPickerData(mediaPickerGifCache, `${accCacheKey}:${searchTerm}`,
            `/api/discord/gifs?q=${encodeURIComponent(searchTerm)}&account_id=${encodeURIComponent(accParam)}`, 'gifs');
          if (!isCurrentRender()) return;
          if (!gifs.length) {
            body.innerHTML = `<div class="w-full flex items-center justify-center text-[12px] text-zinc-400">Không tìm thấy GIF nào cho "${escapeHtmlAi(searchTerm)}".</div>`;
            return;
          }
          body.innerHTML = `<div class="w-full p-2.5 grid grid-cols-2 gap-2 overflow-y-auto content-start">${gifs.slice(0, 12).map(_renderGifItemTile).join('')}</div>`;
        } catch (e) {
          if (isCurrentRender()) body.innerHTML = `<div class="w-full flex items-center justify-center text-[12px] text-rose">Lỗi tải GIF.</div>`;
        }
        return;
      }

      if (activeMediaTab === 'sticker') {
        body.innerHTML = `<div class="w-full flex items-center justify-center text-[12px] text-zinc-400">Đang tải Sticker...</div>`;
        try {
          const guildId = state.activeGuildId || '';
          const cacheKey = `${accCacheKey}:${guildId}`;
          const gq = guildId ? `&guild_id=${encodeURIComponent(guildId)}` : '';
          const packs = await fetchMediaPickerData(mediaPickerStickerCache, cacheKey,
            `/api/discord/stickers?account_id=${encodeURIComponent(accParam)}${gq}`, 'packs');
          if (!isCurrentRender()) return;
          const hasNitro = isUserNitro();
          let remaining = mediaPickerResultLimit;
          const filteredStickerCount = packs.reduce((count, pk) =>
            count + (pk.stickers || []).filter(s => !needle || (s.name || '').toLowerCase().includes(needle)).length, 0);
          const unlockedPacks = [];
          const lockedPacks = [];
          packs.forEach(pk => {
            const stks = (pk.stickers || []).filter(s => !needle || (s.name || '').toLowerCase().includes(needle));
            if (!stks.length || remaining <= 0) return;
            const visibleStickers = stks.slice(0, remaining);
            remaining = Math.max(0, remaining - visibleStickers.length);
            const isOtherGuildPack = Boolean(pk.guild_id && (!guildId || String(pk.guild_id) !== String(guildId)));
            const locked = !hasNitro && isOtherGuildPack;
            const secHtml = `
              <div class="space-y-1.5">
                <div class="text-[11px] font-bold ${locked ? 'text-white' : 'text-zinc-400'} flex items-center gap-1.5">
                  ${pk.guild_icon ? `<img src="${escapeHtmlAi(pk.guild_icon)}" class="w-4 h-4 rounded-full object-cover" />` : ''}
                  <span>${escapeHtmlAi(pk.name)}</span>
                </div>
                <div class="grid grid-cols-3 gap-2">${visibleStickers.map(s => `
                  <button type="button" data-stk-id="${escapeHtmlAi(s.id)}" data-stk-name="${escapeHtmlAi(s.name)}"
                    onmouseenter="document.getElementById('dc-mp-hover-label').textContent='Sticker: ' + this.dataset.stkName"
                    onclick="${locked ? "promptNitroRequired('sticker')" : 'sendMediaSticker(this.dataset.stkId)'}"
                    class="relative p-2 rounded-xl ${locked ? 'bg-black/25 opacity-60' : 'bg-white/[0.04] hover:bg-white/15'} border border-white/10 flex flex-col items-center justify-center">
                    <img src="${s.url}" alt="${escapeHtmlAi(s.name)}" class="w-16 h-16 object-contain" loading="lazy" decoding="async" fetchpriority="low" />
                    ${locked ? `<span class="absolute inset-0 flex items-center justify-center bg-black/35 rounded-xl"><i data-lucide="lock" class="w-4 h-4 text-white drop-shadow"></i></span>` : ''}
                  </button>`).join('')}
                </div>
              </div>`;
            if (locked) lockedPacks.push(secHtml);
            else unlockedPacks.push(secHtml);
          });
          const lockedContainer = lockedPacks.length ? `
            <div class="relative rounded-xl bg-gradient-to-b from-[#49328F]/85 via-[#383F96]/85 to-[#253B8B]/85 p-2.5 border border-[#5865F2]/30 space-y-3">
              <div class="flex justify-center -mt-5 mb-1"><span class="w-7 h-7 rounded-full bg-[#1E1F22] border border-white/15 flex items-center justify-center text-white shadow"><i data-lucide="lock" class="w-3.5 h-3.5"></i></span></div>
              ${lockedPacks.join('')}
              <div class="sticky bottom-0 px-3 py-2 rounded-lg bg-[#111214]/90 border border-white/10 flex items-center justify-between gap-2 backdrop-blur-md">
                <span class="text-[11.5px] font-medium text-white">Mở khóa sticker từ mọi máy chủ với <span class="text-[#99AAFF] font-semibold">Nitro</span></span>
                <button type="button" onclick="document.getElementById('dc-media-picker').classList.add('hidden'); openDiscordSpecialView('nitro')" class="px-3 h-7 rounded-md bg-white text-[#1E1F22] hover:bg-zinc-100 text-[11.5px] font-bold shrink-0">Lấy Nitro</button>
              </div>
            </div>` : '';
          body.innerHTML = (unlockedPacks.length || lockedPacks.length)
            ? `<div class="w-full p-2.5 overflow-y-auto dc-scrollbar space-y-3">${unlockedPacks.join('')}${lockedContainer}${filteredStickerCount > mediaPickerResultLimit ? '<button type="button" onclick="loadMoreMediaPickerItems()" class="w-full h-8 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-zinc-300">Tải thêm sticker</button>' : ''}</div>`
            : `<div class="w-full flex items-center justify-center text-[12px] text-zinc-400">Không có Sticker khả dụng.</div>`;
          refreshIcons();
        } catch (e) {
          if (isCurrentRender()) body.innerHTML = `<div class="w-full flex items-center justify-center text-[12px] text-rose">Lỗi tải Sticker.</div>`;
        }
        return;
      }

      // Tab Emoji: Full Unicode Categorized + Multi-Server Custom Emojis + Nitro Entitlement Gate (Screenshot 6)
      const guildId = state.activeGuildId || '';
      const emojiCacheKey = `${accCacheKey}:${guildId}`;
      if (!mediaPickerEmojiCache.has(emojiCacheKey)) {
        try {
          const gq = guildId ? `guild_id=${encodeURIComponent(guildId)}&` : '';
          const groups = await fetchMediaPickerData(mediaPickerEmojiCache, emojiCacheKey,
            `/api/discord/all_emojis?${gq}account_id=${encodeURIComponent(accParam)}`, 'groups');
          if (!isCurrentRender()) return;
          cachedAllEmojiGroups = groups;
        } catch (e) {
          if (!isCurrentRender()) return;
          cachedAllEmojiGroups = [];
        }
      } else {
        try { cachedAllEmojiGroups = await mediaPickerEmojiCache.get(emojiCacheKey); }
        catch (e) { cachedAllEmojiGroups = []; }
      }
      if (!isCurrentRender()) return;
      const hasNitro = isUserNitro();
      const railCats = DISCORD_EMOJI_CATALOG.map(c => `
        <button type="button" onclick="document.getElementById('emp-cat-${c.id}')?.scrollIntoView({behavior:'smooth'})" title="${escapeHtmlAi(c.label)}"
          class="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center text-[14px] shrink-0">${c.icon}</button>`).join('');
      const railServers = (cachedAllEmojiGroups || []).map(g => {
        const srvLocked = !hasNitro && (!guildId || String(g.guild_id) !== String(guildId));
        return `
          <button type="button" onclick="document.getElementById('emp-srv-${g.guild_id}')?.scrollIntoView({behavior:'smooth'})" title="${escapeHtmlAi(g.guild_name)}"
            class="relative w-7 h-7 rounded-full overflow-visible bg-white/10 hover:bg-white/20 flex items-center justify-center text-[9px] font-bold text-zinc-300 shrink-0">
            ${g.guild_icon ? `<img src="${g.guild_icon}" class="w-full h-full rounded-full object-cover" />` : escapeHtmlAi((g.guild_name || 'S').slice(0, 2))}
            ${srvLocked ? `<span class="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#1E1F22] border border-white/20 flex items-center justify-center"><i data-lucide="lock" class="w-2 h-2 text-white"></i></span>` : ''}
          </button>`;
      }).join('');

      const unlockedSrvSections = [];
      const lockedSrvSections = [];
      (cachedAllEmojiGroups || []).forEach(grp => {
        const ems = (grp.emojis || []).filter(em => !needle || (em.name || '').toLowerCase().includes(needle));
        if (!ems.length) return;
        const visibleEmojis = ems.slice(0, mediaPickerResultLimit);
        const isOtherSrv = !guildId || String(grp.guild_id) !== String(guildId);
        const allSrvLocked = !hasNitro && isOtherSrv;
        const secHtml = `
          <div id="emp-srv-${escapeHtmlAi(grp.guild_id)}">
            <div class="text-[11px] font-bold ${allSrvLocked ? 'text-white' : 'text-zinc-400'} mb-1.5 flex items-center gap-1.5">
              ${grp.guild_icon ? `<img src="${escapeHtmlAi(grp.guild_icon)}" class="w-4 h-4 rounded-full object-cover" />` : ''}
              <span>${escapeHtmlAi(grp.guild_name)}</span>
            </div>
            <div class="grid grid-cols-7 gap-1">${visibleEmojis.map(em => {
          const emLocked = !hasNitro && (isOtherSrv || Boolean(em.animated));
          return `
                <button type="button" data-code="${escapeHtmlAi(em.code)}" data-name="${escapeHtmlAi(em.name)}"
                  onmouseenter="document.getElementById('dc-mp-hover-label').textContent=':' + this.dataset.name + ':'"
                  onclick="${emLocked ? "promptNitroRequired('emoji')" : "insertInboxText(this.dataset.code + ' ')"}"
                  class="relative w-9 h-9 rounded-lg ${emLocked ? 'opacity-55 hover:opacity-90' : 'hover:bg-white/15'} flex items-center justify-center p-1">
                  <img src="${em.url}" alt="${escapeHtmlAi(em.name)}" class="w-7 h-7 object-contain" loading="lazy" decoding="async" fetchpriority="low" />
                  ${emLocked ? `<span class="absolute inset-0 flex items-center justify-center bg-black/35 rounded-lg"><i data-lucide="lock" class="w-3.5 h-3.5 text-white drop-shadow"></i></span>` : ''}
                </button>`;
        }).join('')}</div>
          </div>`;
        if (allSrvLocked) lockedSrvSections.push(secHtml);
        else unlockedSrvSections.push(secHtml);
      });

      const lockedEmojiBox = lockedSrvSections.length ? `
        <div class="relative rounded-xl bg-gradient-to-b from-[#49328F]/85 via-[#383F96]/85 to-[#253B8B]/85 p-2.5 border border-[#5865F2]/30 space-y-3">
          <div class="flex justify-center -mt-5 mb-1"><span class="w-7 h-7 rounded-full bg-[#1E1F22] border border-white/15 flex items-center justify-center text-white shadow"><i data-lucide="lock" class="w-3.5 h-3.5"></i></span></div>
          ${lockedSrvSections.join('')}
          <div class="sticky bottom-0 px-3 py-2 rounded-lg bg-[#111214]/90 border border-white/10 flex items-center justify-between gap-2 backdrop-blur-md">
            <span class="text-[11.5px] font-medium text-white">Mở khóa mọi emoji với <span class="text-[#99AAFF] font-semibold">Nitro</span></span>
            <button type="button" onclick="document.getElementById('dc-media-picker').classList.add('hidden'); openDiscordSpecialView('nitro')" class="px-3 h-7 rounded-md bg-white text-[#1E1F22] hover:bg-zinc-100 text-[11.5px] font-bold shrink-0">Lấy Nitro</button>
          </div>
        </div>` : '';

      const uniSections = DISCORD_EMOJI_CATALOG.map(cat => {
        const list = cat.emojis.filter(em => !needle || cat.label.toLowerCase().includes(needle) || em.includes(needle));
        if (!list.length) return '';
        return `
          <div id="emp-cat-${cat.id}">
            <div class="text-[10px] font-mono uppercase text-zinc-400 mb-1.5">${escapeHtmlAi(cat.label)}</div>
            <div class="grid grid-cols-8 gap-1">${list.map(em => `
              <button type="button" onclick="insertInboxText('${em}')"
                onmouseenter="document.getElementById('dc-mp-hover-label').textContent='${em}'"
                class="w-8 h-8 rounded-lg hover:bg-white/15 text-[18px] leading-none flex items-center justify-center">${em}</button>`).join('')}
            </div>
          </div>`;
      }).filter(Boolean).join('');

      body.innerHTML = `
        <div class="w-11 border-r border-white/10 bg-black/25 py-2 flex flex-col items-center gap-1.5 overflow-y-auto dc-scrollbar shrink-0">
          ${railCats}
          ${railServers ? '<div class="w-5 h-px bg-white/10 my-0.5"></div>' + railServers : ''}
        </div>
        <div class="flex-1 min-w-0 p-2.5 overflow-y-auto dc-scrollbar space-y-3">
          ${unlockedSrvSections.join('')}
          ${uniSections}
          ${lockedEmojiBox}
          ${(cachedAllEmojiGroups || []).some(grp => (grp.emojis || []).filter(em => !needle || (em.name || '').toLowerCase().includes(needle)).length > mediaPickerResultLimit)
          ? '<button type="button" onclick="loadMoreMediaPickerItems()" class="w-full h-8 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-zinc-300">Tải thêm emoji</button>' : ''}
        </div>`;
      refreshIcons();
    }

    async function sendMediaGif(url, prev = '', videoUrl = '') {
      if (!url || !state.activeInboxId) return showToast('Chọn kênh hoặc DM trước khi gửi GIF');
      document.getElementById('dc-media-picker').classList.add('hidden');
      try {
        const favs = JSON.parse(localStorage.getItem('dipre_fav_gifs') || '[]').filter(x => x.url !== url);
        favs.unshift({ id: String(Date.now()), title: 'Ưa thích', url, preview: prev, video: videoUrl });
        localStorage.setItem('dipre_fav_gifs', JSON.stringify(favs.slice(0, 16)));
      } catch (e) { }
      const inp = document.getElementById('inbox-reply-input');
      if (inp) { inp.value = url; await sendInboxReply(); }
    }

    async function sendMediaSticker(stickerId) {
      if (!stickerId || !state.activeInboxId) return showToast('Chọn kênh hoặc DM trước khi gửi Sticker');
      document.getElementById('dc-media-picker').classList.add('hidden');
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch('/api/discord/send_message', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel_id: String(state.activeInboxId), sticker_ids: [String(stickerId)], account_id: accIdParam })
        });
        const d = await res.json();
        if (d && d.success && d.data) {
          upsertActiveInboxMessage(d.data);
        } else showToast((d && d.message) || 'Không thể gửi Sticker');
      } catch (e) {
        showToast('Lỗi kết nối khi gửi Sticker', 'error');
      }
    }

    async function openDiscordSpecialView(viewName) {
      toggleInboxMobileSidebar(false);
      if (viewName !== 'boost') {
        state.activeGuildId = null;
        renderInboxRail();
        renderInbox();
      }
      state.activeSpecialView = viewName;
      setDiscordCenterViewMode('special');
      const specEl = document.getElementById('inbox-special-view');
      const titleEl = document.getElementById('inbox-active-title');
      if (!specEl) return;
      document.querySelectorAll('.dm-nav-btn').forEach(b => b.classList.toggle('bg-white/10', b.id === `dm-nav-${viewName}`));
      const mainAcc = getMainAccount();
      const accParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';

      if (viewName === 'boost') {
        const gObj = (state.guilds || []).find(g => String(g.id) === String(state.activeGuildId));
        const gName = gObj ? gObj.name : 'Máy Chủ';
        if (titleEl) titleEl.innerHTML = `<i data-lucide="gem" class="w-4 h-4 text-[#F47FFF]"></i><span>Nâng Cấp Máy Chủ</span>`;
        specEl.innerHTML = `
          <div class="max-w-4xl mx-auto space-y-6 py-2">
            <div class="rounded-2xl p-6 sm:p-8 bg-gradient-to-br from-[#5865F2]/30 via-[#9C4DF4]/25 to-[#1E1F22] border border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div class="space-y-1.5">
                <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F47FFF]/20 text-[#F47FFF] text-[11px] font-semibold uppercase">Server Boost</div>
                <h2 class="text-[22px] font-bold text-white">${escapeHtmlAi(gName)}</h2>
                <p class="text-[13px] text-[#B5BAC1] max-w-xl">Mở khoá chất lượng âm thanh 384kbps, biểu cảm tuỳ chỉnh, banner máy chủ động và tải lên tệp lớn hơn cho toàn bộ thành viên.</p>
              </div>
              <button type="button" onclick="openDiscordProfileEditorModal()" class="px-5 h-10 rounded-[8px] bg-[#F47FFF] hover:bg-[#D966E8] text-[#111214] text-[13px] font-bold shrink-0">Nâng Cấp Máy Chủ Này</button>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-[13px]">
              <div class="rounded-xl p-4 bg-[#2B2D31] border border-white/[0.06] space-y-2">
                <div class="text-[11px] font-bold uppercase text-[#949BA4]">Cấp độ 1 • 2 Boost</div>
                <div class="text-[15px] font-bold text-white">50 Ô Emoji &amp; Âm thanh 128kbps</div>
                <p class="text-[12px] text-[#949BA4]">Biểu tượng máy chủ động, nền lời mời tuỳ chỉnh và truyền phát video 720p 60fps.</p>
              </div>
              <div class="rounded-xl p-4 bg-[#2B2D31] border border-white/[0.06] space-y-2">
                <div class="text-[11px] font-bold uppercase text-[#5865F2]">Cấp độ 2 • 7 Boost</div>
                <div class="text-[15px] font-bold text-white">150 Ô Emoji &amp; Upload 50MB</div>
                <p class="text-[12px] text-[#949BA4]">Banner máy chủ HD, âm thanh 256kbps và stream Full HD 1080p 60fps.</p>
              </div>
              <div class="rounded-xl p-4 bg-[#2B2D31] border border-white/[0.06] space-y-2">
                <div class="text-[11px] font-bold uppercase text-[#F47FFF]">Cấp độ 3 • 14 Boost</div>
                <div class="text-[15px] font-bold text-white">250 Ô Emoji &amp; Vanity URL</div>
                <p class="text-[12px] text-[#949BA4]">Link mời riêng, banner động GIF, âm thanh 384kbps và giới hạn tải lên 100MB.</p>
              </div>
            </div>
          </div>`;
        refreshIcons();
        return;
      }

      if (viewName === 'friends') {
        state.friendsTab = state.friendsTab || 'online';
        state.friendsSearch = state.friendsSearch || '';
        const renderFriendsTopbar = () => {
          if (!titleEl) return;
          const rels = state.friends || [];
          const pendCount = rels.filter(f => Number(f.type) === 3).length;
          const tabBtn = (k, label, badge = 0) => {
            const on = state.friendsTab === k;
            return `<button type="button" onclick="setFriendsTab('${k}')" class="px-2.5 py-1 rounded-[5px] text-[13.5px] font-medium transition-colors flex items-center gap-1.5 ${on ? 'bg-[#3F4147] text-white' : 'text-[#B5BAC1] hover:bg-[#35373C] hover:text-white'}"><span>${label}</span>${badge > 0 ? `<span class="px-1.5 rounded-full bg-[#DA373C] text-white text-[10.5px] font-bold leading-tight">${badge}</span>` : ''}</button>`;
          };
          titleEl.innerHTML = `
            <div class="flex items-center gap-2 shrink-0"><i data-lucide="users" class="w-5 h-5 text-[#80848E]"></i><span class="font-bold text-white">Bạn bè</span></div>
            <div class="w-px h-5 bg-white/10 mx-1 hidden sm:block"></div>
            <div class="flex items-center gap-1.5 flex-wrap">
              ${tabBtn('online', 'Trực tuyến')}
              ${tabBtn('all', 'Tất cả')}
              ${tabBtn('pending', 'Đang chờ xử lý', pendCount)}
              ${tabBtn('blocked', 'Đã chặn')}
              <button type="button" onclick="setFriendsTab('add')" class="px-2.5 py-1 rounded-[5px] text-[13.5px] font-semibold transition-colors ${state.friendsTab === 'add' ? 'text-[#2DC770] bg-transparent' : 'bg-[#5865F2] hover:bg-[#4752C4] text-white'}">Thêm Bạn</button>
            </div>`;
        };
        window.setFriendsTab = (tab) => {
          state.friendsTab = tab;
          renderFriendsTopbar();
          renderFriendsBody();
          refreshIcons();
        };
        window.renderFriendsBody = () => {
          const all = state.friends || [];
          all.forEach(f => cacheDiscordUserName(f.id, f.global_name || f.username));
          const needle = (state.friendsSearch || '').trim().toLowerCase();
          const tab = state.friendsTab || 'online';
          let filtered = [];
          let secLabel = '';
          if (tab === 'online') {
            filtered = all.filter(f => Number(f.type) === 1 && f.status !== 'offline');
            secLabel = 'TRỰC TUYẾN';
          } else if (tab === 'all') {
            filtered = all.filter(f => Number(f.type) === 1);
            secLabel = 'TẤT CẢ BẠN BÈ';
          } else if (tab === 'pending') {
            filtered = all.filter(f => Number(f.type) === 3 || Number(f.type) === 4);
            secLabel = 'ĐANG CHỜ XỬ LÝ';
          } else if (tab === 'blocked') {
            filtered = all.filter(f => Number(f.type) === 2);
            secLabel = 'ĐÃ CHẶN';
          }
          if (needle) {
            filtered = filtered.filter(f => (f.global_name || '').toLowerCase().includes(needle) || (f.username || '').toLowerCase().includes(needle));
          }
          function _formatActivityElapsed(startedAtMs) {
            const start = Number(startedAtMs || 0);
            if (!start || start <= 0) return { short: '', full: '' };
            const diffSec = Math.max(0, Math.floor((Date.now() - start) / 1000));
            if (diffSec < 60) return { short: '1 phút', full: `00:${String(diffSec).padStart(2, '0')} đã trôi qua` };
            const hrs = Math.floor(diffSec / 3600);
            const mins = Math.floor((diffSec % 3600) / 60);
            const secs = diffSec % 60;
            const short = hrs >= 1 ? `${hrs} giờ` : `${mins} phút`;
            const full = hrs >= 1
              ? `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} đã trôi qua`
              : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} đã trôi qua`;
            return { short, full };
          }
          const leftContent = tab === 'add'
            ? `<div class="space-y-4">
                <div class="border-b border-white/[0.06] pb-4 space-y-2">
                  <h2 class="text-[16px] font-bold uppercase text-white">Thêm Bạn</h2>
                  <p class="text-[13.5px] text-[#B5BAC1]">Bạn có thể thêm bạn bè bằng tên người dùng Discord của họ.</p>
                  <div id="dc-add-friend-wrap" class="flex items-center gap-2 p-1.5 pl-3.5 rounded-lg bg-[#1E1F22] border border-white/[0.08] focus-within:border-[#00A8FC]">
                    <input id="dc-add-friend-input" type="text" autocomplete="off" onkeydown="if(event.key==='Enter') submitAddFriend()"
                      placeholder="Bạn có thể thêm bạn bè bằng tên người dùng Discord của họ."
                      class="flex-1 bg-transparent text-[14px] text-white placeholder-[#80848E] focus:outline-none" />
                    <button type="button" onclick="submitAddFriend()" class="px-4 h-9 rounded-[5px] bg-[#5865F2] hover:bg-[#4752C4] text-white text-[13px] font-semibold shrink-0 transition-colors">Gửi Yêu Cầu Kết Bạn</button>
                  </div>
                </div>
              </div>`
            : `<div class="space-y-4">
                <div id="dc-friends-search-wrap" class="flex items-center gap-2 px-3 h-9 rounded-lg bg-[#1E1F22] border border-white/[0.06]">
                  <input type="text" value="${escapeHtmlAi(state.friendsSearch || '')}" oninput="state.friendsSearch=this.value; renderFriendsBody()" placeholder="Tìm kiếm"
                    class="flex-1 bg-transparent text-[14px] text-white placeholder-[#949BA4] focus:outline-none" />
                  <i data-lucide="search" class="w-4 h-4 text-[#949BA4] shrink-0"></i>
                </div>
                <div class="text-[11.5px] font-bold tracking-wider uppercase text-[#B5BAC1]">${secLabel} — ${filtered.length}</div>
                <div class="divide-y divide-white/[0.06]">
                  ${filtered.length ? filtered.map(f => {
              const statusLabel = ({ online: (f.mobile ? 'Trực tuyến trên Di động' : 'Trực tuyến'), idle: 'Chờ', dnd: 'Không làm phiền', offline: 'Ngoại tuyến' }[f.status] || f.status);
              const actionsHtml = tab === 'pending'
                ? `<div class="flex items-center gap-2 shrink-0">
                          ${Number(f.type) === 3 ? `<button type="button" onclick="performRelationshipAction('${escapeHtmlAi(f.id)}', 'accept')" title="Chấp nhận" class="dc-friend-action-btn w-9 h-9 rounded-full bg-[#2B2D31] hover:bg-[#248046] text-[#B5BAC1] hover:text-white flex items-center justify-center transition-colors"><i data-lucide="check" class="w-4 h-4"></i></button>` : ''}
                          <button type="button" onclick="performRelationshipAction('${escapeHtmlAi(f.id)}', 'decline')" title="Bỏ qua" class="dc-friend-action-btn w-9 h-9 rounded-full bg-[#2B2D31] hover:bg-[#DA373C] text-[#B5BAC1] hover:text-white flex items-center justify-center transition-colors"><i data-lucide="x" class="w-4 h-4"></i></button>
                        </div>`
                : (tab === 'blocked'
                  ? `<button type="button" onclick="performRelationshipAction('${escapeHtmlAi(f.id)}', 'unblock')" class="dc-friend-action-btn px-3 h-8 rounded-[6px] bg-[#2B2D31] hover:bg-[#383A40] text-[12px] text-white shrink-0">Bỏ chặn</button>`
                  : `<div class="flex items-center gap-2 shrink-0">
                            <button type="button" onclick="openOrStartDmWithFriend('${escapeHtmlAi(f.id)}', '${escapeHtmlAi(f.global_name)}', '${escapeHtmlAi(f.avatar)}')" title="Nhắn tin" class="dc-friend-action-btn w-9 h-9 rounded-full bg-[#2B2D31] hover:bg-[#1E1F22] text-[#B5BAC1] hover:text-white flex items-center justify-center transition-colors"><i data-lucide="message-circle" class="w-4 h-4"></i></button>
                            <button type="button" data-uid="${escapeHtmlAi(f.id)}" onclick="openUserInspectModal(this.dataset.uid)" title="Khác / Hồ sơ" class="dc-friend-action-btn w-9 h-9 rounded-full bg-[#2B2D31] hover:bg-[#1E1F22] text-[#B5BAC1] hover:text-white flex items-center justify-center transition-colors"><i data-lucide="more-vertical" class="w-4 h-4"></i></button>
                          </div>`);
              return `
                      <div class="dc-friend-row group flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-lg hover:bg-[#393C41]/70 transition-colors cursor-pointer">
                        <div class="flex items-center gap-3 min-w-0" onclick="openUserInspectModal('${escapeHtmlAi(f.id)}')">
                          <div class="relative w-9 h-9 shrink-0">
                            <img src="${f.avatar}" class="w-9 h-9 rounded-full object-cover" />
                            ${f.decoration ? `<img src="${f.decoration}" class="absolute inset-0 w-full h-full object-contain scale-[1.24] pointer-events-none" />` : ''}
                            ${renderDiscordStatusBadge(f.status, f.mobile, '#313338', 11)}
                          </div>
                          <div class="min-w-0">
                            <div class="flex items-center gap-1.5">
                              <span class="text-[14px] font-semibold text-white truncate">${escapeHtmlAi(f.global_name)}</span>
                              ${f.clan_tag ? `<span class="px-1.5 py-0.2 rounded bg-white/10 text-[10px] font-mono text-[#DBDEE1] inline-flex items-center gap-1">${f.clan_badge ? `<img src="${f.clan_badge}" class="w-3 h-3 object-contain" />` : ''}${escapeHtmlAi(f.clan_tag)}</span>` : ''}
                              <span class="hidden group-hover:inline text-[12px] font-normal text-[#949BA4]">${escapeHtmlAi(f.username)}</span>
                            </div>
                            <div class="text-[12.5px] text-[#B5BAC1] truncate">${escapeHtmlAi(statusLabel)}</div>
                            ${f.activity ? `<div class="text-[11.5px] text-teal truncate">${escapeHtmlAi(f.activity)}</div>` : ''}
                          </div>
                        </div>
                        ${actionsHtml}
                      </div>`;
            }).join('') : `<div class="py-12 text-center text-[13px] text-[#949BA4]">Không có mục nào trong danh sách này.</div>`}
                </div>
              </div>`;

          const activeFriends = all.filter(f => Number(f.type) === 1 && f.status !== 'offline' && f.activity);
          const _spotifySvg = `<svg viewBox="0 0 24 24" class="w-6 h-6 shrink-0 text-[#1ED760]" fill="currentColor"><path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12S6.2 22.5 12 22.5 22.5 17.8 22.5 12 17.8 1.5 12 1.5zm4.82 15.14a.75.75 0 0 1-1.03.25c-2.82-1.72-6.37-2.11-10.55-1.15a.75.75 0 0 1-.33-1.46c4.57-1.05 8.49-.6 11.66 1.33a.75.75 0 0 1 .25 1.03zm1.47-3.27a.94.94 0 0 1-1.29.31c-3.23-1.99-8.15-2.56-11.97-1.4a.94.94 0 1 1-.55-1.79c4.36-1.33 9.78-.68 13.5 1.6.44.27.58.84.31 1.28zm.13-3.4c-3.87-2.3-10.26-2.51-13.96-1.39a1.12 1.12 0 1 1-.65-2.15c4.25-1.29 11.31-1.04 15.77 1.61a1.12 1.12 0 1 1-1.16 1.93z"/></svg>`;
          const activeNowHtml = `
            <div class="dc-active-now-pane hidden xl:flex w-[360px] shrink-0 border-l border-white/[0.06] p-4 flex-col overflow-y-auto dc-scrollbar bg-[#313338]">
              <h3 class="text-[19px] font-bold text-white mb-4">Đang Hoạt Động</h3>
              <div id="friends-active-now-list" class="space-y-3">
                ${activeFriends.length ? activeFriends.map(af => {
            const appName = af.activity_app_name || af.activity || 'Hoạt động';
            const isSpotify = /spotify/i.test(appName) || (af.activity_type === 'listening' && /spotify/i.test(af.activity || ''));
            const isListening = af.activity_type === 'listening' || isSpotify;
            const elapsed = _formatActivityElapsed(af.activity_started_at);
            const headerSub = isSpotify
              ? 'Cùng lắng nghe Spotify'
              : (isListening ? `Cùng lắng nghe ${appName}` : (elapsed.short ? `${appName} – ${elapsed.short}` : appName));
            const topBadgeHtml = isSpotify
              ? _spotifySvg
              : ((af.activity_small_image || af.activity_large_image)
                ? `<img src="${escapeHtmlAi(af.activity_small_image || af.activity_large_image)}" class="w-6 h-6 rounded-[6px] object-cover shrink-0" />`
                : `<div class="w-6 h-6 rounded-[6px] bg-white/10 flex items-center justify-center shrink-0"><i data-lucide="gamepad-2" class="w-3.5 h-3.5 text-[#B5BAC1]"></i></div>`);
            const leftThumbHtml = af.activity_large_image
              ? `<img src="${escapeHtmlAi(af.activity_large_image)}" class="w-10 h-10 rounded-[8px] object-cover shrink-0" />`
              : (isSpotify
                ? `<div class="w-10 h-10 rounded-[8px] bg-[#1ED760]/15 flex items-center justify-center shrink-0">${_spotifySvg}</div>`
                : `<div class="w-10 h-10 rounded-[8px] bg-[#35373C] flex items-center justify-center shrink-0"><i data-lucide="gamepad-2" class="w-5 h-5 text-[#B5BAC1]"></i></div>`);
            const pSize = Array.isArray(af.activity_party_size) && af.activity_party_size.length ? `${af.activity_party_size[0]} Người` : '';
            const innerTitle = af.activity_details || appName;
            const innerSub = af.activity_state || pSize;
            return `
                  <div onclick="openUserInspectModal('${escapeHtmlAi(af.id)}')" class="dc-active-now-card p-3.5 rounded-[12px] bg-[#2B2D31] hover:bg-[#35373C] border border-white/[0.06] cursor-pointer space-y-2.5 transition-colors">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <div class="relative w-8 h-8 shrink-0">
                        <img src="${af.avatar}" class="w-8 h-8 rounded-full object-cover" />
                        ${af.decoration ? `<img src="${af.decoration}" class="absolute inset-0 w-full h-full object-contain scale-[1.24] pointer-events-none" />` : ''}
                        ${renderDiscordStatusBadge(af.status, af.mobile, '#2B2D31', 10)}
                      </div>
                      <div class="min-w-0 flex-1">
                        <div class="text-[14px] font-bold text-white truncate">${escapeHtmlAi(af.global_name)}</div>
                        <div class="text-[12px] text-[#B5BAC1] truncate">${escapeHtmlAi(headerSub)}</div>
                      </div>
                      ${topBadgeHtml}
                    </div>
                    <div class="dc-active-now-inner p-2.5 rounded-[8px] bg-[#1E1F22] flex items-center gap-3">
                      ${leftThumbHtml}
                      <div class="min-w-0 flex-1 space-y-0.5 text-[12px]">
                        <div class="font-semibold text-white truncate">${escapeHtmlAi(innerTitle)}</div>
                        ${innerSub ? `<div class="text-[#B5BAC1] text-[11.5px] truncate">${escapeHtmlAi(innerSub)}</div>` : ''}
                        ${(elapsed.full && !isSpotify) ? `<div class="text-[#949BA4] text-[11px] tabular-nums">${escapeHtmlAi(elapsed.full)}</div>` : ''}
                      </div>
                      ${!isSpotify ? `<img src="${af.avatar}" class="w-5 h-5 rounded-full object-cover shrink-0 opacity-90" />` : ''}
                    </div>
                  </div>`;
          }).join('') : `
                  <div class="dc-active-now-inner py-8 px-4 rounded-xl bg-[#2B2D31]/50 text-center space-y-1.5">
                    <div class="text-[14px] font-bold text-white">Hiện tại đang khá yên tĩnh...</div>
                    <p class="text-[12px] text-[#949BA4]">Khi bạn bè bắt đầu chơi game, nghe Spotify hoặc tham gia Voice, hoạt động sẽ hiện ở đây!</p>
                  </div>`}
              </div>
            </div>`;

          specEl.innerHTML = `<div class="flex-1 min-h-0 flex overflow-hidden"><div class="flex-1 min-w-0 p-5 overflow-y-auto dc-scrollbar">${leftContent}</div>${activeNowHtml}</div>`;
          refreshIcons();
        };

        renderFriendsTopbar();
        specEl.innerHTML = `<div class="p-6 text-[13px] text-zinc-400">Đang tải danh sách Bạn bè...</div>`;
        refreshIcons();
        try {
          const res = await fetch(`/api/discord/relationships?account_id=${encodeURIComponent(accParam)}`);
          const data = await res.json();
          state.friends = (data && data.friends) || [];
          renderFriendsTopbar();
          renderFriendsBody();
        } catch (e) { specEl.innerHTML = `<div class="p-6 text-rose text-[13px]">Không tải được danh sách Bạn bè.</div>`; }
      } else if (viewName === 'quests') {
        if (titleEl) {
          titleEl.innerHTML = `
            <div class="flex items-center gap-2 shrink-0"><i data-lucide="award" class="w-5 h-5 text-[#B5BAC1]"></i><span class="font-bold text-white">Nhiệm Vụ</span></div>
            <div class="w-px h-5 bg-white/10 mx-1 hidden sm:block"></div>
            <div class="flex items-center gap-1.5 text-[13.5px] font-medium">
              <button type="button" onclick="renderQuestsTab('all')" id="qtab-all" class="px-2.5 py-1 rounded-[5px] bg-[#3F4147] text-white">Tất Cả Nhiệm Vụ</button>
              <button type="button" onclick="renderQuestsTab('claimed')" id="qtab-claimed" class="px-2.5 py-1 rounded-[5px] text-[#B5BAC1] hover:bg-[#35373C] hover:text-white">Nhiệm Vụ Đã Nhận Thưởng</button>
            </div>`;
        }
        specEl.innerHTML = `<div class="p-6 text-[13px] text-[#949BA4]">Đang tải danh sách Nhiệm Vụ Discord...</div>`;
        window._cachedDiscordQuests = [];
        window._cachedOrbsBalance = 0;
        window._cachedOrbsLoaded = false;
        window.handleDiscordQuestImageError = (image) => {
          const fallbacks = (image.dataset.questFallbacks || '').split('|').filter(Boolean);
          const nextImage = fallbacks.shift();
          image.dataset.questFallbacks = fallbacks.join('|');
          if (nextImage && nextImage !== image.src) image.src = nextImage;
          else image.style.display = 'none';
        };
        window.renderQuestsTab = (mode = 'all') => {
          document.getElementById('qtab-all')?.classList.toggle('bg-[#3F4147]', mode === 'all');
          document.getElementById('qtab-all')?.classList.toggle('text-white', mode === 'all');
          document.getElementById('qtab-claimed')?.classList.toggle('bg-[#3F4147]', mode === 'claimed');
          document.getElementById('qtab-claimed')?.classList.toggle('text-white', mode === 'claimed');
          const allQ = window._cachedDiscordQuests || [];
          const list = mode === 'claimed' ? allQ.filter(q => Boolean(q.claimed_at)) : allQ;
          specEl.innerHTML = `
            <div class="flex-1 overflow-y-auto dc-scrollbar p-4 sm:p-5 space-y-5">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 class="text-[17px] font-bold text-white">${mode === 'claimed' ? 'Phần Thưởng Đã Nhận' : 'Nhiệm Vụ Hiện Có'}</h2>
                  <p class="text-[12px] text-[#B5BAC1] mt-1">Hoàn thành nhiệm vụ Discord để nhận Orbs và vật phẩm.</p>
                </div>
                <div class="flex items-center gap-2">
                  <span class="dc-quest-balance px-3 h-8 rounded-full bg-[#2B2D31] border border-white/10 inline-flex items-center gap-1.5 text-[13px] font-bold text-white"><span class="text-[#A855F7]">◆</span><span>${window._cachedOrbsLoaded ? `${Number(window._cachedOrbsBalance || 0).toLocaleString()} Orbs` : 'Orbs chưa tải'}</span></span>
                  <button type="button" onclick="setWorkspace('automation'); setAutomationTab('quest');" class="px-3 h-8 rounded-[6px] bg-[#2B2D31] hover:bg-[#35373C] text-[12px] text-[#DBDEE1]">AutoQuest</button>
                </div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-4">
                ${list.length ? list.map(q => {
                  const progress = Math.max(0, Math.min(100, Number(q.progress_pct) || 0));
                  const completed = Boolean(q.completed_at) || progress >= 100;
                  const claimed = Boolean(q.claimed_at);
                  const artSources = [...(Array.isArray(q.hero_images) ? q.hero_images : []), q.hero_image]
                    .filter((src, index, sources) => Boolean(src) && sources.indexOf(src) === index);
                  const artHtml = artSources.length
                    ? `<img src="${escapeHtmlAi(artSources[0])}" data-quest-fallbacks="${escapeHtmlAi(artSources.slice(1).join('|'))}" alt="" loading="lazy" decoding="async" onerror="handleDiscordQuestImageError(this)" class="absolute inset-0 w-full h-full object-cover" />`
                    : '';
                  const taskRows = (Array.isArray(q.tasks) ? q.tasks : []).slice(0, 2).map(task => `
                    <div class="flex items-center justify-between gap-2 text-[11px] text-[#B5BAC1]">
                      <span class="truncate">${escapeHtmlAi(task.name || 'Tiến độ')}</span>
                      <span class="shrink-0">${Number(task.value || 0)}/${Number(task.target || 1)}</span>
                    </div>`).join('');
                  const rewardLabel = Number(q.orbs_amount) > 0
                    ? `${Number(q.orbs_amount).toLocaleString()} Orbs`
                    : (q.reward_name || 'Phần thưởng Discord');
                  const actionHtml = claimed
                    ? `<span class="inline-flex items-center gap-1 text-[12px] font-semibold text-[#23A55A]">✓ Đã nhận</span>`
                    : completed
                      ? `<button type="button" onclick="claimDiscordQuest('${escapeHtmlAi(q.id)}')" class="h-9 px-3.5 rounded-[6px] bg-[#248046] hover:bg-[#1A6334] text-white text-[12.5px] font-semibold">Nhận ${Number(q.orbs_amount) > 0 ? `${Number(q.orbs_amount).toLocaleString()} Orbs` : 'phần thưởng'}</button>`
                      : q.enrolled_at
                        ? `<button type="button" onclick="setWorkspace('automation'); setAutomationTab('quest');" class="h-9 px-3.5 rounded-[6px] bg-[#5865F2] hover:bg-[#4752C4] text-white text-[12.5px] font-semibold">Tiếp tục nhiệm vụ</button>`
                        : `<button type="button" onclick="enrollDiscordQuest('${escapeHtmlAi(q.id)}')" class="h-9 px-3.5 rounded-[6px] bg-[#5865F2] hover:bg-[#4752C4] text-white text-[12.5px] font-semibold">Chấp nhận nhiệm vụ</button>`;
                  return `
                    <article class="dc-quest-card rounded-xl bg-[#2B2D31] border border-white/[0.06] overflow-hidden flex flex-col">
                      <div class="relative h-36 sm:h-40 overflow-hidden bg-gradient-to-br from-[#343A59] via-[#282D45] to-[#17191F]">
                        ${artHtml}
                        <div class="absolute inset-0 bg-gradient-to-t from-[#1E1F22] via-black/10 to-black/20 pointer-events-none"></div>
                        <span class="absolute top-3 left-3 max-w-[65%] truncate px-2 py-1 rounded bg-black/50 text-[10px] font-bold uppercase tracking-wide text-white">${escapeHtmlAi(q.game_publisher || 'DISCORD QUEST')}</span>
                        <span class="absolute top-3 right-3 px-2 py-1 rounded bg-black/55 text-[10px] font-bold text-white">${claimed ? 'ĐÃ NHẬN' : (completed ? 'HOÀN THÀNH' : `${progress}%`)}</span>
                        <div class="absolute inset-x-4 bottom-3">
                          <div class="text-[16px] font-extrabold text-white leading-tight line-clamp-2">${escapeHtmlAi(q.title || q.game_title || 'Nhiệm vụ Discord')}</div>
                          ${q.game_title ? `<div class="text-[11px] text-white/75 mt-1 truncate">${escapeHtmlAi(q.game_title)}</div>` : ''}
                        </div>
                      </div>
                      <div class="p-4 flex-1 space-y-3">
                        <div class="flex items-center gap-3 min-w-0">
                          <div class="relative w-11 h-11 rounded-lg bg-[#1E1F22] border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                            <i data-lucide="gamepad-2" class="w-5 h-5 text-[#B5BAC1]"></i>
                            ${q.application_image ? `<img src="${escapeHtmlAi(q.application_image)}" alt="" loading="lazy" decoding="async" onerror="this.style.display='none'" class="absolute inset-0 w-full h-full object-cover" />` : ''}
                          </div>
                          <div class="min-w-0">
                            <div class="text-[12px] font-semibold text-[#DBDEE1] truncate">${escapeHtmlAi(q.game_title || q.game_publisher || 'Discord Quest')}</div>
                            <div class="text-[12px] font-bold text-[#C9A6FF] mt-0.5">◆ ${escapeHtmlAi(rewardLabel)}</div>
                          </div>
                        </div>
                        ${taskRows ? `<div class="space-y-1">${taskRows}</div>` : ''}
                        <div>
                          <div class="flex items-center justify-between text-[10.5px] text-[#949BA4] mb-1">
                            <span>${claimed ? 'Đã nhận phần thưởng' : (completed ? 'Phần thưởng đã sẵn sàng' : 'Tiến độ')}</span><span>${progress}%</span>
                          </div>
                          <div class="w-full h-1.5 rounded-full bg-[#1E1F22] overflow-hidden"><div class="h-full rounded-full bg-[#5865F2] transition-[width]" style="width:${progress}%"></div></div>
                        </div>
                      </div>
                      <div class="px-4 py-3 bg-[#232428] border-t border-white/[0.06] flex items-center justify-between gap-2">
                        <span class="text-[11px] text-[#949BA4]">${claimed ? 'Đã thêm vào số dư Orbs' : (completed ? 'Nhiệm vụ hoàn thành' : (q.enrolled_at ? 'Đang tham gia' : 'Chưa bắt đầu'))}</span>
                        ${actionHtml}
                      </div>
                    </article>`;
                }).join('') : `<div class="col-span-full py-16 text-center text-[13px] text-[#949BA4]">${mode === 'claimed' ? 'Bạn chưa nhận phần thưởng nhiệm vụ nào.' : 'Hiện không có Nhiệm Vụ Discord nào.'}</div>`}
              </div>
            </div>`;
          refreshIcons();
        };
        try {
          const rq = await fetch(`/api/discord/quests?account_id=${encodeURIComponent(accParam)}`);
          const dq = await rq.json();
          if (!rq.ok || !dq || !dq.success) {
            specEl.innerHTML = `<div class="p-6 text-[13px] text-rose">${escapeHtmlAi((dq && dq.message) || 'Không thể tải nhiệm vụ Discord.')}</div>`;
            return;
          }
          window._cachedDiscordQuests = (dq && dq.quests) || [];
          window._cachedOrbsBalance = (dq && dq.orbs) || 0;
          window._cachedOrbsLoaded = Boolean(dq.orbs_loaded);
          renderQuestsTab('all');
        } catch (e) { specEl.innerHTML = `<div class="p-6 text-rose text-[13px]">Không tải được Nhiệm Vụ Discord.</div>`; }
      } else if (viewName === 'nitro') {
        if (titleEl) titleEl.innerHTML = `<i data-lucide="sparkles" class="w-4 h-4 text-[#F47FFF]"></i><span>Nitro</span>`;
        specEl.innerHTML = `
          <div class="max-w-4xl mx-auto space-y-6 py-2">
            <div class="rounded-2xl p-7 bg-gradient-to-br from-[#5865F2] via-[#854DF8] to-[#D946EF] text-white shadow-xl space-y-3">
              <div class="text-[24px] font-extrabold tracking-tight">Mở Khoá Toàn Bộ Đặc Quyền Cùng Nitro</div>
              <p class="text-[13.5px] text-white/90 max-w-2xl leading-relaxed">Biểu cảm tuỳ chỉnh ở mọi nơi, tải lên tệp lớn hơn, stream video HD 4K, ảnh đại diện GIF, hiệu ứng hồ sơ và 2 lần Nâng Cấp Máy Chủ.</p>
              <div class="flex flex-wrap gap-2.5 pt-1">
                <button type="button" onclick="openDiscordProfileEditorModal()" class="px-4 h-9 rounded-[8px] bg-white text-[#1E1F22] hover:bg-zinc-100 text-[13px] font-bold">Mở Trình Sửa Hồ Sơ</button>
                <button type="button" onclick="openDiscordSpecialView('shop')" class="px-4 h-9 rounded-[8px] bg-black/25 hover:bg-black/40 text-white text-[13px] font-semibold">Xem Cửa Hàng</button>
              </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px]">
              <div class="rounded-2xl p-5 bg-gradient-to-b from-[#2B59FF]/30 to-[#232428] border border-white/10 space-y-3">
                <div class="text-[18px] font-bold text-white">Nitro Basic</div>
                <ul class="space-y-1.5 text-[#DBDEE1] text-[12.5px]">
                  <li>• Biểu cảm tuỳ chỉnh ở bất kỳ đâu</li>
                  <li>• Tải lên tối đa 50MB</li>
                  <li>• Huy hiệu Nitro trên hồ sơ</li>
                </ul>
              </div>
              <div class="rounded-2xl p-5 bg-gradient-to-b from-[#B952FF]/35 to-[#232428] border border-[#F47FFF]/35 space-y-3">
                <div class="text-[18px] font-bold text-white">Nitro</div>
                <ul class="space-y-1.5 text-[#DBDEE1] text-[12.5px]">
                  <li>• Mọi quyền lợi của Basic + Stream 4K 60fps</li>
                  <li>• Tải lên 500MB, Hồ sơ tuỳ biến &amp; Chủ đề Nitro</li>
                  <li>• 2 Server Boost + giảm giá Cửa Hàng</li>
                </ul>
              </div>
            </div>
          </div>`;
      } else if (viewName === 'shop') {
        if (titleEl) {
          titleEl.innerHTML = `
            <div class="flex items-center gap-2 shrink-0"><i data-lucide="store" class="w-5 h-5 text-[#B5BAC1]"></i><span class="font-bold text-white">Cửa hàng</span></div>
            <div class="w-px h-5 bg-white/10 mx-1 hidden sm:block"></div>
            <div class="flex items-center gap-1.5 text-[13.5px] font-medium">
              <button type="button" onclick="renderShopTab('featured')" id="stab-shop-featured" class="px-2.5 py-1 rounded-[5px] bg-[#3F4147] text-white">Nổi Bật</button>
              <button type="button" onclick="renderShopTab('browse')" id="stab-shop-browse" class="px-2.5 py-1 rounded-[5px] text-[#B5BAC1] hover:bg-[#35373C] hover:text-white">Tìm duyệt</button>
              <button type="button" onclick="renderShopTab('orbs')" id="stab-shop-orbs" class="px-2.5 py-1 rounded-[5px] text-[#B5BAC1] hover:bg-[#35373C] hover:text-white">Cửa Hàng Orb</button>
              <button type="button" onclick="renderShopTab('games')" id="stab-shop-games" class="px-2.5 py-1 rounded-[5px] text-[#B5BAC1] hover:bg-[#35373C] hover:text-white">Cửa Hàng Trò Chơi</button>
            </div>`;
        }
        specEl.innerHTML = `<div class="p-6 text-[13px] text-[#949BA4]">Đang tải Cửa Hàng Discord...</div>`;
        window._cachedShopCats = [];
        window._cachedShopOrbs = 0;
        window.renderShopTab = (tabKey = 'featured', searchVal = '') => {
          ['featured', 'browse', 'orbs', 'games'].forEach(k => {
            const btn = document.getElementById(`stab-shop-${k}`);
            if (btn) {
              btn.classList.toggle('bg-[#3F4147]', k === tabKey);
              btn.classList.toggle('text-white', k === tabKey);
            }
          });
          const cats = window._cachedShopCats || [];
          const needle = (searchVal || '').trim().toLowerCase();
          let items = [];
          cats.forEach(c => {
            (c.products || []).forEach(p => {
              if (tabKey === 'orbs' && !p.orb_price) return;
              if (needle && !(p.name || '').toLowerCase().includes(needle) && !(c.name || '').toLowerCase().includes(needle)) return;
              items.push({ ...p, cat_name: c.name });
            });
          });
          const avSrc = (state.myDiscordProfile && state.myDiscordProfile.avatar_url) || 'https://cdn.discordapp.com/embed/avatars/0.png';
          specEl.innerHTML = `
            <div class="flex-1 overflow-y-auto dc-scrollbar p-5 space-y-5">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2 px-3 h-9 rounded-lg bg-[#1E1F22] border border-white/[0.06] w-full sm:w-72">
                  <i data-lucide="search" class="w-4 h-4 text-[#949BA4] shrink-0"></i>
                  <input type="text" value="${escapeHtmlAi(searchVal)}" oninput="renderShopTab('${tabKey}', this.value)" placeholder="Tìm kiếm vật phẩm Cửa Hàng..."
                    class="flex-1 bg-transparent text-[13px] text-white placeholder-[#949BA4] focus:outline-none" />
                </div>
                <div class="flex items-center gap-2">
                  <span class="px-3 h-8 rounded-full bg-[#2B2D31] border border-white/10 inline-flex items-center gap-1.5 text-[13px] font-bold text-white"><span class="text-[#A855F7]">◆</span><span>${Number(window._cachedShopOrbs || 0).toLocaleString()}</span></span>
                  <a href="https://discord.com/shop" target="_blank" rel="noopener" class="px-3 h-8 rounded-[6px] bg-[#5865F2] hover:bg-[#4752C4] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5">Mở Cửa Hàng Web <i data-lucide="external-link" class="w-3.5 h-3.5"></i></a>
                </div>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div class="rounded-2xl p-6 bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#0EA5E9] border border-white/10 space-y-2 text-white">
                  <div class="text-[20px] font-extrabold">Bộ Sưu Tập Trang Trí Hồ Sơ</div>
                  <p class="text-[12.5px] text-white/85">Thử trực tiếp Trang trí Avatar &amp; Hiệu ứng Hồ sơ Discord trên tài khoản của bạn.</p>
                </div>
                <div class="rounded-2xl p-6 bg-gradient-to-r from-[#18181B] via-[#27272A] to-[#3F3F46] border border-white/10 space-y-2 text-white">
                  <div class="text-[20px] font-extrabold">DARK MODE &amp; ORB DROPS</div>
                  <p class="text-[12.5px] text-white/80">Đổi Orbs nhận được từ Nhiệm Vụ lấy vật phẩm độc quyền.</p>
                </div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
                ${items.length ? items.slice(0, 32).map(p => {
            const priceLabel = p.orb_price ? `◆ ${p.orb_price.toLocaleString()} Orbs` : (p.price_amount ? `${(p.price_amount / 1).toLocaleString('vi-VN')} đ` : 'Miễn phí / Nitro');
            return `
                    <div class="dc-shop-card rounded-xl bg-[#2B2D31] border border-white/[0.06] overflow-hidden flex flex-col justify-between hover:border-[#5865F2]/60 transition-colors">
                      <div class="h-32 bg-[#1E1F22] relative flex items-center justify-center p-3 overflow-hidden">
                        <img src="${avSrc}" class="w-14 h-14 rounded-full object-cover opacity-55" />
                        ${p.preview_url ? `<img src="${escapeHtmlAi(p.preview_url)}" loading="lazy" class="absolute inset-0 m-auto w-24 h-24 object-contain pointer-events-none" />` : ''}
                      </div>
                      <div class="p-3 space-y-2">
                        <div class="text-[14px] font-bold text-white truncate">${escapeHtmlAi(p.name)}</div>
                        <div class="flex items-center justify-between gap-2 text-[12px]">
                          <span class="text-[#DBDEE1] font-semibold">${escapeHtmlAi(priceLabel)}</span>
                          <a href="https://discord.com/shop#itemSkuId=${encodeURIComponent(p.sku_id)}" target="_blank" rel="noopener" class="px-2.5 py-1 rounded-[4px] bg-[#5865F2] hover:bg-[#4752C4] text-white text-[11.5px] font-semibold">Mua</a>
                        </div>
                      </div>
                    </div>`;
          }).join('') : `<div class="col-span-full py-10 text-center text-[13px] text-[#949BA4]">Chưa có vật phẩm phù hợp.</div>`}
              </div>
            </div>`;
          refreshIcons();
        };
        try {
          const rs = await fetch(`/api/discord/shop?account_id=${encodeURIComponent(accParam)}`);
          const ds = await rs.json();
          window._cachedShopCats = (ds && ds.categories) || [];
          window._cachedShopOrbs = (ds && ds.orbs) || 0;
          renderShopTab('featured', '');
        } catch (e) { specEl.innerHTML = `<div class="p-6 text-rose text-[13px]">Không tải được Cửa hàng Discord.</div>`; }
      } else if (viewName === 'discover') {
        if (titleEl) titleEl.innerHTML = `<i data-lucide="compass" class="w-4 h-4 text-emerald-400"></i><span>Khám phá Máy chủ</span>`;
        specEl.innerHTML = `
          <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div class="flex flex-wrap items-center gap-1.5 text-[12px]" id="discover-cats">
                <button type="button" data-dcat="all" onclick="loadDiscoverGuilds('all')" class="dcat-btn px-3 py-1.5 rounded-lg bg-white/15 text-white font-semibold">Trang chủ</button>
                <button type="button" data-dcat="gaming" onclick="loadDiscoverGuilds('gaming')" class="dcat-btn px-3 py-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10">Gaming</button>
                <button type="button" data-dcat="music" onclick="loadDiscoverGuilds('music')" class="dcat-btn px-3 py-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10">Âm Nhạc</button>
                <button type="button" data-dcat="entertainment" onclick="loadDiscoverGuilds('entertainment')" class="dcat-btn px-3 py-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10">Giải Trí</button>
                <button type="button" data-dcat="science" onclick="loadDiscoverGuilds('science')" class="dcat-btn px-3 py-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10">Khoa Học &amp; Công Nghệ</button>
                <button type="button" data-dcat="education" onclick="loadDiscoverGuilds('education')" class="dcat-btn px-3 py-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10">Giáo Dục</button>
              </div>
              <div class="flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-[#1E1F22] border border-white/10 w-full sm:w-56">
                <i data-lucide="search" class="w-3.5 h-3.5 text-zinc-400 shrink-0"></i>
                <input id="discover-search-input" type="text" placeholder="Tìm kiếm cộng đồng..." onkeydown="if(event.key==='Enter') loadDiscoverGuilds('all', this.value)" class="w-full bg-transparent text-[12px] text-white placeholder-zinc-400 focus:outline-none" />
              </div>
            </div>
            <div class="rounded-2xl p-6 sm:p-8 bg-gradient-to-r from-[#2D3999] via-[#262371] to-[#1D1B3F] border border-white/10">
              <h2 class="text-[22px] sm:text-[26px] font-extrabold text-white tracking-tight uppercase max-w-xl leading-tight">TÌM NHỮNG CỘNG ĐỒNG DÀNH CHO BẠN TRÊN DISCORD</h2>
              <p class="text-[12.5px] text-zinc-200/85 mt-1.5">Từ game cho đến âm nhạc và giáo dục, sẽ luôn có một nơi phù hợp với bạn trên Discord.</p>
            </div>
            <div class="text-[14px] font-bold text-white">Máy chủ nổi bật</div>
            <div id="discover-guilds-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div class="col-span-full py-10 text-center text-[12px] text-zinc-400">Đang quét cộng đồng Discord...</div>
            </div>
          </div>`;
        loadDiscoverGuilds('all', '');
      }
      refreshIcons();
    }

    async function loadDiscoverGuilds(category = 'all', q = '') {
      document.querySelectorAll('.dcat-btn').forEach(b => {
        const on = b.dataset.dcat === category;
        b.classList.toggle('bg-white/15', on);
        b.classList.toggle('text-white', on);
        b.classList.toggle('font-semibold', on);
        b.classList.toggle('text-zinc-400', !on);
      });
      const grid = document.getElementById('discover-guilds-grid');
      if (!grid) return;
      const query = q !== undefined && q !== '' ? q : (document.getElementById('discover-search-input')?.value?.trim() || '');
      const mainAcc = getMainAccount();
      const accParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/discover?category=${encodeURIComponent(category)}&q=${encodeURIComponent(query)}&account_id=${encodeURIComponent(accParam)}`);
        const data = await res.json();
        const gs = (data && data.guilds) || [];
        if (!gs.length) {
          grid.innerHTML = `<div class="col-span-full py-10 text-center text-[12px] text-zinc-400">Không tìm thấy máy chủ phù hợp.</div>`;
          return;
        }
        grid.innerHTML = gs.map(g => `
          <div class="group rounded-2xl overflow-hidden bg-[#232428] hover:bg-[#1E1F22] border border-white/[0.07] hover:border-white/15 flex flex-col justify-between transition-all">
            <div>
              <div class="h-28 w-full bg-[#111214] relative overflow-hidden">
                ${g.splash ? `<img src="${g.splash}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" loading="lazy" />` : `<div class="w-full h-full bg-gradient-to-br from-[#5865F2]/35 to-[#1FCAAD]/25"></div>`}
              </div>
              <div class="px-3.5 pb-3.5 relative">
                <div class="w-11 h-11 rounded-xl -mt-5 mb-2 p-0.5 bg-[#232428] overflow-hidden border border-white/10 relative z-10">
                  <img src="${g.icon || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-full h-full rounded-lg object-cover" loading="lazy" />
                </div>
                <div class="flex items-center gap-1.5">
                  ${g.verified ? `<span class="w-4 h-4 rounded-full bg-[#23A55A] text-white inline-flex items-center justify-center text-[9px] font-bold shrink-0">✓</span>` : ''}
                  <div class="text-[14px] font-bold text-white truncate">${escapeHtmlAi(g.name)}</div>
                </div>
                <p class="text-[11.5px] text-zinc-400 mt-1 line-clamp-2 leading-relaxed">${escapeHtmlAi(g.description || '')}</p>
              </div>
            </div>
            <div class="px-3.5 pb-3.5 flex items-center justify-between gap-2 text-[10.5px] text-zinc-400">
              <div class="flex items-center gap-2 truncate">
                <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#23A55A]"></span>${Number(g.online || 0).toLocaleString()}</span>
                <span>•</span>
                <span>${Number(g.members || 0).toLocaleString()} tv</span>
              </div>
              <button type="button" onclick="${g.invite ? `submitJoinGuildInvite('${escapeHtmlAi(g.invite)}')` : `openCreateGuildModal(); setCreateGuildStep('join');`}" class="px-2.5 py-1 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] text-white text-[11px] font-semibold shrink-0">Tham gia</button>
            </div>
          </div>`).join('');
        refreshIcons();
      } catch (e) {
        grid.innerHTML = `<div class="col-span-full py-8 text-center text-rose text-[12px]">Lỗi tải danh sách Khám phá.</div>`;
      }
    }

    async function toggleInboxPinsPopover(e) {
      if (e) e.stopPropagation();
      const pop = document.getElementById('inbox-pins-popover');
      const listEl = document.getElementById('inbox-pins-list');
      if (!pop || !listEl) return;
      const hidden = pop.classList.toggle('hidden');
      if (hidden || !state.activeInboxId) return;
      listEl.innerHTML = `<div class="p-4 text-center text-zinc-400">Đang tải tin nhắn đã ghim...</div>`;
      const mainAcc = getMainAccount();
      const accParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/pins/${encodeURIComponent(state.activeInboxId)}?account_id=${encodeURIComponent(accParam)}`);
        const data = await res.json();
        const pins = (data && data.pins) || [];
        listEl.innerHTML = pins.length
          ? pins.map(m => `<div class="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-1"><div class="flex items-center gap-1.5 font-semibold text-white"><img src="${m.author_avatar}" class="w-4 h-4 rounded-full" /><span>${escapeHtmlAi(m.author_name)}</span><span class="text-[10px] text-zinc-500 font-normal">${escapeHtmlAi(formatDiscordTimestamp(m.timestamp || ''))}</span></div><div class="text-zinc-300 break-words">${formatDiscordMarkdown(m.content || '[Đính kèm]')}</div></div>`).join('')
          : `<div class="p-6 text-center text-zinc-400">Chưa có tin nhắn nào được ghim trong kênh này.</div>`;
      } catch (err) { listEl.innerHTML = `<div class="p-4 text-rose">Không tải được tin đã ghim.</div>`; }
    }

    function openPollModal() {
      if (!state.activeInboxId) return showToast('Chọn kênh hoặc DM trước khi tạo khảo sát');
      document.getElementById('dc-poll-modal').classList.remove('hidden');
      refreshIcons();
    }

    async function submitDiscordPoll() {
      const q = (document.getElementById('dc-poll-q').value || '').trim();
      const answers = ['dc-poll-a1', 'dc-poll-a2', 'dc-poll-a3', 'dc-poll-a4']
        .map(id => (document.getElementById(id).value || '').trim()).filter(Boolean);
      if (!q || answers.length < 2) return showToast('Nhập câu hỏi và ít nhất 2 lựa chọn.');
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const pollPayload = {
        question: { text: q },
        answers: answers.map(text => ({ poll_media: { text } })),
        duration: Number(document.getElementById('dc-poll-dur').value || 24),
        allow_multiselect: Boolean(document.getElementById('dc-poll-multi').checked)
      };
      try {
        const res = await fetch('/api/discord/send_message', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel_id: String(state.activeInboxId), poll: pollPayload, account_id: accIdParam })
        });
        const d = await res.json();
        if (d && d.success) {
          document.getElementById('dc-poll-modal').classList.add('hidden');
          showToast('Đã gửi khảo sát thành công!');
          await selectInboxThread(String(state.activeInboxId));
        } else showToast((d && d.message) || 'Không thể tạo khảo sát');
      } catch (e) { showToast('Lỗi kết nối khi tạo khảo sát'); }
    }

    function openScheduleModal() {
      if (!state.activeInboxId) return showToast('Chọn kênh trước khi lên lịch tin nhắn');
      const curTxt = (document.getElementById('inbox-reply-input').value || '').trim();
      const scEl = document.getElementById('dc-sched-content');
      if (scEl && curTxt) scEl.value = curTxt;
      document.getElementById('dc-schedule-modal').classList.remove('hidden');
      refreshIcons();
    }

    function submitScheduledMessage() {
      const msg = (document.getElementById('dc-sched-content').value || '').trim();
      const delaySec = Number(document.getElementById('dc-sched-delay').value || 10);
      const chId = String(state.activeInboxId || '');
      if (!msg || !chId) return showToast('Nhập nội dung và chọn kênh hợp lệ');
      document.getElementById('dc-schedule-modal').classList.add('hidden');
      showToast(`Đã hẹn giờ gửi sau ${delaySec}s...`);
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      setTimeout(async () => {
        try {
          await fetch('/api/discord/send_message', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ channel_id: chId, content: msg, account_id: accIdParam })
          });
          showToast('Đã gửi tin nhắn hẹn giờ thành công!');
          if (String(state.activeInboxId) === chId) await selectInboxThread(chId);
        } catch (e) { }
      }, delaySec * 1000);
    }

    function toggleInboxEmojiPopover(e) {
      toggleMediaPicker('emoji', e);
    }

    async function submitAddFriend(captchaKey = '', captchaRqtoken = '') {
      const inp = document.getElementById('dc-add-friend-input');
      const uname = (inp && inp.value.trim()) || '';
      if (!uname) return showToast('Vui lòng nhập tên người dùng Discord');
      const mainAcc = getMainAccount() || {};
      const accParam = mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id || 'main');
      try {
        const res = await fetch('/api/discord/add_friend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: uname, account_id: accParam, captcha_key: captchaKey, captcha_rqtoken: captchaRqtoken })
        });
        const d = await res.json();
        if (d && d.success) {
          closeDiscordCaptchaModal();
          if (inp) inp.value = '';
          showToast(d.message || 'Đã gửi lời mời kết bạn!');
          openDiscordSpecialView('friends');
        } else if (d && d.captcha_required) {
          openDiscordCaptchaModal(d, (tok, rq) => submitAddFriend(tok, rq));
        } else showToast((d && d.message) || 'Không thể gửi lời mời kết bạn');
      } catch (e) { showToast('Lỗi kết nối khi thêm bạn'); }
    }

    async function performRelationshipAction(targetId, action) {
      const mainAcc = getMainAccount() || {};
      const accParam = mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id || 'main');
      try {
        const res = await fetch('/api/discord/relationship_action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target_id: String(targetId), action, account_id: accParam })
        });
        const d = await res.json();
        if (d && d.success) {
          showToast(action === 'accept' ? 'Đã chấp nhận kết bạn' : (action === 'unblock' ? 'Đã bỏ chặn' : 'Đã cập nhật bạn bè'));
          openDiscordSpecialView('friends');
        } else showToast((d && d.message) || 'Thao tác thất bại');
      } catch (e) { }
    }

    async function openOrStartDmWithFriend(friendId, friendName, friendAvatar) {
      const ex = (state.inbox || []).find(t => t.type === 'dm' && String(t.recipientId) === String(friendId));
      if (ex) {
        await selectInboxThread(ex.id);
        return;
      }
      showToast(`Đang mở cuộc trò chuyện với ${friendName || 'bạn bè'}...`);
      await syncRealInbox();
      const ex2 = (state.inbox || []).find(t => t.type === 'dm' && String(t.recipientId) === String(friendId));
      if (ex2) await selectInboxThread(ex2.id);
    }

    let _mentionACItems = [];
    let _mentionACIdx = 0;
    let _mentionACRange = null;

    function _collectMentionCandidates(query) {
      const q = (query || '').trim().toLowerCase();
      const items = [];
      const seenUser = new Set();
      const addMem = (id, name, username, avatar, status, roleColor) => {
        const sid = String(id || '');
        if (!sid || seenUser.has(sid)) return;
        seenUser.add(sid);
        const nm = name || username || 'User';
        if (q && !nm.toLowerCase().includes(q) && !(username || '').toLowerCase().includes(q)) return;
        items.push({
          kind: 'member',
          id: sid,
          label: nm,
          sub: username ? `@${username}` : '',
          avatar: avatar || 'https://cdn.discordapp.com/embed/avatars/0.png',
          status: status || 'online',
          color: roleColor || '#FFFFFF',
          insert: `<@${sid}> `
        });
      };
      (state.guildMembers || []).forEach(m => addMem(m.id, m.name, m.username, m.avatar, m.status, m.role_color));
      (state.activeInboxMessages || []).forEach(m => addMem(m.author_id, m.author_name, '', m.author_avatar, 'online', ''));
      (state.friends || []).forEach(f => {
        if (Number(f.type) === 1) addMem(f.id, f.global_name || f.username, f.username, f.avatar, f.status, '');
      });
      if (state.activeGuildId) {
        [
          { id: 'everyone', label: '@everyone', desc: 'Thông báo cho mọi người được quyền xem kênh này.', insert: '@everyone ' },
          { id: 'here', label: '@here', desc: 'Thông báo cho mọi người trực tuyến trong kênh này.', insert: '@here ' },
          { id: 'game', label: '@game', desc: 'Đề cập tới trò chơi bạn chơi.', insert: '@game ' },
          { id: 'time', label: '@time', desc: 'Hiển thị ngày và giờ bằng múi giờ địa phương của mọi người.', insert: '@time ' }
        ].forEach(b => {
          if (!q || b.label.slice(1).includes(q)) items.push({ kind: 'builtin', ...b, color: '#DBDEE1' });
        });
        (state.guildRoles || []).forEach(r => {
          if (!q || (r.name || '').toLowerCase().includes(q)) {
            items.push({
              kind: 'role',
              id: String(r.id),
              label: `@${r.name}`,
              desc: 'Nhắc nhở người dùng có vai trò được quyền xem kênh này.',
              color: (r.color && r.color !== '#99aab5') ? r.color : '#DBDEE1',
              insert: `<@&${r.id}> `
            });
          }
        });
      }
      return items.slice(0, 16);
    }

    function renderMentionAutocomplete(query = '', range = null) {
      const pop = document.getElementById('inbox-mention-popover');
      if (!pop) return;
      _mentionACItems = _collectMentionCandidates(query);
      _mentionACRange = range;
      if (!_mentionACItems.length) { pop.classList.add('hidden'); return; }
      if (_mentionACIdx >= _mentionACItems.length) _mentionACIdx = 0;
      const members = _mentionACItems.filter(x => x.kind === 'member');
      const specials = _mentionACItems.filter(x => x.kind !== 'member');
      const headerTxt = query ? `Thành viên khớp "@${escapeHtmlAi(query)}"` : 'Thành viên';
      let cursorIdx = 0;
      const renderItem = (it) => {
        const idx = cursorIdx++;
        const active = idx === _mentionACIdx;
        if (it.kind === 'member') {
          return `
            <button type="button" data-mac-idx="${idx}" onclick="applyMentionAutocomplete(${idx})"
              class="w-full px-2.5 h-9 rounded-[6px] ${active ? 'bg-[#3F4147]' : 'hover:bg-[#35373C]'} flex items-center justify-between gap-2 text-left transition-colors">
              <div class="flex items-center gap-2 min-w-0">
                <div class="relative w-6 h-6 shrink-0">
                  <img src="${it.avatar}" class="w-6 h-6 rounded-full object-cover" />
                  ${renderDiscordStatusBadge(it.status, false, '#2B2D31', 8)}
                </div>
                <span class="text-[13.5px] font-medium truncate" style="color:${escapeHtmlAi(it.color)}">${escapeHtmlAi(it.label)}</span>
              </div>
              <span class="text-[12px] text-[#949BA4] shrink-0 truncate">${escapeHtmlAi(it.sub || '')}</span>
            </button>`;
        }
        return `
          <button type="button" data-mac-idx="${idx}" onclick="applyMentionAutocomplete(${idx})"
            class="w-full px-2.5 h-9 rounded-[6px] ${active ? 'bg-[#3F4147]' : 'hover:bg-[#35373C]'} flex items-center justify-between gap-2 text-left transition-colors">
            <span class="text-[13.5px] font-semibold truncate" style="color:${escapeHtmlAi(it.color)}">${escapeHtmlAi(it.label)}</span>
            <span class="text-[11.5px] text-[#949BA4] truncate">${escapeHtmlAi(it.desc || '')}</span>
          </button>`;
      };
      pop.innerHTML = `
        <div class="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#B5BAC1]">${headerTxt}</div>
        ${members.map(renderItem).join('')}
        ${(members.length && specials.length) ? '<div class="h-px bg-white/[0.08] my-1"></div>' : ''}
        ${specials.map(renderItem).join('')}`;
      pop.classList.remove('hidden');
    }

    let _mentionACMode = 'mention'; // 'mention' (@), 'channel' (#), 'command' (/)
    let _activeSlashCommand = null;

    function _collectChannelCandidates(query) {
      const q = (query || '').trim().toLowerCase();
      return (state.guildChannels || [])
        .filter(c => Number(c.type) !== 4 && (!q || (c.name || '').toLowerCase().includes(q)))
        .slice(0, 14)
        .map(c => ({
          kind: 'channel',
          id: String(c.id),
          label: `#${c.name}`,
          desc: c.parent_name || (c.is_forum ? 'Diễn đàn' : (c.is_voice ? 'Kênh Thoại' : 'Kênh Văn Bản')),
          is_voice: Boolean(c.is_voice),
          insert: `<#${c.id}> `
        }));
    }

    function _collectSlashCommandCandidates(query) {
      const q = (query || '').trim().toLowerCase();
      const builtins = [
        { id: 'builtin_shrug', name: 'shrug', description: 'Chèn ¯\\_(ツ)_/¯ vào tin nhắn', app_name: 'Discord', options: [{ name: 'nội_dung', type: 3, required: false }], builtin: true },
        { id: 'builtin_tableflip', name: 'tableflip', description: 'Chèn (╯°□°)╯︵ ┻━┻ vào tin nhắn', app_name: 'Discord', options: [{ name: 'nội_dung', type: 3, required: false }], builtin: true },
        { id: 'builtin_me', name: 'me', description: 'Gửi hành động in nghiêng (*nội dung*)', app_name: 'Discord', options: [{ name: 'nội_dung', type: 3, required: true }], builtin: true }
      ];
      const combined = [...(state.guildCommands || []), ...builtins];
      return combined
        .filter(c => !q || (c.name || '').toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q))
        .slice(0, 15)
        .map(c => ({
          kind: 'command',
          cmd: c,
          label: `/${c.name}`,
          desc: c.description || 'Lệnh bot',
          app_name: c.app_name || 'Bot',
          app_icon: c.app_icon || '',
          insert: `/${c.name} `
        }));
    }

    function renderChannelOrCommandAutocomplete(mode, query = '', range = null) {
      const pop = document.getElementById('inbox-mention-popover');
      if (!pop) return;
      _mentionACMode = mode;
      _mentionACRange = range;
      _mentionACItems = mode === 'channel' ? _collectChannelCandidates(query) : _collectSlashCommandCandidates(query);
      if (!_mentionACItems.length) { pop.classList.add('hidden'); return; }
      if (_mentionACIdx >= _mentionACItems.length) _mentionACIdx = 0;

      if (mode === 'channel') {
        pop.innerHTML = `
          <div class="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#B5BAC1]">Kênh chữ, thoại &amp; diễn đàn</div>
          ${_mentionACItems.map((it, idx) => `
            <button type="button" data-mac-idx="${idx}" onclick="applyMentionAutocomplete(${idx})"
              class="w-full px-2.5 h-9 rounded-[6px] ${idx === _mentionACIdx ? 'bg-[#3F4147]' : 'hover:bg-[#35373C]'} flex items-center justify-between gap-2 text-left transition-colors">
              <div class="flex items-center gap-2 min-w-0">
                <span class="text-[#949BA4] font-semibold">${it.is_voice ? '🔊' : '#'}</span>
                <span class="text-[13.5px] font-medium text-white truncate">${escapeHtmlAi(it.label.replace(/^#/, ''))}</span>
              </div>
              <span class="text-[11.5px] text-[#949BA4] shrink-0">${escapeHtmlAi(it.desc)}</span>
            </button>`).join('')}`;
      } else {
        pop.innerHTML = `
          <div class="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#B5BAC1]">Lệnh Ứng Dụng (Slash Commands)</div>
          ${_mentionACItems.map((it, idx) => {
          const optBadges = (it.cmd?.options || []).slice(0, 3).map(o => `<span class="px-1.5 py-0.2 rounded bg-black/30 text-[10.5px] text-[#B5BAC1]">${escapeHtmlAi(o.name)}</span>`).join('');
          return `
              <button type="button" data-mac-idx="${idx}" onclick="applyMentionAutocomplete(${idx})"
                class="w-full px-2.5 py-2 rounded-[6px] ${idx === _mentionACIdx ? 'bg-[#3F4147]' : 'hover:bg-[#35373C]'} flex items-center justify-between gap-3 text-left transition-colors">
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                  ${it.app_icon ? `<img src="${escapeHtmlAi(it.app_icon)}" class="w-6 h-6 rounded-full object-cover shrink-0" />` : `<div class="w-6 h-6 rounded-full bg-[#5865F2] text-white text-[11px] font-bold flex items-center justify-center shrink-0">/</div>`}
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="text-[13.5px] font-semibold text-white">${escapeHtmlAi(it.label)}</span>
                      ${optBadges}
                    </div>
                    <div class="text-[11.5px] text-[#949BA4] truncate">${escapeHtmlAi(it.desc)}</div>
                  </div>
                </div>
                <span class="text-[11px] text-[#B5BAC1] shrink-0">${escapeHtmlAi(it.app_name)}</span>
              </button>`;
        }).join('')}`;
      }
      pop.classList.remove('hidden');
    }

    function cancelActiveSlashCommand() {
      _activeSlashCommand = null;
      document.getElementById('inbox-slash-bar')?.classList.add('hidden');
      const wrap = document.getElementById('inbox-slash-options-wrap');
      if (wrap) wrap.innerHTML = '';
    }

    async function executeActiveSlashCommand(captchaKey = '', captchaRqtoken = '') {
      if (!_activeSlashCommand) return;
      const cmd = _activeSlashCommand;
      const chId = String(state.activeInboxId || '');
      if (!chId) return showToast('Chọn kênh hoặc DM trước khi chạy lệnh');
      const optInputs = Array.from(document.querySelectorAll('#inbox-slash-options-wrap .dc-slash-opt'));
      const missingReq = optInputs.find(el => el.dataset.req === '1' && !el.value.trim());
      if (missingReq) { missingReq.focus(); return showToast(`Vui lòng nhập tham số "${missingReq.dataset.optName}"`); }

      if (cmd.builtin) {
        const extra = (optInputs[0] && optInputs[0].value.trim()) || '';
        cancelActiveSlashCommand();
        const inp = document.getElementById('inbox-reply-input');
        let text = extra;
        if (cmd.name === 'shrug') text = `${extra ? extra + ' ' : ''}¯\\_(ツ)_/¯`;
        else if (cmd.name === 'tableflip') text = `${extra ? extra + ' ' : ''}(╯°□°)╯︵ ┻━┻`;
        else if (cmd.name === 'me') text = `*${extra}*`;
        if (inp) { inp.value = text; await sendInboxReply(); }
        return;
      }

      const optsPayload = optInputs.filter(el => el.value.trim()).map(el => ({
        name: el.dataset.optName,
        type: Number(el.dataset.optType || 3),
        value: Number(el.dataset.optType) === 4 ? Number(el.value.trim()) : el.value.trim()
      }));
      const mainAcc = getMainAccount() || {};
      const accParam = mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id || 'main');
      try {
        const res = await fetch('/api/discord/send_slash_command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel_id: chId,
            guild_id: state.activeGuildId || '',
            application_id: String(cmd.application_id),
            command_id: String(cmd.id),
            command_name: String(cmd.name),
            command_version: String(cmd.version || cmd.id),
            options: optsPayload,
            account_id: accParam,
            captcha_key: captchaKey,
            captcha_rqtoken: captchaRqtoken
          })
        });
        const d = await res.json();
        if (d && d.success) {
          closeDiscordCaptchaModal();
          cancelActiveSlashCommand();
          showToast(`Đã chạy lệnh /${cmd.name}`);
          if (d.modal && typeof openDiscordBotModal === 'function') openDiscordBotModal(d.modal);
          if (Array.isArray(d.ephemeral_messages) && d.ephemeral_messages.length) {
            d.ephemeral_messages.forEach(em => upsertActiveInboxMessage({ ...em, channel_id: chId }));
          }
          setTimeout(pollActiveInboxChannel, 350);
        } else if (d && d.captcha_required) {
          openDiscordCaptchaModal(d, (tok, rq) => executeActiveSlashCommand(tok, rq));
        } else {
          showToast((d && d.message) || `Lỗi chạy /${cmd.name}`);
        }
      } catch (e) { showToast('Lỗi kết nối khi chạy lệnh Bot'); }
    }

    function applyMentionAutocomplete(idx) {
      const it = _mentionACItems[idx];
      const inp = document.getElementById('inbox-reply-input');
      const pop = document.getElementById('inbox-mention-popover');
      if (!it || !inp) return;
      if (it.kind === 'command' && it.cmd) {
        inp.value = '';
        _mentionACRange = null;
        if (pop) pop.classList.add('hidden');
        _activeSlashCommand = it.cmd;
        const bar = document.getElementById('inbox-slash-bar');
        const pill = document.getElementById('inbox-slash-cmd-pill');
        const wrap = document.getElementById('inbox-slash-options-wrap');
        if (pill) pill.textContent = `/${it.cmd.name}`;
        const opts = it.cmd.options || [];
        if (wrap) {
          wrap.innerHTML = opts.map(op => `
            <div class="flex items-center gap-1 bg-[#1E1F22] rounded px-2 h-7 border border-white/10">
              <span class="text-[11px] font-semibold text-[#B5BAC1]">${escapeHtmlAi(op.name)}${op.required ? '*' : ''}</span>
              <input type="text" data-opt-name="${escapeHtmlAi(op.name)}" data-opt-type="${Number(op.type || 3)}" data-req="${op.required ? '1' : '0'}"
                onkeydown="if(event.key==='Enter'){event.preventDefault(); executeActiveSlashCommand();}"
                placeholder="${escapeHtmlAi(op.description || 'giá trị...')}"
                class="dc-slash-opt bg-transparent text-[12px] text-white placeholder-zinc-500 focus:outline-none w-28" />
            </div>`).join('');
        }
        if (!opts.length && !it.cmd.builtin) {
          executeActiveSlashCommand();
          return;
        }
        if (bar) bar.classList.remove('hidden');
        wrap?.querySelector('input')?.focus();
        return;
      }
      if (_mentionACRange) {
        const before = inp.value.slice(0, _mentionACRange.start);
        const after = inp.value.slice(_mentionACRange.end);
        inp.value = before + it.insert + after;
        const pos = before.length + it.insert.length;
        inp.focus();
        inp.setSelectionRange(pos, pos);
      } else {
        insertInboxText(it.insert);
      }
      _mentionACRange = null;
      if (pop) pop.classList.add('hidden');
    }

    function handleInboxReplyInput() {
      const inp = document.getElementById('inbox-reply-input');
      const pop = document.getElementById('inbox-mention-popover');
      if (!inp || !pop) return;
      const pos = inp.selectionStart ?? inp.value.length;
      const slice = inp.value.slice(0, pos);
      const mCmd = slice.match(/^\/([^\s]*)$/);
      const mMention = slice.match(/(^|\s)@([^\s@]*)$/);
      const mChannel = slice.match(/(^|\s)#([^\s#]*)$/);
      if (mCmd) {
        _mentionACIdx = 0;
        renderChannelOrCommandAutocomplete('command', mCmd[1], { start: 0, end: pos });
      } else if (mMention) {
        _mentionACMode = 'mention';
        const start = slice.length - mMention[2].length - 1;
        renderMentionAutocomplete(mMention[2], { start, end: pos });
      } else if (mChannel) {
        _mentionACIdx = 0;
        const start = slice.length - mChannel[2].length - 1;
        renderChannelOrCommandAutocomplete('channel', mChannel[2], { start, end: pos });
      } else {
        _mentionACRange = null;
        pop.classList.add('hidden');
      }
    }

    function handleInboxReplyKeydown(e) {
      const pop = document.getElementById('inbox-mention-popover');
      const acOpen = pop && !pop.classList.contains('hidden') && _mentionACItems.length > 0;
      if (acOpen) {
        const inp = document.getElementById('inbox-reply-input');
        const curQuery = (_mentionACRange && inp) ? inp.value.slice(_mentionACRange.start + 1, _mentionACRange.end) : '';
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          _mentionACIdx = (_mentionACIdx + 1) % _mentionACItems.length;
          if (_mentionACMode === 'mention') renderMentionAutocomplete(curQuery, _mentionACRange);
          else renderChannelOrCommandAutocomplete(_mentionACMode, curQuery, _mentionACRange);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          _mentionACIdx = (_mentionACIdx - 1 + _mentionACItems.length) % _mentionACItems.length;
          if (_mentionACMode === 'mention') renderMentionAutocomplete(curQuery, _mentionACRange);
          else renderChannelOrCommandAutocomplete(_mentionACMode, curQuery, _mentionACRange);
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          applyMentionAutocomplete(_mentionACIdx);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          pop.classList.add('hidden');
          return;
        }
      }
      if (e.key === 'Enter' && !e.isComposing && !e.repeat) {
        e.preventDefault();
        sendInboxReply();
      }
    }

    function toggleInboxMentionPopover(e) {
      if (e) e.stopPropagation();
      const pop = document.getElementById('inbox-mention-popover');
      document.getElementById('dc-media-picker')?.classList.add('hidden');
      if (!pop) return;
      const opening = pop.classList.contains('hidden');
      if (opening) { _mentionACIdx = 0; renderMentionAutocomplete('', null); }
      else pop.classList.add('hidden');
    }

    function insertInboxText(snippet) {
      const inp = document.getElementById('inbox-reply-input');
      if (!inp) return;
      const start = inp.selectionStart ?? inp.value.length;
      const end = inp.selectionEnd ?? inp.value.length;
      inp.value = inp.value.slice(0, start) + snippet + inp.value.slice(end);
      inp.focus();
      const nextPos = start + snippet.length;
      inp.setSelectionRange(nextPos, nextPos);
      const epop = document.getElementById('dc-media-picker');
      const mpop = document.getElementById('inbox-mention-popover');
      if (epop) epop.classList.add('hidden');
      if (mpop) mpop.classList.add('hidden');
    }

    function wrapInboxSelection(prefix, suffix) {
      const inp = document.getElementById('inbox-reply-input');
      if (!inp) return;
      const s = inp.selectionStart ?? inp.value.length;
      const e = inp.selectionEnd ?? inp.value.length;
      const sel = inp.value.slice(s, e) || 'text';
      inp.value = inp.value.slice(0, s) + prefix + sel + suffix + inp.value.slice(e);
      inp.focus();
      inp.setSelectionRange(s + prefix.length, s + prefix.length + sel.length);
    }

    function initInboxDragDropPaste() {
      const inp = document.getElementById('inbox-reply-input');
      const shell = document.getElementById('inbox-shell');
      const assignFile = (file) => {
        const fileInp = document.getElementById('inbox-file-input');
        if (!fileInp || !file) return;
        const dt = new DataTransfer();
        dt.items.add(file);
        fileInp.files = dt.files;
        handleInboxFileChange(fileInp);
      };
      if (inp) {
        inp.addEventListener('input', handleInboxReplyInput);
        inp.addEventListener('keydown', handleInboxReplyKeydown);
        inp.addEventListener('paste', (e) => {
          const items = e.clipboardData && e.clipboardData.items;
          if (!items) return;
          for (const it of items) {
            if (it.kind === 'file') {
              const f = it.getAsFile();
              if (f) { assignFile(f); break; }
            }
          }
        });
      }
      if (shell) {
        shell.addEventListener('dragover', (e) => { e.preventDefault(); });
        shell.addEventListener('drop', (e) => {
          e.preventDefault();
          const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (f) assignFile(f);
        });
      }
      document.addEventListener('click', () => {
        ['inbox-status-popover', 'dc-member-mini-popout', 'dc-media-picker', 'dc-reaction-picker-popover', 'dc-search-popover', 'inbox-mention-popover', 'presence-mode-menu', 'inbox-plus-menu', 'dc-soundboard-popover', 'dc-activities-popover', 'dc-voice-more-popover', 'inbox-pins-popover'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.classList.add('hidden');
        });
      });
      document.addEventListener('mousemove', (e) => {
        const card = e.target && e.target.closest ? e.target.closest('.bento-spotlight') : null;
        if (!card) return;
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${Math.round(e.clientX - r.left)}px`);
        card.style.setProperty('--my', `${Math.round(e.clientY - r.top)}px`);
      }, { passive: true });
    }

