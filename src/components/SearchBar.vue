<script setup>
import { ref } from 'vue'

defineProps({ loading: Boolean })
const emit = defineEmits(['search'])

const name = ref('')
const platform = ref('steam')
const platforms = [
  { value: 'steam', label: 'Steam' },
  { value: 'psn', label: 'PSN' },
  { value: 'xbox', label: 'Xbox' },
  { value: 'kakao', label: 'Kakao' },
  { value: 'console', label: 'Console' }
]

function submit() {
  const n = name.value.trim()
  if (!n) return
  emit('search', { name: n, platform: platform.value })
}
</script>

<template>
  <div class="searchbar">
    <input
      v-model="name"
      placeholder="输入玩家昵称，如 shroud"
      :disabled="loading"
      @keyup.enter="submit"
    />
    <select v-model="platform" :disabled="loading">
      <option v-for="p in platforms" :key="p.value" :value="p.value">
        {{ p.label }}
      </option>
    </select>
    <button :disabled="loading || !name.trim()" @click="submit">
      {{ loading ? '查询中…' : '查询' }}
    </button>
  </div>
</template>
