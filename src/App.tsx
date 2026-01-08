import React, { useState, useEffect } from 'react';
import DatabaseConnection from './components/DatabaseConnection';
import DataTable from './components/DataTable';
import WeatherWidget from './components/WeatherWidget';
import LiveChart from './components/LiveChart';
import RankedEffectsTable from './components/RankedEffects';  
import MaintenanceReport from './components/MaintenanceReport';
import PredictiveMaintenance from './components/PredictiveMaintenance';
import { Activity, Database, Cloud, TrendingUp, Brain } from 'lucide-react';

interface DatabaseCredentials {
  host: string;
  port: string;
  database: string;
  username: string;
  password: string;
}

export default function App() {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [data, setData] = useState<any[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoadingData, setIsLoadingData] = useState(false);

  // Backends
  const NODE_API_BASE = "http://localhost:3001/api";
  const FLASK_API_BASE = "http://localhost:5000/api"; // ✅ Flask server base

  const handleConnect = async (credentials: DatabaseCredentials) => {
    setIsConnecting(true);
    try {
      const response = await fetch(`${NODE_API_BASE}/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      });

      const result = await response.json();
      if (result.success) {
        setIsConnected(true);
        setCurrentPage(0);
        fetchData(0);
      } else {
        alert(`Connection failed: ${result.message}`);
      }
    } catch (error) {
      alert(`Connection failed: ${error}`);
    } finally {
      setIsConnecting(false);
    }
  };

  const fetchData = async (page: number) => {
    if (!isConnected) return;

    setIsLoadingData(true);
    try {
      const response = await fetch(`${NODE_API_BASE}/data/${page}`);
      const result = await response.json();

      if (result.success) {
        setData(result.data);
        setTotalRecords(result.totalRecords);
        setCurrentPage(page);
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setIsLoadingData(false);
    }
  };

  useEffect(() => {
    if (!isConnected) return;

    const interval = setInterval(() => {
      setCurrentPage(prev => {
        const nextPage = prev + 1;
        const maxPage = Math.max(0, totalRecords - 20);
        const newPage = nextPage >= maxPage ? 0 : nextPage;
        fetchData(newPage);
        return newPage;
      });
    }, 5000);

    return () => clearInterval(interval);
  }, [isConnected, totalRecords]);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-600 rounded-lg">
                <Activity className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Database Dashboard</h1>
                <p className="text-sm text-gray-600">
                  Real-time Chiller monitoring with weather
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <div
                  className={`w-2 h-2 rounded-full ${
                    isConnected ? 'bg-green-400' : 'bg-red-400'
                  }`}
                ></div>
                {isConnected ? 'Connected' : 'Disconnected'}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-8">
          {/* Database Connection */}
          <DatabaseConnection
            onConnect={handleConnect}
            isConnected={isConnected}
            isConnecting={isConnecting}
          />

          {/* Stats Overview */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <Database className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Total Records</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {totalRecords.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
            
            <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-green-100 rounded-lg">
                  <TrendingUp className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Current Page</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {Math.floor(currentPage / 20) + 1}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-100 rounded-lg">
                  <Activity className="w-5 h-5 text-orange-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Update Interval</p>
                  <p className="text-2xl font-bold text-gray-900">5s</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-100 rounded-lg">
                  <Cloud className="w-5 h-5 text-purple-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Location</p>
                  <p className="text-2xl font-bold text-gray-900">Pune</p>
                </div>
              </div>
            </div>
          </div>

          {/* Weather and Chart Row */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
            <div className="xl:col-span-1">
              <WeatherWidget />
            </div>
            <div className="xl:col-span-2">
              {/* ✅ LiveChart from Flask */}
              <LiveChart streamUrl={`${FLASK_API_BASE}/efficiency/stream`} />
            </div>
          </div>

          {/* ✅ Ranked Effects Table (live 2s refresh) */}
          <RankedEffectsTable streamUrl={`${FLASK_API_BASE}/efficiency/stream`} />

          {/* Predictive Maintenance */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-blue-100 rounded-lg">
                <Brain className="w-5 h-5 text-blue-600" />
              </div>
              <h2 className="text-xl font-semibold">ML-Based Predictions</h2>
            </div>
            <PredictiveMaintenance />
          </div>

          {/* Maintenance Report */}
          <MaintenanceReport />

          {/* Data Table */}
          <DataTable
            data={data}
            currentPage={currentPage}
            totalRecords={totalRecords}
            isLoading={isLoadingData}
          />
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-100 py-8 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center text-gray-600">
            <p className="text-sm">© 2025 Dashboard</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
