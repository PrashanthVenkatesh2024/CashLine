import express from 'express'
import cors from 'cors'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { execSync } from 'child_process'
import { readFileSync } from 'fs'
import chatRouter from './routes/chat.js'
import ratesRouter from './routes/rates.js'
import transferRouter from './routes/transfer.js'
import { startRateFetcher } from './services/rateFetcher.js'

// Read .env manually to avoid dotenv caching issues
const __dirname = dirname(fileURLToPath(import.meta.url))
const envPath = join(__dirname, '.env')
try {
  const envContent = readFileSync(envPath, 'utf-8')
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim()
    if (trimmed && !trimmed.startsWith('#')) {
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx > 0) {
        const key = trimmed.substring(0, eqIdx).trim()
        const val = trimmed.substring(eqIdx + 1).trim()
        process.env[key] = val
      }
    }
  }
} catch (e) {
  console.warn('⚠️  Could not read .env file:', e.message)
}

const app = express()
const PORT = process.env.PORT || 3001

// Kill any existing process on the port before starting
try {
  execSync(`lsof -ti:${PORT} | xargs kill -9 2>/dev/null`, { stdio: 'ignore' })
} catch (e) {
  // No process to kill, that's fine
}

// Middleware
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000'],
  methods: ['GET', 'POST'],
  credentials: true
}))
app.use(express.json())

// Routes
app.use('/api/chat', chatRouter)
app.use('/api/rates', ratesRouter)
app.use('/api/transfer', transferRouter)

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

app.listen(PORT, async () => {
  console.log(`✅ AEDirect server running on http://localhost:${PORT}`)
  console.log(`   Gemini API: ${process.env.GEMINI_API_KEY ? 'configured (' + process.env.GEMINI_API_KEY.substring(0, 8) + '...)' : '⚠️  NOT SET'}`)
  
  // Start fetching live exchange rates
  await startRateFetcher()
})
