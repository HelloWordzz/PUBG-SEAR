export const PLATFORM_LABELS = {
  steam: 'Steam',
  psn: 'PSN',
  xbox: 'Xbox',
  kakao: 'Kakao',
  console: 'Console'
}

export function platformLabel(p) {
  return PLATFORM_LABELS[p] || p
}

const MAP_NAMES = {
  Baltic_Main: '艾伦格',
  Erangel_Main: '艾伦格',
  Desert_Main: '米拉玛',
  Savage_Main: '萨诺',
  DihorOtok_Main: '维寒迪',
  Chimera_Main: '帕拉莫',
  Heaven_Main: '避风港',
  Kiki_Main: '泰戈',
  Tiger_Main: '德斯敦',
  Summerland_Main: '隆尼尔'
}

export function mapLabel(id) {
  return MAP_NAMES[id] || (id || '').replace(/_Main$/, '').replace(/_/g, ' ')
}

const MODE_LABELS = {
  solo: '单人 TPP',
  'solo-fpp': '单人 FPP',
  duo: '双人 TPP',
  'duo-fpp': '双人 FPP',
  squad: '四人 TPP',
  'squad-fpp': '四人 FPP'
}

export function modeLabel(mode) {
  return MODE_LABELS[mode] || mode || '-'
}

export function timeAgo(iso) {
  const t = Date.parse(iso)
  if (!t) return '-'
  const diff = Math.max(0, Date.now() - t)
  const m = Math.floor(diff / 60000)
  if (m < 1) return '刚刚'
  if (m < 60) return m + ' 分钟前'
  const h = Math.floor(m / 60)
  if (h < 24) return h + ' 小时前'
  const d = Math.floor(h / 24)
  if (d < 30) return d + ' 天前'
  return new Date(t).toLocaleDateString('zh-CN')
}

export function duration(sec) {
  const s = Math.round(Number(sec) || 0)
  const m = Math.floor(s / 60)
  const mm = m % 60
  const hh = Math.floor(m / 60)
  return hh > 0 ? hh + ' 小时 ' + mm + ' 分' : m + ' 分钟'
}

export function num(v, digits = 0) {
  const n = Number(v)
  if (!isFinite(n)) return '-'
  return n.toLocaleString('zh-CN', { maximumFractionDigits: digits })
}

export function pct(v, digits = 1) {
  const n = Number(v)
  if (!isFinite(n)) return '-'
  return (n * 100).toFixed(digits) + '%'
}
