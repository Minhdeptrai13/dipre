    /* ---------- USERBOT CORE LOGIC (FULL BACKEND SYNC & REALTIME TELEMETRY) ---------- */
    async function syncUserbotStatus() {
      try {
        if (!_apiSessionReady || _apiSessionRedirecting || !location.protocol.startsWith('http')) return;
        const res = await fetch('/api/userbot/status');
        if (handleApiUnauthorized(res)) return;
        const data = await res.json();
        if (data && data.success && Array.isArray(data.accounts)) {
          // Merge live status from backend into state.accounts
          data.accounts.forEach(backendAcc => {
            const match = state.accounts.find(a =>
              (backendAcc.account_type === 'main' && a.main) ||
              (backendAcc.account_id && a.db_id == backendAcc.account_id) ||
              (backendAcc.discord_id && a.discord_id == backendAcc.discord_id)
            );
            if (match) {
              match.botOn = Boolean(backendAcc.is_running || backendAcc.bot_enabled == 1);
              if (backendAcc.bot_prefix !== undefined && backendAcc.bot_prefix !== null) {
                match.prefix = backendAcc.bot_prefix;
              }
              if (backendAcc.details && backendAcc.details.guilds_count) {
                match.servers = backendAcc.details.guilds_count;
              }
            }
          });

          const activeCount = data.accounts.filter(a => a.is_running || a.bot_enabled == 1).length;
          const tag = document.getElementById('ub-active-tag');
          if (tag) tag.textContent = `${activeCount} BOT${activeCount !== 1 ? 'S' : ''} ACTIVE`;

          renderUserbotView();
          renderOverview();
        }
      } catch (err) {
        console.warn('Error fetching live userbot status:', err);
      }
    }

    async function toggleMasterBot() {
      const main = getMainAccount();
      if (!main) {
        showToast('Cần ít nhất 1 Token trong Vault để chạy UserBot');
        openTokenDrawer();
        return;
      }
      showToast('Đang gửi lệnh thay đổi trạng thái Bot Chính...');
      try {
        const res = await fetch('/api/userbot/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ account_id: 'main', prefix: main.prefix !== undefined ? main.prefix : '' })
        });
        const data = await res.json();
        if (data && data.success) {
          main.botOn = Boolean(data.is_running);
          showToast(`Bot Chính (${main.name}): ${main.botOn ? 'ĐÃ KÍCH HOẠT (Online)' : 'ĐÃ DỪNG (Offline)'}`);
          await syncUserbotStatus();
          await refreshUserbotLogs();
        } else {
          showToast(data.message || 'Lỗi điều khiển Bot');
        }
      } catch (err) {
        console.error('Error toggling master bot:', err);
        showToast('Lỗi kết nối tới máy chủ UserBot');
      }
    }

    async function toggleAccountBot(accId) {
      const acc = state.accounts.find((a) => a.id === accId);
      if (!acc) return;
      const targetId = acc.main ? 'main' : (acc.db_id || accId);
      showToast(`Đang gửi lệnh bật/tắt Bot: ${acc.name}...`);
      try {
        const res = await fetch('/api/userbot/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ account_id: targetId, prefix: acc.prefix !== undefined ? acc.prefix : '' })
        });
        const data = await res.json();
        if (data && data.success) {
          acc.botOn = Boolean(data.is_running);
          showToast(`Bot [${acc.name}]: ${acc.botOn ? 'ĐÃ BẬT (Online)' : 'ĐÃ TẮT (Offline)'}`);
          await syncUserbotStatus();
          await refreshUserbotLogs();
        } else {
          showToast(data.message || 'Lỗi bật/tắt bot tài khoản');
        }
      } catch (err) {
        console.error('Error toggling account bot:', err);
        showToast('Lỗi khi gửi lệnh bật/tắt');
      }
    }

    async function toggleAllUserbots(turnOn) {
      if (!state.accounts.length) {
        showToast('Chưa có tài khoản nào trong Vault.');
        return;
      }
      const targets = state.accounts.filter(a => Boolean(a.botOn) !== Boolean(turnOn));
      if (!targets.length) {
        showToast(turnOn ? 'Tất cả tài khoản đã bật sẵn.' : 'Tất cả tài khoản đã tắt sẵn.');
        return;
      }
      showToast(`Đang ${turnOn ? 'bật' : 'tắt'} ${targets.length} UserBot...`);
      for (const acc of targets) {
        const targetId = acc.main ? 'main' : (acc.db_id || acc.id);
        try {
          const res = await fetch('/api/userbot/toggle', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ account_id: targetId, prefix: acc.prefix !== undefined ? acc.prefix : '' })
          });
          const data = await res.json();
          if (data && data.success) acc.botOn = Boolean(data.is_running);
        } catch (e) { }
      }
      await syncUserbotStatus();
      await refreshUserbotLogs();
      showToast(`Đã ${turnOn ? 'bật' : 'tắt'} xong UserBot cho ${targets.length} tài khoản!`);
    }

    function applyRpcQuickPreset(preset) {
      const presets = {
        coding: { name: 'Visual Studio Code', type: 'Playing', details: 'Editing DIPRE Studio v12', state: 'Python + Flask • Workspace', art: 'vscode' },
        valorant: { name: 'VALORANT', type: 'Competing in', details: 'Competitive • Ascendant III', state: 'In Party (3 of 5)', art: 'dipre' },
        spotify: { name: 'Spotify Chill Mix', type: 'Listening to', details: 'Lo-fi Beats for Late Night', state: 'Streaming lossless audio', art: 'dipre' },
        afk: { name: 'AFK Stealth Mode', type: 'Watching', details: 'Idle • Do Not Disturb', state: 'Away from keyboard', art: 'terminal' },
      };
      const p = presets[preset];
      if (!p) return;
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      setVal('rpc-name', p.name);
      setVal('rpc-type', p.type);
      setVal('rpc-details', p.details);
      setVal('rpc-state', p.state);
      setVal('rpc-art', p.art);
      if (typeof renderPresencePreview === 'function') renderPresencePreview();
      showToast(`Đã nạp nhanh Preset: ${p.name}`);
    }

    async function updateGlobalPrefix(val) {
      const selId = document.getElementById('ub-account-select')?.value;
      const acc = state.accounts.find((a) => a.id === selId) || getMainAccount();
      if (!acc) return;
      const raw = (val || '').trim();
      const isNone = ['none', 'no', 'off', 'null', 'empty', '', '0'].includes(raw.toLowerCase());
      const newPrefix = isNone ? '' : raw;
      acc.prefix = newPrefix;
      renderCogsGrid();
      renderOverview();
      const targetId = acc.main ? 'main' : (acc.db_id || acc.id);
      try {
        const res = await fetch('/api/userbot/set_prefix', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ account_id: targetId, prefix: newPrefix })
        });
        const data = await res.json();
        if (data && data.success) {
          showToast(isNone ? 'Đã chuyển sang chế độ KHÔNG DÙNG TIỀN TỐ (None)' : `Đã đổi prefix thành "${newPrefix}"`);
        }
      } catch (e) {
        console.warn('Set prefix error:', e);
      }
    }

    async function updateAccountPrefix(accId, val) {
      const acc = state.accounts.find((a) => a.id === accId);
      if (!acc) return;
      const raw = (val || '').trim();
      const isNone = ['none', 'no', 'off', 'null', 'empty', '', '0'].includes(raw.toLowerCase());
      const newPrefix = isNone ? '' : raw;
      acc.prefix = newPrefix;
      renderCogsGrid();
      renderOverview();
      const targetId = acc.main ? 'main' : (acc.db_id || accId);
      try {
        const res = await fetch('/api/userbot/set_prefix', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ account_id: targetId, prefix: newPrefix })
        });
        const data = await res.json();
        showToast(isNone ? `Đã tắt tiền tố (None) cho ${acc.name}` : `Đã lưu tiền tố "${newPrefix}" cho ${acc.name}`);
      } catch (e) {
        console.warn('Set prefix error:', e);
      }
    }

    function selectUserbotAccount(accId) {
      const acc = state.accounts.find((a) => a.id === accId);
      if (acc) {
        const inp = document.getElementById('ub-prefix-input');
        if (inp) {
          const isNone = !acc.prefix || ['none', 'no', 'off', 'null', 'empty'].includes(String(acc.prefix).toLowerCase());
          inp.value = isNone ? 'none' : acc.prefix;
        }
      }
    }

    function toggleCog(idx) {
      if (state.cogs[idx]) {
        state.cogs[idx].on = !state.cogs[idx].on;
        renderUserbotView();
        showToast(`Đã ${state.cogs[idx].on ? 'bật' : 'tắt'} module ${state.cogs[idx].name}`);
      }
    }

    function setCogCategory(cat) {
      state.cogCategory = cat;
      renderUserbotView();
    }

    async function refreshUserbotLogs() {
      try {
        if (!_apiSessionReady || _apiSessionRedirecting) return;
        const res = await fetch('/api/userbot/logs');
        if (handleApiUnauthorized(res)) return;
        const data = await res.json();
        const screen = document.getElementById('ub-terminal-screen');
        if (screen && data && data.success && Array.isArray(data.logs)) {
          if (data.logs.length === 0) {
            screen.innerHTML = `
              <div class="text-muted flex items-center gap-2">
                <span class="text-teal font-semibold">● [IDLE]</span>
                <span>Chưa có log mới. Kích hoạt UserBot để xem luồng Gateway & Dispatcher events.</span>
              </div>
            `;
          } else {
            screen.innerHTML = data.logs.slice(-50).map(l => {
              const timeStr = l.time || new Date().toTimeString().slice(0, 8);
              let badgeColor = 'text-teal';
              if (l.level === 'error') badgeColor = 'text-rose font-bold';
              else if (l.level === 'warning') badgeColor = 'text-amber';
              return `
                <div class="flex items-start gap-2 py-0.5 border-b border-white/[0.03]">
                  <span class="text-zinc-500 shrink-0 font-mono text-[11px]">${timeStr}</span>
                  <span class="${badgeColor} shrink-0 text-[11px] font-semibold">[${(l.level || 'INFO').toUpperCase()}]</span>
                  <span class="text-zinc-200 break-all">${l.message || ''}</span>
                </div>
              `;
            }).join('');
            screen.scrollTop = screen.scrollHeight;
          }
        }
      } catch (err) {
        console.warn('Error refreshing logs:', err);
      }
    }

    function clearUserbotTerminal() {
      const screen = document.getElementById('ub-terminal-screen');
      if (screen) {
        screen.innerHTML = `
          <div class="text-muted flex items-center gap-2">
            <span class="text-teal font-semibold">● [CLEARED]</span>
            <span>Màn hình console đã được làm sạch.</span>
          </div>
        `;
      }
    }

