import test from 'node:test'
import assert from 'node:assert/strict'

import { apply } from '../lib/index.js'

// 回归：DSH 0.3 的 webServer.register 默认要求浏览器 cookie。
// 伴生进程没有 cookie，必须先让这条 API 路由保持可匿名访问，
// 否则 /system/status 会 401 → desktopPid 恒为 0 → DSH 窗口里两套菜单同弹。
test('companion API route is reachable without the browser cookie (DSH 0.3)', () => {
  const previous = process.env.DSH_SELECTION_DISABLE_SYSTEM
  process.env.DSH_SELECTION_DISABLE_SYSTEM = '1'

  const cleanups = []
  let registered
  const ctx = {
    effect(fn) {
      cleanups.push(fn())
      return () => {}
    },
    webServer: {
      register(route) {
        registered = route
        return () => {}
      },
    },
    logger: { info() {}, warn() {} },
  }

  try {
    apply(ctx)
    assert.equal(registered?.kind, 'prefix')
    assert.equal(registered?.path, '/api/dsh-floating-assistant')
    assert.equal(registered?.auth, 'anonymous')
  } finally {
    if (previous === undefined) delete process.env.DSH_SELECTION_DISABLE_SYSTEM
    else process.env.DSH_SELECTION_DISABLE_SYSTEM = previous
    for (const cleanup of cleanups.reverse()) {
      if (typeof cleanup === 'function') cleanup()
    }
  }
})
