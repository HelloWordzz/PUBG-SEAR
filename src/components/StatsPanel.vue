<script setup>
import { ref, computed } from 'vue'
import { num, pct } from '../format.js'

const props = defineProps({
  seasonStats: { type: Object, default: () => ({}) },
  lifetimeStats: { type: Object, default: () => ({}) }
})

const scope = ref('season')
const size = ref('squad')
const perspective = ref('fpp')

const sizes = [
  { value: 'solo', label: '单人' },
  { value: 'duo', label: '双人' },
  { value: 'squad', label: '四人' }
]

const current = computed(() => {
  const src = scope.value === 'season' ? props.seasonStats : props.lifetimeStats
  const key = size.value + (perspective.value === 'fpp' ? '-fpp' : '')
  return src[key] || null
})

const cards = computed(() => {
  const s = current.value
  if (!s) return null
  const rounds = Number(s.roundsPlayed) || 0
  const kills = Number(s.kills) || 0
  const wins = Number(s.wins) || 0
  const dmg = Number(s.damageDealt) || 0
  const time = Number(s.timeSurvived) || 0
  const dist = (Number(s.walkDistance) || 0) + (Number(s.rideDistance) || 0)
  return [
    { label: '场次', value: num(rounds) },
    { label: '胜场', value: num(wins) },
    { label: '胜率', value: rounds ? pct(wins / rounds) : '-' },
    { label: '总击杀', value: num(kills) },
    { label: 'K/D', value: rounds ? (kills / rounds).toFixed(2) : '-' },
    { label: 'Top 10 率', value: rounds ? pct((Number(s.top10s) || 0) / rounds) : '-' },
    { label: '场均伤害', value: rounds ? num(dmg / rounds, 1) : '-' },
    { label: '场均存活', value: rounds ? Math.floor(time / rounds / 60) + ' 分' : '-' },
    { label: '爆头击杀', value: num(s.headshotKills) },
    { label: '最远击杀', value: num(s.longestKill) + ' m' },
    { label: '场均移动', value: rounds ? num(dist / rounds) + ' m' : '-' },
    { label: '助攻', value: num(s.assists) }
  ]
})
</script>

<template>
  <div class="panel">
    <div class="panel-head">
      <h2>战绩数据</h2>
      <div class="toggles">
        <div class="seg">
          <button :class="{ on: scope === 'season' }" @click="scope = 'season'">当前赛季</button>
          <button :class="{ on: scope === 'lifetime' }" @click="scope = 'lifetime'">生涯</button>
        </div>
        <div class="seg">
          <button
            v-for="s in sizes"
            :key="s.value"
            :class="{ on: size === s.value }"
            @click="size = s.value"
          >
            {{ s.label }}
          </button>
        </div>
        <div class="seg">
          <button :class="{ on: perspective === 'tpp' }" @click="perspective = 'tpp'">TPP</button>
          <button :class="{ on: perspective === 'fpp' }" @click="perspective = 'fpp'">FPP</button>
        </div>
      </div>
    </div>
    <div v-if="cards" class="stat-grid">
      <div v-for="c in cards" :key="c.label" class="stat-card">
        <div class="stat-value">{{ c.value }}</div>
        <div class="stat-label">{{ c.label }}</div>
      </div>
    </div>
    <div v-else class="empty">该模式下暂无数据</div>
  </div>
</template>
