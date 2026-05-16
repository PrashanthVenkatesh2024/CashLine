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
 * Uses a mean-reverting random walk (Ornstein-Uhlenbeck style) with:
 * - Per-house unique drift, volatility, and phase offsets
 * - Smooth 3-point moving average to eliminate spikes
 * - Gradual cubic-interpolation convergence to current rate (last 48h)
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

  const seedAll = db.transaction(() => {
    for (const [currency, currentMidRate] of Object.entries(currentRates)) {
      // Scale volatility to rate magnitude
      const baseVolatility = currentMidRate * 0.00045

      for (const house of houses) {
        // Unique seed per house+currency
        const seed = house.variation_seed * 1000 + currency.charCodeAt(0) * 7 + currency.charCodeAt(1) * 13
        const rng = seededRandom(seed)

        // ---- Per-house unique characteristics ----
        const driftBias = (rng() - 0.5) * baseVolatility * 0.4    // some houses trend up, some down
        const volMultiplier = 0.6 + rng() * 0.8                   // volatility varies 0.6x–1.4x
        const meanRevStrength = 0.02 + rng() * 0.06               // how fast it snaps back to mean
        const phaseShift = rng() * Math.PI * 2                    // offset for slow wave
        const waveAmplitude = baseVolatility * (0.3 + rng() * 0.6)  // unique wave amplitude
        const wavePeriod = 80 + Math.floor(rng() * 160)           // wave period 80-240 hours

        // Starting point: slightly offset from current rate
        const startOffset = (rng() - 0.5) * currentMidRate * 0.006
        let walkRate = currentMidRate + startOffset

        const rawRates = []
        const meanRate = currentMidRate * (1 + (rng() - 0.5) * 0.002)  // each house orbits a slightly different mean

        for (let i = hoursToSeed; i >= 1; i--) {
          // Slow sinusoidal wave for macro trend
          const wave = Math.sin(2 * Math.PI * i / wavePeriod + phaseShift) * waveAmplitude

          // Mean-reverting noise
          const meanReversion = (meanRate - walkRate) * meanRevStrength
          const noise = (rng() - 0.5) * baseVolatility * volMultiplier
          
          walkRate += meanReversion + noise + driftBias * 0.1 + wave * 0.15

          // Keep within realistic bounds (±0.6% of current)
          const lower = currentMidRate * 0.994
          const upper = currentMidRate * 1.004
          if (walkRate < lower) walkRate = lower + rng() * baseVolatility
          if (walkRate > upper) walkRate = upper - rng() * baseVolatility

          rawRates.push(walkRate)
        }

        // 3-point moving average smoothing to remove spikes
        const smoothed = []
        for (let j = 0; j < rawRates.length; j++) {
          if (j === 0) {
            smoothed.push((rawRates[0] * 2 + rawRates[1]) / 3)
          } else if (j === rawRates.length - 1) {
            smoothed.push((rawRates[j - 1] + rawRates[j] * 2) / 3)
          } else {
            smoothed.push((rawRates[j - 1] + rawRates[j] + rawRates[j + 1]) / 3)
          }
        }

        // Smooth convergence over the last 48 hours using cubic interpolation
        const convergeHours = 48
        const convergeStart = smoothed.length - convergeHours
        for (let j = convergeStart; j < smoothed.length; j++) {
          const progress = (j - convergeStart) / (convergeHours - 1)  // 0→1
          const weight = progress * progress * (3 - 2 * progress)    // smoothstep
          smoothed[j] = smoothed[j] * (1 - weight) + currentMidRate * weight
        }

        // Write to database
        for (let j = 0; j < smoothed.length; j++) {
          const i = hoursToSeed - j  // hours ago
          const houseRate = applySpread(parseFloat(smoothed[j].toFixed(6)), house.spread_pct)
          const timestamp = new Date(now - i * 60 * 60 * 1000).toISOString()
          insert.run(house.id, currency, houseRate, parseFloat(smoothed[j].toFixed(6)), timestamp)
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
