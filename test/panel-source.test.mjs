/**
 * 原文区专项测试：滚动 + 选区高亮可见性。
 *
 * 这两个问题都是"直接在真机上点出来"的：
 * 1) 原文能选中，但高亮被正文的裁剪区整块裁掉 → 看起来"选中不变蓝"；
 * 2) 长原文被 maxHeight 硬裁，超出部分既看不到也选不了 → 需要独立滚动条。
 * 用假 painter 记录 fillRect/fillRoundRect，能直接断言"高亮画在了原文区里"。
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { PANEL, paintPanel, palette, sourceZone } from '../companion/native/ui.mjs'
import { modelText } from '../companion/text-layout.mjs'

const CJK = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/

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
  const texts = []
  const fills = []
  const base = {
    measure(text, { size = 14 } = {}) {
      let width = 0
      for (const ch of String(text)) width += CJK.test(ch) ? size : size * 0.6
      return { width, height: size * 1.4 }
    },
    text(text, x, y, w, h) {
      texts.push({ text, x, y, w, h })
    },
    fillRect(x, y, w, h, color) {
      fills.push({ kind: 'rect', x, y, w, h, color })
    },
    fillRoundRect(x, y, w, h, r, color) {
      fills.push({ kind: 'round', x, y, w, h, r, color })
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
  return {
    texts,
    fills,
    painter: new Proxy(base, {
      get(target, property) {
        if (property in target) return target[property]
        return () => 0
      },
    }),
  }
}

function longSource(lines = 40) {
  const out = []
  for (let i = 0; i < lines; i += 1) out.push('第' + String(i + 1) + '行原文内容，用来测试原文区的滚动与选中。')
  return out.join('\n')
}

function createState(overrides = {}) {
  return {
    mode: 'panel',
    dark: true,
    hover: -1,
    hoverButton: null,
    action: 'explain',
    source: '一段短原文。',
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
    turns: [{ id: 't1', kind: 'base', question: '', answer: '一段回答。', status: 'done', error: '', usage: null, model: '', createdAt: 0 }],
    selection: null,
    selecting: false,
    docText: '',
    sourceScroll: 0,
    sourceContentHeight: 0,
    sourceViewHeight: 0,
    selectionCopyBox: null,
    hasMath: false,
    ...overrides,
  }
}

function paint(state, width = 380, height = 520) {
  const { painter, texts, fills } = createFakePainter()
  paintPanel(painter, width, height, state, 1)
  return { texts, fills }
}

/** 模型里的第一个原文片段（片段按 token 记录，CJK 是单字）。 */
function firstSourceFragment(state) {
  const fragments = state.model === null || state.model === undefined ? [] : state.model.fragments
  return fragments.find((item) => item.meta !== null && item.meta !== undefined && item.meta.kind === 'source') ?? null
}

test('sourceZone：没有原文时返回 null，有原文时落在原文区里', () => {
  assert.equal(sourceZone(createState({ source: '' }), 380, 520), null)
  const zone = sourceZone(createState(), 380, 520)
  assert.ok(zone !== null)
  assert.ok(zone.y > PANEL.headerHeight, '原文区在标题栏下方')
  assert.ok(zone.height > 0)
})

test('长原文可滚动：sourceScroll 让片段整体上移，且内容高度大于视口', () => {
  const state = createState({ source: longSource(40) })
  paint(state)
  const head = firstSourceFragment(state)
  assert.ok(head !== null, '第一个原文片段应该存在')
  const y0 = head.y
  assert.ok(state.sourceContentHeight > state.sourceViewHeight, '长原文必须可滚（内容高于视口）')

  state.sourceScroll = 60
  paint(state)
  const scrolled = firstSourceFragment(state)
  assert.ok(scrolled !== null, '滚动后原文仍在（只是位置上移）')
  assert.equal(Math.round(scrolled.y), Math.round(y0 - 60), '滚动量与位移要一致')
})

test('原文滚动条：可滚时才画，位置贴在原文区右侧', () => {
  const state = createState({ source: longSource(40) })
  const { fills } = paint(state)
  const zone = sourceZone(state, 380, 520)
  const scrollbar = fills.filter((item) => item.kind === 'round'
    && item.h >= 18
    && item.y >= zone.y - 2
    && item.y <= zone.y + zone.height + 2
    && item.x > 300)
  assert.ok(scrollbar.length > 0, '应在原文区右侧画出细滑块')

  const shortState = createState({ source: '很短。' })
  paint(shortState)
  assert.ok(shortState.sourceContentHeight <= shortState.sourceViewHeight, '短原文不该有可滚内容')
})

test('滚动钳制：超出范围自动夹回去', () => {
  const state = createState({ source: longSource(40) })
  state.sourceScroll = 99999
  paint(state)
  const max = Math.max(0, state.sourceContentHeight - state.sourceViewHeight)
  assert.ok(state.sourceScroll <= max + 0.01, '滚动值不能超过最大值')
  assert.ok(state.sourceScroll >= 0)
})

test('原文选区高亮可见：fillRect 落在原文区内，且不是正文那种大块填充', () => {
  const state = createState({ source: '第一段原文。第二段原文。' })
  paint(state)
  const text = modelText(state.model)
  const start = text.indexOf('第二段')
  assert.ok(start >= 0)
  state.selection = { start, end: start + '第二段'.length }

  const { fills } = paint(state)
  const zone = sourceZone(state, 380, 520)
  const selectionColor = palette(true).selectionColor
  const highlights = fills.filter((item) => item.kind === 'rect'
    && item.color === selectionColor
    && item.y >= zone.y - 2
    && item.y <= zone.y + zone.height + 2
    && item.h <= 24)
  assert.ok(highlights.length > 0, '原文选区必须有可见高亮（以前被正文裁剪吃掉）')
})

test('正文高亮仍然留在正文区（没被原文那套裁剪吃掉）', () => {
  const state = createState({ source: '短原文。' })
  paint(state)
  const text = modelText(state.model)
  // 选正文里的字（原文之后的部分）
  const start = text.indexOf('一段回答')
  assert.ok(start >= 0)
  state.selection = { start, end: start + '一段回答'.length }
  const { fills } = paint(state)
  const selectionColor = palette(true).selectionColor
  const zone = sourceZone(state, 380, 520)
  const inSource = fills.filter((item) => item.kind === 'rect' && item.color === selectionColor && item.y <= zone.y + zone.height)
  assert.equal(inSource.length, 0, '正文选区不该被画进原文区（坐标必须对得上）')
  const anywhere = fills.filter((item) => item.kind === 'rect' && item.color === selectionColor)
  assert.ok(anywhere.length > 0, '正文选区仍要有高亮')
})
