    /* ---------- HYBRID CLIENT + RENDER DISCORD PROFILE & FULL 2-COL SETTINGS ---------- */
    let pendingProfilePayload = null;
    let clientAvatarDataUri = '';
    let clientBannerDataUri = '';
    let availableDiscordEffects = [];
    let currentSettingsEmailRaw = '';
    let settingsEmailRevealed = false;

    const SETTINGS_TAB_TITLES = {
      account: 'Tài Khoản',
      profile: 'Hồ Sơ & Hiệu ứng',
      privacy: 'Dữ Liệu & Quyền Riêng Tư',
      family: 'Trung Tâm Gia Đình',
      authorized: 'Ứng Dụng Đã Uỷ Quyền',
      devices: 'Thiết Bị',
      connections: 'Kết Nối',
      friend_requests: 'Yêu Cầu Kết Bạn',
      nitro: 'Nitro',
      boost: 'Nâng Cấp Máy Chủ',
      subscriptions: 'Đăng Ký',
      inventory: 'Kho Quà Tặng',
      billing: 'Thanh Toán',
      appearance: 'Hiển Thị & Liquid Glass',
      accessibility: 'Khả Năng Truy Cập',
      voice: 'Giọng Nói & Video',
      chat: 'Trò Chuyện',
      notifications: 'Thông Báo',
      keybinds: 'Phím Tắt',
      language: 'Ngôn Ngữ',
      streamer: 'Chế Độ Truyền Phát',
      advanced: 'Nâng Cao',
      activity_privacy: 'Quyền Riêng Tư Hoạt Động',
      activity_status: 'Trạng Thái Hoạt Động',
      vault: 'Vault Đa Token',
      shield: 'Anti-Ban Shield',
    };

    const _defaultDcSettings = {
      compactMode: false,
      chatFontSize: 15,
      reducedMotion: false,
      developerMode: true,
      streamerMode: false,
      showEmbeds: true,
      jumboEmoji: true,
      desktopNotif: false,
      muteNotifSounds: false,
    };
    let dcSettingsState = { ..._defaultDcSettings };

    function applyDiscordSettingsToDom() {
      document.body.classList.toggle('dc-setting-compact', Boolean(dcSettingsState.compactMode));
      document.body.classList.toggle('dc-reduced-motion', Boolean(dcSettingsState.reducedMotion));
      document.documentElement.style.setProperty('--dc-chat-font-size', `${Number(dcSettingsState.chatFontSize || 15)}px`);
      const fv = document.getElementById('set-font-scale-val');
      if (fv) fv.textContent = `${Number(dcSettingsState.chatFontSize || 15)}px`;
      const fr = document.getElementById('set-font-scale-range');
      if (fr) fr.value = Number(dcSettingsState.chatFontSize || 15);
      const cmp = document.getElementById('set-app-compact');
      if (cmp) cmp.checked = Boolean(dcSettingsState.compactMode);
      const adv = document.getElementById('set-adv-dev');
      if (adv) adv.checked = Boolean(dcSettingsState.developerMode);
      const st = document.getElementById('set-streamer-on');
      if (st) st.checked = Boolean(dcSettingsState.streamerMode);
      const muteNotif = Boolean(dcSettingsState.muteNotifSounds);
      const muteSetting = document.getElementById('set-notif-mute');
      const muteDipreSetting = document.getElementById('dipre-notif-mute');
      if (muteSetting) muteSetting.checked = muteNotif;
      if (muteDipreSetting) muteDipreSetting.checked = muteNotif;
      syncDipreNotificationControls();
    }

    function loadDiscordSettings() {
      try {
        const raw = localStorage.getItem('dipre_dc_settings');
        if (raw) dcSettingsState = { ..._defaultDcSettings, ...JSON.parse(raw) };
      } catch (e) { }
      applyDiscordSettingsToDom();
    }

    let _dcSettingsSnapshot = null;
    function saveDiscordSetting(key, value) {
      if (!_dcSettingsSnapshot) _dcSettingsSnapshot = { ...dcSettingsState };
      dcSettingsState[key] = value;
      try { localStorage.setItem('dipre_dc_settings', JSON.stringify(dcSettingsState)); } catch (e) { }
      applyDiscordSettingsToDom();
      const bar = document.getElementById('dc-settings-unsaved-bar');
      if (bar) bar.classList.remove('hidden');
    }

    function resetDiscordSettingsChanges() {
      if (_dcSettingsSnapshot) {
        dcSettingsState = { ..._dcSettingsSnapshot };
        try { localStorage.setItem('dipre_dc_settings', JSON.stringify(dcSettingsState)); } catch (e) { }
        applyDiscordSettingsToDom();
      }
      _dcSettingsSnapshot = null;
      document.getElementById('dc-settings-unsaved-bar')?.classList.add('hidden');
      showToast('Đã khôi phục cài đặt trước đó.');
    }

    function commitDiscordSettingsBar() {
      _dcSettingsSnapshot = null;
      document.getElementById('dc-settings-unsaved-bar')?.classList.add('hidden');
      showToast('Đã lưu cài đặt Discord!');
    }

    function syncDipreNotificationControls() {
      const supported = typeof window.Notification === 'function';
      const permission = supported ? window.Notification.permission : 'unsupported';
      const enabled = supported && permission === 'granted' && Boolean(dcSettingsState.desktopNotif);
      ['set-notif-desktop', 'dipre-notif-desktop'].forEach(id => {
        const checkbox = document.getElementById(id);
        if (!checkbox) return;
        checkbox.checked = enabled;
        checkbox.disabled = !supported;
      });

      let message;
      if (!supported) {
        message = 'Trình duyệt này không hỗ trợ thông báo trên màn hình.';
      } else if (permission === 'denied') {
        message = 'Quyền thông báo đang bị chặn. Hãy cho phép DIPRE trong cài đặt trang web của trình duyệt.';
      } else if (permission === 'default') {
        message = 'Chưa cấp quyền. Bật công tắc để trình duyệt hỏi quyền thông báo.';
      } else if (enabled) {
        message = 'Đã cấp quyền và đang bật thông báo trình duyệt.';
      } else {
        message = 'Đã cấp quyền trình duyệt nhưng DIPRE đang tắt thông báo.';
      }
      ['set-notif-permission', 'dipre-notif-permission'].forEach(id => {
        const status = document.getElementById(id);
        if (status) status.textContent = message;
      });
    }

    async function setDipreDesktopNotifications(enabled) {
      if (!enabled) {
        saveDiscordSetting('desktopNotif', false);
        showToast('Đã tắt thông báo trình duyệt.');
        return;
      }
      if (typeof window.Notification !== 'function') {
        saveDiscordSetting('desktopNotif', false);
        showToast('Trình duyệt này không hỗ trợ thông báo trên màn hình.');
        return;
      }

      let permission = window.Notification.permission;
      if (permission === 'default') {
        try {
          permission = await window.Notification.requestPermission();
        } catch (error) {
          saveDiscordSetting('desktopNotif', false);
          showToast(error.message || 'Không thể yêu cầu quyền thông báo từ trình duyệt.');
          return;
        }
      }
      if (permission !== 'granted') {
        saveDiscordSetting('desktopNotif', false);
        showToast(permission === 'denied'
          ? 'Quyền thông báo đang bị chặn; hãy bật lại trong cài đặt trang web.'
          : 'Trình duyệt chưa cấp quyền thông báo.');
        return;
      }
      saveDiscordSetting('desktopNotif', true);
      showToast('Đã bật thông báo trình duyệt.');
    }

    function testDipreNotification() {
      if (typeof window.Notification !== 'function') {
        showToast('Trình duyệt này không hỗ trợ thông báo trên màn hình.');
        return;
      }
      if (window.Notification.permission !== 'granted' || !dcSettingsState.desktopNotif) {
        showToast('Hãy bật thông báo và cấp quyền trình duyệt trước.');
        return;
      }
      try {
        const notification = new window.Notification('DIPRE Studio', {
          body: 'Thông báo thử đã hoạt động trên thiết bị này.',
          tag: 'dipre-notification-test',
          silent: Boolean(dcSettingsState.muteNotifSounds)
        });
        window.setTimeout(() => notification.close(), 6000);
        showToast('Đã gửi thông báo thử.');
      } catch (error) {
        showToast(error.message || 'Không thể gửi thông báo thử.');
      }
    }

    async function loadSettingsConnections() {
      const box = document.getElementById('settings-connections-list');
      if (!box) return;
      box.innerHTML = '<div class="text-[12px] text-[#949BA4]">Đang tải danh sách kết nối...</div>';
      try {
        const mainAcc = getMainAccount();
        const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
        const res = await fetch(`/api/discord/connections?account_id=${encodeURIComponent(accIdParam)}`);
        const data = await res.json();
        const list = (data && data.connections) || [];
        if (!list.length) {
          box.innerHTML = '<div class="p-3 rounded-lg bg-[#1E1F22] text-[12px] text-[#949BA4]">Chưa có tài khoản liên kết nào.</div>';
          return;
        }
        box.innerHTML = list.map(c => `
          <div class="p-3 rounded-lg bg-[#1E1F22] flex items-center justify-between gap-3">
            <div>
              <div class="font-semibold text-white capitalize">${escapeHtmlAi(c.type)} — ${escapeHtmlAi(c.name)}</div>
              <div class="text-[11px] text-[#949BA4]">${c.verified ? '✓ Đã xác minh' : 'Chưa xác minh'} • ${c.show_activity ? 'Hiển thị trên hồ sơ' : 'Đang ẩn'}</div>
            </div>
            <span class="px-2 py-0.5 rounded bg-white/10 text-[10.5px] font-mono text-[#DBDEE1]">${c.visibility ? 'Công khai' : 'Riêng tư'}</span>
          </div>`).join('');
      } catch (e) {
        box.innerHTML = '<div class="text-[12px] text-rose">Không tải được danh sách kết nối.</div>';
      }
    }

    async function enumerateSettingsMediaDevices() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
      try {
        const devs = await navigator.mediaDevices.enumerateDevices();
        const inSel = document.getElementById('set-voice-input-dev');
        const outSel = document.getElementById('set-voice-output-dev');
        const ins = devs.filter(d => d.kind === 'audioinput');
        const outs = devs.filter(d => d.kind === 'audiooutput');
        if (inSel && ins.length) {
          inSel.innerHTML = ins.map((d, i) => `<option value="${escapeHtmlAi(d.deviceId || 'default')}">${escapeHtmlAi(d.label || `Micro ${i + 1}`)}</option>`).join('');
        }
        if (outSel && outs.length) {
          outSel.innerHTML = outs.map((d, i) => `<option value="${escapeHtmlAi(d.deviceId || 'default')}">${escapeHtmlAi(d.label || `Loa ${i + 1}`)}</option>`).join('');
        }
      } catch (e) { }
    }

    function setDiscordSettingsTab(tab) {
      if (tab === 'profile') {
        openDiscordProfileEditorModal();
        return;
      }
      document.querySelectorAll('.stab-panel').forEach(el => el.classList.toggle('hidden', el.id !== `stab-${tab}`));
      document.querySelectorAll('.stab-btn[data-stab]').forEach(btn => {
        const active = btn.dataset.stab === tab;
        btn.className = active
          ? 'stab-btn w-full px-2.5 h-8 rounded-[6px] text-left flex items-center gap-2.5 bg-[#404249] text-white font-medium'
          : 'stab-btn w-full px-2.5 h-8 rounded-[6px] text-left flex items-center gap-2.5 text-[#949BA4] hover:text-[#DBDEE1] hover:bg-[#35373C]';
      });
      const ttl = document.getElementById('settings-panel-title');
      if (ttl) ttl.textContent = SETTINGS_TAB_TITLES[tab] || 'Cài đặt';
      if (tab === 'connections') loadSettingsConnections();
      if (tab === 'voice') enumerateSettingsMediaDevices();
      refreshIcons();
    }

    function filterDiscordSettingsNav(q) {
      const needle = (q || '').trim().toLowerCase();
      document.querySelectorAll('#settings-sidebar-nav .stab-btn').forEach(btn => {
        btn.classList.toggle('hidden', Boolean(needle) && !btn.innerText.toLowerCase().includes(needle));
      });
    }

    async function openGuildEventsModal() {
      const gid = state.activeGuildId;
      if (!gid) { showToast('Hãy chọn một máy chủ trước.'); return; }
      const modal = document.getElementById('dc-events-modal');
      const body = document.getElementById('dc-events-body');
      toggleCreateGuildEventForm(false);
      if (modal) modal.classList.remove('hidden');
      if (body) body.innerHTML = '<div class="my-auto text-center text-[13px] text-[#949BA4]">Đang tải sự kiện máy chủ...</div>';
      refreshIcons();
      try {
        const mainAcc = getMainAccount();
        const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
        const res = await fetch(`/api/discord/guild_events/${encodeURIComponent(gid)}?account_id=${encodeURIComponent(accIdParam)}`);
        const data = await res.json();
        const events = (data && data.events) || [];
        if (!events.length) {
          body.innerHTML = `
            <div class="my-auto text-center max-w-md mx-auto space-y-2 py-8">
              <h4 class="text-[20px] font-bold text-white">Không có sự kiện nào sắp diễn ra.</h4>
              <p class="text-[13px] text-[#B5BAC1] leading-relaxed">Lên lịch sự kiện cho bất kỳ kế hoạch hoạt động nào trong máy chủ của bạn. Bạn có thể trao quyền cho người khác để tạo sự kiện trong <span class="text-[#00A8FC]">Cài Đặt Máy Chủ &gt; Vai Trò</span>.</p>
            </div>`;
          return;
        }
        body.innerHTML = `<div class="space-y-3">${events.map(ev => {
          const dt = ev.scheduled_start_time ? new Date(ev.scheduled_start_time).toLocaleString('vi-VN') : '';
          const loc = (ev.entity_metadata && ev.entity_metadata.location) || (ev.channel_id ? 'Kênh thoại máy chủ' : 'Discord Stage');
          return `
            <div class="p-4 rounded-[10px] bg-[#2B2D31] border border-white/[0.06] space-y-2">
              <div class="flex items-center justify-between gap-2 text-[12px] text-[#00A8FC] font-semibold">
                <span class="flex items-center gap-1.5"><i data-lucide="calendar-clock" class="w-4 h-4"></i><span>${escapeHtmlAi(dt)}</span></span>
                <span class="text-[#B5BAC1]">${ev.user_count || 0} quan tâm</span>
              </div>
              <div class="text-[16px] font-bold text-white">${escapeHtmlAi(ev.name)}</div>
              ${ev.description ? `<p class="text-[13px] text-[#DBDEE1]">${escapeHtmlAi(ev.description)}</p>` : ''}
              <div class="text-[12px] text-[#949BA4] flex items-center gap-1.5 pt-1"><i data-lucide="map-pin" class="w-3.5 h-3.5"></i><span>${escapeHtmlAi(loc)}</span></div>
            </div>`;
        }).join('')}</div>`;
        refreshIcons();
      } catch (e) {
        if (body) body.innerHTML = '<div class="my-auto text-center text-rose text-[13px]">Không tải được danh sách sự kiện.</div>';
      }
    }

    function closeGuildEventsModal() {
      document.getElementById('dc-events-modal')?.classList.add('hidden');
    }

    function toggleCreateGuildEventForm(forceVal = null) {
      const f = document.getElementById('dc-events-create-form');
      if (!f) return;
      const show = forceVal === null ? f.classList.contains('hidden') : Boolean(forceVal);
      f.classList.toggle('hidden', !show);
      if (show) {
        const inp = document.getElementById('dc-ev-start');
        if (inp && !inp.value) {
          const d = new Date(Date.now() + 3600000);
          inp.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        }
      }
    }

    async function submitCreateGuildEvent(captchaPayload = null) {
      const gid = state.activeGuildId;
      if (!gid) return;
      const name = (document.getElementById('dc-ev-name')?.value || '').trim();
      const startVal = (document.getElementById('dc-ev-start')?.value || '').trim();
      const loc = (document.getElementById('dc-ev-location')?.value || '').trim() || 'Discord Stage';
      const desc = (document.getElementById('dc-ev-desc')?.value || '').trim();
      if (!name || !startVal) { showToast('Vui lòng nhập tên và thời gian bắt đầu sự kiện.'); return; }
      const startIso = new Date(startVal).toISOString();
      const endIso = new Date(new Date(startVal).getTime() + 7200000).toISOString();
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/guild_events/${encodeURIComponent(gid)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            account_id: accIdParam,
            name,
            scheduled_start_time: startIso,
            scheduled_end_time: endIso,
            entity_type: 3,
            location: loc,
            description: desc,
            ...(captchaPayload || {}),
          })
        });
        const data = await res.json();
        if (data && data.captcha_required) {
          return openDiscordCaptchaModal(data, (capData) => submitCreateGuildEvent(capData));
        }
        if (data && data.success) {
          showToast('Đã tạo Sự kiện máy chủ!');
          openGuildEventsModal();
        } else {
          showToast((data && data.message) || 'Không thể tạo sự kiện');
        }
      } catch (e) {
        showToast('Lỗi kết nối khi tạo sự kiện');
      }
    }

    loadDiscordSettings();

    function toggleRevealAccountEmail() {
      settingsEmailRevealed = !settingsEmailRevealed;
      const el = document.getElementById('set-acc-email');
      if (!el || !currentSettingsEmailRaw) return;
      if (settingsEmailRevealed) {
        el.textContent = currentSettingsEmailRaw;
      } else {
        const parts = currentSettingsEmailRaw.split('@');
        el.textContent = parts.length === 2 ? `${'*'.repeat(Math.max(4, parts[0].length))}@${parts[1]}` : currentSettingsEmailRaw;
      }
    }

    function updateDcProfileLivePreview() {
      const gn = document.getElementById('dc-prof-global-name')?.value || 'Minh';
      const pr = document.getElementById('dc-prof-pronouns')?.value || '';
      const bio = document.getElementById('dc-prof-bio')?.value || '';
      const c1 = document.getElementById('dc-prof-color-primary')?.value || '#1E1F22';
      const c2 = document.getElementById('dc-prof-accent')?.value || '#1FCAAD';
      const effId = document.getElementById('dc-prof-effect-select')?.value || '';

      const pName = document.getElementById('dc-prof-preview-name');
      const pPron = document.getElementById('dc-prof-preview-pronouns');
      const pBio = document.getElementById('dc-prof-preview-bio');
      const card = document.getElementById('dc-prof-preview-card');
      const outer = document.getElementById('dc-prof-preview-outer');
      const frameWrap = document.getElementById('dc-prof-frame-layers');
      const effImg = document.getElementById('dc-prof-effect-overlay');
      const thumbEff = document.getElementById('dc-prof-thumb-effect');
      const thumbEffEmpty = document.getElementById('dc-prof-thumb-effect-empty');
      const thumbFrame = document.getElementById('dc-prof-thumb-frame');
      const thumbFrameEmpty = document.getElementById('dc-prof-thumb-frame-empty');
      const myProf = state.myDiscordProfile || {};

      if (pName) pName.textContent = gn;
      if (pPron) pPron.textContent = pr ? `• ${pr}` : '';
      if (pBio) pBio.textContent = bio || 'Chưa có giới thiệu';
      if (card) {
        card.style.background = `linear-gradient(160deg, ${c1} 0%, #111214 68%)`;
      }
      const liveTheme = (c1 && c2) ? [parseInt(c1.replace('#', ''), 16) || 0x1E1F22, parseInt(c2.replace('#', ''), 16) || 0x1FCAAD] : myProf.theme_colors;
      if (outer) {
        outer.setAttribute('style', _getProfileBorderStyle(liveTheme, myProf.profile_frame_data));
      }
      if (frameWrap) {
        frameWrap.innerHTML = _renderProfileFrameHtml(myProf.profile_frame_data);
      }
      if (thumbFrame && thumbFrameEmpty) {
        const fUrl = myProf.profile_frame_data ? (myProf.profile_frame_data.animated_url || myProf.profile_frame_data.static_url || ((myProf.profile_frame_data.layers || [])[0] || {}).src || '') : '';
        if (fUrl) {
          thumbFrame.src = fUrl;
          thumbFrame.classList.remove('hidden');
          thumbFrameEmpty.classList.add('hidden');
        } else {
          thumbFrame.classList.add('hidden');
          thumbFrameEmpty.classList.remove('hidden');
        }
      }
      let effObj = availableDiscordEffects.find(x => String(x.id) === String(effId));
      if (!effObj && myProf.profile_effect_data && (!effId || String(effId) === String(myProf.profile_effect_id || '') || String(effId) === String(myProf.profile_effect_data.id || '') || String(effId) === String(myProf.profile_effect_data.sku_id || ''))) {
        effObj = myProf.profile_effect_data;
      }
      const effUrl = effObj ? (effObj.intro || effObj.loop || effObj.reduced || effObj.thumbnail || '') : '';
      if (effImg) {
        if (effUrl) {
          effImg.src = effUrl;
          effImg.classList.remove('hidden');
        } else {
          effImg.classList.add('hidden');
        }
      }
      if (thumbEff && thumbEffEmpty) {
        const thU = effObj ? (effObj.thumbnail || effUrl) : '';
        if (thU) {
          thumbEff.src = thU;
          thumbEff.classList.remove('hidden');
          thumbEffEmpty.classList.add('hidden');
        } else {
          thumbEff.classList.add('hidden');
          thumbEffEmpty.classList.remove('hidden');
        }
      }
    }

    function _hydrateDiscordProfileUi(p, availableEffects) {
      if (Array.isArray(availableEffects)) {
        availableDiscordEffects = [...availableEffects];
      }
      if (p && p.profile_effect_id && p.profile_effect_data) {
        const hasLive = availableDiscordEffects.some(x => String(x.id) === String(p.profile_effect_id));
        if (!hasLive) {
          availableDiscordEffects.unshift({
            id: String(p.profile_effect_id),
            title: p.profile_effect_data.title || 'Hiệu ứng hiện tại',
            intro: p.profile_effect_data.intro || '',
            loop: p.profile_effect_data.loop || '',
            reduced: p.profile_effect_data.reduced || '',
            thumbnail: p.profile_effect_data.thumbnail || '',
          });
        }
      }
      const sel = document.getElementById('dc-prof-effect-select');
      if (sel && Array.isArray(availableDiscordEffects)) {
        sel.innerHTML = '<option value="">Không dùng hiệu ứng hồ sơ</option>' +
          availableDiscordEffects.map(ef => `<option value="${escapeHtmlAi(ef.id)}">${escapeHtmlAi(ef.title)}</option>`).join('');
      }
      if (!p) return;
      state.myDiscordProfile = { ...(state.myDiscordProfile || {}), ...p };
      applyMyDockBranding(state.myDiscordProfile);

      const gn = document.getElementById('dc-prof-global-name');
      const bio = document.getElementById('dc-prof-bio');
      const pr = document.getElementById('dc-prof-pronouns');
      const c1 = document.getElementById('dc-prof-color-primary');
      const c2 = document.getElementById('dc-prof-accent');
      const img = document.getElementById('dc-prof-avatar-preview');
      const dec = document.getElementById('dc-prof-dec-preview');
      const bnr = document.getElementById('dc-prof-banner-preview');
      const thAv = document.getElementById('dc-prof-thumb-avatar');
      const thAv2 = document.getElementById('dc-prof-thumb-av2');
      const thDec = document.getElementById('dc-prof-thumb-dec');
      const npAv = document.getElementById('dc-prof-nameplate-av');
      const npLbl = document.getElementById('dc-prof-nameplate-lbl');
      const npImg = document.getElementById('dc-prof-nameplate-img');
      const pUser = document.getElementById('dc-prof-preview-username');
      const pClan = document.getElementById('dc-prof-preview-clan');
      const pBadges = document.getElementById('dc-prof-preview-badges');
      const pJoinedWrap = document.getElementById('dc-prof-preview-joined-wrap');
      const pJoined = document.getElementById('dc-prof-preview-joined');
      const pConnsWrap = document.getElementById('dc-prof-preview-conns-wrap');
      const pConns = document.getElementById('dc-prof-preview-conns');

      if (gn) gn.value = p.global_name || p.username || '';
      if (bio) bio.value = p.bio || '';
      if (pr) pr.value = p.pronouns || '';
      if (c1 && Array.isArray(p.theme_colors) && p.theme_colors.length >= 1) c1.value = '#' + Number(p.theme_colors[0]).toString(16).padStart(6, '0');
      if (c2 && Array.isArray(p.theme_colors) && p.theme_colors.length >= 2) c2.value = '#' + Number(p.theme_colors[1]).toString(16).padStart(6, '0');
      const avU = p.avatar_url || 'https://cdn.discordapp.com/embed/avatars/0.png';
      if (img) img.src = avU;
      if (thAv) thAv.src = avU;
      if (thAv2) thAv2.src = avU;
      if (npAv) npAv.src = avU;
      if (npLbl) npLbl.textContent = p.global_name || p.username || 'User';
      if (npImg) {
        const npS = p.nameplate_static || '';
        if (npS) { npImg.src = npS; npImg.classList.remove('hidden'); }
        else npImg.classList.add('hidden');
      }
      if (dec) {
        if (p.avatar_decoration_url) { dec.src = p.avatar_decoration_url; dec.classList.remove('hidden'); }
        else dec.classList.add('hidden');
      }
      if (thDec) {
        if (p.avatar_decoration_url) { thDec.src = p.avatar_decoration_url; thDec.classList.remove('hidden'); }
        else thDec.classList.add('hidden');
      }
      if (bnr && p.banner_url) bnr.style.backgroundImage = `url("${p.banner_url}")`;
      if (sel && p.profile_effect_id) sel.value = String(p.profile_effect_id);
      renderProfileEffectPickerGrid(document.getElementById('dc-prof-effect-search')?.value || '');
      if (pUser) pUser.textContent = p.username || '';
      if (pClan) {
        if (p.clan_tag) {
          pClan.innerHTML = `${p.clan_badge_url ? `<img src="${p.clan_badge_url}" class="w-3 h-3 inline mr-0.5 object-contain" />` : ''}${escapeHtmlAi(p.clan_tag)}`;
          pClan.classList.remove('hidden');
        } else pClan.classList.add('hidden');
      }
      if (pBadges) {
        const bList = Array.isArray(p.badges) ? p.badges : [];
        if (bList.length) {
          pBadges.innerHTML = bList.map(b => `<img src="${b.url}" title="${escapeHtmlAi(b.description || '')}" class="w-4 h-4 object-contain" />`).join('');
          pBadges.classList.remove('hidden');
        } else pBadges.classList.add('hidden');
      }
      if (pJoinedWrap && pJoined) {
        if (p.created_at) { pJoined.textContent = p.created_at; pJoinedWrap.classList.remove('hidden'); }
        else pJoinedWrap.classList.add('hidden');
      }
      if (pConnsWrap && pConns) {
        const cl = Array.isArray(p.connected_accounts) ? p.connected_accounts : [];
        if (cl.length) {
          pConns.innerHTML = cl.slice(0, 6).map(c => {
            const ext = _getConnectionExternalUrl(c);
            return `<div class="flex items-center justify-between gap-2 text-[12px] py-0.5"><span class="flex items-center gap-2 min-w-0">${_renderConnectionBrandIcon(c.type)}<span class="truncate text-[#DBDEE1] font-medium">${escapeHtmlAi(c.name)}</span></span>${ext ? `<a href="${ext}" target="_blank" rel="noopener" class="text-[#949BA4] hover:text-white shrink-0"><i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i></a>` : ''}</div>`;
          }).join('');
          pConnsWrap.classList.remove('hidden');
        } else pConnsWrap.classList.add('hidden');
      }

      // Sync Settings Modal (Ảnh 10)
      const sMiniName = document.getElementById('settings-mini-name');
      const sMiniAv = document.getElementById('settings-mini-avatar');
      const sMiniDec = document.getElementById('settings-mini-dec');
      if (sMiniName) sMiniName.textContent = p.global_name || p.username || 'User';
      if (sMiniAv) sMiniAv.src = avU;
      if (sMiniDec) {
        if (p.avatar_decoration_url) { sMiniDec.src = p.avatar_decoration_url; sMiniDec.classList.remove('hidden'); }
        else sMiniDec.classList.add('hidden');
      }
      const ag = document.getElementById('set-acc-global');
      const au = document.getElementById('set-acc-username');
      const ap = document.getElementById('set-acc-phone');
      const am = document.getElementById('set-acc-mfa');
      if (ag) ag.textContent = p.global_name || p.username || '—';
      if (au) au.textContent = p.username || '—';
      currentSettingsEmailRaw = p.email || '';
      settingsEmailRevealed = false;
      if (currentSettingsEmailRaw) {
        const parts = currentSettingsEmailRaw.split('@');
        const emEl = document.getElementById('set-acc-email');
        if (emEl) emEl.textContent = parts.length === 2 ? `${'*'.repeat(Math.max(4, parts[0].length))}@${parts[1]}` : currentSettingsEmailRaw;
      }
      if (ap) ap.textContent = p.phone || 'Bạn chưa thêm số điện thoại nào cả.';
      if (am) am.innerHTML = `${p.mfa_enabled ? 'Đã Bật' : 'Mở'} <i data-lucide="chevron-right" class="w-4 h-4"></i>`;
      updateDcProfileLivePreview();
      refreshIcons();
    }

    async function _fetchAndHydrateMyProfile() {
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/profile?account_id=${encodeURIComponent(accIdParam)}`);
        const data = await res.json();
        _hydrateDiscordProfileUi(data && data.success ? data.profile : null, data && data.available_effects);
      } catch (e) { }
    }

    async function openDiscordProfileModal(initialTab = 'account') {
      if (initialTab === 'profile') return openDiscordProfileEditorModal();
      const pop = document.getElementById('inbox-status-popover');
      if (pop) pop.classList.add('hidden');
      clientAvatarDataUri = '';
      clientBannerDataUri = '';
      settingsEmailRevealed = false;
      const m = document.getElementById('dc-profile-modal');
      if (m) m.classList.remove('hidden');
      setDiscordSettingsTab(initialTab);
      refreshIcons();
      await _fetchAndHydrateMyProfile();
    }

    async function openDiscordProfileEditorModal() {
      document.getElementById('inbox-status-popover')?.classList.add('hidden');
      document.getElementById('dc-profile-modal')?.classList.add('hidden');
      clientAvatarDataUri = '';
      clientBannerDataUri = '';
      const ed = document.getElementById('dc-profile-editor-modal');
      if (ed) ed.classList.remove('hidden');
      if (state.myDiscordProfile && (state.myDiscordProfile.id || state.myDiscordProfile.username)) {
        _hydrateDiscordProfileUi(state.myDiscordProfile, availableDiscordEffects);
      }
      refreshIcons();
      await _fetchAndHydrateMyProfile();
    }

    function setProfileEditorTab(tab) {
      document.querySelectorAll('.dc-prof-rtab').forEach(btn => {
        const on = btn.dataset.prtab === tab;
        btn.classList.toggle('text-white', on);
        btn.classList.toggle('border-b-2', on);
        btn.classList.toggle('border-white', on);
        btn.classList.toggle('text-[#949BA4]', !on);
      });
      document.querySelectorAll('.dc-prof-rpanel').forEach(p => {
        p.classList.toggle('hidden', p.id !== `dc-prof-rtab-${tab}`);
      });
      if (tab === 'activity') {
        const list = document.getElementById('dc-prof-activity-list');
        if (list) {
          const p = state.myDiscordProfile || {};
          const conns = Array.isArray(p.connected_accounts) ? p.connected_accounts : [];
          list.innerHTML = conns.length
            ? conns.map(c => `<div class="p-3 rounded-lg bg-[#232428] border border-white/[0.06] flex items-center justify-between"><span class="text-white font-medium">${escapeHtmlAi(c.name)}</span><span class="text-[11px] uppercase text-[#949BA4]">${escapeHtmlAi(c.type)}</span></div>`).join('')
            : '<div class="p-4 rounded-lg bg-[#232428] text-[#949BA4]">Chưa có hoạt động hay kết nối gần đây.</div>';
        }
      } else if (tab === 'wishlist') {
        const wl = document.getElementById('dc-prof-wishlist-list');
        if (wl) {
          wl.innerHTML = (availableDiscordEffects || []).slice(0, 12).map(ef => `
            <button type="button" onclick="selectProfileEffectFromGrid('${escapeHtmlAi(ef.id)}')"
              class="p-2.5 rounded-lg bg-[#232428] hover:bg-[#313338] border border-white/[0.06] flex items-center gap-2.5 text-left">
              ${ef.thumbnail || ef.intro || ef.loop ? `<img src="${escapeHtmlAi(ef.thumbnail || ef.intro || ef.loop)}" class="w-9 h-9 rounded object-cover shrink-0" />` : '<div class="w-9 h-9 rounded bg-black/40 shrink-0"></div>'}
              <span class="text-white font-medium truncate">${escapeHtmlAi(ef.title || ef.id)}</span>
            </button>`).join('') || '<div class="col-span-2 text-[#949BA4]">Chưa có hiệu ứng nào khả dụng.</div>';
        }
      }
      refreshIcons();
    }

    function toggleProfileWidget(btn) {
      if (!btn) return;
      const wid = btn.dataset.widget || '';
      let saved = [];
      try { saved = JSON.parse(localStorage.getItem('dipre_prof_widgets') || '[]'); } catch (e) { saved = []; }
      const idx = saved.indexOf(wid);
      if (idx >= 0) saved.splice(idx, 1);
      else saved.push(wid);
      try { localStorage.setItem('dipre_prof_widgets', JSON.stringify(saved)); } catch (e) { }
      const active = saved.includes(wid);
      btn.classList.toggle('border-[#5865F2]', active);
      btn.classList.toggle('bg-[#5865F2]/15', active);
      const badge = btn.querySelector('.dc-w-badge');
      if (badge) {
        badge.textContent = active ? '✓' : '+';
        badge.classList.toggle('bg-[#23A55A]', active);
        badge.classList.toggle('text-white', active);
        badge.classList.toggle('bg-white', !active);
        badge.classList.toggle('text-[#1E1F22]', !active);
      }
      showToast(active ? 'Đã gắn Widget vào hồ sơ.' : 'Đã gỡ Widget khỏi hồ sơ.');
    }

    function closeDiscordProfileEditorModal() {
      const ed = document.getElementById('dc-profile-editor-modal');
      if (ed) ed.classList.add('hidden');
    }

    function closeDiscordProfileModal() {
      const m = document.getElementById('dc-profile-modal');
      if (m) m.classList.add('hidden');
    }

    function _resizeImageClient(file, maxW, maxH, cb) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, maxW / img.width, maxH / img.height);
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          cb(canvas.toDataURL('image/png'));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    }

    function handleDcProfileAvatarFile(inp) {
      const f = inp && inp.files && inp.files[0];
      if (!f) return;
      _resizeImageClient(f, 512, 512, (uri) => {
        clientAvatarDataUri = uri;
        const prev = document.getElementById('dc-prof-avatar-preview');
        if (prev) prev.src = uri;
      });
    }

    function handleDcProfileBannerFile(inp) {
      const f = inp && inp.files && inp.files[0];
      if (!f) return;
      _resizeImageClient(f, 600, 240, (uri) => {
        clientBannerDataUri = uri;
        const bnr = document.getElementById('dc-prof-banner-preview');
        if (bnr) bnr.style.backgroundImage = `url("${uri}")`;
      });
    }

    async function saveDiscordProfile(captchaKey = '', captchaRqtoken = '') {
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const gn = document.getElementById('dc-prof-global-name');
      const bio = document.getElementById('dc-prof-bio');
      const pr = document.getElementById('dc-prof-pronouns');
      const c1 = document.getElementById('dc-prof-color-primary');
      const col = document.getElementById('dc-prof-accent');
      const effSel = document.getElementById('dc-prof-effect-select');

      const body = pendingProfilePayload && captchaKey ? { ...pendingProfilePayload } : {
        account_id: accIdParam,
        global_name: gn ? gn.value.trim() : '',
        bio: bio ? bio.value : '',
        pronouns: pr ? pr.value.trim() : '',
        accent_color: col && col.value ? parseInt(col.value.replace('#', ''), 16) : '',
        theme_colors: (c1 && col && c1.value && col.value) ? [parseInt(c1.value.replace('#', ''), 16), parseInt(col.value.replace('#', ''), 16)] : undefined,
        profile_effect_id: effSel ? effSel.value : undefined,
        avatar_data_uri: clientAvatarDataUri || '',
        banner_data_uri: clientBannerDataUri || ''
      };
      if (captchaKey) {
        body.captcha_key = captchaKey;
        if (captchaRqtoken) body.captcha_rqtoken = captchaRqtoken;
      }
      pendingProfilePayload = body;
      showToast('Đang lưu hồ sơ lên Discord...');

      try {
        const res = await fetch('/api/discord/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await res.json();
        if (data && data.success) {
          closeDiscordCaptchaModal();
          closeDiscordProfileEditorModal();
          closeDiscordProfileModal();
          pendingProfilePayload = null;
          clientAvatarDataUri = '';
          clientBannerDataUri = '';
          showToast('Đã cập nhật hồ sơ Discord thành công!');
          await syncAccountsFromBackend();
        } else if (data && data.captcha_required) {
          openDiscordCaptchaModal(data);
        } else {
          showToast((data && data.message) || 'Không thể lưu hồ sơ Discord');
        }
      } catch (e) {
        showToast('Lỗi kết nối khi lưu hồ sơ Discord');
      }
    }

    let _activeCaptchaCallback = null;
    function openDiscordCaptchaModal(meta, onSolvedCallback = null) {
      _activeCaptchaCallback = typeof onSolvedCallback === 'function' ? onSolvedCallback : (tok, rq) => saveDiscordProfile(tok, rq);
      const modal = document.getElementById('dc-captcha-modal');
      const box = document.getElementById('dc-captcha-widget');
      const info = document.getElementById('dc-captcha-info');
      if (!modal || !box) return;
      modal.classList.remove('hidden');
      box.innerHTML = '';
      const sitekey = meta.captcha_sitekey || '';
      const service = (meta.captcha_service || 'hcaptcha').toLowerCase();
      const rqtoken = meta.captcha_rqtoken || '';
      if (info) {
        info.textContent = meta.message || (sitekey
          ? `Discord yêu cầu xác minh (${service}) trực tiếp trên trình duyệt để hoàn tất thao tác.`
          : 'Discord yêu cầu xác minh bảo mật trực tiếp trên web chính thức.');
      }
      if (!sitekey) return;

      const finishCaptcha = (token) => {
        if (_activeCaptchaCallback) _activeCaptchaCallback(token, rqtoken);
      };

      const renderWidget = () => {
        try {
          if (service === 'turnstile' && window.turnstile) {
            window.turnstile.render(box, {
              sitekey,
              callback: finishCaptcha
            });
          } else if (window.hcaptcha) {
            window.hcaptcha.render(box, {
              sitekey,
              rqdata: meta.captcha_rqdata || undefined,
              callback: finishCaptcha
            });
          }
        } catch (err) {
          box.innerHTML = '<div class="text-[11.5px] text-amber text-center">Không thể hiển thị widget trên domain này — vui lòng mở Discord chính thức ở link bên dưới.</div>';
        }
      };

      const scriptSrc = service === 'turnstile'
        ? 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        : 'https://js.hcaptcha.com/1/api.js?render=explicit';
      if ((service === 'turnstile' && window.turnstile) || (service !== 'turnstile' && window.hcaptcha)) {
        renderWidget();
      } else {
        const s = document.createElement('script');
        s.src = scriptSrc;
        s.async = true;
        s.onload = renderWidget;
        s.onerror = () => {
          box.innerHTML = '<div class="text-[11.5px] text-amber text-center">Trình duyệt chặn tải widget CAPTCHA bên thứ 3.</div>';
        };
        document.head.appendChild(s);
      }
    }

    function closeDiscordCaptchaModal() {
      const m = document.getElementById('dc-captcha-modal');
      if (m) m.classList.add('hidden');
    }

    async function loadOlderMessages() {
      const detailEl = document.getElementById('inbox-detail');
      if (detailEl && detailEl.dataset.noMoreOlder === '1') return;
      const chId = state.activeInboxId;
      const msgs = state.activeInboxMessages || [];
      if (!chId || !msgs.length) return;
      const firstId = msgs[0].id;
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/channel_messages/${chId}?before=${encodeURIComponent(firstId)}&account_id=${encodeURIComponent(accIdParam)}`);
        const data = await res.json();
        if (String(state.activeInboxId || '') !== String(chId)) return;
        if (data && data.success && Array.isArray(data.messages) && data.messages.length) {
          const existing = new Set(msgs.map(x => String(x.id)));
          const older = data.messages.filter(x => !existing.has(String(x.id)));
          if (older.length) {
            state.activeInboxMessages = [...older, ...msgs];
            renderInboxMessages(older, false, { preserveScroll: true, prependOnly: true });
          } else if (detailEl) {
            detailEl.dataset.noMoreOlder = '1';
          }
        } else {
          if (detailEl) detailEl.dataset.noMoreOlder = '1';
          showToast('Đã tải hết lịch sử tin nhắn.');
        }
      } catch (e) { }
    }

    async function pollActiveInboxChannel() {
      const reqChId = String(state.activeInboxId || '');
      if (state.workspace !== 'vault' || document.hidden || !reqChId) return;
      const msgs = state.activeInboxMessages || [];
      const realMsgs = msgs.filter(x => x.id && !String(x.id).startsWith('tmp_'));
      const lastId = realMsgs.length ? realMsgs[realMsgs.length - 1].id : '';
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const qs = lastId ? `after=${encodeURIComponent(lastId)}&account_id=${encodeURIComponent(accIdParam)}` : `account_id=${encodeURIComponent(accIdParam)}`;
        const res = await fetch(`/api/discord/channel_messages/${encodeURIComponent(reqChId)}?${qs}`);
        const data = await res.json();
        if (String(state.activeInboxId || '') !== reqChId) return;
        const typingEl = document.getElementById('inbox-typing-bar');
        if (typingEl) {
          const typers = (data && Array.isArray(data.typers)) ? data.typers : [];
          if (typers.length) {
            typingEl.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-teal animate-pulse"></span><span><strong>${escapeHtmlAi(typers.join(', '))}</strong> đang nhập tin nhắn...</span>`;
            typingEl.classList.remove('hidden');
          } else {
            typingEl.classList.add('hidden');
          }
        }
        const mergedIncoming = [
          ...(data && Array.isArray(data.messages) ? data.messages : []),
          ...(data && Array.isArray(data.ephemeral_messages) ? data.ephemeral_messages : [])
        ].filter(x => !x.channel_id || String(x.channel_id) === reqChId);
        if (data && data.success && mergedIncoming.length) {
          const existing = new Set((state.activeInboxMessages || []).map(x => String(x.id)));
          const fresh = mergedIncoming.filter(x => !existing.has(String(x.id)));
          if (fresh.length) {
            fresh.forEach(msg => upsertActiveInboxMessage({ ...msg, channel_id: reqChId }));
          }
        }
      } catch (e) { }
    }

    let _reactionPickerTargetMsgId = '';
    async function openDiscordReactionPicker(button, msgId, e) {
      if (e) e.stopPropagation();
      const picker = document.getElementById('dc-reaction-picker-popover');
      const searchInp = document.getElementById('dc-rp-search');
      if (!picker || !button) return;
      const sameBtn = !picker.classList.contains('hidden') && _reactionPickerTargetMsgId === String(msgId);
      if (sameBtn) { picker.classList.add('hidden'); return; }
      _reactionPickerTargetMsgId = String(msgId);
      const rect = button.getBoundingClientRect();
      const popW = Math.min(390, window.innerWidth - 20);
      const popH = 430;
      const left = Math.max(10, Math.min(window.innerWidth - popW - 10, rect.right - popW));
      const top = rect.top - popH - 10 > 12 ? (rect.top - popH - 10) : Math.min(window.innerHeight - popH - 10, rect.bottom + 8);
      picker.style.left = `${Math.round(left)}px`;
      picker.style.top = `${Math.round(top)}px`;
      picker.classList.remove('hidden');
      if (searchInp) searchInp.value = '';

      if (!cachedAllEmojiGroups || !cachedAllEmojiGroups.length) {
        const mainAcc = getMainAccount();
        const accParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
        const gid = state.activeGuildId || '';
        const gq = gid ? `guild_id=${encodeURIComponent(gid)}&` : '';
        try {
          const r = await fetch(`/api/discord/all_emojis?${gq}account_id=${encodeURIComponent(accParam)}`);
          const d = await r.json();
          if (d && d.success) {
            if (typeof d.has_nitro === 'boolean') state.hasNitro = d.has_nitro;
            if (Array.isArray(d.groups)) cachedAllEmojiGroups = d.groups;
          }
        } catch (err) { }
      }
      renderReactionPickerBody('');
      if (searchInp) setTimeout(() => searchInp.focus(), 20);
      refreshIcons();
    }

    function renderReactionPickerBody(q = '') {
      const body = document.getElementById('dc-rp-body');
      if (!body) return;
      const needle = (q || '').trim().toLowerCase();
      const hasNitro = isUserNitro();
      const guildId = state.activeGuildId || '';
      const recent = getRecentEmojiList().filter(rc => !needle || (rc.name || '').toLowerCase().includes(needle) || (rc.emoji || '').includes(needle));
      const railCats = `<button type="button" onclick="document.getElementById('rp-sec-recent')?.scrollIntoView({behavior:'smooth'})" title="Thường được sử dụng" class="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center text-[#B5BAC1] shrink-0"><i data-lucide="clock" class="w-4 h-4"></i></button>` +
        DISCORD_EMOJI_CATALOG.map(c => `<button type="button" onclick="document.getElementById('rp-cat-${c.id}')?.scrollIntoView({behavior:'smooth'})" title="${escapeHtmlAi(c.label)}" class="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center text-[14px] shrink-0">${c.icon}</button>`).join('');
      const railServers = (cachedAllEmojiGroups || []).map(g => {
        const srvLocked = !hasNitro && (!guildId || String(g.guild_id) !== String(guildId));
        return `
          <button type="button" onclick="document.getElementById('rp-srv-${escapeHtmlAi(g.guild_id)}')?.scrollIntoView({behavior:'smooth'})" title="${escapeHtmlAi(g.guild_name)}"
            class="relative w-7 h-7 rounded-full overflow-visible bg-white/10 hover:bg-white/20 flex items-center justify-center text-[9px] font-bold text-zinc-300 shrink-0">
            ${g.guild_icon ? `<img src="${g.guild_icon}" class="w-full h-full rounded-full object-cover" />` : escapeHtmlAi((g.guild_name || 'S').slice(0, 2))}
            ${srvLocked ? `<span class="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#1E1F22] border border-white/20 flex items-center justify-center"><i data-lucide="lock" class="w-2 h-2 text-white"></i></span>` : ''}
          </button>`;
      }).join('');

      const recentSec = recent.length ? `
        <div id="rp-sec-recent">
          <div class="text-[11px] font-bold uppercase tracking-wider text-[#B5BAC1] mb-1.5 flex items-center gap-1"><i data-lucide="clock" class="w-3.5 h-3.5"></i><span>Thường được sử dụng</span></div>
          <div class="grid grid-cols-8 gap-1">${recent.slice(0, 24).map(rc => `
            <button type="button" data-key="${escapeHtmlAi(rc.key)}" data-emoji="${escapeHtmlAi(rc.emoji)}" data-name="${escapeHtmlAi(rc.name)}" data-url="${escapeHtmlAi(rc.url || '')}"
              onmouseenter="document.getElementById('dc-rp-hover-label').textContent=':' + this.dataset.name + ':'"
              onclick="selectReactionFromPicker({key:this.dataset.key, emoji:this.dataset.emoji, name:this.dataset.name, url:this.dataset.url})"
              class="w-8 h-8 rounded-[6px] hover:bg-white/15 flex items-center justify-center text-[19px]">
              ${rc.url ? `<img src="${escapeHtmlAi(rc.url)}" alt="${escapeHtmlAi(rc.name)}" class="w-6 h-6 object-contain" />` : escapeHtmlAi(rc.emoji)}
            </button>`).join('')}
          </div>
        </div>` : '';

      const unlockedRpServers = [];
      const lockedRpServers = [];
      (cachedAllEmojiGroups || []).forEach(grp => {
        const ems = (grp.emojis || []).filter(em => !needle || (em.name || '').toLowerCase().includes(needle)).slice(0, 42);
        if (!ems.length) return;
        const isOtherSrv = !guildId || String(grp.guild_id) !== String(guildId);
        const allSrvLocked = !hasNitro && isOtherSrv;
        const sec = `
          <div id="rp-srv-${escapeHtmlAi(grp.guild_id)}">
            <div class="text-[11px] font-bold uppercase tracking-wider ${allSrvLocked ? 'text-white' : 'text-[#B5BAC1]'} mb-1.5">${escapeHtmlAi(grp.guild_name)}</div>
            <div class="grid grid-cols-8 gap-1">${ems.map(em => {
          const apiKey = `${em.name}:${em.id}`;
          const emLocked = !hasNitro && (isOtherSrv || Boolean(em.animated));
          return `<button type="button" data-key="${escapeHtmlAi(apiKey)}" data-name="${escapeHtmlAi(em.name)}" data-url="${escapeHtmlAi(em.url)}"
                onmouseenter="document.getElementById('dc-rp-hover-label').textContent=':' + this.dataset.name + ':'"
                onclick="${emLocked ? "promptNitroRequired('emoji')" : "selectReactionFromPicker({key:this.dataset.key, emoji:':' + this.dataset.name + ':', name:this.dataset.name, url:this.dataset.url})"}"
                class="relative w-8 h-8 rounded-[6px] ${emLocked ? 'opacity-55 hover:opacity-90' : 'hover:bg-white/15'} flex items-center justify-center p-1">
                <img src="${em.url}" alt="${escapeHtmlAi(em.name)}" class="w-6 h-6 object-contain" loading="lazy" />
                ${emLocked ? `<span class="absolute inset-0 flex items-center justify-center bg-black/35 rounded-[6px]"><i data-lucide="lock" class="w-3 h-3 text-white"></i></span>` : ''}
              </button>`;
        }).join('')}</div>
          </div>`;
        if (allSrvLocked) lockedRpServers.push(sec);
        else unlockedRpServers.push(sec);
      });

      const lockedRpBox = lockedRpServers.length ? `
        <div class="relative rounded-xl bg-gradient-to-b from-[#49328F]/85 via-[#383F96]/85 to-[#253B8B]/85 p-2.5 border border-[#5865F2]/30 space-y-3">
          <div class="flex justify-center -mt-5 mb-1"><span class="w-7 h-7 rounded-full bg-[#1E1F22] border border-white/15 flex items-center justify-center text-white shadow"><i data-lucide="lock" class="w-3.5 h-3.5"></i></span></div>
          ${lockedRpServers.join('')}
          <div class="sticky bottom-0 px-3 py-2 rounded-lg bg-[#111214]/90 border border-white/10 flex items-center justify-between gap-2 backdrop-blur-md">
            <span class="text-[11.5px] font-medium text-white">Mở khóa mọi emoji với <span class="text-[#99AAFF] font-semibold">Nitro</span></span>
            <button type="button" onclick="document.getElementById('dc-reaction-picker-popover').classList.add('hidden'); openDiscordSpecialView('nitro')" class="px-3 h-7 rounded-md bg-white text-[#1E1F22] hover:bg-zinc-100 text-[11.5px] font-bold shrink-0">Lấy Nitro</button>
          </div>
        </div>` : '';

      const uniSections = DISCORD_EMOJI_CATALOG.map(cat => {
        const list = cat.emojis.filter(em => !needle || cat.label.toLowerCase().includes(needle) || em.includes(needle));
        if (!list.length) return '';
        return `
          <div id="rp-cat-${cat.id}">
            <div class="text-[11px] font-bold uppercase tracking-wider text-[#B5BAC1] mb-1.5">${escapeHtmlAi(cat.label)}</div>
            <div class="grid grid-cols-8 gap-1">${list.map(em => `
              <button type="button" data-emoji="${em}"
                onmouseenter="document.getElementById('dc-rp-hover-label').textContent=this.dataset.emoji"
                onclick="selectReactionFromPicker({key:this.dataset.emoji, emoji:this.dataset.emoji, name:this.dataset.emoji, url:''})"
                class="w-8 h-8 rounded-[6px] hover:bg-white/15 text-[19px] leading-none flex items-center justify-center">${em}</button>`).join('')}
            </div>
          </div>`;
      }).filter(Boolean).join('');

      body.innerHTML = `
        <div class="w-11 border-r border-white/[0.06] bg-[#1E1F22] py-2 flex flex-col items-center gap-1.5 overflow-y-auto dc-scrollbar shrink-0">
          ${railCats}
          ${railServers ? '<div class="w-5 h-px bg-white/10 my-0.5"></div>' + railServers : ''}
        </div>
        <div class="flex-1 min-w-0 p-2.5 overflow-y-auto dc-scrollbar space-y-3">
          ${recentSec}
          ${unlockedRpServers.join('')}
          ${uniSections}
          ${lockedRpBox}
        </div>`;
      refreshIcons();
    }

    function selectReactionFromPicker(item) {
      document.getElementById('dc-reaction-picker-popover')?.classList.add('hidden');
      if (!_reactionPickerTargetMsgId) return;
      reactInboxMessage(_reactionPickerTargetMsgId, item.key, false, item);
    }

    function toggleInboxReactionPicker(button) {
      const row = button.closest('[data-msg-id]');
      openDiscordReactionPicker(button, row ? row.dataset.msgId : '', null);
    }

    function toggleInboxMsgMoreMenu(button) {
      const menu = button.closest('.relative')?.querySelector('.dc-msg-more-menu');
      if (!menu) return;
      const opening = menu.classList.contains('hidden');
      document.querySelectorAll('.dc-msg-reaction-menu, .dc-msg-more-menu').forEach(item => item.classList.add('hidden'));
      if (opening) menu.classList.remove('hidden');
    }

    async function copyInboxMessageValue(value, label) {
      try {
        await navigator.clipboard.writeText(value);
        showToast(`${label} đã được sao chép.`);
      } catch (err) {
        showToast(`Không thể sao chép ${label.toLowerCase()}.`, 'error');
      }
    }

    function copyInboxMessageId(msgId) {
      return copyInboxMessageValue(String(msgId), 'ID tin nhắn');
    }

    function copyInboxMessageLink(msgId) {
      const guildId = state.activeGuildId || '@me';
      const url = `https://discord.com/channels/${encodeURIComponent(guildId)}/${encodeURIComponent(state.activeInboxId)}/${encodeURIComponent(msgId)}`;
      return copyInboxMessageValue(url, 'Liên kết tin nhắn');
    }

    async function reactInboxMessage(msgId, emoji, isMe, meta = null) {
      const chId = state.activeInboxId;
      if (!chId) return;
      if (!isMe) {
        recordRecentEmoji({
          key: String(emoji),
          emoji: (meta && meta.emoji) || String(emoji),
          name: (meta && meta.name) || String(emoji),
          url: (meta && meta.url) || ''
        });
      }
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/react/${chId}/${msgId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ emoji, remove: Boolean(isMe), account_id: accIdParam })
        });
        const data = await res.json();
        if (data && data.success) {
          const msgs = state.activeInboxMessages || [];
          const tgt = msgs.find(m => String(m.id) === String(msgId));
          if (tgt) {
            tgt.reactions = tgt.reactions || [];
            const ex = tgt.reactions.find(r => r.emoji === emoji || r.key === emoji);
            if (isMe && ex) {
              ex.count = Math.max(0, ex.count - 1);
              ex.me = false;
              if (ex.count === 0) tgt.reactions = tgt.reactions.filter(r => r.count > 0);
            } else if (!isMe) {
              if (ex) { ex.count += 1; ex.me = true; }
              else tgt.reactions.push({ emoji: (meta && meta.emoji) || emoji, key: emoji, count: 1, me: true });
            }
            const row = Array.from(document.querySelectorAll('.dc-msg-row'))
              .find(item => String(item.dataset.msgId) === String(msgId));
            const reactionEl = row && row.querySelector('[data-msg-reactions]');
            if (reactionEl) reactionEl.outerHTML = renderInboxReactionButtons(msgId, tgt.reactions);
          }
        } else showToast(data.message || 'Không thả reaction được');
      } catch (e) { }
    }

    async function deleteInboxMessage(msgId) {
      const chId = state.activeInboxId;
      if (!chId) return;
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/message/${chId}/${msgId}?account_id=${encodeURIComponent(accIdParam)}`, { method: 'DELETE' });
        const data = await res.json();
        if (data && data.success) {
          showToast('Đã xoá tin nhắn.');
          await selectInboxThread(chId);
        } else showToast(data.message || 'Không xoá được tin nhắn');
      } catch (e) { }
    }

    async function editInboxMessage(msgId, oldContent) {
      const next = prompt('Sửa nội dung tin nhắn:', oldContent || '');
      if (next === null || !next.trim() || next.trim() === oldContent) return;
      const chId = state.activeInboxId;
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/message/${chId}/${msgId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: next.trim(), account_id: accIdParam })
        });
        const data = await res.json();
        if (data && data.success) {
          showToast('Đã sửa tin nhắn.');
          await selectInboxThread(chId);
        } else showToast(data.message || 'Không sửa được tin nhắn');
      } catch (e) { }
    }

    let _inboxSelectSeq = 0;
    async function selectInboxThread(id) {
      const seq = ++_inboxSelectSeq;
      const strId = String(id);
      const detailResetEl = document.getElementById('inbox-detail');
      if (detailResetEl) delete detailResetEl.dataset.noMoreOlder;
      state.activeInboxId = strId;
      syncInboxComposerPermission(strId);
      state.activeSpecialView = null;
      setDiscordCenterViewMode('chat');
      document.querySelectorAll('.dm-nav-btn').forEach(b => b.classList.remove('bg-white/10'));
      toggleVoiceStageView(false);
      const item = state.inbox.find((m) => String(m.id) === strId);
      if (item) item.unread = false;
      const titleEl = document.getElementById('inbox-active-title');
      const replyInp = document.getElementById('inbox-reply-input');
      const callBtn = document.getElementById('inbox-call-voice-btn');
      const vidBtn = document.getElementById('inbox-call-video-btn');
      if (callBtn) callBtn.classList.toggle('hidden', Boolean(state.activeGuildId));
      if (vidBtn) vidBtn.classList.toggle('hidden', Boolean(state.activeGuildId));
      if (titleEl) {
        if (state.activeGuildId && state.activeGuildChannelName) {
          titleEl.innerHTML = `<span class="text-[#80848E] text-[18px] font-normal">#</span><span class="truncate">${escapeHtmlAi(state.activeGuildChannelName)}</span>`;
        } else if (item) {
          titleEl.innerHTML = `
            <div class="relative w-6 h-6 shrink-0">
              <img src="${item.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-6 h-6 rounded-full object-cover" />
              ${item.type === 'dm' ? renderDiscordStatusBadge(item.status, item.mobile, '#313338', 9) : ''}
            </div>
            <span class="truncate">${escapeHtmlAi(item.from)}</span>`;
        }
      }
      if (replyInp) {
        if (state.activeGuildId && state.activeGuildChannelName) replyInp.placeholder = `Nhắn #${state.activeGuildChannelName}`;
        else if (item) replyInp.placeholder = `Nhắn @${item.from}`;
        else replyInp.placeholder = 'Nhắn tin vào kênh...';
      }
      if (!state.activeGuildId) renderInbox();

      // 0ms SWR Cache Hit (hiển thị ngay lập tức không đợi mạng)
      const cachedMsgs = channelMsgCache.get(strId);
      if (cachedMsgs) {
        state.activeInboxMessages = cachedMsgs.slice(-120);
        renderInboxMessages(state.activeInboxMessages, false);
      } else {
        const detailEl = document.getElementById('inbox-detail');
        if (detailEl) detailEl.innerHTML = `<div class="text-[11.5px] text-muted text-center py-10">Đang tải tin nhắn...</div>`;
      }

      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';

      if (item && item.lastMessageId) {
        fetch('/api/discord/ack_channel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel_id: strId, message_id: item.lastMessageId, account_id: accIdParam })
        }).catch(() => { });
      }

      try {
        const res = await fetch(`/api/discord/channel_messages/${strId}?account_id=${encodeURIComponent(accIdParam)}`);
        const data = await res.json();
        if (seq !== _inboxSelectSeq || String(state.activeInboxId || '') !== strId) return;
        if (data && data.success && Array.isArray(data.messages)) {
          const ephs = (Array.isArray(data.ephemeral_messages) ? data.ephemeral_messages : [])
            .filter(e => !e.channel_id || String(e.channel_id) === strId);
          const seenIds = new Set(data.messages.map(m => String(m.id)));
          const merged = [...data.messages, ...ephs.filter(e => !seenIds.has(String(e.id)))];
          merged.forEach(_cacheMessageMentions);
          const capped = merged.slice(-120);
          _lruSet(channelMsgCache, strId, capped, CACHE_MAX_CH);
          state.activeInboxMessages = capped;
          const aiPanel = document.getElementById('inbox-ai-panel');
          if (aiPanel) aiPanel.classList.add('hidden');
          renderInboxMessages(capped, false);
        } else if (!cachedMsgs) {
          const detailEl = document.getElementById('inbox-detail');
          if (detailEl) detailEl.innerHTML = `<div class="text-[12px] text-rose text-center py-10">${escapeHtmlAi((data && data.message) || 'Không thể tải tin nhắn kênh này (thiếu quyền hoặc lỗi API).')}</div>`;
        }
      } catch (err) {
        console.warn('Fetch channel messages note:', err);
        if (!cachedMsgs) {
          const detailEl = document.getElementById('inbox-detail');
          if (detailEl) detailEl.innerHTML = `<div class="text-[12px] text-rose text-center py-10">Lỗi kết nối khi tải tin nhắn kênh.</div>`;
        }
      }
    }

    async function readAllDiscord(scope = 'all') {
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const labelMap = {
        dm_group: 'DM & Nhóm chat',
        guilds: 'tất cả Server',
        all: 'toàn bộ DM, Nhóm & Server'
      };
      showToast(`Đang đánh dấu đã đọc ${labelMap[scope] || 'tất cả'} (theo read.py)...`);
      try {
        const res = await fetch('/api/discord/read_all', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scope, account_id: accIdParam })
        });
        const data = await res.json();
        if (data && data.success) {
          if (scope !== 'guilds') {
            state.inbox.forEach(m => {
              if (scope === 'all' || scope === 'dm_group' || (scope === 'dms' && m.type === 'dm') || (scope === 'groups' && m.type === 'group')) {
                m.unread = false;
              }
            });
            renderInbox();
          }
          showToast(data.message || 'Đã đánh dấu đã đọc thành công!');
        } else {
          showToast(data.message || 'Lỗi đánh dấu đã đọc');
        }
      } catch (err) {
        showToast('Lỗi kết nối khi gọi Read All');
      }
    }

    async function sendInboxReply(captchaKey = '', captchaRqtoken = '', retryText = '') {
      const inp = document.getElementById('inbox-reply-input');
      if (inp && inp.disabled) {
        showToast(document.getElementById('inbox-composer-area')?.title || 'Bạn không có quyền gửi tin trong kênh này.');
        return;
      }
      const fileInp = document.getElementById('inbox-file-input');
      const txt = retryText || (inp ? inp.value.trim() : '');
      const upFile = (!retryText && fileInp && fileInp.files && fileInp.files[0]) || null;
      if (!txt && !upFile) return;
      const activeId = state.activeInboxId;
      if (!activeId) {
        showToast('Vui lòng chọn một cuộc trò chuyện hoặc kênh để gửi tin');
        return;
      }
      if (inp && !retryText) inp.value = '';
      document.getElementById('inbox-mention-popover')?.classList.add('hidden');
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const replyIdSnapshot = state.replyToMessageId || '';
      if (!retryText) cancelInboxReply();

      // 0ms Optimistic UI render ngay lập tức không chờ server hay hiện toast delay!
      const tmpId = `tmp_${Date.now()}`;
      if (!upFile && txt && !retryText) {
        const myProf = state.myDiscordProfile || {};
        const optMsg = {
          id: tmpId,
          channel_id: String(activeId),
          pending: true,
          content: txt,
          author_name: myProf.global_name || myProf.username || mainAcc?.name || SERVER_CONTEXT.discordUsername || 'Bạn',
          author_id: myProf.id || mainAcc?.discord_id || SERVER_CONTEXT.discordId || '',
          author_avatar: myProf.avatar_url || myProf.avatar || mainAcc?.avatar || SERVER_CONTEXT.discordAvatar || '',
          author_decoration: myProf.avatar_decoration_url || mainAcc?.avatar_decoration || '',
          author_clan: myProf.clan_tag || '',
          timestamp: new Date().toISOString(),
          attachments: [], embeds: [], components: [], reactions: []
        };
        state.activeInboxMessages = [...(state.activeInboxMessages || []), optMsg].slice(-120);
        renderInboxMessages([optMsg], true);
      }

      try {
        let res;
        if (upFile) {
          const fd = new FormData();
          fd.append('channel_id', String(activeId));
          fd.append('content', txt);
          fd.append('account_id', accIdParam);
          if (replyIdSnapshot) fd.append('reply_to_id', replyIdSnapshot);
          fd.append('file', upFile);
          res = await fetch('/api/discord/send_message', { method: 'POST', body: fd });
        } else {
          res = await fetch('/api/discord/send_message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              channel_id: String(activeId),
              content: txt,
              account_id: accIdParam,
              reply_to_id: replyIdSnapshot,
              captcha_key: captchaKey,
              captcha_rqtoken: captchaRqtoken
            })
          });
        }
        const data = await res.json();
        if (data && data.success) {
          closeDiscordCaptchaModal();
          clearInboxFile();
          if (data.data && String(state.activeInboxId) === String(activeId)) {
            upsertActiveInboxMessage({ ...data.data, channel_id: String(activeId) }, tmpId);
          }
        } else if (data && data.captcha_required) {
          state.activeInboxMessages = (state.activeInboxMessages || []).filter(x => String(x.id) !== tmpId);
          renderInboxMessages(state.activeInboxMessages, false);
          openDiscordCaptchaModal(data, (tok, rq) => sendInboxReply(tok, rq, txt));
        } else {
          state.activeInboxMessages = (state.activeInboxMessages || []).filter(x => String(x.id) !== tmpId);
          renderInboxMessages(state.activeInboxMessages, false);
          showToast(data.message || 'Lỗi gửi tin nhắn');
        }
      } catch (err) {
        state.activeInboxMessages = (state.activeInboxMessages || []).filter(x => String(x.id) !== tmpId);
        renderInboxMessages(state.activeInboxMessages, false);
        showToast('Lỗi gửi tin nhắn');
      }
    }

    /* ---------- SIMULATOR STATUS CYCLING ---------- */
    function cycleSimStatus() {
      state.simStatusIdx = (state.simStatusIdx + 1) % SIM_STATUSES.length;
      renderSimulator();
    }

