import { useState, useEffect, useCallback, useRef } from 'react'
import './TransferLater.css'

const API_BASE = 'http://localhost:3001'

const CURRENCY_MAP = {
  INR: { symbol: '₹', flag: '🇮🇳', country: 'India' },
  PKR: { symbol: '₨', flag: '🇵🇰', country: 'Pakistan' },
  PHP: { symbol: '₱', flag: '🇵🇭', country: 'Philippines' },
  BDT: { symbol: '৳', flag: '🇧🇩', country: 'Bangladesh' },
  LKR: { symbol: 'Rs', flag: '🇱🇰', country: 'Sri Lanka' },
  NPR: { symbol: 'Rs', flag: '🇳🇵', country: 'Nepal' },
  EGP: { symbol: 'E£', flag: '🇪🇬', country: 'Egypt' },
  EUR: { symbol: '€', flag: '🇪🇺', country: 'Europe' },
  GBP: { symbol: '£', flag: '🇬🇧', country: 'United Kingdom' },
  USD: { symbol: '$', flag: '🇺🇸', country: 'United States' }
}

const PROBABILITY_CONFIG = {
  available_now: { label: 'Available Now!', color: '#10b981', bg: 'rgba(16,185,129,0.12)', icon: '✅' },
  very_high: { label: 'Very High', color: '#10b981', bg: 'rgba(16,185,129,0.10)', icon: '🟢' },
  high: { label: 'High', color: '#34d399', bg: 'rgba(52,211,153,0.10)', icon: '🟢' },
  moderate: { label: 'Moderate', color: '#f59e0b', bg: 'rgba(245,158,11,0.10)', icon: '🟡' },
  low: { label: 'Low', color: '#fb923c', bg: 'rgba(251,146,60,0.10)', icon: '🟠' },
  very_low: { label: 'Very Low', color: '#ef4444', bg: 'rgba(239,68,68,0.10)', icon: '🔴' }
}

function TransferLater({ user, currency = 'INR', onTransferClick }) {
  const currencyInfo = CURRENCY_MAP[currency] || { symbol: '', flag: '', country: '' }
  const decimals = ['EUR', 'GBP', 'USD'].includes(currency) ? 4 : 2

  // State
  const [currentRate, setCurrentRate] = useState(null)
  const [targetRate, setTargetRate] = useState(null)
  const [estimate, setEstimate] = useState(null)
  const [estimateLoading, setEstimateLoading] = useState(false)
  const [amount, setAmount] = useState('')

  const [alerts, setAlerts] = useState([])
  const [alertsLoading, setAlertsLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [createResult, setCreateResult] = useState(null)
  const [rateLoading, setRateLoading] = useState(true)
  const [bestHouse, setBestHouse] = useState(null)
  const sliderDebounce = useRef(null)

  // Fetch current rate
  const fetchCurrentRate = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/predictions?currency=${currency}`)
      if (res.ok) {
        const data = await res.json()
        setCurrentRate(data.current_mid_rate)
        if (targetRate === null) {
          // Initialize slider at current rate
          setTargetRate(data.current_mid_rate)
        }
      }
    } catch (err) { /* ignore */ }
    setRateLoading(false)
  }, [currency])

  // Fetch current best house rate
  const fetchBestHouse = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/rates?currency=${currency}`)
      if (res.ok) {
        const data = await res.json()
        if (data.sortedByRate?.length > 0) {
          setBestHouse(data.sortedByRate[0])
        }
      }
    } catch (err) { /* ignore */ }
  }, [currency])

  // Fetch estimate
  const fetchEstimate = useCallback(async (rate) => {
    if (!rate) return
    setEstimateLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/predictions/estimate?currency=${currency}&targetRate=${rate}`)
      if (res.ok) {
        const data = await res.json()
        setEstimate(data)
      }
    } catch (err) { /* ignore */ }
    setEstimateLoading(false)
  }, [currency])

  // Fetch alerts
  const fetchAlerts = useCallback(async () => {
    if (!user?.email) return
    try {
      const res = await fetch(`${API_BASE}/api/rate-alerts?email=${encodeURIComponent(user.email)}`)
      if (res.ok) {
        const data = await res.json()
        setAlerts(data.alerts || [])
      }
    } catch (err) { /* ignore */ }
    setAlertsLoading(false)
  }, [user?.email])

  // Initial loads
  useEffect(() => {
    setRateLoading(true)
    setTargetRate(null)
    setEstimate(null)
    setCreateResult(null)
    fetchCurrentRate()
    fetchBestHouse()
    fetchAlerts()
  }, [currency, fetchCurrentRate, fetchBestHouse, fetchAlerts])



  // Handle slider change with debounce
  const handleSliderChange = (e) => {
    const val = parseFloat(e.target.value)
    setTargetRate(val)
    setEstimate(null)

    if (sliderDebounce.current) clearTimeout(sliderDebounce.current)
    sliderDebounce.current = setTimeout(() => {
      fetchEstimate(val)
    }, 300)
  }

  // Calculate slider bounds
  const sliderMin = currentRate ? currentRate * 0.99 : 0
  const sliderMax = currentRate ? currentRate * 1.01 : 1
  const sliderStep = currentRate && currentRate < 1 ? 0.0001 : 0.01

  // Direction
  const direction = targetRate && currentRate ? (targetRate >= currentRate ? 'above' : 'below') : 'above'
  const diffPercent = targetRate && currentRate ? (((targetRate - currentRate) / currentRate) * 100).toFixed(2) : '0.00'

  // Slider fill percentage
  const sliderFillPct = currentRate && targetRate
    ? ((targetRate - sliderMin) / (sliderMax - sliderMin)) * 100
    : 50

  // Validation
  const parsedAmount = parseFloat(amount) || 0
  const convertedAmount = parsedAmount > 0 && targetRate ? (parsedAmount * targetRate) : 0
  const isValid = targetRate && parsedAmount > 0 && user?.email

  // Create alert
  const handleCreateAlert = async () => {
    if (!isValid) return
    setCreating(true)
    setCreateResult(null)

    try {
      const res = await fetch(`${API_BASE}/api/rate-alerts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          currency,
          targetRate,
          amountAED: parsedAmount,
          direction
        })
      })
      const data = await res.json()

      if (data.alreadyAvailable) {
        setCreateResult({
          type: 'available',
          message: data.message,
          house: data.availableAt
        })
      } else if (data.success) {
        setCreateResult({
          type: 'success',
          message: data.message,
          alertId: data.alertId
        })
        fetchAlerts() // Refresh list
      } else {
        setCreateResult({ type: 'error', message: data.error || 'Failed to create alert' })
      }
    } catch (err) {
      setCreateResult({ type: 'error', message: 'Connection error. Please try again.' })
    } finally {
      setCreating(false)
    }
  }

  // Cancel alert
  const handleCancelAlert = async (id) => {
    try {
      await fetch(`${API_BASE}/api/rate-alerts/${id}`, { method: 'DELETE' })
      fetchAlerts()
    } catch (err) { /* ignore */ }
  }

  if (rateLoading) {
    return (
      <div className="transfer-later">
        <div className="tl-loading">
          <div className="app-loading-spinner"></div>
          <p>Loading rate data...</p>
        </div>
      </div>
    )
  }

  const probConfig = estimate ? (PROBABILITY_CONFIG[estimate.probability] || PROBABILITY_CONFIG.low) : null

  return (
    <div className="transfer-later">
      {/* Header */}
      <div className="tl-header">
        <div className="tl-header-left">
          <h1 className="tl-title">Transfer Later</h1>
          <p className="tl-subtitle">
            Set a target rate for AED → {currency} and get notified when it's available
          </p>
        </div>
        <div className="tl-header-right">
          <div className="tl-currency-badge">
            <span>{currencyInfo.flag}</span>
            <span>AED → {currency}</span>
          </div>
        </div>
      </div>

      {/* Current Rate Banner */}
      <div className="tl-current-rate-banner">
        <div className="tl-crb-label">Current Mid-Market Rate</div>
        <div className="tl-crb-rate">{currencyInfo.symbol}{currentRate?.toFixed(decimals)}</div>
        {bestHouse && (
          <div className="tl-crb-best">
            Best available: {currencyInfo.symbol}{bestHouse.currentRate?.toFixed(decimals)} at {bestHouse.name}
          </div>
        )}
      </div>

      {/* Slider Section */}
      <div className="tl-slider-section">
        <div className="tl-slider-header">
          <h2 className="tl-section-title">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            Set Your Target Rate
          </h2>
          <div className={`tl-diff-badge ${direction === 'above' ? 'positive' : 'negative'}`}>
            {direction === 'above' ? '↑' : '↓'} {Math.abs(diffPercent)}% from current
          </div>
        </div>

        {/* Target Rate Display */}
        <div className="tl-target-display">
          <span className="tl-target-label">Target Rate</span>
          <span className="tl-target-value">
            {currencyInfo.symbol}{targetRate?.toFixed(decimals)}
          </span>
          <span className="tl-target-per">per AED</span>
        </div>

        {/* Slider */}
        <div className="tl-slider-wrapper">
          <div className="tl-slider-track-bg">
            <div
              className="tl-slider-track-fill"
              style={{
                width: `${sliderFillPct}%`,
                background: direction === 'above'
                  ? 'linear-gradient(90deg, rgba(99,102,241,0.3), #10b981)'
                  : 'linear-gradient(90deg, #ef4444, rgba(99,102,241,0.3))'
              }}
            ></div>
            {/* Current rate marker */}
            <div
              className="tl-slider-current-marker"
              style={{ left: `${((currentRate - sliderMin) / (sliderMax - sliderMin)) * 100}%` }}
            >
              <div className="tl-marker-line"></div>
              <div className="tl-marker-label">Current</div>
            </div>
          </div>
          <input
            type="range"
            className="tl-slider"
            min={sliderMin}
            max={sliderMax}
            step={sliderStep}
            value={targetRate || currentRate || 0}
            onChange={handleSliderChange}
            id="target-rate-slider"
          />
          <div className="tl-slider-labels">
            <span>{currencyInfo.symbol}{sliderMin.toFixed(decimals)}</span>
            <span className="tl-slider-label-center">-1%</span>
            <span className="tl-slider-label-current">Mid-Market</span>
            <span className="tl-slider-label-center">+1%</span>
            <span>{currencyInfo.symbol}{sliderMax.toFixed(decimals)}</span>
          </div>
        </div>

        {/* Prediction Insight */}
        {estimateLoading ? (
          <div className="tl-estimate-card loading">
            <div className="tl-estimate-spinner"></div>
            <span>Analyzing LSTM predictions...</span>
          </div>
        ) : estimate ? (
          <div className={`tl-estimate-card ${estimate.probability}`}>
            <div className="tl-estimate-header">
              <span className="tl-estimate-icon">{probConfig.icon}</span>
              <span className="tl-estimate-title">
                {estimate.probability === 'available_now'
                  ? 'Rate Available Now!'
                  : 'LSTM Forecast Estimate'}
              </span>
              <span className="tl-estimate-prob" style={{ background: probConfig.bg, color: probConfig.color }}>
                {probConfig.label}
              </span>
            </div>
            <div className="tl-estimate-body">
              {estimate.probability === 'available_now' ? (
                <div className="tl-estimate-now">
                  <p>This rate is already available at an exchange house. You can transfer immediately!</p>
                  <button className="tl-transfer-now-btn" onClick={() => onTransferClick && onTransferClick()}>
                    Transfer Now →
                  </button>
                </div>
              ) : estimate.withinForecast ? (
                <div className="tl-estimate-days">
                  <div className="tl-est-days-value">~{estimate.estimatedDays}</div>
                  <div className="tl-est-days-label">day{estimate.estimatedDays > 1 ? 's' : ''}</div>
                  {estimate.estimatedDate && (
                    <div className="tl-est-date">
                      Expected around {new Date(estimate.estimatedDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                    </div>
                  )}
                  <div className="tl-est-conf">Model confidence: {Math.round((estimate.confidence || 0.9) * 100)}%</div>
                </div>
              ) : (
                <div className="tl-estimate-beyond">
                  <div className="tl-beyond-icon">📊</div>
                  <p>Beyond the 14-day forecast window</p>
                  <span>The closest predicted rate is {currencyInfo.symbol}{estimate.closestPredictedRate?.toFixed(decimals)}</span>
                  <span className="tl-beyond-tip">We'll keep monitoring and notify you if it's reached</span>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* Alert Setup Form */}
      <div className="tl-form-section">
        <h2 className="tl-section-title">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
          Set Rate Alert
        </h2>

        <div className="tl-form-grid">
          <div className="tl-form-group">
            <label className="tl-form-label">Amount (AED)</label>
            <div className="tl-input-wrapper">
              <span className="tl-input-prefix">AED</span>
              <input
                type="number"
                className="tl-input"
                placeholder="1,000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                min="1"
                id="alert-amount"
              />
            </div>
            {parsedAmount > 0 && targetRate && (
              <div className="tl-conversion-preview">
                ≈ {currencyInfo.symbol}{convertedAmount.toFixed(2)} at target rate
              </div>
            )}
          </div>

          <div className="tl-form-group">
            <label className="tl-form-label">Notification Email</label>
            <input
              type="email"
              className="tl-input full disabled"
              value={user?.email || ''}
              disabled
              id="alert-email"
            />
            <div className="tl-form-hint">Email from your account</div>
          </div>
        </div>

        {/* Alert Summary */}
        {isValid && (
          <div className="tl-alert-summary">
            <div className="tl-as-icon">🔔</div>
            <div className="tl-as-text">
              <strong>Alert Summary:</strong> Notify <strong>{user.email}</strong> when{' '}
              {currency} rate goes {direction} <strong>{currencyInfo.symbol}{targetRate?.toFixed(decimals)}</strong> at any exchange house.
              Transfer <strong>AED {parsedAmount.toLocaleString()}</strong> (≈ {currencyInfo.symbol}{convertedAmount.toFixed(2)}).
            </div>
          </div>
        )}

        <button
          className={`tl-submit-btn ${creating ? 'loading' : ''} ${!isValid ? 'disabled' : ''}`}
          onClick={handleCreateAlert}
          disabled={!isValid || creating}
          id="btn-set-alert"
        >
          {creating ? (
            <>
              <div className="tl-btn-spinner"></div>
              Setting alert...
            </>
          ) : (
            <>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
              Set Rate Alert
            </>
          )}
        </button>

        {/* Result */}
        {createResult && (
          <div className={`tl-result tl-result-${createResult.type}`}>
            {createResult.type === 'success' && <span>✅</span>}
            {createResult.type === 'available' && <span>🎯</span>}
            {createResult.type === 'error' && <span>❌</span>}
            <span>{createResult.message}</span>
            {createResult.type === 'available' && createResult.house && (
              <button className="tl-result-action" onClick={() => onTransferClick && onTransferClick(createResult.house.houseId)}>
                Transfer at {createResult.house.houseName} →
              </button>
            )}
          </div>
        )}
      </div>

      {/* Active Alerts List */}
      <div className="tl-alerts-section">
        <h2 className="tl-section-title">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
          Your Rate Alerts
          {alerts.length > 0 && <span className="tl-alerts-count">{alerts.filter(a => a.status === 'watching').length} active</span>}
        </h2>

        {alertsLoading ? (
          <div className="tl-alerts-loading">Loading alerts...</div>
        ) : alerts.length === 0 ? (
          <div className="tl-alerts-empty">
            <div className="tl-empty-icon">🔕</div>
            <p>No rate alerts yet</p>
            <span>Set your first alert above to get notified when rates reach your target</span>
          </div>
        ) : (
          <div className="tl-alerts-grid">
            {alerts.map(alert => {
              const alertCurInfo = CURRENCY_MAP[alert.currency] || { symbol: '', flag: '' }
              const isWatching = alert.status === 'watching'
              const isTriggered = alert.status === 'triggered'
              const isCancelled = alert.status === 'cancelled'
              const alertDecimals = ['EUR', 'GBP', 'USD'].includes(alert.currency) ? 4 : 2

              return (
                <div className={`tl-alert-card tl-alert-${alert.status}`} key={alert.id}>
                  <div className="tl-ac-header">
                    <div className="tl-ac-currency">
                      <span>{alertCurInfo.flag}</span>
                      <span>{alert.currency}</span>
                    </div>
                    <div className={`tl-ac-status tl-ac-status-${alert.status}`}>
                      {isWatching && '👀 Watching'}
                      {isTriggered && '🎯 Triggered'}
                      {isCancelled && '🚫 Cancelled'}
                    </div>
                  </div>

                  <div className="tl-ac-body">
                    <div className="tl-ac-rate-row">
                      <span className="tl-ac-rate-label">Target</span>
                      <span className="tl-ac-rate-value">
                        {alert.direction === 'above' ? '≥' : '≤'} {alertCurInfo.symbol}{alert.target_rate?.toFixed(alertDecimals)}
                      </span>
                    </div>
                    {alert.currentBestRate && isWatching && (
                      <div className="tl-ac-rate-row">
                        <span className="tl-ac-rate-label">Current Best</span>
                        <span className="tl-ac-rate-value">{alertCurInfo.symbol}{alert.currentBestRate?.toFixed(alertDecimals)}</span>
                      </div>
                    )}
                    {isTriggered && (
                      <div className="tl-ac-rate-row triggered">
                        <span className="tl-ac-rate-label">Triggered at</span>
                        <span className="tl-ac-rate-value">{alertCurInfo.symbol}{alert.triggered_rate?.toFixed(alertDecimals)} — {alert.triggered_house_name}</span>
                      </div>
                    )}
                    <div className="tl-ac-rate-row">
                      <span className="tl-ac-rate-label">Amount</span>
                      <span className="tl-ac-rate-value">AED {parseFloat(alert.amount_aed).toLocaleString()}</span>
                    </div>
                    {alert.estimated_days && isWatching && (
                      <div className="tl-ac-rate-row">
                        <span className="tl-ac-rate-label">Est. Time</span>
                        <span className="tl-ac-rate-value">~{alert.estimated_days} day{alert.estimated_days > 1 ? 's' : ''}</span>
                      </div>
                    )}
                  </div>

                  <div className="tl-ac-footer">
                    <span className="tl-ac-date">
                      {new Date(alert.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                    {isWatching && (
                      <button className="tl-ac-cancel-btn" onClick={() => handleCancelAlert(alert.id)}>
                        Cancel
                      </button>
                    )}
                    {isTriggered && (
                      <button className="tl-ac-transfer-btn" onClick={() => onTransferClick && onTransferClick(alert.triggered_house_id)}>
                        Transfer Now →
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Disclaimer */}
      <div className="tl-disclaimer">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
        <span>Rate alerts check every 60 seconds against live exchange house rates. Estimates are LSTM-powered and may not guarantee future rates. Alerts auto-expire after 30 days.</span>
      </div>
    </div>
  )
}

export default TransferLater
