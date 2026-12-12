'use strict'
require('dotenv').config({ path: require('path').join(__dirname, '.env') })
process.env.MEM_ONLY = '1'

const http = require('http')
const engine = require('./lib/engine')

const PORT = Number(process.env.PORT || 8788)
const KEY = process.env.AGENT_API_KEY || ''

function json(res, code, b) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' })
  res.end(JSON.stringify(b))
}
function readBody(req) {
  return new Promise((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b)) })
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const p = url.pathname
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }); return res.end() }
  if (KEY && req.headers['x-api-key'] !== KEY) return json(res, 401, { error: 'yetkisiz' })

  if (req.method === 'GET' && p === '/health') return json(res, 200, { ok: true, ...engine.stats() })
  if (req.method === 'GET' && p === '/api/queue') {
    const sec = url.searchParams.get('secrets') === '1'
    return json(res, 200, { ...engine.stats(), items: engine.list(sec) })
  }
  if (req.method === 'POST' && p === '/api/kick') { engine.tick().catch(() => {}); return json(res, 200, { ok: true }) }

  if (req.method === 'POST' && p === '/api/queue') {
    let b = {}
    try { b = JSON.parse(await readBody(req) || '{}') } catch (e) { return json(res, 400, { error: 'json' }) }
    const list = Array.isArray(b.items) ? b.items : [b]
    const ok = [], dup = [], bad = []
    for (const i of list) {
      const r = engine.add(i)
      if (r.error) bad.push(r.error)
      else if (r.dup) dup.push(r.dup)
      else ok.push(r.item)
    }
    engine.tick().catch(() => {})
    return json(res, 200, { added: ok.length, duplicate: dup, invalid: bad })
  }

  const m = p.match(/^\/api\/queue\/([0-9a-f-]{36})\/retry$/)
  if (req.method === 'POST' && m) {
    const r = engine.retry(m[1])
    if (!r) return json(res, 404, { error: 'yok' })
    engine.tick().catch(() => {})
    return json(res, 200, r)
  }

  const d = p.match(/^\/api\/queue\/([0-9a-f-]{36})$/)
  if (req.method === 'DELETE' && d) return engine.remove(d[1]) ? json(res, 200, { ok: true }) : json(res, 404, { error: 'yok' })

  json(res, 404, { error: 'yok' })
})

server.on('error', (e) => { engine.log('SUNUCU HATA:', e.message); process.exit(1) })
server.listen(PORT, '127.0.0.1', () => engine.log('HAZIR port ' + PORT))
engine.start()
process.on('SIGINT', () => { engine.stop(); process.exit(0) })