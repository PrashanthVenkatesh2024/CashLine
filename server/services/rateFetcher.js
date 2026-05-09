import { insertSnapshots, getSnapshotCount, getAllHouses, applySpread, CURRENCY_CODES } from '../db.js'

const API_URL = 'https://open.er-api.com/v6/latest/AED'
const FETCH_INTERVAL_MS = 60 * 60 * 1000  // 1 hour
const SEED_DAYS = 30

let fetchTimer = null

/**
 * Fetch all supported currency rates from the free API
 * Returns { INR: 25.69, PKR: 75.03, EUR: 0.23, ... }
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
 * Simple seeded pseudo-random number generator (deterministic per house)
 * Ensures each exchange house gets a unique but reproducible pattern
 */
function seededRandom(seed) {
  let s = seed
  return function() {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}

/**
 * Seed historical data for all currencies with:
 * 1. Smooth convergence to current rate (no steep drop at the end)
 * 2. Per-house variation (each house has slightly different fluctuations)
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

  for (const [currency, currentMidRate] of Object.entries(currentRates)) {
    // Scale volatility relative to the rate magnitude
    // e.g., INR ~25 gets volatility ~0.02, PKR ~75 gets ~0.06
    const volatility = currentMidRate * 0.0008
    const startOffset = currentMidRate * 0.006  // Start ~0.6% below current

    for (const house of houses) {
      const rng = seededRandom(house.variation_seed * 1000 + currency.charCodeAt(0))
      let midRate = currentMidRate - startOffset
      const rates = []

      for (let i = hoursToSeed; i >= 1; i--) {
        // Random walk with house-specific variation
        const houseNoise = (rng() - 0.48) * volatility
        midRate += houseNoise

        // Gradually converge to the real current rate over the last 48 hours
        if (i <= 48) {
          const convergenceFactor = 0.04 * (1 - i / 48)
          midRate += (currentMidRate - midRate) * convergenceFactor
        }

        // Keep within realistic bounds (±1.5% of current)
        const lowerBound = currentMidRate * 0.985
        const upperBound = currentMidRate * 1.005
        midRate = Math.max(lowerBound, Math.min(upperBound, midRate))

        rates.push({ midRate: parseFloat(midRate.toFixed(4)), hour: i })
      }

      // Insert all rates for this house+currency combo
      const d = (await import('../db.js')).getDb()
      const insert = d.prepare(`
        INSERT INTO rate_snapshots (house_id, currency, rate, mid_market_rate, fetched_at)
        VALUES (?, ?, ?, ?, ?)
      `)

      const insertBatch = d.transaction(() => {
        for (const { midRate: mr, hour } of rates) {
          const houseRate = applySpread(mr, house.spread_pct)
          const timestamp = new Date(now - hour * 60 * 60 * 1000).toISOString()
          insert.run(house.id, currency, houseRate, mr, timestamp)
        }
      })

      insertBatch()
    }
  }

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
    console.log(`   📈 Fetched mid-market rates for ${Object.keys(allRates).length} currencies`)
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
