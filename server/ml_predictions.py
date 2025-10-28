import pandas as pd
import numpy as np
from sklearn.ensemble import IsolationForest
from datetime import datetime, timedelta
from flask import jsonify
from flask_cors import CORS
import logging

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