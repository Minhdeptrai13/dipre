    /* ==================== ASK DIPRE ENGINE (CHATGPT-GRADE DRAWER) ==================== */
    const DIPRE_CHAT_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" class="w-full h-full"><path d="M14.5 47.5C11.2 35 12.5 16.5 20.5 10.5C26 6.4 36 6.8 44 11.5C51.5 16 55.2 24 54.2 33C53.2 41 47.5 46.8 40 48.6C45.5 42.8 46.8 34 44.2 26.5C41.5 19.2 34.2 15.8 27 17.2C21.2 18.4 19.2 25 19.6 34.8C19.8 40.5 17.5 45.2 14.5 47.5Z" fill="#FAFAFA"/><path d="M14 51.5C20.5 56.2 33.5 57.2 42.8 53C50.5 49.4 54.5 42.2 54.5 34.2C51.6 41.4 44.5 46.8 34.8 47.6C26.5 48.3 20 47.2 14 51.5Z" fill="#6B7280"/><circle cx="31.5" cy="32.2" r="6.4" fill="#1FCAAD"/></svg>`;
    const DIPRE_FLASH_SVG = `<svg viewBox="0 0 64 64" fill="none" class="w-4 h-4 shrink-0"><rect x="2" y="2" width="60" height="60" rx="15" fill="#071011" stroke="#1FCAAD" stroke-width="3"/><path d="M14.5 47.5C11.2 35 12.5 16.5 20.5 10.5C26 6.4 36 6.8 44 11.5C51.5 16 55.2 24 54.2 33C53.2 41 47.5 46.8 40 48.6C45.5 42.8 46.8 34 44.2 26.5C41.5 19.2 34.2 15.8 27 17.2C21.2 18.4 19.2 25 19.6 34.8C19.8 40.5 17.5 45.2 14.5 47.5Z" fill="#E8FFFA"/><path d="M14 51.5C20.5 56.2 33.5 57.2 42.8 53C50.5 49.4 54.5 42.2 54.5 34.2C51.6 41.4 44.5 46.8 34.8 47.6C26.5 48.3 20 47.2 14 51.5Z" fill="#0F766E"/><circle cx="31.5" cy="32.2" r="7" fill="#1FCAAD"/><path d="M32.5 25.5L28 32.6h3.4l-1.1 6.2 4.7-7.2h-3.4l.9-6.1z" fill="#FFFFFF"/></svg>`;
    const DIPRE_STD_SVG = `<svg viewBox="0 0 64 64" fill="none" class="w-4 h-4 shrink-0"><rect x="2" y="2" width="60" height="60" rx="15" fill="#090D14" stroke="#38BDF8" stroke-width="3"/><path d="M14.5 47.5C11.2 35 12.5 16.5 20.5 10.5C26 6.4 36 6.8 44 11.5C51.5 16 55.2 24 54.2 33C53.2 41 47.5 46.8 40 48.6C45.5 42.8 46.8 34 44.2 26.5C41.5 19.2 34.2 15.8 27 17.2C21.2 18.4 19.2 25 19.6 34.8C19.8 40.5 17.5 45.2 14.5 47.5Z" fill="#F4F8FF"/><path d="M14 51.5C20.5 56.2 33.5 57.2 42.8 53C50.5 49.4 54.5 42.2 54.5 34.2C51.6 41.4 44.5 46.8 34.8 47.6C26.5 48.3 20 47.2 14 51.5Z" fill="#476991"/><circle cx="31.5" cy="32.2" r="7.5" stroke="#38BDF8" stroke-width="2.5"/><circle cx="31.5" cy="32.2" r="3.6" fill="#E0F2FE"/></svg>`;
    const DIPRE_PRO_SVG = `<svg viewBox="0 0 64 64" fill="none" class="w-4 h-4 shrink-0"><rect x="2" y="2" width="60" height="60" rx="15" fill="#120D06" stroke="#F5B800" stroke-width="3"/><path d="M14.5 47.5C11.2 35 12.5 16.5 20.5 10.5C26 6.4 36 6.8 44 11.5C51.5 16 55.2 24 54.2 33C53.2 41 47.5 46.8 40 48.6C45.5 42.8 46.8 34 44.2 26.5C41.5 19.2 34.2 15.8 27 17.2C21.2 18.4 19.2 25 19.6 34.8C19.8 40.5 17.5 45.2 14.5 47.5Z" fill="#FEF3C7"/><path d="M14 51.5C20.5 56.2 33.5 57.2 42.8 53C50.5 49.4 54.5 42.2 54.5 34.2C51.6 41.4 44.5 46.8 34.8 47.6C26.5 48.3 20 47.2 14 51.5Z" fill="#B4690E"/><circle cx="31.5" cy="32.2" r="7" fill="#F5B800"/><path d="M31.5 23l2 7.2 7.2 2-7.2 2-2 7.2-2-7.2-7.2-2 7.2-2 2-7.2z" fill="#FFFBEB"/></svg>`;
    const AI_THINK_LABELS = { low: 'Thấp', medium: 'Trung bình', high: 'Cao' };
    const DIPRE_CHEVRON_UP_SVG = `<svg viewBox="0 0 12 12" fill="none" class="w-2.5 h-2.5 opacity-70"><path d="M3 7.5L6 4.5L9 7.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const AI_STORAGE_KEY = 'dipre_ai_sessions_v1';
    const AI_WS_LABELS = {
      overview: 'Tổng Quan',
      presence: 'Presence Studio',
      userbot: 'UserBot Core',
      voice: 'Voice & Audio',
      automation: 'Automation',
      vault: 'Vault & Inbox',
    };

    const aiState = {
      tier: localStorage.getItem('dipre_ai_tier') || 'standard',
      think: localStorage.getItem('dipre_ai_think') || 'medium',
      expanded: false,
      loading: false,
      sessions: [],
      activeSessionId: null,
    };

    function loadAiSessions() {
      try {
        const raw = localStorage.getItem(AI_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed) && parsed.length) {
          aiState.sessions = parsed;
          aiState.activeSessionId = parsed[0].id;
          return;
        }
      } catch (e) { }
      createEmptyAiSession();
    }

    function saveAiSessions() {
      try {
        localStorage.setItem(AI_STORAGE_KEY, JSON.stringify(aiState.sessions.slice(0, 20)));
      } catch (e) { }
    }

    function createEmptyAiSession() {
      const id = 'ai_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      aiState.sessions.unshift({
        id,
        title: 'Cuộc trò chuyện mới',
        updatedAt: Date.now(),
        messages: [],
      });
      aiState.activeSessionId = id;
      saveAiSessions();
    }

    function getActiveAiSession() {
      let s = aiState.sessions.find((x) => x.id === aiState.activeSessionId);
      if (!s) {
        if (!aiState.sessions.length) createEmptyAiSession();
        s = aiState.sessions[0];
        aiState.activeSessionId = s.id;
      }
      return s;
    }

    function refreshAiWorkspaceTag() {
      const el = document.getElementById('ai-ws-badge');
      if (el) {
        el.textContent = `Tab: ${AI_WS_LABELS[state.workspace] || state.workspace}`;
      }
    }

    function openAiDrawer() {
      if (!aiState.sessions.length) loadAiSessions();
      refreshAiWorkspaceTag();
      setAiTier(aiState.tier);
      setAiThink(aiState.think);
      const d = document.getElementById('ai-drawer');
      if (!d) return;
      const fab = document.getElementById('floating-ai-btn');
      if (fab) fab.classList.add('hidden');
      d.classList.remove('hidden');
      requestAnimationFrame(() => d.classList.add('ai-drawer-open'));
      renderAiMessages();
      refreshIcons();
      setTimeout(() => {
        const inp = document.getElementById('ai-input');
        if (inp) inp.focus();
      }, 150);
    }

    function closeAiDrawer() {
      const d = document.getElementById('ai-drawer');
      if (!d) return;
      d.classList.remove('ai-drawer-open');
      setTimeout(() => {
        d.classList.add('hidden');
        const fab = document.getElementById('floating-ai-btn');
        if (fab) fab.classList.remove('hidden');
      }, 220);
    }

    function toggleAiExpand() {
      aiState.expanded = !aiState.expanded;
      const panel = document.getElementById('ai-drawer-panel');
      const btn = document.getElementById('ai-expand-btn');
      if (panel) panel.classList.toggle('ai-expanded', aiState.expanded);
      if (btn) {
        btn.innerHTML = aiState.expanded
          ? '<i data-lucide="minimize-2" class="w-3.5 h-3.5"></i>'
          : '<i data-lucide="maximize-2" class="w-3.5 h-3.5"></i>';
        btn.title = aiState.expanded ? 'Thu gọn về Drawer' : 'Mở rộng toàn màn hình';
        refreshIcons();
      }
    }

    function toggleAiTierMenu(e) {
      if (e) e.stopPropagation();
      const menu = document.getElementById('ai-tier-menu');
      if (menu) menu.classList.toggle('hidden');
    }

    document.addEventListener('click', (e) => {
      const menu = document.getElementById('ai-tier-menu');
      const btn = document.getElementById('ai-composer-tier-badge');
      if (menu && !menu.classList.contains('hidden')) {
        if (!menu.contains(e.target) && (!btn || !btn.contains(e.target))) {
          menu.classList.add('hidden');
        }
      }
    });

    function setAiTier(tier, closeMenu = false) {
      aiState.tier = (tier === 'pro' || tier === 'flash' || tier === 'standard') ? tier : 'standard';
      localStorage.setItem('dipre_ai_tier', aiState.tier);
      const flashBtn = document.getElementById('ai-tier-flash');
      const stdBtn = document.getElementById('ai-tier-standard');
      const proBtn = document.getElementById('ai-tier-pro');
      const compBadge = document.getElementById('ai-composer-tier-badge');
      const menu = document.getElementById('ai-tier-menu');

      const baseItem = 'w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-start gap-2.5';
      if (flashBtn && stdBtn && proBtn) {
        flashBtn.className = aiState.tier === 'flash'
          ? `${baseItem} bg-panel border border-teal/40`
          : `${baseItem} hover:bg-panel border border-transparent`;
        stdBtn.className = aiState.tier === 'standard'
          ? `${baseItem} bg-panel border border-sky-400/40`
          : `${baseItem} hover:bg-panel border border-transparent`;
        proBtn.className = aiState.tier === 'pro'
          ? `${baseItem} bg-panel border border-amber/40`
          : `${baseItem} hover:bg-panel border border-transparent`;
      }
      if (compBadge) {
        if (aiState.tier === 'pro') {
          compBadge.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-obsidian hover:bg-panel border border-amber/40 text-amber font-medium transition-colors cursor-pointer';
          compBadge.innerHTML = `${DIPRE_PRO_SVG}<span>Pro</span>${DIPRE_CHEVRON_UP_SVG}`;
        } else if (aiState.tier === 'standard') {
          compBadge.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-obsidian hover:bg-panel border border-sky-400/40 text-sky-400 font-medium transition-colors cursor-pointer';
          compBadge.innerHTML = `${DIPRE_STD_SVG}<span>Standard</span>${DIPRE_CHEVRON_UP_SVG}`;
        } else {
          compBadge.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-obsidian hover:bg-panel border border-teal/40 text-teal font-medium transition-colors cursor-pointer';
          compBadge.innerHTML = `${DIPRE_FLASH_SVG}<span>Flash</span>${DIPRE_CHEVRON_UP_SVG}`;
        }
      }
      if (closeMenu && menu) menu.classList.add('hidden');
      if (document.getElementById('ai-chat-feed-inner') && !getActiveAiSession().messages.length) {
        renderAiMessages();
      }
    }

    function setAiThink(level) {
      aiState.think = (level === 'low' || level === 'medium' || level === 'high') ? level : 'medium';
      localStorage.setItem('dipre_ai_think', aiState.think);
      const clsBase = 'px-1.5 py-0.5 rounded text-[10.5px] font-medium transition-colors flex items-center gap-1';
      ['low', 'medium', 'high'].forEach((lv) => {
        const el = document.getElementById(`ai-think-${lv}`);
        if (!el) return;
        const active = lv === aiState.think;
        if (active) {
          const activeColor = lv === 'high' ? 'bg-amber/15 text-amber' : (lv === 'low' ? 'bg-teal/15 text-teal' : 'bg-white/10 text-ink');
          el.className = `${clsBase} ${activeColor}`;
        } else {
          el.className = `${clsBase} text-muted hover:text-ink`;
        }
      });
    }

    function newAiChat() {
      const cur = getActiveAiSession();
      if (cur && cur.messages.length === 0) {
        renderAiMessages();
        return;
      }
      createEmptyAiSession();
      renderAiHistoryList();
      renderAiMessages();
      const inp = document.getElementById('ai-input');
      if (inp) inp.focus();
    }

    function deleteCurrentAiChat() {
      const cur = getActiveAiSession();
      if (!cur) return;
      if (cur.messages.length === 0 && aiState.sessions.length <= 1) {
        showToast('Cuộc trò chuyện đang trống.');
        return;
      }
      deleteAiSession(cur.id);
      showToast('Đã xoá cuộc trò chuyện hiện tại.');
    }

    function toggleAiHistory() {
      const p = document.getElementById('ai-history-panel');
      if (!p) return;
      p.classList.toggle('hidden');
      if (!p.classList.contains('hidden')) renderAiHistoryList();
    }

    function renderAiHistoryList() {
      const list = document.getElementById('ai-history-list');
      if (!list) return;
      if (!aiState.sessions.length) {
        list.innerHTML = '<div class="text-[11.5px] text-muted py-2">Chưa có lịch sử hội thoại.</div>';
        return;
      }
      list.innerHTML = aiState.sessions.map((s) => {
        const active = s.id === aiState.activeSessionId;
        return `
          <div class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border ${active ? 'bg-panel border-teal/40 text-ink' : 'bg-obsidian/70 border-hairline text-zinc-300 hover:bg-panel/60'} cursor-pointer"
            onclick="selectAiSession('${s.id}')">
            <div class="min-w-0 flex-1">
              <div class="text-[12px] font-medium truncate">${escapeHtmlAi(s.title)}</div>
              <div class="text-[10px] font-mono text-muted">${s.messages.length} tin nhắn</div>
            </div>
            <button onclick="event.stopPropagation(); deleteAiSession('${s.id}')" class="p-1 rounded text-muted hover:text-rose" title="Xoá phiên">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        `;
      }).join('');
      refreshIcons();
    }

    function selectAiSession(id) {
      aiState.activeSessionId = id;
      const p = document.getElementById('ai-history-panel');
      if (p) p.classList.add('hidden');
      renderAiMessages();
    }

    function deleteAiSession(id) {
      aiState.sessions = aiState.sessions.filter((x) => x.id !== id);
      if (!aiState.sessions.length) createEmptyAiSession();
      else if (aiState.activeSessionId === id) aiState.activeSessionId = aiState.sessions[0].id;
      saveAiSessions();
      renderAiHistoryList();
      renderAiMessages();
    }

    function clearAllAiHistory() {
      aiState.sessions = [];
      createEmptyAiSession();
      renderAiHistoryList();
      renderAiMessages();
      showToast('Đã xoá toàn bộ lịch sử DIPRE AI.');
    }

    function escapeHtmlAi(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function renderAiMarkdown(mdText) {
      const codeBlocks = [];
      const raw = String(mdText || '').replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
        const idx = codeBlocks.length;
        const cleanLang = escapeHtmlAi(lang || 'text');
        const cleanCode = escapeHtmlAi(code.replace(/\n$/, ''));
        codeBlocks.push(
          `<div class="ai-code-card">` +
          `<div class="ai-code-head"><span>${cleanLang}</span>` +
          `<button onclick="copyAiCode(this)" class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-panel hover:bg-[#232329] text-zinc-300 transition-colors"><i data-lucide="copy" class="w-3 h-3"></i><span>Copy</span></button>` +
          `</div><pre><code class="ai-pre-code">${cleanCode}</code></pre></div>`
        );
        return `@@CODEBLOCK_${idx}@@`;
      });

      let html = escapeHtmlAi(raw);
      html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');
      html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong class="text-white font-semibold">$1</strong>');
      html = html.replace(/\*([^*\n]+)\*/g, '<em class="text-zinc-300">$1</em>');
      html = html.replace(/^###\s+(.+)$/gm, '<h3>$1</h3>');
      html = html.replace(/^##\s+(.+)$/gm, '<h3>$1</h3>');

      const lines = html.split('\n');
      let out = [];
      let inUl = false;
      let inOl = false;

      const closeLists = () => {
        if (inUl) { out.push('</ul>'); inUl = false; }
        if (inOl) { out.push('</ol>'); inOl = false; }
      };

      for (const ln of lines) {
        const t = ln.trim();
        if (!t) {
          closeLists();
          continue;
        }
        if (t.startsWith('@@CODEBLOCK_') && t.endsWith('@@')) {
          closeLists();
          out.push(t);
          continue;
        }
        if (t.startsWith('<h3>')) {
          closeLists();
          out.push(t);
          continue;
        }
        const ulMatch = t.match(/^[-*•]\s+(.+)$/);
        if (ulMatch) {
          if (inOl) { out.push('</ol>'); inOl = false; }
          if (!inUl) { out.push('<ul>'); inUl = true; }
          out.push(`<li>${ulMatch[1]}</li>`);
          continue;
        }
        const olMatch = t.match(/^\d+\.\s+(.+)$/);
        if (olMatch) {
          if (inUl) { out.push('</ul>'); inUl = false; }
          if (!inOl) { out.push('<ol>'); inOl = true; }
          out.push(`<li>${olMatch[1]}</li>`);
          continue;
        }
        closeLists();
        out.push(`<p>${t}</p>`);
      }
      closeLists();

      let finalHtml = out.join('\n');
      codeBlocks.forEach((blk, idx) => {
        finalHtml = finalHtml.replace(`@@CODEBLOCK_${idx}@@`, blk);
      });
      return finalHtml;
    }

    function copyAiCode(btn) {
      const card = btn.closest('.ai-code-card');
      const codeEl = card ? card.querySelector('code') : null;
      if (!codeEl) return;
      navigator.clipboard.writeText(codeEl.textContent || '');
      const span = btn.querySelector('span');
      if (span) {
        const prev = span.textContent;
        span.textContent = 'Copied!';
        setTimeout(() => { span.textContent = prev; }, 1400);
      }
      showToast('Đã sao chép đoạn mã vào Clipboard.');
    }

    function copyAiMsgText(idx) {
      const sess = getActiveAiSession();
      const msg = sess.messages[idx];
      if (!msg) return;
      navigator.clipboard.writeText(msg.content || '');
      showToast('Đã sao chép câu trả lời DIPRE AI.');
    }

    function parseRpcJsonFromText(content) {
      const blocks = [...String(content || '').matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].map(m => m[1]);
      if (!blocks.length) {
        const inline = String(content || '').match(/\{[\s\S]*\}/);
        if (inline) blocks.push(inline[0]);
      }
      for (const raw of blocks) {
        try {
          const obj = JSON.parse(raw.trim());
          if (obj && typeof obj === 'object' && ('details' in obj || 'state' in obj || 'name' in obj)) {
            return obj;
          }
        } catch (e) { }
      }
      return null;
    }

    function applyAiRpcJson(idx) {
      const sess = getActiveAiSession();
      const msg = sess.messages[idx];
      if (!msg) return;
      const cfg = parseRpcJsonFromText(msg.content);
      if (!cfg) {
        showToast('Không tìm thấy JSON cấu hình RPC hợp lệ.');
        return;
      }
      const setVal = (id, v) => {
        const el = document.getElementById(id);
        if (el && v !== undefined && v !== null) el.value = String(v);
      };
      setVal('rpc-name', cfg.name);
      if (cfg.type) {
        const sel = document.getElementById('rpc-type');
        const tLow = String(cfg.type).toLowerCase();
        if (sel && ['playing', 'streaming', 'listening', 'watching', 'competing'].includes(tLow)) sel.value = tLow;
      }
      setVal('rpc-details', cfg.details);
      setVal('rpc-state', cfg.state);
      setVal('rpc-large-img', cfg.large_image);
      setVal('rpc-small-img', cfg.small_image);
      setVal('rpc-btn1', cfg.btn1_text);
      setVal('rpc-btn1-url', cfg.btn1_url);
      setVal('rpc-btn2', cfg.btn2_text);
      setVal('rpc-btn2-url', cfg.btn2_url);
      if (typeof updateSimulator === 'function') updateSimulator();
      jumpTo('presence', 'custom');
      if (!aiState.expanded) closeAiDrawer();
      showToast('Đã điền cấu hình từ Ask DIPRE vào Presence Studio!');
    }

    async function runInboxAiAssist() {
      const msgs = state.activeInboxMessages || [];
      if (!msgs.length) {
        showToast('Hãy chọn một hội thoại có tin nhắn trước.');
        return;
      }
      const activeThread = state.inbox.find((m) => String(m.id) === String(state.activeInboxId));
      const panel = document.getElementById('inbox-ai-panel');
      const sumEl = document.getElementById('inbox-ai-summary');
      const sugEl = document.getElementById('inbox-ai-suggestions');
      const btn = document.getElementById('inbox-ai-btn');
      if (!panel || !sumEl || !sugEl) return;

      panel.classList.remove('hidden');
      sumEl.textContent = 'Ask DIPRE đang đọc và tóm tắt hội thoại...';
      sugEl.innerHTML = '';
      if (btn) btn.disabled = true;

      try {
        const res = await fetch('/api/ai/inbox-assist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            thread_name: activeThread ? activeThread.from : 'Hội thoại Discord',
            messages: msgs.slice(-15).map(m => ({ author_name: m.author_name, content: m.content })),
          }),
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          sumEl.textContent = data.summary || '';
          const sugs = Array.isArray(data.suggestions) ? data.suggestions : [];
          sugEl.innerHTML = sugs.map(s => `
            <button onclick="document.getElementById('inbox-reply-input').value=${JSON.stringify(s)}; document.getElementById('inbox-reply-input').focus();"
              class="px-2 py-1 rounded bg-obsidian hover:bg-panel border border-hairline hover:border-teal/40 text-[11px] text-zinc-200 text-left transition-colors">
              ${escapeHtmlAi(s)}
            </button>
          `).join('');
        } else {
          sumEl.textContent = data.error || 'Không tóm tắt được lúc này.';
        }
      } catch (e) {
        sumEl.textContent = 'Lỗi kết nối tới Ask DIPRE.';
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    function buildSmartActionPills(content, msgIdx) {
      const low = (content || '').toLowerCase();
      const pills = [];
      if (typeof msgIdx === 'number' && parseRpcJsonFromText(content)) {
        pills.push(`<button onclick="applyAiRpcJson(${msgIdx})" class="px-2.5 py-1 rounded-md bg-teal/15 hover:bg-teal/25 border border-teal/40 text-[11px] font-semibold text-teal flex items-center gap-1 transition-colors"><i data-lucide="wand-2" class="w-3 h-3"></i><span>Áp dụng vào Presence</span></button>`);
      }
      if (low.includes('presence') || low.includes('rpc')) {
        pills.push(`<button onclick="setWorkspace('presence'); if(!aiState.expanded) closeAiDrawer();" class="px-2.5 py-1 rounded-md bg-panel hover:bg-[#232329] border border-hairline text-[11px] font-medium text-teal flex items-center gap-1 transition-colors"><i data-lucide="radio" class="w-3 h-3"></i><span>Mở Presence Studio</span></button>`);
      }
      if (low.includes('voice')) {
        pills.push(`<button onclick="setWorkspace('voice'); if(!aiState.expanded) closeAiDrawer();" class="px-2.5 py-1 rounded-md bg-panel hover:bg-[#232329] border border-hairline text-[11px] font-medium text-teal flex items-center gap-1 transition-colors"><i data-lucide="mic" class="w-3 h-3"></i><span>Mở Voice &amp; Audio</span></button>`);
      }
      if (low.includes('sniper') || low.includes('quest') || low.includes('anti-ban')) {
        pills.push(`<button onclick="setWorkspace('automation'); if(!aiState.expanded) closeAiDrawer();" class="px-2.5 py-1 rounded-md bg-panel hover:bg-[#232329] border border-hairline text-[11px] font-medium text-amber flex items-center gap-1 transition-colors"><i data-lucide="shield-check" class="w-3 h-3"></i><span>Mở Automation &amp; Guard</span></button>`);
      }
      if (low.includes('userbot') || low.includes('prefix')) {
        pills.push(`<button onclick="setWorkspace('userbot'); if(!aiState.expanded) closeAiDrawer();" class="px-2.5 py-1 rounded-md bg-panel hover:bg-[#232329] border border-hairline text-[11px] font-medium text-zinc-200 flex items-center gap-1 transition-colors"><i data-lucide="terminal" class="w-3 h-3"></i><span>Mở UserBot Core</span></button>`);
      }
      return pills.slice(0, 3).join('');
    }

    function renderAiMessages() {
      const container = document.getElementById('ai-chat-feed-inner');
      const feed = document.getElementById('ai-chat-feed');
      if (!container || !feed) return;

      const sess = getActiveAiSession();
      if (!sess.messages.length && !aiState.loading) {
        container.innerHTML = `
          <div class="py-8 text-center space-y-5">
            <div class="w-12 h-12 mx-auto rounded-2xl bg-[#09090D] border border-teal/40 flex items-center justify-center p-2 shadow-[0_0_24px_rgba(31,202,173,0.18)]">
              ${DIPRE_CHAT_LOGO_SVG}
            </div>
            <div class="space-y-1.5">
              <h3 class="font-display text-lg font-semibold text-ink">Ask DIPRE sẵn sàng</h3>
              <p class="text-[12.5px] text-muted max-w-sm mx-auto leading-relaxed">
                Trợ lý RAG chuyên biệt cho DIPRE Studio v5.0 &amp; 34 Cogs UserBot — tự động bảo vệ Rate-Limit an toàn cho tài khoản.
              </p>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-left max-w-lg mx-auto pt-1">
              <button onclick="setAiTier('flash')" class="ai-tier-welcome-card p-3 rounded-xl bg-[#151519] hover:bg-[#1B1B21] border ${aiState.tier === 'flash' ? 'border-teal/55' : 'border-hairline'} transition-colors">
                <div class="text-[12px] font-semibold text-teal flex items-center gap-1.5">${DIPRE_FLASH_SVG}<span>DIPRE Flash</span></div>
                <div class="text-[10.5px] text-muted mt-1 leading-snug">Siêu tốc để hỏi nhanh, tra lệnh &amp; chỉnh cấu hình.</div>
              </button>
              <button onclick="setAiTier('standard')" class="ai-tier-welcome-card p-3 rounded-xl bg-[#151519] hover:bg-[#1B1B21] border ${aiState.tier === 'standard' ? 'border-sky-400/55' : 'border-hairline'} transition-colors">
                <div class="text-[12px] font-semibold text-sky-400 flex items-center gap-1.5">${DIPRE_STD_SVG}<span>DIPRE Standard</span></div>
                <div class="text-[10.5px] text-muted mt-1 leading-snug">Cân bằng, ổn định cao cho mọi tác vụ hằng ngày.</div>
              </button>
              <button onclick="setAiTier('pro')" class="ai-tier-welcome-card p-3 rounded-xl bg-[#151519] hover:bg-[#1B1B21] border ${aiState.tier === 'pro' ? 'border-amber/55' : 'border-hairline'} transition-colors">
                <div class="text-[12px] font-semibold text-amber flex items-center gap-1.5">${DIPRE_PRO_SVG}<span>DIPRE Pro</span></div>
                <div class="text-[10.5px] text-muted mt-1 leading-snug">Chuyên sâu cho RPC, JSON &amp; tối ưu Anti-Ban khó.</div>
              </button>
            </div>
          </div>
        `;
        refreshIcons();
        return;
      }

      let html = sess.messages.map((m, idx) => {
        if (m.role === 'user') {
          return `
            <div class="flex justify-end">
              <div class="ai-user-bubble max-w-[85%] px-3.5 py-2.5 rounded-2xl rounded-br-sm bg-[#1E1E24] border border-white/10 text-[13px] text-ink leading-relaxed whitespace-pre-wrap">${escapeHtmlAi(m.content)}</div>
            </div>
          `;
        }
        const cleanMeta = (m.meta || '').replace(/[⚡🧠]/g, '').replace(/\s+/g, ' ').trim();
        const msgTier = m.tier || (cleanMeta.toLowerCase().includes('pro') ? 'pro' : (cleanMeta.toLowerCase().includes('standard') ? 'standard' : 'flash'));
        const metaIcon = msgTier === 'pro'
          ? `<span class="text-amber inline-flex items-center">${DIPRE_PRO_SVG}</span>`
          : (msgTier === 'standard'
            ? `<span class="text-sky-400 inline-flex items-center">${DIPRE_STD_SVG}</span>`
            : `<span class="text-teal inline-flex items-center">${DIPRE_FLASH_SVG}</span>`);
        const metaStr = cleanMeta
          ? `<span class="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-500">${metaIcon}<span>${escapeHtmlAi(cleanMeta)}</span></span>`
          : '';
        const actionPills = buildSmartActionPills(m.content, idx);
        return `
          <div class="flex items-start gap-2.5">
            <div class="w-7 h-7 rounded-full bg-[#09090D] border border-teal/40 flex items-center justify-center p-1 shrink-0 mt-0.5 overflow-hidden">
              ${DIPRE_CHAT_LOGO_SVG}
            </div>
            <div class="min-w-0 flex-1 space-y-2">
              <div class="ai-md text-[13px] text-zinc-200">${renderAiMarkdown(m.content)}</div>
              <div class="flex flex-wrap items-center gap-1.5 pt-1">
                ${actionPills}
                <button onclick="copyAiMsgText(${idx})" class="px-2 py-1 rounded-md bg-transparent hover:bg-panel text-[11px] text-muted hover:text-ink flex items-center gap-1 transition-colors">
                  <i data-lucide="copy" class="w-3 h-3"></i><span>Copy</span>
                </button>
                ${metaStr}
              </div>
            </div>
          </div>
        `;
      }).join('');

      if (aiState.loading) {
        const thinkLbl = AI_THINK_LABELS[aiState.think] || 'Trung bình';
        const tierBadge = aiState.tier === 'pro'
          ? `<span class="inline-flex items-center gap-1 text-amber font-medium">${DIPRE_PRO_SVG}<span>DIPRE Pro</span></span>`
          : (aiState.tier === 'standard'
            ? `<span class="inline-flex items-center gap-1 text-sky-400 font-medium">${DIPRE_STD_SVG}<span>DIPRE Standard</span></span>`
            : `<span class="inline-flex items-center gap-1 text-teal font-medium">${DIPRE_FLASH_SVG}<span>DIPRE Flash</span></span>`);
        html += `
          <div class="flex items-start gap-2.5">
            <div class="w-7 h-7 rounded-full bg-[#09090D] border border-teal/40 flex items-center justify-center p-1 shrink-0 mt-0.5 overflow-hidden">
              ${DIPRE_CHAT_LOGO_SVG}
            </div>
            <div class="ai-typing-bubble px-3.5 py-2.5 rounded-xl bg-[#141418] border border-hairline flex items-center gap-2.5">
              <div class="flex items-center gap-1">
                <span class="ai-typing-dot"></span><span class="ai-typing-dot"></span><span class="ai-typing-dot"></span>
              </div>
              <span class="text-[12px] text-muted flex items-center gap-1.5">${tierBadge}<span>· Tư duy ${thinkLbl}...</span></span>
            </div>
          </div>
        `;
      }

      container.innerHTML = html;
      refreshIcons();
      feed.scrollTop = feed.scrollHeight;
    }

    function autoResizeAiInput(el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 140) + 'px';
    }

    function handleAiInputKey(e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendAiMessage();
      }
    }

    async function sendAiMessage(presetText) {
      if (aiState.loading) return;
      const inp = document.getElementById('ai-input');
      const text = (presetText || (inp ? inp.value : '') || '').trim();
      if (!text) return;

      if (!presetText && inp) {
        inp.value = '';
        inp.style.height = 'auto';
      }

      const sess = getActiveAiSession();
      if (sess.messages.length === 0) {
        sess.title = text.slice(0, 42) + (text.length > 42 ? '...' : '');
      }
      const historyToSend = sess.messages.slice(-8).map((m) => ({ role: m.role, content: m.content }));
      sess.messages.push({ role: 'user', content: text });
      sess.updatedAt = Date.now();
      saveAiSessions();

      aiState.loading = true;
      const sendBtn = document.getElementById('ai-send-btn');
      if (sendBtn) sendBtn.disabled = true;
      renderAiMessages();

      try {
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            tier: aiState.tier,
            reasoning_level: aiState.think,
            workspace: state.workspace,
            history: historyToSend,
          }),
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          const latSec = ((data.latency_ms || 0) / 1000).toFixed(2);
          const lvLbl = data.reasoning_label || AI_THINK_LABELS[aiState.think] || 'Trung bình';
          sess.messages.push({
            role: 'assistant',
            tier: data.tier || aiState.tier,
            content: data.reply,
            meta: `${(data.tier_name || 'DIPRE AI').replace(/[⚡🧠]/g, '').trim()} • ${lvLbl} • ${latSec}s`,
          });
        } else {
          sess.messages.push({
            role: 'assistant',
            content: `⚠️ **Thông báo:** ${data.error || 'Không thể kết nối tới DIPRE AI lúc này.'}`,
            meta: 'Rate-Safe Guard',
          });
        }
      } catch (err) {
        sess.messages.push({
          role: 'assistant',
          content: `⚠️ **Lỗi kết nối:** Không gửi được yêu cầu tới máy chủ DIPRE.`,
          meta: 'Network Error',
        });
      } finally {
        aiState.loading = false;
        if (sendBtn) sendBtn.disabled = false;
        saveAiSessions();
        renderAiHistoryList();
        renderAiMessages();
      }
    }
    async function enrollDiscordQuest(questId) {
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/quests/${encodeURIComponent(questId)}/enroll`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ account_id: accIdParam })
        });
        const data = await res.json();
        if (data && data.success) { showToast('Đã nhận Nhiệm Vụ Discord!'); openDiscordSpecialView('quests'); }
        else showToast((data && data.message) || 'Không nhận được nhiệm vụ');
      } catch (e) { showToast(e.message || 'Không thể nhận nhiệm vụ do lỗi kết nối.'); }
    }

    async function claimDiscordQuest(questId, captchaPayload = null) {
      const mainAcc = getMainAccount();
      const accIdParam = mainAcc ? (mainAcc.main ? 'main' : (mainAcc.db_id || mainAcc.id)) : 'main';
      try {
        const res = await fetch(`/api/discord/quests/${encodeURIComponent(questId)}/claim`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ account_id: accIdParam, ...(captchaPayload || {}) })
        });
        const data = await res.json();
        if (data && data.captcha_required) return openDiscordCaptchaModal(data, (cap) => claimDiscordQuest(questId, cap));
        if (data && data.success) { showToast('Đã nhận Phần Thưởng Nhiệm Vụ!'); openDiscordSpecialView('quests'); }
        else showToast((data && data.message) || 'Chưa thể nhận phần thưởng');
      } catch (e) { showToast(e.message || 'Không thể nhận phần thưởng do lỗi kết nối.'); }
    }

