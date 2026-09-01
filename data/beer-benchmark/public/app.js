// ═══════════════════════════════════════════════════════
// Prague Beer Benchmark v2 — Fan-First Real-time Client
// Binary likes • Infinite feed • Live timeline
// ═══════════════════════════════════════════════════════

const state = {
  token: null,
  ws: null,
  beers: [],
  userLikes: new Set(),
  stats: { totalLikes: 0, totalFans: 0, totalBeers: 0 },
  offset: 0,
  loading: false,
  allLoaded: false,
  activityCount: 0,
  activityUnread: 0
};

// ─── Init ───────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  state.token = localStorage.getItem('fan_token');
  connectWebSocket();
  loadInitialBeeds();
});

// ─── WebSocket ──────────────────────────────────────────

function connectWebSocket() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${protocol}//${location.host}/ws`);

  ws.onopen = () => {
    console.log('[ws] connected');
  };

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    handleWSMessage(msg);
  };

  ws.onclose = () => {
    console.log('[ws] disconnected, retrying...');
    setTimeout(connectWebSocket, 2000);
  };

  ws.onerror = (err) => {
    console.error('[ws] error', err);
  };

  state.ws = ws;
}

function handleWSMessage(msg) {
  switch (msg.type) {
    case 'init':
      state.token = msg.token;
      localStorage.setItem('fan_token', msg.token);
      break;

    case 'like':
      updateBeerLikes(msg.beerId, msg.likeCount, msg.liked);
      updateStats(msg.stats);
      break;

    case 'new_beer':
      prependBeer(msg.beer);
      break;
  }
}

// ─── Data Loading ───────────────────────────────────────

async function loadInitialBeeds() {
  try {
    const res = await fetch('/api/beers?limit=30&offset=0');
    const data = await res.json();
    state.beers = data.beers;
    state.offset = data.beers.length;
    state.stats = data.stats;
    updateStats(data.stats);
    renderAllBeers();
    loadUserLikes();
    loadActivityFeed();
    setupInfiniteScroll();
  } catch (err) {
    console.error('Failed to load beers:', err);
  }
}

async function loadMoreBeers() {
  if (state.loading || state.allLoaded) return;
  state.loading = true;

  try {
    const res = await fetch(`/api/beers?limit=20&offset=${state.offset}`);
    const data = await res.json();

    if (data.beers.length === 0) {
      state.allLoaded = true;
      document.getElementById('load-more').innerHTML = '<span>🍻 All beers loaded!</span>';
    } else {
      state.beers.push(...data.beers);
      state.offset += data.beers.length;
      appendBeers(data.beers);
    }
  } catch (err) {
    console.error('Failed to load more:', err);
  }

  state.loading = false;
}

async function loadUserLikes() {
  if (!state.token) return;
  try {
    const res = await fetch(`/api/like?token=${state.token}`);
    // Simple GET to check - we'll track locally after that
  } catch (err) {
    // ignore
  }
}

async function loadActivityFeed() {
  try {
    const res = await fetch('/api/feed');
    const likes = await res.json();
    renderActivityFeed(likes);
  } catch (err) {
    console.error('Failed to load feed:', err);
  }
}

// ─── Rendering ──────────────────────────────────────────

function renderAllBeers() {
  const feed = document.getElementById('feed');
  feed.innerHTML = state.beers.map((beer, i) => renderBeerCard(beer, i)).join('');
}

function appendBeers(beers) {
  const feed = document.getElementById('feed');
  const html = beers.map((beer, i) => renderBeerCard(beer, state.beers.length - beers.length + i)).join('');
  feed.insertAdjacentHTML('beforeend', html);
}

function prependBeer(beer) {
  const feed = document.getElementById('feed');
  feed.insertAdjacentHTML('afterbegin', renderBeerCard(beer, 0));
  state.stats.totalBeers++;
  updateStats(state.stats);
}

function renderBeerCard(beer, index) {
  const isLiked = state.userLikes.has(beer.id);
  const rank = index + 1;
  const top3Class = rank <= 3 ? 'top-3' : '';
  const likedClass = isLiked ? 'liked' : '';
  const likeCount = parseInt(beer.like_count) || 0;

  // Generate timeline sparkline SVG
  const sparklineSvg = renderSparkline(beer);

  return `
    <div class="beer-card ${likedClass}" data-beer-id="${beer.id}" data-brewery="${escapeHtml(beer.brewery)}" data-name="${escapeHtml(beer.name)}">
      <span class="beer-rank ${top3Class}">#${rank}</span>
      <div class="beer-icon" style="background: ${beer.color || '#f59e0b'}">${beer.emoji || '🍺'}</div>
      <div class="beer-info">
        <div class="beer-name">${escapeHtml(beer.name)}</div>
        <div class="beer-meta">
          <span>🏭 ${escapeHtml(beer.brewery)}</span>
          ${beer.style ? `<span class="style-pill">${escapeHtml(beer.style)}</span>` : ''}
          ${beer.abv > 0 ? `<span>${beer.abv.toFixed(1)}%</span>` : ''}
        </div>
        <div class="beer-timeline">
          <svg class="timeline-svg" viewBox="0 0 120 28" preserveAspectRatio="none">
            ${sparklineSvg}
          </svg>
          <span class="timeline-label">${formatLikes(likeCount)} likes</span>
        </div>
      </div>
      <div class="like-section">
        <button class="like-btn" onclick="handleLike(${beer.id}, event)" aria-label="Like">
          ${isLiked ? '❤️' : '🤍'}
        </button>
        <span class="like-count" id="count-${beer.id}">${formatLikes(likeCount)}</span>
      </div>
    </div>
  `;
}

function renderSparkline(beer) {
  const count = parseInt(beer.like_count) || 0;
  if (count === 0) {
    return `<line x1="0" y1="24" x2="120" y2="24" stroke="rgba(255,255,255,0.1)" stroke-width="2" />`;
  }

  // Simulated timeline based on like count (would be real from API)
  const points = generateTimelinePoints(count);
  const maxVal = Math.max(...points, 1);

  const pathPoints = points.map((val, i) => {
    const x = (i / (points.length - 1)) * 120;
    const y = 24 - (val / maxVal) * 20;
    return `${x},${y}`;
  }).join(' ');

  const areaPoints = `0,24 ${pathPoints} 120,24`;

  return `
    <polygon points="${areaPoints}" fill="rgba(244, 63, 94, 0.15)" />
    <polyline points="${pathPoints}" fill="none" stroke="#f43f5e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
  `;
}

function generateTimelinePoints(count) {
  // Generate a plausible timeline based on total count
  const numPoints = 12;
  const points = [];
  let accumulated = 0;
  const avg = count / numPoints;

  for (let i = 0; i < numPoints; i++) {
    // Add some variance but trend upward
    const factor = 0.5 + Math.random() * 1.0;
    const val = Math.max(0, Math.round(avg * factor));
    accumulated += val;
    points.push(val);
  }

  // Scale to match actual count
  const scale = accumulated > 0 ? count / accumulated : 1;
  return points.map(p => Math.max(0, Math.round(p * scale)));
}

// ─── Like Handling ──────────────────────────────────────

async function handleLike(beerId, event) {
  // Visual feedback immediately
  const card = document.querySelector(`.beer-card[data-beer-id="${beerId}"]`);
  const isLiked = state.userLikes.has(beerId);

  if (!isLiked) {
    state.userLikes.add(beerId);
    spawnParticles(event.clientX, event.clientY);
  } else {
    state.userLikes.delete(beerId);
  }

  updateCardVisual(beerId);

  // Send to server
  try {
    const res = await fetch('/api/like', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ beerId, token: state.token })
    });
    const data = await res.json();

    if (data.token) {
      state.token = data.token;
      localStorage.setItem('fan_token', data.token);
    }

    // Update with server-confirmed count
    updateBeerLikes(beerId, data.likeCount, data.liked);
  } catch (err) {
    console.error('Vote failed:', err);
    // Revert on failure
    if (isLiked) {
      state.userLikes.add(beerId);
    } else {
      state.userLikes.delete(beerId);
    }
    updateCardVisual(beerId);
  }
}

function updateCardVisual(beerId) {
  const card = document.querySelector(`.beer-card[data-beer-id="${beerId}"]`);
  if (!card) return;

  const isLiked = state.userLikes.has(beerId);
  const btn = card.querySelector('.like-btn');

  card.classList.toggle('liked', isLiked);
  btn.innerHTML = isLiked ? '❤️' : '🤍';
}

function updateBeerLikes(beerId, likeCount, liked) {
  // Update count display
  const countEl = document.getElementById(`count-${beerId}`);
  if (countEl) {
    countEl.textContent = formatLikes(likeCount);
    countEl.classList.add('pulse');
    setTimeout(() => countEl.classList.remove('pulse'), 500);
  }

  // Update card
  const card = document.querySelector(`.beer-card[data-beer-id="${beerId}"]`);
  if (card) {
    const timelineLabel = card.querySelector('.timeline-label');
    if (timelineLabel) timelineLabel.textContent = `${formatLikes(likeCount)} likes`;

    if (liked) {
      state.userLikes.add(beerId);
      card.classList.add('liked');
    } else {
      state.userLikes.delete(beerId);
      card.classList.remove('liked');
    }

    const btn = card.querySelector('.like-btn');
    btn.innerHTML = state.userLikes.has(beerId) ? '❤️' : '🤍';
  }

  // Update beer data and re-sort if needed
  const beer = state.beers.find(b => b.id === beerId);
  if (beer) {
    beer.like_count = likeCount;
    beer.last_like_at = new Date().toISOString();
  }

  // Add to activity feed
  addActivityItem(beerId, likeCount, beer);
}

// ─── Activity Feed ──────────────────────────────────────

function renderActivityFeed(likes) {
  const list = document.getElementById('activity-list');
  if (likes.length === 0) {
    list.innerHTML = '<div class="activity-empty">Waiting for fans...</div>';
    return;
  }

  state.activityCount = likes.length;
  list.innerHTML = likes.slice(0, 15).map(like => `
    <div class="activity-item">
      <span class="activity-icon">❤️</span>
      <div class="activity-text">
        <div class="activity-beer">${escapeHtml(like.beer_name)}</div>
        <div class="activity-time">${escapeHtml(like.brewery)} • ${timeAgo(like.liked_at)}</div>
      </div>
    </div>
  `).join('');
}

function addActivityItem(beerId, likeCount, beer) {
  const list = document.getElementById('activity-list');
  if (!list) return;

  // Remove empty state
  const empty = list.querySelector('.activity-empty');
  if (empty) empty.remove();

  const name = beer ? beer.name : `Beer #${beerId}`;
  const brewery = beer ? beer.brewery : '';
  const emoji = beer ? (beer.emoji || '🍺') : '🍺';

  const item = document.createElement('div');
  item.className = 'activity-item';
  item.innerHTML = `
    <span class="activity-icon">${emoji}</span>
    <div class="activity-text">
      <div class="activity-beer">${escapeHtml(name)}</div>
      <div class="activity-time">${escapeHtml(brewery)} • just now • ${formatLikes(likeCount)} likes</div>
    </div>
  `;

  list.insertBefore(item, list.firstChild);

  // Keep only last 20 items
  while (list.children.length > 20) {
    list.removeChild(list.lastChild);
  }

  // Update FAB count
  state.activityUnread++;
  const fabCount = document.getElementById('fab-count');
  if (fabCount) fabCount.textContent = state.activityUnread;
}

// ─── Stats ──────────────────────────────────────────────

function updateStats(stats) {
  state.stats = stats;
  animateValue('ticker-likes', stats.totalLikes || 0);
  animateValue('ticker-fans', stats.totalFans || 0);
  animateValue('ticker-beers', stats.totalBeers || 0);
}

// ─── Infinite Scroll ────────────────────────────────────

function setupInfiniteScroll() {
  const sentinel = document.getElementById('load-more');
  if (!sentinel) return;

  const observer = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting && !state.loading && !state.allLoaded) {
      loadMoreBeers();
    }
  }, { rootMargin: '200px' });

  observer.observe(sentinel);
}

// ─── Helpers ────────────────────────────────────────────

function formatLikes(n) {
  n = parseInt(n) || 0;
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n.toString();
}

function animateValue(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  const current = parseInt(el.textContent.replace(/[^0-9]/g, '')) || 0;
  if (current === target) return;

  const steps = 15;
  const diff = target - current;
  let step = 0;

  const timer = setInterval(() => {
    step++;
    const val = Math.round(current + (diff * step) / steps);
    el.textContent = val.toLocaleString();
    if (step >= steps) {
      el.textContent = target.toLocaleString();
      clearInterval(timer);
    }
  }, 40);
}

function spawnParticles(x, y) {
  const particle = document.createElement('div');
  particle.className = 'like-particle';
  particle.textContent = '❤️';
  particle.style.left = x + 'px';
  particle.style.top = y + 'px';
  particle.style.position = 'fixed';
  document.body.appendChild(particle);
  setTimeout(() => particle.remove(), 1000);
}

function timeAgo(dateStr) {
  const now = new Date();
  const then = new Date(dateStr);
  const seconds = Math.floor((now - then) / 1000);

  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

// ─── UI Toggles ─────────────────────────────────────────

function toggleActivity() {
  const feed = document.getElementById('activity-feed');
  feed.classList.toggle('open');

  if (feed.classList.contains('open')) {
    state.activityUnread = 0;
    document.getElementById('fab-count').textContent = '0';
  }
}

// Expose to global scope for onclick handlers
window.handleLike = handleLike;
window.toggleActivity = toggleActivity;
