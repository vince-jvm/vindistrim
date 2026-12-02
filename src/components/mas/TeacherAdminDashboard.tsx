import React, { useState } from 'react';
import { useClassContext } from '@/contexts/ClassContext';
import { useAuth } from '@/contexts/AuthContext';
import educationService from '@/lib/educationService';
import { useAppContext } from '@/contexts/AppContext';
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';
import { toast } from '@/components/ui/use-toast';
import AdminUsageDashboard from './AdminUsageDashboard';

const getValidUuidOrNull = (value?: string | null) => {
  if (typeof value !== 'string') return null;
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(value)
    ? value
    : null;
};

const TeacherAdminDashboard: React.FC = () => {
  const { classes, createClass, fetchClasses } = useClassContext();
  const { profile, user } = useAuth();
  const { setCurrentView } = useAppContext();
  const [newClassName, setNewClassName] = useState('');
  const [inviteEmails, setInviteEmails] = useState('');
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [showHostModal, setShowHostModal] = useState(false);
  const [availableRooms, setAvailableRooms] = useState<any[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  const fetchClassRooms = async () => {
    if (!selectedClassId) return setAvailableRooms([]);
    setLoadingRooms(true);
    try {
      const prefix = `class-${selectedClassId}`;
      const { data } = await supabase.from('interactive_service_rooms').select('*').ilike('room_code', `${prefix}%`).order('created_at', { ascending: false });
      setAvailableRooms(data || []);
    } catch (err) {
      console.error('Failed to fetch class rooms', err);
      setAvailableRooms([]);
    } finally { setLoadingRooms(false); }
  };

  const createAndOpenRoom = async (roomName?: string) => {
    if (!selectedClassId) return setStatus('Select a class first');
    const code = `class-${selectedClassId}` + (roomName ? `-${Date.now()}` : '');
    try {
      const title = roomName || `Class ${selectedClassId}`;
      const validHostId = getValidUuidOrNull(profile?.id) ?? getValidUuidOrNull(user?.id);
      await supabase.from('interactive_service_rooms').upsert({ room_code: code, title, description: title, host_id: validHostId, host_name: profile?.name || '', host_email: profile?.email || '', service_type: 'class', is_active: true, max_participants: 200 });
      sessionStorage.setItem('pending_join_room', code);
      setShowHostModal(false);
      setCurrentView('interactive-service');
    } catch (err) {
      toast({ title: 'Create failed', description: String(err), variant: 'destructive' });
    }
  };

  if (!profile) return <div className="p-8">Please sign in to access teacher admin tools.</div>;

  const handleCreateClass = async () => {
    if (!newClassName) return setStatus('Provide a class name');
    setStatus('Creating class...');
    try {
      const c = await createClass(newClassName);
      if (c) {
        setStatus(`Created class ${c.name}`);
        setNewClassName('');
        await fetchClasses();
      } else setStatus('Failed to create class');
    } catch (err) {
      setStatus('Failed to create class');
      toast({ title: 'Error', description: String(err), variant: 'destructive' });
    }
  };

  const handleInvite = async () => {
    if (!selectedClassId) return setStatus('Select a class first');
    const emails = inviteEmails.split(/[,\n;]/).map(s=>s.trim()).filter(Boolean);
    if (!emails.length) return setStatus('Enter at least one email');
    setStatus('Sending invites...');
    try {
      const resp = await fetch('/functions/invite-students', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ emails, class_id: selectedClassId }),
      });
      if (resp.ok) {
        setStatus('Invites sent');
        toast({ title: 'Invites sent', description: 'Invitation emails queued.' });
        setInviteEmails('');
        return;
      }
      // fallback to client helper
      await educationService.inviteStudentsByEmail(emails, selectedClassId);
      setStatus('Invites queued (fallback)');
      toast({ title: 'Invites queued', description: 'Fallback path used.' });
      setInviteEmails('');
    } catch (err) {
      setStatus('Failed to send invites');
      toast({ title: 'Invite failed', description: String(err), variant: 'destructive' });
    }
  };

  const handleUpload = async () => {
    if (!selectedClassId) return setStatus('Select a class first');
    if (!file) return setStatus('Select a file to upload');
    setStatus('Uploading...');
    try {
      const res = await educationService.uploadMaterial(file, 'materials');
      await educationService.shareMaterialWithClass(res.path, selectedClassId);
      setStatus(`Uploaded and shared ${file.name}`);
      toast({ title: 'Upload successful', description: `${file.name} shared with class.` });
      setFile(null);
    } catch (err) {
      setStatus('Upload failed');
      toast({ title: 'Upload failed', description: String(err), variant: 'destructive' });
    }
  };

  const handleHostClass = async () => {
    // Open host modal to let teacher pick available rooms or create a new one
    if (!selectedClassId) return setStatus('Select a class first');
    setShowHostModal(true);
  };

  return (
    <div className="relative min-h-screen bg-gray-950 overflow-hidden">
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-20 pb-20">
        <h2 className="text-3xl sm:text-4xl font-bold mb-6">Teacher Admin Dashboard</h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-gray-900/50 border border-gray-800/50 p-6">
            <h3 className="font-semibold text-lg mb-3">Create Class</h3>
            <div className="flex gap-2">
              <input value={newClassName} onChange={e=>setNewClassName(e.target.value)} placeholder="Class name" className="p-2 bg-gray-800 w-full rounded-md border border-gray-800" />
              <button onClick={handleCreateClass} className="px-4 py-2 bg-cyan-600 rounded-md">Create</button>
            </div>

            <div className="mt-6">
              <h4 className="font-medium">Select Class</h4>
              <select value={selectedClassId ?? ''} onChange={e=>setSelectedClassId(e.target.value || null)} className="p-2 bg-gray-800 w-full mt-2 rounded-md border border-gray-800">
                <option value="">-- Select class --</option>
                {(classes || []).map(c=> <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            <div className="mt-6">
              <h4 className="font-medium">Invite Students</h4>
              <p className="text-sm text-gray-400">Enter emails separated by commas, semicolons or newlines.</p>
              <textarea value={inviteEmails} onChange={e=>setInviteEmails(e.target.value)} className="w-full h-28 p-2 bg-gray-800 mt-2 rounded-md border border-gray-800" />
              <div className="mt-3">
                <button onClick={handleInvite} className="px-4 py-2 bg-cyan-600 rounded-md">Send Invites</button>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-gray-900/50 border border-gray-800/50 p-6">
            <h3 className="font-semibold text-lg mb-3">Study Materials</h3>
            <p className="text-sm text-gray-400">Upload and share files with your class.</p>
            <div className="mt-3">
              <input type="file" onChange={e=>setFile(e.target.files?.[0] ?? null)} className="mt-2 w-full text-sm text-gray-300" />
              <div className="mt-3">
                <button onClick={handleUpload} className="px-4 py-2 bg-cyan-600 rounded-md">Upload & Share</button>
              </div>
            </div>

            <div className="mt-8">
              <h4 className="font-medium mb-2">Quick Actions</h4>
              <div className="flex gap-2">
                <button onClick={()=>{ setStatus('Placeholder: Add student manually not implemented'); }} className="px-4 py-2 bg-white/5 rounded-md">Add Student</button>
                    <button onClick={async () => { await fetchClassRooms(); setShowHostModal(true); }} className="px-4 py-2 bg-white/5 rounded-md">Host Class</button>
              </div>
            </div>
          </div>
        </div>

        {status && <div className="mt-6 text-sm text-green-300">{status}</div>}

        <section className="mt-8">
          <h3 className="text-lg font-semibold mb-3">Admin Tools</h3>
          <div className="rounded-2xl bg-gray-900/50 border border-gray-800/50 p-4">
            <AdminUsageDashboard />
          </div>
        </section>
        {showHostModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
            <div className="w-full max-w-2xl p-6 rounded-2xl bg-gray-900 border border-gray-800">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-lg font-semibold">Host Class - Select Room</h4>
                <button onClick={() => setShowHostModal(false)} className="text-sm text-gray-400">Close</button>
              </div>
              <div className="space-y-3">
                {availableRooms.length === 0 && (
                  <div className="p-4 bg-gray-800 rounded">No existing rooms found for this class. Create one to start hosting.</div>
                )}
                {availableRooms.map(r => (
                  <div key={r.id} className="flex items-center justify-between p-3 bg-gray-800 rounded">
                    <div>
                      <div className="font-medium">{r.title}</div>
                      <div className="text-xs text-gray-400">{r.room_code} • {new Date(r.created_at).toLocaleString()}</div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => { sessionStorage.setItem('pending_join_room', r.room_code); setShowHostModal(false); setCurrentView('interactive-service'); }} className="px-3 py-1.5 rounded bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm">Open</button>
                    </div>
                  </div>
                ))}

                <div className="pt-2 border-t border-gray-800">
                  <div className="flex items-center gap-2">
                    <input placeholder="Room title (optional)" id="newRoomTitle" className="p-2 bg-gray-800 rounded w-full border border-gray-700" />
                    <button onClick={() => { const el = document.getElementById('newRoomTitle') as HTMLInputElement | null; createAndOpenRoom(el?.value); }} className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm">Create & Host</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TeacherAdminDashboard;
