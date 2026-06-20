#!/usr/bin/env python3
"""
CashLine — LSTM Exchange Rate Prediction Model Training

Trains per-currency LSTM models on historical AED exchange rate data.
Architecture: LSTM(64) → Dropout → LSTM(32) → Dropout → Dense(14)
Lookback: 60 days → Predict: 14 days ahead
"""

import os
import sys

# Suppress TF warnings — must be set before importing TF/numpy
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '2'

import json
import pickle
import numpy as np
import pandas as pd
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import LSTM, Dense, Dropout, Bidirectional
from tensorflow.keras.callbacks import EarlyStopping, ReduceLROnPlateau
from sklearn.preprocessing import MinMaxScaler
from pathlib import Path
from datetime import datetime

SCRIPT_DIR = Path(__file__).parent
DATA_DIR = SCRIPT_DIR / "data"
MODEL_DIR = SCRIPT_DIR / "models"
DATASET_FILE = DATA_DIR / "exchange_rates_historical.csv"

LOOKBACK = 60       # Days of history to use as input
FORECAST = 14       # Days to predict
EPOCHS = 500        # Training epochs (high — early stopping will cut short)
BATCH_SIZE = 32
VALIDATION_SPLIT = 0.2

CURRENCIES = ["INR", "PKR", "PHP", "BDT", "LKR", "NPR", "EGP", "EUR", "GBP", "USD"]


def load_dataset():
    """Load the historical dataset CSV."""
    if not DATASET_FILE.exists():
        print(f"  ❌ Dataset not found: {DATASET_FILE}")
        print("  💡 Run download_dataset.py first")
        sys.exit(1)
    
    df = pd.read_csv(DATASET_FILE, parse_dates=["date"])
    df = df.sort_values("date").reset_index(drop=True)
    print(f"  📊 Loaded dataset: {len(df)} days, {df.columns.tolist()}")
    return df


def create_sequences(data, lookback, forecast):
    """Create sliding window sequences for LSTM training."""
    X, y = [], []
    for i in range(len(data) - lookback - forecast + 1):
        X.append(data[i:i + lookback])
        y.append(data[i + lookback:i + lookback + forecast])
    return np.array(X), np.array(y)


def build_model(lookback, forecast):
    """Build the LSTM model architecture."""
    model = Sequential([
        # First LSTM layer with return sequences for stacking
        Bidirectional(LSTM(64, return_sequences=True, input_shape=(lookback, 1))),
        Dropout(0.25),
        
        # Second LSTM layer
        LSTM(32, return_sequences=False),
        Dropout(0.25),
        
        # Dense layers for prediction
        Dense(32, activation='relu'),
        Dense(forecast, activation='linear')  # 14-day output
    ])
    
    model.compile(
        optimizer=keras.optimizers.Adam(learning_rate=0.001),
        loss='mse',
        metrics=['mae']
    )
    return model


def train_currency_model(df, currency):
    """Train and save model for a single currency."""
    print(f"\n  {'='*50}")
    print(f"  Training model for AED → {currency}")
    print(f"  {'='*50}")
    
    # Extract currency column
    if currency not in df.columns:
        print(f"  ⚠️  Currency {currency} not in dataset, skipping")
        return False
    
    values = df[currency].dropna().values.astype(np.float64)
    
    if len(values) < LOOKBACK + FORECAST + 50:
        print(f"  ⚠️  Insufficient data for {currency} ({len(values)} points), need {LOOKBACK + FORECAST + 50}")
        return False
    
    # Normalize
    scaler = MinMaxScaler(feature_range=(0, 1))
    scaled = scaler.fit_transform(values.reshape(-1, 1))
    
    # Create sequences
    X, y = create_sequences(scaled.flatten(), LOOKBACK, FORECAST)
    X = X.reshape((X.shape[0], X.shape[1], 1))  # (samples, timesteps, features)
    
    print(f"  📐 Sequences: X={X.shape}, y={y.shape}")
    
    # Train/validation split (time-based, not random)
    split_idx = int(len(X) * (1 - VALIDATION_SPLIT))
    X_train, X_val = X[:split_idx], X[split_idx:]
    y_train, y_val = y[:split_idx], y[split_idx:]
    
    print(f"  📊 Train: {len(X_train)}, Validation: {len(X_val)}")
    
    # Build model
    model = build_model(LOOKBACK, FORECAST)
    
    # Callbacks
    callbacks = [
        EarlyStopping(monitor='val_loss', patience=30, restore_best_weights=True, verbose=0),
        ReduceLROnPlateau(monitor='val_loss', factor=0.5, patience=12, min_lr=1e-7, verbose=0)
    ]
    
    # Train
    history = model.fit(
        X_train, y_train,
        epochs=EPOCHS,
        batch_size=BATCH_SIZE,
        validation_data=(X_val, y_val),
        callbacks=callbacks,
        verbose=0  # Suppress per-epoch output
    )
    
    # Evaluate
    final_train_loss = history.history['loss'][-1]
    final_val_loss = history.history['val_loss'][-1]
    final_val_mae = history.history['val_mae'][-1]
    actual_epochs = len(history.history['loss'])
    
    print(f"  📈 Trained {actual_epochs} epochs (early stop)")
    print(f"     Train Loss: {final_train_loss:.6f}")
    print(f"     Val Loss:   {final_val_loss:.6f}")
    print(f"     Val MAE:    {final_val_mae:.6f}")
    
    # Quick validation: predict last sequence and compare
    last_pred_scaled = model.predict(X_val[-1:], verbose=0)
    last_pred = scaler.inverse_transform(last_pred_scaled.reshape(-1, 1)).flatten()
    last_actual = scaler.inverse_transform(y_val[-1:].reshape(-1, 1)).flatten()
    
    print(f"  🎯 Sample prediction (last val sequence):")
    print(f"     Day 1:  predicted={last_pred[0]:.4f}, actual={last_actual[0]:.4f}")
    print(f"     Day 7:  predicted={last_pred[6]:.4f}, actual={last_actual[6]:.4f}")
    print(f"     Day 14: predicted={last_pred[13]:.4f}, actual={last_actual[13]:.4f}")
    
    # Save model and scaler
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    model_path = MODEL_DIR / f"{currency}_model.keras"
    scaler_path = MODEL_DIR / f"{currency}_scaler.pkl"
    
    model.save(model_path)
    with open(scaler_path, 'wb') as f:
        pickle.dump(scaler, f)
    
    # Save training metadata
    meta = {
        "currency": currency,
        "trained_at": datetime.now().isoformat(),
        "epochs_run": actual_epochs,
        "max_epochs": EPOCHS,
        "lookback": LOOKBACK,
        "forecast": FORECAST,
        "train_loss": float(final_train_loss),
        "val_loss": float(final_val_loss),
        "val_mae": float(final_val_mae),
        "data_points": len(values),
        "train_samples": len(X_train),
        "val_samples": len(X_val)
    }
    meta_path = MODEL_DIR / f"{currency}_meta.json"
    with open(meta_path, 'w') as f:
        json.dump(meta, f, indent=2)
    
    print(f"  💾 Saved: {model_path.name}, {scaler_path.name}, {meta_path.name}")
    return True


def main():
    print("=" * 60)
    print("  CashLine — LSTM Model Training")
    print(f"  Lookback: {LOOKBACK} days → Forecast: {FORECAST} days")
    print(f"  Max Epochs: {EPOCHS}, Batch: {BATCH_SIZE}")
    print("=" * 60)
    
    # Check TensorFlow
    print(f"\n  🔧 TensorFlow {tf.__version__}")
    gpus = tf.config.list_physical_devices('GPU')
    if gpus:
        print(f"  🎮 GPU: {gpus[0].name}")
    else:
        print("  💻 Training on CPU")
    
    # Load data
    df = load_dataset()
    
    # Train each currency
    results = {}
    start_time = datetime.now()
    
    for currency in CURRENCIES:
        cur_start = datetime.now()
        success = train_currency_model(df, currency)
        elapsed = (datetime.now() - cur_start).total_seconds()
        results[currency] = {"success": success, "time_seconds": round(elapsed, 1)}
    
    total_time = (datetime.now() - start_time).total_seconds()
    
    # Summary
    print(f"\n{'='*60}")
    print(f"  TRAINING COMPLETE — {total_time:.0f} seconds total")
    print(f"{'='*60}")
    
    for cur, res in results.items():
        status = "✅" if res["success"] else "❌"
        print(f"  {status} {cur}: {res['time_seconds']}s")
    
    successful = sum(1 for r in results.values() if r["success"])
    print(f"\n  {successful}/{len(CURRENCIES)} models trained successfully")
    
    # Save overall summary
    summary = {
        "trained_at": datetime.now().isoformat(),
        "total_time_seconds": round(total_time, 1),
        "results": results,
        "config": {
            "lookback": LOOKBACK,
            "forecast": FORECAST,
            "epochs": EPOCHS,
            "batch_size": BATCH_SIZE,
            "validation_split": VALIDATION_SPLIT
        }
    }
    summary_path = MODEL_DIR / "training_summary.json"
    with open(summary_path, 'w') as f:
        json.dump(summary, f, indent=2)
    
    print(f"\n  📁 Models saved to: {MODEL_DIR}")


if __name__ == "__main__":
    main()
