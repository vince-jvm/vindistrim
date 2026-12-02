import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { ROLES, type Role } from '../lib/data';
import { GraduationCap, X, Loader2, CheckCircle2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

export default function AuthModal({ onClose }: { onClose: () => void }) {
  const { signIn, signUp, profile } = useAuth();
  const { toast } = useToast();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<Role>('student');
  const [schoolName, setSchoolName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const navigate = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'signup' && role === 'admin' && !schoolName.trim()) {
      setError('Please enter your school name to create an admin account.');
      return;
    }

    setLoading(true);
    const res = mode === 'login'
      ? await signIn(email, password)
      : await signUp(email, password, { full_name: fullName, role, school_name: schoolName });
    setLoading(false);
    if (res.error) {
      setError(res.error);
    } else {
      const redirectRole = (res.role as Role | undefined) || profile?.role || 'student';
      setSuccess(true);
      // Show success toast
      toast({
        title: mode === 'login' ? '✓ Logged In Successfully' : '✓ Account Created',
        description: `Redirecting to your ${redirectRole} dashboard...`,
      });
      // Close modal after brief delay to show success state and keep user on VindiEducation
      setTimeout(() => {
        onClose();
        navigate(`/vindi-edu?role=${redirectRole}`, { replace: true });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 800);
    }
  };

  // Filter out Super Administrator role from signup
  const availableRoles = ROLES.filter(r => r.id !== 'super');

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl my-8">
        <div className="bg-gradient-to-r from-blue-600 to-emerald-500 p-6 rounded-t-2xl text-white relative">
          <button onClick={onClose} className="absolute top-4 right-4 text-white/80 hover:text-white"><X className="w-5 h-5" /></button>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center"><GraduationCap className="w-5 h-5" /></div>
            <span className="font-bold text-lg">Vindi-Edu</span>
          </div>
          <h2 className="text-xl font-bold mt-2">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
          <p className="text-white/80 text-sm">{mode === 'login' ? 'Sign in to your portal' : 'Join your school on Vindi-Edu'}</p>
        </div>

        <form onSubmit={submit} className="p-6 space-y-4">
          {mode === 'signup' && (
            <>
              <div>
                <label className="text-sm font-medium text-gray-700">Full Name</label>
                <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Jane Mwale" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">I am a...</label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  {availableRoles.map((r) => (
                    <button type="button" key={r.id} onClick={() => setRole(r.id)} className={`text-left px-3 py-2 rounded-lg border text-xs font-medium transition ${role === r.id ? `bg-gradient-to-r ${r.color} text-white border-transparent` : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                      {r.name}
                    </button>
                  ))}
                </div>
              </div>
              {(role === 'admin' || role === 'teacher') && (
                <div>
                  <label className="text-sm font-medium text-gray-700">School Name</label>
                  <input value={schoolName} onChange={(e) => setSchoolName(e.target.value)} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Sunrise Academy" />
                </div>
              )}
            </>
          )}
          <div>
            <label className="text-sm font-medium text-gray-700">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="you@school.com" />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Password</label>
            <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="At least 6 characters" />
          </div>

          {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-lg px-3 py-2">{error}</div>}

          {success && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg px-3 py-2 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {mode === 'login' ? 'Logged in! Redirecting...' : 'Account created! Redirecting...'}
          </div>}

          <button type="submit" disabled={loading || success} className="w-full bg-gradient-to-r from-blue-600 to-emerald-500 text-white py-3 rounded-lg font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition">
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {success && <CheckCircle2 className="w-4 h-4" />}
            {loading ? '...' : success ? 'Redirecting' : (mode === 'login' ? 'Sign In' : 'Create Account')}
          </button>

          <p className="text-center text-sm text-gray-500">
            {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
            <button type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }} className="text-blue-600 font-semibold">
              {mode === 'login' ? 'Sign up' : 'Sign in'}
            </button>
          </p>
        </form>
      </div>
    </div>
  );
}
