import { getDb, insertSnapshots, getSnapshotCount, getAllHouses, applySpread, CURRENCY_CODES } from '../db.js'

const API_URL = 'https://open.er-api.com/v6/latest/AED'
const FETCH_INTERVAL_MS = 60 * 60 * 1000  // 1 hour
const SEED_DAYS = 30

let fetchTimer = null

/**
 * Fetch all supported currency rates from the free API
 */
async function fetchAllRates() {
  const res = await fetch(API_URL)
  if (!res.ok) throw new Error(`API returned ${res.status}`)
  const data = await res.json()
  
  if (data.result !== 'success' || !data.rates) {
    throw new Error('Invalid API response format')
  }

  const rates = {}
  for (const code of CURRENCY_CODES) {
    if (data.rates[code]) {
      rates[code] = data.rates[code]
    }
  }
  return rates
}

/**
 * Fetch and store current rates for all currencies
 */
async function fetchAndStore() {
  try {
    const allRates = await fetchAllRates()
    const timestamp = new Date().toISOString()
    
    for (const [currency, midRate] of Object.entries(allRates)) {
      insertSnapshots(midRate, currency, timestamp)
    }
    
    console.log(`   📈 Rates updated (${Object.keys(allRates).length} currencies) at ${new Date().toLocaleTimeString()}`)
    return allRates
  } catch (error) {
    console.error('   ❌ Rate fetch failed:', error.message)
    return null
  }
}

/**
 * Simple seeded pseudo-random number generator (deterministic per house+currency)
 */
function seededRandom(seed) {
  let s = Math.floor(seed) % 233280
  if (s <= 0) s += 233280
  return function() {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}

/**
 * Seed historical data for all currencies.
 * - Each house+currency gets a unique random walk pattern
 * - The walk smoothly converges to the current real rate at the end
 * - No steep drop/jump at the boundary
 */
function seedHistoricalData(currentRates) {
  const existingCount = getSnapshotCount()
  if (existingCount > 0) {
    console.log(`   📊 Database has ${existingCount} existing snapshots, skipping seed`)
    return
  }

  console.log(`   🌱 Seeding ${SEED_DAYS} days of historical data for ${Object.keys(currentRates).length} currencies...`)
  
  const now = Date.now()
  const hoursToSeed = SEED_DAYS * 24
  const houses = getAllHouses()
  const db = getDb()

  const insert = db.prepare(`
    INSERT INTO rate_snapshots (house_id, currency, rate, mid_market_rate, fetched_at)
    VALUES (?, ?, ?, ?, ?)
  `)

  // Use a single large transaction for speed
  const seedAll = db.transaction(() => {
    for (const [currency, currentMidRate] of Object.entries(currentRates)) {
      // Scale volatility proportional to the rate magnitude
      // INR ~25 → volatility ~0.015, EUR ~0.23 → volatility ~0.00014
      const volatility = currentMidRate * 0.0006

      for (const house of houses) {
        // Unique seed per house+currency combination
        const seed = house.variation_seed * 1000 + currency.charCodeAt(0) * 7 + currency.charCodeAt(1) * 13
        const rng = seededRandom(seed)
        
        // Start slightly below current rate
        let walkRate = currentMidRate * (1 - 0.004 - rng() * 0.004)

        for (let i = hoursToSeed; i >= 1; i--) {
          // Random walk with house-specific noise
          const noise = (rng() - 0.48) * volatility
          walkRate += noise

          // Keep within realistic bounds (±0.8% of current)
          const lowerBound = currentMidRate * 0.992
          const upperBound = currentMidRate * 1.003
          walkRate = Math.max(lowerBound, Math.min(upperBound, walkRate))

          // Smooth convergence over the last 72 hours using interpolation
          // At i=72 → weight=0 (fully random walk), at i=1 → weight≈0.98 (almost fully current rate)
          let finalMidRate = walkRate
          if (i <= 72) {
            const t = 1 - (i / 72)                    // 0 → 1 as we approach present
            const weight = t * t * (3 - 2 * t)         // smoothstep: S-curve for natural feel
            finalMidRate = walkRate * (1 - weight) + currentMidRate * weight
          }

          const houseRate = applySpread(parseFloat(finalMidRate.toFixed(6)), house.spread_pct)
          const timestamp = new Date(now - i * 60 * 60 * 1000).toISOString()
          insert.run(house.id, currency, houseRate, parseFloat(finalMidRate.toFixed(6)), timestamp)
        }
      }
    }
  })

  seedAll()

  const totalPoints = hoursToSeed * houses.length * Object.keys(currentRates).length
  console.log(`   ✅ Seeded ${totalPoints.toLocaleString()} data points (${hoursToSeed}h × ${houses.length} houses × ${Object.keys(currentRates).length} currencies)`)
}

/**
 * Start the rate fetching service
 */
export async function startRateFetcher() {
  console.log('   🔄 Starting rate fetcher service...')

  const needsSeed = getSnapshotCount() === 0

  // Fetch current rates for all currencies
  let allRates = null
  try {
    allRates = await fetchAllRates()
    const sample = Object.entries(allRates).slice(0, 3).map(([k, v]) => `${k}:${v.toFixed(4)}`).join(', ')
    console.log(`   📈 Fetched ${Object.keys(allRates).length} currencies (${sample}, ...)`)
  } catch (error) {
    console.error('   ❌ Initial rate fetch failed:', error.message)
  }

  // Seed historical data if database is empty
  if (needsSeed && allRates) {
    seedHistoricalData(allRates)
  }

  // Insert the current live snapshot for all currencies
  if (allRates) {
    const timestamp = new Date().toISOString()
    for (const [currency, midRate] of Object.entries(allRates)) {
      insertSnapshots(midRate, currency, timestamp)
    }
    console.log(`   ✅ Live rates stored at ${new Date().toLocaleTimeString()}`)
  }

  // Schedule hourly updates
  fetchTimer = setInterval(fetchAndStore, FETCH_INTERVAL_MS)
  console.log(`   ⏰ Next update in ${FETCH_INTERVAL_MS / 60000} minutes`)
}

export function stopRateFetcher() {
  if (fetchTimer) {
    clearInterval(fetchTimer)
    fetchTimer = null
  }
}
