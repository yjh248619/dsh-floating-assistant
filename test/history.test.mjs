/**
 * companion/history.mjs 的单测：多轮历史的形状、上限与迟到事件。
 *
 * 为什么值得单独钉：这张卡的 UI 直接按 turn 字段渲染，历史一旦错位（多画一轮、完成之后
 * 又长出一截、淘汰掉 base），用户看到的是"答案对不上问题"，但界面上没有任何异常可看。
 * 这里用假数据把每条规则连同边界钉住：以后改 MAX_TURNS 或改淘汰顺序，测试先叫。
 */

import test from 'node:test'
import assert from 'node:assert/strict'

import {
  MAX_TURNS,
  createHistory,
  startBaseTurn,
  startAskTurn,
  appendDelta,
  finishTurn,
  failTurn,
  stopTurn,
  capTurns,
  resetHistory,
  isRunning,
  activeTurn,
  allText,
} from '../companion/history.mjs'

/** turn 的九个字段（顺序无关）：契约 §2.1，UI 直接读它，多一个少一个都不行。 */
const TURN_KEYS = ['id', 'kind', 'question', 'answer', 'status', 'error', 'usage', 'model', 'createdAt'].sort()

/** 开一张卡并跑一轮 base，返回 `{ history, base }`。 */
function baseCard(question = '解释这句话') {
  const history = createHistory()
  const base = startBaseTurn(history, { question, source: '选中的原文', status: 'running' })
  return { history, base }
}

test('createHistory：每次给一份独立的空历史', () => {
  const a = createHistory()
  const b = createHistory()
  assert.deepEqual(a, { turns: [] })
  assert.notEqual(a.turns, b.turns)
})

test('startBaseTurn：turn 九字段严格按契约（UI 直接读它）', () => {
  const { history, base } = baseCard()
  assert.deepEqual(Object.keys(base).sort(), TURN_KEYS)
  assert.equal(base.kind, 'base')
  assert.equal(base.question, '解释这句话')
  assert.equal(base.answer, '')
  assert.equal(base.status, 'running')
  assert.equal(base.error, '')
  assert.equal(base.usage, null)
  assert.equal(base.model, '')
  assert.match(base.id, /^turn-\d+$/)
  assert.equal(typeof base.createdAt, 'number')
  // source 按契约接收但不落进 turn（原文由窗口的 ui.source 单独持有）
  assert.equal('source' in base, false)
  assert.deepEqual(history.turns, [base])
})

test('startBaseTurn：status 可由调用方种入（读原文失败时一开就是 error）', () => {
  const turn = startBaseTurn(createHistory(), { question: '解释', status: 'error' })
  assert.equal(turn.status, 'error')
  assert.equal(turn.answer, '')
  // 非法 status 退回 running，不能让一个不存在的状态流进 UI
  const bogus = startBaseTurn(createHistory(), { question: '解释', status: 'bogus' })
  assert.equal(bogus.status, 'running')
})

test('startAskTurn：追问按顺序追加，kind=ask，id 唯一', () => {
  const { history, base } = baseCard()
  const first = startAskTurn(history, { question: '追问一' })
  const second = startAskTurn(history, { question: '追问二' })
  assert.deepEqual(history.turns.map((turn) => turn.kind), ['base', 'ask', 'ask'])
  assert.notEqual(first.id, base.id)
  assert.notEqual(second.id, first.id)
  assert.equal(typeof first.id, 'string')
})

test('appendDelta：running 轮逐块累加', () => {
  const { history, base } = baseCard()
  appendDelta(history, base.id, '第一段')
  appendDelta(history, base.id, '第二段')
  assert.equal(base.answer, '第一段第二段')
  // 空片段不改变任何东西（SSE 偶尔给空 text）
  assert.equal(appendDelta(history, base.id, ''), null)
  assert.equal(base.answer, '第一段第二段')
})

test('appendDelta：完成之后迟到的 delta 静默忽略（不能污染历史）', () => {
  const { history, base } = baseCard()
  appendDelta(history, base.id, '半截')
  finishTurn(history, base.id, { text: '完整答案' })
  const late = appendDelta(history, base.id, '（迟到的片段）')
  assert.equal(late, null)
  assert.equal(base.answer, '完整答案')
  assert.equal(base.status, 'done')
})

test('appendDelta：stopped / error 的轮同样不接收迟到的片段', () => {
  const { history } = baseCard()
  const stopped = startAskTurn(history, { question: '追问一' })
  appendDelta(history, stopped.id, '已出的一半')
  stopTurn(history, stopped.id)
  assert.equal(appendDelta(history, stopped.id, '迟到'), null)
  assert.equal(stopped.answer, '已出的一半')

  const failed = startAskTurn(history, { question: '追问二' })
  appendDelta(history, failed.id, '错误前的一半')
  failTurn(history, failed.id, '网络断了')
  assert.equal(appendDelta(history, failed.id, '迟到'), null)
  assert.equal(failed.answer, '错误前的一半')
})

test('finishTurn：用完整 text 覆盖，不把流式半截再拼一遍', () => {
  const { history, base } = baseCard()
  appendDelta(history, base.id, '前半')
  appendDelta(history, base.id, '后半')
  const usage = { inputTokens: 12, outputTokens: 34 }
  const finished = finishTurn(history, base.id, { text: '前半后半，完整答案', usage, model: 'deepseek-chat' })
  assert.equal(finished, base)
  // 覆盖而不是 +=：否则会是 "前半后半前半后半，完整答案…"
  assert.equal(base.answer, '前半后半，完整答案')
  assert.equal(base.status, 'done')
  assert.deepEqual(base.usage, usage)
  assert.equal(base.model, 'deepseek-chat')
  // 二次 finish 是迟到事件，不能再改已完成的轮
  assert.equal(finishTurn(history, base.id, { text: '另一个答案' }), null)
  assert.equal(base.answer, '前半后半，完整答案')
})

test('finishTurn：done.text 为空时保留已收到的半截（宿主只给状态没给全文）', () => {
  const { history, base } = baseCard()
  appendDelta(history, base.id, '已经流出来的半截')
  finishTurn(history, base.id, { text: '', usage: null, model: '' })
  assert.equal(base.answer, '已经流出来的半截')
  assert.equal(base.status, 'done')
  assert.equal(base.usage, null)
})

test('failTurn：保留部分答案、写错误文案、状态 error', () => {
  const { history, base } = baseCard()
  appendDelta(history, base.id, '出错的半截')
  failTurn(history, base.id, 'HTTP 502')
  assert.equal(base.status, 'error')
  assert.equal(base.error, 'HTTP 502')
  assert.equal(base.answer, '出错的半截')
  // 迟到的 error 不覆盖已经 done 的轮
  const done = baseCard('另一张卡')
  finishTurn(done.history, done.base.id, { text: '完成' })
  assert.equal(failTurn(done.history, done.base.id, '迟到错误'), null)
  assert.equal(done.base.status, 'done')
  assert.equal(done.base.error, '')
})

test('stopTurn：保留部分答案、状态 stopped、不写 error', () => {
  const { history, base } = baseCard()
  appendDelta(history, base.id, '被停下前的半截')
  stopTurn(history, base.id)
  assert.equal(base.status, 'stopped')
  assert.equal(base.error, '')
  assert.equal(base.answer, '被停下前的半截')
  // 停止之后迟到的 done 不能把"已停止"改写成"已完成"
  assert.equal(finishTurn(history, base.id, { text: '晚到的全文' }), null)
  assert.equal(base.status, 'stopped')
  assert.equal(base.answer, '被停下前的半截')
})

test('capTurns：第 6 轮挤掉最旧的非 base 轮，并返回被删的轮', () => {
  const { history, base } = baseCard()
  const asks = []
  for (let i = 1; i <= 5; i += 1) asks.push(startAskTurn(history, { question: '追问' + i }))
  assert.equal(history.turns.length, MAX_TURNS + 1)
  const removed = capTurns(history)
  assert.equal(history.turns.length, MAX_TURNS)
  assert.equal(removed.length, 1)
  assert.equal(removed[0].question, '追问1')
  assert.equal(history.turns[0], base)
  assert.equal(history.turns[1].question, '追问2')
  assert.equal(history.turns.at(-1).question, '追问5')
})

test('capTurns：base 永不删除，删到上限就停', () => {
  const { history, base } = baseCard()
  for (let i = 1; i <= 10; i += 1) startAskTurn(history, { question: '追问' + i })
  const removed = capTurns(history)
  assert.equal(removed.length, 11 - MAX_TURNS)
  assert.equal(history.turns.length, MAX_TURNS)
  assert.equal(history.turns[0], base)
  assert.equal(history.turns[1].question, '追问7')
  assert.equal(history.turns.at(-1).question, '追问10')
})

test('capTurns：没超限时不动历史、返回空数组', () => {
  const { history } = baseCard()
  startAskTurn(history, { question: '追问' })
  const before = history.turns.slice()
  assert.deepEqual(capTurns(history), [])
  assert.deepEqual(history.turns, before)
})

test('resetHistory：原地清空（外部持有的 turns 引用也变空）', () => {
  const { history } = baseCard()
  const ref = history.turns
  resetHistory(history)
  assert.equal(history.turns.length, 0)
  assert.equal(ref.length, 0)
  assert.equal(ref, history.turns)
})

test('isRunning / activeTurn：只看 running 轮，多轮在跑时取最后一个', () => {
  const history = createHistory()
  assert.equal(isRunning(history), false)
  assert.equal(activeTurn(history), null)
  const base = startBaseTurn(history, { question: '解释' })
  assert.equal(isRunning(history), true)
  assert.equal(activeTurn(history), base)
  const ask = startAskTurn(history, { question: '追问' })
  assert.equal(activeTurn(history), ask)
  finishTurn(history, ask.id, { text: '答' })
  assert.equal(activeTurn(history), base)
  stopTurn(history, base.id)
  assert.equal(isRunning(history), false)
  assert.equal(activeTurn(history), null)
})

test('allText：按轮序输出「问：…/答：…」，轮间空行', () => {
  const history = createHistory()
  assert.equal(allText(history), '')
  const base = startBaseTurn(history, { question: '这句话什么意思？' })
  const ask = startAskTurn(history, { question: '为什么？' })
  appendDelta(history, base.id, '意思是……')
  appendDelta(history, ask.id, '因为……')
  assert.equal(allText(history), '问：这句话什么意思？\n答：意思是……\n\n问：为什么？\n答：因为……')
})

test('未知 turnId：append / finish / fail / stop 都安静返回 null，历史不变', () => {
  const { history, base } = baseCard()
  const before = history.turns.map((turn) => ({ ...turn }))
  assert.equal(appendDelta(history, 'turn-does-not-exist', 'x'), null)
  assert.equal(finishTurn(history, 'turn-does-not-exist', { text: 'x' }), null)
  assert.equal(failTurn(history, 'turn-does-not-exist', 'x'), null)
  assert.equal(stopTurn(history, 'turn-does-not-exist'), null)
  assert.deepEqual(history.turns, before)
  assert.equal(base.status, 'running')
})
