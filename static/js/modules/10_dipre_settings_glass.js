    /* ---------- DIPRE SETTINGS & LIQUID GLASS ---------- */
    const DEFAULT_UI_VARS = {
      blur: 22, alpha: 0.68, dcLiteAlpha: 0.38, radius: 16, accent: 'teal', customHex: '',
      wallpaper: '', wallpaperPreset: 'none'
    };
    const UI_WALLPAPER_PRESETS = {
      none: 'none',
      aurora: 'radial-gradient(ellipse at 15% 20%, rgba(20,122,112,.48), transparent 58%), linear-gradient(135deg,#101820,#17172b)',
      ocean: 'radial-gradient(ellipse at 75% 15%, rgba(33,107,155,.48), transparent 56%), linear-gradient(135deg,#0d1822,#112b38)',
      dusk: 'radial-gradient(ellipse at 70% 20%, rgba(118,78,120,.44), transparent 55%), linear-gradient(135deg,#211927,#31232a)'
    };
    const UI_ACCENT_COLORS = {
      teal: '#1FCAAD', indigo: '#818CF8', rose: '#FB7185',
      amber: '#FBBF24', violet: '#A78BFA', emerald: '#34D399'
    };

    function getUiVars() {
      try {
        return { ...DEFAULT_UI_VARS, ...(JSON.parse(localStorage.getItem('dipre_ui_vars') || '{}')) };
      } catch (e) { return { ...DEFAULT_UI_VARS }; }
    }

    function getSafeWallpaperVideoUrl(value) {
      const wallpaper = String(value || '').trim();
      if (/^\/static\/uploads\/[a-f0-9]{32}\.(?:mp4|webm)$/i.test(wallpaper)) {
        return wallpaper;
      }
      if (!/^https:\/\//i.test(wallpaper)) return '';
      try {
        const parsed = new URL(wallpaper);
        if (parsed.protocol === 'https:' && !parsed.username && !parsed.password
          && /\.(?:mp4|webm)$/i.test(parsed.pathname)) {
          return parsed.href;
        }
      } catch (e) { }
      return '';
    }

    function getSafeWallpaperCss(vars) {
      const wallpaper = String(vars.wallpaper || '').trim();
      if (getSafeWallpaperVideoUrl(wallpaper)) return 'none';
      if (/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(wallpaper) && wallpaper.length <= 1500000) {
        return `url("${wallpaper}")`;
      }
      if (/^\/static\/uploads\/[a-f0-9]{32}\.(?:gif|webp)$/i.test(wallpaper)) {
        return `url("${wallpaper}")`;
      }
      if (/^https:\/\//i.test(wallpaper)) {
        try {
          const parsed = new URL(wallpaper);
          if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
            return `url("${parsed.href.replace(/["\\\n\r]/g, '')}")`;
          }
        } catch (e) { }
      }
      return UI_WALLPAPER_PRESETS[vars.wallpaperPreset] || 'none';
    }

    function applyUiCustomVars(partial = null) {
      const source = partial ? { ...getUiVars(), ...partial } : getUiVars();
      const vars = {
        ...source,
        blur: Math.max(8, Math.min(36, Number(source.blur) || DEFAULT_UI_VARS.blur)),
        alpha: Math.max(0.35, Math.min(0.9, Number(source.alpha) || DEFAULT_UI_VARS.alpha)),
        dcLiteAlpha: Math.max(0.10, Math.min(0.90, Number(source.dcLiteAlpha ?? DEFAULT_UI_VARS.dcLiteAlpha))),
        radius: Math.max(8, Math.min(24, Number(source.radius) || DEFAULT_UI_VARS.radius)),
        accent: UI_ACCENT_COLORS[source.accent] ? source.accent : DEFAULT_UI_VARS.accent,
        customHex: /^#[0-9a-f]{6}$/i.test(String(source.customHex || '')) ? source.customHex : '',
        wallpaper: String(source.wallpaper || '').slice(0, 1500000),
        wallpaperPreset: UI_WALLPAPER_PRESETS[source.wallpaperPreset] ? source.wallpaperPreset : 'none'
      };
      const root = document.documentElement;
      root.style.setProperty('--glass-blur', `${vars.blur}px`);
      root.style.setProperty('--glass-alpha', String(vars.alpha));
      root.style.setProperty('--dc-lite-alpha', String(vars.dcLiteAlpha));
      root.style.setProperty('--glass-radius', `${vars.radius}px`);
      const dcLiteInp = document.getElementById('custom-dc-lite-alpha');
      const dcLiteLbl = document.getElementById('custom-dc-lite-alpha-val');
      if (dcLiteInp) dcLiteInp.value = String(Math.round(vars.dcLiteAlpha * 100));
      if (dcLiteLbl) dcLiteLbl.textContent = `${Math.round(vars.dcLiteAlpha * 100)}%`;
      const wallpaperCss = getSafeWallpaperCss(vars);
      const videoUrl = getSafeWallpaperVideoUrl(vars.wallpaper);
      const wallpaperVideo = document.getElementById('studio-wallpaper-video');
      root.style.setProperty('--studio-wallpaper', wallpaperCss);
      if (wallpaperVideo) {
        const hasVideo = Boolean(videoUrl);
        document.documentElement.classList.toggle('has-video-wallpaper', hasVideo);
        document.getElementById('studio-body')?.classList.toggle('has-video-wallpaper', hasVideo);
        if ((wallpaperVideo.dataset.wallpaperSrc || '') !== videoUrl) {
          wallpaperVideo.pause();
          wallpaperVideo.dataset.wallpaperSrc = videoUrl;
          if (videoUrl) {
            wallpaperVideo.src = videoUrl;
            wallpaperVideo.classList.remove('hidden');
            wallpaperVideo.load();
            if (!document.hidden) {
              const playback = wallpaperVideo.play();
              if (playback && playback.catch) {
                playback.catch(() => showToast('Trình duyệt không thể phát video nền này.'));
              }
            }
          } else {
            wallpaperVideo.removeAttribute('src');
            wallpaperVideo.classList.add('hidden');
            wallpaperVideo.load();
          }
        }
      }
      if (vars.customHex) {
        root.style.setProperty('--arc-accent', vars.customHex);
      } else {
        root.style.removeProperty('--arc-accent');
        applyStudioAccent(vars.accent);
      }
      try {
        localStorage.setItem('dipre_ui_vars', JSON.stringify(vars));
      } catch (e) {
        showToast('Không thể lưu cài đặt giao diện vào bộ nhớ trình duyệt.');
      }

      const bEl = document.getElementById('custom-glass-blur');
      const aEl = document.getElementById('custom-glass-alpha');
      const rEl = document.getElementById('custom-glass-radius');
      const wEl = document.getElementById('custom-wallpaper-url');
      const colorPicker = document.getElementById('custom-accent-picker');
      if (bEl) bEl.value = vars.blur;
      if (aEl) aEl.value = Math.round(vars.alpha * 100);
      if (rEl) rEl.value = vars.radius;
      if (wEl) wEl.value = vars.wallpaper.startsWith('https://') ? vars.wallpaper : '';
      if (colorPicker) colorPicker.value = vars.customHex || UI_ACCENT_COLORS[vars.accent];
      document.querySelectorAll('.settings-wallpaper-preset').forEach(button => {
        button.setAttribute('aria-pressed', String(!vars.wallpaper && button.dataset.preset === vars.wallpaperPreset));
      });
      const preview = document.getElementById('settings-wallpaper-preview');
      if (preview) preview.style.backgroundImage = wallpaperCss;
      const previewLabel = document.getElementById('settings-wallpaper-preview-label');
      if (previewLabel) previewLabel.textContent = videoUrl ? 'Đang dùng nền video' : 'Xem trước ảnh nền';
      const bv = document.getElementById('custom-glass-blur-val');
      const av = document.getElementById('custom-glass-alpha-val');
      const rv = document.getElementById('custom-glass-radius-val');
      if (bv) bv.textContent = `${vars.blur}px`;
      if (av) av.textContent = `${Math.round(vars.alpha * 100)}%`;
      if (rv) rv.textContent = `${vars.radius}px`;
    }

    function setUiWallpaperPreset(preset) {
      if (!UI_WALLPAPER_PRESETS[preset]) return;
      applyUiCustomVars({ wallpaper: '', wallpaperPreset: preset });
    }

    function applyWallpaperUrl() {
      const input = document.getElementById('custom-wallpaper-url');
      const value = input ? input.value.trim() : '';
      if (!value) {
        setUiWallpaperPreset('none');
        return;
      }
      try {
        const parsed = new URL(value);
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
          showToast('Ảnh/video nền từ URL cần dùng liên kết HTTPS hợp lệ.');
          return;
        }
        applyUiCustomVars({ wallpaper: parsed.href, wallpaperPreset: 'none' });
        showToast(getSafeWallpaperVideoUrl(parsed.href) ? 'Đã áp dụng video nền.' : 'Đã áp dụng ảnh nền.');
      } catch (e) {
        showToast('URL ảnh nền không hợp lệ.');
      }
    }

    async function uploadWallpaperAsset(file, endpoint, field, pathPattern) {
      const formData = new FormData();
      formData.append(field, file);
      const response = await fetch(endpoint, { method: 'POST', body: formData });
      if (!response.ok) {
        throw new Error(response.status === 401 || response.redirected
          ? 'Phiên đăng nhập đã hết hạn. Đăng nhập lại rồi thử tải nền.'
          : `Không thể tải nền lên máy chủ (HTTP ${response.status}).`);
      }
      if (!(response.headers.get('content-type') || '').includes('application/json')) {
        throw new Error('Máy chủ không trả về kết quả tải nền hợp lệ.');
      }
      const result = await response.json();
      const uploadedPath = String(result && result.url || '');
      if (!result || !result.success || !pathPattern.test(uploadedPath)) {
        throw new Error(result && result.message || 'Máy chủ trả về đường dẫn nền không hợp lệ.');
      }
      return uploadedPath;
    }

    async function inspectWallpaperVideo(objectUrl) {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      try {
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Không đọc được thông tin video đã chọn.')), 10000);
          video.onloadedmetadata = () => { clearTimeout(timeout); resolve(); };
          video.onerror = () => { clearTimeout(timeout); reject(new Error('Video không hợp lệ hoặc trình duyệt không hỗ trợ định dạng này.')); };
          video.src = objectUrl;
        });
        if (!Number.isFinite(video.duration) || video.duration <= 0 || video.duration > 30) {
          throw new Error('Video nền phải dài tối đa 30 giây để tránh tốn RAM.');
        }
        if (!video.videoWidth || !video.videoHeight || video.videoWidth > 1920
          || video.videoHeight > 1920 || video.videoWidth * video.videoHeight > 1920 * 1080) {
          throw new Error('Video nền chỉ hỗ trợ độ phân giải tối đa 1080p.');
        }
      } finally {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
    }

    let _pendingWallpaperVideoFile = null;
    let _pendingWallpaperVideoUrl = '';
    let _compressedWallpaperResultUrl = '';

    function updateWallpaperTrimPreview() {
      const startEl = document.getElementById('wallpaper-trim-start');
      const durEl = document.getElementById('wallpaper-trim-dur');
      const startLbl = document.getElementById('wallpaper-trim-start-lbl');
      const durLbl = document.getElementById('wallpaper-trim-dur-lbl');
      const pv = document.getElementById('wallpaper-trim-preview');
      const st = Number(startEl?.value || 0);
      const du = Number(durEl?.value || 15);
      if (startLbl) startLbl.textContent = `${st.toFixed(1)}s`;
      if (durLbl) durLbl.textContent = `${du.toFixed(1)}s`;
      if (pv && Number.isFinite(pv.duration) && pv.duration > 0) {
        if (Math.abs((pv.currentTime || 0) - st) > 0.4) {
          try { pv.currentTime = Math.min(pv.duration, st); } catch (e) { }
        }
      }
    }

    function _setWallpaperTrimProgress(pct, label) {
      const wrap = document.getElementById('wallpaper-trim-progress-wrap');
      const bar = document.getElementById('wallpaper-trim-progress-bar');
      const pctEl = document.getElementById('wallpaper-trim-pct');
      const stEl = document.getElementById('wallpaper-trim-status');
      if (wrap) wrap.classList.remove('hidden');
      const clamped = Math.max(0, Math.min(100, Math.round(pct)));
      if (bar) bar.style.width = `${clamped}%`;
      if (pctEl) pctEl.textContent = `${clamped}%`;
      if (stEl && label) stEl.textContent = label;
    }

    function cancelWallpaperVideoTrim() {
      _pendingWallpaperVideoFile = null;
      _compressedWallpaperResultUrl = '';
      if (_pendingWallpaperVideoUrl) {
        URL.revokeObjectURL(_pendingWallpaperVideoUrl);
        _pendingWallpaperVideoUrl = '';
      }
      const pv = document.getElementById('wallpaper-trim-preview');
      if (pv) { pv.pause(); pv.removeAttribute('src'); pv.load(); }
      document.getElementById('wallpaper-video-trimmer')?.classList.add('hidden');
      document.getElementById('wallpaper-trim-progress-wrap')?.classList.add('hidden');
      document.getElementById('wallpaper-trim-apply-btn')?.classList.add('hidden');
      const inp = document.getElementById('settings-wallpaper-file');
      if (inp) inp.value = '';
    }

    function applyCompressedWallpaperVideo() {
      if (!_compressedWallpaperResultUrl) return;
      applyUiCustomVars({ wallpaper: _compressedWallpaperResultUrl, wallpaperPreset: 'none' });
      showToast('Đã áp dụng video nền!');
      cancelWallpaperVideoTrim();
    }

    async function submitWallpaperVideoTrim() {
      if (!_pendingWallpaperVideoFile) return;
      const btn = document.getElementById('wallpaper-trim-submit');
      const applyBtn = document.getElementById('wallpaper-trim-apply-btn');
      const startVal = Number(document.getElementById('wallpaper-trim-start')?.value || 0);
      const durVal = Number(document.getElementById('wallpaper-trim-dur')?.value || 15);
      _compressedWallpaperResultUrl = '';
      if (applyBtn) applyBtn.classList.add('hidden');
      if (btn) btn.disabled = true;
      _setWallpaperTrimProgress(2, 'Đang tải video lên máy chủ...');

      try {
        const formData = new FormData();
        formData.append('video', _pendingWallpaperVideoFile);
        formData.append('trim_start', String(startVal));
        formData.append('trim_duration', String(durVal));

        const initJson = await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', '/api/wallpaper/video');
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable && ev.total > 0) {
              const upPct = Math.round((ev.loaded / ev.total) * 40);
              _setWallpaperTrimProgress(upPct, `Đang tải lên (${Math.round((ev.loaded / ev.total) * 100)}%)...`);
            }
          };
          xhr.onload = () => {
            try {
              const json = JSON.parse(xhr.responseText || '{}');
              if (xhr.status >= 200 && xhr.status < 300 && json && json.success) resolve(json);
              else reject(new Error((json && json.message) || `Lỗi máy chủ (HTTP ${xhr.status})`));
            } catch (err) {
              reject(new Error(`Phản hồi không hợp lệ (HTTP ${xhr.status})`));
            }
          };
          xhr.onerror = () => reject(new Error('Lỗi kết nối khi tải video lên.'));
          xhr.send(formData);
        });

        let result = initJson;
        if (initJson.job_id) {
          _setWallpaperTrimProgress(42, 'Đang tỉa & nén siêu nhẹ bằng FFmpeg...');
          while (true) {
            await new Promise(r => setTimeout(r, 400));
            const stRes = await fetch(`/api/wallpaper/video/status/${encodeURIComponent(initJson.job_id)}`);
            const stJson = await stRes.json().catch(() => null);
            if (!stRes.ok || !stJson || stJson.status === 'error') {
              throw new Error((stJson && stJson.message) || 'Nén video thất bại');
            }
            const realPct = 40 + Math.round((Number(stJson.progress || 0) / 100) * 60);
            _setWallpaperTrimProgress(realPct, `Đang tỉa & nén bằng FFmpeg (${Number(stJson.progress || 0)}%)...`);
            if (stJson.status === 'done') {
              result = stJson;
              break;
            }
          }
        }

        _compressedWallpaperResultUrl = result.url;
        const origMb = ((result.original_size || _pendingWallpaperVideoFile.size) / (1024 * 1024)).toFixed(1);
        const compMb = ((result.compressed_size || _pendingWallpaperVideoFile.size) / (1024 * 1024)).toFixed(2);
        _setWallpaperTrimProgress(100, result.compressed ? `Hoàn tất! Đã nén ${origMb} MB → ${compMb} MB` : `Hoàn tất (${compMb} MB)`);

        const pv = document.getElementById('wallpaper-trim-preview');
        if (pv && result.url) {
          pv.src = result.url;
          pv.load();
          pv.play().catch(() => {});
        }
        if (applyBtn) applyBtn.classList.remove('hidden');
        showToast('Nén video xong! Bấm "Áp Dụng Làm Nền" để sử dụng.');
      } catch (err) {
        _setWallpaperTrimProgress(0, err.message || 'Nén video thất bại');
        showToast(err.message || 'Không thể nén video nền');
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    async function handleSettingsWallpaperFile(input) {
      const file = input && input.files && input.files[0];
      if (!file) return;
      const allowedTypes = {
        'image/jpeg': ['jpg', 'jpeg'],
        'image/png': ['png'],
        'image/gif': ['gif'],
        'image/webp': ['webp'],
        'video/mp4': ['mp4'],
        'video/webm': ['webm'],
        'video/quicktime': ['mov'],
        'video/x-matroska': ['mkv']
      };
      const fileType = String(file.type || '').toLowerCase();
      const extension = String(file.name || '').split('.').pop().toLowerCase();
      const isVideo = fileType.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv'].includes(extension);
      const maxFileSize = isVideo ? 150 * 1024 * 1024 : 8 * 1024 * 1024;
      if ((!isVideo && (!allowedTypes[fileType] || !allowedTypes[fileType].includes(extension))) || file.size > maxFileSize) {
        showToast(isVideo
          ? 'Chọn video MP4/WebM/MOV/MKV tối đa 150 MB.'
          : 'Chọn ảnh JPG, PNG, GIF hoặc WebP đúng định dạng, tối đa 8 MB.');
        input.value = '';
        return;
      }
      if (isVideo) {
        cancelWallpaperVideoTrim();
        _pendingWallpaperVideoFile = file;
        _pendingWallpaperVideoUrl = URL.createObjectURL(file);
        const box = document.getElementById('wallpaper-video-trimmer');
        const pv = document.getElementById('wallpaper-trim-preview');
        const meta = document.getElementById('wallpaper-trim-meta');
        const startEl = document.getElementById('wallpaper-trim-start');
        const durEl = document.getElementById('wallpaper-trim-dur');
        const statusEl = document.getElementById('wallpaper-trim-status');
        if (statusEl) statusEl.textContent = '';
        if (meta) meta.textContent = `${(file.size / (1024 * 1024)).toFixed(1)} MB gốc`;
        if (pv) {
          pv.src = _pendingWallpaperVideoUrl;
          pv.onloadedmetadata = () => {
            const total = Math.max(1, pv.duration || 20);
            if (startEl) { startEl.max = String(Math.max(0, total - 2).toFixed(1)); startEl.value = '0'; }
            if (durEl) {
              const defDur = Math.min(30, total);
              durEl.max = String(Math.min(30, total).toFixed(1));
              durEl.value = String(defDur.toFixed(1));
            }
            if (meta) meta.textContent = `${(file.size / (1024 * 1024)).toFixed(1)} MB • ${total.toFixed(1)}s • ${pv.videoWidth}x${pv.videoHeight}`;
            updateWallpaperTrimPreview();
            pv.play().catch(() => {});
          };
        }
        box?.classList.remove('hidden');
        refreshIcons();
        return;
      }
      const objectUrl = URL.createObjectURL(file);
      try {
        const image = new Image();
        await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = () => reject(new Error('Không thể đọc ảnh đã chọn.'));
          image.src = objectUrl;
        });
        if (!image.width || !image.height || image.width * image.height > 100000000) {
          throw new Error('Kích thước ảnh không hợp lệ hoặc quá lớn.');
        }
        if (fileType === 'image/gif' || fileType === 'image/webp') {
          const uploadedWallpaper = await uploadWallpaperAsset(
            file,
            '/api/upload',
            'image',
            /^\/static\/uploads\/[a-f0-9]{32}\.(?:gif|webp)$/i
          );
          applyUiCustomVars({ wallpaper: uploadedWallpaper, wallpaperPreset: 'none' });
          showToast('Đã tải ảnh nền động lên máy chủ DIPRE.');
          return;
        }
        const scale = Math.min(1, 1600 / image.width, 1000 / image.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Trình duyệt không thể xử lý ảnh này.');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        if (dataUrl.length > 1500000) throw new Error('Ảnh sau khi xử lý vẫn quá lớn để lưu trên thiết bị.');
        applyUiCustomVars({ wallpaper: dataUrl, wallpaperPreset: 'none' });
        showToast('Đã lưu ảnh nền trên thiết bị này.');
      } catch (error) {
        showToast(error.message || 'Không thể sử dụng ảnh nền đã chọn.');
      } finally {
        URL.revokeObjectURL(objectUrl);
        input.value = '';
      }
    }

    document.addEventListener('visibilitychange', () => {
      const video = document.getElementById('studio-wallpaper-video');
      if (!video || !video.dataset.wallpaperSrc) return;
      if (document.hidden) {
        video.pause();
        return;
      }
      const playback = video.play();
      if (playback && playback.catch) playback.catch(() => showToast('Trình duyệt không thể tiếp tục phát video nền.'));
    });

    function resetUiCustomVars() {
      try { localStorage.removeItem('dipre_ui_vars'); }
      catch (e) { showToast('Không thể xóa cài đặt giao diện khỏi bộ nhớ trình duyệt.'); }
      document.documentElement.style.removeProperty('--arc-accent');
      applyStudioAccent('teal');
      applyStudioTheme('dark');
      applyUiCustomVars({ ...DEFAULT_UI_VARS });
      showToast('Đã đặt lại cấu hình Liquid Glass mặc định.');
    }

    const DIPRE_SETTINGS_TITLES = {
      account: ['Tài khoản DIPRE', 'Quản lý hồ sơ và tài khoản đăng nhập.'],
      connections: ['Tài khoản liên kết', 'Kết nối tài khoản Google, Discord và Discord Token Vault.'],
      appearance: ['Giao diện & Liquid Glass', 'Tùy chỉnh màu sắc, độ trong suốt và ảnh nền.'],
      notifications: ['Thông báo', 'Cấp quyền và kiểm tra thông báo trên trình duyệt.'],
      security: ['Bảo mật tài khoản', 'Quản lý mật khẩu và phiên đăng nhập.'],
      privacy: ['Quyền riêng tư', 'Xem cách DIPRE sử dụng dữ liệu và tùy chỉnh cục bộ.'],
      terms: ['Điều khoản sử dụng', 'Các nguyên tắc sử dụng DIPRE Studio có trách nhiệm.']
    };

    function setDipreSettingsTab(tab) {
      if (!DIPRE_SETTINGS_TITLES[tab]) tab = 'account';
      document.querySelectorAll('.dipre-settings-panel').forEach(panel => {
        panel.classList.toggle('hidden', panel.id !== `dipre-tab-${tab}`);
      });
      document.querySelectorAll('.dipre-settings-nav-btn').forEach(button => {
        button.setAttribute('aria-selected', String(button.dataset.dipreTab === tab));
      });
      const title = document.getElementById('dipre-settings-title');
      const subtitle = document.getElementById('dipre-settings-subtitle');
      if (title) title.textContent = DIPRE_SETTINGS_TITLES[tab][0];
      if (subtitle) subtitle.textContent = DIPRE_SETTINGS_TITLES[tab][1];
      const content = document.getElementById('dipre-settings-content');
      if (content) content.scrollTop = 0;
      refreshIcons();
    }

    function setDipreSettingsAvatar(url, username) {
      const avatar = document.getElementById('dipre-settings-avatar');
      const fallback = document.getElementById('dipre-settings-avatar-fallback');
      if (!avatar || !fallback) return;
      fallback.textContent = String(username || 'D').trim().slice(0, 1).toUpperCase() || 'D';
      avatar.onerror = () => {
        avatar.classList.add('hidden');
        fallback.classList.remove('hidden');
      };
      if (url) {
        avatar.src = url;
        avatar.classList.remove('hidden');
        fallback.classList.add('hidden');
      } else {
        avatar.removeAttribute('src');
        avatar.classList.add('hidden');
        fallback.classList.remove('hidden');
      }
    }

    function openUiCustomizer(tab = 'account') {
      applyUiCustomVars();
      const modal = document.getElementById('ui-customizer-modal');
      if (modal) modal.classList.remove('hidden');
      setDipreSettingsTab(tab);
      loadDipreAccountSettings();
      refreshIcons();
    }

    function closeUiCustomizer() {
      const modal = document.getElementById('ui-customizer-modal');
      if (modal) modal.classList.add('hidden');
    }

    let dipreProfileAvatarUrl = '';
    let dipreAvatarClearRequested = false;
    let dipreAvatarPreviewObjectUrl = '';

    function releaseDipreAvatarPreviewUrl() {
      if (!dipreAvatarPreviewObjectUrl) return;
      URL.revokeObjectURL(dipreAvatarPreviewObjectUrl);
      dipreAvatarPreviewObjectUrl = '';
    }

    function handleDipreAvatarFileSelection(input) {
      const file = input && input.files && input.files[0];
      if (!file) return;
      const extension = file.name.split('.').pop().toLowerCase();
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
        || !['jpg', 'jpeg', 'png', 'webp'].includes(extension)
        || file.size > 8 * 1024 * 1024) {
        showToast('Chọn ảnh JPG, PNG hoặc WebP có dung lượng tối đa 8 MB.');
        input.value = '';
        return;
      }
      const urlInput = document.getElementById('dipre-profile-avatar-url');
      if (urlInput) urlInput.value = '';
      dipreAvatarClearRequested = false;
      releaseDipreAvatarPreviewUrl();
      dipreAvatarPreviewObjectUrl = URL.createObjectURL(file);
      const username = document.getElementById('dipre-profile-username')?.value || 'D';
      setDipreSettingsAvatar(dipreAvatarPreviewObjectUrl, username);
      const status = document.getElementById('dipre-profile-avatar-status');
      if (status) status.textContent = `${file.name} · sẽ tải lên khi lưu hồ sơ`;
    }

    function handleDipreAvatarUrlInput(input) {
      if (!input.value.trim()) return;
      const fileInput = document.getElementById('dipre-profile-avatar-file');
      if (fileInput) fileInput.value = '';
      releaseDipreAvatarPreviewUrl();
      dipreAvatarClearRequested = false;
      setDipreSettingsAvatar(dipreProfileAvatarUrl, document.getElementById('dipre-profile-username')?.value || 'D');
      const status = document.getElementById('dipre-profile-avatar-status');
      if (status) status.textContent = 'Ảnh URL sẽ được lưu khi bạn lưu hồ sơ.';
    }

    function clearDipreProfileAvatar() {
      const urlInput = document.getElementById('dipre-profile-avatar-url');
      const fileInput = document.getElementById('dipre-profile-avatar-file');
      if (urlInput) urlInput.value = '';
      if (fileInput) fileInput.value = '';
      releaseDipreAvatarPreviewUrl();
      dipreAvatarClearRequested = true;
      const username = document.getElementById('dipre-profile-username')?.value || 'D';
      setDipreSettingsAvatar('', username);
      const status = document.getElementById('dipre-profile-avatar-status');
      if (status) status.textContent = 'Ảnh đại diện sẽ bị xóa khi lưu hồ sơ.';
    }

    async function loadDipreAccountSettings() {
      try {
        const response = await fetch('/api/account/settings', { headers: { 'Accept': 'application/json' } });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || 'Không tải được thông tin tài khoản.');
        const text = (id, value) => {
          const element = document.getElementById(id);
          if (element) element.textContent = value || '—';
        };
        text('dipre-settings-username-heading', data.username);
        text('dipre-settings-provider', `Đăng nhập chính: ${(data.auth_provider || 'local').toUpperCase()}`);
        text('dipre-settings-login-provider', ({ local: 'Tài khoản DIPRE', google: 'Google OAuth', discord: 'Discord OAuth' })[data.auth_provider] || 'Tài khoản DIPRE');
        text('dipre-settings-google-email', data.connections.google.email || (data.connections.google.linked ? 'Google đã liên kết' : 'Chưa liên kết'));
        text('dipre-settings-discord-name', data.connections.discord.linked ? (data.connections.discord.username || 'Đã liên kết') : 'Chưa liên kết');
        text('dipre-settings-created', data.created_at ? new Date(data.created_at).toLocaleDateString('vi-VN') : '—');
        const usernameInput = document.getElementById('dipre-profile-username');
        const avatarInput = document.getElementById('dipre-profile-avatar-url');
        if (usernameInput) usernameInput.value = data.username || '';
        dipreProfileAvatarUrl = data.avatar_url || '';
        dipreAvatarClearRequested = false;
        if (avatarInput) avatarInput.value = /^https?:\/\//i.test(dipreProfileAvatarUrl) ? dipreProfileAvatarUrl : '';
        const avatarFileInput = document.getElementById('dipre-profile-avatar-file');
        if (avatarFileInput) avatarFileInput.value = '';
        releaseDipreAvatarPreviewUrl();
        const avatarStatus = document.getElementById('dipre-profile-avatar-status');
        if (avatarStatus) avatarStatus.textContent = dipreProfileAvatarUrl ? 'Đang dùng ảnh hiện tại. Chọn URL hoặc ảnh mới để thay.' : 'Chưa chọn ảnh mới.';
        setDipreSettingsAvatar(data.avatar_url, data.username);

        const google = data.connections.google;
        const googleStatus = document.getElementById('dipre-google-connection-status');
        const googleButton = document.getElementById('dipre-google-connect');
        if (googleStatus) googleStatus.textContent = google.linked
          ? `Đã liên kết${google.email ? ` · ${google.email}` : ''}${google.verified ? ' · email đã xác minh' : ''}`
          : 'Chưa liên kết email Google với tài khoản DIPRE.';
        if (googleButton) {
          googleButton.disabled = !google.available;
          googleButton.textContent = google.linked ? 'Liên kết lại' : 'Liên kết Google';
          googleButton.title = google.available ? '' : 'Máy chủ chưa cấu hình Google OAuth';
        }

        const discord = data.connections.discord;
        const discordStatus = document.getElementById('dipre-discord-connection-status');
        const discordButton = document.getElementById('dipre-discord-connect');
        if (discordStatus) discordStatus.textContent = discord.linked
          ? `Đã liên kết · ${discord.username || 'Discord'}${discord.email ? ` · ${discord.email}` : ''}`
          : 'Chưa liên kết danh tính Discord OAuth.';
        if (discordButton) {
          discordButton.disabled = !discord.available;
          discordButton.textContent = discord.linked ? 'Liên kết lại' : 'Liên kết Discord';
          discordButton.title = discord.available ? '' : 'Máy chủ chưa cấu hình Discord OAuth';
        }
        const configNote = document.getElementById('dipre-oauth-config-note');
        if (configNote) configNote.classList.toggle('hidden', google.available && discord.available);
        const tokenStatus = document.getElementById('dipre-discord-token-status');
        if (tokenStatus) tokenStatus.textContent = data.connections.discord_tokens.linked
          ? `Đã nạp ${data.connections.discord_tokens.count || 1} tài khoản Discord vào Vault.`
          : 'Chưa có token Discord trong Vault.';

        const passwordForm = document.getElementById('dipre-password-form');
        const passwordNote = document.getElementById('dipre-password-note');
        if (passwordForm) {
          passwordForm.querySelectorAll('input,button').forEach(element => {
            element.disabled = !data.has_local_password;
          });
        }
        if (passwordNote && !data.has_local_password) {
          passwordNote.textContent = 'Tài khoản này đăng nhập bằng OAuth; hãy quản lý mật khẩu tại nhà cung cấp đăng nhập.';
        }
      } catch (error) {
        showToast(error.message || 'Không thể tải cài đặt tài khoản DIPRE.');
      }
    }

    async function saveDipreProfile(event) {
      event.preventDefault();
      const username = (document.getElementById('dipre-profile-username')?.value || '').trim();
      const avatarUrlInput = document.getElementById('dipre-profile-avatar-url');
      const avatarFileInput = document.getElementById('dipre-profile-avatar-file');
      const avatarFile = avatarFileInput?.files?.[0] || null;
      const submitButton = document.getElementById('dipre-profile-submit');
      const avatarStatus = document.getElementById('dipre-profile-avatar-status');
      let avatarUrl = dipreAvatarClearRequested ? '' : (avatarUrlInput?.value.trim() || dipreProfileAvatarUrl);
      if (submitButton) submitButton.disabled = true;
      try {
        if (avatarFile) {
          if (avatarStatus) avatarStatus.textContent = 'Đang tải ảnh lên…';
          const formData = new FormData();
          formData.append('image', avatarFile);
          const uploadResponse = await fetch('/api/upload', { method: 'POST', body: formData });
          const uploadData = await uploadResponse.json();
          if (!uploadResponse.ok || !uploadData.success || !uploadData.url) {
            throw new Error(uploadData.message || 'Không thể tải ảnh đại diện lên.');
          }
          avatarUrl = uploadData.url;
        }
        const response = await fetch('/api/user/profile/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ username, avatar_url: avatarUrl })
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || 'Không thể cập nhật hồ sơ.');
        dipreProfileAvatarUrl = data.avatar_url || '';
        dipreAvatarClearRequested = false;
        releaseDipreAvatarPreviewUrl();
        if (avatarFileInput) avatarFileInput.value = '';
        if (avatarUrlInput) avatarUrlInput.value = /^https?:\/\//i.test(dipreProfileAvatarUrl) ? dipreProfileAvatarUrl : '';
        const heading = document.getElementById('dipre-settings-username-heading');
        if (heading) heading.textContent = data.username;
        setDipreSettingsAvatar(data.avatar_url, data.username);
        if (avatarStatus) avatarStatus.textContent = dipreProfileAvatarUrl ? 'Đã lưu ảnh đại diện.' : 'Chưa chọn ảnh mới.';
        showToast(data.message || 'Đã cập nhật hồ sơ DIPRE.');
      } catch (error) {
        if (avatarStatus) avatarStatus.textContent = error.message || 'Không thể cập nhật ảnh đại diện.';
        showToast(error.message || 'Không thể cập nhật hồ sơ DIPRE.');
      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    }

    async function changeDiprePassword(event) {
      event.preventDefault();
      const payload = {
        current_password: document.getElementById('dipre-current-password')?.value || '',
        new_password: document.getElementById('dipre-new-password')?.value || '',
        confirm_password: document.getElementById('dipre-confirm-password')?.value || ''
      };
      try {
        const response = await fetch('/api/account/password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || 'Không thể cập nhật mật khẩu.');
        document.getElementById('dipre-password-form')?.reset();
        showToast(data.message || 'Đã cập nhật mật khẩu DIPRE.');
      } catch (error) {
        showToast(error.message || 'Không thể cập nhật mật khẩu.');
      }
    }

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !document.getElementById('ui-customizer-modal')?.classList.contains('hidden')) {
        closeUiCustomizer();
      }
    });
    applyUiCustomVars();
    const settingsTabFromUrl = new URLSearchParams(window.location.search).get('settings');
    if (settingsTabFromUrl && DIPRE_SETTINGS_TITLES[settingsTabFromUrl]) {
      openUiCustomizer(settingsTabFromUrl);
      history.replaceState(null, '', window.location.pathname + window.location.hash);
    }

