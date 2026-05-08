import { Router } from 'express'
import { getLatestRates, getPreviousRates, getHistory, getLatestMidMarketRate } from '../db.js'

const router = Router()

/**
 * GET /api/rates
 * Returns latest rates for all exchange houses + market summary
 */
router.get('/', (req, res) => {
  try {
    const latestRates = getLatestRates()
    const previousRates = getPreviousRates()

    if (latestRates.length === 0) {
      return res.status(503).json({ error: 'No rate data available yet. Please wait for first fetch.' })
    }

    const midMarketRate = getLatestMidMarketRate()

    // Build response matching frontend expectations
    const exchangeHouses = latestRates.map((row, index) => {
      const prevRate = previousRates[row.house_id] || row.rate
      const change = parseFloat((row.rate - prevRate).toFixed(4))

      return {
        id: row.house_id,
        name: row.name,
        shortName: row.short_name,
        logo: row.logo,
        color: row.color,
        currentRate: row.rate,
        previousRate: prevRate,
        change,
        url: row.url,
        lastUpdated: formatTimeAgo(new Date(row.fetched_at)),
        spread: parseFloat(Math.abs(row.spread_offset).toFixed(2)),
        rating: row.rating,
        fees: row.fees
      }
    })

    // Sort by rate descending (best rate first)
    exchangeHouses.sort((a, b) => b.currentRate - a.currentRate)

    const rates = exchangeHouses.map(h => h.currentRate)
    const marketSummary = {
      averageRate: parseFloat((rates.reduce((a, b) => a + b, 0) / rates.length).toFixed(4)),
      highestRate: Math.max(...rates),
      lowestRate: Math.min(...rates),
      totalHouses: rates.length,
      midMarketRate,
      lastGlobalUpdate: exchangeHouses[0]?.lastUpdated || 'unknown',
      lastFetchedAt: latestRates[0]?.fetched_at
    }

    res.json({
      exchangeHouses,
      bestExchangeHouse: exchangeHouses[0],
      marketSummary,
      sortedByRate: exchangeHouses
    })

  } catch (error) {
    console.error('Error fetching rates:', error.message)
    res.status(500).json({ error: 'Failed to fetch rate data' })
  }
})

/**
 * GET /api/rates/history?days=30
 * Returns sparkline/trend data for all houses
 */
router.get('/history', (req, res) => {
  try {
    const days = parseInt(req.query.days) || 30
    const history = getHistory(days)

    // Transform to sparkline format: { house_id: [rate1, rate2, ...] }
    const sparklines = {}
    for (const [houseId, entries] of Object.entries(history)) {
      sparklines[houseId] = entries.map(e => e.rate)
    }

    res.json({ sparklines, days })

  } catch (error) {
    console.error('Error fetching history:', error.message)
    res.status(500).json({ error: 'Failed to fetch history data' })
  }
})

/**
 * Format a timestamp as "X min ago" / "X hours ago"
 */
function formatTimeAgo(date) {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days > 1 ? 's' : ''} ago`
}

export default router
