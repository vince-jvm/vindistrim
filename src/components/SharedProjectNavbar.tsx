import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  Menu, X, LogOut, User, Settings, Crown, Home, BookOpen, Building2
} from 'lucide-react';

interface SharedProjectNavbarProps {
  projectName: 'VindiEducation' | 'VindiProperty';
  projectBgColor?: string;
}

const SharedProjectNavbar: React.FC<SharedProjectNavbarProps> = ({
  projectName,
  projectBgColor = 'bg-blue-900'
}) => {
  const navigate = useNavigate();
  const { isAuthenticated, profile, signOut, isLoading } = useAuth();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const bgColorClass = projectBgColor;
  const hoverColorClass = projectBgColor === 'bg-blue-900' ? 'hover:bg-blue-800' : 'hover:bg-purple-800';

  return (
    <>
      {/* Navbar */}
      <nav className={`fixed top-0 left-0 right-0 z-40 ${bgColorClass}/95 backdrop-blur-xl border-b border-opacity-20 border-white`}>
        <div className="max-w-[1920px] mx-auto px-4 lg:px-6">
          <div className="flex items-center justify-between h-16">
            {/* Left: Logo/Menu */}
            <div className="flex items-center gap-4">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="lg:hidden p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                {sidebarOpen ? (
                  <X className="w-5 h-5 text-white" />
                ) : (
                  <Menu className="w-5 h-5 text-white" />
                )}
              </button>
              <div className="flex items-center gap-2">
                <div className={`${bgColorClass === 'bg-blue-900' ? 'bg-blue-800' : 'bg-purple-800'} p-2 rounded-lg`}>
                  {projectName === 'VindiEducation' ? (
                    <BookOpen className="w-5 h-5 text-white" />
                  ) : (
                    <Building2 className="w-5 h-5 text-white" />
                  )}
                </div>
                <div>
                  <h1 className="text-lg font-bold text-white">{projectName}</h1>
                  <p className="text-xs text-opacity-75 text-white">VindiStream</p>
                </div>
              </div>
            </div>

            {/* Center: Navigation buttons */}
            <div className="hidden lg:flex items-center gap-1">
              <button
                onClick={() => navigate('/')}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-gray-200 hover:text-white hover:bg-white/10 transition-all"
                title="Back to VindiStream Home"
              >
                <Home className="w-4 h-4" />
                Home
              </button>
              <button
                onClick={() => navigate('/vindi-edu')}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-gray-200 hover:text-white hover:bg-white/10 transition-all"
                title="Go to VindiEducation"
              >
                <BookOpen className="w-4 h-4" />
                VindiEducation
              </button>
            </div>

            {/* Right: User menu */}
            <div className="flex items-center gap-2">
              {isLoading ? (
                <div className="animate-pulse h-8 w-8 rounded-full bg-white/20"></div>
              ) : isAuthenticated ? (
                <div className="relative" ref={menuRef}>
                  <button
                    onClick={() => setShowUserMenu(!showUserMenu)}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-white/10 transition-colors"
                  >
                    {profile?.avatar_url ? (
                      <img
                        src={profile.avatar_url}
                        alt={profile?.name || 'User'}
                        className="w-6 h-6 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                        <User className="w-3 h-3 text-white" />
                      </div>
                    )}
                    <span className="text-xs font-medium text-white hidden sm:inline max-w-[100px] truncate">
                      {profile?.name?.split(' ')[0] || 'User'}
                    </span>
                  </button>

                  {/* User dropdown menu */}
                  {showUserMenu && (
                    <div className={`absolute right-0 mt-2 w-48 rounded-lg shadow-lg ${bgColorClass} border border-white/20 overflow-hidden`}>
                      <div className="px-4 py-3 border-b border-white/10">
                        <p className="text-xs text-white/75">Signed in as</p>
                        <p className="text-sm font-semibold text-white truncate">{profile?.name}</p>
                      </div>
                      <button
                        onClick={() => {
                          navigate('/');
                          setShowUserMenu(false);
                        }}
                        className={`w-full text-left px-4 py-2 text-sm text-gray-200 ${hoverColorClass} transition-colors flex items-center gap-2`}
                      >
                        <Home className="w-4 h-4" />
                        Back to VindiStream
                      </button>
                      <button
                        onClick={handleSignOut}
                        className={`w-full text-left px-4 py-2 text-sm text-gray-200 ${hoverColorClass} transition-colors flex items-center gap-2 border-t border-white/10`}
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => navigate('/')}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-semibold hover:shadow-lg transition-all"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <div className={`absolute left-0 top-0 bottom-0 w-64 ${bgColorClass} shadow-xl flex flex-col`}>
            <div className="p-4 border-b border-white/10">
              <h2 className="text-lg font-bold text-white">Navigation</h2>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              <button
                onClick={() => {
                  navigate('/');
                  setSidebarOpen(false);
                }}
                className="w-full text-left px-4 py-2 rounded-lg text-white hover:bg-white/10 flex items-center gap-2 transition-colors"
              >
                <Home className="w-4 h-4" />
                VindiStream Home
              </button>
              <button
                onClick={() => {
                  navigate('/vindi-edu');
                  setSidebarOpen(false);
                }}
                className="w-full text-left px-4 py-2 rounded-lg text-white hover:bg-white/10 flex items-center gap-2 transition-colors"
              >
                <BookOpen className="w-4 h-4" />
                VindiEducation
              </button>
              <button
                onClick={() => {
                  navigate('/vindi-property');
                  setSidebarOpen(false);
                }}
                className="w-full text-left px-4 py-2 rounded-lg text-white hover:bg-white/10 flex items-center gap-2 transition-colors"
              >
                <Building2 className="w-4 h-4" />
                VindiProperty
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default SharedProjectNavbar;
