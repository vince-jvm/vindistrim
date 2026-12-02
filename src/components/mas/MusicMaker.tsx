import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Loader2, Music2, Pause, Pencil, Play, RefreshCw, Search, Trash2, WandSparkles, X } from 'lucide-react';
import {
  MUSIC_DURATIONS,
  MUSIC_GENRES,
  MUSIC_LANGUAGES,
  MUSIC_METHODS,
  MUSIC_MOODS,
  MUSIC_PURPOSES,
  validateMusicGenerationInput,
  type MusicGenerationInput,
} from '@/lib/musicMakerValidation';
import {
  createMusicGeneration,
  deleteMusicTrack,
  getMusicTrackAudio,
  getMusicTracks,
  renameMusicTrack,
  type MusicTrack,
} from '@/services/musicMaker';

type FormState = Omit<MusicGenerationInput, 'idempotency_key'> & {
  idempotency_key?: string;
  otherGenre?: string;
  otherLanguage?: string;
};

const initialForm: FormState = {
  title: '',
  method: 'description',
  genre: MUSIC_GENRES[0],
  mood: 'Energetic',
  purpose: 'Business promotion',
  language: 'English',
  duration_seconds: 30,
  description: '',
  lyrics: '',
  brand_name: '',
  mention_brand: false,
};

const inputClass = 'mt-1 w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2.5 text-sm text-white outline-none placeholder:text-gray-500 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20';
const pageSize = 10;

const statusStyles: Record<MusicTrack['status'], string> = {
  queued: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
  processing: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200',
  completed: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
  failed: 'border-red-500/30 bg-red-500/10 text-red-200',
};

const MusicMaker: React.FC = () => {
  const [form, setForm] = useState<FormState>(initialForm);
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [totalTracks, setTotalTracks] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  const [audioLoadingId, setAudioLoadingId] = useState<string | null>(null);
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const submitLock = useRef(false);
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const audioUrlsRef = useRef(audioUrls);
  const trackRequestSequence = useRef(0);

  useEffect(() => {
    audioUrlsRef.current = audioUrls;
  }, [audioUrls]);

  const refreshTracks = useCallback(async () => {
    const sequence = ++trackRequestSequence.current;
    try {
      const result = await getMusicTracks({
        limit: pageSize,
        offset: (page - 1) * pageSize,
        search: searchQuery,
        status: statusFilter,
      });
      if (sequence === trackRequestSequence.current) {
        setTracks(result.data);
        setTotalTracks(result.total);
        setError('');
      }
    } catch (reason) {
      if (sequence === trackRequestSequence.current) {
        setError(reason instanceof Error ? reason.message : 'Could not load the music library.');
      }
    }
  }, [page, searchQuery, statusFilter]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    refreshTracks()
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshTracks]);

  const hasActiveGeneration = tracks.some((track) => track.status === 'queued' || track.status === 'processing');
  useEffect(() => {
    if (!hasActiveGeneration) return;
    const interval = window.setInterval(() => {
      void refreshTracks();
    }, 3000);
    return () => window.clearInterval(interval);
  }, [hasActiveGeneration, refreshTracks]);

  useEffect(() => {
    const hasUnsavedInput = Boolean(
      form.title.trim() || form.description.trim() || form.lyrics.trim() || form.brand_name.trim(),
    );
    if (!hasUnsavedInput) return;
    const warnBeforeLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeave);
    return () => window.removeEventListener('beforeunload', warnBeforeLeave);
  }, [form]);

  useEffect(() => () => {
    Object.values(audioUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError('');
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    setMessage('');
    setError('');
    const payload: MusicGenerationInput = {
      ...form,
      genre: form.genre === 'Other' ? form.otherGenre?.trim() || '' : form.genre,
      language: form.language === 'Other' ? form.otherLanguage?.trim() || '' : form.language,
      duration_seconds: Number(form.duration_seconds),
      description: form.method === 'lyrics' ? '' : form.description,
      lyrics: form.method === 'lyrics' ? form.lyrics : '',
      idempotency_key: requestKey,
    };
    const validationMessage = validateMusicGenerationInput(payload);
    if (validationMessage) {
      setError(validationMessage);
      submitLock.current = false;
      setSubmitting(false);
      return;
    }

    try {
      const track = await createMusicGeneration(payload);
      setRequestKey(crypto.randomUUID());
      setSearch('');
      setSearchQuery('');
      setStatusFilter('all');
      setPage(1);
      setTracks((current) => [track, ...current.filter((item) => item.id !== track.id)]);
      setTotalTracks((current) => current + 1);
      setMessage(track.status === 'completed' ? 'Your music is ready.' : 'Generation queued. This page will update while the music is being created.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Music generation could not be started.');
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const fetchAudio = async (track: MusicTrack) => {
    if (audioUrls[track.id]) return audioUrls[track.id];
    setAudioLoadingId(track.id);
    setError('');
    try {
      const audio = await getMusicTrackAudio(track.id);
      const url = URL.createObjectURL(audio);
      setAudioUrls((current) => ({ ...current, [track.id]: url }));
      return url;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load this audio.');
      return null;
    } finally {
      setAudioLoadingId(null);
    }
  };

  const preview = async (track: MusicTrack) => {
    if (previewTrackId === track.id) {
      setPreviewTrackId(null);
      return;
    }
    const url = await fetchAudio(track);
    if (url) setPreviewTrackId(track.id);
  };

  const download = async (track: MusicTrack) => {
    const url = await fetchAudio(track);
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `${track.title.trim().replace(/[\\/:*?"<>|]/g, '_') || 'music-track'}.mp3`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const saveRename = async (track: MusicTrack) => {
    try {
      const updated = await renameMusicTrack(track.id, editingTitle);
      setTracks((current) => current.map((item) => item.id === track.id ? updated : item));
      setEditingTrackId(null);
      setMessage('Track title updated.');
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update the track title.');
    }
  };

  const removeTrack = async (track: MusicTrack) => {
    if (!window.confirm(`Delete "${track.title}" and its saved audio permanently?`)) return;
    try {
      await deleteMusicTrack(track.id);
      setTracks((current) => current.filter((item) => item.id !== track.id));
      setTotalTracks((current) => Math.max(0, current - 1));
      const nextPageCount = Math.ceil(Math.max(0, totalTracks - 1) / pageSize);
      if (page > Math.max(1, nextPageCount)) setPage(Math.max(1, nextPageCount));
      if (previewTrackId === track.id) setPreviewTrackId(null);
      setAudioUrls((current) => {
        if (current[track.id]) URL.revokeObjectURL(current[track.id]);
        const next = { ...current };
        delete next[track.id];
        return next;
      });
      setMessage('Track deleted.');
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not delete this track.');
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalTracks / pageSize));
  const visibleTracks = tracks;

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearchQuery(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => setPage(1), [searchQuery, statusFilter]);

  const hasInputText = form.method === 'lyrics' ? Boolean(form.lyrics.trim()) : Boolean(form.description.trim());
  const draftHasChanges = Boolean(form.title.trim() || hasInputText || form.brand_name.trim());

  return (
    <main className="min-h-screen bg-gray-950 px-4 pb-12 pt-24 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-cyan-300">VindiStream Admin</p>
            <h1 className="mt-2 flex items-center gap-3 text-3xl font-bold"><Music2 className="h-8 w-8 text-cyan-300" />Music Maker</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-400">Create original promotional songs, jingles, and instrumentals. Generated tracks are saved to your private music library.</p>
          </div>
          <div className="rounded-xl border border-gray-800 bg-gray-900 px-4 py-3 text-sm text-gray-300">
            <span className="font-semibold text-white">Daily limit:</span> 5 generations per administrator
          </div>
        </header>

        {error && <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-100"><X className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span></div>}
        {message && <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-100">{message}</div>}

        <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.9fr)]">
          <form onSubmit={submit} className="space-y-5 rounded-2xl border border-gray-800 bg-gray-900/70 p-5 sm:p-6">
            <div>
              <h2 className="text-xl font-semibold">Create a track</h2>
              <p className="mt-1 text-sm text-gray-400">Your draft stays in this form if a request fails.</p>
            </div>

            <label className="block text-sm font-medium">Track title
              <input className={inputClass} value={form.title} maxLength={120} required onChange={(event) => update('title', event.target.value)} placeholder="e.g. Chanda's Fresh Market Jingle" />
              <span className="mt-1 block text-right text-xs text-gray-500">{form.title.length}/120</span>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">Creation method
                <select className={inputClass} value={form.method} onChange={(event) => update('method', event.target.value as FormState['method'])}>
                  <option value={MUSIC_METHODS[0]}>From a music description</option>
                  <option value={MUSIC_METHODS[1]}>Use supplied lyrics</option>
                  <option value={MUSIC_METHODS[2]}>Instrumental, no vocals</option>
                </select>
              </label>
              <label className="block text-sm font-medium">Genre
                <select className={inputClass} value={form.genre} onChange={(event) => update('genre', event.target.value)}>
                  {MUSIC_GENRES.map((genre) => <option key={genre} value={genre}>{genre}</option>)}
                </select>
              </label>
              {form.genre === 'Other' && <label className="block text-sm font-medium sm:col-span-2">Describe the genre
                <input className={inputClass} value={form.otherGenre || ''} maxLength={100} onChange={(event) => update('otherGenre', event.target.value)} placeholder="e.g. jazz fusion" />
              </label>}
              <label className="block text-sm font-medium">Mood
                <select className={inputClass} value={form.mood} onChange={(event) => update('mood', event.target.value as FormState['mood'])}>
                  {MUSIC_MOODS.map((mood) => <option key={mood}>{mood}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium">Purpose
                <select className={inputClass} value={form.purpose} onChange={(event) => update('purpose', event.target.value as FormState['purpose'])}>
                  {MUSIC_PURPOSES.map((purpose) => <option key={purpose}>{purpose}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium">Vocal language
                <select className={inputClass} value={form.language} onChange={(event) => update('language', event.target.value)}>
                  {MUSIC_LANGUAGES.map((language) => <option key={language}>{language}</option>)}
                </select>
              </label>
              {form.language === 'Other' && <label className="block text-sm font-medium">Other language
                <input className={inputClass} value={form.otherLanguage || ''} maxLength={60} onChange={(event) => update('otherLanguage', event.target.value)} placeholder="Enter language" />
              </label>}
              <label className="block text-sm font-medium">Duration
                <select className={inputClass} value={form.duration_seconds} onChange={(event) => update('duration_seconds', Number(event.target.value))}>
                  {MUSIC_DURATIONS.map((duration) => <option key={duration} value={duration}>{duration} seconds</option>)}
                </select>
              </label>
            </div>
            <p className="text-xs leading-5 text-gray-500">This module offers 30, 60, and 90-second tracks using the self-hosted ACE-Step 1.5 model.</p>

            {form.method === 'lyrics' ? (
              <label className="block text-sm font-medium">Lyrics
                <textarea className={`${inputClass} min-h-40 resize-y`} value={form.lyrics} maxLength={6000} rows={7} onChange={(event) => update('lyrics', event.target.value)} placeholder="Enter original lyrics. Maximum 30 lines and 200 characters per line." />
                <span className="mt-1 block text-xs text-gray-500">Up to 30 lines; each line up to 200 characters. Use only lyrics you have rights to submit.</span>
              </label>
            ) : (
              <label className="block text-sm font-medium">Music description
                <textarea className={`${inputClass} min-h-32 resize-y`} value={form.description} maxLength={4000} rows={5} onChange={(event) => update('description', event.target.value)} placeholder="Describe the style, instruments, tempo, vocal approach, and sound you want." />
                <span className="mt-1 block text-right text-xs text-gray-500">{form.description.length}/4,000</span>
              </label>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium sm:col-span-2">Business, product, or campaign name <span className="font-normal text-gray-500">(optional)</span>
                <input className={inputClass} value={form.brand_name} maxLength={100} onChange={(event) => update('brand_name', event.target.value)} placeholder="Name or slogan to include" />
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-300 sm:col-span-2">
                <input type="checkbox" checked={form.mention_brand} onChange={(event) => update('mention_brand', event.target.checked)} className="h-4 w-4 rounded border-gray-600 bg-gray-800 accent-cyan-400" />
                Ask the vocals to mention this business or campaign name
              </label>
            </div>

            <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-5 text-amber-100/80">
              ACE-Step 1.5 is self-hosted. Review the model, downloaded weights, and dependency licenses before commercial use. Do not prompt with real artist or songwriter names, song titles, album titles, or recognizable copyrighted lyrics.
            </div>

            <button type="submit" disabled={submitting} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-gray-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50">
              {submitting ? <><Loader2 className="h-4 w-4 animate-spin" />Submitting request...</> : <><WandSparkles className="h-4 w-4" />Generate Music</>}
            </button>
            {draftHasChanges && <p className="text-center text-xs text-gray-500">This draft is not saved as a track until you submit it.</p>}
          </form>

          <section className="min-w-0 rounded-2xl border border-gray-800 bg-gray-900/70 p-5 sm:p-6" aria-labelledby="music-library-heading">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="music-library-heading" className="text-xl font-semibold">Your music library</h2>
                <p className="mt-1 text-sm text-gray-400">Private to your administrator account · {totalTracks} {totalTracks === 1 ? 'track' : 'tracks'}</p>
              </div>
              <button type="button" onClick={() => void refreshTracks()} aria-label="Refresh music library" className="rounded-lg border border-gray-700 p-2 text-gray-300 hover:border-cyan-500 hover:text-white">
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_150px]">
              <label className="relative block">
                <span className="sr-only">Search tracks</span>
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                <input className={`${inputClass} mt-0 pl-9`} value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} placeholder="Search track titles" />
              </label>
              <label>
                <span className="sr-only">Filter by status</span>
                <select className={`${inputClass} mt-0`} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="queued">Queued</option>
                  <option value="processing">Processing</option>
                  <option value="completed">Completed</option>
                  <option value="failed">Failed</option>
                </select>
              </label>
            </div>

            {loading ? <div className="flex min-h-40 items-center justify-center text-sm text-gray-400"><Loader2 className="mr-2 h-4 w-4 animate-spin" />Loading tracks...</div>
              : visibleTracks.length === 0 ? <div className="my-5 rounded-xl border border-dashed border-gray-700 px-4 py-12 text-center">
                <Music2 className="mx-auto h-8 w-8 text-gray-600" />
                <p className="mt-3 text-sm font-medium text-gray-300">No tracks found.</p>
                <p className="mt-1 text-xs text-gray-500">Try another title or status filter, or generate a track to start your library.</p>
              </div>
              : <div className="mt-4 divide-y divide-gray-800">
                {visibleTracks.map((track) => (
                  <article key={track.id} className="py-4 first:pt-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {editingTrackId === track.id ? (
                          <div className="flex gap-2">
                            <input aria-label="New track title" className={`${inputClass} mt-0`} value={editingTitle} maxLength={120} onChange={(event) => setEditingTitle(event.target.value)} />
                            <button type="button" onClick={() => void saveRename(track)} aria-label="Save title" className="rounded-lg bg-emerald-600 px-3 text-white hover:bg-emerald-500">Save</button>
                            <button type="button" onClick={() => setEditingTrackId(null)} aria-label="Cancel title edit" className="rounded-lg border border-gray-700 px-3 text-gray-300 hover:text-white"><X className="h-4 w-4" /></button>
                          </div>
                        ) : <h3 className="truncate font-semibold text-white">{track.title}</h3>}
                        <p className="mt-1 text-xs text-gray-400">{track.genre} · {track.purpose} · {track.duration_seconds}s</p>
                        <p className="mt-1 text-xs text-gray-500">{new Date(track.created_at).toLocaleString()}</p>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium capitalize ${statusStyles[track.status]}`}>{track.status}</span>
                    </div>

                    {track.status === 'processing' && <div className="mt-3">
                      <div className="h-1.5 overflow-hidden rounded-full bg-gray-800"><div className="h-full w-1/3 animate-pulse rounded-full bg-cyan-400" /></div>
                      <p className="mt-1 text-xs text-cyan-200">Creating audio with ACE-Step 1.5. Status refreshes automatically.</p>
                    </div>}
                    {track.status === 'queued' && <p className="mt-2 text-xs text-amber-200">Waiting for the generation worker.</p>}
                    {track.status === 'failed' && track.error_message && <p className="mt-2 text-xs text-red-200">{track.error_message}</p>}

                    <div className="mt-3 flex flex-wrap gap-2">
                      {track.status === 'completed' && <>
                        <button type="button" onClick={() => void preview(track)} disabled={audioLoadingId === track.id} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-700 px-3 py-1.5 text-xs text-gray-200 hover:border-cyan-500 hover:text-white disabled:opacity-50">
                          {audioLoadingId === track.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : previewTrackId === track.id ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          {previewTrackId === track.id ? 'Hide preview' : 'Preview'}
                        </button>
                        <button type="button" onClick={() => void download(track)} disabled={audioLoadingId === track.id} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-700 px-3 py-1.5 text-xs text-gray-200 hover:border-cyan-500 hover:text-white disabled:opacity-50"><Download className="h-3.5 w-3.5" />Download</button>
                      </>}
                      {track.status !== 'queued' && track.status !== 'processing' && <button type="button" onClick={() => { setEditingTrackId(track.id); setEditingTitle(track.title); }} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-700 px-3 py-1.5 text-xs text-gray-200 hover:border-cyan-500 hover:text-white"><Pencil className="h-3.5 w-3.5" />Rename</button>}
                      {track.status !== 'queued' && track.status !== 'processing' && <button type="button" onClick={() => void removeTrack(track)} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-700 px-3 py-1.5 text-xs text-red-200 hover:border-red-500"><Trash2 className="h-3.5 w-3.5" />Delete</button>}
                    </div>

                    {previewTrackId === track.id && audioUrls[track.id] && <audio className="mt-3 w-full" controls autoPlay preload="metadata" src={audioUrls[track.id]} aria-label={`Preview ${track.title}`} />}
                  </article>
                ))}
              </div>}

            {totalTracks > pageSize && <div className="mt-4 flex items-center justify-between border-t border-gray-800 pt-4 text-sm">
              <span className="text-gray-400">Page {page} of {totalPages}</span>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="rounded-lg border border-gray-700 px-3 py-1.5 text-gray-300 disabled:opacity-40">Previous</button>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)} className="rounded-lg border border-gray-700 px-3 py-1.5 text-gray-300 disabled:opacity-40">Next</button>
              </div>
            </div>}
          </section>
        </section>
      </div>
    </main>
  );
};

export default MusicMaker;
