import http from 'node:http'
import { readFileSync, mkdirSync, chmodSync } from 'node:fs'
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { change, effective } from './pricing.mjs'

const dir = fileURLToPath(new URL('.', import.meta.url))
const load = name => JSON.parse(readFileSync(join(dir, '../src/data', name), 'utf8'))
const { categories, products } = load('vk-catalog.json')
const catalog = [...load('legacy-catalog.json'), ...products].filter(p => !p.assortment)
const categoryById = new Map(categories.map(c => [c.id, c.name]))
const password = process.env.ADMIN_PASSWORD
if (!password || password.length < 14 || Buffer.byteLength(password) > 1024) {
  console.error('Укажи ADMIN_PASSWORD (от 14 символов) в .env.admin.')
  process.exit(1)
}
const salt = randomBytes(32)
const passwordKey = scryptSync(password, salt, 32)
const port = Number(process.env.ADMIN_PORT ?? 4175)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Неверный ADMIN_PORT.')
const origin = 'http://127.0.0.1:' + port
const data = process.env.ADMIN_DATA_DIR ?? join(dir, '.data')
mkdirSync(data, { recursive: true, mode: 0o700 })
const dbPath = join(data, 'prices.sqlite')
const db = new DatabaseSync(dbPath)
if (process.platform !== 'win32') chmodSync(dbPath, 0o600)
db.exec(`
CREATE TABLE IF NOT EXISTS prices (id TEXT PRIMARY KEY, price INTEGER, discount INTEGER NOT NULL DEFAULT 0, until INTEGER) STRICT;
CREATE TABLE IF NOT EXISTS meta (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL) STRICT;
INSERT OR IGNORE INTO meta VALUES (1, 0);
`)
const readPrices = db.prepare('SELECT * FROM prices')
const revision = db.prepare('SELECT revision FROM meta WHERE id=1')
const writePrice = db.prepare('INSERT INTO prices VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET price=excluded.price, discount=excluded.discount, until=excluded.until')
const advance = db.prepare('UPDATE meta SET revision=revision+1 WHERE id=1')
const assets = new Map([
  ['/', ['text/html; charset=utf-8', readFileSync(join(dir, 'index.html'))]],
  ['/app.js', ['text/javascript; charset=utf-8', readFileSync(join(dir, 'app.js'))]],
  ['/style.css', ['text/css; charset=utf-8', readFileSync(join(dir, 'style.css'))]],
])
const hash = token => createHash('sha256').update(token).digest('hex')
const sessions = new Map()
const cookie = (token, maxAge) => 'admin_session=' + token + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + maxAge
let attempts = []
const json = (res, code, payload) => res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(payload))
const currentItems = (now = Date.now()) => {
  const saved = new Map(readPrices.all().map(row => [row.id, row]))
  return catalog.map(p => {
    const row = saved.get(p.id) ?? { price: p.price === null ? null : Math.round(p.price * 100), discount: 0, until: null }
    return { id: p.id, name: p.name, article: p.sku ?? p.article ?? '', category: categoryById.get(p.category) ?? p.category,
      price: row.price, discount: row.discount, until: row.until, effective: effective(row, now) }
  })
}
async function body(req) {
  if (req.headers['content-type'] !== 'application/json') throw new Error('Нужен запрос JSON.')
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > 65536) throw new Error('Слишком большой запрос.')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
function preview(rules, now) {
  if (!Array.isArray(rules) || !rules.length || rules.length > catalog.length) throw new Error('Отметь хотя бы один товар.')
  const items = new Map(currentItems(now).map(item => [item.id, item]))
  const ids = new Set()
  return rules.map(rule => {
    if (!rule || !items.has(rule.id) || ids.has(rule.id)) throw new Error('Неверный или повторяющийся товар.')
    ids.add(rule.id)
    const item = items.get(rule.id)
    try {
      const next = change(item, rule, now)
      return { next, before: item.effective, after: effective(next, now) }
    } catch (e) { throw new Error(item.name + ': ' + e.message) }
  })
}

http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
  if (req.headers.host !== new URL(origin).host) return json(res, 403, { error: 'Открой ' + origin })
  const method = req.method, path = req.url
  if (method === 'GET' && assets.has(path)) {
    const [type, content] = assets.get(path)
    return res.writeHead(200, { 'Content-Type': type }).end(content)
  }
  if (method === 'POST' && (req.headers.origin !== origin || req.headers['x-catalog-admin'] !== '1')) {
    return json(res, 403, { error: 'Запрос не с этой страницы.' })
  }
  const now = Date.now()
  for (const [key, session] of sessions) if (session.expires <= now) sessions.delete(key)
  const raw = req.headers.cookie?.match(/(?:^|; )admin_session=([a-f0-9]{64})(?:;|$)/)?.[1]
  const key = raw && hash(raw)
  const session = key && sessions.get(key)
  try {
    if (method === 'POST' && path === '/api/login') {
      attempts = attempts.filter(time => time > now - 60_000)
      if (attempts.length >= 5) return json(res, 429, { error: 'Слишком много попыток. Попробуй через минуту.' })
      attempts.push(now)
      const input = (await body(req))?.password
      if (typeof input !== 'string' || Buffer.byteLength(input) > 1024 || !timingSafeEqual(scryptSync(input, salt, 32), passwordKey)) {
        return json(res, 401, { error: 'Неверный пароль.' })
      }
      attempts = []
      if (session) sessions.delete(key)
      if (sessions.size >= 64) sessions.delete(sessions.keys().next().value)
      const token = randomBytes(32).toString('hex')
      sessions.set(hash(token), { expires: now + 8 * 3600000, review: null })
      res.setHeader('Set-Cookie', cookie(token, 28800))
      return json(res, 200, { ok: true })
    }
    if (!path?.startsWith('/api/')) return json(res, 404, { error: 'Страница не найдена.' })
    if (!session) return json(res, 401, { error: 'Войди в админку.' })
    if (method === 'POST' && path === '/api/logout') {
      sessions.delete(key)
      res.setHeader('Set-Cookie', cookie('', 0))
      return json(res, 200, { ok: true })
    }
    if (method === 'GET' && path === '/api/catalog') return json(res, 200, { revision: revision.get().revision, items: currentItems(now) })
    if (method === 'POST' && path === '/api/preview') {
      const input = await body(req)
      if (input?.revision !== revision.get().revision) return json(res, 409, { error: 'Цены уже изменились. Обнови каталог и подготовь предпросмотр заново.' })
      const rows = preview(input.rules, now)
      const id = randomBytes(24).toString('hex')
      session.review = { id, revision: input.revision, rules: input.rules, rows, expires: now + 600000 }
      return json(res, 200, { id, rows })
    }
    if (method === 'POST' && path === '/api/save') {
      const input = await body(req)
      const review = session.review
      if (!review || input?.id !== review.id || now >= review.expires) return json(res, 409, { error: 'Сначала обнови предпросмотр.' })
      session.review = null
      db.exec('BEGIN IMMEDIATE')
      try {
        if (review.revision !== revision.get().revision) {
          db.exec('ROLLBACK')
          return json(res, 409, { error: 'Цены уже изменились. Обнови каталог и подготовь предпросмотр заново.' })
        }
        let rows
        try { rows = preview(review.rules, now) } catch { rows = null }
        if (!rows || rows.some((r, i) => r.before !== review.rows[i].before || r.after !== review.rows[i].after)) {
          db.exec('ROLLBACK')
          return json(res, 409, { error: 'Одна из акций закончилась. Обнови предпросмотр.' })
        }
        for (const { next } of rows) writePrice.run(next.id, next.price, next.discount, next.until)
        advance.run()
        db.exec('COMMIT')
        return json(res, 200, { count: rows.length, revision: revision.get().revision, items: currentItems(now) })
      } catch (e) {
        try { db.exec('ROLLBACK') } catch {}
        throw e
      }
    }
    return json(res, 404, { error: 'Страница не найдена.' })
  } catch (e) {
    if (e.code?.startsWith('ERR_SQLITE')) {
      console.error(e.message)
      return json(res, 500, { error: 'Не удалось сохранить данные. Изменения не применены.' })
    }
    return json(res, 400, { error: e instanceof SyntaxError ? 'Неверный формат запроса.' : e.message })
  }
}).listen(port, '127.0.0.1', () => console.log('Тестовая админка: ' + origin))
