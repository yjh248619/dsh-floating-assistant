/**
 * 文本片段布局 / 选区（纯函数，无 I/O）。
 *
 * 为什么不重写换行算法：`painter.paragraph` 本来就是**逐 token 调 `painter.text()`** 画出来的
 * （空格 / CJK 单字 / 拉丁词，见 companion/native/gdi.mjs 的 tokenize + paragraph）。
 * 换行坐标在真正绘制的那一刻已经算好，所以用 `wrapPainter` 在 `text()` 上把
 * `(text, x, y, w, h)` 记下来，就拿到了和屏幕上一模一样的片段矩形 —— 零视觉变化，
 * 也不可能和排版结果分叉。重写一份换行/测量算法会立刻与真实绘制错位（粗体、等宽、
 * 行内公式、maxHeight 裁剪都会不同步）；代理 painter 才能零视觉变化，这是本模块的前提。
 *
 * 数据形状：
 *   model    = { fragments: Fragment[], text: string, ready: boolean }
 *   Fragment = { text, x, y, w, h, meta, start, end }
 * - 片段按**绘制顺序**追加；`start`/`end` 是 `modelText()` 里的 UTF-16 下标（finalize 时算）。
 * - 相邻片段默认直接相连；`meta.lineBreak === true` 的片段前补一个 '\n'，那个 '\n'
 *   不属于任何片段（该片段的 start 指向 '\n' 之后的第一个字符）。
 * - 所有偏移都是 UTF-16 下标；对 null / 非数字 / 越界偏移一律容错，不抛异常
 *   （charAt 负数按 0 处理、越界返回 ''）。
 * - 行内公式由调用方以 `'$x^2$'` 形式 addFragment（本模块不解析 TeX）。
 */

/** 拉丁单词：双击时这组字符算一个词（空白另算，标点单独成词）。 */
const LATIN_WORD = /[A-Za-z0-9_'’-]/u
const WHITESPACE = /\s/u

function isModel(model) {
  return model !== null && typeof model === 'object' && Array.isArray(model.fragments)
}

function toFinite(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/** 把任意偏移夹到 [0, length]；非数字按 0。 */
function clampOffset(value, length) {
  const number = toFinite(value, 0)
  if (!(number > 0)) return 0
  if (number >= length) return length
  return Math.trunc(number)
}

/** 取 range 的字段（range 允许是 null/undefined/非对象）。 */
function rangeField(range, field) {
  return range !== null && typeof range === 'object' ? range[field] : undefined
}

/** CJK 判定：与 gdi.mjs / ui.mjs 的 isCjk 保持一致，另加扩展 B 区。 */
function isCjkCodePoint(code) {
  return (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x20000 && code <= 0x2ffff)
  )
}

/** [index, index+charLength) 处的字符（按码点取，避免劈开代理对）。 */
function charSpanAt(text, index) {
  const code = text.codePointAt(index)
  if (code === undefined) return { text: '', start: index, end: index }
  const char = String.fromCodePoint(code)
  return { text: char, start: index, end: index + char.length }
}

/** 片段内 x 线性插值成字符偏移：`(x - frag.x) / frag.w * text.length`，再夹到 [0, len]。 */
function offsetInFragment(fragment, x) {
  const length = fragment.text.length
  if (length === 0) return fragment.start
  if (!(fragment.w > 0)) return fragment.start
  const ratio = Math.min(1, Math.max(0, (x - fragment.x) / fragment.w))
  return fragment.start + Math.min(length, Math.max(0, Math.round(ratio * length)))
}

/** 懒 finalize：addFragment 之后第一次查询会自动重算。 */
function ensureFinalized(model) {
  if (!isModel(model)) return null
  if (model.ready !== true) finalize(model)
  return model
}

/** 新建一个空模型。 */
export function createModel() {
  return { fragments: [], text: '', ready: false }
}

/**
 * 追加一个绘制片段（顺序即绘制顺序）。
 *
 * @param model - createModel() 的模型。
 * @param text - 实际画出来的字（CJK 单字 / 拉丁词 / 符号；行内公式传 `'$x^2$'`）。
 * @param x - 片段左上角 x（物理像素，与 painter.text 的入参同一坐标系）。
 * @param y - 片段左上角 y。
 * @param w - 片段宽度（painter.text 的 w，通常已含 2px 余量）。
 * @param h - 片段高度（行高）。
 * @param meta - `{ turnId, kind: 'source'|'question'|'answer', style, lineBreak? }`。
 * @returns 新片段；模型无效或文本为空时返回 null。
 */
export function addFragment(model, text, x, y, w, h, meta) {
  if (!isModel(model)) return null
  const content = typeof text === 'string' ? text : text === null || text === undefined ? '' : String(text)
  if (content === '') return null
  const fragment = {
    text: content,
    x: toFinite(x, 0),
    y: toFinite(y, 0),
    w: Math.max(0, toFinite(w, 0)),
    h: Math.max(0, toFinite(h, 0)),
    meta: meta !== null && typeof meta === 'object' ? meta : {},
    start: 0,
    end: 0,
  }
  model.fragments.push(fragment)
  model.ready = false
  return fragment
}

/**
 * 计算每个片段的全局 start/end，并拼出全文。
 *
 * 换行标记只在 `meta.lineBreak === true` 且片段非空时插入：那个 '\n' 不属于任何片段，
 * 因此 `fragment.start` 指向换行后的第一个字符。可重复调用（幂等）。
 */
export function finalize(model) {
  if (!isModel(model)) return model
  let offset = 0
  const parts = []
  for (const fragment of model.fragments) {
    if (fragment === null || typeof fragment !== 'object') continue
    const text = typeof fragment.text === 'string' ? fragment.text : ''
    const lineBreak = fragment.meta !== null && fragment.meta !== undefined && fragment.meta.lineBreak === true
    if (text !== '' && lineBreak) {
      parts.push('\n')
      offset += 1
    }
    fragment.start = offset
    fragment.end = offset + text.length
    if (text !== '') parts.push(text)
    offset = fragment.end
  }
  model.text = parts.join('')
  model.ready = true
  return model
}

/** 全文（片段按序拼接，lineBreak 处补 '\n'）。 */
export function modelText(model) {
  const safe = ensureFinalized(model)
  return safe === null ? '' : safe.text
}

/** 偏移处的字符；负数按 0、越界返回 ''。 */
export function charAt(model, offset) {
  const text = modelText(model)
  const index = clampOffset(offset, text.length)
  return index < text.length ? text[index] : ''
}

/**
 * 命中测试：先看矩形包含，再按 |x| 距离取最近片段（y 距离参与打平手，
 * 避免行间空隙这种点返回 undefined）。
 *
 * @returns 全局字符偏移；空模型返回 0。
 */
export function hitTest(model, x, y) {
  const safe = ensureFinalized(model)
  if (safe === null || safe.fragments.length === 0) return 0
  const px = toFinite(x, 0)
  const py = toFinite(y, 0)
  let best = null
  let bestDx = Infinity
  let bestDy = Infinity
  for (const fragment of safe.fragments) {
    if (fragment === null || typeof fragment !== 'object') continue
    const right = fragment.x + fragment.w
    const bottom = fragment.y + fragment.h
    if (px >= fragment.x && px <= right && py >= fragment.y && py <= bottom) {
      return offsetInFragment(fragment, px)
    }
    const dx = px < fragment.x ? fragment.x - px : px > right ? px - right : 0
    const dy = py < fragment.y ? fragment.y - py : py > bottom ? py - bottom : 0
    // |x| 距离优先；相等时由 y 距离打平手（同一列的多行里取竖直更近的那行）。
    if (dx < bestDx - 1e-9 || (Math.abs(dx - bestDx) <= 1e-9 && dy < bestDy - 1e-9)) {
      best = fragment
      bestDx = dx
      bestDy = dy
    }
  }
  return best === null ? 0 : offsetInFragment(best, px)
}

/** 归一化选区：交换并夹到 [0, modelText().length]，返回 {start,end} 且 start <= end。 */
export function normalizeRange(model, a, b) {
  const length = modelText(model).length
  const start = clampOffset(a, length)
  const end = clampOffset(b, length)
  return start <= end ? { start, end } : { start: end, end: start }
}

/** 选区是否退化成插入点（null 也按退化处理）。 */
export function isCollapsed(range) {
  if (range === null || typeof range !== 'object') return true
  return toFinite(range.start, 0) === toFinite(range.end, 0)
}

/**
 * 选区对应的复制文本。
 *
 * 片段间默认无缝；换行/换块由 `meta.lineBreak` 产生的 '\n' 自动含在 modelText 里，
 * 所以直接按全局偏移切片即可（选到行首不会带上前一行的换行）。
 */
export function selectionText(model, range) {
  const text = modelText(model)
  const normalized = normalizeRange(model, rangeField(range, 'start'), rangeField(range, 'end'))
  return text.slice(normalized.start, normalized.end)
}

/**
 * 选区高亮矩形（按片段顺序、跨行/跨 turn 都不合并）。
 *
 * 首尾片段按字符比例裁宽：`x = frag.x + frag.w * localStart/len`、
 * `w = frag.w * (localEnd - localStart)/len`；中间片段整段返回。
 */
export function selectionRects(model, range) {
  const safe = ensureFinalized(model)
  if (safe === null) return []
  const normalized = normalizeRange(safe, rangeField(range, 'start'), rangeField(range, 'end'))
  if (normalized.start === normalized.end) return []
  const rects = []
  for (const fragment of safe.fragments) {
    if (fragment === null || typeof fragment !== 'object') continue
    const length = fragment.text.length
    if (length === 0 || !(fragment.w > 0)) continue
    if (fragment.end <= normalized.start || fragment.start >= normalized.end) continue
    const localStart = Math.max(0, normalized.start - fragment.start)
    const localEnd = Math.min(length, normalized.end - fragment.start)
    if (localEnd <= localStart) continue
    rects.push({
      x: fragment.x + (fragment.w * localStart) / length,
      y: fragment.y,
      w: (fragment.w * (localEnd - localStart)) / length,
      h: fragment.h,
    })
  }
  return rects
}

/**
 * 双击选词。
 *
 * - 拉丁：`[A-Za-z0-9_'’-]` 连续段（跨片段也连续，因为查的是 modelText）；
 * - CJK：取一个码点（单字）；
 * - 标点/其他：单独成词；
 * - 空白（含换行）：退化成插入点（没有可选的词）。
 *
 * @returns {start,end}；空模型返回 {start:0,end:0}。
 */
export function wordRangeAt(model, offset) {
  const text = modelText(model)
  const length = text.length
  if (length === 0) return { start: 0, end: 0 }
  const index = clampOffset(offset, length)
  // 点在正文末尾时用最后一个字符判断"点在哪个词上"。
  const probe = index >= length ? length - 1 : index
  const span = charSpanAt(text, probe)
  if (span.text === '' || WHITESPACE.test(span.text)) return { start: index, end: index }
  if (isCjkCodePoint(span.text.codePointAt(0))) return { start: span.start, end: span.end }
  if (LATIN_WORD.test(span.text)) {
    let start = span.start
    let end = span.end
    while (start > 0) {
      const previous = charSpanAt(text, start - 1)
      if (previous.text === '' || !LATIN_WORD.test(previous.text)) break
      start = previous.start
    }
    while (end < length) {
      const next = charSpanAt(text, end)
      if (next.text === '' || !LATIN_WORD.test(next.text)) break
      end = next.end
    }
    return { start, end }
  }
  return { start: span.start, end: span.end }
}

/**
 * 包一层 painter：只拦截 `text()`，回调记录后再**原样绘制**。
 *
 * 其余属性原样返回；方法统一转调 target 的真实实现，但 `this` 绑在代理上 ——
 * 这是关键：`paragraph` 内部用 `this.text` / `this.measure` 逐 token 画字，
 * 若把 `this` 绑回 target，内部调用会直接绕过拦截，一个片段都记不到。
 *
 * 回调抛错一律吞掉：记录失败绝不能让画面炸掉或少画。
 *
 * @param painter - gdi.mjs 的 painterFromHdc() 产物（或测试里的假 painter）。
 * @param onFragment - `(text, x, y, w, h, options) => void`。
 * @returns 代理 painter；painter 非法时原样返回。
 */
export function wrapPainter(painter, onFragment) {
  if (painter === null || (typeof painter !== 'object' && typeof painter !== 'function')) return painter
  const record = typeof onFragment === 'function' ? onFragment : null
  const recordedText = (text, x, y, w, h, options) => {
    if (record !== null) {
      try {
        record(text, x, y, w, h, options)
      } catch {
        // 记录是旁路：失败就少一个片段，绘制必须照旧。
      }
    }
    if (typeof painter.text !== 'function') return undefined
    return painter.text(text, x, y, w, h, options)
  }
  const wrapped = new Proxy(painter, {
    get(target, property, receiver) {
      if (property === 'text') return recordedText
      const value = Reflect.get(target, property, target)
      if (typeof value !== 'function') return value
      // 绑到 receiver（代理）而不是 target：paragraph 内部 this.text 要能再次进 trap。
      return value.bind(receiver)
    },
  })
  return wrapped
}
