    /* ---------- DRAGGABLE LIQUID GLASS NAV + RICH COMPOSER + REAL DOCK STATUS ---------- */
    function initDraggableLiquidNav() {
      const nav = document.getElementById('top-nav');
      const handle = document.getElementById('nav-drag-handle');
      if (!nav || !handle) return;

      const applyPos = (pos) => {
        if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number') return;
        nav.style.position = 'fixed';
        nav.style.zIndex = '55';
        nav.style.left = `${Math.max(8, Math.min(window.innerWidth - nav.offsetWidth - 8, pos.x))}px`;
        nav.style.top = `${Math.max(6, Math.min(window.innerHeight - nav.offsetHeight - 6, pos.y))}px`;
      };

      try {
        const saved = JSON.parse(localStorage.getItem('dipre_nav_pos') || 'null');
        if (saved) applyPos(saved);
      } catch (e) { }

      let dragging = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;
      handle.addEventListener('pointerdown', (e) => {
        dragging = true;
        const rect = nav.getBoundingClientRect();
        origLeft = rect.left;
        origTop = rect.top;
        startX = e.clientX;
        startY = e.clientY;
        nav.style.position = 'fixed';
        nav.style.zIndex = '55';
        nav.style.left = `${origLeft}px`;
        nav.style.top = `${origTop}px`;
        handle.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      handle.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const nx = Math.max(8, Math.min(window.innerWidth - nav.offsetWidth - 8, origLeft + (e.clientX - startX)));
        const ny = Math.max(6, Math.min(window.innerHeight - nav.offsetHeight - 6, origTop + (e.clientY - startY)));
        nav.style.left = `${nx}px`;
        nav.style.top = `${ny}px`;
      });
      handle.addEventListener('pointerup', (e) => {
        if (!dragging) return;
        dragging = false;
        try { handle.releasePointerCapture(e.pointerId); } catch (err) { }
        const r = nav.getBoundingClientRect();
        localStorage.setItem('dipre_nav_pos', JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) }));
      });
      handle.addEventListener('dblclick', () => {
        nav.style.position = '';
        nav.style.left = '';
        nav.style.top = '';
        nav.style.zIndex = '';
        localStorage.removeItem('dipre_nav_pos');
        positionNavLiquidPill(state.workspace);
        showToast('Đã đặt lại vị trí thanh điều hướng.');
      });
    }

    function positionNavLiquidPill(ws) {
      const nav = document.getElementById('top-nav');
      const pill = document.getElementById('nav-liquid-pill');
      if (!nav || !pill) return;
      const btn = nav.querySelector(`.ws-tab[data-ws="${ws || state.workspace}"]`);
      if (!btn) return;
      const x = btn.offsetLeft - nav.scrollLeft;
      pill.style.width = `${btn.offsetWidth}px`;
      pill.style.transform = `translateX(${x}px)`;
      pill.style.opacity = '1';
      document.querySelectorAll('.ws-tab').forEach(b => { b.style.color = ''; });
    }

    function initLiquidNavScrub() {
      const nav = document.getElementById('top-nav');
      const pill = document.getElementById('nav-liquid-pill');
      if (!nav || !pill) return;
      let scrubbing = false;
      let startClientX = 0;

      nav.addEventListener('pointerdown', (e) => {
        const tabBtn = e.target.closest('.ws-tab');
        if (!tabBtn) return;
        scrubbing = true;
        startClientX = e.clientX;
        pill.classList.add('scrubbing');
      });

      window.addEventListener('pointermove', (e) => {
        if (!scrubbing) return;
        if (Math.abs(e.clientX - startClientX) < 6) return;
        const navRect = nav.getBoundingClientRect();
        const tabs = Array.from(nav.querySelectorAll('.ws-tab'));
        for (const t of tabs) {
          const r = t.getBoundingClientRect();
          if (e.clientX >= r.left && e.clientX <= r.right) {
            pill.style.width = `${t.offsetWidth}px`;
            pill.style.transform = `translateX(${t.offsetLeft - nav.scrollLeft}px) scaleX(1.04)`;
            if (t.dataset.ws && t.dataset.ws !== state.workspace) {
              setWorkspace(t.dataset.ws);
            }
            break;
          }
        }
      });

      window.addEventListener('pointerup', () => {
        if (!scrubbing) return;
        scrubbing = false;
        pill.classList.remove('scrubbing');
        positionNavLiquidPill(state.workspace);
      });
      window.addEventListener('resize', () => positionNavLiquidPill(state.workspace));
    }

    function toggleInboxPlusMenu(e) {
      if (e) e.stopPropagation();
      const m = document.getElementById('inbox-plus-menu');
      if (m) m.classList.toggle('hidden');
    }

    function toggleInboxMobileSidebar(open = null) {
      const shell = document.getElementById('inbox-shell');
      if (!shell) return;
      const isOpen = open === null
        ? !shell.classList.contains('mobile-sidebar-open')
        : Boolean(open);
      shell.classList.toggle('mobile-sidebar-open', isOpen);
      const backdrop = document.getElementById('inbox-mobile-sidebar-backdrop');
      if (backdrop) backdrop.classList.toggle('hidden', !isOpen);
      const button = document.getElementById('inbox-mobile-sidebar-btn');
      if (button) button.setAttribute('aria-expanded', String(isOpen));
    }

    /* ---------- VOICE STAGE (PARTICIPANTS, LIVE MIC METER, PUSH-TO-TALK) ---------- */
    let voiceStageStream = null;
    let voiceStageRaf = null;
    let voiceRecorder = null;
    let voiceRecChunks = [];

    function setDiscordCenterViewMode(mode = 'chat') {
      const stage = document.getElementById('inbox-voice-stage');
      const detail = document.getElementById('inbox-detail');
      const spec = document.getElementById('inbox-special-view');
      const comp = document.getElementById('inbox-composer-area');
      const topbar = document.getElementById('inbox-chat-topbar');
      const topActions = document.getElementById('inbox-topbar-channel-actions');
      const membersPanel = document.getElementById('inbox-members-panel');

      if (stage) stage.classList.toggle('hidden', mode !== 'voice');
      if (spec) spec.classList.toggle('hidden', mode !== 'special');
      if (detail) detail.classList.toggle('hidden', mode !== 'chat');
      if (comp) comp.classList.toggle('hidden', mode !== 'chat');
      if (topbar) topbar.classList.toggle('hidden', mode === 'voice');
      if (topActions) topActions.classList.toggle('hidden', mode !== 'chat');
      if (membersPanel) membersPanel.classList.toggle('lg:flex', mode === 'chat');
      const searchOuter = document.getElementById('inbox-search-wrap')?.parentElement;
      if (searchOuter) searchOuter.classList.toggle('hidden', mode !== 'chat');
    }

    function toggleVoiceStageView(show = null) {
      const stage = document.getElementById('inbox-voice-stage');
      const detail = document.getElementById('inbox-detail');
      const backBtn = document.getElementById('voice-stage-back-btn');
      if (!stage || !detail) return;
      const shouldShow = show === null ? stage.classList.contains('hidden') : Boolean(show);
      setDiscordCenterViewMode(shouldShow ? 'voice' : (state.activeSpecialView ? 'special' : 'chat'));
      if (backBtn) {
        backBtn.classList.toggle('hidden', !state.activeVoiceChannelId);
        backBtn.textContent = shouldShow ? 'Mở Chat' : 'Xem Phòng Thoại';
      }
      refreshIcons();
    }

    let voiceCamStream = null;
    let voiceScreenStream = null;
    let voiceChromeTimer = null;
    let cachedSoundboardData = null;
    let cachedActivitiesList = [];

    function _hasOpenVoicePopover() {
      return ['dc-soundboard-popover', 'dc-activities-popover', 'dc-voice-more-popover'].some(id => {
        const el = document.getElementById(id);
        return el && !el.classList.contains('hidden');
      });
    }

    function showVoiceStageChrome(scheduleHide = true) {
      const top = document.getElementById('voice-stage-topbar');
      const bot = document.getElementById('voice-stage-bottombar');
      if (top) top.classList.remove('voice-chrome-hidden');
      if (bot) bot.classList.remove('voice-chrome-hidden');
      if (scheduleHide) scheduleVoiceStageChromeHide(2200);
    }

    function scheduleVoiceStageChromeHide(delay = 2200) {
      clearTimeout(voiceChromeTimer);
      voiceChromeTimer = setTimeout(() => {
        if (_hasOpenVoicePopover()) return;
        const st = document.getElementById('inbox-voice-stage');
        if (!st || st.classList.contains('hidden')) return;
        document.getElementById('voice-stage-topbar')?.classList.add('voice-chrome-hidden');
        document.getElementById('voice-stage-bottombar')?.classList.add('voice-chrome-hidden');
      }, delay);
    }

    function toggleVoiceStagePref(key) {
      state[key] = !state[key];
      const map = {
        voiceGridMode: 'vp-check-grid',
        voiceShowNoVideo: 'vp-check-novid',
        voiceShowMsgPreview: 'vp-check-preview'
      };
      const el = document.getElementById(map[key]);
      if (el) {
        el.classList.toggle('bg-[#5865F2]', Boolean(state[key]));
        el.classList.toggle('bg-white/10', !state[key]);
        el.textContent = state[key] ? '✓' : '';
      }
      if (state.activeVoiceChannelId && (key === 'voiceGridMode' || key === 'voiceShowNoVideo')) {
        refreshVoiceStageMembers(state.activeGuildId || '', state.activeVoiceChannelId);
      }
    }

    async function loadVoiceChannelMessages(channelId) {
      const cid = String(channelId || '');
      if (!cid) return;
      state.voiceChatChannelId = cid;
      state.voiceChatMessages = [];
      renderVoiceSplitChatMsgs();
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/channel_messages/${encodeURIComponent(cid)}?account_id=${encodeURIComponent(accIdParam)}`);
        const data = await res.json();
        if (String(state.activeVoiceChannelId || '') !== cid) return;
        if (data && data.success && Array.isArray(data.messages)) {
          const ephs = (Array.isArray(data.ephemeral_messages) ? data.ephemeral_messages : [])
            .filter(e => !e.channel_id || String(e.channel_id) === cid);
          const seen = new Set(data.messages.map(m => String(m.id)));
          const merged = [...data.messages, ...ephs.filter(e => !seen.has(String(e.id)))];
          merged.forEach(_cacheMessageMentions);
          state.voiceChatMessages = merged.slice(-80);
          renderVoiceSplitChatMsgs();
        }
      } catch (e) { }
    }

    function toggleVoiceSplitChat() {
      const pane = document.getElementById('voice-split-chat-pane');
      if (!pane) return;
      const hidden = pane.classList.toggle('hidden');
      const ttl = document.getElementById('voice-split-chat-title');
      if (ttl) ttl.textContent = state.activeVoiceChannelName || 'Chat Kênh Thoại';
      if (!hidden) {
        renderVoiceSplitChatMsgs();
        if (state.activeVoiceChannelId && String(state.voiceChatChannelId || '') !== String(state.activeVoiceChannelId)) {
          loadVoiceChannelMessages(state.activeVoiceChannelId);
        }
      }
      refreshIcons();
    }

    function renderVoiceSplitChatMsgs() {
      const box = document.getElementById('voice-split-chat-msgs');
      if (!box) return;
      const chName = state.activeVoiceChannelName || 'kênh thoại';
      const ttl = document.getElementById('voice-split-chat-title');
      if (ttl) ttl.textContent = chName;
      const vInp = document.getElementById('voice-split-chat-input');
      if (vInp) vInp.placeholder = `Nhắn ${chName}`;
      const msgs = (String(state.voiceChatChannelId || '') === String(state.activeVoiceChannelId || ''))
        ? (state.voiceChatMessages || [])
        : [];
      if (!msgs.length) {
        box.innerHTML = `
          <div class="h-full flex flex-col justify-end py-4 px-2 space-y-2.5">
            <div class="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center text-[#DBDEE1]">
              <i data-lucide="message-circle" class="w-6 h-6"></i>
            </div>
            <div class="text-[19px] font-bold text-white leading-tight">Chào mừng bạn đến với ${escapeHtmlAi(chName)}!</div>
            <div class="text-[12.5px] text-[#949BA4]">Đây là sự khởi đầu của kênh ${escapeHtmlAi(chName)}.</div>
            <div>
              <button type="button" onclick="openVoiceInviteModal()" class="px-3 h-8 rounded-[6px] bg-white/10 hover:bg-white/15 text-[12px] font-medium text-white inline-flex items-center gap-1.5">
                <i data-lucide="user-plus" class="w-3.5 h-3.5"></i><span>Mời vào Kênh thoại</span>
              </button>
            </div>
          </div>`;
        refreshIcons();
        return;
      }
      box.innerHTML = msgs.slice(-50).map(m => {
        _cacheMessageMentions(m);
        const invHtml = renderInviteCardsPlaceholder(m.content || '');
        const attsHtml = (m.attachments || []).map(a => {
          const isImg = (a.content_type || '').startsWith('image/') || /\.(png|jpe?g|gif|webp)(\?|$)/i.test(a.url || '');
          const isVid = (a.content_type || '').startsWith('video/') || /\.(mp4|webm|mov)(\?|$)/i.test(a.url || '');
          if (isImg) {
            return `<button type="button" data-lb-url="${escapeHtmlAi(a.url)}" data-lb-author="${escapeHtmlAi(m.author_name)}" data-lb-avatar="${escapeHtmlAi(m.author_avatar || '')}" data-lb-time="${escapeHtmlAi(formatDiscordTimestamp(m.timestamp || ''))}" onclick="openImageLightbox(this.dataset.lbUrl, this.dataset.lbAuthor, this.dataset.lbAvatar, this.dataset.lbTime)" class="block mt-1.5 text-left"><img src="${a.proxy_url || a.url}" class="max-h-52 max-w-full rounded-xl border border-white/10 object-cover hover:brightness-110 transition-all cursor-zoom-in" loading="lazy" /></button>`;
          }
          if (isVid) {
            return `<video src="${a.url}" controls class="mt-1.5 max-h-48 rounded-xl border border-white/10 w-full"></video>`;
          }
          return `<a href="${a.url}" target="_blank" rel="noopener" class="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-black/40 border border-white/10 text-[11px] text-sky-400 hover:underline"><i data-lucide="file" class="w-3 h-3"></i><span>${escapeHtmlAi(a.filename || 'file')}</span></a>`;
        }).join('');
        const embHtml = (typeof _buildRichEmbedHtml === 'function')
          ? (m.embeds || []).map(e => _buildRichEmbedHtml(e, m)).join('')
          : '';
        return `
          <div class="flex items-start gap-2.5 ${m.pending ? 'opacity-65' : ''}">
            <img src="${m.author_avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5" />
            <div class="min-w-0 flex-1">
              <div class="text-[12.5px] font-semibold text-white">${escapeHtmlAi(m.author_name)} <span class="text-[10px] text-[#949BA4] font-normal ml-1">${escapeHtmlAi(formatDiscordTimestamp(m.timestamp || ''))}</span></div>
              ${m.content ? `<div class="text-[13px] text-[#DBDEE1] break-words">${formatDiscordMarkdown(m.content || '', false, m.mentions_map || null)}</div>` : ''}
              ${attsHtml}
              ${embHtml}
              ${invHtml}
            </div>
          </div>`;
      }).join('');
      hydrateInviteCards(box);
      box.scrollTop = box.scrollHeight;
    }

    async function sendVoiceSplitChatMsg(captchaKey = '', captchaRqtoken = '', retryText = '') {
      const inp = document.getElementById('voice-split-chat-input');
      const txt = retryText || (inp ? inp.value.trim() : '');
      const vCid = String(state.activeVoiceChannelId || '');
      if (!txt || !vCid) return;
      if (inp && !retryText) inp.value = '';
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const myProf = state.myDiscordProfile || {};
      const tmpId = `tmp_v_${Date.now()}`;
      if (!retryText) {
        const optMsg = {
          id: tmpId,
          channel_id: vCid,
          pending: true,
          content: txt,
          author_name: myProf.global_name || myProf.username || mainAcc?.name || SERVER_CONTEXT.discordUsername || 'Bạn',
          author_id: myProf.id || mainAcc?.discord_id || SERVER_CONTEXT.discordId || '',
          author_avatar: myProf.avatar_url || myProf.avatar || mainAcc?.avatar || SERVER_CONTEXT.discordAvatar || '',
          timestamp: new Date().toISOString(),
          mentions_map: {}
        };
        state.voiceChatMessages = [...(state.voiceChatMessages || []), optMsg].slice(-80);
        renderVoiceSplitChatMsgs();
      }
      try {
        const res = await fetch('/api/discord/send_message', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel_id: vCid,
            content: txt,
            account_id: accIdParam,
            captcha_key: captchaKey,
            captcha_rqtoken: captchaRqtoken
          })
        });
        const data = await res.json();
        if (data && data.success && data.data) {
          closeDiscordCaptchaModal();
          state.voiceChatMessages = [
            ...(state.voiceChatMessages || []).filter(x => String(x.id) !== tmpId && String(x.id) !== String(data.data.id)),
            { ...data.data, channel_id: vCid }
          ].slice(-80);
          renderVoiceSplitChatMsgs();
        } else if (data && data.captcha_required) {
          state.voiceChatMessages = (state.voiceChatMessages || []).filter(x => String(x.id) !== tmpId);
          renderVoiceSplitChatMsgs();
          openDiscordCaptchaModal(data, (tok, rq) => sendVoiceSplitChatMsg(tok, rq, txt));
        } else {
          state.voiceChatMessages = (state.voiceChatMessages || []).filter(x => String(x.id) !== tmpId);
          renderVoiceSplitChatMsgs();
          showToast((data && data.message) || 'Không gửi được tin nhắn kênh thoại');
        }
      } catch (e) {
        state.voiceChatMessages = (state.voiceChatMessages || []).filter(x => String(x.id) !== tmpId);
        renderVoiceSplitChatMsgs();
      }
    }

    async function toggleVoiceCamera() {
      const selfTile = document.querySelector('#voice-stage-members [data-voice-self="1"]');
      if (voiceCamStream) {
        voiceCamStream.getTracks().forEach(t => t.stop());
        voiceCamStream = null;
        if (selfTile) { const v = selfTile.querySelector('video.cam-vid'); if (v) v.remove(); }
        showToast('Đã tắt Camera');
        return;
      }
      try {
        voiceCamStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        if (selfTile) {
          const vid = document.createElement('video');
          vid.srcObject = voiceCamStream;
          vid.autoplay = true; vid.muted = true; vid.playsInline = true;
          vid.className = 'cam-vid absolute inset-0 w-full h-full object-cover z-0';
          selfTile.insertBefore(vid, selfTile.firstChild);
        }
        showToast('Đã bật Camera trong Voice Stage');
      } catch (e) {
        showToast('Trình duyệt không tìm thấy Camera hoặc chưa cấp quyền.');
      }
    }

    let _watchStreamPc = null;
    let _watchRelayId = '';
    let _watchStreamKey = '';
    let _goLivePc = null;
    let _goLiveRelayId = '';
    let _goLiveStreamKey = '';

    async function watchDiscordStream(targetUid, targetName) {
      const theater = document.getElementById('voice-stream-theater');
      const vid = document.getElementById('vs-stream-video');
      const hostLbl = document.getElementById('vs-stream-host-label');
      const loading = document.getElementById('vs-stream-loading');
      if (!theater || !vid) return;

      await stopWatchingDiscordStream(false);
      theater.classList.remove('hidden');
      if (hostLbl) hostLbl.textContent = targetName || 'Stream';
      if (loading) loading.classList.remove('hidden');

      const mainAcc = getMainAccount() || {};
      const accParam = mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id || 'main');
      try {
        const res = await fetch('/api/voice/stream/watch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            guild_id: state.activeGuildId || '',
            channel_id: state.activeVoiceChannelId || '',
            target_user_id: String(targetUid),
            account_id: accParam,
          }),
        });
        const data = await res.json();
        if (!data || !data.success || !data.offer) {
          throw new Error((data && data.message) || 'Không thể kết nối luồng Stream');
        }
        _watchRelayId = data.relay_id;
        _watchStreamKey = data.stream_key;

        const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        _watchStreamPc = pc;
        const remoteStream = new MediaStream();
        vid.srcObject = remoteStream;
        const volEl = document.getElementById('vs-stream-volume');
        if (volEl) vid.volume = Number(volEl.value || 80) / 100;

        pc.ontrack = (ev) => {
          remoteStream.addTrack(ev.track);
          if (loading) loading.classList.add('hidden');
          vid.play().catch(() => {});
        };

        await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        await fetch('/api/voice/stream/answer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            relay_id: _watchRelayId,
            sdp: pc.localDescription.sdp,
            type: pc.localDescription.type,
          }),
        });
        showToast(`Đang xem luồng trực tiếp của ${targetName}`);
      } catch (err) {
        if (loading) loading.classList.add('hidden');
        theater.classList.add('hidden');
        showToast(err.message || 'Không xem được stream');
      }
      refreshIcons();
    }

    async function stopWatchingDiscordStream(notify = true) {
      const theater = document.getElementById('voice-stream-theater');
      const vid = document.getElementById('vs-stream-video');
      if (vid) { vid.pause(); vid.srcObject = null; }
      if (theater) theater.classList.add('hidden');
      if (_watchStreamPc) {
        try { _watchStreamPc.close(); } catch (e) { }
        _watchStreamPc = null;
      }
      if (_watchRelayId || _watchStreamKey) {
        const rid = _watchRelayId;
        const sk = _watchStreamKey;
        _watchRelayId = '';
        _watchStreamKey = '';
        fetch('/api/voice/stream/stop', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ relay_id: rid, stream_key: sk }),
        }).catch(() => {});
      }
      if (notify) showToast('Đã dừng xem luồng trực tiếp');
    }

    async function toggleVoiceScreenShare() {
      const stage = document.getElementById('voice-stage-members');
      const sBtn = document.getElementById('vs-screen-btn');
      if (voiceScreenStream) {
        voiceScreenStream.getTracks().forEach(t => t.stop());
        voiceScreenStream = null;
        if (_goLivePc) { try { _goLivePc.close(); } catch (e) { } _goLivePc = null; }
        if (_goLiveRelayId || _goLiveStreamKey) {
          fetch('/api/voice/stream/stop', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ relay_id: _goLiveRelayId, stream_key: _goLiveStreamKey }),
          }).catch(() => {});
          _goLiveRelayId = '';
          _goLiveStreamKey = '';
        }
        const tile = document.getElementById('voice-screen-tile');
        if (tile) tile.remove();
        if (sBtn) sBtn.classList.remove('bg-[#23A55A]', 'text-white');
        showToast('Đã dừng Chia sẻ màn hình');
        return;
      }
      try {
        voiceScreenStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true });
        if (sBtn) sBtn.classList.add('bg-[#23A55A]', 'text-white');
        if (stage) {
          const tile = document.createElement('div');
          tile.id = 'voice-screen-tile';
          tile.className = 'relative aspect-video w-full rounded-[12px] overflow-hidden bg-black border-2 border-[#23A55A]/80 shadow-2xl md:col-span-2 max-h-[380px]';
          const badge = document.createElement('div');
          badge.className = 'absolute top-3 left-3 z-10 flex items-center gap-2';
          badge.innerHTML = `<span class="px-2 py-0.5 rounded bg-[#DA373C] text-white text-[10px] font-bold tracking-wider">TRỰC TIẾP</span><button type="button" onclick="toggleVoiceScreenShare()" class="px-2 py-0.5 rounded bg-black/75 hover:bg-[#DA373C] text-white text-[11px]">Dừng chia sẻ</button>`;
          const v = document.createElement('video');
          v.srcObject = voiceScreenStream; v.autoplay = true; v.muted = true; v.playsInline = true;
          v.className = 'w-full h-full object-contain';
          tile.appendChild(badge);
          tile.appendChild(v);
          stage.prepend(tile);
        }
        // Kết nối Go Live WebRTC lên Discord
        if (state.activeVoiceChannelId) {
          try {
            const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
            _goLivePc = pc;
            voiceScreenStream.getTracks().forEach(tr => pc.addTrack(tr, voiceScreenStream));
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            const mainAcc = getMainAccount() || {};
            const accParam = mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id || 'main');
            const res = await fetch('/api/voice/stream/golive', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                guild_id: state.activeGuildId || '',
                channel_id: state.activeVoiceChannelId || '',
                sdp: pc.localDescription.sdp,
                account_id: accParam,
              }),
            });
            const d = await res.json();
            if (d && d.success && d.answer) {
              _goLiveRelayId = d.relay_id || '';
              _goLiveStreamKey = d.stream_key || '';
              await pc.setRemoteDescription(new RTCSessionDescription(d.answer));
              showToast('Đang phát Go Live lên phòng Voice Discord!');
            }
          } catch (ge) { }
        }
        voiceScreenStream.getVideoTracks()[0].onended = () => {
          if (voiceScreenStream) toggleVoiceScreenShare();
        };
      } catch (e) {
        showToast('Đã huỷ Chia sẻ màn hình.');
      }
    }

    function _getRecentSoundIds() {
      try { return JSON.parse(localStorage.getItem('dipre_recent_sounds') || '[]'); } catch (e) { return []; }
    }
    function _recordRecentSound(s) {
      try {
        const list = _getRecentSoundIds().filter(x => String(x.sound_id) !== String(s.sound_id));
        list.unshift({ sound_id: s.sound_id, name: s.name, emoji_name: s.emoji_name || '🔊', guild_id: s.guild_id || '', audio_url: s.audio_url || '' });
        localStorage.setItem('dipre_recent_sounds', JSON.stringify(list.slice(0, 6)));
      } catch (e) { }
    }

    async function toggleVoiceSoundboardPopover(e) {
      if (e) e.stopPropagation();
      const sb = document.getElementById('dc-soundboard-popover');
      const ac = document.getElementById('dc-activities-popover');
      const mr = document.getElementById('dc-voice-more-popover');
      if (ac) ac.classList.add('hidden');
      if (mr) mr.classList.add('hidden');
      if (!sb) return;
      const hidden = sb.classList.toggle('hidden');
      if (!hidden) {
        showVoiceStageChrome(false);
        await loadVoiceSoundboardList();
        renderVoiceSoundboardGrid(document.getElementById('dc-sb-search')?.value || '');
      }
      refreshIcons();
    }

    async function loadVoiceSoundboardList() {
      const mainAcc = getMainAccount();
      const accParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const gid = state.activeGuildId || '';
      try {
        const res = await fetch(`/api/discord/soundboard?guild_id=${encodeURIComponent(gid)}&account_id=${encodeURIComponent(accParam)}`);
        const d = await res.json();
        if (d && d.success) {
          if (typeof d.has_nitro === 'boolean') state.hasNitro = d.has_nitro;
          cachedSoundboardData = {
            default_sounds: d.default_sounds || [],
            guild_sounds: d.guild_sounds || [],
            other_guild_sounds: d.other_guild_sounds || []
          };
        }
      } catch (e) { }
      if (!cachedSoundboardData) {
        cachedSoundboardData = {
          default_sounds: [
            { sound_id: '1', name: 'quack', emoji_name: '🦆', guild_id: '', audio_url: 'https://cdn.discordapp.com/soundboard-sounds/1' },
            { sound_id: '2', name: 'airhorn', emoji_name: '📣', guild_id: '', audio_url: 'https://cdn.discordapp.com/soundboard-sounds/2' },
            { sound_id: '3', name: 'cricket', emoji_name: '🦗', guild_id: '', audio_url: 'https://cdn.discordapp.com/soundboard-sounds/3' },
            { sound_id: '4', name: 'golf clap', emoji_name: '👏', guild_id: '', audio_url: 'https://cdn.discordapp.com/soundboard-sounds/4' },
            { sound_id: '5', name: 'sad horn', emoji_name: '🎺', guild_id: '', audio_url: 'https://cdn.discordapp.com/soundboard-sounds/5' },
            { sound_id: '6', name: 'ba dum tss', emoji_name: '🥁', guild_id: '', audio_url: 'https://cdn.discordapp.com/soundboard-sounds/6' }
          ],
          guild_sounds: [],
          other_guild_sounds: []
        };
      }
    }

    function filterSoundboardItems(q) { renderVoiceSoundboardGrid(q); }

    function _renderSoundBtn(s, locked = false) {
      const emHtml = s.emoji_id
        ? `<img src="https://cdn.discordapp.com/emojis/${escapeHtmlAi(s.emoji_id)}.png?size=32" class="w-4 h-4 object-contain shrink-0" />`
        : `<span class="shrink-0">${escapeHtmlAi(s.emoji_name || '🔊')}</span>`;
      const onClick = locked
        ? `promptNitroRequired('soundboard')`
        : `triggerVoiceSoundboard({sound_id:this.dataset.sid, name:this.dataset.sname, guild_id:this.dataset.sgid, emoji_name:this.dataset.semoji, emoji_id:this.dataset.semojiId, audio_url:this.dataset.saudio})`;
      return `
        <button type="button" data-sid="${escapeHtmlAi(s.sound_id)}" data-sname="${escapeHtmlAi(s.name)}" data-sgid="${escapeHtmlAi(s.guild_id || '')}"
          data-semoji="${escapeHtmlAi(s.emoji_name || '🔊')}" data-semoji-id="${escapeHtmlAi(s.emoji_id || '')}" data-saudio="${escapeHtmlAi(s.audio_url || '')}"
          onclick="${onClick}"
          class="relative px-2.5 h-9 rounded-[6px] ${locked ? 'bg-black/30 opacity-65 hover:opacity-90' : 'bg-[#1E1F22] hover:bg-[#5865F2]/35'} border border-white/[0.06] text-[12px] text-[#DBDEE1] hover:text-white flex items-center gap-1.5 transition-colors truncate">
          ${emHtml}<span class="truncate font-medium">${escapeHtmlAi(s.name)}</span>
          ${locked ? `<span class="absolute inset-0 flex items-center justify-center bg-black/35 rounded-[6px]"><i data-lucide="lock" class="w-3.5 h-3.5 text-white drop-shadow"></i></span>` : ''}
        </button>`;
    }

    function renderVoiceSoundboardGrid(q) {
      const grid = document.getElementById('dc-soundboard-grid');
      if (!grid) return;
      const needle = (q || '').trim().toLowerCase();
      const sbData = cachedSoundboardData || { default_sounds: [], guild_sounds: [], other_guild_sounds: [] };
      const hasNitro = isUserNitro();
      const recent = _getRecentSoundIds().filter(s => !needle || s.name.toLowerCase().includes(needle));
      const gList = (sbData.guild_sounds || []).filter(s => !needle || s.name.toLowerCase().includes(needle));
      const dList = (sbData.default_sounds || []).filter(s => !needle || s.name.toLowerCase().includes(needle));
      const oGroups = (sbData.other_guild_sounds || []).map(og => ({
        ...og,
        sounds: (og.sounds || []).filter(s => !needle || s.name.toLowerCase().includes(needle))
      })).filter(og => og.sounds.length > 0);
      const curGuild = (state.guilds || []).find(g => String(g.id) === String(state.activeGuildId || ''));
      const lockedOtherHtml = oGroups.length ? `
        <div class="relative rounded-xl ${hasNitro ? '' : 'bg-gradient-to-b from-[#49328F]/85 via-[#383F96]/85 to-[#253B8B]/85 p-2.5 border border-[#5865F2]/30'} space-y-2.5">
          ${!hasNitro ? `<div class="flex justify-center -mt-5 mb-1"><span class="w-7 h-7 rounded-full bg-[#1E1F22] border border-white/15 flex items-center justify-center text-white shadow"><i data-lucide="lock" class="w-3.5 h-3.5"></i></span></div>` : ''}
          ${oGroups.map(og => `
            <div class="space-y-1.5">
              <div class="text-[11px] font-bold text-white flex items-center gap-1.5">
                ${og.guild_icon ? `<img src="${escapeHtmlAi(og.guild_icon)}" class="w-4 h-4 rounded-full object-cover" />` : ''}
                <span class="truncate">${escapeHtmlAi(og.guild_name)}</span>
              </div>
              <div class="grid grid-cols-3 gap-1.5">${og.sounds.map(s => _renderSoundBtn(s, !hasNitro)).join('')}</div>
            </div>`).join('')}
          ${!hasNitro ? `
            <div class="sticky bottom-0 mt-2 px-3 py-2 rounded-lg bg-[#111214]/90 border border-white/10 flex items-center justify-between gap-2 backdrop-blur-md">
              <span class="text-[12px] font-medium text-white">Khuấy động âm thanh cùng <span class="text-[#99AAFF] font-semibold">Nitro</span></span>
              <button type="button" onclick="document.getElementById('dc-soundboard-popover').classList.add('hidden'); openDiscordSpecialView('nitro')" class="px-3 h-7 rounded-md bg-white text-[#1E1F22] hover:bg-zinc-100 text-[12px] font-bold shrink-0">Nhận Nitro</button>
            </div>` : ''}
        </div>` : (!hasNitro ? `
          <div class="px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#49328F]/80 to-[#253B8B]/80 border border-[#5865F2]/30 flex items-center justify-between gap-2">
            <span class="text-[12px] font-medium text-white">Khuấy động âm thanh cùng <span class="text-[#C9CDFB] font-bold">Nitro</span></span>
            <button type="button" onclick="document.getElementById('dc-soundboard-popover').classList.add('hidden'); openDiscordSpecialView('nitro')" class="px-3 h-7 rounded-md bg-white text-[#1E1F22] hover:bg-zinc-100 text-[12px] font-bold shrink-0">Nhận Nitro</button>
          </div>` : '');

      grid.innerHTML = `
        ${recent.length ? `
          <div id="sb-sec-recent" class="space-y-1.5">
            <div class="text-[11px] font-semibold text-[#949BA4] flex items-center gap-1"><i data-lucide="clock" class="w-3 h-3"></i><span>Thường được sử dụng</span></div>
            <div class="grid grid-cols-3 gap-1.5">${recent.map(s => _renderSoundBtn(s, false)).join('')}</div>
          </div>` : ''}
        <div id="sb-sec-guild" class="space-y-1.5">
          <div class="text-[11px] font-semibold text-[#949BA4]">${escapeHtmlAi((curGuild && curGuild.name) || 'Máy chủ hiện tại')}</div>
          ${gList.length ? `<div class="grid grid-cols-3 gap-1.5">${gList.map(s => _renderSoundBtn(s, false)).join('')}</div>` : `<div class="text-[11.5px] text-zinc-500 py-1.5 px-2 rounded bg-[#1E1F22]/50">Máy chủ này chưa thêm biểu cảm tiếng tuỳ chỉnh.</div>`}
        </div>
        <div id="sb-sec-discord" class="space-y-1.5">
          <div class="text-[11px] font-semibold text-[#949BA4]">Âm thanh Discord</div>
          <div class="grid grid-cols-3 gap-1.5">${dList.map(s => _renderSoundBtn(s, false)).join('')}</div>
        </div>
        ${lockedOtherHtml}`;
      refreshIcons();
    }

    async function triggerVoiceSoundboard(soundObj) {
      const s = soundObj || {};
      _recordRecentSound(s);
      if (!state.soundboardMuted && s.audio_url) {
        try {
          const aud = new Audio(s.audio_url);
          aud.volume = 0.65;
          aud.play().catch(() => { });
        } catch (e) { }
      }
      if (state.activeVoiceChannelId) {
        const mainAcc = getMainAccount();
        const accParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
        try {
          const res = await fetch('/api/discord/send_soundboard', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              channel_id: String(state.activeVoiceChannelId),
              sound_id: String(s.sound_id),
              source_guild_id: s.guild_id || '',
              emoji_id: s.emoji_id || '',
              emoji_name: s.emoji_name || '',
              account_id: accParam
            })
          });
          const d = await res.json();
          if (d && !d.success && d.message) showToast(d.message);
          else showToast(`Đã phát âm thanh: ${s.name}`);
        } catch (e) { }
      }
    }

    async function toggleVoiceActivitiesPopover(e) {
      if (e) e.stopPropagation();
      const ac = document.getElementById('dc-activities-popover');
      const sb = document.getElementById('dc-soundboard-popover');
      const mr = document.getElementById('dc-voice-more-popover');
      if (sb) sb.classList.add('hidden');
      if (mr) mr.classList.add('hidden');
      if (!ac) return;
      const hidden = ac.classList.toggle('hidden');
      if (!hidden) {
        showVoiceStageChrome(false);
        await loadVoiceActivitiesShelf();
        renderVoiceActivitiesGrid('');
      }
      refreshIcons();
    }

    async function loadVoiceActivitiesShelf() {
      const mainAcc = getMainAccount();
      const accParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/activities?guild_id=${encodeURIComponent(state.activeGuildId || '')}&account_id=${encodeURIComponent(accParam)}`);
        const d = await res.json();
        if (d && d.success && Array.isArray(d.activities)) cachedActivitiesList = d.activities;
      } catch (e) { }
    }

    function filterActivitiesGrid(q) { renderVoiceActivitiesGrid(q); }

    function renderVoiceActivitiesGrid(q) {
      const grid = document.getElementById('dc-activities-grid');
      if (!grid) return;
      const needle = (q || '').trim().toLowerCase();
      const list = (cachedActivitiesList || []).filter(a => !needle || (a.name || '').toLowerCase().includes(needle));
      if (!list.length) {
        grid.innerHTML = `<div class="col-span-2 py-8 text-center text-[12px] text-[#949BA4]">Không tìm thấy hoạt động Discord phù hợp.</div>`;
        return;
      }
      grid.innerHTML = list.map(a => `
        <button type="button" data-aid="${escapeHtmlAi(a.id)}" data-aname="${escapeHtmlAi(a.name)}"
          onclick="launchVoiceActivity(this.dataset.aid, this.dataset.aname)"
          class="p-2.5 rounded-xl bg-[#2B2D31] hover:bg-[#383A40] border border-white/10 hover:border-[#5865F2] text-left flex items-center gap-2.5 transition-all">
          ${a.icon_url ? `<img src="${escapeHtmlAi(a.icon_url)}" class="w-11 h-11 rounded-xl object-cover shrink-0 bg-[#1E1F22]" onerror="this.style.display='none'" />` : `<div class="w-11 h-11 rounded-xl bg-[#5865F2]/25 text-[#C9CDFB] flex items-center justify-center font-bold shrink-0">🎮</div>`}
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="text-[13px] font-bold text-white truncate">${escapeHtmlAi(a.name)}</div>
            <div class="text-[11px] text-[#949BA4] line-clamp-2">${escapeHtmlAi(a.description || '')}</div>
          </div>
        </button>`).join('');
    }

    function closeVoiceActivityCanvas() {
      const box = document.getElementById('voice-activity-canvas');
      if (box) { box.classList.add('hidden'); box.innerHTML = ''; }
    }

    async function launchVoiceActivity(appId, title) {
      document.getElementById('dc-activities-popover')?.classList.add('hidden');
      const canvas = document.getElementById('voice-activity-canvas');
      if (!state.activeVoiceChannelId) return showToast('Vào phòng Voice trước để mở Hoạt động');
      const mainAcc = getMainAccount();
      const accParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch('/api/discord/voice_activity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel_id: String(state.activeVoiceChannelId), application_id: String(appId), account_id: accParam })
        });
        const d = await res.json();
        if (d && d.success && d.invite_url) {
          if (canvas) {
            canvas.classList.remove('hidden');
            canvas.innerHTML = `
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-white text-[13.5px]">🎮 ${escapeHtmlAi(title)} (Discord Activity)</span>
                <button type="button" onclick="closeVoiceActivityCanvas()" class="text-zinc-400 hover:text-white text-[12px]">Đóng</button>
              </div>
              <div class="mt-2.5 flex flex-wrap items-center gap-2">
                <a href="${escapeHtmlAi(d.invite_url)}" target="_blank" rel="noopener" class="px-4 py-2 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] text-white text-[12.5px] font-semibold">Mở Hoạt Động Trên Discord</a>
                <button type="button" onclick="sendVoiceSplitChatMsg('', '', '${escapeHtmlAi(d.invite_url)}')" class="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white text-[12px]">Gửi link vào Kênh thoại</button>
                <span class="text-[11px] text-zinc-400 font-mono truncate">${escapeHtmlAi(d.invite_url)}</span>
              </div>`;
          }
        } else showToast((d && d.message) || 'Không tạo được phòng Hoạt động');
      } catch (e) { showToast('Lỗi tạo Hoạt động Discord'); }
    }

    async function refreshVoiceStageMembers(guildId, channelId) {
      const wrap = document.getElementById('voice-stage-members');
      if (!wrap) return;
      const screenTile = document.getElementById('voice-screen-tile');
      try {
        const mainAcc = getMainAccount() || {};
        const accParam = mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id || 'main');
        const res = await fetch(`/api/voice/members/${encodeURIComponent(guildId || '0')}/${encodeURIComponent(channelId)}?account_id=${encodeURIComponent(accParam)}`);
        const data = await res.json();
        const myProf = state.myDiscordProfile || {};
        const selfAv = myProf.avatar_url || myProf.avatar || mainAcc.avatar || SERVER_CONTEXT.discordAvatar || '';
        const selfDec = myProf.avatar_decoration_url || myProf.decoration || mainAcc.avatar_decoration || '';
        const selfName = myProf.global_name || myProf.username || mainAcc.name || SERVER_CONTEXT.discordUsername || 'Bạn';
        let list = (data && Array.isArray(data.members) && data.members.length)
          ? data.members.map(m => ({ ...m, avatar: m.avatar || (m.self ? selfAv : ''), decoration: m.decoration || (m.self ? selfDec : '') }))
          : [{ id: String(myProf.id || 'self'), self: true, other_device: false, name: selfName, avatar: selfAv, decoration: selfDec, muted: state.voiceMute }];
        if (!state.voiceShowNoVideo) {
          list = list.filter((m, i) => m.self || i === 0);
        }
        const cardsHtml = list.map((m, idx) => {
          const isSpeakingRing = Boolean(!m.muted && (m.speaking || m.self));
          const tileBg = list.length === 1
            ? 'linear-gradient(145deg, #2D3039 0%, #1F2128 100%)'
            : 'linear-gradient(145deg, #262830 0%, #191B20 100%)';
          return `
          <div data-voice-uid="${escapeHtmlAi(m.id)}" ${m.self || idx === 0 ? 'data-voice-self="1"' : ''} data-other-device="${m.other_device ? '1' : '0'}"
            style="background:${tileBg};"
            class="relative aspect-video w-full rounded-[14px] border ${isSpeakingRing ? 'border-[#23A55A] ring-2 ring-[#23A55A]/70 shadow-[0_0_24px_rgba(35,165,90,0.28)]' : 'border-white/15 shadow-xl'} ${m.other_device ? 'opacity-65' : ''} flex flex-col items-center justify-center p-4 overflow-hidden transition-all">
            <div class="relative w-24 h-24 z-10">
              <img src="${m.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="voice-av w-24 h-24 rounded-full object-cover shadow-lg ring-[3px] ${isSpeakingRing ? 'ring-[#23A55A]' : 'ring-white/20'}" />
              ${m.decoration ? `<img src="${m.decoration}" class="absolute inset-0 w-full h-full object-contain pointer-events-none scale-[1.24]" />` : ''}
            </div>
            ${m.other_device ? `<div class="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/70 text-[10.5px] font-medium text-zinc-200 z-10">Đang ở thiết bị khác</div>` : ''}
            ${m.stream ? `
              <div class="absolute top-3 right-3 px-2 py-0.5 rounded bg-[#DA373C] text-white text-[10px] font-bold tracking-wider uppercase z-10 flex items-center gap-1 shadow">
                <span class="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>TRỰC TIẾP
              </div>
              <button type="button" onclick="watchDiscordStream('${escapeHtmlAi(m.id)}', '${escapeHtmlAi(m.name)}')"
                class="mt-3 px-4 h-8 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] text-white text-[12.5px] font-semibold z-10 shadow-lg flex items-center gap-1.5 transition-transform active:scale-95">
                <i data-lucide="tv" class="w-3.5 h-3.5"></i><span>Xem Luồng</span>
              </button>` : ''}
            <div class="absolute bottom-3 left-3 px-2.5 py-1 rounded-[6px] bg-black/75 text-[13px] font-semibold text-white flex items-center gap-1.5 z-10">
              ${m.muted ? '<i data-lucide="mic-off" class="w-3.5 h-3.5 text-[#F23F43] shrink-0"></i>' : ''}
              <span class="truncate">${escapeHtmlAi(m.name)}</span>
            </div>
          </div>`;
        }).join('');
        const soloInviteCard = list.length === 1 ? `
          <div class="relative aspect-video w-full rounded-[12px] bg-gradient-to-br from-[#4C1359] via-[#1B0924] to-[#0B0A10] flex flex-col items-center justify-center p-5 gap-4 shadow-xl overflow-hidden">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90" fill="none" class="w-28 h-20 drop-shadow-2xl">
              <path d="M22 46L38 28L62 34L66 56L40 66L22 46Z" fill="#B642F5"/>
              <path d="M22 46L38 28L52 44L40 66L22 46Z" fill="#E177FF"/>
              <path d="M68 20H98V36C98 48 89 56 83 56C77 56 68 48 68 36V20Z" fill="#9D7CFF"/>
              <rect x="79" y="55" width="8" height="12" fill="#7B5DF0"/>
              <rect x="71" y="66" width="24" height="7" rx="3" fill="#5D41D9"/>
              <polygon points="83,29 86,35 92,36 87,40 89,46 83,43 77,46 79,40 74,36 80,35" fill="#1E1038"/>
              <polygon points="58,52 68,46 74,56 64,66 54,60" fill="#2DD4BF"/>
            </svg>
            <div class="flex flex-wrap items-center justify-center gap-2.5">
              <button type="button" onclick="openVoiceInviteModal()" class="px-3.5 h-9 rounded-[8px] bg-[#2B2D31]/90 hover:bg-[#383A40] text-[13px] font-medium text-white flex items-center gap-2 transition-colors">
                <i data-lucide="user-plus" class="w-4 h-4"></i><span>Mời vào Kênh thoại</span>
              </button>
              <button type="button" onclick="toggleVoiceActivitiesPopover(event)" class="px-3.5 h-9 rounded-[8px] bg-[#2B2D31]/90 hover:bg-[#383A40] text-[13px] font-medium text-white flex items-center gap-2 transition-colors">
                <i data-lucide="layout-grid" class="w-4 h-4"></i><span>Chọn Hoạt Động</span>
              </button>
            </div>
          </div>` : '';
        wrap.innerHTML = cardsHtml + soloInviteCard;
        if (screenTile) wrap.prepend(screenTile);
        refreshIcons();
      } catch (e) { }
    }

    async function openVoiceStage(guildId, channelId, channelName) {
      const stage = document.getElementById('inbox-voice-stage');
      const title = document.getElementById('voice-stage-title');
      const link = document.getElementById('voice-open-discord-link');
      if (!stage) return;
      state.activeVoiceChannelId = String(channelId);
      state.activeVoiceChannelName = channelName || 'Voice';
      toggleVoiceStageView(true);
      showVoiceStageChrome(true);
      const gObj = (state.guilds || []).find(g => String(g.id) === String(guildId || state.activeGuildId || ''));
      if (title) title.textContent = gObj ? `${gObj.name} | ${channelName || 'Voice'}` : `${channelName || 'Voice'}`;
      if (link) link.href = guildId ? `https://discord.com/channels/${guildId}/${channelId}` : 'https://discord.com/channels/@me';
      loadVoiceChannelMessages(channelId);
      await refreshVoiceStageMembers(guildId, channelId);
    }

    let _activeInviteUrl = '';
    async function openVoiceInviteModal(channelId = '') {
      const modal = document.getElementById('dc-invite-modal');
      const title = document.getElementById('dc-invite-modal-title');
      const sub = document.getElementById('dc-invite-modal-sub');
      const inp = document.getElementById('dc-invite-link-input');
      const searchInp = document.getElementById('dc-invite-search');
      if (!modal) return;
      const gObj = (state.guilds || []).find(g => String(g.id) === String(state.activeGuildId || ''));
      const gName = (gObj && gObj.name) || 'Máy chủ Discord';
      const explicitCid = channelId ? String(channelId) : '';
      const targetCid = explicitCid || String(state.activeVoiceChannelId || state.activeInboxId || '');
      const chObj = (state.guildChannels || []).find(c => String(c.id) === targetCid);
      const isVoiceCh = chObj ? Boolean(chObj.is_voice || chObj.type === 2 || chObj.type === 13) : Boolean(state.activeVoiceChannelId && !explicitCid);
      const chName = (chObj && chObj.name) || (isVoiceCh ? (state.activeVoiceChannelName || 'Kênh thoại') : (state.activeGuildChannelName || 'kênh'));
      if (title) title.textContent = `Mời bạn bè vào ${gName}`;
      if (sub) sub.innerHTML = `<span>Người nhận sẽ đến</span> <i data-lucide="${isVoiceCh ? 'volume-2' : 'hash'}" class="w-3.5 h-3.5 text-[#949BA4]"></i> <strong class="text-white">${escapeHtmlAi(chName)}</strong>`;
      if (searchInp) searchInp.value = '';
      if (inp) inp.value = targetCid ? 'Đang tạo link mời thật...' : 'Hãy chọn một kênh trong máy chủ trước.';
      _activeInviteUrl = '';
      modal.classList.remove('hidden');
      filterVoiceInviteList('');
      refreshIcons();

      if (targetCid) {
        const mainAcc = getMainAccount() || {};
        const accParam = mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id || 'main');
        try {
          const res = await fetch('/api/discord/create_invite', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ channel_id: targetCid, max_age: 2592000, account_id: accParam })
          });
          const d = await res.json().catch(() => null);
          if (d && d.success && d.url) {
            _activeInviteUrl = d.url;
            if (inp) inp.value = d.url;
          } else {
            const fallbackUrl = `https://discord.com/channels/${state.activeGuildId || '@me'}/${targetCid}`;
            _activeInviteUrl = fallbackUrl;
            if (inp) inp.value = fallbackUrl;
            if (d && d.message) showToast(`${d.message} — Đã dùng link kênh thay thế.`);
          }
        } catch (e) {
          const fallbackUrl = `https://discord.com/channels/${state.activeGuildId || '@me'}/${targetCid}`;
          _activeInviteUrl = fallbackUrl;
          if (inp) inp.value = fallbackUrl;
        }
      }
      if (!Array.isArray(state.friends) || !state.friends.length) {
        try {
          const mainAcc = getMainAccount() || {};
          const accParam = mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id || 'main');
          const r = await fetch(`/api/discord/relationships?account_id=${encodeURIComponent(accParam)}`);
          const rd = await r.json();
          if (rd && rd.success && Array.isArray(rd.friends)) {
            state.friends = rd.friends;
            filterVoiceInviteList(document.getElementById('dc-invite-search')?.value || '');
          }
        } catch (e) { }
      }
    }

    function closeVoiceInviteModal() {
      document.getElementById('dc-invite-modal')?.classList.add('hidden');
    }

    function filterVoiceInviteList(q) {
      const box = document.getElementById('dc-invite-members-list');
      if (!box) return;
      const needle = (q || '').trim().toLowerCase();
      const gMem = (state.guildMembers || []).filter(m => !m.bot && (!needle || (m.name || '').toLowerCase().includes(needle) || (m.username || '').toLowerCase().includes(needle)));
      const gIds = new Set(gMem.map(m => String(m.id)));
      const fMem = (state.friends || []).filter(f => Number(f.type) === 1 && !gIds.has(String(f.id)) && (!needle || (f.global_name || '').toLowerCase().includes(needle) || (f.username || '').toLowerCase().includes(needle)));
      const renderInviteRow = (u, isFriend) => `
        <div class="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg hover:bg-[#393C41]/70 transition-colors">
          <div class="flex items-center gap-2.5 min-w-0">
            <img src="${u.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-8 h-8 rounded-full object-cover shrink-0" />
            <div class="min-w-0">
              <div class="text-[13.5px] font-semibold text-white truncate">${escapeHtmlAi(isFriend ? (u.global_name || u.username) : u.name)}</div>
              <div class="text-[11px] text-[#949BA4] truncate">${escapeHtmlAi(u.activity || u.username || '')}</div>
            </div>
          </div>
          <button type="button" data-uid="${escapeHtmlAi(u.id)}" onclick="sendDirectInviteToUser(this.dataset.uid, this)"
            class="px-3.5 h-8 rounded-[5px] bg-[#3F4147] hover:bg-[#248046] text-white text-[12.5px] font-medium shrink-0 transition-colors">Mời</button>
        </div>`;
      box.innerHTML = `
        ${gMem.length ? `<div class="px-2 pt-1 pb-0.5 text-[11px] font-bold text-[#949BA4]">Thành Viên Máy Chủ</div>${gMem.slice(0, 20).map(m => renderInviteRow(m, false)).join('')}` : ''}
        ${fMem.length ? `<div class="px-2 pt-2 pb-0.5 text-[11px] font-bold text-[#949BA4]">Mời Vào Máy Chủ</div>${fMem.slice(0, 25).map(f => renderInviteRow(f, true)).join('')}` : ''}
        ${(!gMem.length && !fMem.length) ? `<div class="py-8 text-center text-[12px] text-[#949BA4]">Không tìm thấy thành viên hoặc bạn bè phù hợp.</div>` : ''}`;
    }

    async function sendDirectInviteToUser(uid, btnEl, captchaKey = '', captchaRqtoken = '') {
      const invUrl = _activeInviteUrl || document.getElementById('dc-invite-link-input')?.value || '';
      if (!uid || !invUrl || invUrl.startsWith('Đang tạo')) return showToast('Vui lòng đợi link mời tạo xong');
      const mainAcc = getMainAccount() || {};
      const accParam = mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id || 'main');
      if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Đang gửi...'; }
      try {
        const res = await fetch('/api/discord/send_dm_invite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recipient_id: String(uid), invite_url: invUrl, account_id: accParam, captcha_key: captchaKey, captcha_rqtoken: captchaRqtoken })
        });
        const d = await res.json();
        if (d && d.success) {
          closeDiscordCaptchaModal();
          if (btnEl) { btnEl.textContent = 'Đã mời'; btnEl.classList.remove('bg-[#3F4147]'); btnEl.classList.add('bg-[#248046]'); }
        } else if (d && d.captcha_required) {
          if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Mời'; }
          openDiscordCaptchaModal(d, (tok, rq) => sendDirectInviteToUser(uid, btnEl, tok, rq));
        } else {
          if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Mời'; }
          showToast((d && d.message) || 'Không gửi được lời mời DM');
        }
      } catch (e) {
        if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Mời'; }
      }
    }

    async function copyVoiceInviteLink() {
      const val = document.getElementById('dc-invite-link-input')?.value || _activeInviteUrl || '';
      if (!val || val.startsWith('Đang tạo')) return;
      try {
        await navigator.clipboard.writeText(val);
        showToast('Đã sao chép liên kết mời vào Kênh thoại');
      } catch (e) { showToast('Đã lấy link mời: ' + val); }
    }

