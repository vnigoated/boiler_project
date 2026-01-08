import pandas as pd
import numpy as np
from sklearn.ensemble import IsolationForest
from datetime import datetime, timedelta
from flask import jsonify, Response, stream_with_context
from flask_cors import CORS
import logging
import time
from collections import deque
from threading import Event
from sklearn.linear_model import SGDRegressor
from sklearn.preprocessing import StandardScaler
import json

logger = logging.getLogger(__name__)

# Add these routes to your existing Flask app
def setup_ml_routes(app):
    CORS(app)
    logger.info("Setting up ML routes...")

    def calculate_component_health(data, component):
        # Example ML logic for component health prediction
        # In a real application, you would:
        # 1. Load trained models
        # 2. Process real-time sensor data
        # 3. Make predictions using the models
        
        # Simulated health calculation based on historical data
        readings = data.get(component, {
            'efficiency': np.random.normal(0.85, 0.1, 100),
            'temperature': np.random.normal(45, 5, 100),
            'vibration': np.random.normal(0.5, 0.1, 100)
        })
        
        # Anomaly detection using Isolation Forest
        iso_forest = IsolationForest(contamination=0.1, random_state=42)
        anomaly_scores = iso_forest.fit_predict(pd.DataFrame(readings))
        
        # Calculate health metrics
        health = np.mean([
            np.mean(readings['efficiency']),
            1 - np.abs(np.mean(readings['temperature']) - 45) / 45,
            1 - np.mean(readings['vibration'])
        ]) * 100

        # Calculate failure probability based on multiple factors
        failure_prob = 1 - (health / 100)
        
        # Estimate lifetime based on current health and degradation rate
        estimated_lifetime = int(365 * (health / 100))
        
        return {
            'health': health,
            'anomaly_score': np.mean(anomaly_scores == -1),
            'failure_probability': failure_prob,
            'estimated_lifetime': estimated_lifetime
        }

    @app.route('/api/predictions', methods=['GET'])
    def get_predictions():
        try:
            logger.info("Received request for predictions")
            # In a real application, fetch this data from your sensors/database
            components = ['Compressor', 'Condenser', 'Evaporator', 'ExpansionValve']
            
            # Simulate component data
            component_data = {}
            predictions = {
                'components': [],
                'overallHealth': 0,
                'nextMaintenanceDate': '',
                'anomalies': []
            }
        
            total_health = 0
            for component in components:
                health_metrics = calculate_component_health(component_data, component)
                
                # Generate next maintenance date based on health
                days_to_maintenance = int(30 * (health_metrics['health'] / 100))
                next_maintenance = (datetime.now() + timedelta(days=days_to_maintenance)).strftime('%Y-%m-%d')
                
                component_info = {
                    'name': component,
                    'health': health_metrics['health'],
                    'estimatedLifetime': health_metrics['estimated_lifetime'],
                    'lastMaintenance': (datetime.now() - timedelta(days=30)).strftime('%Y-%m-%d'),
                    'nextMaintenance': next_maintenance,
                    'anomalyScore': health_metrics['anomaly_score'],
                    'failureProbability': health_metrics['failure_probability']
                }
                
                predictions['components'].append(component_info)
                total_health += health_metrics['health']
                
                # Add anomaly alerts if probability is high
                if health_metrics['failure_probability'] > 0.6:
                    predictions['anomalies'].append({
                        'component': component,
                        'severity': 'high' if health_metrics['failure_probability'] > 0.8 else 'medium',
                        'description': f'Abnormal behavior detected in {component.lower()}. Maintenance recommended.',
                        'detectedAt': datetime.now().isoformat()
                    })
            
            predictions['overallHealth'] = total_health / len(components)
            predictions['nextMaintenanceDate'] = min(c['nextMaintenance'] for c in predictions['components'])
            
            logger.info("Successfully generated predictions")
            return jsonify(predictions)
        except Exception as e:
            logger.error(f"Error generating predictions: {str(e)}")
            return jsonify({'error': f"Failed to generate predictions: {str(e)}"}), 500

    # ------------------------------
    # Live Efficiency Prediction SSE
    # ------------------------------
    history_max_len = 600  # keep last 10 minutes at 1 Hz
    efficiency_history = deque(maxlen=history_max_len)
    timestamps_history = deque(maxlen=history_max_len)

    # Initialize a simple online regressor (time index -> efficiency)
    regressor = SGDRegressor(random_state=42, max_iter=1000, tol=1e-3)
    scaler = StandardScaler(with_mean=True, with_std=True)
    model_warm = False

    # gating to allow generator to exit cleanly if server stops
    stop_event = Event()

    def simulate_observed_efficiency(t_idx: int) -> float:
        # Simulate a diurnal pattern with noise and occasional dips
        base = 75 + 10 * np.sin(2 * np.pi * (t_idx % 86400) / 86400)
        noise = np.random.normal(0, 2)
        dip = 0
        if t_idx % 120 == 0:
            dip = np.random.uniform(-15, -5)
        value = max(15, min(95, base + noise + dip))
        return float(value)

    def generate_dynamic_ranked_effects(efficiency: float, t_idx: int) -> dict:
        """Generate dynamic ranked effects based on current efficiency and time patterns"""
        effects = {}
        
        # Temperature effect (varies with time of day)
        temp_effect = 0.3 + 0.2 * np.sin(2 * np.pi * (t_idx % 86400) / 86400)
        effects['Temperature'] = temp_effect
        
        # Pressure effect (inversely related to efficiency)
        pressure_effect = max(0, (100 - efficiency) / 100 * 0.4)
        effects['Pressure'] = pressure_effect
        
        # Load effect (higher during peak hours)
        hour_of_day = (t_idx // 3600) % 24
        if 8 <= hour_of_day <= 18:  # Peak hours
            load_effect = 0.5 + np.random.uniform(0, 0.3)
        else:
            load_effect = 0.2 + np.random.uniform(0, 0.2)
        effects['System Load'] = load_effect
        
        # Vibration effect (random but correlated with efficiency drops)
        if efficiency < 60:
            vibration_effect = 0.4 + np.random.uniform(0, 0.3)
        else:
            vibration_effect = 0.1 + np.random.uniform(0, 0.2)
        effects['Vibration'] = vibration_effect
        
        # Refrigerant flow (efficiency dependent)
        refrigerant_effect = efficiency / 100 * 0.6 + np.random.uniform(0, 0.2)
        effects['Refrigerant Flow'] = refrigerant_effect
        
        # Electrical load (time and efficiency dependent)
        electrical_effect = (efficiency / 100) * 0.3 + (hour_of_day / 24) * 0.4
        effects['Electrical Load'] = electrical_effect
        
        # Add some random variation to all effects
        for key in effects:
            effects[key] += np.random.normal(0, 0.05)
            effects[key] = max(0, min(1, effects[key]))  # Clamp to [0,1]
            effects[key] = float(effects[key])  # Convert to Python float for JSON serialization
        
        return effects

    def fit_or_update_model():
        nonlocal model_warm
        # Snapshot the deque into a fixed numpy array to avoid race conditions
        y = np.array(list(efficiency_history), dtype=float)
        if y.size < 20:
            return
        # Prepare features: time index and previous value (lag-1)
        n = y.shape[0]
        t = np.arange(n)[:, None]
        # lag-1 feature (prepend first value)
        lag1 = np.concatenate([[y[0]], y[:-1]])[:, None]
        X = np.concatenate([t, lag1], axis=1)
        if not model_warm:
            Xs = scaler.fit_transform(X)
            regressor.fit(Xs, y)
            model_warm = True
        else:
            Xs = scaler.transform(X)
            regressor.partial_fit(Xs, y)

    def predict_next() -> float:
        if len(efficiency_history) == 0 or not model_warm:
            # Fallback: use last value
            return efficiency_history[-1] if efficiency_history else 70.0
        t_next = np.array([[len(efficiency_history)]])
        lag1_next = np.array([[efficiency_history[-1]]])
        X_next = np.concatenate([t_next, lag1_next], axis=1)
        Xs_next = scaler.transform(X_next)
        pred = float(regressor.predict(Xs_next)[0])
        # Clamp to plausible range
        return max(0.0, min(100.0, pred))

    def predict_24h_forecast() -> list:
        """Generate 24-hour efficiency forecast with hourly predictions"""
        if len(efficiency_history) == 0 or not model_warm:
            # Fallback: generate realistic pattern
            base_efficiency = efficiency_history[-1] if efficiency_history else 75.0
            forecast = []
            for hour in range(24):
                # Diurnal pattern: lower at night, higher during day
                time_factor = 0.7 + 0.3 * np.sin(2 * np.pi * hour / 24)
                # Add some variation
                variation = np.random.normal(0, 5)
                pred = base_efficiency * time_factor + variation
                forecast.append(max(20.0, min(95.0, pred)))
            return forecast
        
        forecast = []
        current_time_idx = len(efficiency_history)
        
        for hour in range(24):
            # Use current model to predict next hour
            t_next = np.array([[current_time_idx + hour]])
            lag1_next = np.array([[efficiency_history[-1] if hour == 0 else forecast[hour-1]]])
            X_next = np.concatenate([t_next, lag1_next], axis=1)
            Xs_next = scaler.transform(X_next)
            pred = float(regressor.predict(Xs_next)[0])
            
            # Add seasonal/diurnal adjustment
            time_factor = 0.8 + 0.2 * np.sin(2 * np.pi * hour / 24)
            seasonal_adjustment = np.sin(2 * np.pi * (current_time_idx + hour) / 168) * 5  # Weekly pattern
            
            final_pred = pred * time_factor + seasonal_adjustment
            forecast.append(max(15.0, min(95.0, final_pred)))
        
        return forecast

    @app.route('/api/efficiency/history', methods=['GET'])
    def get_efficiency_history():
        try:
            data = [
                {
                    'timestamp': ts,
                    'observed_efficiency': float(val),
                    'predicted_efficiency': float(val),  # Use observed as fallback
                    'ranked_effects': generate_dynamic_ranked_effects(float(val), i),
                }
                for i, (ts, val) in enumerate(zip(list(timestamps_history), list(efficiency_history)))
            ]
            return jsonify(data)
        except Exception as e:
            logger.error(f"History error: {e}")
            return jsonify({'error': 'failed to fetch history'}), 500

    @app.route('/api/efficiency/forecast', methods=['GET'])
    def get_24h_forecast():
        try:
            forecast = predict_24h_forecast()
            current_time = datetime.now()
            
            forecast_data = []
            for hour, efficiency in enumerate(forecast):
                forecast_time = current_time + timedelta(hours=hour)
                forecast_data.append({
                    'hour': hour,
                    'timestamp': forecast_time.isoformat(),
                    'predicted_efficiency': float(efficiency),
                    'ranked_effects': generate_dynamic_ranked_effects(efficiency, hour)
                })
            
            return jsonify({
                'forecast': forecast_data,
                'generated_at': current_time.isoformat(),
                'total_hours': 24
            })
        except Exception as e:
            logger.error(f"Forecast error: {e}")
            return jsonify({'error': 'failed to generate forecast'}), 500

    @app.route('/api/efficiency/stream', methods=['GET'])
    def stream_efficiency():
        logger.info('Client connected to efficiency stream')

        def sse_format(payload: dict) -> str:
            return f"data: {json.dumps(payload)}\n\n"

        @stream_with_context
        def event_stream():
            t_idx = int(time.time()) % 10_000_000
            while not stop_event.is_set():
                # 1) Simulate incoming observed efficiency
                observed = simulate_observed_efficiency(t_idx)
                ts = datetime.now().isoformat()
                efficiency_history.append(observed)
                timestamps_history.append(ts)

                # 2) Update model and predict next point
                fit_or_update_model()
                predicted = predict_next()

                # 3) Generate 24-hour forecast (every 10 seconds to reduce load)
                forecast_data = None
                if t_idx % 10 == 0:  # Generate forecast every 10 seconds
                    forecast = predict_24h_forecast()
                    current_time = datetime.now()
                    forecast_data = []
                    for hour, efficiency in enumerate(forecast):
                        forecast_time = current_time + timedelta(hours=hour)
                        forecast_data.append({
                            'hour': hour,
                            'timestamp': forecast_time.isoformat(),
                            'predicted_efficiency': float(efficiency),
                            'ranked_effects': generate_dynamic_ranked_effects(efficiency, hour)
                        })

                # 4) Generate dynamic ranked effects
                ranked_effects = generate_dynamic_ranked_effects(predicted, t_idx)

                payload = {
                    'timestamp': ts,
                    'observed_efficiency': observed,
                    'predicted_efficiency': predicted,
                    'ranked_effects': ranked_effects,
                    'forecast_24h': forecast_data,  # Include forecast when available
                }
                yield sse_format(payload)

                # 1 Hz
                time.sleep(1.0)
                t_idx += 1

        headers = {
            'Cache-Control': 'no-cache',
            'Content-Type': 'text/event-stream',
            'Connection': 'keep-alive',
            'Access-Control-Allow-Origin': '*',
        }
        return Response(event_stream(), headers=headers)