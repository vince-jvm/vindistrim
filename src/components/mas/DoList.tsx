import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { toast } from '@/components/ui/use-toast';
import {
  CheckCircle2,
  Clock,
  Check,
  Trash2,
  Loader2,
  FileText,
  Search,
  X,
  Plus,
  Pencil,
  RotateCcw,
  CalendarDays,
  ListChecks,
} from 'lucide-react';

interface TodoItem {
  id: string;
  user_id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'completed';
  due_date: string | null;
  created_at: string;
  completed_at: string | null;
}

interface TodoMeta {
  checklist: { id: string; label: string; done: boolean }[];
}

const metaStorageKey = (userId?: string) => `todo-meta-v2-${userId || 'guest'}`;

const uid = () => {
  if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `id_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};

const DoList: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const { setShowAuthModal } = useAppContext();

  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed' | 'high' | 'due-soon'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [metaByTaskId, setMetaByTaskId] = useState<Record<string, TodoMeta>>({});

  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPriority, setFormPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [formDueDate, setFormDueDate] = useState('');
  const [formChecklist, setFormChecklist] = useState('');

  const loadMeta = useCallback(() => {
    try {
      const raw = localStorage.getItem(metaStorageKey(user?.id));
      setMetaByTaskId(raw ? JSON.parse(raw) : {});
    } catch {
      setMetaByTaskId({});
    }
  }, [user?.id]);

  const saveMeta = useCallback((next: Record<string, TodoMeta>) => {
    setMetaByTaskId(next);
    localStorage.setItem(metaStorageKey(user?.id), JSON.stringify(next));
  }, [user?.id]);

  const fetchTodos = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('todos')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(300);

      if (error) throw error;
      setTodos(data || []);
    } catch (err: any) {
      toast({ title: 'Error loading tasks', description: err.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      setTodos([]);
      setLoading(false);
      return;
    }

    loadMeta();
    fetchTodos();

    const channel = supabase
      .channel(`todos-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'todos', filter: `user_id=eq.${user.id}` }, fetchTodos)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchTodos, isAuthenticated, loadMeta, user]);

  const resetForm = () => {
    setFormTitle('');
    setFormDescription('');
    setFormPriority('medium');
    setFormDueDate('');
    setFormChecklist('');
    setEditingId(null);
    setShowForm(false);
  };

  const parseChecklist = (text: string) =>
    text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((label) => ({ id: uid(), label, done: false }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !user) {
      setShowAuthModal(true);
      return;
    }
    if (!formTitle.trim()) {
      toast({ title: 'Missing title', description: 'Please enter a task title.' });
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        const { error } = await supabase
          .from('todos')
          .update({
            title: formTitle.trim(),
            description: formDescription.trim(),
            priority: formPriority,
            due_date: formDueDate || null,
          })
          .eq('id', editingId)
          .eq('user_id', user.id);
        if (error) throw error;

        if (formChecklist.trim()) {
          const next = { ...metaByTaskId };
          next[editingId] = { checklist: parseChecklist(formChecklist) };
          saveMeta(next);
        }

        toast({ title: 'Task Updated', description: 'Task details updated successfully.' });
      } else {
        const { data, error } = await supabase
          .from('todos')
          .insert({
            user_id: user.id,
            title: formTitle.trim(),
            description: formDescription.trim(),
            priority: formPriority,
            due_date: formDueDate || null,
            status: 'pending',
          })
          .select('id')
          .single();

        if (error) throw error;

        if (formChecklist.trim() && data?.id) {
          const next = { ...metaByTaskId };
          next[data.id] = { checklist: parseChecklist(formChecklist) };
          saveMeta(next);
        }

        toast({ title: 'Task Added', description: 'Your task was added to your list.' });
      }

      await fetchTodos();
      resetForm();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleCompleted = async (todo: TodoItem) => {
    const previousTodos = todos;
    const nextStatus = todo.status === 'completed' ? 'pending' : 'completed';

    // Optimistic UI update so progress bar reacts instantly.
    setTodos((prev) =>
      prev.map((t) =>
        t.id === todo.id
          ? {
              ...t,
              status: nextStatus,
              completed_at: nextStatus === 'completed' ? new Date().toISOString() : null,
            }
          : t,
      ),
    );

    try {
      const { error } = await supabase
        .from('todos')
        .update({
          status: nextStatus,
          completed_at: nextStatus === 'completed' ? new Date().toISOString() : null,
        })
        .eq('id', todo.id)
        .eq('user_id', user?.id);

      if (error) throw error;
      await fetchTodos();
    } catch (err: any) {
      setTodos(previousTodos);
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const deleteTodo = async (id: string) => {
    try {
      const { error } = await supabase.from('todos').delete().eq('id', id).eq('user_id', user?.id);
      if (error) throw error;

      const next = { ...metaByTaskId };
      delete next[id];
      saveMeta(next);

      setSelectedIds((prev) => prev.filter((x) => x !== id));
      await fetchTodos();
      toast({ title: 'Deleted', description: 'Task removed.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const runBulkAction = async (action: 'complete' | 'pending' | 'delete') => {
    if (!selectedIds.length) return;

    const previousTodos = todos;

    // Optimistic UI update so stats/progress change immediately.
    if (action === 'delete') {
      setTodos((prev) => prev.filter((t) => !selectedIds.includes(t.id)));
    } else {
      setTodos((prev) =>
        prev.map((t) =>
          selectedIds.includes(t.id)
            ? {
                ...t,
                status: action === 'complete' ? 'completed' : 'pending',
                completed_at: action === 'complete' ? new Date().toISOString() : null,
              }
            : t,
        ),
      );
    }

    try {
      if (action === 'delete') {
        const { error } = await supabase.from('todos').delete().in('id', selectedIds).eq('user_id', user?.id);
        if (error) throw error;

        const next = { ...metaByTaskId };
        selectedIds.forEach((id) => delete next[id]);
        saveMeta(next);
      } else {
        const { error } = await supabase
          .from('todos')
          .update({
            status: action === 'complete' ? 'completed' : 'pending',
            completed_at: action === 'complete' ? new Date().toISOString() : null,
          })
          .in('id', selectedIds)
          .eq('user_id', user?.id);
        if (error) throw error;
      }

      setSelectedIds([]);
      await fetchTodos();
      toast({ title: 'Bulk action complete', description: `Updated ${selectedIds.length} task(s).` });
    } catch (err: any) {
      setTodos(previousTodos);
      toast({ title: 'Bulk action failed', description: err.message, variant: 'destructive' });
    }
  };

  const startEdit = (todo: TodoItem) => {
    setEditingId(todo.id);
    setFormTitle(todo.title);
    setFormDescription(todo.description || '');
    setFormPriority(todo.priority);
    setFormDueDate(todo.due_date ? todo.due_date.slice(0, 10) : '');
    const checklist = (metaByTaskId[todo.id]?.checklist || []).map((c) => c.label).join('\n');
    setFormChecklist(checklist);
    setShowForm(true);
  };

  const toggleChecklistItem = (taskId: string, checklistId: string) => {
    const existing = metaByTaskId[taskId]?.checklist || [];
    const nextChecklist = existing.map((c) => (c.id === checklistId ? { ...c, done: !c.done } : c));
    const next = { ...metaByTaskId, [taskId]: { checklist: nextChecklist } };
    saveMeta(next);
  };

  const filteredTodos = useMemo(() => {
    const now = new Date();
    const soon = new Date();
    soon.setDate(now.getDate() + 3);

    return todos.filter((t) => {
      if (filter === 'pending' && t.status !== 'pending') return false;
      if (filter === 'completed' && t.status !== 'completed') return false;
      if (filter === 'high' && t.priority !== 'high') return false;
      if (filter === 'due-soon') {
        if (!t.due_date || t.status === 'completed') return false;
        const due = new Date(t.due_date);
        if (!(due >= now && due <= soon)) return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
    });
  }, [filter, searchQuery, todos]);

  const stats = useMemo(() => {
    const total = todos.length;
    const completed = todos.filter((t) => t.status === 'completed').length;
    const pending = total - completed;
    const highPriority = todos.filter((t) => t.priority === 'high' && t.status === 'pending').length;
    const progress = total ? Math.round((completed / total) * 100) : 0;
    return { total, pending, completed, highPriority, progress };
  }, [todos]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 pb-12 flex items-center justify-center">
        <div className="text-center">
          <FileText className="w-16 h-16 text-gray-700 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-400 mb-2">Sign in to use Do List</h3>
          <p className="text-gray-500 mb-6">Create tasks and tick off what you accomplish.</p>
          <button onClick={() => setShowAuthModal(true)} className="px-6 py-3 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-600 text-white font-semibold">
            Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      <div className="relative overflow-hidden bg-gradient-to-br from-blue-900/40 via-gray-950 to-cyan-900/30 border-b border-blue-500/10">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-600 flex items-center justify-center shadow-lg shadow-blue-500/25">
                <CheckCircle2 className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-3xl sm:text-4xl font-bold text-white">Do List</h1>
                <p className="text-blue-300/70 text-sm mt-1">Plan, execute, and tick off accomplishments.</p>
              </div>
            </div>
            <button onClick={() => { setEditingId(null); setShowForm(true); }} className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-600 text-white font-semibold hover:shadow-lg hover:shadow-blue-500/25 transition-all">
              <Plus className="w-5 h-5" /> Add Task
            </button>
          </div>

          <div className="mt-8 bg-gray-900/50 border border-gray-800/50 rounded-xl p-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 w-full sm:w-auto">
                <div><p className="text-[11px] text-gray-500">Total</p><p className="text-xl font-bold text-white">{stats.total}</p></div>
                <div><p className="text-[11px] text-gray-500">Pending</p><p className="text-xl font-bold text-amber-400">{stats.pending}</p></div>
                <div><p className="text-[11px] text-gray-500">Done</p><p className="text-xl font-bold text-emerald-400">{stats.completed}</p></div>
                <div><p className="text-[11px] text-gray-500">High</p><p className="text-xl font-bold text-red-400">{stats.highPriority}</p></div>
                <div><p className="text-[11px] text-gray-500">Progress</p><p className="text-xl font-bold text-cyan-300">{stats.progress}%</p></div>
              </div>
              <div className="w-full sm:w-72">
                <div className="h-2 rounded-full bg-gray-800 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-cyan-500 to-blue-600" style={{ width: `${stats.progress}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-2 flex-wrap">
            {(['all', 'pending', 'completed', 'high', 'due-soon'] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${filter === f ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' : 'bg-gray-900/60 text-gray-400 border border-gray-800/50 hover:text-white hover:bg-gray-800/60'}`}>
                {f === 'all' ? 'All' : f === 'pending' ? 'Pending' : f === 'completed' ? 'Completed' : f === 'high' ? 'High Priority' : 'Due Soon'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto">
            <div className="relative w-full lg:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search tasks..." className="w-full pl-10 pr-4 py-2.5 bg-gray-900/60 border border-gray-800/50 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500/50" />
            </div>
            <button onClick={() => setSearchQuery('')} className="p-2.5 rounded-lg bg-gray-900/60 border border-gray-800/50 text-gray-400 hover:text-white"><X className="w-4 h-4" /></button>
          </div>
        </div>

        {selectedIds.length > 0 && (
          <div className="mb-4 p-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 flex flex-wrap items-center gap-2 justify-between">
            <span className="text-xs text-cyan-300">{selectedIds.length} selected</span>
            <div className="flex gap-2">
              <button onClick={() => runBulkAction('complete')} className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs">Mark complete</button>
              <button onClick={() => runBulkAction('pending')} className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-300 text-xs">Mark pending</button>
              <button onClick={() => runBulkAction('delete')} className="px-3 py-1.5 rounded-lg bg-red-500/15 text-red-300 text-xs">Delete</button>
              <button onClick={() => setSelectedIds([])} className="px-3 py-1.5 rounded-lg bg-gray-700/50 text-gray-300 text-xs">Clear</button>
            </div>
          </div>
        )}

        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-xl shadow-2xl">
              <div className="flex items-center justify-between p-6 border-b border-gray-800/50">
                <h3 className="text-lg font-semibold text-white">{editingId ? 'Edit Task' : 'Add New Task'}</h3>
                <button onClick={resetForm} className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5"><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Task Title *</label>
                  <input type="text" value={formTitle} onChange={(e) => setFormTitle(e.target.value)} placeholder="What do you need to do?" className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white" required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Description</label>
                  <textarea value={formDescription} onChange={(e) => setFormDescription(e.target.value)} placeholder="Add details..." rows={3} className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white resize-none" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Priority</label>
                    <select value={formPriority} onChange={(e) => setFormPriority(e.target.value as 'low' | 'medium' | 'high')} className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white">
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Due Date</label>
                    <input type="date" value={formDueDate} onChange={(e) => setFormDueDate(e.target.value)} className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Checklist (optional, one line each)</label>
                  <textarea value={formChecklist} onChange={(e) => setFormChecklist(e.target.value)} placeholder={'Buy ingredients\nCall supplier\nSend report'} rows={4} className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white resize-none" />
                </div>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={resetForm} className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300">Cancel</button>
                  <button type="submit" disabled={submitting} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-blue-500 to-cyan-600 text-white font-semibold disabled:opacity-50">
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    {submitting ? 'Saving...' : editingId ? 'Update Task' : 'Add Task'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 text-blue-400 animate-spin" /></div>
        ) : filteredTodos.length === 0 ? (
          <div className="text-center py-20">
            <FileText className="w-16 h-16 text-gray-700 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-400 mb-2">No Tasks Found</h3>
            <p className="text-gray-500 mb-6">Create tasks and start ticking off accomplishments.</p>
            <button onClick={() => setShowForm(true)} className="px-6 py-3 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-600 text-white font-semibold">Add Task</button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTodos.map((todo) => {
              const checklist = metaByTaskId[todo.id]?.checklist || [];
              const checklistDone = checklist.filter((c) => c.done).length;
              return (
                <div key={todo.id} className={`bg-gray-900/60 border rounded-xl p-4 transition-all ${todo.status === 'completed' ? 'border-emerald-500/20 bg-emerald-950/5' : todo.priority === 'high' ? 'border-red-500/30 bg-red-950/10' : 'border-gray-800/50'}`}>
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(todo.id)}
                      onChange={(e) => setSelectedIds((prev) => e.target.checked ? [...prev, todo.id] : prev.filter((x) => x !== todo.id))}
                      className="mt-1"
                    />

                    <button onClick={() => toggleCompleted(todo)} className={`flex-shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${todo.status === 'completed' ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'border-gray-600 hover:border-blue-400'}`}>
                      {todo.status === 'completed' && <Check className="w-4 h-4" />}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h4 className={`text-sm font-semibold ${todo.status === 'completed' ? 'text-gray-500 line-through' : 'text-white'}`}>{todo.title}</h4>
                        {todo.priority === 'high' && <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-red-500/15 text-red-400 border border-red-500/25">HIGH</span>}
                        {todo.due_date && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/25 flex items-center gap-1">
                            <CalendarDays className="w-3 h-3" /> {new Date(todo.due_date).toLocaleDateString()}
                          </span>
                        )}
                      </div>

                      {todo.description && <p className={`text-xs ${todo.status === 'completed' ? 'text-gray-600' : 'text-gray-400'} mb-2`}>{todo.description}</p>}

                      {checklist.length > 0 && (
                        <div className="rounded-lg border border-gray-800/60 bg-black/20 p-2.5 mb-2">
                          <div className="flex items-center gap-2 mb-2">
                            <ListChecks className="w-3.5 h-3.5 text-cyan-400" />
                            <span className="text-[11px] text-cyan-300">Checklist {checklistDone}/{checklist.length}</span>
                          </div>
                          <div className="space-y-1.5">
                            {checklist.map((item) => (
                              <label key={item.id} className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
                                <input type="checkbox" checked={item.done} onChange={() => toggleChecklistItem(todo.id, item.id)} />
                                <span className={item.done ? 'line-through text-gray-500' : ''}>{item.label}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-3 text-xs text-gray-500">
                        <span className="flex items-center gap-1"><Clock className="w-3 h-3" />Created {new Date(todo.created_at).toLocaleDateString()}</span>
                        {todo.status === 'completed' && todo.completed_at && <span className="text-emerald-400/70">Completed {new Date(todo.completed_at).toLocaleDateString()}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button onClick={() => startEdit(todo)} className="p-2 rounded-lg text-gray-400 hover:text-cyan-300 hover:bg-cyan-500/10" title="Edit">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => toggleCompleted(todo)} className="p-2 rounded-lg text-gray-400 hover:text-emerald-300 hover:bg-emerald-500/10" title="Toggle status">
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button onClick={() => deleteTodo(todo.id)} className="p-2 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10" title="Delete">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default DoList;
