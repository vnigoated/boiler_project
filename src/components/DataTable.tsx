import React from 'react';
import { Table, ChevronRight } from 'lucide-react';

interface DataTableProps {
  data: any[];
  currentPage: number;
  totalRecords: number;
  isLoading: boolean;
}

export default function DataTable({ data, currentPage, totalRecords, isLoading }: DataTableProps) {
  if (!data || data.length === 0) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-green-100 rounded-lg">
            <Table className="w-5 h-5 text-green-600" />
          </div>
          <h2 className="text-xl font-semibold text-gray-800">Database Records</h2>
        </div>
        <div className="text-center py-12">
          <p className="text-gray-500">No data available. Please connect to your database first.</p>
        </div>
      </div>
    );
  }

  const columns = Object.keys(data[0] || {});
  const startRecord = currentPage + 1;
  const endRecord = Math.min(currentPage + 20, totalRecords);

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden">
      <div className="p-6 border-b border-gray-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <Table className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-gray-800">Database Records</h2>
              <p className="text-sm text-gray-600">
                Showing {startRecord}-{endRecord} of {totalRecords} records
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-blue-600">
            <ChevronRight className="w-4 h-4 animate-pulse" />
            <span className="text-sm font-medium">Auto-updating</span>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  {column.replace(/_/g, ' ')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {data.map((row, index) => (
              <tr
                key={index}
                className={`hover:bg-gray-50 transition-colors ${isLoading ? 'opacity-60' : ''}`}
              >
                {columns.map((column) => (
                  <td key={column} className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {row[column]?.toString() || '-'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isLoading && (
        <div className="absolute inset-0 bg-white bg-opacity-50 flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      )}
    </div>
  );
}