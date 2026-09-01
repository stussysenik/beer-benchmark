import { createClient, type Client, type Row } from '@libsql/client';
import path from 'path';

const DB_PATH = process.env.DB_PATH || `file:${path.join(process.cwd(), 'beer-benchmark.db')}`;

let db: Client;

function getDb(): Client {
  if (!db) {
    db = createClient({ url: DB_PATH });
    initSchema();
  }
  return db;
}

async function initSchema(): Promise<void> {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS beers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      brewery TEXT NOT NULL,
      style TEXT DEFAULT '',
      abv REAL DEFAULT 0,
      location TEXT DEFAULT 'Prague',
      color TEXT DEFAULT '#f59e0b',
      emoji TEXT DEFAULT '🍺',
      added_at TEXT DEFAULT (datetime('now'))
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      beer_id INTEGER NOT NULL,
      user_token TEXT NOT NULL,
      liked_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (beer_id) REFERENCES beers(id) ON DELETE CASCADE,
      UNIQUE(beer_id, user_token)
    )
  `);

  await db.execute('CREATE INDEX IF NOT EXISTS idx_likes_beer ON likes(beer_id)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_likes_user ON likes(user_token)');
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

export interface NewBeer {
  name: string;
  brewery: string;
  style?: string;
  abv?: number;
  color?: string;
  emoji?: string;
  location?: string;
}

// ─── Row helpers ───────────────────────────────────────────────────

function toBeer(row: Row): Beer {
  return {
    id: Number(row.id),
    name: String(row.name),
    brewery: String(row.brewery),
    style: String(row.style ?? ''),
    abv: Number(row.abv ?? 0),
    location: String(row.location ?? 'Prague'),
    color: String(row.color ?? '#f59e0b'),
    emoji: String(row.emoji ?? '🍺'),
    added_at: String(row.added_at),
    like_count: Number(row.like_count ?? 0)
  };
}

// ─── Beer Registry ────────────────────────────────────────────────

export async function getAllBeers(): Promise<Beer[]> {
  const result = await getDb().execute(`
    SELECT b.id, b.name, b.brewery, b.style, b.abv, b.location, b.color, b.emoji, b.added_at,
           COUNT(l.id) as like_count
    FROM beers b
    LEFT JOIN likes l ON b.id = l.beer_id
    GROUP BY b.id
    ORDER BY like_count DESC, b.name ASC
  `);
  return result.rows.map(toBeer);
}

export async function getBeersPaginated(limit: number, offset: number): Promise<Beer[]> {
  const result = await getDb().execute({
    sql: `
      SELECT b.id, b.name, b.brewery, b.style, b.abv, b.location, b.color, b.emoji, b.added_at,
             COUNT(l.id) as like_count
      FROM beers b
      LEFT JOIN likes l ON b.id = l.beer_id
      GROUP BY b.id
      ORDER BY like_count DESC, b.name ASC
      LIMIT ? OFFSET ?
    `,
    args: [limit, offset]
  });
  return result.rows.map(toBeer);
}

export async function getBeerById(id: number): Promise<Beer | undefined> {
  const result = await getDb().execute({
    sql: `
      SELECT b.id, b.name, b.brewery, b.style, b.abv, b.location, b.color, b.emoji, b.added_at,
             COUNT(l.id) as like_count
      FROM beers b
      LEFT JOIN likes l ON b.id = l.beer_id
      WHERE b.id = ?
      GROUP BY b.id
    `,
    args: [id]
  });
  if (result.rows.length === 0) return undefined;
  return toBeer(result.rows[0]);
}

export async function addBeer(input: NewBeer): Promise<Beer> {
  await getDb().execute({
    sql: 'INSERT INTO beers (name, brewery, style, abv, color, emoji, location) VALUES (?, ?, ?, ?, ?, ?, ?)',
    args: [
      input.name,
      input.brewery,
      input.style ?? '',
      input.abv ?? 0,
      input.color ?? '#f59e0b',
      input.emoji ?? '🍺',
      input.location ?? 'Prague'
    ]
  });

  const result = await getDb().execute('SELECT last_insert_rowid() as id');
  const id = Number(result.rows[0].id);
  return (await getBeerById(id))!;
}

// ─── Binary Likes ──────────────────────────────────────────────────

export async function toggleLike(beerId: number, userToken: string): Promise<LikeResult> {
  const existing = await getDb().execute({
    sql: 'SELECT id FROM likes WHERE beer_id = ? AND user_token = ?',
    args: [beerId, userToken]
  });

  let liked: boolean;
  if (existing.rows.length > 0) {
    await getDb().execute({
      sql: 'DELETE FROM likes WHERE beer_id = ? AND user_token = ?',
      args: [beerId, userToken]
    });
    liked = false;
  } else {
    await getDb().execute({
      sql: 'INSERT INTO likes (beer_id, user_token, liked_at) VALUES (?, ?, datetime(\'now\'))',
      args: [beerId, userToken]
    });
    liked = true;
  }

  const countResult = await getDb().execute({
    sql: 'SELECT COUNT(*) as cnt FROM likes WHERE beer_id = ?',
    args: [beerId]
  });

  return { liked, beerId, likeCount: Number(countResult.rows[0].cnt) };
}

export async function getUserLikes(userToken: string): Promise<number[]> {
  const result = await getDb().execute({
    sql: 'SELECT beer_id FROM likes WHERE user_token = ?',
    args: [userToken]
  });
  return result.rows.map((row) => Number(row.beer_id));
}

// ─── Timeline ──────────────────────────────────────────────────────

export async function getBeerTimeline(beerId: number): Promise<TimelinePoint[]> {
  const result = await getDb().execute({
    sql: `
      SELECT
        strftime('%Y-%m-%d %H:00', liked_at) as bucket,
        COUNT(*) as likes
      FROM likes
      WHERE beer_id = ?
      GROUP BY bucket
      ORDER BY bucket ASC
    `,
    args: [beerId]
  });
  return result.rows.map((row) => ({
    bucket: String(row.bucket),
    likes: Number(row.likes)
  }));
}

export async function getRecentLikes(limit: number): Promise<RecentLike[]> {
  const result = await getDb().execute({
    sql: `
      SELECT l.beer_id, l.user_token, l.liked_at,
             b.name as beer_name, b.brewery, b.emoji, b.color
      FROM likes l
      JOIN beers b ON l.beer_id = b.id
      ORDER BY l.liked_at DESC
      LIMIT ?
    `,
    args: [limit]
  });
  return result.rows.map((row) => ({
    beer_id: Number(row.beer_id),
    user_token: String(row.user_token),
    liked_at: String(row.liked_at),
    beer_name: String(row.beer_name),
    brewery: String(row.brewery),
    emoji: String(row.emoji),
    color: String(row.color)
  }));
}

// ─── Stats ─────────────────────────────────────────────────────────

export async function getStats(): Promise<Stats> {
  const beerResult = await getDb().execute('SELECT COUNT(*) as c FROM beers');
  const likeResult = await getDb().execute('SELECT COUNT(*) as c FROM likes');
  const fanResult = await getDb().execute('SELECT COUNT(DISTINCT user_token) as c FROM likes');

  return {
    totalBeers: Number(beerResult.rows[0].c),
    totalLikes: Number(likeResult.rows[0].c),
    totalFans: Number(fanResult.rows[0].c)
  };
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

async function seedIfEmpty(): Promise<void> {
  const result = await getDb().execute('SELECT COUNT(*) as c FROM beers');
  if (Number(result.rows[0].c) > 0) return;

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

  for (const b of seedData) {
    await getDb().execute({
      sql: 'INSERT INTO beers (name, brewery, style, abv, color, emoji, location) VALUES (?, ?, ?, ?, ?, ?, \'Prague\')',
      args: [b.name, b.brewery, b.style, b.abv, b.color, b.emoji]
    });
  }

  console.log(`  ✓ Seeded ${seedData.length} Prague beers`);
}

// Initialize on import
getDb();
seedIfEmpty();
