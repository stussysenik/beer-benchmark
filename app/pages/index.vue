<script setup lang="ts">
// ═══════════════════════════════════════════════════════════════════
// Prague Beer Benchmark — Read-Optimized Interface
// Dense, scannable, no scroll-zoom. Information as substrate.
// ═══════════════════════════════════════════════════════════════════

import { ref, computed, onMounted, onUnmounted } from 'vue';

interface Season { id: number; name: string; slug: string; emoji: string; sort_order: number }
interface Bar { id: number; name: string; type: string; address: string; neighborhood: string; description: string; opened?: number }
interface Beer { id: number; name: string; brewery: string; style: string; abv: number; color: string; emoji: string; bar_id: number; price_czk?: number; description: string }
interface RankingEntry { rank: number; beer_id: number; beer_name: string; brewery: string; style: string; abv: number; color: string; emoji: string; bar_name: string; like_count: number; season_breakdown: { season: string; emoji: string; likes: number }[] }

const top10 = ref<RankingEntry[]>([]);
const beers = ref<Beer[]>([]);
const bars = ref<Bar[]>([]);
const seasons = ref<Season[]>([]);
const stats = ref({ totalBars: 0, totalBeers: 0, totalLikes: 0, totalFans: 0 });
const userLikes = ref(new Set<number>());
const fanToken = ref<string | null>(null);
const selectedSeason = ref('');
const likeAnimations = ref<Record<number, number>>({});

let eventSource: EventSource | null = null;

const currentSeason = computed(() => {
  const m = new Date().getMonth();
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'autumn';
  return 'winter';
});

onMounted(() => {
  fanToken.value = localStorage.getItem('fan_token');
  connectSSE();
  loadData();
});

onUnmounted(() => eventSource?.close());

function connectSSE() {
  eventSource = new EventSource('/api/stream');
  eventSource.addEventListener('init', (e) => {
    const d = JSON.parse(e.data);
    stats.value = d.stats;
    seasons.value = d.seasons;
    beers.value = d.beers;
    bars.value = d.bars;
    top10.value = d.top10;
    if (!selectedSeason.value) selectedSeason.value = currentSeason.value;
  });
  eventSource.addEventListener('like', (e) => {
    const d = JSON.parse(e.data);
    stats.value = d.stats;
    refreshTop10();
  });
  eventSource.onerror = () => setTimeout(connectSSE, 3000);
}

async function loadData() {
  const res = await $fetch('/api/beers');
  stats.value = res.stats;
  seasons.value = res.seasons;
  beers.value = res.beers;
  bars.value = res.bars;
  top10.value = res.top10;
  if (!selectedSeason.value) selectedSeason.value = currentSeason.value;
}

async function refreshTop10() {
  const res = await $fetch(`/api/top10?season=${selectedSeason.value}`);
  top10.value = res.top10;
}

async function selectSeason(slug: string) {
  selectedSeason.value = slug;
  await refreshTop10();
}

async function handleLike(beerId: number) {
  const isLiked = userLikes.value.has(beerId);
  isLiked ? userLikes.value.delete(beerId) : userLikes.value.add(beerId);
  likeAnimations.value[beerId] = Date.now();

  try {
    const res = await $fetch('/api/like', {
      method: 'POST',
      body: { beerId, token: fanToken.value, season: selectedSeason.value }
    });
    if (res.token) { fanToken.value = res.token; localStorage.setItem('fan_token', res.token); }
    if (res.liked) userLikes.value.add(beerId); else userLikes.value.delete(beerId);
    stats.value = res.stats;
  } catch {
    isLiked ? userLikes.value.add(beerId) : userLikes.value.delete(beerId);
  }
}

function fmt(n: number): string {
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n.toString();
}

function isAnimating(id: number): boolean {
  return Date.now() - (likeAnimations.value[id] || 0) < 500;
}
</script>

<template>
  <div class="app">
    <!-- Top Bar -->
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand">
          <span class="brand-icon">🍺</span>
          <span class="brand-name">Prague Beer Benchmark</span>
        </div>
        <div class="stats">
          <span class="stat"><b>{{ fmt(stats.totalLikes) }}</b> likes</span>
          <span class="stat"><b>{{ stats.totalBars }}</b> bars</span>
          <span class="stat"><b>{{ stats.totalBeers }}</b> beers</span>
          <span class="stat"><b>{{ fmt(stats.totalFans) }}</b> fans</span>
          <span class="live"><span class="live-dot"></span> LIVE</span>
        </div>
      </div>
    </header>

    <!-- Season Pills -->
    <nav class="seasons">
      <button
        v-for="s in seasons" :key="s.slug"
        class="season-pill"
        :class="{ active: selectedSeason === s.slug }"
        @click="selectSeason(s.slug)"
      >
        {{ s.emoji }} {{ s.name }}
      </button>
    </nav>

    <!-- Main: Two Columns -->
    <main class="main">
      <!-- Left: Top 10 -->
      <section class="panel top10-panel">
        <h2 class="panel-title">Top 10 — {{ selectedSeason }}</h2>
        <div class="top10-table">
          <div class="top10-header">
            <span class="col-rank">#</span>
            <span class="col-beer">Beer</span>
            <span class="col-bar">Bar</span>
            <span class="col-style">Style</span>
            <span class="col-abv">ABV</span>
            <span class="col-likes">Likes</span>
            <span class="col-seasons">Seasons</span>
            <span class="col-action"></span>
          </div>
          <div
            v-for="entry in top10"
            :key="entry.beer_id"
            class="top10-row"
            :class="{ 'is-liked': userLikes.has(entry.beer_id), 'is-animating': isAnimating(entry.beer_id) }"
          >
            <span class="col-rank" :class="{ 'top3': entry.rank <= 3 }">{{ entry.rank }}</span>
            <span class="col-beer">
              <span class="beer-dot" :style="{ background: entry.color }"></span>
              <div class="beer-info">
                <span class="beer-name">{{ entry.beer_name }}</span>
                <span class="beer-brewery">{{ entry.brewery }}</span>
              </div>
            </span>
            <span class="col-bar">{{ entry.bar_name }}</span>
            <span class="col-style">{{ entry.style }}</span>
            <span class="col-abv">{{ entry.abv }}%</span>
            <span class="col-likes">{{ fmt(entry.like_count) }}</span>
            <span class="col-seasons">
              <span v-for="sb in entry.season_breakdown" :key="sb.season" class="season-cell" :title="`${sb.season}: ${sb.likes}`">
                <span class="season-emoji">{{ sb.emoji }}</span>
                <span class="season-count">{{ sb.likes }}</span>
              </span>
            </span>
            <span class="col-action">
              <button
                class="like-btn"
                :class="{ active: userLikes.has(entry.beer_id) }"
                @click="handleLike(entry.beer_id)"
              >
                <svg v-if="userLikes.has(entry.beer_id)" viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
              </button>
            </span>
          </div>
          <div v-if="top10.length === 0" class="empty">
            No likes yet. Be the first.
          </div>
        </div>
      </section>

      <!-- Right: All Beers + Bars -->
      <div class="right-col">
        <section class="panel">
          <h2 class="panel-title">All Beers ({{ beers.length }})</h2>
          <div class="beer-grid">
            <div v-for="beer in beers" :key="beer.id" class="beer-card" :class="{ liked: userLikes.has(beer.id) }">
              <div class="beer-card-header">
                <span class="beer-card-icon" :style="{ background: beer.color }">{{ beer.emoji }}</span>
                <div class="beer-card-info">
                  <span class="beer-card-name">{{ beer.name }}</span>
                  <span class="beer-card-meta">{{ beer.brewery }} · {{ beer.style }} · {{ beer.abv }}%</span>
                </div>
                <button class="like-btn-sm" :class="{ active: userLikes.has(beer.id) }" @click="handleLike(beer.id)">
                  <svg v-if="userLikes.has(beer.id)" viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                  <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                </button>
              </div>
              <p class="beer-card-desc">{{ beer.description }}</p>
              <div class="beer-card-footer">
                <span class="beer-card-bar">{{ bars.find(b => b.id === beer.bar_id)?.name }}</span>
                <span v-if="beer.price_czk" class="beer-card-price">{{ beer.price_czk }} Kč</span>
              </div>
            </div>
          </div>
        </section>

        <section class="panel">
          <h2 class="panel-title">Bars ({{ bars.length }})</h2>
          <div class="bar-list">
            <div v-for="bar in bars" :key="bar.id" class="bar-row">
              <div class="bar-row-header">
                <span class="bar-name">{{ bar.name }}</span>
                <span class="bar-type">{{ bar.type }}</span>
              </div>
              <span class="bar-neighborhood">{{ bar.neighborhood }} · {{ bar.address }}</span>
              <p class="bar-desc">{{ bar.description }}</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  </div>
</template>

<style>
/* ═══════════════════════════════════════════════════════════════════
   LIGHT THEME — Read-Optimized Interface
   Dense, scannable, no scroll-zoom. Every pixel communicates.
   ═══════════════════════════════════════════════════════════════════ */

:root {
  --bg: #FAFAFA;
  --surface: #FFFFFF;
  --surface-alt: #F5F5F5;
  --border: #E5E5E5;
  --border-strong: #D4D4D4;
  --text: #1A1A1A;
  --text-secondary: #525252;
  --text-muted: #737373;
  --accent: #E11D48;
  --accent-light: #FFF1F2;
  --gold: #D97706;
  --green: #15803D;
  --blue: #1D4ED8;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --text-xs: 11px;
  --text-sm: 13px;
  --text-base: 14px;
  --text-lg: 16px;
  --text-xl: 20px;
  --text-2xl: 24px;
  --weight-normal: 400;
  --weight-medium: 500;
  --weight-bold: 700;
  --leading-tight: 1.2;
  --leading-normal: 1.4;
  --radius: 6px;
  --radius-lg: 8px;
  --shadow-sm: 0 1px 2px rgba(0,0,0,0.05);
  --shadow-md: 0 2px 8px rgba(0,0,0,0.08);
}

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html { font-size: 14px; -webkit-font-smoothing: antialiased; }
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', system-ui, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: var(--leading-normal);
}

/* ─── Top Bar ───────────────────────────────────────────── */
.topbar {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  padding: var(--space-3) var(--space-6);
  position: sticky; top: 0; z-index: 100;
}
.topbar-inner {
  max-width: 1400px; margin: 0 auto;
  display: flex; justify-content: space-between; align-items: center;
}
.brand { display: flex; align-items: center; gap: var(--space-2); }
.brand-icon { font-size: 1.2rem; }
.brand-name { font-size: var(--text-lg); font-weight: var(--weight-bold); color: var(--text); }
.stats { display: flex; gap: var(--space-4); align-items: center; font-size: var(--text-sm); color: var(--text-secondary); }
.stats b { color: var(--text); font-weight: var(--weight-bold); }
.live { display: flex; align-items: center; gap: var(--space-1); font-size: var(--text-xs); font-weight: var(--weight-bold); color: var(--accent); }
.live-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--accent); animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.3; } }

/* ─── Season Pills ──────────────────────────────────────── */
.seasons {
  display: flex; gap: var(--space-2); justify-content: center;
  padding: var(--space-3) var(--space-6);
  background: var(--surface); border-bottom: 1px solid var(--border);
}
.season-pill {
  padding: var(--space-1) var(--space-3);
  background: var(--surface-alt); border: 1px solid var(--border);
  border-radius: 999px; font-size: var(--text-sm); font-weight: var(--weight-medium);
  color: var(--text-secondary); cursor: pointer; transition: all 0.15s;
}
.season-pill:hover { border-color: var(--border-strong); color: var(--text); }
.season-pill.active { background: var(--accent); border-color: var(--accent); color: white; }

/* ─── Main Layout ───────────────────────────────────────── */
.main {
  max-width: 1400px; margin: 0 auto; padding: var(--space-6);
  display: grid; grid-template-columns: 1fr 420px; gap: var(--space-6);
  align-items: start;
}

/* ─── Panels ────────────────────────────────────────────── */
.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}
.panel-title {
  padding: var(--space-3) var(--space-4);
  font-size: var(--text-sm); font-weight: var(--weight-bold);
  color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.04em;
  border-bottom: 1px solid var(--border);
  background: var(--surface-alt);
}

/* ─── Top 10 Table ──────────────────────────────────────── */
.top10-panel { position: sticky; top: 80px; }
.top10-table { overflow: hidden; }
.top10-header {
  display: grid;
  grid-template-columns: 32px 2fr 1fr 1fr 50px 50px 140px 40px;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-4);
  font-size: var(--text-xs); font-weight: var(--weight-bold);
  color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.03em;
  border-bottom: 1px solid var(--border);
  background: var(--surface-alt);
}
.top10-row {
  display: grid;
  grid-template-columns: 32px 2fr 1fr 1fr 50px 50px 140px 40px;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-4);
  align-items: center;
  border-bottom: 1px solid var(--border);
  font-size: var(--text-sm);
  transition: background 0.15s;
}
.top10-row:hover { background: var(--surface-alt); }
.top10-row.is-liked { background: var(--accent-light); }
.top10-row.is-animating { animation: rowPop 0.3s ease-out; }
@keyframes rowPop { 0% { transform: scale(1); } 30% { transform: scale(1.01); } 100% { transform: scale(1); } }

.col-rank { font-weight: var(--weight-bold); color: var(--text-muted); text-align: center; }
.col-rank.top3 { color: var(--gold); font-size: var(--text-base); }
.col-beer { display: flex; align-items: center; gap: var(--space-2); min-width: 0; }
.beer-dot { width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0; }
.beer-info { display: flex; flex-direction: column; min-width: 0; }
.beer-name { font-weight: var(--weight-medium); color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.beer-brewery { font-size: var(--text-xs); color: var(--text-muted); }
.col-bar { color: var(--text-secondary); font-size: var(--text-xs); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.col-style { color: var(--text-muted); font-size: var(--text-xs); }
.col-abv { color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.col-likes { font-weight: var(--weight-bold); color: var(--text); font-variant-numeric: tabular-nums; }
.col-seasons { display: flex; gap: var(--space-1); }
.season-cell { display: flex; align-items: center; gap: 2px; font-size: var(--text-xs); }
.season-emoji { font-size: 10px; }
.season-count { color: var(--text-muted); font-variant-numeric: tabular-nums; }
.col-action { display: flex; justify-content: center; }

.like-btn {
  width: 28px; height: 28px; border-radius: 50%;
  border: 1px solid var(--border); background: var(--surface);
  color: var(--text-muted); cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: all 0.15s;
}
.like-btn:hover { border-color: var(--accent); color: var(--accent); }
.like-btn.active { background: var(--accent); border-color: var(--accent); color: white; }

.empty { padding: var(--space-8); text-align: center; color: var(--text-muted); font-size: var(--text-sm); }

/* ─── Right Column ──────────────────────────────────────── */
.right-col { display: flex; flex-direction: column; gap: var(--space-6); }

/* ─── Beer Grid ─────────────────────────────────────────── */
.beer-grid {
  display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3);
  padding: var(--space-4);
}
.beer-card {
  padding: var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  transition: all 0.15s;
}
.beer-card:hover { border-color: var(--border-strong); box-shadow: var(--shadow-sm); }
.beer-card.liked { border-color: var(--accent); background: var(--accent-light); }
.beer-card-header { display: flex; align-items: center; gap: var(--space-2); margin-bottom: var(--space-2); }
.beer-card-icon { width: 28px; height: 28px; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 0.9rem; flex-shrink: 0; }
.beer-card-info { flex: 1; min-width: 0; }
.beer-card-name { font-size: var(--text-sm); font-weight: var(--weight-medium); color: var(--text); display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.beer-card-meta { font-size: var(--text-xs); color: var(--text-muted); }
.beer-card-desc { font-size: var(--text-xs); color: var(--text-secondary); line-height: var(--leading-normal); margin-bottom: var(--space-2); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.beer-card-footer { display: flex; justify-content: space-between; font-size: var(--text-xs); color: var(--text-muted); }
.beer-card-price { font-weight: var(--weight-medium); }

.like-btn-sm {
  width: 24px; height: 24px; border-radius: 50%;
  border: 1px solid var(--border); background: var(--surface);
  color: var(--text-muted); cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: all 0.15s; flex-shrink: 0;
}
.like-btn-sm:hover { border-color: var(--accent); color: var(--accent); }
.like-btn-sm.active { background: var(--accent); border-color: var(--accent); color: white; }

/* ─── Bar List ──────────────────────────────────────────── */
.bar-list { padding: var(--space-3); display: flex; flex-direction: column; gap: var(--space-3); }
.bar-row { padding-bottom: var(--space-3); border-bottom: 1px solid var(--border); }
.bar-row:last-child { border-bottom: none; padding-bottom: 0; }
.bar-row-header { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2px; }
.bar-name { font-size: var(--text-sm); font-weight: var(--weight-medium); color: var(--text); }
.bar-type { font-size: var(--text-xs); color: var(--text-muted); background: var(--surface-alt); padding: 1px 6px; border-radius: 3px; }
.bar-neighborhood { font-size: var(--text-xs); color: var(--text-muted); }
.bar-desc { font-size: var(--text-xs); color: var(--text-secondary); margin-top: var(--space-1); line-height: var(--leading-normal); }

/* ─── Responsive ────────────────────────────────────────── */
@media (max-width: 1100px) {
  .main { grid-template-columns: 1fr; }
  .top10-panel { position: static; }
  .beer-grid { grid-template-columns: 1fr; }
}
@media (max-width: 700px) {
  .topbar-inner { flex-direction: column; gap: var(--space-2); }
  .top10-header, .top10-row { grid-template-columns: 28px 1fr 60px 40px; }
  .col-bar, .col-style, .col-seasons { display: none; }
  .seasons { flex-wrap: wrap; }
}
</style>
