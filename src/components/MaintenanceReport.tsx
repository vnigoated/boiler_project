
import React, { useState, useEffect } from 'react';

interface NotificationProps {
  message: string;
  onClose: () => void;
}

const Notification: React.FC<NotificationProps> = ({ message, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, 5000); // Auto close after 5 seconds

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

export default function MaintenanceReport() {
  const [showPdf, setShowPdf] = useState(false);
  const [showNotification, setShowNotification] = useState(false);

  useEffect(() => {
    // Function to fetch efficiency data
    const fetchEfficiencyData = async () => {
      try {
        const response = await fetch('http://localhost:5000/api/chart-data');
        const data = await response.json();
        
        // Get the latest efficiency value
        if (data && data.length > 0) {
          const latestData = data[data.length - 1];
          const efficiency = latestData.efficiency_percent;
          
          // Show notification if efficiency is below 40%
          if (efficiency < 40) {
            setShowNotification(true);
          }
        }
      } catch (error) {
        console.error('Error fetching efficiency data:', error);
      }
    };

    // Initial fetch
    fetchEfficiencyData();

    // Set up polling interval (every 5 minutes)
    const interval = setInterval(fetchEfficiencyData, 5 * 60 * 1000);

    return () => clearInterval(interval);
  }, []);

  const generateReport = () => {
    setShowPdf(true);
  };

  return (
    <>
      {showNotification && (
        <Notification
          message="Warning: Chiller efficiency has dropped below 40%!"
          onClose={() => setShowNotification(false)}
        />
      )}
      <div className="bg-white rounded-xl shadow p-6 border border-gray-100">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-semibold">Maintenance Report</h3>
            <p className="text-sm text-gray-500">View the chiller analysis report</p>
          </div>
          <button
            className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            onClick={generateReport}
          >
            View Report
          </button>
        </div>
        
        {showPdf && (
          <div className="mt-6">
            <iframe
              src="/server/chiller_analysis_full_report.pdf"
              className="w-full h-[800px] border border-gray-200 rounded"
              title="Chiller Analysis Report"
            />
          </div>
        )}
      </div>
    </>
  );
}