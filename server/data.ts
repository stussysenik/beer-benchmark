// Static data substrate — real Prague bars, real menus, real beers
// This never changes at runtime, so it's bundled as code.

export interface Season {
  id: number;
  name: string;
  slug: string;
  emoji: string;
  sort_order: number;
}

export interface Bar {
  id: number;
  name: string;
  type: string;
  address: string;
  neighborhood: string;
  url?: string;
  opened?: number;
  description: string;
}

export interface Beer {
  id: number;
  name: string;
  brewery: string;
  style: string;
  abv: number;
  ibu?: number;
  color: string;
  emoji: string;
  bar_id: number;
  price_czk?: number;
  is_seasonal: boolean;
  description: string;
}

export const seasons: Season[] = [
  { id: 1, name: 'Spring', slug: 'spring', emoji: '🌸', sort_order: 1 },
  { id: 2, name: 'Summer', slug: 'summer', emoji: '☀️', sort_order: 2 },
  { id: 3, name: 'Autumn', slug: 'autumn', emoji: '🍂', sort_order: 3 },
  { id: 4, name: 'Winter', slug: 'winter', emoji: '❄️', sort_order: 4 }
];

export const bars: Bar[] = [
  {
    id: 1, name: 'U Fleků', type: 'Historic Brewery',
    address: 'Křemencova 11, Nové Město', neighborhood: 'Nové Město',
    url: 'https://www.ufleku.cz', opened: 1499,
    description: 'Prague\'s oldest brewery-restaurant. Dark wood, brass, and 500 years of beer.'
  },
  {
    id: 2, name: 'Lokál Dlouháá', type: 'Beer Hall',
    address: 'Dlouhá 33, Staré Město', neighborhood: 'Staré Město',
    url: 'https://lokal-hamburk.ambi.cz', opened: 2004,
    description: 'Fresh tank Pilsner served by bow-tied waiters. The gold standard of Czech pub culture.'
  },
  {
    id: 3, name: 'Pivovarský dům', type: 'Brewpub',
    address: 'Ječná/Lípová 15, Nové Město', neighborhood: 'Nové Město',
    url: 'https://www.pivovarsky-dum.cz', opened: 1998,
    description: 'Prague\'s most adventurous brewpub. House beers from wheat to sour to IPA.'
  },
  {
    id: 4, name: 'Zlý časy', type: 'Craft Beer Bar',
    address: 'Českobrodská 50, Vysočany', neighborhood: 'Vysočany',
    url: 'https://www.zlycasy.cz', opened: 2014,
    description: '27 taps of Czech and international craft beer. The pioneer of Prague\'s craft scene.'
  },
  {
    id: 5, name: 'Beer Geek', type: 'Craft Beer Bar',
    address: 'Vinohradská 62, Vinohrady', neighborhood: 'Vinohrady',
    url: 'https://www.beergeek.cz', opened: 2015,
    description: '8 taps, 300+ bottles. Czech microbreweries and Belgian classics.'
  },
  {
    id: 6, name: 'Dva kohouti', type: 'Brewpub',
    address: 'Újezd 19, Malá Strana', neighborhood: 'Malá Strana',
    url: 'https://www.dvakohouti.cz', opened: 2015,
    description: 'Small batch brewing in Malá Strana. NEIPA and sour ales that draw crowds.'
  },
  {
    id: 7, name: 'U Medvídků', type: 'Historic Brewery',
    address: 'Na Perštýně 7, Staré Město', neighborhood: 'Staré Město',
    url: 'https://www.umedvidku.cz', opened: 1466,
    description: 'The Little Bear. Beer since 1466. Home of the legendary X-BEER.35°.'
  },
  {
    id: 8, name: 'Pivovarský klášter Břevnov', type: 'Monastery Brewery',
    address: 'Markétská 1, Břevnov', neighborhood: 'Břevnov',
    url: 'https://www.brevnovskyrab.cz', opened: 993,
    description: 'Benedictine monks brewing since 993. Tripel, IPA, and dark lager.'
  },
  {
    id: 9, name: 'Bad Flash Brewing Bar', type: 'Brewpub',
    address: 'Křižovatka Karlín', neighborhood: 'Karlín',
    url: 'https://www.badflash.cz', opened: 2016,
    description: 'Industrial brewpub in Karlín. Lagers, IPAs, and barrel-aged experiments.'
  },
  {
    id: 10, name: 'Café Špejbl & Hurvínek', type: 'Traditional Pub',
    address: 'Vladislavova 13, Nové Město', neighborhood: 'Nové Město',
    opened: 1935,
    description: 'Family-run pub with unpasteurized Bernard on tap since the 1930s.'
  }
];

export const beers: Beer[] = [
  // U Fleků
  { id: 1, name: 'Flek 13° Tmavé', brewery: 'U Fleků', style: 'Dark Lager', abv: 5.3, color: '#451a03', emoji: '⚫', bar_id: 1, price_czk: 75, is_seasonal: false, description: 'The legendary dark lager. Brewed on-site since 1499. Caramel, chocolate, and a dry finish.' },
  { id: 2, name: 'Flek 13° Světlé', brewery: 'U Fleků', style: 'Pale Lager', abv: 5.0, color: '#fbbf24', emoji: '🟡', bar_id: 1, price_czk: 70, is_seasonal: false, description: 'The lighter sibling. Crisp, floral, with Saaz hop character.' },

  // Lokál Dlouháá
  { id: 3, name: 'Pilsner Urquell (tank)', brewery: 'Plzeňský Prazdroj', style: 'Czech Pale Lager (Ležák)', abv: 4.4, color: '#f59e0b', emoji: '🍺', bar_id: 2, price_czk: 55, is_seasonal: false, description: 'Fresh from the tank. Not pasteurized. This is how Pilsner was meant to taste.' },
  { id: 4, name: 'Pilsner Urquell 12°', brewery: 'Plzeňský Prazdroj', style: 'Czech Pale Lager', abv: 5.0, color: '#f59e0b', emoji: '🍺', bar_id: 2, price_czk: 65, is_seasonal: false, description: 'The 12° original. Fuller body, more hop bitterness than the ležák.' },
  { id: 5, name: 'Kozel Černý', brewery: 'Kozel', style: 'Dark Lager', abv: 3.8, color: '#78350f', emoji: '🟤', bar_id: 2, price_czk: 55, is_seasonal: false, description: 'Light dark lager. Easy drinking with a touch of caramel sweetness.' },

  // Pivovarský dům
  { id: 6, name: 'Světlý Ležák', brewery: 'Pivovarský dům', style: 'Czech Pale Lager', abv: 4.8, color: '#fde047', emoji: '🍺', bar_id: 3, price_czk: 55, is_seasonal: false, description: 'House pale lager. Clean, crisp, with a floral hop nose.' },
  { id: 7, name: 'Tmavý Ležák', brewery: 'Pivovarský dům', style: 'Dark Lager', abv: 4.6, color: '#92400e', emoji: '🟤', bar_id: 3, price_czk: 55, is_seasonal: false, description: 'House dark lager. Roasted malt, coffee notes, smooth finish.' },
  { id: 8, name: 'Pšeničné', brewery: 'Pivovarský dům', style: 'Wheat Beer', abv: 4.3, color: '#fef3c7', emoji: '🌾', bar_id: 3, price_czk: 60, is_seasonal: false, description: 'Unfiltered wheat. Banana and clove from the weizen yeast.' },
  { id: 9, name: 'Yetti IPA', brewery: 'Pivovarský dům', style: 'IPA', abv: 5.2, ibu: 45, color: '#f97316', emoji: '🌿', bar_id: 3, price_czk: 70, is_seasonal: false, description: 'Flagship IPA. Tropical fruit, pine, and a firm bitter finish.' },
  { id: 10, name: 'Sour Cherry', brewery: 'Pivovarský dům', style: 'Sour Ale', abv: 4.0, color: '#dc2626', emoji: '🍒', bar_id: 3, price_czk: 65, is_seasonal: true, description: 'Kettle sour with Czech cherries. Tart, refreshing, summer seasonal.' },

  // Café Špejbl & Hurvínek
  { id: 11, name: 'Bernard Světlý 11°', brewery: 'Bernard', style: 'Czech Pale Lager', abv: 4.5, color: '#fcd34d', emoji: '🍺', bar_id: 10, price_czk: 50, is_seasonal: false, description: 'Unpasteurized Bernard from the tank. Nutty, bready, with a soft hop profile.' },
  { id: 12, name: 'Bernard Tmavý 11°', brewery: 'Bernard', style: 'Dark Lager', abv: 4.5, color: '#7c2d12', emoji: '🟤', bar_id: 10, price_czk: 55, is_seasonal: false, description: 'Bernard dark. Roasted grain, light chocolate, very drinkable.' },

  // Zlý časy
  { id: 13, name: 'Svijanský Máz', brewery: 'Svijany', style: 'Czech Pale Lager', abv: 4.8, color: '#fde047', emoji: '🍺', bar_id: 4, price_czk: 55, is_seasonal: false, description: 'The classic Svijanský. Floral, grassy, with a clean Saaz finish.' },
  { id: 14, name: 'Poutník 12°', brewery: 'Poutník', style: 'Czech Pale Lager', abv: 5.0, color: '#fbbf24', emoji: '🍺', bar_id: 4, price_czk: 50, is_seasonal: false, description: 'Poutník 12°. Full-bodied, malty, with a gentle hop bitterness.' },
  { id: 15, name: 'Kocour V7 IPA', brewery: 'Kocour Brewery', style: 'IPA', abv: 7.0, ibu: 60, color: '#ea580c', emoji: '🌿', bar_id: 4, price_czk: 80, is_seasonal: false, description: 'Czech craft IPA. Intense citrus and pine. 7% of pure hop power.' },
  { id: 16, name: 'Clock English Bitter', brewery: 'Clock Brewery', style: 'English Bitter', abv: 4.5, color: '#b45309', emoji: '🍂', bar_id: 4, price_czk: 70, is_seasonal: false, description: 'Malty, earthy, with East Kent Goldings. A taste of London in Prague.' },

  // Beer Geek
  { id: 17, name: 'Müller NEIPA', brewery: 'Müller', style: 'New England IPA', abv: 6.5, ibu: 35, color: '#fdba74', emoji: '☁️', bar_id: 5, price_czk: 85, is_seasonal: false, description: 'Hazy, juicy, low bitterness. Mango and passionfruit.' },
  { id: 18, name: 'Cantillon Gueuze', brewery: 'Cantillon', style: 'Lambic/Gueuze', abv: 5.0, color: '#fde047', emoji: '🫧', bar_id: 5, price_czk: 180, is_seasonal: false, description: 'The holy grail of Belgian sour. Funky, complex, bottle-conditioned.' },
  { id: 19, name: 'St Bernardus Abt 12', brewery: 'St Bernardus', style: 'Belgian Quadrupel', abv: 10.0, color: '#7c2d12', emoji: '👑', bar_id: 5, price_czk: 110, is_seasonal: false, description: 'Dark fruit, caramel, and warming alcohol. A monastic masterpiece.' },

  // Dva kohouti
  { id: 20, name: 'Dva Kohouti NEIPA', brewery: 'Dva kohouti', style: 'New England IPA', abv: 6.2, ibu: 30, color: '#fdba74', emoji: '☁️', bar_id: 6, price_czk: 75, is_seasonal: false, description: 'House NEIPA. Juicy, hazy, with Citra and Mosaic hops.' },
  { id: 21, name: 'Dva Kohouti Sour', brewery: 'Dva kohouti', style: 'Fruit Sour', abv: 4.5, color: '#f472b6', emoji: '🍓', bar_id: 6, price_czk: 70, is_seasonal: true, description: 'Rotating fruit sour. Raspberry, passionfruit, or peach depending on season.' },

  // U Medvídků
  { id: 22, name: 'X-BEER.35°', brewery: 'U Medvídků', style: 'Imperial Lager', abv: 15.5, color: '#92400e', emoji: '💀', bar_id: 7, price_czk: 150, is_seasonal: false, description: 'The legendary 15.5% imperial lager. Only 1000 bottles/year. Honey, toffee, and fire.' },
  { id: 23, name: 'Medvídek 11°', brewery: 'U Medvídků', style: 'Amber Lager', abv: 4.5, color: '#c2410c', emoji: '🟠', bar_id: 7, price_czk: 60, is_seasonal: false, description: 'House amber lager. Caramel malt, gentle hops, very sessionable.' },

  // Břevnov Monastery
  { id: 24, name: 'Břevnovský Benedict IPA', brewery: 'Břevnov Monastery', style: 'IPA', abv: 6.5, ibu: 50, color: '#f97316', emoji: '🌿', bar_id: 8, price_czk: 75, is_seasonal: false, description: 'Monks go hoppy. American-style IPA with Citra and Amarillo.' },
  { id: 25, name: 'Břevnovský Benedict Tripel', brewery: 'Břevnov Monastery', style: 'Belgian Tripel', abv: 7.5, color: '#fbbf24', emoji: '⛪', bar_id: 8, price_czk: 70, is_seasonal: false, description: 'Belgian-style tripel. Spicy yeast, pale malt, deceptively strong.' },

  // Bad Flash
  { id: 26, name: 'Bad Flash IPA', brewery: 'Bad Flash', style: 'American IPA', abv: 6.8, ibu: 55, color: '#f97316', emoji: '🌿', bar_id: 9, price_czk: 75, is_seasonal: false, description: 'West Coast IPA. Pine, grapefruit, and a firm bitter backbone.' },
  { id: 27, name: 'Bad Flash Porter', brewery: 'Bad Flash', style: 'Baltic Porter', abv: 7.5, color: '#1c1917', emoji: '⚫', bar_id: 9, price_czk: 70, is_seasonal: true, description: 'Winter seasonal. Roasted coffee, dark chocolate, full body.' },
  { id: 28, name: 'Bad Flash Sour', brewery: 'Bad Flash', style: 'Kettle Sour', abv: 4.2, color: '#fbbf24', emoji: '🍋', bar_id: 9, price_czk: 65, is_seasonal: true, description: 'Summer seasonal. Tart, refreshing, with rotating fruit additions.' }
];

export function getBarById(id: number): Bar | undefined {
  return bars.find(b => b.id === id);
}

export function getBeersByBar(barId: number): Beer[] {
  return beers.filter(b => b.bar_id === barId);
}

export function getBeerById(id: number): Beer | undefined {
  return beers.find(b => b.id === id);
}

export function getSeasonBySlug(slug: string): Season | undefined {
  return seasons.find(s => s.slug === slug);
}

export function getCurrentSeasonSlug(): string {
  const month = new Date().getMonth();
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  if (month >= 8 && month <= 10) return 'autumn';
  return 'winter';
}
