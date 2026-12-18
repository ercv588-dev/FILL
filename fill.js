/**
 * FILL — Browser-Based Document Rework & Fillable Forms Automation Suite
 * Zero-install, cross-browser (Chrome, Edge, Firefox, Safari) on Windows & macOS.
 *
 * Pipeline:
 * - Standard Docs (Thermal FCN, Thermal SB, FDS, MOP, WIC):
 *     Step 1: Send input document to Verdex (Writara mode) on AWS QuickSuite & capture output.
 *     Step 2: Convert Verdex output into formatted .docx (+ .report.json) 100% client-side.
 * - Fillable Forms:
 *     Bypasses Verdex — converts .pdf -> _fillable.pdf directly in-browser.
 *
 * Privacy & Sanitization:
 * - 100% client-side processing using self-hosted libraries (no third-party CDNs).
 * - Optional local .docx/.dotx templates are cached privately in browser IndexedDB only.
 */
(function () {
  'use strict';

  const VERSION = '1.0.7';
  const LIVE_HOST = 'https://ercv588-dev.github.io/FILL';
  const LIVE_SCRIPT_URL = `${LIVE_HOST}/fill.js`;
  const LIVE_VERSION_URL = `${LIVE_HOST}/version.json`;
  const LIBS_BASE = `${LIVE_HOST}/libs`;
  const PANEL_ID = 'fill-automation-panel';

  // Always replace any older panel version on click so updates take effect immediately
  const existing = document.getElementById(PANEL_ID);
  if (existing) {
    try {
      if (window.__fillSuite && window.__fillSuite.state) {
        window.__fillSuite.state.stopRequested = true;
      }
    } catch (_) {}
    existing.remove();
  }

  // ---------- Tool Registry (matches all 6 Python FILL tools) ----------
  const TOOLS = [
    {
      id: 'fcn',
      label: 'Thermal FCN',
      accepts: ['.pdf', '.docx'],
      usesVerdex: true,
      outputDesc: '{stem}_REVIEW_DRAFT_{ts}.docx + .report.json',
      sections: [
        'PRIORITY – SERVICE TYPE',
        'FCN DURATION',
        'SERVICE REQUEST CLOSEOUT',
        'SERVICE PLAN',
        'CONCERN',
        'Affected Customer',
        'SYMPTOM',
        'SOLUTION',
        'SERVICE REQUEST',
        'Tools Required',
        'Parts Required',
        'Contact Information'
      ],
      writaraPrompt: (name) =>
        `Writara mode: Rework the attached Field Change Notice ("${name}") into clean, structured technical documentation. ` +
        `Return well-structured Markdown with these exact headings where supported by the source: ` +
        `Document Metadata (FCN Number, Product Line, Description, Priority, Date), PRIORITY - SERVICE TYPE, FCN DURATION, ` +
        `SERVICE REQUEST CLOSEOUT, SERVICE PLAN, CONCERN, Affected Customer, SYMPTOM, SOLUTION, SERVICE REQUEST, ` +
        `Tools Required, Parts Required (as a Markdown table: Part Number | Description | Quantity | Remarks), and Contact Information. ` +
        `Flag any missing required metadata with [REVIEW REQUIRED - not established by source].`
    },
    {
      id: 'sb',
      label: 'Thermal SB',
      accepts: ['.pdf', '.docx'],
      usesVerdex: true,
      outputDesc: '{stem}_REVIEW_DRAFT_{ts}.docx + .report.json',
      sections: [
        'REQUIRED ACTION - PRIORITY',
        'Models Involved',
        'CONCERN',
        'SOLUTION',
        'Service Procedure',
        'Contact Information'
      ],
      writaraPrompt: (name) =>
        `Writara mode: Rework the attached Service Bulletin ("${name}") into clean, structured technical documentation. ` +
        `Return well-structured Markdown with these exact headings where supported by the source: ` +
        `Document Metadata (SB Number, Product Line, Description, Priority, Originator, Date, Models Involved), ` +
        `REQUIRED ACTION - PRIORITY, Models Involved, CONCERN, SOLUTION, Service Procedure (numbered/bulleted steps), and Contact Information. ` +
        `Flag any missing required metadata with [REVIEW REQUIRED - not established by source].`
    },
    {
      id: 'fds',
      label: 'FDS',
      accepts: ['.docx', '.pdf'],
      usesVerdex: true,
      outputDesc: '[DRAFT] FDS {number}.docx + .report.json',
      sections: [
        'PRIORITY',
        'FDS DURATION',
        'SERVICE PLAN',
        'CONCERN',
        'SYMPTOM',
        'SOLUTION',
        'PARTS REQUIRED',
        'TOOLS REQUIRED',
        'PARTS DISPOSITION',
        'RECOMMENDED RETESTING PROCEDURE AFTER REWORK'
      ],
      writaraPrompt: (name) =>
        `Writara mode: Rework the attached Factory Directed Service document ("${name}") into clean, structured technical documentation. ` +
        `Return well-structured Markdown with these exact headings where supported by the source: ` +
        `Document Metadata (FDS Number, Product Line, Description, Duration, Priority), PRIORITY, FDS DURATION, SERVICE PLAN, ` +
        `CONCERN, SYMPTOM, SOLUTION (with Rework Procedure steps), PARTS REQUIRED (table: Part Number | Description | Quantity), ` +
        `TOOLS REQUIRED, PARTS DISPOSITION, and RECOMMENDED RETESTING PROCEDURE AFTER REWORK.`
    },
    {
      id: 'mop',
      label: 'MOP',
      accepts: ['.pdf', '.docx'],
      usesVerdex: true,
      outputDesc: '[DRAFT] {title}.docx + .report.json',
      sections: [
        'General Information',
        'Safety Considerations',
        'Required PPE',
        'Risk Assessment',
        'Required Parts, Tools, and Materials',
        'Procedure',
        'Sign-off Details'
      ],
      writaraPrompt: (name) =>
        `Writara mode: Rework the attached Method of Procedure ("${name}") into clean, structured technical documentation. ` +
        `Return well-structured Markdown with these exact headings: ` +
        `Document Metadata (Title, Document ID, Product Line), General Information, Safety Considerations, Required PPE, ` +
        `Risk Assessment, Required Parts, Tools, and Materials, Procedure (with clear numbered steps and any WARNING!/Caution:/Note: callouts), ` +
        `and Sign-off Details.`
    },
    {
      id: 'wic',
      label: 'WIC',
      accepts: ['.docx', '.pdf'],
      usesVerdex: true,
      outputDesc: '[DRAFT] {docId}.docx + .report.json',
      sections: [
        'General Information',
        'Checklist',
        'Pre-Inspection',
        'Pre-Startup',
        'Unit Operational',
        'Sign-off Details'
      ],
      writaraPrompt: (name) =>
        `Writara mode: Rework the attached Warranty Inspection Checklist ("${name}") into clean, structured technical documentation. ` +
        `Return well-structured Markdown with these exact headings: ` +
        `Document Metadata (Document ID, Product), General Information (Installer, Owner, Installation Date, Equipment Received), ` +
        `Checklist, Pre-Inspection (numbered verification steps), Pre-Startup, Unit Operational, and Sign-off Details.`
    },
    {
      id: 'fillable',
      label: 'Fillable Forms',
      accepts: ['.pdf'],
      usesVerdex: false,
      outputDesc: '{stem}_fillable.pdf (Direct — bypasses Verdex)',
      sections: [],
      writaraPrompt: () => ''
    }
  ];

  // ---------- Runtime State ----------
  const state = {
    toolIndex: 0,
    files: [],
    running: false,
    stopRequested: false,
    minimized: false,
    useVerdex: true,
    templatesLoaded: {},
    logs: []
  };

  // ---------- Self-Hosted Library Loader ----------
  const loadedLibs = {};
  function loadScriptOnce(url, globalCheck) {
    if (globalCheck && globalCheck()) return Promise.resolve();
    if (loadedLibs[url]) return loadedLibs[url];
    loadedLibs[url] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = url;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load self-hosted library: ${url}`));
      document.head.appendChild(s);
    });
    return loadedLibs[url];
  }

  async function ensureJSZip() {
    await loadScriptOnce(`${LIBS_BASE}/jszip.min.js`, () => typeof window.JSZip !== 'undefined');
    return window.JSZip;
  }

  async function ensurePdfLib() {
    await loadScriptOnce(`${LIBS_BASE}/pdf-lib.min.js`, () => typeof window.PDFLib !== 'undefined');
    return window.PDFLib;
  }

  async function ensurePdfJs() {
    await loadScriptOnce(`${LIBS_BASE}/pdf.min.js`, () => typeof window.pdfjsLib !== 'undefined');
    if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = `${LIBS_BASE}/pdf.worker.min.js`;
    }
    return window.pdfjsLib;
  }

  // ---------- Private Local Template Store (IndexedDB, never leaves browser) ----------
  const DB_NAME = 'fill_local_templates_v1';
  const STORE_NAME = 'templates';

  function openTemplateDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveLocalTemplate(toolId, name, arrayBuffer) {
    const db = await openTemplateDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ name, data: arrayBuffer, savedAt: Date.now() }, toolId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getLocalTemplate(toolId) {
    try {
      const db = await openTemplateDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(toolId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return null;
    }
  }

  async function clearLocalTemplate(toolId) {
    const db = await openTemplateDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(toolId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // ---------- Helpers ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function timestampTag() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }

  function hexId6() {
    return Math.random().toString(16).slice(2, 8).padEnd(6, '0');
  }

  function sanitizeFilename(name, fallback = 'Document') {
    const clean = String(name || '')
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100);
    return clean || fallback;
  }

  function fileStem(filename) {
    return String(filename || 'Document').replace(/\.[^.]+$/, '');
  }

  function fileExt(filename) {
    const m = String(filename || '').match(/(\.[^.]+)$/);
    return m ? m[1].toLowerCase() : '';
  }

  function escapeXml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1500);
  }

  async function sha256Hex(arrayBuffer) {
    try {
      const hash = await crypto.subtle.digest('SHA-256', arrayBuffer);
      return Array.from(new Uint8Array(hash))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch (_) {
      return '';
    }
  }

  // ---------- Source File Text Extraction (DOCX & PDF) ----------
  async function extractDocxText(arrayBuffer) {
    const JSZip = await ensureJSZip();
    const zip = await JSZip.loadAsync(arrayBuffer);
    const docXmlFile = zip.file('word/document.xml');
    if (!docXmlFile) throw new Error('Invalid DOCX: missing word/document.xml');
    const xmlStr = await docXmlFile.async('string');
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlStr, 'application/xml');
    const paras = Array.from(xmlDoc.getElementsByTagNameNS('*', 'p'));
    const lines = [];
    for (const p of paras) {
      const texts = Array.from(p.getElementsByTagNameNS('*', 't')).map((t) => t.textContent || '');
      const line = texts.join('').trim();
      if (line) lines.push(line);
    }
    return lines.join('\n');
  }

  async function extractPdfText(arrayBuffer) {
    const pdfjsLib = await ensurePdfJs();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      const text = tc.items.map((it) => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
      pages.push(`--- Page ${i} ---\n${text}`);
    }
    return { text: pages.join('\n\n'), numPages: pdf.numPages };
  }

  // ---------- Verdex (AWS QuickSuite) DOM Automation Engine ----------
  function isQuickSuiteHost() {
    return /quicksight\.aws\.amazon\.com/i.test(location.hostname);
  }

  function findChatInput() {
    const exact = document.querySelector('textarea[data-automation-id="chat-message-input"]');
    if (exact && !exact.closest(`#${PANEL_ID}`)) return exact;
    const selectors = [
      'textarea[placeholder*="Ask" i]',
      'textarea[placeholder*="mention" i]',
      'textarea',
      '[contenteditable="true"][role="textbox"]',
      '[contenteditable="true"]'
    ];
    for (const sel of selectors) {
      const els = Array.from(document.querySelectorAll(sel)).filter((el) => {
        if (el.closest(`#${PANEL_ID}`)) return false;
        const r = el.getBoundingClientRect();
        return r.width > 120 && r.height > 20;
      });
      if (els.length) return els[els.length - 1];
    }
    return null;
  }

  function findSendButton() {
    const exact = document.querySelector('button[aria-label="Send message"]');
    if (exact && !exact.closest(`#${PANEL_ID}`)) return exact;
    const candidates = Array.from(document.querySelectorAll('button')).filter((b) => {
      if (b.closest(`#${PANEL_ID}`)) return false;
      const r = b.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      const lbl = (b.getAttribute('aria-label') || b.title || b.textContent || '').toLowerCase();
      return /send|submit|ask/i.test(lbl) || (b.querySelector('svg') && r.width <= 48 && r.height <= 48 && r.y > window.innerHeight * 0.35);
    });
    return candidates.length ? candidates[candidates.length - 1] : null;
  }

  function findFileInput() {
    const exact = document.querySelector('div.input-card-footer > input[type="file"]');
    if (exact && !exact.closest(`#${PANEL_ID}`)) return exact;
    const inputs = Array.from(document.querySelectorAll('input[type="file"]')).filter(
      (el) => !el.closest(`#${PANEL_ID}`)
    );
    return inputs.length ? inputs[inputs.length - 1] : null;
  }

  function setNativeInputValue(el, value) {
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, value);
      else el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      el.focus();
      el.textContent = value;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: value }));
    }
  }

  function collectAssistantMessages() {
    // Prefer QuickSuite's live messages-container first, then generic fallbacks
    const container = document.querySelector('div.messages-container');
    if (container) {
      const children = Array.from(container.children).filter((el) => {
        if (el.closest(`#${PANEL_ID}`) || el.classList.contains('empty-state')) return false;
        return (el.innerText || '').trim().length > 40;
      });
      if (children.length) return children;
    }
    const selectors = [
      '[data-testid*="message" i]',
      '[data-testid*="response" i]',
      '[class*="markdown" i]',
      '[class*="message" i]',
      'article'
    ];
    const found = [];
    for (const sel of selectors) {
      const els = Array.from(document.querySelectorAll(sel)).filter((el) => {
        if (el.closest(`#${PANEL_ID}`)) return false;
        const txt = (el.innerText || '').trim();
        return txt.length > 40;
      });
      if (els.length) {
        for (const el of els) found.push(el);
      }
    }
    return found;
  }

  async function sendToVerdexAndCapture(file, tool, extractedFallbackText, logFn) {
    if (!isQuickSuiteHost()) {
      throw new Error('Not on AWS QuickSuite chat page. Open QuickSuite Verdex chat or check "Skip Verdex".');
    }

    const inputEl = findChatInput();
    if (!inputEl) {
      throw new Error('Could not locate Verdex chat input box on this page.');
    }

    // Snapshot existing messages before sending
    const beforeMsgs = collectAssistantMessages();
    const beforeLastText = beforeMsgs.length ? (beforeMsgs[beforeMsgs.length - 1].innerText || '').trim() : '';

    // Step 1: Attempt native file attachment via hidden <input type="file">
    let attachedFile = false;
    let fileInput = findFileInput();
    if (!fileInput) {
      // Try clicking the "+" attach button to reveal the file input
      const plusBtn = Array.from(document.querySelectorAll('button')).find((b) => {
        if (b.closest(`#${PANEL_ID}`)) return false;
        const lbl = (b.getAttribute('aria-label') || b.title || b.textContent || '').trim().toLowerCase();
        return lbl === '+' || /attach|upload|add file/i.test(lbl);
      });
      if (plusBtn) {
        plusBtn.click();
        await sleep(400);
        fileInput = findFileInput();
      }
    }

    if (fileInput) {
      try {
        const dt = new DataTransfer();
        dt.items.add(file);
        fileInput.files = dt.files;
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
        attachedFile = true;
        logFn(`Attached "${file.name}" to Verdex chat.`, 'info');
        await sleep(900);
      } catch (e) {
        logFn(`File attach fallback (will inline extracted text): ${e.message}`, 'warn');
      }
    }

    // Step 2: Compose Writara prompt
    let promptText = tool.writaraPrompt(file.name);
    if (!attachedFile && extractedFallbackText) {
      const clipped = extractedFallbackText.slice(0, 28000);
      promptText += `\n\n--- SOURCE DOCUMENT CONTENT (${file.name}) ---\n${clipped}`;
    }

    setNativeInputValue(inputEl, promptText);
    await sleep(300);

    // Step 3: Trigger Send (button click or Enter key)
    const sendBtn = findSendButton();
    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click();
    } else {
      inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
    }
    logFn(`Sent "${file.name}" to Verdex (Writara mode). Waiting for response...`, 'info');

    // Step 4: Poll until a new response appears and stabilizes for 3.5 seconds
    const maxWaitMs = 180000;
    const start = Date.now();
    let lastSeenText = '';
    let stableSince = 0;

    while (Date.now() - start < maxWaitMs) {
      if (state.stopRequested) throw new Error('Stopped by user.');
      await sleep(1000);

      const msgs = collectAssistantMessages();
      const latest = msgs.length ? (msgs[msgs.length - 1].innerText || '').trim() : '';

      // Ignore if still identical to pre-send or our own prompt
      if (!latest || latest === beforeLastText || latest.startsWith('Writara mode:')) continue;

      if (latest !== lastSeenText) {
        lastSeenText = latest;
        stableSince = Date.now();
      } else if (lastSeenText.length > 80 && Date.now() - stableSince >= 3500) {
        logFn(`Captured Verdex response (${lastSeenText.length.toLocaleString()} chars).`, 'ok');
        return lastSeenText;
      }
    }

    if (lastSeenText.length > 80) {
      logFn(`Captured Verdex response after timeout (${lastSeenText.length.toLocaleString()} chars).`, 'warn');
      return lastSeenText;
    }
    throw new Error('Timed out waiting for Verdex response.');
  }

  // ---------- Structured Markdown / Text Parser ----------
  function parseStructuredContent(rawText, tool, fallbackStem) {
    const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    const metadata = {
      title: fallbackStem,
      number: '',
      product: '[REVIEW REQUIRED - not established by source]',
      description: '[REVIEW REQUIRED - not established by source]',
      priority: '[REVIEW REQUIRED - not established by source]',
      date: new Date().toLocaleDateString('en-US')
    };

    const sections = [];
    let current = { heading: 'Overview', blocks: [] };
    let tableBuf = [];

    const flushTable = () => {
      if (!tableBuf.length) return;
      const rows = tableBuf
        .filter((r) => !/^\s*\|?[\s:-]+\|[\s|:-]*$/.test(r))
        .map((r) =>
          r
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => c.trim())
        );
      if (rows.length) current.blocks.push({ type: 'table', rows });
      tableBuf = [];
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushTable();
        continue;
      }

      // Extract metadata key-value pairs
      const kv = line.match(/^(?:[-*]\s*)?\*\*?(FCN Number|SB Number|FDS Number|Document ID|Title|Product Line|Product|Description|Priority|Date|Duration|Originator)\*\*?\s*:\s*(.+)$/i);
      if (kv) {
        const k = kv[1].toLowerCase();
        const v = kv[2].replace(/^\*\*|\*\*$/g, '').trim();
        if (k.includes('number') || k === 'document id') metadata.number = v;
        else if (k === 'title') metadata.title = v;
        else if (k.includes('product')) metadata.product = v;
        else if (k === 'description') metadata.description = v;
        else if (k === 'priority') metadata.priority = v;
        else if (k === 'date') metadata.date = v;
      }

      // Markdown table row
      if (line.startsWith('|') && line.endsWith('|')) {
        tableBuf.push(line);
        continue;
      } else {
        flushTable();
      }

      // Markdown heading
      const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
      if (hMatch) {
        if (current.blocks.length) sections.push(current);
        current = { heading: hMatch[2].replace(/\*\*/g, '').trim(), level: hMatch[1].length, blocks: [] };
        continue;
      }

      // Known uppercase section heading
      if (tool.sections.some((s) => s.toLowerCase() === line.replace(/[:*]/g, '').toLowerCase())) {
        if (current.blocks.length) sections.push(current);
        current = { heading: line.replace(/[:*]/g, '').trim(), level: 1, blocks: [] };
        continue;
      }

      // Callout detection
      const callout = line.match(/^(WARNING!?|CAUTION:?|NOTE:?|Troubleshooting Tip:)\s*(.*)$/i);
      if (callout) {
        current.blocks.push({ type: 'callout', label: callout[1].toUpperCase(), text: callout[2] });
        continue;
      }

      // Bullet or numbered step
      const numMatch = line.match(/^(\d+)[.)]\s+(.+)$/);
      if (numMatch) {
        current.blocks.push({ type: 'step', num: numMatch[1], text: numMatch[2].replace(/\*\*/g, '') });
        continue;
      }
      const bulMatch = line.match(/^[-*•]\s+(.+)$/);
      if (bulMatch) {
        current.blocks.push({ type: 'bullet', text: bulMatch[1].replace(/\*\*/g, '') });
        continue;
      }

      current.blocks.push({ type: 'para', text: line.replace(/\*\*/g, '') });
    }
    flushTable();
    if (current.blocks.length) sections.push(current);

    return { metadata, sections };
  }

  // ---------- Clean OpenXML (.docx) Builder ----------
  function buildParagraphXml(text, opts = {}) {
    const color = opts.color ? `<w:color w:val="${opts.color}"/>` : '';
    const bold = opts.bold ? '<w:b/>' : '';
    const sz = opts.sz ? `<w:sz w:val="${opts.sz}"/><w:szCs w:val="${opts.sz}"/>` : '<w:sz w:val="22"/><w:szCs w:val="22"/>';
    const align = opts.align ? `<w:jc w:val="${opts.align}"/>` : '';
    const space = `<w:spacing w:before="${opts.before || 60}" w:after="${opts.after || 100}" w:line="276" w:lineRule="auto"/>`;
    const pStyle = opts.style ? `<w:pStyle w:val="${opts.style}"/>` : '';
    const prefix = opts.prefix
      ? `<w:r><w:rPr><w:b/>${opts.prefixColor ? `<w:color w:val="${opts.prefixColor}"/>` : ''}${sz}</w:rPr><w:t xml:space="preserve">${escapeXml(opts.prefix)} </w:t></w:r>`
      : '';
    return `<w:p><w:pPr>${pStyle}${align}${space}</w:pPr>${prefix}<w:r><w:rPr>${bold}${color}${sz}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
  }

  function buildTableXml(rows) {
    if (!rows || !rows.length) return '';
    const colCount = Math.max(...rows.map((r) => r.length));
    const colW = Math.floor(9360 / Math.max(colCount, 1));
    const grid = Array.from({ length: colCount }, () => `<w:gridCol w:w="${colW}"/>`).join('');
    const trs = rows
      .map((row, rIdx) => {
        const isHeader = rIdx === 0;
        const shd = isHeader ? '<w:shd w:val="clear" w:color="auto" w:fill="1E293B"/>' : rIdx % 2 === 1 ? '<w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>' : '';
        const textColor = isHeader ? 'FFFFFF' : '0F172A';
        const cells = Array.from({ length: colCount }, (_, cIdx) => {
          const val = row[cIdx] || '';
          return `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/>${shd}<w:tcMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar></w:tcPr>${buildParagraphXml(val, { bold: isHeader, color: textColor, sz: 20, before: 20, after: 20 })}</w:tc>`;
        }).join('');
        return `<w:tr>${isHeader ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${cells}</w:tr>`;
      })
      .join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/></w:tblBorders></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${trs}</w:tbl>`;
  }

  function buildBodyXml(parsed, tool) {
    const parts = [];
    const docLabel = tool.label.toUpperCase();
    const titleLine = parsed.metadata.number ? `${docLabel} ${parsed.metadata.number}` : `${docLabel} — ${parsed.metadata.title}`;
    parts.push(buildParagraphXml('DRAFT FOR TECHNICAL REVIEW', { bold: true, color: 'FE5B1B', sz: 22, align: 'center', before: 0, after: 80 }));
    parts.push(buildParagraphXml(titleLine, { bold: true, color: '0F172A', sz: 32, align: 'center', before: 40, after: 160 }));

    // Metadata table
    parts.push(
      buildTableXml([
        ['Field', 'Value'],
        ['Document Type', tool.label],
        ['Product Line', parsed.metadata.product],
        ['Description / Title', parsed.metadata.description !== '[REVIEW REQUIRED - not established by source]' ? parsed.metadata.description : parsed.metadata.title],
        ['Priority', parsed.metadata.priority],
        ['Date', parsed.metadata.date]
      ])
    );
    parts.push(buildParagraphXml('', { before: 40, after: 40 }));

    const useStepTable = tool.id === 'mop' || tool.id === 'wic';

    for (const sec of parsed.sections) {
      const isOrange = /affected customer|service procedure|rework procedure/i.test(sec.heading);
      parts.push(
        buildParagraphXml(sec.heading, {
          bold: true,
          color: isOrange ? 'FE5B1B' : '0F172A',
          sz: sec.level === 2 ? 24 : 26,
          before: 180,
          after: 80
        })
      );

      let stepRows = [];
      const flushSteps = () => {
        if (!stepRows.length) return;
        parts.push(buildTableXml([['Step', 'Action / Instruction', 'Done'], ...stepRows]));
        stepRows = [];
      };

      for (const blk of sec.blocks) {
        if (blk.type === 'step' && useStepTable) {
          stepRows.push([blk.num, blk.text, '']);
          continue;
        }
        flushSteps();
        if (blk.type === 'table') {
          parts.push(buildTableXml(blk.rows));
        } else if (blk.type === 'callout') {
          const cColor = /WARNING/i.test(blk.label) ? 'DC2626' : /CAUTION/i.test(blk.label) ? 'EA580C' : '0F172A';
          parts.push(buildParagraphXml(blk.text, { prefix: blk.label, prefixColor: cColor, before: 80, after: 80 }));
        } else if (blk.type === 'bullet') {
          parts.push(buildParagraphXml(`•  ${blk.text}`, { before: 40, after: 40 }));
        } else if (blk.type === 'step') {
          parts.push(buildParagraphXml(`${blk.num}.  ${blk.text}`, { before: 40, after: 60 }));
        } else {
          parts.push(buildParagraphXml(blk.text, { before: 40, after: 80 }));
        }
      }
      flushSteps();
    }

    return parts.join('');
  }

  async function buildDocxBlob(parsed, tool) {
    const JSZip = await ensureJSZip();
    const localTpl = await getLocalTemplate(tool.id);
    const bodyXml = buildBodyXml(parsed, tool);

    if (localTpl && localTpl.data) {
      // Inject into user's locally cached template (preserves corporate headers/footers/styles privately)
      const zip = await JSZip.loadAsync(localTpl.data.slice(0));
      const docFile = zip.file('word/document.xml');
      if (docFile) {
        let xml = await docFile.async('string');
        const sectMatch = xml.match(/(<w:sectPr[\s\S]*?<\/w:sectPr>)/);
        const sectPr = sectMatch ? sectMatch[1] : '';
        xml = xml.replace(/<w:body>[\s\S]*<\/w:body>/, `<w:body>${bodyXml}${sectPr}</w:body>`);
        zip.file('word/document.xml', xml);
        // Convert .dotx content-type to .docx if needed
        const ctFile = zip.file('[Content_Types].xml');
        if (ctFile) {
          const ct = (await ctFile.async('string')).replace(
            'wordprocessingml.template.main+xml',
            'wordprocessingml.document.main+xml'
          );
          zip.file('[Content_Types].xml', ct);
        }
        return await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
      }
    }

    // Built-in clean generic .docx (100% sanitized, zero proprietary data)
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
        `</Types>`
    );
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
        `</Relationships>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
        `<w:body>${bodyXml}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr></w:body>` +
        `</w:document>`
    );
    return await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
  }

  function resolveOutputNames(tool, file, parsed) {
    const stem = sanitizeFilename(fileStem(file.name), tool.id.toUpperCase());
    const ts = `${timestampTag()}_${hexId6()}`;
    if (tool.id === 'fcn' || tool.id === 'sb') {
      const base = `${stem}_REVIEW_DRAFT_${ts}`;
      return { docx: `${base}.docx`, report: `${base}.report.json` };
    }
    if (tool.id === 'fds') {
      const num = parsed.metadata.number ? sanitizeFilename(parsed.metadata.number, stem) : `REVIEW REQUIRED - ${stem}`;
      const base = `[DRAFT] FDS ${num}`;
      return { docx: `${base}.docx`, report: `${base}.report.json` };
    }
    if (tool.id === 'mop') {
      const title = sanitizeFilename(parsed.metadata.title || stem, stem);
      const base = `[DRAFT] ${title}`;
      return { docx: `${base}.docx`, report: `${base}.report.json` };
    }
    if (tool.id === 'wic') {
      const docId = stem.replace(/^\[DRAFT\]\s*/i, '').replace(/(_Rev[A-Z0-9]+|_ERC)$/i, '').trim() || stem;
      const base = `[DRAFT] ${docId}`;
      return { docx: `${base}.docx`, report: `${base}.report.json` };
    }
    return { docx: `${stem}_Reworked.docx`, report: `${stem}_Reworked.report.json` };
  }

  // ---------- Fillable Forms PDF Converter (Direct, Bypasses Verdex) ----------
  async function convertToFillablePdf(file, logFn) {
    const PDFLib = await ensurePdfLib();
    const pdfjsLib = await ensurePdfJs();
    const arrayBuffer = await file.arrayBuffer();

    const pdfJsDoc = await pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
    const pdfDoc = await PDFLib.PDFDocument.load(arrayBuffer.slice(0), { ignoreEncryption: true });
    const form = pdfDoc.getForm();
    const pages = pdfDoc.getPages();

    const fillBlue = PDFLib.rgb(0.7, 0.84, 0.96);
    const borderBlue = PDFLib.rgb(0.64, 0.79, 0.93);
    const textBlack = PDFLib.rgb(0, 0, 0);

    let fieldIdx = 0;
    let textCount = 0;
    let checkCount = 0;

    for (let p = 0; p < pdfJsDoc.numPages; p++) {
      if (state.stopRequested) throw new Error('Stopped by user.');
      const jsPage = await pdfJsDoc.getPage(p + 1);
      const tc = await jsPage.getTextContent();
      const pdfPage = pages[p];
      const { width: pageW, height: pageH } = pdfPage.getSize();
      const placed = [];

      const overlaps = (x, y, w, h) =>
        placed.some((r) => !(x + w < r.x || x > r.x + r.w || y + h < r.y || y > r.y + r.h));

      for (const item of tc.items) {
        const str = (item.str || '').trim();
        if (!str) continue;
        const tx = item.transform;
        const x = tx[4];
        const y = tx[5];
        const w = Math.max(item.width || 20, 10);
        const h = Math.max(Math.abs(tx[3]) || 11, 10);

        // 1. Underscore / blank line runs -> transparent text field
        if (/^[_-]{5,}$/.test(str)) {
          const fw = Math.min(Math.max(w, 60), pageW - x - 24);
          const fh = Math.max(h + 4, 14);
          if (fw >= 40 && !overlaps(x, y - 2, fw, fh)) {
            fieldIdx++;
            const tf = form.createTextField(`fill_line_p${p + 1}_${fieldIdx}`);
            tf.addToPage(pdfPage, { x, y: Math.max(4, y - 2), width: fw, height: fh, borderWidth: 0, textColor: textBlack });
            placed.push({ x, y: y - 2, w: fw, h: fh });
            textCount++;
          }
          continue;
        }

        // 2. Choice checkboxes (Yes / No / Pass / Fail / Done / ☐)
        if (/^(yes|no|pass|fail|done|☐)$/i.test(str)) {
          const cx = str === '☐' ? x : x + w + 5;
          const cy = Math.max(4, y - 1);
          const sz = 11;
          if (cx + sz < pageW - 12 && !overlaps(cx, cy, sz, sz)) {
            fieldIdx++;
            const cb = form.createCheckBox(`fill_chk_p${p + 1}_${fieldIdx}`);
            cb.addToPage(pdfPage, {
              x: cx,
              y: cy,
              width: sz,
              height: sz,
              backgroundColor: fillBlue,
              borderColor: borderBlue,
              borderWidth: 0.5,
              textColor: textBlack
            });
            placed.push({ x: cx, y: cy, w: sz, h: sz });
            checkCount++;
          }
          continue;
        }

        // 3. Labeled fields (Name:, Date:, Signature:, Service Request:, Company:, Phone:, Comments:)
        if (/(signature|signed|date|time|name|company|phone|service request|comments|remarks|notes)\s*:$/i.test(str)) {
          const isMulti = /(comments|remarks|notes)\s*:$/i.test(str);
          const fx = isMulti ? x : x + w + 6;
          const fw = Math.min(isMulti ? pageW - x - 36 : 165, pageW - fx - 24);
          const fh = isMulti ? 46 : 16;
          const fy = isMulti ? Math.max(12, y - fh - 4) : Math.max(4, y - 2);
          if (fw >= 45 && !overlaps(fx, fy, fw, fh)) {
            fieldIdx++;
            const tf = form.createTextField(`fill_lbl_p${p + 1}_${fieldIdx}`);
            if (isMulti) tf.enableMultiline();
            tf.addToPage(pdfPage, {
              x: fx,
              y: fy,
              width: fw,
              height: fh,
              backgroundColor: fillBlue,
              borderColor: borderBlue,
              borderWidth: 0.25,
              textColor: textBlack
            });
            placed.push({ x: fx, y: fy, w: fw, h: fh });
            textCount++;
          }
        }
      }
    }

    const outBytes = await pdfDoc.save();
    const outName = `${sanitizeFilename(fileStem(file.name), 'Form')}_fillable.pdf`;
    logFn(`Created "${outName}" (${textCount} text fields, ${checkCount} checkboxes).`, 'ok');
    return { blob: new Blob([outBytes], { type: 'application/pdf' }), filename: outName, textCount, checkCount };
  }

  // ---------- Build High-Contrast Daylight Modern UI (ePilot Style) ----------
  const panel = document.createElement('div');
  panel.id = PANEL_ID;
  panel.style.cssText = [
    'position:fixed', 'top:16px', 'right:16px', 'width:392px', 'max-height:88vh',
    'display:flex', 'flex-direction:column', 'background:#ffffff', 'color:#0f172a',
    'color-scheme:light', 'border:1px solid #cbd5e1', 'border-radius:14px',
    'box-shadow:0 18px 46px rgba(15,23,42,0.18),0 2px 8px rgba(15,23,42,0.08)',
    'z-index:2147483647',
    'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
    'font-size:12.5px', 'overflow:hidden'
  ].join(';');

  panel.innerHTML = `
    <div id="fill-hdr" title="Drag to move · Double-click to minimize/restore" style="display:flex;align-items:center;justify-content:space-between;padding:11px 14px;background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);color:#f8fafc;cursor:move;user-select:none;">
      <div style="display:flex;align-items:center;gap:8px;">
        <span style="font-size:15px;">&#128196;</span>
        <b style="font-size:14px;letter-spacing:0.4px;">FILL</b>
        <span style="background:#2563eb;color:#fff;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:999px;">v${VERSION}</span>
      </div>
      <div style="display:flex;gap:5px;">
        <button id="fill-update" title="Check for updates" style="background:rgba(255,255,255,0.14);border:none;color:#f8fafc;border-radius:6px;width:24px;height:24px;font-size:12px;display:flex;align-items:center;justify-content:center;cursor:pointer;">&#8635;</button>
        <button id="fill-min" title="Minimize / Restore" style="background:rgba(255,255,255,0.14);border:none;color:#f8fafc;border-radius:6px;width:24px;height:24px;font-size:12px;display:flex;align-items:center;justify-content:center;cursor:pointer;">&minus;</button>
        <button id="fill-close" title="Close" style="background:rgba(255,255,255,0.14);border:none;color:#f8fafc;border-radius:6px;width:24px;height:24px;font-size:12px;display:flex;align-items:center;justify-content:center;cursor:pointer;">&times;</button>
      </div>
    </div>
    <div id="fill-update-bar" style="display:none;padding:7px 14px;background:#eff6ff;border-bottom:1px solid #bfdbfe;color:#1e40af;font-size:11.5px;font-weight:600;align-items:center;justify-content:space-between;gap:8px;">
      <span id="fill-update-msg"></span>
      <a id="fill-update-link" href="${LIVE_HOST}/" target="_blank" rel="noopener" style="display:none;color:#1d4ed8;text-decoration:underline;white-space:nowrap;">Open Installer &nearr;</a>
    </div>
    <div id="fill-body" style="padding:12px 14px;display:flex;flex-direction:column;gap:10px;overflow-y:auto;background:#ffffff;color:#0f172a;">
      <div>
        <div style="font-size:11px;font-weight:700;color:#475569;margin-bottom:4px;">TOOL SELECTOR (scroll wheel supported)</div>
        <select id="fill-tool" style="width:100%;padding:7px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;color:#0f172a;font-weight:600;font-size:12.5px;"></select>
        <div id="fill-tool-meta" style="font-size:11px;color:#64748b;margin-top:4px;"></div>
      </div>

      <div id="fill-verdex-row" style="display:flex;align-items:center;gap:8px;justify-content:space-between;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:7px 10px;">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:600;color:#1e293b;">
          <input type="checkbox" id="fill-use-verdex" checked />
          Verdex (Writara) Pre-Processing
        </label>
        <span id="fill-host-badge" style="font-size:11px;padding:3px 8px;border-radius:6px;background:#f1f5f9;color:#334155;border:1px solid #e2e8f0;font-weight:600;"></span>
      </div>

      <div id="fill-tpl-row" style="display:flex;align-items:center;gap:8px;justify-content:space-between;">
        <span id="fill-tpl-status" style="font-size:11px;color:#475569;">Template: Built-in Generic</span>
        <div style="display:flex;align-items:center;gap:5px;">
          <button id="fill-tpl-load" title="Cache your local .docx/.dotx template privately in this browser" style="background:#f1f5f9;color:#0f172a;border:1px solid #cbd5e1;border-radius:8px;padding:6px 10px;font-weight:600;font-size:11.5px;cursor:pointer;">Load Template</button>
          <button id="fill-tpl-clear" style="display:none;background:#f1f5f9;color:#0f172a;border:1px solid #cbd5e1;border-radius:8px;padding:6px 10px;font-weight:600;font-size:11.5px;cursor:pointer;" title="Remove cached local template">Clear</button>
          <input type="file" id="fill-tpl-input" accept=".docx,.dotx" style="display:none;" />
        </div>
      </div>

      <div id="fill-drop" style="border:1.5px dashed #94a3b8;background:#f8fafc;border-radius:10px;padding:12px;text-align:center;color:#475569;cursor:pointer;">
        <div style="font-weight:700;color:#0f172a;">Drop files here or click to browse</div>
        <div id="fill-drop-sub" style="font-size:11px;margin-top:2px;">Accepted: .pdf, .docx</div>
        <input type="file" id="fill-file-input" multiple style="display:none;" />
      </div>

      <div id="fill-file-list" style="font-size:11.5px;color:#334155;max-height:66px;overflow-y:auto;"></div>

      <div style="display:flex;align-items:center;gap:8px;">
        <button id="fill-run" style="background:linear-gradient(180deg,#2563eb 0%,#1d4ed8 100%);color:#fff;border:none;border-radius:8px;padding:9px 14px;font-weight:700;font-size:12.5px;flex:1;cursor:pointer;">&#9654; Run Pipeline</button>
        <button id="fill-stop" disabled style="background:#fee2e2;color:#b91c1c;border:1px solid #fecaca;border-radius:8px;padding:9px 12px;font-weight:700;font-size:12px;cursor:pointer;">Stop</button>
        <button id="fill-clear" style="background:#f1f5f9;color:#0f172a;border:1px solid #cbd5e1;border-radius:8px;padding:9px 10px;font-weight:600;font-size:11.5px;cursor:pointer;">Clear</button>
      </div>

      <div style="height:6px;background:#e2e8f0;border-radius:999px;overflow:hidden;"><div id="fill-prog" style="height:100%;width:0%;background:#2563eb;transition:width 0.2s;"></div></div>
      <div id="fill-log" style="background:#0f172a;color:#e2e8f0;border-radius:8px;padding:8px 10px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;height:130px;overflow-y:auto;line-height:1.45;"></div>
    </div>
  `;
  document.body.appendChild(panel);

  // ---------- UI Wiring ----------
  const elHdr = panel.querySelector('#fill-hdr');
  const elBody = panel.querySelector('#fill-body');
  const elTool = panel.querySelector('#fill-tool');
  const elToolMeta = panel.querySelector('#fill-tool-meta');
  const elVerdexRow = panel.querySelector('#fill-verdex-row');
  const elUseVerdex = panel.querySelector('#fill-use-verdex');
  const elHostBadge = panel.querySelector('#fill-host-badge');
  const elTplRow = panel.querySelector('#fill-tpl-row');
  const elTplStatus = panel.querySelector('#fill-tpl-status');
  const elTplLoad = panel.querySelector('#fill-tpl-load');
  const elTplClear = panel.querySelector('#fill-tpl-clear');
  const elTplInput = panel.querySelector('#fill-tpl-input');
  const elDrop = panel.querySelector('#fill-drop');
  const elDropSub = panel.querySelector('#fill-drop-sub');
  const elFileInput = panel.querySelector('#fill-file-input');
  const elFileList = panel.querySelector('#fill-file-list');
  const elRun = panel.querySelector('#fill-run');
  const elStop = panel.querySelector('#fill-stop');
  const elClear = panel.querySelector('#fill-clear');
  const elProg = panel.querySelector('#fill-prog');
  const elLog = panel.querySelector('#fill-log');

  TOOLS.forEach((t, i) => {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = t.label;
    elTool.appendChild(opt);
  });

  function log(msg, level = 'info') {
    const colors = { ok: '#4ade80', warn: '#fbbf24', err: '#f87171', info: '#93c5fd' };
    const ts = new Date().toLocaleTimeString([], { hour12: false });
    const div = document.createElement('div');
    div.style.color = colors[level] || '#e2e8f0';
    div.textContent = `[${ts}] ${msg}`;
    elLog.appendChild(div);
    elLog.scrollTop = elLog.scrollHeight;
  }

  function setProgress(pct) {
    elProg.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  }

  async function refreshToolUI() {
    const tool = TOOLS[state.toolIndex];
    elTool.value = String(state.toolIndex);
    elToolMeta.textContent = `Output: ${tool.outputDesc}`;
    elDropSub.textContent = `Accepted: ${tool.accepts.join(', ')}`;
    elFileInput.accept = tool.accepts.join(',');
    elVerdexRow.style.display = tool.usesVerdex ? 'flex' : 'none';
    elTplRow.style.display = tool.usesVerdex ? 'flex' : 'none';
    elHostBadge.textContent = isQuickSuiteHost() ? 'QuickSuite OK' : 'Offline Mode';
    elHostBadge.style.color = isQuickSuiteHost() ? '#15803d' : '#b45309';

    if (tool.usesVerdex) {
      const cached = await getLocalTemplate(tool.id);
      if (cached && cached.name) {
        elTplStatus.textContent = `Template: ${cached.name} (local)`;
        elTplClear.style.display = 'inline-block';
      } else {
        elTplStatus.textContent = 'Template: Built-in Generic';
        elTplClear.style.display = 'none';
      }
    }
  }

  function renderFileList() {
    if (!state.files.length) {
      elFileList.innerHTML = '<span style="color:#94a3b8;">No files queued.</span>';
      return;
    }
    elFileList.innerHTML = state.files
      .map((f, i) => `<div>${i + 1}. <b>${escapeXml(f.name)}</b> (${(f.size / 1024).toFixed(1)} KB)</div>`)
      .join('');
  }

  function queueFiles(fileList) {
    const tool = TOOLS[state.toolIndex];
    const added = [];
    for (const f of Array.from(fileList || [])) {
      if (f.name.startsWith('~$')) continue;
      if (!tool.accepts.includes(fileExt(f.name))) {
        log(`Skipped "${f.name}" (expected ${tool.accepts.join(', ')}).`, 'warn');
        continue;
      }
      state.files.push(f);
      added.push(f.name);
    }
    if (added.length) log(`Queued ${added.length} file(s) for ${tool.label}.`, 'info');
    renderFileList();
  }

  // Tool selector + mouse wheel support
  elTool.addEventListener('change', () => {
    state.toolIndex = Number(elTool.value) || 0;
    state.files = [];
    renderFileList();
    refreshToolUI();
  });
  elTool.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (state.running) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    state.toolIndex = (state.toolIndex + dir + TOOLS.length) % TOOLS.length;
    state.files = [];
    renderFileList();
    refreshToolUI();
  });

  elUseVerdex.addEventListener('change', () => {
    state.useVerdex = elUseVerdex.checked;
  });

  // Local private template cache
  elTplLoad.addEventListener('click', () => elTplInput.click());
  elTplInput.addEventListener('change', async () => {
    const f = elTplInput.files && elTplInput.files[0];
    if (!f) return;
    const tool = TOOLS[state.toolIndex];
    const buf = await f.arrayBuffer();
    await saveLocalTemplate(tool.id, f.name, buf);
    log(`Cached local template "${f.name}" for ${tool.label} (browser-only IndexedDB).`, 'ok');
    elTplInput.value = '';
    refreshToolUI();
  });
  elTplClear.addEventListener('click', async () => {
    const tool = TOOLS[state.toolIndex];
    await clearLocalTemplate(tool.id);
    log(`Cleared local template for ${tool.label}.`, 'info');
    refreshToolUI();
  });

  // Drag & drop + click file picker
  elDrop.addEventListener('click', () => elFileInput.click());
  elFileInput.addEventListener('change', () => {
    queueFiles(elFileInput.files);
    elFileInput.value = '';
  });
  elDrop.addEventListener('dragover', (e) => {
    e.preventDefault();
    elDrop.classList.add('drag');
  });
  elDrop.addEventListener('dragleave', () => elDrop.classList.remove('drag'));
  elDrop.addEventListener('drop', (e) => {
    e.preventDefault();
    elDrop.classList.remove('drag');
    queueFiles(e.dataTransfer.files);
  });

  // Draggable header + double-click minimize/restore
  let dragStart = null;
  elHdr.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) return;
    const r = panel.getBoundingClientRect();
    dragStart = { dx: e.clientX - r.left, dy: e.clientY - r.top };
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragStart) return;
    panel.style.right = 'auto';
    panel.style.left = `${Math.max(4, Math.min(window.innerWidth - 80, e.clientX - dragStart.dx))}px`;
    panel.style.top = `${Math.max(4, Math.min(window.innerHeight - 40, e.clientY - dragStart.dy))}px`;
  });
  window.addEventListener('mouseup', () => { dragStart = null; });

  const toggleMin = () => {
    state.minimized = !state.minimized;
    elBody.style.display = state.minimized ? 'none' : 'flex';
  };
  elHdr.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) toggleMin(); });
  panel.querySelector('#fill-min').addEventListener('click', toggleMin);
  panel.querySelector('#fill-close').addEventListener('click', () => {
    state.stopRequested = true;
    panel.remove();
  });

  // 1-click update check (displays banner directly below header buttons)
  const elUpdateBar = panel.querySelector('#fill-update-bar');
  const elUpdateMsg = panel.querySelector('#fill-update-msg');
  const elUpdateLink = panel.querySelector('#fill-update-link');
  function showUpdateBanner(msg, tone = 'info', showLink = false) {
    const styles = {
      info: { bg: '#eff6ff', border: '#bfdbfe', color: '#1e40af' },
      ok: { bg: '#f0fdf4', border: '#bbf7d0', color: '#166534' },
      warn: { bg: '#fffbeb', border: '#fde68a', color: '#92400e' }
    };
    const s = styles[tone] || styles.info;
    elUpdateBar.style.display = 'flex';
    elUpdateBar.style.background = s.bg;
    elUpdateBar.style.borderBottomColor = s.border;
    elUpdateBar.style.color = s.color;
    elUpdateMsg.textContent = msg;
    elUpdateLink.style.display = showLink ? 'inline' : 'none';
  }

  panel.querySelector('#fill-update').addEventListener('click', async () => {
    showUpdateBanner('Checking for FILL updates...', 'info', false);
    try {
      const res = await fetch(`${LIVE_VERSION_URL}?t=${Date.now()}`);
      const data = await res.json();
      if (data.version && data.version !== VERSION) {
        showUpdateBanner(`Updating to v${data.version}...`, 'ok', false);
        const s = document.createElement('script');
        s.src = `${LIVE_SCRIPT_URL}?t=${Date.now()}`;
        s.onerror = () => showUpdateBanner(`Update available: v${data.version} (click Open Installer)`, 'ok', true);
        document.head.appendChild(s);
      } else {
        showUpdateBanner(`FILL v${VERSION} is up to date.`, 'ok', false);
        setTimeout(() => { elUpdateBar.style.display = 'none'; }, 4000);
      }
    } catch (_) {
      showUpdateBanner(`Current: v${VERSION} · CSP blocks live check here.`, 'warn', true);
    }
  });

  elClear.addEventListener('click', () => {
    state.files = [];
    renderFileList();
    setProgress(0);
    log('Cleared file queue.', 'info');
  });

  elStop.addEventListener('click', () => {
    state.stopRequested = true;
    log('Stop requested...', 'warn');
  });

  // ---------- Main Pipeline Runner ----------
  elRun.addEventListener('click', async () => {
    if (state.running) return;
    if (!state.files.length) {
      log('Add at least one input file first.', 'warn');
      return;
    }

    const tool = TOOLS[state.toolIndex];
    state.running = true;
    state.stopRequested = false;
    elRun.disabled = true;
    elStop.disabled = false;
    elTool.disabled = true;
    setProgress(5);

    try {
      for (let i = 0; i < state.files.length; i++) {
        if (state.stopRequested) break;
        const file = state.files[i];
        log(`Processing (${i + 1}/${state.files.length}): ${file.name}`, 'info');
        setProgress(Math.round(((i + 0.2) / state.files.length) * 100));

        if (tool.id === 'fillable') {
          // Fillable Forms: bypass Verdex completely
          const res = await convertToFillablePdf(file, log);
          triggerDownload(res.blob, res.filename);
        } else {
          // Standard Docs: extract source -> Step 1 Verdex (Writara) -> Step 2 DOCX + report.json
          const buf = await file.arrayBuffer();
          const sourceSha = await sha256Hex(buf);
          const ext = fileExt(file.name);
          const extracted = ext === '.pdf' ? (await extractPdfText(buf)).text : await extractDocxText(buf);

          let workingText = extracted;
          let usedVerdex = false;
          if (state.useVerdex && isQuickSuiteHost()) {
            workingText = await sendToVerdexAndCapture(file, tool, extracted, log);
            usedVerdex = true;
          } else if (state.useVerdex && !isQuickSuiteHost()) {
            log('Not on QuickSuite — running direct client-side conversion without Verdex.', 'warn');
          }

          const parsed = parseStructuredContent(workingText, tool, fileStem(file.name));
          const docxBlob = await buildDocxBlob(parsed, tool);
          const names = resolveOutputNames(tool, file, parsed);

          const report = {
            tool: tool.id,
            version: VERSION,
            source: file.name,
            source_sha256: sourceSha,
            output: names.docx,
            verdex_writara_used: usedVerdex,
            sections_generated: parsed.sections.length,
            status: 'generated_requires_review',
            generated_at: new Date().toISOString()
          };

          triggerDownload(docxBlob, names.docx);
          await sleep(250);
          triggerDownload(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }), names.report);
          log(`Downloaded "${names.docx}" + "${names.report}".`, 'ok');
        }

        setProgress(Math.round(((i + 1) / state.files.length) * 100));
      }
      log(state.stopRequested ? 'Run stopped.' : 'All queued files completed!', state.stopRequested ? 'warn' : 'ok');
    } catch (err) {
      log(`Error: ${err.message}`, 'err');
    } finally {
      state.running = false;
      elRun.disabled = false;
      elStop.disabled = true;
      elTool.disabled = false;
    }
  });

  window.__fillSuite = { VERSION, state, TOOLS };
  refreshToolUI();
  renderFileList();
  log(`FILL v${VERSION} ready. Select a tool and drop files to begin.`, 'ok');
})();
