import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Mail, X, Loader2, CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface InvitePanelProps {
  schoolId?: string;
  role: 'teacher' | 'parent';
  title: string;
}

export default function InvitePanel({ schoolId = '', role, title }: InvitePanelProps) {
  const { profile } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [invitedUsers, setInvitedUsers] = useState<any[]>([]);

  const generateInvitationCode = () => {
    return `${role.toUpperCase()}-${Date.now()}-${Math.random().toString(36).substring(7)}`;
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      let finalSchoolId = schoolId;

      // If no schoolId passed, try to use profile.school_id
      if (!finalSchoolId && profile?.school_id) {
        finalSchoolId = profile.school_id;
      }

      // If still not found, reload profile and try again
      if (!finalSchoolId && profile?.id) {
        const { data: freshProfile, error: profileError } = await supabase
          .from('profiles')
          .select('school_id, school_name')
          .eq('id', profile.id)
          .single();

        if (!profileError && freshProfile?.school_id) {
          finalSchoolId = freshProfile.school_id;
        } else if (!profileError && freshProfile?.school_name) {
          // Fallback: lookup by school name
          const { data: schoolData, error: schoolError } = await supabase
            .from('schools')
            .select('id')
            .eq('name', freshProfile.school_name)
            .single();

          if (!schoolError && schoolData) {
            finalSchoolId = schoolData.id;
          }
        }
      }

      // Final fallback: try lookup by school_name from original profile
      if (!finalSchoolId && profile?.school_name) {
        const { data: schoolData, error: schoolError } = await supabase
          .from('schools')
          .select('id')
          .eq('name', profile.school_name)
          .single();

        if (!schoolError && schoolData) {
          finalSchoolId = schoolData.id;
        }
      }

      if (!finalSchoolId) {
        throw new Error('School information not found. Please ensure your school is set up and try again.');
      }

      const invitationCode = generateInvitationCode();
      
      const { error: dbError } = await supabase
        .from('invitations')
        .insert({
          school_id: finalSchoolId,
          invited_by: profile.id,
          email: email.toLowerCase(),
          role: role,
          invitation_code: invitationCode,
          expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days
          status: 'pending'
        });

      if (dbError) throw dbError;

      setSuccess(`Invitation sent to ${email}. They can now sign up as a ${role}.`);
      setInvitedUsers([...invitedUsers, { email, invitationCode, role }]);
      setEmail('');
      setFullName('');
      
      setTimeout(() => {
        setSuccess('');
        setIsOpen(false);
      }, 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to send invitation');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="bg-blue-600 text-white px-4 py-2.5 rounded-xl font-medium text-sm flex items-center gap-2 hover:bg-blue-700 transition"
      >
        <Mail className="w-4 h-4" /> {title}
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl">
        <div className="bg-gradient-to-r from-blue-600 to-cyan-600 p-6 rounded-t-2xl text-white flex items-center justify-between">
          <h2 className="text-xl font-bold">{title}</h2>
          <button
            onClick={() => setIsOpen(false)}
            className="text-white/80 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleInvite} className="p-6 space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teacher@email.com"
              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-gray-700">Full Name (Optional)</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="John Doe"
              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {success && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg px-3 py-2 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-blue-600 to-cyan-600 text-white py-3 rounded-lg font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Send Invitation
          </button>

          {invitedUsers.length > 0 && (
            <div className="mt-6 pt-6 border-t border-gray-200">
              <h3 className="font-semibold text-gray-900 mb-3 text-sm">Recent Invitations</h3>
              <div className="space-y-2">
                {invitedUsers.slice(-3).map((user, idx) => (
                  <div key={idx} className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg text-sm">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-gray-700 truncate">{user.email}</p>
                      <p className="text-xs text-gray-500">{user.role}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
