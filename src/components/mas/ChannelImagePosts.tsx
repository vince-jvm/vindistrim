import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import {
  Image, Upload, X, Calendar, MapPin, Clock, Users,
  Plus, Edit3, Trash2, Save, Loader2, Heart, Share2
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { getOptimizedImageUrl } from '@/lib/media-proxy';

interface ChannelImagePost {
  id: string;
  channel_id: string;
  title: string;
  description?: string;
  image_url: string;
  event_date?: string;
  event_location?: string;
  created_at: string;
  updated_at: string;
}

interface ChannelImagePostsProps {
  channelId: string;
  isOwner: boolean;
  compact?: boolean;
}

const ChannelImagePosts: React.FC<ChannelImagePostsProps> = ({ channelId, isOwner, compact = false }) => {
  const { user } = useAuth();
  const [posts, setPosts] = useState<ChannelImagePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingPost, setEditingPost] = useState<ChannelImagePost | null>(null);
  const [selectedPost, setSelectedPost] = useState<ChannelImagePost | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    event_date: '',
    event_location: '',
    image_file: null as File | null,
  });

  useEffect(() => {
    loadPosts();
  }, [channelId]);

  const loadPosts = async () => {
    try {
      const { data, error } = await supabase
        .from('channel_image_posts')
        .select('*')
        .eq('channel_id', channelId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setPosts(data || []);
    } catch (err: any) {
      console.error('Error loading posts:', err);
      toast({
        title: 'Error loading posts',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast({
          title: 'Invalid file type',
          description: 'Please select an image file.',
          variant: 'destructive',
        });
        return;
      }
      if (file.size > 5 * 1024 * 1024) { // 5MB limit
        toast({
          title: 'File too large',
          description: 'Please select an image smaller than 5MB.',
          variant: 'destructive',
        });
        return;
      }
      setFormData(prev => ({ ...prev, image_file: file }));
    }
  };

  const uploadImage = async (file: File): Promise<string> => {
    const fileName = `channel-posts/${channelId}/${Date.now()}-${file.name}`;
    const { error } = await supabase.storage
      .from('channel-video')
      .upload(fileName, file, {
        cacheControl: '3600',
        upsert: true,
        contentType: file.type || 'application/octet-stream',
      });

    if (error) throw error;

    const { data: urlData } = supabase.storage
      .from('channel-video')
      .getPublicUrl(fileName);

    return urlData.publicUrl;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.image_file) {
      toast({
        title: 'Image required',
        description: 'Please select an image to upload.',
        variant: 'destructive',
      });
      return;
    }

    setUploading(true);
    try {
      const imageUrl = await uploadImage(formData.image_file);

      const postData = {
        channel_id: channelId,
        title: formData.title,
        description: formData.description || null,
        image_url: imageUrl,
        event_date: formData.event_date || null,
        event_location: formData.event_location || null,
      };

      if (editingPost) {
        const { error } = await supabase
          .from('channel_image_posts')
          .update(postData)
          .eq('id', editingPost.id);

        if (error) throw error;
        toast({ title: 'Post updated successfully' });
      } else {
        const { error } = await supabase
          .from('channel_image_posts')
          .insert(postData);

        if (error) throw error;
        toast({ title: 'Post created successfully' });
      }

      // Reset form
      setFormData({
        title: '',
        description: '',
        event_date: '',
        event_location: '',
        image_file: null,
      });
      setShowCreateForm(false);
      setEditingPost(null);
      if (fileInputRef.current) fileInputRef.current.value = '';

      // Reload posts
      await loadPosts();
    } catch (err: any) {
      console.error('Error saving post:', err);
      toast({
        title: 'Error saving post',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleEdit = (post: ChannelImagePost) => {
    setEditingPost(post);
    setFormData({
      title: post.title,
      description: post.description || '',
      event_date: post.event_date || '',
      event_location: post.event_location || '',
      image_file: null,
    });
    setShowCreateForm(true);
  };

  const handleDelete = async (postId: string) => {
    if (!confirm('Are you sure you want to delete this post?')) return;

    try {
      const { error } = await supabase
        .from('channel_image_posts')
        .delete()
        .eq('id', postId);

      if (error) throw error;
      toast({ title: 'Post deleted successfully' });
      await loadPosts();
    } catch (err: any) {
      console.error('Error deleting post:', err);
      toast({
        title: 'Error deleting post',
        description: err.message,
        variant: 'destructive',
      });
    }
  };

  const startEdit = () => {
    setShowCreateForm(true);
    setEditingPost(null);
    setFormData({
      title: '',
      description: '',
      event_date: '',
      event_location: '',
      image_file: null,
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Image className="w-5 h-5 text-purple-400" />
          <h2 className="text-lg font-bold text-white">Event Posters & Announcements</h2>
          <span className="text-sm text-gray-500">({posts.length})</span>
        </div>
        {isOwner && (
          <button
            onClick={startEdit}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-500/15 text-purple-400 hover:bg-purple-500/25 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Post
          </button>
        )}
      </div>

      {/* Create/Edit Form */}
      {showCreateForm && (
        <div className="mb-8 p-6 rounded-xl bg-gray-900/60 border border-gray-800/50">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-white">
              {editingPost ? 'Edit Post' : 'Create New Post'}
            </h3>
            <button
              onClick={() => {
                setShowCreateForm(false);
                setEditingPost(null);
              }}
              className="text-gray-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Title *</label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white placeholder-gray-500 focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
                placeholder="Event title..."
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Description</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white placeholder-gray-500 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 resize-none"
                placeholder="Event description..."
                rows={3}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Event Date</label>
                <input
                  type="datetime-local"
                  value={formData.event_date}
                  onChange={(e) => setFormData(prev => ({ ...prev, event_date: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Location</label>
                <input
                  type="text"
                  value={formData.event_location}
                  onChange={(e) => setFormData(prev => ({ ...prev, event_location: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white placeholder-gray-500 focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
                  placeholder="Venue location..."
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Image *</label>
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-gray-600 transition-colors"
                  >
                    <Upload className="w-4 h-4" />
                    {formData.image_file ? formData.image_file.name : 'Choose Image from computer'}
                  </button>
                  {formData.image_file && (
                    <span className="text-sm text-gray-400">
                      {(formData.image_file.size / 1024 / 1024).toFixed(1)} MB
                    </span>
                  )}
                </div>
                {formData.image_file && (
                  <div className="relative w-24 h-24 overflow-hidden rounded-lg border border-gray-700 bg-gray-800">
                    <img src={URL.createObjectURL(formData.image_file)} alt="Post preview" className="h-full w-full object-cover" />
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-4">
              <button
                type="submit"
                disabled={uploading}
                className="flex items-center gap-2 px-6 py-2 rounded-lg bg-purple-500 text-white hover:bg-purple-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {uploading ? 'Saving...' : editingPost ? 'Update Post' : 'Create Post'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCreateForm(false);
                  setEditingPost(null);
                }}
                className="px-6 py-2 rounded-lg bg-gray-800 text-gray-300 hover:text-white hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Posts Grid */}
      {posts.length === 0 ? (
        <div className="text-center py-12">
          <Image className="w-16 h-16 text-gray-600 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-400 mb-2">No event posters yet</h3>
          <p className="text-gray-500 mb-6">Share upcoming events and announcements with your audience.</p>
          {isOwner && (
            <button
              onClick={startEdit}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-500/15 text-purple-400 hover:bg-purple-500/25 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add First Post
            </button>
          )}
        </div>
      ) : (
        <div className={compact ? 'space-y-3' : 'grid sm:grid-cols-2 lg:grid-cols-3 gap-6'}>
          {posts.map((post) => (
            <button
              key={post.id}
              type="button"
              onClick={() => setSelectedPost(post)}
              className={`group w-full text-left rounded-2xl overflow-hidden bg-gray-900/60 border border-gray-800/50 hover:border-purple-500/30 transition-all ${compact ? 'flex gap-3 p-3 items-start' : ''}`}
            >
              <div className={compact ? 'w-24 h-24 flex-shrink-0 overflow-hidden rounded-xl bg-gray-800' : 'aspect-[4/3] relative overflow-hidden'}>
                <img
                  src={getOptimizedImageUrl(post.image_url)}
                  alt={post.title}
                  className={`w-full h-full object-cover transition-transform duration-300 ${compact ? 'rounded-xl' : 'group-hover:scale-105'}`}
                />
              </div>

              <div className={compact ? 'min-w-0 flex-1' : 'p-4'}>
                <h4 className={`font-semibold text-white ${compact ? 'text-sm mb-1 line-clamp-2' : 'text-lg mb-2 line-clamp-2'}`}>{post.title}</h4>
                {post.description && (
                  <p className={`text-sm text-gray-400 ${compact ? 'line-clamp-3' : 'mb-3 line-clamp-2'}`}>{post.description}</p>
                )}

                <div className={compact ? 'space-y-1' : 'space-y-2'}>
                  {post.event_date && (
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <Calendar className="w-3.5 h-3.5" />
                      {new Date(post.event_date).toLocaleDateString()} {new Date(post.event_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  )}
                  {post.event_location && (
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <MapPin className="w-3.5 h-3.5" />
                      {post.event_location}
                    </div>
                  )}
                </div>

                {!compact && (
                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-800/50">
                    <span className="text-xs text-gray-500">
                      {new Date(post.created_at).toLocaleDateString()}
                    </span>
                    <div className="flex items-center gap-2">
                      <button className="flex items-center gap-1 text-sm text-gray-400 hover:text-red-400 transition-colors" type="button">
                        <Heart className="w-4 h-4" />
                        <span>0</span>
                      </button>
                      <button className="text-gray-400 hover:text-purple-400 transition-colors" type="button">
                        <Share2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {isOwner && !compact && (
                <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleEdit(post); }}
                    className="w-8 h-8 rounded-full bg-black/70 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/90"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleDelete(post.id); }}
                    className="w-8 h-8 rounded-full bg-red-500/70 backdrop-blur-sm flex items-center justify-center text-white hover:bg-red-500/90"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </button>
          ))}
        </div>
      )}

      {selectedPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="w-full max-w-2xl rounded-3xl bg-gray-950 border border-gray-800 shadow-2xl overflow-hidden">
            <div className="relative">
              <img
                src={getOptimizedImageUrl(selectedPost.image_url)}
                alt={selectedPost.title}
                className="w-full h-72 object-cover"
              />
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                className="absolute top-4 right-4 rounded-full bg-black/70 p-3 text-gray-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-2xl font-bold text-white">{selectedPost.title}</h3>
                  <p className="mt-1 text-sm text-gray-400">{new Date(selectedPost.created_at).toLocaleString()}</p>
                </div>
                <div className="rounded-full bg-purple-500/10 px-3 py-1 text-xs font-semibold text-purple-300">
                  Announcement
                </div>
              </div>
              {selectedPost.description && (
                <p className="text-sm text-gray-300 leading-7">{selectedPost.description}</p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                {selectedPost.event_date && (
                  <div className="rounded-2xl bg-gray-900/80 p-4 border border-gray-800">
                    <div className="text-xs uppercase text-gray-500 mb-2">Event Date</div>
                    <div className="text-sm text-white">
                      {new Date(selectedPost.event_date).toLocaleDateString()}<br />
                      {new Date(selectedPost.event_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                )}
                {selectedPost.event_location && (
                  <div className="rounded-2xl bg-gray-900/80 p-4 border border-gray-800">
                    <div className="text-xs uppercase text-gray-500 mb-2">Location</div>
                    <div className="text-sm text-white">{selectedPost.event_location}</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChannelImagePosts;