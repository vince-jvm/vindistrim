import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SharedProjectNavbar from './SharedProjectNavbar';
import AgentDashboard from './vindiproperty/AgentDashboard';
import InvestorDashboard from './vindiproperty/InvestorDashboard';
import { Briefcase, TrendingUp } from 'lucide-react';

const VindiPropertyWrapper: React.FC = () => {
  const navigate = useNavigate();
  const [userRole, setUserRole] = useState<'agent' | 'investor' | null>(null);

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-purple-800 to-indigo-900">
      <SharedProjectNavbar projectName="VindiProperty" projectBgColor="bg-purple-900" />

      {/* Main content with padding for navbar */}
      <div className="pt-20 pb-12">
        {/* Role Selection Section */}
        {!userRole ? (
          <div className="min-h-screen flex items-center justify-center">
            <div className="max-w-4xl mx-auto px-4">
              <div className="text-center mb-16">
                <h2 className="text-5xl font-bold text-white mb-4">VindiProperty</h2>
                <p className="text-xl text-purple-100 mb-8">Your Gateway to Real Estate Success</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-2xl mx-auto">
                {/* Agent Profile Button */}
                <button
                  onClick={() => setUserRole('agent')}
                  className="group bg-gradient-to-br from-blue-600 to-blue-800 hover:from-blue-500 hover:to-blue-700 backdrop-blur border border-blue-500/50 rounded-lg p-8 transition-all hover:shadow-2xl hover:shadow-blue-500/40"
                >
                  <div className="flex justify-center mb-4">
                    <Briefcase className="w-12 h-12 text-blue-200 group-hover:scale-110 transition" />
                  </div>
                  <h4 className="text-2xl font-bold text-white mb-3">I'm an Agent</h4>
                  <p className="text-blue-100 mb-4">Create your profile, list properties, and connect with buyers and investors</p>
                  <div className="text-sm text-blue-200">✓ List Properties ✓ Manage Listings ✓ Connect with Buyers</div>
                </button>

                {/* Investor Profile Button */}
                <button
                  onClick={() => setUserRole('investor')}
                  className="group bg-gradient-to-br from-green-600 to-green-800 hover:from-green-500 hover:to-green-700 backdrop-blur border border-green-500/50 rounded-lg p-8 transition-all hover:shadow-2xl hover:shadow-green-500/40"
                >
                  <div className="flex justify-center mb-4">
                    <TrendingUp className="w-12 h-12 text-green-200 group-hover:scale-110 transition" />
                  </div>
                  <h4 className="text-2xl font-bold text-white mb-3">I'm an Investor</h4>
                  <p className="text-green-100 mb-4">Browse investment opportunities, analyze deals, and build your portfolio</p>
                  <div className="text-sm text-green-200">✓ Browse Properties ✓ Analyze Deals ✓ Track Investments</div>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div>
            {/* Change Role Button */}
            <div className="max-w-7xl mx-auto px-4 lg:px-6 mb-4">
              <button
                onClick={() => setUserRole(null)}
                className="text-purple-300 hover:text-purple-200 text-sm underline"
              >
                ← Back to role selection
              </button>
            </div>

            {/* Render actual dashboard components */}
            {userRole === 'agent' && <AgentDashboard />}
            {userRole === 'investor' && <InvestorDashboard />}
          </div>
        )}
      </div>
    </div>
  );
};

export default VindiPropertyWrapper;
