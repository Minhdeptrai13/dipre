    /* ---------- VAULT & INBOX + TOKEN DRAWER ---------- */
    function openTokenDrawer() {
      const d = document.getElementById('token-drawer');
      d.classList.remove('hidden');
      requestAnimationFrame(() => d.classList.add('drawer-open'));
      renderDrawerAccounts();
    }

    function closeTokenDrawer() {
      const d = document.getElementById('token-drawer');
      d.classList.remove('drawer-open');
      setTimeout(() => d.classList.add('hidden'), 200);
    }

    function toggleTokenMask(inputId) {
      const inp = document.getElementById(inputId);
      if (!inp) return;
      const cur = inp.style.webkitTextSecurity;
      inp.style.webkitTextSecurity = (!cur || cur === 'disc') ? 'none' : 'disc';
    }

    function toggleInlineAddToken(force) {
      const f = document.getElementById('vault-add-form');
      if (typeof force === 'boolean') f.classList.toggle('hidden', !force);
      else f.classList.toggle('hidden');
    }

    async function addAccount(token, label) {
      if (!token) {
        showToast('Vui lòng dán Discord User Token');
        return false;
      }
      showToast('Đang kết nối Discord & lấy thông tin profile, avatar, hiệu ứng...');
      try {
        const res = await fetch('/api/account/bind_token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: token })
        });
        const data = await res.json();
        if (data && data.success) {
          showToast(`Đã kết nối thành công: ${data.username || data.discord_username || 'Discord User'}`);
          await syncAccountsFromBackend();
          await syncRealInbox();
          return true;
        } else {
          showToast(data.message || 'Token không hợp lệ hoặc lỗi kết nối');
          return false;
        }
      } catch (err) {
        console.error('Error binding token:', err);
        showToast('Lỗi khi gửi yêu cầu kết nối Discord Token');
        return false;
      }
    }

    async function addAccountFromDrawer() {
      const t = document.getElementById('drawer-token-input').value.trim();
      const l = document.getElementById('drawer-label-input').value.trim();
      const ok = await addAccount(t, l);
      if (ok) {
        document.getElementById('drawer-token-input').value = '';
        document.getElementById('drawer-label-input').value = '';
      }
    }

    async function addAccountFromVault() {
      const t = document.getElementById('vault-new-token').value.trim();
      const l = document.getElementById('vault-new-label').value.trim();
      const ok = await addAccount(t, l);
      if (ok) {
        document.getElementById('vault-new-token').value = '';
        document.getElementById('vault-new-label').value = '';
        toggleInlineAddToken(false);
      }
    }

    async function setMainAccount(accId) {
      const target = state.accounts.find(a => a.id === accId);
      if (target && target.db_id && target.db_id !== 'main') {
        try {
          const res = await fetch('/api/accounts/switch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ account_id: target.db_id })
          });
          const data = await res.json();
          if (data && data.success) {
            showToast(`Đã chuyển tài khoản hoạt động: ${target.name}`);
            await syncAccountsFromBackend();
            return;
          }
        } catch (err) {
          console.warn('Switch account API error:', err);
        }
      }
      state.accounts.forEach((a) => (a.main = a.id === accId));
      const main = getMainAccount();
      renderAll();
      if (main) showToast(`Đã chọn tài khoản chính: ${main.name}`);
    }

    async function deleteAccount(accId) {
      const target = state.accounts.find(a => a.id === accId);
      if (target && target.db_id && target.db_id !== 'main') {
        try {
          const res = await fetch('/api/accounts/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ account_id: target.db_id })
          });
          const data = await res.json();
          if (data && data.success) {
            showToast(`Đã xóa tài khoản "${target.name}" khỏi Vault`);
            await syncAccountsFromBackend();
            return;
          }
        } catch (err) {
          console.warn('Delete account API error:', err);
        }
      }
      const wasMain = target?.main;
      state.accounts = state.accounts.filter((a) => a.id !== accId);
      if (wasMain && state.accounts.length > 0) state.accounts[0].main = true;
      renderAll();
      showToast('Đã gỡ tài khoản khỏi danh sách');
    }

    function loadDemoTokenPack() {
      openTokenDrawer();
      showToast('Vui lòng kết nối Discord User Token để sử dụng tính năng.');
    }

    function clearAllTokens() {
      state.accounts = [];
      renderAll();
      showToast('Đã ngắt tất cả Token — Chuyển về chế độ Standby');
    }

    function setInboxFilter(f) {
      state.inboxFilter = f;
      document.querySelectorAll('.ifilter-btn').forEach((btn) => {
        const active = btn.dataset.ifilter === f;
        btn.className = active
          ? 'ifilter-btn px-2 py-1 rounded bg-panel text-ink'
          : 'ifilter-btn px-2 py-1 rounded text-muted hover:text-ink';
      });
      renderInbox();
    }

