// Mock exchange rate data — multi-currency support
// Simulates realistic AED → X rates across UAE exchange houses
// Each house has unique rates and sparkline fluctuations per currency

// Base mid-market rates for AED → currency (approximate real-world rates)
const BASE_RATES = {
  INR: 22.65,
  PKR: 76.30,
  PHP: 15.35,
  BDT: 30.10,
  LKR: 81.50,
  NPR: 36.25,
  EGP: 13.50,
  EUR: 0.25,
  GBP: 0.21,
  USD: 0.2723,
};

// Spread percentages for each house (negative = customer gets less)
const HOUSE_SPREADS = {
  'uae-exchange': -0.003,
  'al-ansari': -0.009,
  'lulu-exchange': -0.014,
  'wall-street': -0.018,
  'orient-exchange': -0.022,
  'al-rostamani': -0.026,
  'al-fardan': -0.031,
  'city-exchange': -0.036,
};

// Simple seeded pseudo-random number generator for deterministic data
function seededRandom(seed) {
  let s = Math.floor(seed) % 233280;
  if (s <= 0) s += 233280;
  return function () {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function generateHistoricalData(days, baseRate, volatility = 0.15) {
  const data = [];
  let rate = baseRate - volatility * 2;
  const now = Date.now();
  for (let i = days; i >= 0; i--) {
    rate += (Math.random() - 0.48) * volatility;
    rate = Math.max(baseRate - 1.5, Math.min(baseRate + 1.5, rate));
    data.push({
      date: new Date(now - i * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0],
      rate: parseFloat(rate.toFixed(baseRate < 1 ? 6 : 4)),
    });
  }
  return data;
}

/**
 * Generate sparkline data with unique per-house-per-currency patterns
 * Uses a seed based on houseIndex + currency for deterministic but varied results
 */
function generateSparklineData(
  days = 30,
  baseRate,
  houseIndex = 0,
  currencyCode = 'INR'
) {
  // Create a unique seed from house index + currency chars
  const currSeed =
    currencyCode.charCodeAt(0) * 7 + currencyCode.charCodeAt(1) * 13;
  const seed = (houseIndex + 1) * 1000 + currSeed;
  const rng = seededRandom(seed);

  // Per-house unique characteristics
  const volatility = baseRate * 0.0003 * (0.6 + rng() * 0.8);
  const driftBias = (rng() - 0.5) * volatility * 0.4;
  const phaseShift = rng() * Math.PI * 2;
  const wavePeriod = 15 + Math.floor(rng() * 30);
  const waveAmp = volatility * (0.3 + rng() * 0.6);

  const data = [];
  let rate = baseRate + (rng() - 0.5) * baseRate * 0.004;

  for (let i = 0; i < days; i++) {
    const wave = Math.sin((2 * Math.PI * i) / wavePeriod + phaseShift) * waveAmp;
    const noise = (rng() - 0.5) * volatility;
    const meanReversion = (baseRate - rate) * (0.02 + rng() * 0.04);
    rate += meanReversion + noise + driftBias * 0.1 + wave * 0.15;

    // Clamp to realistic bounds
    const lower = baseRate * 0.996;
    const upper = baseRate * 1.004;
    if (rate < lower) rate = lower + rng() * volatility;
    if (rate > upper) rate = upper - rng() * volatility;

    data.push(parseFloat(rate.toFixed(baseRate < 1 ? 6 : 4)));
  }
  return data;
}

// Exchange house definitions with per-currency rate generation
const HOUSE_DEFS = [
  {
    id: 'al-ansari',
    name: 'Al Ansari Exchange',
    shortName: 'Al Ansari',
    logo: '/logos/al-ansari.svg',
    color: '#e63946',
    url: 'https://www.alansariexchange.com',
    rating: 4.5,
    fees: 'Free transfers above AED 1,000',
    houseIndex: 0,
  },
  {
    id: 'uae-exchange',
    name: 'UAE Exchange (Unimoni)',
    shortName: 'Unimoni',
    logo: '/logos/uae-exchange.svg',
    color: '#1d3557',
    url: 'https://www.unimoni.com',
    rating: 4.6,
    fees: 'No fees on online transfers',
    houseIndex: 1,
  },
  {
    id: 'al-rostamani',
    name: 'Al Rostamani International Exchange',
    shortName: 'Al Rostamani',
    logo: '/logos/al-rostamani.svg',
    color: '#457b9d',
    url: 'https://www.alrostamaniexchange.com',
    rating: 4.3,
    fees: 'AED 5 per transaction',
    houseIndex: 2,
  },
  {
    id: 'lulu-exchange',
    name: 'Lulu Exchange',
    shortName: 'Lulu',
    logo: '/logos/lulu-exchange.svg',
    color: '#2a9d8f',
    url: 'https://www.luluexchange.com',
    rating: 4.4,
    fees: 'Free for loyalty members',
    houseIndex: 3,
  },
  {
    id: 'al-fardan',
    name: 'Al Fardan Exchange',
    shortName: 'Al Fardan',
    logo: '/logos/al-fardan.svg',
    color: '#e9c46a',
    url: 'https://www.alfardanexchange.com',
    rating: 4.2,
    fees: 'Premium rates for large amounts',
    houseIndex: 4,
  },
  {
    id: 'wall-street',
    name: 'Wall Street Exchange',
    shortName: 'Wall Street',
    logo: '/logos/wall-street.svg',
    color: '#f4a261',
    url: 'https://www.wallstreetexchange.ae',
    rating: 4.1,
    fees: 'AED 3 service charge',
    houseIndex: 5,
  },
  {
    id: 'orient-exchange',
    name: 'Orient Exchange',
    shortName: 'Orient',
    logo: '/logos/orient-exchange.svg',
    color: '#264653',
    url: 'https://www.orientexchange.com',
    rating: 4.0,
    fees: 'Free first transfer',
    houseIndex: 6,
  },
  {
    id: 'city-exchange',
    name: 'City Exchange',
    shortName: 'City',
    logo: '/logos/city-exchange.svg',
    color: '#e76f51',
    url: 'https://www.cityexchange.ae',
    rating: 3.9,
    fees: 'Varies by amount',
    houseIndex: 7,
  },
];

/**
 * Build exchange house data for a given currency, with unique rates per house.
 */
function buildExchangeHousesForCurrency(currency) {
  const baseRate = BASE_RATES[currency] || 22.65;

  return HOUSE_DEFS.map((house) => {
    const spread = HOUSE_SPREADS[house.id] || -0.01;
    // Per-currency spread variation (mirrors server applySpread logic)
    let hash = 0;
    const key = house.id + ':' + currency;
    for (let i = 0; i < key.length; i++) {
      hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
    }
    const currencyOffset = (hash % 2400) / 100000;
    const adjustedSpread = spread + currencyOffset;

    const rng = seededRandom(
      (house.houseIndex + 1) * 100 +
        currency.charCodeAt(0) * 3 +
        currency.charCodeAt(1) * 7
    );
    const microOffset = (rng() - 0.5) * baseRate * 0.001;
    const decimals = baseRate < 1 ? 6 : 4;
    const currentRate = parseFloat(
      (baseRate * (1 + adjustedSpread) + microOffset).toFixed(decimals)
    );

    // Previous rate differs slightly per house
    const prevDelta = (rng() - 0.5) * baseRate * 0.002;
    const previousRate = parseFloat((currentRate + prevDelta).toFixed(decimals));

    return {
      ...house,
      currentRate,
      previousRate,
      sparkline: generateSparklineData(
        30,
        currentRate,
        house.houseIndex,
        currency
      ),
      lastUpdated: `${Math.floor(rng() * 8) + 1} min ago`,
      spread: parseFloat(Math.abs(spread * 100).toFixed(2)),
    };
  });
}

// Default export for INR (backward compatibility)
export const exchangeHouses = buildExchangeHousesForCurrency('INR');

// Sort by best rate (highest = best for sender)
export const sortedByRate = [...exchangeHouses].sort(
  (a, b) => b.currentRate - a.currentRate
);
export const bestExchangeHouse = sortedByRate[0];

// Historical data for detailed view
export const historicalRates = exchangeHouses.reduce((acc, house) => {
  acc[house.id] = generateHistoricalData(365, house.currentRate);
  return acc;
}, {});

// Market summary stats
export const marketSummary = {
  averageRate: parseFloat(
    (
      exchangeHouses.reduce((sum, h) => sum + h.currentRate, 0) /
      exchangeHouses.length
    ).toFixed(6)
  ),
  highestRate: Math.max(...exchangeHouses.map((h) => h.currentRate)),
  lowestRate: Math.min(...exchangeHouses.map((h) => h.currentRate)),
  totalHouses: exchangeHouses.length,
  lastGlobalUpdate: '1 min ago',
};

/**
 * Get exchange house data for any supported currency.
 * Returns { exchangeHouses, sortedByRate, bestExchangeHouse, marketSummary }
 */
export function getExchangeDataForCurrency(currency = 'INR') {
  const houses = buildExchangeHousesForCurrency(currency);
  const sorted = [...houses].sort((a, b) => b.currentRate - a.currentRate);
  const best = sorted[0];
  const rates = houses.map((h) => h.currentRate);

  return {
    exchangeHouses: houses,
    sortedByRate: sorted,
    bestExchangeHouse: best,
    marketSummary: {
      averageRate: parseFloat(
        (rates.reduce((a, b) => a + b, 0) / rates.length).toFixed(4)
      ),
      highestRate: Math.max(...rates),
      lowestRate: Math.min(...rates),
      totalHouses: rates.length,
      lastGlobalUpdate: '1 min ago',
    },
  };
}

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
• You would receive: **₹${(amount * 22.82).toLocaleString(undefined, { maximumFractionDigits: 2 })}**

Comparison across exchange houses:
| Exchange House | Rate | You Receive |
|---|---|---|
| Unimoni | 22.82 | ₹${(amount * 22.82).toLocaleString(undefined, { maximumFractionDigits: 2 })} |
| Al Ansari | 22.78 | ₹${(amount * 22.78).toLocaleString(undefined, { maximumFractionDigits: 2 })} |
| Lulu Exchange | 22.75 | ₹${(amount * 22.75).toLocaleString(undefined, { maximumFractionDigits: 2 })} |

💡 **Savings by choosing the best rate:**
You save **₹${((22.82 - 22.66) * amount).toFixed(2)}** compared to the lowest rate (City Exchange at 22.66).

📅 **If you wait 1 week** (projected rate: ~22.78):
You might receive: ~₹${(amount * 22.78).toLocaleString(undefined, { maximumFractionDigits: 2 })} — a potential difference of ₹${(amount * 0.04).toFixed(2)}.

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

🎯 **Bottom Line:** Current rates are relatively favorable. If you need to transfer regularly, consider splitting into multiple smaller transfers to average out rate fluctuations.`,
};
