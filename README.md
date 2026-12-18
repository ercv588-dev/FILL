# FILL — Browser-Based Document Rework & Fillable Forms Suite

Zero-install, cross-browser JavaScript automation suite with a Chrome-Sync-safe auto-updating bookmarklet.

## Features
- **6 Built-in Tools:** Thermal FCN, Thermal SB, FDS, MOP, WIC, and Fillable Forms.
- **2-Stage Pipeline for Standard Docs:** Sends source documents to Verdex (Writara mode), captures the structured output, and generates formatted `.docx` + `.report.json` 100% client-side.
- **Direct Fillable PDF Conversion:** Fillable Forms bypasses Verdex and adds interactive AcroForm fields (`_fillable.pdf`) directly in-browser.
- **100% Client-Side & Privacy-First:** Self-hosted libraries (`libs/jszip.min.js`, `libs/pdf-lib.min.js`, `libs/pdf.min.js`) — no third-party CDNs and no proprietary templates stored in this repository. Optional local `.docx`/`.dotx` templates are cached privately in your browser's IndexedDB only.

## Build
```bash
node build.js
```
Generates `fill-bookmarklet.txt`, `version.json`, `install-fill.html`, and `index.html`.
