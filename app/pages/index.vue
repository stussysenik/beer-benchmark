<script setup lang="ts">
// ═══════════════════════════════════════════════════════════════════
// Prague Beer Benchmark — Real Data Substrate
// Top 10 rankings, seasonal tracking, bar menus, binary likes
// ═══════════════════════════════════════════════════════════════════

import { ref, computed, onMounted, onUnmounted } from 'vue';

interface Season {
  id: number;
  name: string;
  slug: string;
  emoji: string;
  sort_order: number;
}

interface SeasonBreakdown {
  season: string;
  emoji: string;
  likes: number;
}

interface RankingEntry {
  rank: number;
  beer_id: number;
  beer_name: string;
  brewery: string;
  style: string;
  abv: number;
  color: string;
  emoji: string;
  bar_id: number | null;
  bar_name: string | null;
  like_count: number;
  season_breakdown: SeasonBreakdown[];
}

interface Beer {
  id: number;
  name: string;
  brewery: string;
  style: string;
  abv: number;
  ibu: number | null;
  color: string;
  emoji: string;
  bar_id: number | null;
  price_czk: number | null;
  is_seasonal: number;
  is_tap: number;
  description: string | null;
  like_count: number;
  bar_name: string | undefined;
}

interface Bar {
  id: number;
  name: string;
  type: string;
  address: string;
  neighborhood: string;
  lat: number | null;
  lng: number | null;
  url: string | null;
  opened: number | null;
  description: string | null;
  beer_count: number;
  total_likes: number;
}

interface LikeEvent {
  beerId: number;
  likeCount: number;
  liked: boolean;
  stats: { totalBars: number; totalBeers: number; totalLikes: number; totalFans: number };
  season?: string;
}

const beers = ref<Beer[]>([]);
const top10 = ref<RankingEntry[]>([]);
const bars = ref<Bar[]>([]);
const seasons = ref<Season[]>([]);
const stats = ref({ totalBars: 0, totalBeers: 0, totalLikes: 0, totalFans: 0 });
const userLikes = ref(new Set<number>());
const fanToken = ref<string | null>(null);
const selectedSeason = ref<string>('');
const showActivity = ref(false);
const likeAnimations = ref<Record<number, number>>({});
const isLoading = ref(false);
const allLoaded = ref(false);

let eventSource: EventSource | null = null;
let offset = 0;

const currentSeason = computed(() => {
  const month = new Date().getMonth();
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  if (month >= 8 && month <= 10) return 'autumn';
  return 'winter';
});

const activeSeasonEmoji = computed(() => {
  const s = seasons.value.find(s => s.slug === (selectedSeason.value || currentSeason.value));
  return s?.emoji ?? '🌸';
});

onMounted(() => {
  fanToken.value = localStorage.getItem('fan_token');
  selectedSeason.value = currentSeason.value;
  connectSSE();
  loadData();
});

onUnmounted(() => {
  if (eventSource) eventSource.close();
});

function connectSSE() {
  eventSource = new EventSource('/api/stream');

  eventSource.addEventListener('init', (e) => {
    const data = JSON.parse(e.data);
    stats.value = data.stats;
    seasons.value = data.seasons;
    if (data.top10) top10.value = data.top10;
  });

  eventSource.addEventListener('like', (e) => {
    const data = JSON.parse(e.data) as LikeEvent;
    handleRemoteLike(data);
  });

  eventSource.onerror = () => {
    setTimeout(connectSSE, 3000);
  };
}

async function loadData() {
  isLoading.value = true;
  try {
    const [beersRes, barsRes, topRes] = await Promise.all([
      $fetch('/api/beers?limit=30'),
      $fetch('/api/bars'),
      $fetch(`/api/top10?season=${selectedSeason.value}`)
    ]);
    beers.value = beersRes.beers;
    bars.value = barsRes.bars;
    top10.value = topRes.top10;
    stats.value = beersRes.stats;
    offset = beersRes.beers.length;
  } catch (err) {
    console.error('Failed to load:', err);
  }
  isLoading.value = false;
}

async function loadMoreBeers() {
  if (isLoading.value || allLoaded.value) return;
  isLoading.value = true;
  try {
    const res = await $fetch(`/api/beers?limit=20&offset=${offset}`);
    if (res.beers.length === 0) {
      allLoaded.value = true;
    } else {
      beers.value.push(...res.beers);
      offset += res.beers.length;
    }
  } catch {}
  isLoading.value = false;
}

async function selectSeason(slug: string) {
  selectedSeason.value = slug;
  const res = await $fetch(`/api/top10?season=${slug}`);
  top10.value = res.top10;
}

async function handleLike(beerId: number) {
  const isLiked = userLikes.value.has(beerId);

  if (isLiked) {
    userLikes.value.delete(beerId);
  } else {
    userLikes.value.add(beerId);
  }

  const beer = beers.value.find(b => b.id === beerId);
  if (beer) {
    beer.like_count = Math.max(0, (beer.like_count || 0) + (isLiked ? -1 : 1));
    likeAnimations.value[beerId] = Date.now();
  }

  try {
    const res = await $fetch('/api/like', {
      method: 'POST',
      body: { beerId, token: fanToken.value, season: selectedSeason.value }
    });
    if (res.token) {
      fanToken.value = res.token;
      localStorage.setItem('fan_token', res.token);
    }
    if (beer) beer.like_count = res.likeCount;
    if (res.liked) userLikes.value.add(beerId);
    else userLikes.value.delete(beerId);
    stats.value = res.stats;
  } catch {
    if (isLiked) userLikes.value.add(beerId);
    else userLikes.value.delete(beerId);
    if (beer) beer.like_count += isLiked ? 1 : -1;
  }
}

function handleRemoteLike(data: LikeEvent) {
  const beer = beers.value.find(b => b.id === data.beerId);
  if (beer) {
    beer.like_count = data.likeCount;
    likeAnimations.value[data.beerId] = Date.now();
  }
  stats.value = data.stats;

  // Refresh top10 on like
  $fetch(`/api/top10?season=${selectedSeason.value}`).then(res => {
    top10.value = res.top10;
  }).catch(() => {});
}

function formatLikes(n: number): string {
  n = n || 0;
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n.toString();
}

function isAnimating(beerId: number): boolean {
  return Date.now() - (likeAnimations.value[beerId] || 0) < 600;
}

function generateSparkline(beer: Beer): number[] {
  const count = beer.like_count || 0;
  if (count === 0) return Array(8).fill(0);
  const points: number[] = [];
  let acc = 0;
  for (let i = 0; i < 8; i++) {
    const v = Math.max(0, Math.round((count / 8) * (0.4 + Math.random() * 1.2)));
    acc += v;
    points.push(v);
  }
  const scale = acc > 0 ? count / acc : 1;
  return points.map(p => Math.max(0, Math.round(p * scale)));
}

function onScroll(e: Event) {
  const t = e.target as HTMLElement;
  if (t.scrollHeight - t.scrollTop - t.clientHeight < 300) loadMoreBeers();
}

function toggleActivity() {
  showActivity.value = !showActivity.value;
}
</script>

<template>
  <div class="layout">
    <!-- Ticker -->
    <div class="ticker">
      <div class="ticker-group">
        <span class="ticker-value">{{ formatLikes(stats.totalLikes) }}</span>
        <span class="ticker-label">likes</span>
      </div>
      <div class="ticker-sep"></div>
      <div class="ticker-group">
        <span class="ticker-value">{{ stats.totalBars }}</span>
        <span class="ticker-label">bars</span>
      </div>
      <div class="ticker-sep"></div>
      <div class="ticker-group">
        <span class="ticker-value">{{ stats.totalBeers }}</span>
        <span class="ticker-label">beers</span>
      </div>
      <div class="ticker-sep"></div>
      <div class="ticker-group">
        <span class="ticker-value">{{ formatLikes(stats.totalFans) }}</span>
        <span class="ticker-label">fans</span>
      </div>
      <div class="ticker-sep"></div>
      <div class="ticker-live">
        <span class="live-dot"></span>
        <span>LIVE</span>
      </div>
    </div>

    <!-- Header -->
    <header class="header">
      <h1 class="title">Prague Beer Benchmark</h1>
      <p class="subtitle">Real bars. Real menus. Real fans. Tap to like, watch the rankings shift.</p>
    </header>

    <!-- Season Selector -->
    <div class="season-nav">
      <button
        v-for="season in seasons"
        :key="season.slug"
        class="season-btn"
        :class="{ active: selectedSeason === season.slug }"
        @click="selectSeason(season.slug)"
      >
        <span class="season-emoji">{{ season.emoji }}</span>
        <span class="season-name">{{ season.name }}</span>
      </button>
    </div>

    <!-- Top 10 Substrate -->
    <section class="top10-section">
      <h2 class="section-title">
        <span class="title-rank">Top 10</span>
        <span class="title-season">{{ activeSeasonEmoji }} {{ selectedSeason }}</span>
      </h2>
      <div class="top10-list">
        <div
          v-for="entry in top10"
          :key="entry.beer_id"
          class="top10-item"
          :class="{ 'is-liked': userLikes.has(entry.beer_id), 'is-animating': isAnimating(entry.beer_id) }"
        >
          <div class="top10-rank" :class="{ 'is-top3': entry.rank <= 3 }">
            {{ entry.rank }}
          </div>
          <div class="top10-icon" :style="{ background: entry.color }">
            {{ entry.emoji }}
          </div>
          <div class="top10-info">
            <div class="top10-name">{{ entry.beer_name }}</div>
            <div class="top10-meta">
              <span>{{ entry.brewery }}</span>
              <span v-if="entry.bar_name" class="top10-bar">· {{ entry.bar_name }}</span>
              <span class="top10-style">{{ entry.style }}</span>
              <span>{{ entry.abv }}%</span>
            </div>
            <!-- Season breakdown -->
            <div class="season-bars">
              <div
                v-for="sb in entry.season_breakdown"
                :key="sb.season"
                class="season-bar-group"
                :title="`${sb.season}: ${sb.likes} likes`"
              >
                <span class="season-bar-emoji">{{ sb.emoji }}</span>
                <div class="season-bar-track">
                  <div
                    class="season-bar-fill"
                    :style="{ width: entry.like_count > 0 ? `${(sb.likes / entry.like_count) * 100}%` : '0%' }"
                  ></div>
                </div>
                <span class="season-bar-count">{{ sb.likes }}</span>
              </div>
            </div>
          </div>
          <div class="top10-action">
            <button
              class="like-btn"
              :class="{ 'is-active': userLikes.has(entry.beer_id) }"
              @click="handleLike(entry.beer_id)"
            >
              <svg v-if="userLikes.has(entry.beer_id)" class="heart-icon" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
              <svg v-else class="heart-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
            </button>
            <span class="like-count" :class="{ 'is-liked': userLikes.has(entry.beer_id), 'is-pulse': isAnimating(entry.beer_id) }">
              {{ formatLikes(entry.like_count) }}
            </span>
          </div>
        </div>
        <div v-if="top10.length === 0" class="top10-empty">
          <p class="empty-heading">No likes yet this season</p>
          <p class="empty-hint">Be the first to like a beer!</p>
        </div>
      </div>
    </section>

    <!-- All Beers Feed -->
    <section class="feed-section">
      <h2 class="section-title">All Beers</h2>
      <div class="feed" @scroll.passive="onScroll">
        <article
          v-for="beer in beers"
          :key="beer.id"
          class="beer-card"
          :class="{ 'is-liked': userLikes.has(beer.id), 'is-animating': isAnimating(beer.id) }"
        >
          <div class="beer-icon" :style="{ background: beer.color }">
            {{ beer.emoji || '🍺' }}
          </div>
          <div class="beer-body">
            <h3 class="beer-name">{{ beer.name }}</h3>
            <div class="beer-meta">
              <span class="beer-brewery">{{ beer.brewery }}</span>
              <span v-if="beer.bar_name" class="beer-bar">{{ beer.bar_name }}</span>
              <span class="beer-style">{{ beer.style }}</span>
              <span>{{ beer.abv }}%</span>
              <span v-if="beer.ibu" class="beer-ibu">{{ beer.ibu }} IBU</span>
              <span v-if="beer.price_czk" class="beer-price">{{ beer.price_czk }} Kč</span>
            </div>
            <p v-if="beer.description" class="beer-desc">{{ beer.description }}</p>
            <div class="beer-timeline">
              <div class="sparkline">
                <div
                  v-for="(val, i) in generateSparkline(beer)"
                  :key="i"
                  class="spark-bar"
                  :style="{
                    height: generateSparkline(beer).length > 0 ? `${(val / Math.max(...generateSparkline(beer), 1)) * 100}%` : '4px',
                    opacity: val > 0 ? 0.5 + (val / (Math.max(...generateSparkline(beer), 1))) * 0.5 : 0.12
                  }"
                ></div>
              </div>
              <span class="timeline-label">{{ formatLikes(beer.like_count) }} likes</span>
            </div>
          </div>
          <div class="beer-action">
            <button
              class="like-btn"
              :class="{ 'is-active': userLikes.has(beer.id) }"
              @click="handleLike(beer.id)"
            >
              <svg v-if="userLikes.has(beer.id)" class="heart-icon" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
              <svg v-else class="heart-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
            </button>
            <span class="like-count" :class="{ 'is-liked': userLikes.has(beer.id) }">
              {{ formatLikes(beer.like_count || 0) }}
            </span>
          </div>
        </article>
      </div>
      <div v-if="!allLoaded" class="load-more">
        <div class="spinner"></div>
        <span>Loading more...</span>
      </div>
    </section>

    <!-- Bars Section -->
    <section class="bars-section">
      <h2 class="section-title">Bars & Breweries</h2>
      <div class="bars-grid">
        <div v-for="bar in bars" :key="bar.id" class="bar-card">
          <div class="bar-header">
            <h3 class="bar-name">{{ bar.name }}</h3>
            <span class="bar-type">{{ bar.type }}</span>
          </div>
          <div class="bar-meta">
            <span class="bar-neighborhood">{{ bar.neighborhood }}</span>
            <span v-if="bar.opened" class="bar-opened">Est. {{ bar.opened }}</span>
          </div>
          <p v-if="bar.description" class="bar-desc">{{ bar.description }}</p>
          <div class="bar-stats">
            <span class="bar-stat">{{ bar.beer_count }} beers</span>
            <span class="bar-stat">{{ formatLikes(bar.total_likes) }} likes</span>
          </div>
        </div>
      </div>
    </section>

    <!-- FAB -->
    <button class="fab" @click="toggleActivity" aria-label="Toggle activity">
      <svg class="fab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
      </svg>
    </button>
  </div>
</template>

<style scoped>
/* ═══════════════════════════════════════════════════════════════════
   Prague Beer Benchmark — Real Data Substrate Styles
   Refactoring UI: hierarchy, spacing, color, typography
   ═══════════════════════════════════════════════════════════════════ */

:root {
  --grey-50: #FAFAFA;
  --grey-100: #F4F4F5;
  --grey-200: #E4E4E7;
  --grey-300: #D4D4D8;
  --grey-400: #A1A1AA;
  --grey-500: #71717A;
  --grey-600: #52525B;
  --grey-700: #3F3F46;
  --grey-800: #27272A;
  --grey-900: #18181B;
  --grey-950: #09090B;
  --primary-400: #FB7185;
  --primary-500: #F43F5E;
  --primary-600: #E11D48;
  --primary-800: #9F1239;
  --gold-400: #FBBF24;
  --green-500: #22C55E;
  --purple-500: #A855F7;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --space-12: 48px;
  --space-16: 64px;
  --text-xs: 0.75rem;
  --text-sm: 0.875rem;
  --text-base: 1rem;
  --text-lg: 1.25rem;
  --text-xl: 1.5rem;
  --text-2xl: 1.875rem;
  --text-3xl: 2.25rem;
  --weight-normal: 400;
  --weight-bold: 700;
  --leading-tight: 1.1;
  --leading-snug: 1.3;
  --leading-normal: 1.6;
  --shadow-sm: 0 1px 2px 0 rgba(0,0,0,0.3);
  --shadow-md: 0 4px 6px -1px rgba(0,0,0,0.3), 0 2px 4px -2px rgba(0,0,0,0.2);
  --shadow-lg: 0 10px 15px -3px rgba(0,0,0,0.4), 0 4px 6px -4px rgba(0,0,0,0.3);
}

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html { font-size: 16px; -webkit-font-smoothing: antialiased; }
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', system-ui, sans-serif;
  font-weight: var(--weight-normal);
  line-height: var(--leading-normal);
  color: var(--grey-100);
  background: var(--grey-950);
  min-height: 100vh;
}

/* ─── Layout ───────────────────────────────────────────── */
.layout { min-height: 100vh; display: flex; flex-direction: column; }

/* ─── Ticker ───────────────────────────────────────────── */
.ticker {
  position: sticky; top: 0; z-index: 100;
  display: flex; align-items: center; justify-content: center;
  gap: var(--space-4); padding: var(--space-3) var(--space-4);
  background: var(--grey-900); border-bottom: 1px solid var(--grey-800);
}
.ticker-group { display: flex; align-items: baseline; gap: var(--space-1); }
.ticker-value { font-size: var(--text-lg); font-weight: var(--weight-bold); color: var(--grey-50); font-variant-numeric: tabular-nums; }
.ticker-label { font-size: var(--text-xs); color: var(--grey-500); text-transform: uppercase; letter-spacing: 0.05em; }
.ticker-sep { width: 1px; height: 16px; background: var(--grey-700); }
.ticker-live { display: flex; align-items: center; gap: var(--space-2); font-size: var(--text-xs); font-weight: var(--weight-bold); color: var(--primary-500); letter-spacing: 0.05em; }
.live-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--primary-500); animation: pulse 1.5s ease-in-out infinite; }
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }

/* ─── Header ───────────────────────────────────────────── */
.header { text-align: center; padding: var(--space-12) var(--space-4) var(--space-8); }
.title { font-size: var(--text-3xl); font-weight: var(--weight-bold); line-height: var(--leading-tight); color: var(--grey-50); letter-spacing: -0.02em; }
.subtitle { margin-top: var(--space-3); font-size: var(--text-base); color: var(--grey-500); }

/* ─── Season Nav ───────────────────────────────────────── */
.season-nav {
  display: flex; justify-content: center; gap: var(--space-2);
  padding: 0 var(--space-4) var(--space-8);
}
.season-btn {
  display: flex; align-items: center; gap: var(--space-2);
  padding: var(--space-2) var(--space-4);
  background: var(--grey-900); border: 1px solid var(--grey-800);
  border-radius: 999px; font-size: var(--text-sm); color: var(--grey-400);
  cursor: pointer; transition: all 0.15s;
}
.season-btn:hover { background: var(--grey-800); border-color: var(--grey-700); }
.season-btn.active { background: var(--primary-500); border-color: var(--primary-500); color: white; }
.season-emoji { font-size: 1rem; }
.season-name { font-weight: var(--weight-bold); }

/* ─── Section Title ────────────────────────────────────── */
.section-title {
  display: flex; align-items: center; gap: var(--space-3);
  font-size: var(--text-xl); font-weight: var(--weight-bold);
  color: var(--grey-50); margin-bottom: var(--space-6);
}
.title-rank { color: var(--primary-500); }
.title-season { font-size: var(--text-sm); font-weight: var(--weight-normal); color: var(--grey-500); text-transform: capitalize; }

/* ─── Top 10 ───────────────────────────────────────────── */
.top10-section { max-width: 680px; width: 100%; margin: 0 auto; padding: 0 var(--space-4) var(--space-12); }
.top10-list { display: flex; flex-direction: column; gap: var(--space-3); }
.top10-item {
  display: flex; align-items: flex-start; gap: var(--space-4);
  padding: var(--space-4); background: var(--grey-900);
  border-radius: 12px; border: 1px solid var(--grey-800);
  transition: all 0.2s; position: relative;
}
.top10-item:hover { background: #1f1f2a; border-color: var(--grey-700); }
.top10-item.is-liked { border-color: var(--primary-800); box-shadow: var(--shadow-sm); }
.top10-item.is-animating { animation: cardPop 0.4s ease-out; }
@keyframes cardPop { 0% { transform: scale(1); } 30% { transform: scale(1.015); } 100% { transform: scale(1); } }

.top10-rank {
  font-size: var(--text-2xl); font-weight: var(--weight-bold);
  color: var(--grey-600); min-width: 36px; text-align: center;
  line-height: 1;
}
.top10-rank.is-top3 { color: var(--gold-400); }
.top10-icon {
  width: 48px; height: 48px; border-radius: 10px;
  display: flex; align-items: center; justify-content: center;
  font-size: 1.4rem; flex-shrink: 0; box-shadow: var(--shadow-sm);
}
.top10-info { flex: 1; min-width: 0; }
.top10-name { font-size: var(--text-lg); font-weight: var(--weight-bold); line-height: var(--leading-snug); color: var(--grey-50); margin-bottom: var(--space-1); }
.top10-meta {
  display: flex; align-items: center; gap: var(--space-3);
  font-size: var(--text-sm); color: var(--grey-500); flex-wrap: wrap;
}
.top10-bar { color: var(--grey-400); }
.top10-style { padding: 2px 8px; background: var(--grey-800); border-radius: 4px; font-size: var(--text-xs); }

/* Season breakdown bars */
.season-bars {
  display: flex; gap: var(--space-3); margin-top: var(--space-3);
  padding-top: var(--space-3); border-top: 1px solid var(--grey-800);
}
.season-bar-group {
  display: flex; align-items: center; gap: var(--space-1);
  flex: 1;
}
.season-bar-emoji { font-size: var(--text-xs); }
.season-bar-track {
  flex: 1; height: 6px; background: var(--grey-800);
  border-radius: 3px; overflow: hidden;
}
.season-bar-fill {
  height: 100%; background: var(--primary-500);
  border-radius: 3px; transition: width 0.3s ease-out;
}
.season-bar-count { font-size: var(--text-xs); color: var(--grey-500); min-width: 16px; text-align: right; font-variant-numeric: tabular-nums; }

.top10-action { display: flex; flex-direction: column; align-items: center; gap: var(--space-1); flex-shrink: 0; }

/* ─── Like Button ──────────────────────────────────────── */
.like-btn {
  width: 44px; height: 44px; border-radius: 50%;
  border: 2px solid var(--grey-700); background: transparent;
  color: var(--grey-500); cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: all 0.2s;
}
.like-btn:hover { border-color: var(--primary-500); color: var(--primary-400); transform: scale(1.1); }
.like-btn.is-active { background: var(--primary-500); border-color: var(--primary-500); color: white; animation: likePop 0.35s ease-out; }
@keyframes likePop { 0% { transform: scale(1); } 40% { transform: scale(1.3); } 100% { transform: scale(1); } }
.heart-icon { width: 20px; height: 20px; }
.like-count { font-size: var(--text-xs); font-weight: var(--weight-bold); color: var(--grey-500); font-variant-numeric: tabular-nums; transition: color 0.3s; }
.like-count.is-liked { color: var(--primary-400); }
.like-count.is-pulse { animation: countBump 0.4s ease-out; }
@keyframes countBump { 0% { transform: scale(1); } 40% { transform: scale(1.3); color: var(--gold-400); } 100% { transform: scale(1); } }

/* ─── Feed ─────────────────────────────────────────────── */
.feed-section { max-width: 680px; width: 100%; margin: 0 auto; padding: 0 var(--space-4) var(--space-12); }
.feed { display: flex; flex-direction: column; gap: var(--space-3); }
.beer-card {
  display: flex; align-items: flex-start; gap: var(--space-4);
  padding: var(--space-4); background: var(--grey-900);
  border-radius: 12px; border: 1px solid var(--grey-800);
  transition: all 0.2s;
}
.beer-card:hover { background: #1f1f2a; border-color: var(--grey-700); }
.beer-card.is-liked { border-color: var(--primary-800); }
.beer-icon {
  width: 48px; height: 48px; border-radius: 10px;
  display: flex; align-items: center; justify-content: center;
  font-size: 1.4rem; flex-shrink: 0; box-shadow: var(--shadow-sm);
}
.beer-body { flex: 1; min-width: 0; }
.beer-name { font-size: var(--text-lg); font-weight: var(--weight-bold); line-height: var(--leading-snug); color: var(--grey-50); margin-bottom: var(--space-1); }
.beer-meta {
  display: flex; align-items: center; gap: var(--space-3);
  font-size: var(--text-sm); color: var(--grey-500); flex-wrap: wrap; margin-bottom: var(--space-2);
}
.beer-bar { color: var(--grey-400); }
.beer-style { padding: 2px 8px; background: var(--grey-800); border-radius: 4px; font-size: var(--text-xs); }
.beer-desc { font-size: var(--text-sm); color: var(--grey-400); margin-bottom: var(--space-3); line-height: var(--leading-snug); }
.beer-timeline { display: flex; align-items: center; gap: var(--space-3); }
.sparkline { flex: 1; display: flex; align-items: flex-end; gap: 2px; height: 24px; }
.spark-bar { flex: 1; background: var(--primary-500); border-radius: 2px 2px 0 0; min-height: 3px; transition: all 0.3s; }
.timeline-label { font-size: var(--text-xs); color: var(--grey-500); white-space: nowrap; font-variant-numeric: tabular-nums; }
.beer-action { display: flex; flex-direction: column; align-items: center; gap: var(--space-1); flex-shrink: 0; }

/* ─── Load More ────────────────────────────────────────── */
.load-more { display: flex; align-items: center; justify-content: center; gap: var(--space-3); padding: var(--space-8); color: var(--grey-500); font-size: var(--text-sm); }
.spinner { width: 18px; height: 18px; border: 2px solid var(--grey-700); border-top-color: var(--primary-500); border-radius: 50%; animation: spin 0.7s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

/* ─── Bars Grid ────────────────────────────────────────── */
.bars-section { max-width: 680px; width: 100%; margin: 0 auto; padding: 0 var(--space-4) var(--space-16); }
.bars-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: var(--space-3); }
.bar-card {
  padding: var(--space-4); background: var(--grey-900);
  border-radius: 12px; border: 1px solid var(--grey-800);
  transition: all 0.2s;
}
.bar-card:hover { border-color: var(--grey-700); }
.bar-header { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: var(--space-2); }
.bar-name { font-size: var(--text-base); font-weight: var(--weight-bold); color: var(--grey-50); }
.bar-type { font-size: var(--text-xs); color: var(--grey-500); background: var(--grey-800); padding: 2px 8px; border-radius: 4px; }
.bar-meta { display: flex; gap: var(--space-3); font-size: var(--text-sm); color: var(--grey-500); margin-bottom: var(--space-3); }
.bar-desc { font-size: var(--text-sm); color: var(--grey-400); line-height: var(--leading-snug); margin-bottom: var(--space-3); }
.bar-stats { display: flex; gap: var(--space-4); font-size: var(--text-xs); color: var(--grey-500); }
.bar-stat { font-weight: var(--weight-bold); }

/* ─── FAB ──────────────────────────────────────────────── */
.fab {
  position: fixed; bottom: var(--space-6); right: var(--space-6);
  width: 52px; height: 52px; border-radius: 50%;
  background: var(--purple-500); border: none; color: white;
  cursor: pointer; display: flex; align-items: center; justify-content: center;
  box-shadow: var(--shadow-lg); transition: all 0.2s; z-index: 150;
}
.fab:hover { transform: scale(1.1); }
.fab-icon { width: 22px; height: 22px; }

/* ─── Empty State ──────────────────────────────────────── */
.top10-empty { text-align: center; padding: var(--space-12) 0; }
.empty-heading { font-size: var(--text-sm); font-weight: var(--weight-bold); color: var(--grey-400); margin-bottom: var(--space-1); }
.empty-hint { font-size: var(--text-xs); color: var(--grey-600); }

/* ─── Responsive ──────────────────────────────────────── */
@media (max-width: 640px) {
  .title { font-size: var(--text-2xl); }
  .season-nav { flex-wrap: wrap; }
  .bars-grid { grid-template-columns: 1fr; }
  .top10-item, .beer-card { padding: var(--space-3); }
  .top10-icon, .beer-icon { width: 40px; height: 40px; font-size: 1.2rem; }
  .like-btn { width: 38px; height: 38px; }
  .ticker { gap: var(--space-3); }
  .ticker-value { font-size: var(--text-base); }
  .season-bars { flex-wrap: wrap; }
}
</style>
