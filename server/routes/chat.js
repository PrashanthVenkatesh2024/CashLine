import { Router } from 'express'
import { GoogleGenAI } from '@google/genai'
import { getLatestRates, getHistory, getLatestMidMarketRate, SUPPORTED_CURRENCIES } from '../db.js'
import { getPredictions } from '../services/predictionService.js'

const router = Router()

/**
 * Build the system prompt dynamically from live DB data + ML predictions
 */
function buildSystemPrompt(currency = 'INR') {
  const latestRates = getLatestRates(currency)
  const history = getHistory(30, currency)
  const midMarketRate = getLatestMidMarketRate(currency)
  const currencyInfo = SUPPORTED_CURRENCIES.find(c => c.code === currency)
  const symbol = currencyInfo?.symbol || ''
  const currencyName = currencyInfo?.name || currency

  let rateTable = `| Exchange House | Rate (${currency}/AED) | Fees |\n|---|---|---|\n`
  let bestHouse = null
  let worstHouse = null

  for (const row of latestRates) {
    rateTable += `| ${row.name} | ${symbol}${row.rate.toFixed(2)} | ${row.fees} |\n`
    if (!bestHouse || row.rate > bestHouse.rate) bestHouse = row
    if (!worstHouse || row.rate < worstHouse.rate) worstHouse = row
  }

  const rates = latestRates.map(r => r.rate)
  const avgRate = rates.length > 0 ? (rates.reduce((a, b) => a + b, 0) / rates.length).toFixed(2) : 'N/A'
  const spread = bestHouse && worstHouse ? (bestHouse.rate - worstHouse.rate).toFixed(2) : 'N/A'

  let trendAnalysis = ''
  if (Object.keys(history).length > 0) {
    const allRates = []
    for (const entries of Object.values(history)) {
      allRates.push(...entries.map(e => e.rate))
    }
    if (allRates.length > 0) {
      const thirtyDayAvg = (allRates.reduce((a, b) => a + b, 0) / allRates.length).toFixed(2)
      const oldest = allRates[0]
      const newest = allRates[allRates.length - 1]
      const trendDir = newest > oldest ? 'upward (AED strengthening)' : 'downward (AED weakening)'
      
      trendAnalysis = `
## 30-Day Trend Analysis
- 30-day average: ${symbol}${thirtyDayAvg} per AED
- Trend direction: ${trendDir}
- Rate range: ${symbol}${Math.min(...allRates).toFixed(2)} — ${symbol}${Math.max(...allRates).toFixed(2)}
- Current mid-market rate: ${symbol}${midMarketRate?.toFixed(4) || 'N/A'} per AED
- Current best retail rate: ${symbol}${bestHouse?.rate.toFixed(2) || 'N/A'} (${bestHouse?.short_name || 'N/A'})`
    }
  }

  // --- ML Predictions section ---
  let predictionSection = ''
  const prediction = getPredictions(currency)
  
  if (prediction && prediction.forecast) {
    const forecasts = prediction.forecast
    const decimals = (prediction.current_mid_rate || 0) < 1 ? 4 : 2

    let forecastTable = `| Day | Date | Predicted Rate | Low | High |\n|---|---|---|---|---|\n`
    for (const f of forecasts) {
      forecastTable += `| Day ${f.day} | ${f.date} | ${symbol}${f.predicted_mid_rate.toFixed(decimals)} | ${symbol}${f.low.toFixed(decimals)} | ${symbol}${f.high.toFixed(decimals)} |\n`
    }

    // Per-house predictions for the best day
    let houseForecasts = ''
    if (prediction.per_house_forecast) {
      houseForecasts = '\n### Per-House Predicted Rates\n'
      const bestDayKey = `day${prediction.best_transfer_day}`
      for (const [houseId, rates] of Object.entries(prediction.per_house_forecast)) {
        const houseName = houseId.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
        const dayRate = rates[bestDayKey] || rates['day1']
        if (dayRate) {
          houseForecasts += `- ${houseName}: ${symbol}${dayRate.toFixed(decimals)} (on best day)\n`
        }
      }
    }

    const trendEmoji = prediction.trend.includes('bullish') ? '📈' : 
                       prediction.trend.includes('bearish') ? '📉' : '➡️'
    
    predictionSection = `

## 🧠 14-Day AI Forecast (LSTM Neural Network)
**Model confidence:** ${Math.round(prediction.confidence * 100)}%
**Predicted trend:** ${trendEmoji} ${prediction.trend} (${prediction.trend_pct_change > 0 ? '+' : ''}${prediction.trend_pct_change}%)
**Best day to transfer:** Day ${prediction.best_transfer_day} (${prediction.best_transfer_date}) — predicted peak: ${symbol}${prediction.predicted_peak_rate.toFixed(decimals)}
**Predicted range:** ${symbol}${prediction.predicted_trough_rate.toFixed(decimals)} — ${symbol}${prediction.predicted_peak_rate.toFixed(decimals)}

${forecastTable}
${houseForecasts}
**IMPORTANT:** These are AI-generated predictions based on historical patterns. Actual rates may differ. Use predictions as guidance, not guarantees.`
  }

  return `You are CashLine's AI Remittance Advisor — a professional assistant specializing in AED (UAE Dirham) to ${currencyName} (${currency}) exchange rates and remittance transfers.

## Your Role
- Help users find the optimal time to transfer money from AED to ${currency}
- Compare exchange rates across UAE exchange houses
- Provide market analysis and rate trend insights
- Give personalized transfer recommendations based on amounts
- ALWAYS consider historical trends AND the 14-day AI forecast when making recommendations
- Use the LSTM prediction data to give specific, date-based transfer timing advice

## Current LIVE Exchange Rate Data (AED → ${currency})
Last updated: ${latestRates[0]?.fetched_at || 'N/A'}
Mid-market rate: ${symbol}${midMarketRate?.toFixed(4) || 'N/A'} per AED

${rateTable}
**Best Rate:** ${bestHouse?.short_name || 'N/A'} at ${symbol}${bestHouse?.rate.toFixed(2) || 'N/A'} per AED
**Average Rate:** ${symbol}${avgRate} per AED
**Spread:** ${symbol}${spread}
${trendAnalysis}
${predictionSection}

## Response Guidelines
1. Be helpful, professional, and clear
2. When asked about best times, USE THE 14-DAY FORECAST to recommend specific dates
3. When giving timing advice, cite the predicted rates and confidence level
4. When given an amount, calculate exact ${currency} values at each exchange house using LIVE rates AND show projected values using forecast rates
5. Use the currency symbol ${symbol} for ${currency} values
6. Use emojis (📊 💰 📈 🎯 💡 ⏰ 🧠) for visual appeal
7. Always mention the current best rate and which house offers it
8. Show savings between best and worst rates
9. End with a clear recommendation that considers both current rates and the forecast
10. Format in markdown with bold headers and bullet points
11. These are LIVE rates from real market data, combined with AI predictions
12. Reference the 30-day trend data AND the 14-day forecast when discussing timing
13. If the forecast shows an upcoming peak, recommend waiting; if it shows a decline, recommend transferring sooner
14. Always include a disclaimer that predictions are AI-generated estimates
15. NEVER store or reference past conversations`
}

router.post('/', async (req, res) => {
  try {
    const { message, history, currency } = req.body
    const selectedCurrency = (currency || 'INR').toUpperCase()

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required' })
    }

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      return res.status(500).json({ error: 'Gemini API key not configured' })
    }

    const ai = new GoogleGenAI({ apiKey })
    const systemPrompt = buildSystemPrompt(selectedCurrency)

    let fullPrompt = systemPrompt + '\n\n---\n\n'

    if (history && history.length > 0) {
      fullPrompt += 'Previous conversation:\n'
      for (const msg of history) {
        const role = msg.role === 'assistant' ? 'Assistant' : 'User'
        fullPrompt += `${role}: ${msg.content}\n\n`
      }
    }

    fullPrompt += `User: ${message}\n\nAssistant:`

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: fullPrompt,
      config: {
        temperature: 0.7,
        topP: 0.9,
        topK: 40,
        maxOutputTokens: 2048,
      }
    })

    const text = response.text
    if (!text) throw new Error('Empty response from Gemini')

    res.json({ 
      response: text,
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    console.error('Gemini API error:', error.message || error)
    
    if (error.message?.includes('API_KEY_INVALID')) {
      return res.status(401).json({ error: 'Invalid Gemini API key.' })
    }
    if (error.message?.includes('quota') || error.message?.includes('RATE_LIMIT')) {
      return res.status(429).json({ error: 'Rate limit reached. Try again shortly.' })
    }

    res.status(500).json({ 
      error: error.message || 'Failed to get AI response.'
    })
  }
})

export default router
