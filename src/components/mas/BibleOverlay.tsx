import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import {
  BookOpen, Search, X, ChevronDown, Copy, Check,
  Type, Palette, Eye, EyeOff, Clock,
  Loader2, Star, History, ArrowUp, ArrowDown, Maximize2,
  ChevronRight, Download, RefreshCw, Wifi, WifiOff, Globe
} from 'lucide-react';

// ─── Bible Structure Data ─────────────────────────────────────────────────
const BIBLE_BOOKS = [
  { name: 'Genesis', chapters: 50 }, { name: 'Exodus', chapters: 40 }, { name: 'Leviticus', chapters: 27 },
  { name: 'Numbers', chapters: 36 }, { name: 'Deuteronomy', chapters: 34 }, { name: 'Joshua', chapters: 24 },
  { name: 'Judges', chapters: 21 }, { name: 'Ruth', chapters: 4 }, { name: '1 Samuel', chapters: 31 },
  { name: '2 Samuel', chapters: 24 }, { name: '1 Kings', chapters: 22 }, { name: '2 Kings', chapters: 25 },
  { name: '1 Chronicles', chapters: 29 }, { name: '2 Chronicles', chapters: 36 }, { name: 'Ezra', chapters: 10 },
  { name: 'Nehemiah', chapters: 13 }, { name: 'Esther', chapters: 10 }, { name: 'Job', chapters: 42 },
  { name: 'Psalms', chapters: 150 }, { name: 'Proverbs', chapters: 31 }, { name: 'Ecclesiastes', chapters: 12 },
  { name: 'Song of Solomon', chapters: 8 }, { name: 'Isaiah', chapters: 66 }, { name: 'Jeremiah', chapters: 52 },
  { name: 'Lamentations', chapters: 5 }, { name: 'Ezekiel', chapters: 48 }, { name: 'Daniel', chapters: 12 },
  { name: 'Hosea', chapters: 14 }, { name: 'Joel', chapters: 3 }, { name: 'Amos', chapters: 9 },
  { name: 'Obadiah', chapters: 1 }, { name: 'Jonah', chapters: 4 }, { name: 'Micah', chapters: 7 },
  { name: 'Nahum', chapters: 3 }, { name: 'Habakkuk', chapters: 3 }, { name: 'Zephaniah', chapters: 3 },
  { name: 'Haggai', chapters: 2 }, { name: 'Zechariah', chapters: 14 }, { name: 'Malachi', chapters: 4 },
  { name: 'Matthew', chapters: 28 }, { name: 'Mark', chapters: 16 }, { name: 'Luke', chapters: 24 },
  { name: 'John', chapters: 21 }, { name: 'Acts', chapters: 28 }, { name: 'Romans', chapters: 16 },
  { name: '1 Corinthians', chapters: 16 }, { name: '2 Corinthians', chapters: 13 }, { name: 'Galatians', chapters: 6 },
  { name: 'Ephesians', chapters: 6 }, { name: 'Philippians', chapters: 4 }, { name: 'Colossians', chapters: 4 },
  { name: '1 Thessalonians', chapters: 5 }, { name: '2 Thessalonians', chapters: 3 }, { name: '1 Timothy', chapters: 6 },
  { name: '2 Timothy', chapters: 4 }, { name: 'Titus', chapters: 3 }, { name: 'Philemon', chapters: 1 },
  { name: 'Hebrews', chapters: 13 }, { name: 'James', chapters: 5 }, { name: '1 Peter', chapters: 5 },
  { name: '2 Peter', chapters: 3 }, { name: '1 John', chapters: 5 }, { name: '2 John', chapters: 1 },
  { name: '3 John', chapters: 1 }, { name: 'Jude', chapters: 1 }, { name: 'Revelation', chapters: 22 },
];

const BIBLE_VERSIONS = [
  { id: 'KJV', label: 'King James Version', short: 'KJV' },
  { id: 'NIV', label: 'New International Version', short: 'NIV' },
  { id: 'ESV', label: 'English Standard Version', short: 'ESV' },
];

const POPULAR_VERSES = [
  { ref: 'John 3:16', book: 'John', chapter: 3, verse: 1, text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
  { ref: 'Psalm 23:1', book: 'Psalms', chapter: 23, verse: 1, text: 'The LORD is my shepherd; I shall not want.' },
  { ref: 'Philippians 4:13', book: 'Philippians', chapter: 4, verse: 13, text: 'I can do all things through Christ which strengtheneth me.' },
  { ref: 'Romans 8:28', book: 'Romans', chapter: 8, verse: 28, text: 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.' },
  { ref: 'Isaiah 40:31', book: 'Isaiah', chapter: 40, verse: 31, text: 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.' },
  { ref: 'Jeremiah 29:11', book: 'Jeremiah', chapter: 29, verse: 11, text: 'For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.' },
  { ref: 'Proverbs 3:5-6', book: 'Proverbs', chapter: 3, verse: 5, text: 'Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths.' },
  { ref: 'Matthew 11:28', book: 'Matthew', chapter: 11, verse: 28, text: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.' },
  { ref: 'Psalm 46:1', book: 'Psalms', chapter: 46, verse: 1, text: 'God is our refuge and strength, a very present help in trouble.' },
  { ref: 'Isaiah 41:10', book: 'Isaiah', chapter: 41, verse: 10, text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee.' },
  { ref: 'Hebrews 11:1', book: 'Hebrews', chapter: 11, verse: 1, text: 'Now faith is the substance of things hoped for, the evidence of things not seen.' },
  { ref: 'Joshua 1:9', book: 'Joshua', chapter: 1, verse: 9, text: 'Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.' },
  { ref: 'Galatians 5:22-23', book: 'Galatians', chapter: 5, verse: 22, text: 'But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith, Meekness, temperance: against such there is no law.' },
  { ref: 'Ephesians 2:8-9', book: 'Ephesians', chapter: 2, verse: 8, text: 'For by grace are ye saved through faith; and that not of yourselves: it is the gift of God: Not of works, lest any man should boast.' },
  { ref: 'Psalm 119:105', book: 'Psalms', chapter: 119, verse: 105, text: 'Thy word is a lamp unto my feet, and a light unto my path.' },
  { ref: 'Romans 12:2', book: 'Romans', chapter: 12, verse: 2, text: 'And be not conformed to this world: but be ye transformed by the renewing of your mind, that ye may prove what is that good, and acceptable, and perfect, will of God.' },
  { ref: 'Revelation 21:4', book: 'Revelation', chapter: 21, verse: 4, text: 'And God shall wipe away all tears from their eyes; and there shall be no more death, neither sorrow, nor crying, neither shall there be any more pain.' },
  { ref: 'Psalm 139:14', book: 'Psalms', chapter: 139, verse: 14, text: 'I will praise thee; for I am fearfully and wonderfully made: marvellous are thy works; and that my soul knoweth right well.' },
  { ref: '2 Timothy 1:7', book: '2 Timothy', chapter: 1, verse: 7, text: 'For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind.' },
  { ref: 'Matthew 6:33', book: 'Matthew', chapter: 6, verse: 33, text: 'But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you.' },
];

const DISPLAY_THEMES = [
  { id: 'classic', label: 'Classic', bg: 'from-amber-900/95 to-yellow-900/95', accent: 'bg-amber-400', text: 'text-amber-50' },
  { id: 'dark', label: 'Dark', bg: 'from-gray-900/95 to-gray-800/95', accent: 'bg-white', text: 'text-white' },
  { id: 'royal', label: 'Royal', bg: 'from-purple-900/95 to-indigo-900/95', accent: 'bg-purple-400', text: 'text-purple-50' },
  { id: 'nature', label: 'Nature', bg: 'from-emerald-900/95 to-teal-900/95', accent: 'bg-emerald-400', text: 'text-emerald-50' },
  { id: 'fire', label: 'Fire', bg: 'from-red-900/95 to-orange-900/95', accent: 'bg-orange-400', text: 'text-orange-50' },
];

const FONT_SIZES = [
  { id: 'sm', label: 'Small', class: 'text-sm' },
  { id: 'md', label: 'Medium', class: 'text-base' },
  { id: 'lg', label: 'Large', class: 'text-lg' },
  { id: 'xl', label: 'Extra Large', class: 'text-xl' },
];

// ─── Local Cache Manager ──────────────────────────────────────────────────
const CACHE_KEY = 'bible_verse_cache';
const CACHE_MAX = 500;

interface CachedVerse {
  text: string;
  reference: string;
  copyright?: string;
}

interface SavedVerse {
  ref: string;
  text: string;
  version: string;
  copyright?: string;
}

function getCachedVerse(key: string): CachedVerse | null {
  try {
    const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    return cache[key] || null;
  } catch (error) {
    console.warn('Could not read the cached Bible passage:', error);
    return null;
  }
}

function setCachedVerse(key: string, data: CachedVerse) {
  try {
    const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    cache[key] = data;
    const keys = Object.keys(cache);
    if (keys.length > CACHE_MAX) {
      keys.slice(0, keys.length - CACHE_MAX).forEach(k => delete cache[k]);
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch (error) {
    console.warn('Could not save the cached Bible passage:', error);
  }
}

async function getPassageError(error: unknown): Promise<string> {
  const response = error && typeof error === 'object' && 'context' in error
    ? error.context
    : null;
  if (response instanceof Response) {
    try {
      const body = await response.clone().json();
      if (typeof body?.error === 'string') return body.error;
    } catch {
      // Use the function error when the response has no JSON error body.
    }
  }
  return error instanceof Error ? error.message : 'Could not fetch this scripture passage.';
}

// ─── Display Overlay Component ─────────────────────────────────────────────
interface BibleOverlayProps {
  isVisible: boolean;
  verseRef: string;
  verseText: string;
  copyright?: string;
  theme?: string;
  fontSize?: string;
  position?: 'bottom' | 'center' | 'top';
  version?: string;
}

export const BibleVerseOverlay: React.FC<BibleOverlayProps> = ({
  isVisible, verseRef, verseText, copyright, theme = 'classic', fontSize = 'md', position = 'bottom', version = 'KJV',
}) => {
  if (!isVisible || !verseText) return null;
  const themeConfig = DISPLAY_THEMES.find(t => t.id === theme) || DISPLAY_THEMES[0];
  const fontConfig = FONT_SIZES.find(f => f.id === fontSize) || FONT_SIZES[1];
  const positionClass = position === 'top' ? 'top-2 sm:top-3 md:top-4 left-1 sm:left-2 md:left-4 right-1 sm:right-2 md:right-4 px-2 sm:px-3 md:px-4' : position === 'center' ? 'top-1/2 left-1 sm:left-2 md:left-4 right-1 sm:right-2 md:right-4 px-2 sm:px-3 md:px-4 -translate-y-1/2' : 'bottom-2 sm:bottom-3 md:bottom-4 left-1 sm:left-2 md:left-4 right-1 sm:right-2 md:right-4 px-2 sm:px-3 md:px-4';

  return (
    <div className={`absolute ${positionClass} z-30 pointer-events-none select-none animate-in fade-in slide-in-from-left duration-700`}>
      <div className="flex items-stretch rounded-lg sm:rounded-xl overflow-hidden shadow-2xl shadow-black/50 backdrop-blur-md border border-white/10 max-w-[90vw] sm:max-w-xl md:max-w-3xl mx-auto">
        <div className={`w-1 sm:w-1.5 md:w-2 ${themeConfig.accent} flex-shrink-0`} />
        <div className={`flex-1 px-2 sm:px-4 md:px-6 py-2 sm:py-3 md:py-4 bg-gradient-to-r ${themeConfig.bg}`}>
          <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 mb-1 sm:mb-1.5 md:mb-2">
            <BookOpen className="w-3 sm:w-3.5 md:w-4 h-3 sm:h-3.5 md:h-4 text-amber-300 flex-shrink-0" />
            <span className="px-1.5 sm:px-2 py-0.25 sm:py-0.5 rounded text-[8px] sm:text-[9px] md:text-[10px] font-bold bg-amber-500/30 text-amber-200 uppercase tracking-wider">Scripture</span>
            <span className="text-[9px] sm:text-xs md:text-xs font-bold text-amber-300 tracking-wide truncate">{verseRef}</span>
          </div>
          <p className={`${fontConfig.class} text-xs sm:text-sm md:text-base font-serif ${themeConfig.text} leading-relaxed italic line-clamp-3 sm:line-clamp-none`}>
            "{verseText}"
          </p>
          <div className="flex items-center justify-end mt-1 sm:mt-1.5 md:mt-2">
            <span className="text-[8px] sm:text-[9px] md:text-[10px] font-bold text-gray-400 tracking-wider">{version}</span>
          </div>
          {copyright && (
            <p className="mt-1 text-[7px] sm:text-[8px] text-gray-400/80 leading-tight">{copyright}</p>
          )}
        </div>
      </div>
    </div>
  );
};

// ─── Bible Control Panel ───────────────────────────────────────────────────
interface BibleControlPanelProps {
  onShowVerse: (ref: string, text: string, version: string, copyright?: string) => void;
  onHideVerse: () => void;
  isShowing: boolean;
  currentRef: string;
  currentText: string;
  currentVersion: string;
  currentCopyright?: string;
  theme: string;
  onThemeChange: (theme: string) => void;
  fontSize: string;
  onFontSizeChange: (size: string) => void;
  position: string;
  onPositionChange: (pos: string) => void;
}

export const BibleControlPanel: React.FC<BibleControlPanelProps> = ({
  onShowVerse, onHideVerse, isShowing, currentRef, currentText, currentVersion, currentCopyright,
  theme, onThemeChange, fontSize, onFontSizeChange, position, onPositionChange,
}) => {
  const [activeTab, setActiveTab] = useState<'browse' | 'popular' | 'search' | 'custom'>('browse');
  const [selectedBook, setSelectedBook] = useState('John');
  const [selectedChapter, setSelectedChapter] = useState(3);
  const [selectedVerse, setSelectedVerse] = useState(16);
  const [selectedEndVerse, setSelectedEndVerse] = useState<number | null>(null);
  const [selectedVersion, setSelectedVersion] = useState('KJV');
  const [fetchedText, setFetchedText] = useState('');
  const [fetchedRef, setFetchedRef] = useState('');
  const [fetchedCopyright, setFetchedCopyright] = useState('');
  const [fetchError, setFetchError] = useState('');
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [customRef, setCustomRef] = useState('');
  const [customText, setCustomText] = useState('');
  const [favorites, setFavorites] = useState<SavedVerse[]>([]);
  const [recentVerses, setRecentVerses] = useState<SavedVerse[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [showBookDropdown, setShowBookDropdown] = useState(false);
  const [bookSearch, setBookSearch] = useState('');
  const [isOnline, setIsOnline] = useState(true);
  const [showVersionDropdown, setShowVersionDropdown] = useState(false);

  const currentBookData = useMemo(() => BIBLE_BOOKS.find(b => b.name === selectedBook), [selectedBook]);
  const chapterCount = currentBookData?.chapters || 1;

  useEffect(() => {
    try {
      const saved = localStorage.getItem('bible_favorites_v2');
      if (saved) setFavorites(JSON.parse(saved));
      const recent = localStorage.getItem('bible_recent_v2');
      if (recent) setRecentVerses(JSON.parse(recent));
    } catch (error) {
      console.warn('Could not load saved Bible passages:', error);
    }
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => { window.removeEventListener('online', handleOnline); window.removeEventListener('offline', handleOffline); };
  }, []);

  const saveFavorite = (ref: string, text: string, version: string, copyright = '') => {
    const updated = [{ ref, text, version, copyright }, ...favorites.filter(f => f.ref !== ref || f.version !== version)].slice(0, 30);
    setFavorites(updated);
    localStorage.setItem('bible_favorites_v2', JSON.stringify(updated));
  };

  const removeFavorite = (ref: string, version: string) => {
    const updated = favorites.filter(f => !(f.ref === ref && f.version === version));
    setFavorites(updated);
    localStorage.setItem('bible_favorites_v2', JSON.stringify(updated));
  };

  const addRecent = (ref: string, text: string, version: string, copyright = '') => {
    const recent = [{ ref, text, version, copyright }, ...recentVerses.filter(r => !(r.ref === ref && r.version === version))].slice(0, 15);
    setRecentVerses(recent);
    localStorage.setItem('bible_recent_v2', JSON.stringify(recent));
  };

  const fetchVerse = useCallback(async () => {
    const cacheKey = `${selectedVersion}:${selectedBook}:${selectedChapter}:${selectedVerse}${selectedEndVerse ? `-${selectedEndVerse}` : ''}`;
    const cached = getCachedVerse(cacheKey);
    if (cached) {
      setFetchedText(cached.text);
      setFetchedRef(cached.reference);
      setFetchedCopyright(cached.copyright || '');
      setFetchError('');
      return;
    }

    setLoading(true);
    setFetchError('');
    try {
      const { data, error } = await supabase.functions.invoke('fetch-bible-verse', {
        body: {
          book: selectedBook,
          chapter: selectedChapter,
          verse: selectedVerse,
          endVerse: selectedEndVerse,
          version: selectedVersion,
          action: 'verse',
        },
      });

      if (error) throw error;
      if (data?.success && data.text) {
        setFetchedText(data.text);
        const reference = data.reference || `${selectedBook} ${selectedChapter}:${selectedVerse}${selectedEndVerse ? `-${selectedEndVerse}` : ''}`;
        const copyright = typeof data.copyright === 'string' ? data.copyright : '';
        setFetchedRef(reference);
        setFetchedCopyright(copyright);
        setCachedVerse(cacheKey, { text: data.text, reference, copyright });
      } else {
        setFetchedText('');
        setFetchedRef('');
        setFetchedCopyright('');
        setFetchError(data?.error || 'No scripture was found for that reference.');
      }
    } catch (err) {
      console.error('Fetch verse error:', err);
      setFetchedText('');
      setFetchedRef('');
      setFetchedCopyright('');
      setFetchError(await getPassageError(err));
    } finally {
      setLoading(false);
    }
  }, [selectedBook, selectedChapter, selectedVerse, selectedEndVerse, selectedVersion]);

  const fetchReference = async () => {
    const reference = searchQuery.trim();
    if (!reference) {
      setFetchError('Enter a Bible reference, such as John 3:16.');
      return;
    }
    const cacheKey = `${selectedVersion}:ref:${reference.toLowerCase()}`;
    const cached = getCachedVerse(cacheKey);
    if (cached) {
      setFetchedText(cached.text);
      setFetchedRef(cached.reference);
      setFetchedCopyright(cached.copyright || '');
      setFetchError('');
      return;
    }

    setLoading(true);
    setFetchError('');
    try {
      const { data, error } = await supabase.functions.invoke('fetch-bible-verse', {
        body: { reference, version: selectedVersion, action: 'reference' },
      });
      if (error) throw error;
      if (!data?.success || !data.text) {
        throw new Error(data?.error || 'No scripture was found for that reference.');
      }
      const result = {
        text: data.text as string,
        reference: (data.reference || reference) as string,
        copyright: typeof data.copyright === 'string' ? data.copyright : '',
      };
      setFetchedText(result.text);
      setFetchedRef(result.reference);
      setFetchedCopyright(result.copyright);
      setCachedVerse(cacheKey, result);
    } catch (error: unknown) {
      console.error('Bible reference lookup error:', error);
      setFetchedText('');
      setFetchedRef('');
      setFetchedCopyright('');
      setFetchError(await getPassageError(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'browse') {
      const timer = setTimeout(fetchVerse, 300);
      return () => clearTimeout(timer);
    }
  }, [activeTab, fetchVerse]);

  const handleShowFetchedVerse = () => {
    if (fetchedText) {
      const ref = fetchedRef || `${selectedBook} ${selectedChapter}:${selectedVerse}${selectedEndVerse ? `-${selectedEndVerse}` : ''}`;
      onShowVerse(ref, fetchedText, selectedVersion, fetchedCopyright);
      addRecent(ref, fetchedText, selectedVersion, fetchedCopyright);
    }
  };

  const handleShowVerse = (ref: string, text: string, version = selectedVersion, copyright = '') => {
    onShowVerse(ref, text, version, copyright);
    addRecent(ref, text, version, copyright);
  };

  const filteredBooks = bookSearch
    ? BIBLE_BOOKS.filter(b => b.name.toLowerCase().includes(bookSearch.toLowerCase()))
    : BIBLE_BOOKS;

  return (
    <div className="space-y-3">
      {/* Currently Showing */}
      {isShowing && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5"><Eye className="w-3 h-3" /> Displaying on Screen</span>
            <button onClick={onHideVerse} className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/15 text-red-400 hover:bg-red-500/25 transition-colors">Hide</button>
          </div>
          <p className="text-xs text-amber-300 font-bold">{currentRef}</p>
          <p className="text-[9px] text-gray-500 font-bold mt-0.5">{currentVersion}</p>
          <p className="text-[11px] text-gray-300 italic line-clamp-2 mt-0.5">"{currentText}"</p>
          {currentCopyright && <p className="text-[8px] text-gray-500 mt-1">{currentCopyright}</p>}
        </div>
      )}

      {/* Version Selector + Online Status */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <button onClick={() => setShowVersionDropdown(!showVersionDropdown)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-gray-800/60 border border-gray-700/50 text-white text-xs font-medium hover:border-amber-500/30 transition-colors">
            <div className="flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 text-amber-400" />
              <span>{BIBLE_VERSIONS.find(v => v.id === selectedVersion)?.label || 'KJV'}</span>
            </div>
            <ChevronDown className={`w-3.5 h-3.5 text-gray-500 transition-transform ${showVersionDropdown ? 'rotate-180' : ''}`} />
          </button>
          {showVersionDropdown && (
            <div className="absolute z-20 top-full left-0 right-0 mt-1 rounded-lg bg-gray-800 border border-gray-700/50 shadow-xl overflow-hidden">
              {BIBLE_VERSIONS.map(v => (
                <button key={v.id} onClick={() => { setSelectedVersion(v.id); setShowVersionDropdown(false); }}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-left text-xs transition-colors ${selectedVersion === v.id ? 'bg-amber-500/15 text-amber-400' : 'text-gray-300 hover:bg-gray-700/50'}`}>
                  <span className="font-bold w-10">{v.short}</span>
                  <span className="text-gray-500">{v.label}</span>
                  {selectedVersion === v.id && <Check className="w-3 h-3 text-amber-400 ml-auto" />}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className={`flex items-center gap-1 px-2 py-2 rounded-lg text-[10px] font-medium ${isOnline ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
          {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          {isOnline ? 'Online' : 'Offline'}
        </div>
      </div>

      {/* Tab Selector */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-gray-800/50">
          {(['browse', 'popular', 'search', 'custom'] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`px-2.5 py-1.5 rounded-md text-[10px] font-medium transition-all ${activeTab === tab ? 'bg-amber-500/15 text-amber-400' : 'text-gray-500 hover:text-gray-300'}`}>
              {tab === 'browse' ? 'Browse' : tab === 'popular' ? 'Quick' : tab === 'search' ? 'Search' : 'Custom'}
            </button>
          ))}
        </div>
        <button onClick={() => setShowSettings(!showSettings)}
          className={`p-1.5 rounded-lg transition-colors ${showSettings ? 'bg-amber-500/15 text-amber-400' : 'text-gray-500 hover:text-gray-300'}`}>
          <Palette className="w-4 h-4" />
        </button>
      </div>

      {/* Display Settings */}
      {showSettings && (
        <div className="p-3 rounded-xl bg-gray-800/50 border border-gray-700/50 space-y-3">
          <div>
            <label className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1.5">Theme</label>
            <div className="flex gap-1.5">
              {DISPLAY_THEMES.map(t => (
                <button key={t.id} onClick={() => onThemeChange(t.id)}
                  className={`flex-1 px-2 py-1.5 rounded-lg text-[10px] font-medium transition-all ${theme === t.id ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30' : 'bg-gray-800 text-gray-400 border border-gray-700/50 hover:text-white'}`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1.5">Font Size</label>
            <div className="flex gap-1.5">
              {FONT_SIZES.map(f => (
                <button key={f.id} onClick={() => onFontSizeChange(f.id)}
                  className={`flex-1 px-2 py-1.5 rounded-lg text-[10px] font-medium transition-all ${fontSize === f.id ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30' : 'bg-gray-800 text-gray-400 border border-gray-700/50 hover:text-white'}`}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1.5">Position</label>
            <div className="flex gap-1.5">
              {[{ id: 'top', label: 'Top', icon: <ArrowUp className="w-3 h-3" /> }, { id: 'center', label: 'Center', icon: <Maximize2 className="w-3 h-3" /> }, { id: 'bottom', label: 'Bottom', icon: <ArrowDown className="w-3 h-3" /> }].map(p => (
                <button key={p.id} onClick={() => onPositionChange(p.id)}
                  className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-medium transition-all ${position === p.id ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30' : 'bg-gray-800 text-gray-400 border border-gray-700/50 hover:text-white'}`}>
                  {p.icon} {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─── BROWSE TAB: Book/Chapter/Verse Selectors ─── */}
      {activeTab === 'browse' && (
        <div className="space-y-3">
          {/* Book Selector */}
          <div className="relative">
            <label className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Book</label>
            <button onClick={() => setShowBookDropdown(!showBookDropdown)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-gray-800/60 border border-gray-700/50 text-white text-xs font-medium hover:border-amber-500/30 transition-colors">
              <span>{selectedBook}</span>
              <ChevronDown className={`w-3.5 h-3.5 text-gray-500 transition-transform ${showBookDropdown ? 'rotate-180' : ''}`} />
            </button>
            {showBookDropdown && (
              <div className="absolute z-20 top-full left-0 right-0 mt-1 rounded-lg bg-gray-800 border border-gray-700/50 shadow-xl max-h-60 overflow-hidden flex flex-col">
                <div className="p-2 border-b border-gray-700/50">
                  <input type="text" value={bookSearch} onChange={e => setBookSearch(e.target.value)} placeholder="Search books..."
                    className="w-full px-2.5 py-1.5 rounded-md bg-gray-900/60 border border-gray-700/50 text-white text-xs placeholder-gray-500 focus:outline-none focus:border-amber-500/50" autoFocus />
                </div>
                <div className="overflow-y-auto flex-1" style={{ scrollbarWidth: 'thin' }}>
                  {filteredBooks.map((book, i) => (
                    <button key={book.name} onClick={() => { setSelectedBook(book.name); setSelectedChapter(1); setSelectedVerse(1); setSelectedEndVerse(null); setShowBookDropdown(false); setBookSearch(''); }}
                      className={`w-full flex items-center justify-between px-3 py-1.5 text-left text-xs transition-colors ${selectedBook === book.name ? 'bg-amber-500/15 text-amber-400' : 'text-gray-300 hover:bg-gray-700/50'}`}>
                      <span className="flex items-center gap-2">
                        <span className="text-gray-600 w-5 text-right">{i + 1}.</span>
                        <span>{book.name}</span>
                      </span>
                      <span className="text-[10px] text-gray-600">{book.chapters} ch</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Chapter & Verse Selectors */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Chapter</label>
              <select value={selectedChapter} onChange={e => { setSelectedChapter(Number(e.target.value)); setSelectedVerse(1); setSelectedEndVerse(null); }}
                className="w-full px-2 py-2 rounded-lg bg-gray-800/60 border border-gray-700/50 text-white text-xs focus:outline-none focus:border-amber-500/50 [color-scheme:dark]">
                {Array.from({ length: chapterCount }, (_, i) => i + 1).map(n => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Verse</label>
              <input type="number" min={1} max={200} value={selectedVerse}
                onChange={e => setSelectedVerse(Math.max(1, Number(e.target.value)))}
                className="w-full px-2 py-2 rounded-lg bg-gray-800/60 border border-gray-700/50 text-white text-xs focus:outline-none focus:border-amber-500/50 [color-scheme:dark]" />
            </div>
            <div>
              <label className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">End (opt)</label>
              <input type="number" min={0} max={200} value={selectedEndVerse || ''}
                onChange={e => setSelectedEndVerse(e.target.value ? Number(e.target.value) : null)}
                placeholder="—"
                className="w-full px-2 py-2 rounded-lg bg-gray-800/60 border border-gray-700/50 text-white text-xs placeholder-gray-600 focus:outline-none focus:border-amber-500/50 [color-scheme:dark]" />
            </div>
          </div>

          {/* Fetch Button */}
          <button onClick={fetchVerse} disabled={loading}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold hover:bg-amber-500/20 transition-colors disabled:opacity-50">
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {loading ? 'Fetching...' : 'Fetch Scripture'}
          </button>
          {fetchError && <p role="alert" className="text-xs text-rose-300">{fetchError}</p>}

          {/* Fetched Verse Preview */}
          {fetchedText && (
            <div className="p-3 rounded-xl bg-gray-800/40 border border-gray-700/30">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-amber-400">{fetchedRef}</span>
                <span className="text-[9px] text-gray-500 font-bold">{selectedVersion}</span>
              </div>
              <p className="text-[11px] text-gray-300 italic leading-relaxed">"{fetchedText}"</p>
              {fetchedCopyright && <p className="text-[9px] text-gray-500 mt-1">{fetchedCopyright}</p>}
              <div className="flex gap-2 mt-2">
                <button onClick={handleShowFetchedVerse}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 text-white text-[10px] font-semibold hover:shadow-lg transition-all">
                  <Eye className="w-3 h-3" /> Show on Screen
                </button>
                <button onClick={() => saveFavorite(fetchedRef, fetchedText, selectedVersion, fetchedCopyright)}
                  className="px-3 py-1.5 rounded-lg bg-gray-800 text-gray-400 hover:text-amber-400 text-[10px] transition-colors">
                  <Star className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── SEARCH TAB ─── */}
      {activeTab === 'search' && (
        <div className="space-y-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') void fetchReference(); }}
              placeholder="Find a reference (e.g. John 3:16 or Psalm 23:1-4)"
              className="w-full pl-9 pr-8 py-2 rounded-lg bg-gray-800/60 border border-gray-700/50 text-white text-xs placeholder-gray-500 focus:outline-none focus:border-amber-500/50"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            onClick={() => void fetchReference()}
            disabled={loading || !searchQuery.trim()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold hover:bg-amber-500/20 transition-colors disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            {loading ? 'Fetching...' : `Fetch ${selectedVersion} Reference`}
          </button>
          {fetchError && <p role="alert" className="text-xs text-rose-300">{fetchError}</p>}
          {fetchedText && fetchedRef && (
            <div className="p-3 rounded-xl bg-gray-800/40 border border-gray-700/30">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-amber-400">{fetchedRef}</span>
                <span className="text-[9px] text-gray-500 font-bold">{selectedVersion}</span>
              </div>
              <p className="text-[11px] text-gray-300 italic leading-relaxed">"{fetchedText}"</p>
              {fetchedCopyright && <p className="text-[9px] text-gray-500 mt-1">{fetchedCopyright}</p>}
              <button
                onClick={handleShowFetchedVerse}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 mt-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 text-white text-[10px] font-semibold hover:shadow-lg transition-all"
              >
                <Eye className="w-3 h-3" /> Show on Screen
              </button>
            </div>
          )}
        </div>
      )}

      {/* ─── CUSTOM TAB ─── */}
      {activeTab === 'custom' && (
        <div className="space-y-2">
          <input type="text" value={customRef} onChange={e => setCustomRef(e.target.value)} placeholder="Reference (e.g. John 3:16)"
            className="w-full px-3 py-2 rounded-lg bg-gray-800/60 border border-gray-700/50 text-white text-xs placeholder-gray-500 focus:outline-none focus:border-amber-500/50" />
          <textarea value={customText} onChange={e => setCustomText(e.target.value)} placeholder="Enter the verse text..." rows={3}
            className="w-full px-3 py-2 rounded-lg bg-gray-800/60 border border-gray-700/50 text-white text-xs placeholder-gray-500 focus:outline-none focus:border-amber-500/50 resize-none" />
          <div className="flex gap-2">
            <button onClick={() => { if (customRef.trim() && customText.trim()) handleShowVerse(customRef.trim(), customText.trim()); }}
              disabled={!customRef.trim() || !customText.trim()}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 text-white text-xs font-semibold disabled:opacity-50 hover:shadow-lg transition-all">
              <Eye className="w-3 h-3" /> Show on Screen
            </button>
            <button onClick={() => { if (customRef.trim() && customText.trim()) saveFavorite(customRef.trim(), customText.trim(), 'Custom'); }}
              disabled={!customRef.trim() || !customText.trim()}
              className="px-3 py-2 rounded-lg bg-gray-800 text-gray-400 hover:text-amber-400 text-xs disabled:opacity-50 transition-colors">
              <Star className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* ─── Verse List ─── */}
      <div className="max-h-[280px] overflow-y-auto space-y-1 pr-1" style={{ scrollbarWidth: 'thin' }}>
        {/* Recent */}
        {(activeTab === 'popular' || activeTab === 'search') && recentVerses.length > 0 && (
          <>
            <div className="flex items-center gap-1.5 px-1 py-1">
              <History className="w-3 h-3 text-gray-500" />
              <span className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Recent</span>
            </div>
            {recentVerses.slice(0, 3).map(v => (
              <VerseItem key={`r-${v.ref}-${v.version}`} verseRef={v.ref} verseText={v.text} version={v.version}
                isActive={isShowing && currentRef === v.ref}
                onShow={() => handleShowVerse(v.ref, v.text, v.version, v.copyright)}
                isFavorite={favorites.some(f => f.ref === v.ref && f.version === v.version)}
                onToggleFavorite={() => favorites.some(f => f.ref === v.ref && f.version === v.version) ? removeFavorite(v.ref, v.version) : saveFavorite(v.ref, v.text, v.version, v.copyright)} />
            ))}
            <div className="border-t border-gray-800/50 my-1.5" />
          </>
        )}

        {/* Favorites */}
        {(activeTab === 'popular' || activeTab === 'search') && favorites.length > 0 && (
          <>
            <div className="flex items-center gap-1.5 px-1 py-1">
              <Star className="w-3 h-3 text-amber-400" />
              <span className="text-[10px] text-amber-400 uppercase tracking-wider font-semibold">Favorites ({favorites.length})</span>
            </div>
            {favorites.map(v => (
              <VerseItem key={`f-${v.ref}-${v.version}`} verseRef={v.ref} verseText={v.text} version={v.version}
                isActive={isShowing && currentRef === v.ref}
                onShow={() => handleShowVerse(v.ref, v.text, v.version, v.copyright)}
                isFavorite={true}
                onToggleFavorite={() => removeFavorite(v.ref, v.version)} />
            ))}
            <div className="border-t border-gray-800/50 my-1.5" />
          </>
        )}

        {/* Popular / Search Results */}
        {activeTab === 'popular' && (
          <>
            <div className="flex items-center gap-1.5 px-1 py-1">
              <BookOpen className="w-3 h-3 text-gray-500" />
              <span className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Popular Verses (KJV)</span>
            </div>
            {POPULAR_VERSES.map(v => (
              <VerseItem key={v.ref} verseRef={v.ref} verseText={v.text} version="KJV"
                isActive={isShowing && currentRef === v.ref}
                onShow={() => handleShowVerse(v.ref, v.text, 'KJV')}
                isFavorite={favorites.some(f => f.ref === v.ref)}
                onToggleFavorite={() => favorites.some(f => f.ref === v.ref) ? removeFavorite(v.ref, 'KJV') : saveFavorite(v.ref, v.text, 'KJV')} />
            ))}
          </>
        )}
      </div>

      {/* Cache Stats */}
      {!isOnline && (
        <div className="p-2 rounded-lg bg-amber-500/5 border border-amber-500/10">
          <p className="text-[10px] text-amber-400">Offline mode: Using locally cached verses. Previously fetched verses are available.</p>
        </div>
      )}
    </div>
  );
};

// ─── Verse Item Component ──────────────────────────────────────────────────
const VerseItem: React.FC<{
  verseRef: string; verseText: string; version?: string; isActive: boolean;
  onShow: () => void; isFavorite: boolean; onToggleFavorite: () => void;
}> = ({ verseRef, verseText, version, isActive, onShow, isFavorite, onToggleFavorite }) => (
  <div className={`group p-2 rounded-lg border transition-all cursor-pointer ${isActive ? 'bg-amber-500/10 border-amber-500/30 ring-1 ring-amber-500/20' : 'bg-gray-800/30 border-gray-800/50 hover:border-amber-500/20 hover:bg-gray-800/50'}`}
    onClick={onShow}>
    <div className="flex items-start justify-between gap-2">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          <BookOpen className={`w-3 h-3 flex-shrink-0 ${isActive ? 'text-amber-400' : 'text-gray-500'}`} />
          <span className={`text-xs font-bold ${isActive ? 'text-amber-400' : 'text-white'}`}>{verseRef}</span>
          {version && <span className="text-[8px] text-gray-600 font-bold">{version}</span>}
          {isActive && <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-500/20 text-amber-400 uppercase">Live</span>}
        </div>
        <p className="text-[11px] text-gray-400 line-clamp-2 leading-relaxed italic">"{verseText}"</p>
      </div>
      <div className="flex items-center gap-0.5 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        <button onClick={e => { e.stopPropagation(); onToggleFavorite(); }}
          className={`p-1 rounded ${isFavorite ? 'text-amber-400' : 'text-gray-600 hover:text-amber-400'}`}>
          <Star className={`w-3 h-3 ${isFavorite ? 'fill-current' : ''}`} />
        </button>
        <button onClick={e => { e.stopPropagation(); onShow(); }} className="p-1 rounded text-gray-600 hover:text-emerald-400">
          <Eye className="w-3 h-3" />
        </button>
      </div>
    </div>
  </div>
);

export default BibleControlPanel;
