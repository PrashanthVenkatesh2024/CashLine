import { useState, useEffect, useCallback } from 'react'
import { collection, addDoc } from 'firebase/firestore'
import { db } from '../firebase.js'
import './TransferNow.css'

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
  USD: { symbol: '$', flag: '🇺🇸', country: 'United States' },
}

function TransferNow({ user, currency = 'INR' }) {
  const currencyInfo = CURRENCY_MAP[currency] || { symbol: '', flag: '', country: '' }

  // Exchange houses from API
  const [exchangeHouses, setExchangeHouses] = useState([])
  const [selectedHouseId, setSelectedHouseId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Form fields
  const [amount, setAmount] = useState('')
  const [originBank, setOriginBank] = useState(() => localStorage.getItem('aedirect-bank-origin') || '')
  const [destBank, setDestBank] = useState(() => localStorage.getItem(`aedirect-bank-dest-${currency}`) || '')

  // Transfer state
  const [transferring, setTransferring] = useState(false)
  const [transferResult, setTransferResult] = useState(null)
  const [transferError, setTransferError] = useState('')

  // Fetch exchange houses
  const fetchHouses = useCallback(async () => {
    try {
      const res = await fetch(`/api/rates?currency=${currency}`)
      if (!res.ok) throw new Error('Failed to fetch rates')
      const data = await res.json()
      setExchangeHouses(data.sortedByRate || [])
      if (data.sortedByRate?.length > 0 && !selectedHouseId) {
        setSelectedHouseId(data.sortedByRate[0].id)
      }
      setError(null)
    } catch (err) {
      setError('Could not load exchange rates. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [currency])

  useEffect(() => {
    setLoading(true)
    setSelectedHouseId('')
    setDestBank(localStorage.getItem(`aedirect-bank-dest-${currency}`) || '')
    fetchHouses()
  }, [fetchHouses, currency])

  // Persist bank accounts
  useEffect(() => {
    if (originBank) localStorage.setItem('aedirect-bank-origin', originBank)
  }, [originBank])

  useEffect(() => {
    if (destBank) localStorage.setItem(`aedirect-bank-dest-${currency}`, destBank)
  }, [destBank, currency])

  // Derived values
  const selectedHouse = exchangeHouses.find(h => h.id === selectedHouseId)
  const appliedRate = selectedHouse?.currentRate || 0
  const parsedAmount = parseFloat(amount) || 0
  const convertedAmount = parsedAmount > 0 ? (parsedAmount * appliedRate) : 0

  // Savings calculation
  const worstRate = exchangeHouses.length > 0 ? Math.min(...exchangeHouses.map(h => h.currentRate)) : 0
  const bestRate = exchangeHouses.length > 0 ? Math.max(...exchangeHouses.map(h => h.currentRate)) : 0
  const worstConversion = parsedAmount * worstRate
  const savings = convertedAmount - worstConversion
  const savingsPercent = worstRate > 0 ? ((appliedRate - worstRate) / worstRate * 100) : 0

  // Validation
  const isValid = selectedHouseId &&
    parsedAmount > 0 &&
    originBank.trim().length >= 4 &&
    destBank.trim().length >= 4

  // Handle transfer
  const handleTransfer = async () => {
    if (!isValid) return
    setTransferring(true)
    setTransferError('')

    try {
      const res = await fetch('/api/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exchangeHouseId: selectedHouseId,
          amount: parsedAmount,
          currency,
          originBankAccount: originBank.trim(),
          destinationBankAccount: destBank.trim(),
          userEmail: user?.email || ''
        })
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Transfer failed')

      // Store receipt in Firestore
      try {
        await addDoc(collection(db, 'transfers'), {
          ...data.transaction,
          userId: user?.uid || 'anonymous',
          createdAt: new Date().toISOString()
        })
        console.log('📝 Receipt stored in Firestore')
      } catch (firestoreErr) {
        console.warn('⚠️ Failed to store in Firestore:', firestoreErr.message)
        // Don't block the transfer flow if Firestore fails
      }

      setTransferResult(data)
    } catch (err) {
      setTransferError(err.message)
    } finally {
      setTransferring(false)
    }
  }

  // Reset for new transfer
  const handleNewTransfer = () => {
    setTransferResult(null)
    setTransferError('')
    setAmount('')
  }

  if (loading) {
    return (
      <div className="transfer-page animate-fade-in" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '400px' }}>
        <div className="app-loading-inner">
          <div className="app-loading-spinner"></div>
          <p>Loading transfer options...</p>
        </div>
      </div>
    )
  }

  // Success state
  if (transferResult) {
    const tx = transferResult.transaction
    return (
      <div className="transfer-page animate-fade-in">
        <div className="transfer-success-container">
          {/* Success Header */}
          <div className="transfer-success-header">
            <div className="success-icon-ring">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            </div>
            <h2 className="success-title">Transfer Successful!</h2>
            <p className="success-subtitle">Your money is on its way</p>
          </div>

          {/* Amount Summary */}
          <div className="success-amount-card">
            <div className="success-amount-row">
              <div className="success-amount-block">
                <span className="success-amount-label">Sent</span>
                <span className="success-amount-value">AED {parseFloat(tx.amountAED).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="success-arrow">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="5" y1="12" x2="19" y2="12"/>
                  <polyline points="12 5 19 12 12 19"/>
                </svg>
              </div>
              <div className="success-amount-block">
                <span className="success-amount-label">Received</span>
                <span className="success-amount-value received">{tx.currencySymbol}{parseFloat(tx.convertedAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </div>

          {/* Transaction Details */}
          <div className="success-details-card">
            <div className="success-detail">
              <span className="success-detail-label">Receipt Number</span>
              <span className="success-detail-value mono">{tx.receiptNumber}</span>
            </div>
            <div className="success-detail">
              <span className="success-detail-label">Exchange House</span>
              <span className="success-detail-value">{tx.exchangeHouseName}</span>
            </div>
            <div className="success-detail">
              <span className="success-detail-label">Applied Rate</span>
              <span className="success-detail-value">1 AED = {tx.currencySymbol}{tx.appliedRate}</span>
            </div>
            <div className="success-detail">
              <span className="success-detail-label">Origin Bank (UAE)</span>
              <span className="success-detail-value mono">{tx.originBankAccount}</span>
            </div>
            <div className="success-detail">
              <span className="success-detail-label">Destination Bank ({tx.destinationCountry})</span>
              <span className="success-detail-value mono">{tx.destinationBankAccount}</span>
            </div>
            <div className="success-detail">
              <span className="success-detail-label">Date & Time</span>
              <span className="success-detail-value">{new Date(tx.timestamp).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</span>
            </div>
          </div>

          {/* Savings */}
          {parseFloat(tx.savings) > 0 && (
            <div className="success-savings-card">
              <div className="savings-icon">💰</div>
              <div className="savings-info">
                <span className="savings-label">You saved with AEDirect</span>
                <span className="savings-value">{tx.currencySymbol}{parseFloat(tx.savings).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                <span className="savings-sub">{tx.savingsPercent}% better than worst rate</span>
              </div>
            </div>
          )}

          {/* Email Status */}
          <div className="success-email-status">
            {transferResult.emailSent ? (
              <span className="email-sent">📧 Confirmation email sent to {tx.userEmail}</span>
            ) : (
              <span className="email-pending">📧 Email confirmation will be sent shortly</span>
            )}
          </div>

          {/* Actions */}
          <button className="transfer-new-btn" onClick={handleNewTransfer} id="new-transfer-btn">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="5" x2="12" y2="19"/>
              <line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            Make Another Transfer
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="transfer-page animate-fade-in">
      {/* Page Header */}
      <div className="transfer-header">
        <div className="transfer-header-left">
          <h1 className="transfer-title">Transfer Money</h1>
          <p className="transfer-subtitle">
            Send AED to {currencyInfo.flag} {currencyInfo.country} instantly at the best rates
          </p>
        </div>
        <div className="transfer-header-badge">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          </svg>
          Secure Transfer
        </div>
      </div>

      {error && (
        <div className="transfer-error-banner">⚠️ {error}</div>
      )}

      <div className="transfer-grid">
        {/* Left Column — Form */}
        <div className="transfer-form-column">

          {/* Exchange House Selector */}
          <div className="transfer-card">
            <h3 className="transfer-card-title">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
                <line x1="2" y1="7" x2="22" y2="7"/>
              </svg>
              Select Exchange House
            </h3>
            <div className="house-selector-grid">
              {exchangeHouses.map((house, idx) => (
                <button
                  key={house.id}
                  className={`house-option ${selectedHouseId === house.id ? 'selected' : ''} ${idx === 0 ? 'best' : ''}`}
                  onClick={() => setSelectedHouseId(house.id)}
                  id={`house-option-${house.id}`}
                >
                  <div className="house-option-left">
                    <div className="house-option-logo" style={{ background: `${house.color}22` }}>
                      <img src={house.logo} alt={house.shortName} className="exchange-logo-img" />
                    </div>
                    <div className="house-option-info">
                      <span className="house-option-name">{house.shortName}</span>
                      <span className="house-option-fees">{house.fees}</span>
                    </div>
                  </div>
                  <div className="house-option-right">
                    <span className="house-option-rate">{currencyInfo.symbol}{house.currentRate.toFixed(4)}</span>
                    {idx === 0 && <span className="house-option-best-badge">Best</span>}
                  </div>
                  {selectedHouseId === house.id && (
                    <div className="house-option-check">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Amount Input */}
          <div className="transfer-card">
            <h3 className="transfer-card-title">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="1" x2="12" y2="23"/>
                <path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>
              </svg>
              Transfer Amount
            </h3>
            <div className="amount-input-wrapper">
              <div className="amount-input-group">
                <span className="amount-currency-tag">AED</span>
                <input
                  type="number"
                  className="amount-input"
                  placeholder="Enter amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  min="1"
                  step="0.01"
                  id="transfer-amount-input"
                />
              </div>
              {parsedAmount > 0 && appliedRate > 0 && (
                <div className="converted-display animate-fade-in">
                  <div className="converted-arrow">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="12" y1="5" x2="12" y2="19"/>
                      <polyline points="19 12 12 19 5 12"/>
                    </svg>
                  </div>
                  <div className="converted-result">
                    <span className="converted-label">You will receive</span>
                    <span className="converted-value">
                      {currencyInfo.flag} {currencyInfo.symbol}{convertedAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span className="converted-rate">
                      Rate: 1 AED = {currencyInfo.symbol}{appliedRate.toFixed(4)} · via {selectedHouse?.shortName}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bank Accounts */}
          <div className="transfer-card">
            <h3 className="transfer-card-title">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>
                <polyline points="9 22 9 12 15 12 15 22"/>
              </svg>
              Bank Accounts
            </h3>
            <div className="bank-fields">
              <div className="bank-field-group">
                <label className="bank-field-label">
                  🇦🇪 Origin Bank Account (UAE)
                </label>
                <input
                  type="text"
                  className="bank-field-input"
                  placeholder="Enter your UAE bank account number"
                  value={originBank}
                  onChange={(e) => setOriginBank(e.target.value)}
                  id="origin-bank-input"
                />
              </div>
              <div className="bank-field-group">
                <label className="bank-field-label">
                  {currencyInfo.flag} Destination Bank Account ({currencyInfo.country})
                </label>
                <input
                  type="text"
                  className="bank-field-input"
                  placeholder={`Enter your ${currencyInfo.country} bank account number`}
                  value={destBank}
                  onChange={(e) => setDestBank(e.target.value)}
                  id="dest-bank-input"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column — Summary */}
        <div className="transfer-summary-column">
          <div className="transfer-summary-card">
            <h3 className="summary-title">Transfer Summary</h3>

            {/* Summary items */}
            <div className="summary-items">
              <div className="summary-item">
                <span className="summary-item-label">Exchange House</span>
                <span className="summary-item-value">{selectedHouse?.shortName || '—'}</span>
              </div>
              <div className="summary-item">
                <span className="summary-item-label">You Send</span>
                <span className="summary-item-value">AED {parsedAmount > 0 ? parsedAmount.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '0.00'}</span>
              </div>
              <div className="summary-divider"></div>
              <div className="summary-item">
                <span className="summary-item-label">Exchange Rate</span>
                <span className="summary-item-value">{appliedRate > 0 ? `${currencyInfo.symbol}${appliedRate.toFixed(4)}` : '—'}</span>
              </div>
              <div className="summary-item">
                <span className="summary-item-label">Fees</span>
                <span className="summary-item-value fees">{selectedHouse?.fees || '—'}</span>
              </div>
              <div className="summary-divider"></div>
              <div className="summary-item highlight">
                <span className="summary-item-label">Recipient Gets</span>
                <span className="summary-item-value large">
                  {currencyInfo.symbol}{convertedAmount > 0 ? convertedAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
                </span>
              </div>
            </div>

            {/* Savings Display */}
            {parsedAmount > 0 && savings > 0 && (
              <div className="summary-savings animate-fade-in">
                <div className="savings-badge">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/>
                    <polyline points="17 6 23 6 23 12"/>
                  </svg>
                  AEDirect Savings
                </div>
                <div className="savings-amount">
                  {currencyInfo.symbol}{savings.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div className="savings-detail">
                  {savingsPercent.toFixed(2)}% more than the worst available rate ({currencyInfo.symbol}{worstRate.toFixed(4)})
                </div>
                <div className="savings-best-rate">
                  Best rate applied: {currencyInfo.symbol}{appliedRate.toFixed(4)} via {selectedHouse?.shortName}
                </div>
              </div>
            )}

            {/* Transfer Error */}
            {transferError && (
              <div className="transfer-error-msg animate-fade-in">
                ⚠️ {transferError}
              </div>
            )}

            {/* Transfer Button */}
            <button
              className={`transfer-submit-btn ${transferring ? 'loading' : ''} ${!isValid ? 'disabled' : ''}`}
              onClick={handleTransfer}
              disabled={!isValid || transferring}
              id="transfer-submit-btn"
            >
              {transferring ? (
                <>
                  <div className="transfer-btn-spinner"></div>
                  Processing Transfer...
                </>
              ) : (
                <>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="22" y1="2" x2="11" y2="13"/>
                    <polygon points="22 2 15 22 11 13 2 9 22 2"/>
                  </svg>
                  Transfer Now
                </>
              )}
            </button>

            {/* Validation hints */}
            {!isValid && parsedAmount > 0 && (
              <div className="validation-hints">
                {!selectedHouseId && <span>• Select an exchange house</span>}
                {originBank.trim().length < 4 && <span>• Enter origin bank account (min 4 chars)</span>}
                {destBank.trim().length < 4 && <span>• Enter destination bank account (min 4 chars)</span>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default TransferNow
