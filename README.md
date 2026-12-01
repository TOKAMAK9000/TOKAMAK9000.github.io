# TOKAMAK // PRESS — 托卡马克手记

**Live Site:** [https://tokamak9000.github.io/](https://tokamak9000.github.io/)

100% bespoke Japanese ACG editorial technical blog built from scratch for **tokamak9000** — uniting studio cel-shaded editorial art direction (*MAGI-PRESS × Shōnen Technical Doujinshi*), a custom zero-bundler **2026 W3C `html-in-canvas` WebGL2 engine**, and museum-grade long-form reading ergonomics.

## Archived Monographs (8 Issues · 127k+ Chars · 48 Tables · 2 Mermaid Flowcharts)

| Issue | Date | Title |
|---|---|---|
| `VOL.08` | 2026-12-01 | PAC：程序化的 Agent 编排 |
| `VOL.07` | 2026-11-19 | 富有扩展性的 agent harness 设计指南 |
| `VOL.06` | 2026-10-15 | 四个 Agent Harness 深度对比：pi、DeepSeek Harness、Grok Build、Codex *(48.1k chars · 59 sections)* |
| `VOL.05` | 2026-09-24 | Grok bot 是怎样工作的 |
| `VOL.04` | 2026-08-25 | Grok Build 是如何工作的（四）：工具表的决定和 sub agents 调度 *(18 tables · 2 Mermaid diagrams)* |
| `VOL.03` | 2026-08-05 | Grok Build 是如何工作的（三）：compact 与会话减负 |
| `VOL.02` | 2026-08-05 | Grok Build 是如何工作的（二）：模型调用 |
| `VOL.01` | 2026-08-05 | Grok Build 是如何工作的（一）：三层循环 |

Migrated with 100% character-for-character fidelity and locally archived same-origin diagrams from [cnblogs.com/tokamak9000](https://www.cnblogs.com/tokamak9000).

## 2026 W3C `html-in-canvas` Architecture

Static semantic HTML is authored normally inside `[data-hic-stage]` containers (zero blank-canvas risk, full SEO & accessibility) and progressively upgraded at runtime:

- **Tier 1 — Native W3C `html-in-canvas` (Chrome & Edge 157+, zero flags):** Mounts `<canvas content="drawable">` with `[drawable]` subtrees, uploads live DOM snapshots via `gl.texElementSubImage2D` (pre-allocated with `getElementImageDefaultSize`), drives `onpaint` / `requestPaint()`, and synchronizes 1:1 clickable links, selection, and accessibility via `updateElementGeometry`.
- **Tier 2 — Seamless Fallback (Safari / Firefox / `?hic=fallback`):** Keeps live semantic DOM visible in-place layered with synchronized WebGL2 plasma particles, CSS 3D spring tilt, SVG ink filters, and WebGL2 ink-slash transitions.
- **6 Interactive Set-Pieces & 3-Mode FX Deck (`CINEMA` / `OVERDRIVE` / `PAPER`):**
  1. Hero Atelier stage with toroidal plasma particles colliding with live DOM bounds.
  2. Unified-canvas 3D spring manga archive cards with radial speedlines and Ben-Day halftone sheen.
  3. 48×32 cylindrical manga page-curl SPA transition with toroidal ex-libris seal.
  4. Kinetic anime chapter masthead reveal.
  5. `MAKI-9000` Visual Novel commentary stage with raymarched Tokamak reactor and clickable section minimap.
  6. Opt-in `OVERDRIVE` full-page shader lens using viewport-sliced `texElementSubImage2D` (`WebGLCopyElementImageConfig`) to render 48k-char articles cleanly within `MAX_TEXTURE_SIZE`, with a pointer-centered Toroidal Clarity Loupe (`Esc` or `O` restores crisp native DOM instantly).

## Sacred Reading UX

- Daylight Archival Washi (`PAPER-REACTOR`) default + Night Reactor (`MAGI-NIGHT`) toggle (`T`).
- Sticky-header scroll frames with `[COPY TSV]` and `[⤢ EXPAND]` full-viewport inspection for all 48 tables.
- Build-time `Shiki` syntax highlighting (`TOKAMAK-SUMI`), pure-SVG build-time Mermaid diagrams, pan-and-zoom lightbox for ultra-high-resolution blueprints, 59-section sticky TOC scroll-spy, and `⌘K` / `/` instant search across all 202 headings.

## Local Development & Verification

Requires **Node.js >= 20** (`npm ci` installs only `markdown-it`, `shiki`, and `playwright-core`).

```bash
npm ci                 # Install deterministic dependencies
npm run build          # Compile static site into dist/
npm run verify:content # Verify 100% content fidelity, tables, headings & anti-slop CSS
npm run serve          # Preview locally at http://127.0.0.1:4173/
```

Subpath preview is also supported:

```bash
node src/ssg/serve.mjs --port 4173 --base /tokamak-preview/
```

## Deployment

Automated via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) using GitHub Actions (`actions/deploy-pages`) on every push to `main`.
