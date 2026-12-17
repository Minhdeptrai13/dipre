    /* ---------- VOICE & AUDIO + WEB AUDIO SOUNDBOARD ---------- */
    async function loadVoiceChannels() {
      const targetId = state.voice.targetAccountId || getMainAccount()?.id || 'main';
      const acc = state.accounts.find(a => a.id === targetId) || getMainAccount();
      const accParam = acc ? (acc.main ? 'main' : (acc.db_id || acc.id)) : 'main';
      showToast('Đang quét danh sách phòng Voice thật trên các Server...');
      try {
        const res = await fetch(`/api/voice/channels?account_id=${encodeURIComponent(accParam)}`);
        const data = await res.json();
        const wrap = document.getElementById('voice-picker-wrap');
        const sel = document.getElementById('voice-channel-picker');
        if (data && data.success && Array.isArray(data.guilds) && data.guilds.length) {
          let opts = '<option value="">-- Chọn Server & Phòng Voice muốn treo --</option>';
          data.guilds.forEach(g => {
            opts += `<optgroup label="🏰 ${g.guild_name}">`;
            g.channels.forEach(c => {
              opts += `<option value="${g.guild_id}|${c.id}|${c.name}|${g.guild_name}">🔊 ${c.name} (${c.id})</option>`;
            });
            opts += '</optgroup>';
          });
          sel.innerHTML = opts;
          wrap.classList.remove('hidden');
          showToast(`Đã tải danh sách phòng Voice từ ${data.guilds.length} Server!`);
        } else {
          showToast(data.message || 'Không tìm thấy phòng Voice nào');
        }
      } catch (err) {
        showToast('Lỗi quét danh sách phòng Voice');
      }
    }

    function onVoicePickerChange(val) {
      if (!val) return;
      const parts = val.split('|');
      if (parts.length >= 2) {
        document.getElementById('voice-guild-id').value = parts[0];
        document.getElementById('voice-channel-id').value = parts[1];
        if (parts[2]) state.voice.channelName = parts[2];
        if (parts[3]) state.voice.guildName = parts[3];
        showToast(`Đã chọn phòng #${parts[2] || parts[1]} (${parts[3] || parts[0]})`);
      }
    }

    function toggleVoiceFlag(flag) {
      state.voice[flag] = !state.voice[flag];
      document.getElementById('voice-mute-sw').classList.toggle('on', state.voice.selfMute);
      document.getElementById('voice-deaf-sw').classList.toggle('on', state.voice.selfDeaf);
    }

    async function startVoiceAfk() {
      const guildId = document.getElementById('voice-guild-id').value.trim();
      const channelId = document.getElementById('voice-channel-id').value.trim();
      if (!channelId) {
        showToast('Vui lòng nhập Channel ID, dán Link Voice hoặc bấm "Quét Phòng Voice Thật"!');
        return;
      }
      state.voice.guildId = guildId;
      state.voice.channelId = channelId;

      const selectedIds = (Array.isArray(state.voice.targetAccountIds) && state.voice.targetAccountIds.length)
        ? state.voice.targetAccountIds
        : [state.voice.targetAccountId || getMainAccount()?.id || 'main'];
      const mappedAccountIds = selectedIds.map(id => {
        const a = state.accounts.find(x => x.id === id);
        return a?.main ? 'main' : (a?.db_id || id);
      });

      showToast(`Đang kết nối Voice Gateway cho ${mappedAccountIds.length} tài khoản...`);
      try {
        const res = await fetch('/api/voice/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            guild_id: guildId,
            channel_id: channelId,
            account_id: mappedAccountIds[0],
            account_ids: mappedAccountIds,
            self_mute: state.voice.selfMute,
            self_deaf: state.voice.selfDeaf
          })
        });
        const data = await res.json();
        if (data && data.success) {
          state.voice.connected = true;
          state.voice.guildId = data.guild_id || guildId;
          state.voice.channelId = data.channel_id || channelId;
          state.voice.channelName = data.channel_name || '';
          state.voice.guildName = data.guild_name || '';
          if (Array.isArray(data.sessions)) state.voice.sessions = data.sessions;
          document.getElementById('voice-guild-id').value = state.voice.guildId;
          document.getElementById('voice-channel-id').value = state.voice.channelId;
          state.voice.seconds = 0;
          state.usage.voice++;
          if (state.voice.timer) clearInterval(state.voice.timer);
          state.voice.timer = setInterval(() => {
            state.voice.seconds++;
            updateVoiceUptimeDisplay();
          }, 1000);
          renderAll();
          updateDiscordLiteVoiceDock(data);
          showToast(data.message || `Đã kết nối Treo Voice 24/7!`);
        } else {
          state.voice.connected = Boolean(state.voice.sessions && state.voice.sessions.length);
          renderAll();
          showToast(data.message || 'Không thể kết nối phòng Voice. Kiểm tra lại ID!');
        }
      } catch (err) {
        console.error('Voice start err:', err);
        renderAll();
        showToast('Lỗi gửi lệnh kết nối Voice tới máy chủ');
      }
    }

    async function stopVoiceAfk(accountId = 'all') {
      const stopAll = !accountId || accountId === 'all';
      try {
        const res = await fetch('/api/voice/stop', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(stopAll ? { all: true } : { account_id: String(accountId) })
        });
        const data = await res.json();
        if (data && Array.isArray(data.sessions)) {
          state.voice.sessions = data.sessions;
          state.voice.connected = data.sessions.length > 0;
        } else if (stopAll) {
          state.voice.sessions = [];
          state.voice.connected = false;
        }
        if (!state.voice.connected) {
          if (state.voice.timer) clearInterval(state.voice.timer);
          state.voice.seconds = 0;
          updateVoiceUptimeDisplay();
        }
        renderAll();
        updateDiscordLiteVoiceDock(state.voice.connected ? (state.voice.sessions[0] ? { ...state.voice.sessions[0], is_running: true } : { is_running: true }) : { is_running: false });
        showToast(stopAll ? 'Đã ngắt kết nối toàn bộ Treo Voice' : 'Đã ngắt kết nối tài khoản khỏi phòng Voice');
      } catch (e) {
        showToast('Đã ngắt kết nối phòng Voice');
      }
    }

    function updateVoiceUptimeDisplay() {
      const s = state.voice.seconds;
      const hh = String(Math.floor(s / 3600)).padStart(2, '0');
      const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      const el = document.getElementById('voice-uptime');
      if (el) el.textContent = `${hh}:${mm}:${ss}`;
    }

    function initSoundboardVisualizer() {
      const wrap = document.getElementById('sb-visualizer');
      if (!wrap) return;
      wrap.innerHTML = Array.from({ length: 24 })
        .map(() => `<span class="flex-1 rounded-xs bg-hairline h-1.5 transition-all duration-150"></span>`)
        .join('');
    }

    function renderSoundboardPads() {
      const grid = document.getElementById('soundboard-grid');
      if (!grid) return;
      grid.innerHTML = SOUNDBOARD_PADS.map(
        (pad) => `
          <button
            id="pad-${pad.id}"
            onclick="triggerSoundPad('${pad.id}')"
            class="sound-pad aspect-square sm:aspect-[4/3] p-3 rounded-md bg-panel hover:bg-[#1C1C21] border border-hairline flex flex-col justify-between text-left"
          >
            <div class="flex items-center justify-between w-full">
              <span class="w-1.5 h-1.5 rounded-full bg-zinc-600"></span>
              <kbd class="font-mono text-[10px] text-muted">${pad.key}</kbd>
            </div>
            <div>
              <div class="text-[12.5px] font-medium text-ink leading-tight">${pad.name}</div>
              <div class="font-mono text-[10px] text-muted mt-0.5">${pad.freq}Hz</div>
            </div>
          </button>
        `
      ).join('');
    }

    function triggerSoundPad(padId) {
      const pad = SOUNDBOARD_PADS.find((p) => p.id === padId);
      if (!pad) return;

      // Visual pad flash
      const el = document.getElementById(`pad-${padId}`);
      if (el) {
        el.classList.add('firing');
        setTimeout(() => el.classList.remove('firing'), 220);
      }

      document.getElementById('sb-now-playing').textContent = `PLAYING: ${pad.name.toUpperCase()}`;

      // Animate visualizer bars
      const bars = document.querySelectorAll('#sb-visualizer span');
      bars.forEach((b) => {
        b.style.height = `${Math.floor(Math.random() * 22) + 6}px`;
        b.style.backgroundColor = '#1FCAAD';
      });
      setTimeout(() => {
        bars.forEach((b) => {
          b.style.height = '6px';
          b.style.backgroundColor = '#232329';
        });
        document.getElementById('sb-now-playing').textContent = 'READY';
      }, Math.max(260, pad.dur * 1000));

      // Synthesize crisp sound via Web Audio API (zero external broken files)
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const vol = (Number(document.getElementById('sb-volume').value) || 60) / 100 * 0.25;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = pad.type;
        osc.frequency.setValueAtTime(pad.freq, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, pad.slide), audioCtx.currentTime + pad.dur);
        gain.gain.setValueAtTime(vol, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + pad.dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + pad.dur);
      } catch (err) { }
    }

