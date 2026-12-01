---
id: "22685061"
slug: "grok-build-04-tool-list-and-subagents"
title: "Grok Build 是如何工作的（四）：工具表的决定和 sub agents 调度"
date: "2026-08-25 21:54"
dateISO: "2026-08-25T21:54:00+08:00"
publishedUTC: "2026-08-25T13:54:00Z"
author: "tokamak9000"
sourceUrl: "https://www.cnblogs.com/tokamak9000/p/22685061"
excerpt: "Grok Build 是如何工作的（四）：工具表与子 session 上一章说明了 compact 和四类减负。第二章说明过：每次模型调用都会在请求的 tools 字段里放一份客户端 tool 定义，这份定义不写入历史正文。 本章写三部分： 工具清单的确定方式，以及组装顺序。 终端命令的等待时间，以"
summary: "Details how Grok Build resolves and orders client tool lists from Agent definitions, manages foreground/background terminal commands, and creates, queues, awaits, and cancels sub-sessions (spawn_subagent, workflow, /goal)."
tags:
  - "Grok Build"
  - "Agent Harness"
  - "Tool Registry"
  - "Subagents"
  - "Terminal"
series:
  id: "grok-build"
  title: "Grok Build 是如何工作的"
  part: 4
  total: 4
readingTimeMinutes: 22
charCount: 15214
cjkCharCount: 7644
enWordCount: 927
sourceStats:
  views: 63
  comments: 0
  diggs: 0
images:
  - path: "../assets/images/post-22685061-img-1.png"
    alt: "tool-list-assembly.drawio"
    width: 1415
    height: 1343
---

# Grok Build 是如何工作的（四）：工具表与子 session

上一章说明了 compact 和四类减负。第二章说明过：每次模型调用都会在请求的 `tools` 字段里放一份客户端 tool 定义，这份定义不写入历史正文。

本章写三部分：

1. 工具清单的确定方式，以及组装顺序。
2. 终端命令的等待时间，以及进程结束后的完成通知。
3. 子 session 的创建、排队、取消，以及结果交给父 session 的方式。

`spawn_subagent`、`workflow` 和 `/goal` 都会创建子 session。创建方式不同，子 session 是否计入并发上限就不同，结束结果是否交给父 session 的模型也不同。第 4 节的表写出了每种方式的规则。

> Copiloted by Grok Build.

术语：

| 词 | 含义 |
| --- | --- |
| Agent 定义 | 一份有名字的模板。模板里有系统提示，也有一份工具清单。启动主 session 的时候按这个名字选用。创建子 session 的时候也按这个名字选用 |
| 子 session | 在父 session 之外另行启动的一份 session。它有自己的 ChatState，也有自己的 L1、L2、L3。通常由父 session 里的模型调用 `spawn_subagent` 来创建。`workflow` 和 `/goal` 也会创建子 session。创建方式不同，结束结果会不会交给父 session 的模型也不同 |

## 1. 工具清单由 Agent 定义决定

Agent 定义是一份模板。模板里的核心内容是系统提示，以及一份工具清单。系统里有多份内置的 Agent 定义。模型调用 `spawn_subagent` 的时候，参数说明里可以直接选用的只有三份：`general-purpose`、`explore`、`plan`。其余内置定义可以按名字解析到。`spawn_subagent` 的参数说明里不会列出它们。

没有设置环境变量 `GROK_AGENT`，配置里也没有 `[agent] name` 的时候，主 session 使用的 Agent 定义是 `grok-build-plan`。`grok-build` 是另一份内置定义。在启动参数或配置里把 Agent 名字指定成 `grok-build` 的时候，主 session 会使用这一份定义。

用户可以自己写 Agent 定义。文件是 markdown，文件开头要有 YAML frontmatter。定义的名字取 frontmatter 里的 `name`。查找这个文件的时候，读取的路径是 `{目录}/{name}.md`。

查找范围：

| 范围 | 路径 |
| --- | --- |
| 项目 | 从当前工作目录向上，直到 git 根目录。每一层查找 `.grok/agents/`，也查找同一层的 `.claude/agents/` |
| 用户 | `~/.grok/agents/`。环境变量 `GROK_HOME` 指向别的目录的时候，再查找 `$GROK_HOME/agents`。原来的 `~/.grok/agents/` 仍然在查找范围内。另外查找 `~/.claude/agents/` |
| 打包 | `$GROK_HOME/bundled/agents/`。`GROK_HOME` 指向别的目录的时候，`~/.grok/bundled/agents/` 也在查找范围内 |

查找一份 Agent 定义的时候，按下面的顺序：

1. 项目目录里的配置文件
2. 内置的配置
3. 用户目录
4. 打包目录
5. plugin

遇到同名的 Agent 定义配置文件的时候，项目文件会覆盖内置的配置文件。用户目录和打包目录里的同名文件不会覆盖内置的配置文件。

已经启用的 plugin 也可以提供 Agent 定义。使用 plugin 提供的定义来创建子 session 的时候，`subagent_type` 写成 `插件名:name`。冒号后面的 `name` 仍然是 frontmatter 里的 `name`。

每份定义自带一份基线工具清单。下面列出本章会用到的四份定义。

| 名字 | 什么时候使用 | 基线工具清单 |
| --- | --- | --- |
| `grok-build-plan` | 没有另行指定 Agent 定义的时候，主 session 使用这一份 | 有终端命令、读文件、修改文件、`spawn_subagent`、`get_command_or_subagent_output`、`kill_command_or_subagent`、定时任务、`monitor`、`search_tool`、`use_tool`、`update_goal`、`workflow`、`enter_plan_mode`、`exit_plan_mode`、向用户提问。没有 `wait_commands_or_subagents` |
| `general-purpose` | `spawn_subagent` 没有填写 `subagent_type` 的时候，使用这一份 | 有终端命令、读文件、修改文件、`spawn_subagent`、`get_command_or_subagent_output`、`wait_commands_or_subagents`、`kill_command_or_subagent`、定时任务、`monitor`、`search_tool`、`use_tool`、`update_goal`。没有 `workflow`，没有进入和退出 plan mode 的工具，也没有向用户提问 |
| `explore` | 创建子 session、用来查看代码库的时候，使用这一份 | 有读文件、列目录、搜索。没有终端命令，也没有修改文件的工具 |
| `plan` | 创建子 session、用来写实现计划的时候，使用这一份 | 有读文件、列目录、搜索、待办列表。没有终端命令，也没有修改文件的工具 |

会话启动的时候，还会按本机的功能开关，在基线清单上追加工具，或者从清单里删除工具。

| 条件 | 清单上的变化 |
| --- | --- |
| memory、网页搜索、`web_fetch`、lsp、图像生成这几项功能打开 | 对应的工具出现在清单里。`explore` 和 `plan` 也会加上这些已经打开的工具 |
| 基线里没有修改文件的工具 | 功能开关不会加入终端命令，也不会加入修改文件的工具 |
| 清单里已经有修改文件的工具 | 追加 `write` |
| `workflows` 打开。这是默认 | 删除 `update_goal`。`workflow` 留在清单里 |
| `workflows` 关掉 | 删除 `workflow`。`update_goal` 留在清单里 |
| 主 session 使用 `grok-build` 这一族。`grok-build-plan` 属于这一族 | 加上 `send_feedback` |

创建子 session 的时候，模型在 `subagent_type` 里写 Agent 定义的名字。这个参数的默认值是 `general-purpose`。此时使用的就是上面这一份定义。

## 2. 工具清单的组装顺序

启动主 session 或者子 session 的时候，按下面的顺序得到这一份 session 的内置工具清单。之后每一次模型调用，都会把当时的这份内置清单放进请求的 `tools` 字段。MCP 工具不放进这个字段。

![tool-list-assembly.drawio](../assets/images/post-22685061-img-1.png)

上图左侧是这 5 步。右下角是 MCP。MCP 注册在 session 上，不写入 `tools`。每一步的规则写在下面。

1. **取出基线清单。** 按这一次选中的 Agent 定义，取出它的基线工具清单。
2. **按功能开关追加或删除工具。** 上一节的表写了 memory、网页搜索、`web_fetch`、lsp、图像生成，也写了 `workflows` 和 `send_feedback`。子 session 执行到这一步的时候，清单里没有向用户提问，没有 `send_feedback`，也没有 `workflow`。
3. **应用允许名单和禁止名单。** 这里包括 Agent 定义里的 `tools` 和 `disallowedTools`，也包括这次启动命令上的 `--tools` 和 `--disallowed-tools`。
4. **写成模型看见的名字。** 这一步确定工具名、参数名、schema 和描述。
    - 终端命令的工具名是 `run_terminal_command`。它的后台参数名是 `background`。
    - 创建子 session 的工具名是 `spawn_subagent`。它的后台参数名也是 `background`。
    - 读取输出的工具名是 `get_command_or_subagent_output`。
    - 等待结束的工具名是 `wait_commands_or_subagents`。
    - 结束一条命令或一个子 session 的工具名是 `kill_command_or_subagent`。
5. **创建子 session 的时候，再从清单里删除一些工具。**

    默认的最大嵌套深度是 1。解析的时候先看环境变量 `GROK_SUBAGENTS_MAX_DEPTH`，然后看配置项 `[subagents] max_depth`，然后看远端设置。这三项都没有的时候，深度是 1。配置值小于 1 的时候，实际使用的深度是 1。

| 条件 | 清单上的变化 |
| --- | --- |
| 子 session 的深度已经到达这个上限 | 清单里没有 `spawn_subagent` |
| 清单里已经没有 `spawn_subagent`，也没有能够把进程放到后台运行的终端命令 | `get_command_or_subagent_output` 和 `kill_command_or_subagent` 一起删除 |
| 由 `workflow` 创建出来的子 session | 再删除定时任务的创建、列出和删除 |

`general-purpose` 的基线里仍有终端命令。所以 `get_command_or_subagent_output` 和 `kill_command_or_subagent` 会继续留在它的清单里。`explore` 和 `plan` 的基线里没有这两项。

进入 plan mode 之后，发给模型的 `tools` 字段仍然是上面这份内置清单。plan mode 不会从这份清单里删除工具。

MCP 服务器连接成功之后，它提供的工具会注册到这个 session 上。工具名的格式是 `服务器名__工具名`。模型先调用 `search_tool` 读取 schema，再调用 `use_tool` 执行。

这个名字如果和清单里已有工具的名字相同，已有的工具会留在清单里。这条 MCP 工具不会被注册。

MCP 服务器连接或者断开的时候，系统不会重新组装内置清单。基线里没有的终端命令和修改文件工具，也不会在这个时候被加进清单。

## 3. 终端命令

模型看见的工具名是 `run_terminal_command`。参数有 `command`、`description`、`timeout` 和 `background`。`timeout` 的单位是毫秒。`command` 和 `description` 是必填参数。

`background` 参数的默认值是 false。此时这次 tool call 会等待进程结束，或者等到本节后面给出的截止时刻。

`background` 写成 true 的时候，这一轮不会等待进程退出。`tool_result` 会马上带上任务 id，进程继续运行。`timeout` 不填的时候，这条后台进程不会按 120 秒结束。`timeout` 写成 0 的时候，同样不会按 120 秒结束。`timeout` 写成正数的时候，这个正数是这条后台进程的终止时限，最长 10 小时。这条后台进程还有一道 10 小时的寿命上限。计时从进程启动的那一刻开始。

### 前台命令的等待时间

生产配置里，前台命令超过等待时间之后会转入后台。这个行为由 `[toolset.bash] auto_background_on_timeout` 控制。解析的时候先看本地 toml，然后看远端设置。这两项都没有的时候，值是 true。

前台阻塞时间的上限默认是 15 秒。本地配置 `[toolset.bash] foreground_block_budget_ms` 写了值的时候，使用写进去的这个值。没有写的时候，再看环境变量 `GROK_FOREGROUND_BLOCK_BUDGET_MS`。环境变量也没有的时候，上限是 15 秒。

这两项都保持默认的时候，路径如下。

```mermaid
flowchart TD
  call["调用 run_terminal_command"] --> bg{"background 的值"}
  bg -->|"true"| now["马上返回任务 id，进程继续运行"]
  bg -->|"默认 false"| sw{"超时后转入后台"}
  sw -->|"默认打开"| wait["等到 timeout 和前台阻塞上限里更早的时刻。上限默认 15 秒"]
  wait --> left{"进程是否已经退出"}
  left -->|"已经退出"| ok["返回退出码和截断后的输出，没有任务 id"]
  left -->|"还在运行"| back["转入后台，timeout 换成 10 小时"]
  sw -->|"关掉"| kill["等到 timeout 后结束进程。先 SIGTERM，1 秒后 SIGKILL。tool_result 里没有任务 id"]
```

`timeout` 不填的时候，前台进程自己的终止时限是 120 秒。这个 120 秒会和前台阻塞上限比较。默认的比较结果是 15 秒。模型把 `timeout` 写成大于 15 秒的时候，这一轮的等待时间仍然是 15 秒。写成小于 15 秒的时候，这一轮会等到这个 `timeout`，然后把进程转入后台。

进程还在运行的时候，会转入后台。转入后台的时候，原来的 `timeout` 会被换成 10 小时。计时从进程启动的那一刻开始。这一轮的 `tool_result` 会带上任务 id。

| 条件 | 行为 |
| --- | --- |
| 模型把 `timeout` 写成比前台阻塞上限更短 | 这一轮等到这个 `timeout`，然后把进程转入后台 |
| 前台阻塞上限配置成 `0` | 这一轮等到 `timeout` 再把进程转入后台。`timeout` 不填的时候，等到 120 秒 |
| 超时转入后台这个开关关掉 | 没有上面那道 15 秒的阻塞上限。等到 `timeout`，进程仍然没有退出，就结束这个进程。先发送 SIGTERM，1 秒之后发送 SIGKILL。`tool_result` 按超时返回，里面没有任务 id。前台等待还有一道额外的时间上限，默认是 300 秒 |

生产安装里，模型可以填写的 `timeout` 最长是 10 小时。这一轮实际等待的时间，仍然由上面的前台阻塞上限决定。

前台进程在时限之内结束的时候，`tool_result` 里有退出码，也有截断之后的输出。运行的时候，输出会按字符数截断。默认保留 20000 个字符。截断之后保留文首和文尾。完整输出写在这次调用的日志文件里。`tool_result` 里带有这个文件的路径。这次返回里没有任务 id。工具描述里的句子写的是：输出超过 40000 个字符会截断。运行时实际使用的截断长度是 20000 个字符。

用户按下停止的时候，前台进程会被 SIGKILL 结束。

### 等待期间把前台进程转入后台

下面两种情况会把还在运行的前台进程转入后台。进程不会停止。这一轮的 `tool_result` 会带上任务 id。之后这条进程按后台进程的规则处理。

- 用户在 TUI 里把这个进程转入后台。默认按键是 Ctrl+B。
- 用户用 send-now 发出下一条消息。send-now 会先取消当前这一轮，再发送这条消息。还在运行的前台进程会被转入后台。

下一条用户消息的默认处理方式由 `[ui].follow_up_behavior` 决定，默认值是 `queue`。此时这条消息会排进队列。当前这一轮继续等待。前台进程继续在前台运行。

把 `[ui].follow_up_behavior` 写成 `steer`，并且当前这一轮正在等待这条命令的时候，下一条消息会按 send-now 处理。goal 的状态是进行中的时候，这条 send-now 不会取消当前这一轮。这条消息会插入到当前这一轮里。

### 后台进程的结束条件

后台进程按下面的条件结束。

| 条件 | 结束方式 |
| --- | --- |
| `background` 写成 true，并且 `timeout` 是正数 | 到达这个 `timeout` 后结束，最长 10 小时 |
| `timeout` 不填 | 不按 120 秒结束 |
| `timeout` 写成 0 | 不按 120 秒结束 |
| 显式放到后台，或者超时之后转入后台 | 另有一道 10 小时的寿命上限。到达这个时间之后，先发送 SIGTERM，随后发送 SIGKILL |
| 输出文件达到体积上限。默认是 5 GiB | 进程被结束 |

读取一条已经在后台运行的命令的输出，使用 `get_command_or_subagent_output`。等待它结束，使用 `wait_commands_or_subagents`。结束它，使用 `kill_command_or_subagent`。`kill_command_or_subagent` 作用在终端进程上的时候，先发送 SIGTERM，1 秒之后发送 SIGKILL。

默认主 session 的基线清单里没有 `wait_commands_or_subagents`。`general-purpose` 的基线清单里有这一项。默认主 session 和 `general-purpose` 都有 `get_command_or_subagent_output` 和 `kill_command_or_subagent`。

### 进程结束后的完成通知

进程结束之后，完成消息会进入 L1 的待处理队列。先转入后台、后来才退出的进程，它的完成消息也会进入这个队列。队列最多保留 50 条。条数超出 50 的时候，队列会丢掉最旧的一条。

`features.auto_wake` 的默认值是打开。对应的环境变量是 `GROK_AUTO_WAKE`。

session 处于空闲，并且 auto-wake 是打开的时候，L1 会把队列里的消息合成一轮输入，交给 L2。这一轮的来源记为后台完成通知。goal 的状态对这一步的影响如下。

| goal 的状态 | session 空闲、auto-wake 打开的时候 |
| --- | --- |
| 进行中 | 这些完成消息不会被合成新的一轮 |
| 已完成 | 这些完成消息不会被合成新的一轮 |
| 暂停 | 仍会把完成消息合成一轮 |

用户的下一条 Prompt 先到达的时候，完成说明可以附在这条用户消息前面的 reminder 里。goal 的状态是进行中，或者是已完成的时候，完成说明仍可以附在 reminder 里。

## 4. 子 session 的创建、等待与结果

子 session 是在父 session 之外另行启动的一份 session。它有自己的 ChatState，有自己的 L1、L2、L3，也会自己做 compact。模型调用 `spawn_subagent` 的时候，新建出来的 ChatState 里没有父 session 的对话。父 session 的对话历史里会留下这次调用，以及对应的 `tool_result`。之后还可能写入一条完成提醒，或者写入一次自动唤醒。子 session 内部的工具调用不会写入父 session 的历史。

子 session 这个功能默认是打开的。

| 条件 | 这个功能 |
| --- | --- |
| 配置里没有 `[subagents]` 这一段 | 打开 |
| 配置里写了 `[subagents]` 这一段，但是没有写 `enabled` | 关掉。`enabled` 的值是 false |
| 环境变量 `GROK_SUBAGENTS=0` | 关掉 |
| 命令行参数 `--subagents` | 强制打开。优先级高于环境变量，也高于配置段 |

功能关掉之后，父 session 的工具清单里没有 `spawn_subagent`。

### 三种创建子 session 的方式

模型调用 `spawn_subagent` 会创建子 session。父 session 的模型调用 `workflow` 之后，脚本里也可以创建子 session。用户运行 `/goal` 的时候，产品代码会自己创建子 session，这次创建不经过 `spawn_subagent`。

同一个父 session 里，由 `spawn_subagent` 或 `/goal` 创建、并且还在运行的子 session，默认加在一起最多 32 个。`workflow` 创建的子 session 不计入这 32 个。它使用 `workflow` 自己的并发池。

| 发起方 | 什么情况下会创建 | 并发上限和结束结果 |
| --- | --- | --- |
| `spawn_subagent` | 父 session 的模型在 L3 发出这条 tool call | 计入上面的 32 个。子 session 结束之后，结果会交给父 session 的模型 |
| `workflow` | 父 session 的模型调用 `workflow`，脚本里再创建子 session | 不计入这 32 个。子 session 结束之后，结果不交给父 session 的模型 |
| `/goal` | 用户运行 `/goal` 的时候，由产品代码创建 | 计入这 32 个。子 session 结束之后，结果不交给父 session 的模型 |

### spawn_subagent 的参数

| 参数 | 默认值 | 作用 |
| --- | --- | --- |
| `prompt` | 必填，没有默认值 | 作为用户消息写入子 session |
| `description` | 必填，没有默认值 | 一段短说明。启动通知和完成结果里都会带上它 |
| `subagent_type` | `general-purpose` | 选择哪一份 Agent 定义。第 1 节列出了常用的四份，以及每份的基线工具清单 |
| `background` | true | 默认值是 true。此时 tool call 会在子 session id 分配完成之后返回这个 id，sub agent 异步运行。写成 false 的时候，这次调用会等待子 session 结束 |
| `isolation` | `none` | `none` 表示工作目录与父 session 相同。`worktree` 表示另外创建一份 git worktree |
| `cwd` | 可以不填 | 把工作目录指定成一个已经存在的目录 |
| `resume_from` | 可以不填 | 接续一个已经结束的子 session。空字符串、`null`、`none`、`undefined` 都按没有填写这个参数处理 |
| `model` | 父 session 当前使用的模型 | 指定子 session 使用的模型。填写了 `resume_from` 的时候，系统不使用调用参数里的这个值 |

`cwd` 有下面几条规则。

- 填写了 `cwd`，并且这次调用没有写 `resume_from` 的时候，这个路径必须是一个已经存在的目录。
- `cwd` 和 `isolation=worktree` 同时指向一个已经存在的目录，这次调用会失败。
- 这个路径不存在，同时又写了 `worktree` 的时候，这次调用会忽略 `cwd`，改为按 worktree 创建目录。
- 填写了 `resume_from` 的时候，系统不使用 `cwd`。

`model` 按下面的顺序解析。

1. 调用参数里的模型名
2. `[subagents.models]` 里按类型写的名字
3. Agent 定义上的模型
4. 父 session 当前使用的模型

调用参数里的名字不在模型目录中的时候，这次调用会失败，并且不会返回子 session id。`resume_from` 会继续使用来源 session 当时使用的模型。那个模型已经不在目录里的时候，这次接续会失败。

来源 session 要同时满足下面三条。其中一条不成立的时候，这次调用会失败。来源 session 还在运行，或者还在并发队列里的时候，这次调用也会失败。

- 已经结束
- 属于当前这个父 session
- `subagent_type` 与这次调用相同

接续成功之后：

- 系统提示和工具清单会按当前的 Agent 定义重新生成。对话历史会从来源 session 接下去。
- 工作目录继续使用来源 session 的目录。来源 session 有 worktree 的时候，继续使用那份 worktree。
- worktree 的目录已经不在，并且留有快照的时候，会按快照把目录重建出来。
- 目录已经不在，并且没有快照的时候，改为使用与父 session 相同的目录。

### 子 session 启动之后能读到的内容

1. 一份新的 ChatState。里面没有父 session 的对话。写了 `resume_from` 的时候，对话历史从来源 session 接下去。
2. 系统提示按选中的 Agent 定义生成。
3. 项目说明（包括 `AGENTS.md`）按子 session 的工作目录去发现。发现到的全文会写入对话。发现规则和主 session 相同。`spawn_subagent` 的工具说明里写的是：子 session 收到的是压缩之后的项目说明。实际写入对话的是发现到的全文。
4. 父 session 的 ChatState 不会复制给子 session。需要子 session 知道的事实，要写在 `prompt` 里。
5. `prompt` 作为用户消息交给子 session 的 L2。子 session 内部可以多次调用模型，也可以多次使用工具，直到这条 Prompt 对应的 L2 结束。
6. 工具清单按第 2 节的顺序组装。MCP、skills、向用户提问这三项的规则在下面这张表里。

| 项 | 行为 |
| --- | --- |
| MCP | 不放进 `tools` 字段。按 `mcpInheritance` 从父 session 当时已经连接的服务器里选择，供 `search_tool` 和 `use_tool` 使用 |
| skills | `general-purpose` 会继承父 session 当时已经发现的 skills 列表。`explore` 和 `plan` 不继承这份列表。这两份定义仍然会按子 session 自己的工作目录去发现 skills，除非定义里把 `discover_skills` 写成 false |
| 向用户提问 | 清单里没有这一项。`send_feedback` 也不在清单里 |

自定义的 Agent 定义可以用 YAML 字段 `mcpInheritance` 限制要继承的 MCP 服务器。

| 取值 | 行为 |
| --- | --- |
| `all`。不写这个字段的时候就是这个值 | 继承父 session 当时已经连接的全部服务器 |
| `none` | 不继承任何 MCP 服务器 |
| `named: [...]` | 只继承列出的名字 |
| `except: [...]` | 先继承全部服务器，再去掉列出的名字 |

内置的 Agent 定义都不写这个字段，所以按 `all` 处理。

子 session 的清单里没有 `enter_plan_mode`，也没有 `exit_plan_mode`。父 session 正处于 plan mode 的时候，父 session 仍然可以调用 `spawn_subagent`。清单里有修改文件工具的子 session 可以修改文件。`explore` 和 `plan` 的基线里没有修改文件的工具，也没有终端命令。

子 session 会自己做 compact。compact 的规则在上一章。

子 session 收到 HTTP 429 的时候，会先等待，再重试。默认最多重试 8 次。累计等待时间默认是 150 秒。重试次数的环境变量是 `GROK_SUBAGENT_RATE_LIMIT_MAX_ATTEMPTS`。主 session 不使用这一层等待。其它错误的重试和主 session 使用同一套规则。第二章写了主 session 的重试。

### 子 session 的启动步骤

1. 先检查深度。当前 session 的深度已经到达上限的时候，这次调用会失败，并且不会返回子 session id。默认的最大嵌套深度是 1。第 2 节第 5 步会因此从第一层子 session 的清单里删除 `spawn_subagent`。最大嵌套深度配置成 2 或者更大的时候，第一层子 session 才可以再创建子 session。
2. 然后检查参数。检查没有通过的时候，调用会失败，并且不会返回子 session id。
    - `subagent_type` 必须能解析到一份定义，并且没有被 `[subagents.toggle]` 关掉。
    - 写了 `cwd`，并且这次调用没有填写 `resume_from` 的时候，这个路径必须是一个已经存在的目录。
    - `cwd` 和 `isolation=worktree` 同时指向一个已经存在的目录，调用会失败。
    - 模型名不在模型目录里的时候，调用会失败。
3. 然后检查并发数量。

| 项 | 规则 |
| --- | --- |
| 计入上限的范围 | 同一个父 session 下面，由 `spawn_subagent` 或 `/goal` 创建、并且此刻还在运行的子 session |
| 上限 | 默认 32。解析的时候先看环境变量 `GROK_MAX_CONCURRENT_SUBAGENTS`，然后看配置项 `[subagents] max_concurrent`，然后看远端设置。这三项都没有的时候，上限是 32。这个上限最小是 1 |
| 达到上限 | 新的创建请求会排队。有一个计入上限的子 session 结束之后，系统才会启动队列里的下一个创建请求 |
| 达到上限后改为失败 | 环境变量 `GROK_SUBAGENT_LIMIT_BEHAVIOR` 设成 `fail` 的时候，直接失败，不再排队。配置里写成 `fail` 的时候，也是直接失败。这种失败发生在返回子 session id 之前 |
| `workflow` 创建的子 session | 不计入这 32 个 |

4. 按选中的 Agent 定义组装工具清单。组装顺序就是第 2 节的 5 步。MCP 和 skills 按上一小节的表处理。
5. 如果这次调用写了 `resume_from`，按上一小节的规则检查来源 session，并接续它的对话历史。
6. 确定工作目录。
    - `worktree` 创建成功的时候，新目录是当时工作区的一份拷贝，里面包括还没有提交的改动。子 session 在这份拷贝上修改文件。
    - `worktree` 创建失败的时候，子 session 改为使用与父 session 相同的目录，并且继续运行。
    - `isolation` 的值是 `none`，并且 `cwd` 是一个已经存在的目录的时候，工作目录就是 `cwd`。
    - 没有创建出 worktree，也没有可用的 `cwd` 的时候，工作目录是父 session 的目录。
7. 在一个新线程里启动子 session，把 `prompt` 交给它的 L2。

`background` 为 true 的时候，这一轮会等到创建请求被接受，并且子 session id 已经分配，然后返回这个 id。这一轮不会等子 session 真正开始运行。请求还在排队的时候，也会先返回子 session id。正在运行的数量降到上限以下之后，排队中的子 session 才会启动。类型、深度、`cwd`、模型这些检查如果失败，会在返回 id 之前报错。并发行为设成达到上限就失败的时候，也在返回 id 之前报错。

子 session id 已经返回之后，如果父 session 已经不存在，这次失败会写进日志。已经返回的 `tool_result` 不会被改写。

### spawn_subagent 的返回时机

`background` 参数的默认值是 true。此时 tool call 会在子 session id 分配完成之后返回这个 id，sub agent 异步运行。返回的文本里有这个 id，也说明之后可以用 `get_command_or_subagent_output` 读取输出。

终端命令的 `background` 默认值是 false。此时 tool call 会等待进程结束。

`spawn_subagent` 的 `background` 写成 false 的时候，这次 tool call 会等待子 session 结束。最长等待 600 秒。这个时间由环境变量 `GROK_SUBAGENT_AWAIT_BUDGET_MS` 控制。

| 条件 | 这次 `tool_result` |
| --- | --- |
| `background` 是 true。这是默认值 | 子 session id 分配完成之后返回这个 id。sub agent 异步运行 |
| `background` 是 false，并且子 session 在 600 秒内结束 | 返回结束结果。成功的时候，结果里有子 session 最后一段助手文本 |
| `background` 是 false，等到 600 秒子 session 仍在运行 | 改为只返回子 session id。sub agent 继续异步运行 |

这次调用如果正在等待，而子 session 还排在那 32 个并发上限的后面，排队花费的时间会计入这 600 秒。600 秒到达的时候，子 session 如果还在队列里，也会先返回 id。这条创建请求继续留在队列里。

返回文本的末尾，在下面的条件成立的时候，会再附上一句：`Do not only poll the child. Continue unfinished parent work now.`

用来判断的文本来自父 session 的 `chat_history.jsonl`。系统读取最近最多 12 条用户消息。带有 `synthetic_reason` 的合成消息不参与判断。一条用户消息都没有的时候，返回文本里不附上这一句。

参与匹配的是最新的一条用户消息，以及它前面最多 2 条用户消息。匹配之前先把文本转成小写，再看里面有没有词表中的片段。词表是固定的英文，其中有 `implement`、`pytest`、`cargo test`、`fix the`、`bug`、`unfinished`、`deploy`、`ci fail`、`still fail`。

这 3 条里任意一条包含词表中的片段，就会附上这一句。最新一条里含有 `while waiting` 或 `whilst waiting` 的时候，也会附上。

这次匹配不读取 todo 列表。只靠子 session 的 `description` 或 `prompt`，不会让这一句被附上。用户消息是中文，并且里面没有这些英文片段的时候，这一句不会附上。

### 等待期间的下一条用户消息

下一条用户消息到达的时候，当前这一轮和子 session 按下面的规则处理。

| 条件 | 行为 |
| --- | --- |
| 下一条用户消息按默认方式排进队列 | 这一轮继续等待。正在等待的那个子 session 继续运行。更早已经在后台运行的子 session 也继续运行 |
| `[ui].follow_up_behavior` 写成 `steer`，当前这一轮正在等待子 session，并且 goal 的状态是已完成、已暂停，或者当前没有 goal | 这一轮会被取消。正在等待的那个子 session 会改为在后台继续运行。更早已经在后台运行的子 session 继续运行 |
| `[ui].follow_up_behavior` 写成 `steer`，当前这一轮正在等待子 session，并且 goal 的状态是进行中 | 这条消息会插入到当前这一轮里。当前这一轮继续等待。正在等待的那个子 session 继续运行 |
| 用户按下停止，并且在选择里让子 session 继续运行。或者 `[ui].cancel_subagents_on_turn_cancel` 的值是 `always_continue` | 正在前台等待的那个子 session 会改为在后台继续运行。更早几轮已经在后台运行的子 session 继续运行 |

### 取消

`[ui].cancel_subagents_on_turn_cancel` 的默认值是询问。写成 `always_stop` 的时候，系统不会先询问。配置仍然是询问，并且本 session 里还有由 `spawn_subagent` 或 `/goal` 创建的子 session 在运行的时候，TUI 会先给出选择。

| 条件 | 取消范围 |
| --- | --- |
| 用户选择停止这些子 session，或者配置的值是 `always_stop` | 这个 session 里所有由 `spawn_subagent` 或 `/goal` 创建的子 session。包括更早几轮还在后台运行的，也包括还排在并发队列里的创建请求。不包括 `workflow` 创建的子 session |
| `kill_command_or_subagent` 的参数是一个子 session id | 这一个子 session。它当前的 L2 会被取消。它自己启动的后台终端进程会被结束 |
| 删除父 session | 它下面还在运行的子 session 会全部被取消。包括 `workflow` 创建的子 session |

用户选择停止，或者配置的值是 `always_stop` 的时候，下一轮开始之前，再次调用 `spawn_subagent` 会被拒绝。

### 子 session 结束之后交给父 session 的内容

```mermaid
flowchart TD
  fin["子 session 结束"] --> waiting{"父 session 是否还在这次调用里等待"}
  waiting -->|"还在前台等待"| front["结果写入这次 tool_result"]
  waiting -->|"background 为 true，或等待满 600 秒后改为后台"| later["结果不写入这次 tool_result"]
```

这张图只区分两条路径：结果写入这次 `tool_result`，或者不写入这次 `tool_result`。空文本的摘要、worktree 的路径，以及自动唤醒的条件，写在下面。

子 session 成功结束，并且父 session 还在前台等待的时候，父 session 收到的是从子 session 对话尾部取出的助手文本。这段文本是空的时候，系统会换成一句摘要。摘要里有工具调用次数，也有轮次。有 worktree 的时候，结果里会带上这份 worktree 的路径。文件改动还在那份 worktree 上。子 session 结束的时候，这些改动不会自动合并到父 session 的工作目录。

参数检查失败的时候，这一轮的 `tool_result` 是错误，并且不会返回子 session id。失败发生在子 session 启动之前。失败的情况有这些：

- 类型无法解析
- 这个类型已经被关掉
- 深度已经到达上限
- `cwd` 指向的目录不存在
- 模型名不在目录里
- `resume_from` 不合法

子 session 已经开始运行之后，前台等待拿到的结果是失败：`tool_result` 是错误。子 session 被取消的时候，`tool_result` 里会带上取消说明。正文是空的时候，系统会使用一句取消摘要。这句摘要里有工具调用次数，也有轮次。

`background` 使用默认值 true 的时候，或者前台等待满 600 秒、随后改为后台的时候，子 session 的结束结果不会从原来那次 tool call 里返回。父 session 处于空闲，并且下面的条件同时成立，会自动给父 session 新开一轮。这一轮把完成说明当作输入交给 L2。正文是子 session 最后一段助手文本。文本是空的时候，使用前面那句带有工具调用次数和轮次的摘要。控制这项行为的配置是 `features.auto_wake`，默认值是打开。

自动唤醒要同时满足这些条件：

- 子 session 是在后台结束的。前台先等待了 600 秒，然后才把这次调用改为后台的，子 session 结束的时候也满足这一条
- 子 session 没有被取消
- 子 session 没有被 `kill_command_or_subagent` 结束
- 这个结果还没有通过前台等待交给过父 session
- 父 session 的命令通道还开着
- 当前没有状态为进行中的 goal。状态是已完成或已暂停的时候，这一条成立。还没有 goal 的时候，这一条也成立

用户的下一条消息先到达的时候，完成说明会附在 reminder 里。这种情况下不会再另开一轮。goal 的状态是进行中的时候，这条 reminder 也不会附上。

| goal 的状态 | 子 session 的自动唤醒 | 子 session 的 reminder | 终端命令的完成通知 |
| --- | --- | --- | --- |
| 进行中 | 不会自动唤醒 | 不会附上 | 不会被合成新的一轮 |
| 已完成 | 可以自动唤醒 | 可以附上 | 不会被合成新的一轮 |
| 已暂停 | 可以自动唤醒 | 可以附上 | session 空闲，并且 auto-wake 打开的时候，会合成一轮 |
| 没有 goal | 可以自动唤醒 | 可以附上 | session 空闲，并且 auto-wake 打开的时候，会合成一轮 |

读取子 session 的输出，使用 `get_command_or_subagent_output`。等待子 session 结束，使用 `wait_commands_or_subagents`。后台终端进程也使用这两个工具。`get_command_or_subagent_output` 的 `timeout_ms` 大于 0 的时候，才会等待。这个参数不填的时候，只返回当前快照。写成 0 的时候，也只返回当前快照。要结束一个子 session，调用 `kill_command_or_subagent`。调用之后，这个子 session 当前的 L2 会被取消，它自己启动的后台终端进程也会被结束。
