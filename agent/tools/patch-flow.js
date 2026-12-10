'use strict'
const fs = require('fs')
const path = require('path')
const R = path.join(__dirname, '..')

let a = fs.readFileSync(path.join(R, 'riot-agent.js'), 'utf8')
if (!a.includes('const px = parseProxy')) {
  const f1 = '  const base = {\n    headless:'
  if (!a.includes(f1)) { console.error('capakA1 yok'); process.exit(1) }
  a = a.replace(f1, '  const px = parseProxy(proxyUrl || process.env.PROXY)\n  const base = {\n    headless:')
  const f2 = '...(proxyUrl || process.env.PROXY) ? { proxy: parseProxy(proxyUrl || process.env.PROXY) } : {})'
  if (!a.includes(f2)) { console.error('capakA2 yok'); process.exit(1) }
  a = a.replace(f2, '...(px ? { proxy: px } : {})')
  const f3 = '  return { ctx, page }'
  if (!a.includes(f3)) { console.error('capakA3 yok'); process.exit(1) }
  a = a.replace(f3, '  return { ctx, page, proxy: px }')
  fs.writeFileSync(path.join(R, 'riot-agent.js'), a)
  console.log('riot-agent yamalandi')
}

let l = fs.readFileSync(path.join(R, 'riot-login.js'), 'utf8')
if (!l.includes('module.exports')) {
  l = l.replace('\nmain().catch(', '\nif (require.main === module) main().catch(')
  l = l.replace("process.on('SIGINT'", "module.exports = { login, isLoggedIn }\n\nprocess.on('SIGINT'")
  fs.writeFileSync(path.join(R, 'riot-login.js'), l)
  console.log('riot-login yamalandi')
}

let g = fs.readFileSync(path.join(R, 'agent.js'), 'utf8')
if (!g.includes('--once')) {
  const f = '  while (!stopping) {'
  if (!g.includes(f)) { console.error('capakG yok'); process.exit(1) }
  g = g.replace(f, '  if (process.argv.includes(\'--once\')) { await tick(); await new Promise((r) => setTimeout(r, 500)); return }\n' + f)
  fs.writeFileSync(path.join(R, 'agent.js'), g)
  console.log('agent yamalandi')
}
