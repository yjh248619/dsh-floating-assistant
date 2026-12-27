/**
 * 「不在这些应用里划词」的排除名单。
 *
 * 设置里存的是 exe basename 的小写列表（例如 `workbuddy-app.exe`）。这里把
 * 用户可能填的完整路径、大小写混写统一规整；读不到设置文件就当空名单。
 */
import { readFileSync } from 'node:fs'

/** 把路径或进程名规整成小写 exe basename；不合法返回空串。 */
export function normalizeAppKey(value) {
  if (typeof value !== 'string') return ''
  return value.trim().replace(/\\/g, '/').split('/').pop().toLowerCase().slice(0, 80)
}

/** 从设置对象读 `excludedApps`，规整成 Set；无效值忽略，最多 100 条。 */
export function excludedAppsFrom(settings) {
  const list = settings !== null && typeof settings === 'object' ? settings.excludedApps : undefined
  if (!Array.isArray(list)) return new Set()
  const out = new Set()
  for (const item of list) {
    const key = normalizeAppKey(item)
    if (key !== '') out.add(key)
    if (out.size >= 100) break
  }
  return out
}

/** 读设置文件里的 excludedApps；缺文件、坏 JSON 一律空集。 */
export function loadExcludedApps(path, readFile = readFileSync) {
  try {
    return excludedAppsFrom(JSON.parse(readFile(path, 'utf8')))
  } catch {
    return new Set()
  }
}
