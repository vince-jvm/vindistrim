import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Camera, Loader2, ShieldAlert, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { VINDI_EDU_STORAGE_BUCKETS } from '../lib/storageBuckets';

export default function ProfileModal({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', occupation: '', bio: '' });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [updatingEmail, setUpdatingEmail] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState('');
  const [passwords, setPasswords] = useState({ newPassword: '', confirmPassword: '' });
  const [deleteConfirm, setDeleteConfirm] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm({
      fullName: profile?.full_name || '',
      email: profile?.email || '',
      phone: profile?.phone || '',
      occupation: profile?.occupation || '',
      bio: profile?.bio || '',
    });
    setAvatarPreview(profile?.avatar_url || null);
    setAvatarFile(null);
    setPasswords({ newPassword: '', confirmPassword: '' });
    setDeleteConfirm('');
    setMessage('');
  }, [open, profile]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.id) return;
    setSaving(true);
    setMessage('');

    try {
      let avatarUrl = profile.avatar_url || null;

      if (avatarFile) {
        const ext = avatarFile.name.split('.').pop() || 'jpg';
        const path = `avatars/${profile.id}/${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage.from(VINDI_EDU_STORAGE_BUCKETS.profileMedia).upload(path, avatarFile, { upsert: true, contentType: avatarFile.type });
        if (uploadError) throw uploadError;
        const { data: publicData } = supabase.storage.from(VINDI_EDU_STORAGE_BUCKETS.profileMedia).getPublicUrl(path);
        avatarUrl = publicData.publicUrl;
      }

      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          full_name: form.fullName.trim() || null,
          phone: form.phone.trim() || null,
          occupation: form.occupation.trim() || null,
          bio: form.bio.trim() || null,
          avatar_url: avatarUrl || null,
        })
        .eq('id', profile.id);

      if (profileError) throw profileError;
      await refreshProfile();
      setAvatarFile(null);
      setMessage('Profile updated successfully.');
    } catch (err: any) {
      setMessage(err?.message || 'Could not update your profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleEmailUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email.trim()) return;
    setUpdatingEmail(true);
    setMessage('');

    try {
      const { error } = await supabase.auth.updateUser({ email: form.email.trim() });
      if (error) throw error;
      setMessage('A confirmation email has been sent to your new address.');
    } catch (err: any) {
      setMessage(err?.message || 'Could not update your email.');
    } finally {
      setUpdatingEmail(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    if (!passwords.newPassword || passwords.newPassword.length < 6) {
      setMessage('Password must be at least 6 characters.');
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      setMessage('Passwords do not match.');
      return;
    }

    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: passwords.newPassword });
      if (error) throw error;
      setMessage('Password updated successfully.');
      setPasswords({ newPassword: '', confirmPassword: '' });
    } catch (err: any) {
      setMessage(err?.message || 'Could not update your password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!profile?.id || deleteConfirm !== 'DELETE MY ACCOUNT') return;
    setDeleting(true);
    setMessage('');

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('No active session.');

      const { data, error } = await supabase.functions.invoke('admin-user-management', {
        body: { action: 'delete_user', admin_id: profile.id, target_user_id: profile.id },
        headers: { Authorization: `Bearer ${token}` },
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Could not delete your account.');

      await signOut();
      onOpenChange(false);
    } catch (err: any) {
      setMessage(err?.message || 'Could not delete your account.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Account Settings</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {message && <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{message}</div>}

          <form onSubmit={handleProfileSave} className="space-y-4 rounded-2xl border border-gray-200 p-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-center">
              <div className="relative h-20 w-20 overflow-hidden rounded-full border border-gray-200 bg-gray-100">
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Profile preview" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xl font-semibold text-gray-600">{(profile?.full_name || profile?.email || 'U').charAt(0).toUpperCase()}</div>
                )}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
                <Camera className="h-4 w-4" />
                Upload profile picture
                <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setAvatarFile(file);
                  if (file) {
                    setAvatarPreview(URL.createObjectURL(file));
                  }
                }} />
              </label>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Full name</label>
                <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Phone</label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Occupation</label>
                <Input value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Email</label>
                <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Bio</label>
              <textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="min-h-24 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-blue-400" />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={saving}>
                {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...</> : 'Save profile'}
              </Button>
              <Button type="button" variant="outline" onClick={handleEmailUpdate} disabled={updatingEmail}>
                {updatingEmail ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Updating...</> : 'Update email'}
              </Button>
            </div>
          </form>

          <form onSubmit={handlePasswordChange} className="space-y-3 rounded-2xl border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-900">Change password</h3>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">New password</label>
              <Input type="password" value={passwords.newPassword} onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Confirm password</label>
              <Input type="password" value={passwords.confirmPassword} onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })} />
            </div>
            <Button type="submit" disabled={changingPassword}>
              {changingPassword ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Updating...</> : 'Change password'}
            </Button>
          </form>

          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 text-rose-600" />
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-rose-700">Delete your account</h3>
                <p className="mt-1 text-sm text-rose-700/80">This will remove your access and associated profile data. This action cannot be undone.</p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <Input placeholder="Type DELETE MY ACCOUNT" value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} />
                  <Button variant="outline" className="border-rose-300 text-rose-700 hover:bg-rose-100" onClick={handleDeleteAccount} disabled={deleting || deleteConfirm !== 'DELETE MY ACCOUNT'}>
                    {deleting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Deleting...</> : <><Trash2 className="mr-2 h-4 w-4" /> Delete account</>}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
