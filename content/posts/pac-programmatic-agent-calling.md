---
id: "23840559"
slug: "pac-programmatic-agent-calling"
title: "PAC：程序化的 Agent 编排"
date: "2026-12-01 16:34"
dateISO: "2026-12-01T16:34:00+08:00"
publishedUTC: "2026-12-01T08:35:00Z"
author: "tokamak9000"
sourceUrl: "https://www.cnblogs.com/tokamak9000/p/23840559"
excerpt: "PAC（Programmatic Agent Calling）是一种编排 Agent 的通用设计：把任务的主流程写成一段脚本，脚本里每一处需要读文档、做判断的地方，直接调用一个 Agent。运行时在底下记录每一次调用；万一进程中途挂了，从头重放一遍脚本，已经完成的调用直接取记录跳过，没做完的接着跑。"
summary: "Introduces PAC (Programmatic Agent Calling), a Starlark-based durable orchestration design with four primitives (agent, llm, tool, map) and record-and-replay recovery for reliable agent workflows."
tags:
  - "Agent Orchestration"
  - "PAC"
  - "Starlark"
  - "Durable Execution"
  - "Workflow"
readingTimeMinutes: 15
charCount: 9585
cjkCharCount: 5211
enWordCount: 597
sourceStats:
  views: 1
  comments: 0
  diggs: 0
images: []
---

PAC（Programmatic Agent Calling）是一种编排 Agent 的通用设计：把任务的主流程写成一段脚本，脚本里每一处需要读文档、做判断的地方，直接调用一个 Agent。运行时在底下记录每一次调用；万一进程中途挂了，从头重放一遍脚本，已经完成的调用直接取记录跳过，没做完的接着跑。

这个名字来自 Anthropic 的 Programmatic Tool Calling（PTC）。PTC 让模型写一段代码去调用工具，PAC 把代码里被调用的对象换成了 Agent。

## 为什么我们要做 PAC

最近一年时间里，我们逐渐看到大部分的企业工作流都 agentic 化了。大家会把通用 Agent 部署在服务端或者本地，然后在上面加上层层叠叠的 skill。但当你要和实际的业务做交互的时候，实际上大家又不完全信任这样的不确定性。我看到有些同事还在写相当低质量的 workflow 代码，比如在 prompt 里写出来 JSON 格式，让 LLM 按照这个格式输出，然后自己再写一堆 JSON 清洗和解析代码。他们甚至可能不知道还可以强制 Agent 输出 JSON，或者在经过多轮 tool call 之后输出 JSON。

另一方面，在我们的系统里加上 PAC，实际上来自于对 AI 功能的统一收束——就像是当你写出一些复杂功能的时候，你总是希望把它们抽象化，归拢在一个执行框架里。我们先是做出了系统的一个通用 Agent Runtime，支撑常见的多轮对话、Personal Agent、信号订阅、A2A 等等功能。但在做完之后，我发现实际上系统里还是存在一些直接调用 LLM 的、写死流程的代码。这些散落的代码让我非常不爽，它们实际上游离在我的 Agent Runtime 之外。那么这时候，用 PAC 来统一它们简直再好不过：一些简单的调用，只需要简单的几行 `llm()`；一些复杂的工作流，也可以变成不太长的两三百行代码搞定。“复杂性不会消失，只会转移”，但 PAC 实际上只是把复杂性转移到了我的 Agent Runtime。这没关系，反正它就是为了处理复杂性而生的。

回过头来看，PAC 到底和你构建一个工作流引擎有何不同？我们可以从更高一层的角度来看。

我们可以把流程看作流水线上的传送带，把智能看作工位上的工匠。传统 workflow 是更固定的智能，对应固定的流程，虽然存在主动性节点，但每个工位更像只会拧固定螺丝的机械臂，难以发挥；而通用 Agent 是更灵活的智能，相当于把所有零件全倒在一个工匠的桌子上让他从头攒到尾。而且当我们需要更多的“确定性”时，光靠在桌边贴操作守则（hooks、harness 等等）似乎就没那么够用了。PAC 是一种折衷但不中庸的方案：它可以由agent实时编写，来提供比PTC更多的好处，包括节省上下文，掩盖无关紧要的工作细节，等等；也可以提前编写，pac的执行引擎本身就提供了一种验证，可以提供比通用agent拿着prompt去执行工作流更多的约束。桌前的工匠嫌手头的活太碎，顺手在自己桌边焊了一条小传送带，然后自己处理那些更需要变通的工作。

下面我们拿一个具体的业务场景，看看这套东西落到代码上是什么样。

## 一个具体问题：几百页文档的一致性核查

设想这样一个任务：手头有一本几百页的产品文档，要逐页核对它和客服知识库里的说法有没有出入。

拆一下要做的事，一共四步：

1. 每一页抽出可以核对的事实，如数值规格、操作步骤、适用范围；
2. 每条事实去知识库里查有没有不同的说法；
3. 每个疑似冲突，交给另一个 Agent 设法推翻，排除误报；
4. 推翻不了的，开成工单。

几百页文档会抽出几千条事实，也就是几千次 Agent 调用。单看每一步，读懂一页文档、判断两种说法算不算矛盾，只能交给 Agent；但步骤之间的流程又是固定的——每一页都要抽，每一条都要查，抓到冲突都要复核，不需要模型临场决定。

如果只让一个主 Agent 在对话里分派子 Agent 来推进，会有四个问题：

- 每个子 Agent 的结果都回到主 Agent 的上下文，几千条结果根本放不下；
- 每分派一次，主 Agent 就要多推理一轮；
- 每一页、每一条是不是都处理到了，全凭模型自觉，没有保证；
- 进程中途挂了，前面做完的部分全丢，只能从头再来。

前两个问题正是 PTC 发布时指出的：中间结果占满上下文，每次调用多一轮推理。到了分派子 Agent 时更严重，因为一次子 Agent 调用本身就是多轮推理。

反过来，如果在后台代码里直接手写循环调 Agent，流程虽然确定了，但并发控制、进度保存、中断恢复、取消、追溯每个结果的来源，每个任务都得自己重写一遍。

PAC 的做法就是把流程交给代码，把判断交给 Agent，把执行上的脏活全部收进通用的运行时里。

## 写出来是什么样

上面那个文档核查任务写成 PAC 脚本如下：

```python
# 产品文档和知识库的一致性核查
WORKFLOW = workflow(name = "doc_consistency", concurrency = 8, as_user = "doc-audit")

FACTS = {
    "type": "object",
    "properties": {
        "facts": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "subject": {"type": "string"},     # 对象，如“电池更换”
                    "condition": {"type": "string"},   # 条件，如“2024 款，标准版”
                    "claim": {"type": "string"},       # 说法
                    "quote": {"type": "string"},       # 原文摘录
                },
                "required": ["subject", "condition", "claim", "quote"],
            },
        },
    },
    "required": ["facts"],
}

EXTRACTOR = {
    "name": "提取事实",
    "instructions": "读这一页文档，抽出可以核对的事实：数值和规格、操作步骤、适用范围。每条写清对象、条件和说法，附原文摘录。",
    "tools": ["read_document"],
    "output_schema": FACTS,
}

CHECKER = {
    "name": "核对",
    "instructions": "在知识库里查找和这条事实有关的文章，判断说法是否一致。条件不同不算冲突。判 conflict 时写出证据原文和出处。",
    "tools": ["search", "read_document"],
    "output_schema": {
        "type": "object",
        "properties": {
            "status": {"enum": ["consistent", "not_found", "conflict"]},
            "evidence": {"type": "array", "items": {"type": "object"}},
            "reason": {"type": "string"},
        },
        "required": ["status", "reason"],
    },
}

REVIEWER = {
    "name": "复核",
    "instructions": "复核一条“文档和知识库不一致”的判断，设法推翻它：两边是否同一对象、同一条件，证据是否已经过时。",
    "tools": ["read_document"],
    "output_schema": {
        "type": "object",
        "properties": {
            "verdict": {"enum": ["confirmed", "refuted"]},
            "reason": {"type": "string"},
        },
        "required": ["verdict", "reason"],
    },
}

def squash(s):
    return "".join(s.split())

def check(fact):
    r = agent(CHECKER, fact, on_error = "return")
    if r["error"]:
        return {"fact": fact, "result": "failed", "reason": r["error"]["message"]}
    if r["output"]["status"] != "conflict":
        return {"fact": fact, "result": r["output"]["status"]}

    # 复核只看两边的原文，不看核对的推理过程
    evidence = r["output"]["evidence"]
    review = agent(REVIEWER, {"fact": fact, "evidence": evidence})["output"]
    if review["verdict"] == "refuted":
        return {"fact": fact, "result": "refuted", "reason": review["reason"]}
    return {"fact": fact, "result": "conflict", "evidence": evidence, "session": r["session"]}

def process_page(page):
    r = agent(EXTRACTOR, page)
    text = squash(tool("read_document", {"id": page["id"]})["text"])
    if [f for f in r["output"]["facts"] if squash(f["quote"]) not in text]:
        # 有摘录在原文里找不到：在原来的会话里让它改正，它读过的内容都还在上下文里
        r = agent(EXTRACTOR, "有几条事实的摘录在原文里找不到，请核对后重新提交全部事实。", session = r["session"])
    facts = [f for f in r["output"]["facts"] if squash(f["quote"]) in text]
    return map(facts, check)

def main(params):
    pages = tool("list_pages", {"root": params["root"]})
    per_page = map(pages, process_page)   # 每一项是这一页各条事实的核对结果
    results = [x for page in per_page if page for x in page if x]
    conflicts = [x for x in results if x["result"] == "conflict"]
    for c in conflicts:
        tool("create_issue", c)
    return {"pages": len(pages), "checked": len(results), "conflicts": len(conflicts)}
```

代码负责遍历、核对摘录、筛选；Agent 负责读文档和判断。跑这段脚本时：

- 各页并行处理；每一页抽完事实，马上并行核对这一页的事实，全程同时在跑的 Agent 不超过 8 个。
- 某条事实的核对失败了，脚本把它记成 `failed` 接着处理别的；复核失败了，那一项结果是 `None`，在 `main` 里被滤掉。
- 进程中途挂了，换一个进程接着跑，已经做完的页和事实不再重做。
- `create_issue` 按调用键去重，重放时不会开出第二张工单。
- 每个冲突都带着核对会话的引用，可以回头查看 Agent 当时查了什么、怎么判断的。

## 和 MCP、ACP、PTC、Temporal 的关系

把 PAC 放进现有的技术方案里看，各自管的是不同层面的事：

- **MCP** 规定模型怎样发现和调用外部的工具与数据。PAC 脚本里调用的工具可以来自 MCP 服务器。
- **Zed ACP（Agent Client Protocol）** 规定编辑器怎样和编码 Agent 通信。它管的是人和 Agent 之间的界面，PAC 管的是程序和 Agent 之间的调用。
- **PTC / Cloudflare Code Mode** 让模型写一段代码调用工具，中间结果留在代码里，只有最终结果回到上下文，用一段代码代替多轮推理。PAC 沿用这个思路，把被调用的对象从工具扩展到 Agent。
- **持久执行系统（如 Temporal）** 记录每一步，中断后重放。Agent 调用慢、花费高，一次运行可能持续几个小时，所以 PAC 用同样的做法保证能接着跑。

## 为什么脚本语言选了 Starlark

既然中断恢复靠的是“从头重跑一遍脚本、做过的步骤直接返回记录”，脚本语言就必须满足一个前提：**只要前面的返回值不变，重跑时走过的每一步就必须完全一样。**

脚本用 Starlark 写。Starlark 是 Bazel 的配置语言，语法是 Python 的子集，选它有三个原因：

- **确定。** 没有文件、网络、时钟、随机数；dict 按插入顺序遍历；模块顶层的值在执行完后冻结，之后不能再修改。同样的输入，执行结果一定相同，后面的重放全靠这一点。
- **封闭。** 脚本能接触外部的途径只有宿主提供的函数。宿主不给的能力，脚本拿不到。这让模型当场写的脚本也能放心运行。
- **模型写得好。** 语法接近 Python，模型见过大量这样的代码。

脚本顶层只声明 `WORKFLOW = workflow(name, concurrency, max_runs, as_user)` 和常量、agent card 等纯计算；真正的入口是 `def main(params)`，参数、返回值、原语的输入输出全部是 JSON 值。原语只能在 `main` 和它调用的函数里用，这样发起运行时先跑一遍顶层读出 `WORKFLOW`，不会产生任何外部调用。

## 四个原语

PAC 一共只有四个原语：`agent`、`llm`、`tool` 和 `map`。

### `agent(card, input, session=None)`

`card` 是一个描述子 Agent 的字典，只写任务本身需要的东西：显示名 `name`、系统提示 `instructions`、能用的工具 `tools`、可选的技能 `skills`、可选的结构化结果 `output_schema`，以及 `model`、`max_steps`、`timeout_seconds`。怎么把 card 变成一个能跑的 Agent（选哪个模型连接、工具怎么实现、技能怎么加载），全由宿主决定。

这里有两个解决实际痛点的设计：

**怎么拿结构化结果。** 就像前面说的，很多人在写 workflow 时还在 prompt 里求模型输出 JSON、再手写一堆清洗代码。在 PAC 里，只要 card 写了 `output_schema`，宿主就会给 Agent 挂一个提交结果的工具，参数格式就是这个 schema。Agent 每次调用它提交，宿主都当场按 schema 校验，不合格就把错误返回给它，让它改了重交。返回值里的 `output` 取最后一次合格的提交；Agent 结束时还没有合格提交，这一步就算失败。用提交工具，而不去解析最后的回答，是因为 Agent 会跑很多步、调很多工具——提交工具让“交结果”变成一个明确的动作，校验发生在 Agent 还在运行的时候，它可以带着自己的上下文把格式错误改对。

**会话引用 `session`。** `agent(...)` 返回 `{"output": ..., "session": ...}`，里面的 `session` 引用有两个用途：

- **继续对话**：`agent(card, input, session = ref)` 把新消息发进刚才那个会话，Agent 之前读过、查过的内容都还在上下文里。前面例子里，代码发现摘录对不上原文，就直接顺着原会话让提取 Agent 改正。继续对话时 card 必须和建会话时相同，且同一个会话同一时间只能有一个步骤在用。
- **追溯来源**：把引用和业务结果存在一起，之后可以从结果直接跳回产生它的 Agent 会话，查看完整的推理和工具调用。

### `llm(prompt, input, schema=None)`

用于不需要工具的单次判断，如分类、打分、格式转换。给了 `schema` 时，输出同样要通过校验；不通过就把错误交给模型重新输出，仍不合格则这一步失败。

### `tool(name, args)`

调用宿主提供的工具（可以来自 MCP 服务器）。每个工具声明自己是**只读**、**幂等**还是**不幂等**，对应 MCP 工具注解里的 `readOnlyHint`、`idempotentHint`，供重放时判断能不能重复执行。

### `map(items, fn, shared=None)`

对列表里的每一项并行执行 `fn(item)`（给了 `shared` 时执行 `fn(item, shared)`），返回和 `items` 等长、同顺序的列表。

- `fn` 必须是模块顶层用 `def` 定义的函数，不能是 lambda 或函数里定义的函数。
- 某一项失败，这一项的结果是 `None`，其他项照常执行。
- `map` 可以嵌套：`fn` 里可以再调 `map`。例子里，外层按页并行，内层按事实并行。
- 因为 `fn` 是顶层函数，拿不到调用方的局部变量，各项共用的只读数据通过 `shared` 传入。`shared` 只在 `map` 这一步记一次，不复制进每一项的记录。

## 记录与重放

每次调用 `agent`、`llm`、`tool`，以及 `map` 的每一项，都是一个步骤。每个步骤有一条路径，由它在代码里的调用位置决定：

- `main/agent#2`：`main` 里第 2 次调用 `agent`；
- `main/map#1`：`main` 里第 1 次调用 `map`；`main/map#1[3]`：它的第 3 项（从 0 起）；
- `main/map#1[3]/agent#1`：这一项里第 1 次调用 `agent`；
- `main/map#1[3]/map#1[5]/agent#1`：嵌套的 `map` 继续往下拼。

计数在每一项内部独立进行。不管各项按什么顺序执行、哪一项先完成，同一个调用的路径都一样。

发起运行时会保存当时的脚本全文，之后的执行和恢复都用这份脚本，改了仓库里的脚本不影响正在跑的运行。每个步骤记一行：路径、输入的哈希、状态（成功 / 失败 / 未结束）、输出或错误，以及 `agent` 步骤的会话引用。

进程中断后，另一个执行器接手，用保存的脚本从头执行 `main`。每到一个步骤，先查它的记录：

- 记录是**成功**且输入哈希相同：不执行，直接返回记录里的输出（`map` 的某一项成功时，整项直接返回，里面的子步骤都不用再看）；
- 记录是**失败**且输入哈希相同：不执行，按记录的错误处理，和第一次一样；
- 记录是**未结束**，或没有记录：执行这一步；
- **输入哈希不同**：整次运行直接失败。

为什么第二次执行 `main` 一定会按同样的顺序、带着同样的输入走到同样的步骤？因为每个步骤的输入都由运行参数和前面步骤的输出算出来，而前面步骤的输出在重放时从记录里取，和第一次完全相同；Starlark 没有时钟、随机数和文件等外部变化源；`map` 的各项只共享冻结的模块级数据，各自计数独立；而且原语的返回值在交给脚本和写进记录之前都先做规范化（dict 的键排序），存储层改变键的顺序也不会让脚本走出不同的分支。一旦输入哈希不一致，说明确定性前提被破坏了，只能让整次运行失败。

重放“未结束”的步骤时，有两件事要额外处理：

一是**在已有会话里继续的 `agent` 步骤**。新建会话的 `agent` 步骤重跑时再建一个新会话即可；但在已有会话里继续的步骤，重跑前要先把会话恢复到这一步开始时的位置——步骤开始时记下会话当时的位置，重跑前删掉这个位置之后的内容，否则会话里会留着上一次执行到一半的消息和工具调用。恢复的最小单位是一次调用，执行到一半的 Agent 会从头再跑一次。

二是**有副作用的工具**。一个工具已经生效（比如工单已经建好），而步骤还没记成成功进程就中断了，重放时这个工具会被再调一次。为此，每次工具调用都带一个固定的**调用键**（运行 id 加步骤路径）：只读工具重复执行没有影响；幂等工具（如例子里的 `create_issue`）按调用键去重，不会产生重复效果；不幂等工具在重放时一旦遇到未结束的步骤，不再执行，直接记为失败交给人判断。

## 出错处理与并发

错误分两层：

- **步骤级错误**（Agent 超时、没有提交合格结果、运行出错、工具报错、模型输出不符合 schema）：默认抛出。在 `map` 的某一项里，这一项结果为 `None`，其他项照常；在 `main` 里，整次运行失败。
- **运行级错误**（取消、输入哈希不一致、执行器失去租约、存储暂时不可用）：立即停止整次运行，在跑的 Agent 全部中断，脚本接不住。取消记为已取消，输入哈希不一致记为失败；失去租约和存储不可用按进程崩溃处理，不写结束状态，等下一个执行器接手重放。

因为 Starlark 没有异常处理，脚本如果要自己处理步骤级失败，可以在调用 `agent`、`llm`、`tool` 时加上 `on_error = "return"`。加上后步骤失败不再抛出，返回值会带上 `error` 字段：成功时为 `None`，失败时是 `{"type", "message"}`（`type` 取 `timeout`、`no_result`、`agent_error`、`tool_error`、`invalid_output`）。这一步在记录里仍然记为失败，重放时按记录把同一个错误交给脚本。脚本要重试就自己再调一次——第二次调用是一个新步骤，有自己的记录，PAC 不会在底下偷偷自动重试失败的步骤。

并发和执行器调度上：

- **并发上限**：`WORKFLOW` 的 `concurrency` 限制一次运行里同时在跑的 `agent` 和 `llm` 调用总数，各层 `map` 共用。调用先占到名额再开始记这一步，结束后释放名额，所以步骤记录的耗时不含排队时间。名额只在 `agent` 和 `llm` 执行期间占用，等子项的 `map` 不占，嵌套的 `map` 不会因为名额互相等待。
- **运行数上限**：`max_runs` 限制同一个工作流同时在跑的运行数。
- **租约与取消**：持久运行提交后进入队列，执行器认领时拿到租约并定期续租，每次写记录都在同一事务里确认租约仍属于自己。执行器挂了，租约过期，别的执行器认领后重放；旧执行器即使恢复过来也写不进任何数据，不会覆盖接手方的记录。执行器正常停机时主动放掉租约，别的执行器可以马上接手。取消请求在续租时被读到，执行器随即中断在跑的 Agent，不再开始新步骤。

## 两种运行方式

脚本可以由两种角色来写，共用同一套语言和原语：

- **持久运行**：开发者写好放进仓库，经过代码审查，由业务代码或接口提交，执行器认领后运行。每一步都存进数据库，中断后重放，身份按脚本里声明的 `as_user` 执行。
- **一次性运行**：会话里的 Agent 当场写、当场调一个运行脚本的工具，在这次工具调用里同步跑完，把结果作为工具返回值交回给这个 Agent。

一次性运行的步骤记录只存内存：它只活在一次工具调用期间，进程中断时，发起它的那一轮对话本身也中断了，持久化的记录没有人来接着用。比如会话里的 Agent 要并行读 20 篇文章、每篇提炼一句结论，就可以当场写一段脚本 `map` 20 个子 Agent，只把 20 句结论拿回自己的上下文。

因为一次性脚本是模型当场写的，PAC 必须保证它能做的事不超出写它的那个 Agent：

- 身份固定继承当前会话的用户，脚本不能指定；
- `tool()` 只能调只读工具，因为脚本可以在循环里成批调用，成批的写操作没有模型逐条看过；
- 子 Agent 的工具和技能只能从发起会话的 Agent 已有的工具和技能里选，超出的部分在建子 Agent 时直接拒绝；
- 子 Agent 不能再嵌套运行一次性脚本；
- 宿主限制总时长和调用次数。

## PAC 和业务的分工

PAC 只管执行：脚本、原语、步骤记录与重放、并发、取消、以及运行和步骤的查询。因为每一步都记了记录，运行中最常问的观测问题——每个 `map` 跑到哪了、某个结果是哪个 Agent 会话怎么算出来的、每个 Agent 花了多少耗时和 token——直接查步骤记录就能回答。

而以下三件事留给业务自己负责：

- **什么时候发起运行、用什么参数。**
- **结果存在哪里。** PAC 不提供通用的业务结果存储。结果长什么样只有业务知道，业务建自己的表、按查询需要建索引，再提供专属工具给脚本调用写入（可限定只有特定工作流能调）。
- **运行结束后的收尾。** 运行结束（成功、失败、取消）时，PAC 调用业务注册的回调。运行级的错误脚本处理不了，业务状态靠这个回调收尾。

我们在内部用持久运行做文档核查、每日记忆整理、客服来电质检和评测。后三项原来各自有一套执行和恢复的代码，迁到 PAC 后全都删掉了。
