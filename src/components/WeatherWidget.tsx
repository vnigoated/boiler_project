import React, { useState, useEffect } from 'react';
import { Cloud, Thermometer, Droplets, Clock } from 'lucide-react';

interface WeatherData {
  current: {
    temperature: number;
    humidity: number;
    description: string;
    icon: string;
  };
  forecast: Array<{
    time: string;
    temperature: number;
    icon: string;
  }>;
}

export default function WeatherWidget() {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchWeather = async () => {
    try {
      setIsLoading(true);
      const response = await fetch('http://localhost:3001/api/weather');
      const data = await response.json();
      
      if (data.success) {
        setWeather(data);
        setError(null);
      } else {
        setError(data.message);
      }
    } catch (err) {
      setError('Failed to fetch weather data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchWeather();
    const interval = setInterval(fetchWeather, 300000); // Update every 5 minutes
    return () => clearInterval(interval);
  }, []);

  if (isLoading) {
    return (
      <div className="bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl shadow-lg p-6 text-white">
        <div className="animate-pulse">
          <div className="h-6 bg-white bg-opacity-20 rounded mb-4"></div>
          <div className="h-12 bg-white bg-opacity-20 rounded mb-4"></div>
          <div className="space-y-2">
            <div className="h-4 bg-white bg-opacity-20 rounded"></div>
            <div className="h-4 bg-white bg-opacity-20 rounded w-3/4"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-100 border border-red-300 rounded-xl p-6">
        <div className="flex items-center gap-3">
          <Cloud className="w-5 h-5 text-red-600" />
          <div>
            <h3 className="text-lg font-semibold text-red-800">Weather Unavailable</h3>
            <p className="text-red-600">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl shadow-lg p-6 text-white">
      <div className="flex items-center gap-3 mb-6">
        <Cloud className="w-6 h-6" />
        <h2 className="text-xl font-semibold">Pune Weather</h2>
      </div>

      {weather && (
        <>
          <div className="mb-6">
            <div className="flex items-center gap-4 mb-3">
              <div className="flex items-center gap-2">
                <Thermometer className="w-5 h-5" />
                <span className="text-3xl font-bold">{weather.current.temperature}°C</span>
              </div>
              <img
                src={`https://openweathermap.org/img/wn/${weather.current.icon}@2x.png`}
                alt="Weather icon"
                className="w-12 h-12"
              />
            </div>
            <p className="text-blue-100 capitalize mb-3">{weather.current.description}</p>
            <div className="flex items-center gap-2">
              <Droplets className="w-4 h-4" />
              <span className="text-sm">Humidity: {weather.current.humidity}%</span>
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2 mb-3">
              <Clock className="w-4 h-4" />
              <span className="text-sm font-medium">24-Hour Forecast</span>
            </div>
            <div className="grid grid-cols-4 gap-3">
              {weather.forecast.slice(0, 4).map((forecast, index) => (
                <div key={index} className="text-center bg-white bg-opacity-10 rounded-lg p-2">
                  <p className="text-xs mb-1">{forecast.time}</p>
                  <img
                    src={`https://openweathermap.org/img/wn/${forecast.icon}.png`}
                    alt="Weather icon"
                    className="w-8 h-8 mx-auto mb-1"
                  />
                  <p className="text-sm font-medium">{forecast.temperature}°</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}