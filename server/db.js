import Database from 'better-sqlite3'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DB_PATH = join(__dirname, 'aedirect.db')

let db = null

// Supported destination currencies (AED → X)
export const SUPPORTED_CURRENCIES = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', flag: '🇮🇳' },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: '₨', flag: '🇵🇰' },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', flag: '🇵🇭' },
  { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳', flag: '🇧🇩' },
  { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'Rs', flag: '🇱🇰' },
  { code: 'NPR', name: 'Nepalese Rupee', symbol: 'Rs', flag: '🇳🇵' },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', flag: '🇪🇬' },
  { code: 'EUR', name: 'Euro', symbol: '€', flag: '🇪🇺' },
  { code: 'GBP', name: 'British Pound', symbol: '£', flag: '🇬🇧' },
  { code: 'USD', name: 'US Dollar', symbol: '$', flag: '🇺🇸' },
]

export const CURRENCY_CODES = SUPPORTED_CURRENCIES.map(c => c.code)

export function getDb() {
  if (!db) {
    db = new Database(DB_PATH)
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')
    initTables()
    seedExchangeHouses()
  }
  return db
}

function initTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS exchange_houses (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      logo TEXT NOT NULL,
      color TEXT NOT NULL,
      url TEXT NOT NULL,
      spread_pct REAL NOT NULL DEFAULT 0,
      fees TEXT NOT NULL DEFAULT '',
      rating REAL NOT NULL DEFAULT 4.0,
      variation_seed REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS rate_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      house_id TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      rate REAL NOT NULL,
      mid_market_rate REAL NOT NULL,
      fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (house_id) REFERENCES exchange_houses(id)
    );

    CREATE INDEX IF NOT EXISTS idx_snapshots_currency_time 
      ON rate_snapshots(currency, house_id, fetched_at);
    
    CREATE INDEX IF NOT EXISTS idx_snapshots_fetched 
      ON rate_snapshots(fetched_at);

    CREATE TABLE IF NOT EXISTS rate_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      currency TEXT NOT NULL,
      target_rate REAL NOT NULL,
      direction TEXT NOT NULL DEFAULT 'above',
      amount_aed REAL NOT NULL,
      destination_bank TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'watching',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      triggered_at TEXT,
      triggered_house_id TEXT,
      triggered_house_name TEXT,
      triggered_rate REAL,
      estimated_days INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_alerts_status
      ON rate_alerts(status);
    CREATE INDEX IF NOT EXISTS idx_alerts_email
      ON rate_alerts(email, status);
  `)
}

// Exchange house definitions
// spread_pct = percentage deducted from mid-market (negative = customer gets less)
// variation_seed = unique seed for per-house micro-fluctuations in historical data
const HOUSE_DEFINITIONS = [
  {
    id: 'uae-exchange',
    name: 'UAE Exchange (Unimoni)',
    short_name: 'Unimoni',
    logo: '/logos/uae-exchange.svg',
    color: '#1d3557',
    url: 'https://www.unimoni.com',
    spread_pct: -0.003,
    fees: 'No fees on online transfers',
    rating: 4.6,
    variation_seed: 1.0
  },
  {
    id: 'al-ansari',
    name: 'Al Ansari Exchange',
    short_name: 'Al Ansari',
    logo: '/logos/al-ansari.svg',
    color: '#e63946',
    url: 'https://www.alansariexchange.com',
    spread_pct: -0.009,
    fees: 'Free transfers above AED 1,000',
    rating: 4.5,
    variation_seed: 2.0
  },
  {
    id: 'lulu-exchange',
    name: 'Lulu Exchange',
    short_name: 'Lulu',
    logo: '/logos/lulu-exchange.svg',
    color: '#2a9d8f',
    url: 'https://www.luluexchange.com',
    spread_pct: -0.014,
    fees: 'Free for loyalty members',
    rating: 4.4,
    variation_seed: 3.0
  },
  {
    id: 'wall-street',
    name: 'Wall Street Exchange',
    short_name: 'Wall Street',
    logo: '/logos/wall-street.svg',
    color: '#f4a261',
    url: 'https://www.wallstreetexchange.ae',
    spread_pct: -0.018,
    fees: 'AED 3 service charge',
    rating: 4.1,
    variation_seed: 4.0
  },
  {
    id: 'orient-exchange',
    name: 'Orient Exchange',
    short_name: 'Orient',
    logo: '/logos/orient-exchange.svg',
    color: '#264653',
    url: 'https://www.orientexchange.com',
    spread_pct: -0.022,
    fees: 'Free first transfer',
    rating: 4.0,
    variation_seed: 5.0
  },
  {
    id: 'al-rostamani',
    name: 'Al Rostamani International Exchange',
    short_name: 'Al Rostamani',
    logo: '/logos/al-rostamani.svg',
    color: '#457b9d',
    url: 'https://www.alrostamaniexchange.com',
    spread_pct: -0.026,
    fees: 'AED 5 per transaction',
    rating: 4.3,
    variation_seed: 6.0
  },
  {
    id: 'al-fardan',
    name: 'Al Fardan Exchange',
    short_name: 'Al Fardan',
    logo: '/logos/al-fardan.svg',
    color: '#e9c46a',
    url: 'https://www.alfardanexchange.com',
    spread_pct: -0.031,
    fees: 'Premium rates for large amounts',
    rating: 4.2,
    variation_seed: 7.0
  },
  {
    id: 'city-exchange',
    name: 'City Exchange',
    short_name: 'City',
    logo: '/logos/city-exchange.svg',
    color: '#e76f51',
    url: 'https://www.cityexchange.ae',
    spread_pct: -0.036,
    fees: 'Varies by amount',
    rating: 3.9,
    variation_seed: 8.0
  }
]

function seedExchangeHouses() {
  const existing = db.prepare('SELECT COUNT(*) as count FROM exchange_houses').get()
  if (existing.count > 0) return

  const insert = db.prepare(`
    INSERT INTO exchange_houses (id, name, short_name, logo, color, url, spread_pct, fees, rating, variation_seed)
    VALUES (@id, @name, @short_name, @logo, @color, @url, @spread_pct, @fees, @rating, @variation_seed)
  `)

  const insertMany = db.transaction((houses) => {
    for (const house of houses) insert.run(house)
  })

  insertMany(HOUSE_DEFINITIONS)
  console.log('   📦 Seeded exchange house data')
}

// --- Helpers ---

export function getAllHouses() {
  return getDb().prepare('SELECT * FROM exchange_houses ORDER BY spread_pct DESC').all()
}

/**
 * Apply house spread to a mid-market rate.
 * Uses percentage-based spread so it scales correctly across currencies.
 * Uses 6 decimal places for sub-1 rates to preserve spread differences.
 * Adds per-currency spread variation so rankings differ across currencies.
 */
export function applySpread(midRate, spreadPct, houseId = '', currency = '') {
  // Per-currency spread variation: deterministic hash-based offset
  // This ensures different houses rank differently for each currency
  let currencyOffset = 0
  if (houseId && currency) {
    let hash = 0
    const key = houseId + ':' + currency
    for (let i = 0; i < key.length; i++) {
      hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0
    }
    // Offset range: ±0.012 (enough to reshuffle rankings)
    currencyOffset = ((hash % 2400) / 100000)
  }
  const adjustedSpread = spreadPct + currencyOffset
  const decimals = midRate < 1 ? 6 : 4
  return parseFloat((midRate * (1 + adjustedSpread)).toFixed(decimals))
}

/**
 * Insert snapshots for all houses for a given currency
 */
export function insertSnapshots(midMarketRate, currency, timestamp) {
  const d = getDb()
  const houses = getAllHouses()
  const decimals = midMarketRate < 1 ? 6 : 4
  const insert = d.prepare(`
    INSERT INTO rate_snapshots (house_id, currency, rate, mid_market_rate, fetched_at)
    VALUES (?, ?, ?, ?, ?)
  `)

  const insertAll = d.transaction(() => {
    for (const house of houses) {
      const houseRate = applySpread(midMarketRate, house.spread_pct, house.id, currency)
      insert.run(house.id, currency, houseRate, parseFloat(midMarketRate.toFixed(decimals)), timestamp)
    }
  })

  insertAll()
}

export function getLatestRates(currency = 'INR') {
  const d = getDb()
  
  const latest = d.prepare(
    'SELECT fetched_at FROM rate_snapshots WHERE currency = ? ORDER BY fetched_at DESC LIMIT 1'
  ).get(currency)

  if (!latest) return []

  return d.prepare(`
    SELECT 
      rs.house_id, rs.rate, rs.mid_market_rate, rs.fetched_at, rs.currency,
      eh.name, eh.short_name, eh.logo, eh.color, eh.url, eh.fees, eh.rating, eh.spread_pct
    FROM rate_snapshots rs
    JOIN exchange_houses eh ON rs.house_id = eh.id
    WHERE rs.fetched_at = ? AND rs.currency = ?
    ORDER BY rs.rate DESC
  `).all(latest.fetched_at, currency)
}

export function getPreviousRates(currency = 'INR') {
  const d = getDb()
  
  const times = d.prepare(
    'SELECT DISTINCT fetched_at FROM rate_snapshots WHERE currency = ? ORDER BY fetched_at DESC LIMIT 2'
  ).all(currency)

  if (times.length < 2) return {}

  const rows = d.prepare(
    'SELECT house_id, rate FROM rate_snapshots WHERE fetched_at = ? AND currency = ?'
  ).all(times[1].fetched_at, currency)

  return rows.reduce((acc, r) => { acc[r.house_id] = r.rate; return acc }, {})
}

export function getHistory(days = 30, currency = 'INR') {
  const d = getDb()
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()

  const rows = d.prepare(`
    SELECT house_id, rate, fetched_at
    FROM rate_snapshots
    WHERE fetched_at >= ? AND currency = ?
    ORDER BY fetched_at ASC
  `).all(since, currency)

  const grouped = {}
  for (const row of rows) {
    if (!grouped[row.house_id]) grouped[row.house_id] = []
    grouped[row.house_id].push({ rate: row.rate, date: row.fetched_at })
  }

  return grouped
}

export function getSnapshotCount() {
  return getDb().prepare('SELECT COUNT(*) as count FROM rate_snapshots').get().count
}

export function getLatestMidMarketRate(currency = 'INR') {
  const row = getDb().prepare(
    'SELECT mid_market_rate FROM rate_snapshots WHERE currency = ? ORDER BY fetched_at DESC LIMIT 1'
  ).get(currency)
  return row ? row.mid_market_rate : null
}

// --- Rate Alert Helpers ---

export function createRateAlert({ email, currency, targetRate, direction, amountAED, destinationBank, estimatedDays }) {
  const d = getDb()
  const result = d.prepare(`
    INSERT INTO rate_alerts (email, currency, target_rate, direction, amount_aed, destination_bank, estimated_days)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(email, currency, targetRate, direction || 'above', amountAED, destinationBank, estimatedDays || null)
  return result.lastInsertRowid
}

export function getActiveAlerts(email) {
  return getDb().prepare(
    'SELECT * FROM rate_alerts WHERE email = ? ORDER BY created_at DESC'
  ).all(email)
}

export function getAlertById(id) {
  return getDb().prepare('SELECT * FROM rate_alerts WHERE id = ?').get(id)
}

export function cancelAlert(id) {
  return getDb().prepare(
    "UPDATE rate_alerts SET status = 'cancelled' WHERE id = ? AND status = 'watching'"
  ).run(id)
}

export function triggerAlert(id, houseId, houseName, rate) {
  return getDb().prepare(`
    UPDATE rate_alerts 
    SET status = 'triggered', triggered_at = datetime('now'), 
        triggered_house_id = ?, triggered_house_name = ?, triggered_rate = ?
    WHERE id = ? AND status = 'watching'
  `).run(houseId, houseName, rate, id)
}

export function getWatchingAlerts() {
  return getDb().prepare(
    "SELECT * FROM rate_alerts WHERE status = 'watching'"
  ).all()
}
