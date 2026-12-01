# `tokamak9000` Personal Static Blog — Art Direction, UX & `html-in-canvas` Architecture Specification

> **Codename**: `TOKAMAK // PRESS` (托卡马克手记 · 技術特装版)  
> **Subject**: 8 Deep Technical Monographs on AI Agent Harnesses, PAC, Grok Build, Grok Bot, Codex, DeepSeek Harness, and `pi`  
> **Mandate**: 100% bespoke from-scratch Japanese ACG Editorial aesthetic × Extreme W3C `html-in-canvas` WebGL2 Set-Pieces × Museum-Grade Long-Form Reading Clarity  
> **Status**: Build-Ready Design & Engineering Blueprint (Phase 1)

---

## 1. Visual Identity & Anti-AI-Slop Manifesto

### 1.1 The Core Aesthetic Thesis: *MAGI-PRESS × SHŌNEN TECHNICAL DOUJINSHI*
Most developer blogs that claim an "anime theme" collapse into a single cliché: dark Tailwind slate (`#0f172a`), blurry translucent glass cards over a busy wallpaper, neon purple-to-cyan gradients, and floating emoji badges. That visual vocabulary is generic AI slop—visually fatiguing, derivative, and hostile to 48,000-character technical prose.

`tokamak9000` instead fuses two authentic, high-craft Japanese graphic traditions:
1. **Peak Modern ACG Graphic & Editorial Direction**:
   - ***Neon Genesis Evangelion* / Studio Khara NERV Print & MAGI Telemetry**: Heavy Mincho serif display typography (*Matisse Pro* cadence), stark red/amber technical warning stamps, registration crosshairs, condensed tabular serial codes (`FILE_08`, `L1/L2/L3`, `PHASE-IV`).
   - ***Monogatari* Series & *Studio Trigger* Title-Card Kineticism**: Dramatic typographic scale contrast, bold diagonal slashes, full-bleed color-block flashes, sudden ink-cut transitions, negative-space tension.
   - ***Arknights* Rhodes Island Dossiers & *Persona* Editorial Zines**: Hard-edged chamfered geometric panels, crisp sumi-ink borders, Ben-Day manga screentone halftones, diagonal band metadata, and tactile graphic clarity.
2. **`tokamak9000` Magnetic-Confinement Fusion Identity**:
   - The blog is framed as an archival Japanese engineering periodical / technical doujinshi printed inside a magnetic-confinement research atelier: toroidal field-line diagrams, plasma-amber telemetry needles, magnetic-flux shaders, and numbered issue dossiers.

### 1.2 Explicit Anti-AI-Slop Guardrails (Hard Prohibitions)
Engineers implementing the theme MUST reject any PR or CSS rule that introduces the following banned patterns:

| Banned AI-Slop Pattern | Mandatory `TOKAMAK // PRESS` Replacement |
| :--- | :--- |
| Dark slate `#0f172a` / `#1e293b` default backgrounds | **Warm Archival Washi Paper (`#F5F1E8`)** default daylight theme; **Carbon Graphite Sumi (`#11100E`)** optional night reactor theme. |
| Purple (`#a855f7`) / Neon Cyan (`#06b6d4`) gradients | **NERV Vermilion (`#D92B2B`)**, **Tokamak Plasma Amber (`#E87A00`)**, **Sumi Ink (`#141311`)**, and restrained **Blueprint Indigo (`#1E3A5F`)**. |
| Generic `rounded-2xl` / `border-radius: 16px` SaaS cards | **Hard-edged `0px–2px` manga panels**, `clip-path` 14px chamfered corners, `2px solid` ink borders, and solid hard-offset shadows (`4px 4px 0 var(--ink)`). |
| Translucent glassmorphism (`backdrop-filter: blur(16px)`) over busy wallpaper | **Opaque archival card stock (`#FBF9F3`)** and clean drafting-grid negative space; imagery is compositionally anchored, never muddying text. |
| Soft blurry colored glow blobs (`box-shadow: 0 0 40px cyan`) | **Crisp Ben-Day halftone screentones**, vector speedlines, registration crop marks (`⌜ ⌝`), and physical WebGL2 ink/refraction shaders. |
| Emoji pill badges (`🚀 AI`, `🔥 Architecture`, `✨ Deep Dive`) | **Monospace editorial serial stamps**: `[VOL.08]`, `HARNESS // L1-L3`, `18 TABLES`, `48.1K CHARS`, rendered in crisp bordered typographic blocks. |
| Generic centered hero with two gradient pill buttons | **Asymmetric Japanese Magazine Cover Grid**: vertical `writing-mode: vertical-rl` spine rail, monumental Mincho title lockup, live `html-in-canvas` hero atelier stage, and direct jump into the 8-issue archive. |
| Unreadable text inside animated WebGL effects | **Strict Separation of Spectacle & Study**: Hero, index cards, transitions, chapter masthead, and VN HUD run extreme `html-in-canvas` WebGL2 shaders; **article prose, tables, and code stay razor-sharp native DOM by default**, with an opt-in **Full-Page Overdrive Shader Lens** toggle for readers who want to bend the live article on demand. |

### 1.3 Spatial Rhythm & Manga-Sheet Composition
- **Editorial Grid**: 12-column asymmetric Swiss/Japanese print grid (`max-width: 1440px` shell on index; sacred `68ch / 760px` prose column on article pages with dedicated `260px` sticky TOC rail and `1120px` breakout lane for wide 18-table matrices and diagrams).
- **Registration & Print Micro-Details**:
  - Subtle `1px` architectural drafting-grid ticks on outer margins (opacity `0.06`—never behind dense body paragraphs).
  - Authentic Japanese vertical margin spines (`writing-mode: vertical-rl`) on desktop edges carrying live issue metadata (`托卡马克九〇〇〇・技術紀要` / `第〇三號・四框架深度對比`).
  - Diagonal `45°` hazard-hatch dividers (`repeating-linear-gradient`) separating major homepage sections (capped at `6px` height—industrial accent, never bulky).

---

## 2. Design Tokens, Color System & Typography

### 2.1 Color System (Dual Editorial Themes)
All visual tokens are exposed as semantic CSS custom properties on `:root` (`data-theme="paper"`, default) and `:root[data-theme="reactor"]` (Night/MAGI mode), mirrored into WebGL2 shader uniforms (`uBgColor`, `uInkColor`, `uVermilion`, `uAmber`) so `html-in-canvas` passes match the DOM pixel-for-pixel.

#### Theme A (Default): `PAPER-REACTOR` (Daylight Archival Washi · 白紙朱印)
| Token | Hex / Value | WCAG Contrast vs `--bg-paper` | Semantic Usage |
| :--- | :--- | :--- | :--- |
| `--bg-paper` | `#F5F1E8` | — | Primary page canvas (warm archival manga stock) |
| `--bg-surface` | `#FBF9F3` | — | Article sheet, index card stock, table surface |
| `--bg-recessed` | `#ECE6D8` | — | Inline code bg, table alternate stripes, metadata trays |
| `--bg-code` | `#181715` | — | Fenced code blocks (warm carbon ink, never blue slate) |
| `--ink-primary` | `#141311` | **16.2:1 (AAA)** | Headings, borders, hard-offset shadows, display locks |
| `--ink-body` | `#1F1D1A` | **14.7:1 (AAA)** | Long-form body prose (48k-char reading comfort) |
| `--ink-muted` | `#5E584E` | **6.1:1 (AA+)** | Captions, dates, secondary TOC items, margin rails |
| `--ink-faint` | `#8F877B` | — | Watermark serials, drafting ticks, disabled controls |
| `--rule-subtle` | `#D7CFC0` | — | Hairline rules, table cell dividers, editorial grids |
| `--rule-strong` | `#141311` | — | `2px` manga panel borders, active headers |
| `--accent-vermilion` | `#D92B2B` | **4.9:1 (AA)** | Primary editorial red: issue stamps, active states, slashes |
| `--accent-vermilion-deep` | `#A81E1E` | **7.1:1 (AAA)** | Hover states, inline text links on paper |
| `--accent-amber` | `#E07800` | — | Tokamak plasma sparks, MAGI telemetry, callout stripes |
| `--accent-indigo` | `#1E3A5F` | **10.1:1 (AAA)** | Technical blueprint accents, visited links, diagram refs |
| `--screentone-dot` | `rgba(20, 19, 17, 0.14)` | — | Ben-Day halftone fills & manga shading overlays |
| `--shadow-hard` | `4px 4px 0 #141311` | — | Signature graphic ink drop shadow |

#### Theme B (Toggle): `MAGI-NIGHT` (Night Reactor Terminal · 炉心夜戦)
| Token | Hex / Value | WCAG Contrast vs `--bg-paper` | Semantic Usage |
| :--- | :--- | :--- | :--- |
| `--bg-paper` | `#11100E` | — | Primary carbon-graphite canvas (warm black, zero slate blue) |
| `--bg-surface` | `#191714` | — | Article sheet, manga panel background |
| `--bg-recessed` | `#221F1B` | — | Table stripes, metadata wells, code headers |
| `--bg-code` | `#0C0B0A` | — | Deep obsidian fenced code blocks |
| `--ink-primary` | `#F2ECE0` | **15.8:1 (AAA)** | Display headings, active borders |
| `--ink-body` | `#DDD5C7` | **13.2:1 (AAA)** | Long-form prose (zero pure-white halation glare) |
| `--ink-muted` | `#9C9384` | **5.9:1 (AA+)** | Captions, timestamps, inactive TOC |
| `--rule-subtle` | `#2F2B25` | — | Grid hairlines, table cell rules |
| `--rule-strong` | `#E5DDD0` | — | `2px` light-ink manga panel frames |
| `--accent-vermilion` | `#F04438` | **5.3:1 (AA)** | Signal vermilion accents, active stamps |
| `--accent-amber` | `#FFA01A` | **9.6:1 (AAA)** | MAGI amber telemetry, highlights, tokamak core |
| `--accent-indigo` | `#74A8D8` | **7.5:1 (AAA)** | Blueprint diagram highlights, technical links |
| `--screentone-dot` | `rgba(242, 236, 224, 0.10)` | — | Inverted Ben-Day halftone pattern |
| `--shadow-hard` | `4px 4px 0 #000000` | — | Hard comic relief shadow |

### 2.2 Typography System (CJK + Latin Technical Editorial Stack)
Loaded via Google Fonts (`display=swap`, preconnected) with curated macOS/Windows/Linux system fallbacks so rendering stays crisp even before webfonts settle:

```css
:root {
  /* Monumental EVA/Monogatari-inspired editorial serif for Chinese/JP display headlines */
  --font-display-cjk: "Noto Serif SC", "Noto Serif JP", "Songti SC", "Hiragino Mincho ProN", serif;
  /* Condensed industrial Latin display for issue numbers, tags, telemetry (VOL.08, L1/L2/L3) */
  --font-display-latin: "Barlow Condensed", "DIN Condensed", "Arial Narrow", sans-serif;
  /* Museum-grade bilingual prose: crisp Latin technical terms + balanced CJK glyphs */
  --font-body: "IBM Plex Sans", "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  /* Precision monospace for code, Starlark/Python/TS snippets, tables & coordinates */
  --font-mono: "JetBrains Mono", "SFMono-Regular", "Cascadia Code", ui-monospace, monospace;
}
```

#### Modular Type Scale & Editorial Rules
- **Hero Masthead (`h1.hero-title`)**: `clamp(2.6rem, 5.4vw, 5.2rem)`, `--font-display-cjk` weight `900`, `line-height: 1.08`, `letter-spacing: -0.02em`.
- **Article Title (`h1.article-title`)**: `clamp(2.0rem, 3.6vw, 3.25rem)`, `--font-display-cjk` weight `900`, `line-height: 1.22`, balanced wrap (`text-wrap: balance`).
- **Article Section (`h2`)**: `1.65rem`, `--font-display-cjk` weight `700`, prefixed with vermilion serial counter (`§01`, `§02` via CSS counters) and `2px solid var(--rule-strong)` bottom rule.
- **Article Subsection (`h3`)**: `1.25rem`, `--font-body` weight `700`, left `4px solid var(--accent-vermilion)` notch bar.
- **Sacred Body Prose (`p`, `li`)**: `17px` desktop (`16px` mobile), `--font-body` weight `400`, **`line-height: 1.88`** (specifically tuned for dense Chinese + English technical writing so CJK characters breathe!), `letter-spacing: 0.015em`, paragraph gap `1.35em`.
- **Inline Technical Code (`p code`, `td code`)**: `0.875em`, `--font-mono`, `background: var(--bg-recessed)`, `border: 1px solid var(--rule-subtle)`, `padding: 0.12em 0.38em`, `border-radius: 2px`, `color: var(--accent-vermilion-deep)` (or `--accent-amber` in Reactor Night).
- **Vertical Spine Marginalia (`.vertical-rail`)**: `writing-mode: vertical-rl; text-orientation: mixed;`, `11px`, `--font-mono` + `--font-display-cjk`, `letter-spacing: 0.22em`, `color: var(--ink-muted)`.
- **Tabular Numerals**: Apply `font-variant-numeric: tabular-nums` globally to dates, reading counts, table metrics, scroll percentages, and reactor HUD readouts.

---

## 3. Bespoke Anime Illustration Briefs (Cohesive Visual Canon)

All 4 original artworks share **one strict character sheet and graphic illustration canon** so the blog reads like a unified, studio-art-directed Japanese technical artbook—never a collage of mismatched stock anime pictures.

### 3.1 Master Character & Style Canon: `MAKI-9000` (牧・トカマク解析員)
- **Character Design**: Sharp, composed young Japanese female systems-archivist & fusion-harness researcher in her early twenties.
  - **Hair**: Ink-black asymmetrical chin-length bob with crisp geometric bangs and a single minimalist amber-gold torus-ring hairpin on the left temple.
  - **Eyes**: Alert, intelligent vermilion-amber iris accents with thin sharp ink lashes; wears thin rectangular dark-titanium wireframe glasses in analytical poses.
  - **Wardrobe**: Tailored oversized archival-ivory technical lab coat (`#FBF9F3`) with charcoal collar lapels (`#141311`), exposed vermilion seam tape (`#D92B2B`) along the cuffs, high-neck charcoal technical turtleneck underneath, and clean industrial utility straps—ZERO fan-service, ZERO generic fantasy armor.
- **Unified Style Directive (Mandatory across all 4 prompts)**:
  - *Peak contemporary Japanese anime key-visual editorial illustration inspired by Studio Khara, Yoneyama Mai, Arknights Rhodes Island promotional art, and Monogatari artbooks.*
  - *Crisp variable-weight sumi-ink dip-pen linework, flat graphic cel-shading with sharp shadow shapes, subtle manga Ben-Day halftone screentone textures, Risograph print registration charm.*
  - *Strict 4-ink editorial palette: warm archival washi ivory (`#F5F1E8`), deep sumi charcoal (`#141311`), NERV vermilion crimson (`#D92B2B`), and tokamak plasma amber (`#E87A00`).*
  - *Strict Negative Guardrails: NO photorealism, NO glossy 3D/CG rendering, NO purple/cyan neon lighting, NO blurry bokeh photo backgrounds, NO unreadable garbled AI text or gibberish letters.*

### 3.2 Artwork Brief 1 — Hero Atelier Key Visual (`art-hero-atelier.png`)
- **UI Placement**: Homepage Hero `html-in-canvas` WebGL2 Interactive Stage (right 55% editorial bleed, layered behind live DOM issue headlines and reactive plasma-spark particles).
- **Aspect Ratio**: `16:9` (target resolution ≥ `1600×900`, crisp high-DPI).
- **Composition & Compositing**: Leave the left 32% cleanly open in warm flat archival paper `#F5F1E8` for overlapping monumental display typography; place `MAKI-9000` on the right two-thirds with generous negative space. Background MUST be flat warm archival ivory `#F5F1E8` (compatible with subtle paper grain + `mix-blend-mode: multiply` in Daylight mode and WebGL2 luma-keyed rim-lighting in Night Reactor mode).
- **Generation Prompt**:
  > Modern Japanese anime editorial key-visual illustration in the crisp graphic cel-shaded style of Studio Khara, Arknights promotional art, and Yoneyama Mai. On the right two-thirds of a clean warm archival ivory paper canvas (#F5F1E8), a sharp, composed young Japanese female systems engineer with an ink-black asymmetrical chin-length bob, a small amber torus hairpin, and thin rectangular dark glasses sits sideways on a minimalist drafting stool beside a sleek industrial terminal desk. She wears an oversized tailored ivory technical lab coat with charcoal lapels, a dark turtleneck, and crisp vermilion red seam tape (#D92B2B) on the sleeves. Floating behind and around her like clean hand-inked architectural blueprints are luminous plasma-amber (#E87A00) and vermilion geometric diagrams: a wireframe magnetic tokamak torus ring, three concentric nested circular execution loops, and clean diagonal manga speedlines with subtle Ben-Day halftone screentone shading. The left one-third of the composition is clean uncluttered archival ivory paper negative space for magazine typography. Variable-weight sumi-ink linework (#141311), flat bold graphic cel shadows, ultra-clean vector-like Japanese artbook finish. Strictly no text, no letters, no watermark, no purple or cyan neon, no 3D render gloss, no photorealism.

### 3.3 Artwork Brief 2 — Visual Novel Stage & HUD Character Bust (`art-maki-vn-bust.png`)
- **UI Placement**: Live `html-in-canvas` Visual Novel Character Stage (floating bottom-right collapsible commentary companion + homepage author dossier portrait + circular avatar crop).
- **Aspect Ratio**: `3:4` vertical bust portrait (target ≥ `900×1200`).
- **Composition & Compositing**: Clean head-and-shoulders-to-mid-torso portrait centered horizontally with full head clearance at top, drawn on a **100% solid uniform pure `#F5F1E8` background** (zero background gradients or props touching edges) so our build pipeline / WebGL2 chroma-luma shader can cleanly separate her silhouette for floating Visual Novel dialogue transitions and `html-in-canvas` chromatic ink-edge hover refraction.
- **Generation Prompt**:
  > Clean Japanese anime character bust portrait in the exact crisp cel-shaded graphic illustration style of Arknights character sprites and Studio Khara artbooks. A composed, sharp-eyed young Japanese female technical archivist with an ink-black asymmetrical bob haircut, a small amber torus hairpin, and thin rectangular dark glasses gently adjusts her glasses with one gloved hand while holding a slim dark clipboard. She wears an ivory technical lab coat with crisp charcoal lapels and vermilion red (#D92B2B) cuff trim over a black turtleneck, with a tiny glowing amber magnetic ring motif pinned to her lapel. Confident, calm, slightly wry editorial expression. Crisp black sumi-ink lineart (#141311), sharp flat two-tone cel shading, subtle Ben-Day manga halftone shading inside shadows, limited palette of ivory, sumi black, vermilion red, and warm amber. Isolated cleanly on a completely flat, solid uniform warm archival off-white (#F5F1E8) background with zero background objects, zero gradients, zero shadows on the background, and full margin around her head and shoulders. No text, no watermark, no 3D rendering, no purple or cyan lighting.

### 3.4 Artwork Brief 3 — *Grok Build* 4-Part Series Editorial Spread (`art-series-grok-build.png`)
- **UI Placement**: Homepage Featured Series Banner & Top Strip of the 4-part *Grok Build* Chronicle navigator (`posts 5–8`).
- **Aspect Ratio**: `21:9` panoramic wide manga spread (target ≥ `1680×720`).
- **Composition & Compositing**: Dynamic four-panel diagonally sliced Japanese manga cover banner (`clip-path`-friendly horizontal energy), dark-ink structural framing with bold vermilion and amber focal planes on warm paper.
- **Generation Prompt**:
  > Panoramic 21:9 Japanese manga-editorial horizontal banner illustration in the bold graphic cel-shaded style of Persona 5 UI art, Studio Trigger title cards, and Arknights tactical dossiers. Divided by crisp black diagonal manga panel gutters into four sequential technical-action scenes reading left to right: (1) three concentric nested mechanical-plasma rings rotating in sync, (2) high-speed vermilion and amber data ribbons streaming into a geometric prism core, (3) hydraulic drafting plates compressing stacked paper manuscript sheets into a dense amber crystal, and (4) a dynamic silhouetted profile of a dark-haired female engineer in an ivory lab coat dispatching branching geometric wireframe nodes like tactical drones. Palette strictly restricted to warm archival paper (#F5F1E8), deep sumi ink black (#141311), vermilion crimson (#D92B2B), and plasma amber (#E87A00). Bold sumi-ink linework, Ben-Day halftone screentone gradients, dynamic speedlines, museum-grade Japanese graphic print design. Strictly no text, no numbers, no letters, no purple/cyan neon, no 3D gloss.

### 3.5 Artwork Brief 4 — Tokamak Magnetic Torus Colophon & Stamp Emblem (`art-emblem-torus.png`)
- **UI Placement**: WebGL2 Manga Page-Curl backplate seal, Article Footer Colophon, About/Author Dossier watermark, and OpenGraph social share card centerpiece.
- **Aspect Ratio**: `1:1` square graphic emblem (target ≥ `1024×1024`).
- **Composition & Compositing**: Centered circular/toroidal graphic seal on solid flat `#F5F1E8` archival background; clean radial symmetry designed to rotate slowly in WebGL2 or print like a Japanese hanko/ex-libris stamp.
- **Generation Prompt**:
  > Iconic Japanese editorial graphic crest and anime mecha-blueprint emblem centered on a completely flat solid warm archival ivory paper background (#F5F1E8). A stylized isometric magnetic-confinement tokamak torus rendered in crisp sumi-ink technical linework (#141311), wrapped by sweeping vermilion red (#D92B2B) calligraphic ink orbits and glowing warm plasma-amber (#E87A00) helical field lines with small crisp geometric orbital nodes and subtle radial manga speedlines inside a precision technical compass ring with tiny registration crosshairs. Styled like a luxury Studio Khara NERV / Japanese doujinshi ex-libris collector seal. Ultra-clean graphic print vector-like line art, flat ink fills, Ben-Day halftone accents. Strictly no text, no letters, no numbers, no purple or cyan colors, no 3D shading.

---

## 4. Editorial Content Architecture (All 8 Technical Monographs)

Rather than dumping 8 uniform blog cards into a flat list, the homepage treats `tokamak9000`'s body of work as a **numbered Japanese technical periodical archive** (`ISSUE #01` through `ISSUE #08`, ordered newest-first as `VOL.08 → VOL.01`), highlighting both the **48.1k-char Magnum Opus** and the **4-Part Grok Build Chronicle**.

### 4.1 Issue Catalog & Visual Metadata Map

| Issue Code | Publish Date | Title | Volume & Density | Series / Track | Visual Card Treatment |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`VOL.08`** | `2026-12-01` | **PAC：程序化的 Agent 编排** | ~9.6k chars · Starlark / 4 primitives | Standalone · Latest | **Lead Feature Panel** (`2-col span`, vermilion `LATEST ISSUE` diagonal ribbon, live Starlark orbital motif) |
| **`VOL.07`** | `2026-11-19` | **富有扩展性的 agent harness 设计指南** | ~18.8k chars · Event log / Inbox / Lease | Harness Architecture | Standard Asymmetric Manga Panel (amber architectural blueprint accent) |
| **`VOL.06`** | `2026-10-15` | **四个 Agent Harness 深度对比：pi、DeepSeek Harness、Grok Build、Codex** | **~48.1k chars** · 4-way source audit | **Magnum Opus** | **Double-Width Special Monograph Spread** (`SPECIAL EDITION // 48K`, indigo+vermilion 4-quadrant emblem, estimated reading time badge `~45 MIN`) |
| **`VOL.05`** | `2026-09-24` | **Grok bot 是怎样工作的** | ~15.1k chars · Electron/Host · KV-cache | Reverse Engineering | Standard Asymmetric Manga Panel (charcoal schematic corner crop) |
| **`VOL.04`** | `2026-08-25` | **Grok Build 是如何工作的（四）：工具表的决定和 sub agents 调度** | ~15.2k chars · **18 tables**, 1 diagram | *Grok Build* Part IV | Grouped in **Grok Build Chronicle Quad-Panel** (`ACT IV / 04`, `18 TABLES` spec stamp) |
| **`VOL.03`** | `2026-08-05` | **Grok Build 是如何工作的（三）：compact 与会话减负** | ~4.7k chars · **8 tables**, 1 diagram | *Grok Build* Part III | Grouped in **Grok Build Chronicle Quad-Panel** (`ACT III / 03`, `8 TABLES`) |
| **`VOL.02`** | `2026-08-05` | **Grok Build 是如何工作的（二）：模型调用** | ~7.4k chars · **8 tables** | *Grok Build* Part II | Grouped in **Grok Build Chronicle Quad-Panel** (`ACT II / 02`, `8 TABLES`) |
| **`VOL.01`** | `2026-08-05` | **Grok Build 是如何工作的（一）：三层循环** | ~8.0k chars · **5 tables**, **4 diagrams** | *Grok Build* Part I | Grouped in **Grok Build Chronicle Quad-Panel** (`ACT I / 01`, `4 DIAGRAMS`) |

### 4.2 Homepage Section Cadence
1. **Top Editorial Bar (`56px` sticky, subtle bottom `2px solid var(--rule-strong)`)**:
   - Left: `TOKAMAK // 9000` monogram lockup + vertical slash + `托卡马克手记`
   - Center: Quick jump anchors (`ARCHIVE / 08`, `GROK BUILD CHRONICLE / 04`, `ABOUT / COLOPHON`)
   - Right: **FX Control Deck Pill** (`[OVERDRIVE | CINEMA | PAPER]`), **Theme Toggle** (`PAPER ☀ / REACTOR ☾`), and **`⌘K` Search / Command Palette** trigger.
2. **Hero Atelier Stage (`min-height: 78vh`, `html-in-canvas` WebGL2 Showcase #1)**:
   - Left Rail: Vertical Japanese spine (`托卡马克九〇〇〇・技術紀要・二〇二六`).
   - Left/Center Typography: Monumental `Noto Serif SC` title (`Agent Harness 解析手记`), crisp subtitle, live stats ticker (`08 MONOGRAPHS · 127K CHARS · 48 TABLES · 2 MERMAID · 6 DIAGRAMS`), primary CTA (`START LATEST // VOL.08`) + secondary CTA (`48K SPECIAL // VOL.06`).
   - Right Bleed: `art-hero-atelier.png` integrated directly into the progressive `[data-hic-stage]` → `<canvas content="drawable">` WebGL2 stage (`texElementSubImage2D`) with mouse-reactive Tokamak plasma sparks, Ben-Day halftone lighting, and chromatic ink-edge hover on the overlaid live `[drawable]` DOM headlines!
3. **Interactive Filter & Telemetry Strip**:
   - Clean bordered filter tabs (NO emoji pills!): `[ALL · 08]` `[HARNESS CORE · 03]` `[GROK BUILD SERIES · 04]` `[GROK BOT · 01]`, plus sort toggle (`NEWEST FIRST` / `CHRONOLOGICAL`).
4. **Main Manga-Panel Archive Grid (`html-in-canvas` Showcase #2)**:
   - Asymmetric manga sheet layout showcasing `VOL.08`, `VOL.07`, `VOL.06` (Double-Width 48K Magnum Opus), and `VOL.05`, each mounted inside interactive 3D spring-physics manga panel cards with WebGL2 cel-shading, halftone dithering, speedlines, and DOM-bound plasma collisions.
5. **Dedicated *Grok Build* 4-Part Chronicle Section**:
   - Crowned by `art-series-grok-build.png` (21:9 panoramic spread) + reading-order timeline (`ACT I: 三层循环 → ACT II: 模型调用 → ACT III: compact 与会话减负 → ACT IV: 工具表与 sub agents`), presenting Parts I–IV in chronological reading order (`I → II → III → IV`) so readers can study the series straight through.
6. **Author Dossier & Colophon Footer**:
   - Editorial bio of `tokamak9000`, `art-emblem-torus.png` seal, link back to original `cnblogs.com/tokamak9000` archive, `html-in-canvas` runtime status badge (shows live `W3C NATIVE` vs `SHIM-WEBGL2` engine telemetry!), and keyboard shortcut legend.

---

## 5. Sacred Long-Form Reading UX Specification

> **Golden Law**: *"别为了牛逼效果放弃了可读性。它到头来还是文章。"*  
> Every interactive spectacle stops cleanly at the article body boundary unless the reader explicitly engages **Full-Page Overdrive Shader Lens**. In default (`CINEMA`) and `PAPER` modes, the article body is **100% crisp native HTML DOM**, hardware subpixel-antialiased, freely text-selectable, `Ctrl+F` searchable, print-friendly, and zero-motion while reading.

### 5.1 Reading Column Geometry & Measure
- **Desktop 3-Zone Article Layout (`≥ 1200px`)**:
  - **Left Rail (`56px`)**: Vertical issue spine (`writing-mode: vertical-rl`) + Tokamak vertical plasma progress bar (`0%–100%`).
  - **Center Sacred Reading Sheet (`max-width: 760px` prose measure; ~38–42 CJK characters / 72–78 Latin characters per line)**: Solid opaque `--bg-surface` (`#FBF9F3` / `#191714`) with `1px solid var(--rule-subtle)` hairline frame and generous `48px` horizontal padding.
  - **Right Sticky Outline Rail (`260px`)**: Collapsible live TOC + current section progress + FX Deck quick-toggle + Reading Typography Controls (`A- / A+` font size `15px–20px`, `Wide Table Mode`, `Paper/Reactor` toggle).
- **Wide-Breakout Lane (`.article-breakout`)**:
  - Wide tables (6+ columns) and architectural diagrams automatically expand beyond `760px` up to `min(1080px, 100%)` (or expand to full viewport width via a 1-click **`[⤢ EXPAND TABLE]`** button) so dense comparison matrices in `VOL.06` (4-way Harness comparison) and `VOL.04` (18 tables) never crush columns into illegible vertical strips.

### 5.2 Museum-Grade Table System (Built Specifically for the 18-Table & 48K Posts)
Because *Grok Build (四)* has **18 tables**, *(三)* has **8**, *(二)* has **8**, and *(一)* has **5** (39+ tables total!), tables are first-class engineering artifacts:
1. **Scroll Container + Edge-Shadow Indicators**: Every `<table>` is automatically wrapped in `<figure class="tech-table-frame">` with horizontal scroll (`overflow-x: auto`) and crisp vermilion scroll-cue gradients on left/right edges when overflow exists.
2. **Sticky Header & Optional Sticky First Column**: `thead th` is `position: sticky; top: 0; z-index: 2` with solid `--ink-primary` background and `--bg-surface` text (high-contrast inverted print header!). For wide comparison tables (≥ 4 columns), `td:first-child` / `th:first-child` supports sticky left pinning on horizontal scroll.
3. **Table Toolbar**: Above each table sits a compact `28px` technical header strip displaying: `TABLE 04 / 18` serial index, column/row dimensions (`5 × 12`), **`[COPY TSV]`** button, and **`[⤢ EXPAND]`** fullscreen modal/wide-view toggle.
4. **Typography & Scanning**: `font-size: 14.5px`, `line-height: 1.6`, `tabular-nums`, crisp `1px solid var(--rule-subtle)` cell borders, subtle zebra tint (`--bg-recessed` at 55% opacity), and gentle hover row highlight (`rgba(217, 43, 43, 0.06)`).

### 5.3 Code Blocks, Blockquotes & Architecture Diagrams
- **Syntax-Highlighted Code Blocks (Build-Time Highlighted)**:
  - Pre-highlighted at static build time (e.g., Shiki / Prism with a bespoke **`TOKAMAK-SUMI`** warm carbon theme: warm bone foreground `#ECE6D8`, vermilion keywords `#FF6B57`, plasma-amber strings/constants `#F4A938`, blueprint-blue types/functions `#7FB3E3`, muted stone comments `#8A8275` — zero neon purple/cyan!).
  - Top bar (`32px`) with chamfered language badge (`STARLARK`, `TYPESCRIPT`, `PYTHON`, `JSON`, `BASH`), optional filename, line-count tag, word-wrap toggle (`WRAP`), and 1-click **`COPY`** button (flashes `COPIED ✓` with crisp ink stamp feedback).
  - Subtle line numbers (non-selectable via `user-select: none` so copying code stays clean).
- **Embedded Diagrams, Ultra-Tall Blueprints & Mermaid Rendering**:
  - **Mermaid Diagrams (2 flowcharts in `VOL.04` / `grok-build-04`)**: Render fenced ` ```mermaid ` blocks into crisp inline SVG (pre-rendered at build time or client Mermaid themed strictly to `--bg-surface`, `--ink-primary`, `--accent-vermilion`, `--accent-amber` — never default pastel Mermaid purple!), wrapped inside the same interactive zoomable archival print frame.
  - **Ultra-Tall High-Res Local Diagrams (6 assets in `assets/images/`)**: Note that `post-22259281-img-1.png` (`4070×9725`), `post-22259180-img-4.png` (`7605×9225`), and `post-22259180-img-3.jpg` (`1440×5565`) are extreme-resolution tall blueprints. Render them inside archival print frames (`2px solid var(--rule-strong)`, `background: #FFFFFF` for transparent PNG contrast in both themes) capped inline at `max-height: 76vh` with `object-fit: contain` + a prominent vermilion overlay chip `[⤢ PAN & ZOOM · 7605×9225]` and `FIG.01 // <alt>` caption.
  - Clicking any diagram or Mermaid SVG opens an instant **High-Resolution Pan & Zoom Lightbox** (`Fit ↔ 100% ↔ 200% ↔ 300%`, wheel/pinch zoom, drag-to-pan, keyboard `+/-`/`0`/`Esc`).
- **Blockquotes & Ordered Lists**:
  - Blockquotes (`11` total): Styled like Japanese editorial margin notes (`4px solid var(--accent-vermilion)` left bar, `--bg-recessed` wash, corner quotation stamp, zero alert emojis).
  - Ordered Lists: Preserve explicit HTML `start` attributes (e.g., `<ol start="4">`, `<ol start="6">`) accurately through Markdown rendering and CSS counters!

### 5.4 Navigation, Series Continuity, Search & Keyboard Ergonomics
- **Live Collapsible TOC (`IntersectionObserver` Scroll-Spy)**:
  - Lists all `H2` / `H3` sections with nested indentation, highlights the active section with a vermilion indicator bar, auto-scrolls the TOC rail itself inside the 48k-char post, and displays per-section + total reading progress (`42% · ~19 MIN LEFT`).
  - On `< 1200px` screens, collapses cleanly into a floating bottom-left **`[§ OUTLINE]`** drawer trigger that opens a fast slide-over sheet.
- **4-Part *Grok Build* Series Navigator**:
  - Automatically rendered at the top (compact collapsible dossier card) and bottom (full prev/next issue card) of `VOL.01–VOL.04`, clearly showing all 4 parts (`一：三层循环`, `二：模型调用`, `三：compact 与会话减负`, `四：工具表与 sub agents`), marking the active part, and enabling 1-click sequential study.
- **Instant Client-Side Command Palette (`⌘K` / `/`)**:
  - Zero-backend search across all 8 post titles, all `H2/H3` headings, tags, and excerpt text—essential for jumping straight into a specific section of the 48k-char comparison!
- **Keyboard Shortcuts (Disabled when typing in inputs)**:
  - `⌘K` or `/` — Open Archive & Section Search
  - `t` — Toggle `PAPER` / `REACTOR` Theme (with WebGL ink-wave transition)
  - `o` — Cycle FX Mode (`CINEMA` → `OVERDRIVE` → `PAPER`)
  - `m` — Toggle Visual Novel Companion (`MAKI-9000` commentary HUD)
  - `[` / `]` — Previous / Next Issue (or Previous / Next Part inside *Grok Build*)
  - `g h` — Return to Homepage Archive · `g t` — Scroll to Top · `Esc` — Close Lightbox / Search / Drawer
- **Mobile & Tablet Responsiveness (`375px` – `1440px+`)**:
  - At `< 768px`: Vertical margin spines hide gracefully, hero stacks cleanly with `art-hero-atelier.png` framed above or beside condensed Masthead, article padding tightens to `18px`, tables scroll smoothly with sticky first-column option, and `MAKI-9000` VN HUD collapses to a tiny `44px` bottom-right badge so it NEVER obscures mobile text.

---

## 6. Site Information Architecture, Routing & GitHub Pages Compatibility

### 6.1 Hybrid Static Multi-Page + SPA-Enhanced WebGL Architecture
To combine **bulletproof static hosting / SEO / deep-linking** with **cinematic zero-flash WebGL2 manga page-curl transitions**, the site compiles into a pure static directory (`dist/`) with **real standalone HTML entrypoints per route** PLUS a lightweight client-side transition router:

- **Real Static Routes (Every URL works with JS disabled or on direct reload)**:
  - `/` (`index.html`) — Homepage Atelier, 8-Issue Archive, *Grok Build* Chronicle, About Colophon
  - `/posts/<slug>/index.html` — Each of the 8 monographs rendered as complete, self-contained semantic HTML (pre-highlighted code blocks, wrapped tables, local images, structured TOC, OpenGraph tags)
  - `/about/index.html` (or `#colophon` section + standalone dossier)
  - `/search-index.json` — Pre-built JSON index of all 8 posts, headings, excerpts, and tags for instant `⌘K` search
  - `/rss.xml` — Valid Atom/RSS feed of all 8 posts
  - `/404.html` — Custom NERV/Manga "SIGNAL LOST // FILE NOT FOUND" fallback page
  - `/.nojekyll` — Guarantees GitHub Pages serves all assets directly without Jekyll interference

- **SPA-Enhanced Navigation with WebGL2 Page-Turn**:
  - Clicking internal links (`a[data-nav]`) intercepts navigation, fetches the target static HTML document, extracts `<main data-page-shell>` + `<title>` + metadata, executes the **`html-in-canvas` Manga Page-Curl / Ink-Dissolve WebGL2 Transition** between the current live viewport and the incoming page shell, updates `history.pushState`, resets scroll (or jumps to `#heading-id`), and re-hydrates article widgets (TOC spy, code copy, table toolbar, masthead shader, VN HUD).
  - Browser Back/Forward (`popstate`) uses the same router seamlessly; external links, modifier-clicks (`⌘/Ctrl+click`), and hash-only jumps bypass interception cleanly.

### 6.2 Zero-Breakage GitHub Pages Base-Path Contract
GitHub Pages can deploy either at a **root user site** (`https://<user>.github.io/`) or a **project subpath** (`https://<user>.github.io/<repo>/`). To ensure zero broken links, fonts, images, or WebGL textures in either deployment target:
1. **Build-Time `BASE_PATH` Parameter**: The custom static site generator (zero third-party blog theme frameworks—pure Node.js/TypeScript build pipeline!) accepts `BASE_PATH` (default `"./"` relative resolution OR explicit `"/<repo>/"` injected at build time, with a `<meta name="app-base" content="...">` tag on every HTML page).
2. **Relative-Safe Asset Paths**:
   - All article images (`assets/images/...`), bespoke illustrations (`assets/art/...`), stylesheets (`assets/styles/...`), ES modules (`assets/js/...`), and `search-index.json` resolve via a single helper `resolveAsset(relPath)` driven by `BASE_PATH` (or relative depth `../../assets/...` for `/posts/<slug>/index.html`).
   - Result: Works identically on `http://localhost:<port>/`, `https://<user>.github.io/`, AND `https://<user>.github.io/<repo>/`!
3. **100% Local Self-Contained & CORS-Clean Assets (Required for `html-in-canvas` Snapshots)**:
   - Under W3C `html-in-canvas` read-back-allowed security, cross-origin `<img>`, CSS `url()`, and non-CORS assets are **silently omitted** from `texElementSubImage2D` / `drawElementImage` snapshots!
   - Therefore, ALL 6 embedded cnblogs diagrams (`dist/assets/images/`) and ALL 4 bespoke anime illustrations (`dist/assets/art/`) MUST be served **same-origin** from the deployed bundle (zero external hotlinks).
   - Google Fonts (`Noto Serif SC`, `Barlow Condensed`, `IBM Plex Sans`, `JetBrains Mono`) MUST load with `crossorigin="anonymous"` + `display=swap` (Google Fonts sends `Access-Control-Allow-Origin: *`), paired with curated local CJK/Latin fallbacks and a `document.fonts.ready.then(() => canvas.requestPaint())` re-paint hook so webfonts always capture crisply inside `<canvas content="drawable">`.
   - **Recommended GitHub Pages Target**: Publish to **`TOKAMAK9000/TOKAMAK9000.github.io`** (`https://tokamak9000.github.io/`, leaving existing `/xpBlog/` and `/flyingChess/` project pages intact) via GitHub Actions `actions/deploy-pages`, while maintaining full relative/`BASE_PATH` portability.

### 6.3 Clean Project File Structure
```text
/Users/hal/workspace/blog/
├── content/                       # Phase 1 archived source truth (owned by scout)
│   ├── manifest.json
│   ├── posts/*.md
│   ├── raw/*.html
│   └── assets/images/*            # 6+ local diagram images from cnblogs
├── docs/
│   └── DESIGN_SPEC.md             # This specification
├── src/                           # 100% bespoke static site generator & frontend engine
│   ├── build.mjs                  # Custom Markdown->HTML + Shiki + table-wrapper + RSS + search-index SSG
│   ├── templates/                 # Bespoke HTML templates (layout, home, post, 404)
│   ├── styles/
│   │   ├── tokens.css             # Daylight Paper & Night Reactor palettes + typography
│   │   ├── editorial.css          # Anti-slop grid, manga borders, vertical rails, cards
│   │   ├── reading.css            # Sacred prose, 18-table sticky system, code, lightbox
│   │   └── fx.css                 # Progressive [data-hic-stage] / canvas[content=drawable] layering, FX deck, VN HUD chrome
│   ├── js/
│   │   ├── main.js                # Entrypoint, theme/FX state, keyboard shortcuts, router
│   │   ├── router.js              # Static-HTML SPA router hooked into WebGL page-curl
│   │   ├── reader.js              # TOC scroll-spy, table expand/TSV, code copy, lightbox, ⌘K search
│   │   ├── vn-director.js         # MAKI-9000 context-aware Visual Novel commentary scripts per post/section
│   │   └── fx/                    # Extreme html-in-canvas WebGL2 & Canvas2D engine
│   │       ├── capability.js      # Verified 2026 html-in-canvas feature detection + Tier 1/Tier 2 router
│   │       ├── dom-capture.js     # Progressive <canvas content="drawable"> + texElementSubImage2D uploader & Tier 2 proxy
│   │       ├── gl-utils.js        # Shared WebGL2 program/FBO/uniform helpers
│   │       ├── shaders/           # GLSL ES 3.00 fragment/vertex shaders (halftone, ink-edge, page-curl, plasma, lens)
│   │       ├── hero-stage.js      # Set-piece #1: Hero Atelier & particle-DOM collision
│   │       ├── manga-cards.js     # Set-piece #2: 3D spring manga cards with halftone + chromatic refraction
│   │       ├── page-curl.js       # Set-piece #3: Physical manga book page-curl / ink-dissolve transition
│   │       ├── masthead-fx.js     # Set-piece #4: Live html-in-canvas chapter title-card kinetic reveal
│   │       ├── vn-reactor-hud.js  # Set-piece #5: Live VN character stage + Tokamak reading-reactor minimap
│   │       └── overdrive-lens.js  # Set-piece #6: Opt-in Full-Page HTML-in-Canvas Shader Lens
│   └── assets/art/                # 4 bespoke generated anime illustrations (Section 3)
└── dist/                          # Compiled zero-dependency GitHub Pages bundle
```

---

## 7. Extreme `html-in-canvas` WebGL2 Architecture & FX Control Deck

> **Design Principle**: Performance/CPU headroom is explicitly unconstrained for spectacle surfaces—we push real-time multi-pass WebGL2 shaders directly over live interactive HTML DOM via the **shipped 2026 W3C `html-in-canvas` API** (`<canvas content="drawable">` + `[drawable]` + `gl.texElementSubImage2D`, stable by default in Chrome/Edge 157+ with zero CLI flags!). Yet **editorial discipline** governs where and when shaders fire: every effect celebrates Japanese ink, manga printmaking, and magnetic-confinement plasma—never cheap rainbow blur.

### 7.1 The Three-Tier FX Control Deck (`OVERDRIVE` / `CINEMA` / `PAPER`)
Always accessible in the top editorial bar (and via keyboard `o`), persisted in `localStorage`, and honoring `prefers-reduced-motion` as an optional starting hint while letting the reader override upward at any time:

| Mode | Visual Badge | Active Set-Pieces | Article Body Treatment | Intended Experience |
| :--- | :--- | :--- | :--- | :--- |
| **`CINEMA`** *(Default)* | `[FX: CINEMA]` *(Vermilion dot)* | Set-Pieces **#1–#5** fully active: Hero Atelier WebGL2 stage, 3D Manga-Panel Index Cards, WebGL2 Manga Page-Curl Transitions, Live Article Chapter Masthead, VN Character Stage + Tokamak Reactor HUD. | **100% Native Crisp DOM** (museum-grade readability, zero distortion on prose/tables/code). | Maximum ACG editorial drama on chrome/navigation + effortless 48k-char study. |
| **`OVERDRIVE`** *(Opt-in Extreme)* | `[FX: OVERDRIVE]` *(Pulsing Plasma Amber)* | All of `CINEMA` **PLUS Set-Piece #6 (Full-Page HTML-in-Canvas Shader Lens)**, 2× particle density (`4,000+` magnetic field sparks), real-time Sobel sumi-ink cel-shading + cursor magnifying refraction lens over the live article canvas, continuous Ben-Day micro-halftone shimmer, and anime speedline burst on fast scroll! | Live `html-in-canvas` WebGL2 shader stage wrapped around the article sheet with **pointer-centered Clarity Loupe / Cel-Refraction Lens** + instant 1-key (`o` or `Esc`) return to crisp reading. | Unapologetic showcase pushing `html-in-canvas` & GPU shaders to the absolute limit. |
| **`PAPER`** *(Zero-Motion Print)* | `[FX: PAPER]` *(Sumi Ink)* | All WebGL loops suspended cleanly (`requestAnimationFrame` halted); static editorial manga layout, crisp CSS chamfer panels, instant zero-transition navigation. | 100% Native Crisp DOM, zero animations. | Battery saver / strict reduced-motion / distraction-free deep printing study. |

*(Every page footer & FX popover also displays a compact live telemetry readout: `RENDERER: W3C HTML-IN-CANVAS [NATIVE]` or `RENDERER: WEBGL2 DOM-PROXY [FALLBACK]` + active draw-pass count & DPR.)*

### 7.2 Set-Piece #1: Hero Atelier `html-in-canvas` Stage & Particle-DOM Collision
- **Location**: Homepage top hero (`min-height: 78vh`).
- **DOM-in-Canvas Composition (Progressive Upgrade)**:
  - Authored as normal semantic HTML inside `<section data-hic-stage="hero">` (so non-supporting browsers & noscript see crisp hero markup immediately).
  - Under Tier 1 (Chrome/Edge 157+), boot dynamically mounts `<canvas content="drawable" class="hero-hic-canvas">` and reparents the live hero DOM container inside with a `drawable` attribute (`<div class="hero-copy" drawable>`). Text, links, and CTA buttons stay natively selectable, accessible, and clickable!
  - Behind the live DOM texture sits same-origin `art-hero-atelier.png` uploaded as a high-DPI WebGL2 texture (`uArtTex`) alongside a procedural luma/toroidal-field parallax depth mask.
- **Multi-Pass WebGL2 Pipeline (`onpaint` + `requestPaint()`)**:
  1. **Pass 1 — Live DOM Texture Upload & Hit-Test Sync**: Queries `canvas.getElementImageDefaultSize(heroEl)`, pre-allocates `gl.RGBA8` (`UNPACK_FLIP_Y_WEBGL = true`), uploads live HTML into `uDomTex` via `gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, heroEl)`, and syncs CSS-pixel hit-testing via `canvas.updateElementGeometry(heroEl, { canvasTransform })` so `<h1>`, links, and CTA buttons remain 1:1 interactive!
  2. **Pass 2 — Tokamak Toroidal Magnetic Plasma Simulation (`2,400` sparks in `CINEMA`, `4,800` in `OVERDRIVE`)**:
     - Particles orbit an invisible slanted magnetic torus centered behind `MAKI-9000` (`θ` toroidal + `φ` poloidal helical trajectories in plasma amber `#E87A00` and vermilion `#D92B2B`).
     - **Real DOM-Bounds Collision**: Every frame, the engine reads the bounding boxes (`getBoundingClientRect` relative to canvas) of the live `<h1>`, CTA buttons, and issue badges and passes up to 8 AABB colliders (`uniform vec4 uDomBoxes[8]`) to the particle physics update! Sparks visibly **ricochet off the edges of the live HTML headline & buttons**, showering brief cel-shaded ink sparks upon impact and swirling around the user's cursor magnetic dipole.
  3. **Pass 3 — Composite & Ink-Edge Chromatic Refraction**:
     - Applies subtle variable-angle Ben-Day halftone shading onto hovered CTA regions, a crisp Sobel sumi-ink outline bloom around DOM glyphs on cursor proximity, and micro-chromatic vermilion/amber split (`±1.5px` directional offset along cursor velocity vector) while leaving resting typography razor-sharp.

### 7.3 Set-Piece #2: Interactive 3D Manga-Panel Article Cards (Spring Physics + Halftone + Speedlines)
- **Location**: Homepage 8-Issue Archive Grid & *Grok Build* 4-Part Quad-Panel.
- **Architecture**:
  - Rather than spawning 8 separate WebGL contexts (risking browser context limits), each archive grid wraps inside **one unified `<canvas content="drawable">` stage** where each `<article class="manga-card" drawable>` is a direct `[drawable]` child (keeping active WebGL2 contexts strictly `<= 4` page-wide!).
  - Inside `onpaint`, each visible card uploads into its own pre-allocated WebGL2 texture via `gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cardEl)` and renders onto a **16×16 subdivided 3D cloth/card mesh** positioned at the card's exact CSS layout rect, calling `canvas.updateElementGeometry(cardEl, { canvasTransform: spring3DMatrix })` so every card link & filter state stays 1:1 clickable even while tilted in 3D!
- **Tactile ACG Physics & Shaders**:
  - **Damped Spring 3D Tilt & Bend**: Hovering a card drives a critically-damped harmonic spring (`stiffness: 260, damping: 22`) tilting the 3D card toward the pointer AND applying subtle cylindrical page-flex curvature along the 16×16 mesh vertices!
  - **Dynamic Manga Speedlines (`集中線`)**: Hovering triggers a crisp radial anime focus-line burst centered on the cursor inside the card's clipped manga gutter (vermilion & sumi ink lines masked to the card's chamfered silhouette).
  - **Halftone Dithering & Cel Specular Sweep**: A diagonal metallic-paper sheen sweeps across the live HTML card texture quantized into **45° Ben-Day halftone dots** (authentic Japanese screen-tone printing rather than smooth plastic speculars).
  - **Chromatic Ink-Edge Refraction**: Edge-detected Sobel ink outlines on the live DOM text subtly split into warm amber (`+dx`) and vermilion (`-dx`) proportional to spring angular velocity—returning to zero aberration the instant the card settles!
  - **Click Anticipation**: Mouse-down compresses the spring mesh (`scale: 0.975`) and flashes a 1-frame *Monogatari*-style vermilion ink cut before triggering Set-Piece #3 (Page-Curl Transition).

### 7.4 Set-Piece #3: Physical Manga-Book Page-Curl & Ink-Dissolve WebGL2 Transition
- **Trigger**: Navigating between Homepage ↔ Article, or jumping between *Grok Build* Parts I–IV (or toggling Theme `PAPER ↔ REACTOR` with an alternate ink-iris variant).
- **Mechanics (`680ms` duration, non-blocking cancelable on rapid click)**:
  1. **Capture Phase**: Mounts a full-viewport transient `<canvas content="drawable" class="transition-hic-canvas">` staging both the outgoing viewport slice (`[drawable]`, marked `inert aria-hidden="true"` during curl) and incoming static page shell (`[drawable]`), uploading viewport-cropped snapshots into `uOldPageTex` and `uNewPageTex` via `gl.texElementSubImage2D(..., { sx, sy, swidth, sheight, width, height })` on the first `onpaint` callback (or Canvas2D/WebGL2 ink-wipe fallback under Tier 2).
  2. **Cylindrical Manga Page-Curl Geometry**:
     - Renders a `48×32` vertex mesh bending smoothly around an angled curling cylinder axis (`θ = 24°`, radius `R = 0.14`) peeling from right-to-left (forward issue navigation, like turning a Japanese right-bound/editorial book!) or left-to-right (back navigation).
     - **Paper Backface & Specular Crease**: The exposed curled underside renders warm archival paper tinted with a faint mirrored bleed-through (`12%` opacity) of the outgoing page + the `art-emblem-torus.png` ex-libris stamp + physically grounded cast drop-shadow onto the revealed incoming page underneath!
  3. **Ink-Dissolve Edge Accent**: Along the trailing curl ridge, a procedural sumi-ink & vermilion noise dissolve (`fBM` thresholded into crisp manga halftone droplets) breaks the seam with unmistakable ACG flair before unmounting the transition canvas cleanly back to 100% native DOM at `t = 1.0`.

### 7.5 Set-Piece #4, #5 & #6: Article-Side `html-in-canvas` Set-Pieces

#### Set-Piece #4: Live `html-in-canvas` Article Chapter Masthead (Anime Title-Card Kinetic Reveal)
- **Location**: Top header band of every article page (`/posts/<slug>/`) — strictly bounded above the prose sheet so scrolling into reading leaves 100% pure native text.
- **Visual Choreography**:
  - Progressively upgrades `<header data-hic-stage="masthead">` into `<canvas content="drawable" class="masthead-hic-canvas">` wrapping the live `[drawable]` article header (`issue badge`, `<h1>title</h1>`, `publish date`, `char/table/diagram stats`, `series tag`), synced via `updateElementGeometry`.
  - **Entrance Sequence (`900ms`, plays once on load/transition)**: Inspired by *Monogatari* / *Evangelion* episode title cards — rapid horizontal vermilion/sumi Venetian ink-slit reveal across the live HTML headline, followed by a brief 3-step stepped-frame (`12fps` anime sakuga feel!) chromatic registration snap settling into razor-sharp `1:1` crisp text.
  - **Idle Micro-Presence**: Subtle pointer-reactive glass/cel refraction ribbon passing strictly across the top rule and issue serial stamp (`VOL.06 // 48.1K`), keeping the headline 100% sharp and selectable.

#### Set-Piece #5: Live `html-in-canvas` Visual Novel Character Stage & Tokamak Reading-Reactor HUD
- **Location**: Docked unobtrusively at the bottom-right corner (`280px × 148px` expanded on desktop; `48px` circular reactor badge collapsed or on `< 1100px` screens; toggleable via `m` key or close `[×]`).
- **Dual Function**:
  1. **Visual Novel Commentary Stage (`MAKI-9000`)**:
     - Renders same-origin `art-maki-vn-bust.png` (alpha/luma-cutout silhouette) alongside a live `[drawable]` HTML dialogue bubble inside a compact `<canvas content="drawable">` frame (synchronizing the close/next buttons via `updateElementGeometry`).
     - Shader applies subtle 2.5D breathing/parallax, cel-shaded ink-rim glow matching the current theme, and crisp speech-frame kinetic jitter on new lines.
     - **Context-Aware Technical Micro-Commentary**: Triggered quietly as the reader crosses major milestones (e.g., entering `VOL.06`'s 4-way Harness comparison: *"四框架源码对照，全长四万八千字——已为你展开右侧导航与表格固定列。"*; hitting `VOL.04`'s 18 tables: *"检测到 18 张工具调度表，点击任意表头可全屏展开或导出 TSV。"*). Zero nagging popups—updates silently in-place and stays minimized if dismissed!
  2. **Tokamak Reading-Reactor Telemetry & Live Scroll Minimap**:
     - Integrated directly beside the VN badge (or in the left vertical rail): a real-time WebGL2 **miniature rotating magnetic torus** whose plasma rotation speed & amber glow respond smoothly to reading scroll velocity, paired with a tactile **article structure minimap** showing `H2` chapter notches, table markers (vermilion ticks), and diagram markers (amber ticks) that the user can click to scrub directly across a 48,000-character monograph!

#### Set-Piece #6: Opt-In Full-Page `html-in-canvas` Shader Lens (`OVERDRIVE` Mode)
- **Purpose**: Fulfills the user's request to push `html-in-canvas` to its absolute technical extreme *even over live article content*, **without ever compromising default readability**.
- **Behavior when `[FX: OVERDRIVE]` is toggled ON**:
  - Upgrades `<article data-hic-stage="overdrive">` into a live `<canvas content="drawable">` WebGL2 overdrive lens!
  - **Solving `MAX_TEXTURE_SIZE` (`16384`) on 48,000-Character Articles**: Because `VOL.06` exceeds `16384px` vertical backing height at DPR=2, `OVERDRIVE` uses the verified 2026 **`WebGLCopyElementImageConfig` sub-rect slicing API**:
    `gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, articleEl, { sx: 0, sy: scrollY_px, swidth: viewW_px, sheight: viewH_px, width: viewW_px, height: viewH_px })`
    so only the active viewport band is uploaded to a crisp DPR-matched texture at 60fps while `canvas.updateElementGeometry(articleEl, { canvasTransform })` keeps all links, table buttons, code copy buttons, and text selection natively interactive!
  - **Japanese Print / Cel-Refraction Shader**:
    - Warm Risograph paper grain & variable-threshold Ben-Day halftone modulation at the viewport periphery.
    - **Interactive Magnifying Clarity / Ink-Refraction Loupe**: A smooth toroidal plasma ring tracks the cursor (`R = 190px`); inside the ring, typography stays ultra-crisp with optical rim dispersion along the toroidal boundary, while outside the ring, scroll velocity bends vertical manga speedlines and Sobel sumi-ink highlights around headings, code frames, and tables!
    - Includes an instant floating HUD pill `[OVERDRIVE ACTIVE · PRESS ESC OR O FOR CRISP PAPER]` and cleanly reparents the article back out of `<canvas>` the moment the user exits `OVERDRIVE`.

### 7.6 Verified 2026 W3C `html-in-canvas` API Contract & Two-Tier Fallback Architecture
*(Verified live against Chrome `158.0.8127.88` — shipped stable by default in Chrome & Edge 157+ with **zero CLI flags**; Safari 27.2 & Firefox use Tier 2 fallback.)*

#### Exact Shipped API Surface (DO NOT use deprecated 2025 draft names!)
- **DOM Markup**: `<canvas content="drawable">` + boolean `drawable` attribute on directly-drawn descendants (`<div drawable>`). **Never use `<canvas layoutsubtree>`** (resolves `canvas.content === "fallback"` and throws `InvalidStateError`). Mark hidden/flipped `[drawable]` panels `inert aria-hidden="true"` so they are excluded from hit-testing and assistive tech.
- **Paint Lifecycle**:
  - Bind `canvas.onpaint = (e) => { ... }` (`CanvasPaintEvent` with `e.changedElements`), then invoke `canvas.requestPaint()` once for initial paint and inside `onpaint` while animating. Never call draw/tex upload methods before the first `onpaint` (`InvalidStateError: No cached paint record for element`).
  - Re-trigger `canvas.requestPaint()` on `document.fonts.ready`, theme toggles, filter changes, and resize events.
- **Canvas Backing Size & Hit-Test Coordinates**:
  - Observe canvas via `ResizeObserver` with `{ box: 'device-pixel-content-box' }` and set `canvas.width = entry.devicePixelContentBoxSize[0].inlineSize` (and `height = blockSize`).
  - `canvas.getElementImageDefaultSize(el)` and `ctx.drawElementImage(...)` operate in **backing-grid pixels**.
  - `canvas.updateElementGeometry(el, { canvasTransform, canvasClip, preserveHitTestOrder })`, `canvas.clearElementGeometry(el)`, and `canvas.getElementTransform(el)` operate in **CSS pixels relative to the canvas content box** — **mandatory in WebGL2** so buttons, links, and text selection remain 1:1 clickable!
- **WebGL2 Texture Upload (`gl.texElementSubImage2D`)**:
  - `texElementImage2D` / `texSubElementImage2D` do **NOT** exist in the shipped 2026 spec! Always pre-allocate the texture first, then upload:
    ```js
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const { width, height } = canvas.getElementImageDefaultSize(el);
    // Reallocate only when dimensions change (or use viewport slice dimensions in OVERDRIVE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, el /* , { sx, sy, swidth, sheight, width, height } */);
    ```
- **Canvas 2D Drawing**: `ctx.drawElementImage(elOrImg, dx, dy[, dwidth, dheight][, { preserveElementGeometry }])` (+ 9-arg source/dest rect overload). (`drawElement` does not exist.)
- **Canonical Feature Detection (`src/js/fx/capability.js`)**:
  ```js
  export function detectHtmlInCanvas() {
    if (typeof HTMLCanvasElement === 'undefined') {
      return { supported: false, canvas2d: false, webgl2: false, webgpu: false, geometry: false };
    }
    const c = document.createElement('canvas');
    let drawable = false;
    if ('content' in HTMLCanvasElement.prototype) {
      c.setAttribute('content', 'drawable');
      drawable = c.content === 'drawable';
    }
    const canvas2d = drawable && typeof c.requestPaint === 'function'
      && typeof CanvasRenderingContext2D?.prototype?.drawElementImage === 'function';
    const webgl2 = drawable && typeof WebGL2RenderingContext?.prototype?.texElementSubImage2D === 'function';
    const webgpu = drawable && typeof GPUQueue?.prototype?.drawElementImageToTexture === 'function';
    const geometry = drawable && typeof c.updateElementGeometry === 'function'
      && typeof c.getElementImageDefaultSize === 'function';
    return { supported: canvas2d || webgl2, canvas2d, webgl2, webgpu, geometry };
  }
  ```

#### Two-Tier Progressive Enhancement Contract (Zero Blank-Canvas Risk!)
Because standard `<canvas>` hides its child DOM visually in non-supporting browsers, static HTML MUST **never** wrap page content inside `<canvas>` at build time. Author semantic HTML normally inside `[data-hic-stage]` containers:
1. **Tier 1 — Native W3C HTML-in-Canvas (Chrome/Edge 157+, `CINEMA` & `OVERDRIVE`)**:
   - JS dynamically mounts `<canvas content="drawable">` inside each `[data-hic-stage]` and reparents live `[drawable]` subtrees inside -> executes full WebGL2 `texElementSubImage2D` shaders + `updateElementGeometry` hit-testing. Switching to `PAPER` cleanly unwraps DOM subtrees back in-place and halts WebGL loops.
2. **Tier 2 — Seamless Fallback (Safari 27.2 / Firefox / Chrome < 157)**:
   - Keeps live semantic HTML visible in-place (never inside `<canvas>`), layered with synchronized WebGL2/Canvas2D Tokamak plasma, speedline, halftone, and particle-DOM collision canvases (`getBoundingClientRect()` colliders) + CSS 3D spring `perspective` tilt + inline SVG `<filter>` chromatic ink-edge refraction + Canvas2D/WebGL2 ink-wipe page transitions.

---

## 8. `MAKI-9000` Visual Novel Commentary Scripts & QA Acceptance Gates

### 8.1 Curated Context-Aware Commentary Bank (`vn-director.js`)
Written in crisp, deadpan Japanese-editorial / technical-archivist Chinese (NO cringe anime clichés, NO exclamation-mark spam, strictly respectful of deep systems engineering):

- **Homepage Arrival**:
  - `「托卡马克九〇〇〇号档案馆已上线。收录八篇 Agent Harness 核心剖析——建议从最新刊《PAC》或四框架对比特刊切入。」`
- **`VOL.08` — PAC：程序化的 Agent 编排**:
  - `「用 Starlark 四原语（agent / llm / tool / map）配 record-and-replay 解决持久化编排——简洁得像一页工程图纸。」`
- **`VOL.07` — 富有扩展性的 agent harness 设计指南**:
  - `「把各类 Agent 统一抽象为 Append-only Event Log + Inbox + Exclusive Lease 的进程模型，兼顾前缀缓存命中率。」`
- **`VOL.06` — 四个 Agent Harness 深度对比 (48.1k chars)**:
  - `「特大号特刊：四万八千字源码级横向对照。按 / 可秒搜章节，右侧目录与滚动缩略图已同步就绪。」`
- **`VOL.05` — Grok bot 是怎样工作的**:
  - `「逆向拆解 Grok Bot 0.18：Electron/Host 双端循环、KV-cache 组装与多智能体协作路径全记录。」`
- **`VOL.01–04` — *Grok Build* 4-Part Chronicle**:
  - Part I (`VOL.01`): `「Grok Build 编年史·卷一：先看懂 L1/L2/L3 三层嵌套循环，点击文中 4 张架构图可无损缩放。」`
  - Part II (`VOL.02`): `「卷二聚焦单次模型调用：协议映射、流式回写与 doom-loop 兜底逻辑。」`
  - Part III (`VOL.03`): `「卷三解析四重上下文减负机制——soft-trim、hard-clear 到两阶段摘要压缩。」`
  - Part IV (`VOL.04`, 18 tables): `「卷四高能预警：含 18 张工具表与 sub-agent 调度矩阵。任意表格右上角支持全屏展开与 TSV 复制。」`
- **Entering `OVERDRIVE` Mode**:
  - `「OVERDRIVE 炉心过载已启动——全页实时 html-in-canvas 着色器在线。随时按 O 或 Esc 切回清晰纸面。」`

### 8.2 Visual & Functional Acceptance Checklist (Verification Gates)
Before shipping to GitHub Pages, the verifier MUST confirm every gate across desktop (`1440×900`) and mobile (`390×844`) in both `PAPER` and `REACTOR` themes:

1. **Anti-AI-Slop Visual Audit**:
   - Zero `#0f172a` / `#1e293b` dark-slate defaults, zero purple/cyan neon gradients, zero emoji badge pills, zero blurry glass cards obscuring text.
   - Crisp `2px` manga borders, chamfered corners, warm archival washi paper (`#F5F1E8`) daylight default, authentic vertical margin rails on desktop, and cohesive custom illustrations (`art-hero-atelier`, `art-maki-vn-bust`, `art-series-grok-build`, `art-emblem-torus`).
2. **100% Content Fidelity Across All 8 Posts**:
   - All 8 posts present with zero truncated paragraphs (81,934 CJK chars exact); all **48 tables** (224 rows; specifically 18 in `VOL.04`, 8 in `VOL.03`, 8 in `VOL.02`, 5 in `VOL.01`, 5 in `VOL.05`, 2 in `VOL.06`, 2 in `VOL.07`) rendered cleanly inside sticky-header scroll frames with `[EXPAND]` and `[COPY TSV]`.
   - Both **Mermaid flowcharts** in `VOL.04` (`grok-build-04-tool-list-and-subagents`) render cleanly in the editorial palette with working lightbox zoom, and `<ol start="4">` / `<ol start="6">` numbering is preserved.
   - All 6 embedded cnblogs diagrams (including ultra-tall `4070×9725` and `7605×9225` PNGs) loaded strictly from local `assets/images/` (zero external hotlinks, `naturalWidth > 0`, crisp white card background in both Paper and Reactor themes) with capped inline preview height and working pan-and-zoom lightbox.
   - All 9 fenced code blocks pre-highlighted with language badges and working copy buttons; all 202 headings indexed cleanly in TOC and `⌘K` search (especially all 59 headings in `VOL.06`).
3. **Extreme `html-in-canvas` Verification (Tier 1 Native Chrome 158 + Tier 2 Fallback)**:
   - On local Google Chrome 158 (zero flags required, verified via `playwright-core` targeting `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`): `<canvas content="drawable">` + `[drawable]` + `gl.texElementSubImage2D` renders live DOM textures without `InvalidStateError` or WebGL errors; `document.elementFromPoint()` confirms 1:1 interactive hit-testing on buttons/links synced via `updateElementGeometry`!
   - Under simulated/real Tier 2 fallback (e.g., `detectHtmlInCanvas()` forced false / Safari 27.2): all semantic content remains visible and interactive with full WebGL2/CSS3D/SVG-filter ACG visual spectacle and zero blank canvases!
   - In `OVERDRIVE` on `VOL.06` (48.1k chars): viewport-sliced `texElementSubImage2D` (`{ sx, sy, swidth, sheight, width, height }`) renders cleanly without exceeding `MAX_TEXTURE_SIZE`.
   - All 3 FX modes (`CINEMA`, `OVERDRIVE`, `PAPER`) switch cleanly with zero WebGL context leaks (`MAX_WEBGL_CONTEXTS <= 4` active at any moment).
4. **Sacred Readability & Static Deployment Audit**:
   - `VOL.06` (48.1k chars) and `VOL.04` (18 tables) pass contrast (≥ 13:1 body prose), line-height (`1.88`), smooth scrolling, working `⌘K` search, and zero horizontal page overflow at `390px` mobile width.
   - Zero broken assets under BOTH root (`/`) and subpath (`/<repo>/`) testing; zero console errors or 404s.
