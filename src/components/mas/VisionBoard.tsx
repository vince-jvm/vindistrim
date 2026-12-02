import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { ensureFreshSession, supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/use-toast';
import {
  Lightbulb,
  Plus,
  Trash2,
  Calendar,
  Target,
  Search,
  Upload,
  Mic,
  MicOff,
  Bell,
  Sparkles,
  Play,
  Pause,
  Timer,
  Lock,
  Unlock,
  Share2,
  Download,
  LayoutGrid,
  Move,
  Layers,
  Heart,
  BarChart3,
  Users,
  Camera,
  Trophy,
} from 'lucide-react';

type BoardLayout = 'grid' | 'freeform' | 'collage';
type ItemType = 'text' | 'image' | 'video' | 'quote' | 'sticker' | 'voice';
type Mood = 'focus' | 'calm' | 'success';

type BoardItem = {
  id: string;
  type: ItemType;
  content: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

type Milestone = {
  id: string;
  title: string;
  done: boolean;
};

type Goal = {
  id: string;
  title: string;
  deadline: string;
  milestones: Milestone[];
};

type Habit = {
  id: string;
  title: string;
  week: boolean[];
};

type BoardData = {
  items: BoardItem[];
  goals: Goal[];
  habits: Habit[];
  likes: number;
  comments: { id: string; author: string; message: string; createdAt: string }[];
  collaborators: string[];
  viewLog: string[];
};

type BoardModel = {
  id: string;
  user_id: string;
  title: string;
  category: string;
  layout: BoardLayout;
  theme: string;
  mood: Mood;
  is_private: boolean;
  pin: string;
  hidden_mode: boolean;
  reminder_daily: boolean;
  reminder_goal: boolean;
  reminder_prompt: boolean;
  reminder_smart: boolean;
  points: number;
  streak: number;
  rewards: string[];
  last_activity_date: string | null;
  data: BoardData;
  created_at: string;
  updated_at: string;
};

const uid = () => {
  if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `id_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};

const quoteByMood: Record<Mood, string[]> = {
  focus: [
    'Clarity turns intention into execution.',
    'Every focused step compounds into real momentum.',
    'The future is built in focused sessions.',
  ],
  calm: [
    'Calm consistency wins over intensity.',
    'Breathe, align, and keep building.',
    'Peace creates better decisions.',
  ],
  success: [
    'Your standards shape your outcomes.',
    'You are what you repeatedly do.',
    'Progress creates proof of possibility.',
  ],
};

const themes = [
  'from-amber-900/40 via-gray-950 to-orange-900/30',
  'from-cyan-900/40 via-gray-950 to-blue-900/30',
  'from-emerald-900/40 via-gray-950 to-lime-900/30',
  'from-fuchsia-900/40 via-gray-950 to-violet-900/30',
  'from-slate-800/60 via-gray-950 to-zinc-900/40',
];

const rewardLevels = [
  { points: 100, name: 'Bronze Visionary' },
  { points: 300, name: 'Silver Builder' },
  { points: 700, name: 'Gold Achiever' },
  { points: 1200, name: 'Platinum Legend' },
];

const emptyData = (): BoardData => ({
  items: [],
  goals: [],
  habits: [],
  likes: 0,
  comments: [],
  collaborators: [],
  viewLog: [],
});

const makeStarterBoard = (userId: string): Omit<BoardModel, 'id' | 'created_at' | 'updated_at'> => ({
  user_id: userId,
  title: 'My Vision Board',
  category: 'career',
  layout: 'freeform',
  theme: themes[0],
  mood: 'focus',
  is_private: false,
  pin: '',
  hidden_mode: false,
  reminder_daily: false,
  reminder_goal: false,
  reminder_prompt: false,
  reminder_smart: false,
  points: 0,
  streak: 0,
  rewards: [],
  last_activity_date: null,
  data: emptyData(),
});

const isMissingVisionBoardsTable = (err: any) => {
  const code = err?.code || err?.error?.code;
  const message = String(err?.message || err?.error?.message || '').toLowerCase();
  return code === '42P01' || message.includes('could not find the table') || message.includes('relation') && message.includes('vision_boards');
};

const isSessionExpiredError = (err: any) => {
  const code = String(err?.code || err?.error?.code || '').toUpperCase();
  const message = String(err?.message || err?.error?.message || '').toLowerCase();
  return (
    code === 'PGRST301' ||
    message.includes('jwt expired') ||
    message.includes('invalid jwt') ||
    message.includes('session expired') ||
    message.includes('expired') && message.includes('token') ||
    message.includes('refresh token not found') ||
    message.includes('auth session missing')
  );
};

const VisionBoard: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const { setShowAuthModal } = useAppContext();

  const [boards, setBoards] = useState<BoardModel[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [useLocalFallback, setUseLocalFallback] = useState(false);

  const [titleInput, setTitleInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('career');
  const [search, setSearch] = useState('');

  const [showAddItem, setShowAddItem] = useState(false);
  const [itemType, setItemType] = useState<ItemType>('text');
  const [itemContent, setItemContent] = useState('');

  const [goalTitle, setGoalTitle] = useState('');
  const [goalDeadline, setGoalDeadline] = useState('');
  const [habitTitle, setHabitTitle] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const [collaboratorInput, setCollaboratorInput] = useState('');

  const [slideshowOn, setSlideshowOn] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [timerSeconds, setTimerSeconds] = useState(180);
  const [timerRunning, setTimerRunning] = useState(false);

  const [unlockPin, setUnlockPin] = useState('');
  const [unlockingBoardId, setUnlockingBoardId] = useState<string | null>(null);
  const [unlockedBoards, setUnlockedBoards] = useState<Record<string, boolean>>({});

  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const [arOpen, setArOpen] = useState(false);
  const [arSupported, setArSupported] = useState(false);
  const arVideoRef = useRef<HTMLVideoElement>(null);
  const arStreamRef = useRef<MediaStream | null>(null);

  const dbRealtimeChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const boardSyncChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const isApplyingRemoteUpdateRef = useRef(false);

  const dragItemId = useRef<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const activeBoard = useMemo(() => boards.find((b) => b.id === activeBoardId) || null, [boards, activeBoardId]);
  const fallbackStorageKey = useMemo(() => `vision-board-fallback-v1-${user?.id || 'guest'}`, [user?.id]);

  const handleSessionExpired = useCallback(async () => {
    // Never sign the user out here; only they may do that. Supabase refreshes the token itself.
    toast({
      title: 'Please try again',
      description: 'Your connection was interrupted. Retry your last action.',
    });
  }, []);

  const makeLocalBoard = useCallback((userId: string): BoardModel => {
    const base = makeStarterBoard(userId);
    return {
      ...base,
      id: uid(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }, []);

  const persistLocalFallbackBoards = useCallback((nextBoards: BoardModel[]) => {
    setBoards(nextBoards);
    localStorage.setItem(fallbackStorageKey, JSON.stringify(nextBoards));
  }, [fallbackStorageKey]);

  const loadLocalFallbackBoards = useCallback(() => {
    if (!user?.id) return;
    const raw = localStorage.getItem(fallbackStorageKey);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as BoardModel[];
        setBoards(parsed);
        setActiveBoardId(parsed[0]?.id || null);
        return;
      } catch {
        // Fall through to starter board
      }
    }
    const starter = makeLocalBoard(user.id);
    setBoards([starter]);
    setActiveBoardId(starter.id);
    localStorage.setItem(fallbackStorageKey, JSON.stringify([starter]));
  }, [fallbackStorageKey, makeLocalBoard, user?.id]);

  useEffect(() => {
    let mounted = true;
    const checkAr = async () => {
      try {
        const xr = (navigator as any).xr;
        if (xr && xr.isSessionSupported) {
          const supported = await xr.isSessionSupported('immersive-ar');
          if (mounted) setArSupported(Boolean(supported));
        }
      } catch {
        if (mounted) setArSupported(false);
      }
    };
    checkAr();
    return () => {
      mounted = false;
    };
  }, []);

  const applyGamification = useCallback((board: BoardModel, pointsEarned: number) => {
    if (pointsEarned <= 0) return board;

    const today = new Date().toISOString().slice(0, 10);
    let streak = board.streak;

    if (!board.last_activity_date) {
      streak = 1;
    } else if (board.last_activity_date !== today) {
      const last = new Date(`${board.last_activity_date}T00:00:00`).getTime();
      const now = new Date(`${today}T00:00:00`).getTime();
      const diffDays = Math.floor((now - last) / (24 * 60 * 60 * 1000));
      if (diffDays === 1) streak = board.streak + 1;
      else if (diffDays > 1) streak = 1;
    }

    const points = board.points + pointsEarned;
    const rewards = [...board.rewards];
    for (const level of rewardLevels) {
      if (points >= level.points && !rewards.includes(level.name)) rewards.push(level.name);
    }

    return {
      ...board,
      points,
      streak,
      rewards,
      last_activity_date: today,
    };
  }, []);

  const loadBoards = useCallback(async () => {
    if (!user?.id) return;

    if (useLocalFallback) {
      setLoading(true);
      loadLocalFallbackBoards();
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('vision_boards')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      if (!data || data.length === 0) {
        await ensureFreshSession();
        const starter = makeStarterBoard(user.id);
        const { data: inserted, error: insertError } = await supabase
          .from('vision_boards')
          .insert(starter)
          .select('*')
          .single();
        if (insertError) throw insertError;
        setBoards([inserted as BoardModel]);
        setActiveBoardId(inserted.id);
      } else {
        const mapped = (data as any[]).map((row) => ({ ...row, data: row.data || emptyData(), rewards: row.rewards || [] })) as BoardModel[];
        setBoards(mapped);
        setActiveBoardId(mapped[0]?.id || null);
      }
    } catch (err: any) {
      if (isSessionExpiredError(err)) {
        await handleSessionExpired();
        return;
      }
      if (isMissingVisionBoardsTable(err)) {
        setUseLocalFallback(true);
        loadLocalFallbackBoards();
        toast({
          title: 'Vision board table missing',
          description: 'Using local fallback mode until DB migration is applied.',
          variant: 'destructive',
        });
      } else {
        toast({ title: 'Vision board load failed', description: err.message, variant: 'destructive' });
      }
    } finally {
      setLoading(false);
    }
  }, [handleSessionExpired, loadLocalFallbackBoards, useLocalFallback, user?.id]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setLoading(false);
      return;
    }
    loadBoards();
  }, [isAuthenticated, user?.id, loadBoards]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id || useLocalFallback) return;

    if (dbRealtimeChannelRef.current) {
      supabase.removeChannel(dbRealtimeChannelRef.current);
      dbRealtimeChannelRef.current = null;
    }

    const channel = supabase
      .channel(`vision-boards-db-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vision_boards', filter: `user_id=eq.${user.id}` },
        () => {
          if (!isApplyingRemoteUpdateRef.current) {
            loadBoards();
          }
        },
      )
      .subscribe();

    dbRealtimeChannelRef.current = channel;

    return () => {
      if (dbRealtimeChannelRef.current) {
        supabase.removeChannel(dbRealtimeChannelRef.current);
        dbRealtimeChannelRef.current = null;
      }
    };
  }, [isAuthenticated, useLocalFallback, user?.id, loadBoards]);

  useEffect(() => {
    if (!activeBoardId) return;

    if (boardSyncChannelRef.current) {
      supabase.removeChannel(boardSyncChannelRef.current);
      boardSyncChannelRef.current = null;
    }

    const channel = supabase
      .channel(`vision-board-room-${activeBoardId}`)
      .on('broadcast', { event: 'board-sync' }, ({ payload }) => {
        const incoming = payload?.board as BoardModel | undefined;
        const sourceUserId = payload?.sourceUserId as string | undefined;
        if (!incoming || !incoming.id) return;
        if (sourceUserId && sourceUserId === user?.id) return;

        isApplyingRemoteUpdateRef.current = true;
        setBoards((prev) =>
          prev.map((b) => {
            if (b.id !== incoming.id) return b;
            if (!b.updated_at) return incoming;
            return new Date(incoming.updated_at).getTime() >= new Date(b.updated_at).getTime() ? incoming : b;
          }),
        );
        setTimeout(() => {
          isApplyingRemoteUpdateRef.current = false;
        }, 250);
      })
      .subscribe();

    boardSyncChannelRef.current = channel;

    return () => {
      if (boardSyncChannelRef.current) {
        supabase.removeChannel(boardSyncChannelRef.current);
        boardSyncChannelRef.current = null;
      }
    };
  }, [activeBoardId, user?.id]);

  const saveBoard = useCallback(async (board: BoardModel) => {
    if (useLocalFallback) {
      const next = boards.map((b) => (b.id === board.id ? board : b));
      persistLocalFallbackBoards(next);
      return;
    }
    try {
      await ensureFreshSession();
      const { error } = await supabase
        .from('vision_boards')
        .update({
          title: board.title,
          category: board.category,
          layout: board.layout,
          theme: board.theme,
          mood: board.mood,
          is_private: board.is_private,
          pin: board.pin,
          hidden_mode: board.hidden_mode,
          reminder_daily: board.reminder_daily,
          reminder_goal: board.reminder_goal,
          reminder_prompt: board.reminder_prompt,
          reminder_smart: board.reminder_smart,
          points: board.points,
          streak: board.streak,
          rewards: board.rewards,
          last_activity_date: board.last_activity_date,
          data: board.data,
        })
        .eq('id', board.id)
        .eq('user_id', user?.id);
      if (error) throw error;
    } catch (err: any) {
      if (isSessionExpiredError(err)) {
        await handleSessionExpired();
        return;
      }
      if (isMissingVisionBoardsTable(err)) {
        setUseLocalFallback(true);
        const next = boards.map((b) => (b.id === board.id ? board : b));
        persistLocalFallbackBoards(next);
        toast({
          title: 'Switched to local fallback',
          description: 'DB table missing. Changes are saved locally for now.',
          variant: 'destructive',
        });
      } else {
        toast({ title: 'Save failed', description: err.message, variant: 'destructive' });
      }
    }
  }, [boards, handleSessionExpired, persistLocalFallbackBoards, useLocalFallback, user?.id]);

  const commitActiveBoard = useCallback(async (mutate: (board: BoardModel) => BoardModel, pointsEarned = 0) => {
    if (!activeBoardId) return;
    let updated: BoardModel | null = null;
    setBoards((prev) =>
      prev.map((b) => {
        if (b.id !== activeBoardId) return b;
        const mutated = mutate({ ...b });
        const withGame = applyGamification(mutated, pointsEarned);
        const finalBoard = { ...withGame, updated_at: new Date().toISOString() };
        updated = finalBoard;
        return finalBoard;
      }),
    );
    if (updated) {
      await saveBoard(updated);
      if (boardSyncChannelRef.current) {
        boardSyncChannelRef.current.send({
          type: 'broadcast',
          event: 'board-sync',
          payload: { board: updated, sourceUserId: user?.id || 'unknown' },
        });
      }
    }
  }, [activeBoardId, applyGamification, saveBoard, user?.id]);

  useEffect(() => {
    if (!slideshowOn || !activeBoard || activeBoard.data.items.length === 0) return;
    const t = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % activeBoard.data.items.length);
    }, 2200);
    return () => clearInterval(t);
  }, [slideshowOn, activeBoard]);

  useEffect(() => {
    if (!timerRunning) return;
    if (timerSeconds <= 0) {
      setTimerRunning(false);
      toast({ title: 'Visualization complete', description: 'Take one concrete action now.' });
      return;
    }
    const t = setTimeout(() => setTimerSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [timerRunning, timerSeconds]);

  useEffect(() => {
    return () => {
      if (arStreamRef.current) {
        arStreamRef.current.getTracks().forEach((t) => t.stop());
        arStreamRef.current = null;
      }
    };
  }, []);

  const filteredBoards = useMemo(() => {
    if (!search.trim()) return boards;
    const q = search.toLowerCase();
    return boards.filter((b) => b.title.toLowerCase().includes(q) || b.category.toLowerCase().includes(q));
  }, [boards, search]);

  const createBoard = async () => {
    if (!user?.id || !titleInput.trim()) return;

    if (useLocalFallback) {
      const localBoard: BoardModel = {
        ...makeStarterBoard(user.id),
        id: uid(),
        title: titleInput.trim(),
        category: categoryInput.trim() || 'general',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const next = [localBoard, ...boards];
      persistLocalFallbackBoards(next);
      setActiveBoardId(localBoard.id);
      setTitleInput('');
      setCategoryInput('career');
      return;
    }

    try {
      await ensureFreshSession();
      const payload = {
        ...makeStarterBoard(user.id),
        title: titleInput.trim(),
        category: categoryInput.trim() || 'general',
      };
      const { data, error } = await supabase.from('vision_boards').insert(payload).select('*').single();
      if (error) throw error;
      const next = data as BoardModel;
      setBoards((prev) => [next, ...prev]);
      setActiveBoardId(next.id);
      setTitleInput('');
      setCategoryInput('career');
    } catch (err: any) {
      if (isSessionExpiredError(err)) {
        await handleSessionExpired();
        return;
      }
      if (isMissingVisionBoardsTable(err)) {
        setUseLocalFallback(true);
        const localBoard: BoardModel = {
          ...makeStarterBoard(user.id),
          id: uid(),
          title: titleInput.trim(),
          category: categoryInput.trim() || 'general',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        const next = [localBoard, ...boards];
        persistLocalFallbackBoards(next);
        setActiveBoardId(localBoard.id);
        setTitleInput('');
        setCategoryInput('career');
        toast({
          title: 'Using local fallback',
          description: 'Board created locally because DB table is missing.',
          variant: 'destructive',
        });
      } else {
        toast({ title: 'Create board failed', description: err.message, variant: 'destructive' });
      }
    }
  };

  const openBoard = async (board: BoardModel) => {
    if (board.is_private && !unlockedBoards[board.id]) {
      setUnlockingBoardId(board.id);
      return;
    }

    const now = new Date().toISOString();
    await commitActiveBoard((b) => (b.id === board.id ? { ...b, data: { ...b.data, viewLog: [now, ...b.data.viewLog].slice(0, 100) } } : b));
    setActiveBoardId(board.id);
  };

  const deleteBoard = async (id: string) => {
    if (useLocalFallback) {
      const next = boards.filter((b) => b.id !== id);
      persistLocalFallbackBoards(next);
      if (activeBoardId === id) setActiveBoardId(next[0]?.id || null);
      return;
    }

    try {
      await ensureFreshSession();
      const { error } = await supabase.from('vision_boards').delete().eq('id', id).eq('user_id', user?.id);
      if (error) throw error;
      const next = boards.filter((b) => b.id !== id);
      setBoards(next);
      if (activeBoardId === id) setActiveBoardId(next[0]?.id || null);
    } catch (err: any) {
      if (isSessionExpiredError(err)) {
        await handleSessionExpired();
        return;
      }
      if (isMissingVisionBoardsTable(err)) {
        setUseLocalFallback(true);
        const next = boards.filter((b) => b.id !== id);
        persistLocalFallbackBoards(next);
        if (activeBoardId === id) setActiveBoardId(next[0]?.id || null);
        toast({
          title: 'Using local fallback',
          description: 'Board deleted locally because DB table is missing.',
          variant: 'destructive',
        });
      } else {
        toast({ title: 'Delete failed', description: err.message, variant: 'destructive' });
      }
    }
  };

  const addItem = async () => {
    if (!activeBoard || !itemContent.trim()) return;
    const item: BoardItem = {
      id: uid(),
      type: itemType,
      content: itemContent.trim(),
      x: 24 + Math.round(Math.random() * 220),
      y: 24 + Math.round(Math.random() * 200),
      w: itemType === 'quote' ? 320 : itemType === 'image' || itemType === 'video' ? 260 : 220,
      h: itemType === 'image' || itemType === 'video' ? 180 : 130,
    };
    await commitActiveBoard((b) => ({ ...b, data: { ...b.data, items: [item, ...b.data.items] } }), 3);
    setItemContent('');
    setItemType('text');
    setShowAddItem(false);
  };

  const uploadFileToItem = (file: File, type: ItemType) => {
    const reader = new FileReader();
    reader.onload = () => {
      setItemType(type);
      setItemContent(String(reader.result || ''));
      setShowAddItem(true);
    };
    reader.readAsDataURL(file);
  };

  const removeItem = async (id: string) => {
    await commitActiveBoard((b) => ({ ...b, data: { ...b.data, items: b.data.items.filter((i) => i.id !== id) } }));
  };

  const onDragStartItem = (id: string) => {
    dragItemId.current = id;
  };

  const onDropBoard = async (e: React.DragEvent) => {
    if (!activeBoard || !canvasRef.current || !dragItemId.current) return;
    e.preventDefault();
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(8, e.clientX - rect.left - 90);
    const y = Math.max(8, e.clientY - rect.top - 30);

    await commitActiveBoard((b) => ({
      ...b,
      data: {
        ...b.data,
        items: b.data.items.map((i) => (i.id === dragItemId.current ? { ...i, x, y } : i)),
      },
    }));
  };

  const addGoal = async () => {
    if (!goalTitle.trim()) return;
    const goal: Goal = { id: uid(), title: goalTitle.trim(), deadline: goalDeadline, milestones: [] };
    await commitActiveBoard((b) => ({ ...b, data: { ...b.data, goals: [goal, ...b.data.goals] } }), 10);
    setGoalTitle('');
    setGoalDeadline('');
  };

  const smartBreakdownGoal = async (goalId: string) => {
    await commitActiveBoard((b) => {
      const goals = b.data.goals.map((g) => {
        if (g.id !== goalId) return g;
        if (g.milestones.length > 0) return g;
        const steps = [
          `Define the exact outcome for: ${g.title}`,
          'Break the goal into weekly sprints',
          'Create first 3 execution tasks',
          'Schedule checkpoints in calendar',
          'Review progress and iterate weekly',
        ];
        return {
          ...g,
          milestones: steps.map((s) => ({ id: uid(), title: s, done: false })),
        };
      });
      return { ...b, data: { ...b.data, goals } };
    }, 12);
    toast({ title: 'Smart breakdown complete', description: 'AI-style milestone steps were generated.' });
  };

  const toggleMilestone = async (goalId: string, milestoneId: string) => {
    await commitActiveBoard((b) => {
      const goals = b.data.goals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              milestones: g.milestones.map((m) => (m.id === milestoneId ? { ...m, done: !m.done } : m)),
            }
          : g,
      );
      return { ...b, data: { ...b.data, goals } };
    }, 5);
  };

  const addHabit = async () => {
    if (!habitTitle.trim()) return;
    const habit: Habit = { id: uid(), title: habitTitle.trim(), week: [false, false, false, false, false, false, false] };
    await commitActiveBoard((b) => ({ ...b, data: { ...b.data, habits: [habit, ...b.data.habits] } }), 4);
    setHabitTitle('');
  };

  const toggleHabitDay = async (habitId: string, dayIndex: number) => {
    await commitActiveBoard((b) => ({
      ...b,
      data: {
        ...b.data,
        habits: b.data.habits.map((h) =>
          h.id === habitId ? { ...h, week: h.week.map((d, idx) => (idx === dayIndex ? !d : d)) } : h,
        ),
      },
    }), 2);
  };

  const downloadCalendarIcs = () => {
    if (!activeBoard) return;
    const goalsWithDate = activeBoard.data.goals.filter((g) => g.deadline);
    if (goalsWithDate.length === 0) {
      toast({ title: 'No dated goals', description: 'Add deadlines to goals first.' });
      return;
    }

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Vindi Stream//Vision Board//EN',
    ];

    goalsWithDate.forEach((g) => {
      const date = g.deadline.replace(/-/g, '');
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${uid()}@vindi-stream`);
      lines.push(`DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}`);
      lines.push(`DTSTART;VALUE=DATE:${date}`);
      lines.push(`SUMMARY:${g.title.replace(/,/g, '\\,')}`);
      lines.push(`DESCRIPTION:Vision Board Goal - ${g.title.replace(/,/g, '\\,')}`);
      lines.push('END:VEVENT');
    });

    lines.push('END:VCALENDAR');

    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeBoard.title.replace(/\s+/g, '_')}_goals.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openGoogleCalendarForGoal = (goal: Goal) => {
    if (!goal.deadline) return;
    const date = goal.deadline.replace(/-/g, '');
    const nextDay = new Date(goal.deadline);
    nextDay.setDate(nextDay.getDate() + 1);
    const end = nextDay.toISOString().slice(0, 10).replace(/-/g, '');
    const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(goal.title)}&dates=${date}/${end}&details=${encodeURIComponent('Goal from Vindi Vision Board')}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const requestNotificationPermission = async () => {
    if (!('Notification' in window)) return;
    const state = await Notification.requestPermission();
    if (state === 'granted') toast({ title: 'Notifications enabled', description: 'Reminders can now notify you.' });
  };

  const sendReminderPreview = () => {
    const text = activeBoard ? quoteByMood[activeBoard.mood][Math.floor(Math.random() * quoteByMood[activeBoard.mood].length)] : 'Check your board.';
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('Vision Reminder', { body: text });
      } catch (error) {
        console.warn('Notification constructor failed, skipping preview notification:', error);
      }
    }
    toast({ title: 'Reminder preview', description: text });
  };

  const startVoiceNote = async () => {
    if (!navigator.mediaDevices || !(window as any).MediaRecorder) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          setItemType('voice');
          setItemContent(String(reader.result || ''));
          setShowAddItem(true);
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      recorder.start();
      setRecording(true);
    } catch (err: any) {
      toast({ title: 'Voice note failed', description: err.message, variant: 'destructive' });
    }
  };

  const stopVoiceNote = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const openArRoomPreview = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      arStreamRef.current = stream;
      setArOpen(true);
      setTimeout(() => {
        if (arVideoRef.current) arVideoRef.current.srcObject = stream;
      }, 0);
    } catch (err: any) {
      toast({ title: 'AR preview unavailable', description: err.message, variant: 'destructive' });
    }
  };

  const closeArRoomPreview = () => {
    setArOpen(false);
    if (arStreamRef.current) {
      arStreamRef.current.getTracks().forEach((t) => t.stop());
      arStreamRef.current = null;
    }
  };

  const addCollaborator = async () => {
    if (!collaboratorInput.trim()) return;
    await commitActiveBoard((b) => ({
      ...b,
      data: {
        ...b.data,
        collaborators: [...new Set([...b.data.collaborators, collaboratorInput.trim()])],
      },
    }), 2);
    setCollaboratorInput('');
  };

  const addComment = async () => {
    if (!commentInput.trim()) return;
    const comment = { id: uid(), author: user?.email || 'You', message: commentInput.trim(), createdAt: new Date().toISOString() };
    await commitActiveBoard((b) => ({ ...b, data: { ...b.data, comments: [comment, ...b.data.comments] } }), 1);
    setCommentInput('');
  };

  const unlockBoard = () => {
    const board = boards.find((b) => b.id === unlockingBoardId);
    if (!board) return;
    if (board.pin && unlockPin !== board.pin) {
      toast({ title: 'Wrong PIN', description: 'Please enter the correct PIN.', variant: 'destructive' });
      return;
    }
    setUnlockedBoards((prev) => ({ ...prev, [board.id]: true }));
    setActiveBoardId(board.id);
    setUnlockingBoardId(null);
    setUnlockPin('');
  };

  const shareBoard = async () => {
    if (!activeBoard) return;
    const text = `${activeBoard.title}\nCategory: ${activeBoard.category}\nGoals: ${activeBoard.data.goals.map((g) => g.title).join('; ')}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: activeBoard.title, text });
        return;
      } catch {}
    }
    await navigator.clipboard.writeText(text);
    toast({ title: 'Copied', description: 'Board summary copied to clipboard.' });
  };

  const exportBoardJson = () => {
    if (!activeBoard) return;
    const blob = new Blob([JSON.stringify(activeBoard, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeBoard.title.replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const analytics = useMemo(() => {
    if (!activeBoard) return { weeklyViews: 0, completion: 0, consistency: 0 };
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const weeklyViews = activeBoard.data.viewLog.filter((d) => new Date(d).getTime() >= weekAgo).length;
    const milestoneTotal = activeBoard.data.goals.reduce((acc, g) => acc + g.milestones.length, 0);
    const milestoneDone = activeBoard.data.goals.reduce((acc, g) => acc + g.milestones.filter((m) => m.done).length, 0);
    const completion = milestoneTotal ? Math.round((milestoneDone / milestoneTotal) * 100) : 0;
    const consistency = Math.min(100, weeklyViews * 12);
    return { weeklyViews, completion, consistency };
  }, [activeBoard]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 pb-12 flex items-center justify-center">
        <div className="text-center">
          <Lightbulb className="w-16 h-16 text-gray-700 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-400 mb-2">Sign in to use Vision Board</h3>
          <p className="text-gray-500 mb-6">Create and track your personal vision system.</p>
          <button onClick={() => setShowAuthModal(true)} className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-semibold">Sign In</button>
        </div>
      </div>
    );
  }

  if (loading || !activeBoard) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 pb-12 flex items-center justify-center">
        <p className="text-gray-400">Loading vision board...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      <div className={`relative overflow-hidden bg-gradient-to-br ${activeBoard.theme} border-b border-amber-500/10`}>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center">
                  <Lightbulb className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl sm:text-4xl font-bold text-white">Vision Board</h1>
                  <p className="text-amber-300/70 text-sm">Supabase sync + AR + AI + calendar + gamification.</p>
                </div>
              </div>
              <p className="text-xs text-gray-300">Points: <span className="text-white font-semibold">{activeBoard.points}</span> · Streak: <span className="text-white font-semibold">{activeBoard.streak} day(s)</span></p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setShowAddItem(true)} className="px-3 py-2 rounded-lg bg-amber-500 text-white text-sm inline-flex items-center gap-1.5"><Plus className="w-4 h-4" /> Add Item</button>
              <button onClick={openArRoomPreview} className="px-3 py-2 rounded-lg bg-cyan-600 text-white text-sm inline-flex items-center gap-1.5"><Camera className="w-4 h-4" /> AR Room</button>
              <button onClick={shareBoard} className="px-3 py-2 rounded-lg bg-gray-800 text-gray-200 text-sm inline-flex items-center gap-1.5"><Share2 className="w-4 h-4" /> Share</button>
              <button onClick={exportBoardJson} className="px-3 py-2 rounded-lg bg-gray-800 text-gray-200 text-sm inline-flex items-center gap-1.5"><Download className="w-4 h-4" /> Export</button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mt-6">
            <input value={titleInput} onChange={(e) => setTitleInput(e.target.value)} placeholder="New board title" className="md:col-span-2 px-3 py-2 rounded-lg bg-gray-900/70 border border-gray-700 text-white text-sm" />
            <input value={categoryInput} onChange={(e) => setCategoryInput(e.target.value)} placeholder="Category" className="px-3 py-2 rounded-lg bg-gray-900/70 border border-gray-700 text-white text-sm" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search boards" className="px-3 py-2 rounded-lg bg-gray-900/70 border border-gray-700 text-white text-sm" />
            <button onClick={createBoard} className="px-3 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 text-white text-sm font-semibold">Create</button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 grid grid-cols-1 xl:grid-cols-4 gap-5">
        <div className="xl:col-span-1 space-y-4">
          <div className="bg-gray-900/60 border border-gray-800/50 rounded-xl p-4">
            <h3 className="text-white font-semibold mb-3">Boards</h3>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {filteredBoards.map((b) => (
                <div key={b.id} className={`p-2.5 rounded-lg border ${activeBoardId === b.id ? 'border-amber-500/40 bg-amber-500/10' : 'border-gray-800/60 bg-gray-900/40'}`}>
                  <button onClick={() => openBoard(b)} className="text-left w-full">
                    <p className="text-sm text-white font-medium truncate">{b.title}</p>
                    <p className="text-xs text-gray-500">{b.category}</p>
                  </button>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[11px] text-gray-500 inline-flex items-center gap-1">{b.is_private ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />} {b.layout}</span>
                    <button onClick={() => deleteBoard(b.id)} className="text-xs text-red-400 inline-flex items-center gap-1"><Trash2 className="w-3 h-3" /> Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-gray-900/60 border border-gray-800/50 rounded-xl p-4 space-y-2">
            <h3 className="text-sm font-semibold text-white inline-flex items-center gap-2"><LayoutGrid className="w-4 h-4 text-cyan-300" /> Layout / Mood</h3>
            <div className="grid grid-cols-3 gap-2">
              {(['grid', 'freeform', 'collage'] as BoardLayout[]).map((layout) => (
                <button key={layout} onClick={() => commitActiveBoard((b) => ({ ...b, layout }))} className={`px-2 py-1.5 rounded-lg border text-xs ${activeBoard.layout === layout ? 'border-amber-500/40 text-amber-300 bg-amber-500/10' : 'border-gray-700 text-gray-400'}`}>
                  {layout === 'grid' ? <LayoutGrid className="w-3.5 h-3.5 mx-auto" /> : layout === 'freeform' ? <Move className="w-3.5 h-3.5 mx-auto" /> : <Layers className="w-3.5 h-3.5 mx-auto" />}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['focus', 'calm', 'success'] as Mood[]).map((m) => (
                <button key={m} onClick={() => commitActiveBoard((b) => ({ ...b, mood: m }))} className={`px-2 py-1.5 rounded-lg border text-xs ${activeBoard.mood === m ? 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10' : 'border-gray-700 text-gray-400'}`}>
                  {m}
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              {themes.map((t, idx) => (
                <button key={t} onClick={() => commitActiveBoard((b) => ({ ...b, theme: t }))} className={`w-full text-left px-2 py-1.5 rounded border text-xs ${activeBoard.theme === t ? 'border-amber-500/40 text-amber-200' : 'border-gray-700 text-gray-400'}`}>
                  Theme {idx + 1}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-gray-900/60 border border-gray-800/50 rounded-xl p-4 space-y-2">
            <h3 className="text-sm font-semibold text-white inline-flex items-center gap-2"><Bell className="w-4 h-4 text-amber-300" /> Reminders</h3>
            <label className="flex items-center justify-between text-xs text-gray-300">Daily affirmations<input type="checkbox" checked={activeBoard.reminder_daily} onChange={(e) => commitActiveBoard((b) => ({ ...b, reminder_daily: e.target.checked }))} /></label>
            <label className="flex items-center justify-between text-xs text-gray-300">Goal reminders<input type="checkbox" checked={activeBoard.reminder_goal} onChange={(e) => commitActiveBoard((b) => ({ ...b, reminder_goal: e.target.checked }))} /></label>
            <label className="flex items-center justify-between text-xs text-gray-300">Check board prompts<input type="checkbox" checked={activeBoard.reminder_prompt} onChange={(e) => commitActiveBoard((b) => ({ ...b, reminder_prompt: e.target.checked }))} /></label>
            <label className="flex items-center justify-between text-xs text-gray-300">Smart nudges<input type="checkbox" checked={activeBoard.reminder_smart} onChange={(e) => commitActiveBoard((b) => ({ ...b, reminder_smart: e.target.checked }))} /></label>
            <div className="flex gap-2">
              <button onClick={requestNotificationPermission} className="flex-1 px-3 py-2 rounded-lg bg-gray-800 text-white text-xs">Enable</button>
              <button onClick={sendReminderPreview} className="flex-1 px-3 py-2 rounded-lg bg-amber-600 text-white text-xs">Preview</button>
            </div>
          </div>
        </div>

        <div className="xl:col-span-2 space-y-4">
          <div className="bg-gray-900/60 border border-gray-800/50 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-white font-semibold">Board Builder</h3>
              <div className="flex items-center gap-2">
                <button onClick={() => setSlideshowOn((v) => !v)} className="px-2.5 py-1.5 rounded bg-gray-800 text-gray-200 text-xs inline-flex items-center gap-1">{slideshowOn ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />} Slideshow</button>
                <button onClick={() => setTimerRunning((v) => !v)} className="px-2.5 py-1.5 rounded bg-gray-800 text-gray-200 text-xs inline-flex items-center gap-1"><Timer className="w-3.5 h-3.5" /> {timerRunning ? 'Pause' : 'Start'} {Math.floor(timerSeconds / 60)}:{String(timerSeconds % 60).padStart(2, '0')}</button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              <label className="px-3 py-2 rounded bg-gray-800 text-gray-200 text-xs cursor-pointer inline-flex items-center gap-1"><Upload className="w-3.5 h-3.5" /> Upload Image<input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFileToItem(f, 'image'); }} /></label>
              <label className="px-3 py-2 rounded bg-gray-800 text-gray-200 text-xs cursor-pointer inline-flex items-center gap-1"><Upload className="w-3.5 h-3.5" /> Upload Video<input type="file" accept="video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFileToItem(f, 'video'); }} /></label>
              <button onClick={recording ? stopVoiceNote : startVoiceNote} className={`px-3 py-2 rounded text-xs inline-flex items-center gap-1 ${recording ? 'bg-red-600 text-white' : 'bg-gray-800 text-gray-200'}`}>{recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />} Voice</button>
            </div>
            <div ref={canvasRef} onDragOver={(e) => e.preventDefault()} onDrop={onDropBoard} className={`relative min-h-[420px] rounded-xl border border-gray-800/60 bg-black/25 overflow-hidden ${activeBoard.layout === 'grid' ? 'grid grid-cols-2 md:grid-cols-3 gap-2 p-2' : activeBoard.layout === 'collage' ? 'grid grid-cols-2 md:grid-cols-4 gap-2 p-2' : ''}`}>
              {activeBoard.hidden_mode ? (
                <div className="absolute inset-0 z-20 bg-black/80 flex items-center justify-center"><p className="text-gray-300 text-sm">Hidden mode enabled</p></div>
              ) : null}
              {activeBoard.data.items.length === 0 ? (
                <div className="absolute inset-0 flex items-center justify-center text-gray-400 text-sm">Add items to start building your board.</div>
              ) : (
                activeBoard.data.items.map((item, idx) => {
                  const style = activeBoard.layout === 'freeform'
                    ? ({ position: 'absolute' as const, left: item.x, top: item.y, width: item.w, minHeight: item.h })
                    : ({ minHeight: item.h });
                  const spotlight = slideshowOn && idx === slideIndex;
                  return (
                    <div key={item.id} style={style} draggable={activeBoard.layout === 'freeform'} onDragStart={() => onDragStartItem(item.id)} className={`border rounded-xl bg-gray-900/85 border-gray-700/60 p-2.5 ${spotlight ? 'ring-2 ring-amber-400/70' : ''}`}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] uppercase text-gray-400">{item.type}</span>
                        <button onClick={() => removeItem(item.id)} className="text-red-400 text-xs">×</button>
                      </div>
                      {item.type === 'image' ? <img src={item.content} alt="vision" className="w-full h-28 object-cover rounded" /> : null}
                      {item.type === 'video' ? (item.content.startsWith('data:video') ? <video src={item.content} controls className="w-full h-28 rounded" /> : <a href={item.content} className="text-cyan-300 text-xs underline break-all" target="_blank" rel="noreferrer">Open video</a>) : null}
                      {item.type === 'voice' ? <audio controls src={item.content} className="w-full" /> : null}
                      {item.type === 'sticker' ? <p className="text-center text-4xl py-2">{item.content}</p> : null}
                      {item.type === 'quote' ? <p className="text-sm italic text-amber-200">"{item.content}"</p> : null}
                      {item.type === 'text' ? <p className="text-sm text-gray-200 whitespace-pre-wrap">{item.content}</p> : null}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="bg-gray-900/60 border border-gray-800/50 rounded-xl p-4">
            <h3 className="text-white font-semibold mb-3">Goals / Smart Breakdown / Calendar</h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
              <input value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder="Actionable goal" className="md:col-span-2 px-3 py-2 rounded bg-gray-800 border border-gray-700 text-white text-sm" />
              <input type="date" value={goalDeadline} onChange={(e) => setGoalDeadline(e.target.value)} className="px-3 py-2 rounded bg-gray-800 border border-gray-700 text-white text-sm" />
              <button onClick={addGoal} className="px-3 py-2 rounded bg-emerald-600 text-white text-sm">Add Goal</button>
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              <button onClick={downloadCalendarIcs} className="px-3 py-2 rounded bg-blue-600 text-white text-xs inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Export .ics</button>
              <button
                onClick={() => {
                  const q = quoteByMood[activeBoard.mood][Math.floor(Math.random() * quoteByMood[activeBoard.mood].length)];
                  setItemType('quote');
                  setItemContent(q);
                  setShowAddItem(true);
                }}
                className="px-3 py-2 rounded bg-violet-600 text-white text-xs inline-flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" /> AI Quote
              </button>
            </div>
            <div className="space-y-3">
              {activeBoard.data.goals.map((g) => (
                <GoalCard key={g.id} goal={g} onSmartBreakdown={() => smartBreakdownGoal(g.id)} onToggleMilestone={(milestoneId) => toggleMilestone(g.id, milestoneId)} onOpenCalendar={() => openGoogleCalendarForGoal(g)} />
              ))}
              {activeBoard.data.goals.length === 0 ? <p className="text-sm text-gray-500">No goals yet.</p> : null}
            </div>
          </div>
        </div>

        <div className="xl:col-span-1 space-y-4">
          <div className="bg-gray-900/60 border border-gray-800/50 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-white inline-flex items-center gap-2"><Trophy className="w-4 h-4 text-amber-300" /> Gamification</h3>
            <p className="text-xs text-gray-300 mt-2">Points: <span className="text-white font-semibold">{activeBoard.points}</span></p>
            <p className="text-xs text-gray-300">Streak: <span className="text-white font-semibold">{activeBoard.streak} day(s)</span></p>
            <div className="mt-2 space-y-1">
              {activeBoard.rewards.length === 0 ? <p className="text-xs text-gray-500">No rewards yet</p> : activeBoard.rewards.map((r) => <p key={r} className="text-xs text-amber-200">• {r}</p>)}
            </div>
          </div>

          <div className="bg-gray-900/60 border border-gray-800/50 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-white">Habits</h3>
            <div className="flex gap-2 mt-2">
              <input value={habitTitle} onChange={(e) => setHabitTitle(e.target.value)} placeholder="Daily habit" className="flex-1 px-3 py-2 rounded bg-gray-800 border border-gray-700 text-white text-xs" />
              <button onClick={addHabit} className="px-3 py-2 rounded bg-lime-600 text-white text-xs">Add</button>
            </div>
            <div className="space-y-2 mt-2">
              {activeBoard.data.habits.map((h) => (
                <div key={h.id} className="border border-gray-800/60 rounded p-2">
                  <p className="text-xs text-white mb-1">{h.title}</p>
                  <div className="grid grid-cols-7 gap-1">
                    {h.week.map((d, idx) => (
                      <button key={idx} onClick={() => toggleHabitDay(h.id, idx)} className={`h-6 rounded text-[10px] ${d ? 'bg-lime-500/30 text-lime-200' : 'bg-gray-800 text-gray-500'}`}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][idx]}</button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-gray-900/60 border border-gray-800/50 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-white inline-flex items-center gap-2"><Users className="w-4 h-4 text-cyan-300" /> Community</h3>
            <div className="flex gap-2 mt-2">
              <input value={collaboratorInput} onChange={(e) => setCollaboratorInput(e.target.value)} placeholder="Collaborator email" className="flex-1 px-3 py-2 rounded bg-gray-800 border border-gray-700 text-white text-xs" />
              <button onClick={addCollaborator} className="px-3 py-2 rounded bg-cyan-600 text-white text-xs">Add</button>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">Collaborators: {activeBoard.data.collaborators.length}</p>

            <div className="flex items-center gap-2 mt-2">
              <button onClick={() => commitActiveBoard((b) => ({ ...b, data: { ...b.data, likes: b.data.likes + 1 } }), 1)} className="px-3 py-1.5 rounded bg-pink-500/20 text-pink-200 text-xs inline-flex items-center gap-1"><Heart className="w-3.5 h-3.5" /> Like</button>
              <span className="text-xs text-gray-300">{activeBoard.data.likes}</span>
            </div>
            <div className="flex gap-2 mt-2">
              <input value={commentInput} onChange={(e) => setCommentInput(e.target.value)} placeholder="Comment" className="flex-1 px-3 py-2 rounded bg-gray-800 border border-gray-700 text-white text-xs" />
              <button onClick={addComment} className="px-3 py-2 rounded bg-fuchsia-600 text-white text-xs">Post</button>
            </div>
            <div className="max-h-24 overflow-y-auto mt-2 space-y-1">
              {activeBoard.data.comments.slice(0, 6).map((c) => (
                <div key={c.id} className="text-xs text-gray-300 border border-gray-800 rounded p-1.5"><span className="text-fuchsia-300">{c.author}:</span> {c.message}</div>
              ))}
            </div>
          </div>

          <div className="bg-gray-900/60 border border-gray-800/50 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-white inline-flex items-center gap-2"><BarChart3 className="w-4 h-4 text-emerald-300" /> Insights</h3>
            <p className="text-xs text-gray-300 mt-2">Views this week: <span className="text-white font-semibold">{analytics.weeklyViews}</span></p>
            <p className="text-xs text-gray-300">Goal completion: <span className="text-white font-semibold">{analytics.completion}%</span></p>
            <p className="text-xs text-gray-300">Consistency score: <span className="text-white font-semibold">{analytics.consistency}%</span></p>
          </div>
        </div>
      </div>

      {showAddItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-xl shadow-2xl">
            <div className="flex items-center justify-between p-5 border-b border-gray-800/50">
              <h3 className="text-white font-semibold">Add Vision Item</h3>
              <button onClick={() => setShowAddItem(false)} className="text-gray-400 hover:text-white">×</button>
            </div>
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                {(['text', 'quote', 'image', 'video', 'sticker', 'voice'] as ItemType[]).map((t) => (
                  <button key={t} onClick={() => setItemType(t)} className={`px-2 py-1.5 rounded border text-xs ${itemType === t ? 'border-amber-500/40 text-amber-200 bg-amber-500/10' : 'border-gray-700 text-gray-400'}`}>{t}</button>
                ))}
              </div>
              <textarea value={itemContent} onChange={(e) => setItemContent(e.target.value)} rows={4} placeholder="Item content" className="w-full px-3 py-2 rounded bg-gray-800 border border-gray-700 text-white text-sm resize-none" />
              <button onClick={addItem} className="w-full px-4 py-2.5 rounded bg-gradient-to-r from-amber-500 to-orange-600 text-white font-semibold text-sm">Add to Board</button>
            </div>
          </div>
        </div>
      )}

      {unlockingBoardId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 w-full max-w-sm space-y-3">
            <h3 className="text-white font-semibold">Unlock Private Board</h3>
            <input type="password" value={unlockPin} onChange={(e) => setUnlockPin(e.target.value)} placeholder="Enter PIN" className="w-full px-3 py-2 rounded bg-gray-800 border border-gray-700 text-white text-sm" />
            <div className="flex gap-2">
              <button onClick={unlockBoard} className="flex-1 px-3 py-2 rounded bg-emerald-600 text-white text-sm">Unlock</button>
              <button onClick={() => setUnlockingBoardId(null)} className="flex-1 px-3 py-2 rounded bg-gray-700 text-gray-200 text-sm">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {arOpen && (
        <div className="fixed inset-0 z-50 bg-black">
          <video ref={arVideoRef} autoPlay playsInline className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0 pointer-events-none">
            {activeBoard.data.items.slice(0, 6).map((i, idx) => (
              <div key={i.id} className="absolute bg-black/55 border border-cyan-300/30 rounded-lg px-3 py-2 text-white text-xs max-w-[240px]" style={{ left: `${8 + (idx % 3) * 30}%`, top: `${12 + Math.floor(idx / 3) * 24}%` }}>
                {i.type === 'sticker' ? <span className="text-3xl">{i.content}</span> : <span>{i.content.slice(0, 90)}</span>}
              </div>
            ))}
          </div>
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
            <span className="px-3 py-1.5 rounded bg-black/70 text-white text-xs">AR Room Preview {arSupported ? '(WebXR ready)' : '(camera overlay mode)'}</span>
            <button onClick={closeArRoomPreview} className="px-3 py-1.5 rounded bg-red-600 text-white text-xs">Close</button>
          </div>
        </div>
      )}
    </div>
  );
};

type GoalCardProps = {
  goal: Goal;
  onSmartBreakdown: () => void;
  onToggleMilestone: (milestoneId: string) => void;
  onOpenCalendar: () => void;
};

const GoalCard: React.FC<GoalCardProps> = ({ goal, onSmartBreakdown, onToggleMilestone, onOpenCalendar }) => {
  const completed = goal.milestones.filter((m) => m.done).length;
  const progress = goal.milestones.length ? Math.round((completed / goal.milestones.length) * 100) : 0;

  return (
    <div className="rounded-lg border border-gray-800/60 bg-black/20 p-3">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <p className="text-sm text-white font-semibold">{goal.title}</p>
          <p className="text-[11px] text-gray-500">{goal.deadline || 'No deadline'}</p>
        </div>
        <span className="text-xs text-emerald-300">{progress}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-gray-800 mb-2 overflow-hidden">
        <div className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500" style={{ width: `${progress}%` }} />
      </div>
      <div className="space-y-1.5 mb-2">
        {goal.milestones.map((m) => (
          <label key={m.id} className="flex items-center gap-2 text-xs text-gray-300">
            <input type="checkbox" checked={m.done} onChange={() => onToggleMilestone(m.id)} />
            <span className={m.done ? 'line-through text-gray-500' : ''}>{m.title}</span>
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <button onClick={onSmartBreakdown} className="px-2.5 py-1.5 rounded bg-indigo-600 text-white text-xs inline-flex items-center gap-1"><Sparkles className="w-3 h-3" /> Smart Steps</button>
        <button onClick={onOpenCalendar} className="px-2.5 py-1.5 rounded bg-blue-600 text-white text-xs inline-flex items-center gap-1"><Calendar className="w-3 h-3" /> Calendar</button>
      </div>
    </div>
  );
};

export default VisionBoard;
