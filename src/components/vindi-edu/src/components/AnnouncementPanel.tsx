import React, { useState, useEffect } from 'react';
import { supabase } from '@vindi-edu/lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Bell, X, Send, Loader2, AlertCircle, Plus, Megaphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { VINDI_EDU_STORAGE_BUCKETS } from '../lib/storageBuckets';

interface Announcement {
  id: string;
  title: string;
  description: string;
  posted_by_email: string;
  poster_name?: string;
  created_at: string;
  is_urgent?: boolean;
  image_url?: string;
}

export default function AnnouncementPanel({ mode = 'full', compact = false }: { mode?: 'full' | 'button', compact?: boolean }) {
  const { profile } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState({ title: '', description: '' });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (mode === 'full' || compact) {
      loadAnnouncements();
    }
  }, [profile, mode, compact]);

  const loadAnnouncements = async () => {
    try {
      setLoading(true);
      setError('');

      if (!profile?.id) {
        setAnnouncements([]);
        setLoading(false);
        return;
      }

      if (!profile?.school_id) {
        setAnnouncements([]);
        setError('This account is not linked to a school yet.');
        setLoading(false);
        return;
      }

      const { data, error: err } = await supabase
        .from('announcements_extended')
        .select(`
          id, 
          title, 
          description, 
          posted_by,
          school_id,
          created_at, 
          is_urgent, 
          image_url,
          target_roles
        `)
        .eq('school_id', profile.school_id)
        .order('created_at', { ascending: false })
        .limit(20);

      if (err) {
        console.warn('Announcements table unavailable, showing empty state:', err.message);
        setAnnouncements([]);
        return;
      }
      
      const postedByIds = (data || []).map(d => d.posted_by).filter(Boolean);
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, email, full_name')
        .in('id', postedByIds);

      const userRole = (profile?.role || '').toLowerCase();
      const filteredBySchool = (data || []).filter((ann: any) => {
        const sameSchool = ann.school_id === profile.school_id;
        const targetRoles = Array.isArray(ann.target_roles) ? ann.target_roles : [];
        const roleAllowed = targetRoles.length === 0 || targetRoles.includes(userRole) || targetRoles.includes('*');
        return sameSchool && roleAllowed;
      });
      
      const profileMap = new Map(profilesData?.map(p => [p.id, p]) || []);
      
      // Format the announcements
      const formattedData = filteredBySchool.map((ann: any) => {
        const poster = profileMap.get(ann.posted_by);
        return {
          id: ann.id,
          title: ann.title,
          description: ann.description,
          posted_by_email: poster?.email || 'Unknown',
          poster_name: poster?.full_name || 'Anonymous',
          created_at: ann.created_at,
          is_urgent: ann.is_urgent || false,
          image_url: ann.image_url,
          target_roles: ann.target_roles || ['student', 'teacher', 'parent']
        };
      });
      
      setAnnouncements(formattedData);
    } catch (err) {
      console.error('Error loading announcements:', err);
      setError('Failed to load announcements');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAnnouncement = async () => {
    try {
      if (!formData.title.trim() || !formData.description.trim()) {
        setError('Please fill in all fields');
        return;
      }

      if (!['admin', 'super'].includes(profile?.role || '')) {
        setError('Only school admins can create announcements');
        return;
      }

      if (!profile?.school_id) {
        setError('Your school is not set up. Please create your school first.');
        return;
      }

      setCreating(true);
      setError('');

      let imageUrl: string | null = null;
      if (imageFile) {
        // upload to school-assets bucket
        const timestamp = Date.now();
        const rand = Math.random().toString(36).substring(2, 8);
        const ext = imageFile.name.split('.').pop();
        const filePath = `announcements/${profile?.school_id}/${timestamp}-${rand}.${ext}`;
        try {
          const { error: uploadErr } = await supabase.storage.from(VINDI_EDU_STORAGE_BUCKETS.announcements).upload(filePath, imageFile, { cacheControl: '3600', upsert: false });
          if (uploadErr) {
            console.warn('Image upload failed (bucket may be missing):', uploadErr.message || uploadErr);
            // don't abort creation for missing bucket; proceed without image
            imageUrl = null;
          } else {
            const { data: urlData } = supabase.storage.from(VINDI_EDU_STORAGE_BUCKETS.announcements).getPublicUrl(filePath);
            imageUrl = urlData?.publicUrl || null;
          }
        } catch (uploadErr) {
          console.warn('Image upload error:', uploadErr);
          imageUrl = null;
        }
      }

      // Create announcement
      const { data, error: err } = await supabase
        .from('announcements_extended')
        .insert({
          school_id: profile.school_id,
          posted_by: profile.id,
          title: formData.title.trim(),
          description: formData.description.trim(),
          image_url: imageUrl,
          target_roles: ['student', 'teacher', 'parent'],
          is_urgent: false
        })
        .select();

      if (err) {
        console.error('Announcement Insert Error:', err);
        console.error('Debug Info:', { 
          profile_id: profile.id, 
          school_id: profile.school_id, 
          role: profile.role 
        });
        throw new Error(err.message || 'Failed to create announcement');
      }

      setFormData({ title: '', description: '' });
      setImageFile(null);
      setImagePreview('');
      setOpen(false);
      await loadAnnouncements();
    } catch (err) {
      console.error('Error creating announcement:', err);
      const errorMsg = err instanceof Error ? err.message : 'Failed to create announcement';
      setError(errorMsg);
    } finally {
      setCreating(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return date.toLocaleDateString();
  };

  // Button-only mode for action buttons
  if (mode === 'button' && ['admin', 'super'].includes(profile?.role || '')) {
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <button className="bg-amber-600 text-white px-4 py-2.5 rounded-xl font-medium text-sm flex items-center gap-2 hover:bg-amber-700 transition w-full sm:w-auto">
            <Megaphone className="w-4 h-4" /> New Announcement
          </button>
        </DialogTrigger>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create Announcement</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {error && (
              <div className="flex items-start gap-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-700">{error}</p>
              </div>
            )}
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Title</label>
              <Input
                placeholder="Announcement title"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Description</label>
              <Textarea
                placeholder="Write your announcement..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows={4}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Attach Image (optional)</label>
              <input type="file" accept="image/*" onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setImageFile(f);
                setImagePreview(f ? URL.createObjectURL(f) : '');
              }} />
              {imagePreview && (
                <div className="mt-2">
                  <img src={imagePreview} alt="preview" className="max-h-40 object-contain rounded" />
                </div>
              )}
            </div>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={handleCreateAnnouncement} disabled={creating} className="bg-blue-600 hover:bg-blue-700">
                {creating ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                {creating ? 'Creating...' : 'Create'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <div className={compact ? '' : 'bg-white rounded-xl border border-gray-200 p-6'}>
      {!compact && (
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
              <Bell className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h3 className="font-bold text-gray-900">School Announcements</h3>
              <p className="text-xs text-gray-500">Important updates for all members</p>
            </div>
          </div>

          {['admin', 'super'].includes(profile?.role || '') && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="bg-blue-600 hover:bg-blue-700 w-full sm:w-auto flex-shrink-0">
                  <Plus className="w-4 h-4 mr-2" />
                  New Announcement
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Create Announcement</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  {error && (
                    <div className="flex items-start gap-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                      <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                      <p className="text-sm text-red-700">{error}</p>
                    </div>
                  )}
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 block">Title</label>
                    <Input
                      placeholder="Announcement title"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 block">Description</label>
                    <Textarea
                      placeholder="Write your announcement..."
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      rows={4}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 block">Attach Image (optional)</label>
                    <input type="file" accept="image/*" onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setImageFile(f);
                      setImagePreview(f ? URL.createObjectURL(f) : '');
                    }} />
                    {imagePreview && (
                      <div className="mt-2">
                        <img src={imagePreview} alt="preview" className="max-h-40 object-contain rounded" />
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-gray-500">
                    This announcement will be visible to all students, teachers, and parents in your school.
                  </p>
                  <div className="flex gap-3 justify-end pt-2">
                    <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button 
                      onClick={handleCreateAnnouncement}
                      disabled={creating}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      {creating ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                      Post
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      )}

      {error && !open && !compact && (
        <div className="flex items-start gap-3 p-3 bg-red-50 border border-red-200 rounded-lg mb-4">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      <div className={compact ? 'space-y-2 max-h-96 overflow-y-auto' : 'space-y-3'}>
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          </div>
        ) : announcements.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <Bell className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p>No announcements yet</p>
          </div>
        ) : (
          announcements.map((ann) => (
            <div key={ann.id} className={compact ? 'p-2 rounded-lg border border-gray-100 hover:bg-gray-50 transition text-xs' : 'p-4 rounded-xl border border-gray-100 hover:shadow-md transition'}>
              <div className="flex items-start justify-between mb-1">
                <div className="flex-1">
                  <h4 className={compact ? 'font-semibold text-gray-900 text-xs line-clamp-2' : 'font-semibold text-gray-900 text-sm'}>{ann.title}</h4>
                  {!compact && <p className="text-xs text-gray-500 mt-1">{ann.poster_name || 'Admin'} ({ann.posted_by_email})</p>}
                </div>
                {ann.is_urgent && <span className="text-xs font-semibold text-red-600 bg-red-50 px-2 py-1 rounded flex-shrink-0">Urgent</span>}
              </div>
              <p className={compact ? 'text-xs text-gray-600 line-clamp-2' : 'text-sm text-gray-700 mb-2'}>{ann.description}</p>
              <p className="text-xs text-gray-400">{formatDate(ann.created_at)}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
