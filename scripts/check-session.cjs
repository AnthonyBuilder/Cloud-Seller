// Testa sessão expirada, arquivo de login corrompido e logout (Electron simulado): node scripts/check-session.cjs
const Module = require('node:module'), path = require('node:path'), os = require('node:os'), fs = require('node:fs')
const assert = require('node:assert/strict')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-'))
const handlers = {}
const electron = {
  app: { whenReady: () => new Promise(() => {}), getPath: () => tmp, on() {}, setLoginItemSettings() {}, quit() {} },
  BrowserWindow: class {}, dialog: {}, Menu: {}, nativeImage: {}, powerSaveBlocker: {}, Tray: class {},
  ipcMain: { handle: (n, f) => { handlers[n] = f } },
  shell: {},
  safeStorage: { isEncryptionAvailable: () => true, encryptString: s => Buffer.from(s), decryptString: b => { const t = b.toString(); if (t === 'LIXO') throw new Error('decrypt'); return t } },
}
const orig = Module._load
Module._load = function (req, ...a) { return req === 'electron' ? electron : req === 'chokidar' ? { watch() { return { on() {}, close: async () => {} } } } : orig.call(this, req, ...a) }
require(path.join(__dirname, '../desktop/main.cjs'))
const auth = path.join(tmp, 'auth.json')
;(async () => {
  // 1) arquivo corrompido: não pode quebrar o app
  fs.writeFileSync(auth, 'LIXO')
  let st = await handlers['backup:get-state']()
  assert.equal(st.connected, false); assert.equal(fs.existsSync(auth), false)
  // 2) expirado sem refresh token: limpa disco e fica desconectado
  fs.writeFileSync(auth, JSON.stringify({ idToken: 'x', refreshToken: '', expiresAt: Date.now() - 1000 }))
  st = await handlers['backup:get-state']()
  assert.equal(st.connected, false); assert.equal(fs.existsSync(auth), false)
  assert.match(st.sessionExpiredMessage, /expirou/)
  st = await handlers['backup:get-state']()
  assert.equal(st.connected, false); assert.equal(st.sessionExpiredMessage, '')
  // 3) sessão válida e logout
  fs.writeFileSync(auth, JSON.stringify({ idToken: 'x', refreshToken: 'r', expiresAt: Date.now() + 3600e3 }))
  st = await handlers['backup:get-state'](); assert.equal(st.connected, true)
  await handlers['backup:logout']()
  assert.equal(fs.existsSync(auth), false)
  st = await handlers['backup:get-state'](); assert.equal(st.connected, false)
  console.log('SMOKE OK')
})().catch(e => { console.error(e); process.exit(1) })
