import { useState, useRef, useEffect } from 'react'
import './Chatbot.css'

function getGreeting(currency) {
  return `Hello! 👋 I'm your AI Remittance Advisor powered by Gemini. I analyze exchange rates, market trends, and economic indicators to help you find the best time to transfer money from AED to ${currency}.

Here's what I can help with:
• **Best time to transfer** — I'll analyze trends and tell you when rates are most favorable
• **Rate comparison** — Compare current rates across all exchange houses
• **Market analysis** — Get insights on ${currency}/AED market trends
• **Transfer recommendations** — Personalized advice based on your amount

Just ask me anything about your remittance needs!`
}

function Chatbot({ currency = 'INR' }) {
  const [messages, setMessages] = useState([
    { id: 'welcome', role: 'assistant', content: getGreeting(currency), timestamp: new Date() }
  ])
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  const scrollToBottom = () => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }
  useEffect(() => { scrollToBottom() }, [messages, isTyping])

  const handleSend = async () => {
    const trimmed = input.trim()
    if (!trimmed || isTyping) return

    const userMsg = { id: `user-${Date.now()}`, role: 'user', content: trimmed, timestamp: new Date() }
    const updatedMessages = [...messages, userMsg]
    setMessages(updatedMessages)
    setInput('')
    setIsTyping(true)

    try {
      // Send conversation history (excluding welcome) for context
      const history = updatedMessages
        .filter(m => m.id !== 'welcome')
        .map(m => ({ role: m.role, content: m.content }))

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed, history: history.slice(0, -1), currency })
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || `Server error (${res.status})`)
      }

      const data = await res.json()
      setMessages(prev => [...prev, {
        id: `ai-${Date.now()}`, role: 'assistant', content: data.response, timestamp: new Date()
      }])
    } catch (err) {
      setMessages(prev => [...prev, {
        id: `err-${Date.now()}`, role: 'assistant',
        content: `⚠️ ${err.message || 'Failed to get response. Please try again.'}`,
        timestamp: new Date()
      }])
    } finally {
      setIsTyping(false)
    }
  }

  const handleKeyDown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() } }
  const handleQuickAction = (text) => { setInput(text); setTimeout(() => inputRef.current?.focus(), 100) }

  const formatContent = (content) => {
    let html = content
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/^[•·] (.+)$/gm, '<li>$1</li>')
      .replace(/\n/g, '<br/>')
    return html
  }

  const suggestions = [
    'When is the best time to transfer?',
    'Compare all exchange rates',
    'I want to transfer AED 5,000',
    'Market outlook for AED-INR'
  ]

  return (
    <div className="chatbot animate-fade-in">
      <div className="chat-header">
        <div className="chat-header-left">
          <div className="chat-ai-avatar"><svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 2L18 6V12L12 16L6 12V6L12 2Z" fill="url(#aiGrad)" opacity="0.9"/><circle cx="12" cy="9" r="2" fill="white" opacity="0.8"/><defs><linearGradient id="aiGrad" x1="6" y1="2" x2="18" y2="16"><stop offset="0%" stopColor="#6366f1"/><stop offset="100%" stopColor="#06b6d4"/></linearGradient></defs></svg></div>
          <div><h2 className="chat-header-title">AI Remittance Advisor</h2><p className="chat-header-subtitle"><span className="chat-online-dot"></span>Powered by Gemini · Session-based privacy</p></div>
        </div>
        <div className="chat-header-right"><div className="chat-privacy-badge"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>No data stored</div></div>
      </div>

      <div className="chat-messages" id="chat-messages">
        {messages.map((msg) => (
          <div key={msg.id} className={`chat-message ${msg.role === 'user' ? 'chat-message-user' : 'chat-message-ai'}`}>
            {msg.role === 'assistant' && <div className="chat-message-avatar"><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2L18 6V12L12 16L6 12V6L12 2Z" fill="url(#msgG)" opacity="0.9"/><circle cx="12" cy="9" r="2" fill="white" opacity="0.8"/><defs><linearGradient id="msgG" x1="6" y1="2" x2="18" y2="16"><stop offset="0%" stopColor="#6366f1"/><stop offset="100%" stopColor="#06b6d4"/></linearGradient></defs></svg></div>}
            <div className="chat-message-bubble">
              <div className="chat-message-content" dangerouslySetInnerHTML={{ __html: formatContent(msg.content) }} />
              <span className="chat-message-time">{msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
          </div>
        ))}
        {isTyping && (
          <div className="chat-message chat-message-ai">
            <div className="chat-message-avatar"><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2L18 6V12L12 16L6 12V6L12 2Z" fill="url(#tG)" opacity="0.9"/><circle cx="12" cy="9" r="2" fill="white" opacity="0.8"/><defs><linearGradient id="tG" x1="6" y1="2" x2="18" y2="16"><stop offset="0%" stopColor="#6366f1"/><stop offset="100%" stopColor="#06b6d4"/></linearGradient></defs></svg></div>
            <div className="chat-message-bubble typing-bubble"><div className="typing-indicator"><span></span><span></span><span></span></div></div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {messages.length <= 1 && (
        <div className="chat-quick-actions">
          {suggestions.map((q, i) => <button key={i} className="quick-action-btn" onClick={() => handleQuickAction(q)}>{q}</button>)}
        </div>
      )}

      <div className="chat-input-area">
        <div className="chat-input-wrapper">
          <textarea ref={inputRef} className="chat-input" placeholder="Ask about exchange rates, best transfer timing, or market outlook..." value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown} rows={1} id="chat-input" />
          <button className={`chat-send-btn ${input.trim() ? 'active' : ''}`} onClick={handleSend} disabled={!input.trim() || isTyping} id="chat-send-btn">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
          </button>
        </div>
        <p className="chat-disclaimer">AI responses are for informational purposes only. Not financial advice. Session resets on page reload.</p>
      </div>
    </div>
  )
}

export default Chatbot
