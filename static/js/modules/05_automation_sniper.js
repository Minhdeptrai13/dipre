    /* ---------- AUTOMATION: AUTO QUEST + NITRO & VANITY SNIPER ---------- */
    function setAutomationTab(tab) {
      state.automationTab = tab;
      document.getElementById('atab-quest').classList.toggle('hidden', tab !== 'quest');
      document.getElementById('atab-sniper').classList.toggle('hidden', tab !== 'sniper');
      document.querySelectorAll('.atab-btn').forEach((btn) => {
        const active = btn.dataset.atab === tab;
        btn.className = active
          ? 'atab-btn px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold transition-all flex items-center gap-1.5 ws-tab-active-glass'
          : 'atab-btn px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-all flex items-center gap-1.5 text-muted hover:text-ink';
      });
      if (tab === 'quest') rescanQuests();
    }

    function appendQuestLog(msg, colorClass = 'text-zinc-300') {
      const term = document.getElementById('quest-terminal');
      if (!term) return;
      const ts = new Date().toTimeString().slice(0, 8);
      const row = document.createElement('div');
      row.className = colorClass;
      row.textContent = `[${ts}] ${msg}`;
      term.appendChild(row);
      term.scrollTop = term.scrollHeight;
    }

    async function startAutoQuest() {
      if (state.quest.running) return;
      const targetId = state.quest.targetAccountId || getMainAccount()?.id || 'main';
      const acc = state.accounts.find(a => a.id === targetId) || getMainAccount();
      if (!accountHasDiscordToken(acc)) {
        showToast('Hãy liên kết tài khoản Discord trước khi chạy Quest.');
        return;
      }
      state.quest.running = true;
      state.quest.progress = 0;
      state.usage.quest++;
      document.getElementById('quest-term-state').textContent = 'RUNNING';
      document.getElementById('quest-term-state').className = 'text-teal';

      appendQuestLog(`[START] Khởi động Auto Quest Engine cho tài khoản: ${acc ? acc.name : 'Chính'}...`, 'text-teal');
      renderAll();

      try {
        const res = await fetch('/api/quests/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            account_id: acc?.main ? 'main' : (acc?.db_id || targetId),
            auto: true
          })
        });
        const data = await res.json();
        if (data && data.success) {
          appendQuestLog(`[GATEWAY] ${data.message || 'Tiến trình Auto Quest đang chạy ngầm an toàn.'}`, 'text-teal');
          showToast(data.message || 'Đã kích hoạt Auto Quest thành công');
        } else {
          appendQuestLog(`[WARN] ${data.message || 'Không thể chạy Auto Quest'}`, 'text-rose');
          showToast(data.message || 'Lỗi chạy Auto Quest');
        }
      } catch (e) {
        appendQuestLog('[WARN] Lỗi kết nối API Quest tới backend', 'text-rose');
      }

      // Poll quest status & logs real-time
      if (state.quest.pollTimer) clearInterval(state.quest.pollTimer);
      state.quest.pollTimer = setInterval(async () => {
        if (!state.quest.running) {
          clearInterval(state.quest.pollTimer);
          return;
        }
        try {
          const lRes = await fetch('/api/quests/logs');
          const lData = await lRes.json();
          if (lData && lData.success && Array.isArray(lData.logs) && lData.logs.length) {
            const lastLogs = lData.logs.slice(-3);
            lastLogs.forEach(entry => {
              const msg = typeof entry === 'string' ? entry : (entry.message || JSON.stringify(entry));
              appendQuestLog(msg, 'text-zinc-300');
            });
          }
          const sRes = await fetch('/api/quests/status');
          const sData = await sRes.json();
          if (sData && sData.success && sData.status) {
            const p = sData.status.progress || sData.status.percent || 0;
            state.quest.progress = Math.min(100, Math.max(state.quest.progress, p));
            renderQuestView();
          }
        } catch (err) { }
      }, 3000);
    }

    async function stopAutoQuest(finished = false) {
      if (state.quest.pollTimer) clearInterval(state.quest.pollTimer);
      if (state.quest.timer) clearInterval(state.quest.timer);
      state.quest.running = false;
      document.getElementById('quest-term-state').textContent = finished ? 'COMPLETED' : 'STOPPED';
      document.getElementById('quest-term-state').className = finished ? 'text-teal' : 'text-rose';
      if (!finished) appendQuestLog('[STOP] Đã gửi lệnh dừng tiến trình Auto Quest.', 'text-rose');
      renderAll();
      try {
        await fetch('/api/quests/stop', { method: 'POST' });
      } catch (e) { }
    }

    async function enrollAllQuests() {
      const targetId = state.quest.targetAccountId || getMainAccount()?.id || 'main';
      const acc = state.accounts.find(a => a.id === targetId) || getMainAccount();
      if (!accountHasDiscordToken(acc)) {
        showToast('Hãy liên kết tài khoản Discord trước khi nhận Quest.');
        return;
      }
      showToast(`Đang quét & nhận tất cả Quest cho ${acc ? acc.name : 'tài khoản'}...`);
      try {
        const res = await fetch('/api/quests/enroll_all', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ account_id: acc?.main ? 'main' : (acc?.db_id || targetId) })
        });
        const data = await res.json();
        if (data && data.success) {
          showToast(data.message || `Đã nhận thành công ${data.count || 0} nhiệm vụ mới!`);
          appendQuestLog(`[ENROLL] ${data.message || 'Đã nhận tất cả nhiệm vụ mới.'}`, 'text-teal');
          await rescanQuests();
        } else {
          showToast(data.message || 'Không có nhiệm vụ mới để nhận');
        }
      } catch (e) {
        showToast('Lỗi gửi lệnh nhận Quest');
      }
    }

    async function rescanQuests() {
      state.quest.progress = 0;
      state.quest.loading = true;
      state.quest.errorMessage = '';
      renderQuestView();
      const targetId = state.quest.targetAccountId || getMainAccount()?.id || 'main';
      const acc = state.accounts.find(a => a.id === targetId) || getMainAccount();
      if (!accountHasDiscordToken(acc)) {
        state.quest.items = [];
        state.quest.loading = false;
        state.quest.errorMessage = 'Hãy liên kết tài khoản Discord để tải nhiệm vụ.';
        appendQuestLog('[INFO] Hãy liên kết tài khoản Discord để tải nhiệm vụ.', 'text-amber');
        renderQuestView();
        return;
      }
      let scanSucceeded = false;
      appendQuestLog('[SCAN] Đang nạp danh sách Discord Quests chính thức từ Discord API...');
      try {
        const accountId = acc?.main ? 'main' : (acc?.db_id || targetId);
        const res = await fetch(`/api/quests?account_id=${encodeURIComponent(accountId)}`);
        if (handleApiUnauthorized(res)) {
          state.quest.loading = false;
          return;
        }
        const data = await res.json();
        if (data && data.success && Array.isArray(data.quests)) {
          scanSucceeded = true;
          state.quest.items = data.quests.map((q, idx) => ({
            id: q.id || idx + 1,
            title: q.title || q.name || 'Discord Quest',
            reward: q.reward || 'Avatar Deco / Badges',
            status: q.completed ? 'Đã hoàn thành' : (q.enrolled ? 'Đang cày' : 'Chưa nhận'),
            pct: q.progress_pct || (q.completed ? 100 : 0)
          }));
          appendQuestLog(`[SCAN] Tìm thấy ${data.quests.length} nhiệm vụ Discord trực tiếp từ tài khoản!`, data.quests.length ? 'text-teal' : 'text-zinc-300');
        } else {
          state.quest.items = [];
          state.quest.errorMessage = data?.message || 'Không thể tải nhiệm vụ Discord.';
          appendQuestLog(`[WARN] ${data?.message || 'Không thể tải nhiệm vụ Discord.'}`, 'text-rose');
          showToast(data?.message || 'Không thể tải nhiệm vụ Discord.');
        }
      } catch (e) {
        state.quest.items = [];
        state.quest.errorMessage = 'Lỗi kết nối khi tải nhiệm vụ Discord.';
        appendQuestLog('[WARN] Lỗi kết nối khi tải nhiệm vụ Discord.', 'text-rose');
        showToast('Lỗi kết nối khi tải nhiệm vụ Discord.');
      }
      state.quest.loading = false;
      renderQuestView();
      if (scanSucceeded && state.quest.items.length) showToast('Đã quét lại danh sách Discord Quest');
      else if (scanSucceeded) showToast('Tài khoản Discord hiện không có nhiệm vụ khả dụng.');
    }

    function clearQuestLog() {
      document.getElementById('quest-terminal').innerHTML = '';
      appendQuestLog('[READY] Terminal đã được làm sạch.');
    }

    function appendSniperLog(msg, colorClass = 'text-zinc-300') {
      const box = document.getElementById('sniper-log');
      if (!box) return;
      const ts = new Date().toTimeString().slice(0, 8);
      const row = document.createElement('div');
      row.className = colorClass;
      row.textContent = `[${ts}] ${msg}`;
      box.appendChild(row);
      box.scrollTop = box.scrollHeight;
    }

    function renderSniperLogsFromBackend(logsArr) {
      const box = document.getElementById('sniper-log');
      if (!box || !Array.isArray(logsArr) || !logsArr.length) return;
      box.innerHTML = logsArr.map(entry => {
        const lvl = (entry.level || 'info').toLowerCase();
        const cls = lvl === 'success' ? 'text-teal' : (lvl === 'warn' || lvl === 'warning' ? 'text-amber' : (lvl === 'error' ? 'text-rose' : 'text-zinc-300'));
        return `<div class="${cls}">[${entry.time || ''}] ${entry.message || ''}</div>`;
      }).join('');
      box.scrollTop = box.scrollHeight;
    }

    async function syncSniperStatus() {
      try {
        if (!_apiSessionReady || _apiSessionRedirecting || !location.protocol.startsWith('http')) return;
        const res = await fetch('/api/sniper/status');
        if (handleApiUnauthorized(res)) return;
        const data = await res.json();
        if (!data || !data.success || !data.status) return;
        const st = data.status;
        state.sniper.masterOn = Boolean(st.is_running);
        state.sniper.nitro = Boolean(st.nitro);
        state.sniper.giveaway = Boolean(st.giveaway);
        state.sniper.vanity = Boolean(st.vanity);

        if (Array.isArray(st.logs) && st.logs.length) {
          renderSniperLogsFromBackend(st.logs);
        }

        const ab = st.anti_ban || {};
        const sw = document.getElementById('antiban-shield-sw');
        const badge = document.getElementById('antiban-status-badge');
        const txt = document.getElementById('antiban-stats-text');
        if (sw) sw.classList.toggle('on', Boolean(ab.enabled));
        if (badge) {
          if (!ab.enabled) {
            badge.className = 'font-mono text-[10px] px-1.5 py-0.5 rounded bg-rose/15 text-rose border border-rose/30';
            badge.textContent = 'SHIELD OFF (RỦI RO)';
          } else if (ab.is_cooling_down) {
            badge.className = 'font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber/15 text-amber border border-amber/30';
            badge.textContent = `COOLDOWN ${ab.cooldown_remaining}s (429 GUARD)`;
          } else {
            badge.className = 'font-mono text-[10px] px-1.5 py-0.5 rounded bg-teal/15 text-teal border border-teal/30';
            badge.textContent = `ACTIVE • ${ab.requests_1m || 0}/${ab.max_writes_per_min || 16} RPM`;
          }
        }
        if (txt && ab.flagged_reason) {
          txt.textContent = ab.flagged_reason;
        } else if (txt) {
          txt.textContent = `Đã chặn spam: ${ab.blocked_count || 0} • Quà thấy: ${st.gifts_seen || 0} (Claim: ${st.gifts_claimed || 0}) • GA: ${st.giveaways_joined || 0} • Vanity check: ${st.vanity_checks || 0}`;
        }
        renderSniperView();
      } catch (e) { }
    }

    async function toggleAntiBanGuard() {
      try {
        const res = await fetch('/api/security/antiban', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        const data = await res.json();
        if (data && data.success && data.anti_ban) {
          showToast(data.anti_ban.enabled ? '🛡️ Đã BẬT Anti-Ban Rate-Limit Shield!' : '⚠️ Đã TẮT Anti-Ban Shield (cẩn thận bị 429!)');
          await syncSniperStatus();
        }
      } catch (err) {
        showToast('Lỗi bật/tắt Anti-Ban Shield');
      }
    }

    async function toggleMasterSniper() {
      const targetId = state.quest.targetAccountId || getMainAccount()?.id || 'main';
      const acc = state.accounts.find(a => a.id === targetId) || getMainAccount();
      const accId = acc?.main ? 'main' : (acc?.db_id || targetId);

      if (state.sniper.radarTimer) clearInterval(state.sniper.radarTimer);

      if (!state.sniper.masterOn) {
        const nitroDelay = Number(document.getElementById('sn-nitro-delay')?.value || 150);
        const gaDelay = Number(document.getElementById('sn-giveaway-delay')?.value || 4);
        const vanityCodes = document.getElementById('sn-vanity-code')?.value || '';
        const webhookUrl = document.getElementById('sn-webhook-url')?.value || '';

        showToast(`Đang kết nối Sniper Gateway thật cho ${acc ? acc.name : 'tài khoản'}...`);
        try {
          const res = await fetch('/api/sniper/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              account_id: accId,
              nitro: state.sniper.nitro,
              giveaway: state.sniper.giveaway,
              vanity: state.sniper.vanity,
              nitro_delay_ms: nitroDelay,
              giveaway_delay_sec: gaDelay,
              vanity_codes: vanityCodes,
              webhook_url: webhookUrl
            })
          });
          const data = await res.json();
          if (data && data.success) {
            state.sniper.masterOn = true;
            state.usage.sniper++;
            state.sniper.radarTimer = setInterval(syncSniperStatus, 3500);
            showToast(data.message || 'Sniper Radar THẬT đã hoạt động!');
            await syncSniperStatus();
          } else {
            state.sniper.masterOn = false;
            showToast(data.message || 'Không thể bật Sniper Gateway');
          }
        } catch (err) {
          showToast('Lỗi kết nối API Sniper tới máy chủ');
        }
      } else {
        try {
          await fetch('/api/sniper/stop', { method: 'POST' });
          state.sniper.masterOn = false;
          showToast('Đã dừng Nitro & Vanity Sniper');
          await syncSniperStatus();
        } catch (e) {
          state.sniper.masterOn = false;
        }
      }
      renderAll();
    }

    async function toggleSniperModule(key, forceOn = false) {
      state.sniper[key] = forceOn ? true : !state.sniper[key];
      const names = { nitro: 'Auto Nitro Code Sniping', giveaway: 'Auto Giveaway Clicker', vanity: 'Vanity URL Monitor' };
      const payload = {
        nitro: state.sniper.nitro,
        giveaway: state.sniper.giveaway,
        vanity: state.sniper.vanity,
        nitro_delay_ms: Number(document.getElementById('sn-nitro-delay')?.value || 150),
        giveaway_delay_sec: Number(document.getElementById('sn-giveaway-delay')?.value || 4),
        vanity_codes: document.getElementById('sn-vanity-code')?.value || ''
      };
      try {
        await fetch('/api/sniper/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        await syncSniperStatus();
      } catch (e) { }
      appendSniperLog(`[CONFIG] ${names[key]} → ${state.sniper[key] ? 'BẬT' : 'TẮT'}`, state.sniper[key] ? 'text-teal' : 'text-muted');
      renderSniperView();
      showToast(`${names[key]}: ${state.sniper[key] ? 'Đã bật' : 'Đã tắt'}`);
    }

    async function saveAndTestWebhook() {
      const url = document.getElementById('sn-webhook-url').value.trim();
      if (!url) {
        showToast('Vui lòng nhập Discord Webhook URL');
        return;
      }
      appendSniperLog(`[WEBHOOK] Đang gửi tin nhắn thử nghiệm qua máy chủ...`, 'text-teal');
      try {
        const res = await fetch('/api/sniper/webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ webhook_url: url })
        });
        const data = await res.json();
        await syncSniperStatus();
        showToast(data.message || (data.success ? 'Đã gửi Webhook thành công!' : 'Webhook lỗi'));
      } catch (err) {
        showToast('Lỗi kiểm tra Webhook');
      }
    }

    async function clearSniperLog() {
      try {
        await fetch('/api/sniper/logs', { method: 'DELETE' });
      } catch (e) { }
      document.getElementById('sniper-log').innerHTML = '';
      appendSniperLog('[READY] Nhật ký Radar đã được làm sạch.');
    }

