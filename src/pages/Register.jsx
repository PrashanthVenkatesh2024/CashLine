import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createUserWithEmailAndPassword, updateProfile, signInWithPopup } from 'firebase/auth'
import { auth, googleProvider } from '../firebase.js'
import './Register.css'

function Register() {
  const [formData, setFormData] = useState({ name: '', email: '', password: '', confirmPassword: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const fbErr = (code) => {
    const m = { 'auth/email-already-in-use': 'An account with this email already exists.', 'auth/invalid-email': 'Please enter a valid email.', 'auth/weak-password': 'Password too weak. Use at least 6 characters.', 'auth/popup-closed-by-user': 'Google sign-in cancelled.', 'auth/network-request-failed': 'Network error.' }
    return m[code] || 'An error occurred. Please try again.'
  }

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value })

  const handleSubmit = async (e) => {
    e.preventDefault(); setError('')
    if (!formData.name || !formData.email || !formData.password || !formData.confirmPassword) { setError('Please fill in all fields'); return }
    if (formData.password.length < 8) { setError('Password must be at least 8 characters'); return }
    if (formData.password !== formData.confirmPassword) { setError('Passwords do not match'); return }
    setIsLoading(true)
    try {
      const cred = await createUserWithEmailAndPassword(auth, formData.email, formData.password)
      await updateProfile(cred.user, { displayName: formData.name })
      navigate('/dashboard')
    } catch (err) { setError(fbErr(err.code)) } finally { setIsLoading(false) }
  }

  const handleGoogle = async () => {
    setError(''); setIsLoading(true)
    try { await signInWithPopup(auth, googleProvider); navigate('/dashboard') }
    catch (err) { if (err.code !== 'auth/popup-closed-by-user') setError(fbErr(err.code)) }
    finally { setIsLoading(false) }
  }

  const getStrength = () => {
    const p = formData.password; if (!p) return { level: 0, text: '', color: '' }
    let s = 0; if (p.length >= 8) s++; if (p.length >= 12) s++; if (/[A-Z]/.test(p)) s++; if (/[0-9]/.test(p)) s++; if (/[^A-Za-z0-9]/.test(p)) s++
    if (s <= 1) return { level: 1, text: 'Weak', color: 'var(--color-danger)' }
    if (s <= 2) return { level: 2, text: 'Fair', color: 'var(--color-warning)' }
    if (s <= 3) return { level: 3, text: 'Good', color: 'var(--color-accent)' }
    return { level: 4, text: 'Strong', color: 'var(--color-success)' }
  }
  const strength = getStrength()

  return (
    <div className="login-page">
      <div className="login-bg"><div className="login-bg-orb login-bg-orb-1"></div><div className="login-bg-orb login-bg-orb-2"></div><div className="login-bg-orb login-bg-orb-3"></div><div className="login-bg-grid"></div></div>
      <div className="register-container">
        <div className="login-card">
          <div className="register-logo">
            <div className="login-logo-icon"><svg width="40" height="40" viewBox="0 0 40 40" fill="none"><path d="M20 4L34 12V28L20 36L6 28V12L20 4Z" fill="url(#grad2)" stroke="rgba(255,255,255,0.2)" strokeWidth="1"/><path d="M20 12L28 16.5V25.5L20 30L12 25.5V16.5L20 12Z" fill="rgba(255,255,255,0.15)" stroke="rgba(255,255,255,0.3)" strokeWidth="0.5"/><defs><linearGradient id="grad2" x1="6" y1="4" x2="34" y2="36"><stop offset="0%" stopColor="#6366f1"/><stop offset="100%" stopColor="#06b6d4"/></linearGradient></defs></svg></div>
            <span className="login-logo-text">CashLine</span>
          </div>
          <div className="login-card-header"><h2>Create your account</h2><p>Start tracking the best exchange rates today</p></div>
          {error && <div className="login-error animate-fade-in"><svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 1C4.15 1 1 4.15 1 8s3.15 7 7 7 7-3.15 7-7S11.85 1 8 1zm0 11a1 1 0 110-2 1 1 0 010 2zm1-3.5a1 1 0 01-2 0V5a1 1 0 012 0v3.5z"/></svg>{error}</div>}

          <button className="login-google-btn" onClick={handleGoogle} disabled={isLoading} type="button" id="google-register-btn">
            <svg width="20" height="20" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
            Continue with Google
          </button>
          <div className="login-divider"><span>or register with email</span></div>

          <form onSubmit={handleSubmit} className="login-form">
            <div className="input-group"><label htmlFor="reg-name">Full name</label><div className="input-wrapper"><svg className="input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg><input id="reg-name" name="name" type="text" placeholder="John Doe" value={formData.name} onChange={handleChange}/></div></div>
            <div className="input-group"><label htmlFor="reg-email">Email address</label><div className="input-wrapper"><svg className="input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M22 4L12 13L2 4"/></svg><input id="reg-email" name="email" type="email" placeholder="you@example.com" value={formData.email} onChange={handleChange}/></div></div>
            <div className="input-group"><label htmlFor="reg-password">Password</label><div className="input-wrapper"><svg className="input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg><input id="reg-password" name="password" type={showPassword ? 'text' : 'password'} placeholder="Min. 8 characters" value={formData.password} onChange={handleChange}/><button type="button" className="input-toggle" onClick={() => setShowPassword(!showPassword)} tabIndex={-1}>{showPassword ? '🙈' : '👁️'}</button></div>
              {formData.password && <div className="password-strength"><div className="strength-bars">{[1,2,3,4].map(i => <div key={i} className="strength-bar" style={{background: i <= strength.level ? strength.color : 'var(--border-subtle)'}}/>)}</div><span style={{color: strength.color}}>{strength.text}</span></div>}
            </div>
            <div className="input-group"><label htmlFor="reg-confirm">Confirm password</label><div className="input-wrapper"><svg className="input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg><input id="reg-confirm" name="confirmPassword" type="password" placeholder="Re-enter password" value={formData.confirmPassword} onChange={handleChange}/>{formData.confirmPassword && formData.password === formData.confirmPassword && <span className="input-check">✓</span>}</div></div>
            <button type="submit" className="login-submit-btn" disabled={isLoading} id="register-submit-btn">{isLoading ? <div className="btn-spinner"></div> : 'Create Account'}</button>
          </form>
          <p className="login-register-link">Already have an account? <Link to="/login">Sign in</Link></p>
        </div>
      </div>
    </div>
  )
}

export default Register
