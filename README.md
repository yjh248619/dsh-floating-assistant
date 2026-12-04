<h1 align="center">悬浮助手</h1>

<p align="center"><sub>悬浮助手 · for DeepSeek Harness · Windows</sub></p>

<p align="center">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-4d6bfe?style=flat-square">
  <img alt="dsh" src="https://img.shields.io/badge/dsh-bundle%20plugin-4d6bfe?style=flat-square">
  <img alt="platform" src="https://img.shields.io/badge/platform-Windows-4d6bfe?style=flat-square">
  <img alt="deps" src="https://img.shields.io/badge/runtime%20deps-none-4d6bfe?style=flat-square">
  <img alt="local build" src="https://img.shields.io/badge/build-0.9.17-4d6bfe?style=flat-square">
</p>

<p align="center">划词即问：在电脑上任意应用里选中文字，用 DeepSeek Harness 自己的模型解释、总结或翻译，或者在置顶卡里连续追问，结果落在可拖动、可缩放的浮窗里。<br>
Select text in any Windows app — the Harness model explains, summarizes, or translates it, or answers follow-up questions in an always-on-top card — in a native, draggable overlay.</p>

---

>  — 项目基于 [fyisgod/dsh-selection-tools](https://github.com/fyisgod/dsh-selection-tools)（MIT）扩展，
> 新增了总结能力、直连引擎与四段划词菜单，并修复了划词菜单偶发不弹、回答窗位置固定的问题。（本地改造版把朗读去掉、第四段改为「问一问」，见文末说明。）
> 原项目的版权与许可声明保留在 [LICENSE](LICENSE) 中。
>


> 🌐 **English** — an official-form DSH **bundle plugin** for Windows: select text in *any* app and explain, summarize, translate, or quote it into a conversation with DeepSeek Harness. The menu pops the moment you select — **selecting never touches your clipboard**: the selected text and its surrounding paragraph are read with UI Automation, and the clipboard (one injected Ctrl+C) is only used as a fallback *after* you click a menu item. The answer renders in a native GDI+ always-on-top window — no browser, no extra process, no runtime dependency. Quickstart:
> ```sh
> dsh plugin --profile web add "github:yjh248619/dsh-floating-assistant"
> ```
> Restart `dsh web` afterwards. The rest of this README is in Chinese.

## 它做什么

- **系统级划词**（主路径）：在**任何 Windows 应用**里拖选或双击选词 → 以选区右下角为锚点、第四象限弹出菜单（`解释` / `总结` / `翻译` / `问一问` 四段）→ 前三个弹出置顶悬浮窗流式作答；**「问一问」在选区旁开一张 DSH 置顶卡**，卡里可自由输入、连续追问，答案流式显示，**不再往 Claude/Codex 的输入框里注入任何文本**。
- **划词尽量不碰剪贴板**：菜单在手势落下的那一刻就弹（不再"先注入 Ctrl+C 取词、取到才弹"——那条路上取词失败就等于菜单呼不出来）；选中的文字留到**点菜单项时**才解析，先走 UI Automation 直接读选区，只有它读不到才注入一次 Ctrl+C 读剪贴板兜底。会在**弹菜单之前**碰剪贴板的情形有两类：应用对 UIA 完全说不出话（WPS 的 Qt 版这类），以及 UIA 只报出一个**空选区**——普通元素带 TextPattern 却报不出选区时不能就此下结论（WPS 的探针常常只命中功能区那样的无关文本控件，那里本来就没有选区），这两档都只能注入一次 Ctrl+C 来核实"这次手势到底有没有选中文字"（见下文），`DSH_SELECTION_CONFIRM=0` 可关掉。
- **一份选区只弹一次菜单**：菜单以任何方式收起（超时、Esc、点到别处、点了菜单项）之后，那份**旧选区还留在应用里也不会让菜单再冒出来**——只有重新划词（选出了新的一段）才会再弹。少了这条，"选中一次"之后就变成"到哪里拖菜单都会出来"。
- **菜单与回答窗口彼此独立、且可多窗并存**：划词菜单有显示时限（默认 **3.6 秒**），超时、按 Esc、或用**任意鼠标键**点到别处都会收起；回答窗口**只有手动关闭（标题栏 ✕）才会消失**——新划词不会动它。0.9.9 起每段划词各自开一扇回答窗：再选一段文字点别的动作，上一扇**原样保留**、互不覆盖（最多 4 扇，超了关最旧的那扇）。
- **标题栏六个按钮**（从右往左：关闭 / 复制 / 文件 / 追问 / 折叠 / 最小化到任务栏）：**复制**把回答写进剪贴板，页脚回执「已复制 / 复制失败」；没有内容可复制时按钮画成灰的；**追问**打开输入条，就同一段原文继续问（同一会话、上下文连续）；**折叠**（上/下箭头）把窗口收成一条标题带留在原地、不消失，再点一下展开；**最小化**（—）把窗口缩进 Windows 任务栏（任务栏按钮名「悬浮助手 · 问一问」），点它就能回来。
- **总结**：选中长段文字点「总结」，先用一句话给出核心结论，再分「要点」逐条列出关键信息；原文有明确结构（章节、列表、对话轮次）时保留大致层次再压缩。总结规则同样可在设置页改。
- **翻译会分情况给结果**（由翻译规则驱动，可改）：选中的是**词/短语**时按词典条目输出——**最佳翻译**、**音标**（英/美）、**其他翻译**（带词性与使用场景）、关键术语或缩写再给**术语说明**；选中的是**句子/段落**时先给整段译文，若句中出现关键术语、缩写或专有名词，再追加**关键术语**小节逐条解释。
- **自动带上上下文**（像知乎的划词解释）：手势落下后立刻用 UI Automation 读"选区 + 选区所在的那个段落"（一次读完），点解释/总结/翻译时连同上文一起交给模型，回答落在语境里而不是孤立地解释一个词；读不到（应用不暴露 UIA 文本）就安静降级为只送选区，再读不到才退到剪贴板。
- **页内划词**（保底路径）：同一套菜单/悬浮窗也注册在 DSH 的 `shell.overlay` 槽位里；系统级能力不可用时（没装 koffi、被显式关闭）自动接管，DSH 页面内划词照常可用。页内这条路同样"一份选区只弹一次"（用选区的起点/终点位置 + 文本当签名，`selectionchange` 一变就作废）。
- **设置页**：在 DSH 的「设置 → 划词工具」里改默认翻译语言、反向目标语言、解释/总结/翻译规则（直接进提示词）、回答风格与角色设定，以及三种动作各自使用的模型 + 推理等级；改完立即生效（存在 `DSH_HOME/dsh-floating-assistant.json`）。
- **两种回答引擎**（设置页 `engine` 切换）：
  - `direct`（默认，快）：插件直接用宿主的 `llm` 服务流式调一次模型，**不建 DSH 会话**。首字延迟约 1.2–1.3 秒、整段完成 1.5–4.5 秒，且是真流式（首字到达即渲染，实测一段 490 delta 均匀分布在 1.3–4.4 秒）。代价：没有系统提示、没有工具、划词记录不进侧栏，不能点进去追问。
  - `agent`（慢但可追问）：用 `ctx.agents` 跑一轮**真实会话回合**（同一套 agent loop、系统提示、工具、模型 route），每次划词都是一条全新会话，**跑完不归档**，会话出现在侧栏「未分组」里，可以点进去追问。代价是首字要等整轮跑完（4.3–5.5 秒）。
- **回答渲染**：系统级浮层用 GDI+ 自绘 markdown-lite（标题、列表、代码、引用、表格），**行内公式 `$...$` 与独立公式 `$$...$$` 会用 MathJax 排版成真正的数学字形**（分式、根号、上下标、矩阵都对），页内用官方 Markdown 原语渲染。
- **零额外进程、零浏览器**：系统级浮层是**伴生进程自己创建的原生 Win32 分层窗口 + GDI+ 自绘**——不需要 Edge/Chrome，不启动任何浏览器。颜色、圆角、图标都照 DSH 主题令牌取值。唯一的运行依赖是 `mathjax-full`（把 LaTeX 转成矢量路径，懒加载，首次约 0.4 秒，之后每条毫秒级并缓存）。

## 问一问：在任意应用里连续追问

1. 在 Codex、Claude、记事本、WPS 等任意应用里划词 → 菜单点 **问一问**。
2. 选区旁弹出一条**输入条**（系统 EDIT，中文输入法可用），预填默认问法；改成自己的问题，Enter 提交。
3. 旁边出现 **DSH 置顶卡**：编号引用块（`① 原文`）→ 你的问题 → 流式答案。全程**不往对方输入框写任何东西**；不过输入条会主动抢前台（否则打不了字），选完/提交后对方应用照常在前台。
4. 答完点标题栏的 **追问**（对话气泡图标），输入条再次出现；提交后走同一个 `sessionId`，上下文连续，卡片最多保留 `首轮 + 最近 4 次追问`（5 轮）。
5. 追问轮在正文里标「问 N」；**卡片按轮依次显示历史**（首轮答案 + 每轮问题与回答），不是只显示当前一轮。超过 5 轮后最旧的追问滚出卡片与模型上下文（宿主 30 分钟无提问过期）。
6. 在 DSH 页内划词仍走右侧侧卡；右侧文档预览（docx / PDF / Markdown / 代码）划词也会带文件路径/行/页进同一张卡。
7. **快速 / 深度**：卡片正文底部输入条右侧的「深度」开关。快速只带选区（不读窗口文本）；深度会额外读当前窗口文本，并可用卡片标题栏的「文件」按钮显式选一个文件（只读前 400 行，不跑命令）。深度是显式动作，读不到/超限不会静默降级：出处行只写「窗口 N 字」和一句「已添加文件」（**不摆文件名、也不区分那个文件读没读到**），未读原因会作为「以下材料没能读取，不要臆测」一节进 prompt；排障时看 `/status` 的 `lastContext` / `filePicker`。

> Codex 的「点了没反应」已按这条链修复：点击后**先出卡**，取词失败也在卡里显示错误；不再依赖 UIA 命中 Codex 的 composer，也不再因为找不到可见窗口而静默跳回 DSH。

## 翻译通道：默认 Bing，可切 Google，失败自动回退模型

翻译不是只有一条路。设置页 **01 翻译偏好 → 翻译通道** 有三档，默认走机译、且随时可以换：

| 选项 | 走什么通道 | 说明 |
| --- | --- | --- |
| **Bing 机译**（默认） | Bing 浏览器同款的匿名翻译端点 | 免登录、不用 API Key、不走模型，通常 1 秒内出译文；适合日常词句 |
| **Google 机译** | Google 浏览器同款的匿名翻译端点 | 同上，免登录；对部分语种/长句的译法可能更顺 |
| **AI 模型** | 你为翻译座位配置的模型 | 强制走模型，术语与上下文更贴合，但首字更慢、会消耗模型额度 |

机译只是"加速带"，不是唯一通道，所以它**不会把一次翻译变成报错**：

- 宿主的 `translator` 服务没启用、调用失败、返回空文本，或文本超过服务单次上限（约 4000 字符）→ **自动回退到模型座位**，照常出译文；
- 文本里**含公式**（`$...$` / `$$...$$` / 希腊字母等）→ 跳过机译直接走模型，避免匿名端点把 LaTeX 当普通文本拆碎；
- 机译每次尝试有 **5 秒超时**，最多尝试 **2 次**；连续失败同样回退模型。

解释与总结不受这个设置影响，永远走模型。机译结果会在卡片状态行标出通道（如「完成 · Bing」），一眼能看出这次是机译还是模型答的。

## 界面

系统级浮层（原生窗口，GDI+ 自绘）：

| 划词菜单（锚点旁，四段：解释/总结/翻译/问一问） | 回答窗口（带原文、上下文与出处行） |
| --- | --- |
| ![划词菜单](docs/screenshots/menu.png) | ![回答窗口](docs/screenshots/panel.png) |

页内卡片（DSH 自己的窗口里划词）：

| 翻译卡 | 问一问卡 |
| --- | --- |
| ![翻译卡](docs/screenshots/translate-card.png) | ![问一问卡](docs/screenshots/ask-card.png) |

页内多卡并存（同一页面里同时保留多张卡片，各自拖动/缩放/折叠/最小化/关闭）：

| 翻译卡片（默认 Bing 机译，状态行标注通道） | 问一问卡片（引用选区后输入问题） |
| --- | --- |
| ![翻译卡片](docs/screenshots/translate-card.png) | ![问一问卡片](docs/screenshots/ask-card.png) |

## 架构

```
┌─ DSH 进程 ───────────────────────────────┐      ┌─ 伴生进程（Node + koffi + GDI+） ────────┐
│ dsh-floating-assistant（Cordis 插件）        │      │ 全局鼠标轮询 → 拖选 / 双击手势          │
│  · /api/dsh-floating-assistant/run  (SSE)   │◀─────│ UIA 读选区+段落（不碰剪贴板）            │
│  · /api/dsh-floating-assistant/stop         │ HTTP │ 原生分层窗口：菜单 / 回答窗口            │
│                                          │◀─────│ 点菜单项仍读不到才注入 Ctrl+C 兜底       │
│  · /api/dsh-floating-assistant/system/*     │      │ GDI+ 自绘（圆角卡片、字体、markdown-lite）│
│  · direct: ctx.llm 流式  /  agent: ctx.agents │  └─────────────────────────────────────────┘
└──────────────────────────────────────────┘
```

- **为什么要有伴生进程**：DSH 插件跑在 dsh 进程里，拿不到全局鼠标、也起不了置顶窗口。伴生进程用 dsh **自带**的 koffi（FFI）直接调 user32/gdi32/gdiplus，不需要额外编译或安装任何东西。
- **为什么是原生窗口而不是浏览器窗口**：不依赖 Edge/Chrome（没有浏览器的机器也能用）、不额外起进程、不占几百 MB 内存；拖动/缩放由 Windows 原生处理（`WM_NCHITTEST`），圆角与阴影是分层窗口的逐像素透明，比浏览器窗口更贴合 DSH 的观感。
- **窗口不是一个**：划词菜单（328×36 横向四段）与回答卡片（默认 380×460，最多并存 4 张）都是独立原生窗口，另外「问一问」还有一条独立的输入条窗口。菜单超时/被点掉都不影响卡片；卡片可以折叠成标题带、最小化到任务栏，关闭入口是标题栏的 ✕（任务栏右键关闭也会同步收尾）。
- **上下文为什么要用 UI Automation**：要在 Windows 上通用地拿到"选区周围那段话"，又不改动用户选区、不注入额外按键、不额外起常驻进程，只有 UIA 的 TextPattern 做得到（取选区范围 → 就地扩到段落）。它的调用是同步 COM，所以放在 **worker 线程**里、带超时，卡住的宿主应用拖不住划词链路。

## 能力面

| 能力 | 说明 |
| --- | --- |
| 系统级手势检测（伴生进程） | 轮询左键状态与光标位置识别"拖选（位移 ≥5px）"与"双击选词（420ms/6px 内两次）"；落在浮层自己身上的点击忽略。 |
| 取词（伴生进程） | **主路径是 UI Automation**：手势落下就一次读完"选中的文字 + 它所在的段落"，全程不注入按键、不碰剪贴板。只有 UIA 读不到（应用不暴露文本、超时）才退到剪贴板兜底——那次注入 Ctrl+C 会**用剪贴板序号变化判定是否真的复制成功**，并核对这次写入不是别的进程写的，随后把用户原来的剪贴板内容还原；**用户正按着 Ctrl+C、或用户在取词期间自己复制过，就一个字节都不碰剪贴板**；控制台/终端窗口默认跳过（Ctrl+C 在那里是中断）。取词的取舍每次都会记进 `/status` 的 `lastCapture` 与 `lastResolve`。 |
| 原生浮层（伴生进程） | 自己创建 `WS_POPUP` + `WS_EX_LAYERED|TOPMOST|TOOLWINDOW|NOACTIVATE` 窗口，GDI+ 画一帧到 32bpp DIB，`UpdateLayeredWindow` 带 alpha 贴屏；无边框、置顶、不抢焦点。 |
| 交互 | 标题栏拖动、**四边四角缩放**（八个方向都能用鼠标拉，指针会变成对应的双箭头）、菜单**四段** hover/点击、卡片标题栏六个按钮（关闭/复制/文件/追问/折叠/最小化）与页脚停止、滚轮滚动、全局 Esc 收起菜单。 |
| 选区 + 上下文（伴生进程） | 手势落下后用 UI Automation 一次读完**选区**与选区所在的**段落**（TextUnit_Paragraph）；候选元素按"点上的元素 → 逐级祖先 → 焦点元素 → 逐级祖先"找（浏览器里点上的常常只是外壳），**第一次读不到会等 160ms 再读**（Chromium 这类应用是被 UIA 问到才打开无障碍树，冷启动第一次必失败——实测 DSH 桌面端自己的 WebView2 窗口也一样）；读不到/超时一律按"没有选区"处理，交给点菜单项之后的解析链继续。 |
| `POST /api/dsh-floating-assistant/run` | 同源 JSON 进、**SSE 出**（`session`/`delta`/`done`/`error`）。`engine=direct`（默认）走 `ctx.llm` 直连流式，`engine=agent` 走真实 agent 回合。 |
| `POST /api/dsh-floating-assistant/stop` | 停止当前一轮：直连请求走 `AbortController`，agent 请求走官方 `agent.cancel({ kind: 'user' })`。 |
| `GET /api/dsh-floating-assistant/system/status` / `POST .../system/restart` | 伴生进程状态 / 重启（诊断用）；重启会**等老进程真的退出**再拉起新的，不留幽灵进程。 |
| 页内菜单 + 悬浮窗（客户端） | 注册进 `shell.overlay`；系统级接管时自动让位。 |

> 不注册任何模型可见的工具，也不改官方源码。

## 安装

本仓库根目录就是一个 **bundle 插件包**（`package.json#dsh.bundle` → `cordis.patch.yml`），且**构建产物已入库**（`lib/`）——git 源安装不需要任何构建步骤。

本插件以 npm 包名 **`dsh-floating-assistant`** 发布（界面上显示的名字是「悬浮助手」，源码版本 0.9.17）。旧的 `dsh-select-assist-plus` 包已弃用；如果你之前装过它（或上游的 `dsh-select-assist`），先卸载再装这个。

```sh
# npm（已发布，最省事）
dsh plugin --profile web add dsh-floating-assistant

# GitHub 一行装
dsh plugin --profile web add "github:yjh248619/dsh-floating-assistant"

# 本地检出目录
cd <本仓库路径>
dsh plugin --profile web add .
```

装完**重启 `dsh web`**（或重启承载它的桌面端）生效——bundle 层栈在启动时合成。卸载 / 更新：

```sh
dsh plugin --profile web remove dsh-floating-assistant
dsh plugin --profile web update
```

自检：

```sh
curl http://127.0.0.1:3080/api/dsh-floating-assistant/ping
curl http://127.0.0.1:3080/api/dsh-floating-assistant/system/status   # companion.state 应为 running
```

只改伴生进程/浮层时，不必重启 DSH：

```sh
curl -X POST http://127.0.0.1:3080/api/dsh-floating-assistant/system/restart
```

## 使用

1. **任意应用**里选中文字（拖选 / 双击选词）——这一步不碰剪贴板。
2. 选区右下角弹出菜单（大约几十毫秒后就可见；`DSH_SELECTION_MENU_DECIDE_MS` 说明见下），点 **解释**、**总结**、**翻译** 或 **问一问**（Esc 可收起）。
3. 回答窗口先显示「正在读取选区…」，随即流式显示结果（带着选区所在的上下文一起问）；生成中可 **停止**，完成后可 **复制** 或 **关闭**（✕）；**标题栏可拖动，四条边与四个角都能用鼠标拖着改大小**（指针会变成对应的双箭头）。取不到选中的文字时会显示「失败 · 未能读取选中的文字」，而不是"点了没反应"。

翻译方向自动判定：源文本含中日韩字符 → 译成英文；否则译成中文。

## 开关与配置（环境变量）

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `DSH_SELECTION_DISABLE_SYSTEM` | 未设置 | 设为 `1` 关闭系统级划词（保留页内划词，伴生进程不再启动）。 |
| `DSH_SELECTION_HOOK` | `1` | 伴生进程侧开关：`0` = 只起浮层不做全局手势检测。 |
| `DSH_SELECTION_POLL_MS` | `40` | 鼠标轮询间隔（毫秒）。 |
| `DSH_SELECTION_MAX_TEXT` | `12000` | 单次划词字符上限。 |
| `DSH_SELECTION_MENU_DECIDE_MS` | `280` | 手势落下后给 UIA 的决策窗口：这么长时间内读到"有没有选中文字"就按它办（有选区 → 弹；落在桌面/任务栏这类系统外壳上 → 不弹；**普通元素报出空选区** → 不表态，交给剪贴板核实）；超时就**再宽限三倍时长（上限 1s）**等探针的结论（探针还在跑，只是慢），宽限也用完才按"未知"照弹（`0` = 手势一到就弹，不做任何过滤）。 |
| `DSH_SELECTION_TEXT_SOURCE` | `auto` | 选区文字从哪来：`auto` = UIA 优先、读不到才用剪贴板；`uia` = 只用 UIA（读不到就报错，绝不碰剪贴板）；`clipboard` = 直接用剪贴板（某个应用 UIA 读得不准时的逃生舱）。 |
| `DSH_SELECTION_MENU_PROBE_RETRIES` | `3` | 菜单弹出时 UIA 预读的重试次数（Chromium/WebView2 冷启动第一次必失败，重试同时替后面的解析把无障碍树焐热）。 |
| `DSH_SELECTION_PRESS_PROBE` | `1` | 鼠标**按下**时要不要拍一张"手势之前的选区"快照：只有它能把"拖动一个已选中的元素"（WPS/Office 的 PPT 形状、Excel 单元格）和"拖选文字"分开。`0` = 不拍（每次按下少一次 UIA 读取，代价是拖动已选中的元素又会弹菜单）。 |
| `DSH_SELECTION_PRESS_WAIT_MS` | `120` | 等这张按下快照的上限（毫秒）：正常早就回来了，只有"按下到松开特别快"的拖拽才会真等；超时按"没拍到"处理。 |
| `DSH_SELECTION_CONFIRM` | `1` | UIA 说不出话、或只报出一个空选区时（WPS/Office 的 Qt 版这类不暴露文档文本的应用），要不要用**剪贴板**核实"这次手势到底有没有选中文字"：注入一次 Ctrl+C，真选中文字就会复制出文字，拖动形状/窗口则什么都复制不出来。核实还挡掉两种"复制出来的是文字、但其实没在选文字"的情形：表格网格里的选区（`XLMAIN` + `EXCEL7`，**注入 Ctrl+C 之前**就挡掉，不让这一下搅乱复制模式）和剪贴板里挂着原生表格格式（`WPS Spreadsheets … Format` / `XML Spreadsheet` / `Biff*`）的复制。`0` = 不核实（退回老行为：拖选照弹、双击不弹）。 |
| `DSH_SELECTION_CLICK_PROBE_RETRIES` | `1` | 点菜单项时补读 UIA 的重试次数；再多只是拖延剪贴板兜底。 |
| `DSH_SELECTION_CLIPBOARD_OWNER` | `1` | 取词时是否核对"这次剪贴板写入不是别的进程写的"；`0` = 退回老行为（只看序号变化）——核对误伤了某个应用、取不到词时才关。 |
| `DSH_SELECTION_MENU_TIMEOUT_MS` | `3600` | 划词菜单的显示时限（毫秒）。 |
| `DSH_SELECTION_CONTEXT` | `1` | UI Automation 开关；`0` = 关掉"读选区 + 读段落"（菜单不再过滤手势，选区只能走剪贴板兜底，等于退回老行为）。 |
| `DSH_SELECTION_CONTEXT_TIMEOUT_MS` | `1800` | 单次 UIA 读取的时间预算；超时直接丢掉 worker。 |
| `DSH_SELECTION_LOCALE` | 由插件传入 | 回答语言提示（`zh`/`en`）。 |
| `DSH_SELECTION_DSH_ORIGIN` | `http://127.0.0.1:3080` | 伴生进程调用 DSH 路由的地址（插件自动传对）。 |

## 设计要点（含踩过的坑）

- **菜单绝不能等取词**：老实现是「手势 → 注入 Ctrl+C 读剪贴板 → 读到了才弹菜单」，于是**取词失败就等于菜单呼不出来**——DSH 桌面端自己的 WebView2 窗口里注入的 Ctrl+C 拿不到剪贴板（实测 `/status` 里 `lastCapture.reason = timeout`，剪贴板序号变了却读不出文字），个别外部应用也偶发。它还会短暂接管用户的剪贴板。现在手势落下就弹菜单，弹出条件里再也没有「能不能取到词」这一项；代价是要自己回答「这次拖拽/双击到底是不是在选文字」，用 UIA 回答（`companion/policy.mjs` 的 `menuDecision`）：
  - 读到选区里有文字、**而且按下的地方就在这段选区里** → 弹（这次手势选的就是它）；
  - 读到选区里有文字，但按下的地方不在选区里 → **不弹**（`stale-selection`）：那是**上一次划词留下的旧选区**，菜单已经为它弹过一次、也已经收起；
  - 落在桌面/任务栏这类不含可选文本的系统外壳上 → **不弹**（`shell`）：拖桌面、双击图标都不该弹；
  - 普通元素带 TextPattern 却报不出选区 → **不表态**（`unknown`），交给剪贴板核实（原因见下一条）：WPS 的探针常常只命中功能区那样的无关文本控件，那里本来就没有选区，就此判成"没在选文字"会把真划词一起误杀——拖窗口、拖滑块最终仍会因为复制不到文字而不弹；
  - **按下时读到的就是这一段、松开时还是它** → **不弹**（`unchanged-selection`）：这次手势压根没改动选区。办公套件里最典型——WPS/Office 的 PPT 里选中一个形状/文本框再拖动它、Excel 里拖一个已选中的单元格/图表，UIA 从按下到松开一路都报着"这个对象被选中"（按下点和松开点当然都落在元素里），只看松开那一刻就会在用户**移动元素**时冒出菜单。判据是按下那一刻拍的快照（`pressProbe`，`DSH_SELECTION_PRESS_PROBE` 可关）；
  - 什么都没读到（应用不暴露 UIA 文本、宽限期也用完）→ **不表态**（`open: null`），同样交给**剪贴板核实**（见下一条）。
  这几条都有单测钉着（`test/policy.test.mjs`），**真机手势**的决策理由每次写进 `/status` 的 `lastMenuDecision` 与 `reasonCounts`。`/probe` 是只读诊断端点：它返回 `decision` 但**不写** `lastMenuDecision` / `lastProbe` / `reasonCounts`（否则一晚上跑几十次探测就把真机统计冲掉了），它只写 `lastConfirm`。
- **UIA 说不出话时，只能让剪贴板说话**（WPS/Office 的 Qt 版这一整类应用）：实测把 WPS PPT 的 UIA 树整棵走一遍（376 个节点），带 TextPattern 的只有功能区的两个长条文本框——**幻灯片里的文字、形状、选区，UIA 一个字都读不到**。于是"这一点上有没有选中文字"这个问题，UIA 永远答"不知道"：拖动一个已选中的形状/文本框、拖窗口标题栏、拖画布，全都落进"读不到"那一档，而那一档原本是**照弹**的（`reason=unknown`）——用户看到的就是"选中元素并拖动也弹菜单"；双击则落在同一档的另一面（不弹），于是"双击选词也呼不出来"。
  另一条进这一档的路是"普通元素报出空选区"（上面的 `unknown`）：WPS 的探针可能只命中了功能区，那里本来就报不出选区，所以"空选区"同样不能当作"没在选文字"。
  现在这一档改成 **`open: null`（不表态）**，由 `main.mjs` 的 `confirmByClipboard` 用剪贴板核实一次：注入一次 Ctrl+C——
  - **真选中了文字** → 复制出文字 → 弹菜单（`reason=clipboard`），顺手把这文字记进这次选区，点菜单项时不用再复制一遍；
  - **表格网格里的选区**（前台是 `XLMAIN`、焦点控件是 `EXCEL7`）→ **连 Ctrl+C 都不注入**就判不弹（`lastConfirm.reason=not-text-editing`）：那一下会真的触发一次复制、还会搅乱 WPS/Excel 的复制模式，而网格选区本来就不是"文字编辑"；
  - **剪贴板里挂着原生表格格式**（`WPS Spreadsheets … Format` / `XML Spreadsheet` / `Biff*`）→ **不弹**（`lastConfirm.reason=non-text-selection`）：单元格区域和嵌入对象也会在剪贴板里挂一份纯文本，光看"有没有复制出文字"分不开，所以改用剪贴板自己的**原生对象格式**当证据（`HTML Format` / `Rich Text Format` 单独出现仍算正常富文本）；
  - **拖动形状/窗口** → 什么文字都复制不出来 → **不弹**（`reason=unconfirmed`）——这就是"拖动元素不再弹菜单"的判据；
  - **核不出来**（终端窗口、用户此刻正按着 Ctrl+C、或者 `DSH_SELECTION_CONFIRM=0`）→ 退回老行为（拖选照弹、双击不弹，见 `policy.mjs` 的 `unknownFallback`）。
  注意上面前三种"不弹"在决策里都记成 `reason=unconfirmed`，"到底栽在哪一条"看 `/status` 的 `lastConfirm.reason`。
  代价与安全边界全交给 `selection.mjs`：只在前台窗口确实是 UIA 说不出话、或只报空选区的应用里才注入；用户正按 Ctrl+C 就一次都不注入；只认前台窗口自己写的那次（**唯一例外**见下）；读完把用户原来的剪贴板内容放回去。**额外一条**：这次注入是我们自己发的，所以"一个字都没复制出来"时也要把用户原来的文字放回去（`restoreWhenEmpty`）——否则拖动一个形状就会把用户的剪贴板悄悄换成那个形状。
  - **唯一例外是 WPS 自己的文档进程**：WPS 把文档引擎放在**独立进程**里，复制时用的是它一个**无属主、隐藏的 `CLIPBRDWNDCLASS`** 窗口，两个进程都不在前台窗口那棵窗口树里，严格按"同一个窗口树"判会把它当"别人写的"而丢掉。所以 `ownerRelation` 放行这一种：前台和写入方都是**同一套 WPS 安装目录**下的文档进程（`wps.exe` / `et.exe` / `wpp.exe`，按可执行文件所在目录比）。认不出的进程、别的安装目录、以及类名不是 `CLIPBRDWNDCLASS` 的窗口，一律照旧算 `foreign`（`test/selection.test.mjs` 钉着这两面）。
- **`unchanged-selection` 与剪贴板核实是两条互补的路**：前者管"UIA 读得到选区、但用户其实在移动一个已选中的元素"（Office 的 UIA 版、LibreOffice 这类），后者管"UIA 完全读不到、或者只报得出一个说不清来历的空选区，只能靠复制来问"（WPS 的 Qt 版）。两条都在，才既不误弹也不吞划词。
- **“这次手势有没有选出新东西”只能在按下的那一刻量**：拖动一个**已经选中**的元素时，UIA 给出的选区跟真划词一模一样（都是“这一段被选中了”，按下点/松开点也都在选区里），唯一的差别是**拖之前它就选中了、拖完还是它**。所以快照必须在按下时拍（`gesture.mjs` 的 `onPress` → `main.mjs` 的 `startPressProbe`）：拖完再读到的已经是被这次手势改过的选区了，问不出“本来是什么”。两个配套细节：
  - **双击的第二下不重拍**（`onPress.second`）：双击要的是**这一串点击开始之前**的选区（第一下按下时，文本应用会把旧选区收成插入符），第二下时选中的词已经出来了，拿它当“之前”会把双击选词整个判成“没改动”。
  - **决策在途时不拍**（`main.mjs` 的 `deciding`）：读取器同一时刻只保留最新的一次请求，决策等结论时再拍一张会把**这次决策的探针**顶掉（结果变成“读不到”），菜单反而会在随手一拖时冒出来。那一档按“没拍到”处理，判定完全退回改动前的行为。
  - 拍不到（应用不响应、按下到松开特别快、`DSH_SELECTION_PRESS_PROBE=0`）时的取舍是**照弹**：宁可偶尔多弹一次，也不能因为多拍一张快照而吞掉正常划词。`/status` 的 `pressProbe` 与 `recentDecisions[].pressProbe` 会说清这张快照拍到了什么。
- **“手势碰到这段选区了吗”必须用矩形量，而且余量要按行高走**：先用 `GetBoundingRectangles` 拿选区的屏幕矩形（`RangeFromPoint` 不行——它会把点**就近吸附**到文本边界上，鼠标按在桌面空白处也照样回一个“选区最后一个字符”的位置，这个判断就永远为真、什么都量不出来）。判定本身抽成纯函数 `pointNearRects`：**余量取 `max(8, 矩形高度)`**——拖选的锚点会吸附到字符边界，字符有多宽误差就能有多大，**150% 缩放下一个字 15–30px**，写死 8px 会把“从右往左拖”“按在行尾空白处起手”这类正常划词误判成旧选区（用户报的“经常弹不出来”就是这条）。**按下点与松开点都要看**：它们是选区的两端，用户从文字里起手一路拖到段落外面（或反过来）时，总有一端落在选区里。以及一个坑：`GetBoundingRectangles` 交出来的矩形是 `{left, top, right, bottom}`，**没有 height 字段**——早期实现读 `rect.height` 得到 `undefined`，`Math.max(8, undefined)` 是 `NaN`，比较全 false，于是“手势碰到选区了吗”恒为 false、正常划词全被当成旧选区吃掉（`test/policy.test.mjs` 现在钉着这条）。 另外两个实现细节：矩形是 `SAFEARRAY(double)`（每 4 个一组 x/y/w/h），`SafeArrayAccessData` 之后按 `double` 数组解码；**槽位号必须对着 IDL 数**——`IUIAutomationTextPattern` 里 `RangeFromPoint` 排在 `RangeFromChild` 前面（3/4），`IUIAutomationTextRange` 里 `GetBoundingRectangles` 是 10，数错一位把调用打到隔壁方法上会直接 ACCESS_VIOLATION 崩掉伴生进程（实测踩过）。
- **宽限期是为了"慢"，不是为了"读不到"**：探针正常 10–30ms 就回来；慢的那一次（跨进程 provider、无障碍树刚被焐热）如果直接按"未知"照弹，用户随手一拖就会撞出菜单来。所以决策分两级：先等 `DSH_SELECTION_MENU_DECIDE_MS`，超时再等它三倍时长（上限 1s）——结论一回来就出菜单，只是比"照弹"更晚一点，而不会把旧选区或没选字的手势也弹出来。
- **选区文字 UIA 优先、剪贴板垫底**：点菜单项时才解析选区——先等菜单弹出时就开始的 UIA 预读（一次调用同时拿到**选区**与**段落**），再补读一次（那时无障碍树已热），最后才注入 Ctrl+C 读剪贴板。`/status` 的 `lastResolve.source` 会说清这次用的是哪一条（`uia-prefetch` / `uia-fresh` / `preset` / `clipboard-confirm` / `clipboard`）。**会碰用户剪贴板的地方一共两处**：这里是"点了菜单项之后还读不到文字"，另一处是"UIA 说不出话时用剪贴板核实这次手势选没选中文字"（见上，`DSH_SELECTION_CONFIRM=0` 可关）。
  - 顺带一个观察：Chromium（含 DSH 桌面端自己的 WebView2 窗口）是**被 UIA 问到才打开无障碍树**，刚启动那一下连 TextPattern 都还没有（实测：本轮第一次划词的 3 次尝试全空，之后再问就正常）。所以预读的重试次数比决策窗口长——它在替"点菜单项时"把树焐热；读不到时决策会走"未知 → 照弹"，用户不会因此丢菜单。
- **注入按键要带扫描码**：`keybd_event` 的 `bScan` 传 0 时，Chromium/WebView2 一类窗口可能不认这次合成按键，剪贴板一动都不动。兜底取词现在用 `MapVirtualKeyW` 补上扫描码，那条路才真的能兜底。
- **直连路径的首字延迟实测**：`engine=direct` 下 `llm.stream` 的第一个 `text-delta` 约在 1.2–1.3 秒到达，整段 1.5–4.5 秒完成；一段 490 delta 的输出在 1.3–4.4 秒间均匀分布（按 200ms 分桶每桶 24–44 条），确认是真流式而不是攒批。`/stop` 打到直连请求时会 `abort()` 那个 `AbortController`，SSE 立刻收到 `error: Request was aborted`。
- **agent 一致性靠复用**：`ctx.agents.create` + `agent.followup` + `agent.whenIdle`，最终文本取自语料权威来源（会话日志里最后一条 `assistant/message`）。
- **user 消息必须带稳定 `id` 与 `source.rpcId`**：缺失会让会话在 DSH 对话视图里报 `received more than one start Match`。
- **会话必须带 `cwd`**：没有工作目录的会话上跑 agent 会静默无输出。
- **侧栏分组的真实规则**（决定了"会话出现在哪"）：归档集合 `workspaceRegistry.archivedSessionIds` 里的会话在**所有视图**里都不显示（`sessionVisible = origin !== 'subagent' && !archived && (!blank || 当前会话)`）；其余会话按"是否被某个 workspace 记录的 `sessionIds` 记账"分到项目下，没被记账的才是「未分组」。所以"放进未分组" = **不归档 + 不被任何项目 attach**：本插件只走 `ctx.agents.create`（不经网关的 `session.create(workspaceId)`，那条路径会 `attachSession`），并在会话建好后 best-effort `detachSession` 兜底。宿主公开 API 只有 `archiveSession`，没有 unarchive。
- **koffi 从 dsh 安装目录解析**：插件把宿主进程的 `argv[1]` 作为锚点传给伴生进程；插件自身不 import 任何 `@deepseek-ai/*`，否则以 `link:`/本地路径安装时会因跨盘符解析失败让整个 `dsh web` 起不来。
- **koffi 的坑**：回调必须用 `koffi.proto` 先声明原型（裸字符串会报 `Unexpected character '(' in type specifier`），且被回调引用的结构体也要先定义；`SetWindowPos` 的 `hWndInsertAfter` 声明成 `intptr_t`（`HWND_TOPMOST=-1` 传给 `void *` 会被拒）；出参结构体要写 `_Out_`；`CreateCompatibleDC/BitBlt` 在 **gdi32** 不在 user32；koffi 的类型名是全局的，重复定义同名字会报 `Duplicate type name`（因此所有绑定模块都只建一次）。
- **伴生进程必须声明 DPI 感知**：不声明时 Windows 把它当 DPI-unaware，坐标全落在被缩放的虚拟空间（实测 `GetSystemMetrics` 谎报 96dpi、虚拟屏幕 3627×1080，真实是 144dpi / 4480×1600），主副屏表现会不一致。现在启动第一件事就是 `SetProcessDpiAwarenessContext(PER_MONITOR_AWARE_V2)`，尺寸按目标显示器的 `GetDpiForMonitor` 换算。
- **伴生进程的重启要"干净"**：`/system/restart` 走 `companion.restart()`——先送走老进程、**等它真的退出**再拉起新的。三处细节缺一个就会留下"幽灵伴生进程"：两个进程各自钩一次全局鼠标、各自开一个浮层，用户看到两个菜单、两个回答窗口，而插件自己只认得新的那一个。
  - `kill()` 偶尔漏杀：宽限期（默认 800ms）内还活着就直接 `taskkill /pid <pid> /T /F` 补刀。
  - exit 回调要**认身份**（`child !== spawned` 直接 return）：老进程迟到的 exit 会把**新**进程的引用与状态一起抹掉（表现是重启后状态莫名变 `stopped`）。
  - `stopping` 必须在 restart 里复位：它只在 `stop()` 里置位，不复位看门狗就永久失效（重启之后伴生进程再崩也不会自动起来）。
  - 现状：这三条**没有独立单测文件**（早先提过的 `test/companion-manager.test.mjs` 从未入库），
    靠真机重启验证——改这一段时必须连着重启几次看 `/system/status` 的 `restarts` 与进程数。
- **浮层页面脚本/文本渲染**：自绘的 markdown-lite 渲染器要自己处理标题级别、列表、代码块、粗体与 CJK 断行；标题正则必须把井号捕获成组（`^(#{1,4})[ ]+(.*)$`），写成 `^#{1,4}...` 时 `{1,4}` 是量词、正文会取到 `undefined`。
- **状态对象要就地合并**：绘制回调里回写的 `contentHeight`/`stopBox` 必须落到调用方持有的同一个对象上，否则滚动条与"停止"命中框永远是空的。
- **取词不能拿"剪贴板序号变了"就当成功**：剪贴板是全局的，用户自己在同一时间按 Ctrl+C、剪贴板管理器同步、别的应用复制，都会让它变。老实现把这些全当成"这次选区"，于是菜单与回答窗口拿着一整段跟选区无关的文字弹出来；更糟的是它取完词就"还原"，把用户刚复制的内容踩掉。现在的三条规则（`companion/selection.mjs`）：
  - **用户此刻正按着 Ctrl+C → 一次都不注入**。我们注入的 Ctrl 抬起事件会把用户那个还没松开的组合键拆散（应用看到的是"一个没有 Ctrl 的 c"），而"还原"又会踩掉用户那次复制的成果——两条加起来就是"按了 Ctrl+C 却粘贴出旧内容"。
  - **确定是别的进程写的那次 → 丢掉，继续等**（真正那次复制通常紧跟其后）。判据是剪贴板属主窗口的进程；UWP 那种"前台是框架窗口、真正复制的是它的子窗口"按顶层祖先的进程认成一家人。**认不出属主时放行**——环境事实：实测本机剪贴板里上一次复制的内容就是"无属主"的（写入进程已退出/无窗口写入），一律拒绝会让个别应用再也弹不出菜单（所以默认放行）。
  - **还原只在"读完之后没人再写过、且用户没在此期间自己复制过"时才做**；没取到词时一律不还原（那会儿剪贴板里可能是别人刚写的东西）。
- **两次取词绝不能重叠**：取词要注入按键 + 读同一个全局剪贴板。重叠时，后一次注入引起的序号变化会被前一次的轮询读到，前一次迟到的"还原"也会正好写在后一次的轮询窗口里——这是"回答窗口里的输入内容与选中文字不符"的另一条来路。所以手势进 `createLatestQueue`（`companion/gesture.mjs`）：同一时刻只跑一个，排队只留最新一次，跑完发现已经有新手势进来就直接丢掉结果（不弹菜单）。
- **菜单要绑定"它自己那次选区"**：点菜单项时不能现读全局的 `state.selection`——用户点下去的那一刻可能刚好又有一次划词完成，于是"回答窗口里的输入内容"跟"用户看着菜单点的那段文字"对不上。`showMenu` 把选区存进 `menu.selection`，点菜单项（含 `/click` 验收端点）一律用它。
- 取词的纯判据有单测（`test/selection.test.mjs`：对话框前台、对话框文字形状），手势队列
  由 `test/gesture.test.mjs` 钉着；**剪贴板时序那几条**（用户自己按 Ctrl+C、别的进程写、
  我们刚读完就被人写）没有假 Win32 的注入式单测，靠真机验收 + `/status.lastConfirm` 观察。
- **回答窗口的状态只归它自己**：`showMenu` 里任何一次 `ui.xxx = …` 都会在窗口下一次重绘时生效——早期版本在这里顺手重置了 `ui.source/answer/status`，于是"新划词后点一下窗口"就变成"显示新选中的文字 + 没有文本输出 + 就绪"。现在弹菜单只写 `state.selection`，窗口内容只在 `startRun` 里换（踩过，用户截图就是这个现象）。
- **浏览器里第一次读上下文必然失败**：Chromium 是"被 UIA 问到才打开无障碍树"，冷启动那一刻 `GetCurrentPatternAs(TextPattern)` 拿不到东西（实测：第 0 次 `no text pattern`，第 1 次开始 selection/段落都正常）。所以 worker 里读失败要**等一下重试**（2 次 × 160ms），并且**别只看点上的元素**——点上的往往是外壳，得沿控制视图往上一层层找 TextPattern。

- **设置要能被模型真的用上**：语言/规则/模型座位都在宿主半边的 `dsh-floating-assistant.json` 里，跑一轮前现读；模型座位优先级 = 设置里的座位 > 请求带的 provider/model > 部署默认。验证方式很干脆：把座位改成不存在的模型，那一轮必须失败（否则说明设置没被用）。
- **布局必须按窗口实际尺寸算**：回答窗口可以被用户用鼠标拖着改大小，`paintPanel`/`panelLayout`/`panelButtons`/`panelHit`/`panelEdgeZone`/`panelHitZone` 全部要拿**实际**宽高（物理 ÷ 缩放 = DIP），不能钉死 `MODES.panel` 的 380×460（踩过：改完大小后正文/页脚还按老尺寸排版，窗口下方留一大片空白，缩放手柄也跑偏）。
- **八个方向都要能拉**：缩放手柄是 `panelEdgeZone` 算出来的纯几何（**边 6 DIP / 角 16 DIP**），交给 `WM_NCHITTEST` 的 HT 边框代码，剩下的活由 Windows 自己干（窗口是 `WS_POPUP`、没有 `WS_THICKFRAME`，照样能拉）。三处必须一起对，否则"某条边拉不动"：
  - **角要比边宽**：窗口圆角 16 DIP，最角落那几个像素画出来是透明的，而分层窗口的透明像素**不接收鼠标**——角区窄了就等于抓不住（左上/右上尤其明显）。
  - **上边只占最外面 6 DIP**：再往下就是标题栏，要留给 `HTCAPTION` 拖动（早先版本整条上边都判成拖动区，所以上边"拉不动"；把 `HTTOP` 铺满整个标题栏又会反过来拖不动窗口）。
  - **按钮优先**：缩放手柄就压在标题栏按钮与页脚「停止」旁边（上右角贴着关闭按钮、底边贴着「停止」），命中顺序必须是 按钮/「停止」 > 手柄 > 拖动 > 客户区，否则这两个按钮的边角会被手柄抢走。
  - 指针形状自己换（`WM_SETCURSOR` + `RESIZE_CURSORS`）：类光标是 null，无边框弹窗上别指望 DefWindowProc 给出拉伸指针；"这条边能不能拉"全靠指针告诉用户。
  - 命中区是纯函数，所以有单测钉着：`test/panel-zone.test.mjs` 覆盖八个方向、按钮优先、以及"按实际尺寸算"这几条。
- **`WM_SIZE` 在创建期也会来**：`CreateWindowExW` 用的是 10×10 占位尺寸，创建期/隐藏期的 `WM_SIZE` 不能当作用户改过大小——否则会把 10×10 记成"用户尺寸"，回答窗口直接以 10×10 打开（踩过）。
- **系统驱动的那次 `WM_SIZE` 也不是"用户改尺寸"**：只有 `WM_ENTERSIZEMOVE … WM_EXITSIZEMOVE` 之间的 `WM_SIZE` 才算用户拖出来的（`onResized(w, h, data, byUser)` 的第 4 个参数）。从任务栏还原、换缩放、程序自己 `show()` 都会送来 `WM_SIZE`，把它们记进"用户尺寸"会把卡片锁死在错的大小上——实测：150% 下从任务栏还原的那一次，把 316×383 记成了用户尺寸，之后每张开卡都只有那么大。
- **尺寸记忆只存 DIP，物理像素一次都不记**：窗口 API 全在物理像素里（`SetWindowPos`/`WM_SIZE`/`GetWindowRect`），顺手存下来一换缩放/换屏就不成立——同一个 475×575 在 125% 上是 380×460 DIP，到 150% 只剩 317×383 DIP，字挤在一起、右下留白（用户看到的就是"卡片缩水"）。现在 `panel.size` / 全局沿用的尺寸都按 DIP 存，显示时按**卡片要去的那块屏**现算物理像素（`policy.mjs` 的 `panelPixelSize`/`panelDipSize`，取整到 1/100 DIP，有往返换算的单测）。`/status` 里 `panels[].sizeDip` 是 DIP、`rect`/`win.bounds` 是物理像素，别当成一套数看。
- **换缩放必须采纳 `WM_DPICHANGED` 的建议矩形**：`lParam` 就是系统算好的新物理矩形，不 `SetWindowPos` 过去的话窗口停在旧物理尺寸、而画面里每个尺寸都乘了新的 scale，DIP 内容被压小。另外两条兜底：缩放取"卡片自己的位置"那块屏（不是选区那块屏，跨屏时才不会按旧屏算）；**最小化窗口收不到 `WM_DPICHANGED`**，所以任何几何消息进来都比一次 `GetDpiForWindow`（`syncScale`，带 `dpiBusy` 防套娃、最小化期间跳过），还原时再按 DIP 真值重排一次。
- **首字前的 10~20 秒必须有"在动"的信号**：模型先吐的是 reasoning（思考过程），第一个正文增量
  往往十几秒后才来。那时候页脚以前只写一句静止的「正在生成…」，用户分不清是在算还是卡死了。
  现在卡片一进入 running 就开始计时，页脚写「思考中 · 12s」；宿主转发 reasoning-delta 时改成
  「思考中 · 1.2k 字」（字数比秒数更有信息量）。计时在首字到达/完成/失败/停止时清掉
  （`startThinkingTicker`/`stopThinkingTicker`，文案是纯函数 `panelStatusText`，有单测）。
- **缩放要有下限**：处理 `WM_GETMINMAXINFO` 写 `ptMinTrackSize`（260×200 DIP × 缩放），否则能被拖成一条线，布局就没法看了。
- **GDI+ 裁剪的合并模式**：见下条；另外 **koffi 3.2 里 `koffi.decode(bstr, 'const char16_t *')` 会直接把进程打成 ACCESS_VIOLATION**（UIA 的 BSTR 出参踩过）。稳定做法是先读 BSTR 头部 4 字节长度、再按 `char16_t` 数组解。裸 COM 调用靠 `koffi.call(函数指针, koffi.proto(...), ...)`，vtable 槽位序号必须对着 Windows SDK 的 `UIAutomationClient.idl` 数（`ElementFromPoint`=7、`GetCurrentPatternAs`=14、`GetSelection`=5、`ExpandToEnclosingUnit`=6、`GetText`=12）。
- **同步 COM 必须隔离到 worker**：UIA 的调用是同步的，目标应用无响应时会把调用线程一起卡住。读上下文跑在 worker 线程里并带超时（默认 900ms，`DSH_SELECTION_CONTEXT_TIMEOUT_MS`），超时直接 terminate 重建——主进程的取词/菜单/绘制不受影响。
- **矩形命中判断不要跨模块复用不同形状**：手势状态机里的 `pointInRect` 吃的是 `{left,right,top,bottom}`，而窗口用的是 `{x,y,width,height}`。混用后"点在菜单内吗"恒为 false，于是**按下鼠标左键的那一瞬间**外层就按"点了别处"把菜单收起（`outside-click`），菜单项永远等不到 `WM_LBUTTONUP`——表现就是"点菜单项没反应、菜单还消失了"。现在 `main.mjs` 自己带一个 `inRect(point, rect)`（`x/y/width/height`），命中路径不再跨模块借形状。
- **GDI+ 裁剪的合并模式**：`GdipSetClipRect` 的最后一位是 `GpCombineMode`，`Replace=0`、`Exclude=4`。把 `Replace` 写成 `4` 时裁剪区变成"这块矩形**之外**"，正文正好整块被裁掉——**画面只剩标题、原文框和状态条，正文一片空白**，而"正文没有溢到页脚"看起来还像是测试通过（假绿灯）。现在固定传 `0`，并在返回状态非 0 时直接抛错。
- **表格单元格要走 `paragraph` 而不是单行 `text`**：`tokenize` 才会解析 `**粗体**` 与反引号行内码，直接 `text` 会把 `**` 原样画出来。分隔线 `---` 现在按 `hr` 块画成一条细分隔线，不再把字符当正文。
- **"文件材料只能在确认过的根里读"要落在真实路径上**：`resolveWithinRoots` 以前有单测、生产零调用，"只在确认根目录内读文件"这句承诺等于不存在。现在对话框选中文件后 `confirmPick` 把该文件真实路径的所在目录记成这张卡的根（`record.fileRoots`），每次读取都先过一遍（空串/相对/UNC、敏感名单、扩展名、必须在根内），**判据跑在 `realpath` 之后**——只在调用方给的字符串上判会被链接/目录联接绕过：`D:\notes\a.txt` 指向 `C:\Windows\win.ini` 时按名字看完全无害，敏感名单照样放行。根只用于读取约束，不进 prompt、不跨进程持久化（`panels` 只在内存里）。

## 风险与边界

- **划词尽量不碰剪贴板**：选中的文字优先用 UI Automation 读。只有在**点了菜单项之后** UIA 仍读不到时，才会注入一次 Ctrl+C 读剪贴板（随后把原内容写回）——那一次里，用户此刻正按着 Ctrl+C、或期间用户自己复制过，则完全不碰剪贴板；期间别人写的内容不会被当成选区；控制台/终端窗口默认跳过。想要连兜底都不发生，设 `DSH_SELECTION_TEXT_SOURCE=uia`。另一处会碰剪贴板的是"UIA 说不出话、或只报出空选区时用剪贴板核实这次手势"（`DSH_SELECTION_CONFIRM=0` 关掉），它同样受这几条规则约束，并且会把用户原来的文字放回去。
- **UIA 读到的选区可能来自焦点元素**：为了覆盖"浏览器里点上的只是外壳"这类情况，候选链会退到焦点元素的选区。这类"旧选区"不会再让菜单重复弹（按下的地方不在选区里 → `stale-selection`，见上）；真正读不到任何东西时（应用完全不暴露 UIA 文本）走**剪贴板核实**（见上），核不出结论才退回老行为（`/status` 的 `lastMenuDecision.reason = unknown` 会说清是这一类）。
- **剪贴板核实的边界**：单看"注入 Ctrl+C 后有没有复制出文字"是不够的——**单元格区域、嵌入对象**这类"不是文字的东西"复制时**也会**在剪贴板里挂一份纯文本。所以核实里加了两道判据：注入**前**先看前台是不是表格网格（`XLMAIN` + 焦点控件 `EXCEL7`），注入**后**再看剪贴板的原生格式（`WPS Spreadsheets … Format` / `XML Spreadsheet` / `Biff*` 一律判成非文字）。已知还剩下的边界：**原生格式不在名单里的对象复制**——例如 WPS PPT 里拖一个形状/文本框，剪贴板挂的是 `Kingsoft Shapes Tag` + `Rich Text Format`，而同一组格式在**真划词**时也会出现（`test/selection.test.mjs` 里有这条正例），所以这一类仍会被判成"选中了文字"；网格那一道判据也依赖焦点控件的类名（`EXCEL7`），换一版 Office/WPS 若改了网格控件类名就会失效。要彻底区分"选中"和"移动"，需要应用自己暴露选区变化（UIA TextPattern），Qt 版 WPS 不提供。
- **"这次手势没改动选区"这条判据读不到按下快照时会失效**（`pressProbe` 为空）：那一档退回改动前的行为（照弹），所以拖动已选中元素仍可能偶发弹菜单——按下到松开特别快（`DSH_SELECTION_PRESS_WAIT_MS` 内拍不回来）、应用在按下那一刻不响应 UIA、或者显式关掉了按下探针时。反过来，如果某个应用**在按下时不收起旧选区**、而用户又恰好又拖选了**一模一样的那段文字**，这次划词会被判成 `unchanged-selection` 而不弹；同类的极端情形是"极短又极快的一次拖选"——按下快照拍到的已经是最终那段选区了（`/status` 里能看到它，`DSH_SELECTION_PRESS_PROBE=0` 可临时关掉这条判据）。
- **只支持 Windows**：Win32 + GDI+ 专用；其它平台退化为页内划词路径。
- 浮层是**原生自绘**：markdown 支持标题/列表/引用/代码块/粗体/行内码/表格（表格按等宽行排版），不追求浏览器级的排版细节。**原文区有独立滚动条**（长原文不再被裁掉，滚轮落在原文上就滚原文）。**正文可拖选**：像文本编辑器一样拖着选字（双击选词），选区末尾出现「复制」胶囊，标题栏的复制按钮也变成"复制选区"；没有选区时复制整卡（多轮全文）。ESC 或滚轮清掉选区。因为窗口是 `WS_EX_NOACTIVATE`（不抢前台应用焦点），不支持 Ctrl+C 快捷键——这是刻意取舍，换来"点卡片不会把用户正在打字的窗口踢到后台"。
- 划词长度上限 12000 字符；超出直接报错，而不是把整篇文档塞给模型。
- **页内路径**：输入框、`contenteditable` 与插件自身 UI 内不弹菜单；同一份选区只弹一次（菜单收起后旧选区还在页面上也不会再弹，重新划词才再弹）。
- 宿主版本要求：`ctx.llm`（直连路径）、`ctx.agents`（`@deepseek-ai/dsh-agent-loop`，`engine=agent` 那条路）、`ctx.webServer`、客户端 `shell.overlay` 槽位——对应 dsh `0.1.2-rc.1` 一代。

## 开发

```sh
pnpm install
pnpm build          # tsdown：lib/index.js + lib/client.js
pnpm typecheck
pnpm test           # 单测（node --test）：手势状态机与串行队列 + 弹菜单/取词策略 + 剪贴板兜底取词竞态 + 八向缩放命中区 + 伴生进程生命周期
pnpm verify:screenshots   # 校验 screenshots.json 里列的图确实在仓库里

# 页内路径验收（需要本机 Chrome + 跑着的 dsh web；默认打 http://127.0.0.1:3080）
# 可用 DSH_WEB_URL / DSH_CHROME / PUPPETEER_CORE / DSH_SHOT_DIR 覆盖，见脚本头部注释
node scripts/verify-ui.cjs
```

`screenshots.json`（仓库根）决定**插件市场详情页**展示哪些截图、按什么顺序展示——1–8 张，路径相对该文件本身。图片都在 `docs/`：换图推自己的仓库即可，下次构建自动生效；`pnpm verify:screenshots`（CI 也跑）防止改名后清单指向不存在的文件。

系统级浮层的验收不需要动真实鼠标：伴生进程自带调试端点（`/simulate` `/click` `/wheel` `/hittest` `/capture` `/probe`）。

`/probe` 是这次改动的排障入口：给一个屏幕坐标，直接看 UIA 在这一点上读到了什么、菜单会不会弹（"划不出来"时先问它）。

```sh
# 1. 让浮层出现在指定屏幕坐标（等价于"在那里划了词"）
curl -X POST http://127.0.0.1:<companionPort>/simulate -H "content-type: application/json" \
     -d '{"text":"The scheduler multiplexes goroutines onto OS threads.","x":700,"y":300}'
# 2. 点第二段（翻译）：坐标是**菜单本地 DIP**（菜单左上角为 0,0；四段各 80 DIP 宽，y 有效区间 4~32）
curl -X POST http://127.0.0.1:<companionPort>/click -H "content-type: application/json" -d '{"x":120,"y":18}'
# 3. 看状态（是否完成、答案长度、内容高度）；lastCapture 说清上次取词的取舍
#    （injected / reason / owner / restore），gestures 是手势队列状态，
#    pressProbe / recentDecisions[].pressProbe 是"按下那一刻读到的选区"（判"这次手势有没有
#    选出新东西"的对照面；菜单在拖动已选中元素时冒出来，先看这里）
#    多卡并存时看 panels[]：每扇都有 win.bounds（真实矩形）/ win.scale / win.hits（最近 8 次
#    WM_NCHITTEST 的判定，"点不中"的那张卡就是它）、rect（记录）/ sizeDip（用户拖出来的尺寸，
#    DIP）；reasonCounts 是"弹/不弹"按 `结论:手势:reason` 累计的计数（偶发不弹先看它）
curl http://127.0.0.1:<companionPort>/status
# 4. 抓一张浮层实图（BMP，可用画图/PowerShell 转 PNG）
# 省略 file 就落到系统临时目录（dsh-selection-overlay.bmp）
curl -X POST http://127.0.0.1:<companionPort>/capture -H "content-type: application/json" -d '{"file":"C:/Temp/overlay.bmp"}'
# 5. 命中测试：某个 DIP 坐标落在哪个区、会回给 Windows 哪个 HT 代码（八向缩放就靠这张表）
# 左边中点 → {"zone":"resize-left","code":10}；code 10/11/12/15 = 左/右/上/下，13/14/16/17 = 四个对角
curl -X POST http://127.0.0.1:<companionPort>/hittest -H "content-type: application/json" -d '{"x":2,"y":240}'
# 6. 探针：这个屏幕坐标上 UIA 读到了什么、菜单会不会弹（"划不出来"时先问它）
# decision.reason 的取值：selection（这次手势选出来的）/ unchanged-selection（这次手势没改动
#   选区，多半在拖动一个已选中的元素）/ double-not-at-gesture（双击，读到的选区不在这次手势上）/
#   shell（落在桌面、任务栏这类系统外壳上）/ unknown（UIA 说不出话或只报空选区，decision.open
#   为 null → 待核实）/ clipboard（剪贴板核实到真复制出了文字）/ unconfirmed（核实过、没复制出
#   文字 → 不弹）/ double-unverified（双击且核不出结论）/ ocr（图片/扫描件，交给截图取词）
# 注意：`stale-selection` 只可能出现在**真机手势**里（它需要"上一次弹出的那段选区"），
#   /probe 没有这个上下文，所以在它上面复现不出来。
# 上面那几个"不弹"到底栽在哪一条，看 confirm / lastConfirm 的 reason（由 selection.mjs 给出）：
#   ok（复制到文字）/ not-text-editing（表格网格选区，注入 Ctrl+C 前就挡掉）/
#   dialog（前台是 Windows 对话框，#32770——那里没有文字选区，Ctrl+C 复制的是对话框自己的
#     文案；这类**不注入**，直接按"没选中文字"处理）/
#   non-text-selection（剪贴板挂着表格原生格式）/
#   non-text-copy（确实复制到了东西但里面没有文字：图片/形状/扫描件——图片取词 OCR 就靠它接手）/
#   timeout（连写入都没观察到，确实判不了）/ foreign-write（这一轮只有别的进程在写）/
#   terminal、user-copy（压根没注入）
# 想让"元素看点"和"手势按下点"分开（复现"旧选区"那一路）：带上 press
# 想复现"拖动一个已选中的元素"（unchanged-selection）那一路：带上 pressSelection——它是
#   "按下那一刻读到的选区"，跟返回的 selection 一样就判为没改动选区（不弹）
# UIA 判不了（decision.open = null）时，想真的跑一次剪贴板核实用 confirm:true（会注入 Ctrl+C，
#   仅排障用；不传就只是"待核实"，一个字节都不碰剪贴板）——命中表格网格那道判据时不会注入
# 返回里还有 atGesture（这次手势碰到选区没有）与 rects（选区矩形），一眼看出"为什么没弹"
curl -X POST http://127.0.0.1:<companionPort>/probe -H "content-type: application/json" -d '{"x":-500,"y":600}'
curl -X POST http://127.0.0.1:<companionPort>/probe -H "content-type: application/json" -d '{"x":-500,"y":600,"press":{"x":900,"y":700}}'
curl -X POST http://127.0.0.1:<companionPort>/probe -H "content-type: application/json" -d '{"x":-500,"y":600,"pressSelection":"选中的那段"}'
curl -X POST http://127.0.0.1:<companionPort>/probe -H "content-type: application/json" -d '{"x":-500,"y":600,"confirm":true}'
```

| 路径 | 作用 |
| --- | --- |
| `src/index.ts` | Node 半边：路由 + agent 回合 + SSE + 伴生进程状态路由。 |
| `src/companion.ts` | 伴生进程生命周期（拉起 / 端口上报 / 退避重启 / 收尸）。 |
| `src/prompt.ts` | 翻译 / 解释的提示词与目标语言判定。 |
| `src/shared/protocol.ts` | 跨半边协议：路由前缀、请求体、SSE 帧。 |
| `src/client/index.tsx` / `overlay.tsx` / `styles.ts` / `api.ts` | 页内划词菜单 + 悬浮窗（React + 官方槽位）。 |
| `companion/main.mjs` | 伴生进程主体：轮询、弹菜单决策、点菜单项后的取词链、原生浮层编排、本地 HTTP。 |
| `companion/win32.mjs` | koffi/Win32 绑定（鼠标、剪贴板、窗口、DPI、显示器）。 |
| `companion/gesture.mjs` | 手势状态机 + 手势串行队列（纯函数，可单测）。 |
| `companion/policy.mjs` | 纯策略（可单测）：菜单该不该弹（`menuDecision`）、这次用哪个来源的文字（`pickSelection`）。 |
| `companion/selection.mjs` | 剪贴板兜底取词：终端跳过、只丢"别的进程写的"那次、还原只在无人再写时做。 |
| `companion/native/window.mjs` | 原生分层窗口 + WndProc + PeekMessage 消息泵 + 拖动/八向缩放命中与光标。 |
| `companion/native/gdi.mjs` | GDI+ 绑定与画笔（圆角、文字、测量、CJK/粗体断行排版）。 |
| `companion/native/ui.mjs` | 三种形态的布局、绘制、命中测试（含四边四角的缩放手柄）与 markdown-lite。 |
| `companion/native/capture.mjs` | 抓屏为 BMP（验收/排障）。 |
| `companion/native/probe.mjs` | 原生窗口冒烟探针（建窗→自绘→抓图）。 |

改动面与生效方式：

- 改**浮层 / 伴生进程**：重新 `pnpm build` 后 `system/restart` 即可（不必重启 DSH）。
- 改**插件 Node 半边**：重新 `pnpm build` 后需要重启 `dsh web`（ESM 缓存）。
- 改**页内客户端**：重新 `pnpm build`，刷新页面。

## 插件管理

已装插件用 plugin-registry 的**薄控制台**管理（浏览器面板）：管理 profile 插件安装态（bundle 层栈 + insert 行 + 启停），无需手改配置。安装：

```sh
dsh plugin --profile web add <plugin-registry>/packages/plugin/console
```

## License

MIT


---

## 本改造版（0.9.17）

### 0.9.17（2026-11-22）文件材料只读确认过的目录

- **根限制真的生效了**：以前 `resolveWithinRoots` 有定义、有单测，生产代码零调用——"只在确认根目录内读文件"这句承诺其实不存在。现在对话框选中文件后，把该文件**真实路径所在的目录**记成这张卡的根（`record.fileRoots`），之后每次读文件都必须落在它里面。
- **判据跑在 `realpath` 之后**：只判调用方给的字符串会被符号链接/目录联接绕过——`D:\notes\a.txt` 指向 `C:\Windows\win.ini` 时，按名字看完全无害。
- **选的时候就确认/拒绝**：网络路径（UNC）、敏感路径、不支持的扩展名，当场在页脚说清，不再等到提问时静默丢掉。
- **页脚反馈区 70 → 100 DIP**：6 个汉字在 11.5px 下正好 69 DIP，压在边界上会被省略号切成"这个文件…"。
- `/status.panels[]` 增加 `fileRoots` 与 `feedback` 两个字段，验收不用再靠截图。
- 单测 8 文件 **91 例**（新增 4 例：3 条根限制回归，其中一条专门盯"联接指向敏感目录"；另一条盯宿主侧 `outside-root` 的中英提示别被静默丢掉）。

### 0.9.16（2026-11-22）真机全面测试后的修复轮

一轮 4 个子智能体 + 真鼠标的系统测试（报告见 `qa/REPORT.md`）之后修的 20 余项，按影响排序：

- **取词不再拿错内容**：剪贴板核实会把**对话框文字**（Windows 错误框按 Ctrl+C 的产物）或剪贴板里的旧文本当成"这次选中的字"；现在前台是 `#32770` 对话框时**不注入**，并按"标题 + 分隔线 + 正文"的形状识别对话框文案。
- **图片取词（OCR）修好了**：`ocrRectForGesture` 读的是 `gesture.at.x`，而 `at` 是时间戳——这个分支自上线就没跑通过。现在按真实手势取"按下点→松开点"，Edge/浏览器里对截图拖选能一路走到 OCR 作答。
- **换缩放不再缩水**：卡片尺寸只记 DIP（以前记物理像素，150% 下 380×460 只剩 317×383）；采纳 `WM_DPICHANGED` 的建议矩形；系统驱动的 `WM_SIZE`（还原/换缩放）不再被当成"用户拖出的尺寸"。
- **拖出屏幕能回来**：松手 260ms 后自动夹回工作区（此前拖到屏幕外，标题栏右侧按钮跟着出界、点不到也拖不回来）。
- **回答链路**：agent 引擎恢复流式（改订 `agent/assistant-stream`，此前 0 个 delta、空白 15 秒后一次吐出）；点「停止」不再伪装成「已完成」（新增 `stopped` 状态）；客户端断开即停（不再关了页面还在烧额度）；首字前页脚显示「思考中 · 12s」/「思考中 · 1.2k 字」；`done` 带上真实用量（token）与模型名。
- **材料**：GBK/GB2312 与 UTF-16 文件正确解码（此前静默乱码进 prompt）；400 行截断会明确告诉模型「只读了前面一段」；敏感路径大小写不再漏判（`C:\WINDOWS\…`、`.SSH`、`NODE_MODULES`）；行号不再越界（30 行被数成 31 行）；出处行两个数字四舍五入撞车时退回精确值（不再出现 `4.0k/4.0k`）。
- **验收端点不再假通过**：菜单没弹时 `/click` 回 `ok:false`；隐藏卡不再响应 `/hittest`、`/wheel`、`/click`；`/window` 非法 `mode`/未知 `id` 报错而不静默回退；`/click` 落在正文上时 `handled:false`。`/status` 新增 `runs`、`ui.thinkingSince`、`ui.usage`、`ui.model`、每扇卡的 `win.hits`。
- **测试**：单测从 64 例涨到 **87 例**，并补上 README 一直声称存在、实际缺失的 `test/selection.test.mjs` 与 `test/panel-zone.test.mjs`。

### 0.9.15（2026-11-19）

- **问一问改为置顶卡连续追问**：外部应用（Codex / Claude / 任意 Windows 应用）点「问一问」不再往对方输入框注入引用，而是在选区旁开一张 DSH 置顶卡；卡内系统 EDIT 可打中文，Enter 提交，答案流式回显，标题栏「追问」继续同一会话（12 轮 / 30 分钟）。
- **Codex「点了没反应」修复**：点击后先出卡；取词失败在卡里显示错误，不再依赖 UIA 命中 Codex composer，也不再静默跳回 DSH。
- **吸收引用块语言**：编号 `① 原文` + 出处（外部应用/窗口标题；文档路径 + 行/页）+ 当前问题行；右侧文档预览（docx / PDF / Markdown / 代码）划词也带出处进同一张卡。
- **改名**：菜单/侧卡/设置页/README 的「问一问」统一改成「问一问」，内部包名、路由前缀、设置文件名、`data-dst-*` 不变。

### 0.9.14（2026-11-16）

- **页内卡片多窗并存**：DSH 页面里连续划词开卡时，新卡不再顶掉旧卡——新卡并排落到旁边，旧卡原样保留（可拖动、八向拉伸、折叠、最小化胶囊、关闭）；点旧卡「继续追问」会把它恢复成当前卡，原来那张自动冻结。
- **修复卡片拉伸失效**：边缘缩放的命中处理调用了不存在的函数，导致拖边缘毫无反应；已修复并把命中区加宽（上下 6–12px、左右 10px、角 10–22px）。
- **卡片始终完整留在视口内**：拖动/缩放不再能把卡片推出屏幕（此前只保证露出 96px）；宽度/高度夹到视口减边距的范围。
- **卡片背景不透明**：页内卡片固定实色底（浅色 `#ffffff` / 深色 `#1e1f24`），不再跟随半透明主题令牌。
- **引用块显示真正选中的原文**：翻译卡片此前会把译文塞进「选中内容」引用块（对象里重复的 `text` 键覆盖了原文），已改为单独保存 `source`。
- **GDI+ 浮层回归修复**（0.9.13）：启动即初始化 GDI+，划词菜单立即显示，不再出现"能点但看不见"的透明菜单。

### 0.9.13（2026-11-11）

- 修复 0.9.12 多窗口重构引入的回归：GDI+ 初始化被挪进“新建回答窗”流程，菜单窗先创建、首次绘制失败 → 划词后菜单全透明（能点、看不见），点不到菜单就永远建不出回答窗。现在启动即初始化 GDI+，划词菜单立即正常显示。

基于 [germyGao/dsh-floating-assistant](https://github.com/germyGao/dsh-floating-assistant) `0.9.0`（MIT）。本副本的改动：

- **最小化到任务栏 + 折叠图标（0.9.10）**：标题栏改成四个按钮（关闭 / 复制 / 折叠 / 最小化到任务栏）；折叠用上/下箭头（展开时显示向上=收起、收起时显示向下=展开），收成 48 DIP 标题带留在原地；最小化真正缩进 Windows 任务栏（临时挂 WS_EX_APPWINDOW + SW_MINIMIZE），点任务栏按钮还原回原位，多个窗口各自独立。
- **原文与选中一致（0.9.10）**：UIA 读选区时拼接所有 range（Chromium/PDF 跨行选区会被拆成多段，旧版只取第一段导致原文只有半截）；拖选手势额外用剪贴板复核一次，UIA 文本与 Ctrl+C 结果不一致时以剪贴板为准。
- **公式真排版（0.9.9）**：提示词统一要求 LaTeX 只用 `$...$` / `$$...$$`（DSH 聊天侧与 GDI+ 浮层都只认这两种写法），浮层用 MathJax 转矢量路径、GDI+ 填充绘制，分式/根号/上下标/矩阵/黑板体都能正确显示；带公式的翻译会跳过机译直接走模型，避免机译把公式毁掉。
- **多窗口 + 折叠（0.9.9）**：每段划词各自一扇回答窗（同文同动作复用，默认最多 4 扇），互不覆盖、可各自关闭/折叠/滚动/停止；折叠把窗口收成一条标题带，留在原处不消失。
- **偶发不弹菜单修复（0.9.9）**：双击判定窗口 420→550ms、拖选手势不再误判为双击；剪贴板核实失败（UIA 空/超时）不再直接判"没选中"——先延迟重试剪贴板、再补读一次 UIA，仍拿不准时按手势种类兜底；同一段文字在菜单收起 4 秒后再划可重新弹出。

- **朗读彻底删除（0.9.5 / 0.9.6）**：菜单与标题栏的朗读按钮、SAPI `ISpVoice` 实现（`companion/native/speech.mjs`）、宿主 `speakRate/speakVolume` 设置项、图标与文档残留全部清掉；回答窗标题栏只剩「复制 / 关闭」。
- **新增「问一问」**：划词菜单第 4 段（原朗读位置）。点它会把选中的文字以 Markdown 引用（每行 `> `）填进输入框，光标就位但不自动发送——你可以补一句自己的问题再发。**分流**：在 DSH 自己的窗口里划的词落进**当前会话**；在别的应用里划的词**新开一条会话**。（0.9.15 起改为置顶卡连续追问，不再填输入框；此条保留为历史。）
- **问一问引用附带上文（0.9.4）**：把选区所在的自然段作为「上文（仅作语境，不必回答）」附在引用后面；设置页 **04 问一问** 里可关（默认开）；选区覆盖整段、或上文只多几个字时自动省略，页面侧截 1500 字。
- **新图标（0.9.6）**：解释 = 放大镜，总结 = 文档，翻译 = 双向箭头，问一问 = 对话气泡（菜单与浮窗标题一致）。
- **翻译优先走机译（0.9.8）**：设置页 01 翻译偏好多了「翻译通道」——默认 **Bing 机译**（匿名端点、免登录、1 秒内出译文），也可选 Google 机译或「AI 模型」。机译失败/超长会自动回落模型座位；解释与总结不受影响，仍走模型。机译自带每次 5 秒超时、最多两次的重试。
- **兜底模型默认留空（0.9.7）**：包里不再内置任何服务商作为默认兜底模型；装好后「兜底模型」显示「不设置（不跨 provider 兜底）」，由你按自己能访问的服务商自己选。
- **安全与健壮性修复（0.9.5）**：本机 HTTP 接口补 Origin 白名单与 `application/json` 限制（挡网页 CSRF）；直连流加 45 秒空闲超时；配额/资格类错误直接换模型；「问一问」信箱改成抢单式投递，桌面端与浏览器标签只投一次。
- **隐藏 TTS 选区气泡**：`@memef1f1y/dsh-plugin-tts` 每次划词会在选区旁弹「朗读选中文本」小气泡，和划词菜单打架；本插件用一条 CSS 把它藏掉（TTS 的消息朗读功能不受影响）。
- **修 400 MissingSessionID**：直连引擎调用 `llm.stream` 时补上 `sessionId`。
- **上游过载处理**：429/overloaded 时换同 provider 的其它座位模型，最后可跨 provider 兜底（设置页 02 有开关与「兜底模型」）。
- **问一问分流修正（0.9.3）**：koffi 的 `void *` 返回值是 BigInt，旧判据恒判「别的应用」；已改用 `windowPid()` 解析，并给伴生 `/status` 加 `foreground` / `menuSelection` / `lastAsk` 诊断与 `POST /ask-foreground` 验收路由。

### 安装（Windows）

1. 在 DSH 的插件页安装这个 tgz，或让 agent 执行：
   `plugin_manager install_bundle target="file:<tgz 的绝对路径>"`
2. 重启 DSH（插件含宿主半边与系统级伴生进程）。
3. 打开 **设置 → 划词工具**：给解释/总结两个座位各选一个模型（默认为空，不选就无法出字）；翻译通道默认「Bing 机译」，想强制用模型就切「AI 模型」。需要时再勾选「上游过载时换 provider 兜底」并设置兜底模型。
4. 在任意应用里划词，会弹出「解释 | 总结 | 翻译 | 问一问」。

### 注意

- 仅支持 **Windows**（伴生进程用 koffi + GDI+ 直接画窗口、读 UIA）。
- 设置存在 `%APPDATA%\dsh-desktop\harness\dsh-floating-assistant.json`，不随包分发。
- 若之前装过旧包 `dsh-select-assist-plus`（或上游 `dsh-select-assist`），先卸掉再装这个；旧包不再更新。
- 安装包名是 `dsh-floating-assistant`（这是 npm 标识，界面上显示的名字是「悬浮助手」）。
