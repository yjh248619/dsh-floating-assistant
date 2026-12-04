/**
 * companion/text-layout.mjs 的单测。
 *
 * 为什么要用假 painter 驱动 `wrapPainter`：这个模块的全部坐标都来自真实绘制时的
 * `painter.text()` 调用。假 painter 照抄 gdi.mjs 的 tokenize / paragraph 排版逻辑，
 * 只是把 measure 换成固定字宽（拉丁 7px、CJK 13px）、把 text 换成记录，就能在没有
 * GDI+ / 没有窗口的环境里验证"片段坐标 → 选区偏移/高亮矩形/选词"整条链路。
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  addFragment,
  charAt,
  createModel,
  finalize,
  hitTest,
  isCollapsed,
  modelText,
  normalizeRange,
  selectionRects,
  selectionText,
  wordRangeAt,
  wrapPainter,
} from '../companion/text-layout.mjs'

const LATIN_WIDTH = 7
const CJK_WIDTH = 13
const FONT_SIZE = 14
const LINE_HEIGHT = 20

function isCjkChar(char) {
  const code = String(char).codePointAt(0)
  return (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x20000 && code <= 0x2ffff)
  )
}

function charWidth(char) {
  return isCjkChar(char) ? CJK_WIDTH : LATIN_WIDTH
}

/** 与 gdi.mjs tokenize 相同的切分：空格/CJK 边界断 token，'\n' 是显式换行。 */
function tokenize(text, measure) {
  const tokens = []
  let buffer = ''
  const flush = () => {
    if (buffer === '') return
    tokens.push({ text: buffer, width: measure(buffer).width })
    buffer = ''
  }
  for (const char of text) {
    if (char === '\n') {
      flush()
      tokens.push({ break: true })
      continue
    }
    if (char === ' ') {
      buffer += char
      flush()
      continue
    }
    if (isCjkChar(char)) {
      flush()
      tokens.push({ text: char, width: measure(char).width })
      continue
    }
    buffer += char
  }
  flush()
  return tokens
}

/** 假 painter：measure 按 7px/拉丁字符、13px/CJK 算；text 记录调用。 */
function createFakePainter() {
  const calls = []
  const painter = {
    calls,
    measure(text) {
      let width = 0
      for (const char of String(text)) width += charWidth(char)
      return { width, height: FONT_SIZE * 1.4 }
    },
    text(text, x, y, w, h, options = {}) {
      calls.push({ method: 'text', text, x, y, w, h, options })
    },
    fillRoundRect(x, y, w, h) {
      calls.push({ method: 'fillRoundRect', x, y, w, h })
    },
    // 照抄 gdi.mjs paragraph 的排版逻辑（只是把 measure/text 换成假实现）：
    // 内部 this.text / this.measure 必经代理，才能验证"代理 painter 拿片段"这条核心依据。
    paragraph(text, x, y, width, options = {}) {
      const lineHeight = options.lineHeight ?? Math.round(FONT_SIZE * 1.55)
      const tokens = tokenize(String(text), (token) => this.measure(token))
      let cursorX = x
      let cursorY = y
      for (const token of tokens) {
        if (token.break === true) {
          cursorX = x
          cursorY += lineHeight
          continue
        }
        if (cursorX + token.width > x + width && cursorX > x) {
          cursorX = x
          cursorY += lineHeight
        }
        if (options.dryRun !== true) {
          this.text(token.text, cursorX, cursorY, token.width + 2, lineHeight, { size: FONT_SIZE })
        }
        cursorX += token.width
      }
      return cursorY - y + lineHeight
    },
  }
  return painter
}

/** 把 wrapPainter 录到的片段按绘制顺序灌进模型；y 变化视为换行/换块（与集成侧约定一致）。 */
function createRecorder(model, meta = {}) {
  return (text, x, y, w, h) => {
    const previous = model.fragments[model.fragments.length - 1]
    const lineBreak = previous !== undefined && y !== previous.y
    addFragment(model, text, x, y, w, h, { ...meta, lineBreak })
  }
}

/** 用假 painter 跑一遍 paragraph，返回最终模型。 */
function layoutParagraph({ text, x = 10, y = 20, width = 200, lineHeight = LINE_HEIGHT, meta = {} }) {
  const painter = createFakePainter()
  const model = createModel()
  const wrapped = wrapPainter(painter, createRecorder(model, meta))
  wrapped.paragraph(text, x, y, width, { size: FONT_SIZE, lineHeight })
  finalize(model)
  return { model, painter, wrapped }
}

/** 手工搭模型（不经 painter），用来钉偏移/矩形这类纯几何语义。 */
function manualModel(fragments) {
  const model = createModel()
  for (const item of fragments) {
    addFragment(model, item.text, item.x, item.y, item.w, item.h, item.meta)
  }
  return finalize(model)
}

test('单行：paragraph 的 token 落成片段，矩形就是实际绘制坐标', () => {
  const { model, painter } = layoutParagraph({ text: 'hello' })
  assert.equal(model.fragments.length, 1)
  const fragment = model.fragments[0]
  assert.equal(fragment.text, 'hello')
  assert.equal(fragment.x, 10)
  assert.equal(fragment.y, 20)
  assert.equal(fragment.w, 5 * LATIN_WIDTH + 2) // text() 的 w = token 宽 + 2px 余量
  assert.equal(fragment.h, LINE_HEIGHT)
  assert.equal(fragment.start, 0)
  assert.equal(fragment.end, 5)
  assert.equal(modelText(model), 'hello')
  assert.equal(painter.calls.length, 1)
  assert.equal(painter.calls[0].text, 'hello')
  // 片段内按 x 线性插值：37px 宽、5 个字 → 3/5 处 = 偏移 3
  assert.equal(hitTest(model, 10 + (37 * 3) / 5, 30), 3)
  assert.equal(hitTest(model, 10, 30), 0)
  assert.equal(hitTest(model, 47, 30), 5)
})

test('多行换行：y 变化标 lineBreak，modelText 在行首补 \\n', () => {
  const { model } = layoutParagraph({ text: 'hello world', width: 50 })
  assert.deepEqual(
    model.fragments.map((fragment) => fragment.text),
    ['hello ', 'world'],
  )
  assert.equal(model.fragments[0].y, 20)
  assert.equal(model.fragments[1].y, 40)
  assert.equal(modelText(model), 'hello \nworld')
  assert.equal(model.fragments[1].start, 7) // 'hello ' 6 字 + 1 个 '\n'
  assert.equal(model.fragments[1].end, 12)
  // 行首命中落在第二行第一个字符
  assert.equal(hitTest(model, 10, 45), 7)
})

test('CJK 逐字：每个字一个 token / 一个片段', () => {
  const { model } = layoutParagraph({ text: '你好世界', width: 40 })
  assert.deepEqual(
    model.fragments.map((fragment) => fragment.text),
    ['你', '好', '世', '界'],
  )
  assert.ok(model.fragments.every((fragment) => fragment.w === CJK_WIDTH + 2))
  assert.equal(model.fragments[3].y, 40) // 宽度不够，第四个字换行
  assert.equal(modelText(model), '你好世\n界')
  assert.equal(hitTest(model, 10, 25), 0)
  assert.equal(hitTest(model, 10, 45), 4)
})

test('跨片段选择：selectionText 按全局偏移切片（同片段/跨行/反向都要对）', () => {
  const { model } = layoutParagraph({ text: '你好世界', width: 40 })
  assert.equal(selectionText(model, { start: 1, end: 5 }), '好世\n界')
  assert.equal(selectionText(model, { start: 3, end: 5 }), '\n界')
  assert.equal(selectionText(model, { start: 5, end: 1 }), '好世\n界') // 反向
  // 同一行里的片段无缝相连：'hello ' + 'world' → 'hello world'
  const latin = layoutParagraph({ text: 'hello world' }).model
  assert.equal(selectionText(latin, { start: 3, end: 8 }), 'lo wo')
})

test('首尾半片段矩形：按字符比例裁宽，中间整段', () => {
  const model = manualModel([
    { text: 'ab', x: 0, y: 0, w: 20, h: 10 },
    { text: 'cd', x: 20, y: 0, w: 20, h: 10 },
  ])
  assert.equal(modelText(model), 'abcd')
  assert.deepEqual(selectionRects(model, { start: 1, end: 3 }), [
    { x: 10, y: 0, w: 10, h: 10 },
    { x: 20, y: 0, w: 10, h: 10 },
  ])
  assert.deepEqual(selectionRects(model, { start: 0, end: 4 }), [
    { x: 0, y: 0, w: 20, h: 10 },
    { x: 20, y: 0, w: 20, h: 10 },
  ])
  assert.deepEqual(selectionRects(model, { start: 3, end: 4 }), [{ x: 30, y: 0, w: 10, h: 10 }])
})

test('normalizeRange 反序/越界/空值；isCollapsed 判退化', () => {
  const model = manualModel([{ text: 'abcdef', x: 0, y: 0, w: 60, h: 10 }])
  assert.deepEqual(normalizeRange(model, 4, 1), { start: 1, end: 4 })
  assert.deepEqual(normalizeRange(model, -3, 99), { start: 0, end: 6 })
  assert.deepEqual(normalizeRange(model, null, undefined), { start: 0, end: 0 })
  assert.equal(isCollapsed({ start: 2, end: 2 }), true)
  assert.equal(isCollapsed({ start: 2, end: 1 }), false)
  assert.equal(isCollapsed(null), true)
  assert.deepEqual(normalizeRange(null, 3, 7), { start: 0, end: 0 })
})

test("双击选词：拉丁按 [A-Za-z0-9_'’-] 连续段，空白退化成插入点", () => {
  const model = layoutParagraph({ text: 'hello world' }).model
  assert.equal(modelText(model), 'hello world')
  assert.deepEqual(wordRangeAt(model, 2), { start: 0, end: 5 })
  assert.deepEqual(wordRangeAt(model, 5), { start: 5, end: 5 }) // 空格
  assert.deepEqual(wordRangeAt(model, 8), { start: 6, end: 11 })
  // 撇号 / 连字符算词内字符
  const hyphen = manualModel([{ text: "don't-stop", x: 0, y: 0, w: 70, h: 10 }])
  assert.deepEqual(wordRangeAt(hyphen, 3), { start: 0, end: 10 })
})

test('双击选词：CJK 取单字，换行退化成插入点', () => {
  const { model } = layoutParagraph({ text: '你好世界', width: 40 })
  assert.deepEqual(wordRangeAt(model, 1), { start: 1, end: 2 })
  assert.deepEqual(wordRangeAt(model, 0), { start: 0, end: 1 })
  assert.deepEqual(wordRangeAt(model, 4), { start: 4, end: 5 })
  assert.deepEqual(wordRangeAt(model, 3), { start: 3, end: 3 }) // '\n'
})

test('双击选词：标点单独成词，不吞进拉丁词', () => {
  const model = manualModel([{ text: 'a,b c', x: 0, y: 0, w: 35, h: 10 }])
  assert.deepEqual(wordRangeAt(model, 0), { start: 0, end: 1 })
  assert.deepEqual(wordRangeAt(model, 1), { start: 1, end: 2 }) // 逗号
  assert.deepEqual(wordRangeAt(model, 3), { start: 3, end: 3 }) // 空格
  assert.deepEqual(wordRangeAt(model, 4), { start: 4, end: 5 })
})

test('跨行跨块 lineBreak：\\n 计入偏移，selectionRects 跨 turn 不合并', () => {
  const model = manualModel([
    { text: 'first', x: 0, y: 0, w: 35, h: 12, meta: { turnId: 't1', kind: 'question' } },
    { text: 'second', x: 0, y: 20, w: 42, h: 12, meta: { turnId: 't1', kind: 'answer', lineBreak: true } },
    { text: 'third', x: 0, y: 40, w: 35, h: 12, meta: { turnId: 't2', kind: 'answer', lineBreak: true } },
  ])
  assert.equal(modelText(model), 'first\nsecond\nthird')
  assert.equal(charAt(model, 5), '\n')
  assert.equal(charAt(model, 6), 's')
  assert.equal(selectionText(model, { start: 0, end: 12 }), 'first\nsecond')
  const rects = selectionRects(model, { start: 0, end: 18 })
  assert.equal(rects.length, 3) // 跨 turn 也逐片段返回，不合并
  assert.deepEqual(
    rects.map((rect) => rect.y),
    [0, 20, 40],
  )
})

test('空模型 / null 模型：全部查询返回安全空值，不抛异常', () => {
  const model = createModel()
  assert.equal(modelText(model), '')
  assert.equal(charAt(model, 0), '')
  assert.equal(hitTest(model, 123, 456), 0)
  assert.equal(selectionText(model, { start: 0, end: 5 }), '')
  assert.deepEqual(selectionRects(model, { start: 0, end: 5 }), [])
  assert.deepEqual(wordRangeAt(model, 5), { start: 0, end: 0 })
  assert.deepEqual(normalizeRange(model, 3, 7), { start: 0, end: 0 })
  // null / undefined 模型同样容错
  assert.equal(modelText(null), '')
  assert.equal(charAt(null, 0), '')
  assert.equal(hitTest(null, 0, 0), 0)
  assert.equal(selectionText(null, { start: 0, end: 1 }), '')
  assert.deepEqual(selectionRects(null, { start: 0, end: 1 }), [])
  assert.deepEqual(wordRangeAt(null, 0), { start: 0, end: 0 })
  assert.equal(finalize(null), null)
  assert.equal(addFragment(null, 'x', 0, 0, 1, 1, null), null)
})

test('越界偏移：夹到合法范围，不抛异常', () => {
  const { model } = layoutParagraph({ text: 'hello' })
  assert.equal(charAt(model, -5), 'h') // 负数按 0
  assert.equal(charAt(model, 999), '')
  assert.equal(selectionText(model, { start: -10, end: 999 }), 'hello')
  assert.deepEqual(selectionRects(model, { start: -10, end: 999 }), [{ x: 10, y: 20, w: 37, h: 20 }])
  assert.deepEqual(wordRangeAt(model, 999), { start: 0, end: 5 })
  assert.equal(hitTest(model, 9999, 9999), 5)
})

test('回调抛错被吞掉：记录失败不影响绘制', () => {
  const painter = createFakePainter()
  const wrapped = wrapPainter(painter, () => {
    throw new Error('记录炸了')
  })
  assert.doesNotThrow(() => wrapped.text('hi', 1, 2, 3, 4))
  assert.equal(painter.calls.length, 1)
  assert.equal(painter.calls[0].text, 'hi')
  // paragraph 内部逐 token 的 text 也每 token 回调、每 token 抛错，但文字照画
  assert.doesNotThrow(() => wrapped.paragraph('ab cd', 0, 0, 200, { lineHeight: LINE_HEIGHT }))
  assert.equal(painter.calls.length, 3)
  assert.deepEqual(
    painter.calls.slice(1).map((call) => call.text),
    ['ab ', 'cd'],
  )
})

test('代理其他方法可调用：非函数属性原样返回，方法转调真实实现', () => {
  const painter = createFakePainter()
  painter.custom = { answer: 42 }
  const record = []
  const wrapped = wrapPainter(painter, (...args) => record.push(args))
  assert.equal(wrapped.custom, painter.custom)
  assert.equal(wrapped.measure('abc').width, 21)
  wrapped.fillRoundRect(1, 2, 3, 4)
  const fill = painter.calls.find((call) => call.method === 'fillRoundRect')
  assert.deepEqual({ x: fill.x, y: fill.y, w: fill.w, h: fill.h }, { x: 1, y: 2, w: 3, h: 4 })
  // paragraph 经代理时内部 this.text 会进拦截（本方案的核心依据）
  const height = wrapped.paragraph('ab', 0, 0, 200, { lineHeight: LINE_HEIGHT })
  assert.equal(height, LINE_HEIGHT)
  assert.equal(record.length, 1)
  assert.equal(record[0][0], 'ab')
  // 非对象 painter 不炸
  assert.equal(wrapPainter(null, () => {}), null)
  assert.equal(wrapPainter(undefined, () => {}), undefined)
})

test('片段顺序即绘制顺序：与 painter.text 调用序列一致', () => {
  const { model, painter } = layoutParagraph({ text: 'hello world', width: 50 })
  const drawn = painter.calls.filter((call) => call.method === 'text')
  assert.deepEqual(
    drawn.map((call) => call.text),
    model.fragments.map((fragment) => fragment.text),
  )
  assert.deepEqual(
    drawn.map((call) => [call.x, call.y]),
    model.fragments.map((fragment) => [fragment.x, fragment.y]),
  )
})

test('hitTest：行间空隙按最近片段取偏移，不返回 undefined', () => {
  const model = manualModel([
    { text: 'abcd', x: 10, y: 0, w: 28, h: 10 },
    { text: 'efgh', x: 10, y: 30, w: 28, h: 10 },
  ])
  const gap = hitTest(model, 10, 18)
  assert.equal(typeof gap, 'number')
  assert.equal(gap, 0) // 竖直更近的是上一行行首
  assert.equal(hitTest(model, 10, 32), 4) // 下一行行首
  assert.equal(hitTest(model, 24, 18), 2) // 上一行中间插值
  assert.equal(hitTest(model, 40, 18), 4) // 右侧越界 → 上一行行尾
})

test('addFragment / finalize 对非法参数容错，且 finalize 幂等', () => {
  const model = createModel()
  assert.equal(addFragment(model, '', 0, 0, 10, 10, {}), null)
  assert.equal(addFragment(model, null, 0, 0, 10, 10, null), null)
  const fragment = addFragment(model, 'x', NaN, undefined, -5, 'a', null)
  assert.equal(fragment.x, 0)
  assert.equal(fragment.y, 0)
  assert.equal(fragment.w, 0)
  assert.equal(fragment.h, 0)
  assert.deepEqual(fragment.meta, {})
  finalize(model)
  assert.equal(modelText(model), 'x')
  assert.deepEqual(selectionRects(model, { start: 0, end: 1 }), []) // 宽 0 无高亮
  finalize(model)
  assert.equal(modelText(model), 'x')
})

test('selectionRects：反向区间先归一化；退化区间返回空', () => {
  const model = manualModel([
    { text: 'ab', x: 0, y: 0, w: 20, h: 10 },
    { text: 'cd', x: 20, y: 10, w: 20, h: 10 },
  ])
  assert.deepEqual(selectionRects(model, { start: 3, end: 1 }), [
    { x: 10, y: 0, w: 10, h: 10 },
    { x: 20, y: 10, w: 10, h: 10 },
  ])
  assert.deepEqual(selectionRects(model, { start: 2, end: 2 }), [])
  assert.deepEqual(selectionRects(model, null), [])
})

test('查询函数会自动 finalize（调用方忘了也不炸）', () => {
  const model = createModel()
  addFragment(model, 'ab', 0, 0, 20, 10, {})
  addFragment(model, 'cd', 20, 0, 20, 10, { lineBreak: true })
  assert.equal(modelText(model), 'ab\ncd')
  assert.equal(charAt(model, 2), '\n')
  assert.deepEqual(selectionText(model, { start: 0, end: 5 }), 'ab\ncd')
})
