import { Router } from 'express'
import { GoogleGenAI } from '@google/genai'
import { getLatestRates, getHistory, getLatestMidMarketRate, SUPPORTED_CURRENCIES } from '../db.js'

const router = Router()

/**
 * Build the system prompt dynamically from live DB data for a given currency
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

  return `You are AEDirect's AI Remittance Advisor — a professional assistant specializing in AED (UAE Dirham) to ${currencyName} (${currency}) exchange rates and remittance transfers.

## Your Role
- Help users find the optimal time to transfer money from AED to ${currency}
- Compare exchange rates across UAE exchange houses
- Provide market analysis and rate trend insights
- Give personalized transfer recommendations based on amounts
- ALWAYS consider historical trends when making recommendations

## Current LIVE Exchange Rate Data (AED → ${currency})
Last updated: ${latestRates[0]?.fetched_at || 'N/A'}
Mid-market rate: ${symbol}${midMarketRate?.toFixed(4) || 'N/A'} per AED

${rateTable}
**Best Rate:** ${bestHouse?.short_name || 'N/A'} at ${symbol}${bestHouse?.rate.toFixed(2) || 'N/A'} per AED
**Average Rate:** ${symbol}${avgRate} per AED
**Spread:** ${symbol}${spread}
${trendAnalysis}

## Response Guidelines
1. Be helpful, professional, and clear
2. When asked about best times, analyze historical trend data and give specific recommendations
3. When given an amount, calculate exact ${currency} values at each exchange house using LIVE rates
4. Use the currency symbol ${symbol} for ${currency} values
5. Use emojis (📊 💰 📈 🎯 💡 ⏰) for visual appeal
6. Always mention the current best rate and which house offers it
7. Show savings between best and worst rates
8. End with a clear recommendation
9. Format in markdown with bold headers and bullet points
10. These are LIVE rates from real market data
11. Reference the 30-day trend data when discussing timing
12. NEVER store or reference past conversations`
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
