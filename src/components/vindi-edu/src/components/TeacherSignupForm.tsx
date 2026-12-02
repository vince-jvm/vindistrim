import React, { useState, useEffect } from 'react';
import { supabase } from '@vindi-edu/lib/supabase';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

interface School {
  id: string;
  name: string;
  city?: string;
  state?: string;
}

export default function TeacherSignupForm({ onComplete }: { onComplete?: () => void }) {
  const [schools, setSchools] = useState<School[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    school_id: '',
    subjects: '',
    bio: '',
  });

  useEffect(() => {
    loadSchools();
  }, []);

  const loadSchools = async () => {
    try {
      setLoading(true);
      const { data, error: err } = await supabase
        .from('schools')
        .select('id, name, city, state')
        .order('name');

      if (err) throw err;
      setSchools(data || []);
    } catch (err: any) {
      console.error('Error loading schools:', err);
      setError('Failed to load schools');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess(false);

    try {
      // Validation
      if (!formData.name.trim() || !formData.email.trim() || !formData.password.trim()) {
        setError('Please fill in all required fields');
        return;
      }

      if (formData.password !== formData.confirmPassword) {
        setError('Passwords do not match');
        return;
      }

      if (formData.password.length < 6) {
        setError('Password must be at least 6 characters');
        return;
      }

      if (!formData.school_id) {
        setError('Please select a school');
        return;
      }

      if (!formData.subjects.trim()) {
        setError('Please enter the subjects you teach');
        return;
      }

      setSubmitting(true);

      // 1. Sign up with Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: formData.email.trim(),
        password: formData.password,
      });

      if (authError) throw authError;
      if (!authData.user) throw new Error('Signup failed');

      // 2. Create join request for the teacher
      const subjectsArray = formData.subjects
        .split(',')
        .map(s => s.trim())
        .filter(s => s.length > 0);

      const { error: joinError } = await supabase
        .from('teacher_join_requests')
        .insert({
          school_id: formData.school_id,
          teacher_email: formData.email.trim().toLowerCase(),
          teacher_name: formData.name.trim(),
          subjects: subjectsArray,
          bio: formData.bio.trim(),
          status: 'pending',
        });

      if (joinError) {
        console.error('Join request error:', joinError);
        throw joinError;
      }

      setSuccess(true);
      setFormData({
        name: '',
        email: '',
        password: '',
        confirmPassword: '',
        school_id: '',
        subjects: '',
        bio: '',
      });

      // Call the callback after a delay
      setTimeout(() => {
        onComplete?.();
      }, 2000);
    } catch (err: any) {
      console.error('Signup error:', err);
      setError(err.message || 'Signup failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="max-w-md mx-auto p-6 bg-green-50 border border-green-200 rounded-xl">
        <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto mb-4" />
        <h2 className="text-lg font-bold text-green-900 text-center mb-2">Signup Successful!</h2>
        <p className="text-sm text-green-800 text-center mb-4">
          Your account has been created. Please wait for the school admin to approve your join request.
        </p>
        <p className="text-xs text-green-700 text-center">
          You will receive an email notification when your request is approved.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto p-6 bg-white rounded-xl border border-gray-200 shadow-lg">
      <h2 className="text-2xl font-bold text-gray-900 mb-2">Teacher Signup</h2>
      <p className="text-sm text-gray-600 mb-6">Request to join your school</p>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Full Name */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Full Name *</label>
          <input
            type="text"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="John Doe"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            disabled={submitting}
          />
        </div>

        {/* Email */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
          <input
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            placeholder="teacher@example.com"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            disabled={submitting}
          />
        </div>

        {/* School Selection */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">School *</label>
          <select
            value={formData.school_id}
            onChange={(e) => setFormData({ ...formData, school_id: e.target.value })}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            disabled={submitting || loading}
          >
            <option value="">Select your school...</option>
            {schools.map(school => (
              <option key={school.id} value={school.id}>
                {school.name} {school.city ? `(${school.city})` : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Subjects */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Subjects You Teach *</label>
          <input
            type="text"
            value={formData.subjects}
            onChange={(e) => setFormData({ ...formData, subjects: e.target.value })}
            placeholder="e.g., Mathematics, Science, English"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            disabled={submitting}
          />
          <p className="text-xs text-gray-500 mt-1">Comma-separated list</p>
        </div>

        {/* Bio */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Bio (Optional)</label>
          <textarea
            value={formData.bio}
            onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
            placeholder="Tell the school about yourself..."
            rows={3}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none resize-none"
            disabled={submitting}
          />
        </div>

        {/* Password */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Password *</label>
          <input
            type="password"
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            placeholder="Enter your password"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            disabled={submitting}
          />
        </div>

        {/* Confirm Password */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Confirm Password *</label>
          <input
            type="password"
            value={formData.confirmPassword}
            onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
            placeholder="Confirm your password"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            disabled={submitting}
          />
        </div>

        <button
          type="submit"
          disabled={submitting || loading}
          className="w-full py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Creating Account...
            </>
          ) : (
            'Request to Join'
          )}
        </button>
      </form>

      <p className="text-xs text-gray-600 text-center mt-4">
        Once the school admin approves your request, you will have access to all classes and channels.
      </p>
    </div>
  );
}
