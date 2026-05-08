import { Router } from 'express'
import { GoogleGenAI } from '@google/genai'
import { getLatestRates, getHistory, getLatestMidMarketRate } from '../db.js'

const router = Router()

/**
 * Build the system prompt dynamically from live DB data
 */
function buildSystemPrompt() {
  const latestRates = getLatestRates()
  const history = getHistory(30)
  const midMarketRate = getLatestMidMarketRate()

  // Build rate table
  let rateTable = '| Exchange House | Rate (INR/AED) | Fees |\n|---|---|---|\n'
  let bestHouse = null
  let worstHouse = null

  for (const row of latestRates) {
    rateTable += `| ${row.name} | ${row.rate.toFixed(2)} | ${row.fees} |\n`
    if (!bestHouse || row.rate > bestHouse.rate) bestHouse = row
    if (!worstHouse || row.rate < worstHouse.rate) worstHouse = row
  }

  const rates = latestRates.map(r => r.rate)
  const avgRate = rates.length > 0 ? (rates.reduce((a, b) => a + b, 0) / rates.length).toFixed(2) : 'N/A'
  const spread = bestHouse && worstHouse ? (bestHouse.rate - worstHouse.rate).toFixed(2) : 'N/A'

  // Build trend analysis from historical data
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
      const trendDir = newest > oldest ? 'upward (INR weakening against AED)' : 'downward (INR strengthening against AED)'
      
      trendAnalysis = `
## 30-Day Trend Analysis (from stored historical data)
- 30-day average rate: ${thirtyDayAvg} INR/AED
- Trend direction: ${trendDir}
- Rate range: ${Math.min(...allRates).toFixed(2)} — ${Math.max(...allRates).toFixed(2)}
- Current mid-market rate: ${midMarketRate?.toFixed(4) || 'N/A'} INR/AED
- Current best retail rate: ${bestHouse?.rate.toFixed(2) || 'N/A'} (${bestHouse?.short_name || 'N/A'})`
    }
  }

  return `You are AEDirect's AI Remittance Advisor — a professional, knowledgeable assistant specializing in AED (UAE Dirham) to INR (Indian Rupee) exchange rates and remittance transfers.

## Your Role
- Help users find the optimal time to transfer money from AED to INR
- Compare exchange rates across UAE exchange houses
- Provide market analysis and rate trend insights
- Give personalized transfer recommendations based on amounts
- ALWAYS consider historical trends when making recommendations

## Current LIVE Exchange Rate Data
Last updated: ${latestRates[0]?.fetched_at || 'N/A'}
Mid-market rate: ${midMarketRate?.toFixed(4) || 'N/A'} INR/AED

${rateTable}
**Best Rate:** ${bestHouse?.short_name || 'N/A'} at ${bestHouse?.rate.toFixed(2) || 'N/A'} INR/AED
**Average Rate:** ${avgRate} INR/AED
**Spread:** ${spread} INR
${trendAnalysis}

## Key Economic Factors
- RBI monetary policy decisions
- India's trade deficit and current account balance
- Global crude oil prices (India is a net importer)
- US Federal Reserve rate decisions (AED is pegged to USD)
- Seasonal remittance flow patterns (festivals, academic year)
- Monthly patterns: Rates tend to peak mid-month (15th-20th)
- Seasonal patterns: March-April and October-November typically offer better rates

## Response Guidelines
1. Be helpful, professional, and clear
2. When asked about best times, analyze the historical trend data and give specific recommendations
3. When given an amount, calculate exact INR values at each exchange house using the LIVE rates above
4. Use tables, bullet points, and emojis (📊 💰 📈 🎯 💡 ⏰)
5. Always mention the current best rate and which house offers it
6. Show savings between best and worst rates for amount comparisons
7. End with a clear recommendation
8. Format in markdown with bold headers and bullet points
9. These are LIVE rates from real market data — present them confidently
10. When discussing trends, reference the 30-day historical data provided above
11. NEVER store or reference past conversations — each message is independent`
}

router.post('/', async (req, res) => {
  try {
    const { message, history } = req.body

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required' })
    }

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      return res.status(500).json({ error: 'Gemini API key not configured' })
    }

    const ai = new GoogleGenAI({ apiKey })

    // Build dynamic system prompt with live data
    const systemPrompt = buildSystemPrompt()

    // Build conversation contents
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

    if (!text) {
      throw new Error('Empty response from Gemini')
    }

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
