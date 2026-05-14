import { Router } from 'express'
import { getLatestRates, getLatestMidMarketRate, SUPPORTED_CURRENCIES, CURRENCY_CODES } from '../db.js'
import { sendTransferConfirmation } from '../services/emailService.js'

const router = Router()

/**
 * Generate a unique receipt number: AED-YYYYMMDD-XXXXX
 */
function generateReceiptNumber() {
  const now = new Date()
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '')
  const random = Math.random().toString(36).substring(2, 7).toUpperCase()
  return `AED-${dateStr}-${random}`
}

/**
 * POST /api/transfer
 * Body: { exchangeHouseId, amount, currency, originBankAccount, destinationBankAccount, userEmail }
 */
router.post('/', async (req, res) => {
  try {
    const {
      exchangeHouseId,
      amount,
      currency,
      originBankAccount,
      destinationBankAccount,
      userEmail
    } = req.body

    // ─── Validation ───────────────────────────────────────
    if (!exchangeHouseId || typeof exchangeHouseId !== 'string') {
      return res.status(400).json({ error: 'Please select an exchange house.' })
    }
    if (!amount || isNaN(amount) || parseFloat(amount) <= 0) {
      return res.status(400).json({ error: 'Please enter a valid transfer amount.' })
    }
    if (!currency || !CURRENCY_CODES.includes(currency.toUpperCase())) {
      return res.status(400).json({ error: `Unsupported currency: ${currency}` })
    }
    if (!originBankAccount || originBankAccount.trim().length < 4) {
      return res.status(400).json({ error: 'Please enter a valid origin bank account number.' })
    }
    if (!destinationBankAccount || destinationBankAccount.trim().length < 4) {
      return res.status(400).json({ error: 'Please enter a valid destination bank account number.' })
    }
    if (!userEmail || !userEmail.includes('@')) {
      return res.status(400).json({ error: 'Valid user email is required for confirmation.' })
    }

    const selectedCurrency = currency.toUpperCase()
    const amountAED = parseFloat(amount)

    // ─── Fetch current rates ──────────────────────────────
    const latestRates = getLatestRates(selectedCurrency)
    if (!latestRates || latestRates.length === 0) {
      return res.status(503).json({ error: 'Exchange rates not available. Please try again later.' })
    }

    // Find the selected exchange house
    const selectedHouse = latestRates.find(r => r.house_id === exchangeHouseId)
    if (!selectedHouse) {
      return res.status(400).json({ error: 'Selected exchange house not found.' })
    }

    // Get mid-market rate
    const midMarketRate = getLatestMidMarketRate(selectedCurrency)

    // Get the worst rate (lowest) for savings calculation
    const worstRate = Math.min(...latestRates.map(r => r.rate))
    const bestRate = Math.max(...latestRates.map(r => r.rate))

    // ─── Calculate amounts ────────────────────────────────
    const appliedRate = selectedHouse.rate
    const convertedAmount = parseFloat((amountAED * appliedRate).toFixed(2))
    const worstConversion = parseFloat((amountAED * worstRate).toFixed(2))
    const savings = parseFloat((convertedAmount - worstConversion).toFixed(2))
    const savingsPercent = worstRate > 0
      ? parseFloat(((appliedRate - worstRate) / worstRate * 100).toFixed(2))
      : 0

    // Currency info
    const currencyInfo = SUPPORTED_CURRENCIES.find(c => c.code === selectedCurrency)
    const currencySymbol = currencyInfo?.symbol || ''
    const destinationCountry = currencyInfo?.name || selectedCurrency

    // ─── Generate receipt ─────────────────────────────────
    const receiptNumber = generateReceiptNumber()
    const timestamp = new Date().toISOString()

    const transactionDetails = {
      receiptNumber,
      amountAED: amountAED.toFixed(2),
      convertedAmount: convertedAmount.toFixed(2),
      currency: selectedCurrency,
      currencySymbol,
      exchangeHouseId,
      exchangeHouseName: selectedHouse.name,
      appliedRate: appliedRate.toFixed(4),
      midMarketRate: midMarketRate?.toFixed(4) || 'N/A',
      bestAvailableRate: bestRate.toFixed(4),
      originBankAccount: originBankAccount.trim(),
      destinationBankAccount: destinationBankAccount.trim(),
      destinationCountry,
      userEmail,
      timestamp,
      savings: savings.toFixed(2),
      savingsPercent: savingsPercent.toFixed(2),
      status: 'completed'
    }

    console.log(`\n   💸 Transfer processed: ${receiptNumber}`)
    console.log(`      ${amountAED} AED → ${currencySymbol}${convertedAmount} via ${selectedHouse.short_name}`)

    // ─── Send confirmation email ──────────────────────────
    const emailResult = await sendTransferConfirmation(userEmail, transactionDetails)

    // ─── Return response ──────────────────────────────────
    res.json({
      success: true,
      transaction: transactionDetails,
      emailSent: emailResult.success,
      message: 'Transfer completed successfully!'
    })

  } catch (error) {
    console.error('Transfer error:', error.message || error)
    res.status(500).json({ error: 'Transfer failed. Please try again.' })
  }
})

export default router
