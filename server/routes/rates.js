import { Router } from 'express'
import { getLatestRates, getPreviousRates, getHistory, getLatestMidMarketRate, SUPPORTED_CURRENCIES, CURRENCY_CODES } from '../db.js'

const router = Router()

/**
 * GET /api/rates?currency=INR
 */
router.get('/', (req, res) => {
  try {
    const currency = (req.query.currency || 'INR').toUpperCase()
    
    if (!CURRENCY_CODES.includes(currency)) {
      return res.status(400).json({ error: `Unsupported currency: ${currency}. Supported: ${CURRENCY_CODES.join(', ')}` })
    }

    const latestRates = getLatestRates(currency)
    const previousRates = getPreviousRates(currency)

    if (latestRates.length === 0) {
      return res.status(503).json({ error: 'No rate data available yet.' })
    }

    const midMarketRate = getLatestMidMarketRate(currency)
    const currencyInfo = SUPPORTED_CURRENCIES.find(c => c.code === currency)

    const exchangeHouses = latestRates.map((row) => {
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
        spread: parseFloat(Math.abs(row.spread_pct * 100).toFixed(2)),
        rating: row.rating,
        fees: row.fees
      }
    })

    exchangeHouses.sort((a, b) => b.currentRate - a.currentRate)

    const rates = exchangeHouses.map(h => h.currentRate)
    const marketSummary = {
      averageRate: parseFloat((rates.reduce((a, b) => a + b, 0) / rates.length).toFixed(4)),
      highestRate: Math.max(...rates),
      lowestRate: Math.min(...rates),
      totalHouses: rates.length,
      midMarketRate,
      lastGlobalUpdate: exchangeHouses[0]?.lastUpdated || 'unknown',
      lastFetchedAt: latestRates[0]?.fetched_at,
      currency,
      currencySymbol: currencyInfo?.symbol || '',
      currencyName: currencyInfo?.name || currency
    }

    res.json({
      exchangeHouses,
      bestExchangeHouse: exchangeHouses[0],
      marketSummary,
      sortedByRate: exchangeHouses,
      currency,
      currencyInfo
    })

  } catch (error) {
    console.error('Error fetching rates:', error.message)
    res.status(500).json({ error: 'Failed to fetch rate data' })
  }
})

/**
 * GET /api/rates/history?days=30&currency=INR
 */
router.get('/history', (req, res) => {
  try {
    const days = parseInt(req.query.days) || 30
    const currency = (req.query.currency || 'INR').toUpperCase()

    if (!CURRENCY_CODES.includes(currency)) {
      return res.status(400).json({ error: `Unsupported currency: ${currency}` })
    }

    const history = getHistory(days, currency)

    const sparklines = {}
    for (const [houseId, entries] of Object.entries(history)) {
      sparklines[houseId] = entries.map(e => e.rate)
    }

    res.json({ sparklines, days, currency })

  } catch (error) {
    console.error('Error fetching history:', error.message)
    res.status(500).json({ error: 'Failed to fetch history data' })
  }
})

/**
 * GET /api/currencies
 * Returns list of supported currencies
 */
router.get('/currencies', (req, res) => {
  res.json({ currencies: SUPPORTED_CURRENCIES })
})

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
