const API_BASE = 'https://api.pubg.com'
const PLATFORMS = ['steam', 'psn', 'xbox', 'kakao', 'console']
const MEM_TTL = {
  season: 21600000,
  stats: 300000,
  match: 604800000
}
const memCache = new Map()

function cors(extra = {}) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    ...extra
  }
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(extra) }
  })
}

function memoGet(key) {
  const hit = memCache.get(key)
  if (hit && Date.now() - hit.t < hit.ttl) return hit.v
  return undefined
}

function memoSet(key, v, ttl) {
  memCache.set(key, { v, t: Date.now(), ttl })
  if (memCache.size > 500) {
    const first = memCache.keys().next().value
    memCache.delete(first)
  }
}

async function upstream(path, env, attempt = 0) {
  let res
  try {
    res = await fetch(API_BASE + path, {
      headers: {
        Authorization: 'Bearer ' + env.PUBG_API_KEY,
        Accept: 'application/vnd.api+json'
      },
      signal: AbortSignal.timeout(15000)
    })
  } catch (e) {
    return { unreachable: true }
  }
  if (res.status === 429 && attempt < 2) {
    try {
      if (res.body) res.body.cancel()
    } catch (e) {}
    await new Promise((r) =>
      setTimeout(r, 1000 + attempt * 1500 + Math.floor(Math.random() * 500))
    )
    return upstream(path, env, attempt + 1)
  }
  if (res.status === 404) return { notFound: true }
  if (res.status === 429) return { busy: true }
  if (res.status === 401) return { badKey: true }
  if (res.status === 403) return { forbidden: true, status: 403 }
  if (!res.ok) return { failed: true, status: res.status }
  return { data: await res.json() }
}

function upstreamError(r) {
  if (r.unreachable) return json({ error: 'UPSTREAM_UNREACHABLE' }, 502)
  if (r.badKey) return json({ error: 'UPSTREAM_UNAUTHORIZED' }, 502)
  if (r.busy) return json({ error: 'RATE_LIMITED' }, 429)
  if (r.failed || r.forbidden) return json({ error: 'UPSTREAM_ERROR', upstream: r.status }, 502)
  return null
}

function pickStats(r, hard, key) {
  if (hard || !r.data) return {}
  const attrs = r.data && r.data.data && r.data.data.attributes
  return (attrs && attrs[key]) || {}
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors() })
    }
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/')) return json({ error: 'NOT_FOUND' }, 404)
    return handleApi(url, env)
  }
}

async function handleApi(url, env) {
  const route = url.pathname.slice(4)
  const q = url.searchParams
  const platform = (q.get('platform') || 'steam').toLowerCase()
  const demo = !env.PUBG_API_KEY
  try {
    if (!PLATFORMS.includes(platform)) return json({ error: 'BAD_PLATFORM' }, 400)
    if (route === '/search') {
      const name = (q.get('name') || '').trim()
      if (!name) return json({ error: 'MISSING_NAME' }, 400)
      return await handleSearch(platform, name, env, demo)
    }
    if (route === '/season') return await handleSeason(platform, env, demo)
    if (route === '/stats') {
      const playerId = q.get('playerId')
      const seasonId = q.get('seasonId')
      if (!playerId || !seasonId) return json({ error: 'MISSING_PARAMS' }, 400)
      return await handleStats(platform, playerId, seasonId, env, demo)
    }
    if (route === '/match') {
      const matchId = q.get('matchId')
      if (!matchId) return json({ error: 'MISSING_MATCH_ID' }, 400)
      return await handleMatch(platform, matchId, q.get('name'), env, demo)
    }
    return json({ error: 'NOT_FOUND' }, 404)
  } catch (e) {
    return json({ error: 'WORKER_ERROR' }, 500)
  }
}

async function handleSearch(platform, name, env, demo) {
  if (demo) return json(demoPlayer(name), 200, { 'X-Demo-Mode': '1' })
  const r = await upstream(
    `/shards/${platform}/players?filter[playerNames]=${encodeURIComponent(name)}`,
    env
  )
  const err = upstreamError(r)
  if (err) return err
  const list = (r.data && r.data.data) || []
  if (!list.length) return json({ error: 'PLAYER_NOT_FOUND' }, 404)
  const p = list[0]
  const rel = (p.relationships && p.relationships.matches && p.relationships.matches.data) || []
  return json({
    id: p.id,
    name: (p.attributes && p.attributes.name) || name,
    matchIds: rel.map((m) => m.id).slice(0, 20)
  })
}

async function handleSeason(platform, env, demo) {
  if (demo) {
    return json({ seasonId: 'demo-season', demo: true }, 200, { 'X-Demo-Mode': '1' })
  }
  const key = 'season:' + platform
  const hit = memoGet(key)
  if (hit) return json(hit)
  const r = await upstream(`/shards/${platform}/seasons`, env)
  const err = upstreamError(r)
  if (err) return err
  const list = (r.data && r.data.data) || []
  const current =
    [...list]
      .reverse()
      .find((s) => s.attributes && s.attributes.isOffseason === false) ||
    list[list.length - 1]
  if (!current) return json({ error: 'SEASON_UNAVAILABLE' }, 502)
  const out = { seasonId: current.id }
  memoSet(key, out, MEM_TTL.season)
  return json(out)
}

async function handleStats(platform, playerId, seasonId, env, demo) {
  if (demo) return json(demoStats(playerId), 200, { 'X-Demo-Mode': '1' })
  const key = `stats:${platform}:${playerId}:${seasonId}`
  const hit = memoGet(key)
  if (hit) return json(hit)
  const [season, ranked, lifetime] = await Promise.all([
    upstream(`/shards/${platform}/players/${playerId}/seasons/${seasonId}`, env),
    upstream(`/shards/${platform}/players/${playerId}/seasons/${seasonId}/ranked`, env),
    upstream(`/shards/${platform}/players/${playerId}/seasons/lifetime`, env)
  ])
  const eSeason = upstreamError(season)
  const eRanked = upstreamError(ranked)
  const eLifetime = upstreamError(lifetime)
  if (eSeason && eRanked && eLifetime) return eSeason
  const out = {
    seasonId,
    gameModeStats: pickStats(season, !!eSeason, 'gameModeStats'),
    ranked: pickStats(ranked, !!eRanked, 'rankedGameModeStats'),
    lifetime: pickStats(lifetime, !!eLifetime, 'gameModeStats'),
    degraded: !!(eSeason || eRanked || eLifetime)
  }
  memoSet(key, out, MEM_TTL.stats)
  return json(out)
}

async function handleMatch(platform, matchId, name, env, demo) {
  if (demo) return json(demoMatch(matchId, name), 200, { 'X-Demo-Mode': '1' })
  const key = `match:${platform}:${matchId}`
  const hit = memoGet(key)
  if (hit) return json(hit)
  const r = await upstream(`/shards/${platform}/matches/${matchId}`, env)
  const err = upstreamError(r)
  if (err) return err
  if (r.notFound) return json({ error: 'MATCH_NOT_FOUND' }, 404)
  const out = transformMatch(r.data)
  memoSet(key, out, MEM_TTL.match)
  return json(out)
}

function transformMatch(data) {
  const included = data.included || []
  const participants = {}
  const rosters = []
  for (const item of included) {
    if (item.type === 'participant') {
      participants[item.id] = (item.attributes && item.attributes.stats) || {}
    } else if (item.type === 'roster') {
      rosters.push(item)
    }
  }
  const teams = rosters
    .map((r) => {
      const stats = (r.attributes && r.attributes.stats) || {}
      return {
        placement: stats.rank != null ? stats.rank : null,
        teamId: stats.teamId != null ? stats.teamId : stats.team_id != null ? stats.team_id : null,
        participants: (
          (r.relationships && r.relationships.participants && r.relationships.participants.data) ||
          []
        )
          .map((p) => participants[p.id])
          .filter(Boolean)
      }
    })
    .sort((a, b) => (a.placement || 999) - (b.placement || 999))
  const attrs = (data.data && data.data.attributes) || {}
  return {
    matchId: data.data && data.data.id,
    mapName: attrs.mapName,
    gameMode: attrs.gameMode,
    playedAt: attrs.createdAt,
    durationSec: attrs.duration,
    teamCount: teams.length,
    teams
  }
}

function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mulberry(seed) {
  return function () {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function demoPlayer(name) {
  const seed = hash(name.toLowerCase())
  return {
    demo: true,
    id: 'demo-' + seed.toString(16),
    name,
    matchIds: Array.from({ length: 10 }, (_, i) => 'demo-match-' + (i + 1))
  }
}

function demoStats(playerId) {
  const r = mulberry(hash(playerId))
  const modes = {}
  for (const mode of ['solo', 'solo-fpp', 'duo', 'duo-fpp', 'squad', 'squad-fpp']) {
    const rounds = Math.floor(r() * 180) + 20
    const kills = Math.floor(rounds * (0.4 + r() * 2.2))
    const wins = Math.max(0, Math.round(rounds * r() * 0.12))
    modes[mode] = {
      roundsPlayed: rounds,
      kills,
      wins,
      losses: rounds - wins,
      top10s: Math.round(rounds * (0.2 + r() * 0.35)),
      damageDealt: Math.round(kills * (90 + r() * 140)),
      headshotKills: Math.round(kills * (0.1 + r() * 0.2)),
      longestKill: Math.round(40 + r() * 560),
      heals: Math.round(rounds * (1 + r() * 3)),
      boosts: Math.round(rounds * r() * 2),
      revives: Math.round(rounds * r() * 0.8),
      teamKills: r() < 0.2 ? Math.floor(r() * 5) : 0,
      vehicleDestroys: Math.floor(r() * 8),
      weaponsAcquired: Math.round(rounds * (0.8 + r() * 1.5)),
      timeSurvived: Math.round(rounds * (300 + r() * 600)),
      walkDistance: Math.round(rounds * (1200 + r() * 2200)),
      rideDistance: Math.round(rounds * (400 + r() * 2600)),
      assists: Math.round(rounds * r() * 0.6)
    }
  }
  const tiers = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master']
  const tier = tiers[Math.floor(r() * tiers.length)]
  const rr = Math.floor(r() * 120) + 40
  const rkills = Math.floor(rr * (0.5 + r() * 1.6))
  const rwins = Math.round(rr * r() * 0.14)
  return {
    demo: true,
    seasonId: 'demo-season',
    gameModeStats: modes,
    ranked: {
      squad: {
        currentRank: { tier, subTier: String(Math.floor(r() * 5) + 1) },
        currentRankPoint: Math.floor(r() * 2000) + 400,
        bestRankPoint: Math.floor(r() * 2400) + 600,
        roundsPlayed: rr,
        kills: rkills,
        wins: rwins,
        kda: +(rkills / Math.max(1, rr - rwins)).toFixed(2),
        winRatio: +(rwins / Math.max(1, rr)).toFixed(4),
        top10s: Math.round(rr * (0.2 + r() * 0.3)),
        top10Ratio: +(Math.round(rr * (0.2 + r() * 0.3)) / Math.max(1, rr)).toFixed(4)
      },
      'squad-fpp': {
        currentRank: { tier: 'Unranked', subTier: '' },
        roundsPlayed: 0
      }
    },
    lifetime: modes
  }
}

const DEMO_MAPS = [
  'Baltic_Main',
  'Desert_Main',
  'Savage_Main',
  'Tiger_Main',
  'Kiki_Main',
  'DihorOtok_Main'
]
const DEMO_TEAMMATES = [
  'Sniper_Wolf',
  'PanMaster',
  'FryingPan',
  'Camper_King',
  'Medic_Girl',
  'Grenade_Cook',
  'Bolt_Action',
  'ZoneRunner',
  'Energy_Drink'
]

function demoMatch(matchId, name) {
  const idx = parseInt(String(matchId).replace(/\D+/g, ''), 10) || 1
  const r = mulberry(hash(matchId + '|' + (name || '').toLowerCase()))
  const modes = ['solo', 'solo-fpp', 'duo', 'duo-fpp', 'squad', 'squad-fpp']
  const gameMode = modes[Math.floor(r() * modes.length)]
  const teamSize = gameMode.startsWith('solo') ? 1 : gameMode.startsWith('duo') ? 2 : 4
  const teamCount = 13 + Math.floor(r() * 14)
  const myPlacement = 1 + Math.floor(r() * teamCount)
  const myKills = Math.floor(r() * 8)
  const teams = [
    {
      placement: myPlacement,
      teamId: 1,
      participants: [
        {
          name: name || 'demo-player',
          playerId: 'demo-me',
          kills: myKills,
          damageDealt: Math.round(myKills * (95 + r() * 130) + r() * 150),
          timeSurvived: Math.round(240 + r() * 1500),
          winPlace: myPlacement,
          headshotKills: Math.floor(myKills * r() * 0.4),
          assists: Math.floor(r() * 4),
          DBNOs: Math.floor(r() * 3)
        }
      ]
    }
  ]
  for (let i = 1; i < teamSize; i++) {
    teams[0].participants.push({
      name: DEMO_TEAMMATES[Math.floor(r() * DEMO_TEAMMATES.length)] + '_' + i,
      kills: Math.floor(r() * 7),
      damageDealt: Math.round(r() * 900),
      timeSurvived: Math.round(180 + r() * 1400),
      winPlace: myPlacement,
      headshotKills: Math.floor(r() * 3),
      assists: Math.floor(r() * 3)
    })
  }
  for (let t = 0; t < 5; t++) {
    teams.push({
      placement: 1 + Math.floor(r() * teamCount),
      teamId: t + 2,
      participants: Array.from({ length: teamSize }, () => ({
        name:
          DEMO_TEAMMATES[Math.floor(r() * DEMO_TEAMMATES.length)] +
          (t + 2) +
          '_' +
          Math.floor(r() * 99),
        kills: Math.floor(r() * 8),
        damageDealt: Math.round(r() * 1200),
        timeSurvived: Math.round(120 + r() * 1600)
      }))
    })
  }
  return {
    demo: true,
    matchId,
    mapName: DEMO_MAPS[idx % DEMO_MAPS.length],
    gameMode,
    playedAt: new Date(Date.now() - idx * 2400000).toISOString(),
    durationSec: 900 + Math.floor(r() * 1500),
    teamCount,
    teams
  }
}
