import Database from 'better-sqlite3'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DB_PATH = join(__dirname, 'aedirect.db')

let db = null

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
      spread_offset REAL NOT NULL DEFAULT 0,
      fees TEXT NOT NULL DEFAULT '',
      rating REAL NOT NULL DEFAULT 4.0
    );

    CREATE TABLE IF NOT EXISTS rate_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      house_id TEXT NOT NULL,
      rate REAL NOT NULL,
      mid_market_rate REAL NOT NULL,
      fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (house_id) REFERENCES exchange_houses(id)
    );

    CREATE INDEX IF NOT EXISTS idx_snapshots_house_time 
      ON rate_snapshots(house_id, fetched_at);
    
    CREATE INDEX IF NOT EXISTS idx_snapshots_fetched 
      ON rate_snapshots(fetched_at);
  `)
}

// Exchange house definitions with realistic spread offsets from mid-market rate
// Positive offset = customer gets more INR (better for customer)
// Each house deducts a different margin from the mid-market rate
const HOUSE_DEFINITIONS = [
  {
    id: 'uae-exchange',
    name: 'UAE Exchange (Unimoni)',
    short_name: 'Unimoni',
    logo: '/logos/uae-exchange.svg',
    color: '#1d3557',
    url: 'https://www.unimoni.com',
    spread_offset: -0.12,    // Best rate — lowest margin
    fees: 'No fees on online transfers',
    rating: 4.6
  },
  {
    id: 'al-ansari',
    name: 'Al Ansari Exchange',
    short_name: 'Al Ansari',
    logo: '/logos/al-ansari.svg',
    color: '#e63946',
    url: 'https://www.alansariexchange.com',
    spread_offset: -0.16,
    fees: 'Free transfers above AED 1,000',
    rating: 4.5
  },
  {
    id: 'lulu-exchange',
    name: 'Lulu Exchange',
    short_name: 'Lulu',
    logo: '/logos/lulu-exchange.svg',
    color: '#2a9d8f',
    url: 'https://www.luluexchange.com',
    spread_offset: -0.19,
    fees: 'Free for loyalty members',
    rating: 4.4
  },
  {
    id: 'wall-street',
    name: 'Wall Street Exchange',
    short_name: 'Wall Street',
    logo: '/logos/wall-street.svg',
    color: '#f4a261',
    url: 'https://www.wallstreetexchange.ae',
    spread_offset: -0.21,
    fees: 'AED 3 service charge',
    rating: 4.1
  },
  {
    id: 'orient-exchange',
    name: 'Orient Exchange',
    short_name: 'Orient',
    logo: '/logos/orient-exchange.svg',
    color: '#264653',
    url: 'https://www.orientexchange.com',
    spread_offset: -0.23,
    fees: 'Free first transfer',
    rating: 4.0
  },
  {
    id: 'al-rostamani',
    name: 'Al Rostamani International Exchange',
    short_name: 'Al Rostamani',
    logo: '/logos/al-rostamani.svg',
    color: '#457b9d',
    url: 'https://www.alrostamaniexchange.com',
    spread_offset: -0.24,
    fees: 'AED 5 per transaction',
    rating: 4.3
  },
  {
    id: 'al-fardan',
    name: 'Al Fardan Exchange',
    short_name: 'Al Fardan',
    logo: '/logos/al-fardan.svg',
    color: '#e9c46a',
    url: 'https://www.alfardanexchange.com',
    spread_offset: -0.26,
    fees: 'Premium rates for large amounts',
    rating: 4.2
  },
  {
    id: 'city-exchange',
    name: 'City Exchange',
    short_name: 'City',
    logo: '/logos/city-exchange.svg',
    color: '#e76f51',
    url: 'https://www.cityexchange.ae',
    spread_offset: -0.28,
    fees: 'Varies by amount',
    rating: 3.9
  }
]

function seedExchangeHouses() {
  const existing = db.prepare('SELECT COUNT(*) as count FROM exchange_houses').get()
  if (existing.count > 0) return

  const insert = db.prepare(`
    INSERT INTO exchange_houses (id, name, short_name, logo, color, url, spread_offset, fees, rating)
    VALUES (@id, @name, @short_name, @logo, @color, @url, @spread_offset, @fees, @rating)
  `)

  const insertMany = db.transaction((houses) => {
    for (const house of houses) {
      insert.run(house)
    }
  })

  insertMany(HOUSE_DEFINITIONS)
  console.log('   📦 Seeded exchange house data')
}

// --- Query helpers ---

export function getAllHouses() {
  return getDb().prepare('SELECT * FROM exchange_houses ORDER BY spread_offset ASC').all()
}

export function insertSnapshots(midMarketRate, timestamp) {
  const d = getDb()
  const houses = getAllHouses()
  const insert = d.prepare(`
    INSERT INTO rate_snapshots (house_id, rate, mid_market_rate, fetched_at)
    VALUES (?, ?, ?, ?)
  `)

  const insertAll = d.transaction(() => {
    for (const house of houses) {
      const houseRate = parseFloat((midMarketRate + house.spread_offset).toFixed(4))
      insert.run(house.id, houseRate, midMarketRate, timestamp)
    }
  })

  insertAll()
}

export function getLatestRates() {
  const d = getDb()
  
  // Get the most recent snapshot time
  const latest = d.prepare(
    'SELECT fetched_at FROM rate_snapshots ORDER BY fetched_at DESC LIMIT 1'
  ).get()

  if (!latest) return []

  return d.prepare(`
    SELECT 
      rs.house_id, rs.rate, rs.mid_market_rate, rs.fetched_at,
      eh.name, eh.short_name, eh.logo, eh.color, eh.url, eh.fees, eh.rating, eh.spread_offset
    FROM rate_snapshots rs
    JOIN exchange_houses eh ON rs.house_id = eh.id
    WHERE rs.fetched_at = ?
    ORDER BY rs.rate DESC
  `).all(latest.fetched_at)
}

export function getPreviousRates() {
  const d = getDb()
  
  // Get the two most recent distinct timestamps
  const times = d.prepare(
    'SELECT DISTINCT fetched_at FROM rate_snapshots ORDER BY fetched_at DESC LIMIT 2'
  ).all()

  if (times.length < 2) return {}

  const rows = d.prepare(
    'SELECT house_id, rate FROM rate_snapshots WHERE fetched_at = ?'
  ).all(times[1].fetched_at)

  return rows.reduce((acc, r) => { acc[r.house_id] = r.rate; return acc }, {})
}

export function getHistory(days = 30) {
  const d = getDb()
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()

  const rows = d.prepare(`
    SELECT house_id, rate, fetched_at
    FROM rate_snapshots
    WHERE fetched_at >= ?
    ORDER BY fetched_at ASC
  `).all(since)

  // Group by house_id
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

export function getLatestMidMarketRate() {
  const row = getDb().prepare(
    'SELECT mid_market_rate FROM rate_snapshots ORDER BY fetched_at DESC LIMIT 1'
  ).get()
  return row ? row.mid_market_rate : null
}
