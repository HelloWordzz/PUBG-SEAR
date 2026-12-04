function base() {
  if (typeof window !== 'undefined' && window.__API_BASE__) {
    return String(window.__API_BASE__).replace(/\/+$/, '')
  }
  return '/api'
}

async function request(path, params) {
  const qs = params ? '?' + new URLSearchParams(params).toString() : ''
  const res = await fetch(base() + path + qs)
  let body = {}
  try {
    body = await res.json()
  } catch (e) {}
  if (!res.ok) {
    const err = new Error(body.error || 'REQUEST_FAILED')
    err.code = body.error
    err.status = res.status
    err.upstream = body.upstream
    throw err
  }
  return body
}

export function searchPlayer(platform, name) {
  return request('/search', { platform, name })
}

export function getSeason(platform) {
  return request('/season', { platform })
}

export function getStats(platform, playerId, seasonId) {
  return request('/stats', { platform, playerId, seasonId })
}

export function getMatch(platform, matchId, name) {
  return request('/match', { platform, matchId, name })
}
