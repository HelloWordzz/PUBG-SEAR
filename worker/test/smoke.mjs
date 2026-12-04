import worker from '../src/index.js'

const env = {}
let failed = 0

function assert(cond, msg) {
  if (cond) {
    console.log('ok - ' + msg)
  } else {
    failed++
    console.error('FAIL - ' + msg)
  }
}

async function hit(path) {
  const res = await worker.fetch(new Request('http://localhost' + path), env, {})
  let body = null
  try {
    body = await res.json()
  } catch (e) {}
  return { status: res.status, body, demo: res.headers.get('x-demo-mode') === '1' }
}

const s = await hit('/api/search?platform=steam&name=DemoPlayer')
assert(s.status === 200, 'search returns 200')
assert(s.demo, 'search is demo mode')
assert(s.body.name === 'DemoPlayer', 'search echoes name')
assert(Array.isArray(s.body.matchIds) && s.body.matchIds.length === 10, 'search returns 10 match ids')

const s2 = await hit('/api/search?platform=steam&name=DemoPlayer')
assert(
  JSON.stringify(s2.body.matchIds) === JSON.stringify(s.body.matchIds),
  'search is deterministic'
)

const season = await hit('/api/season?platform=steam')
assert(season.status === 200 && season.body.seasonId === 'demo-season', 'season returns demo season')
assert(season.demo, 'season is demo mode')

const stats = await hit('/api/stats?platform=steam&playerId=abc123&seasonId=demo-season')
assert(stats.status === 200, 'stats returns 200')
assert(stats.body.gameModeStats && stats.body.gameModeStats['squad-fpp'], 'stats has squad-fpp')
assert(
  stats.body.gameModeStats['squad-fpp'].roundsPlayed > 0 &&
    stats.body.gameModeStats['squad-fpp'].kills >= 0,
  'stats has plausible numbers'
)
assert(stats.body.ranked && stats.body.ranked.squad, 'stats has ranked')
assert(stats.body.lifetime && stats.body.lifetime.solo, 'stats has lifetime')

const stats2 = await hit('/api/stats?platform=steam&playerId=abc123&seasonId=demo-season')
assert(
  stats2.body.gameModeStats['squad-fpp'].roundsPlayed ===
    stats.body.gameModeStats['squad-fpp'].roundsPlayed,
  'stats is deterministic per player'
)

const m = await hit('/api/match?platform=steam&matchId=demo-match-3&name=DemoPlayer')
assert(m.status === 200, 'match returns 200')
assert(m.body.teamCount >= 13, 'match has teamCount')
assert(
  m.body.teams.some((t) => t.participants.some((p) => p.name === 'DemoPlayer')),
  'match includes the searched player'
)
assert(m.body.mapName && m.body.gameMode && m.body.playedAt, 'match has core fields')

const pre = await worker.fetch(
  new Request('http://localhost/api/search', { method: 'OPTIONS' }),
  env,
  {}
)
assert(pre.status === 204, 'OPTIONS preflight returns 204')
assert(pre.headers.get('access-control-allow-origin') === '*', 'CORS header present')

const bad = await hit('/api/search?platform=wow&name=x')
assert(bad.status === 400, 'invalid platform rejected with 400')

const missing = await hit('/api/search?platform=steam&name=')
assert(missing.status === 400, 'missing name rejected with 400')

const notFound = await hit('/api/unknown')
assert(notFound.status === 404, 'unknown route returns 404')

const env2 = { PUBG_API_KEY: 'fake-key-for-real-path-check' }
const realRes = await worker.fetch(
  new Request('http://localhost/api/search?platform=steam&name=x'),
  env2,
  {}
)
const realBody = await realRes.json().catch(() => ({}))
assert(realRes.status === 502, 'real mode with fake key returns 502')
assert(
  ['UPSTREAM_UNAUTHORIZED', 'UPSTREAM_UNREACHABLE', 'UPSTREAM_ERROR'].includes(realBody.error),
  'real mode error code is UPSTREAM_*'
)

console.log(failed === 0 ? '\nALL PASSED' : '\n' + failed + ' FAILED')
process.exit(failed === 0 ? 0 : 1)
