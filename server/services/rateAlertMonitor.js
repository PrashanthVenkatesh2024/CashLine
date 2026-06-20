/**
 * CashLine — Rate Alert Monitor
 * 
 * Background service that checks active rate alerts against current exchange
 * house rates every 60 seconds. When a target rate is met, it triggers the
 * alert and sends an email notification.
 */

import { getWatchingAlerts, triggerAlert, getLatestRates, SUPPORTED_CURRENCIES } from '../db.js'
import { sendRateAlertNotification } from './emailService.js'

let monitorInterval = null
const CHECK_INTERVAL = 60_000 // 60 seconds — synced with rate updates

/**
 * Check all watching alerts against current rates
 */
async function checkAlerts() {
  const alerts = getWatchingAlerts()
  if (alerts.length === 0) return

  for (const alert of alerts) {
    try {
      const rates = getLatestRates(alert.currency)
      if (!rates || rates.length === 0) continue

      // Check each exchange house's rate against the target
      for (const house of rates) {
        let isTriggered = false

        if (alert.direction === 'above' && house.rate >= alert.target_rate) {
          isTriggered = true
        } else if (alert.direction === 'below' && house.rate <= alert.target_rate) {
          isTriggered = true
        }

        if (isTriggered) {
          // Trigger the alert
          triggerAlert(alert.id, house.house_id, house.name, house.rate)

          // Get currency info for email
          const currencyInfo = SUPPORTED_CURRENCIES.find(c => c.code === alert.currency)
          const currencySymbol = currencyInfo?.symbol || ''
          const convertedAmount = (alert.amount_aed * house.rate).toFixed(2)

          // Send notification email
          await sendRateAlertNotification(alert.email, {
            currency: alert.currency,
            currencySymbol,
            targetRate: alert.target_rate,
            currentRate: house.rate,
            exchangeHouseName: house.name,
            amountAED: alert.amount_aed,
            destinationBank: alert.destination_bank,
            convertedAmount
          })

          console.log(`   🎯 Rate alert #${alert.id} triggered: ${alert.currency} at ${currencySymbol}${house.rate} via ${house.short_name}`)
          
          // Only need to trigger once (the best matching house)
          break
        }
      }
    } catch (err) {
      console.error(`   ❌ Error checking alert #${alert.id}:`, err.message)
    }
  }
}

/**
 * Start the rate alert monitoring loop
 */
export function startRateAlertMonitor() {
  console.log('   ⏰ Starting rate alert monitor (every 60s)...')
  
  // Initial check after a short delay (let rates populate first)
  setTimeout(checkAlerts, 10_000)
  
  // Then check every 60 seconds
  monitorInterval = setInterval(checkAlerts, CHECK_INTERVAL)
}

/**
 * Stop the monitor
 */
export function stopRateAlertMonitor() {
  if (monitorInterval) {
    clearInterval(monitorInterval)
    monitorInterval = null
    console.log('   🛑 Rate alert monitor stopped')
  }
}
