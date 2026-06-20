import { Router } from 'express'
import { 
  createRateAlert, getActiveAlerts, cancelAlert, getAlertById,
  getLatestRates, SUPPORTED_CURRENCIES, CURRENCY_CODES 
} from '../db.js'
import { getPredictions } from '../services/predictionService.js'

const router = Router()

/**
 * POST /api/rate-alerts
 * Create a new rate alert
 * Body: { email, currency, targetRate, amountAED, destinationBank, direction }
 */
router.post('/', (req, res) => {
  try {
    const { email, currency, targetRate, amountAED, destinationBank, direction } = req.body

    // Validation
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid email is required.' })
    }
    if (!currency || !CURRENCY_CODES.includes(currency.toUpperCase())) {
      return res.status(400).json({ error: `Unsupported currency: ${currency}` })
    }
    if (!targetRate || isNaN(targetRate) || parseFloat(targetRate) <= 0) {
      return res.status(400).json({ error: 'Valid target rate is required.' })
    }
    if (!amountAED || isNaN(amountAED) || parseFloat(amountAED) <= 0) {
      return res.status(400).json({ error: 'Valid AED amount is required.' })
    }

    const selectedCurrency = currency.toUpperCase()
    const rate = parseFloat(targetRate)
    const amount = parseFloat(amountAED)
    const dir = direction === 'below' ? 'below' : 'above'

    // Get estimated days from the prediction model
    let estimatedDays = null
    const prediction = getPredictions(selectedCurrency)
    if (prediction && prediction.forecast) {
      for (const day of prediction.forecast) {
        const meetsTarget = dir === 'above'
          ? day.high >= rate
          : day.low <= rate

        if (meetsTarget) {
          estimatedDays = day.day
          break
        }
      }
    }

    // Check if the rate is already available
    const latestRates = getLatestRates(selectedCurrency)
    let alreadyAvailable = null
    for (const house of latestRates) {
      if (dir === 'above' && house.rate >= rate) {
        alreadyAvailable = house
        break
      }
      if (dir === 'below' && house.rate <= rate) {
        alreadyAvailable = house
        break
      }
    }

    if (alreadyAvailable) {
      return res.json({
        success: true,
        alreadyAvailable: true,
        availableAt: {
          houseName: alreadyAvailable.name,
          houseId: alreadyAvailable.house_id,
          currentRate: alreadyAvailable.rate
        },
        message: `This rate is already available at ${alreadyAvailable.short_name}!`
      })
    }

    // Create the alert
    const alertId = createRateAlert({
      email,
      currency: selectedCurrency,
      targetRate: rate,
      direction: dir,
      amountAED: amount,
      destinationBank: (destinationBank || '').trim(),
      estimatedDays
    })

    const currencyInfo = SUPPORTED_CURRENCIES.find(c => c.code === selectedCurrency)

    console.log(`\n   🔔 Rate alert created: #${alertId} — ${selectedCurrency} ${dir} ${currencyInfo?.symbol || ''}${rate} for ${email}`)

    res.json({
      success: true,
      alertId,
      alert: {
        id: alertId,
        email,
        currency: selectedCurrency,
        targetRate: rate,
        direction: dir,
        amountAED: amount,
        destinationBank: (destinationBank || '').trim(),
        estimatedDays,
        status: 'watching'
      },
      message: estimatedDays
        ? `Alert set! Estimated ~${estimatedDays} day${estimatedDays > 1 ? 's' : ''} to reach target.`
        : 'Alert set! Target is beyond the 14-day forecast window — we\'ll keep watching.'
    })

  } catch (error) {
    console.error('Rate alert creation error:', error.message || error)
    res.status(500).json({ error: 'Failed to create rate alert.' })
  }
})

/**
 * GET /api/rate-alerts?email=user@example.com
 * List all alerts for a user
 */
router.get('/', (req, res) => {
  try {
    const email = req.query.email
    if (!email) {
      return res.status(400).json({ error: 'Email parameter is required.' })
    }

    const alerts = getActiveAlerts(email)
    
    // Enrich with current rates and currency info
    const enriched = alerts.map(alert => {
      const currencyInfo = SUPPORTED_CURRENCIES.find(c => c.code === alert.currency)
      const latestRates = getLatestRates(alert.currency)
      const bestRate = latestRates.length > 0 ? Math.max(...latestRates.map(r => r.rate)) : null
      
      return {
        ...alert,
        currencySymbol: currencyInfo?.symbol || '',
        currencyName: currencyInfo?.name || alert.currency,
        currentBestRate: bestRate,
        progress: bestRate && alert.direction === 'above'
          ? Math.min(100, Math.max(0, ((bestRate - alert.target_rate * 0.95) / (alert.target_rate - alert.target_rate * 0.95)) * 100))
          : null
      }
    })

    res.json({ alerts: enriched })

  } catch (error) {
    console.error('Error fetching alerts:', error.message)
    res.status(500).json({ error: 'Failed to fetch alerts.' })
  }
})

/**
 * DELETE /api/rate-alerts/:id
 * Cancel an alert
 */
router.delete('/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id)
    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid alert ID.' })
    }

    const alert = getAlertById(id)
    if (!alert) {
      return res.status(404).json({ error: 'Alert not found.' })
    }

    cancelAlert(id)
    console.log(`   🔕 Rate alert #${id} cancelled`)
    
    res.json({ success: true, message: 'Alert cancelled.' })

  } catch (error) {
    console.error('Error cancelling alert:', error.message)
    res.status(500).json({ error: 'Failed to cancel alert.' })
  }
})

export default router
