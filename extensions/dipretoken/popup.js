const btnFetch = document.getElementById('btn-fetch');
const btnCopy = document.getElementById('btn-copy');
const btnToggle = document.getElementById('btn-toggle');
const tokenBox = document.getElementById('token-box');
const tokenInput = document.getElementById('token-input');
const statusEl = document.getElementById('status-msg');

function setStatus(msg, cls = '') {
  statusEl.textContent = msg;
  statusEl.className = 'status' + (cls ? ' ' + cls : '');
}

btnToggle.addEventListener('click', () => {
  const isPwd = tokenInput.type === 'password';
  tokenInput.type = isPwd ? 'text' : 'password';
  btnToggle.textContent = isPwd ? 'Ẩn' : 'Hiện';
});

btnCopy.addEventListener('click', async () => {
  if (!tokenInput.value) return;
  try {
    await navigator.clipboard.writeText(tokenInput.value);
    setStatus('Đã sao chép Token vào khay nhớ tạm!', 'ok');
  } catch (e) {
    tokenInput.type = 'text';
    tokenInput.select();
    document.execCommand('copy');
    setStatus('Đã sao chép Token!', 'ok');
  }
});

btnFetch.addEventListener('click', async () => {
  setStatus('Đang kiểm tra tab Discord...');
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url || !tab.url.startsWith('https://discord.com/')) {
      setStatus('Vui lòng mở tab https://discord.com trước.', 'err');
      return;
    }
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: 'MAIN',
      func: () => {
        try {
          let found = '';
          if (window.webpackChunkdiscord_app) {
            window.webpackChunkdiscord_app.push([
              [Math.random()],
              {},
              (req) => {
                if (!req || !req.c) return;
                for (const m of Object.values(req.c)) {
                  const exp = m && m.exports;
                  if (!exp) continue;
                  const cand = exp.default || exp;
                  if (cand && typeof cand.getToken === 'function') {
                    const t = cand.getToken();
                    if (typeof t === 'string' && t.length > 20) {
                      found = t;
                      break;
                    }
                  }
                }
              },
            ]);
          }
          if (!found && window.localStorage && window.localStorage.token) {
            found = String(window.localStorage.token).replace(/^"|"$/g, '');
          }
          return found;
        } catch (e) {
          return '';
        }
      },
    });
    const tok = results && results[0] && results[0].result ? String(results[0].result).trim() : '';
    if (!tok) {
      setStatus('Không tìm thấy Token. Hãy đăng nhập Discord rồi thử lại.', 'err');
      return;
    }
    tokenInput.value = tok;
    tokenBox.classList.remove('hidden');
    setStatus('Đã lấy Token thành công! Bấm Sao Chép Token.', 'ok');
  } catch (err) {
    setStatus('Lỗi: ' + (err && err.message ? err.message : 'Không thể đọc tab.'), 'err');
  }
});
