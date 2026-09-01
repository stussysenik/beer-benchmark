import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'beer-benchmark.db');

let db: Database.Database;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
  }
  return db;
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS beers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      brewery TEXT NOT NULL,
      style TEXT DEFAULT '',
      abv REAL DEFAULT 0,
      location TEXT DEFAULT 'Prague',
      color TEXT DEFAULT '#f59e0b',
      emoji TEXT DEFAULT '🍺',
      added_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      beer_id INTEGER NOT NULL,
      user_token TEXT NOT NULL,
      liked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (beer_id) REFERENCES beers(id) ON DELETE CASCADE,
      UNIQUE(beer_id, user_token)
    );

    CREATE INDEX IF NOT EXISTS idx_likes_beer ON likes(beer_id);
    CREATE INDEX IF NOT EXISTS idx_likes_user ON likes(user_token);
    CREATE INDEX IF NOT EXISTS idx_likes_time ON likes(liked_at);
  `);
}

// ─── Types ─────────────────────────────────────────────────────────

export interface Beer {
  id: number;
  name: string;
  brewery: string;
  style: string;
  abv: number;
  location: string;
  color: string;
  emoji: string;
  added_at: string;
  like_count: number;
}

export interface LikeResult {
  liked: boolean;
  beerId: number;
  likeCount: number;
}

export interface Stats {
  totalBeers: number;
  totalLikes: number;
  totalFans: number;
}

export interface TimelinePoint {
  bucket: string;
  likes: number;
}

export interface RecentLike {
  beer_id: number;
  user_token: string;
  liked_at: string;
  beer_name: string;
  brewery: string;
  emoji: string;
  color: string;
}

interface CountRow {
  c: number;
}

interface LikeCountRow {
  cnt: number;
}

interface BeerIdRow {
  beer_id: number;
}

// ─── Beer Registry ────────────────────────────────────────────────

export function getAllBeers(): Beer[] {
  return getDb().prepare(`
    SELECT b.id, b.name, b.brewery, b.style, b.abv, b.location, b.color, b.emoji, b.added_at,
           COUNT(l.id) as like_count
    FROM beers b
    LEFT JOIN likes l ON b.id = l.beer_id
    GROUP BY b.id
    ORDER BY like_count DESC, b.name ASC
  `).all() as Beer[];
}

export function getBeersPaginated(limit: number, offset: number): Beer[] {
  return getDb().prepare(`
    SELECT b.id, b.name, b.brewery, b.style, b.abv, b.location, b.color, b.emoji, b.added_at,
           COUNT(l.id) as like_count
    FROM beers b
    LEFT JOIN likes l ON b.id = l.beer_id
    GROUP BY b.id
    ORDER BY like_count DESC, b.name ASC
    LIMIT ? OFFSET ?
  `).all(limit, offset) as Beer[];
}

export function getBeerById(id: number): Beer | undefined {
  const row = getDb().prepare(`
    SELECT b.id, b.name, b.brewery, b.style, b.abv, b.location, b.color, b.emoji, b.added_at,
           COUNT(l.id) as like_count
    FROM beers b
    LEFT JOIN likes l ON b.id = l.beer_id
    WHERE b.id = ?
    GROUP BY b.id
  `).get(id);
  return row as Beer | undefined;
}

export interface NewBeer {
  name: string;
  brewery: string;
  style?: string;
  abv?: number;
  color?: string;
  emoji?: string;
  location?: string;
}

export function addBeer(input: NewBeer): Beer {
  const result = getDb().prepare(`
    INSERT INTO beers (name, brewery, style, abv, color, emoji, location)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    input.name,
    input.brewery,
    input.style ?? '',
    input.abv ?? 0,
    input.color ?? '#f59e0b',
    input.emoji ?? '🍺',
    input.location ?? 'Prague'
  );
  return getBeerById(Number(result.lastInsertRowid))!;
}

// ─── Binary Likes ──────────────────────────────────────────────────

export function toggleLike(beerId: number, userToken: string): LikeResult {
  const existing = getDb().prepare(
    'SELECT id FROM likes WHERE beer_id = ? AND user_token = ?'
  ).get(beerId, userToken) as { id: number } | undefined;

  let liked: boolean;
  if (existing) {
    getDb().prepare('DELETE FROM likes WHERE beer_id = ? AND user_token = ?').run(beerId, userToken);
    liked = false;
  } else {
    getDb().prepare(
      'INSERT INTO likes (beer_id, user_token, liked_at) VALUES (?, ?, CURRENT_TIMESTAMP)'
    ).run(beerId, userToken);
    liked = true;
  }

  const countRow = getDb().prepare(
    'SELECT COUNT(*) as cnt FROM likes WHERE beer_id = ?'
  ).get(beerId) as LikeCountRow;

  return { liked, beerId, likeCount: countRow.cnt };
}

export function getUserLikes(userToken: string): number[] {
  const rows = getDb().prepare(
    'SELECT beer_id FROM likes WHERE user_token = ?'
  ).all(userToken) as BeerIdRow[];
  return rows.map((row) => row.beer_id);
}

// ─── Timeline ──────────────────────────────────────────────────────

export function getBeerTimeline(beerId: number): TimelinePoint[] {
  return getDb().prepare(`
    SELECT
      strftime('%Y-%m-%d %H:00', liked_at) as bucket,
      COUNT(*) as likes
    FROM likes
    WHERE beer_id = ?
    GROUP BY bucket
    ORDER BY bucket ASC
  `).all(beerId) as TimelinePoint[];
}

export function getRecentLikes(limit: number): RecentLike[] {
  return getDb().prepare(`
    SELECT l.beer_id, l.user_token, l.liked_at,
           b.name as beer_name, b.brewery, b.emoji, b.color
    FROM likes l
    JOIN beers b ON l.beer_id = b.id
    ORDER BY l.liked_at DESC
    LIMIT ?
  `).all(limit) as RecentLike[];
}

// ─── Stats ─────────────────────────────────────────────────────────

export function getStats(): Stats {
  const beerCount = (getDb().prepare('SELECT COUNT(*) as c FROM beers').get() as CountRow).c;
  const likeCount = (getDb().prepare('SELECT COUNT(*) as c FROM likes').get() as CountRow).c;
  const fanCount = (getDb().prepare('SELECT COUNT(DISTINCT user_token) as c FROM likes').get() as CountRow).c;
  return { totalBeers: beerCount, totalLikes: likeCount, totalFans: fanCount };
}

// ─── Seed ─────────────────────────────────────────────────────────

interface SeedBeer {
  name: string;
  brewery: string;
  style: string;
  abv: number;
  color: string;
  emoji: string;
}

function seedIfEmpty() {
  const row = getDb().prepare('SELECT COUNT(*) as c FROM beers').get() as CountRow;
  if (row.c > 0) return;

  const seedData: SeedBeer[] = [
    { name: 'Světlý Ležák 12°', brewery: 'Pivovary Staré Prahy', style: 'Czech Pale Lager', abv: 5.0, color: '#f59e0b', emoji: '🍺' },
    { name: 'Tmavý Ležák 11°', brewery: 'Pivovary Staré Prahy', style: 'Dark Lager', abv: 4.3, color: '#7c2d12', emoji: '🟤' },
    { name: 'Polotmavý 13°', brewery: 'Pivovary Staré Prahy', style: 'Amber Lager', abv: 5.2, color: '#c2410c', emoji: '🟠' },
    { name: 'Flek 13° Tmavé', brewery: 'U Fleků', style: 'Dark Lager', abv: 5.3, color: '#451a03', emoji: '⚫' },
    { name: 'Flek 13° Světlé', brewery: 'U Fleků', style: 'Pale Lager', abv: 5.0, color: '#fbbf24', emoji: '🟡' },
    { name: 'Světlý Ležák', brewery: 'Lokál Dlouhá', style: 'Czech Pale Lager', abv: 4.8, color: '#fcd34d', emoji: '🌾' },
    { name: 'Polotmavý Ležák', brewery: 'Lokál Dlouhá', style: 'Amber Lager', abv: 5.0, color: '#ea580c', emoji: '🟠' },
    { name: 'Světlý Ležák', brewery: 'Pivovarský Dům', style: 'Czech Pale Lager', abv: 4.8, color: '#fde047', emoji: '🍺' },
    { name: 'Tmavý Ležák', brewery: 'Pivovarský Dům', style: 'Dark Lager', abv: 4.6, color: '#92400e', emoji: '🟤' },
    { name: 'Pšeničné', brewery: 'Pivovarský Dům', style: 'Wheat Beer', abv: 4.3, color: '#fef3c7', emoji: '🌾' },
    { name: 'Yetti IPA', brewery: 'Pivovarský Dům', style: 'IPA', abv: 5.2, color: '#f97316', emoji: '🌿' },
    { name: 'Světlý 10°', brewery: 'Kozel', style: 'Czech Pale Lager', abv: 4.0, color: '#fde68a', emoji: '🍺' },
    { name: 'Tmavý 11°', brewery: 'Kozel', style: 'Dark Lager', abv: 4.5, color: '#78350f', emoji: '🟤' },
    { name: 'Světlý Ležák', brewery: 'Staropramen', style: 'Czech Pale Lager', abv: 5.0, color: '#fbbf24', emoji: '🍺' },
    { name: 'Medium Polotmavý', brewery: 'Staropramen', style: 'Amber Lager', abv: 5.0, color: '#c2410c', emoji: '🟠' },
    { name: 'Dark', brewery: 'Staropramen', style: 'Dark Lager', abv: 4.4, color: '#451a03', emoji: '⚫' },
    { name: 'Světlý Ležák 12°', brewery: 'Bernard', style: 'Czech Pale Lager', abv: 5.0, color: '#fcd34d', emoji: '🍺' },
    { name: 'Tmavý Ležák 11°', brewery: 'Bernard', style: 'Dark Lager', abv: 4.5, color: '#7c2d12', emoji: '🟤' },
    { name: 'Světlý Ležák 12°', brewery: 'Budweiser Budvar', style: 'Czech Pale Lager', abv: 5.0, color: '#fde047', emoji: '🍺' },
    { name: 'Dark 11°', brewery: 'Budweiser Budvar', style: 'Dark Lager', abv: 4.5, color: '#451a03', emoji: '⚫' },
    { name: 'APA', brewery: 'Prague Beer Factory', style: 'American Pale Ale', abv: 5.2, color: '#f97316', emoji: '🌿' },
    { name: 'Session IPA', brewery: 'Prague Beer Factory', style: 'Session IPA', abv: 3.8, color: '#fb923c', emoji: '🍃' },
    { name: 'Baltic Porter', brewery: 'Prague Beer Factory', style: 'Porter', abv: 7.5, color: '#1c1917', emoji: '⚫' },
    { name: 'SV-12 Pale Lager', brewery: 'Clock Brewery', style: 'Czech Pale Lager', abv: 5.0, color: '#fcd34d', emoji: '🍺' },
    { name: 'English Bitter', brewery: 'Clock Brewery', style: 'English Bitter', abv: 4.5, color: '#b45309', emoji: '🌿' },
    { name: 'Zeleny Lezak', brewery: 'Kocour Brewery', style: 'Czech Pale Lager', abv: 5.0, color: '#fbbf24', emoji: '🍺' },
    { name: 'V7 IPA', brewery: 'Kocour Brewery', style: 'IPA', abv: 7.0, color: '#ea580c', emoji: '🌿' },
    { name: 'Lezak 12', brewery: 'Kubelik', style: 'Czech Pale Lager', abv: 5.0, color: '#fde047', emoji: '🍺' },
    { name: 'Psenice', brewery: 'Kubelik', style: 'Wheat Beer', abv: 4.4, color: '#fef3c7', emoji: '🌾' },
    { name: 'Cryo Nealko', brewery: 'Budweiser Budvar', style: 'Non-alcoholic', abv: 0.5, color: '#e7e5e4', emoji: '💧' },
  ];

  const insert = getDb().prepare(
    'INSERT INTO beers (name, brewery, style, abv, color, emoji, location) VALUES (?, ?, ?, ?, ?, ?, \'Prague\')'
  );

  const insertAll = getDb().transaction((beers: SeedBeer[]) => {
    for (const b of beers) {
      insert.run(b.name, b.brewery, b.style, b.abv, b.color, b.emoji);
    }
  });

  insertAll(seedData);
  console.log(`  ✓ Seeded ${seedData.length} Prague beers`);
}

// Initialize on import
getDb();
seedIfEmpty();
