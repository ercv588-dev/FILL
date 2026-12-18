const fs = require('fs');
const path = require('path');

const dir = __dirname;
const srcPath = path.join(dir, 'fill.js');
const rawCode = fs.readFileSync(srcPath, 'utf8');
const versionMatch = rawCode.match(/const\s+VERSION\s*=\s*['"]([^'"]+)['"]/);
const VERSION = versionMatch ? versionMatch[1] : '1.0.0';

// Safe JS-aware whitespace & comment compactor (preserves strings, template literals, and regexes verbatim)
function compactJs(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  const isIdent = (ch) => /[A-Za-z0-9_$]/.test(ch);
  let lastNonWs = '';

  while (i < n) {
    const ch = src[i];
    const next = src[i + 1] || '';

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '\'' || ch === '"') {
      const q = ch;
      out += ch;
      i++;
      while (i < n) {
        const c = src[i];
        out += c;
        i++;
        if (c === '\\' && i < n) { out += src[i]; i++; continue; }
        if (c === q) break;
      }
      lastNonWs = q;
      continue;
    }
    if (ch === '`') {
      let tpl = '`';
      i++;
      while (i < n) {
        const c = src[i];
        tpl += c;
        i++;
        if (c === '\\' && i < n) { tpl += src[i]; i++; continue; }
        if (c === '`') break;
      }
      tpl = tpl.replace(/\n[ \t]+/g, '\n').replace(/>\n+</g, '><');
      if (tpl.includes('<style>')) {
        tpl = tpl.replace(/<style>[\s\S]*?<\/style>/g, (s) =>
          s.replace(/\n/g, '').replace(/\s*([{};:,])\s*/g, '$1')
        );
      }
      out += tpl;
      lastNonWs = '`';
      continue;
    }
    if (ch === '/' && (!lastNonWs || '(=,[!&|?:;{}\n'.includes(lastNonWs))) {
      out += ch;
      i++;
      let inClass = false;
      while (i < n) {
        const c = src[i];
        out += c;
        i++;
        if (c === '\\' && i < n) { out += src[i]; i++; continue; }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) break;
      }
      lastNonWs = '/';
      continue;
    }
    if (/\s/.test(ch)) {
      let hasNewline = false;
      while (i < n && /\s/.test(src[i])) {
        if (src[i] === '\n') hasNewline = true;
        i++;
      }
      const nextCh = src[i] || '';
      const prevCh = out[out.length - 1] || '';
      if (!prevCh || !nextCh) continue;
      if (isIdent(prevCh) && isIdent(nextCh)) {
        out += hasNewline ? '\n' : ' ';
      } else if (
        hasNewline &&
        (prevCh === ')' || prevCh === ']' || prevCh === '\'' || prevCh === '"' || prevCh === '`' || isIdent(prevCh)) &&
        (nextCh === '(' || nextCh === '[' || nextCh === '`' || isIdent(nextCh))
      ) {
        out += '\n';
      } else if ((prevCh === '+' && nextCh === '+') || (prevCh === '-' && nextCh === '-')) {
        out += ' ';
      }
      continue;
    }
    out += ch;
    lastNonWs = ch;
    i++;
  }
  return out;
}

const compactCode = compactJs(rawCode);

const LIVE_HOST = 'https://ercv588-dev.github.io/FILL';
const LIVE_SCRIPT_URL = `${LIVE_HOST}/fill.js`;

// Tiny auto-updating loader bookmarklet (~230 bytes — Chrome Sync safe!)
const autoLoaderCode = `(()=>{const s=document.createElement('script');s.src='${LIVE_SCRIPT_URL}?t='+Date.now();s.onerror=()=>alert('FILL could not reach GitHub Pages. Use the Offline Bookmarklet in install-fill.html.');document.head.appendChild(s);})();`;
const autoLoaderUri = 'javascript:' + autoLoaderCode.replace(/[%#?"<>\n\r\t]/g, (ch) => encodeURIComponent(ch));
new Function(decodeURIComponent(autoLoaderUri.slice('javascript:'.length)));

// Offline full bookmarklet URI (fallback)
const offlineBookmarkletUri =
  'javascript:' + compactCode.replace(/[%#?"<>\n\r\t]/g, (ch) => encodeURIComponent(ch));
new Function(decodeURIComponent(offlineBookmarkletUri.slice('javascript:'.length)));

fs.writeFileSync(path.join(dir, 'fill-bookmarklet.txt'), autoLoaderUri, 'utf8');
fs.writeFileSync(
  path.join(dir, 'version.json'),
  JSON.stringify({ version: VERSION, updatedAt: new Date().toISOString() }, null, 2),
  'utf8'
);

function escapeHtmlAttr(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const installerHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Install FILL v${VERSION}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; background: #141925; color: #e2e8f0; line-height: 1.55; padding: 32px 16px; }
  .wrap { max-width: 780px; margin: 0 auto; background: #1e2433; border: 1px solid rgba(148,163,184,0.2); border-radius: 16px; box-shadow: 0 20px 50px rgba(0,0,0,0.45); overflow: hidden; }
  .hero { background: linear-gradient(135deg, #171c28 0%, #262f47 100%); color: #f8fafc; padding: 28px 32px; border-bottom: 1px solid rgba(148,163,184,0.16); }
  .hero h1 { margin: 0 0 6px; font-size: 22px; }
  .hero p { margin: 0; color: #94a3b8; font-size: 14px; }
  .content { padding: 28px 32px; }
  .drag-box { border: 1.5px dashed rgba(129,140,248,0.45); background: rgba(99,102,241,0.1); border-radius: 12px; padding: 24px; text-align: center; margin-bottom: 24px; }
  .bookmarklet-btn { display: inline-block; background: linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%); color: #ffffff; text-decoration: none; font-weight: 700; font-size: 15px; padding: 12px 26px; border-radius: 999px; box-shadow: 0 6px 20px rgba(37,99,235,0.42); cursor: grab; }
  .bookmarklet-btn:hover { filter: brightness(1.1); }
  .hint { font-size: 13px; color: #cbd5e1; margin-top: 12px; }
  h2 { font-size: 16px; margin: 22px 0 8px; color: #f8fafc; }
  ol, ul { padding-left: 20px; margin: 6px 0 14px; font-size: 14px; color: #cbd5e1; }
  li { margin-bottom: 6px; }
  .btn-row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 10px; }
  button.copy-btn { background: linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%); color: #fff; border: none; border-radius: 8px; padding: 9px 14px; font-size: 13px; font-weight: 600; cursor: pointer; }
  button.copy-btn.secondary { background: #2f3950; color: #e2e8f0; border: 1px solid rgba(148,163,184,0.25); }
  .toast { display: inline-block; margin-left: 10px; font-size: 13px; color: #6ee7b7; font-weight: 600; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-top: 12px; }
  .card { background: #262e40; border: 1px solid rgba(148,163,184,0.16); border-radius: 10px; padding: 12px 14px; font-size: 13px; color: #cbd5e1; }
  .card b { display: block; margin-bottom: 4px; color: #f8fafc; }
  code { background: #171c28; color: #c7d2fe; padding: 2px 6px; border-radius: 5px; font-size: 12.5px; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <h1>&#128196; FILL <span style="font-size:12px;background:#2563eb;color:#fff;padding:3px 9px;border-radius:999px;vertical-align:middle;margin-left:6px;">v${VERSION}</span></h1>
      <p>Zero-install browser automation suite for document rework (FCN, SB, FDS, MOP, WIC) &amp; Fillable PDF Forms.</p>
    </div>
    <div class="content">
      <div class="drag-box">
        <a class="bookmarklet-btn" href="${escapeHtmlAttr(autoLoaderUri)}">&#128196; FILL</a>
        <div class="hint">
          <b>Drag this blue button up to your browser's Bookmarks Bar — once!</b><br />
          Auto-updates to the latest version (<b>v${VERSION}</b>) on every click &amp; syncs across Chrome on Mac &amp; Windows.<br />
          (Show Bookmarks Bar: <code>Cmd + Shift + B</code> on Mac · <code>Ctrl + Shift + B</code> on Windows)
        </div>
      </div>

      <h2>How to Use</h2>
      <ol>
        <li>Open your <b>Verdex</b> chat workspace in any modern browser (or any tab for direct Fillable Forms conversion).</li>
        <li>Click the <b>&#128196; FILL</b> bookmark in your bookmarks bar.</li>
        <li>Choose one of the 6 tools (scroll wheel supported), drop your files, and click <b>Run Pipeline</b>.</li>
        <li>Optional: Load your local <code>.docx/.dotx</code> template once — it is cached privately in your browser's IndexedDB only.</li>
      </ol>

      <h2>Included Tools</h2>
      <div class="grid">
        <div class="card"><b>Thermal FCN &amp; SB</b>Verdex (Writara) pre-processing → formatted <code>.docx</code> + <code>.report.json</code>.</div>
        <div class="card"><b>FDS, MOP &amp; WIC</b>Verdex (Writara) pre-processing → structured <code>[DRAFT]</code> <code>.docx</code> + <code>.report.json</code>.</div>
        <div class="card"><b>Fillable Forms</b>Bypasses Verdex — converts <code>.pdf</code> directly to <code>_fillable.pdf</code> in-browser.</div>
      </div>

      <h2>Alternative Install (Manual Bookmark or DevTools Console)</h2>
      <div class="btn-row">
        <button class="copy-btn" id="copy-bm">Copy Auto-Update Bookmarklet</button>
        <button class="copy-btn secondary" id="copy-off">Copy Offline Bookmarklet</button>
        <button class="copy-btn secondary" id="copy-js">Copy DevTools Console Script</button>
        <span class="toast" id="toast"></span>
      </div>
    </div>
  </div>

  <textarea id="raw-bm" style="display:none;">${escapeHtmlAttr(autoLoaderUri)}</textarea>
  <textarea id="raw-off" style="display:none;">${escapeHtmlAttr(offlineBookmarkletUri)}</textarea>
  <textarea id="raw-js" style="display:none;">${escapeHtmlAttr(rawCode)}</textarea>
  <script>
    function showToast(msg) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      setTimeout(() => { if (t.textContent === msg) t.textContent = ''; }, 2500);
    }
    async function copyFrom(id, label) {
      const val = document.getElementById(id).value;
      try { await navigator.clipboard.writeText(val); } catch (e) {
        const ta = document.createElement('textarea'); ta.value = val;
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      showToast('Copied ' + label + '!');
    }
    document.getElementById('copy-bm').addEventListener('click', () => copyFrom('raw-bm', 'Auto-Update Bookmarklet'));
    document.getElementById('copy-off').addEventListener('click', () => copyFrom('raw-off', 'Offline Bookmarklet'));
    document.getElementById('copy-js').addEventListener('click', () => copyFrom('raw-js', 'DevTools Console Script'));
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(dir, 'install-fill.html'), installerHtml, 'utf8');
fs.writeFileSync(path.join(dir, 'index.html'), installerHtml, 'utf8');
console.log('Built install-fill.html, index.html, fill-bookmarklet.txt, and version.json');
console.log('Auto-Update Bookmarklet length:', autoLoaderUri.length, 'chars (Chrome Sync safe!)');
console.log('Offline Bookmarklet length:', offlineBookmarkletUri.length, 'chars');
