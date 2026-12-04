<script setup>
import { computed } from 'vue'
import { mapLabel, modeLabel, timeAgo, duration, num } from '../format.js'

const props = defineProps({
  matches: { type: Array, default: () => [] },
  pending: { type: Number, default: 0 },
  playerName: { type: String, default: '' }
})

function findMe(m) {
  const target = (props.playerName || '').toLowerCase()
  for (const t of m.teams || []) {
    for (const p of t.participants || []) {
      if ((p.name || '').toLowerCase() === target) {
        return { me: p, placement: t.placement, team: t }
      }
    }
  }
  return { me: null, placement: null, team: null }
}

const list = computed(() =>
  props.matches.map((m) => {
    const found = findMe(m)
    const me = found.me
    return {
      id: m.matchId,
      map: mapLabel(m.mapName),
      mode: modeLabel(m.gameMode),
      when: timeAgo(m.playedAt),
      dur: duration(m.durationSec),
      placement: found.placement,
      teamCount: m.teamCount || (m.teams || []).length,
      kills: me ? me.kills : null,
      dmg: me ? num(me.damageDealt || 0) : null,
      survived: me ? duration(me.timeSurvived) : null,
      mates: ((found.team && found.team.participants) || [])
        .map((p) => p.name)
        .filter((n) => n && n.toLowerCase() !== (props.playerName || '').toLowerCase())
        .slice(0, 3)
    }
  })
)
</script>

<template>
  <div class="panel">
    <div class="panel-head">
      <h2>最近比赛</h2>
    </div>
    <div v-if="list.length === 0 && pending === 0" class="empty">
      暂无比赛记录
    </div>
    <div v-else>
      <div v-for="r in list" :key="r.id" class="match-row">
        <div class="m-main">
          <div class="m-map">
            {{ r.map }}<span class="m-mode">{{ r.mode }}</span>
          </div>
          <div class="m-when">{{ r.when }} · 时长 {{ r.dur }}</div>
          <div v-if="r.mates.length" class="m-mates">队友：{{ r.mates.join('、') }}</div>
        </div>
        <div class="m-place" :class="{ win: r.placement === 1 }">
          #{{ r.placement != null ? r.placement : '-' }}<span> / {{ r.teamCount }}</span>
        </div>
        <div class="m-stats">
          <div><b>{{ r.kills != null ? r.kills : '-' }}</b><span>击杀</span></div>
          <div><b>{{ r.dmg != null ? r.dmg : '-' }}</b><span>伤害</span></div>
          <div><b>{{ r.survived || '-' }}</b><span>存活</span></div>
        </div>
      </div>
      <div v-for="i in pending" :key="'sk' + i" class="skeleton"></div>
    </div>
  </div>
</template>
