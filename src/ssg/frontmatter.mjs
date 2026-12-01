/**
 * Frontmatter YAML parser, HTML entity decoder, CJK/EN word counter, and excerpt builder.
 */

const NAMED_ENTITIES = {
  quot: '"',
  apos: "'",
  amp: '&',
  lt: '<',
  gt: '>',
  nbsp: ' ',
};

export function decodeHtmlEntities(input) {
  if (typeof input !== 'string' || !input.includes('&')) return input;
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) => {
      const key = name.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, key)
        ? NAMED_ENTITIES[key]
        : full;
    });
}

function parseScalar(rawVal) {
  const val = rawVal.trim();
  if (val === '' || val === 'null' || val === '~') return null;
  if (val === 'true') return true;
  if (val === 'false') return false;
  if (val === '[]') return [];
  if (val === '{}') return {};
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    const inner = val.slice(1, -1);
    const unescaped = val.startsWith('"')
      ? inner.replace(/\\(["\\ntr])/g, (_, ch) => {
          if (ch === 'n') return '\n';
          if (ch === 't') return '\t';
          if (ch === 'r') return '\r';
          return ch;
        })
      : inner.replace(/''/g, "'");
    return decodeHtmlEntities(unescaped);
  }
  if (val.startsWith('[') && val.endsWith(']')) {
    const inner = val.slice(1, -1).trim();
    if (!inner) return [];
    const items = [];
    let cur = '';
    let quote = null;
    for (let i = 0; i < inner.length; i += 1) {
      const ch = inner[i];
      if (quote) {
        if (ch === quote && inner[i - 1] !== '\\') quote = null;
        cur += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        cur += ch;
      } else if (ch === ',') {
        items.push(parseScalar(cur));
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) items.push(parseScalar(cur));
    return items;
  }
  if (/^-?\d+(\.\d+)?$/.test(val)) return Number(val);
  return decodeHtmlEntities(val);
}

function splitKeyValue(line) {
  const idx = line.indexOf(':');
  if (idx === -1) return null;
  const key = line.slice(0, idx).trim();
  const rest = line.slice(idx + 1).trim();
  if (!key) return null;
  return { key, rest };
}

export function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return { data: {}, body: raw };
  }
  const yamlBlock = match[1];
  const body = raw.slice(match[0].length);
  const lines = yamlBlock.split(/\r?\n/);
  const data = {};

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) {
      i += 1;
      continue;
    }
    const kv = splitKeyValue(line);
    if (!kv) {
      i += 1;
      continue;
    }
    if (kv.rest !== '') {
      data[kv.key] = parseScalar(kv.rest);
      i += 1;
      continue;
    }
    // Nested block: array or object
    const children = [];
    i += 1;
    while (i < lines.length) {
      const sub = lines[i];
      if (!sub.trim() || sub.trim().startsWith('#')) {
        i += 1;
        continue;
      }
      if (!/^\s+/.test(sub)) break;
      children.push(sub);
      i += 1;
    }
    data[kv.key] = parseIndentedBlock(children);
  }
  return { data, body };
}

function parseIndentedBlock(lines) {
  if (lines.length === 0) return null;
  const firstTrim = lines[0].trim();
  if (firstTrim.startsWith('-')) {
    const arr = [];
    let currentObj = null;
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('-')) {
        const afterDash = trimmed.slice(1).trim();
        const inlineKv = splitKeyValue(afterDash);
        if (inlineKv && !afterDash.startsWith('"') && !afterDash.startsWith("'")) {
          currentObj = { [inlineKv.key]: parseScalar(inlineKv.rest) };
          arr.push(currentObj);
        } else {
          currentObj = null;
          arr.push(parseScalar(afterDash));
        }
      } else if (currentObj) {
        const kv = splitKeyValue(trimmed);
        if (kv) currentObj[kv.key] = parseScalar(kv.rest);
      }
    }
    return arr;
  }

  const obj = {};
  for (const line of lines) {
    const kv = splitKeyValue(line.trim());
    if (kv) obj[kv.key] = parseScalar(kv.rest);
  }
  return obj;
}

export function countWords(markdownBody) {
  const cjkMatches = markdownBody.match(/[\u3400-\u9FFF\uF900-\uFAFF]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const withoutCjk = markdownBody.replace(/[\u3400-\u9FFF\uF900-\uFAFF]/g, ' ');
  const enMatches = withoutCjk.match(/[A-Za-z0-9_]+(?:['-][A-Za-z0-9_]+)*/g);
  const enWordCount = enMatches ? enMatches.length : 0;
  const wordCount = cjkCount + enWordCount;
  const readingTimeMinutes = Math.max(1, Math.ceil(cjkCount / 380 + enWordCount / 220));
  return { cjkCount, enWordCount, wordCount, readingTimeMinutes };
}

function cleanInlineMarkdown(text) {
  return decodeHtmlEntities(text)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_~]{1,3}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateCleanly(text, maxLen) {
  if (text.length <= maxLen) return text;
  const slice = text.slice(0, maxLen);
  const minSentencePos = Math.floor(maxLen * 0.55);
  const sentenceEnd = Math.max(
    slice.lastIndexOf('。'),
    slice.lastIndexOf('！'),
    slice.lastIndexOf('？')
  );
  if (sentenceEnd >= minSentencePos) {
    return slice.slice(0, sentenceEnd + 1);
  }
  let cut = slice;
  // Avoid cutting an English word in half
  if (/[A-Za-z0-9]$/.test(cut) && /^[A-Za-z0-9]/.test(text.slice(maxLen))) {
    cut = cut.replace(/[A-Za-z0-9_-]+$/, '');
  }
  cut = cut.replace(/[，、；：,\s（(「“"《]+$/, '');
  return `${cut}…`;
}

export function generateExcerpt(markdownBody, maxLen = 140) {
  const withoutCode = decodeHtmlEntities(markdownBody).replace(/```[\s\S]*?```/g, '\n');
  const lines = withoutCode.split(/\r?\n/);
  const parts = [];
  let totalLen = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    // Skip headings, horizontal rules, tables, and standalone images
    if (/^#{1,6}\s+/.test(trimmed)) continue;
    if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) continue;
    if (/^\|/.test(trimmed)) continue;
    if (/^!\[[^\]]*\]\([^)]*\)$/.test(trimmed)) continue;
    // Skip short table-intro stub lines immediately followed by a Markdown table
    if (/^[术语名词表图]{1,4}[：:]$/.test(trimmed)) continue;
    // Skip leading meta/disclaimer blockquote lines (e.g. Copiloted by / 脱敏声明)
    if (
      /^>/.test(trimmed) &&
      (/\bcopiloted\s+by\b/i.test(trimmed) || /脱敏/.test(trimmed))
    ) {
      continue;
    }

    const stripped = trimmed
      .replace(/^>\s?/, '')
      .replace(/^(?:[-*+]|\d+\.)\s+/, '');
    const cleaned = cleanInlineMarkdown(stripped);
    if (!cleaned || /^copiloted\s+by\b/i.test(cleaned)) continue;

    parts.push(cleaned);
    totalLen += cleaned.length + 1;
    if (totalLen >= maxLen + 40) break;
  }

  const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
  return truncateCleanly(joined, maxLen);
}

function hasHeadingMashup(excerpt, markdownBody) {
  if (/\bcopiloted\s+by\b/i.test(excerpt)) return true;
  const headingMatches = markdownBody.matchAll(/^#{1,6}\s+(.+)$/gm);
  for (const m of headingMatches) {
    const h = cleanInlineMarkdown(m[1]);
    if (h.length >= 2 && excerpt.includes(h)) return true;
  }
  return false;
}

export function cleanExcerpt(rawExcerpt, markdownBody, maxLen = 140, options = {}) {
  const shouldUseBody =
    options.preferBody ||
    typeof rawExcerpt !== 'string' ||
    !rawExcerpt.trim() ||
    hasHeadingMashup(decodeHtmlEntities(rawExcerpt), markdownBody);

  if (shouldUseBody) {
    return generateExcerpt(markdownBody, maxLen);
  }

  const cleaned = decodeHtmlEntities(rawExcerpt).replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) {
    return /[。！？.!?…」”]$/.test(cleaned) ? cleaned : `${cleaned}…`;
  }
  return truncateCleanly(cleaned, maxLen);
}
