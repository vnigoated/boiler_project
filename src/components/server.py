from flask import Flask, jsonify
from flask_cors import CORS   # ✅ import CORS
import json
import os

app = Flask(__name__)
CORS(app)  # ✅ enable CORS for all routes

@app.route("/api/chart-data")
def get_chart_data():
    if os.path.exists("chiller_output.json"):
        with open("chiller_output.json") as f:
            data = json.load(f)
        return jsonify(data)
    return jsonify([])

if __name__ == "__main__":
    app.run(debug=True, port=5001)
