// MAKI-9000 Visual Novel Commentary Director
// Crisp deadpan Japanese-editorial / technical-archivist Chinese script bank.

const STORAGE_KEY = 'tokamak.vnCollapsed';
const MOBILE_BREAKPOINT = 1100;

export const VN_SCRIPTS = {
  home: [
    '「托卡马克九〇〇〇号档案馆已上线。收录八篇 Agent Harness 核心剖析——建议从最新刊《PAC》或四框架对比特刊切入。」',
    '「按 / 或 ⌘K 可直达全站 202 个章节锚点；按 T 切换白纸朱印与炉心夜战配色。」',
    '「若想完整研读 Grok Build，建议移步下方编年史专区，按卷一至卷四顺序通读。」',
    '「顶部 FX 控制台支持三档切换：CINEMA 保留正文原生 DOM 锐度，OVERDRIVE 启动全页着色器透镜，PAPER 进入零动效纸面。」',
  ],
  '404': [
    '「信号丢失：目标档案编号未在托卡马克卷宗库中登记。按 G H 返回主目录。」',
    '「建议打开 ⌘K 检索面板，确认目标章节或卷号。」',
  ],
  posts: {
    'pac-programmatic-agent-calling': [
      '「用 Starlark 四原语（agent / llm / tool / map）配 record-and-replay 解决持久化编排——简洁得像一页工程图纸。」',
      '「核心边界很清晰：确定性脚本控制流程走向，非确定性推理下沉到单次原语调用。」',
      '「进程崩溃后从头重放脚本，已完成节点直接命中日志跳过——这是轻量级 Durable Execution 的精髓。」',
    ],
    'extensible-agent-harness-design-guide': [
      '「把各类 Agent 统一抽象为 Append-only Event Log + Inbox + Exclusive Lease 的进程模型，兼顾前缀缓存命中率。」',
      '「用追加记录替代原地修改，才能守住 KV Prefix Cache；每条会话只允许单个 Worker 持锁推进。」',
      '「本刊共 29 个章节，建议留意第七节提交点与第十三节上下文无限增长的代价讨论。」',
    ],
    'four-agent-harnesses-comparison': [
      '「特大号特刊：四万八千字源码级横向对照。按 / 可秒搜章节，右侧目录与滚动缩略图已同步就绪。」',
      '「pi、DeepSeek Harness、Grok Build、Codex 四套工程取舍并置对照，全部结论均可追溯至源码细节。」',
      '「阅读长文时可用右侧 A- / A+ 调节字号，或点击右下角滚动缩略图刻度直跳任意大节。」',
    ],
    'how-grok-bot-works': [
      '「逆向拆解 Grok Bot 0.18：Electron/Host 双端循环、KV-cache 组装与多智能体协作路径全记录。」',
      '「重点对照第六节：哪些约束靠代码硬性锁死，哪些只留在提示词里——这决定系统的下限。」',
    ],
    'grok-build-04-tool-list-and-subagents': [
      '「卷四高能预警：含 18 张工具表与 sub-agent 调度矩阵。任意表格右上角支持全屏展开与 TSV 复制。」',
      '「文中两张 Mermaid 流程图与 draw.io 工具装配图均支持点击进入无损平移缩放灯箱。」',
      '「按 [ 可回看卷三《compact 与会话减负》，串联工具表、终端后台进程与子 session 生命周期。」',
    ],
    'grok-build-03-compact-and-context-reduction': [
      '「卷三解析四重上下文减负机制——soft-trim、hard-clear 到两阶段摘要压缩。」',
      '「文中 compact-flow 为 4070×9725 超长架构图：点击打开灯箱，切至 100% 后可拖拽逐层排查。」',
      '「共含 8 张机制对照表；按 [ / ] 可在 Grok Build 编年史四卷间直接翻页。」',
    ],
    'grok-build-02-model-invocation': [
      '「卷二聚焦单次模型调用：协议映射、流式回写与 doom-loop 兜底逻辑。」',
      '「留意 Responses、Chat Completions、Messages 三类后端的中间表示差异与重试边界。」',
      '「按 [ 返回卷一三层循环，按 ] 进入卷三会话减负。」',
    ],
    'grok-build-01-three-layer-loops': [
      '「Grok Build 编年史·卷一：先看懂 L1/L2/L3 三层嵌套循环，点击文中 4 张架构图可无损缩放。」',
      '「三层循环总图分辨率达 7605×9225，灯箱内支持滚轮定位缩放与键盘 +/- 精确倍率。」',
      '「读完本卷后按 ] 可直接翻至卷二《模型调用》。」',
    ],
  },
  events: {
    overdriveOn: '「OVERDRIVE 炉心过载已启动——全页实时 html-in-canvas 着色器在线。随时按 O 或 Esc 切回清晰纸面。」',
    cinemaOn: '「CINEMA 影院编排已恢复：标题台、书页翻折与磁约束粒子重新上线，正文保持 100% 原生 DOM 锐度。」',
    paperOn: '「PAPER 零动效纸面模式已启用：WebGL 渲染循环休眠，专注纯静态排印研读。」',
    themeReactor: '「MAGI-NIGHT 炉心夜战配色已切换：暖黑碳墨底色配低晕光正文，适合深夜长文对照。」',
    themePaper: '「PAPER-REACTOR 白纸朱印模式已恢复： archival 和纸底色与 14.7:1 高对比度墨字。」',
  },
};

// Curated H2 section milestone remarks (fire quietly at most once per page visit)
const SECTION_MILESTONES = {
  'four-agent-harnesses-comparison': [
    { match: /持久化与恢复/, text: '「进入第一章：持久化与崩溃恢复——这是决定长程 Agent 能否断电续跑的底层分水岭。」' },
    { match: /编排：状态机/, text: '「进入第二章：四套循环状态机与并发控制。注意观察用户插话排队与取消不变量的差异。」' },
    { match: /Harness 工程/, text: '「进入第三章：Harness 工程——防打转、防偷懒、工具人格切换与 prompt cache 保护。」' },
    { match: /上下文工程/, text: '「进入第四章：上下文工程与长期记忆对比。已过半程，右侧目录会自动追踪当前位置。」' },
    { match: /安全与审批/, text: '「进入第五章：安全与审批架构——沙箱边界、权限模型与高危操作门禁对照。」' },
    { match: /失败模式/, text: '「进入第七章：显式处理过的失败模式清单——建议直接当作新 Harness 上线前的审计表。」' },
    { match: /最值得借鉴/, text: '「抵达第八章：按投入产出比排序的工程借鉴清单。全篇精华正在收束。」' },
  ],
  'grok-build-04-tool-list-and-subagents': [
    { match: /工具清单/, text: '「工具表装配段：下方多张参数表支持 Wide Table Mode 宽列阅读或一键复制 TSV。」' },
    { match: /终端命令/, text: '「进入终端命令状态机：前台超时转后台、结束条件与完成通知已配对比表。」' },
    { match: /子 session/, text: '「进入子 session 调度核心：spawn_subagent、workflow 与 /goal 三种派生路径详解。」' },
  ],
  'extensible-agent-harness-design-guide': [
    { match: /前缀缓存/, text: '「关键章节：前缀缓存与 append-only 约束——任何对历史消息的原地改写都会击穿缓存。」' },
    { match: /故障处理/, text: '「进入故障处理与提交点设计：每个会话单 Worker 排他租约是工程稳定性的核心。」' },
    { match: /局限：上下文/, text: '「抵达第十三节：直面 append-only 设计的代价与上下文无限增长难题。」' },
  ],
  'pac-programmatic-agent-calling': [
    { match: /四个原语/, text: '「核心规范：agent / llm / tool / map 四原语接口定义，构成 PAC 的最小完备集。」' },
    { match: /记录与重放/, text: '「进入 Record-and-Replay 机制：一次执行落盘，崩溃重放零重复推理开销。」' },
  ],
  'grok-build-01-three-layer-loops': [
    { match: /三层循环/, text: '「核心模型：L1 Session → L2 Turn → L3 采样与工具循环。文末附 7605×9225 总览大图。」' },
  ],
};

// Hover preview remarks for homepage monograph cards
const CARD_HOVER_REMARKS = {
  'pac-programmatic-agent-calling': '「VOL.08《PAC》：9.6k 字 · Starlark 持久化编排四原语与重放引擎。」',
  'extensible-agent-harness-design-guide': '「VOL.07《扩展性 Harness 指南》：18.8k 字 · Event Log / Inbox / Lease 进程模型。」',
  'four-agent-harnesses-comparison': '「VOL.06《四框架深度对比》：48.1k 字特刊 · 59 章节 · pi / DeepSeek / Grok Build / Codex。」',
  'how-grok-bot-works': '「VOL.05《Grok bot 解析》：15.1k 字 · Electron/Host 架构与多代理协作。」',
  'grok-build-04-tool-list-and-subagents': '「VOL.04《Grok Build 四》：18 张工具表 + 2 张 Mermaid 流程图 + sub-session 调度。」',
  'grok-build-03-compact-and-context-reduction': '「VOL.03《Grok Build 三》：8 张表 + 4070×9725 compact 流程图。」',
  'grok-build-02-model-invocation': '「VOL.02《Grok Build 二》：8 张表 · 三协议映射与 doom-loop 重发。」',
  'grok-build-01-three-layer-loops': '「VOL.01《Grok Build 一》：5 张表 + 4 张架构图 · L1/L2/L3 三层循环起点。」',
};

function readStoredCollapsed() {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === '1' || val === 'true') return true;
    if (val === '0' || val === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeStoredCollapsed(collapsed) {
  try {
    window.localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function createVnDirector({ notifyVnUpdate = () => {}, getFxMode = () => 'cinema' } = {}) {
  let hudEl = null;
  let speakerEl = null;
  let textEl = null;
  let counterEl = null;
  let clickAbort = null;
  let mediaQuery = null;
  let onMediaChange = null;

  let currentPageType = 'home';
  let currentSlug = '';
  let lines = VN_SCRIPTS.home;
  let lineIndex = 0;
  let currentSpeaker = 'MAKI-9000 // ARCHIVIST';
  let targetText = '';
  let revealedLen = 0;
  let typingTimer = null;
  let hoverTimer = null;
  let tableNoted = false;
  const firedMilestones = new Set();

  // Auto-collapse on < 1100px screens so mobile reading is never obscured
  const isCompactViewport = () => window.innerWidth < MOBILE_BREAKPOINT;
  const stored = readStoredCollapsed();
  let collapsed = isCompactViewport() ? true : stored === null ? false : stored;
  let userToggledOnMobile = false;

  function stopTyping() {
    if (typingTimer !== null) {
      window.clearTimeout(typingTimer);
      typingTimer = null;
    }
  }

  function clearHoverTimer() {
    if (hoverTimer !== null) {
      window.clearTimeout(hoverTimer);
      hoverTimer = null;
    }
  }

  function safeNotify() {
    try {
      notifyVnUpdate();
    } catch {
      // ignore if FX engine is inactive
    }
  }

  function updateCounter() {
    if (!counterEl) return;
    const total = Math.max(1, lines.length);
    const cur = (lineIndex % total) + 1;
    counterEl.textContent = `${String(cur).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  }

  function applyCollapsedUI() {
    if (!hudEl) return;
    hudEl.dataset.collapsed = collapsed ? 'true' : 'false';
    hudEl.classList.toggle('is-collapsed', collapsed);
    hudEl.setAttribute('aria-expanded', collapsed ? 'false' : 'true');

    const toggleBtns = hudEl.querySelectorAll('[data-action="toggle-vn"]');
    toggleBtns.forEach((btn) => {
      btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      btn.setAttribute('aria-label', collapsed ? '展开 MAKI-9000 档案员终端' : '收起 MAKI-9000 档案员终端');
    });

    const drawable = hudEl.querySelector('[data-hic-drawable], .vn-drawable');
    if (drawable) {
      drawable.dataset.collapsed = collapsed ? 'true' : 'false';
    }
    safeNotify();
  }

  function say(text, { speaker = 'MAKI-9000 // ARCHIVIST', instant = false } = {}) {
    stopTyping();
    currentSpeaker = speaker;
    targetText = text || '';
    if (speakerEl) speakerEl.textContent = currentSpeaker;
    if (!textEl) {
      safeNotify();
      return;
    }

    const fxMode = getFxMode();
    const skipAnim = instant || fxMode === 'paper' || collapsed;
    if (skipAnim) {
      revealedLen = targetText.length;
      textEl.textContent = targetText;
      textEl.dataset.typing = 'false';
      safeNotify();
      return;
    }

    revealedLen = 0;
    textEl.textContent = '';
    textEl.dataset.typing = 'true';
    safeNotify();

    let stepCount = 0;
    const step = () => {
      if (!textEl) return;
      revealedLen = Math.min(targetText.length, revealedLen + 2);
      textEl.textContent = targetText.slice(0, revealedLen);
      stepCount += 1;

      if (revealedLen >= targetText.length) {
        typingTimer = null;
        textEl.dataset.typing = 'false';
        safeNotify();
        return;
      }

      if (stepCount % 2 === 0) {
        safeNotify();
      }
      typingTimer = window.setTimeout(step, 26);
    };

    typingTimer = window.setTimeout(step, 16);
  }

  function setCollapsed(nextVal, { persist = true } = {}) {
    const next = Boolean(nextVal);
    if (next === collapsed) return;
    collapsed = next;
    if (isCompactViewport()) {
      userToggledOnMobile = true;
    } else if (persist) {
      writeStoredCollapsed(collapsed);
    }
    applyCollapsedUI();
    if (!collapsed && targetText && textEl) {
      textEl.textContent = targetText;
      revealedLen = targetText.length;
      textEl.dataset.typing = 'false';
      safeNotify();
    }
  }

  function toggle() {
    setCollapsed(!collapsed, { persist: true });
  }

  function next() {
    // If currently mid-typewriter, complete immediately on first click; otherwise advance
    if (typingTimer !== null && revealedLen < targetText.length) {
      say(targetText, { speaker: currentSpeaker, instant: true });
      return;
    }
    if (!lines.length) return;
    lineIndex = (lineIndex + 1) % lines.length;
    updateCounter();
    say(lines[lineIndex], { speaker: 'MAKI-9000 // ARCHIVIST' });
  }

  function setPageContext({ pageType = 'home', slug = '', issueCode = '' } = {}) {
    currentPageType = pageType;
    currentSlug = slug || '';
    firedMilestones.clear();
    tableNoted = false;
    clearHoverTimer();

    if (pageType === 'post' && currentSlug && VN_SCRIPTS.posts[currentSlug]) {
      lines = VN_SCRIPTS.posts[currentSlug];
    } else if (pageType === '404') {
      lines = VN_SCRIPTS['404'];
    } else {
      lines = VN_SCRIPTS.home;
    }
    lineIndex = 0;
    updateCounter();

    const speakerTag = issueCode
      ? `MAKI-9000 // ${issueCode}`
      : pageType === '404'
        ? 'MAKI-9000 // SIGNAL LOST'
        : 'MAKI-9000 // ARCHIVIST';
    say(lines[0], { speaker: speakerTag });
  }

  function onHeadingMilestone({ text = '', level = 2 } = {}) {
    if (collapsed || level > 2 || currentPageType !== 'post') return;
    const rules = SECTION_MILESTONES[currentSlug];
    if (!rules) return;
    for (let i = 0; i < rules.length; i += 1) {
      const key = `${currentSlug}:${i}`;
      if (!firedMilestones.has(key) && rules[i].match.test(text)) {
        firedMilestones.add(key);
        say(rules[i].text, { speaker: 'MAKI-9000 // SECTION LOG' });
        return;
      }
    }
  }

  function onTableEncounter(tableTotal = 0) {
    if (collapsed || tableNoted || currentPageType !== 'post') return;
    if (currentSlug === 'grok-build-04-tool-list-and-subagents' && tableTotal >= 10) {
      tableNoted = true;
      say(
        `「检测到 ${tableTotal} 张工具调度表，点击任意表头 [⤢ EXPAND] 可全屏展开或 [COPY TSV] 导出。」`,
        { speaker: 'MAKI-9000 // TABLE AUDIT' },
      );
    }
  }

  function onCardHover(slug) {
    clearHoverTimer();
    if (collapsed || currentPageType !== 'home' || !slug) return;
    const remark = CARD_HOVER_REMARKS[slug];
    if (!remark) return;
    hoverTimer = window.setTimeout(() => {
      hoverTimer = null;
      if (!collapsed && currentPageType === 'home') {
        say(remark, { speaker: 'MAKI-9000 // DOSSIER' });
      }
    }, 360);
  }

  function onFxModeChange(mode) {
    if (mode === 'overdrive') {
      say(VN_SCRIPTS.events.overdriveOn, { speaker: 'MAKI-9000 // OVERDRIVE' });
    } else if (mode === 'paper') {
      say(VN_SCRIPTS.events.paperOn, { speaker: 'MAKI-9000 // PAPER', instant: true });
    } else if (mode === 'cinema') {
      say(VN_SCRIPTS.events.cinemaOn, { speaker: 'MAKI-9000 // CINEMA' });
    }
  }

  function onThemeChange(theme) {
    if (theme === 'reactor') {
      say(VN_SCRIPTS.events.themeReactor, { speaker: 'MAKI-9000 // MAGI-NIGHT' });
    } else {
      say(VN_SCRIPTS.events.themePaper, { speaker: 'MAKI-9000 // PAPER-REACTOR' });
    }
  }

  function mount(root = document) {
    destroy();
    hudEl = root.getElementById ? root.getElementById('vn-hud') : root.querySelector('#vn-hud');
    if (!hudEl) return;

    speakerEl = hudEl.querySelector('[data-vn-speaker]');
    textEl = hudEl.querySelector('[data-vn-text]');
    counterEl = hudEl.querySelector('[data-vn-counter]');

    clickAbort = new AbortController();
    const { signal } = clickAbort;

    hudEl.addEventListener(
      'click',
      (e) => {
        const target = e.target;
        if (!(target instanceof Element)) return;
        if (target.closest('[data-action="toggle-vn"], [data-action="close-vn"], [data-action="open-vn"]')) {
          e.preventDefault();
          e.stopPropagation();
          toggle();
          return;
        }
        if (target.closest('[data-action="next-vn"]')) {
          e.preventDefault();
          e.stopPropagation();
          next();
          return;
        }
        // Clicking the collapsed circular badge itself expands the HUD
        if (collapsed && !target.closest('[data-reactor-minimap]')) {
          e.preventDefault();
          setCollapsed(false, { persist: true });
        }
      },
      { signal },
    );

    if (typeof window.matchMedia === 'function') {
      mediaQuery = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
      onMediaChange = (evt) => {
        if (evt.matches && !userToggledOnMobile) {
          setCollapsed(true, { persist: false });
        } else if (!evt.matches) {
          const pref = readStoredCollapsed();
          if (pref !== null) setCollapsed(pref, { persist: false });
        }
      };
      mediaQuery.addEventListener('change', onMediaChange);
    }

    applyCollapsedUI();
  }

  function destroy() {
    stopTyping();
    clearHoverTimer();
    if (clickAbort) {
      clickAbort.abort();
      clickAbort = null;
    }
    if (mediaQuery && onMediaChange) {
      mediaQuery.removeEventListener('change', onMediaChange);
      mediaQuery = null;
      onMediaChange = null;
    }
  }

  return {
    mount,
    destroy,
    setPageContext,
    onHeadingMilestone,
    onTableEncounter,
    onCardHover,
    onFxModeChange,
    onThemeChange,
    say,
    next,
    toggle,
    setCollapsed,
    isCollapsed: () => collapsed,
  };
}
