<script setup lang="ts">
// ═══════════════════════════════════════════════════════════════════
// Prague Beer Benchmark — Fan-First Real-time Feed
// Refactoring UI Principles Applied:
//   1. Visual hierarchy: like button primary, name secondary, meta tertiary
//   2. Typography: hand-crafted scale, two weights (400/700)
//   3. Color: explicit hex palette, no rgba opacity
//   4. Spacing: systematic scale, more space around than within
//   5. Buttons: one clear primary action per card
//   6. Shadows: subtle on cards only
//   7. Whitespace over borders
// ═══════════════════════════════════════════════════════════════════

import { ref, computed, onMounted, onUnmounted } from 'vue';

interface LikeEvent {
  beerId: number;
  likeCount: number;
  liked: boolean;
  stats: {
    totalBeers: number;
    totalLikes: number;
    totalFans: number;
  };
}

const beers = ref([]);
const stats = ref({ totalBeers: 0, totalLikes: 0, totalFans: 0 });
const userLikes = ref(new Set());
const fanToken = ref(null);
const activityFeed = ref([]);
const activityUnread = ref(0);
const isLoading = ref(false);
const allLoaded = ref(false);
const showActivity = ref(false);
const likeAnimations = ref({});

let eventSource = null;
let offset = 0;

// ─── Computed ────────────────────────────────────────────

const trendingBeers = computed(() =>
  [...beers.value]
    .filter(b => b.like_count > 0)
    .sort((a, b) => b.like_count - a.like_count)
    .slice(0, 5)
);

// ─── Lifecycle ───────────────────────────────────────────

onMounted(() => {
  fanToken.value = localStorage.getItem('fan_token');
  connectSSE();
  loadBeers();
});

onUnmounted(() => {
  if (eventSource) eventSource.close();
});

// ─── SSE Connection ──────────────────────────────────────

function connectSSE() {
  eventSource = new EventSource('/api/stream');

  eventSource.addEventListener('init', (e) => {
    const data = JSON.parse(e.data);
    stats.value = data.stats;
  });

  eventSource.addEventListener('like', (e) => {
    const data = JSON.parse(e.data);
    handleRemoteLike(data);
  });

  eventSource.addEventListener('new_beer', (e) => {
    const data = JSON.parse(e.data);
    beers.value.unshift(data.beer);
    stats.value.totalBeers++;
  });

  eventSource.onerror = () => {
    setTimeout(connectSSE, 3000);
  };
}

// ─── Data Loading ────────────────────────────────────────

async function loadBeers() {
  if (isLoading.value || allLoaded.value) return;
  isLoading.value = true;

  try {
    const res = await $fetch(`/api/beers?limit=20&offset=${offset}`);
    if (res.beers.length === 0) {
      allLoaded.value = true;
    } else {
      beers.value.push(...res.beers);
      offset += res.beers.length;
      stats.value = res.stats;
    }
    await loadActivityFeed();
  } catch (err) {
    console.error('Failed to load beers:', err);
  }
  isLoading.value = false;
}

async function loadActivityFeed() {
  try {
    const data = await $fetch('/api/feed?limit=20');
    activityFeed.value = data.activity ?? [];
  } catch {}
}

// ─── Binary Like ─────────────────────────────────────────

async function handleLike(beerId) {
  const isLiked = userLikes.value.has(beerId);

  // Optimistic update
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
      body: { beerId, token: fanToken.value }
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
    // Revert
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
  if (data.liked && beer) {
    activityFeed.value.unshift({
      beer_id: data.beerId,
      beer_name: beer.name,
      brewery: beer.brewery,
      emoji: beer.emoji,
      liked_at: new Date().toISOString(),
      like_count: data.likeCount
    });
    if (activityFeed.value.length > 20) activityFeed.value.pop();
    activityUnread.value++;
  }
}

// ─── Helpers ─────────────────────────────────────────────

function formatLikes(n) {
  n = n || 0;
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n.toString();
}

function timeAgo(dateStr) {
  const s = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function toggleActivity() {
  showActivity.value = !showActivity.value;
  if (showActivity.value) activityUnread.value = 0;
}

function onScroll(e) {
  const t = e.target;
  if (t.scrollHeight - t.scrollTop - t.clientHeight < 300) loadBeers();
}

function isAnimating(beerId) {
  return Date.now() - (likeAnimations.value[beerId] || 0) < 600;
}

function generateSparkline(beer) {
  const count = beer.like_count || 0;
  if (count === 0) return { values: Array(12).fill(0), max: 1 };
  const points = [];
  let acc = 0;
  for (let i = 0; i < 12; i++) {
    const v = Math.max(0, Math.round((count / 12) * (0.4 + Math.random() * 1.2)));
    acc += v;
    points.push(v);
  }
  const scale = acc > 0 ? count / acc : 1;
  const scaled = points.map(p => Math.max(0, Math.round(p * scale)));
  return { values: scaled, max: Math.max(...scaled, 1) };
}
</script>

<template>
  <div class="layout">
    <!-- ─── Stats Ticker ─────────────────────────────────── -->
    <div class="ticker">
      <div class="ticker-group">
        <span class="ticker-value">{{ formatLikes(stats.totalLikes) }}</span>
        <span class="ticker-label">likes</span>
      </div>
      <div class="ticker-sep"></div>
      <div class="ticker-group">
        <span class="ticker-value">{{ formatLikes(stats.totalFans) }}</span>
        <span class="ticker-label">fans</span>
      </div>
      <div class="ticker-sep"></div>
      <div class="ticker-group">
        <span class="ticker-value">{{ stats.totalBeers }}</span>
        <span class="ticker-label">beers</span>
      </div>
      <div class="ticker-sep"></div>
      <div class="ticker-live">
        <span class="live-dot"></span>
        <span>LIVE</span>
      </div>
    </div>

    <!-- ─── Header ───────────────────────────────────────── -->
    <header class="header">
      <h1 class="title">Prague Beer Benchmark</h1>
      <p class="subtitle">Tap to like. Watch it rise. Real-time fan-powered ranking.</p>
    </header>

    <!-- ─── Main Content ─────────────────────────────────── -->
    <main class="main">
      <!-- Trending -->
      <div class="trending" v-if="trendingBeers.length > 0">
        <span class="trending-label">TRENDING</span>
        <div class="trending-list">
          <button
            v-for="beer in trendingBeers"
            :key="beer.id"
            class="trending-chip"
            @click="handleLike(beer.id)"
          >
            <span>{{ beer.emoji }}</span>
            <span class="trending-name">{{ beer.name }}</span>
            <span class="trending-count">{{ formatLikes(beer.like_count) }}</span>
          </button>
        </div>
      </div>

      <!-- Beer Feed -->
      <div class="feed" @scroll.passive="onScroll">
        <article
          v-for="(beer, index) in beers"
          :key="beer.id"
          class="beer-card"
          :class="{ 'is-liked': userLikes.has(beer.id), 'is-animating': isAnimating(beer.id) }"
        >
          <!-- Rank -->
          <div class="beer-rank" :class="{ 'is-top': index < 3 }">
            {{ index + 1 }}
          </div>

          <!-- Icon -->
          <div class="beer-icon" :style="{ background: beer.color }">
            {{ beer.emoji || '🍺' }}
          </div>

          <!-- Content -->
          <div class="beer-body">
            <!-- Name — primary text -->
            <h2 class="beer-name">{{ beer.name }}</h2>

            <!-- Meta — de-emphasized -->
            <div class="beer-meta">
              <span class="beer-brewery">{{ beer.brewery }}</span>
              <span v-if="beer.style" class="beer-style">{{ beer.style }}</span>
              <span v-if="beer.abv > 0" class="beer-abv">{{ beer.abv.toFixed(1) }}%</span>
            </div>

            <!-- Timeline sparkline -->
            <div class="beer-timeline">
              <div class="sparkline">
                <div
                  v-for="(val, i) in generateSparkline(beer).values"
                  :key="i"
                  class="spark-bar"
                  :style="{
                    height: generateSparkline(beer).max ? `${(val / generateSparkline(beer).max) * 100}%` : '4px',
                    opacity: val > 0 ? 0.5 + (val / (generateSparkline(beer).max || 1)) * 0.5 : 0.12
                  }"
                ></div>
              </div>
              <span class="timeline-label">{{ formatLikes(beer.like_count) }} likes</span>
            </div>
          </div>

          <!-- Like Action — primary CTA -->
          <div class="beer-action">
            <button
              class="like-btn"
              :class="{ 'is-active': userLikes.has(beer.id) }"
              @click="handleLike(beer.id)"
              :aria-label="userLikes.has(beer.id) ? 'Unlike' : 'Like'"
              :aria-pressed="userLikes.has(beer.id)"
            >
              <svg v-if="userLikes.has(beer.id)" class="heart-icon" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
              <svg v-else class="heart-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
            </button>
            <span
              class="like-count"
              :class="{ 'is-pulse': isAnimating(beer.id), 'is-liked': userLikes.has(beer.id) }"
            >
              {{ formatLikes(beer.like_count || 0) }}
            </span>
          </div>
        </article>
      </div>

      <!-- Load More -->
      <div v-if="!allLoaded" class="load-more">
        <div class="spinner"></div>
        <span>Loading more beers...</span>
      </div>
      <div v-else class="load-more load-complete">
        <span>All {{ stats.totalBeers }} beers loaded</span>
      </div>
    </main>

    <!-- ─── Activity Feed ────────────────────────────────── -->
    <aside class="activity" :class="{ 'is-open': showActivity }">
      <h3 class="activity-title">Live Activity</h3>
      <div class="activity-list">
        <div v-if="activityFeed.length === 0" class="activity-empty">
          <p class="empty-heading">No activity yet</p>
          <p class="empty-hint">Be the first to like a beer!</p>
        </div>
        <div
          v-for="(item, i) in activityFeed"
          :key="i"
          class="activity-item"
        >
          <span class="activity-emoji">{{ item.emoji || '🍺' }}</span>
          <div class="activity-content">
            <p class="activity-beer">{{ item.beer_name }}</p>
            <p class="activity-meta">{{ item.brewery }} · {{ timeAgo(item.liked_at) }}</p>
          </div>
        </div>
      </div>
    </aside>

    <!-- ─── FAB ──────────────────────────────────────────── -->
    <button class="fab" @click="toggleActivity" aria-label="Toggle activity feed">
      <svg class="fab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
      </svg>
      <span v-if="activityUnread > 0" class="fab-badge">{{ activityUnread }}</span>
    </button>
  </div>
</template>

<style scoped>
/* ═══════════════════════════════════════════════════════════════════
   COMPONENT STYLES — Following Refactoring UI Principles
   ═══════════════════════════════════════════════════════════════════ */

/* ─── Layout ───────────────────────────────────────────── */
.layout {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

/* ─── Ticker ───────────────────────────────────────────── */
.ticker {
  position: sticky;
  top: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-4);
  background: var(--grey-900);
  border-bottom: 1px solid var(--grey-800);
}

.ticker-group {
  display: flex;
  align-items: baseline;
  gap: var(--space-1);
}

.ticker-value {
  font-size: var(--text-lg);
  font-weight: var(--weight-bold);
  color: var(--grey-50);
  font-variant-numeric: tabular-nums;
}

.ticker-label {
  font-size: var(--text-xs);
  color: var(--grey-500);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.ticker-sep {
  width: 1px;
  height: 16px;
  background: var(--grey-700);
}

.ticker-live {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-xs);
  font-weight: var(--weight-bold);
  color: var(--primary-500);
  letter-spacing: 0.05em;
}

.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--primary-500);
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

/* ─── Header ───────────────────────────────────────────── */
.header {
  text-align: center;
  padding: var(--space-12) var(--space-4) var(--space-8);
}

.title {
  font-size: var(--text-3xl);
  font-weight: var(--weight-bold);
  line-height: var(--leading-tight);
  color: var(--grey-50);
  letter-spacing: -0.02em;
}

.subtitle {
  margin-top: var(--space-3);
  font-size: var(--text-base);
  color: var(--grey-500);
}

/* ─── Main ─────────────────────────────────────────────── */
.main {
  max-width: 680px;
  width: 100%;
  margin: 0 auto;
  padding: 0 var(--space-4) var(--space-16);
  flex: 1;
}

/* ─── Trending ─────────────────────────────────────────── */
.trending {
  margin-bottom: var(--space-6);
  padding: var(--space-4);
  background: var(--grey-900);
  border-radius: 12px;
  border: 1px solid var(--grey-800);
}

.trending-label {
  display: block;
  font-size: var(--text-xs);
  font-weight: var(--weight-bold);
  color: var(--primary-500);
  letter-spacing: 0.08em;
  margin-bottom: var(--space-3);
}

.trending-list {
  display: flex;
  gap: var(--space-2);
  overflow-x: auto;
  padding-bottom: var(--space-1);
}

.trending-chip {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  background: var(--grey-800);
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: var(--text-sm);
  color: var(--grey-300);
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s;
}

.trending-chip:hover {
  background: var(--grey-700);
  border-color: var(--grey-600);
}

.trending-name {
  font-weight: var(--weight-normal);
}

.trending-count {
  font-weight: var(--weight-bold);
  color: var(--primary-400);
  font-variant-numeric: tabular-nums;
}

/* ─── Feed ─────────────────────────────────────────────── */
.feed {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

/* ─── Beer Card ────────────────────────────────────────── */
.beer-card {
  display: flex;
  align-items: flex-start;
  gap: var(--space-4);
  padding: var(--space-4);
  background: var(--grey-900);
  border-radius: 12px;
  border: 1px solid var(--grey-800);
  transition: all 0.2s;
  position: relative;
}

.beer-card:hover {
  background: var(--grey-850, #1f1f2a);
  border-color: var(--grey-700);
}

.beer-card.is-liked {
  border-color: var(--primary-800);
  box-shadow: var(--shadow-sm);
}

.beer-card.is-animating {
  animation: cardPop 0.4s ease-out;
}

@keyframes cardPop {
  0% { transform: scale(1); }
  30% { transform: scale(1.015); }
  100% { transform: scale(1); }
}

/* Rank */
.beer-rank {
  position: absolute;
  top: var(--space-3);
  right: var(--space-3);
  font-size: var(--text-xs);
  font-weight: var(--weight-bold);
  color: var(--grey-600);
  min-width: 24px;
  text-align: center;
}

.beer-rank.is-top {
  color: var(--gold-400);
}

/* Icon */
.beer-icon {
  width: 48px;
  height: 48px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.4rem;
  flex-shrink: 0;
  box-shadow: var(--shadow-sm);
}

/* Body */
.beer-body {
  flex: 1;
  min-width: 0;
}

/* Name — primary text, bold */
.beer-name {
  font-size: var(--text-lg);
  font-weight: var(--weight-bold);
  line-height: var(--leading-snug);
  color: var(--grey-50);
  margin-bottom: var(--space-1);
}

/* Meta — de-emphasized with grey */
.beer-meta {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  font-size: var(--text-sm);
  color: var(--grey-500);
  margin-bottom: var(--space-3);
}

.beer-style {
  padding: 2px 8px;
  background: var(--grey-800);
  border-radius: 4px;
  font-size: var(--text-xs);
}

/* Timeline */
.beer-timeline {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.sparkline {
  flex: 1;
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 24px;
}

.spark-bar {
  flex: 1;
  background: var(--primary-500);
  border-radius: 2px 2px 0 0;
  min-height: 3px;
  transition: all 0.3s;
}

.timeline-label {
  font-size: var(--text-xs);
  color: var(--grey-500);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

/* ─── Like Action — Primary CTA ────────────────────────── */
.beer-action {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-1);
  flex-shrink: 0;
}

.like-btn {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 2px solid var(--grey-700);
  background: transparent;
  color: var(--grey-500);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.like-btn:hover {
  border-color: var(--primary-500);
  color: var(--primary-400);
  transform: scale(1.1);
}

.like-btn.is-active {
  background: var(--primary-500);
  border-color: var(--primary-500);
  color: white;
  animation: likePop 0.35s ease-out;
}

@keyframes likePop {
  0% { transform: scale(1); }
  40% { transform: scale(1.3); }
  100% { transform: scale(1); }
}

.heart-icon {
  width: 20px;
  height: 20px;
}

.like-count {
  font-size: var(--text-xs);
  font-weight: var(--weight-bold);
  color: var(--grey-500);
  font-variant-numeric: tabular-nums;
  transition: color 0.3s;
}

.like-count.is-liked {
  color: var(--primary-400);
}

.like-count.is-pulse {
  animation: countBump 0.4s ease-out;
}

@keyframes countBump {
  0% { transform: scale(1); }
  40% { transform: scale(1.3); color: var(--gold-400); }
  100% { transform: scale(1); }
}

/* ─── Load More ────────────────────────────────────────── */
.load-more {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  padding: var(--space-8);
  color: var(--grey-500);
  font-size: var(--text-sm);
}

.load-complete {
  color: var(--grey-600);
}

.spinner {
  width: 18px;
  height: 18px;
  border: 2px solid var(--grey-700);
  border-top-color: var(--primary-500);
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* ─── Activity Feed ────────────────────────────────────── */
.activity {
  position: fixed;
  top: 0;
  right: 0;
  width: 280px;
  height: 100vh;
  background: var(--grey-900);
  border-left: 1px solid var(--grey-800);
  padding: var(--space-16) var(--space-4) var(--space-4);
  overflow-y: auto;
  transform: translateX(100%);
  transition: transform 0.25s ease-out;
  z-index: 200;
}

.activity.is-open {
  transform: translateX(0);
}

.activity-title {
  font-size: var(--text-xs);
  font-weight: var(--weight-bold);
  color: var(--grey-500);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  margin-bottom: var(--space-4);
}

.activity-list {
  display: flex;
  flex-direction: column;
}

.activity-item {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) 0;
  border-bottom: 1px solid var(--grey-800);
  animation: slideIn 0.3s ease-out;
}

@keyframes slideIn {
  from { opacity: 0; transform: translateX(12px); }
  to { opacity: 1; transform: translateX(0); }
}

.activity-emoji {
  font-size: 1.1rem;
  flex-shrink: 0;
}

.activity-content {
  min-width: 0;
}

.activity-beer {
  font-size: var(--text-sm);
  font-weight: var(--weight-normal);
  color: var(--grey-200);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.activity-meta {
  font-size: var(--text-xs);
  color: var(--grey-500);
  margin-top: 2px;
}

/* Empty State */
.activity-empty {
  text-align: center;
  padding: var(--space-8) 0;
}

.empty-heading {
  font-size: var(--text-sm);
  font-weight: var(--weight-bold);
  color: var(--grey-400);
  margin-bottom: var(--space-1);
}

.empty-hint {
  font-size: var(--text-xs);
  color: var(--grey-600);
}

/* ─── FAB ──────────────────────────────────────────────── */
.fab {
  position: fixed;
  bottom: var(--space-6);
  right: var(--space-6);
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--purple-500);
  border: none;
  color: white;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: var(--shadow-lg);
  transition: all 0.2s;
  z-index: 150;
}

.fab:hover {
  transform: scale(1.1);
}

.fab-icon {
  width: 22px;
  height: 22px;
}

.fab-badge {
  position: absolute;
  top: -4px;
  right: -4px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--primary-500);
  font-size: var(--text-xs);
  font-weight: var(--weight-bold);
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ─── Responsive ──────────────────────────────────────── */
@media (min-width: 1100px) {
  .activity {
    transform: translateX(0);
  }
  .fab { display: none !important; }
  .main { padding-right: 300px; }
}

@media (max-width: 640px) {
  .title { font-size: var(--text-2xl); }
  .beer-card { padding: var(--space-3); }
  .beer-icon { width: 40px; height: 40px; font-size: 1.2rem; }
  .like-btn { width: 38px; height: 38px; }
  .ticker { gap: var(--space-3); }
  .ticker-value { font-size: var(--text-base); }
}
</style>
