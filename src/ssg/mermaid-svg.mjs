/**
 * Deterministic build-time Mermaid flowchart/graph -> responsive inline SVG renderer.
 * Produces pure SVG (<text>/<tspan>, zero <foreignObject>) styled with CSS custom properties.
 */

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function charWidth(ch, fontSize) {
  const code = ch.codePointAt(0);
  if (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe4f) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x3000 && code <= 0x303f)
  ) {
    return fontSize * 1.02;
  }
  if (ch === ' ') return fontSize * 0.34;
  if ('ilI1.,:;|!\'`()[]{}'.includes(ch)) return fontSize * 0.36;
  if ('mwMW@#%&'.includes(ch)) return fontSize * 0.78;
  return fontSize * 0.56;
}

function measureLine(text, fontSize) {
  let w = 0;
  for (const ch of text) w += charWidth(ch, fontSize);
  return w;
}

function findNaturalBreak(text, minWidth, fontSize) {
  const breakChars = new Set(['。', '！', '？', '，', '；', '：', '、', ' ']);
  let lastIdx = -1;
  let accW = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    accW += charWidth(ch, fontSize);
    if (breakChars.has(ch) && accW >= minWidth && i < text.length - 1) {
      lastIdx = i + 1;
    }
  }
  return lastIdx;
}

function wrapText(text, maxWidth, fontSize) {
  const rawLines = String(text).split(/\r?\n|<br\s*\/?>/i);
  const lines = [];
  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    let cur = '';
    let curW = 0;
    const tokens = trimmed.match(/[A-Za-z0-9_.-]+|\s+|./gu) || [];
    for (const tok of tokens) {
      const tokW = measureLine(tok, fontSize);
      if (cur && curW + tokW > maxWidth) {
        const breakAt = findNaturalBreak(cur, maxWidth * 0.36, fontSize);
        if (breakAt > 0) {
          lines.push(cur.slice(0, breakAt).trim());
          cur = (cur.slice(breakAt) + tok).trimStart();
        } else {
          lines.push(cur.trim());
          cur = tok.trimStart();
        }
        curW = measureLine(cur, fontSize);
      } else {
        cur += tok;
        curW += tokW;
      }
    }
    if (cur.trim()) lines.push(cur.trim());
  }
  return lines.length ? lines : [''];
}

function stripQuotes(s) {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1);
  }
  return t;
}

function parseNodeToken(token) {
  const s = token.trim();
  const patterns = [
    { re: /^([A-Za-z0-9_-]+)\(\[([\s\S]+)\]\)$/, shape: 'stadium' },
    { re: /^([A-Za-z0-9_-]+)\(\(([\s\S]+)\)\)$/, shape: 'circle' },
    { re: /^([A-Za-z0-9_-]+)\{([\s\S]+)\}$/, shape: 'diamond' },
    { re: /^([A-Za-z0-9_-]+)\[([\s\S]+)\]$/, shape: 'rect' },
    { re: /^([A-Za-z0-9_-]+)\(([\s\S]+)\)$/, shape: 'round' },
  ];
  for (const { re, shape } of patterns) {
    const m = s.match(re);
    if (m) return { id: m[1], label: stripQuotes(m[2]), shape };
  }
  const bare = s.match(/^([A-Za-z0-9_-]+)$/);
  if (bare) return { id: bare[1], label: null, shape: null };
  return null;
}

function parseMermaidFlowchart(source) {
  const rawLines = source.split(/\r?\n/);
  let direction = 'TD';
  const nodes = new Map();
  const edges = [];

  const ensureNode = (parsed) => {
    if (!parsed) return null;
    const existing = nodes.get(parsed.id);
    if (!existing) {
      const node = {
        id: parsed.id,
        label: parsed.label ?? parsed.id,
        shape: parsed.shape ?? 'rect',
      };
      nodes.set(parsed.id, node);
      return node;
    }
    if (parsed.label !== null) existing.label = parsed.label;
    if (parsed.shape !== null) existing.shape = parsed.shape;
    return existing;
  };

  for (const raw of rawLines) {
    const line = raw.trim().replace(/;$/, '');
    if (!line || line.startsWith('%%')) continue;
    const dirMatch = line.match(/^(?:flowchart|graph)\s+(TD|TB|BT|LR|RL)\b/i);
    if (dirMatch) {
      direction = dirMatch[1].toUpperCase();
      continue;
    }
    if (/^(?:subgraph|end|classDef|class|style|linkStyle|click)\b/.test(line)) continue;

    // Match edge syntax: left -->|label| right  OR  left -- label --> right  OR  left --> right
    const edgeRe = /^(.+?)\s*(?:-->|-\.->|==>)(?:\|([^|]+)\|)?\s*(.+)$/;
    const edgeLabelRe = /^(.+?)\s*--\s*([^-][^>]*?)\s*-->\s*(.+)$/;
    let em = line.match(edgeRe);
    let leftStr, labelStr, rightStr;
    if (em) {
      [, leftStr, labelStr, rightStr] = em;
    } else {
      em = line.match(edgeLabelRe);
      if (em) [, leftStr, labelStr, rightStr] = em;
    }

    if (em) {
      const from = ensureNode(parseNodeToken(leftStr));
      const to = ensureNode(parseNodeToken(rightStr));
      if (from && to) {
        edges.push({
          from: from.id,
          to: to.id,
          label: labelStr ? stripQuotes(labelStr) : '',
        });
      }
      continue;
    }

    const solo = parseNodeToken(line);
    if (solo) ensureNode(solo);
  }

  return { direction, nodes, edges };
}

function measureGraphElements(nodes, edges) {
  const nodeFont = 13.5;
  const nodeLineH = 20;
  const edgeFont = 12;
  const edgeLineH = 17;

  for (const node of nodes.values()) {
    const isDiamond = node.shape === 'diamond';
    const maxW = isDiamond ? 155 : 225;
    node.lines = wrapText(node.label, maxW, nodeFont);
    const textW = Math.max(...node.lines.map((l) => measureLine(l, nodeFont)), 48);
    const textH = node.lines.length * nodeLineH;
    node.textW = textW;
    node.textH = textH;
    node.fontSize = nodeFont;
    node.lineH = nodeLineH;

    if (isDiamond) {
      const rw = textW / 2 + 12;
      const rh = textH / 2 + 8;
      // Ensure corners of [-rw, rw] x [-rh, rh] stay strictly inside diamond |x|/hw + |y|/hh <= 1
      const hw = Math.ceil(rw * 1.48 + rh * 0.95 + 14);
      const hh = Math.ceil(rh * 1.55 + 18);
      node.w = hw * 2;
      node.h = hh * 2;
    } else {
      node.w = Math.ceil(Math.max(120, textW + 34));
      node.h = Math.ceil(Math.max(44, textH + 22));
    }
  }

  for (const edge of edges) {
    if (edge.label) {
      edge.lines = wrapText(edge.label, 165, edgeFont);
      const tw = Math.max(...edge.lines.map((l) => measureLine(l, edgeFont)), 24);
      const th = edge.lines.length * edgeLineH;
      edge.labelW = Math.ceil(tw + 18);
      edge.labelH = Math.ceil(th + 10);
    } else {
      edge.lines = [];
      edge.labelW = 0;
      edge.labelH = 0;
    }
    edge.fontSize = edgeFont;
    edge.lineH = edgeLineH;
  }
}

function layoutTopDown(nodes, edges) {
  const childrenMap = new Map();
  const parentCount = new Map();
  for (const id of nodes.keys()) {
    childrenMap.set(id, []);
    parentCount.set(id, 0);
  }
  for (const edge of edges) {
    childrenMap.get(edge.from)?.push(edge);
    parentCount.set(edge.to, (parentCount.get(edge.to) || 0) + 1);
  }

  const roots = [...nodes.keys()].filter((id) => parentCount.get(id) === 0);
  if (roots.length === 0 && nodes.size > 0) roots.push([...nodes.keys()][0]);

  const gapX = 40;
  const visitedTree = new Set();

  function computeTreeMetrics(id, rank) {
    visitedTree.add(id);
    const node = nodes.get(id);
    node.rank = rank;
    const out = (childrenMap.get(id) || []).filter((e) => !visitedTree.has(e.to));
    node.treeChildren = out;
    if (out.length === 0) {
      node.subtreeW = node.w;
      return node.subtreeW;
    }
    let totalW = 0;
    out.forEach((e, idx) => {
      const cw = computeTreeMetrics(e.to, rank + 1);
      const minEdgeSlot = e.labelW ? Math.max(cw, e.labelW + 16) : cw;
      totalW += minEdgeSlot;
      if (idx > 0) totalW += gapX;
    });
    node.subtreeW = Math.max(node.w, totalW);
    return node.subtreeW;
  }

  roots.forEach((r) => {
    if (!visitedTree.has(r)) computeTreeMetrics(r, 0);
  });
  for (const id of nodes.keys()) {
    if (!visitedTree.has(id)) computeTreeMetrics(id, 0);
  }

  // Compute rank heights and vertical gaps (accounting for edge labels between ranks)
  const rankMaxH = new Map();
  const rankEdgeH = new Map();
  for (const node of nodes.values()) {
    rankMaxH.set(node.rank, Math.max(rankMaxH.get(node.rank) || 0, node.h));
  }
  for (const edge of edges) {
    const r = nodes.get(edge.from)?.rank ?? 0;
    rankEdgeH.set(r, Math.max(rankEdgeH.get(r) || 0, edge.labelH));
  }
  const maxRank = Math.max(0, ...[...nodes.values()].map((n) => n.rank));
  const rankY = new Map();
  let curY = 28;
  for (let r = 0; r <= maxRank; r += 1) {
    const h = rankMaxH.get(r) || 44;
    rankY.set(r, curY + h / 2);
    const edgeSpace = Math.max(54, (rankEdgeH.get(r) || 0) + 42);
    curY += h + edgeSpace;
  }

  function placeSubtree(id, leftX) {
    const node = nodes.get(id);
    const out = node.treeChildren || [];
    node.cy = rankY.get(node.rank);
    if (out.length === 0) {
      node.cx = leftX + node.subtreeW / 2;
      return;
    }
    const slots = out.map((e) => {
      const child = nodes.get(e.to);
      return Math.max(child.subtreeW, e.labelW ? e.labelW + 16 : 0);
    });
    const childrenSpan = slots.reduce((a, b) => a + b, 0) + gapX * (out.length - 1);
    let cursor = leftX + Math.max(0, (node.subtreeW - childrenSpan) / 2);
    out.forEach((e, idx) => {
      const child = nodes.get(e.to);
      const slotW = slots[idx];
      placeSubtree(e.to, cursor + (slotW - child.subtreeW) / 2);
      cursor += slotW + gapX;
    });
    const firstChild = nodes.get(out[0].to);
    const lastChild = nodes.get(out[out.length - 1].to);
    node.cx = (firstChild.cx + lastChild.cx) / 2;
  }

  let rootCursor = 28;
  for (const r of roots) {
    placeSubtree(r, rootCursor);
    rootCursor += nodes.get(r).subtreeW + gapX * 1.5;
  }
}

function renderTextLines(lines, cx, cy, fontSize, lineH, fill, weight = '500') {
  const startY = cy - ((lines.length - 1) * lineH) / 2;
  const tspans = lines
    .map(
      (line, idx) =>
        `<tspan x="${cx.toFixed(1)}" y="${(startY + idx * lineH).toFixed(1)}">${escapeXml(line)}</tspan>`
    )
    .join('');
  return `<text text-anchor="middle" dominant-baseline="central" font-size="${fontSize}" font-weight="${weight}" fill="${fill}" font-family="var(--font-sans, sans-serif)">${tspans}</text>`;
}

export function renderMermaidSvg(source, diagramIndex = 1) {
  const { direction, nodes, edges } = parseMermaidFlowchart(source);
  if (nodes.size === 0) {
    return `<pre class="mermaid-fallback"><code>${escapeXml(source)}</code></pre>`;
  }

  measureGraphElements(nodes, edges);
  layoutTopDown(nodes, edges);

  const isHorizontal = direction === 'LR' || direction === 'RL';
  if (isHorizontal) {
    for (const n of nodes.values()) {
      const oldCx = n.cx;
      n.cx = n.cy * 1.45;
      n.cy = oldCx * 0.72;
    }
  }

  // Compute edge geometry & label boxes first so viewBox wraps everything cleanly
  const edgeDrawList = [];
  for (const edge of edges) {
    const from = nodes.get(edge.from);
    const to = nodes.get(edge.to);
    if (!from || !to) continue;

    let x1 = from.cx;
    let y1 = from.cy + from.h / 2;
    let x2 = to.cx;
    let y2 = to.cy - to.h / 2 - 4;
    let pathD;
    let lx;
    let ly;

    if (isHorizontal) {
      x1 = from.cx + from.w / 2;
      y1 = from.cy;
      x2 = to.cx - to.w / 2 - 4;
      y2 = to.cy;
      const mx = (x1 + x2) / 2;
      pathD = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${mx.toFixed(1)} ${y1.toFixed(1)}, ${mx.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      lx = mx;
      ly = (y1 + y2) / 2;
    } else if (from.shape === 'diamond' && Math.abs(to.cx - from.cx) > from.w * 0.34) {
      const goRight = to.cx > from.cx;
      x1 = goRight ? from.cx + from.w / 2 : from.cx - from.w / 2;
      y1 = from.cy;
      const elbowY = y1 + (y2 - y1) * 0.12;
      pathD = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x2.toFixed(1)} ${y1.toFixed(1)}, ${x2.toFixed(1)} ${elbowY.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      lx = x2;
      ly = (from.cy + from.h / 2 + (to.cy - to.h / 2)) / 2;
    } else {
      const midY = (y1 + y2) / 2;
      pathD = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      lx = (x1 + x2) / 2;
      ly = midY;
    }

    edgeDrawList.push({ edge, pathD, lx, ly });
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const expand = (x0, y0, x1, y1) => {
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  };
  for (const n of nodes.values()) {
    expand(n.cx - n.w / 2, n.cy - n.h / 2, n.cx + n.w / 2, n.cy + n.h / 2);
  }
  for (const item of edgeDrawList) {
    if (item.edge.labelW > 0) {
      expand(
        item.lx - item.edge.labelW / 2,
        item.ly - item.edge.labelH / 2,
        item.lx + item.edge.labelW / 2,
        item.ly + item.edge.labelH / 2
      );
    }
  }

  const pad = 26;
  const vx = Math.floor(minX - pad);
  const vy = Math.floor(minY - pad);
  const vw = Math.ceil(maxX - minX + pad * 2);
  const vh = Math.ceil(maxY - minY + pad * 2);
  const markerId = `mermaid-arrow-${diagramIndex}`;

  const edgeSvg = edgeDrawList
    .map(({ edge, pathD, lx, ly }) => {
      const lineEl = `<path d="${pathD}" fill="none" stroke="var(--primary)" stroke-opacity="0.72" stroke-width="1.75" stroke-linecap="round" marker-end="url(#${markerId})" />`;
      if (!edge.lines.length) return lineEl;
      const rx = (lx - edge.labelW / 2).toFixed(1);
      const ry = (ly - edge.labelH / 2).toFixed(1);
      const pill = `<rect x="${rx}" y="${ry}" width="${edge.labelW}" height="${edge.labelH}" rx="7" fill="var(--card-bg)" stroke="var(--primary)" stroke-opacity="0.28" stroke-width="1" />`;
      const text = renderTextLines(edge.lines, lx, ly, edge.fontSize, edge.lineH, 'var(--ink-muted)', '500');
      return `${lineEl}${pill}${text}`;
    })
    .join('');

  const nodeSvg = [...nodes.values()]
    .map((n) => {
      const hw = n.w / 2;
      const hh = n.h / 2;
      let shapeEl;
      if (n.shape === 'diamond') {
        const pts = `${n.cx.toFixed(1)},${(n.cy - hh).toFixed(1)} ${(n.cx + hw).toFixed(1)},${n.cy.toFixed(1)} ${n.cx.toFixed(1)},${(n.cy + hh).toFixed(1)} ${(n.cx - hw).toFixed(1)},${n.cy.toFixed(1)}`;
        shapeEl = `<polygon points="${pts}" fill="var(--primary-soft)" stroke="var(--primary)" stroke-width="1.6" stroke-linejoin="round" />`;
      } else if (n.shape === 'stadium' || n.shape === 'round') {
        shapeEl = `<rect x="${(n.cx - hw).toFixed(1)}" y="${(n.cy - hh).toFixed(1)}" width="${n.w}" height="${n.h}" rx="${(hh).toFixed(1)}" fill="var(--card-bg)" stroke="var(--primary)" stroke-width="1.6" />`;
      } else {
        const isRoot = n.rank === 0;
        const fill = isRoot ? 'var(--primary-soft)' : 'var(--card-bg)';
        shapeEl = `<rect x="${(n.cx - hw).toFixed(1)}" y="${(n.cy - hh).toFixed(1)}" width="${n.w}" height="${n.h}" rx="10" fill="${fill}" stroke="var(--primary)" stroke-opacity="0.75" stroke-width="1.6" />`;
      }
      const textEl = renderTextLines(n.lines, n.cx, n.cy, n.fontSize, n.lineH, 'var(--ink)', n.rank === 0 ? '600' : '500');
      return `<g class="mermaid-node">${shapeEl}${textEl}</g>`;
    })
    .join('');

  return `<svg class="mermaid-svg" xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}" height="${vh}" role="img" aria-label="流程图"><defs><marker id="${markerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--primary)" /></marker></defs><g class="mermaid-edges">${edgeSvg}</g><g class="mermaid-nodes">${nodeSvg}</g></svg>`;
}
