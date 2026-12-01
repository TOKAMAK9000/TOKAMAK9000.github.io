// Museum-Grade Long-Form Reading Suite
// Live TOC & Scroll-Spy, Typography Controls, 48-Table Controls, Code Copy/Wrap,
// High-Res Pan & Zoom Lightbox (6 local diagrams + 2 Mermaid SVGs), ⌘K Search, Minimap Extractor.

import { resolveSitePath } from './router.js';

const PROSE_SIZE_KEY = 'tokamak.proseSize';
const WIDE_TABLES_KEY = 'tokamak.wideTables';
const MIN_PROSE_PX = 15;
const MAX_PROSE_PX = 20;
const DEFAULT_PROSE_PX = 17;

async function copyPlainText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to textarea copy
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function flashCopiedFeedback(btn, copiedLabel = 'COPIED ✓') {
  if (!btn) return;
  if (!btn.dataset.origLabel) {
    btn.dataset.origLabel = btn.textContent.trim();
  }
  btn.textContent = copiedLabel;
  btn.classList.add('is-copied');
  if (btn._copyTimer) window.clearTimeout(btn._copyTimer);
  btn._copyTimer = window.setTimeout(() => {
    btn.textContent = btn.dataset.origLabel || 'COPY';
    btn.classList.remove('is-copied');
    btn._copyTimer = null;
  }, 1800);
}

function extractTableTsv(tableEl) {
  if (!tableEl) return '';
  const rows = [];
  tableEl.querySelectorAll('tr').forEach((tr) => {
    const cells = [];
    tr.querySelectorAll('th, td').forEach((cell) => {
      const cleaned = (cell.innerText || cell.textContent || '')
        .replace(/\r?\n+/g, ' ')
        .replace(/\t+/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
      cells.push(cleaned);
    });
    if (cells.length) rows.push(cells.join('\t'));
  });
  return rows.join('\n');
}

function extractCleanCodeText(frameEl) {
  const codeEl = frameEl.querySelector('pre code') || frameEl.querySelector('pre');
  if (!codeEl) return '';
  const clone = codeEl.cloneNode(true);
  clone
    .querySelectorAll('.line-number, .ln, .line-num, [data-line-number], [aria-hidden="true"]')
    .forEach((n) => n.remove());
  // If Shiki rendered span.line blocks without literal newlines between them, preserve line breaks
  const lineEls = clone.querySelectorAll('.line');
  if (lineEls.length > 0 && !clone.textContent.includes('\n')) {
    return Array.from(lineEls)
      .map((l) => l.textContent)
      .join('\n')
      .replace(/\n$/, '');
  }
  return (clone.textContent || '').replace(/\n$/, '');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function readStoredNumber(key, fallback) {
  try {
    const v = Number(window.localStorage.getItem(key));
    if (Number.isFinite(v)) return v;
  } catch {
    // ignore
  }
  return fallback;
}

function readStoredBool(key, fallback) {
  try {
    const v = window.localStorage.getItem(key);
    if (v === '1' || v === 'true') return true;
    if (v === '0' || v === 'false') return false;
  } catch {
    // ignore
  }
  return fallback;
}

// --- High-Res Pan & Zoom Lightbox Controller ---
function createLightboxController() {
  let modalEl = null;
  let stageEl = null;
  let canvasWrapEl = null;
  let titleEl = null;
  let dimsEl = null;
  let zoomReadoutEl = null;

  let isOpen = false;
  let natW = 1000;
  let natH = 800;
  let scale = 1;
  let fitScale = 1;
  let tx = 0;
  let ty = 0;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let originTx = 0;
  let originTy = 0;
  let activePointers = new Map();
  let pinchStartDist = 0;
  let pinchStartScale = 1;
  let userInteracted = false;
  let bound = false;

  function ensureModalDom() {
    modalEl = document.querySelector('[data-lightbox-modal]');
    if (!modalEl) return false;
    stageEl = modalEl.querySelector('[data-lightbox-stage], .lightbox-stage, .lightbox-viewport');
    canvasWrapEl = modalEl.querySelector('[data-lightbox-content], .lightbox-content, .lightbox-canvas');
    titleEl = modalEl.querySelector('[data-lightbox-caption], [data-lightbox-title], .lightbox-caption');
    dimsEl = modalEl.querySelector('[data-lightbox-dims], .lightbox-dims');
    zoomReadoutEl = modalEl.querySelector('[data-lightbox-zoom], .lightbox-zoom-readout');

    // If template shipped an empty [data-lightbox-modal] container, hydrate standard controls cleanly
    if (!stageEl || !canvasWrapEl) {
      modalEl.innerHTML = `
        <div class="lightbox-shell" role="dialog" aria-modal="true" aria-label="Diagram Inspector">
          <div class="lightbox-bar">
            <div class="lightbox-meta">
              <span class="lightbox-caption" data-lightbox-caption>DIAGRAM</span>
              <span class="lightbox-dims" data-lightbox-dims></span>
            </div>
            <div class="lightbox-actions">
              <button type="button" class="frame-btn" data-lightbox-preset="fit">FIT</button>
              <button type="button" class="frame-btn" data-lightbox-preset="1">100%</button>
              <button type="button" class="frame-btn" data-lightbox-preset="2">200%</button>
              <button type="button" class="frame-btn" data-lightbox-preset="3">300%</button>
              <button type="button" class="frame-btn" data-lightbox-step="-1" aria-label="Zoom out">−</button>
              <span class="lightbox-zoom-readout" data-lightbox-zoom>100%</span>
              <button type="button" class="frame-btn" data-lightbox-step="1" aria-label="Zoom in">+</button>
              <button type="button" class="frame-btn" data-action="close-lightbox" aria-label="Close">× ESC</button>
            </div>
          </div>
          <div class="lightbox-stage" data-lightbox-stage>
            <div class="lightbox-content" data-lightbox-content></div>
          </div>
        </div>`;
      stageEl = modalEl.querySelector('[data-lightbox-stage]');
      canvasWrapEl = modalEl.querySelector('[data-lightbox-content]');
      titleEl = modalEl.querySelector('[data-lightbox-caption]');
      dimsEl = modalEl.querySelector('[data-lightbox-dims]');
      zoomReadoutEl = modalEl.querySelector('[data-lightbox-zoom]');
    }
    if (stageEl) {
      stageEl.style.position = 'relative';
      stageEl.style.display = 'block';
      stageEl.style.overflow = 'hidden';
      stageEl.style.flex = '1';
      stageEl.style.minHeight = '62vh';
      stageEl.style.background = '#FFFFFF';
    }
    if (canvasWrapEl) {
      canvasWrapEl.style.position = 'absolute';
      canvasWrapEl.style.left = '0';
      canvasWrapEl.style.top = '0';
      canvasWrapEl.style.transformOrigin = '0 0';
      canvasWrapEl.style.willChange = 'transform';
    }
    return true;
  }

  function syncPresetButtons(activeKey = '') {
    if (!modalEl) return;
    modalEl.querySelectorAll('[data-lightbox-preset], [data-zoom-preset]').forEach((btn) => {
      const val = (
        btn.getAttribute('data-lightbox-preset') ||
        btn.getAttribute('data-zoom-preset') ||
        ''
      ).toLowerCase();
      const matched = Boolean(activeKey) && val === activeKey;
      btn.setAttribute('aria-pressed', matched ? 'true' : 'false');
      btn.classList.toggle('is-active', matched);
    });
  }

  function applyTransform() {
    if (!canvasWrapEl) return;
    canvasWrapEl.style.width = `${natW}px`;
    canvasWrapEl.style.height = `${natH}px`;
    canvasWrapEl.style.transformOrigin = '0 0';
    canvasWrapEl.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
    if (zoomReadoutEl) {
      zoomReadoutEl.textContent = `${Math.round(scale * 100)}%`;
    }
    if (stageEl) {
      stageEl.classList.toggle('is-dragging', dragging);
      stageEl.style.cursor = dragging ? 'grabbing' : 'grab';
    }
  }

  function computeFit() {
    if (!stageEl) return 1;
    const rect = stageEl.getBoundingClientRect();
    const pad = 32;
    const availW = Math.max(120, rect.width - pad * 2);
    const availH = Math.max(120, rect.height - pad * 2);
    return Math.max(0.05, Math.min(availW / natW, availH / natH, 1));
  }

  function centerAt(targetScale, presetKey = '') {
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const minS = Math.min(0.25, fitScale * 0.85);
    scale = Math.max(minS, Math.min(4.0, targetScale));
    const drawW = natW * scale;
    const drawH = natH * scale;
    tx = (rect.width - drawW) * 0.5;
    ty = (rect.height - drawH) * 0.5;
    syncPresetButtons(presetKey);
    applyTransform();
  }

  function zoomAroundPoint(nextScale, clientX, clientY) {
    if (!stageEl) return;
    userInteracted = true;
    const rect = stageEl.getBoundingClientRect();
    const minS = Math.min(0.25, fitScale * 0.85);
    const clamped = Math.max(minS, Math.min(4.0, nextScale));
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const ratio = clamped / scale;
    tx = px - (px - tx) * ratio;
    ty = py - (py - ty) * ratio;
    scale = clamped;
    syncPresetButtons('');
    applyTransform();
  }

  function bindEventsOnce() {
    if (bound || !modalEl || !stageEl) return;
    bound = true;

    modalEl.addEventListener('click', (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target === modalEl || target.closest('[data-action="close-lightbox"], [data-modal-close]')) {
        close();
        return;
      }
      const presetBtn = target.closest('[data-lightbox-preset], [data-zoom-preset]');
      if (presetBtn) {
        userInteracted = true;
        const val = (
          presetBtn.getAttribute('data-lightbox-preset') ||
          presetBtn.getAttribute('data-zoom-preset') ||
          ''
        ).toLowerCase();
        if (val === 'fit') {
          fitScale = computeFit();
          centerAt(fitScale, 'fit');
        } else {
          const parsed = val.endsWith('%') ? parseFloat(val) / 100 : parseFloat(val);
          if (Number.isFinite(parsed) && parsed > 0) {
            centerAt(parsed > 10 ? parsed / 100 : parsed, val);
          }
        }
        return;
      }
      const stepBtn = target.closest('[data-lightbox-step], [data-zoom-step]');
      if (stepBtn) {
        const dir = Number(
          stepBtn.getAttribute('data-lightbox-step') || stepBtn.getAttribute('data-zoom-step'),
        );
        const rect = stageEl.getBoundingClientRect();
        const factor = dir > 0 ? 1.25 : 0.8;
        zoomAroundPoint(scale * factor, rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
      }
    });

    stageEl.addEventListener(
      'wheel',
      (e) => {
        if (!isOpen) return;
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        zoomAroundPoint(scale * factor, e.clientX, e.clientY);
      },
      { passive: false },
    );

    stageEl.addEventListener('pointerdown', (e) => {
      if (!isOpen || e.button !== 0) return;
      stageEl.setPointerCapture?.(e.pointerId);
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 1) {
        dragging = true;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        originTx = tx;
        originTy = ty;
        applyTransform();
      } else if (activePointers.size === 2) {
        dragging = false;
        const pts = Array.from(activePointers.values());
        pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        pinchStartScale = scale;
      }
    });

    stageEl.addEventListener('pointermove', (e) => {
      if (!isOpen || !activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 2 && pinchStartDist > 0) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        zoomAroundPoint(pinchStartScale * (dist / pinchStartDist), midX, midY);
        return;
      }
      if (dragging) {
        userInteracted = true;
        tx = originTx + (e.clientX - dragStartX);
        ty = originTy + (e.clientY - dragStartY);
        applyTransform();
      }
    });

    const releasePointer = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) pinchStartDist = 0;
      if (activePointers.size === 0) {
        dragging = false;
        applyTransform();
      }
    };
    stageEl.addEventListener('pointerup', releasePointer);
    stageEl.addEventListener('pointercancel', releasePointer);
  }

  function open({ type = 'image', src = '', svgEl = null, width = 0, height = 0, caption = '' }) {
    if (!ensureModalDom()) return;
    bindEventsOnce();

    userInteracted = false;
    canvasWrapEl.innerHTML = '';
    if (type === 'svg' && svgEl) {
      const clone = svgEl.cloneNode(true);
      const vb = svgEl.viewBox?.baseVal;
      const attrW = parseFloat(svgEl.getAttribute('width') || '');
      const attrH = parseFloat(svgEl.getAttribute('height') || '');
      const box = svgEl.getBoundingClientRect();
      const svgW = Math.max(
        240,
        Math.round(
          (vb && vb.width > 0 ? vb.width : 0) ||
            (Number.isFinite(attrW) && attrW > 0 ? attrW : 0) ||
            Number(width) ||
            box.width ||
            800,
        ),
      );
      const svgH = Math.max(
        180,
        Math.round(
          (vb && vb.height > 0 ? vb.height : 0) ||
            (Number.isFinite(attrH) && attrH > 0 ? attrH : 0) ||
            Number(height) ||
            box.height ||
            500,
        ),
      );
      clone.setAttribute('width', String(svgW));
      clone.setAttribute('height', String(svgH));
      clone.style.width = `${svgW}px`;
      clone.style.height = `${svgH}px`;
      clone.style.maxWidth = 'none';
      clone.style.display = 'block';
      const card = document.createElement('div');
      card.className = 'lightbox-svg-card';
      card.style.boxSizing = 'border-box';
      card.style.width = `${svgW + 52}px`;
      card.style.height = `${svgH + 52}px`;
      card.style.background = 'var(--bg-surface)';
      card.style.padding = '24px';
      card.style.border = '2px solid var(--rule-strong)';
      card.appendChild(clone);
      canvasWrapEl.appendChild(card);
      natW = svgW + 52;
      natH = svgH + 52;
      if (dimsEl) dimsEl.textContent = `MERMAID VECTOR · ${svgW}×${svgH}`;
    } else if (src) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = caption || 'Diagram';
      img.draggable = false;
      img.style.display = 'block';
      img.style.maxWidth = 'none';
      img.style.maxHeight = 'none';
      img.style.background = '#FFFFFF';
      natW = (img.complete && img.naturalWidth > 0 ? img.naturalWidth : 0) || Number(width) || 1200;
      natH = (img.complete && img.naturalHeight > 0 ? img.naturalHeight : 0) || Number(height) || 900;
      img.width = natW;
      img.height = natH;
      img.style.width = `${natW}px`;
      img.style.height = `${natH}px`;
      canvasWrapEl.appendChild(img);
      if (dimsEl) dimsEl.textContent = `${natW} × ${natH} px`;
      img.addEventListener(
        'load',
        () => {
          if (!isOpen) return;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            natW = img.naturalWidth;
            natH = img.naturalHeight;
            img.width = natW;
            img.height = natH;
            img.style.width = `${natW}px`;
            img.style.height = `${natH}px`;
            if (dimsEl) dimsEl.textContent = `${natW} × ${natH} px`;
            fitScale = computeFit();
            if (!userInteracted) {
              centerAt(fitScale, 'fit');
            }
          }
        },
        { once: true },
      );
    }

    if (titleEl) titleEl.textContent = caption || 'DIAGRAM INSPECTOR';
    modalEl.hidden = false;
    modalEl.dataset.open = 'true';
    modalEl.classList.add('is-open');
    document.documentElement.classList.add('modal-open');
    isOpen = true;

    window.requestAnimationFrame(() => {
      if (!isOpen) return;
      fitScale = computeFit();
      centerAt(fitScale, 'fit');
    });
  }

  function close() {
    if (!isOpen || !modalEl) return;
    isOpen = false;
    dragging = false;
    activePointers.clear();
    modalEl.hidden = true;
    modalEl.dataset.open = 'false';
    modalEl.classList.remove('is-open');
    document.documentElement.classList.remove('modal-open');
    if (canvasWrapEl) canvasWrapEl.innerHTML = '';
  }

  function handleKeyDown(e) {
    if (!isOpen) return false;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return true;
    }
    if (!stageEl) return false;
    const rect = stageEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoomAroundPoint(scale * 1.25, cx, cy);
      return true;
    }
    if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      zoomAroundPoint(scale * 0.8, cx, cy);
      return true;
    }
    if (e.key === '0') {
      e.preventDefault();
      userInteracted = true;
      fitScale = computeFit();
      centerAt(fitScale, 'fit');
      return true;
    }
    if (e.key === '1' || e.key === '2' || e.key === '3') {
      e.preventDefault();
      userInteracted = true;
      centerAt(Number(e.key), e.key);
      return true;
    }
    return false;
  }

  return { open, close, isOpen: () => isOpen, handleKeyDown };
}

// --- Full-Viewport Table Inspector Modal ---
function createTableModalController() {
  let modalEl = null;
  let bodyEl = null;
  let titleEl = null;
  let activeTableRef = null;
  let isOpen = false;
  let bound = false;

  function ensureModalDom() {
    modalEl = document.querySelector('[data-table-modal]');
    if (!modalEl) return false;
    bodyEl = modalEl.querySelector('[data-table-modal-body], .table-modal-body');
    titleEl = modalEl.querySelector('[data-table-modal-title], .table-modal-title');

    if (!bodyEl) {
      modalEl.innerHTML = `
        <div class="table-modal-shell" role="dialog" aria-modal="true" aria-label="Expanded Table">
          <div class="table-modal-bar">
            <span class="table-modal-title" data-table-modal-title>TABLE VIEW</span>
            <div class="table-modal-actions">
              <button type="button" class="frame-btn" data-action="modal-copy-tsv">COPY TSV</button>
              <button type="button" class="frame-btn" data-action="close-table-modal">× ESC</button>
            </div>
          </div>
          <div class="table-modal-body" data-table-modal-body></div>
        </div>`;
      bodyEl = modalEl.querySelector('[data-table-modal-body]');
      titleEl = modalEl.querySelector('[data-table-modal-title]');
    }
    return true;
  }

  function bindEventsOnce() {
    if (bound || !modalEl) return;
    bound = true;
    modalEl.addEventListener('click', async (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target === modalEl || target.closest('[data-action="close-table-modal"], [data-modal-close]')) {
        close();
        return;
      }
      const copyBtn = target.closest('[data-action="modal-copy-tsv"], [data-action="copy-tsv"]');
      if (copyBtn && activeTableRef) {
        const ok = await copyPlainText(extractTableTsv(activeTableRef));
        if (ok) flashCopiedFeedback(copyBtn, 'COPIED ✓');
      }
    });
  }

  function open(frameEl) {
    const tableEl = frameEl?.querySelector('table');
    if (!tableEl || !ensureModalDom()) return;
    bindEventsOnce();

    activeTableRef = tableEl;
    const idx = frameEl.getAttribute('data-table-index') || '1';
    const total = frameEl.getAttribute('data-table-total') || '1';
    const cols = frameEl.getAttribute('data-table-cols') || '';
    const rows = frameEl.getAttribute('data-table-rows') || '';
    const wide = frameEl.getAttribute('data-wide') === 'true';

    if (titleEl) {
      const dimsText = cols && rows ? ` · ${cols} × ${rows}` : '';
      titleEl.textContent = `TABLE ${String(idx).padStart(2, '0')} / ${String(total).padStart(2, '0')}${dimsText}`;
    }

    bodyEl.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'tech-table-frame tech-table-frame--modal';
    if (wide) wrapper.setAttribute('data-wide', 'true');
    const scrollBox = document.createElement('div');
    scrollBox.className = 'tech-table-scroll';
    scrollBox.appendChild(tableEl.cloneNode(true));
    wrapper.appendChild(scrollBox);
    bodyEl.appendChild(wrapper);

    modalEl.hidden = false;
    modalEl.dataset.open = 'true';
    modalEl.classList.add('is-open');
    document.documentElement.classList.add('modal-open');
    isOpen = true;
  }

  function close() {
    if (!isOpen || !modalEl) return;
    isOpen = false;
    activeTableRef = null;
    modalEl.hidden = true;
    modalEl.dataset.open = 'false';
    modalEl.classList.remove('is-open');
    document.documentElement.classList.remove('modal-open');
    if (bodyEl) bodyEl.innerHTML = '';
  }

  return { open, close, isOpen: () => isOpen };
}

// --- Instant ⌘K / '/' Command Palette Search ---
function subsequenceScore(haystack, needle) {
  let hi = 0;
  let ni = 0;
  let streak = 0;
  let bestStreak = 0;
  while (hi < haystack.length && ni < needle.length) {
    if (haystack[hi] === needle[ni]) {
      ni += 1;
      streak += 1;
      if (streak > bestStreak) bestStreak = streak;
    } else {
      streak = 0;
    }
    hi += 1;
  }
  return ni === needle.length ? bestStreak / Math.max(1, needle.length) : 0;
}

function scoreField(text, tokens) {
  if (!text) return 0;
  const lower = text.toLowerCase();
  let total = 0;
  for (const tok of tokens) {
    const idx = lower.indexOf(tok);
    if (idx !== -1) {
      total += idx === 0 ? 14 : 9;
    } else if (tok.length >= 2) {
      const sub = subsequenceScore(lower, tok);
      if (sub >= 0.5) total += 4 * sub;
      else return 0;
    } else {
      return 0;
    }
  }
  return total;
}

function highlightMatches(text, tokens) {
  const safe = escapeHtml(text || '');
  if (!tokens.length) return safe;
  const escaped = tokens
    .filter((t) => t.length > 0)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!escaped.length) return safe;
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');
  return safe.replace(re, '<mark>$1</mark>');
}

function createSearchController({ siteRootUrl, onNavigate }) {
  let modalEl = null;
  let inputEl = null;
  let listEl = null;
  let statusEl = null;
  let isOpen = false;
  let bound = false;
  let indexData = null;
  let loadingPromise = null;
  let results = [];
  let activeIndex = 0;

  function ensureModalDom() {
    modalEl = document.querySelector('[data-search-modal]');
    if (!modalEl) return false;
    inputEl = modalEl.querySelector('[data-search-input], input[type="search"], input[type="text"]');
    listEl = modalEl.querySelector('[data-search-results], .search-results');
    statusEl = modalEl.querySelector('[data-search-status], .search-status');

    if (!inputEl || !listEl) {
      modalEl.innerHTML = `
        <div class="search-modal-shell" role="dialog" aria-modal="true" aria-label="Archive Search">
          <div class="search-modal-head">
            <span class="search-prompt">⌘K // SEARCH</span>
            <input type="search" class="search-input" data-search-input
              placeholder="检索 8 篇专刊、202 个章节锚点、标签或关键字…" autocomplete="off" spellcheck="false" />
            <button type="button" class="frame-btn" data-action="close-search">ESC</button>
          </div>
          <div class="search-status" data-search-status>READY · 08 MONOGRAPHS</div>
          <ul class="search-results" data-search-results role="listbox"></ul>
        </div>`;
      inputEl = modalEl.querySelector('[data-search-input]');
      listEl = modalEl.querySelector('[data-search-results]');
      statusEl = modalEl.querySelector('[data-search-status]');
    }
    return true;
  }

  async function loadIndex() {
    if (indexData) return indexData;
    if (!loadingPromise) {
      const url = resolveSitePath(siteRootUrl, 'search-index.json');
      loadingPromise = fetch(url, { credentials: 'same-origin' })
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((raw) => {
          const posts = Array.isArray(raw) ? raw : Array.isArray(raw?.posts) ? raw.posts : [];
          indexData = posts;
          return indexData;
        })
        .catch(() => {
          loadingPromise = null;
          return [];
        });
    }
    return loadingPromise;
  }

  function buildPostUrl(post, headingId = '') {
    const rel = post.url
      ? String(post.url).replace(/^\.?\//, '')
      : `posts/${post.slug}/`;
    const base = resolveSitePath(siteRootUrl, rel);
    return headingId ? `${base}#${encodeURIComponent(headingId)}` : base;
  }

  function queryIndex(rawQuery) {
    const posts = indexData || [];
    const q = (rawQuery || '').trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    if (!tokens.length) {
      return posts.map((p) => ({
        kind: 'post',
        issue: p.issueCode || p.issue || `VOL.${String(Math.max(1, 9 - (p.order || 1))).padStart(2, '0')}`,
        title: p.title,
        subtitle: p.summary || p.excerpt || '',
        meta: `${p.dateOnly || p.date || ''} · ${(p.tags || []).slice(0, 3).join(' / ')}`,
        url: buildPostUrl(p),
        score: 100,
      }));
    }

    const hits = [];
    for (const p of posts) {
      const issue = p.issueCode || p.issue || `VOL.${String(Math.max(1, 9 - (p.order || 1))).padStart(2, '0')}`;
      const tagsText = (p.tags || []).join(' ');
      const postScore =
        scoreField(`${issue} ${p.title}`, tokens) * 3 +
        scoreField(tagsText, tokens) * 2 +
        scoreField(p.excerpt || p.summary || '', tokens);

      if (postScore > 0) {
        hits.push({
          kind: 'post',
          issue,
          title: p.title,
          subtitle: p.excerpt || p.summary || '',
          meta: `${p.dateOnly || p.date || ''} · ${(p.tags || []).slice(0, 3).join(' / ')}`,
          url: buildPostUrl(p),
          score: postScore + 12,
        });
      }

      const headings = Array.isArray(p.headings) ? p.headings : [];
      for (const h of headings) {
        if (!h || !h.id || !h.text) continue;
        const hScore =
          scoreField(h.text, tokens) * 2.5 +
          scoreField(`${issue} ${p.title} ${h.text}`, tokens) * 0.6;
        if (hScore > 0) {
          hits.push({
            kind: 'heading',
            issue,
            title: h.text,
            subtitle: `${issue} · ${p.title}`,
            meta: `H${h.level || 2} SECTION`,
            url: buildPostUrl(p, h.id),
            score: hScore + (h.level === 2 ? 3 : 0),
          });
        }
      }
    }

    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, 42);
  }

  function renderResults(rawQuery) {
    if (!listEl) return;
    const tokens = (rawQuery || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    results = queryIndex(rawQuery);
    activeIndex = 0;

    if (statusEl) {
      statusEl.textContent = tokens.length
        ? `${results.length} MATCHES · ↑↓ SELECT · ↵ JUMP`
        : `${results.length} MONOGRAPHS INDEXED · TYPE TO FILTER 202 SECTIONS`;
    }

    if (!results.length) {
      listEl.innerHTML = `<li class="search-empty">NO MATCHING DOSSIER OR SECTION FOUND</li>`;
      return;
    }

    listEl.innerHTML = results
      .map((item, i) => {
        const badge = item.kind === 'heading' ? `${escapeHtml(item.issue)} §` : escapeHtml(item.issue);
        const cls = i === 0 ? 'search-result-item is-active' : 'search-result-item';
        const linkCls = i === 0 ? 'search-result-link is-selected' : 'search-result-link';
        const snippet = item.subtitle ? item.subtitle.slice(0, 120) : '';
        return `
          <li class="${cls}" role="option" aria-selected="${i === 0 ? 'true' : 'false'}" data-search-idx="${i}">
            <a href="${escapeHtml(item.url)}" class="${linkCls}" data-search-link="${i}">
              <span class="search-result-meta">${badge} · ${escapeHtml(item.meta)}</span>
              <span class="search-result-title">${highlightMatches(item.title, tokens)}</span>
              ${snippet ? `<span class="search-result-snippet search-result-excerpt">${highlightMatches(snippet, tokens)}</span>` : ''}
            </a>
          </li>`;
      })
      .join('');
  }

  function setActive(idx) {
    if (!results.length || !listEl) return;
    activeIndex = (idx + results.length) % results.length;
    const items = listEl.querySelectorAll('[data-search-idx]');
    items.forEach((el, i) => {
      const active = i === activeIndex;
      el.classList.toggle('is-active', active);
      el.setAttribute('aria-selected', active ? 'true' : 'false');
      const link = el.querySelector('a');
      if (link) link.classList.toggle('is-selected', active);
      if (active) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function selectActive(idx = activeIndex) {
    const chosen = results[idx];
    if (!chosen) return;
    close();
    if (typeof onNavigate === 'function') {
      onNavigate(chosen.url);
    } else {
      window.location.href = chosen.url;
    }
  }

  function bindEventsOnce() {
    if (bound || !modalEl || !inputEl || !listEl) return;
    bound = true;

    modalEl.addEventListener('click', (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target === modalEl || target.closest('[data-action="close-search"], [data-modal-close]')) {
        close();
        return;
      }
      const link = target.closest('[data-search-idx]');
      if (link) {
        e.preventDefault();
        selectActive(Number(link.getAttribute('data-search-idx')));
      }
    });

    inputEl.addEventListener('input', () => {
      renderResults(inputEl.value);
    });

    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActive(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActive(activeIndex - 1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        selectActive(activeIndex);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    });
  }

  async function open() {
    if (!ensureModalDom()) return;
    bindEventsOnce();
    modalEl.hidden = false;
    modalEl.dataset.open = 'true';
    modalEl.classList.add('is-open');
    document.documentElement.classList.add('modal-open');
    isOpen = true;
    inputEl.value = '';
    if (statusEl) statusEl.textContent = 'LOADING ARCHIVE INDEX…';
    inputEl.focus();
    await loadIndex();
    if (isOpen) renderResults(inputEl.value);
  }

  function close() {
    if (!isOpen || !modalEl) return;
    isOpen = false;
    modalEl.hidden = true;
    modalEl.dataset.open = 'false';
    modalEl.classList.remove('is-open');
    document.documentElement.classList.remove('modal-open');
  }

  return { open, close, isOpen: () => isOpen, preload: loadIndex };
}

// --- Main Reader Controller (Mounted per page shell) ---
export function createReaderController({
  siteRootUrl,
  onNavigate = () => {},
  setMinimapData = () => {},
  onHeadingChange = () => {},
  onTableEncounter = () => {},
  onLayoutChange = () => {},
} = {}) {
  const lightbox = createLightboxController();
  const tableModal = createTableModalController();
  const search = createSearchController({ siteRootUrl, onNavigate });

  let proseSize = Math.min(
    MAX_PROSE_PX,
    Math.max(MIN_PROSE_PX, readStoredNumber(PROSE_SIZE_KEY, DEFAULT_PROSE_PX)),
  );
  let wideTables = readStoredBool(WIDE_TABLES_KEY, false);

  let pageAbort = null;
  let headingObserver = null;
  let tableObserver = null;
  let layoutObserver = null;
  let currentShell = null;
  let drawerEl = null;
  let headings = [];
  let activeHeadingId = '';
  let totalReadMinutes = 10;
  let scrubListenerBound = false;

  function applyTypography(shell = currentShell) {
    document.documentElement.style.setProperty('--prose-size', `${proseSize}px`);
    document.documentElement.dataset.wideTables = wideTables ? 'true' : 'false';
    const root = shell || document;
    root.querySelectorAll('[data-prose-size-readout], .prose-size-readout').forEach((el) => {
      el.textContent = `${proseSize}px`;
    });
    root.querySelectorAll('.article-sheet').forEach((sheet) => {
      sheet.classList.toggle('is-wide-tables', wideTables);
    });
    root.querySelectorAll('[data-action="toggle-wide"], [data-action="toggle-wide-tables"]').forEach((btn) => {
      btn.setAttribute('aria-pressed', wideTables ? 'true' : 'false');
      btn.classList.toggle('is-active', wideTables);
    });
  }

  function updateAllTableShadows(shell = currentShell) {
    if (!shell) return;
    shell.querySelectorAll('.tech-table-frame').forEach((frame) => {
      const scroller = frame.querySelector('.tech-table-scroll') || frame;
      const canLeft = scroller.scrollLeft > 2;
      const canRight = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 2;
      frame.classList.toggle('has-scroll-left', canLeft);
      frame.classList.toggle('has-scroll-right', canRight);
    });
  }

  function scrollToNormalizedProgress(ratio) {
    const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: Math.round(clamped * maxScroll), behavior: 'smooth' });
  }

  function extractAndPushMinimap(shell = currentShell) {
    if (!shell || shell.dataset.pageType !== 'post') {
      setMinimapData({
        headings: [],
        tables: [],
        diagrams: [],
        onJump: scrollToNormalizedProgress,
        onScrub: scrollToNormalizedProgress,
      });
      return;
    }
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const toNorm = (el) => {
      const rect = el.getBoundingClientRect();
      const absTop = rect.top + window.scrollY;
      return Math.max(0, Math.min(1, absTop / maxScroll));
    };

    const prose = shell.querySelector('.prose-body, .article-drawable, .article-sheet') || shell;
    const hMarkers = Array.from(prose.querySelectorAll('h2[id], h3[id]')).map((el) => {
      const pos = toNorm(el);
      return {
        ratio: pos,
        pos,
        y: pos,
        id: el.id,
        el,
        level: el.tagName === 'H2' ? 2 : 3,
        label: el.textContent.replace(/#$/, '').trim(),
      };
    });
    const tMarkers = Array.from(prose.querySelectorAll('.tech-table-frame')).map((el, i) => {
      const pos = toNorm(el);
      return {
        ratio: pos,
        pos,
        y: pos,
        el,
        index: i + 1,
        label: `TABLE ${String(i + 1).padStart(2, '0')}`,
      };
    });
    const dMarkers = Array.from(prose.querySelectorAll('.diagram-frame, [data-mermaid]')).map((el, i) => {
      const pos = toNorm(el);
      return {
        ratio: pos,
        pos,
        y: pos,
        el,
        index: i + 1,
        label: el.getAttribute('data-lightbox-alt') || `FIG.${String(i + 1).padStart(2, '0')}`,
      };
    });

    setMinimapData({
      headings: hMarkers,
      tables: tMarkers,
      diagrams: dMarkers,
      onJump: scrollToNormalizedProgress,
      onScrub: scrollToNormalizedProgress,
    });
  }

  function setActiveHeading(id) {
    if (!currentShell || !id || id === activeHeadingId) return;
    activeHeadingId = id;

    const links = currentShell.querySelectorAll('.toc-list a[href^="#"], [data-toc] a[href^="#"]');
    let desktopActiveLink = null;
    links.forEach((a) => {
      const hrefId = decodeURIComponent((a.getAttribute('href') || '').slice(1));
      const matched = hrefId === id;
      a.classList.toggle('is-active', matched);
      if (matched) {
        a.setAttribute('aria-current', 'location');
        if (a.closest('.article-toc-rail')) desktopActiveLink = a;
      } else {
        a.removeAttribute('aria-current');
      }
    });

    // Auto-scroll the desktop TOC rail container (critical for 59-heading VOL.06)
    if (desktopActiveLink) {
      const tocScroll = desktopActiveLink.closest('.toc-scroll');
      if (tocScroll) {
        const containerRect = tocScroll.getBoundingClientRect();
        const linkRect = desktopActiveLink.getBoundingClientRect();
        const pad = 42;
        if (linkRect.top < containerRect.top + pad || linkRect.bottom > containerRect.bottom - pad) {
          const offsetInside = linkRect.top - containerRect.top + tocScroll.scrollTop;
          const targetTop = Math.max(0, offsetInside - tocScroll.clientHeight * 0.35);
          tocScroll.scrollTo({ top: targetTop, behavior: 'smooth' });
        }
      }
    }

    const headingEl = headings.find((h) => h.id === id);
    if (headingEl) {
      const level = Number(headingEl.tagName.slice(1)) || 2;
      onHeadingChange({
        id,
        text: headingEl.textContent.replace(/#$/, '').trim(),
        level,
      });
    }
  }

  function syncActiveHeadingFromScroll() {
    if (!headings.length) return;
    const threshold = 110;
    let current = headings[0];
    for (const h of headings) {
      if (h.getBoundingClientRect().top <= threshold) {
        current = h;
      } else {
        break;
      }
    }
    if (current?.id) setActiveHeading(current.id);
  }

  function updateReadingProgress(progressRatio) {
    if (!currentShell || currentShell.dataset.pageType !== 'post') return;
    const p = Math.max(0, Math.min(1, Number(progressRatio) || 0));
    const pct = Math.round(p * 100);
    const remMin = Math.max(0, Math.ceil(totalReadMinutes * (1 - p)));
    const remLabel = pct >= 98 ? 'DONE' : `~${remMin} MIN LEFT`;

    currentShell.querySelectorAll('.plasma-gauge-pct, [data-reading-percent]').forEach((el) => {
      el.textContent = `${pct}%`;
    });
    currentShell.querySelectorAll('[data-reading-remaining]').forEach((el) => {
      el.textContent = remLabel;
    });
    currentShell.querySelectorAll('.toc-progress, [data-reading-progress]').forEach((el) => {
      if (!el.querySelector('[data-reading-percent], [data-reading-remaining]')) {
        el.textContent = `${pct}% · ${remLabel}`;
      }
    });
    syncActiveHeadingFromScroll();
  }

  function setDrawerOpen(open) {
    if (!drawerEl) return;
    drawerEl.hidden = !open;
    drawerEl.dataset.open = open ? 'true' : 'false';
    drawerEl.classList.toggle('is-open', open);
    currentShell
      ?.querySelectorAll('[data-action="toggle-outline"], [data-action="open-outline"]')
      .forEach((btn) => btn.setAttribute('aria-expanded', open ? 'true' : 'false'));
  }

  function isDrawerOpen() {
    return Boolean(drawerEl && !drawerEl.hidden);
  }

  async function hydrateUnrenderedMermaid(shell) {
    const blocks = shell.querySelectorAll('pre.mermaid:not([data-mermaid-rendered]), .mermaid[data-mermaid-source]:not([data-mermaid-rendered])');
    if (!blocks.length) return;
    try {
      const modUrl = resolveSitePath(siteRootUrl, 'assets/vendor/mermaid.esm.min.mjs');
      const mod = await import(modUrl);
      const mermaid = mod.default || mod;
      if (typeof mermaid?.initialize !== 'function') return;
      mermaid.initialize({
        startOnLoad: false,
        theme: 'base',
        themeVariables: {
          background: '#FBF9F3',
          primaryColor: '#FBF9F3',
          primaryBorderColor: '#141311',
          primaryTextColor: '#141311',
          lineColor: '#D92B2B',
          secondaryColor: '#ECE6D8',
          tertiaryColor: '#F5F1E8',
          fontFamily: '"IBM Plex Sans", "Noto Sans SC", sans-serif',
        },
      });
      for (let i = 0; i < blocks.length; i += 1) {
        const el = blocks[i];
        const code = el.getAttribute('data-mermaid-source') || el.textContent || '';
        const { svg } = await mermaid.render(`tokamak-mmd-${Date.now()}-${i}`, code);
        el.innerHTML = svg;
        el.setAttribute('data-mermaid-rendered', 'true');
      }
      extractAndPushMinimap(shell);
    } catch {
      // Build-time inline SVGs are primary; skip silently if vendor module is unused
    }
  }

  function bindMinimapScrubOnce() {
    if (scrubListenerBound) return;
    scrubListenerBound = true;
    document.addEventListener('tokamak:minimap-scrub', (e) => {
      const ratio = e?.detail?.progress ?? e?.detail?.ratio;
      if (typeof ratio === 'number') scrollToNormalizedProgress(ratio);
    });
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented) return;
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target.closest('.reactor-minimap-track')) return;
      const minimap = target.closest('[data-reactor-minimap]');
      if (!minimap || !currentShell || currentShell.dataset.pageType !== 'post') return;
      const rect = minimap.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = (e.clientX - rect.left) / rect.width;
      scrollToNormalizedProgress(ratio);
    });
  }

  function mount(shell) {
    unmount();
    currentShell = shell || document.querySelector('#page-shell, [data-page-shell]');
    if (!currentShell) return;

    bindMinimapScrubOnce();
    applyTypography(currentShell);

    if (currentShell.dataset.pageType !== 'post') {
      extractAndPushMinimap(currentShell);
      return;
    }

    pageAbort = new AbortController();
    const { signal } = pageAbort;

    // Resolve estimated total reading minutes for live remaining readout
    const minAttr =
      currentShell.dataset.readingMinutes ||
      currentShell.querySelector('[data-reading-minutes]')?.getAttribute('data-reading-minutes');
    const parsedMin = Number(minAttr);
    if (Number.isFinite(parsedMin) && parsedMin > 0) {
      totalReadMinutes = parsedMin;
    } else {
      const textLen = (currentShell.querySelector('.prose-body')?.textContent || '').length;
      totalReadMinutes = Math.max(2, Math.round(textLen / 550));
    }

    drawerEl = currentShell.querySelector('.mobile-outline-drawer, [data-outline-drawer]');
    const prose = currentShell.querySelector('.prose-body, .article-drawable') || currentShell;
    headings = Array.from(prose.querySelectorAll('h2[id], h3[id], h4[id]'));
    activeHeadingId = '';

    // IntersectionObserver for live TOC scroll-spy
    if (headings.length && typeof IntersectionObserver !== 'undefined') {
      headingObserver = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((en) => en.isIntersecting)
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          if (visible.length && visible[0].target.id) {
            setActiveHeading(visible[0].target.id);
          } else {
            syncActiveHeadingFromScroll();
          }
        },
        { rootMargin: '-72px 0px -65% 0px', threshold: [0, 1] },
      );
      headings.forEach((h) => headingObserver.observe(h));
      syncActiveHeadingFromScroll();
    }

    // Table overflow scroll shadows + table-heavy VN cue
    const tableFrames = Array.from(currentShell.querySelectorAll('.tech-table-frame'));
    tableFrames.forEach((frame) => {
      const scroller = frame.querySelector('.tech-table-scroll') || frame;
      let tick = false;
      scroller.addEventListener(
        'scroll',
        () => {
          if (tick) return;
          tick = true;
          window.requestAnimationFrame(() => {
            tick = false;
            const canLeft = scroller.scrollLeft > 2;
            const canRight = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 2;
            frame.classList.toggle('has-scroll-left', canLeft);
            frame.classList.toggle('has-scroll-right', canRight);
          });
        },
        { passive: true, signal },
      );
    });
    updateAllTableShadows(currentShell);

    if (tableFrames.length >= 10 && typeof IntersectionObserver !== 'undefined') {
      tableObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((en) => en.isIntersecting)) {
            onTableEncounter(tableFrames.length);
            tableObserver?.disconnect();
          }
        },
        { threshold: 0.1 },
      );
      tableObserver.observe(tableFrames[0]);
    }

    // Recompute table shadows & minimap on layout or image size changes
    if (typeof ResizeObserver !== 'undefined') {
      let resizeRaf = 0;
      layoutObserver = new ResizeObserver(() => {
        if (resizeRaf) return;
        resizeRaf = window.requestAnimationFrame(() => {
          resizeRaf = 0;
          updateAllTableShadows(currentShell);
          extractAndPushMinimap(currentShell);
        });
      });
      layoutObserver.observe(prose);
    }

    // Delegated reader interactions inside currentShell
    currentShell.addEventListener(
      'click',
      async (e) => {
        const target = e.target;
        if (!(target instanceof Element)) return;

        // Typography A- / A+ / Reset
        if (target.closest('[data-action="font-dec"]')) {
          proseSize = Math.max(MIN_PROSE_PX, proseSize - 1);
          try { window.localStorage.setItem(PROSE_SIZE_KEY, String(proseSize)); } catch {}
          applyTypography(currentShell);
          window.requestAnimationFrame(() => onLayoutChange());
          return;
        }
        if (target.closest('[data-action="font-inc"]')) {
          proseSize = Math.min(MAX_PROSE_PX, proseSize + 1);
          try { window.localStorage.setItem(PROSE_SIZE_KEY, String(proseSize)); } catch {}
          applyTypography(currentShell);
          window.requestAnimationFrame(() => onLayoutChange());
          return;
        }
        if (target.closest('[data-action="font-reset"]')) {
          proseSize = DEFAULT_PROSE_PX;
          try { window.localStorage.setItem(PROSE_SIZE_KEY, String(proseSize)); } catch {}
          applyTypography(currentShell);
          window.requestAnimationFrame(() => onLayoutChange());
          return;
        }
        if (target.closest('[data-action="toggle-wide"], [data-action="toggle-wide-tables"]')) {
          wideTables = !wideTables;
          try { window.localStorage.setItem(WIDE_TABLES_KEY, wideTables ? '1' : '0'); } catch {}
          applyTypography(currentShell);
          window.requestAnimationFrame(() => {
            updateAllTableShadows(currentShell);
            extractAndPushMinimap(currentShell);
            onLayoutChange();
          });
          return;
        }

        // Mobile Outline Drawer
        if (target.closest('[data-action="toggle-outline"]')) {
          setDrawerOpen(!isDrawerOpen());
          return;
        }
        if (target.closest('[data-action="open-outline"]')) {
          setDrawerOpen(true);
          return;
        }
        if (
          target.closest('[data-action="close-outline"]') ||
          (drawerEl && target === drawerEl)
        ) {
          setDrawerOpen(false);
          return;
        }
        if (drawerEl && target.closest('.mobile-outline-drawer a[href^="#"]')) {
          setDrawerOpen(false);
          return;
        }

        // Table [COPY TSV] & [⤢ EXPAND]
        const tsvBtn = target.closest('[data-action="copy-tsv"]');
        if (tsvBtn) {
          const frame = tsvBtn.closest('.tech-table-frame');
          const table = frame?.querySelector('table');
          if (table && (await copyPlainText(extractTableTsv(table)))) {
            flashCopiedFeedback(tsvBtn, 'COPIED ✓');
          }
          return;
        }
        const expandBtn = target.closest('[data-action="expand-table"]');
        if (expandBtn) {
          const frame = expandBtn.closest('.tech-table-frame');
          if (frame) tableModal.open(frame);
          return;
        }

        // Code Block [WRAP] & [COPY]
        const wrapBtn = target.closest('[data-action="toggle-wrap"]');
        if (wrapBtn) {
          const frame = wrapBtn.closest('.code-frame');
          if (frame) {
            const wrapped = frame.classList.toggle('is-wrapped');
            frame.dataset.wrapped = wrapped ? 'true' : 'false';
            wrapBtn.setAttribute('aria-pressed', wrapped ? 'true' : 'false');
          }
          return;
        }
        const copyCodeBtn = target.closest('[data-action="copy-code"]');
        if (copyCodeBtn) {
          const frame = copyCodeBtn.closest('.code-frame');
          if (frame && (await copyPlainText(extractCleanCodeText(frame)))) {
            flashCopiedFeedback(copyCodeBtn, 'COPIED ✓');
          }
          return;
        }

        // Diagram / Mermaid High-Res Pan & Zoom Lightbox
        const diagramTrigger = target.closest(
          '.diagram-stage, .diagram-frame [data-action="open-lightbox"], [data-lightbox-src]',
        );
        if (diagramTrigger) {
          const frame = diagramTrigger.closest('.diagram-frame') || diagramTrigger;
          const svg = frame.querySelector('svg');
          const img = frame.querySelector('img');
          const caption =
            frame.getAttribute('data-lightbox-alt') ||
            frame.querySelector('.diagram-caption')?.textContent?.trim() ||
            img?.alt ||
            'DIAGRAM';

          const w = Number(frame.getAttribute('data-lightbox-w')) || img?.naturalWidth || 0;
          const h = Number(frame.getAttribute('data-lightbox-h')) || img?.naturalHeight || 0;
          if (svg && (frame.classList.contains('diagram-frame--mermaid') || !img)) {
            lightbox.open({ type: 'svg', svgEl: svg, width: w, height: h, caption });
          } else {
            const src =
              frame.getAttribute('data-lightbox-src') ||
              diagramTrigger.getAttribute('data-lightbox-src') ||
              img?.currentSrc ||
              img?.src ||
              '';
            if (src) lightbox.open({ type: 'image', src, width: w, height: h, caption });
          }
        }
      },
      { signal },
    );

    // Keyboard activation (Enter / Space) on focusable .diagram-stage buttons
    currentShell.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const target = e.target;
        if (!(target instanceof Element)) return;
        const stage = target.closest('.diagram-stage[role="button"]');
        if (!stage) return;
        e.preventDefault();
        stage.click();
      },
      { signal },
    );

    hydrateUnrenderedMermaid(currentShell);
    extractAndPushMinimap(currentShell);
    updateReadingProgress(0);
  }

  function unmount() {
    if (pageAbort) {
      pageAbort.abort();
      pageAbort = null;
    }
    if (headingObserver) {
      headingObserver.disconnect();
      headingObserver = null;
    }
    if (tableObserver) {
      tableObserver.disconnect();
      tableObserver = null;
    }
    if (layoutObserver) {
      layoutObserver.disconnect();
      layoutObserver = null;
    }
    setDrawerOpen(false);
    drawerEl = null;
    headings = [];
    activeHeadingId = '';
  }

  function closeAllModals() {
    lightbox.close();
    tableModal.close();
    search.close();
    setDrawerOpen(false);
  }

  function closeTopModal() {
    if (lightbox.isOpen()) {
      lightbox.close();
      return true;
    }
    if (tableModal.isOpen()) {
      tableModal.close();
      return true;
    }
    if (search.isOpen()) {
      search.close();
      return true;
    }
    if (isDrawerOpen()) {
      setDrawerOpen(false);
      return true;
    }
    return false;
  }

  function hasOpenModal() {
    return lightbox.isOpen() || tableModal.isOpen() || search.isOpen() || isDrawerOpen();
  }

  return {
    mount,
    unmount,
    updateReadingProgress,
    openSearch: () => search.open(),
    closeSearch: () => search.close(),
    toggleSearch: () => (search.isOpen() ? search.close() : search.open()),
    preloadSearch: () => search.preload(),
    closeTopModal,
    closeAllModals,
    hasOpenModal,
    handleModalKeyDown: (e) => lightbox.handleKeyDown(e),
    refreshMinimap: () => extractAndPushMinimap(currentShell),
  };
}
