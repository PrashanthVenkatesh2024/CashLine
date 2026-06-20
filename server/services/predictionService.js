/**
 * CashLine — Prediction Service Manager
 * 
 * Manages the Python LSTM prediction subprocess:
 * - Spawns predict_service.py as a child process
 * - Writes current_rates.json for the Python process to read
 * - Reads predictions.json and caches in memory
 * - Auto-restarts on crash (max 3 retries)
 */

import { spawn } from 'child_process'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { getLatestMidMarketRate, getHistory, CURRENCY_CODES } from '../db.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ML_DIR = join(__dirname, '..', 'ml')
const VENV_PYTHON = join(ML_DIR, 'venv', 'bin', 'python3')
const PREDICT_SCRIPT = join(ML_DIR, 'predict_service.py')
const CURRENT_RATES_FILE = join(ML_DIR, 'current_rates.json')
const PREDICTIONS_FILE = join(ML_DIR, 'predictions.json')

let pythonProcess = null
let cachedPredictions = null
let cacheTimestamp = null
let readInterval = null
let writeInterval = null
let restartCount = 0
const MAX_RESTARTS = 3

/**
 * Write current mid-market rates to JSON for the Python process
 */
function writeCurrentRates() {
  try {
    const rates = {}
    for (const code of CURRENCY_CODES) {
      const rate = getLatestMidMarketRate(code)
      if (rate !== null) {
        rates[code] = rate
        
        // Also include recent history for better predictions
        const history = getHistory(90, code)
        const allRates = []
        for (const entries of Object.values(history)) {
          for (const entry of entries) {
            allRates.push(entry.rate)
          }
        }
        // Average across houses to get mid-market approximation
        if (allRates.length > 0) {
          // Get unique timestamps and average rates per timestamp
          const historyForHouse = Object.values(history)[0]
          if (historyForHouse) {
            rates[`${code}_history`] = historyForHouse.map(e => e.rate)
          }
        }
      }
    }
    
    const data = {
      timestamp: new Date().toISOString(),
      rates
    }
    
    writeFileSync(CURRENT_RATES_FILE, JSON.stringify(data, null, 2))
  } catch (error) {
    console.error('  ❌ Error writing current rates:', error.message)
  }
}

/**
 * Read predictions from the JSON file produced by Python
 */
function readPredictions() {
  try {
    if (!existsSync(PREDICTIONS_FILE)) return
    
    const content = readFileSync(PREDICTIONS_FILE, 'utf-8')
    const data = JSON.parse(content)
    
    // Only update cache if predictions are fresh (not stale)
    if (data.generated_at !== cacheTimestamp) {
      cachedPredictions = data
      cacheTimestamp = data.generated_at
    }
  } catch (error) {
    // File might be being written to, ignore transient errors
  }
}

/**
 * Get cached predictions for a specific currency
 */
export function getPredictions(currency = 'INR') {
  if (!cachedPredictions || !cachedPredictions.predictions) return null
  return cachedPredictions.predictions[currency] || null
}

/**
 * Get all cached predictions
 */
export function getAllPredictions() {
  return cachedPredictions
}

/**
 * Start the Python prediction subprocess
 */
export async function startPredictionService() {
  // Check if models exist
  const modelsDir = join(ML_DIR, 'models')
  const hasModels = existsSync(join(modelsDir, 'INR_model.keras'))
  
  if (!hasModels) {
    console.log('  ⚠️  No trained models found. Run training first:')
    console.log('     cd server/ml && source venv/bin/activate && python3 train_model.py')
    console.log('  📊 Prediction service will start without ML predictions')
    return
  }
  
  // Check if venv Python exists
  if (!existsSync(VENV_PYTHON)) {
    console.log('  ⚠️  Python venv not found at:', VENV_PYTHON)
    console.log('  📊 Prediction service disabled')
    return
  }
  
  // Write initial rates
  writeCurrentRates()
  
  // Spawn Python process
  console.log('  🧠 Starting ML prediction service...')
  
  pythonProcess = spawn(VENV_PYTHON, [PREDICT_SCRIPT], {
    cwd: ML_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONUNBUFFERED: '1' }
  })
  
  pythonProcess.stdout.on('data', (data) => {
    const lines = data.toString().trim().split('\n')
    for (const line of lines) {
      if (line.trim()) {
        console.log(`  🐍 ${line.trim()}`)
      }
    }
  })
  
  pythonProcess.stderr.on('data', (data) => {
    const msg = data.toString().trim()
    if (msg && !msg.includes('UserWarning') && !msg.includes('FutureWarning')) {
      console.error(`  🐍 ERR: ${msg.substring(0, 200)}`)
    }
  })
  
  pythonProcess.on('close', (code) => {
    console.log(`  🐍 Prediction service exited with code ${code}`)
    pythonProcess = null
    
    if (code !== 0 && restartCount < MAX_RESTARTS) {
      restartCount++
      console.log(`  🔄 Auto-restarting prediction service (attempt ${restartCount}/${MAX_RESTARTS})...`)
      setTimeout(() => startPredictionService(), 5000)
    }
  })
  
  // Periodically write current rates for Python to read (every 30s)
  writeInterval = setInterval(writeCurrentRates, 30000)
  
  // Periodically read predictions from Python (every 5s)
  readInterval = setInterval(readPredictions, 5000)
  
  // Do an initial read after a short delay
  setTimeout(readPredictions, 3000)
  
  console.log('  ✅ ML prediction service started (PID:', pythonProcess.pid, ')')
}

/**
 * Stop the prediction service
 */
export function stopPredictionService() {
  if (writeInterval) {
    clearInterval(writeInterval)
    writeInterval = null
  }
  if (readInterval) {
    clearInterval(readInterval)
    readInterval = null
  }
  if (pythonProcess) {
    pythonProcess.kill('SIGTERM')
    pythonProcess = null
    console.log('  🛑 Prediction service stopped')
  }
}
