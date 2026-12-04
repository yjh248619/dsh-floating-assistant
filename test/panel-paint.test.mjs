/**
 * 集成级绘制测试：用假 painter 真跑一遍 paintPanel。
 *
 * 为什么需要它：多轮渲染 + 片段模型 + 选区高亮这几条只有在"真的画一帧"时才会同时生效，
 * 纯函数单测（history / text-layout）覆盖不到它们之间的接线。这里不依赖 Windows/GDI：
 * 假 painter 只实现 measure/paragraph/text 的几何语义（切分与 gdi.mjs 一致），
 * 其余方法用 Proxy 兜成空操作。
 *
 * 关键点：假 paragraph 必须走 `this.text`（不是闭包里的 base.text），否则绕过了
 * wrapPainter 的 Proxy，片段模型会是空的——真实 gdi.mjs 的 paragraph 也是 `this.text`。
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { PANEL, paintPanel, panelButtons, panelHit } from '../companion/native/ui.mjs'
import { hitTest, modelText, selectionRects, selectionText } from '../companion/text-layout.mjs'

const CJK = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/

/** 与 gdi.mjs 一致的粗略切分：空白、CJK 单字各自成 token，拉丁按空白分词。 */
function tokenize(text) {
  const tokens = []
  let buffer = ''
  const flush = () => {
    if (buffer !== '') {
      tokens.push(buffer)
      buffer = ''
    }
  }
  for (const ch of String(text)) {
    if (/\s/u.test(ch) || CJK.test(ch)) {
      flush()
      tokens.push(ch)
      continue
    }
    buffer += ch
  }
  flush()
  return tokens
}

function createFakePainter() {
  const recorded = []
  const base = {
    measure(text, { size = 14 } = {}) {
      let width = 0
      for (const ch of String(text)) width += CJK.test(ch) ? size : size * 0.6
      return { width, height: size * 1.4 }
    },
    text(text, x, y, w, h) {
      recorded.push({ text, x, y, w, h })
    },
    paragraph(text, x, y, w, { size = 14, lineHeight = Math.round(size * 1.55) } = {}) {
      let cursorX = x
      let cursorY = y
      for (const token of tokenize(text)) {
        if (token === '\n') {
          cursorX = x
          cursorY += lineHeight
          continue
        }
        const width = this.measure(token, { size }).width
        if (cursorX + width > x + w && cursorX > x) {
          cursorX = x
          cursorY += lineHeight
        }
        if (!/\s/u.test(token)) this.text(token, cursorX, cursorY, width + 2, lineHeight)
        cursorX += width
      }
      return cursorY - y + lineHeight
    },
  }
  // 其余 painter 方法（圆角、裁剪、图标、公式…）对本次测试没有几何意义：一律空操作。
  return {
    recorded,
    painter: new Proxy(base, {
      get(target, property) {
        if (property in target) return target[property]
        return () => 0
      },
    }),
  }
}

function turn(id, kind, question, answer, status = 'done') {
  return { id, kind, question, answer, status, error: '', usage: null, model: '', createdAt: 0 }
}

function createState(overrides = {}) {
  return {
    mode: 'panel',
    dark: true,
    hover: -1,
    hoverButton: null,
    action: 'explain',
    source: '被划中的那段原文，用来验证原文区也能被选中。',
    sourceLabel: '① 解释',
    question: '',
    askTurn: 0,
    context: '',
    answer: '',
    status: 'done',
    error: '',
    copyFeedback: '',
    scroll: 0,
    contentHeight: 0,
    viewHeight: 0,
    thinkingSince: null,
    reasoningChars: 0,
    usage: null,
    model: '',
    stopBox: null,
    askBox: null,
    deepBox: null,
    minimized: false,
    taskbarMinimized: false,
    askInput: false,
    turns: [],
    selection: null,
    selecting: false,
    docText: '',
    selectionCopyBox: null,
    hasMath: false,
    ...overrides,
  }
}

function paint(state, width = 380, height = 520) {
  const { painter, recorded } = createFakePainter()
  paintPanel(painter, width, height, state, 1)
  return recorded
}

test('多轮：base + 2 次追问一帧画出，片段模型非空且包含各轮文字', () => {
  const state = createState({
    status: 'done',
    turns: [
      turn('t1', 'base', '', '这是解释正文第一段。'),
      turn('t2', 'ask', '这里再展开讲一下', '补充说明第二轮。'),
      turn('t3', 'ask', '那和上一段什么关系', '两者是承接关系。'),
    ],
  })
  const recorded = paint(state)
  assert.ok(recorded.length > 0, '应该真的画了字')
  assert.ok(state.model !== null, '绘制必须回填片段模型')
  assert.ok(state.model.fragments.length > 0, '片段模型不能是空的')
  assert.ok(state.contentHeight > 0, '内容高度要大于 0（滚动范围靠它）')
  const text = modelText(state.model)
  assert.ok(text.includes('被划中的那段原文'), '原文要进模型（可选中）')
  assert.ok(text.includes('这是解释正文第一段'), '首轮回答要进模型')
  assert.ok(text.includes('这里再展开讲一下'), '追问的问题要进模型')
  assert.ok(text.includes('补充说明第二轮'), '追问的回答要进模型')
  assert.ok(text.includes('两者是承接关系'), '最后一轮也要画出来')
  assert.ok(state.docText.length > 0)
  assert.equal(state.selectionCopyBox, null, '没有选区时不该有复制胶囊')
})

test('选区：高亮矩形 + 复制胶囊 + 命中 + 选中文本切片', () => {
  const state = createState({
    turns: [turn('t1', 'base', '', '第一段解释。第二段解释。')],
  })
  paint(state)
  const text = modelText(state.model)
  const start = text.indexOf('第二段')
  assert.ok(start >= 0, '测试前提：能找到目标文字')
  state.selection = { start, end: start + '第二段解释'.length }
  paint(state)

  const rects = selectionRects(state.model, state.selection)
  assert.ok(rects.length > 0, '选区要有高亮矩形')
  assert.equal(selectionText(state.model, state.selection), '第二段解释')

  const box = state.selectionCopyBox
  assert.ok(box !== null && box.width > 0 && box.height > 0, '选区末尾要出现复制胶囊')
  const hit = panelHit(box.x + box.width / 2, box.y + box.height / 2, state, 380)
  assert.equal(hit, 'copy-selection', '胶囊区域要命中 copy-selection')

  // 命中的是同一段字：取高亮矩形中点回到偏移，切出来还在选区内
  const middle = rects[Math.floor(rects.length / 2)]
  const offset = hitTest(state.model, middle.x + middle.w / 2, middle.y + middle.h / 2)
  assert.ok(offset >= state.selection.start && offset <= state.selection.end, '命中偏移要落在选区内')

  // 清除选区后胶囊消失
  state.selection = null
  paint(state)
  assert.equal(state.selectionCopyBox, null)
})

test('五轮：MAX_TURNS 上限内（5 条）全部渲染，高度随轮数增长', () => {
  const oneTurn = [turn('t1', 'base', '', '只有一轮。')]
  const fiveTurns = [
    turn('t1', 'base', '', '这是第一轮的完整解释内容。'),
    turn('t2', 'ask', '第一个问题', '第一个回答。'),
    turn('t3', 'ask', '第二个问题', '第二个回答。'),
    turn('t4', 'ask', '第三个问题', '第三个回答。'),
    turn('t5', 'ask', '第四个问题', '第四个回答。'),
  ]
  const stateOne = createState({ turns: oneTurn })
  paint(stateOne)
  const stateFive = createState({ turns: fiveTurns })
  paint(stateFive)
  assert.ok(stateFive.contentHeight > stateOne.contentHeight, '轮数多时内容更高')
  const text = modelText(stateFive.model)
  for (const expected of ['第一轮的完整解释内容', '第一个问题', '第四个回答']) {
    assert.ok(text.includes(expected), '缺少内容：' + expected)
  }
})

test('运行中 / 错误 / 停止的轮都能画，不抛异常且不丢已完成的旧轮', () => {
  const state = createState({
    status: 'running',
    turns: [
      turn('t1', 'base', '', '已完成的解释。'),
      turn('t2', 'ask', '这个能再展开吗', '', 'running'),
    ],
  })
  const recorded = paint(state)
  assert.ok(recorded.length > 0)
  const text = modelText(state.model)
  assert.ok(text.includes('已完成的解释'), '当前轮在跑时旧轮内容仍要在')
  assert.ok(text.includes('这个能再展开吗'), '正在回答的问题也要显示')

  const failed = createState({ status: 'error', error: '模型调用失败', turns: [turn('t1', 'base', '', '', 'error')] })
  paint(failed)
  assert.ok(true, '错误态不抛异常')

  const stopped = createState({ status: 'stopped', turns: [turn('t1', 'base', '', '半截答案', 'stopped')] })
  paint(stopped)
  assert.ok(modelText(stopped.model).includes('半截答案'))
})

test('折叠标题条只画一条带，不建模型也不崩', () => {
  const state = createState({ minimized: true, turns: [turn('t1', 'base', '', '折叠后不该画正文。')] })
  const recorded = paint(state)
  const text = recorded.map((item) => item.text).join('')
  assert.ok(text.includes('解释'), '折叠条仍要显示动作名')
  assert.ok(!text.includes('折叠后不该画正文'), '折叠时正文不画')
})

test('空状态：没有 turns 也没有 answer 时不抛异常', () => {
  const state = createState({ turns: [], answer: '', status: 'idle' })
  paint(state)
  assert.equal(state.selectionCopyBox, null)
})

test('有 turns 时不再画旧的单轮 question 字段（避免顶部空一条）', () => {
  const state = createState({ turns: [turn('t1', 'ask', '一个问题', '一个回答')], question: '旧字段问题' })
  paint(state)
  const text = modelText(state.model)
  assert.ok(text.includes('一个问题'))
  assert.ok(!text.includes('旧字段问题'), '有 turns 时旧 question 字段不该再画')
})

test('复制胶囊与页脚/标题栏按钮的命中区不冲突', () => {
  const state = createState({ turns: [turn('t1', 'base', '', '一段可以被选中的话。')] })
  paint(state)
  const text = modelText(state.model)
  const start = text.indexOf('可以被选中')
  state.selection = { start, end: start + 5 }
  paint(state)
  const box = state.selectionCopyBox
  assert.ok(box !== null)
  assert.ok(box.y + box.height <= 520 - PANEL.footerHeight, '复制胶囊不能压到页脚')
  const closeBox = panelButtons(state, 380).find((item) => item.id === 'close')
  assert.equal(panelHit(closeBox.x + closeBox.size / 2, closeBox.y + closeBox.size / 2, state, 380), 'close', '关闭按钮仍可点（胶囊没抢走标题栏）')
})
