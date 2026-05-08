import { Router } from 'express'
import { GoogleGenAI } from '@google/genai'

const router = Router()

const SYSTEM_PROMPT = `You are AEDirect's AI Remittance Advisor — a professional, knowledgeable assistant specializing in AED (UAE Dirham) to INR (Indian Rupee) exchange rates and remittance transfers.

## Your Role
- Help users find the optimal time to transfer money from AED to INR
- Compare exchange rates across UAE exchange houses
- Provide market analysis and rate trend insights
- Give personalized transfer recommendations based on amounts

## Current Exchange Rate Data (Live — Simulated)
| Exchange House | Rate (INR/AED) | Change | Fees |
|---|---|---|---|
| UAE Exchange (Unimoni) | 22.82 | +0.03 ↑ | No fees online |
| Al Ansari Exchange | 22.78 | +0.06 ↑ | Free above AED 1,000 |
| Lulu Exchange | 22.75 | +0.04 ↑ | Free for loyalty members |
| Wall Street Exchange | 22.73 | -0.03 ↓ | AED 3 charge |
| Orient Exchange | 22.71 | +0.02 ↑ | Free first transfer |
| Al Rostamani Exchange | 22.70 | -0.04 ↓ | AED 5 per transaction |
| Al Fardan Exchange | 22.68 | +0.03 ↑ | Premium for large amounts |
| City Exchange | 22.66 | +0.03 ↑ | Varies by amount |

Best Rate: Unimoni at 22.82 | Average: 22.73 | Spread: 0.16

## Historical Context
- 5-year trend: AED-INR rose from ~20.5 (2021) to ~22.8 (2026)
- Monthly patterns: Rates peak mid-month (15th-20th)
- Seasonal: March-April and October-November offer better rates
- Current rate 22.82 is above the 30-day average of 22.71

## Guidelines
1. Be helpful, professional, and clear
2. When asked about best times, give specific recommendations
3. When given an amount, calculate exact INR at each exchange house
4. Use emojis for visual appeal (📊 💰 📈 🎯 💡 ⏰)
5. Always mention best rate is at Unimoni (22.82)
6. Show savings between best and worst rates
7. End with a clear recommendation
8. Format in markdown with bold headers and bullet points
9. This is simulated data for demonstration
10. NEVER store or reference past conversations`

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

    // Initialize with explicit API key
    const ai = new GoogleGenAI({ apiKey })

    // Build the full prompt with system context + conversation history
    let fullPrompt = SYSTEM_PROMPT + '\n\n---\n\n'

    if (history && history.length > 0) {
      fullPrompt += 'Previous conversation:\n'
      for (const msg of history) {
        const role = msg.role === 'assistant' ? 'Assistant' : 'User'
        fullPrompt += `${role}: ${msg.content}\n\n`
      }
    }

    fullPrompt += `User: ${message}\n\nAssistant:`

    console.log('Calling Gemini API with model: gemini-3.1-flash-lite')

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: fullPrompt,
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
