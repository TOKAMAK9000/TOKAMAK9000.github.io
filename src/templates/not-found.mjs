/**
 * TOKAMAK // PRESS — 404 Signal Lost Template
 */
import { escapeHtml } from '../ssg/markdown.mjs';

export function renderNotFoundPage({ basePrefix }) {
  const b = basePrefix;
  return `
    <section class="error-stage drafting-surface">
      <div class="error-dossier">
        <div class="hero-kicker">
          <span class="stamp stamp--vermilion">ALERT // MAGI-03</span>
          <span class="stamp">FILE NOT INDEXED</span>
        </div>
        <h1 class="error-code">404</h1>
        <h2 class="section-title" style="margin-bottom: 12px;">SIGNAL LOST // 档案编号未命中</h2>
        <p style="margin: 0 0 22px; color: var(--ink-muted); line-height: 1.75;">
          你请求的托卡马克卷宗坐标不存在或已迁移。你可以直接返回首页主档案目录，或按下 <kbd>⌘K</kbd> / <kbd>/</kbd> 检索全部 8 篇技术专刊与 202 个章节锚点。
        </p>
        <div class="hero-actions">
          <a class="cta-primary" href="${escapeHtml(b)}" data-nav data-nav-dir="backward">RETURN TO ARCHIVE // HOME</a>
          <button type="button" class="cta-secondary" data-action="open-search">SEARCH 202 SECTIONS [⌘K]</button>
        </div>
      </div>
    </section>
  `;
}
