import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Tv, Plus, X, Loader2, CheckCircle2, AlertCircle, Trash2, Edit2 } from 'lucide-react';

interface TVChannel {
  id: string;
  channel_name: string;
  channel_description: string;
  channel_url: string;
  thumbnail_url?: string;
  category: string;
  is_live: boolean;
  status: string;
  created_at: string;
}

export default function SchoolTVChannelPanel() {
  const { profile, school } = useAuth();
  const [channels, setChannels] = useState<TVChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<TVChannel | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [formData, setFormData] = useState({
    channel_name: '',
    channel_description: '',
    channel_url: '',
    thumbnail_url: '',
    category: 'general',
    is_live: false,
  });

  const categories = ['general', 'science', 'mathematics', 'languages', 'arts', 'sports', 'assembly', 'other'];

  useEffect(() => {
    if (school?.id) {
      loadChannels();
    }
  }, [school?.id]);

  const loadChannels = async () => {
    if (!school?.id) return;
    try {
      setLoading(true);
      const { data, error: err } = await supabase
        .from('school_tv_channels')
        .select('*')
        .eq('school_id', school.id)
        .eq('status', 'active')
        .order('created_at', { ascending: false });

      if (err) throw err;
      setChannels(data || []);
    } catch (err: any) {
      console.error('Error loading channels:', err);
      setError('Failed to load TV channels');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.channel_name || !formData.channel_url) {
      setError('Channel name and URL are required');
      return;
    }

    setCreating(true);
    setError('');
    setSuccess('');

    try {
      if (editing) {
        // Update existing channel
        const { error: updateError } = await supabase
          .from('school_tv_channels')
          .update({
            channel_name: formData.channel_name,
            channel_description: formData.channel_description,
            channel_url: formData.channel_url,
            thumbnail_url: formData.thumbnail_url || null,
            category: formData.category,
            is_live: formData.is_live,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editing.id);

        if (updateError) throw updateError;
        setSuccess('Channel updated successfully!');
      } else {
        // Create new channel
        const { error: insertError } = await supabase
          .from('school_tv_channels')
          .insert({
            school_id: school?.id,
            channel_name: formData.channel_name,
            channel_description: formData.channel_description,
            channel_url: formData.channel_url,
            thumbnail_url: formData.thumbnail_url || null,
            category: formData.category,
            is_live: formData.is_live,
            status: 'active',
            created_by: profile?.id,
          });

        if (insertError) throw insertError;
        setSuccess('Channel created successfully!');
      }

      setFormData({
        channel_name: '',
        channel_description: '',
        channel_url: '',
        thumbnail_url: '',
        category: 'general',
        is_live: false,
      });
      setEditing(null);

      await loadChannels();
      setTimeout(() => {
        setIsOpen(false);
        setSuccess('');
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'Failed to save channel');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (channelId: string) => {
    if (!confirm('Are you sure you want to delete this channel?')) return;

    try {
      const { error: deleteError } = await supabase
        .from('school_tv_channels')
        .update({ status: 'archived' })
        .eq('id', channelId);

      if (deleteError) throw deleteError;
      setSuccess('Channel deleted successfully!');
      await loadChannels();
    } catch (err: any) {
      setError(err.message || 'Failed to delete channel');
    }
  };

  const handleEdit = (channel: TVChannel) => {
    setFormData({
      channel_name: channel.channel_name,
      channel_description: channel.channel_description,
      channel_url: channel.channel_url,
      thumbnail_url: channel.thumbnail_url || '',
      category: channel.category,
      is_live: channel.is_live,
    });
    setEditing(channel);
    setIsOpen(true);
  };

  if (profile?.role !== 'admin') return null;

  return (
    <>
      {!isOpen && (
        <button
          onClick={() => {
            setIsOpen(true);
            setEditing(null);
            setFormData({
              channel_name: '',
              channel_description: '',
              channel_url: '',
              thumbnail_url: '',
              category: 'general',
              is_live: false,
            });
          }}
          className="px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg font-medium flex items-center gap-2 hover:shadow-lg transition"
        >
          <Tv className="w-4 h-4" />
          Create TV Channel
        </button>
      )}

      {/* Channels List */}
      {!isOpen && (
        <div className="space-y-4">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            <Tv className="w-5 h-5 text-purple-600" />
            School TV Channels ({channels.length})
          </h3>
          
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
            </div>
          ) : channels.length === 0 ? (
            <div className="p-6 bg-gray-50 rounded-lg text-center">
              <Tv className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-600 font-medium">No TV channels yet</p>
              <p className="text-sm text-gray-500 mt-1">Create your first school TV channel</p>
            </div>
          ) : (
            <div className="grid gap-3">
              {channels.map((channel) => (
                <div
                  key={channel.id}
                  className="flex items-center gap-4 p-4 bg-white border border-gray-200 rounded-lg hover:shadow-md transition"
                >
                  {channel.thumbnail_url && (
                    <img
                      src={channel.thumbnail_url}
                      alt={channel.channel_name}
                      className="w-16 h-16 object-cover rounded-lg"
                      onError={(e) => (e.currentTarget.style.display = 'none')}
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-gray-900 truncate">{channel.channel_name}</h4>
                      {channel.is_live && (
                        <span className="bg-red-600 text-white text-xs px-2 py-0.5 rounded-full font-bold">LIVE</span>
                      )}
                    </div>
                    <p className="text-sm text-gray-600 truncate">{channel.channel_description}</p>
                    <span className="inline-block text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded mt-1 capitalize">
                      {channel.category}
                    </span>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <button
                      onClick={() => handleEdit(channel)}
                      className="p-2 hover:bg-blue-50 rounded-lg text-blue-600 transition"
                      title="Edit channel"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(channel.id)}
                      className="p-2 hover:bg-red-50 rounded-lg text-red-600 transition"
                      title="Delete channel"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create/Edit Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 my-8">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <Tv className="w-6 h-6 text-purple-600" />
                <h2 className="text-2xl font-bold text-gray-900">
                  {editing ? 'Edit TV Channel' : 'Create TV Channel'}
                </h2>
              </div>
              <button
                onClick={() => {
                  setIsOpen(false);
                  setEditing(null);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            )}

            {success && (
              <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
                <p className="text-green-700 text-sm">{success}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Channel Name *</label>
                <input
                  type="text"
                  value={formData.channel_name}
                  onChange={(e) => setFormData({ ...formData, channel_name: e.target.value })}
                  placeholder="e.g., Science Lab Channel"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={formData.channel_description}
                  onChange={(e) => setFormData({ ...formData, channel_description: e.target.value })}
                  placeholder="Describe the channel content..."
                  rows={3}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Channel URL/Embed Link *</label>
                <input
                  type="url"
                  value={formData.channel_url}
                  onChange={(e) => setFormData({ ...formData, channel_url: e.target.value })}
                  placeholder="https://www.youtube.com/embed/dQw4w9WgXcQ"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none text-sm"
                  required
                />
                <p className="text-xs text-gray-500 mt-1">Use YouTube embed URLs (youtube.com/embed/...)</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Thumbnail URL</label>
                <input
                  type="url"
                  value={formData.thumbnail_url}
                  onChange={(e) => setFormData({ ...formData, thumbnail_url: e.target.value })}
                  placeholder="https://example.com/thumbnail.jpg"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat.charAt(0).toUpperCase() + cat.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.is_live}
                      onChange={(e) => setFormData({ ...formData, is_live: e.target.checked })}
                      className="w-4 h-4 accent-purple-600"
                    />
                    <span className="text-sm font-medium text-gray-700">Is Live?</span>
                  </label>
                </div>
              </div>

              <div className="flex gap-3 justify-end pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setEditing(null);
                  }}
                  className="px-6 py-2 text-gray-700 font-medium border border-gray-300 rounded-lg hover:bg-gray-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-6 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-medium rounded-lg hover:shadow-lg transition disabled:opacity-60 flex items-center gap-2"
                >
                  {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editing ? 'Update Channel' : 'Create Channel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
