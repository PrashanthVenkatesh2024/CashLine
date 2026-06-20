import nodemailer from 'nodemailer'

/**
 * Create the email transporter.
 * Uses Gmail SMTP when EMAIL_USER and EMAIL_PASS env vars are set,
 * otherwise falls back to a console-log mock.
 *
 * IMPORTANT: EMAIL_PASS must be a Gmail "App Password" (16 chars, no spaces).
 * Generate one at: https://myaccount.google.com/apppasswords
 * Regular Gmail passwords will NOT work due to Google's security policies.
 */
let _transporter = null
let _transporterVerified = false

function getTransporter() {
  if (_transporter) return _transporter

  const user = process.env.EMAIL_USER
  const pass = process.env.EMAIL_PASS

  if (user && pass) {
    console.log(`   📧 Configuring Gmail SMTP for: ${user}`)
    _transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      auth: { user, pass },
      tls: {
        rejectUnauthorized: false
      }
    })

    // Verify connection asynchronously
    _transporter.verify()
      .then(() => {
        _transporterVerified = true
        console.log('   ✅ Gmail SMTP connection verified — emails will be sent')
      })
      .catch((err) => {
        console.error('   ❌ Gmail SMTP verification FAILED:', err.message)
        console.error('   💡 Tip: Make sure EMAIL_PASS is a Gmail App Password (16 chars)')
        console.error('      Generate one at: https://myaccount.google.com/apppasswords')
        console.error('      Regular Gmail passwords will NOT work.')
        // Fall back to mock
        _transporter = createMockTransporter()
      })

    return _transporter
  }

  // Fallback: log to console (useful during development)
  console.warn('⚠️  EMAIL_USER / EMAIL_PASS not set — emails will be logged to console')
  _transporter = createMockTransporter()
  return _transporter
}

function createMockTransporter() {
  return {
    sendMail: async (mailOptions) => {
      console.log('\n📧 ═══════════════════════════════════════════')
      console.log('📧  MOCK EMAIL (configure Gmail SMTP to send)')
      console.log('📧 ═══════════════════════════════════════════')
      console.log(`   To:      ${mailOptions.to}`)
      console.log(`   Subject: ${mailOptions.subject}`)
      console.log('   Body:    [HTML email rendered below]')
      console.log('═══════════════════════════════════════════════\n')
      return { messageId: 'mock-' + Date.now() }
    }
  }
}

/**
 * Build a formal HTML email for transfer confirmation
 */
function buildConfirmationEmail(details) {
  const {
    receiptNumber,
    amountAED,
    convertedAmount,
    currency,
    currencySymbol,
    exchangeHouseName,
    appliedRate,
    destinationBankAccount,
    timestamp,
    savings,
    savingsPercent,
    destinationCountry
  } = details

  const formattedDate = new Date(timestamp).toLocaleString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Dubai'
  })

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background:#0a0a14;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:24px;">
    
    <!-- Header -->
    <div style="background:linear-gradient(135deg,#6366f1,#06b6d4);border-radius:16px 16px 0 0;padding:32px 24px;text-align:center;">
      <div style="font-size:28px;font-weight:700;color:#fff;letter-spacing:-0.02em;">CashLine</div>
      <div style="color:rgba(255,255,255,0.8);font-size:14px;margin-top:4px;">Transfer Confirmation</div>
    </div>

    <!-- Body -->
    <div style="background:#1a1a2e;padding:32px 24px;border-left:1px solid rgba(255,255,255,0.08);border-right:1px solid rgba(255,255,255,0.08);">
      
      <!-- Success Badge -->
      <div style="text-align:center;margin-bottom:28px;">
        <div style="display:inline-block;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);border-radius:50px;padding:8px 24px;color:#34d399;font-weight:600;font-size:14px;">
          ✅ Transfer Completed Successfully
        </div>
      </div>

      <!-- Amount Summary -->
      <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:24px;margin-bottom:24px;text-align:center;">
        <div style="color:rgba(255,255,255,0.5);font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Amount Sent</div>
        <div style="color:#f1f5f9;font-size:32px;font-weight:700;margin:8px 0;">AED ${parseFloat(amountAED).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
        <div style="color:rgba(255,255,255,0.4);font-size:20px;margin:4px 0;">↓</div>
        <div style="color:rgba(255,255,255,0.5);font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Amount Received</div>
        <div style="color:#10b981;font-size:32px;font-weight:700;margin:8px 0;">${currencySymbol}${parseFloat(convertedAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
      </div>

      <!-- Transaction Details Table -->
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
          <td style="padding:12px 0;color:rgba(255,255,255,0.5);font-size:13px;">Receipt Number</td>
          <td style="padding:12px 0;color:#f1f5f9;font-size:13px;font-weight:600;text-align:right;font-family:monospace;">${receiptNumber}</td>
        </tr>
        <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
          <td style="padding:12px 0;color:rgba(255,255,255,0.5);font-size:13px;">Exchange House</td>
          <td style="padding:12px 0;color:#f1f5f9;font-size:13px;font-weight:600;text-align:right;">${exchangeHouseName}</td>
        </tr>
        <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
          <td style="padding:12px 0;color:rgba(255,255,255,0.5);font-size:13px;">Applied Rate</td>
          <td style="padding:12px 0;color:#f1f5f9;font-size:13px;font-weight:600;text-align:right;">1 AED = ${currencySymbol}${appliedRate}</td>
        </tr>
        <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
          <td style="padding:12px 0;color:rgba(255,255,255,0.5);font-size:13px;">Destination Bank (${destinationCountry || currency})</td>
          <td style="padding:12px 0;color:#f1f5f9;font-size:13px;font-weight:600;text-align:right;font-family:monospace;">${destinationBankAccount}</td>
        </tr>
        <tr>
          <td style="padding:12px 0;color:rgba(255,255,255,0.5);font-size:13px;">Date & Time</td>
          <td style="padding:12px 0;color:#f1f5f9;font-size:13px;font-weight:600;text-align:right;">${formattedDate}</td>
        </tr>
      </table>

      <!-- Savings Highlight -->
      ${savings > 0 ? `
      <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.2);border-radius:12px;padding:16px;text-align:center;margin-bottom:24px;">
        <div style="color:rgba(16,185,129,0.7);font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">You Saved with CashLine</div>
        <div style="color:#10b981;font-size:24px;font-weight:700;margin:6px 0;">${currencySymbol}${parseFloat(savings).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
        <div style="color:rgba(16,185,129,0.6);font-size:12px;">${savingsPercent}% better than the worst available rate</div>
      </div>
      ` : ''}

    </div>

    <!-- Footer -->
    <div style="background:#0f0f1a;border-radius:0 0 16px 16px;padding:24px;text-align:center;border:1px solid rgba(255,255,255,0.06);border-top:none;">
      <div style="color:rgba(255,255,255,0.4);font-size:12px;line-height:1.6;">
        This is an automated confirmation from CashLine.<br>
        For support, please contact us at support@cashline.com<br><br>
        <span style="color:rgba(255,255,255,0.25);">© ${new Date().getFullYear()} CashLine. All rights reserved.</span>
      </div>
    </div>

  </div>
</body>
</html>`
}

/**
 * Send a transfer confirmation email
 */
export async function sendTransferConfirmation(recipientEmail, transferDetails) {
  const transporter = getTransporter()
  const html = buildConfirmationEmail(transferDetails)

  const mailOptions = {
    from: `"CashLine" <${process.env.EMAIL_USER || 'noreply@cashline.com'}>`,
    to: recipientEmail,
    subject: `✅ Transfer Confirmed — ${transferDetails.receiptNumber} | AED ${transferDetails.amountAED} → ${transferDetails.currencySymbol}${parseFloat(transferDetails.convertedAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    html
  }

  try {
    const result = await transporter.sendMail(mailOptions)
    console.log(`   📧 Confirmation email sent to ${recipientEmail} (${result.messageId})`)
    return { success: true, messageId: result.messageId }
  } catch (error) {
    console.error('   ❌ Email send failed:', error.message)
    return { success: false, error: error.message }
  }
}

/**
 * Build HTML email for rate alert notification
 */
function buildRateAlertEmail(details) {
  const {
    currency,
    currencySymbol,
    targetRate,
    currentRate,
    exchangeHouseName,
    amountAED,
    destinationBank,
    convertedAmount
  } = details

  const decimals = targetRate < 1 ? 4 : 2

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background:#0a0a14;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:24px;">
    
    <!-- Header -->
    <div style="background:linear-gradient(135deg,#f59e0b,#ef4444);border-radius:16px 16px 0 0;padding:32px 24px;text-align:center;">
      <div style="font-size:36px;margin-bottom:8px;">🎯</div>
      <div style="font-size:24px;font-weight:700;color:#fff;letter-spacing:-0.02em;">Target Rate Reached!</div>
      <div style="color:rgba(255,255,255,0.85);font-size:14px;margin-top:6px;">Your CashLine rate alert has been triggered</div>
    </div>

    <!-- Body -->
    <div style="background:#1a1a2e;padding:32px 24px;border-left:1px solid rgba(255,255,255,0.08);border-right:1px solid rgba(255,255,255,0.08);">
      
      <!-- Rate Achievement -->
      <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.25);border-radius:12px;padding:24px;text-align:center;margin-bottom:24px;">
        <div style="color:rgba(16,185,129,0.7);font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Rate Available Now</div>
        <div style="color:#10b981;font-size:36px;font-weight:800;margin:8px 0;letter-spacing:-0.02em;">${currencySymbol}${currentRate.toFixed(decimals)}</div>
        <div style="color:rgba(255,255,255,0.5);font-size:13px;">Your target: ${currencySymbol}${targetRate.toFixed(decimals)} per AED</div>
      </div>

      <!-- Details Table -->
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
          <td style="padding:12px 0;color:rgba(255,255,255,0.5);font-size:13px;">Exchange House</td>
          <td style="padding:12px 0;color:#f1f5f9;font-size:13px;font-weight:600;text-align:right;">${exchangeHouseName}</td>
        </tr>
        <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
          <td style="padding:12px 0;color:rgba(255,255,255,0.5);font-size:13px;">Currency</td>
          <td style="padding:12px 0;color:#f1f5f9;font-size:13px;font-weight:600;text-align:right;">AED → ${currency}</td>
        </tr>
        <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
          <td style="padding:12px 0;color:rgba(255,255,255,0.5);font-size:13px;">Amount Ready</td>
          <td style="padding:12px 0;color:#f1f5f9;font-size:13px;font-weight:600;text-align:right;">AED ${parseFloat(amountAED).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
        </tr>
        <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
          <td style="padding:12px 0;color:rgba(255,255,255,0.5);font-size:13px;">You Would Receive</td>
          <td style="padding:12px 0;color:#10b981;font-size:13px;font-weight:700;text-align:right;">${currencySymbol}${parseFloat(convertedAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
        </tr>
        <tr>
          <td style="padding:12px 0;color:rgba(255,255,255,0.5);font-size:13px;">Destination Bank</td>
          <td style="padding:12px 0;color:#f1f5f9;font-size:13px;font-weight:600;text-align:right;font-family:monospace;">${destinationBank}</td>
        </tr>
      </table>

      <!-- CTA Button -->
      <div style="text-align:center;margin:24px 0;">
        <a href="http://localhost:5173" style="display:inline-block;background:linear-gradient(135deg,#6366f1,#06b6d4);color:#fff;padding:14px 40px;border-radius:10px;font-size:15px;font-weight:700;text-decoration:none;letter-spacing:0.02em;">
          Open CashLine & Transfer Now →
        </a>
      </div>

      <!-- Warning -->
      <div style="background:rgba(251,146,60,0.08);border:1px solid rgba(251,146,60,0.2);border-radius:8px;padding:12px;text-align:center;">
        <div style="color:#fb923c;font-size:12px;">⚠️ Exchange rates are volatile. This rate may change. Transfer soon to lock it in.</div>
      </div>

    </div>

    <!-- Footer -->
    <div style="background:#0f0f1a;border-radius:0 0 16px 16px;padding:24px;text-align:center;border:1px solid rgba(255,255,255,0.06);border-top:none;">
      <div style="color:rgba(255,255,255,0.4);font-size:12px;line-height:1.6;">
        This is an automated rate alert from CashLine.<br>
        You set this alert for ${currency} at ${currencySymbol}${targetRate.toFixed(decimals)} per AED.<br><br>
        <span style="color:rgba(255,255,255,0.25);">© ${new Date().getFullYear()} CashLine. All rights reserved.</span>
      </div>
    </div>

  </div>
</body>
</html>`
}

/**
 * Send a rate alert notification email
 */
export async function sendRateAlertNotification(recipientEmail, alertDetails) {
  const transporter = getTransporter()
  const html = buildRateAlertEmail(alertDetails)
  const decimals = alertDetails.targetRate < 1 ? 4 : 2

  const mailOptions = {
    from: `"CashLine" <${process.env.EMAIL_USER || 'noreply@cashline.com'}>`,
    to: recipientEmail,
    subject: `🎯 Target Rate Reached! ${alertDetails.currency} at ${alertDetails.currencySymbol}${alertDetails.currentRate.toFixed(decimals)} — Transfer Now`,
    html
  }

  try {
    const result = await transporter.sendMail(mailOptions)
    console.log(`   📧 Rate alert email sent to ${recipientEmail} (${result.messageId})`)
    return { success: true, messageId: result.messageId }
  } catch (error) {
    console.error('   ❌ Rate alert email failed:', error.message)
    return { success: false, error: error.message }
  }
}
