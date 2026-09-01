import { createClient, type Client, type Row } from '@libsql/client';
import path from 'path';

const DB_PATH = process.env.DB_PATH || `file:${path.join(process.cwd(), 'beer-benchmark.db')}`;

let db: Client;
let dbReady: Promise<void> | null = null;

function getDb(): Client {
  if (!db) {
    db = createClient({ url: DB_PATH });
    dbReady = initSchema().then(() => seedIfEmpty());
  }
  return db;
}

async function ensureReady(): Promise<void> {
  if (dbReady) await dbReady;
}

// ─── Schema ────────────────────────────────────────────────────────

async function initSchema(): Promise<void> {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS bars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL,
      address TEXT NOT NULL,
      neighborhood TEXT NOT NULL,
      lat REAL,
      lng REAL,
      url TEXT,
      opened INTEGER,
      description TEXT
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS beers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      brewery TEXT NOT NULL,
      style TEXT NOT NULL,
      abv REAL NOT NULL,
      ibu INTEGER,
      color TEXT DEFAULT '#f59e0b',
      emoji TEXT DEFAULT '🍺',
      bar_id INTEGER,
      price_czk INTEGER,
      is_seasonal INTEGER DEFAULT 0,
      is_tap INTEGER DEFAULT 1,
      description TEXT,
      FOREIGN KEY (bar_id) REFERENCES bars(id) ON DELETE SET NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS seasons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      emoji TEXT DEFAULT '🌸',
      sort_order INTEGER NOT NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      beer_id INTEGER NOT NULL,
      bar_id INTEGER,
      user_token TEXT NOT NULL,
      season_id INTEGER,
      liked_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (beer_id) REFERENCES beers(id) ON DELETE CASCADE,
      FOREIGN KEY (bar_id) REFERENCES bars(id) ON DELETE SET NULL,
      FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE SET NULL,
      UNIQUE(beer_id, user_token, season_id)
    )
  `);

  await db.execute('CREATE INDEX IF NOT EXISTS idx_likes_beer ON likes(beer_id)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_likes_bar ON likes(bar_id)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_likes_season ON likes(season_id)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_likes_user ON likes(user_token)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_beers_bar ON beers(bar_id)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_beers_style ON beers(style)');
}

// ─── Types ─────────────────────────────────────────────────────────

export interface Bar {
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
  beer_count?: number;
  total_likes?: number;
}

export interface Beer {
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
  like_count?: number;
  bar_name?: string;
}

export interface Season {
  id: number;
  name: string;
  slug: string;
  emoji: string;
  sort_order: number;
}

export interface SeasonBreakdown {
  season: string;
  emoji: string;
  likes: number;
}

export interface RankingEntry {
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

export interface LikeResult {
  liked: boolean;
  beerId: number;
  likeCount: number;
}

export interface Stats {
  totalBars: number;
  totalBeers: number;
  totalLikes: number;
  totalFans: number;
}

interface CountRow { c: number }
interface LikeCountRow { cnt: number }
interface BeerIdRow { beer_id: number }
interface IdRow { id: number }

// ─── Row helpers ───────────────────────────────────────────────────

function toBar(row: Row): Bar {
  return {
    id: Number(row.id),
    name: String(row.name),
    type: String(row.type),
    address: String(row.address),
    neighborhood: String(row.neighborhood),
    lat: row.lat != null ? Number(row.lat) : null,
    lng: row.lng != null ? Number(row.lng) : null,
    url: row.url != null ? String(row.url) : null,
    opened: row.opened != null ? Number(row.opened) : null,
    description: row.description != null ? String(row.description) : null,
    beer_count: row.beer_count != null ? Number(row.beer_count) : undefined,
    total_likes: row.total_likes != null ? Number(row.total_likes) : undefined
  };
}

function toBeer(row: Row): Beer {
  return {
    id: Number(row.id),
    name: String(row.name),
    brewery: String(row.brewery),
    style: String(row.style),
    abv: Number(row.abv),
    ibu: row.ibu != null ? Number(row.ibu) : null,
    color: String(row.color ?? '#f59e0b'),
    emoji: String(row.emoji ?? '🍺'),
    bar_id: row.bar_id != null ? Number(row.bar_id) : null,
    price_czk: row.price_czk != null ? Number(row.price_czk) : null,
    is_seasonal: Number(row.is_seasonal ?? 0),
    is_tap: Number(row.is_tap ?? 1),
    description: row.description != null ? String(row.description) : null,
    like_count: row.like_count != null ? Number(row.like_count) : undefined,
    bar_name: row.bar_name != null ? String(row.bar_name) : undefined
  };
}

function toSeason(row: Row): Season {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    emoji: String(row.emoji ?? '🌸'),
    sort_order: Number(row.sort_order)
  };
}

// ─── Bars ──────────────────────────────────────────────────────────

export async function getAllBars(): Promise<Bar[]> {
  await ensureReady();
  const result = await getDb().execute(`
    SELECT b.*,
           COUNT(DISTINCT be.id) as beer_count,
           COUNT(l.id) as total_likes
    FROM bars b
    LEFT JOIN beers be ON be.bar_id = b.id
    LEFT JOIN likes l ON l.beer_id = be.id
    GROUP BY b.id
    ORDER BY total_likes DESC, b.name ASC
  `);
  return result.rows.map(toBar);
}

export async function getBarById(id: number): Promise<Bar | undefined> {
  await ensureReady();
  const result = await getDb().execute({
    sql: 'SELECT * FROM bars WHERE id = ?',
    args: [id]
  });
  if (result.rows.length === 0) return undefined;
  return toBar(result.rows[0]);
}

// ─── Beers ─────────────────────────────────────────────────────────

export async function getAllBeers(): Promise<Beer[]> {
  await ensureReady();
  const result = await getDb().execute(`
    SELECT be.*, b.name as bar_name,
           COUNT(l.id) as like_count
    FROM beers be
    LEFT JOIN bars b ON be.bar_id = b.id
    LEFT JOIN likes l ON l.beer_id = be.id
    GROUP BY be.id
    ORDER BY like_count DESC, be.name ASC
  `);
  return result.rows.map(toBeer);
}

export async function getBeersByBar(barId: number): Promise<Beer[]> {
  await ensureReady();
  const result = await getDb().execute({
    sql: `
      SELECT be.*, b.name as bar_name,
             COUNT(l.id) as like_count
      FROM beers be
      LEFT JOIN bars b ON be.bar_id = b.id
      WHERE be.bar_id = ?
      GROUP BY be.id
      ORDER BY like_count DESC, be.name ASC
    `,
    args: [barId]
  });
  return result.rows.map(toBeer);
}

export async function getBeerById(id: number): Promise<Beer | undefined> {
  await ensureReady();
  const result = await getDb().execute({
    sql: `
      SELECT be.*, b.name as bar_name,
             COUNT(l.id) as like_count
      FROM beers be
      LEFT JOIN bars b ON be.bar_id = b.id
      WHERE be.id = ?
      GROUP BY be.id
    `,
    args: [id]
  });
  if (result.rows.length === 0) return undefined;
  return toBeer(result.rows[0]);
}

// ─── Top 10 Ranking (the substrate) ───────────────────────────────

export async function getTop10(seasonSlug?: string): Promise<RankingEntry[]> {
  await ensureReady();

  const baseQuery = `
    SELECT be.id as beer_id, be.name as beer_name, be.brewery, be.style, be.abv,
           be.color, be.emoji, be.bar_id, b.name as bar_name,
           COUNT(l.id) as like_count
    FROM beers be
    LEFT JOIN bars b ON be.bar_id = b.id
    LEFT JOIN likes l ON l.beer_id = be.id
  `;

  const whereClause = seasonSlug
    ? 'LEFT JOIN seasons s ON l.season_id = s.id WHERE s.slug = ?'
    : '';

  const query = `${baseQuery} ${whereClause} GROUP BY be.id ORDER BY like_count DESC LIMIT 10`;
  const args = seasonSlug ? [seasonSlug] : [];

  const result = await getDb().execute({ sql: query, args });
  const entries: RankingEntry[] = [];

  for (const row of result.rows) {
    const beerId = Number(row.beer_id);
    const seasonBreakdown = await getSeasonBreakdown(beerId);
    entries.push({
      rank: entries.length + 1,
      beer_id: beerId,
      beer_name: String(row.beer_name),
      brewery: String(row.brewery),
      style: String(row.style),
      abv: Number(row.abv),
      color: String(row.color ?? '#f59e0b'),
      emoji: String(row.emoji ?? '🍺'),
      bar_id: row.bar_id != null ? Number(row.bar_id) : null,
      bar_name: row.bar_name != null ? String(row.bar_name) : null,
      like_count: Number(row.like_count),
      season_breakdown: seasonBreakdown
    });
  }

  return entries;
}

async function getSeasonBreakdown(beerId: number): Promise<SeasonBreakdown[]> {
  const result = await getDb().execute({
    sql: `
      SELECT s.name as season, s.emoji, COUNT(l.id) as likes
      FROM seasons s
      LEFT JOIN likes l ON l.season_id = s.id AND l.beer_id = ?
      GROUP BY s.id
      ORDER BY s.sort_order ASC
    `,
    args: [beerId]
  });
  return result.rows.map((row) => ({
    season: String(row.season),
    emoji: String(row.emoji ?? '🌸'),
    likes: Number(row.likes ?? 0)
  }));
}

// ─── Seasons ───────────────────────────────────────────────────────

export async function getAllSeasons(): Promise<Season[]> {
  await ensureReady();
  const result = await getDb().execute('SELECT * FROM seasons ORDER BY sort_order ASC');
  return result.rows.map(toSeason);
}

export async function getSeasonBySlug(slug: string): Promise<Season | undefined> {
  await ensureReady();
  const result = await getDb().execute({
    sql: 'SELECT * FROM seasons WHERE slug = ?',
    args: [slug]
  });
  if (result.rows.length === 0) return undefined;
  return toSeason(result.rows[0]);
}

export function getCurrentSeasonSlug(): string {
  const month = new Date().getMonth();
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  if (month >= 8 && month <= 10) return 'autumn';
  return 'winter';
}

// ─── Binary Likes with Season ──────────────────────────────────────

export async function toggleLike(beerId: number, userToken: string, seasonId?: number): Promise<LikeResult> {
  await ensureReady();

  const seasonFilter = seasonId ? `AND season_id = ${seasonId}` : 'AND season_id IS NULL';

  const existing = await getDb().execute({
    sql: `SELECT id FROM likes WHERE beer_id = ? AND user_token = ? ${seasonFilter}`,
    args: [beerId, userToken]
  });

  let liked: boolean;
  if (existing.rows.length > 0) {
    await getDb().execute(`DELETE FROM likes WHERE id = ${Number(existing.rows[0].id)}`);
    liked = false;
  } else {
    if (seasonId) {
      await getDb().execute({
        sql: 'INSERT INTO likes (beer_id, user_token, season_id, liked_at) VALUES (?, ?, ?, datetime(\'now\'))',
        args: [beerId, userToken, seasonId]
      });
    } else {
      await getDb().execute({
        sql: 'INSERT INTO likes (beer_id, user_token, liked_at) VALUES (?, ?, datetime(\'now\'))',
        args: [beerId, userToken]
      });
    }
    liked = true;
  }

  const countResult = await getDb().execute({
    sql: 'SELECT COUNT(*) as cnt FROM likes WHERE beer_id = ?',
    args: [beerId]
  });

  return { liked, beerId, likeCount: Number(countResult.rows[0].cnt) };
}

// ─── Stats ─────────────────────────────────────────────────────────

export async function getStats(): Promise<Stats> {
  await ensureReady();
  const [barResult, beerResult, likeResult, fanResult] = await Promise.all([
    getDb().execute('SELECT COUNT(*) as c FROM bars'),
    getDb().execute('SELECT COUNT(*) as c FROM beers'),
    getDb().execute('SELECT COUNT(*) as c FROM likes'),
    getDb().execute('SELECT COUNT(DISTINCT user_token) as c FROM likes')
  ]);

  return {
    totalBars: Number(barResult.rows[0].c),
    totalBeers: Number(beerResult.rows[0].c),
    totalLikes: Number(likeResult.rows[0].c),
    totalFans: Number(fanResult.rows[0].c)
  };
}

// ─── Seed Data ─────────────────────────────────────────────────────

interface SeedBeer {
  name: string;
  brewery: string;
  style: string;
  abv: number;
  ibu?: number;
  color: string;
  emoji: string;
  bar: string;
  price?: number;
  seasonal?: boolean;
  desc?: string;
}

interface SeedBar {
  name: string;
  type: string;
  address: string;
  neighborhood: string;
  lat: number;
  lng: number;
  url?: string;
  opened?: number;
  description: string;
}

async function seedIfEmpty(): Promise<void> {
  const barResult = await getDb().execute('SELECT COUNT(*) as c FROM bars');
  if (Number(barResult.rows[0].c) > 0) return;

  // Seasons
  await getDb().execute("INSERT INTO seasons (name, slug, emoji, sort_order) VALUES ('Spring', 'spring', '🌸', 1)");
  await getDb().execute("INSERT INTO seasons (name, slug, emoji, sort_order) VALUES ('Summer', 'summer', '☀️', 2)");
  await getDb().execute("INSERT INTO seasons (name, slug, emoji, sort_order) VALUES ('Autumn', 'autumn', '🍂', 3)");
  await getDb().execute("INSERT INTO seasons (name, slug, emoji, sort_order) VALUES ('Winter', 'winter', '❄️', 4)");

  // Real Prague bars
  const bars: SeedBar[] = [
    { name: 'U Fleků', type: 'Historic Brewery', address: 'Křemencova 11, 110 00 Nové Město', neighborhood: 'Nové Město', lat: 50.0829, lng: 14.4176, url: 'https://www.ufleku.cz', opened: 1499, description: 'Prague\'s oldest brewery-restaurant. Dark wood, brass, and 500 years of beer.' },
    { name: 'Lokál Dlouháá', type: 'Beer Hall', address: 'Dlouhá 33, 110 00 Staré Město', neighborhood: 'Staré Město', lat: 50.0897, lng: 14.4247, url: 'https://lokal-hamburk.ambi.cz', opened: 2004, description: 'Fresh tank Pilsner served by bow-tied waiters. The gold standard of Czech pub culture.' },
    { name: 'Pivovarský dům', type: 'Brewpub', address: 'Ječná/Lípová 15, 120 00 Nové Město', neighborhood: 'Nové Město', lat: 50.0835, lng: 14.4142, url: 'https://www.pivovarsky-dum.cz', opened: 1998, description: 'Prague\'s most adventurous brewpub. 8+ house beers on tap, from wheat to sour to IPA.' },
    { name: 'Café Špejbl & Hurvínek', type: 'Traditional Pub', address: 'Vladislavova 13, 110 00 Nové Město', neighborhood: 'Nové Město', lat: 50.0812, lng: 14.4198, opened: 1935, description: 'Family-run pub with unpasteurized Bernard on tap since the 1930s.' },
    { name: 'Zlý časy', type: 'Craft Beer Bar', address: 'Českobrodská 1098/50, 190 00 Vysočany', neighborhood: 'Vysočany', lat: 50.1089, lng: 14.4723, url: 'https://www.zlycasy.cz', opened: 2014, description: '27 taps of Czech and international craft beer. The pioneer of Prague\'s craft scene.' },
    { name: 'Beer Geek', type: 'Craft Beer Bar', address: 'Vinohradská 62, 120 00 Vinohrady', neighborhood: 'Vinohrady', lat: 50.0778, lng: 14.4389, url: 'https://www.beergeek.cz', opened: 2015, description: '8 taps, 300+ bottles. Czech microbreweries and Belgian classics in a minimalist setting.' },
    { name: 'Dva kohouti', type: 'Brewpub', address: 'Újezd 19, 118 00 Malá Strana', neighborhood: 'Malá Strana', lat: 50.0816, lng: 14.4036, url: 'https://www.dvakohouti.cz', opened: 2015, description: 'Small batch brewing in Malá Strana. Their NEIPA and sour ales draw crowds from across the city.' },
    { name: 'U Medvídků', type: 'Historic Brewery', address: 'Na Perštýně 7, 110 00 Staré Město', neighborhood: 'Staré Město', lat: 50.0844, lng: 14.4198, url: 'https://www.umedvidku.cz', opened: 1466, description: 'Medvedík — the Little Bear. Beer since 1466. Home of the legendary X-BEER.35° (15.5% ABV).' },
    { name: 'Pivovarský klášter Břevnov', type: 'Monastery Brewery', address: 'Markétská 1, 169 00 Břevnov', neighborhood: 'Břevnov', lat: 50.0854, lng: 14.3592, url: 'https://www.brevnovskyrab.cz', opened: 993, description: 'Benedictine monks brewing since 993. Tripel, IPA, and dark lager in a working monastery.' },
    { name: 'Bad Flash Brewing Bar', type: 'Brewpub', address: 'Křižovatka Karlín, 186 00 Karlín', neighborhood: 'Karlín', lat: 50.0917, lng: 14.4489, url: 'https://www.badflash.cz', opened: 2016, description: 'Industrial brewpub in Karlín. Lagers, IPAs, and barrel-aged experiments.' }
  ];

  const barIds: Record<string, number> = {};
  for (const bar of bars) {
    await getDb().execute({
      sql: 'INSERT INTO bars (name, type, address, neighborhood, lat, lng, url, opened, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      args: [bar.name, bar.type, bar.address, bar.neighborhood, bar.lat, bar.lng, bar.url ?? null, bar.opened ?? null, bar.description]
    });
    const res = await getDb().execute('SELECT last_insert_rowid() as id');
    barIds[bar.name] = Number(res.rows[0].id);
  }

  // Real menu items from each venue
  const beers: SeedBeer[] = [
    { name: 'Flek 13° Tmavé', brewery: 'U Fleků', style: 'Dark Lager', abv: 5.3, color: '#451a03', emoji: '⚫', bar: 'U Fleků', price: 75, desc: 'The legendary dark lager. Brewed on-site since 1499. Caramel, chocolate, and a dry finish.' },
    { name: 'Flek 13° Světlé', brewery: 'U Fleků', style: 'Pale Lager', abv: 5.0, color: '#fbbf24', emoji: '🟡', bar: 'U Fleků', price: 70, desc: 'The lighter sibling. Crisp, floral, with Saaz hop character.' },
    { name: 'Pilsner Urquell (tank)', brewery: 'Plzeňský Prazdroj', style: 'Czech Pale Lager (Ležák)', abv: 4.4, color: '#f59e0b', emoji: '🍺', bar: 'Lokál Dlouháá', price: 55, desc: 'Fresh from the tank. Not pasteurized. This is how Pilsner was meant to taste.' },
    { name: 'Pilsner Urquell 12°', brewery: 'Plzeňský Prazdroj', style: 'Czech Pale Lager', abv: 5.0, color: '#f59e0b', emoji: '🍺', bar: 'Lokál Dlouháá', price: 65, desc: 'The 12° original. Fuller body, more hop bitterness than the ležák.' },
    { name: 'Kozel Černý', brewery: 'Kozel', style: 'Dark Lager', abv: 3.8, color: '#78350f', emoji: '🟤', bar: 'Lokál Dlouháá', price: 55, desc: 'Light dark lager. Easy drinking with a touch of caramel sweetness.' },
    { name: 'Světlý Ležák', brewery: 'Pivovarský dům', style: 'Czech Pale Lager', abv: 4.8, color: '#fde047', emoji: '🍺', bar: 'Pivovarský dům', price: 55, desc: 'House pale lager. Clean, crisp, with a floral hop nose.' },
    { name: 'Tmavý Ležák', brewery: 'Pivovarský dům', style: 'Dark Lager', abv: 4.6, color: '#92400e', emoji: '🟤', bar: 'Pivovarský dům', price: 55, desc: 'House dark lager. Roasted malt, coffee notes, smooth finish.' },
    { name: 'Pšeničné', brewery: 'Pivovarský dům', style: 'Wheat Beer', abv: 4.3, color: '#fef3c7', emoji: '🌾', bar: 'Pivovarský dům', price: 60, desc: 'Unfiltered wheat. Banana and clove from the weizen yeast.' },
    { name: 'Yetti IPA', brewery: 'Pivovarský dům', style: 'IPA', abv: 5.2, ibu: 45, color: '#f97316', emoji: '🌿', bar: 'Pivovarský dům', price: 70, desc: 'Their flagship IPA. Tropical fruit, pine, and a firm bitter finish.' },
    { name: 'Sour Cherry', brewery: 'Pivovarský dům', style: 'Sour Ale', abv: 4.0, color: '#dc2626', emoji: '🍒', bar: 'Pivovarský dům', price: 65, seasonal: true, desc: 'Kettle sour with Czech cherries. Tart, refreshing, summer seasonal.' },
    { name: 'Bernard Světlý 11°', brewery: 'Bernard', style: 'Czech Pale Lager', abv: 4.5, color: '#fcd34d', emoji: '🍺', bar: 'Café Špejbl & Hurvínek', price: 50, desc: 'Unpasteurized Bernard from the tank. Nutty, bready, with a soft hop profile.' },
    { name: 'Bernard Tmavý 11°', brewery: 'Bernard', style: 'Dark Lager', abv: 4.5, color: '#7c2d12', emoji: '🟤', bar: 'Café Špejbl & Hurvínek', price: 55, desc: 'Bernard dark. Roasted grain, light chocolate, very drinkable.' },
    { name: 'Svijanský Máz', brewery: 'Svijany', style: 'Czech Pale Lager', abv: 4.8, color: '#fde047', emoji: '🍺', bar: 'Zlý časy', price: 55, desc: 'The classic Svijanský. Floral, grassy, with a clean Saaz finish.' },
    { name: 'Poutník 12°', brewery: 'Poutník', style: 'Czech Pale Lager', abv: 5.0, color: '#fbbf24', emoji: '🍺', bar: 'Zlý časy', price: 50, desc: 'Poutník 12°. Full-bodied, malty, with a gentle hop bitterness.' },
    { name: 'Kocour V7 IPA', brewery: 'Kocour Brewery', style: 'IPA', abv: 7.0, ibu: 60, color: '#ea580c', emoji: '🌿', bar: 'Zlý časy', price: 80, desc: 'Czech craft IPA. Intense citrus and pine. 7% of pure hop power.' },
    { name: 'Clock English Bitter', brewery: 'Clock Brewery', style: 'English Bitter', abv: 4.5, color: '#b45309', emoji: '🍂', bar: 'Zlý časy', price: 70, desc: 'Malty, earthy, with East Kent Goldings. A taste of London in Prague.' },
    { name: 'Müller NEIPA', brewery: 'Müller', style: 'New England IPA', abv: 6.5, ibu: 35, color: '#fdba74', emoji: '☁️', bar: 'Beer Geek', price: 85, desc: 'Hazy, juicy, low bitterness. Mango and passionfruit.' },
    { name: 'Cantillon Gueuze', brewery: 'Cantillon', style: 'Lambic/Gueuze', abv: 5.0, color: '#fde047', emoji: '🫧', bar: 'Beer Geek', price: 180, desc: 'The holy grail of Belgian sour. Funky, complex, bottle-conditioned.' },
    { name: 'St Bernardus Abt 12', brewery: 'St Bernardus', style: 'Belgian Quadrupel', abv: 10.0, color: '#7c2d12', emoji: '👑', bar: 'Beer Geek', price: 110, desc: 'Dark fruit, caramel, and warming alcohol. A monastic masterpiece.' },
    { name: 'Dva Kohouti NEIPA', brewery: 'Dva kohouti', style: 'New England IPA', abv: 6.2, ibu: 30, color: '#fdba74', emoji: '☁️', bar: 'Dva kohouti', price: 75, desc: 'House NEIPA. Juicy, hazy, with Citra and Mosaic hops.' },
    { name: 'Dva Kohouti Sour', brewery: 'Dva kohouti', style: 'Fruit Sour', abv: 4.5, color: '#f472b6', emoji: '🍓', bar: 'Dva kohouti', price: 70, seasonal: true, desc: 'Rotating fruit sour. Raspberry, passionfruit, or peach depending on season.' },
    { name: 'X-BEER.35°', brewery: 'U Medvídků', style: 'Imperial Lager', abv: 15.5, color: '#92400e', emoji: '💀', bar: 'U Medvídků', price: 150, desc: 'The legendary 15.5% imperial lager. Only 1000 bottles/year. Honey, toffee, and fire.' },
    { name: 'Medvídek 11°', brewery: 'U Medvídků', style: 'Amber Lager', abv: 4.5, color: '#c2410c', emoji: '🟠', bar: 'U Medvídků', price: 60, desc: 'House amber lager. Caramel malt, gentle hops, very sessionable.' },
    { name: 'Břevnovský Benedict IPA', brewery: 'Břevnov Monastery', style: 'IPA', abv: 6.5, ibu: 50, color: '#f97316', emoji: '🌿', bar: 'Pivovarský klášter Břevnov', price: 75, desc: 'Monks go hoppy. American-style IPA with Citra and Amarillo.' },
    { name: 'Břevnovský Benedict Tripel', brewery: 'Břevnov Monastery', style: 'Belgian Tripel', abv: 7.5, color: '#fbbf24', emoji: '⛪', bar: 'Pivovarský klášter Břevnov', price: 70, desc: 'Belgian-style tripel. Spicy yeast, pale malt, deceptively strong.' },
    { name: 'Bad Flash IPA', brewery: 'Bad Flash', style: 'American IPA', abv: 6.8, ibu: 55, color: '#f97316', emoji: '🌿', bar: 'Bad Flash Brewing Bar', price: 75, desc: 'West Coast IPA. Pine, grapefruit, and a firm bitter backbone.' },
    { name: 'Bad Flash Porter', brewery: 'Bad Flash', style: 'Baltic Porter', abv: 7.5, color: '#1c1917', emoji: '⚫', bar: 'Bad Flash Brewing Bar', price: 70, seasonal: true, desc: 'Winter seasonal. Roasted coffee, dark chocolate, full body.' },
    { name: 'Bad Flash Sour', brewery: 'Bad Flash', style: 'Kettle Sour', abv: 4.2, color: '#fbbf24', emoji: '🍋', bar: 'Bad Flash Brewing Bar', price: 65, seasonal: true, desc: 'Summer seasonal. Tart, refreshing, with rotating fruit additions.' }
  ];

  for (const beer of beers) {
    await getDb().execute({
      sql: `INSERT INTO beers (name, brewery, style, abv, ibu, color, emoji, bar_id, price_czk, is_seasonal, is_tap, description)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      args: [
        beer.name, beer.brewery, beer.style, beer.abv, beer.ibu ?? null,
        beer.color, beer.emoji, barIds[beer.bar], beer.price ?? null,
        beer.seasonal ? 1 : 0, beer.desc ?? null
      ]
    });
  }

  console.log(`  ✓ Seeded ${bars.length} bars, ${beers.length} beers`);
}

// Initialize on import
getDb();
