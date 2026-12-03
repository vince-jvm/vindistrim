import React from 'react';

export function StatCard({ label, value, icon: Icon, color, sub }: any) {
  return (
    <div className="vindi-edu-stat-card bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-sm hover:shadow-md transition">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-gray-500">{label}</p>
          <p className="text-xl sm:text-2xl font-bold text-gray-900 mt-1">{value}</p>
          {sub && <p className="text-xs text-emerald-600 mt-1">{sub}</p>}
        </div>
        <div className={`vindi-edu-stat-card-icon w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
          <Icon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
        </div>
      </div>
    </div>
  );
}

export function Section({ title, action, children }: any) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-4 py-3 sm:px-5 sm:py-4 border-b border-gray-100">
        <h3 className="font-bold text-gray-900">{title}</h3>
        {action}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </div>
  );
}

export function Pill({ children, color = 'bg-blue-100 text-blue-700' }: any) {
  return <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${color}`}>{children}</span>;
}
