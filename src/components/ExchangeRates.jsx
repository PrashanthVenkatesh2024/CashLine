import { useMemo } from 'react'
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
import { sortedByRate, bestExchangeHouse, marketSummary } from '../data/mockData.js'
import './ExchangeRates.css'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip)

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

function ExchangeRates() {
  return (
    <div className="exchange-rates animate-fade-in">
      {/* Header */}
      <div className="rates-header">
        <div>
          <h1 className="rates-title">AED → INR Exchange Rates</h1>
          <p className="rates-subtitle">
            Live rates from {marketSummary.totalHouses} exchange houses · Updated {marketSummary.lastGlobalUpdate}
          </p>
        </div>
        <div className="rates-header-stats">
          <div className="header-stat">
            <span className="header-stat-label">Avg Rate</span>
            <span className="header-stat-value">₹{marketSummary.averageRate}</span>
          </div>
          <div className="header-stat">
            <span className="header-stat-label">Best</span>
            <span className="header-stat-value best">₹{marketSummary.highestRate}</span>
          </div>
          <div className="header-stat">
            <span className="header-stat-label">Spread</span>
            <span className="header-stat-value">₹{(marketSummary.highestRate - marketSummary.lowestRate).toFixed(2)}</span>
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
            <div className="best-rate-logo"><img src={bestExchangeHouse.logo} alt={bestExchangeHouse.shortName} className="exchange-logo-img" /></div>
            <div className="best-rate-info">
              <h3 className="best-rate-name">{bestExchangeHouse.name}</h3>
              <span className="best-rate-updated">Updated {bestExchangeHouse.lastUpdated}</span>
            </div>
          </div>
          <div className="best-rate-center">
            <div className="best-rate-chart">
              <MiniChart
                data={bestExchangeHouse.sparkline}
                color={bestExchangeHouse.color}
                isPositive={bestExchangeHouse.currentRate >= bestExchangeHouse.previousRate}
              />
            </div>
          </div>
          <div className="best-rate-right">
            <div className="best-rate-number">
              <span className="best-rate-currency">1 AED =</span>
              <span className="best-rate-amount">₹{bestExchangeHouse.currentRate.toFixed(2)}</span>
              <span className={`best-rate-change ${bestExchangeHouse.currentRate >= bestExchangeHouse.previousRate ? 'positive' : 'negative'}`}>
                {bestExchangeHouse.currentRate >= bestExchangeHouse.previousRate ? '▲' : '▼'}
                {Math.abs(bestExchangeHouse.currentRate - bestExchangeHouse.previousRate).toFixed(2)}
              </span>
            </div>
            <a
              href={bestExchangeHouse.url}
              target="_blank"
              rel="noopener noreferrer"
              className="best-rate-btn"
              id="best-rate-transfer-btn"
            >
              Transfer Now
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="5" y1="12" x2="19" y2="12"/>
                <polyline points="12 5 19 12 12 19"/>
              </svg>
            </a>
          </div>
        </div>
      </div>

      {/* Rate Cards Grid */}
      <div className="rates-grid stagger-children">
        {sortedByRate.map((house, index) => {
          const isPositive = house.currentRate >= house.previousRate
          const change = (house.currentRate - house.previousRate).toFixed(2)
          const changePercent = ((house.currentRate - house.previousRate) / house.previousRate * 100).toFixed(3)
          const isBest = index === 0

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
                <MiniChart data={house.sparkline} color={house.color} isPositive={isPositive} />
              </div>

              <div className="rate-card-rate">
                <div className="rate-card-rate-main">
                  <span className="rate-card-label">1 AED =</span>
                  <span className="rate-card-value">₹{house.currentRate.toFixed(2)}</span>
                </div>
                <span className={`rate-card-change ${isPositive ? 'positive' : 'negative'}`}>
                  {isPositive ? '↑' : '↓'} {Math.abs(change)} ({isPositive ? '+' : ''}{changePercent}%)
                </span>
              </div>

              <div className="rate-card-meta">
                <div className="rate-card-meta-item">
                  <span className="meta-label">Fees</span>
                  <span className="meta-value">{house.fees}</span>
                </div>
              </div>

              <a
                href={house.url}
                target="_blank"
                rel="noopener noreferrer"
                className="rate-card-btn"
              >
                Transfer Now
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="9 18 15 12 9 6"/>
                </svg>
              </a>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default ExchangeRates
