<script setup>
import { ref } from 'vue'
import SearchBar from './components/SearchBar.vue'
import RankedCard from './components/RankedCard.vue'
import StatsPanel from './components/StatsPanel.vue'
import MatchList from './components/MatchList.vue'
import { searchPlayer, getSeason, getStats, getMatch } from './api.js'
import { platformLabel } from './format.js'

const loading = ref(false)
const error = ref(null)
const player = ref(null)
const stats = ref(null)
const matches = ref([])
const matchPending = ref(0)
const searchedPlatform = ref('steam')

async function onSearch({ name, platform }) {
  loading.value = true
  error.value = null
  player.value = null
  stats.value = null
  matches.value = []
  matchPending.value = 0
  searchedPlatform.value = platform
  try {
    const [p, season] = await Promise.all([
      searchPlayer(platform, name),
      getSeason(platform)
    ])
    player.value = p
    const seasonId = season.seasonId
    stats.value = await getStats(platform, p.id, seasonId)
    const ids = (p.matchIds || []).slice(0, 10)
    loadMatches(platform, p.name, ids)
  } catch (e) {
    if (e.code === 'PLAYER_NOT_FOUND') {
      error.value = '未找到该玩家。请确认昵称与游戏内完全一致，且平台选择正确。'
    } else if (e.code === 'RATE_LIMITED' || e.status === 429) {
      error.value = '查询过于频繁（官方 API 限流），请稍等几秒再试。'
    } else if (e.code === 'BAD_PLATFORM') {
      error.value = '不支持的平台。'
    } else if (e.code === 'UPSTREAM_UNAUTHORIZED') {
      error.value = 'API Key 无效，请检查 Worker 中配置的 PUBG_API_KEY。'
    } else if (e.code === 'UPSTREAM_UNREACHABLE') {
      error.value = '暂时无法连接 PUBG 数据源，请稍后再试。'
    } else if (e.code === 'UPSTREAM_ERROR' || e.code === 'SEASON_UNAVAILABLE' || e.status === 502) {
      error.value =
        '数据源暂时不可用' +
        (e.upstream ? '（上游返回 ' + e.upstream + '）' : '') +
        '，请稍后再试。'
    } else {
      error.value = '查询失败：' + (e.code || e.message)
    }
  } finally {
    loading.value = false
  }
}

async function loadMatches(platform, name, ids) {
  matchPending.value = ids.length
  const BATCH = 5
  for (let i = 0; i < ids.length; i += BATCH) {
    const group = ids.slice(i, i + BATCH)
    const results = await Promise.allSettled(
      group.map((id) => getMatch(platform, id, name))
    )
    for (const r of results) {
      matchPending.value--
      if (r.status === 'fulfilled') matches.value.push(r.value)
    }
  }
  matchPending.value = 0
}
</script>

<template>
  <div class="page">
    <header class="hero">
      <div class="brand">星火计划</div>
      <h1>PUBG <span>战绩查询</span></h1>
      <p class="sub">输入游戏内昵称，查询赛季与生涯数据</p>
      <SearchBar :loading="loading" @search="onSearch" />
    </header>

    <div v-if="player && player.demo" class="banner">
      演示数据模式：Worker 尚未配置 PUBG_API_KEY，以下为随机生成的示例数据，仅供预览界面效果。
    </div>

    <div v-if="error" class="error-box">{{ error }}</div>

    <template v-if="player && stats">
      <section class="player-head">
        <div class="avatar">
          {{ (player.name || '?').slice(0, 2).toUpperCase() }}
        </div>
        <div>
          <div class="player-name">{{ player.name }}</div>
          <div class="player-meta">
            {{ platformLabel(searchedPlatform) }} · 赛季 {{ stats.seasonId }}
          </div>
        </div>
      </section>

      <RankedCard :ranked="stats.ranked" />
      <StatsPanel
        :season-stats="stats.gameModeStats"
        :lifetime-stats="stats.lifetime"
      />
      <MatchList
        :matches="matches"
        :pending="matchPending"
        :player-name="player.name"
      />
    </template>

    <div v-if="!player && !loading && !error" class="tips">
      支持 Steam / PSN / Xbox / Kakao / Console 平台
    </div>
  </div>
</template>
