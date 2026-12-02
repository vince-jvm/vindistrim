import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { toast } from '@/components/ui/use-toast';
import {
  BookOpen, Plus, Search, Calendar, Tag, FileText, Download,
  Share2, Edit3, Trash2, X, Loader2, ChevronRight, Save,
  BookMarked, Highlighter, StickyNote, Eye
} from 'lucide-react';

interface SermonNote {
  id: string;
  channel_id: string | null;
  stream_id: string | null;
  author_id: string | null;
  title: string;
  scripture_references: string[];
  key_points: string[];
  outline: string;
  full_content: string;
  service_date: string;
  created_at: string;
  updated_at: string;
}

interface PersonalNote {
  id: string;
  user_id: string;
  sermon_note_id: string;
  content: string;
  highlights: string[];
  created_at: string;
  updated_at: string;
}

const SermonNotes: React.FC = () => {
  const { isAuthenticated, user, profile } = useAuth();
  const { setShowAuthModal } = useAppContext();
  const [notes, setNotes] = useState<SermonNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedNote, setSelectedNote] = useState<SermonNote | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [personalNote, setPersonalNote] = useState('');
  const [personalNoteId, setPersonalNoteId] = useState<string | null>(null);
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [viewMode, setViewMode] = useState<'library' | 'detail'>('library');

  // Create form state
  const [formTitle, setFormTitle] = useState('');
  const [formScriptures, setFormScriptures] = useState('');
  const [formKeyPoints, setFormKeyPoints] = useState('');
  const [formOutline, setFormOutline] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [submitting, setSubmitting] = useState(false);

  const isHost = profile?.role === 'admin' || profile?.role === 'broadcaster';

  const fetchNotes = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('sermon_notes')
        .select('*')
        .order('service_date', { ascending: false })
        .limit(50);

      if (error) throw error;
      setNotes(data || []);
    } catch (err: any) {
      console.error('Error fetching sermon notes:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchNotes(); }, [fetchNotes]);

  const fetchPersonalNote = useCallback(async (sermonNoteId: string) => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('personal_notes')
        .select('*')
        .eq('sermon_note_id', sermonNoteId)
        .eq('user_id', user.id)
        .single();

      if (data) {
        setPersonalNote(data.content || '');
        setPersonalNoteId(data.id);
      } else {
        setPersonalNote('');
        setPersonalNoteId(null);
      }
    } catch {
      setPersonalNote('');
      setPersonalNoteId(null);
    }
  }, [user]);

  const openNote = (note: SermonNote) => {
    setSelectedNote(note);
    setViewMode('detail');
    if (isAuthenticated) fetchPersonalNote(note.id);
  };

  const savePersonalNote = async () => {
    if (!user || !selectedNote) return;
    setSavingPersonal(true);
    try {
      if (personalNoteId) {
        await supabase.from('personal_notes').update({
          content: personalNote,
          updated_at: new Date().toISOString(),
        }).eq('id', personalNoteId);
      } else {
        const { data } = await supabase.from('personal_notes').insert({
          user_id: user.id,
          sermon_note_id: selectedNote.id,
          content: personalNote,
        }).select().single();
        if (data) setPersonalNoteId(data.id);
      }
      toast({ title: 'Notes Saved', description: 'Your personal notes have been saved.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setSavingPersonal(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) { setShowAuthModal(true); return; }
    if (!formTitle.trim()) {
      toast({ title: 'Title required', description: 'Please enter a sermon title.' });
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.from('sermon_notes').insert({
        author_id: user?.id,
        title: formTitle.trim(),
        scripture_references: formScriptures.split(',').map(s => s.trim()).filter(Boolean),
        key_points: formKeyPoints.split('\n').map(s => s.trim()).filter(Boolean),
        outline: formOutline.trim(),
        full_content: formContent.trim(),
        service_date: formDate,
      });

      if (error) throw error;
      toast({ title: 'Sermon Notes Created', description: 'Your sermon notes have been published.' });
      setShowCreateForm(false);
      setFormTitle(''); setFormScriptures(''); setFormKeyPoints(''); setFormOutline(''); setFormContent(''); setFormDate(new Date().toISOString().split('T')[0]);
      fetchNotes();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  const deleteNote = async (id: string) => {
    try {
      const { error } = await supabase.from('sermon_notes').delete().eq('id', id);
      if (error) throw error;
      toast({ title: 'Deleted', description: 'Sermon note removed.' });
      if (selectedNote?.id === id) { setSelectedNote(null); setViewMode('library'); }
      fetchNotes();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const downloadNote = (note: SermonNote) => {
    const content = `${note.title}\nDate: ${note.service_date}\n\nScripture References:\n${note.scripture_references.join('\n')}\n\nKey Points:\n${note.key_points.map((p, i) => `${i + 1}. ${p}`).join('\n')}\n\nOutline:\n${note.outline}\n\nContent:\n${note.full_content}${personalNote ? `\n\n--- My Personal Notes ---\n${personalNote}` : ''}`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title.replace(/\s+/g, '_')}_sermon_notes.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Downloaded', description: 'Sermon notes downloaded.' });
  };

  const shareNote = async (note: SermonNote) => {
    const text = `${note.title} - Sermon Notes\nScriptures: ${note.scripture_references.join(', ')}\nKey Points: ${note.key_points.join('; ')}`;
    if (navigator.share) {
      try { await navigator.share({ title: note.title, text }); } catch {}
    } else {
      await navigator.clipboard.writeText(text);
      toast({ title: 'Copied', description: 'Sermon notes copied to clipboard.' });
    }
  };

  const filteredNotes = notes.filter(n => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return n.title.toLowerCase().includes(q) ||
      n.scripture_references.some(s => s.toLowerCase().includes(q)) ||
      n.key_points.some(p => p.toLowerCase().includes(q));
  });

  if (viewMode === 'detail' && selectedNote) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 pb-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Back button */}
          <button onClick={() => { setViewMode('library'); setSelectedNote(null); }} className="flex items-center gap-2 text-gray-400 hover:text-white mb-6 transition-colors">
            <ChevronRight className="w-4 h-4 rotate-180" />
            Back to Library
          </button>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main Content */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-gray-900/60 border border-gray-800/50 rounded-2xl p-6">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h1 className="text-2xl font-bold text-white mb-2">{selectedNote.title}</h1>
                    <div className="flex items-center gap-3 text-sm text-gray-500">
                      <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{new Date(selectedNote.service_date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => downloadNote(selectedNote)} className="p-2 rounded-lg bg-gray-800/60 text-gray-400 hover:text-white transition-colors" title="Download">
                      <Download className="w-4 h-4" />
                    </button>
                    <button onClick={() => shareNote(selectedNote)} className="p-2 rounded-lg bg-gray-800/60 text-gray-400 hover:text-white transition-colors" title="Share">
                      <Share2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Scripture References */}
                {selectedNote.scripture_references.length > 0 && (
                  <div className="mb-6">
                    <h3 className="text-sm font-semibold text-purple-400 uppercase tracking-wider mb-2">Scripture References</h3>
                    <div className="flex flex-wrap gap-2">
                      {selectedNote.scripture_references.map((ref, i) => (
                        <span key={i} className="px-3 py-1.5 rounded-lg bg-purple-500/10 text-purple-300 text-sm border border-purple-500/20">
                          <BookMarked className="w-3.5 h-3.5 inline mr-1.5" />{ref}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Key Points */}
                {selectedNote.key_points.length > 0 && (
                  <div className="mb-6">
                    <h3 className="text-sm font-semibold text-amber-400 uppercase tracking-wider mb-3">Key Points</h3>
                    <div className="space-y-2">
                      {selectedNote.key_points.map((point, i) => (
                        <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-amber-500/5 border border-amber-500/10">
                          <span className="w-6 h-6 rounded-full bg-amber-500/15 text-amber-400 text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
                          <p className="text-sm text-gray-300">{point}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Outline */}
                {selectedNote.outline && (
                  <div className="mb-6">
                    <h3 className="text-sm font-semibold text-cyan-400 uppercase tracking-wider mb-2">Sermon Outline</h3>
                    <div className="p-4 rounded-lg bg-gray-800/40 border border-gray-700/30">
                      <pre className="text-sm text-gray-300 whitespace-pre-wrap font-sans leading-relaxed">{selectedNote.outline}</pre>
                    </div>
                  </div>
                )}

                {/* Full Content */}
                {selectedNote.full_content && (
                  <div>
                    <h3 className="text-sm font-semibold text-emerald-400 uppercase tracking-wider mb-2">Full Notes</h3>
                    <div className="prose prose-invert prose-sm max-w-none">
                      <div className="text-sm text-gray-300 leading-relaxed whitespace-pre-wrap">{selectedNote.full_content}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Personal Notes Sidebar */}
            <div className="space-y-4">
              <div className="bg-gray-900/60 border border-gray-800/50 rounded-2xl p-5 sticky top-24">
                <div className="flex items-center gap-2 mb-4">
                  <StickyNote className="w-5 h-5 text-yellow-400" />
                  <h3 className="text-lg font-semibold text-white">My Notes</h3>
                </div>
                {isAuthenticated ? (
                  <>
                    <textarea
                      value={personalNote}
                      onChange={(e) => setPersonalNote(e.target.value)}
                      placeholder="Take your personal notes here..."
                      rows={12}
                      className="w-full px-4 py-3 bg-gray-800/40 border border-gray-700/30 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50 resize-none mb-3"
                    />
                    <button
                      onClick={savePersonalNote}
                      disabled={savingPersonal}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-semibold hover:shadow-lg disabled:opacity-50"
                    >
                      {savingPersonal ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      {savingPersonal ? 'Saving...' : 'Save Notes'}
                    </button>
                  </>
                ) : (
                  <div className="text-center py-6">
                    <p className="text-sm text-gray-500 mb-3">Sign in to take personal notes</p>
                    <button onClick={() => setShowAuthModal(true)} className="px-4 py-2 rounded-lg bg-purple-500/15 text-purple-400 text-sm font-medium">
                      Sign In
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-br from-indigo-900/40 via-gray-950 to-purple-900/30 border-b border-indigo-500/10">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/25">
                  <BookOpen className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl sm:text-4xl font-bold text-white">Sermon Notes Library</h1>
                  <p className="text-indigo-300/70 text-sm mt-1">Follow along, take notes, and grow in the Word</p>
                </div>
              </div>
            </div>
            {isHost && (
              <button
                onClick={() => {
                  if (!isAuthenticated) { setShowAuthModal(true); return; }
                  setShowCreateForm(true);
                }}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-semibold hover:shadow-lg hover:shadow-indigo-500/25 transition-all"
              >
                <Plus className="w-5 h-5" />
                Upload Sermon Notes
              </button>
            )}
          </div>

          {/* Search */}
          <div className="relative mt-8 max-w-xl">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
            <input
              type="text"
              placeholder="Search sermons, scriptures, topics..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-gray-900/60 border border-gray-800/50 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500/50"
            />
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        {/* Create Form Modal */}
        {showCreateForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-6 border-b border-gray-800/50 sticky top-0 bg-gray-900 z-10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                    <BookOpen className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="text-lg font-semibold text-white">Upload Sermon Notes</h3>
                </div>
                <button onClick={() => setShowCreateForm(false)} className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreate} className="p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Sermon Title *</label>
                    <input type="text" value={formTitle} onChange={(e) => setFormTitle(e.target.value)} placeholder="e.g. Walking in Faith" className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500/50" required />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Service Date</label>
                    <input type="date" value={formDate} onChange={(e) => setFormDate(e.target.value)} className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white focus:outline-none focus:border-indigo-500/50" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Scripture References (comma separated)</label>
                  <input type="text" value={formScriptures} onChange={(e) => setFormScriptures(e.target.value)} placeholder="e.g. Hebrews 11:1, Romans 8:28, Psalm 23" className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500/50" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Key Points (one per line)</label>
                  <textarea value={formKeyPoints} onChange={(e) => setFormKeyPoints(e.target.value)} placeholder="Faith is the substance of things hoped for&#10;God's promises are yes and amen&#10;Trust in the Lord with all your heart" rows={4} className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500/50 resize-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Sermon Outline</label>
                  <textarea value={formOutline} onChange={(e) => setFormOutline(e.target.value)} placeholder="I. Introduction&#10;II. Main Point 1&#10;III. Main Point 2&#10;IV. Conclusion" rows={4} className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500/50 resize-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Full Content / Notes</label>
                  <textarea value={formContent} onChange={(e) => setFormContent(e.target.value)} placeholder="Full sermon notes content..." rows={6} className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500/50 resize-none" />
                </div>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setShowCreateForm(false)} className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 hover:text-white transition-colors">Cancel</button>
                  <button type="submit" disabled={submitting} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-semibold hover:shadow-lg disabled:opacity-50">
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    {submitting ? 'Publishing...' : 'Publish Notes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Notes Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
          </div>
        ) : filteredNotes.length === 0 ? (
          <div className="text-center py-20">
            <BookOpen className="w-16 h-16 text-gray-700 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-400 mb-2">No Sermon Notes Yet</h3>
            <p className="text-gray-500">
              {isHost ? 'Upload your first sermon notes to get started.' : 'Sermon notes will appear here when published by your pastor.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredNotes.map((note) => (
              <div
                key={note.id}
                onClick={() => openNote(note)}
                className="bg-gray-900/60 backdrop-blur-sm border border-gray-800/50 rounded-xl p-5 cursor-pointer hover:border-indigo-500/30 hover:bg-gray-900/80 transition-all group"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 flex items-center justify-center">
                    <BookOpen className="w-5 h-5 text-indigo-400" />
                  </div>
                  <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={(e) => { e.stopPropagation(); downloadNote(note); }} className="p-1.5 rounded-lg bg-gray-800/60 text-gray-400 hover:text-white" title="Download">
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); shareNote(note); }} className="p-1.5 rounded-lg bg-gray-800/60 text-gray-400 hover:text-white" title="Share">
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    {isHost && (
                      <button onClick={(e) => { e.stopPropagation(); deleteNote(note.id); }} className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:text-red-300" title="Delete">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <h3 className="text-lg font-semibold text-white mb-2 group-hover:text-indigo-300 transition-colors">{note.title}</h3>

                <div className="flex items-center gap-2 text-xs text-gray-500 mb-3">
                  <Calendar className="w-3.5 h-3.5" />
                  {new Date(note.service_date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                </div>

                {note.scripture_references.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {note.scripture_references.slice(0, 3).map((ref, i) => (
                      <span key={i} className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-300 text-[11px] border border-purple-500/15">
                        {ref}
                      </span>
                    ))}
                    {note.scripture_references.length > 3 && (
                      <span className="px-2 py-0.5 rounded-md bg-gray-800/60 text-gray-400 text-[11px]">
                        +{note.scripture_references.length - 3} more
                      </span>
                    )}
                  </div>
                )}

                {note.key_points.length > 0 && (
                  <div className="space-y-1.5">
                    {note.key_points.slice(0, 2).map((point, i) => (
                      <p key={i} className="text-xs text-gray-400 flex items-start gap-2">
                        <span className="w-4 h-4 rounded-full bg-amber-500/10 text-amber-400 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
                        <span className="line-clamp-1">{point}</span>
                      </p>
                    ))}
                    {note.key_points.length > 2 && (
                      <p className="text-[11px] text-indigo-400 pl-6">+{note.key_points.length - 2} more points</p>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2 mt-4 pt-3 border-t border-gray-800/50">
                  <Eye className="w-3.5 h-3.5 text-gray-500" />
                  <span className="text-xs text-gray-500">Click to view full notes</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SermonNotes;
