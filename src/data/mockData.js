// Mock exchange rate data for Phase 1
// Simulates realistic AED to INR rates across UAE exchange houses

const BASE_RATE = 22.65; // Approximate current AED to INR rate

function generateHistoricalData(days, baseRate, volatility = 0.15) {
  const data = [];
  let rate = baseRate - (volatility * 2);
  const now = Date.now();
  for (let i = days; i >= 0; i--) {
    rate += (Math.random() - 0.48) * volatility;
    rate = Math.max(baseRate - 1.5, Math.min(baseRate + 1.5, rate));
    data.push({
      date: new Date(now - i * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      rate: parseFloat(rate.toFixed(4))
    });
  }
  return data;
}

function generateSparklineData(days = 30, baseRate = BASE_RATE, seed = 0) {
  const data = [];
  let rate = baseRate + (seed * 0.1 - 0.3);
  for (let i = 0; i < days; i++) {
    rate += (Math.random() - 0.48) * 0.08;
    rate = Math.max(baseRate - 0.8, Math.min(baseRate + 0.8, rate));
    data.push(parseFloat(rate.toFixed(4)));
  }
  return data;
}

export const exchangeHouses = [
  {
    id: 'al-ansari',
    name: 'Al Ansari Exchange',
    shortName: 'Al Ansari',
    logo: '/logos/al-ansari.svg',
    color: '#e63946',
    currentRate: 22.78,
    previousRate: 22.72,
    sparkline: generateSparklineData(30, 22.78, 1),
    url: 'https://www.alansariexchange.com',
    lastUpdated: '2 min ago',
    spread: 0.12,
    rating: 4.5,
    fees: 'Free transfers above AED 1,000'
  },
  {
    id: 'uae-exchange',
    name: 'UAE Exchange (Unimoni)',
    shortName: 'Unimoni',
    logo: '/logos/uae-exchange.svg',
    color: '#1d3557',
    currentRate: 22.82,
    previousRate: 22.79,
    sparkline: generateSparklineData(30, 22.82, 2),
    url: 'https://www.unimoni.com',
    lastUpdated: '1 min ago',
    spread: 0.10,
    rating: 4.6,
    fees: 'No fees on online transfers'
  },
  {
    id: 'al-rostamani',
    name: 'Al Rostamani International Exchange',
    shortName: 'Al Rostamani',
    logo: '/logos/al-rostamani.svg',
    color: '#457b9d',
    currentRate: 22.70,
    previousRate: 22.74,
    sparkline: generateSparklineData(30, 22.70, 3),
    url: 'https://www.alrostamaniexchange.com',
    lastUpdated: '5 min ago',
    spread: 0.15,
    rating: 4.3,
    fees: 'AED 5 per transaction'
  },
  {
    id: 'lulu-exchange',
    name: 'Lulu Exchange',
    shortName: 'Lulu',
    logo: '/logos/lulu-exchange.svg',
    color: '#2a9d8f',
    currentRate: 22.75,
    previousRate: 22.71,
    sparkline: generateSparklineData(30, 22.75, 4),
    url: 'https://www.luluexchange.com',
    lastUpdated: '3 min ago',
    spread: 0.11,
    rating: 4.4,
    fees: 'Free for loyalty members'
  },
  {
    id: 'al-fardan',
    name: 'Al Fardan Exchange',
    shortName: 'Al Fardan',
    logo: '/logos/al-fardan.svg',
    color: '#e9c46a',
    currentRate: 22.68,
    previousRate: 22.65,
    sparkline: generateSparklineData(30, 22.68, 5),
    url: 'https://www.alfardanexchange.com',
    lastUpdated: '4 min ago',
    spread: 0.14,
    rating: 4.2,
    fees: 'Premium rates for large amounts'
  },
  {
    id: 'wall-street',
    name: 'Wall Street Exchange',
    shortName: 'Wall Street',
    logo: '/logos/wall-street.svg',
    color: '#f4a261',
    currentRate: 22.73,
    previousRate: 22.76,
    sparkline: generateSparklineData(30, 22.73, 6),
    url: 'https://www.wallstreetexchange.ae',
    lastUpdated: '1 min ago',
    spread: 0.13,
    rating: 4.1,
    fees: 'AED 3 service charge'
  },
  {
    id: 'orient-exchange',
    name: 'Orient Exchange',
    shortName: 'Orient',
    logo: '/logos/orient-exchange.svg',
    color: '#264653',
    currentRate: 22.71,
    previousRate: 22.69,
    sparkline: generateSparklineData(30, 22.71, 7),
    url: 'https://www.orientexchange.com',
    lastUpdated: '6 min ago',
    spread: 0.16,
    rating: 4.0,
    fees: 'Free first transfer'
  },
  {
    id: 'city-exchange',
    name: 'City Exchange',
    shortName: 'City',
    logo: '/logos/city-exchange.svg',
    color: '#e76f51',
    currentRate: 22.66,
    previousRate: 22.63,
    sparkline: generateSparklineData(30, 22.66, 8),
    url: 'https://www.cityexchange.ae',
    lastUpdated: '8 min ago',
    spread: 0.18,
    rating: 3.9,
    fees: 'Varies by amount'
  }
];

// Sort by best rate (highest INR per AED = best for sender)
export const sortedByRate = [...exchangeHouses].sort((a, b) => b.currentRate - a.currentRate);
export const bestExchangeHouse = sortedByRate[0];

// Historical data for detailed view
export const historicalRates = exchangeHouses.reduce((acc, house) => {
  acc[house.id] = generateHistoricalData(365, house.currentRate);
  return acc;
}, {});

// Market summary stats
export const marketSummary = {
  averageRate: parseFloat(
    (exchangeHouses.reduce((sum, h) => sum + h.currentRate, 0) / exchangeHouses.length).toFixed(4)
  ),
  highestRate: Math.max(...exchangeHouses.map(h => h.currentRate)),
  lowestRate: Math.min(...exchangeHouses.map(h => h.currentRate)),
  totalHouses: exchangeHouses.length,
  lastGlobalUpdate: '1 min ago'
};

// Mock chatbot responses
export const chatbotResponses = {
  greeting: `Hello! 👋 I'm your AI Remittance Advisor. I analyze exchange rates, market trends, and economic indicators to help you find the best time to transfer money from AED to INR.

Here's what I can help you with:
• **Best time to transfer** — I'll analyze trends and tell you when rates are most favorable
• **Rate comparison** — Compare current rates across all exchange houses
• **Market analysis** — Get insights on INR/AED market trends
• **Transfer recommendations** — Personalized advice based on your amount

Just ask me anything about your remittance needs!`,

  bestTime: `📊 **Analysis: Best Time to Transfer**

Based on my analysis of exchange rate trends over the past 5 years and current market conditions:

**Current Market Status:** The AED-INR rate is currently at **22.82 INR** (Unimoni — best rate).

📈 **Trend Analysis:**
• The INR has been gradually weakening against the AED over the past quarter
• Historical patterns show rates tend to peak in **mid-month** (around the 15th-20th)
• Seasonal analysis indicates **March-April** and **October-November** typically offer better rates

🎯 **My Recommendation:**
The current rate of 22.82 is **above the 30-day average** of 22.71. This is a **favorable time** to transfer.

⏰ **Optimal Window:** Transfer within the next **3-5 days** before the expected micro-correction.

*Note: This analysis is based on simulated data for demonstration purposes.*`,

  amount: (amount) => `💰 **Transfer Analysis for AED ${amount.toLocaleString()}**

At the current best rate of **22.82 INR/AED** (Unimoni):
• You would receive: **₹${(amount * 22.82).toLocaleString(undefined, {maximumFractionDigits: 2})}**

Comparison across exchange houses:
| Exchange House | Rate | You Receive |
|---|---|---|
| Unimoni | 22.82 | ₹${(amount * 22.82).toLocaleString(undefined, {maximumFractionDigits: 2})} |
| Al Ansari | 22.78 | ₹${(amount * 22.78).toLocaleString(undefined, {maximumFractionDigits: 2})} |
| Lulu Exchange | 22.75 | ₹${(amount * 22.75).toLocaleString(undefined, {maximumFractionDigits: 2})} |

💡 **Savings by choosing the best rate:**
You save **₹${((22.82 - 22.66) * amount).toFixed(2)}** compared to the lowest rate (City Exchange at 22.66).

📅 **If you wait 1 week** (projected rate: ~22.78):
You might receive: ~₹${(amount * 22.78).toLocaleString(undefined, {maximumFractionDigits: 2})} — a potential difference of ₹${(amount * 0.04).toFixed(2)}.

🎯 **Verdict:** Transfer **now** at Unimoni for the best value.`,

  compare: `📊 **Current Rate Comparison (AED → INR)**

| Rank | Exchange House | Rate | Change |
|---|---|---|---|
| 🥇 | UAE Exchange (Unimoni) | 22.82 | +0.03 ↑ |
| 🥈 | Al Ansari Exchange | 22.78 | +0.06 ↑ |
| 🥉 | Lulu Exchange | 22.75 | +0.04 ↑ |
| 4 | Wall Street Exchange | 22.73 | -0.03 ↓ |
| 5 | Orient Exchange | 22.71 | +0.02 ↑ |
| 6 | Al Rostamani Exchange | 22.70 | -0.04 ↓ |
| 7 | Al Fardan Exchange | 22.68 | +0.03 ↑ |
| 8 | City Exchange | 22.66 | +0.03 ↑ |

**Spread:** 0.16 INR (difference between best and worst rate)
**Average:** 22.73 INR per AED

💡 *For AED 10,000 transfer, the best-vs-worst difference is ₹1,600*`,

  fallback: `I understand you're asking about remittance transfers. Let me help you with that!

Here are some things I can assist with:
• **"When is the best time to transfer?"** — I'll analyze market trends
• **"Compare rates"** — See all exchange house rates side by side
• **"I want to transfer AED [amount]"** — Get a detailed transfer analysis
• **"Market outlook"** — Current market conditions and predictions

What would you like to know? 😊`,

  marketOutlook: `🌍 **Market Outlook: AED to INR**

**Current Situation:**
The Indian Rupee has shown mixed signals against the AED in recent weeks. The RBI's monetary policy stance and India's trade deficit figures are key drivers.

**Key Factors:**
📌 **RBI Policy** — The Reserve Bank of India's recent rate decision is expected to support INR stability
📌 **Oil Prices** — Rising crude oil prices typically weaken INR (India is a net importer)
📌 **US Fed** — Dollar strength indirectly impacts AED-INR through the peg
📌 **Remittance Flows** — Strong remittance inflows to India provide INR support

**5-Year Trend:**
The AED-INR rate has gradually increased from ~20.5 in 2021 to ~22.8 in 2026, reflecting INR depreciation at roughly 2-3% annually.

**Short-term Forecast (Next 30 days):**
• Expected range: 22.60 — 23.00
• Most likely direction: Slight upward (favorable for AED holders)
• Confidence: Medium

🎯 **Bottom Line:** Current rates are relatively favorable. If you need to transfer regularly, consider splitting into multiple smaller transfers to average out rate fluctuations.`
};
