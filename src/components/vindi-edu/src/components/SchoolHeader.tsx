import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { School } from 'lucide-react';

export default function SchoolHeader() {
  const { profile, school } = useAuth();

  // Only show for admins and teachers who have a school
  if (!profile || (!profile.school_name && !school)) return null;

  const schoolName = school?.name || profile.school_name;
  const schoolLogo = school?.logo_url;

  return (
    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-blue-200 p-4">
      <div className="max-w-7xl mx-auto flex items-center gap-4">
        {/* School Logo or Icon */}
        <div className="flex-shrink-0">
          {schoolLogo ? (
            <img
              src={schoolLogo}
              alt={schoolName}
              className="w-14 h-14 object-contain rounded-lg shadow-sm border border-gray-200 bg-white"
              onError={(e) => {
                // Fallback to icon if image fails to load
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <div className="w-14 h-14 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-lg flex items-center justify-center shadow-md">
              <School className="text-white" size={24} />
            </div>
          )}
        </div>

        {/* School Information */}
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">{schoolName}</h1>
          {school?.address && (
            <p className="text-sm text-gray-600 mt-1">{school.address}</p>
          )}
          {school?.phone || school?.email ? (
            <div className="flex gap-4 text-xs text-gray-500 mt-1">
              {school?.phone && <span>📞 {school.phone}</span>}
              {school?.email && <span>📧 {school.email}</span>}
            </div>
          ) : null}
        </div>

        {/* Branding Badge */}
        <div className="flex-shrink-0 text-right hidden sm:block">
          <div className="text-xs font-medium text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full">
            ✨ Powered by Vindi-Edu
          </div>
        </div>
      </div>
    </div>
  );
}
