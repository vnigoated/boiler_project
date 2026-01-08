import React, { useState, useEffect } from "react";

interface RankedEffectsTableProps {
  streamUrl?: string;
}

interface EffectData {
  timestamp: string;
  observed_efficiency: number;
  predicted_efficiency: number;
  ranked_effects: Record<string, number>;
}

interface ForecastData {
  hour: number;
  timestamp: string;
  predicted_efficiency: number;
  ranked_effects: Record<string, number>;
}

export default function RankedEffectsTable({
  streamUrl = "http://localhost:5000/api/efficiency/stream",
}: RankedEffectsTableProps) {
  const [currentData, setCurrentData] = useState<EffectData | null>(null);
  const [forecastData, setForecastData] = useState<ForecastData[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [showForecast, setShowForecast] = useState(false);

  // Connect to SSE stream for live ranked effects
  useEffect(() => {
    let isMounted = true;
    let retryTimeout: any = null;

    const connect = () => {
      const es = new EventSource(streamUrl);

      es.onopen = () => {
        if (isMounted) setIsConnected(true);
      };

      es.onmessage = (ev: MessageEvent) => {
        try {
          const payload = JSON.parse(ev.data);
          if (!isMounted) return;
          
          setCurrentData({
            timestamp: payload.timestamp,
            observed_efficiency: payload.observed_efficiency,
            predicted_efficiency: payload.predicted_efficiency,
            ranked_effects: payload.ranked_effects || {},
          });
          
          // Update forecast data if available
          if (payload.forecast_24h) {
            setForecastData(payload.forecast_24h);
          }
        } catch (e) {
          console.error('Failed to parse SSE message for ranked effects', e);
        }
      };

      es.onerror = () => {
        es.close();
        if (!isMounted) return;
        setIsConnected(false);
        // Retry with backoff
        retryTimeout = setTimeout(connect, 2000);
      };

      return es;
    };

    const es = connect();
    return () => {
      isMounted = false;
      if (retryTimeout) clearTimeout(retryTimeout);
      es && es.close();
    };
  }, [streamUrl]);

  if (!currentData) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
        <div className="flex items-center gap-2 mb-4">
          <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
          <span className="text-sm text-gray-500">
            {isConnected ? 'Connected to live stream' : 'Connecting...'}
          </span>
        </div>
        <div className="p-4 text-gray-500">Loading ranked effects...</div>
      </div>
    );
  }

  // Choose data to display based on toggle
  const displayData = showForecast && forecastData.length > 0 
    ? forecastData[0] // Show first hour of forecast
    : currentData;
  
  const effects = Object.entries(displayData.ranked_effects).sort(
    (a, b) => b[1] - a[1] 
  );

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
      <div className="flex items-center gap-2 mb-4">
        <h2 className="text-xl font-semibold text-gray-800">
          Ranked Effects (Live + 24h Forecast)
        </h2>
        <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
        <span className="text-sm text-gray-500">
          {isConnected ? 'Live' : 'Disconnected'}
        </span>
        <div className="flex-1" />
        <button
          onClick={() => setShowForecast(!showForecast)}
          className="px-3 py-1 text-sm bg-blue-500 text-white rounded hover:bg-blue-600"
        >
          {showForecast ? 'Show Live' : 'Show Forecast'}
        </button>
      </div>
      
      <p className="text-sm text-gray-600 mb-4">
        {showForecast ? (
          <>
            Forecast Hour: <span className="font-medium">{displayData.hour}h</span>{" "}
            | Predicted Efficiency:{" "}
            <span className="font-medium">{displayData.predicted_efficiency.toFixed(2)}%</span>
          </>
        ) : (
          <>
            Timestamp: <span className="font-medium">{displayData.timestamp}</span>{" "}
            | Predicted Efficiency:{" "}
            <span className="font-medium">{displayData.predicted_efficiency.toFixed(2)}%</span>
          </>
        )}
      </p>

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse border border-gray-200 text-sm">
          <thead className="bg-gray-100">
            <tr>
              <th className="border border-gray-200 px-3 py-2 text-left">Effect</th>
              <th className="border border-gray-200 px-3 py-2 text-right">Score</th>
            </tr>
          </thead>
          <tbody>
            {effects.map(([effect, score], idx) => (
              <tr
                key={idx}
                className={idx % 2 === 0 ? "bg-white" : "bg-gray-50"}
              >
                <td className="border border-gray-200 px-3 py-2">{effect}</td>
                <td className="border border-gray-200 px-3 py-2 text-right">
                  {score.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
