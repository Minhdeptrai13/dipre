    const state = {
      workspace: 'overview',
      presenceTab: 'custom',
      automationTab: 'quest',
      inboxFilter: 'all',
      activeInboxId: null,
      ping: 18,
      simStatusIdx: 0, // 0: Online, 1: Idle, 2: DND
      rpcStartTs: Date.now(),
      pollSelections: {},
      pollShowResults: {},
      hideVoiceChannels: {},
      hideMutedChannels: {},
      mutedGuilds: {},
      guildEventsMap: {},

      // Real accounts only: use server active account if authenticated with token; zero dummy demo accounts
      accounts: (function () {
        if (SERVER_CONTEXT.hasToken && SERVER_CONTEXT.discordUsername) {
          return [
            {
              id: SERVER_CONTEXT.discordId || '1',
              name: SERVER_CONTEXT.discordUsername,
              initials: SERVER_CONTEXT.initials || SERVER_CONTEXT.discordUsername.slice(0, 2).toUpperCase(),
              avatar: SERVER_CONTEXT.discordAvatar,
              avatar_decoration: SERVER_CONTEXT.avatarDecoration,
              banner: SERVER_CONTEXT.banner,
              profile_effect_data: SERVER_CONTEXT.profileEffectData,
              has_token: true,
              main: true,
              nitro: true,
              ping: 18,
              botOn: false,
              prefix: '!',
              servers: 0,
              presenceTarget: true
            }
          ];
        }
        return [];
      })(),

      // Telemetry usage counters
      usage: {
        rpc: 34,
        status: 21,
        voice: 14,
        quest: 9,
        sniper: 18,
      },

      // Active Presence state
      presence: {
        active: true,
        mode: 'custom', // custom | youtube | soundcloud | spotify
        verb: 'PLAYING A GAME',
        title: 'DIPRE STUDIO v5.0',
        details: 'Building Precision Workspace',
        state: 'Gateway 18ms • Idle-free',
        btn1: 'Mở DIPRE Studio',
        btn2: 'Discord Server',
        thumbIcon: 'cpu',
        thumbTag: 'v5.0',
        thumbGrad: 'linear-gradient(135deg, #161619, #0F2E2A)',
        showProgress: false,
        progressPct: 48,
        curTime: '01:32',
        totTime: '03:45',
      },

      // Custom Status & Rotator & Karaoke
      customStatus: {
        emoji: '💻',
        text: 'Đang code DIPRE Studio v5.0',
        rotatorOn: false,
        rotatorIdx: 0,
        rotatorTimer: null,
        karaokeOn: false,
        karaokeSongIdx: 0,
        karaokeLineIdx: 0,
        karaokeTimer: null,
      },

      // Voice AFK state
      voice: {
        connected: false,
        guildId: '',
        channelId: '',
        selfMute: true,
        selfDeaf: true,
        seconds: 0,
        timer: null,
        targetAccountId: '',
        targetAccountIds: [],
        sessions: [],
      },
      guildMemberGroups: [],

      // Auto Quest state
      quest: {
        running: false,
        progress: 0,
        timer: null,
        items: [],
        loading: false,
        errorMessage: '',
      },

      // Nitro & Vanity Sniper state
      sniper: {
        masterOn: false,
        nitro: true,
        giveaway: false,
        vanity: false,
        radarTimer: null,
      },

      // UserBot 32 Cogs
      cogCategory: 'Tất cả',
      cogs: [
        { name: 'Alias', cmd: 'alias', cat: 'HỆ THỐNG', desc: 'Quản lý bí danh chính và phụ cho các nhóm lệnh', on: true },
        { name: 'BOT', cmd: 'bot', cat: 'SYSTEM & SECURITY', desc: 'Bật/tắt bảo vệ & quản trị hệ thống', on: true },
        { name: 'Gene', cmd: 'gene', cat: 'SYSTEM & SECURITY', desc: 'Quản lý bot chính / phụ (Genesis)', on: true },
        { name: 'RPC', cmd: 'rpc', cat: 'PROFILE & PRESENCE', desc: 'Tùy biến trạng thái Online / Stream / Game (RPC)', on: true },
        { name: 'AFK', cmd: 'afk', cat: 'AUTOMATION & QUEST', desc: 'Tự trả lời khi AFK & thống kê tag/ib', on: true },
        { name: 'AI', cmd: 'ai', cat: 'AUTOMATION & QUEST', desc: 'Tro ly AI hoi dap thong minh & nhi nhanh', on: true },
        { name: 'Quest', cmd: 'quest', cat: 'AUTOMATION & QUEST', desc: 'Menu ảnh Dashboard & auto cày Quest', on: true },
        { name: 'Crypto', cmd: 'crypto', cat: 'AI & TIỆN ÍCH', desc: 'Tra cuu thi truong Tien Dien Tu Realtime', on: true },
        { name: 'DEL', cmd: 'del', cat: 'UTILITY & CLEANER', desc: 'Xoá tin nhắn (reply / số lượng / all)', on: true },
        { name: 'Dich', cmd: 'dich', cat: 'AI & TIỆN ÍCH', desc: 'Dich thuat da ngon ngu thong minh Realtime', on: true },
        { name: 'DL', cmd: 'dl', cat: 'MEDIA & ENTERTAINMENT', desc: 'Tai video FB, IG, X, Threads, TikTok, Shorts', on: true },
        { name: 'Tachnhac', cmd: 'tachnhac', cat: 'MEDIA & ENTERTAINMENT', desc: 'Tach am thanh MP3 tu video (reply, file, link)', on: true },
        { name: 'FB', cmd: 'fb', cat: 'MEDIA & ENTERTAINMENT', desc: 'Tai video & anh Facebook Reels, Watch, Photo', on: true },
        { name: 'Github', cmd: 'github', cat: 'AI & TIỆN ÍCH', desc: 'Tra cuu Profile, Repo va Release GitHub', on: true },
        { name: 'IG', cmd: 'ig', cat: 'MEDIA & ENTERTAINMENT', desc: 'Tai video Instagram Reels / Post', on: true },
        { name: 'IMG', cmd: 'img', cat: 'AI & TIỆN ÍCH', desc: 'Bo cong cu xu ly anh, tao QR va Avatar HD', on: true },
        { name: 'Info', cmd: 'info', cat: 'MEDIA & ENTERTAINMENT', desc: 'Xem thông tin chi tiết tài khoản & server', on: true },
        { name: 'Join', cmd: 'join', cat: 'SYSTEM & SECURITY', desc: 'Gia nhập & tự động tham gia máy chủ Discord', on: true },
        { name: 'Mail', cmd: 'mail', cat: 'AI & TIỆN ÍCH', desc: 'Hop thu ao 10 phut nhan ma OTP', on: true },
        { name: 'Menu', cmd: 'menu', cat: 'SYSTEM & SECURITY', desc: 'Bảng điều khiển & danh sách lệnh', on: true },
        { name: 'Help', cmd: 'help', cat: 'SYSTEM & SECURITY', desc: 'Xem thẻ hướng dẫn chi tiết từng lệnh', on: true },
        { name: 'Read', cmd: 'read', cat: 'AUTOMATION & QUEST', desc: 'Đánh dấu đã đọc & dọn sạch chấm đỏ thông báo', on: true },
        { name: 'Server', cmd: 'server', cat: 'SYSTEM & SECURITY', desc: 'Quản lý & điều khiển server toàn diện (Role/Kênh/Tên)', on: true },
        { name: 'Short', cmd: 'short', cat: 'AI & TIỆN ÍCH', desc: 'Rut gon link dai thanh link ngan sieu toc', on: true },
        { name: 'Unshort', cmd: 'unshort', cat: 'AI & TIỆN ÍCH', desc: 'Soi link an, giai ma link rut gon & canh bao IP logger', on: true },
        { name: 'SCL', cmd: 'scl', cat: 'MEDIA & ENTERTAINMENT', desc: 'Nghe nhạc SoundCloud lossless & tải MP3', on: true },
        { name: 'Threads', cmd: 'threads', cat: 'MEDIA & ENTERTAINMENT', desc: 'Tai video Threads', on: true },
        { name: 'TT', cmd: 'tt', cat: 'MEDIA & ENTERTAINMENT', desc: 'Tải video TikTok không logo (hoặc Voice)', on: true },
        { name: 'Voice', cmd: 'voice', cat: 'AUTOMATION & QUEST', desc: 'Treo Voice 24/7 nhẹ mượt & tự động giữ phòng', on: true },
        { name: 'VPS', cmd: 'vps', cat: 'SYSTEM & SECURITY', desc: 'Khởi tạo Cloud Linux VPS miễn phí', on: true },
        { name: 'WAR', cmd: 'war', cat: 'AUTOMATION & QUEST', desc: 'Auto spam sớ chửi & poll trừng phạt', on: true },
        { name: 'Thoitiet', cmd: 'thoitiet', cat: 'AI & TIỆN ÍCH', desc: 'Tra cuu thoi tiet toan cau Realtime', on: true },
        { name: 'X', cmd: 'x', cat: 'MEDIA & ENTERTAINMENT', desc: 'Tai video X / Twitter', on: true },
        { name: 'YT', cmd: 'yt', cat: 'MEDIA & ENTERTAINMENT', desc: 'Phát Voice YouTube (yt-dlp Info + Lavalink Voice)', on: true },
      ],

      // Real Inbox Messages (100% từ Discord API)
      inbox: [],
      guildsCount: 0,
    };

    const YT_PRESETS = [
      { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', title: 'Rick Astley - Never Gonna Give You Up (Official 4K)', channel: 'Rick Astley' },
      { url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk', title: 'lofi hip hop radio 📚 beats to relax/study to', channel: 'Lofi Girl' },
      { url: 'https://www.youtube.com/watch?v=32sYGCOYJUM', title: 'SƠN TÙNG M-TP | CHẠY NGAY ĐI | Official MV', channel: 'Sơn Tùng M-TP Official' },
    ];

    const KARAOKE_SONGS = [
      {
        title: 'Chạy Ngay Đi — Sơn Tùng M-TP',
        lines: [
          '♪ Từng phút cứ thế trôi qua thật mau...',
          '♪ Chạy ngay đi trước khi mọi điều dần tồi tệ hơn',
          '♪ Chạy ngay đi trước khi lòng hận thù cuộn từng cơn',
          '♪ Tựa làn sương khói bay ngang trời đêm...',
          '♪ Không còn gì ngoài những vết xước trong tim.',
        ],
      },
      {
        title: 'Nơi Này Có Anh — Sơn Tùng M-TP',
        lines: [
          '♪ Em là ai từ đâu bước đến nơi đây dịu dàng chân phương',
          '♪ Em là ai tựa như ánh nắng ban mai ngọt ngào trong sương',
          '♪ Cầm tay anh, dựa vai anh, kề bên anh nơi này có anh',
          '♪ Gió mang câu tình ca, ngàn ánh sao vụt qua...',
          '♪ Cứ đi cùng nhau đến tận chân trời.',
        ],
      },
      {
        title: 'Blinding Lights — The Weeknd',
        lines: [
          '♪ I been tryna call, I been on my own for long enough',
          '♪ Maybe you can show me how to love, maybe',
          '♪ I said, ooh, I’m blinded by the lights',
          '♪ No, I can’t sleep until I feel your touch',
          '♪ Hey, hey, hey — running through the city lights.',
        ],
      },
    ];

    const SOUNDBOARD_PADS = [
      { id: 'boom', name: 'Vine Boom', key: 'Q', freq: 65, type: 'sine', dur: 0.45, slide: 28 },
      { id: 'airhorn', name: 'Airhorn', key: 'W', freq: 440, type: 'sawtooth', dur: 0.5, slide: 448 },
      { id: 'bruh', name: 'Bruh Low', key: 'E', freq: 145, type: 'triangle', dur: 0.35, slide: 95 },
      { id: 'ping', name: 'Discord Ping', key: 'A', freq: 880, type: 'sine', dur: 0.16, slide: 1175 },
      { id: 'violin', name: 'Sad Violin', key: 'S', freq: 392, type: 'sawtooth', dur: 0.6, slide: 349 },
      { id: 'wow', name: 'Anime Wow', key: 'D', freq: 520, type: 'triangle', dur: 0.3, slide: 780 },
      { id: 'gg', name: 'GG WP Chime', key: 'Z', freq: 587, type: 'sine', dur: 0.25, slide: 880 },
      { id: 'rick', name: 'Rick Synth', key: 'X', freq: 330, type: 'square', dur: 0.28, slide: 440 },
      { id: 'custom', name: 'Custom Pulse', key: 'C', freq: 261, type: 'sine', dur: 0.32, slide: 523 },
    ];

    const SIM_STATUSES = [
      { label: 'ONLINE', color: '#23A55A' },
      { label: 'IDLE', color: '#F0B232' },
      { label: 'DND', color: '#F23F43' },
    ];

    let audioCtx = null;
    let cmdSelectedIdx = 0;

    /* ---------- BOOTSTRAP ---------- */

    /* ---------- REAL BACKEND SYNC FUNCTIONS ---------- */
    let _apiSessionReady = false;
    let _apiSessionRedirecting = false;

    function handleApiUnauthorized(res) {
      if (res.status !== 401) return false;
      _apiSessionReady = false;
      if (!_apiSessionRedirecting) {
        _apiSessionRedirecting = true;
        window.location.replace('/login');
      }
      return true;
    }

    function accountHasDiscordToken(account) {
      return Boolean(account && (account.has_token || (account.main && SERVER_CONTEXT.hasToken)));
    }

    async function syncAccountsFromBackend() {
      try {
        if (!location.protocol.startsWith('http')) return;
        const res = await fetch('/api/accounts/list');
        if (handleApiUnauthorized(res)) return;
        const data = await res.json();
        if (data && data.success && Array.isArray(data.accounts)) {
          _apiSessionReady = true;
          const mapped = data.accounts.map(acc => {
            const cur = state.accounts.find(a => (a.id === String(acc.id) || (acc.discord_id && a.discord_id === acc.discord_id)));
            return {
              id: String(acc.id || acc.discord_id),
              db_id: acc.id,
              discord_id: acc.discord_id,
              name: acc.discord_username || 'Discord User',
              initials: (acc.discord_username || 'DU').slice(0, 2).toUpperCase(),
              main: Boolean(acc.is_active || acc.account_type === 'main' || acc.main),
              avatar: acc.discord_avatar || acc.avatar || '',
              avatar_decoration: acc.avatar_decoration || '',
              banner: acc.banner || '',
              profile_effect: acc.profile_effect || '',
              profile_effect_data: acc.profile_effect_data || null,
              has_token: Boolean(acc.has_token),
              nitro: true,
              ping: state.ping || 18,
              botOn: cur ? cur.botOn : Boolean(acc.is_running || acc.bot_enabled),
              prefix: cur ? cur.prefix : ((acc.bot_prefix !== undefined && acc.bot_prefix !== null) ? acc.bot_prefix : ''),
              servers: cur ? cur.servers : 0,
              presenceTarget: true
            };
          });

          if (SERVER_CONTEXT.hasToken && SERVER_CONTEXT.discordUsername) {
            const exists = mapped.some(m => m.name === SERVER_CONTEXT.discordUsername || (SERVER_CONTEXT.discordId && m.discord_id === SERVER_CONTEXT.discordId));
            if (!exists) {
              mapped.unshift({
                id: SERVER_CONTEXT.discordId || 'main',
                db_id: 'main',
                discord_id: SERVER_CONTEXT.discordId,
                name: SERVER_CONTEXT.discordUsername,
                initials: SERVER_CONTEXT.initials || 'DU',
                main: true,
                avatar: SERVER_CONTEXT.discordAvatar || '',
                avatar_decoration: SERVER_CONTEXT.avatarDecoration || '',
                banner: SERVER_CONTEXT.banner || '',
                profile_effect_data: SERVER_CONTEXT.profileEffectData,
                has_token: true,
                nitro: true,
                ping: 18,
                botOn: false,
                prefix: '',
                servers: 0,
                presenceTarget: true
              });
            }
          }

          state.accounts = mapped;
          renderAll();
          if (mapped.length > 0) {
            if (!state._loadedMyProfOnce) {
              state._loadedMyProfOnce = true;
              syncMyDiscordDockProfile();
            }
          }
        }
      } catch (err) {
        console.warn('Sync accounts note:', err);
      }
    }

    async function syncRealInbox() {
      try {
        if (!_apiSessionReady || _apiSessionRedirecting || !location.protocol.startsWith('http')) return;
        const mainAcc = getMainAccount();
        if (!accountHasDiscordToken(mainAcc)) return;
        const accParam = mainAcc ? `?account_id=${encodeURIComponent(mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id))}` : '';
        const res = await fetch('/api/discord/inbox' + accParam);
        if (handleApiUnauthorized(res)) return;
        const data = await res.json();
        if (data && data.success && Array.isArray(data.conversations)) {
          state.guilds = Array.isArray(data.guilds) ? data.guilds : [];
          state.guildFolders = Array.isArray(data.guild_folders) ? data.guild_folders : [];
          state.guildsCount = data.guilds_count || state.guilds.length || 0;
          const badge = document.getElementById('inbox-guilds-badge');
          if (badge) badge.textContent = `${state.guildsCount} Servers`;
          state.inbox = data.conversations.map((c, idx) => ({
            id: String(c.channel_id || c.id || idx + 1),
            recipientId: c.recipient_id || '',
            type: c.type || 'dm',
            from: c.name || c.recipient_name || 'Discord User',
            avatar: c.avatar || '',
            decoration: c.decoration || '',
            nameplate: c.nameplate || '',
            nameplateVideo: c.nameplate_video || '',
            clanTag: c.clan_tag || '',
            clanBadgeUrl: c.clan_badge_url || '',
            bot: Boolean(c.bot),
            system: Boolean(c.system),
            status: c.status || 'offline',
            mobile: Boolean(c.mobile),
            activity: c.activity || '',
            activityType: c.activity_type || '',
            activityEmoji: c.activity_emoji || '',
            initials: (c.name || 'DU').slice(0, 2).toUpperCase(),
            time: c.last_time || '',
            lastMessageId: c.last_message_id || '',
            recipientsCount: c.recipients_count || 1,
            unread: Boolean(c.unread),
            preview: c.activity || (c.type === 'group' ? `${c.recipients_count || 2} thành viên` : ''),
            messages: []
          }));
          if (data.me && data.me.id) {
            state.myDiscordProfile = { ...(state.myDiscordProfile || {}), ...data.me };
            applyMyDockBranding(state.myDiscordProfile);
          }
          if (!state._loadedMyProfOnce) {
            state._loadedMyProfOnce = true;
            syncMyDiscordDockProfile();
          }
          if (state.inbox.length > 0 && (!state.activeInboxId || !state.inbox.some(m => String(m.id) === String(state.activeInboxId)))) {
            state.activeInboxId = state.inbox[0].id;
          }
          renderInboxRail();
          renderInbox();
          initDiscordRealtimeStream();
        }
      } catch (e) {
        console.warn('Sync inbox note:', e);
      }
    }

    window.addEventListener('DOMContentLoaded', () => {

      // Fetch real accounts, real inbox and live userbot status from backend
      syncAccountsFromBackend().then(() => {
        if (!_apiSessionReady || _apiSessionRedirecting) return;
        syncRealInbox();
        syncUserbotStatus();
        syncRpcGatewayStatus();
        syncSniperStatus();
        refreshDiscordLiteVoiceStatus();
        refreshUserbotLogs();
      });
      setInterval(() => { if (!document.hidden) syncUserbotStatus(); }, 10000);
      setInterval(() => { if (!document.hidden) syncRpcGatewayStatus(); }, 10000);
      setInterval(() => { if (!document.hidden) syncSniperStatus(); }, 15000);
      setInterval(() => {
        if (!document.hidden && state.workspace === 'userbot') refreshUserbotLogs();
      }, 15000);
      setInterval(pollActiveInboxChannel, 2500);
      initDraggableLiquidNav();
      initLiquidNavScrub();
      initInboxDragDropPaste();
      window.addEventListener('resize', () => {
        if (window.innerWidth > 639) toggleInboxMobileSidebar(false);
      });

      initSoundboardVisualizer();
      renderSoundboardPads();
      appendQuestLog('[READY] Discord Quest Auto-Completer Engine v5.8');
      appendQuestLog('[READY] Hệ thống cuốn chiếu chống 429 sẵn sàng. Bấm "Chạy Auto Quest" để khởi động.');
      appendSniperLog('[INIT] Gateway Radar 0.05s loaded — chờ lệnh kích hoạt.');

      // Mount Discord 1:1 Simulator into Overview
      mountSimulator('slot-preview-overview');
      setWorkspace('overview');
      setPresenceTab('custom');
      setAutomationTab('quest');

      // Live clocks & timers
      updateClock();
      setInterval(updateClock, 1000);
      setInterval(updateGatewayPing, 2400);
      setInterval(updateRpcElapsedTimer, 1000);

      // Shift-key tracker for Discord Shift-hold Message Action Bar + Global shortcuts
      const _syncShiftKeyClass = (ev) => {
        if (document.body) document.body.classList.toggle('dc-shift-held', Boolean(ev && ev.shiftKey));
      };
      window.addEventListener('keydown', _syncShiftKeyClass);
      window.addEventListener('keyup', _syncShiftKeyClass);
      window.addEventListener('blur', () => {
        if (document.body) document.body.classList.remove('dc-shift-held');
      });

      // Global keyboard navigation
      window.addEventListener('keydown', (e) => {
        // Ctrl+K / Cmd+K Command Palette
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          openCmdPalette();
          return;
        }
        if (e.key === 'Escape') {
          closeImageLightbox();
          closeCmdPalette();
          closeTokenDrawer();
          if (typeof closeDiscordProfileEditorModal === 'function') closeDiscordProfileEditorModal();
          return;
        }
        // Ignore shortcuts when typing inside inputs
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        // 1-6 workspace switching
        const wsMap = { '1': 'overview', '2': 'presence', '3': 'userbot', '4': 'voice', '5': 'automation', '6': 'vault' };
        if (wsMap[e.key]) {
          setWorkspace(wsMap[e.key]);
        }
      });

      renderAll();
    });

    /* ---------- HELPER: ACTIVE MAIN ACCOUNT ---------- */
    function getMainAccount() {
      return state.accounts.find((a) => a.main) || state.accounts[0] || null;
    }

    let _lucideRafPending = false;
    function refreshIcons() {
      if (!window.lucide || _lucideRafPending) return;
      _lucideRafPending = true;
      requestAnimationFrame(() => {
        _lucideRafPending = false;
        try { lucide.createIcons(); } catch (err) { }
      });
    }

    /* ---------- WORKSPACE NAVIGATION ---------- */
    function mountSimulator(slotId) {
      const card = document.getElementById('discord-live-card');
      const slot = document.getElementById(slotId);
      if (card && slot) slot.appendChild(card);
    }

    function setWorkspace(ws) {
      state.workspace = ws;
      if (ws !== 'vault') toggleInboxMobileSidebar(false);
      const allWs = ['overview', 'presence', 'userbot', 'voice', 'automation', 'vault'];
      allWs.forEach((id) => {
        document.getElementById(`ws-${id}`).classList.toggle('hidden', id !== ws);
      });

      // Highlight top segmented nav pill + smoothly glide #nav-liquid-pill
      document.querySelectorAll('.ws-tab').forEach((btn) => {
        const active = btn.dataset.ws === ws;
        btn.className = active
          ? 'ws-tab relative z-10 px-3 py-1.5 rounded-full text-[12px] font-semibold whitespace-nowrap flex items-center gap-1.5 transition-colors text-ink'
          : 'ws-tab relative z-10 px-3 py-1.5 rounded-full text-[12px] font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors text-zinc-400 hover:text-ink';
      });
      requestAnimationFrame(() => positionNavLiquidPill(ws));

      // Full-viewport lock for Discord Lite (vault) + Floating Liquid Glass Header visibility
      const bodyEl = document.getElementById('studio-body');
      const mainEl = document.getElementById('studio-main');
      const footerEl = document.getElementById('studio-footer');
      const brandPill = document.getElementById('header-brand-pill');
      if (bodyEl) {
        bodyEl.classList.toggle('h-screen', ws === 'vault');
        bodyEl.classList.toggle('overflow-hidden', ws === 'vault');
        bodyEl.classList.toggle('pb-10', ws !== 'vault');
      }
      if (mainEl) {
        mainEl.className = ws === 'vault'
          ? 'flex-1 w-full max-w-none mx-auto p-0 overflow-hidden transition-all'
          : 'flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 pt-6 pb-12 transition-all';
      }
      if (brandPill) brandPill.classList.toggle('hidden', ws === 'vault');
      if (footerEl) footerEl.classList.toggle('hidden', ws === 'vault');
      const fabBtn = document.getElementById('floating-ai-btn');
      if (fabBtn) fabBtn.classList.toggle('hidden', ws === 'vault');

      // Mount shared 1:1 Discord Simulator into Overview or Presence Studio
      if (ws === 'overview') mountSimulator('slot-preview-overview');
      if (ws === 'presence') mountSimulator('slot-preview-presence');
      if (ws === 'userbot') {
        syncUserbotStatus();
        refreshUserbotLogs();
      }
      if (ws === 'vault') {
        refreshDiscordLiteVoiceStatus();
      }
      if (typeof refreshAiWorkspaceTag === 'function') refreshAiWorkspaceTag();

      renderAll();
    }

    function jumpTo(ws, subTab) {
      setWorkspace(ws);
      if (ws === 'presence' && subTab) setPresenceTab(subTab);
      if (ws === 'automation' && subTab) setAutomationTab(subTab);
    }

    function handleOverviewPrimaryCta() {
      if (state.accounts.length === 0) {
        openTokenDrawer();
      } else {
        setWorkspace('presence');
      }
    }

