    /* ---------- SERVER HEADER/RIGHT-CLICK CONTEXT MENU, SERVER SETTINGS & CHANNEL SETTINGS ---------- */
    let _menuTargetGuildId = '';
    function _getGuildPermFlags(guildId) {
      const g = (state.guilds || []).find(x => String(x.id) === String(guildId));
      if (!g) return { guild: null, isAdmin: false, canManageGuild: false, canManageChannels: false, owner: false };
      return {
        guild: g,
        owner: Boolean(g.owner),
        isAdmin: Boolean(g.is_admin || g.owner),
        canManageGuild: Boolean(g.can_manage_guild || g.is_admin || g.owner),
        canManageChannels: Boolean(g.can_manage_channels || g.is_admin || g.owner),
      };
    }

    function openServerContextMenu(guildId, ev, origin = 'rail') {
      if (ev) { ev.preventDefault(); ev.stopPropagation(); }
      const gid = String(guildId || state.activeGuildId || '');
      if (!gid) return;
      _menuTargetGuildId = gid;
      const menu = document.getElementById('dc-server-context-menu');
      const itemsBox = document.getElementById('dc-server-menu-items');
      const subBox = document.getElementById('dc-server-settings-submenu');
      if (!menu || !itemsBox) return;

      const perm = _getGuildPermFlags(gid);
      const isMuted = Boolean(state.mutedGuilds[gid]);
      const hideMuted = Boolean(state.hideMutedChannels[gid]);
      itemsBox.innerHTML = `
        <button type="button" onclick="readAllDiscord('guilds'); closeServerContextMenu()" class="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#5865F2] text-left flex items-center justify-between text-[#B5BAC1] hover:text-white"><span>Đánh Dấu Đã Đọc</span></button>
        <div class="my-1 border-t border-white/[0.06]"></div>
        <button type="button" onclick="closeServerContextMenu(); selectInboxGuild('${escapeHtmlAi(gid)}').then(()=>openVoiceInviteModal())" class="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#5865F2] text-left font-medium text-[#DBDEE1] hover:text-white">Mời Vào Máy Chủ</button>
        <div class="my-1 border-t border-white/[0.06]"></div>
        <button type="button" onclick="toggleGuildMute('${escapeHtmlAi(gid)}')" class="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#5865F2] text-left text-[#DBDEE1] hover:text-white">${isMuted ? 'Bỏ tắt âm Máy chủ' : 'Tắt âm Máy chủ'}</button>
        <label class="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#5865F2] flex items-center justify-between cursor-pointer text-[#DBDEE1] hover:text-white">
          <span>Ẩn Các Kênh Bị Tắt Âm</span>
          <input type="checkbox" ${hideMuted ? 'checked' : ''} onchange="state.hideMutedChannels['${escapeHtmlAi(gid)}']=this.checked; closeServerContextMenu(); renderGuildChannelsList();" class="w-4 h-4 accent-[#5865F2]" />
        </label>
        <div class="my-1 border-t border-white/[0.06]"></div>
        <div onmouseenter="showServerSettingsSubmenu('${escapeHtmlAi(gid)}', this)" onclick="showServerSettingsSubmenu('${escapeHtmlAi(gid)}', this)"
          class="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#5865F2] flex items-center justify-between text-[#DBDEE1] hover:text-white cursor-pointer">
          <span class="flex items-center gap-1.5"><span>Cài đặt máy chủ</span>${perm.canManageGuild ? '' : '<i data-lucide="lock" class="w-3 h-3 opacity-65"></i>'}</span>
          <i data-lucide="chevron-right" class="w-4 h-4 shrink-0"></i>
        </div>
        <button type="button" onclick="closeServerContextMenu(); openDiscordProfileEditorModal()" class="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#5865F2] text-left text-[#DBDEE1] hover:text-white">Chỉnh Sửa Hồ Sơ Theo Máy Chủ</button>
        ${perm.canManageChannels ? `
        <div class="my-1 border-t border-white/[0.06]"></div>
        <button type="button" onclick="closeServerContextMenu(); openCreateChannelModal(0, '', '${escapeHtmlAi(gid)}')" class="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#5865F2] text-left text-[#DBDEE1] hover:text-white">Tạo kênh</button>
        <button type="button" onclick="closeServerContextMenu(); openCreateChannelModal(4, '', '${escapeHtmlAi(gid)}')" class="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#5865F2] text-left text-[#DBDEE1] hover:text-white">Tạo Danh Mục</button>
        <button type="button" onclick="closeServerContextMenu(); selectInboxGuild('${escapeHtmlAi(gid)}').then(()=>openGuildEventsModal())" class="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#5865F2] text-left text-[#DBDEE1] hover:text-white">Tạo Sự kiện</button>` : ''}
        <div class="my-1 border-t border-white/[0.06]"></div>
        <button type="button" onclick="navigator.clipboard?.writeText('${escapeHtmlAi(gid)}'); showToast('Đã sao chép ID Máy chủ: ${escapeHtmlAi(gid)}'); closeServerContextMenu()" class="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#5865F2] text-left flex items-center justify-between text-[#DBDEE1] hover:text-white"><span>Sao Chép ID Máy Chủ</span><span class="px-1 rounded border border-current text-[9px] font-bold">ID</span></button>
        ${!perm.owner ? `<button type="button" onclick="leaveActiveGuildMenu('${escapeHtmlAi(gid)}')" class="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#DA373C] text-left text-[#F23F43] hover:text-white font-semibold">Rời Máy Chủ</button>` : ''}`;

      if (subBox) subBox.classList.add('hidden');
      menu.classList.remove('hidden');
      let x = (ev && ev.clientX) ? ev.clientX : 84;
      let y = (ev && ev.clientY) ? ev.clientY : 80;
      if (origin === 'header' && ev?.currentTarget) {
        const rect = ev.currentTarget.getBoundingClientRect();
        x = rect.left;
        y = rect.bottom + 6;
      }
      menu.style.left = `${Math.min(window.innerWidth - 260, Math.max(12, Math.round(x)))}px`;
      menu.style.top = `${Math.min(window.innerHeight - 380, Math.max(48, Math.round(y)))}px`;
      refreshIcons();
    }

    function showServerSettingsSubmenu(guildId, rowEl) {
      const subBox = document.getElementById('dc-server-settings-submenu');
      if (!subBox || !rowEl) return;
      const gid = String(guildId || _menuTargetGuildId);
      const perm = _getGuildPermFlags(gid);
      const subItems = [
        ['profile', 'Hồ Sơ Máy Chủ'],
        ['engagement', 'Tương Tác'],
        ['boosts', 'Đặc Quyền Nâng Cấp'],
        ['emojis', 'Emoji'],
        ['stickers', 'Sticker'],
        ['soundboard', 'Biểu Cảm Tiếng'],
        ['members', 'Thành viên'],
        ['roles', 'Vai trò'],
        ['invites', 'Lời mời'],
        ['safety', 'Thiết lập An toàn'],
        ['audit', 'Nhật Ký Chỉnh Sửa'],
        ['bans', 'Chặn'],
      ];
      subBox.innerHTML = (perm.canManageGuild ? '' : '<div class="px-2 py-1 text-[11px] text-[#F59E0B] border-b border-white/[0.06] mb-1">Chế độ Xem (Cần quyền Quản trị)</div>') +
        subItems.map(([tab, label]) => `
          <button type="button" onclick="closeServerContextMenu(); openGuildSettingsModal('${escapeHtmlAi(gid)}', '${tab}')"
            class="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#5865F2] text-left text-[#DBDEE1] hover:text-white">${label}</button>`).join('');
      const r = rowEl.getBoundingClientRect();
      const leftPos = (r.right + 230 < window.innerWidth) ? r.right + 4 : Math.max(8, r.left - 228);
      subBox.style.left = `${Math.round(leftPos)}px`;
      subBox.style.top = `${Math.min(window.innerHeight - 360, Math.max(48, Math.round(r.top - 10)))}px`;
      subBox.classList.remove('hidden');
    }

    function closeServerContextMenu() {
      document.getElementById('dc-server-context-menu')?.classList.add('hidden');
      document.getElementById('dc-server-settings-submenu')?.classList.add('hidden');
    }
    document.addEventListener('click', () => closeServerContextMenu());

    function toggleGuildMute(gid) {
      state.mutedGuilds[String(gid)] = !state.mutedGuilds[String(gid)];
      showToast(state.mutedGuilds[String(gid)] ? 'Đã tắt âm máy chủ này' : 'Đã bỏ tắt âm máy chủ');
      closeServerContextMenu();
    }

    async function leaveActiveGuildMenu(gid) {
      closeServerContextMenu();
      const perm = _getGuildPermFlags(gid);
      if (!confirm(`Bạn chắc chắn muốn rời máy chủ "${perm.guild?.name || gid}"?`)) return;
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/guild_leave/${encodeURIComponent(gid)}?account_id=${encodeURIComponent(accIdParam)}`, { method: 'DELETE' });
        const d = await res.json();
        if (d && d.success) {
          showToast('Đã rời máy chủ.');
          state.activeGuildId = null;
          await syncRealInbox();
        } else showToast((d && d.message) || 'Không thể rời máy chủ');
      } catch (e) { }
    }

    let _gsActiveData = null;
    let _gsGuildId = '';
    let _gsBannerBg = 'linear-gradient(135deg,#F8FAFC,#E2E8F0)';
    const GS_BANNER_SWATCHES = [
      'linear-gradient(135deg,#F8FAFC,#CBD5E1)',
      'linear-gradient(135deg,#EC4899,#F43F5E)',
      'linear-gradient(135deg,#EF4444,#DC2626)',
      'linear-gradient(135deg,#F97316,#EA580C)',
      'linear-gradient(135deg,#FACC15,#EAB308)',
      'linear-gradient(135deg,#8B5CF6,#6D28D9)',
      'linear-gradient(135deg,#38BDF8,#2563EB)',
      'linear-gradient(135deg,#2DD4BF,#0D9488)',
      'linear-gradient(135deg,#65A30D,#3F6212)',
      'linear-gradient(135deg,#3F3F46,#18181B)',
    ];

    async function openGuildSettingsModal(guildId, tab = 'profile') {
      const gid = String(guildId || state.activeGuildId || '');
      if (!gid) return;
      _gsGuildId = gid;
      const modal = document.getElementById('dc-guild-settings-modal');
      const perm = _getGuildPermFlags(gid);
      document.getElementById('gs-sidebar-title').textContent = (perm.guild?.name || 'MÁY CHỦ').toUpperCase();
      document.getElementById('gs-admin-banner').classList.toggle('hidden', perm.canManageGuild);
      if (modal) modal.classList.remove('hidden');
      _gsActiveData = { guild: perm.guild || { id: gid, name: 'Server' }, invites: [], bans: [], audit_logs: [] };
      setGuildSettingsTab(tab);
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/guild_settings/${encodeURIComponent(gid)}?account_id=${encodeURIComponent(accIdParam)}`);
        const data = await res.json();
        if (data && data.success) {
          _gsActiveData = data;
          if (data.guild?.name) document.getElementById('gs-sidebar-title').textContent = data.guild.name.toUpperCase();
          setGuildSettingsTab(tab);
        }
      } catch (e) { }
    }

    let _gsSettingsAssetRequest = 0;
    let _gsActiveTab = '';

    async function loadGuildSettingsAssets(tab) {
      const requestId = ++_gsSettingsAssetRequest;
      const guildId = _gsGuildId;
      const body = document.getElementById('gs-tab-body');
      const mainAcc = getMainAccount();
      const accountId = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const query = `guild_id=${encodeURIComponent(guildId)}&account_id=${encodeURIComponent(accountId)}`;
      const endpoint = tab === 'emojis'
        ? `/api/discord/emojis?${query}`
        : tab === 'stickers'
          ? `/api/discord/stickers?${query}`
          : `/api/discord/soundboard?${query}`;
      try {
        const response = await fetch(endpoint);
        const data = await response.json();
        if (requestId !== _gsSettingsAssetRequest || _gsActiveTab !== tab || _gsGuildId !== guildId) return;
        if (!response.ok || !data.success) throw new Error(data.message || `Không thể tải dữ liệu ${tab}.`);

        if (tab === 'emojis') {
          const emojis = Array.isArray(data.emojis) ? data.emojis : [];
          body.innerHTML = `
            <h3 class="text-[20px] font-bold text-white mb-4">Emoji (${emojis.length})</h3>
            ${emojis.length ? `<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">${emojis.map(emoji => `
              <div class="min-w-0 p-3 rounded-lg bg-[#2B2D31] border border-white/[0.06] flex items-center gap-2.5" title="${escapeHtmlAi(emoji.code || '')}">
                <img src="${escapeHtmlAi(emoji.url)}" alt="${escapeHtmlAi(emoji.name)}" class="w-10 h-10 object-contain shrink-0" loading="lazy" />
                <span class="min-w-0">
                  <span class="block text-[12.5px] font-semibold text-white truncate">:${escapeHtmlAi(emoji.name)}:</span>
                  <span class="block text-[10.5px] text-[#949BA4]">${emoji.animated ? 'Động' : 'Tĩnh'}</span>
                </span>
              </div>`).join('')}</div>` : '<div class="p-4 rounded-lg bg-[#2B2D31] text-[13px] text-[#B5BAC1]">Máy chủ chưa có Emoji.</div>'}`;
        } else if (tab === 'stickers') {
          const pack = (data.packs || []).find(item => String(item.guild_id || '') === String(guildId));
          const stickers = pack && Array.isArray(pack.stickers) ? pack.stickers : [];
          body.innerHTML = `
            <h3 class="text-[20px] font-bold text-white mb-4">Sticker (${stickers.length})</h3>
            ${stickers.length ? `<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">${stickers.map(sticker => `
              <div class="min-w-0 p-3 rounded-lg bg-[#2B2D31] border border-white/[0.06] flex flex-col items-center gap-2" title="${escapeHtmlAi(sticker.name)}">
                <img src="${escapeHtmlAi(sticker.url)}" alt="${escapeHtmlAi(sticker.name)}" class="w-20 h-20 object-contain" loading="lazy" />
                <span class="w-full text-center text-[12px] font-semibold text-white truncate">${escapeHtmlAi(sticker.name)}</span>
                ${(sticker.format_type === 3 || sticker.format_type === 4) ? '<span class="text-[10px] text-[#949BA4]">Động</span>' : ''}
              </div>`).join('')}</div>` : '<div class="p-4 rounded-lg bg-[#2B2D31] text-[13px] text-[#B5BAC1]">Máy chủ chưa có Sticker.</div>'}`;
        } else {
          const sounds = Array.isArray(data.guild_sounds) ? data.guild_sounds : [];
          body.innerHTML = `
            <h3 class="text-[20px] font-bold text-white mb-4">Biểu Cảm Tiếng (${sounds.length})</h3>
            ${sounds.length ? `<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">${sounds.map(sound => `
              <div class="p-3 rounded-lg bg-[#2B2D31] border border-white/[0.06] flex items-center gap-2">
                <span class="text-2xl">${escapeHtmlAi(sound.emoji_name || '🔊')}</span>
                <span class="text-[12.5px] font-semibold text-white truncate">${escapeHtmlAi(sound.name)}</span>
              </div>`).join('')}</div>` : '<div class="p-4 rounded-lg bg-[#2B2D31] text-[13px] text-[#B5BAC1]">Máy chủ chưa có Biểu Cảm Tiếng.</div>'}`;
        }
      } catch (error) {
        if (requestId !== _gsSettingsAssetRequest || _gsActiveTab !== tab || _gsGuildId !== guildId) return;
        body.innerHTML = `<h3 class="text-[20px] font-bold text-white mb-4">${tab === 'emojis' ? 'Emoji' : (tab === 'stickers' ? 'Sticker' : 'Biểu Cảm Tiếng')}</h3>
          <div class="p-4 rounded-lg bg-[#2B2D31] text-[13px] text-rose">${escapeHtmlAi(error.message || 'Không thể tải dữ liệu máy chủ.')}</div>`;
      }
      refreshIcons();
    }

    function closeGuildSettingsModal() {
      document.getElementById('dc-guild-settings-modal')?.classList.add('hidden');
    }

    function selectGuildBannerSwatch(bg) {
      _gsBannerBg = bg;
      const pv = document.getElementById('gs-preview-banner');
      if (pv) pv.style.background = bg;
    }

    function setGuildSettingsTab(tab) {
      _gsActiveTab = tab;
      document.querySelectorAll('.gs-tab-btn').forEach(b => {
        const on = b.dataset.gtab === tab;
        b.classList.toggle('bg-[#404249]', on);
        b.classList.toggle('text-white', on);
        b.classList.toggle('font-medium', on);
        b.classList.toggle('text-[#B5BAC1]', !on);
      });
      const body = document.getElementById('gs-tab-body');
      if (!body) return;
      const d = _gsActiveData || { guild: {}, invites: [], bans: [], audit_logs: [] };
      const g = d.guild || {};
      const perm = _getGuildPermFlags(_gsGuildId);
      const roAttr = perm.canManageGuild ? '' : 'disabled';

      if (tab === 'profile') {
        const gInit = (g.name || 'S').slice(0, 2).toUpperCase();
        body.innerHTML = `
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div class="lg:col-span-7 space-y-6">
              <div>
                <h3 class="text-[20px] font-bold text-white">Hồ Sơ Máy Chủ</h3>
                <p class="text-[13px] text-[#B5BAC1] mt-1">Tùy chỉnh cách máy chủ của bạn xuất hiện trong liên kết mời và tin nhắn Kênh Thông Báo.</p>
              </div>
              <div>
                <label class="block text-[13px] font-semibold text-white mb-1.5">Tên</label>
                <input id="gs-name-input" ${roAttr} type="text" value="${escapeHtmlAi(g.name || '')}" oninput="const el=document.getElementById('gs-preview-name'); if(el) el.textContent=this.value;"
                  class="w-full h-10 px-3 rounded-[6px] bg-[#1E1F22] border border-white/[0.08] text-white text-[14px] focus:outline-none focus:border-[#5865F2]" />
              </div>
              <div class="border-t border-white/[0.06] pt-4 space-y-2">
                <div class="text-[14px] font-bold text-white">Biểu tượng</div>
                <p class="text-[12px] text-[#949BA4]">Chúng tôi khuyến nghị sử dụng hình ảnh có kích thước tối thiểu 512x512.</p>
                <div class="flex items-center gap-2 pt-1">
                  <button type="button" ${roAttr} onclick="showToast('Chọn ảnh biểu tượng 512x512')" class="px-4 h-9 rounded-[6px] bg-[#5865F2] hover:bg-[#4752C4] disabled:opacity-45 text-white text-[13px] font-semibold">Thay Đổi Biểu Tượng Máy Chủ</button>
                </div>
              </div>
              <div class="border-t border-white/[0.06] pt-4 space-y-2.5">
                <div class="text-[14px] font-bold text-white">Biểu Ngữ</div>
                <div class="grid grid-cols-5 gap-2">
                  ${GS_BANNER_SWATCHES.map(sw => `<button type="button" onclick="selectGuildBannerSwatch('${sw}')" class="h-11 rounded-[8px] border border-white/15 hover:scale-105 transition-transform" style="background:${sw};"></button>`).join('')}
                </div>
              </div>
              <div>
                <label class="block text-[13px] font-semibold text-white mb-1.5">Mô tả</label>
                <textarea id="gs-desc-input" ${roAttr} rows="3" class="w-full p-3 rounded-[6px] bg-[#1E1F22] border border-white/[0.08] text-white text-[13.5px] resize-none" placeholder="Cho mọi người biết thêm về máy chủ...">${escapeHtmlAi(g.description || '')}</textarea>
              </div>
              ${perm.canManageGuild ? `<button type="button" onclick="saveGuildSettings()" class="px-5 h-9 rounded-[6px] bg-[#248046] hover:bg-[#1A6334] text-white text-[13px] font-semibold">Lưu Thay Đổi Máy Chủ</button>` : ''}
            </div>

            <!-- Right 1:1 Server Profile Preview Card (Ảnh 9/10) -->
            <div class="lg:col-span-5">
              <div class="rounded-[12px] overflow-hidden bg-[#232428] border border-white/[0.08] shadow-xl">
                <div id="gs-preview-banner" class="h-24 w-full" style="background:${g.banner ? `url('${g.banner}') center/cover` : _gsBannerBg};"></div>
                <div class="px-4 pb-4 -mt-8 relative">
                  <div class="w-16 h-16 rounded-2xl bg-[#313338] border-4 border-[#232428] overflow-hidden flex items-center justify-center text-lg font-bold text-white mb-2">
                    ${g.icon ? `<img src="${escapeHtmlAi(g.icon)}" class="w-full h-full object-cover" />` : gInit}
                  </div>
                  <div id="gs-preview-name" class="text-[17px] font-bold text-white">${escapeHtmlAi(g.name || 'Server')}</div>
                  <div class="text-[12px] text-[#B5BAC1] flex items-center gap-3 mt-1">
                    <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#23A55A]"></span>${Number(g.approximate_presence_count || 1)} Trực tuyến</span>
                    <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#80848E]"></span>${Number(g.approximate_member_count || (state.guildMembers || []).length || 1)} thành viên</span>
                  </div>
                </div>
              </div>
            </div>
          </div>`;
      } else if (tab === 'roles') {
        const roles = state.guildRoles || [];
        if (!window._gsSelectedRoleId && roles.length) window._gsSelectedRoleId = String(roles[0].id);
        const selRole = roles.find(r => String(r.id) === String(window._gsSelectedRoleId)) || roles[0] || null;
        const canEditRole = perm.canManageRoles || perm.isAdmin;
        const rolePermBits = BigInt((selRole && selRole.permissions) || '0');
        const rolePermsList = [
          { bit: 3, name: 'Quản Trị Viên (Administrator)' },
          { bit: 5, name: 'Quản Lý Máy Chủ (Manage Server)' },
          { bit: 28, name: 'Quản Lý Vai Trò (Manage Roles)' },
          { bit: 4, name: 'Quản Lý Kênh (Manage Channels)' },
          { bit: 1, name: 'Đuổi Thành Viên (Kick Members)' },
          { bit: 2, name: 'Chặn Thành Viên (Ban Members)' },
          { bit: 40, name: 'Hạn Chế Thành Viên (Timeout)' },
          { bit: 10, name: 'Xem Kênh (View Channels)' },
          { bit: 11, name: 'Gửi Tin Nhắn (Send Messages)' },
          { bit: 13, name: 'Quản Lý Tin Nhắn (Manage Messages)' },
          { bit: 17, name: 'Đề Cập @everyone / @here' },
          { bit: 20, name: 'Kết Nối Thoại (Connect)' },
          { bit: 21, name: 'Nói (Speak)' },
        ];
        body.innerHTML = `
          <div class="flex items-center justify-between">
            <div>
              <h3 class="text-[20px] font-bold text-white">Vai Trò (${roles.length})</h3>
              <p class="text-[12.5px] text-[#B5BAC1]">Sử dụng vai trò để phân nhóm thành viên và chỉ định quyền hạn.</p>
            </div>
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div class="lg:col-span-4 rounded-xl bg-[#2B2D31] border border-white/[0.06] p-2.5 space-y-1 max-h-[520px] overflow-y-auto dc-scrollbar">
              ${roles.map(r => {
                const on = selRole && String(r.id) === String(selRole.id);
                const rc = (r.color && r.color !== '#000000') ? r.color : '#99AAB5';
                return `<button type="button" onclick="window._gsSelectedRoleId='${escapeHtmlAi(r.id)}'; setGuildSettingsTab('roles');"
                  class="w-full px-2.5 h-8 rounded-[6px] text-left flex items-center justify-between gap-2 text-[13px] ${on ? 'bg-[#404249] text-white font-semibold' : 'text-[#B5BAC1] hover:bg-[#35373C] hover:text-white'}">
                  <span class="flex items-center gap-2 min-w-0"><span class="w-3 h-3 rounded-full shrink-0" style="background:${escapeHtmlAi(rc)};"></span><span class="truncate">${escapeHtmlAi(r.name)}</span></span>
                  <span class="text-[10px] text-[#949BA4] shrink-0">${r.hoist ? 'Hoist' : ''}</span>
                </button>`;
              }).join('') || '<div class="text-[#949BA4] p-2">Không có vai trò nào.</div>'}
            </div>
            ${selRole ? `
            <div class="lg:col-span-8 rounded-xl bg-[#2B2D31] border border-white/[0.06] p-4 space-y-4">
              <div class="flex items-center justify-between border-b border-white/[0.06] pb-3">
                <div class="font-bold text-[15px] text-white">Chỉnh Sửa Vai Trò — ${escapeHtmlAi(selRole.name)}</div>
                ${canEditRole ? `<button type="button" onclick="saveSelectedGuildRole('${escapeHtmlAi(selRole.id)}')" class="px-4 h-8 rounded-[6px] bg-[#248046] hover:bg-[#1A6334] text-white text-[12.5px] font-semibold">Lưu Vai Trò</button>` : `<span class="text-[11px] text-[#949BA4]">Chỉ xem</span>`}
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-[11px] font-bold uppercase text-[#B5BAC1] mb-1">Tên Vai Trò</label>
                  <input id="gs-role-name" ${canEditRole ? '' : 'disabled'} type="text" value="${escapeHtmlAi(selRole.name)}" class="w-full h-9 px-3 rounded bg-[#1E1F22] border border-white/10 text-white text-[13px]" />
                </div>
                <div>
                  <label class="block text-[11px] font-bold uppercase text-[#B5BAC1] mb-1">Màu Vai Trò</label>
                  <input id="gs-role-color" ${canEditRole ? '' : 'disabled'} type="color" value="${escapeHtmlAi((selRole.color && selRole.color !== '#000000') ? selRole.color : '#99AAB5')}" class="w-full h-9 px-1 rounded bg-[#1E1F22] border border-white/10 cursor-pointer" />
                </div>
              </div>
              <div class="flex flex-wrap gap-4 text-[13px]">
                <label class="flex items-center gap-2 cursor-pointer"><input id="gs-role-hoist" ${canEditRole ? '' : 'disabled'} type="checkbox" ${selRole.hoist ? 'checked' : ''} class="w-4 h-4 accent-[#5865F2]" /><span>Hiển thị riêng biệt trên danh sách thành viên</span></label>
                <label class="flex items-center gap-2 cursor-pointer"><input id="gs-role-mention" ${canEditRole ? '' : 'disabled'} type="checkbox" ${selRole.mentionable ? 'checked' : ''} class="w-4 h-4 accent-[#5865F2]" /><span>Cho phép @đề cập vai trò này</span></label>
              </div>
              <div class="border-t border-white/[0.06] pt-3 space-y-2 max-h-[280px] overflow-y-auto dc-scrollbar">
                <div class="text-[11px] font-bold uppercase tracking-wider text-[#949BA4]">Quyền Hạn Cốt Lõi</div>
                ${rolePermsList.map(rp => {
                  const hasBit = (rolePermBits & (1n << BigInt(rp.bit))) !== 0n;
                  return `<label class="flex items-center justify-between p-2 rounded-lg bg-[#1E1F22]/70 cursor-pointer text-[13px]">
                    <span class="text-white">${escapeHtmlAi(rp.name)}</span>
                    <input type="checkbox" data-role-perm-bit="${rp.bit}" ${canEditRole ? '' : 'disabled'} ${hasBit ? 'checked' : ''} class="gs-role-perm-cb w-4 h-4 accent-[#23A55A]" />
                  </label>`;
                }).join('')}
              </div>
            </div>` : ''}
          </div>`;
      } else if (tab === 'members') {
        const mbs = state.guildMembers || [];
        const q = (window._gsMemberQuery || '').trim().toLowerCase();
        const filtered = q ? mbs.filter(m => (m.name || '').toLowerCase().includes(q) || String(m.id || '').includes(q)) : mbs;
        const canMod = perm.canKick || perm.canBan || perm.isAdmin;
        body.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="text-[20px] font-bold text-white">Thành Viên (${mbs.length})</h3>
            <input type="text" value="${escapeHtmlAi(window._gsMemberQuery || '')}" oninput="window._gsMemberQuery=this.value; setGuildSettingsTab('members');"
              placeholder="Tìm tên hoặc ID thành viên..." class="h-8 px-3 rounded-[6px] bg-[#1E1F22] border border-white/10 text-[13px] text-white w-64 focus:outline-none focus:border-[#5865F2]" />
          </div>
          <div class="space-y-1.5 max-h-[520px] overflow-y-auto dc-scrollbar pr-1">${filtered.slice(0, 80).map(mb => `
            <div class="p-2.5 rounded-lg bg-[#2B2D31] border border-white/[0.04] flex items-center justify-between gap-3">
              <div class="flex items-center gap-2.5 min-w-0">
                <img src="${escapeHtmlAi(mb.avatar)}" class="w-8 h-8 rounded-full object-cover shrink-0" />
                <div class="min-w-0">
                  <div class="font-semibold text-white truncate">${escapeHtmlAi(mb.name)}</div>
                  <div class="text-[11px] font-mono text-[#949BA4]">${escapeHtmlAi(mb.id || '')} • ${escapeHtmlAi(mb.status || 'offline')}</div>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${canMod ? `
                  <button type="button" onclick="moderateGuildMember('${escapeHtmlAi(mb.id)}', 'timeout')" title="Timeout 10 phút" class="px-2 h-7 rounded bg-[#1E1F22] hover:bg-[#35373C] text-[11px] text-[#F5B800]">Timeout</button>
                  <button type="button" onclick="moderateGuildMember('${escapeHtmlAi(mb.id)}', 'kick')" title="Đuổi khỏi máy chủ" class="px-2 h-7 rounded bg-[#1E1F22] hover:bg-[#DA373C]/30 text-[11px] text-[#FCA5A5]">Kick</button>
                  <button type="button" onclick="moderateGuildMember('${escapeHtmlAi(mb.id)}', 'ban')" title="Chặn vĩnh viễn" class="px-2 h-7 rounded bg-[#DA373C]/20 hover:bg-[#DA373C] text-[11px] text-white">Ban</button>
                ` : `<span class="text-[11.5px] text-[#949BA4]">${escapeHtmlAi(mb.status || '')}</span>`}
              </div>
            </div>`).join('') || '<div class="text-[#949BA4] text-[13px]">Không tìm thấy thành viên phù hợp.</div>'}</div>`;
      } else if (tab === 'engagement') {
        const textChs = (state.guildChannels || []).filter(c => !c.is_voice);
        body.innerHTML = `
          <h3 class="text-[20px] font-bold text-white">Tương Tác (Engagement)</h3>
          <div class="p-4 rounded-xl bg-[#2B2D31] border border-white/[0.06] space-y-4 text-[13.5px]">
            <div>
              <label class="block text-[13px] font-semibold text-white mb-1.5">Kênh Tin Nhắn Hệ Thống (System Messages)</label>
              <select ${roAttr} class="w-full h-9 px-3 rounded-[6px] bg-[#1E1F22] text-white border border-white/10">
                <option value="">Không gửi tin nhắn hệ thống</option>
                ${textChs.map(c => `<option value="${escapeHtmlAi(c.id)}" ${String(g.system_channel_id || '') === String(c.id) ? 'selected' : ''}>#${escapeHtmlAi(c.name)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[13px] font-semibold text-white mb-1.5">Cài Đặt Thông Báo Mặc Định</label>
              <div class="space-y-2 text-[13px]">
                <label class="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#1E1F22]"><input type="radio" name="gs-def-notif" ${Number(g.default_message_notifications) === 0 ? 'checked' : ''} ${roAttr} /><span>Tất cả tin nhắn (All Messages)</span></label>
                <label class="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#1E1F22]"><input type="radio" name="gs-def-notif" ${Number(g.default_message_notifications) !== 0 ? 'checked' : ''} ${roAttr} /><span>Chỉ @đề cập (Only @mentions)</span></label>
              </div>
            </div>
          </div>`;
      } else if (tab === 'boosts') {
        const tier = Number(g.premium_tier || 0);
        const subs = Number(g.premium_subscription_count || 0);
        const pct = Math.min(100, Math.round((subs / 14) * 100));
        body.innerHTML = `
          <h3 class="text-[20px] font-bold text-white">Đặc Quyền Nâng Cấp Máy Chủ (Server Boost)</h3>
          <div class="p-5 rounded-xl bg-gradient-to-br from-[#2B2D31] to-[#232428] border border-[#F47FFF]/25 space-y-4">
            <div class="flex items-center justify-between">
              <div>
                <div class="text-[12px] uppercase tracking-wider font-bold text-[#F47FFF]">Cấp Độ Hiện Tại: Level ${tier}</div>
                <div class="text-[22px] font-bold text-white mt-0.5">${subs} Boosts đang hoạt động</div>
              </div>
              <span class="px-3 py-1 rounded-full bg-[#F47FFF]/15 text-[#F47FFF] font-semibold text-[12px]">Mục tiêu Level 3: 14 Boosts</span>
            </div>
            <div class="h-2.5 rounded-full bg-[#1E1F22] overflow-hidden">
              <div class="h-full bg-gradient-to-r from-[#5865F2] to-[#F47FFF]" style="width:${pct}%"></div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12.5px] pt-1">
              <div class="p-3 rounded-lg bg-[#1E1F22] border ${tier >= 1 ? 'border-[#F47FFF]/50' : 'border-white/5 opacity-60'}"><div class="font-bold text-white">Level 1 (2 Boosts)</div><div class="text-[#949BA4] mt-1">100 Emoji • 128kbps Audio • Icon động</div></div>
              <div class="p-3 rounded-lg bg-[#1E1F22] border ${tier >= 2 ? 'border-[#F47FFF]/50' : 'border-white/5 opacity-60'}"><div class="font-bold text-white">Level 2 (7 Boosts)</div><div class="text-[#949BA4] mt-1">150 Emoji • 256kbps • Banner Máy chủ • Upload 50MB</div></div>
              <div class="p-3 rounded-lg bg-[#1E1F22] border ${tier >= 3 ? 'border-[#F47FFF]/50' : 'border-white/5 opacity-60'}"><div class="font-bold text-white">Level 3 (14 Boosts)</div><div class="text-[#949BA4] mt-1">250 Emoji • 384kbps • Vanity URL • Upload 100MB</div></div>
            </div>
          </div>`;
      } else if (tab === 'invites') {
        const invs = d.invites || [];
        body.innerHTML = `<h3 class="text-[20px] font-bold text-white">Lời Mời Đang Hoạt Động (${invs.length})</h3>
          <div class="space-y-1.5">${invs.map(iv => `<div class="p-3 rounded-lg bg-[#2B2D31] flex items-center justify-between font-mono text-[12.5px]"><span class="text-white">discord.gg/${escapeHtmlAi(iv.code)}</span><span class="text-[#B5BAC1]">${iv.uses} lượt dùng • ${escapeHtmlAi(iv.inviter)}</span></div>`).join('') || '<div class="text-[#949BA4]">Không có dữ liệu hoặc thiếu quyền Manage Guild.</div>'}</div>`;
      } else if (tab === 'bans') {
        const bans = d.bans || [];
        body.innerHTML = `<h3 class="text-[20px] font-bold text-white">Danh Sách Chặn (${bans.length})</h3>
          <div class="space-y-1.5">${bans.map(b => `<div class="p-3 rounded-lg bg-[#2B2D31] flex items-center justify-between"><span class="font-semibold text-white">${escapeHtmlAi(b.username)}</span><span class="text-[12px] text-[#949BA4]">${escapeHtmlAi(b.reason || 'Không ghi lý do')}</span></div>`).join('') || '<div class="text-[#949BA4]">Không có người dùng nào bị chặn (hoặc không đủ quyền).</div>'}</div>`;
      } else if (tab === 'audit') {
        const logs = d.audit_logs || [];
        body.innerHTML = `<h3 class="text-[20px] font-bold text-white">Nhật Ký Chỉnh Sửa (${logs.length})</h3>
          <div class="space-y-1.5">${logs.map(lg => `<div class="p-3 rounded-lg bg-[#2B2D31] flex items-center justify-between text-[13px]"><span class="text-white font-semibold">${escapeHtmlAi(lg.user)} • Action #${lg.action_type}</span><span class="text-[#949BA4]">${escapeHtmlAi(lg.reason || '')}</span></div>`).join('') || '<div class="text-[#949BA4]">Không có nhật ký khả dụng.</div>'}</div>`;
      } else if (tab === 'safety') {
        body.innerHTML = `<h3 class="text-[20px] font-bold text-white">Thiết Lập An Toàn</h3>
          <div class="p-4 rounded-xl bg-[#2B2D31] space-y-3">
            <label class="block text-[13px] font-semibold text-white">Cấp độ Xác minh</label>
            <select id="gs-verify-select" ${roAttr} class="w-full h-9 px-3 rounded-[6px] bg-[#1E1F22] text-white border border-white/10">
              <option value="0" ${Number(g.verification_level) === 0 ? 'selected' : ''}>Không giới hạn</option>
              <option value="1" ${Number(g.verification_level) === 1 ? 'selected' : ''}>Thấp (Email đã xác minh)</option>
              <option value="2" ${Number(g.verification_level) === 2 ? 'selected' : ''}>Trung bình (Đăng ký > 5 phút)</option>
              <option value="3" ${Number(g.verification_level) === 3 ? 'selected' : ''}>Cao (Ở server > 10 phút)</option>
            </select>
            ${perm.canManageGuild ? `<button type="button" onclick="saveGuildSettings()" class="px-4 h-8 rounded-[5px] bg-[#248046] text-white font-semibold text-[12.5px]">Lưu Bảo Mật</button>` : ''}
          </div>`;
      } else if (tab === 'emojis' || tab === 'stickers' || tab === 'soundboard') {
        body.innerHTML = `<h3 class="text-[20px] font-bold text-white mb-4">${tab === 'emojis' ? 'Emoji' : (tab === 'stickers' ? 'Sticker' : 'Biểu Cảm Tiếng')}</h3>
          <div class="p-4 rounded-lg bg-[#2B2D31] text-[13px] text-[#B5BAC1]">Đang tải dữ liệu từ Discord...</div>`;
        loadGuildSettingsAssets(tab);
      } else {
        body.innerHTML = `<h3 class="text-[20px] font-bold text-white capitalize">${escapeHtmlAi(tab)}</h3>
          <div class="p-4 rounded-xl bg-[#2B2D31] text-[13px] text-[#B5BAC1]">Dữ liệu máy chủ đang được đồng bộ trực tiếp từ Discord Gateway v9.</div>`;
      }
      refreshIcons();
    }

    async function saveGuildSettings(captchaPayload = null) {
      const perm = _getGuildPermFlags(_gsGuildId);
      if (!perm.canManageGuild) { showToast('Bạn không có quyền Quản trị viên máy chủ này.'); return; }
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const nameEl = document.getElementById('gs-name-input');
      const descEl = document.getElementById('gs-desc-input');
      const verEl = document.getElementById('gs-verify-select');
      const body = { account_id: accIdParam, ...(captchaPayload || {}) };
      if (nameEl) body.name = nameEl.value.trim();
      if (descEl) body.description = descEl.value;
      if (verEl) body.verification_level = Number(verEl.value);
      try {
        const res = await fetch(`/api/discord/guild_settings/${encodeURIComponent(_gsGuildId)}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
        });
        const data = await res.json();
        if (data && data.captcha_required) return openDiscordCaptchaModal(data, (cap) => saveGuildSettings(cap));
        if (data && data.success) {
          showToast('Đã lưu Cài Đặt Máy Chủ!');
          await syncRealInbox();
        } else showToast((data && data.message) || 'Không lưu được cài đặt máy chủ');
      } catch (e) { }
    }

    async function saveSelectedGuildRole(roleId) {
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const name = (document.getElementById('gs-role-name')?.value || '').trim();
      const colorHex = document.getElementById('gs-role-color')?.value || '#99AAB5';
      const colorInt = parseInt(colorHex.replace('#', ''), 16) || 0;
      const hoist = Boolean(document.getElementById('gs-role-hoist')?.checked);
      const mentionable = Boolean(document.getElementById('gs-role-mention')?.checked);
      const roleObj = (state.guildRoles || []).find(r => String(r.id) === String(roleId));
      let perms = BigInt((roleObj && roleObj.permissions) || '0');
      document.querySelectorAll('.gs-role-perm-cb').forEach(cb => {
        const bit = BigInt(cb.dataset.rolePermBit || '0');
        if (cb.checked) perms |= (1n << bit);
        else perms &= ~(1n << bit);
      });
      try {
        const res = await fetch(`/api/discord/guild_roles/${encodeURIComponent(_gsGuildId)}/${encodeURIComponent(roleId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ account_id: accIdParam, name, color: colorInt, hoist, mentionable, permissions: perms.toString() })
        });
        const d = await res.json();
        if (d && d.success) {
          showToast('Đã cập nhật Vai Trò!');
          if (roleObj) { roleObj.name = name; roleObj.color = colorHex; roleObj.hoist = hoist; roleObj.mentionable = mentionable; roleObj.permissions = perms.toString(); }
          setGuildSettingsTab('roles');
        } else showToast((d && d.message) || 'Không lưu được vai trò');
      } catch (e) { }
    }

    async function moderateGuildMember(memberId, action) {
      if (!confirm(`Xác nhận thực hiện "${action.toUpperCase()}" với thành viên ${memberId}?`)) return;
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        let res;
        if (action === 'timeout') {
          const until = new Date(Date.now() + 10 * 60 * 1000).toISOString();
          res = await fetch(`/api/discord/guild_members/${encodeURIComponent(_gsGuildId)}/${encodeURIComponent(memberId)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ account_id: accIdParam, communication_disabled_until: until })
          });
        } else {
          res = await fetch(`/api/discord/guild_members/${encodeURIComponent(_gsGuildId)}/${encodeURIComponent(memberId)}?account_id=${encodeURIComponent(accIdParam)}&action=${encodeURIComponent(action)}`, {
            method: 'DELETE'
          });
        }
        const d = await res.json();
        if (d && d.success) {
          showToast(`Đã thực hiện ${action.toUpperCase()} thành công!`);
          if (action !== 'timeout') {
            state.guildMembers = (state.guildMembers || []).filter(m => String(m.id) !== String(memberId));
            setGuildSettingsTab('members');
          }
        } else showToast((d && d.message) || `Không đủ quyền ${action}`);
      } catch (e) { }
    }

    const CS_SLOWMODE_STEPS = [0, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 21600];
    const CS_SLOWMODE_LABELS = ['Tắt', '5s', '10s', '15s', '30s', '1m', '2m', '5m', '10m', '15m', '30m', '1h', '2h', '6h'];
    const CS_PERMISSION_GROUPS = [
      {
        title: 'Quyền Kênh Chung',
        items: [
          { bit: 10, name: 'Xem Kênh (View Channel)', desc: 'Cho phép thành viên xem kênh này theo mặc định.' },
          { bit: 4, name: 'Quản Lý Kênh (Manage Channels)', desc: 'Cho phép sửa tên, chủ đề, slowmode hoặc xoá kênh.' },
          { bit: 28, name: 'Quản Lý Quyền (Manage Permissions)', desc: 'Cho phép chỉnh sửa ma trận quyền hạn của kênh.' },
          { bit: 0, name: 'Tạo Lời Mời (Create Invite)', desc: 'Cho phép tạo liên kết mời vào kênh này.' },
        ],
      },
      {
        title: 'Quyền Tin Nhắn',
        items: [
          { bit: 11, name: 'Gửi Tin Nhắn (Send Messages)', desc: 'Cho phép gửi tin nhắn văn bản vào kênh.' },
          { bit: 16, name: 'Đọc Lịch Sử Tin Nhắn (Read Message History)', desc: 'Cho phép xem các tin nhắn đã gửi trước đó.' },
          { bit: 13, name: 'Quản Lý Tin Nhắn (Manage Messages)', desc: 'Cho phép ghim hoặc xoá tin nhắn của người khác.' },
          { bit: 14, name: 'Nhúng Liên Kết (Embed Links)', desc: 'Hiển thị thẻ xem trước cho URL được gửi.' },
          { bit: 15, name: 'Đính Kèm Tệp (Attach Files)', desc: 'Cho phép tải lên hình ảnh, video và tệp.' },
          { bit: 6, name: 'Thêm Biểu Cảm (Add Reactions)', desc: 'Cho phép thả reaction vào tin nhắn.' },
          { bit: 18, name: 'Dùng Emoji Bên Ngoài (External Emojis)', desc: 'Dùng emoji từ máy chủ khác (nếu có Nitro).' },
          { bit: 38, name: 'Gửi Tin Trong Chủ Đề (Send in Threads)', desc: 'Cho phép nhắn tin trong Thread / Forum Post.' },
        ],
      },
      {
        title: 'Quyền Kênh Thoại',
        items: [
          { bit: 20, name: 'Kết Nối (Connect)', desc: 'Cho phép tham gia vào kênh thoại / Stage.' },
          { bit: 21, name: 'Nói (Speak)', desc: 'Cho phép nói trong kênh thoại.' },
          { bit: 9, name: 'Chia Sẻ Màn Hình / Video (Stream)', desc: 'Cho phép phát video hoặc Go Live.' },
          { bit: 22, name: 'Tắt Tiếng Thành Viên (Mute Members)', desc: 'Tắt mic thành viên khác trong phòng thoại.' },
          { bit: 23, name: 'Tắt Âm Thanh Thành Viên (Deafen Members)', desc: 'Ngắt âm thanh của thành viên khác.' },
          { bit: 24, name: 'Di Chuyển Thành Viên (Move Members)', desc: 'Kéo thành viên sang kênh thoại khác.' },
        ],
      },
    ];

    let _csChannelId = '';
    let _csChannelObj = null;
    let _csOverwrites = [];
    let _csActiveOwId = '';
    let _csPendingAllow = 0n;
    let _csPendingDeny = 0n;
    let _csCanManageCh = false;
    let _csCanManageRoles = false;

    function updateChannelSlowmodeLabel(stepIdx) {
      const idx = Math.max(0, Math.min(CS_SLOWMODE_STEPS.length - 1, Number(stepIdx) || 0));
      const lbl = document.getElementById('cs-slowmode-val');
      if (lbl) lbl.textContent = CS_SLOWMODE_LABELS[idx] || 'Tắt';
    }

    function _slowmodeSecToStep(sec) {
      const s = Number(sec || 0);
      let bestIdx = 0;
      for (let i = 0; i < CS_SLOWMODE_STEPS.length; i++) {
        if (CS_SLOWMODE_STEPS[i] <= s) bestIdx = i;
      }
      return bestIdx;
    }

    function setChannelSettingsTab(tab) {
      document.querySelectorAll('.cs-tab-btn').forEach(b => {
        const on = b.dataset.ctab === tab;
        b.classList.toggle('bg-[#404249]', on);
        b.classList.toggle('text-white', on);
        b.classList.toggle('font-medium', on);
        b.classList.toggle('text-[#B5BAC1]', !on);
      });
      document.querySelectorAll('.cs-panel').forEach(p => {
        p.classList.toggle('hidden', p.id !== `cs-panel-${tab}`);
      });
      refreshIcons();
    }

    function _resolveOverwriteLabel(ow) {
      const id = String(ow.id || '');
      if (id === String(state.activeGuildId)) return { name: '@everyone', color: '#B5BAC1', isRole: true };
      if (Number(ow.type) === 0) {
        const role = (state.guildRolesMap || {})[id] || (state.guildRoles || []).find(r => String(r.id) === id);
        return { name: role ? `@${role.name}` : `Role ${id}`, color: (role && role.color && role.color !== '#000000') ? role.color : '#99AAB5', isRole: true };
      }
      const mem = (state.guildMembers || []).find(m => String(m.id) === id);
      return { name: mem ? mem.name : `User ${id}`, color: '#DBDEE1', isRole: false };
    }

    function renderChannelOverwriteTargets() {
      const list = document.getElementById('cs-ow-target-list');
      if (!list) return;
      const gid = String(state.activeGuildId || '');
      // Đảm bảo @everyone luôn có mặt ở đầu danh sách
      if (gid && !_csOverwrites.some(o => String(o.id) === gid)) {
        _csOverwrites.unshift({ id: gid, type: 0, allow: '0', deny: '0', _virtual: true });
      }
      if (!_csActiveOwId && _csOverwrites.length) {
        _csActiveOwId = String(_csOverwrites[0].id);
      }
      list.innerHTML = _csOverwrites.map(ow => {
        const id = String(ow.id);
        const info = _resolveOverwriteLabel(ow);
        const active = id === String(_csActiveOwId);
        return `
          <button type="button" onclick="selectChannelOverwriteTarget('${escapeHtmlAi(id)}')"
            class="w-full px-2.5 h-8 rounded-[6px] text-left flex items-center justify-between gap-2 text-[13px] transition-colors ${active ? 'bg-[#404249] text-white font-semibold' : 'text-[#B5BAC1] hover:bg-[#35373C] hover:text-white'}">
            <span class="flex items-center gap-2 min-w-0">
              <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${escapeHtmlAi(info.color)};"></span>
              <span class="truncate">${escapeHtmlAi(info.name)}</span>
            </span>
            ${ow._virtual ? '<span class="text-[10px] text-[#949BA4]">mặc định</span>' : ''}
          </button>`;
      }).join('');
      selectChannelOverwriteTarget(_csActiveOwId, false);
    }

    function selectChannelOverwriteTarget(owId, rerenderList = true) {
      _csActiveOwId = String(owId || '');
      if (rerenderList) {
        renderChannelOverwriteTargets();
        return;
      }
      const ow = _csOverwrites.find(o => String(o.id) === _csActiveOwId) || { id: _csActiveOwId, type: 0, allow: '0', deny: '0' };
      _csPendingAllow = BigInt(ow.allow || '0');
      _csPendingDeny = BigInt(ow.deny || '0');
      const info = _resolveOverwriteLabel(ow);
      const titleEl = document.getElementById('cs-ow-active-title');
      if (titleEl) {
        titleEl.textContent = info.name;
        titleEl.style.color = info.color;
      }
      const remBtn = document.getElementById('cs-ow-remove-btn');
      if (remBtn) {
        const canRem = _csCanManageRoles && String(ow.id) !== String(state.activeGuildId) && !ow._virtual;
        remBtn.classList.toggle('hidden', !canRem);
      }
      const saveBtn = document.getElementById('cs-ow-save-btn');
      if (saveBtn) saveBtn.disabled = !_csCanManageRoles;
      renderChannelPermissionMatrix();
    }

    function renderChannelPermissionMatrix() {
      const box = document.getElementById('cs-perm-matrix');
      if (!box) return;
      const disAttr = _csCanManageRoles ? '' : 'disabled';
      box.innerHTML = CS_PERMISSION_GROUPS.map(grp => `
        <div class="space-y-2">
          <div class="text-[11px] font-bold uppercase tracking-wider text-[#949BA4]">${escapeHtmlAi(grp.title)}</div>
          <div class="space-y-1.5">
            ${grp.items.map(it => {
              const mask = 1n << BigInt(it.bit);
              const isAllow = (_csPendingAllow & mask) !== 0n;
              const isDeny = (_csPendingDeny & mask) !== 0n;
              const st = isDeny ? 'deny' : (isAllow ? 'allow' : 'inherit');
              return `
                <div class="p-2.5 rounded-lg bg-[#1E1F22]/70 border border-white/[0.04] flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="text-[13px] font-medium text-white">${escapeHtmlAi(it.name)}</div>
                    <div class="text-[11.5px] text-[#949BA4]">${escapeHtmlAi(it.desc)}</div>
                  </div>
                  <div class="inline-flex rounded-[6px] overflow-hidden border border-white/10 shrink-0 bg-[#1E1F22]">
                    <button type="button" ${disAttr} onclick="setOverwriteBit(${it.bit}, 'deny')" title="Từ chối"
                      class="w-8 h-7 flex items-center justify-center text-[13px] font-bold transition-colors ${st === 'deny' ? 'bg-[#DA373C] text-white' : 'text-[#949BA4] hover:text-white'}">✕</button>
                    <button type="button" ${disAttr} onclick="setOverwriteBit(${it.bit}, 'inherit')" title="Kế thừa"
                      class="w-8 h-7 flex items-center justify-center text-[13px] font-bold border-x border-white/10 transition-colors ${st === 'inherit' ? 'bg-[#4E5058] text-white' : 'text-[#949BA4] hover:text-white'}">/</button>
                    <button type="button" ${disAttr} onclick="setOverwriteBit(${it.bit}, 'allow')" title="Cho phép"
                      class="w-8 h-7 flex items-center justify-center text-[13px] font-bold transition-colors ${st === 'allow' ? 'bg-[#248046] text-white' : 'text-[#949BA4] hover:text-white'}">✓</button>
                  </div>
                </div>`;
            }).join('')}
          </div>
        </div>`).join('');
    }

    function setOverwriteBit(bit, mode) {
      if (!_csCanManageRoles) return;
      const mask = 1n << BigInt(bit);
      _csPendingAllow &= ~mask;
      _csPendingDeny &= ~mask;
      if (mode === 'allow') _csPendingAllow |= mask;
      else if (mode === 'deny') _csPendingDeny |= mask;
      renderChannelPermissionMatrix();
    }

    function toggleAddOverwriteSelect() {
      const sel = document.getElementById('cs-add-ow-select');
      if (!sel || !_csCanManageRoles) return;
      const roles = (state.guildRoles || []).filter(r => !_csOverwrites.some(o => String(o.id) === String(r.id)));
      sel.innerHTML = `<option value="">-- Chọn vai trò để thêm --</option>` +
        roles.map(r => `<option value="${escapeHtmlAi(r.id)}">@${escapeHtmlAi(r.name)}</option>`).join('');
      sel.classList.toggle('hidden');
    }

    function addChannelOverwriteRole(roleId) {
      const sel = document.getElementById('cs-add-ow-select');
      if (sel) sel.classList.add('hidden');
      if (!roleId) return;
      if (!_csOverwrites.some(o => String(o.id) === String(roleId))) {
        _csOverwrites.push({ id: String(roleId), type: 0, allow: '0', deny: '0' });
      }
      _csActiveOwId = String(roleId);
      renderChannelOverwriteTargets();
    }

    async function saveActiveChannelOverwrite(captchaPayload = null) {
      if (!_csCanManageRoles || !_csChannelId || !_csActiveOwId) return;
      const ow = _csOverwrites.find(o => String(o.id) === _csActiveOwId) || { id: _csActiveOwId, type: 0 };
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/channel/${encodeURIComponent(_csChannelId)}/permissions/${encodeURIComponent(_csActiveOwId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            account_id: accIdParam,
            type: Number(ow.type || 0),
            allow: _csPendingAllow.toString(),
            deny: _csPendingDeny.toString(),
            ...(captchaPayload || {}),
          })
        });
        const data = await res.json();
        if (data && data.captcha_required) return openDiscordCaptchaModal(data, (cap) => saveActiveChannelOverwrite(cap));
        if (data && data.success) {
          ow.allow = _csPendingAllow.toString();
          ow.deny = _csPendingDeny.toString();
          delete ow._virtual;
          showToast('Đã lưu quyền hạn kênh!');
          if (state.activeGuildId) await selectInboxGuild(state.activeGuildId);
        } else showToast((data && data.message) || 'Không lưu được quyền kênh');
      } catch (e) { }
    }

    async function removeActiveChannelOverwrite() {
      if (!_csCanManageRoles || !_csChannelId || !_csActiveOwId) return;
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/channel/${encodeURIComponent(_csChannelId)}/permissions/${encodeURIComponent(_csActiveOwId)}?account_id=${encodeURIComponent(accIdParam)}`, {
          method: 'DELETE'
        });
        const d = await res.json();
        if (d && d.success) {
          _csOverwrites = _csOverwrites.filter(o => String(o.id) !== _csActiveOwId);
          _csActiveOwId = '';
          renderChannelOverwriteTargets();
          showToast('Đã gỡ quy tắc ghi đè!');
          if (state.activeGuildId) await selectInboxGuild(state.activeGuildId);
        } else showToast((d && d.message) || 'Không thể gỡ ghi đè');
      } catch (e) { }
    }

    function openChannelSettingsModal(channelId) {
      const cid = String(channelId || state.activeInboxId || '');
      if (!cid) return;
      _csChannelId = cid;
      const ch = (state.guildChannels || []).find(c => String(c.id) === cid) || { id: cid, name: state.activeGuildChannelName || 'channel', topic: state.activeGuildChannelTopic || '', rate_limit_per_user: 0, nsfw: false };
      _csChannelObj = ch;
      const perm = _getGuildPermFlags(state.activeGuildId);
      _csCanManageCh = Boolean(ch.can_manage_channels || perm.canManageChannels);
      _csCanManageRoles = Boolean(ch.can_manage_roles || perm.isAdmin);
      _csOverwrites = Array.isArray(ch.permission_overwrites) ? ch.permission_overwrites.map(o => ({ ...o })) : [];
      _csActiveOwId = '';

      const modal = document.getElementById('dc-channel-settings-modal');
      const sbTitle = document.getElementById('cs-sidebar-title');
      if (sbTitle) sbTitle.textContent = `# ${ch.name || 'channel'}`;
      document.getElementById('cs-modal-title').textContent = `Tổng Quan — #${ch.name}`;
      document.getElementById('cs-name-input').value = ch.name || '';
      document.getElementById('cs-name-input').disabled = !_csCanManageCh;
      document.getElementById('cs-topic-input').value = ch.topic || '';
      document.getElementById('cs-topic-input').disabled = !_csCanManageCh;
      const step = _slowmodeSecToStep(ch.rate_limit_per_user || 0);
      const smEl = document.getElementById('cs-slowmode-input');
      if (smEl) {
        smEl.value = step;
        smEl.disabled = !_csCanManageCh;
      }
      updateChannelSlowmodeLabel(step);
      const nsfwEl = document.getElementById('cs-nsfw-input');
      if (nsfwEl) {
        nsfwEl.checked = Boolean(ch.nsfw);
        nsfwEl.disabled = !_csCanManageCh;
      }
      document.getElementById('cs-perm-notice')?.classList.toggle('hidden', _csCanManageCh && _csCanManageRoles);
      const saveBtn = document.getElementById('cs-save-btn');
      if (saveBtn) saveBtn.disabled = !_csCanManageCh;
      const delBtn = document.getElementById('cs-delete-btn');
      if (delBtn) delBtn.disabled = !_csCanManageCh;
      const addOwBtn = document.getElementById('cs-add-ow-btn');
      if (addOwBtn) addOwBtn.disabled = !_csCanManageRoles;

      const owCount = Array.isArray(ch.permission_overwrites) ? ch.permission_overwrites.length : 0;
      const syncEl = document.getElementById('cs-sync-status');
      if (syncEl) {
        syncEl.textContent = ch.parent_name
          ? (ch.permissions_synced ? `Đang đồng bộ quyền hạn với danh mục "${ch.parent_name}"` : `Không đồng bộ với danh mục "${ch.parent_name}" (đã tuỳ chỉnh riêng)`)
          : 'Kênh độc lập không thuộc danh mục nào';
      }
      document.getElementById('cs-overwrites-summary').textContent = `${ch.is_private ? 'Bị Khóa 🔒' : (ch.is_locked_for_everyone ? 'Kênh Riêng Tư 🔒' : 'Kênh Công Khai')} • ${owCount} Overwrites`;
      const intEl = document.getElementById('cs-integrations-info');
      if (intEl) intEl.textContent = ch.is_announcement ? 'Đây là Kênh Thông Báo (Announcement) — thành viên ở server khác có thể bấm Theo dõi.' : 'Kênh văn bản / thoại tiêu chuẩn.';

      renderChannelOverwriteTargets();
      setChannelSettingsTab('overview');
      if (modal) modal.classList.remove('hidden');
      refreshIcons();
    }
    function closeChannelSettingsModal() { document.getElementById('dc-channel-settings-modal')?.classList.add('hidden'); }

    async function saveChannelSettings(captchaPayload = null) {
      if (!_csCanManageCh) { showToast('Bạn không có quyền Quản Lý Kênh.'); return; }
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      const smIdx = Number(document.getElementById('cs-slowmode-input')?.value || 0);
      const smSec = CS_SLOWMODE_STEPS[smIdx] ?? 0;
      try {
        const res = await fetch(`/api/discord/channel/${encodeURIComponent(_csChannelId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            account_id: accIdParam,
            name: document.getElementById('cs-name-input')?.value.trim(),
            topic: document.getElementById('cs-topic-input')?.value,
            rate_limit_per_user: smSec,
            nsfw: Boolean(document.getElementById('cs-nsfw-input')?.checked),
            ...(captchaPayload || {}),
          })
        });
        const data = await res.json();
        if (data && data.captcha_required) return openDiscordCaptchaModal(data, (cap) => saveChannelSettings(cap));
        if (data && data.success) {
          showToast('Đã lưu cài đặt kênh!');
          closeChannelSettingsModal();
          if (state.activeGuildId) await selectInboxGuild(state.activeGuildId);
        } else showToast((data && data.message) || 'Không lưu được cài đặt kênh');
      } catch (e) { }
    }

    async function deleteChannelConfirm() {
      if (!confirm('Bạn chắc chắn muốn xoá kênh này vĩnh viễn?')) return;
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/channel/${encodeURIComponent(_csChannelId)}?account_id=${encodeURIComponent(accIdParam)}`, { method: 'DELETE' });
        const d = await res.json();
        if (d && d.success) {
          showToast('Đã xoá kênh!');
          closeChannelSettingsModal();
          if (state.activeGuildId) await selectInboxGuild(state.activeGuildId);
        } else showToast((d && d.message) || 'Không đủ quyền xoá kênh');
      } catch (e) { }
    }

    let _ccGuildId = '';
    let _ccParentId = '';
    function openCreateChannelModal(type = 0, parentId = '', guildId = '') {
      _ccGuildId = String(guildId || state.activeGuildId || '');
      _ccParentId = String(parentId || '');
      document.querySelectorAll('input[name="cc-type"]').forEach(r => { r.checked = Number(r.value) === Number(type); });
      const inp = document.getElementById('cc-name-input');
      if (inp) inp.value = '';
      document.getElementById('dc-create-channel-modal')?.classList.remove('hidden');
    }
    function closeCreateChannelModal() { document.getElementById('dc-create-channel-modal')?.classList.add('hidden'); }
    async function submitCreateChannel() {
      const name = (document.getElementById('cc-name-input')?.value || '').trim();
      if (!name || !_ccGuildId) return;
      const ctype = Number(document.querySelector('input[name="cc-type"]:checked')?.value || 0);
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/guild_channels/${encodeURIComponent(_ccGuildId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ account_id: accIdParam, name, type: ctype, parent_id: _ccParentId || undefined })
        });
        const d = await res.json();
        if (d && d.success) {
          showToast('Đã tạo kênh mới!');
          closeCreateChannelModal();
          await selectInboxGuild(_ccGuildId);
        } else showToast((d && d.message) || 'Không thể tạo kênh');
      } catch (e) { }
    }
