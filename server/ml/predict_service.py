#!/usr/bin/env python3
"""
CashLine — LSTM Prediction Service

Long-running process that continuously generates 14-day exchange rate
predictions for all currencies. Communicates with Node.js via JSON files.

Lifecycle:
  1. Load trained models for all currencies
  2. Loop every ~15 seconds:
     a. Read current_rates.json (written by Node.js)
     b. Run predictions through LSTM models
     c. Apply per-house spread offsets
     d. Write predictions.json (read by Node.js)
  3. Graceful shutdown on SIGTERM
"""

import os
import sys

# Suppress TF warnings — must be set before importing TF/numpy
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '2'

import json
import signal
import time
import pickle
import math
import traceback
import numpy as np
import tensorflow as tf
from pathlib import Path
from datetime import datetime, timedelta

SCRIPT_DIR = Path(__file__).parent
MODEL_DIR = SCRIPT_DIR / "models"
CURRENT_RATES_FILE = SCRIPT_DIR / "current_rates.json"
PREDICTIONS_FILE = SCRIPT_DIR / "predictions.json"

CURRENCIES = ["INR", "PKR", "PHP", "BDT", "LKR", "NPR", "EGP", "EUR", "GBP", "USD"]
LOOKBACK = 60
FORECAST = 14
PREDICT_INTERVAL = 15  # seconds between prediction cycles

# Exchange house definitions (mirrors Node.js db.js)
HOUSE_IDS = [
    "uae-exchange", "al-ansari", "lulu-exchange", "wall-street",
    "orient-exchange", "al-rostamani", "al-fardan", "city-exchange"
]
HOUSE_SPREADS = {
    "uae-exchange": -0.003, "al-ansari": -0.009, "lulu-exchange": -0.014,
    "wall-street": -0.018, "orient-exchange": -0.022, "al-rostamani": -0.026,
    "al-fardan": -0.031, "city-exchange": -0.036
}

running = True


def signal_handler(signum, frame):
    global running
    print("\n  🛑 Shutdown signal received, stopping...", flush=True)
    running = False


def apply_spread(mid_rate, spread_pct, house_id, currency):
    """Mirror the Node.js applySpread() function with per-currency hash offset."""
    hash_val = 0
    key = house_id + ':' + currency
    for ch in key:
        hash_val = ((hash_val << 5) - hash_val + ord(ch)) & 0xFFFFFFFF
        # Convert to signed 32-bit
        if hash_val >= 0x80000000:
            hash_val -= 0x100000000
    
    currency_offset = (hash_val % 2400) / 100000
    adjusted_spread = spread_pct + currency_offset
    decimals = 6 if mid_rate < 1 else 4
    return round(mid_rate * (1 + adjusted_spread), decimals)


def load_models():
    """Load all trained LSTM models and scalers."""
    models = {}
    scalers = {}
    
    for currency in CURRENCIES:
        model_path = MODEL_DIR / f"{currency}_model.keras"
        scaler_path = MODEL_DIR / f"{currency}_scaler.pkl"
        
        if not model_path.exists() or not scaler_path.exists():
            print(f"  ⚠️  Model not found for {currency}, skipping", flush=True)
            continue
        
        try:
            models[currency] = tf.keras.models.load_model(model_path)
            with open(scaler_path, 'rb') as f:
                scalers[currency] = pickle.load(f)
            print(f"  ✅ Loaded model for {currency}", flush=True)
        except Exception as e:
            print(f"  ❌ Failed to load {currency}: {e}", flush=True)
    
    return models, scalers


def read_current_rates():
    """Read the latest mid-market rates from current_rates.json."""
    if not CURRENT_RATES_FILE.exists():
        return None
    
    try:
        with open(CURRENT_RATES_FILE) as f:
            data = json.load(f)
        return data.get("rates", {})
    except (json.JSONDecodeError, IOError):
        return None


def generate_predictions(models, scalers, current_rates):
    """Run LSTM predictions for all currencies."""
    predictions = {}
    today = datetime.now()
    
    for currency in CURRENCIES:
        if currency not in models or currency not in current_rates:
            continue
        
        model = models[currency]
        scaler = scalers[currency]
        current_rate = current_rates[currency]
        
        try:
            # Build input sequence from current rate with synthetic recent history
            # Use small random walk backwards from current rate to create lookback window
            np.random.seed(int(time.time()) % 2**31 + hash(currency) % 1000)
            
            daily_vol = current_rate * 0.001  # ~0.1% daily volatility
            rates = [current_rate]
            
            for i in range(LOOKBACK - 1):
                prev = rates[-1]
                noise = np.random.normal(0, daily_vol)
                mean_rev = 0.05 * (current_rate - prev)
                rates.append(prev - noise + mean_rev)  # Going backwards
            
            rates.reverse()  # Now oldest first
            
            # Also read historical rates from current_rates.json if available
            hist_key = f"{currency}_history"
            if hist_key in current_rates and len(current_rates[hist_key]) >= LOOKBACK:
                rates = current_rates[hist_key][-LOOKBACK:]
            
            # Scale and reshape
            rates_array = np.array(rates, dtype=np.float64).reshape(-1, 1)
            scaled = scaler.transform(rates_array)
            input_seq = scaled.reshape(1, LOOKBACK, 1)
            
            # Predict
            pred_scaled = model.predict(input_seq, verbose=0)
            pred_values = scaler.inverse_transform(pred_scaled.reshape(-1, 1)).flatten()
            
            # Ensure predictions are realistic (within ±5% of current rate)
            for i in range(len(pred_values)):
                lower = current_rate * 0.95
                upper = current_rate * 1.05
                pred_values[i] = max(lower, min(upper, pred_values[i]))
            
            # Generate confidence intervals (wider for further days)
            base_uncertainty = current_rate * 0.003  # ~0.3% base uncertainty
            
            forecast = []
            for day in range(FORECAST):
                date = today + timedelta(days=day + 1)
                uncertainty = base_uncertainty * math.sqrt(day + 1)
                
                decimals = 6 if current_rate < 1 else 4
                pred_rate = round(float(pred_values[day]), decimals)
                low_rate = round(float(pred_values[day] - uncertainty), decimals)
                high_rate = round(float(pred_values[day] + uncertainty), decimals)
                
                forecast.append({
                    "day": day + 1,
                    "date": date.strftime("%Y-%m-%d"),
                    "predicted_mid_rate": pred_rate,
                    "low": low_rate,
                    "high": high_rate
                })
            
            # Determine trend
            start_pred = float(pred_values[0])
            end_pred = float(pred_values[-1])
            pct_change = float((end_pred - start_pred) / start_pred * 100)
            
            if pct_change > 0.3:
                trend = "bullish"
            elif pct_change > 0.1:
                trend = "slightly_bullish"
            elif pct_change < -0.3:
                trend = "bearish"
            elif pct_change < -0.1:
                trend = "slightly_bearish"
            else:
                trend = "stable"
            
            # Find best day to transfer (highest predicted rate = most foreign currency per AED)
            best_day = int(np.argmax(pred_values)) + 1
            
            # Per-house forecasts for key days
            per_house = {}
            key_days = [0, 6, 13]  # day 1, 7, 14 (0-indexed)
            for house_id in HOUSE_IDS:
                house_pred = {}
                for d_idx in key_days:
                    day_label = f"day{d_idx + 1}"
                    house_rate = apply_spread(float(pred_values[d_idx]), 
                                            HOUSE_SPREADS[house_id], house_id, currency)
                    house_pred[day_label] = house_rate
                per_house[house_id] = house_pred
            
            # Confidence score (based on model validation MAE and loss)
            meta_path = MODEL_DIR / f"{currency}_meta.json"
            confidence = 0.85
            if meta_path.exists():
                with open(meta_path) as f:
                    meta = json.load(f)
                    val_mae = meta.get("val_mae", 0.05)
                    val_loss = meta.get("val_loss", 0.01)
                    # Linear mapping: lower MAE/loss → higher confidence
                    # MAE 0.02 → 96%, 0.05 → 93%, 0.07 → 91%, 0.11 → 87%
                    mae_conf = min(0.98, max(0.80, 0.98 - val_mae * 1.0))
                    loss_conf = min(0.98, max(0.80, 0.98 - val_loss * 6.0))
                    # Blend: 65% MAE-based, 35% loss-based
                    confidence = round(mae_conf * 0.65 + loss_conf * 0.35, 2)
            
            predictions[currency] = {
                "current_mid_rate": round(float(current_rate), 6 if current_rate < 1 else 4),
                "forecast": forecast,
                "trend": trend,
                "trend_pct_change": round(pct_change, 3),
                "confidence": round(confidence, 2),
                "best_transfer_day": best_day,
                "best_transfer_date": forecast[best_day - 1]["date"],
                "predicted_peak_rate": round(float(np.max(pred_values)), 6 if current_rate < 1 else 4),
                "predicted_trough_rate": round(float(np.min(pred_values)), 6 if current_rate < 1 else 4),
                "per_house_forecast": per_house
            }
            
        except Exception as e:
            print(f"  ❌ Prediction error for {currency}: {e}", flush=True)
            traceback.print_exc()
    
    return predictions


class NumpyEncoder(json.JSONEncoder):
    """Handle numpy types for JSON serialization."""
    def default(self, obj):
        if isinstance(obj, (np.integer,)):
            return int(obj)
        if isinstance(obj, (np.floating,)):
            return float(obj)
        if isinstance(obj, np.ndarray):
            return obj.tolist()
        return super().default(obj)


def write_predictions(predictions):
    """Write predictions to JSON file for Node.js to read."""
    output = {
        "generated_at": datetime.now().isoformat(),
        "model_version": "lstm_v1",
        "currencies_predicted": len(predictions),
        "predictions": predictions
    }
    
    # Write atomically (write to temp then rename)
    temp_path = PREDICTIONS_FILE.with_suffix('.tmp')
    with open(temp_path, 'w') as f:
        json.dump(output, f, indent=2, cls=NumpyEncoder)
    temp_path.rename(PREDICTIONS_FILE)


def main():
    global running
    
    # Register signal handlers
    signal.signal(signal.SIGTERM, signal_handler)
    signal.signal(signal.SIGINT, signal_handler)
    
    print("=" * 50, flush=True)
    print("  CashLine — Prediction Service", flush=True)
    print(f"  TensorFlow {tf.__version__}", flush=True)
    print(f"  Prediction interval: {PREDICT_INTERVAL}s", flush=True)
    print("=" * 50, flush=True)
    
    # Load models
    models, scalers = load_models()
    
    if not models:
        print("  ❌ No models loaded. Run train_model.py first.", flush=True)
        sys.exit(1)
    
    print(f"\n  🚀 Loaded {len(models)} models, starting prediction loop...", flush=True)
    
    cycle = 0
    while running:
        cycle += 1
        
        # Read current rates from Node.js
        current_rates = read_current_rates()
        
        if current_rates is None:
            if cycle == 1:
                print("  ⏳ Waiting for current_rates.json from Node.js...", flush=True)
            time.sleep(2)
            continue
        
        # Generate predictions
        start = time.time()
        predictions = generate_predictions(models, scalers, current_rates)
        elapsed = time.time() - start
        
        if predictions:
            write_predictions(predictions)
            
            if cycle <= 3 or cycle % 20 == 0:
                sample = list(predictions.keys())[:3]
                trends = [f"{c}:{predictions[c]['trend']}" for c in sample]
                print(f"  📊 Cycle {cycle}: predicted {len(predictions)} currencies "
                      f"in {elapsed:.1f}s ({', '.join(trends)})", flush=True)
        
        # Sleep until next cycle
        sleep_time = max(1, PREDICT_INTERVAL - elapsed)
        
        # Check running flag during sleep
        for _ in range(int(sleep_time)):
            if not running:
                break
            time.sleep(1)
    
    print("  👋 Prediction service stopped.", flush=True)


if __name__ == "__main__":
    main()
