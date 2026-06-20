import { getDb, insertSnapshots, getSnapshotCount, getAllHouses, applySpread, CURRENCY_CODES } from '../db.js'

const API_URL = 'https://open.er-api.com/v6/latest/AED'
const API_FETCH_INTERVAL_MS = 60 * 60 * 1000   // Real API fetch every 1 hour
const SIM_UPDATE_INTERVAL_MS = 60 * 1000        // Simulated update every 1 minute
const SEED_DAYS = 30

let apiFetchTimer = null
let simUpdateTimer = null

// Store the latest known mid-market rates for simulation
let latestMidRates = {}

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
 * Fetch and store current rates from real API for all currencies
 */
async function fetchAndStore() {
  try {
    const allRates = await fetchAllRates()
    const timestamp = new Date().toISOString()
    
    // Update our stored mid-market rates
    latestMidRates = { ...allRates }
    
    for (const [currency, midRate] of Object.entries(allRates)) {
      insertSnapshots(midRate, currency, timestamp)
    }
    
    console.log(`   📈 API rates updated (${Object.keys(allRates).length} currencies) at ${new Date().toLocaleTimeString()}`)
    return allRates
  } catch (error) {
    console.error('   ❌ Rate fetch failed:', error.message)
    return null
  }
}

/**
 * Generate a simulated rate update with small random fluctuations.
 * Each call produces a slightly different mid-market rate per currency,
 * simulating realistic minute-by-minute market movements.
 */
function simulateRateUpdate() {
  if (Object.keys(latestMidRates).length === 0) return

  const timestamp = new Date().toISOString()
  
  for (const [currency, baseRate] of Object.entries(latestMidRates)) {
    // Scale volatility to rate magnitude (~0.02% per minute)
    const volatility = baseRate * 0.0002
    // Random walk with slight mean reversion
    const fluctuation = (Math.random() - 0.5) * 2 * volatility
    
    // Apply fluctuation to the stored base rate
    const newMidRate = baseRate + fluctuation
    
    // Update the stored rate so it drifts naturally over time
    latestMidRates[currency] = newMidRate
    
    insertSnapshots(newMidRate, currency, timestamp)
  }
  
  // Log occasionally (every ~5 minutes) to avoid spam
  const sec = new Date().getSeconds()
  const min = new Date().getMinutes()
  if (min % 5 === 0 && sec < 5) {
    const sample = Object.entries(latestMidRates).slice(0, 3).map(([k, v]) => `${k}:${v.toFixed(4)}`).join(', ')
    console.log(`   🔄 Simulated update (${sample}, ...) at ${new Date().toLocaleTimeString()}`)
  }
}

/**
 * Seed historical data for all currencies (async to avoid blocking Express).
 * Uses per-currency transactions with event loop yields between them.
 */
async function seedHistoricalData(currentRates) {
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

  const yieldToEventLoop = () => new Promise(resolve => setImmediate(resolve))

  for (const [currency, currentMidRate] of Object.entries(currentRates)) {
    const baseVolatility = currentMidRate * 0.00045
    const decimals = currentMidRate < 1 ? 6 : 4

    const seedCurrency = db.transaction(() => {
      for (const house of houses) {
        const seed = house.variation_seed * 1000 + currency.charCodeAt(0) * 7 + currency.charCodeAt(1) * 13
        const rng = seededRandom(seed)

        const driftBias = (rng() - 0.5) * baseVolatility * 0.4
        const volMultiplier = 0.6 + rng() * 0.8
        const meanRevStrength = 0.02 + rng() * 0.06
        const phaseShift = rng() * Math.PI * 2
        const waveAmplitude = baseVolatility * (0.3 + rng() * 0.6)
        const wavePeriod = 80 + Math.floor(rng() * 160)

        const startOffset = (rng() - 0.5) * currentMidRate * 0.006
        let walkRate = currentMidRate + startOffset

        const rawRates = []
        const meanRate = currentMidRate * (1 + (rng() - 0.5) * 0.002)

        for (let i = hoursToSeed; i >= 1; i--) {
          const wave = Math.sin(2 * Math.PI * i / wavePeriod + phaseShift) * waveAmplitude
          const meanReversion = (meanRate - walkRate) * meanRevStrength
          const noise = (rng() - 0.5) * baseVolatility * volMultiplier
          walkRate += meanReversion + noise + driftBias * 0.1 + wave * 0.15

          const lower = currentMidRate * 0.994
          const upper = currentMidRate * 1.004
          if (walkRate < lower) walkRate = lower + rng() * baseVolatility
          if (walkRate > upper) walkRate = upper - rng() * baseVolatility

          rawRates.push(walkRate)
        }

        const smoothed = []
        for (let j = 0; j < rawRates.length; j++) {
          if (j === 0) smoothed.push((rawRates[0] * 2 + rawRates[1]) / 3)
          else if (j === rawRates.length - 1) smoothed.push((rawRates[j - 1] + rawRates[j] * 2) / 3)
          else smoothed.push((rawRates[j - 1] + rawRates[j] + rawRates[j + 1]) / 3)
        }

        const convergeHours = 48
        const convergeStart = smoothed.length - convergeHours
        for (let j = convergeStart; j < smoothed.length; j++) {
          const progress = (j - convergeStart) / (convergeHours - 1)
          const weight = progress * progress * (3 - 2 * progress)
          smoothed[j] = smoothed[j] * (1 - weight) + currentMidRate * weight
        }

        for (let j = 0; j < smoothed.length; j++) {
          const i = hoursToSeed - j
          const houseRate = applySpread(parseFloat(smoothed[j].toFixed(decimals)), house.spread_pct, house.id, currency)
          const timestamp = new Date(now - i * 60 * 60 * 1000).toISOString()
          insert.run(house.id, currency, houseRate, parseFloat(smoothed[j].toFixed(decimals)), timestamp)
        }
      }
    })

    seedCurrency()
    await yieldToEventLoop()  // Let Express handle requests between currencies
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
    const sample = Object.entries(allRates).slice(0, 3).map(([k, v]) => `${k}:${v.toFixed(4)}`).join(', ')
    console.log(`   📈 Fetched ${Object.keys(allRates).length} currencies (${sample}, ...)`)
  } catch (error) {
    console.error('   ❌ Initial rate fetch failed:', error.message)
  }

  // Seed historical data if database is empty
  if (needsSeed && allRates) {
    await seedHistoricalData(allRates)
  }

  // Insert the current live snapshot for all currencies
  if (allRates) {
    latestMidRates = { ...allRates }
    const timestamp = new Date().toISOString()
    for (const [currency, midRate] of Object.entries(allRates)) {
      insertSnapshots(midRate, currency, timestamp)
    }
    console.log(`   ✅ Live rates stored at ${new Date().toLocaleTimeString()}`)
  }

  // Schedule real API fetches every hour
  apiFetchTimer = setInterval(fetchAndStore, API_FETCH_INTERVAL_MS)
  console.log(`   ⏰ Real API update every ${API_FETCH_INTERVAL_MS / 60000} minutes`)

  // Schedule simulated updates every minute (for realistic fluctuations between API fetches)
  simUpdateTimer = setInterval(simulateRateUpdate, SIM_UPDATE_INTERVAL_MS)
  console.log(`   🔄 Simulated rate updates every ${SIM_UPDATE_INTERVAL_MS / 1000} seconds`)
}

export function stopRateFetcher() {
  if (apiFetchTimer) {
    clearInterval(apiFetchTimer)
    apiFetchTimer = null
  }
  if (simUpdateTimer) {
    clearInterval(simUpdateTimer)
    simUpdateTimer = null
  }
}
