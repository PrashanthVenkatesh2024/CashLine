import { insertSnapshots, getSnapshotCount, getAllHouses } from '../db.js'

const API_URL = 'https://open.er-api.com/v6/latest/AED'
const FETCH_INTERVAL_MS = 60 * 60 * 1000  // 1 hour
const SEED_DAYS = 30  // Pre-seed this many days of history on first boot

let fetchTimer = null

/**
 * Fetch the current mid-market AED→INR rate from ExchangeRate-API
 */
async function fetchMidMarketRate() {
  const res = await fetch(API_URL)
  if (!res.ok) throw new Error(`API returned ${res.status}`)
  const data = await res.json()
  
  if (data.result !== 'success' || !data.rates?.INR) {
    throw new Error('Invalid API response format')
  }

  return data.rates.INR  // e.g. 25.69
}

/**
 * Fetch and store current rates
 */
async function fetchAndStore() {
  try {
    const midRate = await fetchMidMarketRate()
    const timestamp = new Date().toISOString()
    
    insertSnapshots(midRate, timestamp)
    console.log(`   📈 Rates updated: mid-market ${midRate.toFixed(4)} INR/AED at ${new Date().toLocaleTimeString()}`)
    
    return midRate
  } catch (error) {
    console.error('   ❌ Rate fetch failed:', error.message)
    return null
  }
}

/**
 * Seed historical data on first boot so sparkline charts have data immediately.
 * Generates hourly data points for the past SEED_DAYS days using the current mid-market
 * rate with realistic random walk variation.
 */
function seedHistoricalData(currentMidRate) {
  const existingCount = getSnapshotCount()
  if (existingCount > 0) {
    console.log(`   📊 Database has ${existingCount} existing snapshots, skipping seed`)
    return
  }

  console.log(`   🌱 Seeding ${SEED_DAYS} days of historical data...`)
  
  const now = Date.now()
  const hoursToSeed = SEED_DAYS * 24
  let rate = currentMidRate - 0.15  // Start slightly below current

  for (let i = hoursToSeed; i >= 1; i--) {
    // Random walk with slight upward bias (matching real INR depreciation trend)
    rate += (Math.random() - 0.47) * 0.02
    // Keep within realistic bounds
    rate = Math.max(currentMidRate - 0.80, Math.min(currentMidRate + 0.30, rate))

    const timestamp = new Date(now - i * 60 * 60 * 1000).toISOString()
    insertSnapshots(parseFloat(rate.toFixed(4)), timestamp)
  }

  console.log(`   ✅ Seeded ${hoursToSeed} hourly snapshots across ${SEED_DAYS} days`)
}

/**
 * Start the rate fetching service
 */
export async function startRateFetcher() {
  console.log('   🔄 Starting rate fetcher service...')

  // Check if we need to seed BEFORE any live data is inserted
  const needsSeed = getSnapshotCount() === 0

  // Fetch current mid-market rate
  let midRate = null
  try {
    midRate = await fetchMidMarketRate()
    console.log(`   📈 Fetched mid-market rate: ${midRate.toFixed(4)} INR/AED`)
  } catch (error) {
    console.error('   ❌ Initial rate fetch failed:', error.message)
  }

  // Seed historical data if database is empty
  if (needsSeed && midRate) {
    seedHistoricalData(midRate)
  }

  // Insert the current live snapshot
  if (midRate) {
    const timestamp = new Date().toISOString()
    insertSnapshots(midRate, timestamp)
    console.log(`   ✅ Live rates stored at ${new Date().toLocaleTimeString()}`)
  }

  // Schedule hourly updates
  fetchTimer = setInterval(fetchAndStore, FETCH_INTERVAL_MS)
  console.log(`   ⏰ Next update in ${FETCH_INTERVAL_MS / 60000} minutes`)
}

/**
 * Stop the rate fetcher (for graceful shutdown)
 */
export function stopRateFetcher() {
  if (fetchTimer) {
    clearInterval(fetchTimer)
    fetchTimer = null
  }
}
