import { Router } from 'express'
import { getPredictions, getAllPredictions } from '../services/predictionService.js'
import { CURRENCY_CODES, SUPPORTED_CURRENCIES } from '../db.js'

const router = Router()

/**
 * GET /api/predictions?currency=INR
 * Returns 14-day LSTM predictions for a specific currency
 */
router.get('/', (req, res) => {
  try {
    const currency = (req.query.currency || 'INR').toUpperCase()
    
    if (!CURRENCY_CODES.includes(currency)) {
      return res.status(400).json({ 
        error: `Unsupported currency: ${currency}. Supported: ${CURRENCY_CODES.join(', ')}` 
      })
    }

    const prediction = getPredictions(currency)
    const currencyInfo = SUPPORTED_CURRENCIES.find(c => c.code === currency)
    
    if (!prediction) {
      return res.status(503).json({ 
        error: 'Predictions not yet available. The ML model is still initializing.',
        status: 'loading'
      })
    }

    res.json({
      currency,
      currencyInfo,
      ...prediction,
      model: 'LSTM (Bidirectional)',
      lookback_days: 60,
      forecast_days: 14
    })

  } catch (error) {
    console.error('Error fetching predictions:', error.message)
    res.status(500).json({ error: 'Failed to fetch predictions' })
  }
})

/**
 * GET /api/predictions/all
 * Returns predictions for all currencies
 */
router.get('/all', (req, res) => {
  try {
    const allPredictions = getAllPredictions()
    
    if (!allPredictions) {
      return res.status(503).json({ 
        error: 'Predictions not yet available.',
        status: 'loading'
      })
    }

    res.json(allPredictions)

  } catch (error) {
    console.error('Error fetching all predictions:', error.message)
    res.status(500).json({ error: 'Failed to fetch predictions' })
  }
})

/**
 * GET /api/predictions/estimate?currency=INR&targetRate=26.5
 * Estimate days to reach a target rate using LSTM predictions
 */
router.get('/estimate', (req, res) => {
  try {
    const currency = (req.query.currency || 'INR').toUpperCase()
    const targetRate = parseFloat(req.query.targetRate)

    if (!CURRENCY_CODES.includes(currency)) {
      return res.status(400).json({ error: `Unsupported currency: ${currency}` })
    }
    if (isNaN(targetRate) || targetRate <= 0) {
      return res.status(400).json({ error: 'Invalid targetRate parameter' })
    }

    const prediction = getPredictions(currency)
    if (!prediction || !prediction.forecast) {
      return res.status(503).json({ 
        error: 'Predictions not yet available.',
        status: 'loading'
      })
    }

    const currentRate = prediction.current_mid_rate
    const direction = targetRate >= currentRate ? 'above' : 'below'
    
    // Check if the target is already met
    if (direction === 'above' && currentRate >= targetRate) {
      return res.json({
        estimatedDays: 0,
        estimatedDate: new Date().toISOString().split('T')[0],
        probability: 'available_now',
        withinForecast: true,
        closestPredictedRate: currentRate,
        message: 'This rate is already available!'
      })
    }
    if (direction === 'below' && currentRate <= targetRate) {
      return res.json({
        estimatedDays: 0,
        estimatedDate: new Date().toISOString().split('T')[0],
        probability: 'available_now',
        withinForecast: true,
        closestPredictedRate: currentRate,
        message: 'This rate is already available!'
      })
    }

    // Search the 14-day forecast for when the target rate is reached
    let estimatedDays = null
    let estimatedDate = null
    let closestRate = prediction.forecast[0].predicted_mid_rate
    let closestDiff = Math.abs(closestRate - targetRate)

    for (const day of prediction.forecast) {
      const diff = Math.abs(day.predicted_mid_rate - targetRate)
      if (diff < closestDiff) {
        closestDiff = diff
        closestRate = day.predicted_mid_rate
      }

      // Check if the target is met (considering the confidence band)
      const meetsTarget = direction === 'above'
        ? day.high >= targetRate
        : day.low <= targetRate
      
      if (meetsTarget && estimatedDays === null) {
        estimatedDays = day.day
        estimatedDate = day.date
      }
    }

    // Determine probability
    let probability = 'low'
    const range = prediction.predicted_peak_rate - prediction.predicted_trough_rate
    const distFromRange = direction === 'above'
      ? targetRate - prediction.predicted_peak_rate
      : prediction.predicted_trough_rate - targetRate

    if (estimatedDays !== null) {
      probability = estimatedDays <= 3 ? 'very_high' : estimatedDays <= 7 ? 'high' : 'moderate'
    } else if (distFromRange <= range * 0.5) {
      probability = 'low'
    } else {
      probability = 'very_low'
    }

    res.json({
      estimatedDays: estimatedDays,
      estimatedDate: estimatedDate,
      probability,
      withinForecast: estimatedDays !== null,
      closestPredictedRate: closestRate,
      predictedPeak: prediction.predicted_peak_rate,
      predictedTrough: prediction.predicted_trough_rate,
      confidence: prediction.confidence,
      message: estimatedDays !== null
        ? `Estimated ~${estimatedDays} day${estimatedDays > 1 ? 's' : ''} to reach target`
        : 'Target rate is beyond the 14-day forecast window'
    })

  } catch (error) {
    console.error('Error estimating rate:', error.message)
    res.status(500).json({ error: 'Failed to estimate rate timing' })
  }
})

export default router
