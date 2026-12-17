    /* ---------- ULTRA-FAST SWR CACHES (RAM-OPTIMIZED) + FOLDERS + ACTIVITIES ---------- */
    const channelMsgCache = new Map();
    const guildChCache = new Map();
    const userProfileCache = new Map();
    const CACHE_MAX_CH = 15;
    const CACHE_MAX_GUILDS = 20;
    const CACHE_MAX_PROFILES = 25;
    state.expandedFolders = state.expandedFolders || {};
    state.collapsedCats = state.collapsedCats || {};
    state.guildMembers = state.guildMembers || [];
    state.guildRoles = state.guildRoles || [];
    state.guildRolesMap = state.guildRolesMap || {};
    state.guildCommands = state.guildCommands || [];
    state.myDiscordProfile = state.myDiscordProfile || {};
    state.hasNitro = state.hasNitro || false;
    state.userNameCache = state.userNameCache || {};

    function isUserNitro() {
      const pt = Number((state.myDiscordProfile || {}).premium_type || 0);
      return Boolean(state.hasNitro || pt > 0);
    }

    function promptNitroRequired(kind = 'emoji') {
      const msgMap = {
        emoji: 'Cần Discord Nitro để dùng emoji động hoặc emoji từ máy chủ khác!',
        sticker: 'Cần Discord Nitro để dùng Sticker từ máy chủ khác!',
        soundboard: 'Cần Discord Nitro để phát Soundboard từ máy chủ khác!'
      };
      showToast(msgMap[kind] || msgMap.emoji);
    }

    function _updateSearchBarPlaceholder() {
      const sInp = document.getElementById('inbox-msg-search');
      if (!sInp) return;
      if (state.activeGuildId) {
        const gObj = (state.guilds || []).find(g => String(g.id) === String(state.activeGuildId));
        sInp.placeholder = gObj ? `Tìm kiếm ${gObj.name}` : 'Tìm kiếm máy chủ';
      } else {
        sInp.placeholder = 'Tìm kiếm';
      }
    }
    state.voiceChatMessages = state.voiceChatMessages || [];
    state.voiceChatChannelId = state.voiceChatChannelId || null;
    if (state.voiceGridMode === undefined) state.voiceGridMode = true;
    if (state.voiceShowNoVideo === undefined) state.voiceShowNoVideo = true;
    if (state.voiceShowMsgPreview === undefined) state.voiceShowMsgPreview = true;
    const inviteInfoCache = new Map();

    function cacheDiscordUserName(uid, name) {
      const id = String(uid || '').trim();
      const nm = String(name || '').trim();
      if (id && nm && !/^\d{15,22}$/.test(nm)) state.userNameCache[id] = nm;
    }

    function getRecentEmojiList() {
      const defaults = [
        { key: '😂', emoji: '😂', name: 'joy', url: '', count: 3 },
        { key: '👍', emoji: '👍', name: 'thumbsup', url: '', count: 2 },
        { key: '✅', emoji: '✅', name: 'white_check_mark', url: '', count: 1 }
      ];
      try {
        const raw = JSON.parse(localStorage.getItem('dipre_recent_emojis') || 'null');
        if (Array.isArray(raw) && raw.length) return raw;
      } catch (e) { }
      return defaults;
    }

    function getTopRecentEmojis(n = 3) {
      const list = [...getRecentEmojiList()].sort((a, b) => (b.count || 0) - (a.count || 0));
      const base = getRecentEmojiList();
      const seen = new Set(list.map(x => x.key));
      ['😂', '👍', '✅'].forEach(e => {
        if (!seen.has(e)) list.push({ key: e, emoji: e, name: e, url: '', count: 0 });
      });
      return list.slice(0, n);
    }

    function recordRecentEmoji(item) {
      const key = String(item?.key || item?.emoji || '').trim();
      if (!key) return;
      const list = getRecentEmojiList().filter(x => x.key !== key);
      const prev = getRecentEmojiList().find(x => x.key === key);
      list.unshift({
        key,
        emoji: item.emoji || key,
        name: item.name || item.emoji || key,
        url: item.url || '',
        count: (prev ? (prev.count || 0) : 0) + 1
      });
      try { localStorage.setItem('dipre_recent_emojis', JSON.stringify(list.slice(0, 24))); } catch (e) { }
    }

    function mountNameplateVideo(btn) {
      if (!btn || !btn.dataset.npVideo || btn.querySelector('video.np-vid')) return;
      const vid = document.createElement('video');
      vid.src = btn.dataset.npVideo;
      vid.autoplay = true;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.className = 'np-vid absolute inset-0 w-full h-full object-cover pointer-events-none opacity-55';
      btn.insertBefore(vid, btn.firstChild);
    }

    function unmountNameplateVideo(btn) {
      if (!btn || btn.dataset.npActive === '1') return;
      const vid = btn.querySelector('video.np-vid');
      if (vid) {
        try { vid.pause(); vid.removeAttribute('src'); vid.load(); } catch (e) { }
        vid.remove();
      }
    }

    function _renderProfileEffectHtml(effData, cls = 'opacity-85') {
      if (!effData) return '';
      const url = effData.intro || effData.loop || effData.reduced || effData.thumbnail || '';
      if (!url) return '';
      return `<img src="${url}" alt="Profile Effect" class="dc-dm-profile-effect absolute inset-0 w-full h-full object-cover object-top pointer-events-none select-none z-[12] ${cls}" loading="lazy" />`;
    }

    function _renderProfileFrameHtml(frameData) {
      if (!frameData) return '';
      const layers = Array.isArray(frameData.layers) && frameData.layers.length
        ? frameData.layers
        : ((frameData.animated_url || frameData.static_url)
          ? [{ src: frameData.animated_url || frameData.static_url, order: 1 }]
          : []);
      if (!layers.length) return '';
      const ovTop = Math.min(56, Math.max(10, Number(frameData.overflow_top || 18)));
      const ovSide = Math.min(32, Math.max(8, Number(frameData.overflow_horizontal || 12)));
      const ovBot = Math.min(32, Math.max(8, Number(frameData.overflow_bottom || 12)));
      return layers.map((ly, idx) => {
        const u = ly.src || ly.static_src || '';
        if (!u) return '';
        return `<img src="${u}" alt="Profile Frame" class="dc-profile-frame-layer absolute pointer-events-none select-none" style="z-index:${30 + idx}; left:-${ovSide}px; right:-${ovSide}px; top:-${ovTop}px; bottom:-${ovBot}px; width:calc(100% + ${ovSide * 2}px); height:calc(100% + ${ovTop + ovBot}px); object-fit:fill;" loading="lazy" />`;
      }).join('');
    }

    function _getProfileBorderStyle(themeColors, frameData) {
      if (Array.isArray(themeColors) && themeColors.length === 2) {
        const c0 = '#' + Number(themeColors[0]).toString(16).padStart(6, '0');
        const c1 = '#' + Number(themeColors[1]).toString(16).padStart(6, '0');
        return `background:linear-gradient(180deg, ${c0} 0%, ${c1} 100%);`;
      }
      if (frameData && (frameData.animated_url || frameData.static_url || (frameData.layers || []).length)) {
        return 'background:linear-gradient(180deg, rgba(139,92,246,0.85) 0%, rgba(56,189,248,0.75) 100%);';
      }
      return 'background:#2B2D31;';
    }

    function applyMyDockBranding(p) {
      if (!p) return;
      const npVid = document.getElementById('inbox-dock-np-video');
      const npImg = document.getElementById('inbox-dock-np-img');
      const bnrTint = document.getElementById('inbox-dock-banner-tint');
      const avImg = document.getElementById('inbox-dock-avatar-img');
      const avFb = document.getElementById('inbox-dock-avatar-fallback');
      const decImg = document.getElementById('inbox-dock-dec-img');
      const uname = document.getElementById('inbox-dock-username');
      const npVUrl = p.nameplate_video || '';
      const npSUrl = p.nameplate_static || p.nameplate || '';
      if (npVid) {
        if (npVUrl) {
          if (npVid.src !== npVUrl) npVid.src = npVUrl;
          npVid.classList.remove('hidden');
        } else {
          npVid.classList.add('hidden');
        }
      }
      if (npImg) {
        if (npSUrl) { npImg.src = npSUrl; npImg.classList.remove('hidden'); }
        else npImg.classList.add('hidden');
      }
      const bnrUrl = p.banner_url || p.banner || '';
      if (bnrTint && bnrUrl && !npVUrl && !npSUrl) {
        bnrTint.style.backgroundImage = `url("${bnrUrl}")`;
      }
      const avUrl = p.avatar_url || p.avatar || '';
      if (avImg && avUrl) {
        avImg.src = avUrl; avImg.classList.remove('hidden');
        if (avFb) avFb.classList.add('hidden');
      }
      const decUrl = p.avatar_decoration_url || p.decoration || '';
      if (decImg) {
        if (decUrl) { decImg.src = decUrl; decImg.classList.remove('hidden'); }
        else decImg.classList.add('hidden');
      }
      const dName = p.global_name || p.username || '';
      if (uname && dName) uname.textContent = dName;

      // Sync Rich Floating Profile Popover (#inbox-status-popover) + Nitro Border + Badges + Profile Effect + Frame
      const popOuter = document.getElementById('inbox-status-popover');
      const cardTint = document.getElementById('dock-card-tint');
      const cEff = document.getElementById('dock-card-effect-img');
      const cFrame = document.getElementById('dock-card-frame-layers');
      const cBnr = document.getElementById('dock-card-banner');
      const cAv = document.getElementById('dock-card-avatar');
      const cDec = document.getElementById('dock-card-dec');
      const cBadges = document.getElementById('dock-card-badges');
      const cName = document.getElementById('dock-card-display-name');
      const cUser = document.getElementById('dock-card-username');
      const cClan = document.getElementById('dock-card-clan-badge');
      const cBio = document.getElementById('dock-card-bio');
      if (popOuter) {
        if (Array.isArray(p.theme_colors) && p.theme_colors.length === 2) {
          const c0 = '#' + Number(p.theme_colors[0]).toString(16).padStart(6, '0');
          const c1 = '#' + Number(p.theme_colors[1]).toString(16).padStart(6, '0');
          popOuter.style.background = `linear-gradient(180deg, ${c0} 0%, ${c1} 100%)`;
          if (cardTint) cardTint.style.background = `linear-gradient(180deg, ${c0}38 0%, ${c1}26 100%)`;
        } else if (p.profile_frame_data || p.profile_effect_data) {
          popOuter.style.background = 'linear-gradient(180deg, rgba(139,92,246,0.85) 0%, rgba(56,189,248,0.75) 100%)';
          if (cardTint) cardTint.style.background = '';
        } else {
          popOuter.style.background = '#3F4147';
          if (cardTint) cardTint.style.background = '';
        }
      }
      if (cFrame) cFrame.innerHTML = _renderProfileFrameHtml(p.profile_frame_data);
      if (cBadges) {
        const bList = Array.isArray(p.badges) ? p.badges : [];
        if (bList.length) {
          cBadges.innerHTML = bList.map(b => `<img src="${b.url}" title="${escapeHtmlAi(b.description || '')}" class="w-[18px] h-[18px] object-contain" loading="lazy" />`).join('');
          cBadges.classList.remove('hidden');
          cBadges.classList.add('inline-flex');
        } else {
          cBadges.classList.add('hidden');
          cBadges.classList.remove('inline-flex');
        }
      }
      const effData = p.profile_effect_data;
      if (cEff) {
        const effUrl = effData ? (effData.intro || effData.loop || effData.reduced || '') : '';
        if (effUrl) { cEff.src = effUrl; cEff.classList.remove('hidden'); }
        else cEff.classList.add('hidden');
      }
      if (cBnr) {
        if (bnrUrl) cBnr.style.backgroundImage = `url("${bnrUrl}")`;
        else if (p.banner_color) cBnr.style.background = p.banner_color;
      }
      if (cAv && avUrl) cAv.src = avUrl;
      if (cDec) {
        if (decUrl) { cDec.src = decUrl; cDec.classList.remove('hidden'); }
        else cDec.classList.add('hidden');
      }
      if (cName && dName) cName.textContent = dName;
      if (cUser && p.username) cUser.textContent = p.username;
      if (cClan) {
        if (p.clan_tag) { cClan.textContent = p.clan_tag; cClan.classList.remove('hidden'); }
        else cClan.classList.add('hidden');
      }
      if (cBio && p.bio !== undefined) cBio.textContent = p.bio || 'DIPRE Studio Member';
      if (typeof renderSimulator === 'function') renderSimulator();
    }

    async function syncMyDiscordDockProfile() {
      try {
        const mainAcc = getMainAccount();
        const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
        const res = await fetch(`/api/discord/profile?account_id=${encodeURIComponent(accIdParam)}`);
        const data = await res.json();
        if (data && data.success && data.profile) {
          state.myDiscordProfile = { ...(state.myDiscordProfile || {}), ...data.profile };
          applyMyDockBranding(state.myDiscordProfile);
        }
      } catch (e) { }
    }

    function copyMyDiscordId() {
      const id = (state.myDiscordProfile && state.myDiscordProfile.id) || SERVER_CONTEXT.discordId || '';
      if (!id) { showToast('Chưa có ID Discord.'); return; }
      navigator.clipboard.writeText(String(id)).then(() => showToast(`Đã chép ID: ${id}`));
    }

    function _lruSet(map, key, val, limit) {
      if (map.has(key)) map.delete(key);
      map.set(key, val);
      if (map.size > limit) {
        const oldestKey = map.keys().next().value;
        map.delete(oldestKey);
      }
    }

    function toggleGuildFolder(folderId) {
      const fid = String(folderId);
      state.expandedFolders[fid] = !state.expandedFolders[fid];
      renderInboxRail();
    }

    function toggleGuildCategory(catName) {
      const k = String(catName || '');
      state.collapsedCats[k] = !state.collapsedCats[k];
      renderGuildChannelsList();
    }

    function _renderGuildBtnHtml(g) {
      const active = String(g.id) === String(state.activeGuildId);
      const init = (g.name || 'S').slice(0, 2).toUpperCase();
      return `
        <div class="dc-rail-item ${active ? 'is-active' : ''}">
          <span class="dc-rail-pill"></span>
          <button onclick="selectInboxGuild('${g.id}')" oncontextmenu="openServerContextMenu('${g.id}', event, 'rail')" title="${escapeHtmlAi(g.name)}"
            class="w-12 h-12 overflow-hidden flex items-center justify-center text-[12px] font-bold transition-all shrink-0 ${active ? 'rounded-[14px] bg-[#5865F2] text-white' : 'rounded-[16px] hover:rounded-[12px] bg-[#313338] text-zinc-300 hover:bg-[#5865F2] hover:text-white'}">
            ${g.icon ? `<img src="${g.icon}" class="w-full h-full object-cover" loading="lazy" onerror="this.style.display='none'" />` : init}
          </button>
        </div>
      `;
    }

    function renderInboxRail() {
      const dmWrap = document.getElementById('inbox-rail-dm-wrap');
      const dmBtn = document.getElementById('inbox-rail-dm');
      const gWrap = document.getElementById('inbox-rail-guilds');
      const filterGrp = document.getElementById('inbox-filter-group');
      const listTitle = document.getElementById('inbox-list-title');
      const dmSearchBox = document.getElementById('inbox-dm-header-search');
      const srvHdr = document.getElementById('inbox-server-header');
      if (dmWrap) dmWrap.classList.toggle('is-active', !state.activeGuildId);
      if (dmBtn) {
        dmBtn.className = !state.activeGuildId
          ? 'w-12 h-12 rounded-[16px] bg-[#5865F2] flex items-center justify-center p-2 transition-all duration-150 shrink-0 shadow-sm overflow-hidden'
          : 'w-12 h-12 rounded-[24px] hover:rounded-[16px] bg-[#313338] hover:bg-[#5865F2] flex items-center justify-center p-2 transition-all duration-150 shrink-0 overflow-hidden';
      }
      if (filterGrp) filterGrp.classList.toggle('hidden', Boolean(state.activeGuildId));
      if (dmSearchBox) dmSearchBox.classList.toggle('hidden', Boolean(state.activeGuildId));
      if (srvHdr) srvHdr.classList.toggle('hidden', !state.activeGuildId);
      if (listTitle && state.activeGuildId) {
        const gObj = (state.guilds || []).find(g => String(g.id) === String(state.activeGuildId));
        listTitle.textContent = gObj ? gObj.name : 'Server Channels';
      }
      if (!gWrap) return;
      const guilds = state.guilds || [];
      const gMap = new Map(guilds.map(g => [String(g.id), g]));
      const folders = Array.isArray(state.guildFolders) ? state.guildFolders : [];
      const inFolderSet = new Set();
      folders.forEach(f => (f.guild_ids || []).forEach(id => inFolderSet.add(String(id))));

      let html = '';
      // 1. Server chưa vào thư mục (hoặc server mới nhất) hiển thị trực tiếp theo đúng thứ tự
      guilds.forEach(g => {
        if (!inFolderSet.has(String(g.id))) html += _renderGuildBtnHtml(g);
      });

      // 2. Render các thư mục 2x2 mini grid + guild bên trong khi mở
      folders.forEach(fl => {
        const flGuilds = (fl.guild_ids || []).map(id => gMap.get(String(id))).filter(Boolean);
        if (!flGuilds.length) return;
        const expanded = Boolean(state.expandedFolders[String(fl.id)]) || flGuilds.some(g => String(g.id) === String(state.activeGuildId));
        if (expanded) {
          html += `
            <div class="w-14 py-1.5 rounded-2xl bg-white/5 border border-white/10 flex flex-col items-center gap-1.5">
              <button onclick="toggleGuildFolder('${fl.id}')" title="Thu gọn ${escapeHtmlAi(fl.name)}"
                class="w-10 h-6 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-muted hover:text-ink text-[10px]">
                <i data-lucide="folder-open" class="w-3.5 h-3.5 text-teal"></i>
              </button>
              ${flGuilds.map(g => _renderGuildBtnHtml(g)).join('')}
            </div>
          `;
        } else {
          const thumbs = flGuilds.slice(0, 4).map(g =>
            g.icon
              ? `<img src="${g.icon}" class="w-4 h-4 rounded-md object-cover" loading="lazy" />`
              : `<span class="w-4 h-4 rounded-md bg-white/15 text-[7px] flex items-center justify-center font-bold">${escapeHtmlAi((g.name || 'S').slice(0, 1))}</span>`
          ).join('');
          html += `
            <div class="dc-rail-item">
              <span class="dc-rail-pill"></span>
              <button onclick="toggleGuildFolder('${fl.id}')" title="Mở thư mục ${escapeHtmlAi(fl.name)} (${flGuilds.length} servers)"
                class="w-12 h-12 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 p-1.5 grid grid-cols-2 gap-1 place-items-center transition-all">
                ${thumbs}
              </button>
            </div>
          `;
        }
      });

      gWrap.innerHTML = html;
      refreshIcons();
    }

    function openVaultModal() {
      const m = document.getElementById('vault-manager-panel');
      if (m) m.classList.remove('hidden');
      refreshIcons();
    }

    function closeVaultModal() {
      const m = document.getElementById('vault-manager-panel');
      if (m) m.classList.add('hidden');
    }

    async function selectInboxGuild(guildId) {
      toggleInboxMobileSidebar(false);
      const prevGuild = state.activeGuildId;
      state.activeGuildId = guildId ? String(guildId) : null;
      state.guildMembers = [];
      state.activeSpecialView = null;
      setDiscordCenterViewMode('chat');
      const callBtn = document.getElementById('inbox-call-voice-btn');
      const vidBtn = document.getElementById('inbox-call-video-btn');
      if (callBtn) callBtn.classList.toggle('hidden', Boolean(state.activeGuildId));
      if (vidBtn) vidBtn.classList.toggle('hidden', Boolean(state.activeGuildId));
      renderInboxRail();
      const listTitle = document.getElementById('inbox-list-title');
      const filterGrp = document.getElementById('inbox-filter-group');
      if (filterGrp) filterGrp.classList.toggle('hidden', Boolean(state.activeGuildId));
      if (!state.activeGuildId) {
        state.guildMemberGroups = [];
        state.guildCommands = [];
        if (listTitle) listTitle.textContent = 'Direct Messages';
        _updateSearchBarPlaceholder();
        renderInbox();
        renderInboxMembersPanel(state.activeInboxMessages || []);
        return;
      }
      if (!prevGuild) {
        // Khi rời DM sang Server: xoá ngay DM profile cũ khỏi Col 4!
        state.activeInboxId = null;
        renderInboxMembersPanel([]);
      }
      const gObj = (state.guilds || []).find(x => String(x.id) === state.activeGuildId);
      if (listTitle) listTitle.textContent = gObj ? gObj.name : 'Server Channels';
      const activeTitleEl = document.getElementById('inbox-active-title');
      if (activeTitleEl) {
        activeTitleEl.innerHTML = `<span class="text-[#80848E] text-[18px] font-normal">#</span><span class="truncate">${escapeHtmlAi((gObj && gObj.name) || 'Server Channels')}</span>`;
      }
      _updateSearchBarPlaceholder();

      // 0ms SWR Cache Hit
      const cachedChs = guildChCache.get(state.activeGuildId);
      let firstTextCh = '';
      if (cachedChs) {
        state.guildChannels = cachedChs;
        const firstChObj = cachedChs.find(c => Number(c.type) !== 4 && Number(c.type) !== 2 && Number(c.type) !== 13);
        if (firstChObj) firstTextCh = String(firstChObj.id);
        renderGuildChannelsList();
      } else {
        const listEl = document.getElementById('inbox-list');
        if (listEl) listEl.innerHTML = `<div class="p-4 text-center text-[11px] text-muted">Đang tải kênh Server...</div>`;
      }

      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const chData = await fetch(`/api/discord/guild_channels/${state.activeGuildId}?account_id=${encodeURIComponent(accIdParam)}`).then(r => r.json());
        if (chData && chData.success && Array.isArray(chData.channels)) {
          _lruSet(guildChCache, state.activeGuildId, chData.channels, CACHE_MAX_GUILDS);
          state.guildChannels = chData.channels;
          renderGuildChannelsList();
          if (!firstTextCh) {
            const fc = chData.channels.find(c => Number(c.type) !== 4 && Number(c.type) !== 2 && Number(c.type) !== 13);
            if (fc) firstTextCh = String(fc.id);
          }
        } else if (!cachedChs) {
          const listEl = document.getElementById('inbox-list');
          if (listEl) listEl.innerHTML = `<div class="p-4 text-center text-[11px] text-rose">${escapeHtmlAi((chData && chData.message) || 'Không tải được kênh')}</div>`;
        }
        const mUrl = `/api/discord/guild_members/${state.activeGuildId}?account_id=${encodeURIComponent(accIdParam)}${firstTextCh ? '&channel_id=' + encodeURIComponent(firstTextCh) : ''}`;
        const [memRes, rolesRes, cmdsRes, evRes] = await Promise.all([
          fetch(mUrl).catch(() => null),
          fetch(`/api/discord/guild_roles/${state.activeGuildId}?account_id=${encodeURIComponent(accIdParam)}`).catch(() => null),
          fetch(`/api/discord/guild_commands/${state.activeGuildId}?account_id=${encodeURIComponent(accIdParam)}`).catch(() => null),
          fetch(`/api/discord/guild_events/${state.activeGuildId}?account_id=${encodeURIComponent(accIdParam)}`).catch(() => null)
        ]);
        if (evRes) {
          const edata = await evRes.json().catch(() => null);
          if (edata && edata.success && Array.isArray(edata.events)) {
            state.guildEventsMap[state.activeGuildId] = edata.events;
            renderGuildChannelsList();
          }
        }
        if (cmdsRes) {
          const cdata = await cmdsRes.json().catch(() => null);
          if (cdata && cdata.success && Array.isArray(cdata.commands)) {
            state.guildCommands = cdata.commands;
          }
        }
        if (rolesRes) {
          const rdata = await rolesRes.json().catch(() => null);
          if (rdata && rdata.success && Array.isArray(rdata.roles)) {
            state.guildRoles = rdata.roles;
            state.guildRolesMap = {};
            rdata.roles.forEach(r => { state.guildRolesMap[String(r.id)] = r; });
          }
        }
        if (memRes) {
          const mdata = await memRes.json();
          if (mdata && mdata.success && Array.isArray(mdata.members)) {
            state.guildMembers = mdata.members;
            state.guildMemberGroups = Array.isArray(mdata.groups) ? mdata.groups : [];
            mdata.members.forEach(mb => cacheDiscordUserName(mb.id, mb.name));
            renderInboxMembersPanel(state.activeInboxMessages || []);
          }
        }
      } catch (e) {
        if (!cachedChs) {
          const listEl = document.getElementById('inbox-list');
          if (listEl) listEl.innerHTML = `<div class="p-4 text-center text-[11px] text-rose">Lỗi tải kênh Server</div>`;
        }
      }
    }

    function toggleHideVoiceChannels(guildId) {
      const gid = String(guildId || state.activeGuildId || '');
      if (!gid) return;
      state.hideVoiceChannels[gid] = !state.hideVoiceChannels[gid];
      renderGuildChannelsList();
    }

    function renderGuildChannelsList() {
      const listEl = document.getElementById('inbox-list');
      if (!listEl) return;
      const gid = String(state.activeGuildId || '');
      const chs = state.guildChannels || [];
      if (!chs.length) {
        listEl.innerHTML = `<div class="p-4 text-center text-[11.5px] text-muted">Server này không có kênh khả dụng.</div>`;
        return;
      }
      const hideVoice = Boolean(gid && state.hideVoiceChannels[gid]);
      const gEvents = (gid && state.guildEventsMap[gid]) || [];
      const liveEv = gEvents.find(ev => Number(ev.status) === 2) || gEvents[0];
      const liveEvCard = liveEv ? `
        <div class="mx-1.5 mb-2 p-2.5 rounded-[8px] bg-[#1E1F22] border border-white/[0.08] space-y-2 text-[12px]">
          <div class="flex items-center justify-between text-[11px] font-semibold text-[#23A55A]">
            <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#23A55A]"></span><span>${Number(liveEv.status) === 2 ? 'Đang Diễn Ra' : 'Sắp Diễn Ra'}</span></span>
            <button type="button" onclick="this.parentElement.parentElement.remove()" class="text-[#949BA4] hover:text-white"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
          </div>
          <div class="font-semibold text-white truncate">${escapeHtmlAi(liveEv.name)}</div>
          <button type="button" onclick="openGuildEventsModal()" class="w-full h-7 rounded-[4px] bg-[#248046] hover:bg-[#1A6334] text-white text-[12px] font-semibold transition-colors">Chi Tiết Sự Kiện</button>
        </div>` : '';
      let lastCat = null;
      const topGuildLinks = `${liveEvCard}
        <div class="px-1.5 pb-2 mb-1 border-b border-white/[0.06] space-y-0.5 text-[15px] text-[#949BA4]">
          <button type="button" onclick="openGuildEventsModal()"
            class="w-full px-2.5 h-[36px] rounded-[6px] hover:bg-[#35373C] hover:text-[#DBDEE1] flex items-center gap-2.5 text-left font-medium transition-colors">
            <i data-lucide="calendar" class="w-[18px] h-[18px] text-[#949BA4] shrink-0"></i><span>Sự Kiện${gEvents.length ? ` (${gEvents.length})` : ''}</span>
          </button>
          <button type="button" onclick="openDiscordSpecialView('boost')"
            class="w-full px-2.5 h-[36px] rounded-[6px] hover:bg-[#35373C] hover:text-[#DBDEE1] flex items-center gap-2.5 text-left font-medium transition-colors">
            <i data-lucide="gem" class="w-[18px] h-[18px] text-[#949BA4] shrink-0"></i><span>Nâng Cấp Máy Chủ</span>
          </button>
        </div>`;
      const bodyHtml = chs.map(ch => {
        const isVoice = Boolean(ch.is_voice || ch.type === 2 || ch.type === 13);
        const active = isVoice
          ? String(ch.id) === String(state.activeVoiceChannelId || '')
          : String(ch.id) === String(state.activeInboxId || '');
        if (isVoice && hideVoice && !active) return '';
        const catKey = ch.parent_name || '';
        const isCollapsed = Boolean(catKey && state.collapsedCats[catKey] && !active);
        let catHtml = '';
        if (catKey && catKey !== lastCat) {
          lastCat = catKey;
          catHtml = `
            <div class="w-full px-2 pt-4 pb-1 flex items-center justify-between gap-1 text-[12px] font-semibold tracking-[0.02em] text-[#949BA4] hover:text-[#DBDEE1]">
              <button type="button" data-cat-name="${escapeHtmlAi(catKey)}" onclick="toggleGuildCategory(this.dataset.catName)"
                class="flex items-center gap-1 min-w-0 text-left truncate">
                <span class="truncate">${escapeHtmlAi(catKey)}</span>
                <i data-lucide="${state.collapsedCats[catKey] ? 'chevron-right' : 'chevron-down'}" class="w-3 h-3 shrink-0"></i>
              </button>
              <button type="button" onclick="openCreateChannelModal(0, '${escapeHtmlAi(ch.parent_id || '')}')" class="text-[#949BA4] hover:text-white text-[15px] leading-none px-0.5 shrink-0 cursor-pointer" title="Tạo kênh">+</button>
            </div>`;
        }
        if (isCollapsed) return catHtml;
        let iconHtml = `<span class="text-[#80848E] font-semibold text-[18px] leading-none w-[18px] text-center shrink-0">#</span>`;
        const isLockedVoice = isVoice && ch.permissions_known && !ch.can_connect;
        const isLockedText = !isVoice && ch.permissions_known && (!ch.can_view || !ch.can_read_history);
        const showLockBadge = Boolean(ch.is_private || ch.is_locked_for_everyone || isLockedVoice || isLockedText);
        if (isVoice) {
          iconHtml = showLockBadge
            ? `<span class="relative inline-flex items-center justify-center w-[18px] shrink-0 ${active ? 'text-[#23A55A]' : (isLockedVoice ? 'text-[#6D6F78]' : 'text-[#80848E]')}"><i data-lucide="volume-2" class="w-[18px] h-[18px]"></i><i data-lucide="lock" class="w-2.5 h-2.5 absolute -top-0.5 -right-0.5 bg-[#2B2D31] rounded-full"></i></span>`
            : `<i data-lucide="volume-2" class="w-[18px] h-[18px] shrink-0 ${active ? 'text-[#23A55A]' : 'text-[#80848E]'}"></i>`;
        } else if (ch.is_announcement || Number(ch.type) === 5) {
          iconHtml = showLockBadge
            ? `<span class="relative inline-flex items-center justify-center w-[18px] shrink-0 text-[#80848E]"><i data-lucide="megaphone" class="w-[17px] h-[17px]"></i><i data-lucide="lock" class="w-2.5 h-2.5 absolute -top-0.5 -right-0.5 bg-[#2B2D31] rounded-full"></i></span>`
            : `<i data-lucide="megaphone" class="w-[17px] h-[17px] shrink-0 text-[#80848E]"></i>`;
        } else if (ch.is_forum) {
          iconHtml = showLockBadge
            ? `<span class="relative inline-flex items-center justify-center w-[18px] shrink-0 text-[#80848E]"><i data-lucide="messages-square" class="w-[17px] h-[17px]"></i><i data-lucide="lock" class="w-2.5 h-2.5 absolute -top-0.5 -right-0.5 bg-[#2B2D31] rounded-full"></i></span>`
            : `<i data-lucide="messages-square" class="w-[17px] h-[17px] shrink-0 text-[#80848E]"></i>`;
        } else if (showLockBadge) {
          iconHtml = `<span class="relative inline-flex items-center justify-center w-[18px] shrink-0 ${isLockedText ? 'text-[#6D6F78]' : 'text-[#80848E]'}"><span class="font-semibold text-[17px] leading-none">#</span><i data-lucide="lock" class="w-2.5 h-2.5 absolute -top-0.5 -right-0.5 bg-[#2B2D31] rounded-full"></i></span>`;
        }
        const timerBadge = (isVoice && active)
          ? `<span class="dc-voice-elapsed font-mono text-[11px] text-[#23A55A] shrink-0">${formatVoiceElapsed()}</span>`
          : '';
        let vMembers = isVoice && Array.isArray(ch.voice_members) ? [...ch.voice_members] : [];
        const myProf = state.myDiscordProfile || {};
        const mainAcc = getMainAccount() || {};
        const selfId = String(myProf.id || mainAcc.discord_id || SERVER_CONTEXT.discordId || 'self');
        if (isVoice && active) {
          const selfEntry = {
            id: selfId,
            name: myProf.global_name || myProf.username || mainAcc.name || SERVER_CONTEXT.discordUsername || 'Bạn',
            avatar: myProf.avatar_url || myProf.avatar || mainAcc.avatar || SERVER_CONTEXT.discordAvatar || '',
            clan_tag: myProf.clan_tag || '',
            clan_badge_url: myProf.clan_badge_url || '',
            mute: Boolean(state.voiceMute),
            other_device: false,
          };
          vMembers = [selfEntry, ...vMembers.filter(m => String(m.id) !== selfId && String(m.id) !== 'self')];
        } else if (isVoice) {
          vMembers = vMembers.map(vm => ({
            ...vm,
            other_device: Boolean(vm.other_device || (selfId && String(vm.id) === selfId))
          }));
        }
        const vMembersHtml = vMembers.length
          ? `<div class="pl-6 pr-2 pb-1 space-y-0.5">${vMembers.map(vm => `
              <div class="dc-sidebar-voice-user flex items-center justify-between gap-1.5 px-2 py-1 rounded-[6px] hover:bg-[#35373C] text-[13.5px] ${vm.other_device ? 'opacity-55 text-[#949BA4]' : 'text-[#949BA4] hover:text-[#DBDEE1]'}" title="${vm.other_device ? 'Đang kết nối ở thiết bị khác' : ''}">
                <div class="flex items-center gap-2 min-w-0">
                  <img src="${vm.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-6 h-6 rounded-full object-cover shrink-0 ${active && !vm.other_device ? 'ring-2 ring-[#23A55A]' : ''}" />
                  <span class="truncate font-medium">${escapeHtmlAi(vm.name)}</span>
                  ${vm.other_device ? `<span class="px-1 rounded bg-white/10 text-[9px] text-zinc-400 shrink-0">Thiết bị khác</span>` : ''}
                  ${vm.clan_tag ? `<span class="px-1 py-0.2 rounded bg-white/10 text-[9.5px] font-mono text-zinc-200 inline-flex items-center gap-0.5 shrink-0">${vm.clan_badge_url ? `<img src="${vm.clan_badge_url}" class="w-2.5 h-2.5 object-contain" />` : ''}${escapeHtmlAi(vm.clan_tag)}</span>` : ''}
                </div>
                ${vm.stream ? '<span class="px-1.5 py-[1px] rounded bg-[#DA373C] text-white text-[9px] font-bold tracking-wider shrink-0">TRỰC TIẾP</span>' : ''}
                ${vm.mute ? '<i data-lucide="mic-off" class="w-3.5 h-3.5 text-[#F23F43] shrink-0"></i>' : ''}
              </div>`).join('')}</div>`
          : '';
        const chLockedOpacity = (isLockedVoice || (ch.permissions_known && !ch.can_view)) ? 'opacity-55' : '';
        const chLockTitle = isLockedVoice
          ? 'Bạn không có quyền kết nối vào kênh thoại này'
          : (isLockedText ? 'Kênh bị khóa hoặc không đủ quyền xem lịch sử tin nhắn' : '');
        return `${catHtml}
          <button data-ch-id="${escapeHtmlAi(ch.id)}" data-ch-name="${escapeHtmlAi(ch.name)}" data-ch-voice="${isVoice ? '1' : '0'}"
            onclick="handleGuildChannelClick(this)" oncontextmenu="openChannelContextMenu('${escapeHtmlAi(ch.id)}', event)" title="${escapeHtmlAi(chLockTitle)}"
            class="group w-full text-left px-2 h-[36px] flex items-center justify-between gap-2 text-[15px] rounded-[8px] mx-1 transition-colors ${chLockedOpacity} ${active ? (isVoice ? 'bg-[#393C41] text-[#23A55A] font-medium' : 'bg-[#393C41] text-white font-medium') : 'text-[#949BA4] hover:bg-[#35373C] hover:text-[#DBDEE1]'}" style="width:calc(100% - 8px)">
            <div class="flex items-center gap-2 min-w-0">${iconHtml}<span class="truncate">${escapeHtmlAi(ch.name)}</span></div>
            <div class="flex items-center gap-1.5 shrink-0">
              ${timerBadge}
              <span class="${active ? 'flex' : 'hidden group-hover:flex'} items-center gap-1 text-[#B5BAC1]">
                ${!isLockedVoice ? `<span role="button" onclick="event.stopPropagation(); openVoiceInviteModal('${escapeHtmlAi(ch.id)}')" title="Tạo lời mời" class="p-0.5 hover:text-white"><i data-lucide="user-plus" class="w-3.5 h-3.5"></i></span>` : ''}
                <span role="button" onclick="event.stopPropagation(); openChannelSettingsModal('${escapeHtmlAi(ch.id)}')" title="${ch.can_manage_channels ? 'Chỉnh sửa kênh' : 'Xem thông tin & quyền kênh'}" class="p-0.5 hover:text-white"><i data-lucide="settings" class="w-3.5 h-3.5"></i></span>
              </span>
            </div>
          </button>${vMembersHtml}`;
      }).join('');
      const hasVoice = chs.some(c => Boolean(c.is_voice || c.type === 2 || c.type === 13));
      const hideVoiceFooter = hasVoice ? `
        <div class="px-2 pt-3 pb-2">
          <button type="button" onclick="toggleHideVoiceChannels('${escapeHtmlAi(gid)}')"
            class="w-full h-8 rounded-[6px] bg-[#2B2D31] hover:bg-[#35373C] border border-white/[0.06] text-[12.5px] font-medium text-[#B5BAC1] hover:text-white flex items-center justify-center gap-2 transition-colors">
            <i data-lucide="${hideVoice ? 'volume-2' : 'volume-x'}" class="w-4 h-4"></i>
            <span>${hideVoice ? 'Hiện các kênh thoại' : 'Ẩn các kênh thoại'}</span>
          </button>
        </div>` : '';
      listEl.innerHTML = topGuildLinks + bodyHtml + hideVoiceFooter;
      refreshIcons();
    }

    let voiceJoinStartTs = 0;
    let voiceElapsedTimer = null;
    function formatVoiceElapsed() {
      if (!voiceJoinStartTs) return '0:00';
      const sec = Math.max(0, Math.floor((Date.now() - voiceJoinStartTs) / 1000));
      const m = Math.floor(sec / 60);
      const s = String(sec % 60).padStart(2, '0');
      return `${m}:${s}`;
    }

    function openChannelContextMenu(channelId, ev) {
      if (ev) { ev.preventDefault(); ev.stopPropagation(); }
      const ch = (state.guildChannels || []).find(c => String(c.id) === String(channelId));
      if (!ch) return;
      document.getElementById('dc-channel-context-menu')?.remove();
      const menu = document.createElement('div');
      menu.id = 'dc-channel-context-menu';
      menu.className = 'fixed z-[95] w-[220px] rounded-[6px] bg-[#111214] border border-white/10 shadow-2xl p-1.5 text-[13px] text-[#DBDEE1] space-y-0.5 select-none';
      const x = Math.min(window.innerWidth - 236, Math.max(8, (ev && ev.clientX) || 200));
      const y = Math.min(window.innerHeight - 220, Math.max(8, (ev && ev.clientY) || 200));
      menu.style.left = `${x}px`;
      menu.style.top = `${y}px`;
      const canManage = Boolean(ch.can_manage_channels);
      menu.innerHTML = `
        <button type="button" onclick="openChannelSettingsModal('${escapeHtmlAi(ch.id)}'); document.getElementById('dc-channel-context-menu')?.remove();"
          class="w-full px-2.5 h-8 rounded-[4px] text-left flex items-center justify-between hover:bg-[#5865F2] hover:text-white">
          <span>${canManage ? 'Chỉnh Sửa Kênh' : 'Xem Quyền Hạn Kênh'}</span><i data-lucide="settings" class="w-3.5 h-3.5"></i>
        </button>
        <button type="button" onclick="openVoiceInviteModal('${escapeHtmlAi(ch.id)}'); document.getElementById('dc-channel-context-menu')?.remove();"
          class="w-full px-2.5 h-8 rounded-[4px] text-left flex items-center justify-between hover:bg-[#5865F2] hover:text-white">
          <span>Mời Bạn Bè</span><i data-lucide="user-plus" class="w-3.5 h-3.5"></i>
        </button>
        <button type="button" onclick="navigator.clipboard?.writeText('${escapeHtmlAi(ch.id)}'); showToast('Đã sao chép ID kênh'); document.getElementById('dc-channel-context-menu')?.remove();"
          class="w-full px-2.5 h-8 rounded-[4px] text-left flex items-center justify-between hover:bg-[#5865F2] hover:text-white">
          <span>Sao Chép ID Kênh</span><i data-lucide="copy" class="w-3.5 h-3.5"></i>
        </button>
        ${canManage ? `
        <div class="my-1 border-t border-white/[0.08]"></div>
        <button type="button" onclick="_csChannelId='${escapeHtmlAi(ch.id)}'; deleteChannelConfirm(); document.getElementById('dc-channel-context-menu')?.remove();"
          class="w-full px-2.5 h-8 rounded-[4px] text-left flex items-center justify-between text-[#F23F43] hover:bg-[#DA373C] hover:text-white">
          <span>Xoá Kênh</span><i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
        </button>` : ''}`;
      document.body.appendChild(menu);
      refreshIcons();
      const closeFn = () => { menu.remove(); document.removeEventListener('click', closeFn); };
      setTimeout(() => document.addEventListener('click', closeFn), 10);
    }

    function handleGuildChannelClick(btn) {
      if (!btn) return;
      const chId = btn.dataset.chId;
      const chName = btn.dataset.chName || 'channel';
      const isVoice = btn.dataset.chVoice === '1';
      const chObj = (state.guildChannels || []).find(c => String(c.id) === String(chId));
      if (isVoice) {
        if (chObj && chObj.permissions_known && !chObj.can_connect) {
          showToast('Bạn không có quyền kết nối vào kênh thoại này (Thiếu quyền Connect).');
          return;
        }
        // 2-Click Discord behavior:
        // Click 1: connect voice silently in dock + sidebar while keeping current text chat open (Screenshot 7)
        // Click 2 (when already connected to this channel): open full Voice Stage UI (Screenshot 8)
        if (String(state.activeVoiceChannelId || '') === String(chId)) {
          openVoiceStage(state.activeGuildId || '', chId, chName);
        } else {
          joinDiscordLiteVoice(chId, chName);
        }
      } else {
        openGuildChannel(chId, chName);
      }
    }

    function syncInboxComposerPermission(channelId) {
      const composer = document.getElementById('inbox-composer-area');
      if (!composer) return;
      const input = document.getElementById('inbox-reply-input');
      const channel = (state.guildChannels || []).find(c => String(c.id) === String(channelId));
      const parent = state.activeForumParentId
        ? (state.guildChannels || []).find(c => String(c.id) === String(state.activeForumParentId))
        : null;
      let permitted = true;
      let permissionUnknown = false;
      let reason = '';
      if (state.activeGuildId && channel) {
        if (channel.is_forum) {
          permitted = false;
          reason = 'Chọn một bài đăng trong Forum để trả lời.';
        } else if (!channel.permissions_known) {
          permissionUnknown = true;
          reason = 'Chưa xác minh quyền gửi; Discord có thể từ chối tin nhắn.';
        } else {
          permitted = Boolean(channel.can_send_messages);
          reason = 'Bạn không có quyền gửi tin trong kênh này.';
        }
      } else if (state.activeGuildId && parent) {
        if (!parent.permissions_known) {
          permissionUnknown = true;
          reason = 'Chưa xác minh quyền trả lời; Discord có thể từ chối tin nhắn.';
        } else {
          permitted = Boolean(parent.can_send_messages_in_threads);
          reason = 'Bạn không có quyền gửi tin trong bài đăng này.';
        }
      } else if (state.activeGuildId) {
        permissionUnknown = true;
        reason = 'Chưa xác minh quyền gửi; Discord có thể từ chối tin nhắn.';
      }
      composer.title = !permitted || permissionUnknown ? reason : '';
      composer.classList.toggle('opacity-50', !permitted);
      composer.querySelectorAll('input, button').forEach(el => {
        if (!el.hasAttribute('data-permission-original-disabled')) {
          el.dataset.permissionOriginalDisabled = el.disabled ? '1' : '0';
          el.dataset.permissionOriginalTitle = el.title || '';
        }
        el.disabled = !permitted || el.dataset.permissionOriginalDisabled === '1';
        if (!permitted) el.title = reason;
        else if (permissionUnknown) el.title = reason;
        else if (el.dataset.permissionOriginalTitle) el.title = el.dataset.permissionOriginalTitle;
        else el.removeAttribute('title');
      });
      if (input) {
        input.placeholder = permitted
          ? (permissionUnknown
            ? `Chưa rõ quyền · Nhắn #${state.activeGuildChannelName || 'kênh này'}`
            : (state.activeGuildId ? `Nhắn #${state.activeGuildChannelName || 'kênh này'}` : 'Nhắn tin...'))
          : reason;
      }
    }

    async function openForumChannel(channelId, channelName) {
      state.activeInboxId = String(channelId);
      state.activeForumParentId = String(channelId);
      state.activeGuildChannelName = channelName || 'Forum';
      state.activeGuildChannelTopic = '';
      state.activeInboxMessages = [];
      state.replyToMessageId = null;
      renderInboxMembersPanel([]);
      setDiscordCenterViewMode('chat');
      const titleEl = document.getElementById('inbox-active-title');
      if (titleEl) titleEl.innerHTML = `<span class="text-[#80848E] text-[18px] font-normal">#</span><span class="truncate">${escapeHtmlAi(state.activeGuildChannelName)}</span>`;
      const composer = document.getElementById('inbox-composer-area');
      if (composer) composer.classList.add('hidden');
      syncInboxComposerPermission(channelId);
      const detail = document.getElementById('inbox-detail');
      if (detail) detail.innerHTML = '<div class="text-[12px] text-muted text-center py-10">Đang tải bài đăng Forum...</div>';

      const mainAcc = getMainAccount();
      const accountId = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const url = `/api/discord/forum_posts/${encodeURIComponent(channelId)}?guild_id=${encodeURIComponent(state.activeGuildId)}&account_id=${encodeURIComponent(accountId)}`;
        const response = await fetch(url);
        const data = await response.json();
        if (String(state.activeInboxId) !== String(channelId)) return;
        if (!data.success) throw new Error(data.message || 'Không thể tải bài đăng Forum.');
        const posts = Array.isArray(data.posts) ? data.posts : [];
        if (!detail) return;
        detail.innerHTML = posts.length ? `
          <div class="p-5 space-y-2">
            <h2 class="text-[20px] font-bold text-white mb-4">Bài đăng trong #${escapeHtmlAi(state.activeGuildChannelName)}</h2>
            ${posts.map(post => `
              <button type="button" data-thread-id="${escapeHtmlAi(post.id)}" data-thread-name="${escapeHtmlAi(post.name)}" data-parent-id="${escapeHtmlAi(channelId)}" onclick="openForumPostFromElement(this)"
                class="w-full p-3 rounded-lg bg-[#2B2D31] hover:bg-[#35373C] border border-white/[0.06] text-left flex items-center justify-between gap-3">
                <span class="min-w-0">
                  <span class="block text-[14px] font-semibold text-white truncate">${escapeHtmlAi(post.name)}</span>
                  <span class="block text-[11px] text-[#949BA4]">${post.archived ? 'Đã lưu trữ' : 'Đang hoạt động'} · ${Number(post.message_count || 0)} tin nhắn · ${Number(post.member_count || 0)} thành viên</span>
                </span>
                <i data-lucide="chevron-right" class="w-4 h-4 text-[#949BA4] shrink-0"></i>
              </button>`).join('')}
          </div>` : '<div class="text-[12px] text-muted text-center py-10">Chưa có bài đăng Forum khả dụng.</div>';
        refreshIcons();
      } catch (error) {
        if (detail) detail.innerHTML = `<div class="text-[12px] text-rose text-center py-10">${escapeHtmlAi(error.message || 'Lỗi tải bài đăng Forum.')}</div>`;
      }
    }

    async function openForumPost(threadId, postName, parentId) {
      state.activeForumParentId = String(parentId || '');
      state.activeGuildChannelName = postName || 'Bài đăng';
      state.activeGuildChannelTopic = '';
      const composer = document.getElementById('inbox-composer-area');
      if (composer) composer.classList.remove('hidden');
      await selectInboxThread(threadId);
    }

    function openForumPostFromElement(element) {
      if (!element) return;
      openForumPost(element.dataset.threadId, element.dataset.threadName, element.dataset.parentId);
    }

    function openMentionedChannel(element) {
      if (!element) return;
      openGuildChannel(element.dataset.chId, element.dataset.chName || 'channel');
    }

    async function openGuildChannel(channelId, channelName) {
      toggleInboxMobileSidebar(false);
      const chObj = (state.guildChannels || []).find(c => String(c.id) === String(channelId));
      if (chObj && chObj.is_forum) {
        openForumChannel(channelId, channelName || chObj.name);
        return;
      }
      if (chObj && chObj.permissions_known && (!chObj.can_view || !chObj.can_read_history)) {
        state.activeInboxId = String(channelId);
        state.activeForumParentId = null;
        state.activeGuildChannelName = channelName || chObj.name || 'channel';
        state.activeGuildChannelTopic = chObj.topic || '';
        state.activeInboxMessages = [];
        setDiscordCenterViewMode('chat');
        const titleEl = document.getElementById('inbox-active-title');
        if (titleEl) titleEl.innerHTML = `<span class="text-[#80848E] text-[18px] font-normal">#</span><span class="truncate">${escapeHtmlAi(state.activeGuildChannelName)}</span>`;
        renderGuildChannelsList();
        syncInboxComposerPermission(channelId);
        const detail = document.getElementById('inbox-detail');
        if (detail) {
          detail.innerHTML = `
            <div class="h-full min-h-[340px] flex flex-col items-center justify-center text-center px-6 py-12 select-none">
              <div class="w-16 h-16 rounded-full bg-[#2B2D31] border border-white/[0.08] flex items-center justify-center mb-4 text-[#949BA4]">
                <i data-lucide="lock" class="w-7 h-7"></i>
              </div>
              <h3 class="text-[18px] font-bold text-white mb-1.5">${!chObj.can_view ? 'Kênh Này Đã Bị Khóa' : 'Không Có Quyền Xem Lịch Sử Tin Nhắn'}</h3>
              <p class="text-[13.5px] text-[#B5BAC1] max-w-md leading-relaxed">
                ${!chObj.can_view
                  ? 'Bạn không có quyền <span class="font-mono text-white">VIEW_CHANNEL</span> để truy cập nội dung kênh này.'
                  : 'Bạn không có quyền <span class="font-mono text-white">READ_MESSAGE_HISTORY</span> để xem các tin nhắn trước đây trong kênh này.'}
              </p>
              <button type="button" onclick="openChannelSettingsModal('${escapeHtmlAi(chObj.id)}')"
                class="mt-4 px-4 h-8 rounded-[6px] bg-[#2B2D31] hover:bg-[#35373C] border border-white/10 text-[12.5px] font-medium text-[#DBDEE1]">
                Xem Chi Tiết Quyền Hạn Kênh
              </button>
            </div>`;
          refreshIcons();
        }
        return;
      }
      state.activeForumParentId = null;
      document.getElementById('inbox-composer-area')?.classList.remove('hidden');
      state.activeGuildChannelName = channelName || (chObj && chObj.name) || 'channel';
      state.activeGuildChannelTopic = (chObj && chObj.topic) || '';
      renderGuildChannelsList();
      await selectInboxThread(channelId);
      renderGuildChannelsList();
      // Đồng bộ danh sách thành viên Opcode 14 cho đúng kênh này (nếu chưa đủ hoặc vừa chuyển kênh)
      if (state.activeGuildId) {
        const mainAcc = getMainAccount();
        const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
        fetch(`/api/discord/guild_members/${state.activeGuildId}?account_id=${encodeURIComponent(accIdParam)}&channel_id=${encodeURIComponent(String(channelId))}`)
          .then(r => r.json())
          .then(mdata => {
            if (mdata && mdata.success && Array.isArray(mdata.members) && mdata.members.length) {
              state.guildMembers = mdata.members;
              state.guildMemberGroups = Array.isArray(mdata.groups) ? mdata.groups : [];
              renderInboxMembersPanel(state.activeInboxMessages || []);
            }
          }).catch(() => { });
      }
    }

    async function joinDiscordLiteVoice(channelId, channelName) {
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const gObj = (state.guilds || []).find(g => String(g.id) === String(state.activeGuildId));
      // 0ms Optimistic Voice Join: chỉ hiện Dock Kết Nối Giọng Nói + Sidebar (Ảnh 7), KHÔNG auto bung Stage!
      state.activeVoiceChannelId = String(channelId);
      state.activeVoiceChannelName = channelName || 'Voice';
      if (!voiceJoinStartTs) voiceJoinStartTs = Date.now();
      clearInterval(voiceElapsedTimer);
      voiceElapsedTimer = setInterval(() => {
        document.querySelectorAll('.dc-voice-elapsed').forEach(el => { el.textContent = formatVoiceElapsed(); });
      }, 1000);
      updateDiscordLiteVoiceDock({
        is_running: true,
        channel_id: String(channelId),
        channel_name: channelName,
        guild_name: gObj ? gObj.name : '',
        self_mute: Boolean(state.voiceMute),
        self_deaf: Boolean(state.voiceDeaf)
      });
      if (state.activeGuildId) renderGuildChannelsList();
      renderInboxMembersPanel(state.activeInboxMessages || []);

      try {
        const res = await fetch('/api/voice/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            guild_id: state.activeGuildId || '',
            channel_id: String(channelId),
            account_id: accIdParam,
            self_mute: Boolean(state.voiceMute),
            self_deaf: Boolean(state.voiceDeaf)
          })
        });
        const data = await res.json();
        if (!data || !data.success) {
          showToast((data && data.message) || 'Không vào được phòng Voice');
        }
      } catch (e) {
        showToast('Lỗi kết nối khi vào phòng Voice');
      }
    }

    async function leaveDiscordLiteVoice() {
      voiceJoinStartTs = 0;
      clearInterval(voiceElapsedTimer);
      state.activeVoiceChannelId = null;
      toggleVoiceStageView(false);
      updateDiscordLiteVoiceDock({ is_running: false });
      if (state.activeGuildId) renderGuildChannelsList();
      try {
        await fetch('/api/voice/stop', { method: 'POST' });
        showToast('Đã ngắt kết nối khỏi phòng Voice');
      } catch (e) { }
    }

    async function toggleDiscordLiteVoiceMute() {
      state.voiceMute = !state.voiceMute;
      renderVoiceControlButtons();
      if (state.activeVoiceChannelId) {
        await joinDiscordLiteVoice(state.activeVoiceChannelId, state.activeVoiceChannelName || 'Voice');
      } else {
        showToast(state.voiceMute ? 'Đã tắt Mic (sẽ áp dụng khi vào Voice)' : 'Đã bật Mic');
      }
    }

    async function toggleDiscordLiteVoiceDeaf() {
      state.voiceDeaf = !state.voiceDeaf;
      renderVoiceControlButtons();
      if (state.activeVoiceChannelId) {
        await joinDiscordLiteVoice(state.activeVoiceChannelId, state.activeVoiceChannelName || 'Voice');
      } else {
        showToast(state.voiceDeaf ? 'Đã tắt Tai nghe (sẽ áp dụng khi vào Voice)' : 'Đã bật Tai nghe');
      }
    }

    function renderVoiceControlButtons() {
      const muteBtn = document.getElementById('inbox-voice-mute-btn');
      const deafBtn = document.getElementById('inbox-voice-deaf-btn');
      const stageMuteBtn = document.getElementById('voice-mic-live-btn');
      if (muteBtn) {
        muteBtn.className = `w-7 h-8 flex items-center justify-center transition-colors ${state.voiceMute ? 'bg-[#4A1C22] text-[#F23F43]' : 'hover:bg-[#3F4147] text-[#B5BAC1] hover:text-[#DBDEE1]'}`;
        muteBtn.innerHTML = state.voiceMute ? '<i data-lucide="mic-off" class="w-[18px] h-[18px]"></i>' : '<i data-lucide="mic" class="w-[18px] h-[18px]"></i>';
      }
      if (deafBtn) {
        deafBtn.className = `w-7 h-8 flex items-center justify-center transition-colors ${state.voiceDeaf ? 'bg-[#4A1C22] text-[#F23F43]' : 'hover:bg-[#3F4147] text-[#B5BAC1] hover:text-[#DBDEE1]'}`;
        deafBtn.innerHTML = state.voiceDeaf ? '<i data-lucide="volume-x" class="w-[18px] h-[18px]"></i>' : '<i data-lucide="headphones" class="w-[18px] h-[18px]"></i>';
      }
      if (stageMuteBtn) {
        stageMuteBtn.className = `h-10 px-3 flex items-center justify-center transition-colors ${state.voiceMute ? 'bg-[#4A1C22] text-[#F23F43] hover:bg-[#5E232B]' : 'bg-[#2B2D31] text-[#DBDEE1] hover:bg-[#383A40]'}`;
        stageMuteBtn.innerHTML = state.voiceMute ? '<i data-lucide="mic-off" class="w-5 h-5"></i>' : '<i data-lucide="mic" class="w-5 h-5"></i>';
      }
      refreshIcons();
    }

    function updateDiscordLiteVoiceDock(v) {
      const dock = document.getElementById('inbox-voice-dock');
      const lbl = document.getElementById('inbox-voice-channel-label');
      const listEl = document.getElementById('inbox-list');
      const railEl = document.getElementById('inbox-rail');
      if (!dock) return;
      const on = Boolean(v && v.is_running);
      if (on) {
        state.activeVoiceChannelId = v.channel_id ? String(v.channel_id) : state.activeVoiceChannelId;
        state.activeVoiceChannelName = v.channel_name || state.activeVoiceChannelName || 'Voice';
        state.voiceMute = Boolean(v.self_mute);
        state.voiceDeaf = Boolean(v.self_deaf);
        dock.classList.remove('hidden');
        if (lbl) lbl.textContent = `${state.activeVoiceChannelName}${v.guild_name ? ' • ' + v.guild_name : ''}`;
      } else {
        state.activeVoiceChannelId = null;
        dock.classList.add('hidden');
      }
      if (listEl) listEl.classList.toggle('pb-[172px]', on);
      if (railEl) railEl.classList.toggle('pb-[172px]', on);
      renderVoiceControlButtons();
    }

    async function refreshDiscordLiteVoiceStatus() {
      try {
        if (!_apiSessionReady || _apiSessionRedirecting) return;
        const res = await fetch('/api/voice/status');
        if (handleApiUnauthorized(res)) return;
        const data = await res.json();
        if (data && Array.isArray(data.sessions)) {
          state.voice.sessions = data.sessions;
          state.voice.connected = data.sessions.length > 0;
          if (typeof renderVoiceView === 'function') renderVoiceView();
        }
        updateDiscordLiteVoiceDock(data);
      } catch (e) { }
    }

    function toggleInboxFullscreen() {
      const shell = document.getElementById('inbox-shell');
      const btn = document.getElementById('inbox-expand-btn');
      if (!shell) return;
      const isExp = shell.classList.toggle('inbox-expanded');
      if (btn) {
        btn.innerHTML = isExp ? '<i data-lucide="minimize-2" class="w-3.5 h-3.5"></i>' : '<i data-lucide="maximize-2" class="w-3.5 h-3.5"></i>';
        refreshIcons();
      }
    }

    function setInboxReplyTarget(msgId, authorName) {
      state.replyToMessageId = String(msgId);
      const bar = document.getElementById('inbox-reply-bar');
      const lbl = document.getElementById('inbox-reply-label');
      if (lbl) lbl.textContent = `Đang trả lời @${authorName}`;
      if (bar) bar.classList.remove('hidden');
      const inp = document.getElementById('inbox-reply-input');
      if (inp) inp.focus();
    }

    function cancelInboxReply() {
      state.replyToMessageId = null;
      const bar = document.getElementById('inbox-reply-bar');
      if (bar) bar.classList.add('hidden');
    }

    function handleInboxFileChange(inp) {
      const f = inp && inp.files && inp.files[0];
      const bar = document.getElementById('inbox-file-bar');
      const lbl = document.getElementById('inbox-file-label');
      const prev = document.getElementById('inbox-file-preview');
      if (f && bar && lbl) {
        lbl.textContent = `Đính kèm: ${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`;
        if (prev) {
          if ((f.type || '').startsWith('image/')) {
            prev.src = URL.createObjectURL(f);
            prev.classList.remove('hidden');
          } else {
            prev.src = '';
            prev.classList.add('hidden');
          }
        }
        bar.classList.remove('hidden');
      } else {
        clearInboxFile();
      }
    }

    function clearInboxFile() {
      const inp = document.getElementById('inbox-file-input');
      const bar = document.getElementById('inbox-file-bar');
      const prev = document.getElementById('inbox-file-preview');
      if (inp) inp.value = '';
      if (prev) { prev.src = ''; prev.classList.add('hidden'); }
      if (bar) bar.classList.add('hidden');
    }

    function formatDiscordTimestamp(raw) {
      if (!raw) return '';
      const d = new Date(raw);
      if (isNaN(d.getTime())) return String(raw);
      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      const hhmm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
      if (d.toDateString() === now.toDateString()) return `Hôm nay ${hhmm}`;
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${hhmm}`;
    }

    function getDiscordDateKey(raw) {
      if (!raw) return '';
      const d = new Date(raw);
      if (isNaN(d.getTime())) return '';
      return `${d.getDate()} tháng ${d.getMonth() + 1}, ${d.getFullYear()}`;
    }

    function _isEmojiOnlyMessage(text) {
      if (!text) return false;
      const stripped = text.replace(/<a?:[a-zA-Z0-9_]+:\d+>/g, '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D]/gu, '').trim();
      if (stripped.length > 0) return false;
      const matches = text.match(/<a?:[a-zA-Z0-9_]+:\d+>|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) || [];
      return matches.length >= 1 && matches.length <= 5;
    }

    function _resolveMentionName(uid, mentionsMap) {
      const id = String(uid || '');
      if (mentionsMap && mentionsMap[id]) {
        cacheDiscordUserName(id, mentionsMap[id]);
        return mentionsMap[id];
      }
      if (state.userNameCache[id]) return state.userNameCache[id];
      const gm = (state.guildMembers || []).find(m => String(m.id) === id);
      if (gm && gm.name) { cacheDiscordUserName(id, gm.name); return gm.name; }
      const fr = (state.friends || []).find(f => String(f.id) === id);
      if (fr) { const fn = fr.global_name || fr.username; cacheDiscordUserName(id, fn); return fn; }
      const dm = (state.inbox || []).find(t => String(t.recipientId || '') === id);
      if (dm && dm.from) { cacheDiscordUserName(id, dm.from); return dm.from; }
      const myProf = state.myDiscordProfile || {};
      if (myProf.id && String(myProf.id) === id) {
        const mn = myProf.global_name || myProf.username || '';
        if (mn) { cacheDiscordUserName(id, mn); return mn; }
      }
      return id;
    }

    function copyCodeBlockText(btn) {
      const codeEl = btn && btn.closest('.dc-codeblock')?.querySelector('pre');
      if (!codeEl) return;
      navigator.clipboard?.writeText(codeEl.textContent || '').then(() => showToast('Đã sao chép đoạn mã'));
    }

    function formatDiscordMarkdown(text, jumbo = false, mentionsMap = null) {
      if (!text) return '';
      // Bước 1: Tách codeblock (```...```) và inline code (`...`) TRƯỚC khi escape/linkify để URL không bị dính thẻ <a>!
      const codeBlocks = [];
      const inlineCodes = [];
      let work = String(text).replace(/```(?:([a-zA-Z0-9_+-]+)\r?\n)?([\s\S]*?)```/g, (_, lang, code) => {
        const idx = codeBlocks.length;
        const cleanCode = escapeHtmlAi((code || '').replace(/^\r?\n|\r?\n$/g, ''));
        codeBlocks.push(`<div class="dc-codeblock whitespace-normal relative group/cb my-1 rounded-[6px] bg-[#1E1F22] border border-white/[0.08] px-3 py-2 pr-10 inline-block w-fit max-w-full min-w-[160px] font-mono text-[13px] leading-[1.375] text-[#DBDEE1]"><button type="button" onclick="copyCodeBlockText(this)" title="Sao chép" class="hidden group-hover/cb:flex absolute top-1.5 right-1.5 w-6 h-6 rounded bg-[#2B2D31] hover:bg-[#383A40] border border-white/10 items-center justify-center text-[#B5BAC1] hover:text-white"><i data-lucide="copy" class="w-3.5 h-3.5"></i></button><pre class="whitespace-pre-wrap break-words m-0 font-mono">${cleanCode}</pre></div>`);
        return `\u0000CB${idx}\u0000`;
      });
      work = work.replace(/`([^`\n]+)`/g, (_, code) => {
        const idx = inlineCodes.length;
        inlineCodes.push(`<code class="dc-inline-code px-1.5 py-0.5 rounded bg-[#1E1F22] font-mono text-[12.5px] text-[#DBDEE1]">${escapeHtmlAi(code)}</code>`);
        return `\u0000IC${idx}\u0000`;
      });

      // Bước 2: Escape HTML phần văn bản thường
      let s = escapeHtmlAi(work);

      // Bước 3: Link dạng <https://...> (suppressed embed) — gỡ bỏ < và >
      s = s.replace(/&lt;(https?:\/\/[^\s<>]+)&gt;/g, (_, url) =>
        `<a href="${url}" target="_blank" rel="noopener noreferrer" class="text-[#00A8FC] hover:underline break-all">${url}</a>`
      );
      // Bước 4: Bare URL còn lại ngoài thẻ <a>
      s = s.replace(/(^|[\s(>])((?:https?:\/\/)[^\s<>)"']+)/g, (_, pre, url) =>
        `${pre}<a href="${url}" target="_blank" rel="noopener noreferrer" class="text-[#00A8FC] hover:underline break-all">${url}</a>`
      );

      // Bước 5: Custom Emoji + Jumbo Emoji
      const emCls = jumbo ? 'inline-block w-12 h-12 align-middle object-contain mr-1 dc-jumbo-emoji' : 'inline-block w-5 h-5 align-text-bottom object-contain';
      s = s.replace(/&lt;(a?):([a-zA-Z0-9_]+):(\d+)&gt;/g, (_, anim, name, id) => {
        const ext = anim ? 'gif' : 'webp';
        return `<img src="https://cdn.discordapp.com/emojis/${id}.${ext}?size=64" alt=":${name}:" title=":${name}:" class="${emCls}" loading="lazy" />`;
      });
      if (jumbo && !text.includes('<') && !codeBlocks.length && !inlineCodes.length) {
        s = `<span class="text-[36px] leading-none dc-jumbo-emoji">${s}</span>`;
      }

      // Bước 6: Formatting chuẩn Discord
      s = s.replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold">$1</strong>');
      s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
      s = s.replace(/\|\|(.+?)\|\|/g, '<span onclick="this.classList.toggle(\'revealed\')" class="dc-spoiler" title="Nhấn để xem spoiler">$1</span>');
      s = s.replace(/&lt;@!?(\d+)&gt;/g, (_, uid) => {
        const resolved = _resolveMentionName(uid, mentionsMap);
        return `<span data-uid="${uid}" onclick="openUserInspectModal(this.dataset.uid)" class="px-1 py-0.5 rounded bg-[#5865F2]/25 hover:bg-[#5865F2]/45 text-[#C9CDFB] font-medium cursor-pointer transition-colors">@${escapeHtmlAi(resolved)}</span>`;
      });
      s = s.replace(/&lt;@&amp;(\d+)&gt;/g, (_, rid) => {
        const r = (state.guildRolesMap || {})[String(rid)];
        const col = (r && r.color && r.color !== '#99aab5') ? r.color : '#C9CDFB';
        const rName = (r && r.name) || 'role';
        return `<span class="px-1 py-0.5 rounded font-medium" style="background:${col}24; color:${col};">@${escapeHtmlAi(rName)}</span>`;
      });
      s = s.replace(/&lt;#(\d+)&gt;/g, (_, cid) => {
        const ch = (state.guildChannels || []).find(c => String(c.id) === String(cid));
        return `<span data-ch-id="${cid}" data-ch-name="${escapeHtmlAi((ch && ch.name) || 'channel')}" onclick="openMentionedChannel(this)" class="px-1 py-0.5 rounded bg-[#5865F2]/20 hover:bg-[#5865F2]/35 text-[#C9CDFB] font-medium cursor-pointer">#${escapeHtmlAi((ch && ch.name) || cid)}</span>`;
      });

      // Bước 7: Trả codeblock & inline code về đúng vị trí
      s = s.replace(/\u0000IC(\d+)\u0000/g, (_, i) => inlineCodes[Number(i)] || '');
      s = s.replace(/\u0000CB(\d+)\u0000/g, (_, i) => codeBlocks[Number(i)] || '');
      return s;
    }

    function extractDiscordInviteCodes(text) {
      if (!text) return [];
      const re = /https?:\/\/(?:discord\.gg|discord\.com\/invite|discordapp\.com\/invite)\/([A-Za-z0-9-]+)/gi;
      const codes = [];
      let m;
      while ((m = re.exec(text)) !== null) {
        if (!codes.includes(m[1])) codes.push(m[1]);
      }
      return codes.slice(0, 2);
    }

    function renderInviteCardsPlaceholder(text) {
      const codes = extractDiscordInviteCodes(text);
      if (!codes.length) return '';
      return codes.map(code => `
        <div class="dc-invite-card mt-2 rounded-xl bg-[#2B2D31] border border-white/[0.08] p-3.5 max-w-[432px] shadow-md" data-invite-code="${escapeHtmlAi(code)}">
          <div class="text-[11px] font-bold uppercase text-[#949BA4] mb-2">Lời mời Discord</div>
          <div class="flex items-center justify-between gap-3">
            <div class="text-[13px] text-white font-semibold truncate">discord.gg/${escapeHtmlAi(code)}</div>
            <button type="button" onclick="joinDiscordInviteCode('${escapeHtmlAi(code)}')" class="px-4 h-8 rounded-[5px] bg-[#248046] hover:bg-[#1A6334] text-white text-[12.5px] font-semibold shrink-0">Tham gia</button>
          </div>
        </div>`).join('');
    }

    async function hydrateInviteCards(container) {
      if (!container) return;
      const cards = Array.from(container.querySelectorAll('.dc-invite-card[data-invite-code]:not([data-hydrated="1"])'));
      if (!cards.length) return;
      const mainAcc = getMainAccount();
      const accParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      await Promise.all(cards.map(async card => {
        card.dataset.hydrated = '1';
        const code = card.dataset.inviteCode;
        if (!code) return;
        let info = inviteInfoCache.get(code);
        if (!info) {
          try {
            const res = await fetch(`/api/discord/invite_info/${encodeURIComponent(code)}?account_id=${encodeURIComponent(accParam)}`);
            const d = await res.json();
            if (d && d.success && d.invite) {
              info = d.invite;
              inviteInfoCache.set(code, info);
            }
          } catch (e) { }
        }
        if (!info || !card.isConnected) return;
        const gName = info.guild?.name || code;
        const chName = info.channel?.name || 'chat';
        const chType = Number(info.channel?.type || 0);
        const isVoiceInv = chType === 2 || chType === 13;
        const iconUrl = info.guild?.icon || info.inviter?.avatar || '';
        const chId = info.channel?.id || '';
        const gid = info.guild?.id || '';
        if (isVoiceInv) {
          card.innerHTML = `
            <div class="rounded-lg p-3 bg-gradient-to-br from-[#233229]/90 via-[#2B2D31] to-[#232428] border border-white/[0.08] space-y-3">
              <div class="flex items-center gap-1.5 text-[12px] font-medium text-[#DBDEE1]">
                <i data-lucide="volume-2" class="w-3.5 h-3.5 text-[#949BA4] shrink-0"></i>
                <span class="truncate">${escapeHtmlAi(gName)} / ${escapeHtmlAi(chName)} &rsaquo;</span>
              </div>
              <div class="flex items-center justify-between gap-3">
                <div class="text-[15px] font-bold text-white leading-snug">Đã gửi lời mời tham gia cùng bạn trong kênh thoại</div>
                ${iconUrl ? `<img src="${iconUrl}" class="w-16 h-16 rounded-full object-cover shrink-0 border border-white/10" />` : `<div class="w-16 h-16 rounded-full bg-[#383A40] flex items-center justify-center text-white text-xl font-bold shrink-0">${escapeHtmlAi(gName.slice(0, 1))}</div>`}
              </div>
              <button type="button" onclick="handleInviteCardAction('${escapeHtmlAi(code)}', '${escapeHtmlAi(gid)}', '${escapeHtmlAi(chId)}', '${escapeHtmlAi(chName)}', true)"
                class="w-full h-9 rounded-[6px] bg-[#3F4147] hover:bg-[#4E5058] text-white text-[13.5px] font-semibold transition-colors">Mở</button>
              <div class="flex items-center gap-1.5 text-[11px] text-[#949BA4]">
                <i data-lucide="eye-off" class="w-3.5 h-3.5 shrink-0"></i>
                <span class="truncate">Chỉ thành viên máy chủ mới có thể thấy ai đang ở trong kênh thoại</span>
              </div>
            </div>`;
        } else {
          card.innerHTML = `
            <div class="space-y-2.5">
              <div class="text-[11px] font-bold uppercase tracking-wider text-[#B5BAC1]">Bạn đã được mời tham gia máy chủ</div>
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  ${iconUrl ? `<img src="${iconUrl}" class="w-12 h-12 rounded-2xl object-cover shrink-0" />` : `<div class="w-12 h-12 rounded-2xl bg-[#5865F2] text-white flex items-center justify-center font-bold text-lg shrink-0">${escapeHtmlAi(gName.slice(0, 1))}</div>`}
                  <div class="min-w-0">
                    <div class="text-[15px] font-bold text-white truncate">${escapeHtmlAi(gName)}</div>
                    <div class="flex items-center gap-3 text-[11.5px] text-[#949BA4] mt-0.5">
                      <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#23A55A]"></span>${Number(info.approximate_presence_count || 0).toLocaleString()} Trực tuyến</span>
                      <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#80848E]"></span>${Number(info.approximate_member_count || 0).toLocaleString()} Thành viên</span>
                    </div>
                  </div>
                </div>
                <button type="button" onclick="joinDiscordInviteCode('${escapeHtmlAi(code)}')"
                  class="px-4 h-9 rounded-[5px] bg-[#248046] hover:bg-[#1A6334] text-white text-[13px] font-semibold shrink-0 transition-colors">Tham gia</button>
              </div>
            </div>`;
        }
        refreshIcons();
      }));
    }

    async function handleInviteCardAction(code, guildId, channelId, channelName, isVoice) {
      const alreadyInGuild = Boolean(guildId && (state.guilds || []).some(g => String(g.id) === String(guildId)));
      if (isVoice && alreadyInGuild && channelId) {
        if (String(state.activeGuildId || '') !== String(guildId)) {
          await selectInboxGuild(guildId);
        }
        await joinDiscordLiteVoice(channelId, channelName || 'Voice');
        await openVoiceStage(guildId, channelId, channelName || 'Voice');
        return;
      }
      await joinDiscordInviteCode(code);
    }

    async function joinDiscordInviteCode(code, captchaKey = '', captchaRqtoken = '') {
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch('/api/discord/join_invite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ invite: code, account_id: accIdParam, captcha_key: captchaKey, captcha_rqtoken: captchaRqtoken })
        });
        const data = await res.json();
        if (data && data.success) {
          closeDiscordCaptchaModal();
          showToast(data.message || 'Đã tham gia lời mời!');
          await syncRealInbox();
        } else if (data && data.captcha_required) {
          openDiscordCaptchaModal(data, (tok, rq) => joinDiscordInviteCode(code, tok, rq));
        } else {
          showToast((data && data.message) || 'Không thể tham gia lời mời');
        }
      } catch (e) { showToast('Lỗi kết nối khi tham gia lời mời'); }
    }

    async function triggerDiscordComponentInteraction(msgId, appId, customId, btnEl) {
      const chId = String(state.activeInboxId || '');
      if (!chId || !msgId || !customId) return;
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      if (btnEl) {
        btnEl.classList.add('opacity-70', 'scale-95');
        btnEl.dataset.origHtml = btnEl.innerHTML;
        btnEl.innerHTML = `<span class="inline-block w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin"></span><span>${escapeHtmlAi(btnEl.textContent.trim())}</span>`;
      }
      try {
        const res = await fetch('/api/discord/interact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel_id: chId,
            guild_id: state.activeGuildId || '',
            message_id: String(msgId),
            application_id: String(appId || ''),
            custom_id: String(customId),
            account_id: accIdParam
          })
        });
        const d = await res.json();
        if (!d || !d.success) {
          showToast((d && d.message) || 'Bot không phản hồi nút này');
        } else {
          if (d.modal && typeof openDiscordBotModal === 'function') {
            openDiscordBotModal(d.modal);
          }
          if (Array.isArray(d.ephemeral_messages) && d.ephemeral_messages.length) {
            const cur = state.activeInboxMessages || [];
            const seen = new Set(cur.map(x => String(x.id)));
            const freshEphs = d.ephemeral_messages.filter(x =>
              (!x.channel_id || String(x.channel_id) === chId) && !seen.has(String(x.id))
            );
            if (freshEphs.length && String(state.activeInboxId || '') === chId) {
              state.activeInboxMessages = [...cur, ...freshEphs].slice(-120);
              renderInboxMessages(freshEphs, true);
            }
          }
          setTimeout(pollActiveInboxChannel, 300);
        }
      } catch (e) {
      } finally {
        if (btnEl) {
          btnEl.classList.remove('opacity-70', 'scale-95');
          if (btnEl.dataset.origHtml) btnEl.innerHTML = btnEl.dataset.origHtml;
        }
      }
    }

    let _activeBotModalMeta = null;
    function openDiscordBotModal(modalData) {
      _activeBotModalMeta = modalData;
      const modal = document.getElementById('dc-bot-modal');
      const title = document.getElementById('dc-bot-modal-title');
      const fields = document.getElementById('dc-bot-modal-fields');
      if (!modal || !fields) return;
      if (title) title.textContent = modalData.title || 'Biểu mẫu Discord';
      const rows = modalData.components || [];
      fields.innerHTML = rows.map((row, idx) => {
        const inner = (row.components && row.components[0]) || row;
        const cid = inner.custom_id || `field_${idx}`;
        const lbl = inner.label || 'Nhập thông tin';
        const ph = inner.placeholder || '';
        const val = inner.value || '';
        const isLong = Number(inner.style || 1) === 2;
        return `
          <div>
            <label class="block text-[11px] font-semibold uppercase text-zinc-300 mb-1">${escapeHtmlAi(lbl)}</label>
            ${isLong
            ? `<textarea data-bm-cid="${escapeHtmlAi(cid)}" rows="3" placeholder="${escapeHtmlAi(ph)}" class="dc-bm-inp w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/15 text-[12.5px] text-white focus:outline-none focus:border-[#5865F2]">${escapeHtmlAi(val)}</textarea>`
            : `<input type="text" data-bm-cid="${escapeHtmlAi(cid)}" value="${escapeHtmlAi(val)}" placeholder="${escapeHtmlAi(ph)}" class="dc-bm-inp w-full px-3 h-9 rounded-xl bg-[#111214] border border-white/15 text-[12.5px] text-white focus:outline-none focus:border-[#5865F2]" />`}
          </div>`;
      }).join('');
      modal.classList.remove('hidden');
    }

    async function submitDiscordBotModal() {
      if (!_activeBotModalMeta) return;
      const inps = Array.from(document.querySelectorAll('#dc-bot-modal-fields .dc-bm-inp'));
      const comps = inps.map(el => ({
        type: 1,
        components: [{ type: 4, custom_id: el.dataset.bmCid, value: el.value || '' }]
      }));
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      document.getElementById('dc-bot-modal').classList.add('hidden');
      try {
        const res = await fetch('/api/discord/modal_submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel_id: String(_activeBotModalMeta.channel_id || state.activeInboxId || ''),
            guild_id: String(_activeBotModalMeta.guild_id || state.activeGuildId || ''),
            application_id: String(_activeBotModalMeta.application_id || ''),
            id: String(_activeBotModalMeta.id || ''),
            custom_id: String(_activeBotModalMeta.custom_id || ''),
            components: comps,
            account_id: accIdParam
          })
        });
        const d = await res.json();
        if (d && d.success) showToast('Đã gửi biểu mẫu!');
      } catch (e) { }
    }

    function dismissEphemeralMsg(msgId) {
      state.activeInboxMessages = (state.activeInboxMessages || []).filter(m => String(m.id) !== String(msgId));
      const el = document.querySelector(`[data-msg-id="${msgId}"]`);
      if (el) el.remove();
    }

    let _discordEventSource = null;
    function _cacheMessageMentions(msg) {
      if (!msg) return;
      if (msg.author_id && msg.author_name) cacheDiscordUserName(msg.author_id, msg.author_name);
      if (msg.mentions_map && typeof msg.mentions_map === 'object') {
        Object.entries(msg.mentions_map).forEach(([k, v]) => cacheDiscordUserName(k, v));
      }
    }

    function upsertVoiceChatMessage(msg) {
      if (!msg || !msg.id) return;
      if (!state.activeVoiceChannelId) return;
      if (msg.channel_id && String(msg.channel_id) !== String(state.activeVoiceChannelId)) return;
      _cacheMessageMentions(msg);
      const list = state.voiceChatMessages || [];
      if (list.some(x => String(x.id) === String(msg.id))) return;
      state.voiceChatMessages = [...list, msg].slice(-80);
      const sp = document.getElementById('voice-split-chat-pane');
      if (sp && !sp.classList.contains('hidden')) renderVoiceSplitChatMsgs();
    }

    function upsertActiveInboxMessage(msg, pendingId = '') {
      if (!msg || !msg.id) return;
      if (msg.channel_id && String(msg.channel_id) !== String(state.activeInboxId || '')) return;
      _cacheMessageMentions(msg);
      const list = state.activeInboxMessages || [];
      const messageId = String(msg.id);
      const existingCount = list.filter(item => String(item.id) === messageId).length;
      const pending = list.find(item => {
        if (!String(item.id).startsWith('tmp_') || !item.pending) return false;
        if (pendingId) return String(item.id) === String(pendingId);
        const sameAuthor = !item.author_id || !msg.author_id || String(item.author_id) === String(msg.author_id);
        return sameAuthor && item.content === msg.content;
      });
      if (existingCount === 1 && !pending) return;

      const updated = list.filter(item =>
        String(item.id) !== messageId && (!pending || String(item.id) !== String(pending.id))
      );
      updated.push(msg);
      state.activeInboxMessages = updated.slice(-120);
      _lruSet(channelMsgCache, String(state.activeInboxId), state.activeInboxMessages, CACHE_MAX_CH);
      if (pending || existingCount > 1) {
        renderInboxMessages(state.activeInboxMessages, false);
      } else {
        renderInboxMessages([msg], true);
      }
    }

    function initDiscordRealtimeStream() {
      if (!location.protocol.startsWith('http') || !window.EventSource) return;
      if (_discordEventSource) return;
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const es = new EventSource(`/api/discord/stream?account_id=${encodeURIComponent(accIdParam)}`);
      _discordEventSource = es;

      es.addEventListener('message_create', (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (!msg || !msg.id || !msg.channel_id) return;
          const mCid = String(msg.channel_id);
          if (state.activeInboxId && mCid === String(state.activeInboxId)) {
            const list = state.activeInboxMessages || [];
            if (!list.some(x => String(x.id) === String(msg.id)) ||
              list.some(x => String(x.id).startsWith('tmp_') && x.pending && x.content === msg.content)) {
              upsertActiveInboxMessage(msg);
            }
          }
          if (state.activeVoiceChannelId && mCid === String(state.activeVoiceChannelId)) {
            upsertVoiceChatMessage(msg);
          }
        } catch (e) { }
      });

      es.addEventListener('interaction_modal', (ev) => {
        try {
          const md = JSON.parse(ev.data);
          if (md && md.custom_id) openDiscordBotModal(md);
        } catch (e) { }
      });

      es.addEventListener('channel_create', (ev) => {
        try {
          const ch = JSON.parse(ev.data);
          if (ch && ch.id && String(ch.guild_id) === String(state.activeGuildId || '')) {
            const ctype = Number(ch.type || 0);
            ch.is_voice = ctype === 2 || ctype === 13;
            ch.is_announcement = ctype === 5;
            ch.is_forum = ctype === 15 || ctype === 16;
            ch.voice_members = ch.voice_members || [];
            if (!state.guildChannels.some(x => String(x.id) === String(ch.id))) {
              state.guildChannels = [...state.guildChannels, ch];
              renderGuildChannelsList();
            }
          }
        } catch (e) { }
      });

      es.addEventListener('channel_delete', (ev) => {
        try {
          const ch = JSON.parse(ev.data);
          if (ch && ch.id && String(ch.guild_id) === String(state.activeGuildId || '')) {
            state.guildChannels = (state.guildChannels || []).filter(x => String(x.id) !== String(ch.id));
            renderGuildChannelsList();
          }
        } catch (e) { }
      });

      es.addEventListener('voice_state_update', (ev) => {
        try {
          const vs = JSON.parse(ev.data);
          if (!vs) return;
          if (vs.channels && Array.isArray(state.guildChannels)) {
            state.guildChannels.forEach(ch => {
              if (ch.is_voice) {
                ch.voice_members = vs.channels[String(ch.id)] || [];
              }
            });
          }
          const myProf = state.myDiscordProfile || {};
          const mainAcc = getMainAccount() || {};
          const selfId = String(myProf.id || mainAcc.discord_id || SERVER_CONTEXT.discordId || '');
          if (selfId && String(vs.user_id || '') === selfId) {
            const newCid = vs.channel_id ? String(vs.channel_id) : '';
            if (newCid && String(state.activeVoiceChannelId || '') !== newCid) {
              const movedCh = (state.guildChannels || []).find(c => String(c.id) === newCid);
              const movedName = (movedCh && movedCh.name) || state.activeVoiceChannelName || 'Phòng thoại';
              const gObj = (state.guilds || []).find(g => String(g.id) === String(vs.guild_id || state.activeGuildId || ''));
              updateDiscordLiteVoiceDock({
                is_running: true,
                channel_id: newCid,
                channel_name: movedName,
                guild_name: gObj ? gObj.name : '',
                self_mute: state.voiceMute,
                self_deaf: state.voiceDeaf,
              });
            }
          }
          if (state.activeGuildId) renderGuildChannelsList();
          const stEl = document.getElementById('inbox-voice-stage');
          if (stEl && !stEl.classList.contains('hidden') && state.activeVoiceChannelId &&
            vs.channels && vs.channels[String(state.activeVoiceChannelId)]) {
            refreshVoiceStageMembers(state.activeGuildId || '', String(state.activeVoiceChannelId));
          }
        } catch (e) { }
      });

      es.onerror = () => {
        es.close();
        _discordEventSource = null;
        setTimeout(() => { if (state.workspace === 'vault') initDiscordRealtimeStream(); }, 4000);
      };
    }

    function renderDiscordStatusBadge(status, isMobile = false, ringColor = '#2B2D31', size = 12) {
      const st = status || 'offline';
      const s = size;
      if (st === 'online' && isMobile) {
        return `<span title="Trực tuyến trên Di động" class="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-sm z-20" style="background:${ringColor}; padding:1px;">
          <svg width="${s - 2}" height="${s}" viewBox="0 0 10 14" fill="none"><rect x="1" y="0.5" width="8" height="13" rx="1.8" fill="#23A55A"/><rect x="2.5" y="2.5" width="5" height="7" rx="0.5" fill="${ringColor}"/><circle cx="5" cy="11.3" r="0.9" fill="${ringColor}"/></svg>
        </span>`;
      }
      if (st === 'idle') {
        return `<span title="Chờ (Idle)" class="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full z-20" style="background:${ringColor}; padding:1.5px;">
          <svg width="${s}" height="${s}" viewBox="0 0 12 12" fill="none"><path d="M9.8 8.3A4.8 4.8 0 0 1 3.7 2.2a4.8 4.8 0 1 0 6.1 6.1Z" fill="#F0B232"/></svg>
        </span>`;
      }
      if (st === 'dnd') {
        return `<span title="Không làm phiền" class="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full z-20" style="background:${ringColor}; padding:1.5px;">
          <svg width="${s}" height="${s}" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="5" fill="#F23F43"/><rect x="3" y="5" width="6" height="2" rx="1" fill="${ringColor}"/></svg>
        </span>`;
      }
      if (st === 'offline') {
        return `<span title="Ngoại tuyến" class="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full z-20" style="background:${ringColor}; padding:1.5px;">
          <svg width="${s}" height="${s}" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="4" stroke="#80848E" stroke-width="2.2" fill="${ringColor}"/></svg>
        </span>`;
      }
      return `<span title="Trực tuyến" class="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full z-20" style="background:#23A55A; border:2px solid ${ringColor};"></span>`;
    }

    function renderInboxReactionButtons(msgId, reactions) {
      const buttons = (reactions || []).map(reaction => {
        const iconHtml = reaction.url
          ? `<img src="${escapeHtmlAi(reaction.url)}" alt="${escapeHtmlAi(reaction.emoji)}" class="w-4 h-4 object-contain shrink-0" loading="lazy" />`
          : `<span>${escapeHtmlAi(reaction.emoji)}</span>`;
        return `<button type="button" data-msg-id="${escapeHtmlAi(msgId)}" data-emoji="${escapeHtmlAi(reaction.key || reaction.emoji)}" data-me="${reaction.me ? '1' : '0'}" onclick="reactInboxMessage(this.dataset.msgId, this.dataset.emoji, this.dataset.me==='1')" class="inline-flex items-center gap-1.5 px-2 h-[26px] rounded-[8px] text-[13px] font-semibold border transition-colors ${reaction.me ? 'bg-[#5865F2]/20 border-[#5865F2] text-white' : 'bg-[#2B2D31] border-white/[0.06] text-[#B5BAC1] hover:border-white/20 hover:text-white'}">${iconHtml}<span class="tabular-nums">${reaction.count}</span></button>`;
      }).join('');
      return `<div data-msg-reactions class="${buttons ? 'flex flex-wrap gap-1 mt-1.5' : ''}">${buttons}</div>`;
    }

    function _extractYoutubeId(url) {
      const m = String(url || '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
      return m ? m[1] : '';
    }

    function _extractTiktokId(url) {
      const m = String(url || '').match(/tiktok\.com\/(?:@[^/]+\/video|v|embed\/v2)\/(\d+)/i);
      return m ? m[1] : '';
    }

    function _buildRichEmbedHtml(e, msg) {
      if (!e) return '';
      const eUrl = e.url || '';
      const etype = (e.type || 'rich').toLowerCase();
      const vidUrl = (e.video && (e.video.proxy_url || e.video.url)) || '';
      const imgUrl = e.image || e.thumbnail || '';
      const isGifv = etype === 'gifv' || /klipy\.com|tenor\.com|giphy\.com/i.test(eUrl);

      // 1. Borderless Auto-Playing GIF / GIFV (Tenor / Klipy / Giphy) matching 1:1 Discord (Ảnh 7)
      if (isGifv) {
        const isPlayableVid = /\.(mp4|webm|mov)(\?|$)/i.test(vidUrl) || /media\.discordapp\.net|cdn\.discordapp\.com|tenor\.com.*\.mp4/i.test(vidUrl);
        const arStyle = (e.video && e.video.width && e.video.height) ? `style="aspect-ratio:${Number(e.video.width)}/${Number(e.video.height)};"` : '';
        const mediaEl = (vidUrl && isPlayableVid)
          ? `<video src="${escapeHtmlAi(vidUrl)}" autoplay loop muted playsinline ${arStyle} class="max-h-[280px] max-w-[360px] rounded-[8px] block object-contain bg-black/20"></video>`
          : (imgUrl ? `<img src="${escapeHtmlAi(imgUrl)}" alt="${escapeHtmlAi(e.title || 'GIF')}" class="max-h-[280px] max-w-[360px] rounded-[8px] block object-contain" loading="lazy" />` : '');
        if (!mediaEl) return '';
        return `<div class="dc-gifv-wrap relative group/gif inline-block mt-1 rounded-[8px] overflow-hidden"><button type="button" onclick="showToast('Đã lưu GIF vào mục Yêu thích')" title="Yêu thích GIF" class="hidden group-hover/gif:flex absolute top-2 left-2 z-10 w-7 h-7 rounded-[6px] bg-black/70 text-[#B5BAC1] hover:text-amber items-center justify-center"><i data-lucide="star" class="w-4 h-4"></i></button>${mediaEl}</div>`;
      }

      const bCol = e.color || '#1FCAAD';
      const ytId = _extractYoutubeId(eUrl) || _extractYoutubeId(vidUrl);
      const ttId = _extractTiktokId(eUrl) || (/tiktok/i.test(e.provider || '') ? _extractTiktokId(vidUrl) : '');
      const hasDirectMp4 = Boolean(vidUrl && (/\.(mp4|webm|mov)(\?|$)/i.test(vidUrl) || /media\.discordapp\.net|cdn\.discordapp\.com/i.test(vidUrl)));

      let mediaPreviewHtml = '';
      if (hasDirectMp4) {
        mediaPreviewHtml = `<video src="${escapeHtmlAi(vidUrl)}" poster="${escapeHtmlAi(imgUrl)}" controls playsinline preload="metadata" class="mt-1.5 max-h-[340px] w-full max-w-[420px] rounded-lg bg-black"></video>`;
      } else if (ytId) {
        mediaPreviewHtml = `<div class="mt-1.5 w-full max-w-[420px] aspect-video rounded-lg overflow-hidden bg-black border border-white/10"><iframe src="https://www.youtube-nocookie.com/embed/${escapeHtmlAi(ytId)}" class="w-full h-full border-0" allowfullscreen loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"></iframe></div>`;
      } else if (ttId) {
        mediaPreviewHtml = `<div class="mt-1.5"><button type="button" onclick="this.outerHTML='<iframe src=\\'https://www.tiktok.com/embed/v2/${escapeHtmlAi(ttId)}\\' class=\\'w-[325px] max-w-full h-[540px] rounded-lg border-0 bg-black\\' allowfullscreen allow=\\'autoplay; encrypted-media\\'></iframe>'" class="relative block rounded-lg overflow-hidden group/tt max-w-[260px] text-left bg-black">${imgUrl ? `<img src="${escapeHtmlAi(imgUrl)}" class="max-h-[320px] w-full object-cover opacity-90 group-hover/tt:brightness-110 transition-all" />` : '<div class="w-[240px] h-[300px] bg-zinc-900"></div>'}<span class="absolute inset-0 flex items-center justify-center"><span class="w-12 h-12 rounded-full bg-black/70 border border-white/25 text-white flex items-center justify-center shadow-xl group-hover/tt:scale-110 transition-transform"><i data-lucide="play" class="w-5 h-5 fill-current ml-0.5"></i></span></span></button></div>`;
      } else if (e.image) {
        mediaPreviewHtml = `<button type="button" data-lb-url="${escapeHtmlAi(e.image)}" data-lb-author="${escapeHtmlAi(msg.author_name)}" data-lb-avatar="${escapeHtmlAi(msg.author_avatar || '')}" data-lb-time="${escapeHtmlAi(formatDiscordTimestamp(msg.timestamp || ''))}" onclick="openImageLightbox(this.dataset.lbUrl, this.dataset.lbAuthor, this.dataset.lbAvatar, this.dataset.lbTime)" class="block mt-1 text-left"><img src="${escapeHtmlAi(e.image)}" class="max-h-56 rounded-lg object-cover cursor-zoom-in" loading="lazy" /></button>`;
      }

      const fieldsHtml = (e.fields || []).length
        ? `<div class="grid grid-cols-2 gap-2 pt-1">${e.fields.map(f => `<div class="${f.inline ? '' : 'col-span-2'}"><div class="font-semibold text-[11px] text-zinc-200">${escapeHtmlAi(f.name)}</div><div class="text-zinc-300">${formatDiscordMarkdown(f.value)}</div></div>`).join('')}</div>`
        : '';
      return `<div class="dc-embed-card mt-1.5 p-3 rounded-[8px] bg-[#2B2D31] border border-white/[0.06] text-[13px] space-y-1.5 max-w-[520px] w-fit" style="border-left: 4px solid ${escapeHtmlAi(bCol)};">
        ${e.provider ? `<div class="text-[11px] text-[#949BA4]">${escapeHtmlAi(e.provider)}</div>` : ''}
        ${e.author ? `<div class="flex items-center gap-1.5 text-[12px] font-semibold text-white">${e.author.icon_url ? `<img src="${escapeHtmlAi(e.author.icon_url)}" class="w-4 h-4 rounded-full object-cover" />` : ''}<span>${escapeHtmlAi(e.author.name)}</span></div>` : ''}
        ${e.title ? `<div class="font-bold text-[14px] text-white">${eUrl ? `<a href="${escapeHtmlAi(eUrl)}" target="_blank" rel="noopener" class="text-[#00A8FC] hover:underline">${escapeHtmlAi(e.title)}</a>` : formatDiscordMarkdown(e.title)}</div>` : ''}
        ${e.description && !ytId && !ttId ? `<div class="text-zinc-300 break-words leading-relaxed whitespace-pre-wrap text-[13px]">${formatDiscordMarkdown(e.description)}</div>` : ''}
        ${fieldsHtml}
        ${mediaPreviewHtml}
        ${e.footer ? `<div class="pt-1 flex items-center gap-1.5 text-[11px] text-[#949BA4]">${e.footer.icon_url ? `<img src="${escapeHtmlAi(e.footer.icon_url)}" class="w-3.5 h-3.5 rounded-full object-cover" />` : ''}<span>${escapeHtmlAi(e.footer.text)}</span></div>` : ''}
      </div>`;
    }

    function _isSoloMediaLink(content, embeds) {
      const trimmed = String(content || '').trim();
      if (!/^https?:\/\/\S+$/i.test(trimmed)) return false;
      const gifHost = /klipy\.com|tenor\.com\/view|giphy\.com\/gifs|\.(gif|gifv)(\?|$)/i.test(trimmed);
      if (gifHost && (embeds || []).some(e => e && ((e.type || '').toLowerCase() === 'gifv' || /klipy\.com|tenor\.com|giphy\.com/i.test(e.url || '')))) {
        return true;
      }
      return false;
    }

    function renderInboxMessages(msgs, append = false, opts = {}) {
      const detailEl = document.getElementById('inbox-detail');
      if (!detailEl) return;
      const preserveScroll = Boolean(opts && opts.preserveScroll);
      const prependOnly = Boolean(opts && opts.prependOnly);
      const prevScrollHeight = detailEl.scrollHeight;
      const prevScrollTop = detailEl.scrollTop;
      if (prependOnly) {
        const oldWelcome = detailEl.querySelector('.dc-channel-welcome');
        if (oldWelcome) oldWelcome.remove();
      }
      const mainAcc = getMainAccount();
      const myDiscordId = mainAcc?.discord_id || state.myDiscordProfile?.id || SERVER_CONTEXT.discordId || '';

      const buildWelcomeBlock = (emptyMode = false) => {
        let chTitle = 'kênh này';
        let chRawName = '';
        let chTopic = '';
        let dmObj = null;
        if (state.activeGuildId && state.activeGuildChannelName) {
          chRawName = state.activeGuildChannelName;
          chTitle = `#${chRawName}`;
          chTopic = state.activeGuildChannelTopic || '';
        } else if (state.activeInboxId) {
          dmObj = (state.inbox || []).find(t => String(t.id) === String(state.activeInboxId));
          chTitle = dmObj ? `@${dmObj.from}` : 'cuộc trò chuyện này';
        }
        const badgeHtml = dmObj && dmObj.avatar
          ? `<img src="${escapeHtmlAi(dmObj.avatar)}" class="w-[68px] h-[68px] rounded-full object-cover mb-3" />`
          : `<div class="w-[68px] h-[68px] rounded-full bg-[#41434A] flex items-center justify-center text-[38px] font-light text-white mb-3">#</div>`;
        const editBtn = (state.activeGuildId && chRawName)
          ? `<button type="button" onclick="openChannelSettingsModal(state.activeInboxId)" class="mt-3 w-fit px-3 h-8 rounded-[6px] bg-[#35373C] hover:bg-[#404249] text-[#DBDEE1] hover:text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"><i data-lucide="pencil" class="w-3.5 h-3.5"></i><span>Chỉnh sửa kênh</span></button>`
          : '';
        return `<div class="dc-channel-welcome ${emptyMode ? 'min-h-full flex flex-col justify-end px-4 pb-6 pt-12' : 'px-4 pt-6 pb-4 mb-3 border-b border-white/[0.07]'}">
          ${badgeHtml}
          <h2 class="text-[28px] sm:text-[32px] font-bold text-white leading-tight">Chào mừng bạn đến với ${escapeHtmlAi(chTitle)}!</h2>
          <p class="text-[14px] text-[#B5BAC1] mt-1.5">${chRawName ? `Đây là sự khởi đầu của kênh #${escapeHtmlAi(chRawName)}.${chTopic ? ' ' + escapeHtmlAi(chTopic) : ''}` : `Đây là sự khởi đầu của lịch sử tin nhắn trực tiếp với ${escapeHtmlAi(chTitle)}.`}</p>
          ${editBtn}
        </div>`;
      };

      if (!msgs || !msgs.length) {
        if (!append) {
          detailEl.innerHTML = buildWelcomeBlock(true);
          renderInboxMembersPanel([]);
          refreshIcons();
        }
        return;
      }

      const topRecentReactions = getTopRecentEmojis(3);
      let lastDateKey = '';
      let prevAuthorId = '';
      let prevTsMs = 0;
      const html = msgs.map(m => {
        _cacheMessageMentions(m);
        const isMe = m.author_id && String(m.author_id) === String(myDiscordId);
        const dateKey = getDiscordDateKey(m.timestamp);
        let dateDivider = '';
        if (!append && dateKey && dateKey !== lastDateKey) {
          lastDateKey = dateKey;
          prevAuthorId = '';
          dateDivider = `<div class="flex items-center gap-3 px-4 my-2"><div class="flex-1 h-px bg-white/10"></div><span class="text-[10.5px] font-medium text-muted shrink-0">${dateKey}</span><div class="flex-1 h-px bg-white/10"></div></div>`;
        }
        const curTsMs = m.timestamp ? new Date(m.timestamp).getTime() : 0;
        const isGrouped = Boolean(!append && !m.referenced_message && prevAuthorId && String(m.author_id) === prevAuthorId && curTsMs && prevTsMs && (curTsMs - prevTsMs) < 300000);
        prevAuthorId = String(m.author_id || '');
        prevTsMs = curTsMs || prevTsMs;
        const refHtml = m.referenced_message
          ? `<div class="mb-1 pl-2 border-l-2 border-zinc-500/60 text-[10.5px] text-zinc-400 truncate"><span class="font-semibold text-zinc-300">@${escapeHtmlAi(m.referenced_message.author_name)}:</span> ${escapeHtmlAi(m.referenced_message.content)}</div>`
          : '';
        const attsHtml = (m.attachments || []).map(a => {
          const isImg = (a.content_type || '').startsWith('image/') || /\.(png|jpe?g|gif|webp)(\?|$)/i.test(a.url || '');
          const isVid = (a.content_type || '').startsWith('video/') || /\.(mp4|webm|mov)(\?|$)/i.test(a.url || '');
          if (isImg) {
            return `<button type="button" data-lb-url="${escapeHtmlAi(a.url)}" data-lb-author="${escapeHtmlAi(m.author_name)}" data-lb-avatar="${escapeHtmlAi(m.author_avatar || '')}" data-lb-time="${escapeHtmlAi(formatDiscordTimestamp(m.timestamp || ''))}" onclick="openImageLightbox(this.dataset.lbUrl, this.dataset.lbAuthor, this.dataset.lbAvatar, this.dataset.lbTime)" class="block mt-1.5 text-left"><img src="${a.proxy_url || a.url}" class="max-h-56 rounded-xl border border-white/10 object-cover hover:brightness-110 transition-all cursor-zoom-in" loading="lazy" /></button>`;
          }
          if (isVid) {
            return `<video src="${a.url}" controls class="mt-1.5 max-h-56 rounded-xl border border-white/10 w-full max-w-md"></video>`;
          }
          return `<a href="${a.url}" target="_blank" rel="noopener" class="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-obsidian border border-hairline text-[11px] text-sky-400 hover:underline"><i data-lucide="file" class="w-3 h-3"></i><span>${escapeHtmlAi(a.filename)}</span></a>`;
        }).join('');
        const embHtml = (m.embeds || []).map(e => _buildRichEmbedHtml(e, m)).join('');
        const compStyleMap = {
          1: 'bg-[#5865F2] hover:bg-[#4752C4] text-white',
          2: 'bg-[#4E5058] hover:bg-[#6D6F78] text-white',
          3: 'bg-[#248046] hover:bg-[#1A6334] text-white',
          4: 'bg-[#DA373C] hover:bg-[#A12828] text-white',
          5: 'bg-[#4E5058] hover:bg-[#6D6F78] text-white'
        };
        const compsHtml = (m.components || []).length
          ? `<div class="mt-2 space-y-1.5">${m.components.map(row => `<div class="flex flex-wrap gap-1.5">${row.map(b => {
            const cls = `dc-comp-btn px-3 h-8 rounded-md text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors ${compStyleMap[b.style] || compStyleMap[2]} ${b.disabled ? 'opacity-45 cursor-not-allowed' : ''}`;
            const ico = b.emoji_url ? `<img src="${b.emoji_url}" class="w-4 h-4 object-contain" />` : (b.emoji ? `<span>${escapeHtmlAi(b.emoji)}</span>` : '');
            if (b.style === 5 && b.url) {
              return `<a href="${escapeHtmlAi(b.url)}" target="_blank" rel="noopener" class="${cls}">${ico}<span>${escapeHtmlAi(b.label || 'Link')}</span></a>`;
            }
            return `<button type="button" ${b.disabled ? 'disabled' : ''} data-msg-id="${escapeHtmlAi(m.id)}" data-app-id="${escapeHtmlAi(m.application_id || m.author_id || '')}" data-custom-id="${escapeHtmlAi(b.custom_id || '')}" onclick="triggerDiscordComponentInteraction(this.dataset.msgId, this.dataset.appId, this.dataset.customId, this)" class="${cls}">${ico}<span>${escapeHtmlAi(b.label || '')}</span></button>`;
          }).join('')}</div>`).join('')}</div>`
          : '';
        const rxHtml = renderInboxReactionButtons(m.id, m.reactions || []);
        const stkHtml = (m.sticker_items || []).length
          ? `<div class="flex flex-wrap gap-2 mt-1.5">${m.sticker_items.map(s => {
            const isLottie = Boolean(s.is_lottie || Number(s.format_type) === 3);
            if (isLottie) {
              return `<div class="dc-lottie-sticker w-32 h-32 rounded-xl overflow-hidden flex items-center justify-center bg-white/[0.02]" data-sticker-id="${escapeHtmlAi(s.id)}" data-sticker-name="${escapeHtmlAi(s.name || 'Sticker')}" data-sticker-preview="${escapeHtmlAi(s.url)}"><img src="${s.url}" alt="${escapeHtmlAi(s.name || 'Sticker')}" class="w-full h-full object-contain" loading="lazy" decoding="async" /></div>`;
            }
            return `<div class="inline-flex items-center justify-center"><img src="${s.url}" title="${escapeHtmlAi(s.name)}" class="w-28 h-28 object-contain rounded-xl bg-white/[0.03]" loading="lazy" onerror="this.onerror=null; this.outerHTML='<div class=\\'px-3 py-2 rounded-xl bg-obsidian border border-white/10 inline-flex items-center gap-2 text-[12px] text-zinc-200\\'><span>✨</span><span>${escapeHtmlAi(s.name || 'Sticker')}</span></div>';" /></div>`;
          }).join('')}</div>`
          : '';
        const pollHtml = m.poll ? _renderDiscordPollHtml(m) : '';
        const jumbo = _isEmojiOnlyMessage(m.content);
        const hideSoloUrl = _isSoloMediaLink(m.content, m.embeds);
        const textHtml = (m.content && !hideSoloUrl) ? `<div class="break-words whitespace-pre-wrap">${formatDiscordMarkdown(m.content, jumbo, m.mentions_map || null)}${m.edited ? ' <span class="text-[9.5px] text-zinc-500">(đã sửa)</span>' : ''}</div>` : '';
        const inviteCardsHtml = renderInviteCardsPlaceholder(m.content || '');

        const ephemHtml = m.ephemeral
          ? `<div class="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-400"><i data-lucide="eye" class="w-3 h-3"></i><span>Chỉ bạn mới có thể thấy điều này</span><span>•</span><button type="button" onclick="dismissEphemeralMsg('${escapeHtmlAi(m.id)}')" class="text-[#00A8FC] hover:underline font-medium">Bỏ qua tin nhắn</button></div>`
          : '';

        return `${dateDivider}
          <div data-msg-id="${escapeHtmlAi(m.id)}" class="dc-msg-row dc-msg-enter group relative flex items-start gap-4 px-4 ${isGrouped ? 'py-[2px] pl-[72px] dc-msg-grouped' : 'mt-[17px] py-[2px]'} ${m.ephemeral ? 'dc-ephemeral-msg my-1 py-2' : ''} transition-colors ${m.pending ? 'opacity-65' : ''}">
            ${isGrouped ? `<span class="hidden group-hover:inline-block absolute left-3 top-[5px] text-[10px] text-[#949BA4] select-none">${escapeHtmlAi((formatDiscordTimestamp(m.timestamp || '').split(' ').pop()) || '')}</span>` : `
            <div class="relative w-10 h-10 mt-0.5 shrink-0">
              <img src="${m.author_avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-10 h-10 rounded-full object-cover" />
              ${m.author_decoration ? `<img src="${m.author_decoration}" class="absolute inset-0 w-full h-full object-contain pointer-events-none scale-[1.24]" />` : ''}
            </div>`}
            <div class="min-w-0 flex-1 text-[15px] leading-[1.375rem]">
              ${refHtml}
              ${isGrouped ? '' : `
              <div class="flex items-baseline gap-1.5 mb-0.5">
                <span class="font-medium text-[15px] ${isMe ? 'text-white' : 'text-white'} hover:underline cursor-pointer">${escapeHtmlAi(m.author_name)}</span>
                ${m.author_clan ? `<span class="px-1.5 py-0.2 rounded bg-white/10 text-[10px] font-mono font-semibold text-[#DBDEE1] inline-flex items-center gap-1">${m.author_clan_badge ? `<img src="${m.author_clan_badge}" class="w-3 h-3 object-contain" />` : ''}${escapeHtmlAi(m.author_clan)}</span>` : ''}
                ${m.author_system ? '<span class="px-1 py-0.2 rounded-[3px] text-[9.5px] font-semibold bg-[#5865F2] text-white leading-tight">✓ CHÍNH THỨC</span>' : (m.author_bot ? '<span class="px-1 py-0.2 rounded-[3px] text-[9.5px] font-semibold bg-[#5865F2] text-white leading-tight">APP</span>' : '')}
                <span class="text-[11.5px] text-[#949BA4] ml-0.5">${escapeHtmlAi(formatDiscordTimestamp(m.timestamp || ''))}</span>
              </div>`}
              <div class="dc-msg-body text-[#DBDEE1]">${textHtml}</div>
              ${inviteCardsHtml}
              ${stkHtml}
              ${pollHtml}
              ${attsHtml}
              ${embHtml}
              ${compsHtml}
              ${rxHtml}
              ${ephemHtml}
            </div>
            <!-- Discord Floating Hover Action Bar (Normal Mode Screenshot 5 vs Shift-Held Screenshot 4) -->
            <div class="dc-msg-actions items-center gap-0.5 absolute -top-4 right-4 h-[34px] px-1 rounded-[8px] bg-[#2B2D31] border border-white/[0.08] shadow-lg z-20 text-[13px]">
              <!-- Shift Held Toolbar (ID Badge, Copy Link, Pin, Reply, Add Reaction, Edit, Forward, Delete) -->
              <button type="button" data-message-id="${escapeHtmlAi(m.id)}" onclick="copyInboxMessageId(this.dataset.messageId)" title="Sao chép ID tin nhắn" aria-label="Sao chép ID tin nhắn"
                class="dc-shift-only w-7 h-7 rounded-[6px] hover:bg-white/10 text-[#B5BAC1] hover:text-white items-center justify-center">
                <span class="px-1 py-[1px] rounded-[3px] border border-current text-[9px] font-bold leading-none">ID</span>
              </button>
              <button type="button" data-message-id="${escapeHtmlAi(m.id)}" onclick="copyInboxMessageLink(this.dataset.messageId)" title="Sao chép liên kết tin nhắn" aria-label="Sao chép liên kết tin nhắn"
                class="dc-shift-only w-7 h-7 rounded-[6px] hover:bg-white/10 text-[#B5BAC1] hover:text-white items-center justify-center"><i data-lucide="link" class="w-4 h-4"></i></button>
              <button type="button" data-message-id="${escapeHtmlAi(m.id)}" onclick="showToast('Đã ghim tin nhắn')" title="Ghim tin nhắn" aria-label="Ghim tin nhắn"
                class="dc-shift-only w-7 h-7 rounded-[6px] hover:bg-white/10 text-[#B5BAC1] hover:text-white items-center justify-center"><i data-lucide="pin" class="w-4 h-4"></i></button>

              <!-- Normal Hover Quick Reactions (Dynamic Top-3 Frequently Used) -->
              ${topRecentReactions.map(rc => {
                let rUrl = rc.url || '';
                const rawEmoji = String(rc.emoji || rc.key || '');
                const customMatch = !rUrl && rawEmoji.match(/^([a-zA-Z0-9_]+):(\d{15,22})$/);
                if (customMatch) rUrl = `https://cdn.discordapp.com/emojis/${customMatch[2]}.webp?size=44&quality=lossless`;
                const rLabel = rc.name || (customMatch ? customMatch[1] : rawEmoji);
                return `
                <button type="button" data-msg-id="${escapeHtmlAi(m.id)}" data-emoji="${escapeHtmlAi(rc.key)}" data-emoji-url="${escapeHtmlAi(rUrl)}" data-emoji-name="${escapeHtmlAi(rLabel)}"
                  onclick="reactInboxMessage(this.dataset.msgId, this.dataset.emoji, false, {emoji:this.textContent.trim(), name:this.dataset.emojiName, url:this.dataset.emojiUrl})"
                  title="Thả ${escapeHtmlAi(rLabel)}" aria-label="Thả ${escapeHtmlAi(rLabel)}"
                  class="dc-normal-only w-7 h-7 rounded-[6px] overflow-hidden hover:bg-white/10 inline-flex items-center justify-center shrink-0">
                  ${rUrl ? `<img src="${escapeHtmlAi(rUrl)}" alt="${escapeHtmlAi(rLabel)}" class="w-4 h-4 object-contain" />` : `<span class="truncate max-w-full">${escapeHtmlAi(rawEmoji)}</span>`}
                </button>`;
              }).join('')}

              <!-- Full Discord Emoji Reaction Picker Trigger -->
              <div class="relative inline-flex">
                <button type="button" data-msg-id="${escapeHtmlAi(m.id)}" onclick="openDiscordReactionPicker(this, this.dataset.msgId, event)" title="Thêm biểu cảm" aria-label="Thêm biểu cảm"
                  class="w-7 h-7 rounded-[6px] hover:bg-white/10 text-[#B5BAC1] hover:text-white inline-flex items-center justify-center"><i data-lucide="smile-plus" class="w-4 h-4"></i></button>
              </div>

              <!-- Shared / Contextual Edit, Reply, Forward, Delete, More (...) -->
              ${isMe ? `<button type="button" data-msg-id="${escapeHtmlAi(m.id)}" data-content="${escapeHtmlAi(m.content || '')}" onclick="editInboxMessage(this.dataset.msgId, this.dataset.content)" title="Sửa tin nhắn" aria-label="Sửa tin nhắn" class="w-7 h-7 rounded-[6px] hover:bg-white/10 text-[#B5BAC1] hover:text-white inline-flex items-center justify-center"><i data-lucide="pencil" class="w-4 h-4"></i></button>` : ''}
              <button type="button" data-msg-id="${escapeHtmlAi(m.id)}" data-author="${escapeHtmlAi(m.author_name)}" onclick="setInboxReplyTarget(this.dataset.msgId, this.dataset.author)" title="Trả lời" aria-label="Trả lời"
                class="w-7 h-7 rounded-[6px] hover:bg-white/10 text-[#B5BAC1] hover:text-white inline-flex items-center justify-center"><i data-lucide="reply" class="w-4 h-4"></i></button>
              <button type="button" data-message-id="${escapeHtmlAi(m.id)}" onclick="copyInboxMessageLink(this.dataset.messageId)" title="Chuyển tiếp / Sao chép liên kết" aria-label="Sao chép liên kết tin nhắn"
                class="w-7 h-7 rounded-[6px] hover:bg-white/10 text-[#B5BAC1] hover:text-white inline-flex items-center justify-center"><i data-lucide="forward" class="w-4 h-4"></i></button>

              ${isMe ? `<button type="button" data-msg-id="${escapeHtmlAi(m.id)}" onclick="deleteInboxMessage(this.dataset.msgId)" title="Xoá tin nhắn" aria-label="Xoá tin nhắn" class="dc-shift-only w-7 h-7 rounded-[6px] hover:bg-white/10 text-[#F23F43] items-center justify-center"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}

              <!-- Normal Mode Overflow (...) -->
              <div class="relative dc-normal-only">
                <button type="button" onclick="toggleInboxMsgMoreMenu(this)" title="Thêm" aria-label="Thêm tùy chọn"
                  class="w-7 h-7 rounded-[6px] hover:bg-white/10 text-[#B5BAC1] hover:text-white inline-flex items-center justify-center"><i data-lucide="more-horizontal" class="w-4 h-4"></i></button>
                <div class="dc-msg-more-menu hidden absolute right-0 bottom-full mb-1.5 w-44 p-1 rounded-[8px] bg-[#1E1F22] border border-white/15 shadow-2xl space-y-0.5 text-[12px] z-30">
                  <button type="button" data-message-id="${escapeHtmlAi(m.id)}" onclick="copyInboxMessageId(this.dataset.messageId); this.closest('.dc-msg-more-menu').classList.add('hidden')" class="w-full px-2.5 py-1.5 rounded-[5px] hover:bg-[#5865F2] text-left text-[#DBDEE1] hover:text-white flex items-center gap-2"><span class="px-1 rounded border border-current text-[8.5px] font-bold">ID</span><span>Sao chép ID tin nhắn</span></button>
                  <button type="button" data-message-id="${escapeHtmlAi(m.id)}" onclick="copyInboxMessageLink(this.dataset.messageId); this.closest('.dc-msg-more-menu').classList.add('hidden')" class="w-full px-2.5 py-1.5 rounded-[5px] hover:bg-[#5865F2] text-left text-[#DBDEE1] hover:text-white flex items-center gap-2"><i data-lucide="link" class="w-3.5 h-3.5"></i><span>Sao chép liên kết</span></button>
                  ${isMe ? `<button type="button" data-msg-id="${escapeHtmlAi(m.id)}" onclick="deleteInboxMessage(this.dataset.msgId)" class="w-full px-2.5 py-1.5 rounded-[5px] hover:bg-[#DA373C] text-left text-[#F23F43] hover:text-white flex items-center gap-2"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i><span>Xoá tin nhắn</span></button>` : ''}
                </div>
              </div>
            </div>
          </div>
        `;
      }).join('');

      const welcomeHtml = (!append && !opts?.skipWelcome) ? buildWelcomeBlock(false) : '';

      if (prependOnly) {
        detailEl.insertAdjacentHTML('afterbegin', welcomeHtml + html);
      } else if (append) {
        const prevEmpty = detailEl.querySelector('.dc-channel-welcome') && !(state.activeInboxMessages && state.activeInboxMessages.length > 1);
        if (prevEmpty) detailEl.innerHTML = buildWelcomeBlock(false) + html;
        else detailEl.insertAdjacentHTML('beforeend', html);
      } else {
        detailEl.innerHTML = welcomeHtml + html;
      }
      renderInboxMembersPanel(state.activeInboxMessages || msgs);
      hydrateLottieStickers(detailEl);
      hydrateInviteCards(detailEl);
      refreshIcons();
      if (preserveScroll) {
        detailEl.scrollTop = Math.max(0, (detailEl.scrollHeight - prevScrollHeight) + prevScrollTop);
      } else {
        detailEl.scrollTop = detailEl.scrollHeight;
      }
    }

    const lottieJsonCache = new Map();
    const lottieJsonRequests = new Map();
    const lottieStickerInstances = new Map();
    let lottieStickerObserver = null;
    async function getLottieStickerData(stickerId) {
      if (lottieJsonCache.has(stickerId)) return lottieJsonCache.get(stickerId);
      if (!lottieJsonRequests.has(stickerId)) {
        const request = fetch(`/api/discord/sticker_lottie/${encodeURIComponent(stickerId)}`)
          .then(res => {
            if (!res.ok) throw new Error(`Lottie request failed (${res.status})`);
            return res.json();
          })
          .then(data => {
            if (!data || typeof data !== 'object' || !data.layers) throw new Error('Invalid Lottie data');
            if (lottieJsonCache.size >= 80) lottieJsonCache.delete(lottieJsonCache.keys().next().value);
            lottieJsonCache.set(stickerId, data);
            return data;
          })
          .finally(() => lottieJsonRequests.delete(stickerId));
        lottieJsonRequests.set(stickerId, request);
      }
      return lottieJsonRequests.get(stickerId);
    }

    function cleanupDetachedLottieStickers() {
      for (const [el, animation] of lottieStickerInstances) {
        if (!el.isConnected) {
          if (lottieStickerObserver) lottieStickerObserver.unobserve(el);
          animation.destroy();
          lottieStickerInstances.delete(el);
        }
      }
    }

    async function loadVisibleLottieSticker(el) {
      if (el.dataset.lottieLoading === '1' || el.dataset.lottieDone === '1') return;
      const stickerId = el.dataset.stickerId || '';
      if (!stickerId) return;
      el.dataset.lottieLoading = '1';
      try {
        const animationData = await getLottieStickerData(stickerId);
        if (!el.isConnected || el.dataset.lottieVisible !== '1') return;
        el.innerHTML = '';
        const animation = window.lottie.loadAnimation({
          container: el,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          animationData: JSON.parse(JSON.stringify(animationData)),
        });
        lottieStickerInstances.set(el, animation);
        el.dataset.lottieDone = '1';
      } catch (err) {
        if (el.isConnected) {
          const preview = el.dataset.stickerPreview || '';
          el.innerHTML = preview
            ? `<img src="${preview}" alt="${escapeHtmlAi(el.dataset.stickerName || 'Sticker')}" class="w-full h-full object-contain" />`
            : `<span class="text-[12px] text-zinc-400">Sticker không tải được</span>`;
          el.dataset.lottieDone = '1';
        }
      } finally {
        delete el.dataset.lottieLoading;
      }
    }

    function hydrateLottieStickers(rootEl) {
      const scope = rootEl || document;
      if (!window.lottie || !window.IntersectionObserver) return;
      if (!lottieStickerObserver) {
        lottieStickerObserver = new IntersectionObserver(entries => {
          entries.forEach(entry => {
            const el = entry.target;
            const animation = lottieStickerInstances.get(el);
            if (!el.isConnected) {
              lottieStickerObserver.unobserve(el);
              if (animation) {
                animation.destroy();
                lottieStickerInstances.delete(el);
              }
            } else if (entry.isIntersecting) {
              el.dataset.lottieVisible = '1';
              if (animation) animation.play();
              else loadVisibleLottieSticker(el);
            } else {
              delete el.dataset.lottieVisible;
              if (animation) {
                animation.destroy();
                lottieStickerInstances.delete(el);
                el.innerHTML = '';
                delete el.dataset.lottieDone;
              }
            }
          });
        }, { root: document.getElementById('inbox-detail'), rootMargin: '120px 0px' });
      }
      scope.querySelectorAll('.dc-lottie-sticker:not([data-lottie-done])').forEach(el => {
        if (el.dataset.lottieObserved !== '1') {
          el.dataset.lottieObserved = '1';
          lottieStickerObserver.observe(el);
        }
      });
      cleanupDetachedLottieStickers();
    }

    function _renderDiscordPollHtml(m) {
      const poll = m.poll;
      if (!poll) return '';
      const msgId = String(m.id);
      const ansList = poll.answers || [];
      const totalVotes = Number(poll.total_votes !== undefined ? poll.total_votes : ansList.reduce((s, a) => s + Number(a.count || 0), 0));
      const anyVoted = ansList.some(a => Boolean(a.me_voted));
      const showRes = Boolean(poll.is_finalized || anyVoted || state.pollShowResults[msgId]);
      const multi = Boolean(poll.allow_multiselect);
      const pickedSet = new Set((state.pollSelections[msgId] || []).map(String));

      let remTxt = '';
      if (poll.is_finalized) remTxt = 'Đã kết thúc';
      else if (poll.expiry) {
        const diffH = Math.max(0, Math.round((new Date(poll.expiry).getTime() - Date.now()) / 3600000));
        remTxt = diffH >= 24 ? `${Math.round(diffH / 24)} ngày còn lại` : `${diffH}giờ còn lại`;
      }

      const optsHtml = ansList.map(a => {
        const aid = String(a.id || a.answer_id);
        const cnt = Number(a.count || 0);
        const pct = totalVotes > 0 ? Math.round((cnt * 100) / totalVotes) : 0;
        const isPicked = pickedSet.has(aid);
        const isMyVote = Boolean(a.me_voted);
        const emIcon = a.emoji_url
          ? `<img src="${escapeHtmlAi(a.emoji_url)}" class="w-4 h-4 object-contain shrink-0" />`
          : (a.emoji ? `<span class="text-[15px] leading-none shrink-0">${escapeHtmlAi(a.emoji)}</span>` : '');
        if (showRes) {
          return `
            <div class="dc-poll-opt relative overflow-hidden rounded-[8px] bg-[#35373C] border ${isMyVote ? 'border-[#5865F2]' : 'border-transparent'} min-h-[42px] px-3 py-2 flex items-center justify-between gap-2">
              <div class="absolute inset-y-0 left-0 bg-[#5865F2]/30 transition-all duration-300 pointer-events-none" style="width:${pct}%"></div>
              <div class="relative z-10 flex items-center gap-2 min-w-0 font-medium text-[14px] text-white">${emIcon}<span class="truncate">${escapeHtmlAi(a.text)}</span></div>
              <div class="relative z-10 flex items-center gap-2 shrink-0 text-[12px] font-semibold text-white">
                <span class="text-[#DBDEE1] font-normal">${cnt} phiếu</span>
                <span class="w-9 text-right tabular-nums">${pct}%</span>
                ${isMyVote ? `<span class="w-5 h-5 rounded-full bg-[#5865F2] text-white flex items-center justify-center"><i data-lucide="check" class="w-3 h-3 stroke-[3]"></i></span>` : ''}
              </div>
            </div>`;
        }
        return `
          <button type="button" onclick="togglePollChoice('${escapeHtmlAi(msgId)}', '${escapeHtmlAi(aid)}', ${multi ? 'true' : 'false'})"
            class="dc-poll-opt w-full text-left rounded-[8px] bg-[#35373C] hover:bg-[#3F4147] border ${isPicked ? 'border-[#5865F2]' : 'border-transparent'} min-h-[42px] px-3 py-2 flex items-center justify-between gap-2 transition-colors">
            <span class="flex items-center gap-2 min-w-0 font-medium text-[14px] text-white">${emIcon}<span class="truncate">${escapeHtmlAi(a.text)}</span></span>
            <span class="w-5 h-5 ${multi ? 'rounded-[4px]' : 'rounded-full'} border-2 ${isPicked ? 'bg-[#5865F2] border-[#5865F2] text-white' : 'border-[#B5BAC1]'} flex items-center justify-center shrink-0">
              ${isPicked ? '<i data-lucide="check" class="w-3 h-3 stroke-[3]"></i>' : ''}
            </span>
          </button>`;
      }).join('');

      let footerRightHtml = '';
      if (anyVoted && !poll.is_finalized) {
        footerRightHtml = `<button type="button" onclick="removeDiscordPollVote('${escapeHtmlAi(msgId)}')" class="px-3.5 h-8 rounded-[4px] bg-[#35373C] hover:bg-[#404249] text-white text-[13px] font-semibold transition-colors">Xóa phiếu bầu</button>`;
      } else if (showRes && !poll.is_finalized) {
        footerRightHtml = `<button type="button" onclick="togglePollShowResults('${escapeHtmlAi(msgId)}', false)" class="text-[13px] font-semibold text-[#DBDEE1] hover:underline">Quay lại bỏ phiếu</button>`;
      } else if (!poll.is_finalized) {
        const hasPick = pickedSet.size > 0;
        footerRightHtml = `
          <button type="button" onclick="togglePollShowResults('${escapeHtmlAi(msgId)}', true)" class="text-[13px] font-semibold text-[#DBDEE1] hover:underline px-2">Hiện kết quả</button>
          <button type="button" ${hasPick ? '' : 'disabled'} onclick="submitDiscordPollVote('${escapeHtmlAi(msgId)}')"
            class="px-4 h-8 rounded-[4px] bg-[#5865F2] hover:bg-[#4752C4] disabled:opacity-50 text-white text-[13px] font-semibold transition-colors">Bỏ phiếu</button>`;
      }

      return `
        <div class="dc-poll-card mt-2 p-4 rounded-[10px] bg-[#2B2D31] border border-white/[0.06] max-w-[460px] space-y-3">
          <div>
            <div class="text-[16px] font-bold text-white leading-snug">${escapeHtmlAi(poll.question)}</div>
            <div class="text-[12px] text-[#949BA4] mt-0.5">${multi ? 'Chọn một hoặc nhiều câu trả lời' : 'Chọn một câu trả lời'}</div>
          </div>
          <div class="space-y-2">${optsHtml}</div>
          <div class="pt-1 flex items-center justify-between gap-2 text-[12.5px] text-[#949BA4]">
            <span><strong class="text-white">${totalVotes} phiếu</strong>${remTxt ? ` · ${escapeHtmlAi(remTxt)}` : ''}</span>
            <div class="flex items-center gap-2">${footerRightHtml}</div>
          </div>
        </div>`;
    }

    function _reRenderSingleMessagePoll(msgId) {
      renderInboxMessages(state.activeInboxMessages || [], false, { preserveScroll: true });
    }

    function togglePollChoice(msgId, ansId, isMulti) {
      const k = String(msgId);
      const a = String(ansId);
      const cur = new Set((state.pollSelections[k] || []).map(String));
      if (isMulti) {
        if (cur.has(a)) cur.delete(a);
        else cur.add(a);
      } else {
        if (cur.has(a)) cur.clear();
        else { cur.clear(); cur.add(a); }
      }
      state.pollSelections[k] = Array.from(cur);
      _reRenderSingleMessagePoll(k);
    }

    function togglePollShowResults(msgId, showVal) {
      state.pollShowResults[String(msgId)] = Boolean(showVal);
      _reRenderSingleMessagePoll(msgId);
    }

    async function submitDiscordPollVote(msgId, captchaPayload = null) {
      const k = String(msgId);
      const picked = state.pollSelections[k] || [];
      if (!picked.length) return;
      const msg = (state.activeInboxMessages || []).find(x => String(x.id) === k);
      const chId = state.activeInboxId;
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      if (msg && msg.poll) {
        msg.poll.answers.forEach(a => {
          const hit = picked.includes(String(a.id || a.answer_id));
          if (hit && !a.me_voted) { a.me_voted = true; a.count = Number(a.count || 0) + 1; msg.poll.total_votes = Number(msg.poll.total_votes || 0) + 1; }
          else if (!hit && a.me_voted) { a.me_voted = false; a.count = Math.max(0, Number(a.count || 0) - 1); msg.poll.total_votes = Math.max(0, Number(msg.poll.total_votes || 0) - 1); }
        });
        _reRenderSingleMessagePoll(k);
      }
      try {
        const res = await fetch('/api/discord/poll_vote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel_id: String(chId), message_id: k, answer_ids: picked, account_id: accIdParam, ...(captchaPayload || {}) })
        });
        const data = await res.json();
        if (data && data.captcha_required) return openDiscordCaptchaModal(data, (cap) => submitDiscordPollVote(msgId, cap));
        if (!data || !data.success) showToast((data && data.message) || 'Không gửi được phiếu bầu');
      } catch (e) { }
    }

    async function removeDiscordPollVote(msgId) {
      const k = String(msgId);
      const msg = (state.activeInboxMessages || []).find(x => String(x.id) === k);
      const chId = state.activeInboxId;
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      let prevVotedId = null;
      if (msg && msg.poll) {
        msg.poll.answers.forEach(a => {
          if (a.me_voted) {
            prevVotedId = a.answer_id || a.id;
            a.me_voted = false;
            a.count = Math.max(0, Number(a.count || 0) - 1);
            msg.poll.total_votes = Math.max(0, Number(msg.poll.total_votes || 0) - 1);
          }
        });
        state.pollSelections[k] = [];
        state.pollShowResults[k] = false;
        _reRenderSingleMessagePoll(k);
      }
      try {
        await fetch('/api/discord/poll_vote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel_id: String(chId), message_id: k, answer_ids: [], remove_answer_id: prevVotedId, account_id: accIdParam })
        });
      } catch (e) { }
    }

    function _renderConnectionBrandIcon(type) {
      const t = String(type || '').toLowerCase();
      if (t === 'spotify') return `<span class="w-5 h-5 rounded-full bg-[#1ED760] text-white inline-flex items-center justify-center shrink-0"><svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.58 14.4c-.18.29-.56.38-.85.2-2.34-1.43-5.28-1.75-8.74-.96-.33.08-.67-.13-.74-.46-.08-.33.13-.67.46-.74 3.79-.87 7.04-.5 9.67 1.11.29.18.38.56.2.85zm1.22-2.72c-.23.36-.7.48-1.07.25-2.67-1.64-6.75-2.12-9.91-1.16-.41.12-.84-.11-.97-.51-.12-.41.11-.84.51-.97 3.61-1.1 8.11-.56 11.19 1.33.36.23.48.7.25 1.06zm.1-2.83C14.7 8.95 9.42 8.78 6.36 9.7c-.49.15-1-.13-1.15-.61-.15-.49.13-1 .61-1.15 3.51-1.06 9.35-.86 13.04 1.33.44.26.58.83.32 1.27-.26.44-.83.58-1.28.31z"/></svg></span>`;
      if (t === 'facebook') return `<span class="w-5 h-5 rounded-full bg-[#1877F2] text-white inline-flex items-center justify-center shrink-0 font-bold text-[12px]">f</span>`;
      if (t === 'github') return `<span class="w-5 h-5 rounded-full bg-[#24292E] text-white inline-flex items-center justify-center shrink-0"><i data-lucide="github" class="w-3.5 h-3.5"></i></span>`;
      if (t === 'youtube') return `<span class="w-5 h-5 rounded-full bg-[#FF0000] text-white inline-flex items-center justify-center shrink-0"><i data-lucide="youtube" class="w-3.5 h-3.5"></i></span>`;
      if (t === 'twitch') return `<span class="w-5 h-5 rounded-full bg-[#9146FF] text-white inline-flex items-center justify-center shrink-0"><i data-lucide="tv" class="w-3 h-3"></i></span>`;
      if (t === 'steam') return `<span class="w-5 h-5 rounded-full bg-[#171A21] text-white inline-flex items-center justify-center shrink-0"><i data-lucide="gamepad-2" class="w-3 h-3"></i></span>`;
      if (t === 'tiktok') return `<span class="w-5 h-5 rounded-full bg-black text-white inline-flex items-center justify-center shrink-0"><i data-lucide="music" class="w-3 h-3"></i></span>`;
      return `<span class="w-5 h-5 rounded-full bg-white/15 text-white inline-flex items-center justify-center shrink-0"><i data-lucide="link-2" class="w-3 h-3"></i></span>`;
    }

    function _getConnectionExternalUrl(c) {
      const t = String(c.type || '').toLowerCase();
      const cid = encodeURIComponent(c.id || '');
      if (t === 'spotify' && c.id) return `https://open.spotify.com/user/${cid}`;
      if (t === 'github' && c.name) return `https://github.com/${encodeURIComponent(c.name)}`;
      if (t === 'youtube' && c.id) return `https://www.youtube.com/channel/${cid}`;
      if (t === 'twitch' && c.name) return `https://www.twitch.tv/${encodeURIComponent(c.name)}`;
      if (t === 'steam' && c.id) return `https://steamcommunity.com/profiles/${cid}`;
      if (t === 'domain' && c.name) return `https://${c.name}`;
      return '';
    }

    function _renderConnectionsListHtml(conns, compact = false) {
      const list = (conns || []).slice(0, compact ? 4 : 8);
      if (!list.length) return '';
      return `
        <div class="pt-2 border-t border-white/10 space-y-1.5">
          <div class="text-[11px] font-semibold text-[#B5BAC1]">Kết Nối</div>
          <div class="space-y-1.5">
            ${list.map(c => {
        const ext = _getConnectionExternalUrl(c);
        const tag = ext
          ? `<a href="${ext}" target="_blank" rel="noopener" class="flex items-center gap-2 text-[12.5px] font-medium text-[#DBDEE1] hover:text-white group/conn">${_renderConnectionBrandIcon(c.type)}<span class="truncate">${escapeHtmlAi(c.name)}</span><i data-lucide="arrow-up-right" class="w-3.5 h-3.5 text-[#949BA4] group-hover/conn:text-white shrink-0"></i></a>`
          : `<div class="flex items-center gap-2 text-[12.5px] font-medium text-[#DBDEE1]">${_renderConnectionBrandIcon(c.type)}<span class="truncate">${escapeHtmlAi(c.name)}</span></div>`;
        return tag;
      }).join('')}
          </div>
        </div>`;
    }

    function _buildUserProfileCardHtml(p, isModal = false) {
      const effUrl = p.profile_effect_data ? (p.profile_effect_data.intro || p.profile_effect_data.loop || p.profile_effect_data.reduced || '') : '';
      const bnrStyle = p.banner_url
        ? `background-image:url('${p.banner_url}')`
        : `background:${p.banner_color || 'linear-gradient(135deg,#2b2d42,#122926)'}`;
      const accentTint = Array.isArray(p.theme_colors) && p.theme_colors.length === 2
        ? `background:linear-gradient(180deg, #${Number(p.theme_colors[0]).toString(16).padStart(6, '0')}44 0%, #${Number(p.theme_colors[1]).toString(16).padStart(6, '0')}28 100%);`
        : '';
      const badgesHtml = (p.badges || []).length
        ? `<div class="mt-2 inline-flex flex-wrap items-center gap-1.5 px-2 py-1 rounded-lg bg-black/40 border border-white/10">${p.badges.map(b => `<img src="${b.url}" title="${escapeHtmlAi(b.description)}" class="w-4 h-4 object-contain" loading="lazy" />`).join('')}</div>`
        : '';
      const connsHtml = _renderConnectionsListHtml(p.connected_accounts, true);
      return `
        <div class="relative overflow-visible rounded-2xl p-[2px] ${isModal ? '' : 'h-full'}" style="${_getProfileBorderStyle(p.theme_colors, p.profile_frame_data)}">
          ${_renderProfileFrameHtml(p.profile_frame_data)}
          <div class="relative rounded-[14px] overflow-hidden bg-[#111214] ${isModal ? '' : 'h-full flex flex-col justify-between'}" style="${accentTint}">
            ${_renderProfileEffectHtml(p.profile_effect_data)}
          <div>
            <div class="h-24 w-full bg-cover bg-center relative" style="${bnrStyle}">
              ${isModal
          ? `<button onclick="document.getElementById('dc-user-inspect-modal').classList.add('hidden')" class="absolute top-2.5 right-2.5 z-30 w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center"><i data-lucide="x" class="w-4 h-4"></i></button>`
          : `<div class="absolute top-2 right-2 z-30 flex items-center gap-1.5"><button type="button" onclick="openDiscordSpecialView('friends')" title="Bạn bè" class="w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center"><i data-lucide="user-plus" class="w-3.5 h-3.5"></i></button><button type="button" data-inspect-id="${escapeHtmlAi(p.id)}" onclick="openUserInspectModal(this.dataset.inspectId)" title="Tùy chọn" class="w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center"><i data-lucide="more-horizontal" class="w-3.5 h-3.5"></i></button></div>`}
            </div>
            <div class="relative px-3.5 pb-3.5 z-20">
              <div class="relative w-[78px] h-[78px] -mt-10 mb-2 rounded-full p-[3.5px] bg-[#111214]">
                <img src="${p.avatar_url || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-full h-full rounded-full object-cover border border-white/10" />
                ${p.avatar_decoration_url ? `<img src="${p.avatar_decoration_url}" class="absolute inset-0 w-full h-full object-contain pointer-events-none scale-[1.24] z-10" />` : ''}
                <span class="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full bg-[#23A55A] ring-[3px] ring-[#111214] z-20"></span>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-[16px] font-bold text-white leading-tight">${escapeHtmlAi(p.global_name || p.username)}</span>
                ${p.clan_tag ? `<span class="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono font-semibold text-zinc-200 inline-flex items-center gap-1">${p.clan_badge_url ? `<img src="${p.clan_badge_url}" class="w-3 h-3 object-contain" />` : ''}${escapeHtmlAi(p.clan_tag)}</span>` : ''}
              </div>
              <div class="text-[11.5px] text-zinc-400 font-mono mt-0.5">${escapeHtmlAi(p.username || '')}${p.pronouns ? ' • ' + escapeHtmlAi(p.pronouns) : ''}</div>
              ${badgesHtml}

              <div class="mt-3 p-3 rounded-xl bg-black/45 border border-white/10 space-y-2.5 text-[11.5px]">
                ${p.bio ? `<div><div class="text-[10px] font-mono uppercase text-zinc-400 mb-0.5">Giới thiệu</div><div class="text-zinc-200 whitespace-pre-wrap leading-relaxed">${escapeHtmlAi(p.bio)}</div></div>` : ''}
                ${p.created_at ? `<div><div class="text-[10px] font-mono uppercase text-zinc-400 mb-0.5">Gia nhập Discord từ</div><div class="text-zinc-200 font-mono">${escapeHtmlAi(p.created_at)}</div></div>` : ''}
                ${(p.mutual_guilds_count !== undefined && p.mutual_guilds_count !== null) ? `<div class="pt-1.5 border-t border-white/10 flex items-center justify-between text-zinc-300"><span>Máy chủ chung</span><span class="font-mono font-semibold text-teal">${p.mutual_guilds_count}</span></div>` : ''}
                ${(p.mutual_friends_count !== undefined && p.mutual_friends_count !== null) ? `<div class="flex items-center justify-between text-zinc-300"><span>Bạn chung</span><span class="font-mono font-semibold text-teal">${p.mutual_friends_count}</span></div>` : ''}
                ${connsHtml}
              </div>
            </div>
          </div>
          ${!isModal ? `<div class="px-3.5 pb-3.5 relative z-10"><button type="button" data-inspect-id="${escapeHtmlAi(p.id)}" onclick="openUserInspectModal(this.dataset.inspectId)" class="w-full h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[12px] font-semibold text-white transition-colors">Xem hồ sơ đầy đủ</button></div>` : ''}
          </div>
        </div>
      `;
    }

    async function fetchDiscordUserProfileCached(targetId) {
      const tid = String(targetId || '');
      if (!tid) return null;
      if (userProfileCache.has(tid)) return userProfileCache.get(tid);
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/user_profile/${encodeURIComponent(tid)}?account_id=${encodeURIComponent(accIdParam)}`);
        const data = await res.json();
        if (data && data.success && data.profile) {
          _lruSet(userProfileCache, tid, data.profile, CACHE_MAX_PROFILES);
          return data.profile;
        }
      } catch (e) { }
      return null;
    }

    let _activeFullProfile = null;
    let _activeFullProfileTab = 'activity';
    function _saveMemberPersonalNote(uid, val) {
      try { localStorage.setItem('dipre_note_' + String(uid), String(val || '')); } catch (e) { }
    }
    function _getMemberPersonalNote(uid) {
      try { return localStorage.getItem('dipre_note_' + String(uid)) || ''; } catch (e) { return ''; }
    }

    function _renderFullProfileRightTabHtml(p, tab) {
      if (!p) return '';
      if (tab === 'mutual_friends') {
        const cnt = (p.mutual_friends_count !== undefined && p.mutual_friends_count !== null) ? p.mutual_friends_count : 0;
        return `<div class="p-4 rounded-xl bg-black/35 border border-white/10 space-y-2">
          <div class="text-[12px] font-semibold text-white">Bạn chung (${cnt})</div>
          <div class="text-[11.5px] text-zinc-400">${cnt > 0 ? `Bạn và ${escapeHtmlAi(p.global_name || p.username)} có ${cnt} bạn chung trên Discord.` : 'Chưa phát hiện bạn chung nào.'}</div>
        </div>`;
      }
      if (tab === 'mutual_guilds') {
        const mgs = Array.isArray(p.mutual_guilds) ? p.mutual_guilds : [];
        if (!mgs.length) {
          return `<div class="p-4 rounded-xl bg-black/35 border border-white/10 text-[12px] text-zinc-400">Không có máy chủ chung nào.</div>`;
        }
        return `<div class="space-y-1.5">${mgs.map(mg => `
          <button type="button" onclick="document.getElementById('dc-user-inspect-modal').classList.add('hidden'); setWorkspace('vault'); selectInboxGuild('${escapeHtmlAi(mg.id)}');"
            class="w-full px-3 py-2 rounded-xl bg-black/35 hover:bg-white/10 border border-white/10 flex items-center justify-between gap-2.5 text-left transition-colors">
            <div class="flex items-center gap-2.5 min-w-0">
              ${mg.icon ? `<img src="${mg.icon}" class="w-8 h-8 rounded-xl object-cover shrink-0" />` : `<div class="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-[11px] font-bold text-white shrink-0">${escapeHtmlAi((mg.name || 'S').slice(0, 2).toUpperCase())}</div>`}
              <div class="min-w-0">
                <div class="text-[12.5px] font-semibold text-white truncate">${escapeHtmlAi(mg.name || mg.id)}</div>
                ${mg.nick ? `<div class="text-[10.5px] text-zinc-400 truncate">Biệt danh: ${escapeHtmlAi(mg.nick)}</div>` : ''}
              </div>
            </div>
            <i data-lucide="arrow-up-right" class="w-3.5 h-3.5 text-zinc-400 shrink-0"></i>
          </button>`).join('')}</div>`;
      }
      if (tab === 'bio') {
        return `<div class="p-4 rounded-xl bg-black/35 border border-white/10 space-y-2 text-[12px]">
          <div class="text-[10.5px] font-mono uppercase text-zinc-400">Giới thiệu chi tiết</div>
          <div class="text-zinc-200 whitespace-pre-wrap leading-relaxed">${escapeHtmlAi(p.bio || 'Người dùng này chưa viết tiểu sử.')}</div>
        </div>`;
      }
      // Default tab: 'activity'
      const act = p.activity ? `
        <div class="p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
          <div class="text-[10px] font-mono uppercase tracking-wider text-teal">${escapeHtmlAi((p.activity_type || 'HOẠT ĐỘNG').toUpperCase())}</div>
          <div class="text-[13.5px] font-semibold text-white">${escapeHtmlAi(p.activity)}</div>
        </div>` : '';
      return `
        ${act}
        <div class="p-3.5 rounded-xl bg-black/35 border border-white/10 space-y-1.5 text-[12px]">
          <div class="text-[10px] font-mono uppercase text-zinc-400">Tiểu sử</div>
          <div class="text-zinc-200 whitespace-pre-wrap leading-relaxed">${escapeHtmlAi(p.bio || 'Chưa có tiểu sử.')}</div>
        </div>
        ${(Array.isArray(p.mutual_guilds) && p.mutual_guilds.length) ? `
        <div class="p-3.5 rounded-xl bg-black/35 border border-white/10 space-y-2">
          <div class="text-[10px] font-mono uppercase text-zinc-400">Máy Chủ Chung Nổi Bật (${p.mutual_guilds_count || p.mutual_guilds.length})</div>
          <div class="flex flex-wrap gap-1.5">${p.mutual_guilds.slice(0, 4).map(mg => `<span class="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] text-zinc-200 inline-flex items-center gap-1.5">${mg.icon ? `<img src="${mg.icon}" class="w-4 h-4 rounded-full object-cover" />` : ''}${escapeHtmlAi(mg.name || mg.id)}</span>`).join('')}</div>
        </div>` : ''}
      `;
    }

    function switchFullProfileTab(tabKey) {
      _activeFullProfileTab = tabKey;
      document.querySelectorAll('.fp-tab-btn').forEach(btn => {
        const on = btn.dataset.fptab === tabKey;
        btn.classList.toggle('border-white', on);
        btn.classList.toggle('text-white', on);
        btn.classList.toggle('border-transparent', !on);
        btn.classList.toggle('text-zinc-400', !on);
      });
      const body = document.getElementById('fp-right-tab-body');
      if (body && _activeFullProfile) {
        body.innerHTML = _renderFullProfileRightTabHtml(_activeFullProfile, tabKey);
        refreshIcons();
      }
    }

    function _buildFullUserProfileModalHtml(p) {
      _activeFullProfile = p;
      _activeFullProfileTab = 'activity';
      const effUrl = p.profile_effect_data ? (p.profile_effect_data.intro || p.profile_effect_data.loop || p.profile_effect_data.reduced || '') : '';
      const bnrStyle = p.banner_url
        ? `background-image:url('${p.banner_url}')`
        : `background:${p.banner_color || 'linear-gradient(135deg,#2b2d42,#122926)'}`;
      const accentTint = Array.isArray(p.theme_colors) && p.theme_colors.length === 2
        ? `background:linear-gradient(180deg, #${Number(p.theme_colors[0]).toString(16).padStart(6, '0')}44 0%, #${Number(p.theme_colors[1]).toString(16).padStart(6, '0')}28 100%);`
        : '';
      const badgesHtml = (p.badges || []).length
        ? `<div class="mt-2 inline-flex flex-wrap items-center gap-1.5 px-2 py-1 rounded-lg bg-black/45 border border-white/10">${p.badges.map(b => `<img src="${b.url}" title="${escapeHtmlAi(b.description)}" class="w-4 h-4 object-contain" loading="lazy" />`).join('')}</div>`
        : '';
      const connsHtml = _renderConnectionsListHtml(p.connected_accounts, false);
      const noteVal = _getMemberPersonalNote(p.id);
      const mgCnt = p.mutual_guilds_count || (p.mutual_guilds || []).length || 0;
      const mfCnt = (p.mutual_friends_count !== undefined && p.mutual_friends_count !== null) ? p.mutual_friends_count : 0;

      return `
        <div class="relative overflow-visible rounded-[16px] p-[2px]" style="${_getProfileBorderStyle(p.theme_colors, p.profile_frame_data)}">
          ${_renderProfileFrameHtml(p.profile_frame_data)}
          <div class="relative rounded-[14px] overflow-hidden bg-[#18191C] text-[12px]" style="${accentTint}">
            ${_renderProfileEffectHtml(p.profile_effect_data, 'opacity-90')}
          <button type="button" onclick="document.getElementById('dc-user-inspect-modal').classList.add('hidden')" class="absolute top-3 right-3 z-30 w-8 h-8 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center"><i data-lucide="x" class="w-4 h-4"></i></button>
          <div class="grid grid-cols-1 md:grid-cols-12 min-h-[430px] relative z-10">
            <!-- LEFT COL (5): Identity, Actions, Connections, Notes -->
            <div class="md:col-span-5 bg-black/30 border-b md:border-b-0 md:border-r border-white/10 flex flex-col justify-between pb-4">
              <div>
                <div class="h-24 w-full bg-cover bg-center" style="${bnrStyle}"></div>
                <div class="px-4">
                  <div class="relative w-[82px] h-[82px] -mt-10 mb-2.5 rounded-full p-[3.5px] bg-[#18191C]">
                    <img src="${p.avatar_url || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-full h-full rounded-full object-cover border border-white/10" />
                    ${p.avatar_decoration_url ? `<img src="${p.avatar_decoration_url}" class="absolute inset-0 w-full h-full object-contain pointer-events-none scale-[1.24] z-10" />` : ''}
                    ${renderDiscordStatusBadge(p.status || 'online', Boolean(p.mobile), '#18191C', 14)}
                  </div>
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="text-[18px] font-bold text-white leading-tight">${escapeHtmlAi(p.global_name || p.username)}</span>
                    ${p.clan_tag ? `<span class="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono font-semibold text-zinc-200 inline-flex items-center gap-1">${p.clan_badge_url ? `<img src="${p.clan_badge_url}" class="w-3 h-3 object-contain" />` : ''}${escapeHtmlAi(p.clan_tag)}</span>` : ''}
                  </div>
                  <div class="text-[11.5px] text-zinc-400 font-mono mt-0.5">${escapeHtmlAi(p.username || '')}${p.pronouns ? ' • ' + escapeHtmlAi(p.pronouns) : ''}</div>
                  ${badgesHtml}
                  <div class="mt-3 flex items-center gap-2">
                    <button type="button" onclick="openDmWithUser('${escapeHtmlAi(p.id)}')" class="flex-1 h-8 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] text-white text-[12px] font-semibold flex items-center justify-center gap-1.5"><i data-lucide="message-circle" class="w-3.5 h-3.5"></i><span>Nhắn tin</span></button>
                    <button type="button" onclick="navigator.clipboard.writeText('${escapeHtmlAi(p.id)}').then(()=>showToast('Đã chép ID: ${escapeHtmlAi(p.id)}'))" title="Sao chép ID" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 flex items-center justify-center"><i data-lucide="copy" class="w-3.5 h-3.5"></i></button>
                  </div>
                </div>
              </div>
              <div class="px-4 pt-3 space-y-2.5 text-[11px]">
                ${p.created_at ? `<div class="p-2.5 rounded-xl bg-black/35 border border-white/10"><div class="text-[10px] font-mono uppercase text-zinc-400">Gia Nhập Từ</div><div class="text-zinc-200 font-mono mt-0.5">${escapeHtmlAi(p.created_at)}</div></div>` : ''}
                ${connsHtml}
                <div class="p-2.5 rounded-xl bg-black/35 border border-white/10">
                  <div class="text-[10px] font-mono uppercase text-zinc-400 mb-1">Ghi chú (chỉ hiển thị cho bạn)</div>
                  <textarea rows="2" oninput="_saveMemberPersonalNote('${escapeHtmlAi(p.id)}', this.value)" placeholder="Nhấp để thêm ghi chú..." class="w-full bg-transparent text-[11.5px] text-zinc-200 placeholder-zinc-500 focus:outline-none resize-none">${escapeHtmlAi(noteVal)}</textarea>
                </div>
              </div>
            </div>

            <!-- RIGHT COL (7): Activity / Mutual Friends / Mutual Servers / Bio Tabs -->
            <div class="md:col-span-7 flex flex-col p-4 pt-5 min-w-0">
              <div class="flex items-center gap-5 border-b border-white/10 pb-2.5 mb-3 text-[12.5px] font-semibold overflow-x-auto no-scrollbar">
                <button type="button" data-fptab="activity" onclick="switchFullProfileTab('activity')" class="fp-tab-btn pb-1 border-b-2 border-white text-white shrink-0">Hoạt động</button>
                <button type="button" data-fptab="mutual_friends" onclick="switchFullProfileTab('mutual_friends')" class="fp-tab-btn pb-1 border-b-2 border-transparent text-zinc-400 hover:text-white shrink-0">${mfCnt} Bạn Chung</button>
                <button type="button" data-fptab="mutual_guilds" onclick="switchFullProfileTab('mutual_guilds')" class="fp-tab-btn pb-1 border-b-2 border-transparent text-zinc-400 hover:text-white shrink-0">${mgCnt} Máy Chủ Chung</button>
                <button type="button" data-fptab="bio" onclick="switchFullProfileTab('bio')" class="fp-tab-btn pb-1 border-b-2 border-transparent text-zinc-400 hover:text-white shrink-0">Giới thiệu</button>
              </div>
              <div id="fp-right-tab-body" class="flex-1 overflow-y-auto dc-scrollbar space-y-2.5 pr-1">
                ${_renderFullProfileRightTabHtml(p, 'activity')}
              </div>
            </div>
          </div>
        </div>
        </div>`;
    }

    function openDmWithUser(uid) {
      const dm = (state.inbox || []).find(t => String(t.recipientId || '') === String(uid));
      document.getElementById('dc-user-inspect-modal')?.classList.add('hidden');
      document.getElementById('dc-member-mini-popout')?.classList.add('hidden');
      if (dm) {
        state.activeGuildId = null;
        renderInboxRail();
        renderInbox();
        selectInboxThread(dm.id);
      } else {
        showToast('Hãy mở cuộc trò chuyện DM hoặc gửi từ danh sách Bạn bè.');
      }
    }

    async function sendQuickMiniDm(uid, inpEl) {
      const text = (inpEl?.value || '').trim();
      if (!text) return;
      const dm = (state.inbox || []).find(t => String(t.recipientId || '') === String(uid));
      if (!dm) {
        showToast('Mở DM với người này trước để nhắn nhanh');
        return;
      }
      inpEl.value = '';
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch('/api/discord/send_message', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel_id: String(dm.id), content: text, account_id: accIdParam })
        });
        const d = await res.json();
        if (d && d.success) showToast(`Đã gửi tin tới @${dm.from}`);
        else showToast((d && d.message) || 'Không gửi được tin');
      } catch (e) { }
    }

    async function openMemberMiniPopout(targetId, ev) {
      if (ev) ev.stopPropagation();
      const pop = document.getElementById('dc-member-mini-popout');
      const body = document.getElementById('dc-member-mini-body');
      if (!pop || !body) return openUserInspectModal(targetId);
      if (pop.parentElement !== document.body) document.body.appendChild(pop);

      const mb = (state.guildMembers || []).find(x => String(x.id) === String(targetId)) || { id: targetId, name: 'Member', roles: [] };
      pop.classList.remove('hidden');
      if (ev && ev.currentTarget) {
        const r = ev.currentTarget.getBoundingClientRect();
        pop.style.left = `${Math.max(12, Math.round(r.left - 316))}px`;
        pop.style.top = `${Math.max(58, Math.min(window.innerHeight - 450, Math.round(r.top - 16)))}px`;
      }
      const rolesHtml = (mb.roles || []).length
        ? `<div class="flex flex-wrap items-center gap-1 mt-3">${mb.roles.map(rl => `<span class="h-[22px] px-2 rounded-[4px] bg-black/35 border border-white/[0.08] text-[12px] font-medium text-[#DBDEE1] inline-flex items-center gap-1.5"><span class="w-3 h-3 rounded-full shrink-0" style="background:${escapeHtmlAi(rl.color || '#99aab5')}"></span><span>${escapeHtmlAi(rl.name)}</span></span>`).join('')}<button type="button" onclick="openUserInspectModal('${escapeHtmlAi(mb.id)}')" title="Xem thêm" class="w-[22px] h-[22px] rounded-[4px] bg-black/35 hover:bg-white/10 text-[#B5BAC1] flex items-center justify-center text-[13px]">+</button></div>`
        : '';

      const renderMini = (p) => {
        const merged = { ...mb, ...(p || {}) };
        let cardTintStyle = '';
        if (Array.isArray(merged.theme_colors) && merged.theme_colors.length === 2) {
          const c0 = '#' + Number(merged.theme_colors[0]).toString(16).padStart(6, '0');
          const c1 = '#' + Number(merged.theme_colors[1]).toString(16).padStart(6, '0');
          pop.style.background = `linear-gradient(180deg, ${c0} 0%, ${c1} 100%)`;
          cardTintStyle = `background:linear-gradient(180deg, ${c0}33 0%, ${c1}24 100%);`;
        } else if (merged.profile_frame_data) {
          pop.style.background = 'linear-gradient(180deg, rgba(139,92,246,0.85) 0%, rgba(56,189,248,0.75) 100%)';
        } else {
          pop.style.background = '#2B2D31';
        }
        const frameHtml = _renderProfileFrameHtml(merged.profile_frame_data);
        const effHtml = _renderProfileEffectHtml(merged.profile_effect_data, 'opacity-95');
        const bnrStyle = merged.banner_url ? `background-image:url('${merged.banner_url}')` : `background:${merged.banner_color || 'linear-gradient(135deg,#222638,#142b2a)'}`;
        const badges = (merged.badges || []).length ? `<div class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] bg-black/40 border border-white/[0.06]">${merged.badges.map(b => `<img src="${b.url}" title="${escapeHtmlAi(b.description || '')}" class="w-[18px] h-[18px] object-contain" />`).join('')}</div>` : '';
        pop.style.overflow = 'visible';
        body.innerHTML = `
          <div class="relative text-[12px] overflow-visible">
            ${frameHtml}
            <div class="relative overflow-hidden rounded-[8px] bg-[#111214]" style="${cardTintStyle}">
            ${effHtml}
            <div class="h-[105px] w-full bg-cover bg-center relative" style="${bnrStyle}">
              <div class="absolute top-3 right-3 z-30 flex items-center gap-1.5">
                <button type="button" onclick="openUserInspectModal('${escapeHtmlAi(merged.id)}')" title="So sánh / Trò chơi" class="w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"><i data-lucide="swords" class="w-4 h-4"></i></button>
                <button type="button" onclick="openUserInspectModal('${escapeHtmlAi(merged.id)}')" title="Hồ sơ đầy đủ" class="w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"><i data-lucide="user-round-check" class="w-4 h-4"></i></button>
                <button type="button" onclick="openUserInspectModal('${escapeHtmlAi(merged.id)}')" title="Tùy chọn" class="w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"><i data-lucide="more-horizontal" class="w-4 h-4"></i></button>
              </div>
            </div>
            <div class="px-4 pb-4 relative z-10">
              <div onclick="openUserInspectModal('${escapeHtmlAi(merged.id)}')" title="Xem hồ sơ đầy đủ"
                class="relative w-[80px] h-[80px] -mt-[44px] mb-3 rounded-full p-[5px] bg-[#111214] cursor-pointer">
                <img src="${merged.avatar_url || merged.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-full h-full rounded-full object-cover" />
                ${(merged.avatar_decoration_url || merged.decoration) ? `<img src="${merged.avatar_decoration_url || merged.decoration}" class="absolute inset-0 w-full h-full object-contain pointer-events-none scale-[1.22] z-10" />` : ''}
                ${renderDiscordStatusBadge(merged.status || 'offline', merged.mobile, '#111214', 16)}
              </div>
              <div class="flex items-center gap-1.5 flex-wrap">
                <span onclick="openUserInspectModal('${escapeHtmlAi(merged.id)}')" class="text-[20px] font-bold text-white leading-6 cursor-pointer hover:underline">${escapeHtmlAi(merged.global_name || merged.name)}</span>
                ${merged.clan_tag ? `<span class="px-1.5 py-0.5 rounded-[4px] bg-white/10 text-[10.5px] font-semibold text-zinc-200">${escapeHtmlAi(merged.clan_tag)}</span>` : ''}
              </div>
              <div class="flex items-center gap-2 mt-1 flex-wrap">
                <span class="text-[14px] text-[#DBDEE1]">${escapeHtmlAi(merged.username || merged.name)}</span>
                ${badges}
              </div>
              ${(merged.mutual_guilds_count || merged.mutual_friends_count) ? `
              <div class="mt-3 flex items-center gap-1.5 text-[12.5px] text-[#DBDEE1]">
                <span class="w-4 h-4 rounded-full bg-[#EB459E]/90 flex items-center justify-center text-[9px] text-white font-bold shrink-0">●</span>
                <span>${merged.mutual_friends_count || 0} Bạn Chung • ${merged.mutual_guilds_count || 0} Máy Chủ Chung</span>
              </div>` : ''}
              ${rolesHtml}
              <div class="mt-3.5 h-[40px] px-3 rounded-[8px] bg-[#1E1F22]/85 border border-white/[0.08] flex items-center gap-2">
                <input type="text" autocomplete="off" data-lpignore="true" placeholder="Tin nhắn @${escapeHtmlAi(merged.global_name || merged.name)}" onkeydown="if(event.key==='Enter') sendQuickMiniDm('${escapeHtmlAi(merged.id)}', this)" class="flex-1 min-w-0 bg-transparent text-[13.5px] text-[#DBDEE1] placeholder-[#949BA4] focus:outline-none" />
                <button type="button" onclick="openUserInspectModal('${escapeHtmlAi(merged.id)}')" title="Mở hồ sơ đầy đủ" class="text-[#B5BAC1] hover:text-white shrink-0"><i data-lucide="smile" class="w-4 h-4"></i></button>
              </div>
            </div>
            </div>
          </div>`;
        refreshIcons();
      };
      renderMini(null);
      const prof = await fetchDiscordUserProfileCached(targetId);
      if (prof && !pop.classList.contains('hidden')) renderMini(prof);
    }

    async function openUserInspectModal(targetId) {
      document.getElementById('dc-member-mini-popout')?.classList.add('hidden');
      const modal = document.getElementById('dc-user-inspect-modal');
      const card = document.getElementById('dc-user-inspect-card');
      if (!modal || !card) return;
      modal.classList.remove('hidden');
      card.style.background = 'linear-gradient(145deg, #1FCAAD, #5865F2)';
      card.innerHTML = `<div class="rounded-[14px] bg-[#18191C] p-8 text-center text-[12px] text-zinc-400">Đang tải hồ sơ &amp; hiệu ứng...</div>`;
      const p = await fetchDiscordUserProfileCached(targetId);
      if (p) {
        if (Array.isArray(p.theme_colors) && p.theme_colors.length === 2) {
          const c0 = '#' + Number(p.theme_colors[0]).toString(16).padStart(6, '0');
          const c1 = '#' + Number(p.theme_colors[1]).toString(16).padStart(6, '0');
          card.style.background = `linear-gradient(145deg, ${c0}, ${c1})`;
        }
        card.innerHTML = _buildFullUserProfileModalHtml(p);
        refreshIcons();
      } else {
        card.innerHTML = `<div class="rounded-[14px] bg-[#18191C] p-6 text-center text-[12px] text-rose">Không thể tải hồ sơ người dùng.</div>`;
      }
    }

    async function renderInboxMembersPanel(msgs) {
      const panelEl = document.getElementById('inbox-members-panel');
      const listEl = document.getElementById('inbox-members-list');
      if (!listEl) return;

      // Khi đang ở DM riêng (1:1), mở rộng Panel 4 thành 340px Discord DM Profile Sidebar!
      const activeThread = !state.activeGuildId ? (state.inbox || []).find(m => String(m.id) === String(state.activeInboxId)) : null;
      if (activeThread && activeThread.type === 'dm' && activeThread.recipientId) {
        if (panelEl) {
          panelEl.classList.remove('w-[240px]', 'dc-sidebar-bg');
          panelEl.classList.add('w-[340px]', 'bg-[#232428]');
        }
        listEl.innerHTML = `<div id="inbox-dm-profile-view" class="space-y-2"><div class="p-6 text-center text-[12px] text-[#949BA4]">Đang tải hồ sơ ${escapeHtmlAi(activeThread.from)}...</div></div>`;
        const prof = await fetchDiscordUserProfileCached(activeThread.recipientId);
        // Tránh race-condition nếu user đã click sang thread/server khác trong lúc đợi
        if (state.activeGuildId || String(state.activeInboxId) !== String(activeThread.id)) return;
        if (prof) {
          listEl.innerHTML = `<div id="inbox-dm-profile-view" class="h-full">${_buildUserProfileCardHtml(prof, false)}</div>`;
          refreshIcons();
          return;
        }
      }

      if (panelEl) {
        panelEl.classList.remove('w-[340px]', 'bg-[#232428]');
        panelEl.classList.add('w-[240px]', 'dc-sidebar-bg');
      }

      let members = [];
      if (state.activeGuildId && Array.isArray(state.guildMembers) && state.guildMembers.length) {
        members = state.guildMembers;
      } else {
        const seen = new Map();
        (msgs || []).forEach(m => {
          const key = String(m.author_id || m.author_name || '');
          if (!key || seen.has(key)) return;
          seen.set(key, {
            id: key,
            name: m.author_name || 'User',
            avatar: m.author_avatar || 'https://cdn.discordapp.com/embed/avatars/0.png',
            decoration: m.author_decoration || '',
            bot: Boolean(m.author_bot),
            status: 'online',
            activity: ''
          });
        });
        members = Array.from(seen.values());
      }

      if (!members.length) {
        listEl.innerHTML = `<div class="p-3 text-[11px] text-muted text-center">Mở kênh để xem thành viên hoạt động.</div>`;
        return;
      }

      const renderRow = (mb) => `
        <button type="button" data-uid="${escapeHtmlAi(mb.id)}" onclick="openMemberMiniPopout(this.dataset.uid, event)"
          class="group relative overflow-hidden w-full text-left flex items-center gap-2.5 px-2 h-[42px] rounded-[4px] hover:bg-[#35373C] transition-colors ${mb.status === 'offline' ? 'opacity-45 hover:opacity-95' : ''}">
          ${mb.nameplate_static ? `<img src="${mb.nameplate_static}" alt="" class="absolute inset-0 w-full h-full object-cover opacity-45 pointer-events-none" loading="lazy" /><div class="absolute inset-0 bg-gradient-to-r from-[#2B2D31]/90 via-[#2B2D31]/55 to-transparent pointer-events-none"></div>` : ''}
          <div class="relative z-10 shrink-0 w-8 h-8">
            <img src="${mb.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-8 h-8 rounded-full object-cover border border-white/10" loading="lazy" />
            ${mb.decoration ? `<img src="${mb.decoration}" class="absolute inset-0 w-full h-full object-contain pointer-events-none scale-[1.24]" loading="lazy" />` : ''}
            ${renderDiscordStatusBadge(mb.status || 'offline', mb.mobile, '#2B2D31', 11)}
          </div>
          <div class="relative z-10 min-w-0 flex-1">
            <div class="flex items-center gap-1">
              <span class="text-[12.5px] font-medium truncate" style="color:${escapeHtmlAi(mb.role_color || 'var(--arc-ink)')}">${escapeHtmlAi(mb.name)}</span>
              ${mb.clan_tag ? `<span class="px-1 rounded bg-white/10 text-[8.5px] font-mono text-zinc-200 shrink-0">${escapeHtmlAi(mb.clan_tag)}</span>` : ''}
              ${mb.bot ? '<span class="px-1 rounded text-[8.5px] font-bold bg-[#5865F2] text-white shrink-0">APP</span>' : ''}
            </div>
            ${mb.activity ? `<div class="text-[10.5px] text-teal truncate">${escapeHtmlAi(mb.activity)}</div>` : ''}
          </div>
        </button>
      `;

      let html = '';
      const rawGroups = Array.isArray(state.guildMemberGroups) ? state.guildMemberGroups : [];
      if (state.activeGuildId && rawGroups.length && members.some(m => m.group_id)) {
        const byGroup = new Map();
        members.forEach(m => {
          const gid = String(m.group_id || 'online');
          if (!byGroup.has(gid)) byGroup.set(gid, []);
          byGroup.get(gid).push(m);
        });
        const labelMap = { online: 'TRỰC TUYẾN', offline: 'NGOẠI TUYẾN' };
        rawGroups.forEach(g => {
          const gMembers = byGroup.get(String(g.id)) || [];
          if (!gMembers.length) return;
          const gTitle = g.name || labelMap[String(g.id)] || 'THÀNH VIÊN';
          html += `<div class="px-2 pt-2.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-muted">${escapeHtmlAi(gTitle)} — ${g.count || gMembers.length}</div>` + gMembers.map(renderRow).join('');
          byGroup.delete(String(g.id));
        });
        byGroup.forEach((leftover, gid) => {
          if (!leftover.length) return;
          html += `<div class="px-2 pt-2.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-muted">${escapeHtmlAi(labelMap[gid] || gid)} — ${leftover.length}</div>` + leftover.map(renderRow).join('');
        });
      } else {
        const humans = members.filter(m => !m.bot);
        const bots = members.filter(m => Boolean(m.bot));
        const withActivity = humans.filter(m => Boolean(m.activity));
        const onlineNoAct = humans.filter(m => !m.activity && m.status !== 'offline');
        const offline = humans.filter(m => !m.activity && m.status === 'offline');

        if (withActivity.length) {
          html += `<div class="px-2 pt-1 pb-1 text-[10px] font-mono uppercase tracking-wider text-muted">Hoạt động — ${withActivity.length}</div>` + withActivity.map(renderRow).join('');
        }
        if (onlineNoAct.length) {
          html += `<div class="px-2 pt-2.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-muted">Trực tuyến — ${onlineNoAct.length}</div>` + onlineNoAct.map(renderRow).join('');
        }
        if (bots.length) {
          html += `<div class="px-2 pt-2.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-muted">Ứng dụng — ${bots.length}</div>` + bots.map(renderRow).join('');
        }
        if (offline.length) {
          html += `<div class="px-2 pt-2.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-muted">Ngoại tuyến — ${offline.length}</div>` + offline.map(renderRow).join('');
        }
      }
      listEl.innerHTML = html || members.map(renderRow).join('');
    }

    function toggleInboxMembersPanel() {
      const p = document.getElementById('inbox-members-panel');
      if (!p) return;
      p.classList.toggle('lg:flex');
      p.classList.toggle('hidden');
    }

    function _getSearchHistory() {
      try { return JSON.parse(localStorage.getItem('dipre_search_history') || '[]'); } catch (e) { return []; }
    }
    function _saveSearchHistory(q) {
      const clean = (q || '').trim();
      if (!clean) return;
      try {
        const list = _getSearchHistory().filter(x => x !== clean);
        list.unshift(clean);
        localStorage.setItem('dipre_search_history', JSON.stringify(list.slice(0, 8)));
      } catch (e) { }
    }
    function clearSearchHistory() {
      localStorage.removeItem('dipre_search_history');
      renderSearchHistorySection();
    }
    function renderSearchHistorySection() {
      const wrap = document.getElementById('dc-search-history-wrap');
      if (!wrap) return;
      const hist = _getSearchHistory();
      if (!hist.length) {
        wrap.innerHTML = `<div class="px-1.5 py-1 text-[11px] text-[#949BA4]">Chưa có lịch sử tìm kiếm gần đây.</div>`;
        return;
      }
      wrap.innerHTML = `
        <div class="flex items-center justify-between px-1.5 pb-1">
          <span class="text-[11px] font-bold uppercase tracking-wider text-[#B5BAC1]">Lịch sử</span>
          <button type="button" onclick="clearSearchHistory()" title="Xoá lịch sử" class="text-[#949BA4] hover:text-white"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
        </div>
        <div class="space-y-0.5">${hist.map(h => `
          <button type="button" data-sq="${escapeHtmlAi(h)}" onclick="document.getElementById('inbox-msg-search').value=this.dataset.sq; executeDiscordSearch(this.dataset.sq)"
            class="w-full px-2 py-1.5 rounded-[5px] hover:bg-[#35373C] text-left text-[#DBDEE1] flex items-center gap-2 truncate">
            <i data-lucide="search" class="w-3.5 h-3.5 text-[#949BA4] shrink-0"></i>
            <span class="truncate">${escapeHtmlAi(h)}</span>
          </button>`).join('')}
        </div>`;
      refreshIcons();
    }
    function openSearchFilterPopover() {
      const pop = document.getElementById('dc-search-popover');
      if (!pop) return;
      renderSearchHistorySection();
      pop.classList.remove('hidden');
      refreshIcons();
    }
    function closeSearchFilterPopover() {
      document.getElementById('dc-search-popover')?.classList.add('hidden');
    }
    function insertSearchFilterPrefix(prefix) {
      const inp = document.getElementById('inbox-msg-search');
      if (!inp) return;
      const cur = inp.value;
      inp.value = (cur && !cur.endsWith(' ')) ? (cur + ' ' + prefix) : (cur + prefix);
      inp.focus();
      openSearchFilterPopover();
    }
    function onDiscordSearchInput(query) {
      filterInboxMessagesLocal(query);
    }
    function closeSearchResultsDrawer() {
      document.getElementById('dc-search-results-drawer')?.classList.add('hidden');
    }
    async function executeDiscordSearch(rawQ) {
      const q = (rawQ !== undefined ? rawQ : (document.getElementById('inbox-msg-search')?.value || '')).trim();
      closeSearchFilterPopover();
      if (!q) { closeSearchResultsDrawer(); return; }
      _saveSearchHistory(q);
      const drawer = document.getElementById('dc-search-results-drawer');
      const countEl = document.getElementById('dc-search-results-count');
      const listEl = document.getElementById('dc-search-results-list');
      if (!drawer || !listEl) return;
      drawer.classList.remove('hidden');
      if (countEl) countEl.textContent = 'Đang tìm kiếm...';
      listEl.innerHTML = `<div class="p-6 text-center text-[12px] text-[#949BA4]">Đang quét tin nhắn trên Discord...</div>`;

      const mainAcc = getMainAccount() || {};
      const accParam = mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id || 'main');
      let results = [];
      let total = 0;
      try {
        const qs = new URLSearchParams({
          q,
          guild_id: state.activeGuildId || '',
          channel_id: state.activeInboxId || '',
          account_id: accParam
        });
        const res = await fetch(`/api/discord/search?${qs.toString()}`);
        const d = await res.json();
        if (d && d.success && Array.isArray(d.messages)) {
          results = d.messages;
          total = Number(d.total_results || results.length);
        }
      } catch (e) { }

      if (!results.length && Array.isArray(state.activeInboxMessages)) {
        const ql = q.toLowerCase();
        results = state.activeInboxMessages.filter(m =>
          (m.content || '').toLowerCase().includes(ql) || (m.author_name || '').toLowerCase().includes(ql)
        );
        total = results.length;
      }
      if (countEl) countEl.textContent = `${total} Kết quả`;
      if (!results.length) {
        listEl.innerHTML = `<div class="py-10 px-4 text-center text-[12.5px] text-[#949BA4]">Không tìm thấy tin nhắn nào khớp với "${escapeHtmlAi(q)}".</div>`;
        return;
      }
      listEl.innerHTML = results.map(m => `
        <div class="p-3 rounded-lg bg-[#1E1F22] hover:bg-[#1E1F22]/80 border border-white/[0.06] space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <img src="${m.author_avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-6 h-6 rounded-full object-cover shrink-0" />
              <span class="text-[12.5px] font-semibold text-white truncate">${escapeHtmlAi(m.author_name)}</span>
              <span class="text-[10px] text-[#949BA4] shrink-0">${escapeHtmlAi(formatDiscordTimestamp(m.timestamp || ''))}</span>
            </div>
            ${m.channel_id ? `<button type="button" onclick="selectInboxThread('${escapeHtmlAi(m.channel_id)}')" class="px-2 py-0.5 rounded bg-white/10 hover:bg-[#5865F2] text-[10.5px] text-white shrink-0">Nhảy tới</button>` : ''}
          </div>
          <div class="text-[12.5px] text-[#DBDEE1] break-words">${formatDiscordMarkdown(m.content || '[Đính kèm]', false, m.mentions_map || null)}</div>
        </div>`).join('');
      refreshIcons();
    }

    function filterInboxMessagesLocal(query) {
      const q = (query || '').trim().toLowerCase();
      const all = state.activeInboxMessages || [];
      if (!q) {
        renderInboxMessages(all, false);
        return;
      }
      const filtered = all.filter(m =>
        (m.content || '').toLowerCase().includes(q) ||
        (m.author_name || '').toLowerCase().includes(q)
      );
      renderInboxMessages(filtered, false);
    }

    function applyStudioTheme(theme) {
      const t = theme === 'light' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', t);
      document.documentElement.classList.toggle('dark', t === 'dark');
      localStorage.setItem('dipre_theme', t);
      const icon = document.getElementById('theme-toggle-icon');
      if (icon) {
        icon.setAttribute('data-lucide', t === 'light' ? 'moon' : 'sun');
        refreshIcons();
      }
    }

    function toggleStudioTheme() {
      const cur = document.documentElement.getAttribute('data-theme') || 'dark';
      applyStudioTheme(cur === 'light' ? 'dark' : 'light');
    }

    (function initStudioTheme() {
      const saved = localStorage.getItem('dipre_theme') || 'dark';
      applyStudioTheme(saved);
    })();

    const ARC_ACCENTS = ['teal', 'indigo', 'rose', 'amber'];
    function applyStudioAccent(accent) {
      const a = ARC_ACCENTS.includes(accent) ? accent : 'teal';
      document.documentElement.setAttribute('data-accent', a);
      localStorage.setItem('dipre_accent', a);
    }
    function cycleStudioAccent() {
      const cur = document.documentElement.getAttribute('data-accent') || 'teal';
      const next = ARC_ACCENTS[(ARC_ACCENTS.indexOf(cur) + 1) % ARC_ACCENTS.length];
      applyStudioAccent(next);
    }
    (function initStudioAccent() {
      applyStudioAccent(localStorage.getItem('dipre_accent') || 'teal');
    })();

