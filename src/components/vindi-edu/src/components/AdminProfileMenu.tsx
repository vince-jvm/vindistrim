import React, { useState, useRef, useEffect } from 'react';
import { Settings, Tv, LogOut, User, ChevronDown } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import SchoolSettingsPanel from './SchoolSettingsPanel';
import ProfileModal from './ProfileModal';
import SchoolTVChannelPanel from './SchoolTVChannelPanel';

interface AdminProfileMenuProps {
  onLogout?: () => void;
}

export default function AdminProfileMenu({ onLogout }: AdminProfileMenuProps) {
  const { profile } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showChannels, setShowChannels] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (profile?.role !== 'admin') return null;

  // Show full panel modals if opened
  if (showSettings) {
    return (
      <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 overflow-y-auto">
        <div className="bg-white rounded-2xl max-w-4xl w-full my-8">
          <div className="flex items-center justify-between p-6 border-b border-gray-200">
            <h2 className="text-2xl font-bold text-gray-900">School Settings</h2>
            <button
              onClick={() => setShowSettings(false)}
              className="text-gray-400 hover:text-gray-600 text-2xl"
            >
              ✕
            </button>
          </div>
          <div className="p-6 overflow-y-auto max-h-[70vh]">
            <SchoolSettingsPanel />
          </div>
        </div>
      </div>
    );
  }

  if (showChannels) {
    return (
      <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 overflow-y-auto">
        <div className="bg-white rounded-2xl max-w-4xl w-full my-8">
          <div className="flex items-center justify-between p-6 border-b border-gray-200">
            <h2 className="text-2xl font-bold text-gray-900">School TV Channels</h2>
            <button
              onClick={() => setShowChannels(false)}
              className="text-gray-400 hover:text-gray-600 text-2xl"
            >
              ✕
            </button>
          </div>
          <div className="p-6 overflow-y-auto max-h-[70vh]">
            <SchoolTVChannelPanel />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-gray-200 hover:border-gray-300 transition bg-white"
      >
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white font-bold text-sm">
          {profile?.full_name?.charAt(0).toUpperCase() || 'A'}
        </div>
        <span className="text-sm font-medium text-gray-700 hidden sm:inline max-w-[120px] truncate">
          {profile?.full_name}
        </span>
        <ChevronDown className={`w-4 h-4 text-gray-500 transition ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-gray-200 z-50 overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-purple-50 to-pink-50 px-4 py-3 border-b border-gray-100">
            <p className="text-xs text-gray-500 uppercase font-semibold">Logged in as</p>
            <p className="text-sm font-bold text-gray-900 truncate">{profile?.full_name}</p>
            <p className="text-xs text-gray-600 mt-1">{profile?.email}</p>
          </div>

          {/* Menu Items */}
          <div className="p-2">
            {/* School Management */}
            <div className="mb-2">
              <label className="text-xs font-semibold text-gray-500 px-3 py-2 uppercase">School Management</label>
              <div className="space-y-1">
                <button
                  onClick={() => {
                    setShowSettings(true);
                    setIsOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-gray-50 transition flex items-center gap-2 text-sm text-gray-700"
                >
                  <Settings className="w-4 h-4" />
                  School Settings
                  <span className="text-xs text-gray-500 ml-auto">⚙️</span>
                </button>
                <button
                  onClick={() => {
                    setShowChannels(true);
                    setIsOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-gray-50 transition flex items-center gap-2 text-sm text-gray-700"
                >
                  <Tv className="w-4 h-4" />
                  TV Channels
                  <span className="text-xs text-gray-500 ml-auto">📺</span>
                </button>
              </div>
            </div>

            {/* Divider */}
            <div className="my-2 border-t border-gray-200"></div>

            {/* Profile Info */}
            <div className="mb-2">
              <label className="text-xs font-semibold text-gray-500 px-3 py-2 uppercase">Account</label>
              <button
                onClick={() => setShowProfileModal(true)}
                className="w-full text-left px-3 py-2 rounded-lg hover:bg-gray-50 transition flex items-center gap-2 text-sm text-gray-700"
              >
                <User className="w-4 h-4" />
                View Profile
              </button>
            </div>

            {/* Divider */}
            <div className="my-2 border-t border-gray-200"></div>

            {/* Logout */}
            <button
              onClick={() => {
                setIsOpen(false);
                if (onLogout) onLogout();
              }}
              className="w-full text-left px-3 py-2 rounded-lg hover:bg-red-50 transition flex items-center gap-2 text-sm text-red-600 font-medium"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </div>
      )}
      <ProfileModal open={showProfileModal} onOpenChange={setShowProfileModal} />
    </div>
  );
}
