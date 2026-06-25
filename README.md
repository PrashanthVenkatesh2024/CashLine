<div align="center">

<img src="public/cashline-logo.png" alt="CashLine logo" width="110" />

# CashLine

### AI-supported remittance comparison and exchange-rate forecasting

CashLine helps users compare UAE exchange-house rates, understand transfer costs, explore short-term exchange-rate forecasts, and receive grounded remittance guidance through an AI advisor.

</div>

---

## Overview

CashLine is a full-stack remittance intelligence prototype built for expatriates and international money senders in the UAE.

The platform combines:

- live AED exchange-rate comparison across multiple exchange houses;
- historical rate charts and market trends;
- a 14-day LSTM exchange-rate forecasting system;
- a Gemini-powered AI remittance advisor grounded in live rates and model predictions;
- target-rate alerts and email notifications;
- a guided transfer flow with provider, rate, savings, and receipt calculations;
- Firebase authentication and user profiles.

> **Important:** The current `Transfer Now` flow is a prototype. It calculates the transfer, creates a receipt, and sends a confirmation email, but it does not move real money or connect to a licensed payment gateway.

---

## Key Features

### Exchange-rate comparison

- Compares rates from eight UAE exchange houses.
- Highlights the best available provider.
- Shows fees, spreads, ratings, recent movement, and estimated savings.
- Supports ten AED destination currencies:

`INR` · `PKR` · `PHP` · `BDT` · `LKR` · `NPR` · `EGP` · `EUR` · `GBP` · `USD`

### AI forecasting

CashLine trains one LSTM model per currency using TensorFlow/Keras.

The forecasting pipeline uses:

```text
60-day historical window
        ↓
Bidirectional LSTM — 64 units
        ↓
Dropout — 25%
        ↓
LSTM — 32 units
        ↓
Dropout — 25%
        ↓
Dense — 32 units, ReLU
        ↓
14-day forecast
```

Forecast outputs include:

- a predicted rate for each of the next 14 days;
- confidence scoring derived from validation error;
- widening uncertainty intervals;
- a predicted best transfer day;
- per-exchange-house estimates;
- ±5% safety bounds to limit unrealistic outliers.

### AI remittance advisor

The chatbot uses Google Gemini with dynamically injected CashLine data:

- current rates from all exchange houses;
- 30-day market trends;
- 14-day LSTM forecasts;
- confidence levels;
- predicted provider rates;
- the user’s selected currency and transfer amount.

This retrieval-augmented approach keeps responses grounded in the platform’s current data rather than relying only on the language model’s general knowledge.

The advisor can explain rates, compare providers, estimate savings, identify transfer timing opportunities, and simplify financial information. It remains advisory only: the user always makes the final decision.

### Rate alerts

Users can:

- choose a target rate;
- select whether the rate should move above or below that target;
- enter a transfer amount and destination bank;
- receive an email when the target becomes available;
- view model-based estimates of when the target may be reached.

### Authentication and profiles

- Email/password registration
- Google sign-in
- Firebase Authentication
- Currency preferences
- Destination bank account preferences
- Transfer history storage through Firestore

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router |
| Charts | Chart.js, react-chartjs-2 |
| Authentication | Firebase Authentication |
| User data | Firebase Firestore |
| Backend | Node.js, Express |
| Database | SQLite via better-sqlite3 |
| AI advisor | Google Gemini API |
| Forecasting | Python, TensorFlow/Keras, NumPy, Pandas, scikit-learn |
| Email | Nodemailer |
| Rate source | Open Exchange Rates API endpoint used by the backend |

---

## System Architecture

```mermaid
flowchart LR
    A[React Frontend] -->|REST requests| B[Node.js / Express API]
    B --> C[(SQLite Database)]
    B --> D[Live Rate Fetcher]
    D --> E[Exchange-Rate API]

    B --> F[Python LSTM Service]
    F --> G[14-Day Predictions]
    G --> B

    A -->|User question| B
    B --> H[Dynamic Prompt Builder]
    C --> H
    G --> H
    H --> I[Gemini AI Advisor]
    I --> B
    B --> A

    B --> J[Email Service]
```

---

## Project Structure

```text
CashLine/
├── public/
│   ├── cashline-logo.png
│   └── logos/
├── src/
│   ├── components/
│   │   ├── Chatbot.jsx
│   │   ├── ExchangeRates.jsx
│   │   ├── Predictions.jsx
│   │   ├── TransferLater.jsx
│   │   └── TransferNow.jsx
│   ├── pages/
│   │   ├── Dashboard.jsx
│   │   ├── Login.jsx
│   │   ├── Profile.jsx
│   │   └── Register.jsx
│   ├── firebase.js
│   ├── App.jsx
│   └── main.jsx
├── server/
│   ├── ml/
│   │   ├── download_dataset.py
│   │   ├── train_model.py
│   │   ├── predict_service.py
│   │   └── requirements.txt
│   ├── routes/
│   │   ├── chat.js
│   │   ├── predictions.js
│   │   ├── rateAlerts.js
│   │   ├── rates.js
│   │   └── transfer.js
│   ├── services/
│   │   ├── emailService.js
│   │   ├── predictionService.js
│   │   ├── rateAlertMonitor.js
│   │   └── rateFetcher.js
│   ├── db.js
│   └── index.js
├── package.json
└── vite.config.js
```

---

## Prerequisites

Install the following before running CashLine:

- Node.js 18 or later
- npm
- Python 3
- Python `venv`
- A Firebase project
- A Google Gemini API key
- Optional: an email account with an app password for alerts and confirmations

---

## Installation

Clone the repository:

```bash
git clone https://github.com/PrashanthVenkatesh2024/CashLine.git
cd CashLine
```

Install frontend dependencies:

```bash
npm install
```

Install backend dependencies:

```bash
cd server
npm install
cd ..
```

---

## Environment Variables

Create a file named `.env` inside the `server` directory:

```env
GEMINI_API_KEY=your_gemini_api_key
EMAIL_USER=your_email_address
EMAIL_PASS=your_email_app_password
PORT=3001
FRONTEND_URL=http://localhost:5173
```

### Variable reference

| Variable | Required | Purpose |
|---|---:|---|
| `GEMINI_API_KEY` | Yes for chatbot | Authenticates requests to Gemini |
| `EMAIL_USER` | Optional | Sends rate alerts and transfer confirmations |
| `EMAIL_PASS` | Optional | App password for the configured email account |
| `PORT` | Optional | Backend port; defaults to `3001` |
| `FRONTEND_URL` | Optional | Additional allowed CORS frontend origin |

The Firebase configuration is currently defined in `src/firebase.js`. For production use, move environment-specific values into Vite environment variables rather than committing configuration directly in source files.

---

## Set Up the LSTM Models

Move into the machine-learning directory:

```bash
cd server/ml
```

Create and activate a virtual environment:

```bash
python3 -m venv venv
source venv/bin/activate
```

On Windows:

```powershell
python -m venv venv
venv\Scripts\activate
```

Install Python dependencies:

```bash
pip install -r requirements.txt
```

Generate the historical training dataset:

```bash
python3 download_dataset.py
```

Train all ten currency models:

```bash
python3 train_model.py
```

The generated model files and scalers are stored inside `server/ml/models/`.

> Model training may take time depending on the device. The server can still run without trained models, but prediction and forecast-grounded chatbot features will be unavailable.

---

## Run the Application

Open two terminals from the repository root.

### Terminal 1 — Backend

```bash
cd server
npm start
```

For backend auto-reload:

```bash
npm run dev
```

The API will run at:

```text
http://localhost:3001
```

### Terminal 2 — Frontend

```bash
npm run dev
```

The Vite application will normally run at:

```text
http://localhost:5173
```

Check backend health:

```text
http://localhost:3001/api/health
```

---

## Available API Routes

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Backend health check |
| `GET` | `/api/rates?currency=INR` | Latest exchange-house rates |
| `GET` | `/api/rates/history?days=30&currency=INR` | Historical rate series |
| `GET` | `/api/rates/currencies` | Supported currencies |
| `GET` | `/api/predictions?currency=INR` | 14-day forecast |
| `GET` | `/api/predictions/all` | Forecasts for all currencies |
| `GET` | `/api/predictions/estimate` | Estimate when a target rate may be reached |
| `POST` | `/api/chat` | Grounded AI advisor response |
| `POST` | `/api/rate-alerts` | Create a target-rate alert |
| `GET` | `/api/rate-alerts?email=user@example.com` | List a user’s alerts |
| `POST` | `/api/transfer` | Run the prototype transfer calculation |

Example chatbot request:

```json
{
  "message": "Should I transfer 2,000 AED to India now or wait?",
  "currency": "INR",
  "history": []
}
```

---

## Data and Prediction Flow

1. The backend fetches current AED exchange rates.
2. SQLite stores rates for each supported currency and exchange house.
3. The Node.js prediction manager writes the latest data to `current_rates.json`.
4. The Python LSTM service reads the data and generates forecasts.
5. Predictions are written atomically to `predictions.json`.
6. The backend caches the latest forecasts.
7. The chatbot combines live rates, history, predictions, and user context in a dynamic prompt.
8. Gemini converts the structured data into clear, natural-language guidance.

---

## Responsible AI and Security

CashLine follows a recommendation-first approach:

- AI-generated forecasts are estimates, not guarantees.
- Confidence scores and uncertainty ranges are shown to users.
- Predictions are clamped to ±5% of the current rate.
- The chatbot is grounded in current platform data.
- Chat conversations are not designed for permanent server-side storage.
- Transfer amounts used in chat are processed as request context.
- The AI does not execute transfers.
- Users must explicitly authorize every action.
- Model retraining is a manual process, helping preserve human oversight.

> **CashLine recommends. Users authorize. Licensed partners should process real transactions.**

---

## Current Prototype Limitations

- Exchange-house rates are derived from a mid-market source with configured provider spreads; they are not direct production feeds from each exchange house.
- Minute-level movements between hourly API refreshes are simulated for demonstration purposes.
- Historical model-training data may include synthetically generated observations.
- `Transfer Now` does not process a real payment.
- The project has not yet implemented a licensed payment gateway or exchange-house API.
- Forecasts must not be treated as guaranteed financial outcomes.
- Production deployment would require stronger secrets management, compliance review, monitoring, testing, and regulated financial partnerships.

---

## Production Recommendations

Before a real-world launch:

- move all secrets and environment-specific configuration out of source code;
- use a managed secrets service;
- replace simulated provider rates with authenticated partner APIs;
- integrate only licensed payment and remittance providers;
- add formal KYC, AML, sanctions, and transaction-monitoring controls;
- encrypt beneficiary financial data at field level;
- add structured logging, audit trails, rate limiting, and alerting;
- run security reviews and penetration tests;
- retrain and evaluate models using verified historical datasets;
- add automated tests and CI/CD workflows.

---

## Scripts

### Frontend

```bash
npm run dev       # Start Vite development server
npm run build     # Build production frontend
npm run preview   # Preview production build
```

### Backend

```bash
npm start         # Start Express server
npm run dev       # Start Express server in watch mode
```

### Machine learning

```bash
python3 download_dataset.py
python3 train_model.py
python3 predict_service.py
```

---

## Disclaimer

CashLine is an educational and prototype project. Exchange-rate forecasts and AI responses are informational estimates and do not constitute financial advice. Real remittance services must be provided through appropriately licensed financial institutions and payment partners.

---

## License

No open-source license is currently included in this repository. Unless a license is added, reuse, modification, and distribution rights are not automatically granted.
