import { useState, useEffect } from 'react'
import { signOut } from 'firebase/auth'
import { auth } from '../firebase.js'
import ExchangeRates from '../components/ExchangeRates.jsx'
import Chatbot from '../components/Chatbot.jsx'
import Predictions from '../components/Predictions.jsx'
import TransferLater from '../components/TransferLater.jsx'
import TransferNow from '../components/TransferNow.jsx'
import Profile from './Profile.jsx'
import './Dashboard.css'

const ALL_CURRENCIES = [
  { code: 'INR', flag: '🇮🇳', name: 'Indian Rupee' },
  { code: 'PKR', flag: '🇵🇰', name: 'Pakistani Rupee' },
  { code: 'PHP', flag: '🇵🇭', name: 'Philippine Peso' },
  { code: 'BDT', flag: '🇧🇩', name: 'Bangladeshi Taka' },
  { code: 'LKR', flag: '🇱🇰', name: 'Sri Lankan Rupee' },
  { code: 'NPR', flag: '🇳🇵', name: 'Nepalese Rupee' },
  { code: 'EGP', flag: '🇪🇬', name: 'Egyptian Pound' },
  { code: 'EUR', flag: '🇪🇺', name: 'Euro' },
  { code: 'GBP', flag: '🇬🇧', name: 'British Pound' },
  { code: 'USD', flag: '🇺🇸', name: 'US Dollar' },
]

function Dashboard({ user }) {
  const [activeTab, setActiveTab] = useState('rates')
  const [transferHouseId, setTransferHouseId] = useState(null)
  const [showUserMenu, setShowUserMenu] = useState(false)
  const [showCurrencyMenu, setShowCurrencyMenu] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const [currency, setCurrency] = useState(() => {
    return localStorage.getItem('cashline-currency') || 'INR'
  })

  const handleCurrencyChange = (newCurrency) => {
    setCurrency(newCurrency)
    localStorage.setItem('cashline-currency', newCurrency)
    setShowCurrencyMenu(false)
  }

  const handleLogout = async () => {
    try { await signOut(auth) } catch (err) { console.error('Logout error:', err) }
  }

  const handleTransferClick = (houseId) => {
    setTransferHouseId(houseId || null)
    setActiveTab('transfer')
  }

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClick = (e) => {
      if (showUserMenu && !e.target.closest('.navbar-user')) {
        setShowUserMenu(false)
      }
      if (showCurrencyMenu && !e.target.closest('.navbar-currency-selector')) {
        setShowCurrencyMenu(false)
      }
    }
    document.addEventListener('click', handleClick)
    return () => document.removeEventListener('click', handleClick)
  }, [showUserMenu, showCurrencyMenu])

  const avatarContent = user?.photoURL
    ? <img src={user.photoURL} alt="" className="navbar-avatar-img" referrerPolicy="no-referrer" />
    : (user?.avatar || 'U')

  const currentCurrencyInfo = ALL_CURRENCIES.find(c => c.code === currency) || ALL_CURRENCIES[0]

  if (showProfile) {
    return (
      <div className="dashboard">
        <nav className="navbar">
          <div className="navbar-inner">
            <div className="navbar-left">
              <div className="navbar-logo">
                <div className="navbar-logo-icon"><svg width="28" height="28" viewBox="0 0 40 40" fill="none"><path d="M20 4L34 12V28L20 36L6 28V12L20 4Z" fill="url(#navGrad)" stroke="rgba(255,255,255,0.2)" strokeWidth="1"/><path d="M20 12L28 16.5V25.5L20 30L12 25.5V16.5L20 12Z" fill="rgba(255,255,255,0.15)" stroke="rgba(255,255,255,0.3)" strokeWidth="0.5"/><defs><linearGradient id="navGrad" x1="6" y1="4" x2="34" y2="36"><stop offset="0%" stopColor="#6366f1"/><stop offset="100%" stopColor="#06b6d4"/></linearGradient></defs></svg></div>
                <span className="navbar-logo-text">CashLine</span>
              </div>
            </div>
            <div className="navbar-right">
              <div className="navbar-live-badge"><span className="live-dot"></span>Live</div>
            </div>
          </div>
        </nav>
        <main className="dashboard-content">
          <Profile
            user={user}
            onBack={() => setShowProfile(false)}
            currency={currency}
            onCurrencyChange={handleCurrencyChange}
          />
        </main>
      </div>
    )
  }

  return (
    <div className="dashboard">
      <nav className="navbar">
        <div className="navbar-inner">
          <div className="navbar-left">
            <div className="navbar-logo">
              <div className="navbar-logo-icon"><svg width="28" height="28" viewBox="0 0 40 40" fill="none"><path d="M20 4L34 12V28L20 36L6 28V12L20 4Z" fill="url(#navGrad)" stroke="rgba(255,255,255,0.2)" strokeWidth="1"/><path d="M20 12L28 16.5V25.5L20 30L12 25.5V16.5L20 12Z" fill="rgba(255,255,255,0.15)" stroke="rgba(255,255,255,0.3)" strokeWidth="0.5"/><defs><linearGradient id="navGrad" x1="6" y1="4" x2="34" y2="36"><stop offset="0%" stopColor="#6366f1"/><stop offset="100%" stopColor="#06b6d4"/></linearGradient></defs></svg></div>
              <span className="navbar-logo-text">CashLine</span>
            </div>
          </div>

          <div className="navbar-tabs">
            <button className={`navbar-tab ${activeTab === 'rates' ? 'active' : ''}`} onClick={() => setActiveTab('rates')} id="tab-rates">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
              Exchange Rates
            </button>
            <button className={`navbar-tab ${activeTab === 'chatbot' ? 'active' : ''}`} onClick={() => setActiveTab('chatbot')} id="tab-chatbot">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>
              AI Advisor
            </button>
            <button className={`navbar-tab ${activeTab === 'predictions' ? 'active' : ''}`} onClick={() => setActiveTab('predictions')} id="tab-predictions">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2a4 4 0 014 4c0 1.95-1.4 3.57-3.25 3.92A3.5 3.5 0 0116 13.5V14a2 2 0 01-2 2h-4a2 2 0 01-2-2v-.5a3.5 3.5 0 013.25-3.58A4 4 0 018 6a4 4 0 014-4z"/><line x1="9" y1="18" x2="15" y2="18"/><line x1="10" y1="21" x2="14" y2="21"/></svg>
              Predictions
            </button>
            <button className={`navbar-tab ${activeTab === 'transfer-later' ? 'active' : ''}`} onClick={() => setActiveTab('transfer-later')} id="tab-transfer-later">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
              Transfer Later
            </button>
            <button className={`navbar-tab ${activeTab === 'transfer' ? 'active' : ''}`} onClick={() => setActiveTab('transfer')} id="tab-transfer">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
              Transfer Now
            </button>
          </div>

          <div className="navbar-right">
            {/* Currency Dropdown Selector */}
            <div className="navbar-currency-selector" onClick={() => setShowCurrencyMenu(!showCurrencyMenu)}>
              <div className={`navbar-currency-badge clickable ${showCurrencyMenu ? 'open' : ''}`} title="Switch currency">
                {currentCurrencyInfo.flag} {currency}
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className={`currency-chevron ${showCurrencyMenu ? 'open' : ''}`}>
                  <polyline points="6 9 12 15 18 9"/>
                </svg>
              </div>
              {showCurrencyMenu && (
                <div className="currency-dropdown animate-fade-in">
                  <div className="currency-dropdown-title">Select Currency</div>
                  {ALL_CURRENCIES.map(c => (
                    <button
                      key={c.code}
                      className={`currency-dropdown-item ${currency === c.code ? 'active' : ''}`}
                      onClick={(e) => { e.stopPropagation(); handleCurrencyChange(c.code) }}
                    >
                      <span className="cdi-flag">{c.flag}</span>
                      <span className="cdi-code">{c.code}</span>
                      <span className="cdi-name">{c.name}</span>
                      {currency === c.code && (
                        <svg className="cdi-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                          <polyline points="20 6 9 17 4 12"/>
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="navbar-live-badge"><span className="live-dot"></span>Live</div>
            <div className="navbar-user" onClick={() => setShowUserMenu(!showUserMenu)}>
              <div className="navbar-avatar" id="user-avatar">{avatarContent}</div>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className={`chevron ${showUserMenu ? 'open' : ''}`}><polyline points="6 9 12 15 18 9"/></svg>
              {showUserMenu && (
                <div className="user-dropdown animate-fade-in">
                  <div className="dropdown-header">
                    <div className="dropdown-avatar">{user?.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" style={{width:'100%',height:'100%',borderRadius:'50%',objectFit:'cover'}}/> : (user?.avatar || 'U')}</div>
                    <div><div className="dropdown-name">{user?.name || 'User'}</div><div className="dropdown-email">{user?.email || ''}</div></div>
                  </div>
                  <div className="dropdown-divider"></div>
                  <button className="dropdown-item" onClick={() => { setShowProfile(true); setShowUserMenu(false) }} id="profile-btn">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    Profile & Settings
                  </button>
                  <button className="dropdown-item" onClick={handleLogout} id="logout-btn">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      <main className="dashboard-content">
        <div className="tab-content" key={activeTab + currency + (activeTab === 'transfer' ? transferHouseId : '')}>
          {activeTab === 'rates' && <ExchangeRates currency={currency} onTransferClick={handleTransferClick} />}
          {activeTab === 'chatbot' && <Chatbot currency={currency} />}
          {activeTab === 'predictions' && <Predictions currency={currency} onCurrencyChange={handleCurrencyChange} />}
          {activeTab === 'transfer-later' && <TransferLater user={user} currency={currency} onTransferClick={handleTransferClick} />}
          {activeTab === 'transfer' && <TransferNow user={user} currency={currency} preselectedHouseId={transferHouseId} />}
        </div>
      </main>
    </div>
  )
}

export default Dashboard

