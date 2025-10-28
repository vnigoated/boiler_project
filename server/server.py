from flask import Flask, jsonify, send_file
from flask_cors import CORS
import json
import logging
from datetime import datetime, timedelta
import random
from ml_predictions import setup_ml_routes

# Configure logging
logging.basicConfig(level=logging.DEBUG)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

# Setup ML routes with error handling
try:
    setup_ml_routes(app)
    logger.info("ML routes setup successfully")
except Exception as e:
    logger.error(f"Failed to setup ML routes: {str(e)}")
    raise

@app.route('/api/data')
def get_data():
    try:
        with open('chiller_output.json', 'r') as f:
            data = json.load(f)
        return jsonify(data)
    except Exception as e:
        logger.error(f"Error fetching data: {str(e)}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/chart-data')
def get_chart_data():
    try:
        with open('chiller_output.json', 'r') as f:
            data = json.load(f)
        return jsonify(data)
    except Exception as e:
        logger.error(f"Error fetching chart data: {str(e)}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/report')
def get_report():
    try:
        return send_file('chiller_analysis_full_report.pdf')
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    app.run(port=5000)