    /* ---------- PRESENCE STUDIO LOGIC ---------- */
    const PRESENCE_MODE_LABELS = {
      custom: 'Custom RPC',
      youtube: 'YouTube RPC',
      soundcloud: 'SoundCloud',
      spotify: 'Spotify',
      status: 'Custom Status',
      karaoke: 'Lyric Karaoke'
    };
    function togglePresenceModeMenu(e) {
      if (e) e.stopPropagation();
      const menu = document.getElementById('presence-mode-menu');
      if (menu) menu.classList.toggle('hidden');
    }
    function setPresenceTab(tab) {
      state.presenceTab = tab;
      ['custom', 'youtube', 'soundcloud', 'spotify', 'status', 'karaoke'].forEach((t) => {
        document.getElementById(`ptab-${t}`).classList.toggle('hidden', t !== tab);
      });
      const lbl = document.getElementById('presence-mode-label');
      if (lbl) lbl.textContent = PRESENCE_MODE_LABELS[tab] || tab;
      document.querySelectorAll('.ptab-btn').forEach((btn) => {
        const active = btn.dataset.ptab === tab;
        btn.className = active
          ? 'ptab-btn w-full px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors bg-white/15 text-ink'
          : 'ptab-btn w-full px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors text-muted hover:text-ink hover:bg-white/10';
        const chk = btn.querySelector('.ptab-check');
        if (chk) chk.classList.toggle('hidden', !active);
      });
      const menu = document.getElementById('presence-mode-menu');
      if (menu) menu.classList.add('hidden');
      if (tab === 'karaoke') renderKaraokeLines();
    }

    async function uploadRpcImage(slot, inputEl) {
      const file = inputEl?.files?.[0];
      if (!file) return;
      showToast('Đang tải ảnh lên máy chủ...');
      const fd = new FormData();
      fd.append('image', file);
      try {
        const res = await fetch('/api/upload', { method: 'POST', body: fd });
        const data = await res.json();
        if (data && data.success && data.url) {
          const fullUrl = location.origin + data.url;
          const targetInp = document.getElementById(slot === 'small' ? 'rpc-small-img' : 'rpc-large-img');
          if (targetInp) targetInp.value = fullUrl;
          updateLiveRpcImgPreview();
          showToast('Đã tải ảnh RPC thành công! Bấm Áp Dụng Presence để đẩy lên Discord.');
        } else {
          showToast(data.message || 'Lỗi tải ảnh lên');
        }
      } catch (e) {
        showToast('Lỗi kết nối khi upload ảnh');
      }
      inputEl.value = '';
    }

    function updateLiveRpcImgPreview() {
      const imgUrl = (document.getElementById('rpc-large-img')?.value || '').trim();
      state.presence.thumbUrl = imgUrl;
      const stEl = document.getElementById('rpc-large-img-status');
      const mini = document.getElementById('rpc-large-img-mini');
      if (stEl) {
        if (!imgUrl) {
          stEl.textContent = 'Mặc định';
          stEl.className = 'font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-muted border border-white/10';
        } else if (/^(https:\/\/|\/static\/)/i.test(imgUrl)) {
          stEl.textContent = 'HTTPS OK';
          stEl.className = 'font-mono text-[10px] px-1.5 py-0.5 rounded bg-teal/15 text-teal border border-teal/35';
        } else {
          stEl.textContent = 'Link chưa hợp lệ';
          stEl.className = 'font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber/15 text-amber border border-amber/35';
        }
      }
      if (mini) {
        if (/^(https?:\/\/|\/static\/)/i.test(imgUrl)) {
          mini.src = imgUrl;
          mini.classList.remove('hidden');
        } else {
          mini.classList.add('hidden');
        }
      }
      renderSimulator();
    }

    let _rpcRotateTimer = null;
    let _rpcRotateIdx = 0;
    function toggleRpcRotation() {
      const btn = document.getElementById('rpc-rotation-btn');
      if (_rpcRotateTimer) {
        clearInterval(_rpcRotateTimer);
        _rpcRotateTimer = null;
        if (btn) {
          btn.textContent = 'Bật Xoay Vòng';
          btn.className = 'px-2.5 h-7 rounded text-[11px] font-semibold bg-teal/15 text-teal border border-teal/35 hover:bg-teal/25 transition-colors';
        }
        showToast('Đã tắt RPC Auto-Rotation');
        return;
      }
      const raw = (document.getElementById('rpc-rotation-lines')?.value || '').trim();
      const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (!lines.length) {
        showToast('Nhập ít nhất 1 dòng Details | State để xoay vòng');
        return;
      }
      const sec = Math.max(5, Number(document.getElementById('rpc-rotation-interval')?.value || 15));
      const stepRotate = () => {
        const curRaw = (document.getElementById('rpc-rotation-lines')?.value || '').trim();
        const curLines = curRaw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        if (!curLines.length) return;
        const line = curLines[_rpcRotateIdx % curLines.length];
        _rpcRotateIdx++;
        const parts = line.split('|');
        const detInp = document.getElementById('rpc-details');
        const stInp = document.getElementById('rpc-state');
        if (detInp) detInp.value = (parts[0] || '').trim();
        if (stInp && parts.length > 1) stInp.value = (parts[1] || '').trim();
        state.presence.details = detInp ? detInp.value : state.presence.details;
        state.presence.state = stInp ? stInp.value : state.presence.state;
        renderSimulator();
        if (typeof applyCustomRpc === 'function' && getMainAccount()) applyCustomRpc();
      };
      stepRotate();
      _rpcRotateTimer = setInterval(stepRotate, sec * 1000);
      if (btn) {
        btn.textContent = `Đang Xoay (${sec}s)`;
        btn.className = 'px-2.5 h-7 rounded text-[11px] font-semibold bg-rose/20 text-rose border border-rose/40 transition-colors';
      }
      showToast(`Đã bật RPC Auto-Rotation mỗi ${sec}s!`);
    }

    async function loadPortalApps() {
      showToast('Đang quét danh sách Application trên Discord Developer Portal...');
      try {
        const res = await fetch('/api/portal_app_info');
        const data = await res.json();
        if (data && data.success && Array.isArray(data.apps) && data.apps.length > 0) {
          const app = data.apps[0];
          const appInp = document.getElementById('rpc-app-id');
          if (appInp) appInp.value = app.id;
          const imgInp = document.getElementById('rpc-large-img');
          if (imgInp && !imgInp.value.trim() && app.display_avatar) {
            imgInp.value = app.display_avatar;
            updateLiveRpcImgPreview();
          }
          showToast(`Đã tìm thấy ${data.apps.length} App! Tự chọn: ${app.name} (${app.id})`);
        } else {
          showToast(data.message || 'Tài khoản chưa có App nào trên Discord Developer Portal (tạo 1 app ở discord.com/developers/applications để có full ảnh/nút)');
        }
      } catch (e) {
        showToast('Lỗi lấy danh sách Portal App');
      }
    }

    async function syncRpcGatewayStatus() {
      try {
        if (!_apiSessionReady || _apiSessionRedirecting || !location.protocol.startsWith('http')) return;
        const res = await fetch('/api/status');
        if (handleApiUnauthorized(res)) return;
        const data = await res.json();
        const txtEl = document.getElementById('rpc-live-status-text');
        if (!txtEl) return;
        if (data.status === 'running') {
          txtEl.className = 'text-teal font-semibold';
          txtEl.textContent = `Gateway RPC: RUNNING • ${data.user_tag || 'Online'} (${data.running_count || 1} luồng)`;
        } else if (data.status === 'connecting') {
          txtEl.className = 'text-amber';
          txtEl.textContent = 'Gateway RPC: Đang kết nối Discord...';
        } else if (data.status === 'error') {
          txtEl.className = 'text-rose';
          txtEl.textContent = `Gateway RPC Lỗi: ${data.error_message || 'Không thể kết nối'}`;
        } else {
          txtEl.className = 'text-muted';
          txtEl.textContent = 'Gateway RPC: Đã tắt (Standby)';
        }
      } catch (e) { }
    }

    async function applyCustomRpc() {
      const name = document.getElementById('rpc-name').value.trim() || 'DIPRE STUDIO v5.0';
      const type = document.getElementById('rpc-type').value;
      const details = document.getElementById('rpc-details').value.trim();
      const st = document.getElementById('rpc-state').value.trim();
      const art = document.getElementById('rpc-art').value;
      const largeImg = (document.getElementById('rpc-large-img')?.value || '').trim();
      const smallImg = (document.getElementById('rpc-small-img')?.value || '').trim();
      const appId = (document.getElementById('rpc-app-id')?.value || '').trim();
      const btn1 = document.getElementById('rpc-btn1').value.trim();
      const btn1Url = (document.getElementById('rpc-btn1-url')?.value || '').trim() || 'https://dipre.onrender.com';
      const btn2 = document.getElementById('rpc-btn2').value.trim();
      const btn2Url = (document.getElementById('rpc-btn2-url')?.value || '').trim() || 'https://discord.com';

      const artMap = {
        dipre: { icon: 'cpu', tag: 'v5.0', grad: 'linear-gradient(135deg, #161619, #0F2E2A)' },
        vscode: { icon: 'code-2', tag: 'VSC', grad: 'linear-gradient(135deg, #111827, #1E3A5F)' },
        terminal: { icon: 'terminal', tag: 'CLI', grad: 'linear-gradient(135deg, #09090B, #27272A)' },
      };
      const chosen = artMap[art] || artMap.dipre;

      state.presence = {
        active: true,
        mode: 'custom',
        verb: type === 'Playing' ? 'PLAYING A GAME' : type.toUpperCase(),
        title: name,
        details,
        state: st,
        btn1,
        btn2,
        thumbIcon: chosen.icon,
        thumbTag: chosen.tag,
        thumbGrad: chosen.grad,
        thumbUrl: largeImg,
        showProgress: false,
      };
      state.rpcStartTs = Date.now();
      state.usage.rpc++;
      renderAll();

      const targetAccounts = state.accounts.filter(a => a.presenceTarget);
      const targetIds = targetAccounts.map(a => a.main ? 'main' : (a.db_id || a.id));
      const txtEl = document.getElementById('rpc-live-status-text');
      if (txtEl) { txtEl.className = 'text-amber'; txtEl.textContent = 'Gateway RPC: Đang kết nối tới Discord...'; }

      try {
        const res = await fetch('/api/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            activityType: type,
            activityName: name,
            details: details,
            state: st,
            largeImage: largeImg,
            smallImage: smallImg,
            appId: appId,
            button1Text: btn1 ? btn1.slice(0, 32) : '',
            button1Url: btn1 ? btn1Url : '',
            button2Text: btn2 ? btn2.slice(0, 32) : '',
            button2Url: btn2 ? btn2Url : '',
            account_ids: targetIds
          })
        });
        const data = await res.json();
        await syncRpcGatewayStatus();
        if (data && data.success) {
          showToast(data.message || `Đã kích hoạt Rich Presence trên ${targetIds.length || 1} tài khoản!`);
        } else {
          showToast(data.message || 'Lỗi khi kích hoạt RPC Discord');
        }
      } catch (err) {
        showToast('Lỗi gửi yêu cầu Rich Presence tới máy chủ');
      }
    }

    async function clearPresence() {
      state.presence.active = false;
      renderAll();
      try {
        await fetch('/api/stop', { method: 'POST' });
        await syncRpcGatewayStatus();
        showToast('Đã tắt toàn bộ Rich Presence trên Discord');
      } catch (e) {
        showToast('Đã tắt Rich Presence');
      }
    }

    let ytSampleCursor = 0;
    async function fetchYoutubeSample() {
      const urlVal = (document.getElementById('yt-url')?.value || '').trim();
      if (!urlVal) {
        showToast('Vui lòng dán link YouTube trước');
        return;
      }
      showToast('Đang trích xuất thông tin & ảnh thumbnail video YouTube...');
      try {
        const res = await fetch(`/api/youtube/meta?url=${encodeURIComponent(urlVal)}`);
        const data = await res.json();
        if (data && data.success) {
          document.getElementById('yt-title').value = data.title || 'YouTube Video';
          state.presence.thumbUrl = data.thumbnail || '';
          showToast(`Đã lấy metadata: ${data.title}`);
          return;
        }
      } catch (e) { }
      ytSampleCursor = (ytSampleCursor + 1) % YT_PRESETS.length;
      loadYtPreset(ytSampleCursor);
      showToast('Đã tải mẫu YouTube');
    }

    function loadYtPreset(idx) {
      const p = YT_PRESETS[idx];
      document.getElementById('yt-url').value = p.url;
      document.getElementById('yt-title').value = p.title;
      document.getElementById('yt-channel').value = p.channel;
    }

    async function applyYoutubeRpc() {
      const ytUrl = document.getElementById('yt-url').value.trim() || 'https://youtube.com';
      const title = document.getElementById('yt-title').value.trim() || 'YouTube Video';
      const channel = document.getElementById('yt-channel').value.trim() || 'YouTube';
      const mode = document.getElementById('yt-mode').value;
      const vidMatch = ytUrl.match(/(?:v=|\/|youtu\.be\/)([0-9A-Za-z_-]{11})/);
      const thumbUrl = vidMatch ? `https://img.youtube.com/vi/${vidMatch[1]}/hqdefault.jpg` : '';

      state.presence = {
        active: true,
        mode: 'youtube',
        verb: mode.toUpperCase() + ' YOUTUBE',
        title,
        details: `Kênh: ${channel}`,
        state: 'YouTube 4K • HD',
        btn1: 'Xem Trên YouTube',
        btn2: '',
        thumbIcon: 'youtube',
        thumbTag: 'YT 4K',
        thumbGrad: 'linear-gradient(135deg, #2A0F14, #58121E)',
        thumbUrl,
        showProgress: true,
        progressPct: 35,
        curTime: '01:14',
        totTime: '03:33',
      };
      state.rpcStartTs = Date.now();
      state.usage.rpc++;
      renderAll();

      const targetAccounts = state.accounts.filter(a => a.presenceTarget);
      const targetIds = targetAccounts.map(a => a.main ? 'main' : (a.db_id || a.id));
      try {
        const res = await fetch('/api/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            activityType: mode,
            activityName: 'YouTube',
            details: title,
            state: `Kênh: ${channel}`,
            largeImage: thumbUrl,
            button1Text: 'Xem YouTube',
            button1Url: ytUrl,
            account_ids: targetIds
          })
        });
        const data = await res.json();
        await syncRpcGatewayStatus();
        showToast(data.message || `Đã áp dụng YouTube RPC cho ${targetIds.length || 1} tài khoản!`);
      } catch (e) {
        showToast('Lỗi áp dụng YouTube Rich Presence');
      }
    }

    function updateMediaSliderLabel(prefix) {
      const val = Number(document.getElementById(`${prefix}-progress`).value);
      const totalSec = prefix === 'sc' ? 225 : 230;
      const curSec = Math.round((val / 100) * totalSec);
      const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      document.getElementById(`${prefix}-time-label`).textContent = `${fmt(curSec)} / ${fmt(totalSec)}`;
    }

    async function applyAudioRpc(platform) {
      const isSp = platform === 'spotify';
      const p = isSp ? 'sp' : 'sc';
      const track = document.getElementById(`${p}-track`).value.trim();
      const artist = document.getElementById(`${p}-artist`).value.trim();
      const album = document.getElementById(`${p}-album`).value.trim();
      const pct = Number(document.getElementById(`${p}-progress`).value);
      const [curTime, totTime] = document.getElementById(`${p}-time-label`).textContent.split(' / ');

      state.presence = {
        active: true,
        mode: platform,
        verb: isSp ? 'LISTENING TO SPOTIFY' : 'LISTENING TO SOUNDCLOUD',
        title: track,
        details: `by ${artist}`,
        state: `on ${album}`,
        btn1: isSp ? 'Nghe Trên Spotify' : 'Mở SoundCloud',
        btn2: '',
        thumbIcon: isSp ? 'disc-3' : 'cloud',
        thumbTag: isSp ? 'SPOTIFY' : 'SC',
        thumbGrad: isSp
          ? 'linear-gradient(135deg, #0E2A1C, #14532D)'
          : 'linear-gradient(135deg, #2D180A, #6B2F0E)',
        showProgress: true,
        progressPct: pct,
        curTime,
        totTime,
      };
      state.rpcStartTs = Date.now();
      state.usage.rpc++;
      renderAll();

      const targetAccounts = state.accounts.filter(a => a.presenceTarget);
      const targetIds = targetAccounts.map(a => a.main ? 'main' : (a.db_id || a.id));
      try {
        await fetch('/api/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            activityType: 'Listening',
            activityName: isSp ? 'Spotify' : 'SoundCloud',
            details: track,
            state: `by ${artist}`,
            account_ids: targetIds
          })
        });
        showToast(`Đã áp dụng ${isSp ? 'Spotify' : 'SoundCloud'} RPC!`);
      } catch (e) {
        showToast(`Đã áp dụng ${isSp ? 'Spotify' : 'SoundCloud'} RPC`);
      }
    }

    async function applyCustomStatus() {
      const text = document.getElementById('cs-text').value.trim();
      const emoji = document.getElementById('cs-emoji').value;
      state.customStatus.text = text;
      state.customStatus.emoji = emoji;
      state.usage.status++;
      renderAll();

      const targetAccounts = state.accounts.filter(a => a.presenceTarget);
      const targetIds = targetAccounts.map(a => a.main ? 'main' : (a.db_id || a.id));
      try {
        const res = await fetch('/api/custom_status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, emoji, account_ids: targetIds })
        });
        const data = await res.json();
        showToast(data.message || 'Đã cập nhật Custom Status lên Discord');
      } catch (e) {
        showToast('Đã cập nhật Custom Status lên Discord');
      }
    }

    async function clearCustomStatus() {
      state.customStatus.text = '';
      state.customStatus.emoji = '';
      const csInp = document.getElementById('cs-text');
      if (csInp) csInp.value = '';
      if (state.customStatus.rotatorOn) {
        state.customStatus.rotatorOn = false;
        if (state.customStatus.rotatorTimer) clearInterval(state.customStatus.rotatorTimer);
        const rSw = document.getElementById('rotator-switch');
        if (rSw) rSw.classList.remove('on');
        const lbl = document.getElementById('rotator-status-lbl');
        if (lbl) { lbl.textContent = 'STANDBY'; lbl.className = 'font-mono text-[11px] text-muted'; }
      }
      if (state.customStatus.karaokeOn) {
        state.customStatus.karaokeOn = false;
        if (state.customStatus.karaokeTimer) clearInterval(state.customStatus.karaokeTimer);
        const kSw = document.getElementById('karaoke-switch');
        if (kSw) kSw.classList.remove('on');
        renderKaraokeLines();
      }
      renderAll();

      const targetAccounts = state.accounts.filter(a => a.presenceTarget);
      const targetIds = targetAccounts.map(a => a.main ? 'main' : (a.db_id || a.id));
      try {
        const res = await fetch('/api/custom_status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clear: true, text: '', emoji: '', account_ids: targetIds })
        });
        const data = await res.json();
        showToast(data.message || 'Đã xóa sạch Custom Status trên Discord');
      } catch (e) {
        showToast('Đã xóa Custom Status');
      }
    }

    async function pushLiveCustomStatus(text, emoji) {
      const targetAccounts = state.accounts.filter(a => a.presenceTarget);
      const targetIds = targetAccounts.map(a => a.main ? 'main' : (a.db_id || a.id));
      try {
        await fetch('/api/custom_status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: text || '', emoji: emoji || '', clear: !text && !emoji, account_ids: targetIds })
        });
      } catch (e) { }
    }

    async function toggleStatusRotator() {
      state.customStatus.rotatorOn = !state.customStatus.rotatorOn;
      if (state.customStatus.rotatorTimer) clearInterval(state.customStatus.rotatorTimer);

      const lbl = document.getElementById('rotator-status-lbl');
      if (state.customStatus.rotatorOn) {
        const sec = Math.max(4, Number(document.getElementById('rotator-interval').value) || 15);
        const tick = () => {
          const lines = document.getElementById('rotator-lines').value
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean);
          if (!lines.length) return;
          const line = lines[state.customStatus.rotatorIdx % lines.length];
          state.customStatus.rotatorIdx++;
          state.customStatus.text = line;
          state.customStatus.emoji = document.getElementById('cs-emoji').value || '⚡';
          renderSimulator();
          pushLiveCustomStatus(state.customStatus.text, state.customStatus.emoji);
        };
        tick();
        state.customStatus.rotatorTimer = setInterval(tick, sec * 1000);
        state.usage.status++;
        lbl.textContent = `ROTATING (${sec}s)`;
        lbl.className = 'font-mono text-[11px] text-teal';
        showToast(`Đã bật xoay vòng Status lên Discord mỗi ${sec}s`);
      } else {
        state.customStatus.text = '';
        state.customStatus.emoji = '';
        renderSimulator();
        lbl.textContent = 'STANDBY';
        lbl.className = 'font-mono text-[11px] text-muted';
        await pushLiveCustomStatus('', '');
        showToast('Đã dừng xoay vòng & xóa Status trên Discord');
      }
      document.getElementById('rotator-switch').classList.toggle('on', state.customStatus.rotatorOn);
    }

    function selectKaraokeSong() {
      state.customStatus.karaokeSongIdx = Number(document.getElementById('karaoke-song').value);
      state.customStatus.karaokeLineIdx = 0;
      renderKaraokeLines();
    }

    async function toggleKaraoke() {
      state.customStatus.karaokeOn = !state.customStatus.karaokeOn;
      if (state.customStatus.karaokeTimer) clearInterval(state.customStatus.karaokeTimer);

      if (state.customStatus.karaokeOn) {
        const song = KARAOKE_SONGS[state.customStatus.karaokeSongIdx];
        const step = () => {
          const s = KARAOKE_SONGS[state.customStatus.karaokeSongIdx];
          const line = s.lines[state.customStatus.karaokeLineIdx % s.lines.length];
          state.customStatus.emoji = '🎵';
          state.customStatus.text = line;
          renderKaraokeLines();
          renderSimulator();
          pushLiveCustomStatus(line, '🎵');
          state.customStatus.karaokeLineIdx = (state.customStatus.karaokeLineIdx + 1) % s.lines.length;
        };
        step();
        state.customStatus.karaokeTimer = setInterval(step, 4000);
        state.usage.status++;
        showToast(`Đang chạy Lyric Karaoke lên Discord: ${song.title}`);
      } else {
        state.customStatus.text = '';
        state.customStatus.emoji = '';
        renderSimulator();
        await pushLiveCustomStatus('', '');
        showToast('Đã tắt Lyric Karaoke & xóa Status trên Discord');
      }
      document.getElementById('karaoke-switch').classList.toggle('on', state.customStatus.karaokeOn);
      renderKaraokeLines();
    }

    function renderKaraokeLines() {
      const song = KARAOKE_SONGS[state.customStatus.karaokeSongIdx];
      const box = document.getElementById('karaoke-preview-box');
      if (!box) return;
      const activeIdx = state.customStatus.karaokeOn
        ? (state.customStatus.karaokeLineIdx - 1 + song.lines.length) % song.lines.length
        : 0;
      document.getElementById('karaoke-line-idx').textContent = `LINE 0${activeIdx + 1} / 0${song.lines.length}`;
      box.innerHTML = song.lines
        .map((line, idx) => {
          const isCur = idx === activeIdx;
          return `<div class="${isCur ? 'text-teal font-semibold' : 'text-zinc-500'} truncate">${line}</div>`;
        })
        .join('');
    }

    function togglePresenceTarget(accId) {
      const acc = state.accounts.find((a) => a.id === accId);
      if (!acc) return;
      acc.presenceTarget = !acc.presenceTarget;
      renderPresenceAccountChips();
    }

