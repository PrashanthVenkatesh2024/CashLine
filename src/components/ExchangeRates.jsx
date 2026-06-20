import { useState, useEffect, useMemo, useCallback } from 'react'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip
} from 'chart.js'
import { getExchangeDataForCurrency } from '../data/mockData.js'
import './ExchangeRates.css'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip)

const REFRESH_INTERVAL = 60 * 1000  // Refresh UI every 60 seconds

function MiniChart({ data, color, isPositive }) {
  const chartData = useMemo(() => ({
    labels: data.map((_, i) => i),
    datasets: [{
      data: data,
      borderColor: isPositive ? '#10b981' : '#ef4444',
      backgroundColor: (ctx) => {
        if (!ctx.chart?.chartArea) return 'transparent'
        const gradient = ctx.chart.ctx.createLinearGradient(
          0, ctx.chart.chartArea.top, 0, ctx.chart.chartArea.bottom
        )
        if (isPositive) {
          gradient.addColorStop(0, 'rgba(16, 185, 129, 0.15)')
          gradient.addColorStop(1, 'rgba(16, 185, 129, 0)')
        } else {
          gradient.addColorStop(0, 'rgba(239, 68, 68, 0.15)')
          gradient.addColorStop(1, 'rgba(239, 68, 68, 0)')
        }
        return gradient
      },
      fill: true,
      borderWidth: 1.5,
      pointRadius: 0,
      tension: 0.4
    }]
  }), [data, isPositive])

  const options = useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      tooltip: { enabled: false },
      legend: { display: false }
    },
    scales: {
      x: { display: false },
      y: { display: false }
    },
    elements: {
      line: { borderCapStyle: 'round' }
    }
  }), [])

  return (
    <div className="mini-chart">
      <Line data={chartData} options={options} />
    </div>
  )
}

// Adaptive decimal formatting: 4 decimals for sub-1 rates, 2 for larger
function fmtRate(rate) {
  return rate < 1 ? rate.toFixed(4) : rate.toFixed(2)
}
function fmtChange(val) {
  return Math.abs(val) < 0.005 ? Math.abs(val).toFixed(4) : Math.abs(val).toFixed(2)
}

function ExchangeRates({ currency = 'INR', onTransferClick }) {
  const currencySymbol = { INR: '₹', PKR: '₨', PHP: '₱', BDT: '৳', LKR: 'Rs', NPR: 'Rs', EGP: 'E£', EUR: '€', GBP: '£', USD: '$' }[currency] || ''
  const [exchangeHouses, setExchangeHouses] = useState(null)
  const [bestHouse, setBestHouse] = useState(null)
  const [summary, setSummary] = useState(null)
  const [sparklines, setSparklines] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [lastRefresh, setLastRefresh] = useState(null)

  const fetchRates = useCallback(async () => {
    try {
      const [ratesRes, histRes] = await Promise.all([
        fetch(`/api/rates?currency=${currency}`),
        fetch(`/api/rates/history?days=30&currency=${currency}`)
      ])

      if (!ratesRes.ok) throw new Error('Failed to fetch rates')
      
      const ratesData = await ratesRes.json()
      const histData = histRes.ok ? await histRes.json() : { sparklines: {} }

      setExchangeHouses(ratesData.sortedByRate)
      setBestHouse(ratesData.bestExchangeHouse)
      setSummary(ratesData.marketSummary)
      setSparklines(histData.sparklines || {})
      setLastRefresh(new Date())
      setError(null)
      setLoading(false)
    } catch (err) {
      console.warn('Failed to fetch live rates, using fallback:', err.message)
      // Fallback to currency-specific mock data
      const mockData = getExchangeDataForCurrency(currency)
      setExchangeHouses(mockData.sortedByRate)
      setBestHouse(mockData.bestExchangeHouse)
      setSummary(mockData.marketSummary)
      // Build sparkline map from mock house data
      const mockSparklines = {}
      mockData.sortedByRate.forEach(h => { mockSparklines[h.id] = h.sparkline })
      setSparklines(mockSparklines)
      setError('Using cached data — live rates temporarily unavailable')
      setLoading(false)
    }
  }, [currency])

  useEffect(() => {
    setLoading(true)
    fetchRates()
    const interval = setInterval(fetchRates, REFRESH_INTERVAL)
    return () => clearInterval(interval)
  }, [fetchRates])

  if (loading) {
    return (
      <div className="exchange-rates animate-fade-in" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '400px' }}>
        <div className="app-loading-inner">
          <div className="app-loading-spinner"></div>
          <p>Loading live exchange rates...</p>
        </div>
      </div>
    )
  }

  if (!exchangeHouses || !bestHouse || !summary) return null

  const bestSparkline = sparklines[bestHouse.id] || []

  return (
    <div className="exchange-rates animate-fade-in">
      {/* Error banner */}
      {error && (
        <div style={{ padding: '8px 16px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '8px', marginBottom: '16px', color: '#f59e0b', fontSize: '0.8125rem' }}>
          ⚠️ {error}
        </div>
      )}

      {/* Header */}
      <div className="rates-header">
        <div>
          <h1 className="rates-title">AED → {currency} Exchange Rates</h1>
          <p className="rates-subtitle">
            Live rates from {summary.totalHouses} exchange houses · Updated {summary.lastGlobalUpdate}
          </p>
        </div>
        <div className="rates-header-stats">
          <div className="header-stat">
            <span className="header-stat-label">Avg Rate</span>
            <span className="header-stat-value">{currencySymbol}{fmtRate(summary.averageRate)}</span>
          </div>
          <div className="header-stat">
            <span className="header-stat-label">Best</span>
            <span className="header-stat-value best">{currencySymbol}{fmtRate(summary.highestRate)}</span>
          </div>
          <div className="header-stat">
            <span className="header-stat-label">Spread</span>
            <span className="header-stat-value">{currencySymbol}{fmtChange(summary.highestRate - summary.lowestRate)}</span>
          </div>
        </div>
      </div>

      {/* Best Rate Banner */}
      <div className="best-rate-banner">
        <div className="best-rate-badge">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
          </svg>
          BEST RATE
        </div>
        <div className="best-rate-content">
          <div className="best-rate-left">
            <div className="best-rate-logo"><img src={bestHouse.logo} alt={bestHouse.shortName} className="exchange-logo-img" /></div>
            <div className="best-rate-info">
              <h3 className="best-rate-name">{bestHouse.name}</h3>
              <span className="best-rate-updated">Updated {bestHouse.lastUpdated}</span>
            </div>
          </div>
          <div className="best-rate-center">
            <div className="best-rate-chart">
              {bestSparkline.length > 0 ? (
                <MiniChart
                  data={bestSparkline}
                  color={bestHouse.color}
                  isPositive={bestHouse.currentRate >= bestHouse.previousRate}
                />
              ) : (
                <div style={{ height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                  Building trend data...
                </div>
              )}
            </div>
          </div>
          <div className="best-rate-right">
            <div className="best-rate-number">
              <span className="best-rate-currency">1 AED =</span>
              <span className="best-rate-amount">{currencySymbol}{fmtRate(bestHouse.currentRate)}</span>
              <span className={`best-rate-change ${bestHouse.currentRate >= bestHouse.previousRate ? 'positive' : 'negative'}`}>
                {bestHouse.currentRate >= bestHouse.previousRate ? '▲' : '▼'}
                {fmtChange(bestHouse.currentRate - bestHouse.previousRate)}
              </span>
            </div>
            <button
              className="best-rate-btn"
              id="best-rate-transfer-btn"
              onClick={() => onTransferClick && onTransferClick(bestHouse.id)}
            >
              Transfer Now
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="5" y1="12" x2="19" y2="12"/>
                <polyline points="12 5 19 12 12 19"/>
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Rate Cards Grid */}
      <div className="rates-grid stagger-children">
        {exchangeHouses.map((house, index) => {
          const isPositive = house.currentRate >= house.previousRate
          const changeDelta = house.currentRate - house.previousRate
          const changeStr = fmtChange(changeDelta)
          const changePercent = ((changeDelta) / house.previousRate * 100).toFixed(3)
          const isBest = index === 0
          const houseSparkline = sparklines[house.id] || []

          return (
            <div
              className={`rate-card ${isBest ? 'rate-card-best' : ''}`}
              key={house.id}
              id={`rate-card-${house.id}`}
            >
              <div className="rate-card-header">
                <div className="rate-card-left">
                  <div className="rate-card-logo" style={{ background: `${house.color}22` }}>
                    <img src={house.logo} alt={house.shortName} className="exchange-logo-img" />
                  </div>
                  <div>
                    <h3 className="rate-card-name">{house.shortName}</h3>
                    <span className="rate-card-updated">{house.lastUpdated}</span>
                  </div>
                </div>
                {isBest && (
                  <div className="rate-card-best-tag">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
                    </svg>
                    #1
                  </div>
                )}
                {!isBest && (
                  <span className="rate-card-rank">#{index + 1}</span>
                )}
              </div>

              <div className="rate-card-chart">
                {houseSparkline.length > 0 ? (
                  <MiniChart data={houseSparkline} color={house.color} isPositive={isPositive} />
                ) : (
                  <div style={{ height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                    Building trend...
                  </div>
                )}
              </div>

              <div className="rate-card-rate">
                <div className="rate-card-rate-main">
                  <span className="rate-card-label">1 AED =</span>
                  <span className="rate-card-value">{currencySymbol}{fmtRate(house.currentRate)}</span>
                </div>
                <span className={`rate-card-change ${isPositive ? 'positive' : 'negative'}`}>
                  {isPositive ? '↑' : '↓'} {changeStr} ({isPositive ? '+' : ''}{changePercent}%)
                </span>
              </div>

              <div className="rate-card-meta">
                <div className="rate-card-meta-item">
                  <span className="meta-label">Fees</span>
                  <span className="meta-value">{house.fees}</span>
                </div>
              </div>

              <button
                className="rate-card-btn"
                onClick={() => onTransferClick && onTransferClick(house.id)}
              >
                Transfer Now
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="9 18 15 12 9 6"/>
                </svg>
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default ExchangeRates
