    /* ---------- COMMAND PALETTE (Ctrl+K) ---------- */
    function getCommandItems() {
      return [
        { label: 'Mở Ask DIPRE (Flash & Pro)', hint: 'AI ✦', icon: 'sparkles', action: () => openAiDrawer() },
        { label: 'Đi tới Tổng Quan (Overview)', hint: 'Phím 1', icon: 'layout-grid', action: () => setWorkspace('overview') },
        { label: 'Mở Presence Studio — Custom RPC', hint: 'Phím 2', icon: 'radio', action: () => jumpTo('presence', 'custom') },
        { label: 'Mở YouTube Rich Presence', hint: 'Presence', icon: 'youtube', action: () => jumpTo('presence', 'youtube') },
        { label: 'Mở Custom Status & Rotator', hint: 'Presence', icon: 'message-square-quote', action: () => jumpTo('presence', 'status') },
        { label: 'Mở UserBot Core (32 Cogs)', hint: 'Phím 3', icon: 'terminal', action: () => setWorkspace('userbot') },
        { label: 'Mở Voice AFK 24/7 & Soundboard', hint: 'Phím 4', icon: 'mic', action: () => setWorkspace('voice') },
        { label: 'Chạy Discord Auto Quest Completer', hint: 'Automation', icon: 'zap', action: () => { jumpTo('automation', 'quest'); startAutoQuest(); } },
        { label: 'Mở Nitro & Vanity Sniper Radar', hint: 'Automation', icon: 'crosshair', action: () => jumpTo('automation', 'sniper') },
        { label: 'Mở Vault Quản Lý Đa Token & Inbox', hint: 'Phím 6', icon: 'key-round', action: () => setWorkspace('vault') },
        { label: 'Bật / Tắt UserBot Tài Khoản Chính', hint: 'Action', icon: 'power', action: () => toggleMasterBot() },

      ];
    }

    function openCmdPalette() {
      const el = document.getElementById('cmd-palette');
      el.classList.remove('hidden');
      el.classList.add('flex');
      const inp = document.getElementById('cmd-input');
      inp.value = '';
      cmdSelectedIdx = 0;
      renderCmdList('');
      setTimeout(() => inp.focus(), 20);
    }

    function closeCmdPalette() {
      const el = document.getElementById('cmd-palette');
      el.classList.add('hidden');
      el.classList.remove('flex');
    }

    let currentCmdMatches = [];
    function renderCmdList(query) {
      const q = query.trim().toLowerCase();
      currentCmdMatches = getCommandItems().filter(
        (item) => item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q)
      );
      if (cmdSelectedIdx >= currentCmdMatches.length) cmdSelectedIdx = 0;

      const list = document.getElementById('cmd-results');
      if (!currentCmdMatches.length) {
        list.innerHTML = `<div class="p-4 text-center text-[12.5px] text-muted">Không tìm thấy lệnh phù hợp.</div>`;
        return;
      }

      list.innerHTML = currentCmdMatches
        .map(
          (item, i) => `
            <button
              onclick="executeCmd(${i})"
              class="w-full flex items-center justify-between px-3 py-2.5 rounded-md text-left transition-colors ${i === cmdSelectedIdx ? 'bg-panel text-ink' : 'text-zinc-300 hover:bg-panel/60'
            }"
            >
              <span class="flex items-center gap-2.5 text-[13px]">
                <i data-lucide="${item.icon}" class="w-4 h-4 text-muted"></i>
                <span>${item.label}</span>
              </span>
              <span class="font-mono text-[10.5px] text-muted">${item.hint}</span>
            </button>
          `
        )
        .join('');
      refreshIcons();
    }

    function handleCmdKey(e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        cmdSelectedIdx = (cmdSelectedIdx + 1) % Math.max(1, currentCmdMatches.length);
        renderCmdList(e.target.value);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        cmdSelectedIdx = (cmdSelectedIdx - 1 + currentCmdMatches.length) % Math.max(1, currentCmdMatches.length);
        renderCmdList(e.target.value);
      } else if (e.key === 'Enter' && currentCmdMatches[cmdSelectedIdx]) {
        e.preventDefault();
        executeCmd(cmdSelectedIdx);
      }
    }

    function executeCmd(idx) {
      const cmd = currentCmdMatches[idx];
      closeCmdPalette();
      if (cmd) cmd.action();
    }

    /* ---------- RENDERING ENGINE ---------- */
    function renderAll() {
      renderHeaderAndRail();
      renderOverview();
      renderSimulator();
      renderPresenceAccountChips();
      renderVoiceAccountChips();
      renderAutomationAccountChips();
      renderUserbotView();
      renderVoiceView();
      renderQuestView();
      renderSniperView();
      renderVaultView();
      renderDrawerAccounts();
      renderInbox();
      refreshIcons();
    }

    function renderHeaderAndRail() {
      const main = getMainAccount();
      const dot = document.getElementById('header-acc-dot');
      const lbl = document.getElementById('header-acc-label');
      if (main) {
        dot.className = 'w-2 h-2 rounded-full bg-teal pulse-live';
        lbl.textContent = `${main.name} • Active`;
      } else {
        dot.className = 'w-2 h-2 rounded-full bg-amber';
        lbl.textContent = 'Chưa nạp Token';
      }

      // Sync real avatar & username into Discord Lite User Dock
      const dockName = document.getElementById('inbox-dock-username');
      const dockImg = document.getElementById('inbox-dock-avatar-img');
      const dockFb = document.getElementById('inbox-dock-avatar-fallback');
      const dockDec = document.getElementById('inbox-dock-dec-img');
      const dockTint = document.getElementById('inbox-dock-banner-tint');
      const activeName = (main && main.name) || SERVER_CONTEXT.discordUsername || SERVER_CONTEXT.username || 'User';
      const activeAvatar = (main && (main.avatar || main.discord_avatar)) || SERVER_CONTEXT.discordAvatar || '';
      const activeDec = (main && main.avatar_decoration) || SERVER_CONTEXT.avatarDecoration || '';
      const activeBanner = (main && main.banner) || SERVER_CONTEXT.banner || '';
      if (dockName) dockName.textContent = activeName;
      if (dockImg && dockFb) {
        if (activeAvatar) {
          dockImg.src = activeAvatar;
          dockImg.classList.remove('hidden');
          dockFb.classList.add('hidden');
        } else {
          dockImg.classList.add('hidden');
          dockFb.textContent = activeName.slice(0, 2).toUpperCase();
          dockFb.classList.remove('hidden');
        }
      }
      if (dockDec) {
        if (activeDec) { dockDec.src = activeDec; dockDec.classList.remove('hidden'); }
        else dockDec.classList.add('hidden');
      }
      if (dockTint) {
        dockTint.style.backgroundImage = activeBanner ? `url("${activeBanner}")` : '';
      }

      // Bottom rail engine chips
      const anyBot = state.accounts.some((a) => a.botOn);
      const setChip = (id, on, accent = 'teal') => {
        const el = document.getElementById(id);
        if (!el) return;
        el.className = on
          ? `px-1.5 py-0.2 rounded border border-${accent}/40 bg-${accent}/15 text-${accent}`
          : 'px-1.5 py-0.2 rounded border border-hairline text-muted hover:text-ink transition-colors';
      };
      setChip('rail-chip-bot', anyBot, 'teal');
      setChip('rail-chip-voice', state.voice.connected, 'teal');
      setChip('rail-chip-quest', state.quest.running, 'teal');
      setChip('rail-chip-sniper', state.sniper.masterOn, 'amber');
      document.getElementById('rail-acc-count').textContent = `${state.accounts.length} TOKENS`;
    }

    function renderOverview() {
      const main = getMainAccount();
      document.getElementById('ov-greeting-name').textContent = main ? main.name : 'minhnvb';
      document.getElementById('ov-status-tag').textContent = main ? 'GATEWAY OPERATIONAL' : 'STANDBY — NO TOKEN';
      document.getElementById('ov-status-tag').className = main ? 'text-teal' : 'text-amber';
      document.getElementById('ov-primary-cta-text').textContent = main ? 'Mở Presence Studio' : 'Nạp Token Ngay';

      // Cell 1: Tokens
      document.getElementById('ov-token-count').textContent = state.accounts.length;
      const rCnt = document.getElementById('rail-acc-count');
      if (rCnt) rCnt.textContent = `${state.accounts.length} TOKEN${state.accounts.length !== 1 ? 'S' : ''}`;
      document.getElementById('ov-token-sub').textContent = main
        ? `Đang hoạt động: ${main.name} [Chính]`
        : 'Chưa liên kết tài khoản Discord';
      const tp = document.getElementById('ov-token-pill');
      tp.textContent = main ? 'SYNCED' : 'EMPTY';
      tp.className = main
        ? 'font-mono text-[10.5px] px-2 py-0.5 rounded bg-teal/10 text-teal border border-teal/25'
        : 'font-mono text-[10.5px] px-2 py-0.5 rounded bg-amber/10 text-amber border border-amber/25';

      // Cell 2: UserBot
      const botOn = main?.botOn || false;
      document.getElementById('ov-bot-switch').classList.toggle('on', botOn);
      const botSt = document.getElementById('ov-bot-status');
      botSt.textContent = botOn ? 'Đang Chạy' : 'Đã Tắt';
      botSt.className = botOn ? 'font-display text-2xl font-semibold leading-none text-teal' : 'font-display text-2xl font-semibold leading-none text-zinc-400';
      const mainPfx = main?.prefix;
      const isNoneMain = mainPfx === '' || (mainPfx && ['none', 'no', 'off', 'null', 'empty'].includes(String(mainPfx).toLowerCase()));
      const displayMainPfx = isNoneMain ? 'none' : (mainPfx || 'none');
      document.getElementById('ov-bot-meta').textContent = `Prefix: ${displayMainPfx} • ${state.cogs.filter((c) => c.on).length} Cogs • SQLite`;

      // Cell 4: Background Daemons
      const activeDaemons =
        (state.presence.active ? 1 : 0) +
        (state.voice.connected ? 1 : 0) +
        (state.quest.running ? 1 : 0) +
        (state.sniper.masterOn ? 1 : 0);
      document.getElementById('ov-daemon-count').textContent = activeDaemons;
      const runningNames = [];
      if (state.presence.active) runningNames.push('Presence');
      if (state.voice.connected) runningNames.push('Voice');
      if (state.quest.running) runningNames.push('Quest');
      if (state.sniper.masterOn) runningNames.push('Sniper');
      document.getElementById('ov-daemon-summary').textContent = runningNames.length
        ? `Đang chạy: ${runningNames.join(', ')}`
        : 'Tất cả luồng đang nghỉ';

      const setOvChip = (id, on, color) => {
        const el = document.getElementById(id);
        el.className = on
          ? `px-1.5 py-0.5 rounded bg-${color}/15 border border-${color}/35 text-${color}`
          : 'px-1.5 py-0.5 rounded bg-panel border border-hairline text-muted';
      };
      setOvChip('ov-chip-voice', state.voice.connected, 'teal');
      setOvChip('ov-chip-quest', state.quest.running, 'teal');
      setOvChip('ov-chip-sniper', state.sniper.masterOn, 'amber');

      // Live Multi-Account Telemetry Chips
      const telEl = document.getElementById('ov-telemetry-chips');
      if (telEl) {
        const vMap = new Map((state.voice.sessions || []).map(s => [String(s.account_id), s]));
        telEl.innerHTML = state.accounts.length
          ? state.accounts.map(a => {
            const vKey = a.main ? 'main' : String(a.db_id || a.id);
            const vSes = vMap.get(vKey);
            return `
                <button type="button" onclick="setWorkspace('${vSes ? 'voice' : 'userbot'}')"
                  class="px-2.5 py-1 rounded-lg bg-obsidian/80 hover:bg-white/10 border border-white/10 flex items-center gap-2 text-[11.5px] transition-colors">
                  <img src="${a.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-4 h-4 rounded-full object-cover" />
                  <span class="font-medium text-ink">${escapeHtmlAi(a.name)}</span>
                  <span class="w-1.5 h-1.5 rounded-full ${a.botOn ? 'bg-teal' : 'bg-zinc-600'}"></span>
                  ${vSes ? `<span class="text-[10px] font-mono text-emerald-400">🔊 #${escapeHtmlAi(vSes.channel_name || 'Voice')}</span>` : ''}
                </button>`;
          }).join('')
          : `<span class="text-[11.5px] text-muted">Chưa có tài khoản trong Vault</span>`;
      }

      // Usage distribution list
      const u = state.usage;
      const total = u.rpc + u.status + u.voice + u.quest + u.sniper;
      document.getElementById('ov-total-ops').textContent = `${total} lượt chạy`;
      const rows = [
        { label: 'Discord Rich Presence (RPC)', val: u.rpc, bar: 'bg-ink' },
        { label: 'Custom Status & Lyric Karaoke', val: u.status, bar: 'bg-teal' },
        { label: 'Treo Voice 24/7 (AFK Gateway)', val: u.voice, bar: 'bg-zinc-400' },
        { label: 'Discord Auto Quest Scripts', val: u.quest, bar: 'bg-teal/70' },
        { label: 'Nitro & Vanity Sniper Radar', val: u.sniper, bar: 'bg-amber' },
      ];
      const maxV = Math.max(1, ...rows.map((r) => r.val));
      document.getElementById('ov-usage-list').innerHTML = rows
        .map((r) => {
          const pct = Math.round((r.val / maxV) * 100);
          return `
            <div>
              <div class="flex items-center justify-between text-[12.5px] mb-1.5">
                <span class="text-zinc-200 font-medium">${r.label}</span>
                <span class="font-mono tabular-nums text-[11.5px] text-muted">${r.val} lượt</span>
              </div>
              <div class="w-full h-1 rounded-full bg-obsidian overflow-hidden">
                <div class="h-full rounded-full ${r.bar} transition-all duration-300" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    function renderSimulator() {
      const main = getMainAccount();
      const st = SIM_STATUSES[state.simStatusIdx];
      document.getElementById('sim-status-cycle-btn').textContent = `STATUS: ${st.label}`;
      document.getElementById('sim-avatar-dot').style.backgroundColor = st.color;

      // 0. Nitro Profile Border & Tint on Simulator Card (pulls from state.myDiscordProfile / main)
      const prof = state.myDiscordProfile || {};
      const simOuter = document.getElementById('sim-profile-outer');
      const simTint = document.getElementById('sim-profile-tint');
      if (simOuter) {
        if (Array.isArray(prof.theme_colors) && prof.theme_colors.length === 2) {
          const c0 = '#' + Number(prof.theme_colors[0]).toString(16).padStart(6, '0');
          const c1 = '#' + Number(prof.theme_colors[1]).toString(16).padStart(6, '0');
          simOuter.style.background = `linear-gradient(145deg, ${c0}, ${c1})`;
          if (simTint) simTint.style.background = `linear-gradient(180deg, ${c0}33 0%, ${c1}20 100%)`;
        } else {
          simOuter.style.background = 'linear-gradient(145deg, rgba(31,202,173,0.45), rgba(88,101,242,0.45))';
          if (simTint) simTint.style.background = '';
        }
      }

      // 1. Avatar & Decoration
      const simAvatarEl = document.getElementById('sim-avatar-bg');
      const simDecorEl = document.getElementById('sim-avatar-decor');
      const activeAvatar = prof.avatar_url || (main && main.avatar) || (SERVER_CONTEXT.hasToken && SERVER_CONTEXT.discordAvatar) || '';
      const activeDecor = prof.avatar_decoration_url || (main && main.avatar_decoration) || (SERVER_CONTEXT.hasToken && SERVER_CONTEXT.avatarDecoration) || '';

      if (activeAvatar && (activeAvatar.startsWith('http') || activeAvatar.startsWith('data:'))) {
        simAvatarEl.innerHTML = `<img src="${activeAvatar}" alt="Avatar" class="w-full h-full rounded-full object-cover" onerror="this.onerror=null; this.parentElement.textContent='${main ? main.initials : 'MN'}'" />`;
      } else {
        simAvatarEl.textContent = main ? main.initials : 'MN';
      }

      if (simDecorEl) {
        if (activeDecor && activeDecor.startsWith('http')) {
          simDecorEl.src = activeDecor;
          simDecorEl.classList.remove('hidden');
        } else {
          simDecorEl.src = '';
          simDecorEl.classList.add('hidden');
        }
      }

      // 2. Banner
      const bannerEl = document.getElementById('sim-banner');
      const activeBanner = prof.banner_url || (main && main.banner) || (SERVER_CONTEXT.hasToken && SERVER_CONTEXT.banner) || '';
      if (bannerEl) {
        if (activeBanner && activeBanner.startsWith('http')) {
          bannerEl.style.background = `url('${activeBanner}') center/cover no-repeat`;
        } else if (prof.banner_color || (activeBanner && activeBanner.startsWith('#'))) {
          bannerEl.style.background = prof.banner_color || activeBanner;
        } else {
          bannerEl.style.background = 'linear-gradient(125deg, #18181B 0%, #1F2937 55%, #0F2E2A 100%)';
        }
      }

      // 3. Profile Effect Animation (APNG Loop)
      const pfxWrap = document.getElementById('sim-profile-effect-wrap');
      const pfxImg = document.getElementById('sim-profile-effect-img');
      const pfxData = prof.profile_effect_data || (main && main.profile_effect_data) || SERVER_CONTEXT.profileEffectData;
      if (pfxWrap && pfxImg) {
        if (pfxData && (pfxData.intro || pfxData.loop || pfxData.reduced)) {
          pfxImg.src = pfxData.intro || pfxData.loop || pfxData.reduced;
          pfxWrap.classList.remove('hidden');
        } else {
          pfxImg.src = '';
          pfxWrap.classList.add('hidden');
        }
      }

      // 4. Badges List
      const badgesContainer = document.getElementById('sim-badges-list');
      const liveBadges = (Array.isArray(prof.badges) && prof.badges.length) ? prof.badges : (Array.isArray(SERVER_CONTEXT.badges) ? SERVER_CONTEXT.badges : []);
      if (badgesContainer && liveBadges.length > 0) {
        badgesContainer.innerHTML = liveBadges.map(b => {
          const bUrl = b.url || b.icon || '';
          if (bUrl) {
            return `<img src="${bUrl}" title="${escapeHtmlAi(b.description || b.name || 'Badge')}" class="w-4 h-4 object-contain inline-block" />`;
          }
          return `<span title="${escapeHtmlAi(b.name || 'Badge')}" class="text-teal font-mono text-[10px]">•</span>`;
        }).join('');
      }

      document.getElementById('sim-display-name').textContent = main ? main.name : SERVER_CONTEXT.username;
      document.getElementById('sim-handle').textContent = main
        ? `@${main.name} • ID ${(main.discord_id || main.id).slice(0, 8)}...`
        : `@${SERVER_CONTEXT.username} • Standby Mode`;

      // Custom Status Bubble + Inline Row
      const hasCs = Boolean(state.customStatus.text);
      const bubble = document.getElementById('sim-status-bubble');
      const inlineRow = document.getElementById('sim-inline-status-row');
      bubble.classList.toggle('hidden', !hasCs);
      inlineRow.classList.toggle('hidden', !hasCs);
      if (hasCs) {
        const combo = `${state.customStatus.emoji ? state.customStatus.emoji + ' ' : ''}${state.customStatus.text}`;
        bubble.textContent = combo;
        document.getElementById('sim-inline-emoji').textContent = state.customStatus.emoji || '•';
        document.getElementById('sim-inline-text').textContent = state.customStatus.text;
      }

      // Rich Presence Block
      const p = state.presence;
      document.getElementById('sim-rpc-active').classList.toggle('hidden', !p.active);
      document.getElementById('sim-rpc-empty').classList.toggle('hidden', p.active);
      document.getElementById('sim-rpc-badge').classList.toggle('hidden', !p.active);
      document.getElementById('sim-rpc-verb').textContent = p.active ? p.verb : 'HOẠT ĐỘNG';

      if (p.active) {
        document.getElementById('sim-rpc-title').textContent = p.title;
        document.getElementById('sim-rpc-details').textContent = p.details;
        document.getElementById('sim-rpc-state').textContent = p.state;
        document.getElementById('sim-rpc-thumb').style.background = p.thumbGrad;
        const thumbImg = document.getElementById('sim-rpc-thumb-img');
        const thumbIcon = document.getElementById('sim-rpc-thumb-icon');
        const thumbTag = document.getElementById('sim-rpc-thumb-tag');
        if (thumbImg && p.thumbUrl && (p.thumbUrl.startsWith('http') || p.thumbUrl.startsWith('/static/'))) {
          thumbImg.src = p.thumbUrl;
          thumbImg.classList.remove('hidden');
          if (thumbIcon) thumbIcon.classList.add('hidden');
          if (thumbTag) thumbTag.classList.add('hidden');
        } else {
          if (thumbImg) thumbImg.classList.add('hidden');
          if (thumbIcon) {
            thumbIcon.classList.remove('hidden');
            thumbIcon.setAttribute('data-lucide', p.thumbIcon);
          }
          if (thumbTag) {
            thumbTag.classList.remove('hidden');
            thumbTag.textContent = p.thumbTag;
          }
        }

        const barWrap = document.getElementById('sim-media-bar-wrap');
        barWrap.classList.toggle('hidden', !p.showProgress);
        if (p.showProgress) {
          document.getElementById('sim-media-bar-fill').style.width = `${p.progressPct}%`;
          document.getElementById('sim-media-cur').textContent = p.curTime;
          document.getElementById('sim-media-tot').textContent = p.totTime;
        }

        const b1 = document.getElementById('sim-btn-1');
        const b2 = document.getElementById('sim-btn-2');
        b1.textContent = p.btn1;
        b1.classList.toggle('hidden', !p.btn1);
        b2.textContent = p.btn2;
        b2.classList.toggle('hidden', !p.btn2);
        document.getElementById('sim-rpc-btns').classList.toggle('hidden', !p.btn1 && !p.btn2);
      }
    }

    function renderPresenceAccountChips() {
      const wrap = document.getElementById('presence-account-chips');
      if (!wrap) return;
      if (!state.accounts.length) {
        wrap.innerHTML = `<span class="text-[12px] text-muted">Chưa có token nào. Bấm "Quản Lý Token" để nạp.</span>`;
        document.getElementById('presence-target-count').textContent = '0 tài khoản';
        return;
      }
      const selectedCount = state.accounts.filter((a) => a.presenceTarget).length;
      document.getElementById('presence-target-count').textContent = `${selectedCount} tài khoản đã chọn`;
      wrap.innerHTML = state.accounts
        .map(
          (a) => {
            const hasAvt = a.avatar && a.avatar.startsWith('http');
            const hasDecor = a.avatar_decoration && a.avatar_decoration.startsWith('http');
            return `
            <button
              onclick="togglePresenceTarget('${a.id}')"
              class="px-2.5 py-1.5 rounded-md text-[12px] font-medium flex items-center gap-2 border transition-all ${a.presenceTarget
                ? 'bg-teal/15 border-teal/50 text-ink ring-1 ring-teal/30 shadow-sm'
                : 'bg-panel border-hairline text-muted hover:text-ink'
              }"
            >
              <div class="relative w-5 h-5 shrink-0 flex items-center justify-center">
                ${hasAvt ? `
                  <img src="${a.avatar}" alt="${a.name}" class="w-5 h-5 rounded-full object-cover border border-hairline" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\\'w-5 h-5 rounded-full bg-obsidian border border-hairline flex items-center justify-center text-[9px] font-bold\\'>${a.initials}</div>';" />
                  ${hasDecor ? `<img src="${a.avatar_decoration}" alt="Decor" class="absolute -inset-0.5 w-6 h-6 object-contain pointer-events-none select-none z-10" />` : ''}
                ` : `
                  <div class="w-5 h-5 rounded-full bg-obsidian border border-hairline flex items-center justify-center text-[9px] font-bold">${a.initials}</div>
                `}
              </div>
              <span>${a.name}</span>
              ${a.main ? '<span class="font-mono text-[9.5px] px-1 py-0.2 rounded bg-teal/20 text-teal font-semibold">[CHÍNH]</span>' : ''}
              <span class="w-1.5 h-1.5 rounded-full ${a.presenceTarget ? 'bg-teal' : 'bg-zinc-600'} ml-0.5"></span>
            </button>
          `;
          }
        )
        .join('');
    }

    function selectVoiceAccount(id) {
      state.voice.targetAccountId = id;
      if (!Array.isArray(state.voice.targetAccountIds)) state.voice.targetAccountIds = [];
      const idx = state.voice.targetAccountIds.indexOf(id);
      if (idx >= 0) {
        if (state.voice.targetAccountIds.length > 1) state.voice.targetAccountIds.splice(idx, 1);
      } else {
        state.voice.targetAccountIds.push(id);
      }
      renderVoiceAccountChips();
    }

    function renderVoiceAccountChips() {
      const wrap = document.getElementById('voice-account-chips');
      if (!wrap) return;
      if (!state.accounts.length) {
        wrap.innerHTML = `<span class="text-[12px] text-muted">Chưa có tài khoản. Nạp token trong Vault.</span>`;
        const tc = document.getElementById('voice-target-count');
        if (tc) tc.textContent = '0 tài khoản';
        return;
      }
      if (!Array.isArray(state.voice.targetAccountIds) || !state.voice.targetAccountIds.length) {
        const defId = state.voice.targetAccountId || getMainAccount()?.id || state.accounts[0]?.id;
        state.voice.targetAccountId = defId;
        state.voice.targetAccountIds = defId ? [defId] : [];
      }
      const selectedSet = new Set(state.voice.targetAccountIds);
      const tc = document.getElementById('voice-target-count');
      if (tc) tc.textContent = `${selectedSet.size} tài khoản đang chọn`;

      wrap.innerHTML = state.accounts
        .map((a) => {
          const isSelected = selectedSet.has(a.id);
          const hasAvt = a.avatar && a.avatar.startsWith('http');
          const hasDecor = a.avatar_decoration && a.avatar_decoration.startsWith('http');
          return `
            <button
              onclick="selectVoiceAccount('${a.id}')"
              class="px-2.5 py-1.5 rounded-md text-[12px] font-medium flex items-center gap-2 border transition-all ${isSelected
              ? 'bg-teal/15 border-teal/50 text-ink ring-1 ring-teal/30 shadow-sm'
              : 'bg-panel border-hairline text-muted hover:text-ink'
            }"
            >
              <div class="relative w-5 h-5 shrink-0 flex items-center justify-center">
                ${hasAvt ? `
                  <img src="${a.avatar}" alt="${a.name}" class="w-5 h-5 rounded-full object-cover border border-hairline" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\\'w-5 h-5 rounded-full bg-obsidian border border-hairline flex items-center justify-center text-[9px] font-bold\\'>${a.initials}</div>';" />
                  ${hasDecor ? `<img src="${a.avatar_decoration}" alt="Decor" class="absolute -inset-0.5 w-6 h-6 object-contain pointer-events-none select-none z-10" />` : ''}
                ` : `
                  <div class="w-5 h-5 rounded-full bg-obsidian border border-hairline flex items-center justify-center text-[9px] font-bold">${a.initials}</div>
                `}
              </div>
              <span>${a.name}</span>
              ${a.main ? '<span class="font-mono text-[9.5px] px-1 py-0.2 rounded bg-teal/20 text-teal font-semibold">[CHÍNH]</span>' : ''}
              <span class="w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-teal' : 'bg-zinc-600'} ml-0.5"></span>
            </button>
          `;
        })
        .join('');
    }

    function selectAutomationAccount(id) {
      state.quest.targetAccountId = id;
      renderAutomationAccountChips();
      const a = state.accounts.find(acc => acc.id === id);
      if (a) showToast(`Automation: Đã chọn tài khoản ${a.name}`);
      if (state.automationTab === 'quest') rescanQuests();
    }

    function renderAutomationAccountChips() {
      const wrap = document.getElementById('automation-account-chips');
      if (!wrap) return;
      if (!state.accounts.length) {
        wrap.innerHTML = `<span class="text-[12px] text-muted">Chưa có tài khoản. Nạp token trong Vault.</span>`;
        const tc = document.getElementById('automation-target-count');
        if (tc) tc.textContent = '0 tài khoản';
        return;
      }
      if (!state.quest.targetAccountId) {
        state.quest.targetAccountId = getMainAccount()?.id || state.accounts[0]?.id;
      }
      const activeAcc = state.accounts.find(a => a.id === state.quest.targetAccountId) || state.accounts[0];
      const tc = document.getElementById('automation-target-count');
      if (tc) tc.textContent = activeAcc ? `Đang chọn: ${activeAcc.name}` : 'Chưa chọn';

      wrap.innerHTML = state.accounts
        .map((a) => {
          const isSelected = a.id === state.quest.targetAccountId;
          const hasAvt = a.avatar && a.avatar.startsWith('http');
          const hasDecor = a.avatar_decoration && a.avatar_decoration.startsWith('http');
          return `
            <button
              onclick="selectAutomationAccount('${a.id}')"
              class="px-2.5 py-1.5 rounded-md text-[12px] font-medium flex items-center gap-2 border transition-all ${isSelected
              ? 'bg-teal/15 border-teal/50 text-ink ring-1 ring-teal/30 shadow-sm'
              : 'bg-panel border-hairline text-muted hover:text-ink'
            }"
            >
              <div class="relative w-5 h-5 shrink-0 flex items-center justify-center">
                ${hasAvt ? `
                  <img src="${a.avatar}" alt="${a.name}" class="w-5 h-5 rounded-full object-cover border border-hairline" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\\'w-5 h-5 rounded-full bg-obsidian border border-hairline flex items-center justify-center text-[9px] font-bold\\'>${a.initials}</div>';" />
                  ${hasDecor ? `<img src="${a.avatar_decoration}" alt="Decor" class="absolute -inset-0.5 w-6 h-6 object-contain pointer-events-none select-none z-10" />` : ''}
                ` : `
                  <div class="w-5 h-5 rounded-full bg-obsidian border border-hairline flex items-center justify-center text-[9px] font-bold">${a.initials}</div>
                `}
              </div>
              <span>${a.name}</span>
              ${a.main ? '<span class="font-mono text-[9.5px] px-1 py-0.2 rounded bg-teal/20 text-teal font-semibold">[CHÍNH]</span>' : ''}
              <span class="w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-teal' : 'bg-zinc-600'} ml-0.5"></span>
            </button>
          `;
        })
        .join('');
    }

    function renderUserbotView() {
      const main = getMainAccount();
      const sel = document.getElementById('ub-account-select');
      if (sel) {
        sel.innerHTML = state.accounts.length
          ? state.accounts.map((a) => `<option value="${a.id}" ${a.main ? 'selected' : ''}>${a.name} (${a.botOn ? 'Đang chạy' : 'Đã tắt'})</option>`).join('')
          : `<option value="">Chưa có tài khoản</option>`;
      }

      const anyOn = state.accounts.some((a) => a.botOn);
      const totalServers = state.accounts.filter((a) => a.botOn).reduce((sum, a) => sum + a.servers, 0);
      const activeCogs = state.cogs.filter((c) => c.on).length;

      document.getElementById('ub-metric-status').textContent = anyOn ? 'Hoạt Động (Online)' : 'Đã Tắt (Stopped)';
      document.getElementById('ub-metric-status').className = anyOn
        ? 'font-display text-lg font-semibold mt-1 text-teal'
        : 'font-display text-lg font-semibold mt-1 text-muted';
      document.getElementById('ub-metric-servers').textContent = `${totalServers} Servers`;
      document.getElementById('ub-metric-cogs').textContent = `${activeCogs} / ${state.cogs.length} Active`;
      document.getElementById('ub-master-btn-text').textContent = main?.botOn ? 'Dừng Bot Chính' : 'Kích Hoạt Bot';

      // Per-account table
      const tbl = document.getElementById('ub-account-table');
      if (!state.accounts.length) {
        tbl.innerHTML = `<div class="p-6 text-center text-[13px] text-muted">Chưa có tài khoản nào trong Vault. Hãy nạp Token hoặc dùng bộ Demo.</div>`;
      } else {
        tbl.innerHTML = state.accounts
          .map(
            (a) => {
              const hasAvt = a.avatar && a.avatar.startsWith('http');
              const isNonePfx = a.prefix === '' || (a.prefix && ['none', 'no', 'off', 'null', 'empty'].includes(String(a.prefix).toLowerCase()));
              const pfxVal = isNonePfx ? 'none' : a.prefix;
              return `
              <div class="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-[180px]">
                  <div class="relative w-8 h-8 shrink-0 flex items-center justify-center">
                    ${hasAvt ? `
                      <img src="${a.avatar}" alt="${a.name}" class="w-8 h-8 rounded-full object-cover border border-hairline" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\\'w-8 h-8 rounded-md bg-panel border border-hairline flex items-center justify-center font-display text-[12px] font-semibold\\'>${a.initials}</div>';" />
                      ${a.avatar_decoration && a.avatar_decoration.startsWith('http') ? `<img src="${a.avatar_decoration}" alt="Decor" class="absolute -inset-1 w-10 h-10 object-contain pointer-events-none select-none z-10" />` : ''}
                    ` : `
                      <div class="w-8 h-8 rounded-md bg-panel border border-hairline flex items-center justify-center font-display text-[12px] font-semibold">${a.initials}</div>
                    `}
                  </div>
                  <div>
                    <div class="text-[13px] font-medium text-ink flex items-center gap-2">
                      <span>${a.name}</span>
                      ${a.main ? '<span class="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-panel border border-hairline text-zinc-300">CHÍNH</span>' : ''}
                    </div>
                    <div class="font-mono text-[11px] text-muted">ID: ${a.id.slice(0, 10)}... • ${a.servers} servers</div>
                  </div>
                </div>

                <div class="flex items-center gap-4">
                  <div class="flex items-center gap-1.5 text-[11.5px] font-mono text-muted" title="Nhập 'none' để không dùng tiền tố">
                    <span>Prefix:</span>
                    <input
                      type="text"
                      value="${pfxVal}"
                      maxlength="8"
                      placeholder="none"
                      oninput="updateAccountPrefix('${a.id}', this.value)"
                      class="studio-input w-16 h-7 text-center rounded text-[12px] text-ink font-semibold"
                    />
                  </div>
                  <span class="font-mono text-[11px] w-16 text-right ${a.botOn ? 'text-teal' : 'text-muted'}">
                    ${a.botOn ? '● ONLINE' : '○ OFFLINE'}
                  </span>
                  <button onclick="toggleAccountBot('${a.id}')" class="hw-switch ${a.botOn ? 'on' : ''}" aria-label="Toggle Bot"></button>
                </div>
              </div>
            `;
            }
          )
          .join('');
      }

      // Categories
      const cats = ['Tất cả', 'AI & TIỆN ÍCH', 'MEDIA & ENTERTAINMENT', 'AUTOMATION & QUEST', 'SYSTEM & SECURITY', 'PROFILE & PRESENCE', 'UTILITY & CLEANER', 'HỆ THỐNG'];
      document.getElementById('cog-categories').innerHTML = cats
        .map((c) => {
          const active = state.cogCategory === c;
          return `<button onclick="setCogCategory('${c}')" class="px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors ${active ? 'bg-[#FAFAFA] text-[#09090B]' : 'bg-panel border border-hairline text-muted hover:text-ink'
            }">${c}</button>`;
        })
        .join('');

      renderCogsGrid();
    }

    function renderCogsGrid() {
      const q = (document.getElementById('cog-search')?.value || '').trim().toLowerCase();
      const pfxRaw = getMainAccount()?.prefix;
      const isNone = pfxRaw === '' || (pfxRaw && ['none', 'no', 'off', 'null', 'empty'].includes(String(pfxRaw).toLowerCase()));
      const prefix = isNone ? '' : (pfxRaw || '');
      const grid = document.getElementById('cogs-grid');
      if (!grid) return;

      const filtered = state.cogs
        .map((c, idx) => ({ ...c, idx }))
        .filter((c) => {
          const catOk = state.cogCategory === 'Tất cả' || c.cat === state.cogCategory;
          const qOk = !q || c.name.toLowerCase().includes(q) || c.cmd.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q);
          return catOk && qOk;
        });

      grid.innerHTML = filtered
        .map(
          (c) => `
            <div class="p-3.5 rounded-md bg-panel border border-hairline flex flex-col justify-between gap-2.5 ${c.on ? '' : 'opacity-55'}">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="text-[13px] font-medium text-ink flex items-center gap-1.5">
                    <span>${c.name}</span>
                    <span class="font-mono text-[9.5px] px-1 py-0.2 rounded bg-white/[0.06] text-muted">${c.cat}</span>
                    ${isNone ? '<span class="font-mono text-[9px] px-1.5 py-0.2 rounded bg-teal/15 text-teal border border-teal/20">NO-PFX</span>' : ''}
                  </div>
                  <div class="font-mono text-[11px] text-teal mt-0.5 flex items-center gap-1">
                    <span class="px-1.5 py-0.5 rounded bg-teal/10 border border-teal/25 font-bold">${prefix}${c.cmd}</span>
                    <span class="text-[10px] text-muted truncate">${isNone ? `gõ trực tiếp: ${c.cmd}` : `hoặc ${prefix}help ${c.cmd}`}</span>
                  </div>
                </div>
                <button onclick="toggleCog(${c.idx})" class="hw-switch ${c.on ? 'on' : ''}" aria-label="Toggle Cog"></button>
              </div>
              <p class="text-[11.5px] text-muted leading-snug">${c.desc}</p>
            </div>
          `
        )
        .join('');
    }

    function renderVoiceView() {
      const on = state.voice.connected;
      document.getElementById('voice-op4-badge').textContent = on ? 'CONNECTED' : 'IDLE';
      document.getElementById('voice-op4-badge').className = on ? 'text-teal' : 'text-zinc-400';
      const chLabel = state.voice.channelName ? `#${state.voice.channelName}` : `#${String(state.voice.channelId || '').slice(-6)}`;
      const gLabel = state.voice.guildName || `Guild ${String(state.voice.guildId || '').slice(0, 8)}...`;
      document.getElementById('voice-status-title').textContent = on
        ? `Đang Treo ${chLabel}`
        : 'Phòng Voice Chưa Kết Nối';
      document.getElementById('voice-status-sub').textContent = on
        ? `${gLabel} • ${state.voice.selfMute ? 'Muted' : 'Mic On'} • ${state.voice.selfDeaf ? 'Deafened' : 'Audio On'}`
        : 'Sẵn sàng giữ kết nối 24/7 qua Gateway';

      const iconWrap = document.getElementById('voice-icon-wrap');
      iconWrap.className = on
        ? 'w-10 h-10 rounded-md bg-teal/15 border border-teal/35 flex items-center justify-center text-teal'
        : 'w-10 h-10 rounded-md bg-panel border border-hairline flex items-center justify-center text-muted';
      iconWrap.innerHTML = `<i data-lucide="${on ? 'mic' : 'mic-off'}" class="w-5 h-5"></i>`;

      const sessions = Array.isArray(state.voice.sessions) ? state.voice.sessions : [];
      const cntEl = document.getElementById('voice-active-count');
      const listEl = document.getElementById('voice-active-sessions-list');
      if (cntEl) cntEl.textContent = String(sessions.length);
      if (listEl) {
        if (!sessions.length) {
          listEl.innerHTML = `<div class="text-[11.5px] text-muted">Chưa có tài khoản nào đang treo Voice.</div>`;
        } else {
          listEl.innerHTML = sessions.map(s => `
            <div class="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-md bg-obsidian/70 border border-white/10">
              <div class="flex items-center gap-2 min-w-0">
                <img src="${s.account_avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}" class="w-6 h-6 rounded-full object-cover shrink-0 border border-white/15" />
                <div class="min-w-0">
                  <div class="text-[12px] font-semibold text-ink truncate">${escapeHtmlAi(s.account_name || s.account_id)}</div>
                  <div class="text-[10.5px] font-mono text-teal truncate">#${escapeHtmlAi(s.channel_name || s.channel_id)} • ${escapeHtmlAi(s.guild_name || '')}</div>
                </div>
              </div>
              <button type="button" onclick="stopVoiceAfk('${escapeHtmlAi(s.account_id)}')" class="px-2 py-1 rounded text-[10.5px] font-medium bg-rose/15 text-rose hover:bg-rose/25 shrink-0">Ngắt</button>
            </div>
          `).join('');
        }
      }
    }

    function renderQuestView() {
      const completedCount = state.quest.items.filter(q => Number(q.pct) >= 100).length;
      document.getElementById('quest-progress-pct').textContent = `${state.quest.progress}%`;
      document.getElementById('quest-progress-bar').style.width = `${state.quest.progress}%`;
      document.getElementById('quest-progress-label').textContent = state.quest.running
        ? 'Đang gửi Heartbeat hoàn thành nhiệm vụ theo chu kỳ an toàn...'
        : state.quest.progress === 100
          ? `Đã hoàn tất ${completedCount}/${state.quest.items.length} nhiệm vụ khả dụng.`
          : `Đang theo dõi ${state.quest.items.length} nhiệm vụ khả dụng.`;

      document.getElementById('quest-cards-grid').innerHTML = state.quest.items.length ? state.quest.items
        .map(
          (q) => `
            <div class="surface-carbon rounded-lg p-4 space-y-3">
              <div class="flex items-start justify-between gap-2">
                <div class="text-[13px] font-semibold text-ink">${escapeHtmlAi(q.title)}</div>
                <span class="font-mono text-[10px] px-1.5 py-0.5 rounded shrink-0 ${q.pct === 100
              ? 'bg-teal/15 text-teal border border-teal/30'
              : 'bg-panel text-muted border border-hairline'
            }">${escapeHtmlAi(q.status)}</span>
              </div>
              <div class="text-[11.5px] text-muted">Phần thưởng: <span class="text-zinc-200">${escapeHtmlAi(q.reward)}</span></div>
              <div class="w-full h-1 rounded-full bg-obsidian overflow-hidden">
                <div class="h-full bg-teal transition-all duration-300" style="width:${q.pct}%"></div>
              </div>
            </div>
          `
        )
        .join('') : `<div class="surface-carbon rounded-lg p-6 text-center text-[12px] text-muted">${state.quest.loading ? 'Đang tải nhiệm vụ Discord...' : escapeHtmlAi(state.quest.errorMessage || 'Tài khoản Discord hiện không có nhiệm vụ khả dụng.')}</div>`;
    }

    function renderSniperView() {
      const on = state.sniper.masterOn;
      document.getElementById('sniper-master-text').textContent = on ? 'Dừng Sniper Radar' : 'Bật Sniper 24/7';
      document.getElementById('sniper-log-dot').className = on ? 'w-2 h-2 rounded-full bg-amber pulse-live' : 'w-2 h-2 rounded-full bg-zinc-600';
      document.getElementById('sniper-log-state').textContent = on ? 'LISTENING 0.05s' : 'STANDBY';
      document.getElementById('sniper-log-state').className = on ? 'text-amber' : 'text-muted';

      document.getElementById('sn-nitro-sw').classList.toggle('on', state.sniper.nitro);
      document.getElementById('sn-giveaway-sw').classList.toggle('on', state.sniper.giveaway);
      document.getElementById('sn-vanity-sw').classList.toggle('on', state.sniper.vanity);
    }

    function renderVaultView() {
      const list = document.getElementById('vault-accounts-list');
      if (!list) return;
      if (!state.accounts.length) {
        list.innerHTML = `
          <div class="p-8 rounded-md bg-obsidian border border-dashed border-hairline text-center space-y-3">
            <p class="text-[13px] text-muted">Chưa có tài khoản Discord Token nào được lưu.</p>
            <button onclick="openTokenDrawer()" class="btn-primary h-8 px-3.5 rounded-md text-[12px] font-semibold">Nạp Token Ngay</button>
          </div>
        `;
        return;
      }

      list.innerHTML = state.accounts
        .map(
          (a) => {
            const hasAvt = a.avatar && a.avatar.startsWith('http');
            const hasDecor = a.avatar_decoration && a.avatar_decoration.startsWith('http');
            return `
            <div class="p-3.5 rounded-md bg-panel border ${a.main ? 'border-teal/40' : 'border-hairline'} flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="relative w-10 h-10 shrink-0 flex items-center justify-center">
                  ${hasAvt ? `
                    <img src="${a.avatar}" alt="${a.name}" class="w-9 h-9 rounded-full object-cover border border-hairline" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\'w-9 h-9 rounded-md bg-obsidian border border-hairline flex items-center justify-center font-display font-bold text-[12.5px]\'>${a.initials}</div>';" />
                    ${hasDecor ? `<img src="${a.avatar_decoration}" alt="Decoration" class="absolute -inset-1 w-12 h-12 object-contain pointer-events-none select-none z-10" />` : ''}
                  ` : `
                    <div class="w-9 h-9 rounded-md bg-obsidian border border-hairline flex items-center justify-center font-display font-bold text-[12.5px]">${a.initials}</div>
                  `}
                </div>
                <div>
                  <div class="flex items-center gap-2 text-[13px] font-semibold text-ink">
                    <span>${a.name}</span>
                    ${a.main ? '<span class="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-teal/15 text-teal">CHÍNH</span>' : ''}
                    ${a.nitro ? '<span class="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-white/10 text-zinc-200">NITRO</span>' : ''}
                  </div>
                  <div class="font-mono text-[11px] text-muted mt-0.5">ID ${a.id.slice(0, 12)}... • ${a.ping}ms</div>
                </div>
              </div>
              <div class="flex items-center gap-1.5">
                ${!a.main
                ? `<button onclick="setMainAccount('${a.id}')" class="btn-secondary h-7 px-2.5 rounded text-[11.5px] font-medium">Đặt Làm Chính</button>`
                : ''
              }
                <button onclick="deleteAccount('${a.id}')" title="Xóa token" class="p-1.5 rounded text-muted hover:text-rose hover:bg-rose/10 transition-colors">
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
              </div>
            </div>
          `;
          }
        )
        .join('');
    }

    function renderDrawerAccounts() {
      const list = document.getElementById('drawer-accounts-list');
      document.getElementById('drawer-count-lbl').textContent = state.accounts.length;
      if (!list) return;
      if (!state.accounts.length) {
        list.innerHTML = `<div class="p-4 rounded-md bg-obsidian border border-dashed border-hairline text-center text-[12px] text-muted">Trống — Dán token ở trên để kết nối Discord chính chủ.</div>`;
        return;
      }
      list.innerHTML = state.accounts
        .map(
          (a) => {
            const hasAvt = a.avatar && a.avatar.startsWith('http');
            const hasDecor = a.avatar_decoration && a.avatar_decoration.startsWith('http');
            return `
            <div class="p-3 rounded-md bg-panel border ${a.main ? 'border-teal/40' : 'border-hairline'} flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="relative w-9 h-9 shrink-0 flex items-center justify-center">
                  ${hasAvt ? `
                    <img src="${a.avatar}" alt="${a.name}" class="w-8 h-8 rounded-full object-cover border border-hairline" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\'w-8 h-8 rounded bg-obsidian border border-hairline flex items-center justify-center font-display text-[11.5px] font-bold shrink-0\'>${a.initials}</div>';" />
                    ${hasDecor ? `<img src="${a.avatar_decoration}" alt="Decoration" class="absolute -inset-1 w-11 h-11 object-contain pointer-events-none select-none z-10" />` : ''}
                  ` : `
                    <div class="w-8 h-8 rounded bg-obsidian border border-hairline flex items-center justify-center font-display text-[11.5px] font-bold shrink-0">${a.initials}</div>
                  `}
                </div>
                <div class="min-w-0">
                  <div class="text-[12.5px] font-semibold text-ink truncate">${a.name}</div>
                  <div class="font-mono text-[10.5px] text-muted">${a.main ? 'Đang làm chính' : 'Tài khoản phụ'} • ${a.ping}ms</div>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${a.main
                ? `<span class="font-mono text-[10px] text-teal px-2 py-0.5 rounded bg-teal/10">ACTIVE</span>`
                : `<button onclick="setMainAccount('${a.id}')" class="btn-secondary h-7 px-2.5 rounded text-[11px]">Chọn</button>`
              }
              </div>
            </div>
          `;
          }
        )
        .join('');
    }

    function renderInbox() {
      const listEl = document.getElementById('inbox-list');
      const detailEl = document.getElementById('inbox-detail');
      if (!listEl || !detailEl) return;
      if (state.activeGuildId) {
        renderGuildChannelsList();
        return;
      }

      const qNeedle = (state.dmSearchQuery || '').trim().toLowerCase();
      const filtered = state.inbox.filter((m) => (state.inboxFilter === 'all' || m.type === state.inboxFilter) && (!qNeedle || (m.from || '').toLowerCase().includes(qNeedle)));
      if (!filtered.length) {
        listEl.innerHTML = `<div class="p-6 text-center text-[12px] text-muted">Không có cuộc trò chuyện nào khớp.</div>`;
        return;
      }

      const actIconHtml = (m) => {
        if (!m.activity) return '';
        if (m.activityType === 'listening') return `<span class="text-[#1DB954] mr-1">🎧</span>`;
        if (m.activityType === 'playing') return `<span class="text-emerald-400 mr-1">🎮</span>`;
        if (m.activityEmoji) return `<span class="mr-1">${escapeHtmlAi(m.activityEmoji)}</span>`;
        return `<span class="mr-1 opacity-80">🎵</span>`;
      };

      listEl.innerHTML = filtered
        .map((m) => {
          const active = String(m.id) === String(state.activeInboxId);
          const npVidHtml = (active && m.nameplateVideo)
            ? `<video src="${m.nameplateVideo}" autoplay loop muted playsinline class="np-vid absolute inset-0 w-full h-full object-cover pointer-events-none opacity-45"></video>`
            : '';
          const npImgHtml = m.nameplate
            ? `<img src="${m.nameplate}" loading="lazy" class="absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-200 ${active ? 'opacity-25' : 'opacity-0 group-hover:opacity-35'}" />`
            : '';
          const subLine = m.activity
            ? `<div class="text-[11px] text-zinc-300 truncate flex items-center">${actIconHtml(m)}<span class="truncate">${escapeHtmlAi(m.activity)}</span></div>`
            : (m.type === 'group' ? `<div class="text-[11px] text-muted truncate">${m.recipientsCount || 2} thành viên</div>` : '');
          return `
            <button onclick="selectInboxThread('${m.id}')"
              data-np-video="${escapeHtmlAi(m.nameplateVideo || '')}"
              data-np-active="${active ? '1' : '0'}"
              onmouseenter="mountNameplateVideo(this)"
              onmouseleave="unmountNameplateVideo(this)"
              class="group relative overflow-hidden w-full text-left px-2 h-[42px] rounded-[4px] transition-colors flex items-center gap-3 ${active ? 'bg-[#404249] text-white' : 'text-[#949BA4] hover:bg-[#35373C] hover:text-[#DBDEE1]'}">
              ${npVidHtml}${npImgHtml}
              <div class="relative shrink-0 w-9 h-9 z-10">
                ${m.avatar
              ? `<img src="${m.avatar}" class="w-9 h-9 rounded-full object-cover border border-hairline" loading="lazy" onerror="this.style.display='none'" />`
              : `<div class="w-9 h-9 rounded-full bg-obsidian border border-hairline flex items-center justify-center text-[10px] font-bold">${m.initials || 'DM'}</div>`
            }
                ${m.decoration ? `<img src="${m.decoration}" loading="lazy" class="absolute inset-0 w-full h-full object-contain pointer-events-none scale-[1.24]" />` : ''}
                ${m.type === 'dm' ? renderDiscordStatusBadge(m.status, m.mobile, '#2B2D31', 12) : ''}
              </div>
              <div class="min-w-0 flex-1 z-10">
                <div class="flex items-center justify-between gap-1.5">
                  <span class="text-[12.5px] font-semibold text-ink flex items-center gap-1.5 truncate">
                    <span class="truncate">${escapeHtmlAi(m.from)}</span>
                    ${m.system ? '<span class="px-1 py-0.2 rounded bg-[#5865F2] text-[8.5px] font-bold text-white shrink-0">✓ CHÍNH THỨC</span>' : (m.bot ? '<span class="px-1 py-0.2 rounded bg-[#5865F2] text-[8.5px] font-bold text-white shrink-0">APP</span>' : '')}
                    ${m.clanTag ? `<span class="px-1 py-0.2 rounded bg-white/10 text-[9px] font-mono text-zinc-200 inline-flex items-center gap-0.5 shrink-0">${m.clanBadgeUrl ? `<img src="${m.clanBadgeUrl}" class="w-2.5 h-2.5 object-contain" />` : ''}${escapeHtmlAi(m.clanTag)}</span>` : ''}
                    ${m.type === 'group' ? '<span class="font-mono text-[9px] px-1 rounded bg-white/10 text-zinc-300 shrink-0">NHÓM</span>' : ''}
                  </span>
                </div>
                ${subLine}
              </div>
            </button>
          `;
        })
        .join('');

      const active = state.inbox.find((m) => String(m.id) === String(state.activeInboxId)) || filtered[0];
      if (!active) {
        detailEl.innerHTML = `<div class="text-[12px] text-muted text-center py-10">Chọn một hội thoại để xem tin nhắn thật từ Discord.</div>`;
        return;
      }
      if ((!active.messages || !active.messages.length) && !(state.activeInboxMessages && state.activeInboxMessages.length)) {
        detailEl.innerHTML = `
          <div class="pb-2.5 border-b border-hairline flex items-center justify-between">
            <div class="text-[13px] font-semibold text-ink">${active.from}</div>
            <span class="font-mono text-[10px] uppercase text-muted">${active.type === 'group' ? 'GROUP DM' : 'DIRECT MESSAGE'}</span>
          </div>
          <div class="text-[12px] text-muted text-center py-8">Bấm vào hội thoại ở bên trái để tải toàn bộ tin nhắn thực tế từ Discord.</div>
        `;
        return;
      }
    }

    /* ---------- LIVE TIMERS & TOAST ---------- */
    function updateClock() {
      const ts = new Date().toTimeString().slice(0, 8);
      const el = document.getElementById('rail-clock');
      if (el) el.textContent = ts;
    }

    function updateGatewayPing() {
      const jitter = Math.floor(Math.random() * 5) - 2;
      state.ping = Math.max(14, Math.min(24, state.ping + jitter));
      const ovP = document.getElementById('ov-ping-val');
      const rP = document.getElementById('rail-ping');
      if (ovP) ovP.textContent = state.ping;
      if (rP) rP.textContent = `${state.ping}ms`;

      // Animate crisp 10-bar equalizer
      document.querySelectorAll('#ov-gateway-eq span').forEach((bar) => {
        bar.style.height = `${Math.floor(Math.random() * 22) + 8}px`;
      });
    }

    function updateRpcElapsedTimer() {
      if (!state.presence.active) return;
      const diff = Math.floor((Date.now() - state.rpcStartTs) / 1000);
      const mm = String(Math.floor(diff / 60)).padStart(2, '0');
      const ss = String(diff % 60).padStart(2, '0');
      const el = document.getElementById('sim-rpc-timer');
      if (el) el.textContent = `${mm}:${ss} elapsed`;
    }

    function showToast(msg) {
      const stack = document.getElementById('toast-stack');
      const el = document.createElement('div');
      el.className = 'toast-anim pointer-events-auto px-3.5 py-2.5 rounded-md bg-[#FAFAFA] text-[#09090B] text-[12px] font-medium shadow-2xl flex items-center gap-2 max-w-xs border border-white/20';
      el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-[#09090B] shrink-0"></span><span>${msg}</span>`;
      stack.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transition = 'opacity 180ms ease';
        setTimeout(() => el.remove(), 190);
      }, 2600);
    }

    /* ---------- GLOBAL ROUNDED LIQUID GLASS SELECT ENHANCER ---------- */
    (function initGlobalGlassSelects() {
      let openMenuEl = null;

      function closeGlassSelectMenu() {
        if (openMenuEl) {
          openMenuEl.remove();
          openMenuEl = null;
        }
      }

      function syncSelectWrapper(sel) {
        const wrap = sel._glassWrap;
        if (!wrap) return;
        wrap.classList.toggle('hidden', sel.classList.contains('hidden'));
        const trig = wrap.querySelector('.dipre-glass-select-trigger');
        if (!trig) return;
        trig.disabled = sel.disabled;
        const lbl = trig.querySelector('.dipre-gs-label');
        const selectedOpt = sel.options[sel.selectedIndex];
        if (lbl) lbl.textContent = selectedOpt ? selectedOpt.textContent : 'Chọn...';
      }

      function enhanceSelect(sel) {
        if (!sel || sel.dataset.glassSelectEnhanced === '1' || sel.multiple) return;
        sel.dataset.glassSelectEnhanced = '1';

        const wrap = document.createElement('div');
        wrap.className = 'dipre-glass-select-wrap';
        if (sel.classList.contains('hidden')) wrap.classList.add('hidden');

        const trig = document.createElement('button');
        trig.type = 'button';
        trig.className = 'dipre-glass-select-trigger';
        trig.innerHTML = `<span class="dipre-gs-label truncate"></span><svg class="w-3.5 h-3.5 opacity-70 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>`;

        sel.style.display = 'none';
        sel.parentNode.insertBefore(wrap, sel);
        wrap.appendChild(trig);
        wrap.appendChild(sel);
        sel._glassWrap = wrap;
        syncSelectWrapper(sel);

        const obs = new MutationObserver(() => syncSelectWrapper(sel));
        obs.observe(sel, { attributes: true, attributeFilter: ['class', 'disabled'], childList: true, subtree: true });
        sel.addEventListener('change', () => syncSelectWrapper(sel));

        trig.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (sel.disabled) return;
          if (openMenuEl && openMenuEl._forSelect === sel) {
            closeGlassSelectMenu();
            return;
          }
          closeGlassSelectMenu();

          const rect = trig.getBoundingClientRect();
          const menu = document.createElement('div');
          menu.className = 'dipre-glass-select-menu dc-scrollbar';
          menu._forSelect = sel;
          menu.style.minWidth = `${Math.max(rect.width, 180)}px`;
          menu.style.maxWidth = `${Math.min(window.innerWidth - 20, Math.max(rect.width, 320))}px`;
          menu.style.left = `${Math.min(window.innerWidth - Math.max(rect.width, 180) - 10, Math.max(10, rect.left))}px`;
          const spaceBelow = window.innerHeight - rect.bottom - 12;
          if (spaceBelow >= 160 || spaceBelow >= rect.top) {
            menu.style.top = `${rect.bottom + 6}px`;
          } else {
            menu.style.bottom = `${window.innerHeight - rect.top + 6}px`;
          }

          Array.from(sel.options).forEach((opt, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const isSel = idx === sel.selectedIndex;
            btn.className = `dipre-glass-select-option${isSel ? ' is-selected' : ''}`;
            btn.innerHTML = `<span class="truncate">${escapeHtmlAi(opt.textContent)}</span>${isSel ? '<span class="text-[11px]">✓</span>' : ''}`;
            if (opt.disabled) {
              btn.disabled = true;
              btn.style.opacity = '0.45';
            }
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              sel.selectedIndex = idx;
              sel.value = opt.value;
              syncSelectWrapper(sel);
              closeGlassSelectMenu();
              sel.dispatchEvent(new Event('change', { bubbles: true }));
            });
            menu.appendChild(btn);
          });

          document.body.appendChild(menu);
          openMenuEl = menu;
        });
      }

      function scanAndEnhance() {
        document.querySelectorAll('select').forEach(enhanceSelect);
      }

      document.addEventListener('click', closeGlassSelectMenu);
      window.addEventListener('resize', closeGlassSelectMenu);
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', scanAndEnhance);
      } else {
        scanAndEnhance();
      }
      const domObs = new MutationObserver((mutations) => {
        for (const m of mutations) {
          for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            if (n.tagName === 'SELECT') enhanceSelect(n);
            else if (n.querySelectorAll) n.querySelectorAll('select').forEach(enhanceSelect);
          }
        }
      });
      domObs.observe(document.documentElement, { childList: true, subtree: true });
    })();

