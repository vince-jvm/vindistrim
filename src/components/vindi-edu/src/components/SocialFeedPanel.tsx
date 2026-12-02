import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { socialAPI } from '../services/schoolAPI';
import { Send, Loader2, CalendarDays, MapPin, Sparkles, Camera, MessageCircle, Heart, Image as ImageIcon, Users, X, Pencil, Trash2 } from 'lucide-react';

type PostType = 'update' | 'event' | 'photo';
type FeedView = 'feed' | 'gallery';

interface Post {
  id: string;
  content: string;
  author_id?: string;
  created_at?: string;
  media_url?: string;
  post_type?: PostType;
  event_title?: string | null;
  event_date?: string | null;
  location?: string | null;
}

interface CommentItem {
  id: string;
  content: string;
  author_id?: string;
  created_at?: string;
}

interface AuthorProfile {
  id: string;
  full_name?: string | null;
}

export default function SocialFeedPanel() {
  const { profile, school } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [authors, setAuthors] = useState<Record<string, AuthorProfile>>({});
  const [commentsByPost, setCommentsByPost] = useState<Record<string, CommentItem[]>>({});
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [likedByMe, setLikedByMe] = useState<Record<string, boolean>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [commentingPostId, setCommentingPostId] = useState<string | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [updatingPostId, setUpdatingPostId] = useState<string | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [postType, setPostType] = useState<PostType>('update');
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [location, setLocation] = useState('');
  const [filter, setFilter] = useState<'all' | 'event' | 'photo' | 'update'>('all');
  const [view, setView] = useState<FeedView>('feed');

  const schoolId = profile?.school_id || school?.id;

  useEffect(() => {
    if (profile?.id) {
      loadPosts();
    }
  }, [profile?.id]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const loadPosts = async () => {
    if (!profile?.id) return;
    setLoading(true);
    try {
      const { data, error } = await socialAPI.getSchoolPosts(schoolId, 50);
      if (error) throw new Error(error);
      const fetchedPosts = data || [];
      setPosts(fetchedPosts);

      if (profile?.id) {
        setAuthors((prev) => ({
          ...prev,
          [profile.id]: {
            id: profile.id,
            full_name: profile.full_name || 'You',
          },
        }));
      }

      await Promise.all(
        fetchedPosts.map(async (post: Post) => {
          const [likesResult, commentsResult] = await Promise.all([
            socialAPI.getPostLikes(post.id),
            socialAPI.getPostComments(post.id),
          ]);
          const likes = likesResult.data || [];
          const comments = commentsResult.data || [];
          setLikeCounts((prev) => ({ ...prev, [post.id]: likes.length }));
          setCommentsByPost((prev) => ({ ...prev, [post.id]: comments as CommentItem[] }));
          if (profile?.id) {
            setLikedByMe((prev) => ({ ...prev, [post.id]: likes.some((like: any) => like.user_id === profile.id) }));
          }
        })
      );
    } catch (err) {
      console.error('Error loading social posts', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!profile?.id) {
      setStatusMessage('Please sign in before posting.');
      return;
    }

    if (!schoolId) {
      setStatusMessage('Your school is not linked yet, but your post will still be published to the shared feed.');
    }

    if (!canSubmitPost) {
      setStatusMessage('Add a message, photo, or event details before posting.');
      return;
    }

    setCreating(true);
    setStatusMessage(null);
    try {
      const res = await socialAPI.createPost({
        school_id: schoolId || profile.id,
        author_id: profile.id,
        content: content.trim(),
        file,
        postType,
        eventTitle: eventTitle.trim() || undefined,
        eventDate: eventDate || undefined,
        location: location.trim() || undefined,
      });
      if (res.error) throw new Error(res.error);

      setContent('');
      setFile(null);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      previewUrlRef.current = null;
      setPreviewUrl(null);
      setPostType('update');
      setEventTitle('');
      setEventDate('');
      setLocation('');
      setStatusMessage(res.warning ? `Post published. ${res.warning}` : 'Post published to VindiSocial.');
      await loadPosts();
    } catch (err) {
      console.error('Error creating post', err);
      setStatusMessage(err instanceof Error ? err.message : 'Could not publish the post.');
    } finally {
      setCreating(false);
    }
  };

  const handleFileSelect = (selectedFile: File | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }

    if (!selectedFile) {
      setFile(null);
      setPreviewUrl(null);
      return;
    }

    setFile(selectedFile);
    const objectUrl = URL.createObjectURL(selectedFile);
    previewUrlRef.current = objectUrl;
    setPreviewUrl(objectUrl);
    setPostType('photo');
  };

  const handleToggleLike = async (postId: string) => {
    if (!profile?.id) return;
    const result = await socialAPI.toggleLike(postId, profile.id);
    if (!result.error) {
      setLikedByMe((prev) => ({ ...prev, [postId]: result.liked }));
      setLikeCounts((prev) => ({ ...prev, [postId]: Math.max(0, (prev[postId] || 0) + (result.liked ? 1 : -1)) }));
    }
  };

  const handleAddComment = async (postId: string) => {
    if (!profile?.id || !commentInputs[postId]?.trim()) return;
    setCommentingPostId(postId);
    const result = await socialAPI.addComment(postId, profile.id, commentInputs[postId].trim());
    if (!result.error && result.data) {
      setCommentsByPost((prev) => ({ ...prev, [postId]: [...(prev[postId] || []), result.data as CommentItem] }));
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
    }
    setCommentingPostId(null);
  };

  const handleDeletePost = async (postId: string) => {
    if (!profile?.id) return;
    setDeletingPostId(postId);
    const result = await socialAPI.deletePost(postId);
    if (!result.error) {
      setPosts((prev) => prev.filter((post) => post.id !== postId));
    }
    setDeletingPostId(null);
  };

  const startEditingPost = (postId: string, content: string) => {
    setEditingPostId(postId);
    setEditingContent(content);
  };

  const saveEditedPost = async (postId: string) => {
    if (!profile?.id) return;
    setUpdatingPostId(postId);
    const result = await socialAPI.updatePost(postId, { content: editingContent.trim() });
    if (!result.error) {
      setPosts((prev) => prev.map((post) => (post.id === postId ? { ...post, content: editingContent.trim() } : post)));
      setEditingPostId(null);
      setEditingContent('');
    }
    setUpdatingPostId(null);
  };

  const getBadgeClass = (type: PostType | undefined) => {
    switch (type) {
      case 'event':
        return 'bg-amber-100 text-amber-700';
      case 'photo':
        return 'bg-rose-100 text-rose-700';
      default:
        return 'bg-blue-100 text-blue-700';
    }
  };

  const getBadgeLabel = (type: PostType | undefined) => {
    switch (type) {
      case 'event':
        return 'Event';
      case 'photo':
        return 'Photo';
      default:
        return 'Update';
    }
  };

  const isUpcomingEvent = (date?: string | null) => {
    if (!date) return false;
    return new Date(date).getTime() >= Date.now();
  };

  const filteredPosts = posts.filter((post) => filter === 'all' || post.post_type === filter);
  const galleryPosts = filteredPosts.filter((post) => post.media_url || post.post_type === 'event' || post.post_type === 'photo');
  const canSubmitPost = Boolean(content.trim() || file || eventTitle.trim() || eventDate || location.trim());

  return (
    <div className="w-full overflow-hidden rounded-3xl border border-gray-200 bg-white p-3 shadow-sm sm:p-4 md:p-6 lg:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-semibold text-gray-900">
            <Sparkles className="h-5 w-5 text-amber-500" />
            School Social Wall
          </h3>
          <p className="mt-1 text-sm text-gray-500">A full school community feed for updates, events, celebrations, and student moments.</p>
        </div>
        <div className="flex items-center gap-2 self-start rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
          <span>{posts.length} posts</span>
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          <span>Visible to everyone</span>
        </div>
      </div>

      <div className="mt-4 space-y-3 rounded-2xl border border-gray-200 bg-gray-50 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-gray-900">Share with the whole school</p>
            <p className="text-xs text-gray-500">Everyone can view the feed. Sign in to publish new posts.</p>
          </div>
          {!profile && (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-700">View only</span>
          )}
        </div>

        {profile ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'update', label: 'Update' },
                { id: 'event', label: 'Event' },
                { id: 'photo', label: 'Photo' },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setPostType(item.id as PostType)}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${postType === item.id ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-100'}`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              aria-label="Write a school update"
              className="w-full min-h-24 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-blue-400"
            />

            {postType === 'event' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} aria-label="Event title" className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm" />
                <input value={eventDate} onChange={(e) => setEventDate(e.target.value)} type="date" aria-label="Event date" className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm" />
                <input value={location} onChange={(e) => setLocation(e.target.value)} aria-label="Event location" className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm sm:col-span-2" />
              </div>
            )}

            {previewUrl && (
              <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-white p-2">
                {file?.type?.startsWith('video/') ? (
                  <video src={previewUrl} controls className="max-h-60 w-full rounded-lg object-cover" />
                ) : (
                  <img src={previewUrl} alt="Preview" className="max-h-60 w-full rounded-lg object-cover" />
                )}
                <button
                  type="button"
                  onClick={() => handleFileSelect(null)}
                  className="absolute right-3 top-3 rounded-full bg-black/70 p-1.5 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {statusMessage && <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">{statusMessage}</div>}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-600">
                <Camera className="h-4 w-4" />
                <span>{file ? 'Change media' : 'Add photo'}</span>
                <input type="file" accept="image/*,video/*" onChange={(e) => handleFileSelect(e.target.files?.[0] || null)} className="hidden" />
              </label>
              <button onClick={handleCreate} disabled={creating || !canSubmitPost} className="inline-flex items-center justify-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Publish to school feed
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-3 text-sm text-gray-600">
            Sign in to join the school social wall, post updates, and share photos with the whole school community.
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {(['all', 'event', 'photo', 'update'] as const).map((item) => (
          <button key={item} onClick={() => setFilter(item)} className={`rounded-full px-3 py-1.5 text-sm font-medium ${filter === item ? 'bg-amber-500 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
            {item === 'all' ? 'All posts' : item === 'event' ? 'Events' : item === 'photo' ? 'Photos' : 'Updates'}
          </button>
        ))}
        <div className="ml-0 sm:ml-auto flex gap-2 mt-2 sm:mt-0 w-full sm:w-auto">
          <button onClick={() => setView('feed')} className={`flex-1 sm:flex-none rounded-full px-3 py-1.5 text-sm font-medium ${view === 'feed' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>Feed</button>
          <button onClick={() => setView('gallery')} className={`flex-1 sm:flex-none rounded-full px-3 py-1.5 text-sm font-medium ${view === 'gallery' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>Gallery</button>
        </div>
      </div>

      {view === 'gallery' ? (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
          {galleryPosts.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500 sm:col-span-2">No photos or events to show in the gallery yet.</div>
          ) : (
            galleryPosts.map((post) => (
              <div key={post.id} className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                {post.media_url ? <img src={post.media_url} alt="School gallery" className="h-40 w-full object-cover" /> : <div className="flex h-40 items-center justify-center bg-gradient-to-br from-amber-100 to-blue-100 text-gray-500"><ImageIcon className="w-8 h-8" /></div>}
                <div className="p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getBadgeClass(post.post_type)}`}>{getBadgeLabel(post.post_type)}</span>
                    {post.post_type === 'event' && post.event_date && (
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isUpcomingEvent(post.event_date) ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-700'}`}>
                        {isUpcomingEvent(post.event_date) ? 'Upcoming' : 'Past'}
                      </span>
                    )}
                  </div>
                  {post.post_type === 'event' && post.event_title && <h4 className="font-semibold text-gray-900">{post.event_title}</h4>}
                  {post.content && <p className="text-sm text-gray-700">{post.content}</p>}
                  {profile?.id && post.author_id === profile.id && (
                    <div className="mt-2 flex items-center gap-2">
                      <button onClick={() => startEditingPost(post.id, post.content || '')} className="rounded-full p-2 text-gray-500 hover:bg-gray-100 hover:text-blue-600">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button onClick={() => handleDeletePost(post.id)} disabled={deletingPostId === post.id} className="rounded-full p-2 text-gray-500 hover:bg-gray-100 hover:text-rose-600 disabled:opacity-60">
                        {deletingPostId === post.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                      </button>
                    </div>
                  )}
                  {(post.location || post.event_date) && (
                    <div className="flex flex-wrap gap-3 text-xs text-gray-500">
                      {post.event_date && <span className="inline-flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" /> {new Date(post.event_date).toLocaleDateString()}</span>}
                      {post.location && <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {post.location}</span>}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {loading ? (
            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">Loading school updates...</div>
          ) : filteredPosts.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">No posts yet. Be the first to share something with your school.</div>
          ) : (
            filteredPosts.map((post) => {
              const author = post.author_id === profile?.id ? authors[profile.id || ''] || { id: profile?.id, full_name: profile?.full_name || 'You' } : authors[post.author_id || ''];
              const initials = (author?.full_name || 'School').split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase();
              return (
                <article key={post.id} className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-blue-500 to-amber-400 text-sm font-semibold text-white">
                        {initials}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{author?.full_name || 'School community'}</p>
                        <p className="text-xs text-gray-500">{new Date(post.created_at || '').toLocaleString()}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getBadgeClass(post.post_type)}`}>{getBadgeLabel(post.post_type)}</span>
                      {post.post_type === 'event' && post.event_date && (
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isUpcomingEvent(post.event_date) ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-700'}`}>
                          {isUpcomingEvent(post.event_date) ? 'Upcoming' : 'Past'}
                        </span>
                      )}
                    </div>
                  </div>

                  {post.post_type === 'event' && post.event_title && (
                    <h4 className="mt-2 font-semibold text-gray-900">{post.event_title}</h4>
                  )}

                  {editingPostId === post.id ? (
                    <div className="mt-2 space-y-2">
                      <textarea
                        value={editingContent}
                        onChange={(e) => setEditingContent(e.target.value)}
                        className="w-full min-h-20 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-blue-400"
                      />
                      <div className="flex gap-2">
                        <button onClick={() => saveEditedPost(post.id)} disabled={updatingPostId === post.id} className="rounded-full bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">
                          {updatingPostId === post.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
                        </button>
                        <button onClick={() => { setEditingPostId(null); setEditingContent(''); }} className="rounded-full bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-700">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    post.content && <p className="mt-2 text-sm text-gray-700 whitespace-pre-wrap">{post.content}</p>
                  )}

                  {(post.location || post.event_date) && (
                    <div className="mt-2 flex flex-wrap gap-3 text-xs text-gray-500">
                      {post.event_date && (
                        <span className="inline-flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" /> {new Date(post.event_date).toLocaleDateString()}</span>
                      )}
                      {post.location && (
                        <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {post.location}</span>
                      )}
                    </div>
                  )}

                  {post.media_url && (
                    <div className="mt-3 overflow-hidden rounded-xl border border-gray-100">
                      <img src={post.media_url} alt="School social post" className="max-h-72 w-full object-cover" />
                    </div>
                  )}

                  <div className="mt-3 flex items-center gap-4 border-t border-gray-100 pt-3 text-sm text-gray-600">
                    <button onClick={() => handleToggleLike(post.id)} className={`flex items-center gap-1.5 ${likedByMe[post.id] ? 'text-rose-500' : 'hover:text-rose-500'}`}>
                      <Heart className={`w-4 h-4 ${likedByMe[post.id] ? 'fill-rose-500' : ''}`} /> {likeCounts[post.id] || 0}
                    </button>
                    <span className="flex items-center gap-1.5"><MessageCircle className="w-4 h-4" /> {commentsByPost[post.id]?.length || 0}</span>
                    {profile?.id && post.author_id === profile.id && (
                      <div className="ml-auto flex items-center gap-2">
                        <button onClick={() => startEditingPost(post.id, post.content || '')} className="rounded-full p-2 text-gray-500 hover:bg-gray-100 hover:text-blue-600">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={() => handleDeletePost(post.id)} disabled={deletingPostId === post.id} className="rounded-full p-2 text-gray-500 hover:bg-gray-100 hover:text-rose-600 disabled:opacity-60">
                          {deletingPostId === post.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                        </button>
                      </div>
                    )}
                    <span className="flex items-center gap-1.5 text-xs text-gray-500"><Users className="w-3.5 h-3.5" /> School community</span>
                  </div>

                  <div className="mt-3 space-y-2 rounded-xl bg-gray-50 p-2">
                    {(commentsByPost[post.id] || []).map((comment) => (
                      <div key={comment.id} className="rounded-lg bg-white px-3 py-2 text-sm text-gray-700">
                        <p>{comment.content}</p>
                      </div>
                    ))}
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        value={commentInputs[post.id] || ''}
                        onChange={(e) => setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))}
                        aria-label="Write a comment"
                        className="flex-1 rounded-full border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-400"
                      />
                      <button onClick={() => handleAddComment(post.id)} disabled={commentingPostId === post.id} className="rounded-full bg-blue-600 px-3 py-2 text-white sm:self-auto">
                        {commentingPostId === post.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
