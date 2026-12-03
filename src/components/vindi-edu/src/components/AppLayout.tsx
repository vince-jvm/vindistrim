import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ROLES, type Role } from '../lib/data';
import Landing from './Landing';
import AuthModal from './AuthModal';
import { useAuth } from '../contexts/AuthContext';
import SuperAdmin from './dashboards/SuperAdmin';
import SchoolAdmin from './dashboards/SchoolAdmin';
import Teacher from './dashboards/Teacher';
import Student from './dashboards/Student';
import Parent from './dashboards/Parent';
import SocialFeedPanel from './SocialFeedPanel';
import { GraduationCap, Bell, Search, Menu, X, LogOut, Loader2, ArrowLeft, Settings } from 'lucide-react';
import { supabase } from '../lib/supabase';
import ProfileModal from './ProfileModal';
import AdminProfileMenu from './AdminProfileMenu';
import SchoolHeader from './SchoolHeader';

interface SchoolOption {
  id: string;
  name: string;
}

export default function AppLayout({ embedded = false }: { embedded?: boolean }) {
  const { user, profile, loading, refreshing, profileError, signOut, school, refreshProfile, upgradeEducationRole, requestTeacherRole } = useAuth();
  const [sidebar, setSidebar] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(true);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showRoleUpgrade, setShowRoleUpgrade] = useState(false);
  const [upgradeRole, setUpgradeRole] = useState<'teacher' | 'admin' | 'parent'>('teacher');
  const [upgradeSchoolName, setUpgradeSchoolName] = useState('');
  const [upgradeError, setUpgradeError] = useState('');
  const [upgradingRole, setUpgradingRole] = useState(false);
  const [teacherSchools, setTeacherSchools] = useState<SchoolOption[]>([]);
  const [teacherSchoolId, setTeacherSchoolId] = useState('');
  const [teacherSubjects, setTeacherSubjects] = useState('');
  const [teacherSchoolsLoading, setTeacherSchoolsLoading] = useState(false);
  const [teacherRequestSent, setTeacherRequestSent] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Auto-close welcome message after 3 seconds
  // MUST be before any conditional returns per Rules of Hooks
  React.useEffect(() => {
    if (showWelcome && profile) {
      const timer = setTimeout(() => setShowWelcome(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [showWelcome, profile]);

  useEffect(() => {
    if (!embedded || !showRoleUpgrade || upgradeRole !== 'teacher') return;

    let active = true;
    setTeacherSchoolsLoading(true);
    supabase.from('schools').select('id, name').order('name').then(
      ({ data, error }) => {
        if (!active) return;
        if (error) {
          setUpgradeError(error.message);
        } else {
          setTeacherSchools((data || []) as SchoolOption[]);
        }
        setTeacherSchoolsLoading(false);
      },
      (err: unknown) => {
        if (!active) return;
        setUpgradeError(err instanceof Error ? err.message : 'Unable to load schools.');
        setTeacherSchoolsLoading(false);
      },
    );

    return () => { active = false; };
  }, [embedded, showRoleUpgrade, upgradeRole]);

  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${embedded ? 'bg-gray-950' : 'bg-gray-50'}`}>
        <Loader2 className={`w-8 h-8 animate-spin ${embedded ? 'text-purple-400' : 'text-blue-600'}`} />
      </div>
    );
  }

  if (embedded && user && !profile && profileError) {
    return (
      <div className="min-h-screen bg-gray-950 px-4 pt-24 text-white">
        <div className="mx-auto max-w-xl rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
          <h1 className="text-lg font-semibold">Could not set up your Vindi-Edu profile</h1>
          <p className="mt-2 text-sm text-gray-300">{profileError}</p>
          <button
            type="button"
            onClick={() => void refreshProfile()}
            disabled={refreshing}
            className="mt-4 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-60"
          >
            {refreshing ? 'Retrying...' : 'Retry'}
          </button>
        </div>
      </div>
    );
  }

  // Not authenticated -> show landing; any "enter" opens auth modal
  if (!user || !profile) {
    return (
      <div className={embedded ? 'min-h-screen bg-gray-950 pt-16' : undefined}>
        <Landing onEnter={() => setAuthOpen(true)} onSignIn={() => setAuthOpen(true)} embedded={embedded} />
        {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
      </div>
    );
  }

  const normalizedProfileRole: Role = (profile.role as string) === 'super_admin' ? 'super' : profile.role;
  const isSuper = normalizedProfileRole === 'super';
  const activeRole: Role = normalizedProfileRole;
  const current = ROLES.find((r) => r.id === activeRole) || ROLES[0];
  const profileInitial = (profile.full_name || profile.email || 'U').charAt(0).toUpperCase();

  const dash = {
    super: <SuperAdmin />,
    admin: <SchoolAdmin />,
    teacher: <Teacher />,
    student: (
      <Student
        onUpgradeRole={() => {
          setUpgradeError('');
          setShowRoleUpgrade(true);
        }}
      />
    ),
    parent: <Parent />,
  }[activeRole];

  const handleRoleUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpgradeError('');
    setUpgradingRole(true);
    if (upgradeRole === 'teacher') {
      if (!teacherSchoolId) {
        setUpgradeError('Choose a school to request teacher access.');
        setUpgradingRole(false);
        return;
      }
      const request = await requestTeacherRole(teacherSchoolId, teacherSubjects);
      setUpgradingRole(false);
      if (request.error) {
        setUpgradeError(request.error);
        return;
      }
      setTeacherRequestSent(true);
      setShowRoleUpgrade(false);
      return;
    }

    const result = await upgradeEducationRole(upgradeRole, upgradeRole === 'admin' ? upgradeSchoolName : undefined);
    setUpgradingRole(false);
    if (result.error) {
      setUpgradeError(result.error);
      return;
    }
    setShowRoleUpgrade(false);
    setUpgradeSchoolName('');
  };

  const isSocialWallRoute = location.pathname === '/vindi-edu/social-wall' || location.pathname.startsWith('/vindi-edu/social-wall/');

  if (embedded) {
    return (
      <div className="min-h-screen bg-gray-950 text-white">
        <main className="min-h-screen px-3 pb-8 pt-20 sm:px-4 lg:px-8">
          {isSocialWallRoute ? (
            <>
              <header className="vindi-edu-social-page-header">
                <button type="button" onClick={() => navigate('/vindi-edu')} className="vindi-edu-student-back-button">
                  <ArrowLeft aria-hidden="true" />
                  <span>Back to Dashboard</span>
                </button>
                <div>
                  <h1>School Social Wall</h1>
                  <p>Connect with your school community.</p>
                </div>
              </header>
              <SocialFeedPanel />
            </>
          ) : dash}
          {profile.role === 'student' && teacherRequestSent && (
            <section role="status" className="mx-auto mt-6 flex max-w-7xl flex-col gap-3 rounded-2xl border border-purple-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold text-gray-900">Teacher request sent</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Your school administrator must approve your teacher request. You remain in the student portal until then.
                </p>
              </div>
            </section>
          )}
        </main>
        <ProfileModal open={showProfileModal} onOpenChange={setShowProfileModal} />
        {showRoleUpgrade && profile.role === 'student' && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="education-role-title">
            <form onSubmit={handleRoleUpgrade} className="my-auto w-full max-w-lg rounded-2xl border border-gray-700 bg-gray-900 p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 id="education-role-title" className="text-xl font-bold text-white">Choose your Vindi-Edu role</h2>
                  <p className="mt-1 text-sm text-gray-400">Your VindiStream login will work for every portal.</p>
                </div>
                <button type="button" onClick={() => setShowRoleUpgrade(false)} className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Close role setup">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 grid gap-2 sm:grid-cols-3">
                {([
                  ['teacher', 'Teacher', 'Teach and manage classes'],
                  ['admin', 'School administrator', 'Create and manage your school'],
                  ['parent', 'Parent', 'Follow your child’s learning'],
                ] as const).map(([role, title, description]) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => { setUpgradeRole(role); setUpgradeError(''); }}
                    className={`rounded-xl border p-3 text-left transition ${
                      upgradeRole === role
                        ? 'border-purple-400 bg-purple-500/15 text-white'
                        : 'border-gray-700 bg-gray-800 text-gray-300 hover:border-gray-500'
                    }`}
                  >
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="mt-1 block text-xs text-gray-400">{description}</span>
                  </button>
                ))}
              </div>

              {upgradeRole === 'admin' && (
                <label className="mt-4 block text-sm font-medium text-gray-300">
                  School name
                  <input
                    required
                    value={upgradeSchoolName}
                    onChange={(e) => setUpgradeSchoolName(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2.5 text-sm text-white outline-none focus:border-purple-400"
                    placeholder="Your school's name"
                  />
                </label>
              )}

              {upgradeRole === 'teacher' && (
                <div className="mt-4 space-y-3">
                  <label className="block text-sm font-medium text-gray-300">
                    School
                    <select
                      required
                      value={teacherSchoolId}
                      onChange={(e) => setTeacherSchoolId(e.target.value)}
                      disabled={teacherSchoolsLoading}
                      className="mt-1.5 w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2.5 text-sm text-white outline-none focus:border-purple-400"
                    >
                      <option value="">{teacherSchoolsLoading ? 'Loading schools...' : 'Select a school'}</option>
                      {teacherSchools.map((schoolOption) => (
                        <option key={schoolOption.id} value={schoolOption.id}>{schoolOption.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm font-medium text-gray-300">
                    Subjects you teach (optional)
                    <input
                      value={teacherSubjects}
                      onChange={(e) => setTeacherSubjects(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2.5 text-sm text-white outline-none focus:border-purple-400"
                      placeholder="Mathematics, Science"
                    />
                  </label>
                  <p className="text-xs text-gray-400">Your role changes to teacher after the school approves your request.</p>
                </div>
              )}

              {upgradeError && <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">{upgradeError}</p>}

              <button
                type="submit"
                disabled={upgradingRole || refreshing || teacherSchoolsLoading}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-3 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-60"
              >
                {upgradingRole && <Loader2 className="h-4 w-4 animate-spin" />}
                {upgradingRole ? 'Setting up your portal...' : upgradeRole === 'teacher' ? 'Request teacher access' : 'Continue'}
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  const openSocialWall = () => {
    setSidebar(false);
    if (!isSocialWallRoute) {
      navigate('/vindi-edu/social-wall');
    }
  };

  const closeSocialWall = () => {
    if (isSocialWallRoute) {
      navigate('/vindi-edu');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex overflow-x-hidden">
      {/* Sidebar */}
      <aside className={`fixed lg:static inset-y-0 left-0 z-40 w-72 max-w-[85vw] bg-white border-r border-gray-200 flex flex-col transition-transform shadow-xl lg:shadow-none ${sidebar ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="p-5 flex items-center gap-2 border-b border-gray-100">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center"><GraduationCap className="w-5 h-5 text-white" /></div>
          <span className="font-bold text-gray-900">Vindi-Edu</span>
          <button onClick={() => setSidebar(false)} className="ml-auto lg:hidden text-gray-400"><X className="w-5 h-5" /></button>
        </div>

        {/* Back to VindiStream */}
        <div className="px-3 py-2 border-b border-gray-100">
          <a href="/" className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-blue-600 hover:bg-blue-50 text-sm font-medium transition">
            <ArrowLeft className="w-4 h-4" /> Back to VindiStream
          </a>
        </div>

        <div className="px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            {profile.avatar_url ? (
              <img src={profile.avatar_url} alt={profile.full_name || 'User'} className="h-10 w-10 rounded-full object-cover border border-gray-200 bg-white" />
            ) : (
              <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${current.color} flex items-center justify-center text-white font-bold`}>
                {profileInitial}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-semibold text-gray-900 text-sm truncate">{profile.full_name || 'User'}</p>
              <p className="text-xs text-gray-400 truncate">{profile.email}</p>
            </div>
          </div>
        </div>

        <nav className="p-3 flex-1 overflow-y-auto">
          {isSuper ? (
            <div className="px-3 py-2 rounded-xl bg-gray-50 text-sm text-gray-500">
              Super Administrator access is enabled. You are viewing the real SuperAdmin dashboard.
            </div>
          ) : (
            <div className="px-3 py-2 rounded-xl bg-gray-50 text-sm text-gray-500">
              Signed in as <span className="font-semibold text-gray-700">{current.name}</span>
            </div>
          )}

          {/* Quick links */}
          <div className="mt-3 px-2">
            <button onClick={openSocialWall} className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-100">
              <span className="w-3.5 h-3.5 rounded-full bg-amber-400" />
              School Social Wall
            </button>
          </div>
        </nav>

        <div className="p-3 border-t border-gray-100">
          <button onClick={signOut} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-rose-600 hover:bg-rose-50 text-sm font-medium">
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {sidebar && <div onClick={() => setSidebar(false)} className="fixed inset-0 bg-black/40 z-30 lg:hidden" />}

      {/* Main */}
      <div className="flex-1 min-w-0">
        {isSocialWallRoute ? (
          <>
            <header className="sticky top-0 z-20 bg-white border-b border-gray-200 px-3 sm:px-4 lg:px-8 py-3 sm:py-4 flex items-center gap-3">
              <button onClick={closeSocialWall} className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" aria-label="Back to dashboard">
                <ArrowLeft className="w-4 h-4" />
                Dashboard
              </button>

              <div className="min-w-0 flex-1">
                <h1 className="font-bold text-gray-900 text-lg leading-tight">School Social Wall</h1>
                <p className="text-xs text-gray-400 truncate">School updates, events and community posts</p>
              </div>

              <div className="ml-auto flex items-center gap-3">
                <button onClick={() => { window.location.href = '/'; }} className="p-2 rounded-xl hover:bg-gray-100 text-gray-600" aria-label="Back to VindiStream" title="Back to VindiStream">
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <button onClick={() => setShowProfileModal(true)} className="flex items-center gap-2 rounded-full border border-gray-200 bg-white px-2 py-1.5 hover:bg-gray-50">
                  {profile.avatar_url ? (
                    <img src={profile.avatar_url} alt={profile.full_name || 'User'} className="h-9 w-9 rounded-full object-cover border border-gray-200 bg-white" />
                  ) : (
                    <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${current.color} flex items-center justify-center text-white text-sm font-bold`}>
                      {profileInitial}
                    </div>
                  )}
                  <span className="hidden text-sm font-medium text-gray-700 sm:inline">Settings</span>
                  <Settings className="hidden h-4 w-4 text-gray-500 sm:block" />
                </button>
              </div>
            </header>
            <main className="p-3 sm:p-4 lg:p-8"><SocialFeedPanel /></main>
          </>
        ) : (
          <>
            <header className="sticky top-0 z-20 bg-white border-b border-gray-200 px-3 sm:px-4 lg:px-8 py-3 sm:py-4 flex items-center gap-3">
              <button onClick={() => setSidebar(true)} className="lg:hidden text-gray-600 flex-shrink-0"><Menu className="w-6 h-6" /></button>

              {school ? (
                <div className="flex min-w-0 items-center gap-3 rounded-xl border border-gray-200 bg-gradient-to-r from-blue-50 to-indigo-50 px-3 py-2 shadow-sm">
                  {school.logo_url ? (
                    <img src={school.logo_url} alt={school.name} className="h-10 w-10 rounded-lg object-cover border border-white bg-white" />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold">
                      {school.name?.charAt(0)?.toUpperCase() || 'S'}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-gray-900">{school.name}</p>
                    <p className="truncate text-[11px] text-gray-500">{current.name} dashboard</p>
                  </div>
                  <div className="ml-1 flex items-center">
                    <AdminProfileMenu />
                  </div>
                </div>
              ) : (
                <div className="min-w-0">
                  <h1 className="font-bold text-gray-900 text-lg leading-tight">{current.name}</h1>
                  <p className="text-xs text-gray-400 truncate">{profile.school_name || current.desc}</p>
                </div>
              )}

              <div className="ml-auto flex items-center gap-3">
                <button onClick={() => { window.location.href = '/'; }} className="p-2 rounded-xl hover:bg-gray-100 text-gray-600" aria-label="Back to VindiStream" title="Back to VindiStream">
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="hidden md:flex items-center bg-gray-100 rounded-xl px-3 py-2 w-56">
                  <Search className="w-4 h-4 text-gray-400" />
                  <input placeholder="Search..." className="bg-transparent outline-none text-sm ml-2 w-full" />
                </div>
                <button className="relative p-2 rounded-xl hover:bg-gray-100">
                  <Bell className="w-5 h-5 text-gray-600" />
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full" />
                </button>
                <button onClick={() => setShowProfileModal(true)} className="flex items-center gap-2 rounded-full border border-gray-200 bg-white px-2 py-1.5 hover:bg-gray-50">
                  {profile.avatar_url ? (
                    <img src={profile.avatar_url} alt={profile.full_name || 'User'} className="h-9 w-9 rounded-full object-cover border border-gray-200 bg-white" />
                  ) : (
                    <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${current.color} flex items-center justify-center text-white text-sm font-bold`}>
                      {profileInitial}
                    </div>
                  )}
                  <span className="hidden text-sm font-medium text-gray-700 sm:inline">Settings</span>
                  <Settings className="hidden h-4 w-4 text-gray-500 sm:block" />
                </button>
              </div>
            </header>
            {showWelcome && (
              <div className="bg-gradient-to-r from-blue-50 to-emerald-50 border-b border-blue-200 px-3 sm:px-4 lg:px-8 py-3 sm:py-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between animate-in fade-in slide-in-from-top">
                <div>
                  <p className="font-semibold text-gray-900">👋 Welcome, {profile.full_name || 'User'}!</p>
                  <p className="text-sm text-gray-600">You're now in your {current.name} dashboard</p>
                </div>
                <button onClick={() => setShowWelcome(false)} className="text-gray-400 hover:text-gray-600 self-end sm:self-auto">
                  <X className="w-5 h-5" />
                </button>
              </div>
            )}
            <main className="p-3 sm:p-4 lg:p-8">{dash}</main>
          </>
        )}
      </div>
      <ProfileModal open={showProfileModal} onOpenChange={setShowProfileModal} />
    </div>
  );
}
