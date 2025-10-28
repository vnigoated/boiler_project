import React, { useState, useEffect } from "react";

interface RankedEffectsTableProps {
  apiUrl?: string;
}

interface ChartRow {
  timestamp: string;
  efficiency_percent: number;
  ranked_effects: Record<string, number>;
}

export default function RankedEffectsTable({
  apiUrl = "http://localhost:5000/api/chart-data",
}: RankedEffectsTableProps) {
  const [data, setData] = useState<ChartRow[]>([]);
  const [index, setIndex] = useState(0);

  const fetchData = async () => {
    try {
      const response = await fetch(apiUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const raw = await response.json();
      setData(raw);
    } catch (err) {
      console.error("❌ Failed to fetch ranked effects:", err);
    }
  };

  useEffect(() => {
    fetchData(); 
  }, [apiUrl]);

  
  useEffect(() => {
    if (data.length < 1) return;
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1 < data.length ? prev + 1 : 0));
    }, 2000);
    return () => clearInterval(interval);
  }, [data]);

  if (data.length === 0) {
    return <div className="p-4 text-gray-500">Loading...</div>;
  }

  const currentRow = data[index];
  const effects = Object.entries(currentRow.ranked_effects).sort(
    (a, b) => b[1] - a[1] 
  );

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
      <h2 className="text-xl font-semibold text-gray-800 mb-2">
        Ranked Effects next 24 hrs
      </h2>
      <p className="text-sm text-gray-600 mb-4">
        Timestamp: <span className="font-medium">{currentRow.timestamp}</span>{" "}
        | Efficiency:{" "}
        <span className="font-medium">{currentRow.efficiency_percent.toFixed(2)}%</span>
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
