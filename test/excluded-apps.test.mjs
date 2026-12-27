import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { excludedAppsFrom, loadExcludedApps, normalizeAppKey } from '../companion/app-filter.mjs'

test('normalizeAppKey：路径取 basename、去空白、转小写', () => {
  assert.equal(normalizeAppKey('  C:\\Program Files\\WorkBuddy\\WorkBuddy-app.exe  '), 'workbuddy-app.exe')
  assert.equal(normalizeAppKey('WorkBuddy-app.exe'), 'workbuddy-app.exe')
  assert.equal(normalizeAppKey(123), '')
  assert.equal(normalizeAppKey('   '), '')
})

test('excludedAppsFrom：去重、忽略非字符串、保留 exe basename', () => {
  const got = excludedAppsFrom({
    excludedApps: ['WorkBuddy-app.exe', ' workbuddy-app.exe ', 'C:\\Apps\\Foo.exe', null, 42, ''],
  })
  assert.deepEqual([...got].sort(), ['foo.exe', 'workbuddy-app.exe'])
  assert.deepEqual([...excludedAppsFrom({})], [])
  assert.deepEqual([...excludedAppsFrom({ excludedApps: 'WorkBuddy-app.exe' })], [])
})

test('loadExcludedApps：缺文件 / 坏 JSON 都返回空集', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-excluded-apps-'))
  try {
    assert.deepEqual([...loadExcludedApps(join(dir, 'missing.json'))], [])
    const file = join(dir, 'dsh-floating-assistant.json')
    await writeFile(file, '{ not json', 'utf8')
    assert.deepEqual([...loadExcludedApps(file)], [])
    await writeFile(file, JSON.stringify({ excludedApps: ['C:\\Apps\\WorkBuddy-app.exe'] }), 'utf8')
    assert.deepEqual([...loadExcludedApps(file)], ['workbuddy-app.exe'])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
