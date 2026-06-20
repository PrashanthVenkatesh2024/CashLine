import { useState, useEffect, useMemo, useCallback } from 'react'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend
} from 'chart.js'
import './Predictions.css'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend)

const REFRESH_INTERVAL = 12000 // 12 seconds
const API_BASE = 'http://localhost:3001'

const CURRENCY_SYMBOLS = {
  INR: '₹', PKR: '₨', PHP: '₱', BDT: '৳', LKR: 'Rs',
  NPR: 'Rs', EGP: 'E£', EUR: '€', GBP: '£', USD: '$'
}

const HOUSE_NAMES = {
  'uae-exchange': 'UAE Exchange',
  'al-ansari': 'Al Ansari Exchange',
  'lulu-exchange': 'Lulu Exchange',
  'wall-street': 'Wall Street Exchange',
  'orient-exchange': 'Orient Exchange',
  'al-rostamani': 'Al Rostamani Intl',
  'al-fardan': 'Al Fardan Exchange',
  'city-exchange': 'City Exchange'
}

const HOUSE_COLORS = {
  'uae-exchange': '#6366f1',
  'al-ansari': '#06b6d4',
  'lulu-exchange': '#10b981',
  'wall-street': '#f59e0b',
  'orient-exchange': '#ef4444',
  'al-rostamani': '#ec4899',
  'al-fardan': '#8b5cf6',
  'city-exchange': '#14b8a6'
}

const TREND_CONFIG = {
  bullish: { label: 'Bullish', emoji: '📈', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)' },
  slightly_bullish: { label: 'Slightly Bullish', emoji: '📈', color: '#34d399', bg: 'rgba(52, 211, 153, 0.10)' },
  stable: { label: 'Stable', emoji: '➡️', color: '#6366f1', bg: 'rgba(99, 102, 241, 0.10)' },
  slightly_bearish: { label: 'Slightly Bearish', emoji: '📉', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.10)' },
  bearish: { label: 'Bearish', emoji: '📉', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.10)' }
}

function ForecastChart({ forecast, currency, perHouseForecast }) {
  const symbol = CURRENCY_SYMBOLS[currency] || ''
  const decimals = (forecast[0]?.predicted_mid_rate || 0) < 1 ? 4 : 2

  const chartData = useMemo(() => {
    const labels = forecast.map(f => {
      const d = new Date(f.date)
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    })

    const datasets = [
      // Confidence band (high)
      {
        label: 'Upper Bound',
        data: forecast.map(f => f.high),
        borderColor: 'transparent',
        backgroundColor: 'rgba(99, 102, 241, 0.06)',
        fill: '+1',
        pointRadius: 0,
        tension: 0.4,
        order: 3
      },
      // Confidence band (low)
      {
        label: 'Lower Bound',
        data: forecast.map(f => f.low),
        borderColor: 'transparent',
        backgroundColor: 'transparent',
        fill: false,
        pointRadius: 0,
        tension: 0.4,
        order: 3
      },
      // Mid-market prediction line
      {
        label: 'Predicted Mid-Market',
        data: forecast.map(f => f.predicted_mid_rate),
        borderColor: '#6366f1',
        backgroundColor: (ctx) => {
          if (!ctx.chart?.chartArea) return 'transparent'
          const gradient = ctx.chart.ctx.createLinearGradient(
            0, ctx.chart.chartArea.top, 0, ctx.chart.chartArea.bottom
          )
          gradient.addColorStop(0, 'rgba(99, 102, 241, 0.2)')
          gradient.addColorStop(1, 'rgba(99, 102, 241, 0)')
          return gradient
        },
        fill: true,
        borderWidth: 2.5,
        pointRadius: 3,
        pointBackgroundColor: '#6366f1',
        pointBorderColor: '#1a1a2e',
        pointBorderWidth: 2,
        pointHoverRadius: 6,
        tension: 0.4,
        order: 1
      }
    ]

    // Add per-house lines if available
    if (perHouseForecast) {
      // We only have day1, day7, day14 — interpolate for the chart
      Object.entries(perHouseForecast).forEach(([houseId, rates]) => {
        const houseData = forecast.map((f, i) => {
          const day = i + 1
          if (day === 1 && rates.day1) return rates.day1
          if (day === 7 && rates.day7) return rates.day7
          if (day === 14 && rates.day14) return rates.day14
          // Linear interpolation between known points
          if (day < 7 && rates.day1 && rates.day7) {
            return rates.day1 + (rates.day7 - rates.day1) * ((day - 1) / 6)
          }
          if (day >= 7 && rates.day7 && rates.day14) {
            return rates.day7 + (rates.day14 - rates.day7) * ((day - 7) / 7)
          }
          return null
        })

        datasets.push({
          label: HOUSE_NAMES[houseId] || houseId,
          data: houseData,
          borderColor: HOUSE_COLORS[houseId] || '#888',
          backgroundColor: 'transparent',
          borderWidth: 1.8,
          borderDash: [5, 3],
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: HOUSE_COLORS[houseId] || '#888',
          pointHoverBorderColor: '#1a1a2e',
          pointHoverBorderWidth: 2,
          tension: 0.4,
          order: 2
        })
      })
    }

    return { labels, datasets }
  }, [forecast, perHouseForecast])

  const options = useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(10, 10, 30, 0.96)',
        titleColor: '#e2e8f0',
        titleFont: { size: 13, weight: 'bold' },
        bodyColor: '#cbd5e1',
        bodyFont: { size: 12 },
        bodySpacing: 6,
        borderColor: 'rgba(99, 102, 241, 0.35)',
        borderWidth: 1,
        padding: { top: 12, bottom: 12, left: 14, right: 14 },
        cornerRadius: 10,
        displayColors: true,
        boxWidth: 14,
        boxHeight: 14,
        boxPadding: 6,
        usePointStyle: false,
        filter: (tooltipItem) => {
          // Hide the confidence band entries from tooltip
          const label = tooltipItem.dataset.label
          return label !== 'Upper Bound' && label !== 'Lower Bound'
        },
        callbacks: {
          label: (ctx) => {
            const val = ctx.parsed.y
            if (val === null) return null
            return ` ${ctx.dataset.label}:  ${symbol}${val.toFixed(decimals)}`
          }
        }
      }
    },
    scales: {
      x: {
        grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
        ticks: { color: 'rgba(255,255,255,0.4)', font: { size: 11 } }
      },
      y: {
        grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
        ticks: {
          color: 'rgba(255,255,255,0.4)',
          font: { size: 11 },
          callback: (val) => `${symbol}${val.toFixed(decimals)}`
        }
      }
    }
  }), [symbol, decimals])

  return (
    <div className="forecast-chart-container">
      <Line data={chartData} options={options} />
    </div>
  )
}

function Predictions({ currency, onCurrencyChange }) {
  const [predictions, setPredictions] = useState(null)
  const [allPredictions, setAllPredictions] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [lastUpdate, setLastUpdate] = useState(null)
  const [viewMode, setViewMode] = useState('detailed') // 'detailed' | 'overview'
  const [countdown, setCountdown] = useState(REFRESH_INTERVAL / 1000)

  const symbol = CURRENCY_SYMBOLS[currency] || ''

  const fetchPredictions = useCallback(async () => {
    try {
      const [curRes, allRes] = await Promise.all([
        fetch(`${API_BASE}/api/predictions?currency=${currency}`),
        fetch(`${API_BASE}/api/predictions/all`)
      ])

      if (curRes.ok) {
        const curData = await curRes.json()
        setPredictions(curData)
        setError(null)
      } else {
        const errData = await curRes.json()
        setError(errData.error || 'Failed to load predictions')
      }

      if (allRes.ok) {
        const allData = await allRes.json()
        setAllPredictions(allData)
        setLastUpdate(new Date())
      }
    } catch (err) {
      setError('Unable to connect to prediction service')
    } finally {
      setLoading(false)
    }
  }, [currency])

  useEffect(() => {
    setLoading(true)
    fetchPredictions()
    const interval = setInterval(() => {
      fetchPredictions()
      setCountdown(REFRESH_INTERVAL / 1000)
    }, REFRESH_INTERVAL)
    return () => clearInterval(interval)
  }, [fetchPredictions])

  // Countdown timer
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown(prev => Math.max(0, prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  // Reset countdown on data fetch
  useEffect(() => {
    setCountdown(REFRESH_INTERVAL / 1000)
  }, [lastUpdate])

  const decimals = predictions && (predictions.current_mid_rate || 0) < 1 ? 4 : 2
  const trendConfig = predictions ? (TREND_CONFIG[predictions.trend] || TREND_CONFIG.stable) : null

  if (loading) {
    return (
      <div className="predictions">
        <div className="predictions-loading">
          <div className="pred-loading-brain">🧠</div>
          <div className="pred-loading-spinner"></div>
          <p>Loading LSTM predictions...</p>
          <span>Neural network is analyzing exchange rate patterns</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="predictions">
        <div className="predictions-error">
          <div className="pred-error-icon">⚠️</div>
          <h3>Predictions Unavailable</h3>
          <p>{error}</p>
          <span>The ML model may still be initializing. Predictions auto-refresh every {REFRESH_INTERVAL / 1000}s.</span>
        </div>
      </div>
    )
  }

  if (!predictions || !predictions.forecast) return null

  return (
    <div className="predictions">
      {/* Header */}
      <div className="pred-header">
        <div className="pred-header-left">
          <h1 className="pred-title">CashLine Predictions</h1>
          <p className="pred-subtitle">
            14-day LSTM neural network forecasts for AED → {currency}
          </p>
        </div>
        <div className="pred-header-right">
          <div className="pred-model-badge">
            <span className="pred-model-icon">🧠</span>
            <span>LSTM Model</span>
          </div>
          <div className="pred-refresh-badge">
            <span className="pred-refresh-dot"></span>
            <span>Next update: {countdown}s</span>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="pred-summary-grid">
        <div className="pred-summary-card pred-card-trend">
          <div className="pred-card-label">Predicted Trend</div>
          <div className="pred-card-value" style={{ color: trendConfig.color }}>
            {trendConfig.emoji} {trendConfig.label}
          </div>
          <div className="pred-card-sub">{predictions.trend_pct_change > 0 ? '+' : ''}{predictions.trend_pct_change}% over 14 days</div>
        </div>

        <div className="pred-summary-card pred-card-best">
          <div className="pred-card-label">Best Day to Transfer</div>
          <div className="pred-card-value pred-best-day">
            Day {predictions.best_transfer_day}
          </div>
          <div className="pred-card-sub">{new Date(predictions.best_transfer_date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</div>
        </div>

        <div className="pred-summary-card pred-card-conf">
          <div className="pred-card-label">Model Confidence</div>
          <div className="pred-card-value">
            <div className="pred-confidence-ring" style={{ '--conf': `${Math.round(predictions.confidence * 100)}%` }}>
              <span>{Math.round(predictions.confidence * 100)}%</span>
            </div>
          </div>
        </div>

        <div className="pred-summary-card pred-card-range">
          <div className="pred-card-label">Predicted Range</div>
          <div className="pred-card-value pred-range">
            <span className="pred-range-low">{symbol}{predictions.predicted_trough_rate?.toFixed(decimals)}</span>
            <span className="pred-range-arrow">→</span>
            <span className="pred-range-high">{symbol}{predictions.predicted_peak_rate?.toFixed(decimals)}</span>
          </div>
          <div className="pred-card-sub">Current: {symbol}{predictions.current_mid_rate?.toFixed(decimals)}</div>
        </div>
      </div>

      {/* View Toggle */}
      <div className="pred-view-toggle">
        <button
          className={`pred-view-btn ${viewMode === 'detailed' ? 'active' : ''}`}
          onClick={() => setViewMode('detailed')}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
          Detailed Chart
        </button>
        <button
          className={`pred-view-btn ${viewMode === 'overview' ? 'active' : ''}`}
          onClick={() => setViewMode('overview')}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
          All Currencies
        </button>
      </div>

      {viewMode === 'detailed' ? (
        <>
          {/* Main Chart */}
          <div className="pred-chart-section">
            <div className="pred-chart-header">
              <h2 className="pred-chart-title">14-Day Forecast — AED → {currency}</h2>
              <div className="pred-chart-legend">
                <span className="legend-item"><span className="legend-line" style={{ background: '#6366f1' }}></span>Mid-Market</span>
                <span className="legend-item"><span className="legend-area"></span>Confidence Band</span>
                <span className="legend-item"><span className="legend-dash"></span>Exchange Houses</span>
              </div>
            </div>
            <ForecastChart
              forecast={predictions.forecast}
              currency={currency}
              perHouseForecast={predictions.per_house_forecast}
            />
          </div>

          {/* Daily Forecast Table */}
          <div className="pred-table-section">
            <h2 className="pred-section-title">Day-by-Day Forecast</h2>
            <div className="pred-table-wrapper">
              <table className="pred-table">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Date</th>
                    <th>Predicted Rate</th>
                    <th>Low Estimate</th>
                    <th>High Estimate</th>
                    <th>Spread</th>
                  </tr>
                </thead>
                <tbody>
                  {predictions.forecast.map((f, i) => {
                    const isBestDay = (i + 1) === predictions.best_transfer_day
                    const spread = f.high - f.low
                    return (
                      <tr key={f.day} className={isBestDay ? 'pred-row-best' : ''}>
                        <td>
                          <span className={`pred-day-badge ${isBestDay ? 'best' : ''}`}>
                            {isBestDay && '⭐ '}Day {f.day}
                          </span>
                        </td>
                        <td>{new Date(f.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</td>
                        <td className="pred-rate-cell">{symbol}{f.predicted_mid_rate.toFixed(decimals)}</td>
                        <td className="pred-low-cell">{symbol}{f.low.toFixed(decimals)}</td>
                        <td className="pred-high-cell">{symbol}{f.high.toFixed(decimals)}</td>
                        <td className="pred-spread-cell">±{symbol}{(spread / 2).toFixed(decimals)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Per-House Forecasts */}
          {predictions.per_house_forecast && (
            <div className="pred-houses-section">
              <h2 className="pred-section-title">Exchange House Forecasts</h2>
              <div className="pred-houses-grid">
                {Object.entries(predictions.per_house_forecast).map(([houseId, rates]) => (
                  <div className="pred-house-card" key={houseId}>
                    <div className="pred-house-header">
                      <div className="pred-house-dot" style={{ background: HOUSE_COLORS[houseId] }}></div>
                      <span className="pred-house-name">{HOUSE_NAMES[houseId] || houseId}</span>
                    </div>
                    <div className="pred-house-rates">
                      <div className="pred-house-rate">
                        <span className="pred-house-label">Day 1</span>
                        <span className="pred-house-value">{symbol}{rates.day1?.toFixed(decimals)}</span>
                      </div>
                      <div className="pred-house-rate">
                        <span className="pred-house-label">Day 7</span>
                        <span className="pred-house-value">{symbol}{rates.day7?.toFixed(decimals)}</span>
                      </div>
                      <div className="pred-house-rate">
                        <span className="pred-house-label">Day 14</span>
                        <span className="pred-house-value">{symbol}{rates.day14?.toFixed(decimals)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        /* All Currencies Overview */
        <div className="pred-overview-section">
          <h2 className="pred-section-title">All Currency Forecasts</h2>
          <div className="pred-overview-grid">
            {allPredictions && allPredictions.predictions && Object.entries(allPredictions.predictions).map(([cur, pred]) => {
              const tc = TREND_CONFIG[pred.trend] || TREND_CONFIG.stable
              const sym = CURRENCY_SYMBOLS[cur] || ''
              const dec = (pred.current_mid_rate || 0) < 1 ? 4 : 2
              return (
                <div
                  className={`pred-overview-card ${cur === currency ? 'active' : ''}`}
                  key={cur}
                  onClick={() => { if (onCurrencyChange) onCurrencyChange(cur) }}
                  style={{ cursor: 'pointer' }}
                  title={`Switch to ${cur}`}
                >
                  <div className="pred-ov-header">
                    <span className="pred-ov-currency">{cur}</span>
                    <span className="pred-ov-trend" style={{ background: tc.bg, color: tc.color }}>
                      {tc.emoji} {tc.label}
                    </span>
                  </div>
                  <div className="pred-ov-rate">
                    <span className="pred-ov-current">Now: {sym}{pred.current_mid_rate?.toFixed(dec)}</span>
                  </div>
                  <div className="pred-ov-forecast-mini">
                    {pred.forecast && (
                      <div className="pred-ov-mini-chart">
                        {pred.forecast.map((f, i) => {
                          const min = pred.predicted_trough_rate
                          const max = pred.predicted_peak_rate
                          const range = max - min || 1
                          const height = ((f.predicted_mid_rate - min) / range) * 100
                          const isBest = (i + 1) === pred.best_transfer_day
                          return (
                            <div
                              key={i}
                              className={`pred-ov-bar ${isBest ? 'best' : ''}`}
                              style={{ height: `${Math.max(10, height)}%` }}
                              title={`Day ${i + 1}: ${sym}${f.predicted_mid_rate.toFixed(dec)}`}
                            ></div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                  <div className="pred-ov-meta">
                    <span>Best: Day {pred.best_transfer_day}</span>
                    <span>Conf: {Math.round(pred.confidence * 100)}%</span>
                  </div>
                  <div className="pred-ov-range">
                    {sym}{pred.predicted_trough_rate?.toFixed(dec)} — {sym}{pred.predicted_peak_rate?.toFixed(dec)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Footer Disclaimer */}
      <div className="pred-disclaimer">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
        <span>Predictions are AI-generated estimates based on historical patterns using an LSTM neural network. Actual rates may differ. Updated every ~{REFRESH_INTERVAL / 1000} seconds.</span>
        {lastUpdate && <span className="pred-last-update">Last: {lastUpdate.toLocaleTimeString()}</span>}
      </div>
    </div>
  )
}

export default Predictions
