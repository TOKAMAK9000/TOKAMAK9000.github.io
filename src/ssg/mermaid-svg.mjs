/**
 * TOKAMAK // PRESS — Build-Time Pure-SVG Mermaid Flowchart Renderer
 * Zero headless browser dependency, zero <foreignObject>, 100% same-origin
 * vector SVG themed strictly to PAPER-REACTOR / MAGI-NIGHT CSS tokens.
 */

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function charVisualWidth(ch) {
  const code = ch.codePointAt(0);
  if (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x3000 && code <= 0x303f)
  ) {
    return 13.4;
  }
  if (ch === ' ') return 4.2;
  return 7.6;
}

function measureText(str) {
  let w = 0;
  for (const ch of str) w += charVisualWidth(ch);
  return w;
}

function wrapLabel(text, maxWidthPx) {
  const lines = [];
  let cur = '';
  let curW = 0;
  for (const ch of text.trim()) {
    const cw = charVisualWidth(ch);
    if (curW + cw > maxWidthPx && cur.length > 0) {
      // Break nicely at spaces or punctuation if near end
      const breakIdx = Math.max(cur.lastIndexOf(' '), cur.lastIndexOf('，'), cur.lastIndexOf('。'));
      if (breakIdx > Math.floor(cur.length * 0.45)) {
        lines.push(cur.slice(0, breakIdx + 1).trim());
        cur = cur.slice(breakIdx + 1).trimStart() + ch;
        curW = measureText(cur);
      } else {
        lines.push(cur.trim());
        cur = ch === ' ' ? '' : ch;
        curW = measureText(cur);
      }
    } else {
      cur += ch;
      curW += cw;
    }
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines.length ? lines : [''];
}

function parseNodeToken(token, nodes) {
  const clean = token.trim();
  const match = clean.match(/^([A-Za-z0-9_-]+)\s*(?:(\["([^"]*)"\]|\{"([^"]*)"\}|\("([^"]*)"\)|\[([^\]]*)\]|\{([^}]*)\}|\(([^)]*)\)))?$/);
  if (!match) {
    return clean;
  }
  const id = match[1];
  const rawShape = match[2] || '';
  const label = match[3] ?? match[4] ?? match[5] ?? match[6] ?? match[7] ?? match[8] ?? null;
  let shape = 'box';
  if (rawShape.startsWith('{')) shape = 'decision';
  else if (rawShape.startsWith('(')) shape = 'pill';

  if (!nodes.has(id)) {
    nodes.set(id, { id, label: label ?? id, shape });
  } else if (label !== null) {
    const prev = nodes.get(id);
    prev.label = label;
    prev.shape = shape;
  }
  return id;
}

export function parseMermaidFlowchart(source) {
  const lines = source
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%%'));

  let direction = 'TD';
  const nodes = new Map();
  const edges = [];

  for (const line of lines) {
    const dirMatch = line.match(/^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)\b/i);
    if (dirMatch) {
      direction = dirMatch[1].toUpperCase();
      continue;
    }
    const edgeMatch = line.match(/^(.+?)\s*--(?:>|\.\->|==>)\s*(?:\|\s*"?([^"|]+)"?\s*\|\s*)?(.+)$/);
    if (edgeMatch) {
      const from = parseNodeToken(edgeMatch[1], nodes);
      const label = edgeMatch[2] ? edgeMatch[2].trim() : '';
      const to = parseNodeToken(edgeMatch[3], nodes);
      edges.push({ from, to, label });
      continue;
    }
    parseNodeToken(line, nodes);
  }

  return { direction, nodes: [...nodes.values()], edges };
}

function computeNodeMetrics(node) {
  const maxTextW = node.shape === 'decision' ? 210 : 230;
  const lines = wrapLabel(node.label, maxTextW);
  const longest = Math.max(...lines.map(measureText), 72);
  const padX = node.shape === 'decision' ? 34 : 24;
  const padY = 14;
  const lineH = 20;
  const w = Math.max(136, Math.ceil(longest + padX * 2));
  const h = Math.max(46, lines.length * lineH + padY * 2);
  return { ...node, lines, w, h, lineH };
}

function layoutGraph(parsed) {
  const nodeMap = new Map();
  for (const n of parsed.nodes) {
    nodeMap.set(n.id, { ...computeNodeMetrics(n), children: [], parents: [], rank: 0 });
  }
  for (const e of parsed.edges) {
    const u = nodeMap.get(e.from);
    const v = nodeMap.get(e.to);
    if (u && v) {
      u.children.push({ to: v, edge: e });
      v.parents.push(u);
    }
  }

  const roots = [...nodeMap.values()].filter((n) => n.parents.length === 0);
  const startNodes = roots.length ? roots : [...nodeMap.values()].slice(0, 1);

  // Assign ranks via BFS / longest path (guarded against cycles)
  const queue = [...startNodes];
  const visitCount = new Map();
  while (queue.length) {
    const cur = queue.shift();
    for (const { to } of cur.children) {
      const nextRank = cur.rank + 1;
      const seen = visitCount.get(to.id) || 0;
      if (nextRank > to.rank && seen < parsed.nodes.length + 2) {
        to.rank = nextRank;
        visitCount.set(to.id, seen + 1);
        queue.push(to);
      }
    }
  }

  // Spanning tree children for tidy horizontal allocation
  const H_GAP = 36;
  const V_GAP = 64;
  const PAD = 34;
  const claimed = new Set(startNodes.map((n) => n.id));
  const treeChildren = new Map();
  for (const n of nodeMap.values()) treeChildren.set(n.id, []);

  const bfsOrder = [...startNodes];
  for (let i = 0; i < bfsOrder.length; i++) {
    const cur = bfsOrder[i];
    for (const { to } of cur.children) {
      if (!claimed.has(to.id)) {
        claimed.add(to.id);
        treeChildren.get(cur.id).push(to);
        bfsOrder.push(to);
      }
    }
  }

  // Compute subtree widths bottom-up
  const subW = new Map();
  function calcSubWidth(node) {
    const kids = treeChildren.get(node.id) || [];
    if (!kids.length) {
      subW.set(node.id, node.w);
      return node.w;
    }
    const kidsTotal = kids.reduce((sum, k) => sum + calcSubWidth(k), 0) + H_GAP * (kids.length - 1);
    const total = Math.max(node.w, kidsTotal);
    subW.set(node.id, total);
    return total;
  }

  // Rank max heights
  const rankHeights = new Map();
  for (const n of nodeMap.values()) {
    rankHeights.set(n.rank, Math.max(rankHeights.get(n.rank) || 0, n.h));
  }
  const maxRank = Math.max(0, ...[...nodeMap.values()].map((n) => n.rank));
  const rankY = new Map();
  let curY = PAD + 26; // leave room for top blueprint header strip
  for (let r = 0; r <= maxRank; r++) {
    rankY.set(r, curY);
    curY += (rankHeights.get(r) || 50) + V_GAP;
  }

  // Place nodes recursively
  function placeSubtree(node, leftX) {
    const totalW = subW.get(node.id) || node.w;
    node.cx = leftX + totalW / 2;
    node.x = node.cx - node.w / 2;
    node.y = rankY.get(node.rank) + ((rankHeights.get(node.rank) || node.h) - node.h) / 2;
    node.cy = node.y + node.h / 2;

    const kids = treeChildren.get(node.id) || [];
    if (!kids.length) return;
    const kidsTotal = kids.reduce((s, k) => s + subW.get(k.id), 0) + H_GAP * (kids.length - 1);
    let cursorX = node.cx - kidsTotal / 2;
    for (const kid of kids) {
      placeSubtree(kid, cursorX);
      cursorX += subW.get(kid.id) + H_GAP;
    }
  }

  let rootCursor = PAD;
  for (const r of startNodes) {
    const rw = calcSubWidth(r);
    placeSubtree(r, rootCursor);
    rootCursor += rw + H_GAP;
  }

  const all = [...nodeMap.values()];
  const minX = Math.min(...all.map((n) => n.x));
  const shiftX = PAD - minX;
  for (const n of all) {
    n.x += shiftX;
    n.cx += shiftX;
  }
  const width = Math.ceil(Math.max(...all.map((n) => n.x + n.w)) + PAD);
  const height = Math.ceil(Math.max(...all.map((n) => n.y + n.h)) + PAD);

  return { nodeMap, nodes: all, edges: parsed.edges, width, height };
}

function renderNodeSvg(n) {
  const { x, y, w, h, lines, lineH, shape } = n;
  const startY = y + (h - (lines.length - 1) * lineH) / 2 + 4.5;
  const textEls = lines
    .map((line, i) => `<tspan x="${n.cx.toFixed(1)}" y="${(startY + i * lineH).toFixed(1)}">${escapeXml(line)}</tspan>`)
    .join('');

  if (shape === 'decision') {
    const notch = 16;
    const pts = [
      `${(x + notch).toFixed(1)},${y.toFixed(1)}`,
      `${(x + w - notch).toFixed(1)},${y.toFixed(1)}`,
      `${(x + w).toFixed(1)},${(y + h / 2).toFixed(1)}`,
      `${(x + w - notch).toFixed(1)},${(y + h).toFixed(1)}`,
      `${(x + notch).toFixed(1)},${(y + h).toFixed(1)}`,
      `${x.toFixed(1)},${(y + h / 2).toFixed(1)}`
    ].join(' ');
    return `<g class="mm-node mm-node--decision" data-node-id="${escapeXml(n.id)}">
      <polygon points="${pts}" transform="translate(3,3)" fill="var(--ink-primary, #141311)" opacity="0.18"/>
      <polygon points="${pts}" fill="var(--bg-recessed, #ECE6D8)" stroke="var(--accent-vermilion, #D92B2B)" stroke-width="2"/>
      <text text-anchor="middle" font-family="var(--font-body, sans-serif)" font-size="13" font-weight="700" fill="var(--ink-primary, #141311)">${textEls}</text>
    </g>`;
  }

  // Chamfered architectural box
  const ch = 10;
  const pts = [
    `${x.toFixed(1)},${y.toFixed(1)}`,
    `${(x + w - ch).toFixed(1)},${y.toFixed(1)}`,
    `${(x + w).toFixed(1)},${(y + ch).toFixed(1)}`,
    `${(x + w).toFixed(1)},${(y + h).toFixed(1)}`,
    `${x.toFixed(1)},${(y + h).toFixed(1)}`
  ].join(' ');
  const isRoot = n.parents.length === 0;
  const fill = isRoot ? 'var(--ink-primary, #141311)' : 'var(--bg-surface, #FBF9F3)';
  const textFill = isRoot ? 'var(--bg-surface, #FBF9F3)' : 'var(--ink-primary, #141311)';
  const stroke = isRoot ? 'var(--accent-vermilion, #D92B2B)' : 'var(--rule-strong, #141311)';

  return `<g class="mm-node mm-node--box" data-node-id="${escapeXml(n.id)}">
    <polygon points="${pts}" transform="translate(3,3)" fill="var(--ink-primary, #141311)" opacity="0.22"/>
    <polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
    <text text-anchor="middle" font-family="var(--font-body, sans-serif)" font-size="13" font-weight="${isRoot ? '700' : '500'}" fill="${textFill}">${textEls}</text>
  </g>`;
}

function renderEdgeSvg(edge, nodeMap, markerId) {
  const u = nodeMap.get(edge.from);
  const v = nodeMap.get(edge.to);
  if (!u || !v) return '';

  const x1 = u.cx;
  const y1 = u.y + u.h;
  const x2 = v.cx;
  const y2 = v.y;
  const midY = y1 + (y2 - y1) * 0.48;

  const d = Math.abs(x1 - x2) < 1
    ? `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${(y2 - 3).toFixed(1)}`
    : `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x1.toFixed(1)} ${midY.toFixed(1)} L ${x2.toFixed(1)} ${midY.toFixed(1)} L ${x2.toFixed(1)} ${(y2 - 3).toFixed(1)}`;

  let labelSvg = '';
  if (edge.label) {
    const lines = wrapLabel(edge.label, 190);
    const maxW = Math.max(...lines.map(measureText), 32);
    const lw = Math.ceil(maxW + 18);
    const lh = lines.length * 16 + 8;
    const lx = x2;
    const ly = midY + (y2 - midY) * 0.46;
    const firstY = ly - ((lines.length - 1) * 16) / 2 + 4;
    const tspans = lines
      .map((l, i) => `<tspan x="${lx.toFixed(1)}" y="${(firstY + i * 16).toFixed(1)}">${escapeXml(l)}</tspan>`)
      .join('');
    labelSvg = `<g class="mm-edge-label">
      <rect x="${(lx - lw / 2).toFixed(1)}" y="${(ly - lh / 2).toFixed(1)}" width="${lw}" height="${lh}" fill="var(--bg-paper, #F5F1E8)" stroke="var(--accent-amber, #E07800)" stroke-width="1.25"/>
      <text text-anchor="middle" font-family="var(--font-mono), var(--font-body)" font-size="11.5" font-weight="600" fill="var(--ink-primary, #141311)">${tspans}</text>
    </g>`;
  }

  return `<g class="mm-edge">
    <path d="${d}" fill="none" stroke="var(--rule-strong, #141311)" stroke-width="1.8" marker-end="url(#${markerId})"/>
    ${labelSvg}
  </g>`;
}

export function renderMermaidToSvg(source, index = 1) {
  const parsed = parseMermaidFlowchart(source);
  const { nodeMap, nodes, edges, width, height } = layoutGraph(parsed);
  const markerId = `tokamak-arrow-${index}`;
  const gridId = `tokamak-grid-${index}`;

  const edgesHtml = edges.map((e) => renderEdgeSvg(e, nodeMap, markerId)).join('\n');
  const nodesHtml = nodes.map((n) => renderNodeSvg(n)).join('\n');

  const svg = `<svg class="diagram-mermaid-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Flowchart Diagram ${index}">
  <defs>
    <marker id="${markerId}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent-vermilion, #D92B2B)"/>
    </marker>
    <pattern id="${gridId}" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="var(--rule-subtle, #D7CFC0)" stroke-width="0.6" opacity="0.45"/>
    </pattern>
  </defs>
  <rect x="0" y="0" width="${width}" height="${height}" fill="var(--bg-surface, #FBF9F3)"/>
  <rect x="0" y="0" width="${width}" height="${height}" fill="url(#${gridId})"/>
  <text x="16" y="20" font-family="var(--font-mono, monospace)" font-size="10.5" font-weight="700" letter-spacing="1.2" fill="var(--accent-vermilion, #D92B2B)">FLOWCHART // SCHEMATIC 0${index}</text>
  <line x1="16" y1="28" x2="${width - 16}" y2="28" stroke="var(--rule-strong, #141311)" stroke-width="1" stroke-dasharray="4 3" opacity="0.45"/>
  ${edgesHtml}
  ${nodesHtml}
</svg>`;

  return { svg, width, height };
}
