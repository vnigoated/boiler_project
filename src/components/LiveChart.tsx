import React, { useState, useEffect } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import { Line } from "react-chartjs-2";
import { TrendingUp } from "lucide-react";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface ChartData {
  time: string;
  value: number;
}

interface ForecastData {
  hour: number;
  timestamp: string;
  predicted_efficiency: number;
  ranked_effects: Record<string, number>;
}

interface LiveChartProps {
  streamUrl?: string;
}

interface NotificationProps {
  message: string;
  onClose: () => void;
}

const Notification: React.FC<NotificationProps> = ({ message, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, 1000); // Auto close after 1 second

    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className="fixed top-4 right-4 bg-red-500 text-white px-6 py-4 rounded-lg shadow-lg z-50 animate-fade-in">
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <svg className="w-6 h-6 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>{message}</span>
        </div>
        <button onClick={onClose} className="ml-4 text-white hover:text-gray-200">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default function LiveChart({
  streamUrl = "http://localhost:5000/api/efficiency/stream",
}: LiveChartProps) {
  const [allData, setAllData] = useState<ChartData[]>([]);
  const [forecastData, setForecastData] = useState<ForecastData[]>([]);
  const [showNotification, setShowNotification] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  // Connect to SSE stream for live predictions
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
          const timeStr = payload.timestamp ?? '';
          const valueNum = Number(payload.predicted_efficiency ?? payload.observed_efficiency ?? 0);
          if (!timeStr) return;
          if (!isMounted) return;
          
          // Update live data
          setAllData((prev) => {
            const next = [...prev, { time: timeStr, value: valueNum }];
            // keep last 100 points
            return next.slice(-100);
          });
          
          // Update forecast data if available
          if (payload.forecast_24h) {
            setForecastData(payload.forecast_24h);
          }
          
          if (valueNum < 40) setShowNotification(true);
        } catch (e) {
          console.error('Failed to parse SSE message', e);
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

  
  // Check efficiency every time the visible slice changes
  const currentSlice = allData.slice(-20);

  // Check efficiency whenever the visible slice changes
  useEffect(() => {
    if (currentSlice.length > 0) {
      // Check if any point in the current slice is below 40%
      const belowThreshold = currentSlice.find(point => point.value < 40);
      if (belowThreshold) {
        setShowNotification(true);
      }
    }
  }, [currentSlice]);

  // Track previous efficiency to detect crossings
  const [previousEfficiency, setPreviousEfficiency] = useState<number | null>(null);

  // Monitor for threshold crossings in real-time
  useEffect(() => {
    if (currentSlice.length > 0) {
      const currentEfficiency = currentSlice[currentSlice.length - 1].value;
      
      if (previousEfficiency !== null) {
        // Check if we just crossed below 40%
        if (currentEfficiency < 40 && previousEfficiency >= 40) {
          setShowNotification(true);
        }
      }
      
      setPreviousEfficiency(currentEfficiency);
    }
  }, [currentSlice, previousEfficiency]);

  // Combine live data with forecast data for display
  const combinedLabels = [
    ...allData.slice(-10).map(item => item.time),
    ...forecastData.slice(0, 14).map(f => `${f.hour}h`)
  ];

  const data = {
    labels: combinedLabels,
    datasets: [
      {
        label: "Live Efficiency (%)",
        data: [
          ...allData.slice(-10).map((item) => item.value),
          ...new Array(Math.max(0, 14 - forecastData.length)).fill(null)
        ],
        borderColor: "rgb(59, 130, 246)",
        backgroundColor: "rgba(59, 130, 246, 0.1)",
        borderWidth: 2,
        fill: false,
        tension: 0.4,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: "rgb(59, 130, 246)",
        pointBorderColor: "#ffffff",
        pointBorderWidth: 2,
      },
      {
        label: "24h Forecast (%)",
        data: [
          ...new Array(Math.max(0, 10 - allData.length)).fill(null), // Pad with nulls
          ...forecastData.slice(0, 14).map(f => f.predicted_efficiency)
        ],
        borderColor: "rgb(34, 197, 94)",
        backgroundColor: "rgba(34, 197, 94, 0.1)",
        borderWidth: 2,
        borderDash: [5, 5],
        fill: false,
        tension: 0.4,
        pointRadius: 3,
        pointHoverRadius: 5,
        pointBackgroundColor: "rgb(34, 197, 94)",
        pointBorderColor: "#ffffff",
        pointBorderWidth: 2,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: true,
    aspectRatio: 2,
    animation: {
      duration: 800,
      easing: "easeInOutQuart" as const
    },
    plugins: {
      legend: {
        position: "top" as const,
        labels: { usePointStyle: true, padding: 20, font: { size: 12, weight: 500 } },
      },
      tooltip: {
        backgroundColor: "rgba(0, 0, 0, 0.8)",
        titleColor: "#ffffff",
        bodyColor: "#ffffff",
        borderColor: "rgba(59, 130, 246, 0.8)",
        borderWidth: 1,
        cornerRadius: 8,
        displayColors: false,
        callbacks: {
          title: (context: any) => `Time: ${context[0].label}`,
          label: (context: any) => `Efficiency: ${context.parsed.y.toFixed(2)}%`,
        },
      },
    },
    scales: {
      x: {
        title: { display: true, text: "Time", font: { size: 12, weight: 500 } },
        grid: { color: "rgba(0, 0, 0, 0.1)" },
      },
      y: {
        beginAtZero: true,
        min: 0,
        max: 100,
        title: { display: true, text: "Efficiency (%)", font: { size: 12, weight: 500 } },
        grid: {
          color: (context: any) => {
            if (context.tick.value === 40) {
              return 'rgba(255, 0, 0, 0.2)'; // Red line at 40%
            }
            return 'rgba(0, 0, 0, 0.1)';
          },
          lineWidth: (context: any) => {
            if (context.tick.value === 40) {
              return 2; // Thicker line at 40%
            }
            return 1;
          }
        }
      }
    },
  };

  return (
    <>
      {showNotification && (
        <Notification
          message="Warning: boiler efficiency has dropped below 40%!"
          onClose={() => setShowNotification(false)}
        />
      )}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 w-full max-w-3xl">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-5 h-5 text-blue-500" />
          <h3 className="text-gray-700 font-medium">Boiler Efficiency: Live + 24h Forecast</h3>
          <div className="flex-1" />
          <div className="flex items-center gap-1">
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
            <span className="text-sm text-gray-500">{isConnected ? 'Live' : 'Disconnected'}</span>
          </div>
        </div>
        <div className="text-sm text-gray-500 -mt-2 mb-4">
          Blue: Live predictions (1s updates) | Green: 24h forecast (10s updates)
        </div>
        <div className="h-[300px]">
          <Line data={data} options={options} />
        </div>
      </div>
    </>
  );
}

