import { useState, useEffect } from 'react'
import { signOut, deleteUser, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth'
import { auth } from '../firebase.js'
import './Profile.css'

const CURRENCIES = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', flag: '🇮🇳' },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: '₨', flag: '🇵🇰' },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', flag: '🇵🇭' },
  { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳', flag: '🇧🇩' },
  { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'Rs', flag: '🇱🇰' },
  { code: 'NPR', name: 'Nepalese Rupee', symbol: 'Rs', flag: '🇳🇵' },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', flag: '🇪🇬' },
  { code: 'EUR', name: 'Euro', symbol: '€', flag: '🇪🇺' },
  { code: 'GBP', name: 'British Pound', symbol: '£', flag: '🇬🇧' },
  { code: 'USD', name: 'US Dollar', symbol: '$', flag: '🇺🇸' },
]

function Profile({ user, onBack, currency, onCurrencyChange }) {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [saved, setSaved] = useState(false)
  const [bankSaved, setBankSaved] = useState(false)
  const [originBank, setOriginBank] = useState(() => localStorage.getItem('aedirect-bank-origin') || '')
  const [destBanks, setDestBanks] = useState(() => {
    const banks = {}
    CURRENCIES.forEach(c => {
      banks[c.code] = localStorage.getItem(`aedirect-bank-dest-${c.code}`) || ''
    })
    return banks
  })

  const currentUser = auth.currentUser
  const isGoogleUser = currentUser?.providerData?.[0]?.providerId === 'google.com'
  const createdAt = currentUser?.metadata?.creationTime
    ? new Date(currentUser.metadata.creationTime).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Unknown'

  const handleCurrencyChange = (newCurrency) => {
    onCurrencyChange(newCurrency)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const handleOriginBankChange = (value) => {
    setOriginBank(value)
    localStorage.setItem('aedirect-bank-origin', value)
    setBankSaved(true)
    setTimeout(() => setBankSaved(false), 2000)
  }

  const handleDestBankChange = (code, value) => {
    setDestBanks(prev => ({ ...prev, [code]: value }))
    localStorage.setItem(`aedirect-bank-dest-${code}`, value)
    setBankSaved(true)
    setTimeout(() => setBankSaved(false), 2000)
  }

  const handleDeleteAccount = async () => {
    setDeleteLoading(true)
    setDeleteError('')
    try {
      await deleteUser(currentUser)
    } catch (error) {
      if (error.code === 'auth/requires-recent-login') {
        setDeleteError('Please sign out and sign in again before deleting your account (security requirement).')
      } else {
        setDeleteError(error.message)
      }
      setDeleteLoading(false)
    }
  }

  const handleLogout = async () => {
    try { await signOut(auth) } catch (err) { console.error('Logout error:', err) }
  }

  const avatarContent = user?.photoURL
    ? <img src={user.photoURL} alt="" className="profile-avatar-img" referrerPolicy="no-referrer" />
    : <span className="profile-avatar-letter">{user?.avatar || 'U'}</span>

  return (
    <div className="profile-page animate-fade-in">
      <button className="profile-back-btn" onClick={onBack}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        Back to Dashboard
      </button>

      <div className="profile-container">
        {/* User Info Card */}
        <div className="profile-card">
          <div className="profile-card-header">
            <h2 className="profile-card-title">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/>
                <circle cx="12" cy="7" r="4"/>
              </svg>
              Account Details
            </h2>
          </div>
          <div className="profile-user-info">
            <div className="profile-avatar-large">{avatarContent}</div>
            <div className="profile-details">
              <div className="profile-detail-row">
                <span className="profile-detail-label">Name</span>
                <span className="profile-detail-value">{user?.name || 'User'}</span>
              </div>
              <div className="profile-detail-row">
                <span className="profile-detail-label">Email</span>
                <span className="profile-detail-value">{user?.email || 'N/A'}</span>
              </div>
              <div className="profile-detail-row">
                <span className="profile-detail-label">Sign-in method</span>
                <span className="profile-detail-value">
                  {isGoogleUser ? (
                    <span className="profile-provider-badge google">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                      Google
                    </span>
                  ) : (
                    <span className="profile-provider-badge email">✉️ Email / Password</span>
                  )}
                </span>
              </div>
              <div className="profile-detail-row">
                <span className="profile-detail-label">Member since</span>
                <span className="profile-detail-value">{createdAt}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Currency Preferences */}
        <div className="profile-card">
          <div className="profile-card-header">
            <h2 className="profile-card-title">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"/>
                <line x1="2" y1="12" x2="22" y2="12"/>
                <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/>
              </svg>
              Currency Preferences
            </h2>
            {saved && <span className="profile-saved-badge">✓ Saved</span>}
          </div>
          <p className="profile-card-desc">Choose which currency you want to convert AED to. This will update all exchange rates, charts, and AI advisor recommendations.</p>
          <div className="currency-grid">
            {CURRENCIES.map(c => (
              <button
                key={c.code}
                className={`currency-option ${currency === c.code ? 'active' : ''}`}
                onClick={() => handleCurrencyChange(c.code)}
              >
                <span className="currency-flag">{c.flag}</span>
                <div className="currency-info">
                  <span className="currency-code">{c.code}</span>
                  <span className="currency-name">{c.name}</span>
                </div>
                {currency === c.code && (
                  <svg className="currency-check" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Bank Accounts */}
        <div className="profile-card">
          <div className="profile-card-header">
            <h2 className="profile-card-title">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>
                <polyline points="9 22 9 12 15 12 15 22"/>
              </svg>
              Bank Accounts
            </h2>
            {bankSaved && <span className="profile-saved-badge">✓ Saved</span>}
          </div>
          <p className="profile-card-desc">
            Add your bank account numbers for transfers. These are used when making transfers via the Transfer Now tab.
          </p>

          {/* Origin Bank */}
          <div className="bank-account-section">
            <h4 className="bank-section-title">🇦🇪 Origin Bank Account (UAE)</h4>
            <input
              type="text"
              className="bank-account-input"
              placeholder="Enter your UAE bank account number"
              value={originBank}
              onChange={(e) => handleOriginBankChange(e.target.value)}
              id="profile-origin-bank"
            />
          </div>

          {/* Destination Banks */}
          <div className="bank-account-section">
            <h4 className="bank-section-title">Destination Bank Accounts</h4>
            <p className="bank-section-desc">Add bank account numbers for each destination country you transfer to.</p>
            <div className="dest-bank-grid">
              {CURRENCIES.map(c => (
                <div key={c.code} className="dest-bank-item">
                  <label className="dest-bank-label">
                    <span className="dest-bank-flag">{c.flag}</span>
                    {c.code}
                  </label>
                  <input
                    type="text"
                    className="bank-account-input"
                    placeholder={`${c.name} bank account`}
                    value={destBanks[c.code]}
                    onChange={(e) => handleDestBankChange(c.code, e.target.value)}
                    id={`profile-dest-bank-${c.code}`}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="profile-card">
          <div className="profile-card-header">
            <h2 className="profile-card-title">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z"/>
              </svg>
              Account Actions
            </h2>
          </div>

          <div className="profile-actions">
            <button className="profile-action-btn signout" onClick={handleLogout}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/>
                <polyline points="16 17 21 12 16 7"/>
                <line x1="21" y1="12" x2="9" y2="12"/>
              </svg>
              Sign Out
            </button>

            {!showDeleteConfirm ? (
              <button className="profile-action-btn danger" onClick={() => setShowDeleteConfirm(true)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                  <line x1="10" y1="11" x2="10" y2="17"/>
                  <line x1="14" y1="11" x2="14" y2="17"/>
                </svg>
                Delete Account
              </button>
            ) : (
              <div className="delete-confirm">
                <p className="delete-warning">⚠️ This will permanently delete your account. This action cannot be undone.</p>
                {deleteError && <p className="delete-error">{deleteError}</p>}
                <div className="delete-confirm-buttons">
                  <button className="profile-action-btn cancel" onClick={() => { setShowDeleteConfirm(false); setDeleteError('') }}>Cancel</button>
                  <button className="profile-action-btn confirm-delete" onClick={handleDeleteAccount} disabled={deleteLoading}>
                    {deleteLoading ? 'Deleting...' : 'Yes, Delete My Account'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default Profile
