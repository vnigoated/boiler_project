import React, { useState, useEffect } from 'react';
import { AlertTriangle, Calendar, Clock, Activity } from 'lucide-react';

interface ComponentHealth {
  name: string;
  health: number;
  estimatedLifetime: number;
  lastMaintenance: string;
  nextMaintenance: string;
  anomalyScore: number;
  failureProbability: number;
}

interface PredictionData {
  components: ComponentHealth[];
  overallHealth: number;
  nextMaintenanceDate: string;
  anomalies: Array<{
    component: string;
    severity: 'low' | 'medium' | 'high';
    description: string;
    detectedAt: string;
  }>;
}

export default function PredictiveMaintenance() {
  const [predictions, setPredictions] = useState<PredictionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch predictions from ML model
  const fetchPredictions = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('http://localhost:5000/api/predictions');
      
      // Check if response is ok
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      // Check if response is JSON
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        const text = await response.text();
        console.error('Non-JSON response received:', text.substring(0, 200));
        throw new Error('Server returned non-JSON response. Please ensure the Flask server is running on port 5000.');
      }
      
      const data = await response.json();
      if (data.error) {
        throw new Error(data.error);
      }
      setPredictions(data);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch predictions';
      setError(errorMessage);
      console.error('Error fetching predictions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPredictions();
    // Refresh predictions every 5 minutes
    const interval = setInterval(fetchPredictions, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const getSeverityColor = (value: number): string => {
    if (value >= 0.7) return 'text-red-500';
    if (value >= 0.4) return 'text-yellow-500';
    return 'text-green-500';
  };

  if (loading && !predictions) {
    return (
      <div className="bg-white rounded-xl shadow p-6 border border-gray-100">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/4 mb-4"></div>
          <div className="space-y-3">
            <div className="h-8 bg-gray-200 rounded"></div>
            <div className="h-8 bg-gray-200 rounded"></div>
            <div className="h-8 bg-gray-200 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-xl shadow p-6 border border-gray-100">
        <div className="text-red-500 flex items-center gap-2 mb-4">
          <AlertTriangle className="w-5 h-5" />
          <span>Error: {error}</span>
        </div>
        <button
          onClick={fetchPredictions}
          className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow p-6 border border-gray-100">
      <h2 className="text-xl font-semibold mb-6">Predictive Maintenance Analytics</h2>
      
      {/* Overall System Health */}
      <div className="mb-8">
        <h3 className="text-lg font-medium mb-3">System Health Overview</h3>
        <div className="flex items-center gap-4">
          <div className="flex-1 bg-gray-100 rounded-full h-4">
            <div
              className={`h-full rounded-full ${
                predictions?.overallHealth ?? 0 >= 70
                  ? 'bg-green-500'
                  : predictions?.overallHealth ?? 0 >= 40
                  ? 'bg-yellow-500'
                  : 'bg-red-500'
              }`}
              style={{ width: `${predictions?.overallHealth ?? 0}%` }}
            ></div>
          </div>
          <span className="text-sm font-medium">{predictions?.overallHealth ?? 0}%</span>
        </div>
      </div>

      {/* Component Health */}
      <div className="mb-8">
        <h3 className="text-lg font-medium mb-3">Component Health Status</h3>
        <div className="space-y-4">
          {predictions?.components.map((component) => (
            <div
              key={component.name}
              className="border rounded-lg p-4 hover:bg-gray-50 transition-colors"
            >
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-medium">{component.name}</h4>
                <span className={getSeverityColor(component.failureProbability)}>
                  {(component.failureProbability * 100).toFixed(1)}% Risk
                </span>
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm text-gray-600">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  <span>Lifetime: {component.estimatedLifetime} days left</span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  <span>Next Maintenance: {component.nextMaintenance}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Anomaly Alerts */}
      {predictions?.anomalies.length ? (
        <div>
          <h3 className="text-lg font-medium mb-3">Detected Anomalies</h3>
          <div className="space-y-2">
            {predictions.anomalies.map((anomaly, index) => (
              <div
                key={index}
                className={`p-4 rounded-lg flex items-start gap-3 ${
                  anomaly.severity === 'high'
                    ? 'bg-red-50 text-red-700'
                    : anomaly.severity === 'medium'
                    ? 'bg-yellow-50 text-yellow-700'
                    : 'bg-blue-50 text-blue-700'
                }`}
              >
                <Activity className="w-5 h-5 mt-0.5" />
                <div>
                  <div className="font-medium">{anomaly.component}</div>
                  <div className="text-sm opacity-90">{anomaly.description}</div>
                  <div className="text-xs opacity-75 mt-1">
                    Detected at: {new Date(anomaly.detectedAt).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}