<script setup>
import { computed } from 'vue'
import { num, pct } from '../format.js'

const props = defineProps({
  ranked: { type: Object, default: () => ({}) }
})

const best = computed(() => {
  const src = props.ranked || {}
  const fpp = src['squad-fpp']
  const tpp = src['squad']
  if (fpp && (Number(fpp.roundsPlayed) || 0) > 0) return fpp
  if (tpp && (Number(tpp.roundsPlayed) || 0) > 0) return tpp
  return null
})

const tierName = computed(() => {
  const r = best.value
  if (!r) return ''
  const t = r.currentRank || {}
  const tier = t.tier || 'Unranked'
  if (/^(unrated|unranked)$/i.test(tier)) return '未定级'
  const sub = t.subTier && String(t.subTier) !== '0' ? ' ' + t.subTier : ''
  return tier + sub
})

const tierColor = computed(() => {
  const t = (best.value && best.value.currentRank && best.value.currentRank.tier) || ''
  const colors = {
    Bronze: '#c08452',
    Silver: '#c8d0dc',
    Gold: '#f5c94c',
    Platinum: '#69d2f0',
    Diamond: '#8fb6ff',
    Master: '#f06bd0',
    Grandmaster: '#ff4d4f'
  }
  return colors[t] || 'var(--muted)'
})

const cards = computed(() => {
  const r = best.value
  if (!r) return []
  const rounds = Number(r.roundsPlayed) || 0
  const wins = Number(r.wins) || 0
  const winRate = r.winRatio != null ? Number(r.winRatio) : rounds ? wins / rounds : 0
  return [
    { label: '当前积分', value: num(r.currentRankPoint) },
    { label: '赛季最佳', value: num(r.bestRankPoint) },
    { label: '场次', value: num(rounds) },
    { label: '胜场', value: num(wins) },
    { label: '胜率', value: rounds ? pct(winRate) : '-' },
    { label: 'KDA', value: r.kda != null ? num(r.kda, 2) : '-' },
    { label: '击杀', value: num(r.kills) },
    { label: 'Top 10 率', value: r.top10Ratio != null ? pct(r.top10Ratio) : '-' }
  ]
})
</script>

<template>
  <div v-if="best" class="panel">
    <div class="panel-head">
      <h2>排位（当前赛季）</h2>
      <div class="tier" :style="{ color: tierColor }">{{ tierName }}</div>
    </div>
    <div class="stat-grid">
      <div v-for="c in cards" :key="c.label" class="stat-card">
        <div class="stat-value">{{ c.value }}</div>
        <div class="stat-label">{{ c.label }}</div>
      </div>
    </div>
  </div>
</template>
