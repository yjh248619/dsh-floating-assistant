/**
 * 回答卡的多轮历史（纯状态：不碰窗口、不碰网络、不读写磁盘）。
 *
 * 为什么单独成一个模块：卡片的"第几轮、答到哪、哪一轮还在跑"以前散在 main.mjs 的 ui 字段里
 * （单个 question/answer/askTurn），追问一多就分不清"这截 delta 属于哪一轮"，而且每轮
 * `startAskRun` 都会把 answer 清空——上一轮的答案除了画在屏幕上，没有任何地方可查。
 * 这里把"轮"做成一等对象，让 UI 能按轮渲染、复制能按轮拼全文、上限与迟到事件能单测。
 *
 * turn 的字段形状是 **UI 契约**（渲染时直接读 `turn.kind/status/answer/error/...`），
 * 契约文档 plan-ask-history-selection.md §2.1 钉死了九个字段，不许随意加：
 * 多一个字段就要多改一处绘制，少一个字段 UI 就画不出来。
 */

/**
 * 总轮数上限：1 轮 base（解释/总结/翻译的原文作答）+ 最近 4 次追问。
 *
 * 为什么是 5：宿主侧 ask session 只保留 5 轮对话上下文（lib/index.js 的 ASK_HISTORY_ROUNDS），
 * 卡片上能翻到的轮数必须跟模型还记得的轮数对得上——否则用户翻到第 6 轮看到的答案，再追问
 * 时模型已经忘了它从哪来，等于展示了一段"问不回去"的历史。
 */
export const MAX_TURNS = 5

/** turn 的合法状态。 */
const TURN_STATUSES = ['running', 'done', 'error', 'stopped']

/**
 * turn id：只要求进程内唯一（appendDelta / finishTurn 都靠它找回"这截属于哪一轮"）。
 *
 * 不用 crypto.randomUUID：这是纯模块，多引一个 node: 内置模块就少一分可搬性；而且历史本身
 * 短命（一张卡最多 5 轮，随卡销毁），自增计数足够，还更容易在测试里看懂。
 */
let turnSeq = 0
function nextTurnId() {
  turnSeq += 1
  return 'turn-' + turnSeq
}

/** 文本字段归一：question/answer/error 永远是 string，绝不把 undefined 漏进 UI。 */
function asText(value) {
  if (typeof value === 'string') return value
  if (value === undefined || value === null) return ''
  return String(value)
}

/** 按 id 找一轮；找不到返回 null（迟到事件可能带着已经淘汰掉的 turnId，不能抛）。 */
function findTurn(history, turnId) {
  if (history === null || history === undefined || !Array.isArray(history.turns)) return null
  return history.turns.find((turn) => turn.id === turnId) ?? null
}

/**
 * 造一轮并追加。
 *
 * 统一走一个入口，是为了让九个字段只在一处拼装：以后契约真要加字段，也只改这里，
 * 不会出现 base 轮和 ask 轮形状不一致（UI 按同一份字段读两种轮）。
 */
function createTurn(history, kind, question, status) {
  const turn = {
    id: nextTurnId(),
    kind,
    question: asText(question),
    answer: '',
    status: TURN_STATUSES.includes(status) ? status : 'running',
    error: '',
    usage: null,
    model: '',
    createdAt: Date.now(),
  }
  history.turns.push(turn)
  return turn
}

/** 新历史：`{ turns: [] }`（每张卡一份，互不共享数组）。 */
export function createHistory() {
  return { turns: [] }
}

/**
 * 开一轮 base（解释/总结/翻译这种"从原文作答"的轮，也是追问的锚）。
 *
 * `source` 参数按契约接收、但**不落进 turn**：turn 形状里没有 source 字段（UI 依赖固定
 * 形状），原文由窗口的 ui.source 单独持有。将来若真要在历史里按轮显示原文，先改契约再加字段。
 * `status` 允许调用方种入：openPanel 在读选区失败时一开卡就是 error，历史里这一轮不必
 * 先 running 再被 failTurn 补一刀。
 */
export function startBaseTurn(history, { question, status } = {}) {
  return createTurn(history, 'base', question, status)
}

/** 开一轮追问（kind:'ask'）。 */
export function startAskTurn(history, { question } = {}) {
  return createTurn(history, 'ask', question, 'running')
}

/**
 * 追加流式片段，**只对 running 轮生效**。
 *
 * 为什么必须卡状态：宿主 SSE 的 done 和客户端 abort 是赛跑的，传输层偶尔还会把已经
 * 结束那一帧之前的 delta 晚一点交上来；迟到的片段要是还能写进历史，用户看到的答案就会
 * 在完成之后又"长"出半截，复制下来也跟屏幕上对不上。
 *
 * @returns 收到片段的 turn；轮不存在或不在 running 时返回 null（静默忽略，调用方无需分支）。
 */
export function appendDelta(history, turnId, text) {
  const turn = findTurn(history, turnId)
  if (turn === null || turn.status !== 'running') return null
  const chunk = asText(text)
  if (chunk === '') return null
  turn.answer += chunk
  return turn
}

/**
 * 结束一轮：状态改 done，答案**用完整 text 覆盖**。
 *
 * 覆盖而不是累加是踩过的坑：流式期间 answer 只是"已收到的部分"，done 带回的才是全文；
 * 再 `+=` 一次就把同一个答案拼成两遍——界面滚动区看起来只是长了一点，用户复制出来才发现
 * 整段内容重复。done.text 为空表示宿主只给了结束状态、没给全文（客户端断开/被停止时见过），
 * 这时保留流式收到的半截，别把它抹成空。
 *
 * 迟到的 done 不生效：stopTurn 已经把状态定成 stopped 之后，再来一个 done 不能把
 * "用户主动停下"改写成"已完成"。
 *
 * @returns 被更新的 turn；轮不存在或已不在 running 时返回 null。
 */
export function finishTurn(history, turnId, { text, usage, model } = {}) {
  const turn = findTurn(history, turnId)
  if (turn === null || turn.status !== 'running') return null
  const full = asText(text)
  if (full !== '') turn.answer = full
  turn.status = 'done'
  // usage 只在宿主真给了对象时才更新；null/数组都不当统计写进去（形状是 object|null）。
  if (usage !== null && typeof usage === 'object' && !Array.isArray(usage)) turn.usage = usage
  // 模型名同理：空串表示"这轮没报"，不能把上一轮记下的模型名冲掉。
  if (typeof model === 'string' && model !== '') turn.model = model
  return turn
}

/**
 * 这一轮失败：状态改 error，写错误文案，**保留已经收到的部分 answer**。
 *
 * 保留半截的理由：流到一半断开时，用户最想要的是"已经出来的那部分还能复制"，
 * 失败横幅和半截答案并不冲突；清空 answer 等于把用户已经读到的内容收回去。
 *
 * @returns 被更新的 turn；轮不存在或已不在 running 时返回 null（迟到的 error 不覆盖 done）。
 */
export function failTurn(history, turnId, message) {
  const turn = findTurn(history, turnId)
  if (turn === null || turn.status !== 'running') return null
  turn.status = 'error'
  turn.error = asText(message)
  return turn
}

/**
 * 用户点了停止：状态改 stopped，同样保留已收到的部分答案。
 *
 * 为什么不复用 failTurn：页脚对两者的文案与配色不同（"已停止"不是"出错"），
 * 而且 stopped 是用户主动的结果，不该在 error 字段里留一条假错误。
 *
 * @returns 被更新的 turn；轮不存在或已不在 running 时返回 null。
 */
export function stopTurn(history, turnId) {
  const turn = findTurn(history, turnId)
  if (turn === null || turn.status !== 'running') return null
  turn.status = 'stopped'
  return turn
}

/**
 * 收口：总轮数超过 MAX_TURNS 时，从最旧的非 base 轮开始删，返回被删的轮数组。
 *
 * base 轮永不删除：宿主首问的 prompt 里带着选区原文与防注入说明，它是整段对话的锚；
 * 把它挤掉之后模型会忘了"在问哪段文字"，后面的追问全变成无源之水。所以删除游标
 * 跳过 kind:'base'（正常流程 base 在最前，等于从 index 1 起删最旧）。
 *
 * 全是 base（同一张卡反复开新 base，理论上不该发生）时宁可超长也不裁：删 base 比多显示
 * 一轮更伤。返回值给调用方做"被淘汰轮"的收尾（例如把它的 UI 状态标记成不可再问）。
 *
 * @returns 被删掉的 turn[]（没有超限时是空数组）。
 */
export function capTurns(history) {
  const removed = []
  while (history.turns.length > MAX_TURNS) {
    const index = history.turns.findIndex((turn) => turn.kind !== 'base')
    if (index === -1) break
    removed.push(history.turns.splice(index, 1)[0])
  }
  return removed
}

/** 清空历史（开新卡时用）。 */
export function resetHistory(history) {
  // 原地清空而不是换一个新数组：UI 手里的引用（以及还在飞的 delta 回调）都还指着它，
  // 换数组会让它们继续往旧数组里写，出现"清空了又冒出一轮"的鬼影。
  history.turns.length = 0
}

/** 是否还有正在跑的轮。 */
export function isRunning(history) {
  return history.turns.some((turn) => turn.status === 'running')
}

/** 最后一个 running 轮；没有就 null（页脚"停止"按钮据此决定停哪一轮）。 */
export function activeTurn(history) {
  for (let i = history.turns.length - 1; i >= 0; i -= 1) {
    if (history.turns[i].status === 'running') return history.turns[i]
  }
  return null
}

/**
 * 全部轮按序拼成人类可读纯文本（复制按钮的兜底：原生卡片拿不到富文本选中）。
 *
 * 格式固定 "问：…\n答：…"、轮间空一行：粘到聊天窗口/记事本里，谁问谁答、哪句接哪句
 * 一眼可读，不依赖 Markdown（目标应用不一定渲染它）。
 */
export function allText(history) {
  return history.turns
    .map((turn) => `问：${turn.question}\n答：${turn.answer}`)
    .join('\n\n')
}
