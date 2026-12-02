import React, { useState, useEffect } from 'react';
import { X, Calendar, Clock, MapPin, Type, FileText, Loader2, Pencil } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/use-toast';

export interface ScheduledStreamData {
  id: string;
  title: string;
  description?: string | null;
  sport_type: string;
  scheduled_start: string;
  scheduled_end?: string | null;
  venue?: string | null;
  status?: string;
  reminder_count?: number;
  created_at?: string;
}

interface ScheduleStreamFormProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void;
  editData?: ScheduledStreamData | null;
}

const sportTypes = [
  { value: 'soccer', label: 'Soccer', color: 'from-green-500 to-emerald-600' },
  { value: 'football', label: 'American Football', color: 'from-lime-500 to-green-600' },
  { value: 'basketball', label: 'Basketball', color: 'from-orange-500 to-amber-600' },
  { value: 'tennis', label: 'Tennis', color: 'from-yellow-500 to-lime-600' },
  { value: 'mma', label: 'MMA / UFC', color: 'from-red-500 to-rose-600' },
  { value: 'cricket', label: 'Cricket', color: 'from-blue-500 to-indigo-600' },
  { value: 'rugby', label: 'Rugby', color: 'from-purple-500 to-violet-600' },
  { value: 'hockey', label: 'Hockey', color: 'from-cyan-500 to-teal-600' },
  { value: 'baseball', label: 'Baseball', color: 'from-pink-500 to-fuchsia-600' },
  { value: 'other', label: 'Other', color: 'from-slate-500 to-gray-600' },
];

const ScheduleStreamForm: React.FC<ScheduleStreamFormProps> = ({ isOpen, onClose, onCreated, editData }) => {
  const isEditing = !!editData;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sportType, setSportType] = useState('football');
  const [venue, setVenue] = useState('');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Populate form when editing
  useEffect(() => {
    if (isOpen && editData) {
      setTitle(editData.title || '');
      setDescription(editData.description || '');
      setSportType(editData.sport_type || 'football');
      setVenue(editData.venue || '');
      if (editData.scheduled_start) {
        const startDate = new Date(editData.scheduled_start);
        setDate(startDate.toISOString().split('T')[0]);
        setStartTime(startDate.toTimeString().slice(0, 5));
      }
      if (editData.scheduled_end) {
        const endDate = new Date(editData.scheduled_end);
        setEndTime(endDate.toTimeString().slice(0, 5));
      } else {
        setEndTime('');
      }
    } else if (isOpen && !editData) {
      setTitle('');
      setDescription('');
      setSportType('football');
      setVenue('');
      setDate('');
      setStartTime('');
      setEndTime('');
    }
    setErrors({});
  }, [isOpen, editData]);

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!title.trim()) newErrors.title = 'Title is required';
    if (title.trim().length > 0 && title.trim().length < 5) newErrors.title = 'Title must be at least 5 characters';
    if (!date) newErrors.date = 'Date is required';
    if (!startTime) newErrors.startTime = 'Start time is required';
    if (date && startTime) {
      const scheduledDate = new Date(`${date}T${startTime}`);
      if (scheduledDate <= new Date() && !isEditing) {
        newErrors.date = 'Scheduled time must be in the future';
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const scheduledStart = new Date(`${date}T${startTime}`).toISOString();
      const scheduledEnd = endTime ? new Date(`${date}T${endTime}`).toISOString() : null;

      if (isEditing && editData) {
        // Update existing scheduled stream
        const { data, error } = await supabase.functions.invoke('manage-schedule', {
          body: {
            action: 'update',
            id: editData.id,
            title: title.trim(),
            description: description.trim() || null,
            sport_type: sportType,
            scheduled_start: scheduledStart,
            scheduled_end: scheduledEnd,
            venue: venue.trim() || null,
          },
        });

        if (error) throw error;
        if (data?.error) throw new Error(data.error);

        toast({
          title: 'Stream Updated',
          description: `"${title}" has been updated successfully.`,
        });
      } else {
        // Create new scheduled stream
        const { data, error } = await supabase.functions.invoke('manage-schedule', {
          body: {
            action: 'create',
            title: title.trim(),
            description: description.trim() || null,
            sport_type: sportType,
            scheduled_start: scheduledStart,
            scheduled_end: scheduledEnd,
            venue: venue.trim() || null,
          },
        });

        if (error) throw error;
        if (data?.error) throw new Error(data.error);

        toast({
          title: 'Stream Scheduled',
          description: `"${title}" scheduled for ${new Date(scheduledStart).toLocaleString()}`,
        });
      }

      onCreated?.();
      onClose();
    } catch (err: any) {
      toast({
        title: 'Error',
        description: err.message || `Failed to ${isEditing ? 'update' : 'schedule'} stream`,
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl shadow-black/50">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-gray-900/95 backdrop-blur-sm border-b border-gray-800/50">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isEditing ? 'bg-gradient-to-br from-amber-500 to-orange-600' : 'bg-gradient-to-br from-cyan-500 to-blue-600'}`}>
              {isEditing ? <Pencil className="w-5 h-5 text-white" /> : <Calendar className="w-5 h-5 text-white" />}
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">{isEditing ? 'Edit Scheduled Stream' : 'Schedule Stream'}</h2>
              <p className="text-xs text-gray-500">{isEditing ? 'Update your scheduled broadcast' : 'Plan your upcoming broadcast'}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
              <Type className="w-4 h-4 text-gray-500" /> Stream Title
            </label>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Premier League: Arsenal vs Chelsea"
              className={`w-full px-4 py-3 rounded-xl bg-gray-800/50 border ${errors.title ? 'border-red-500/50' : 'border-gray-700/50'} text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25 transition-all`} />
            {errors.title && <p className="mt-1.5 text-xs text-red-400">{errors.title}</p>}
          </div>

          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
              <FileText className="w-4 h-4 text-gray-500" /> Description <span className="text-gray-600 font-normal">(optional)</span>
            </label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of the match or event..." rows={3}
              className="w-full px-4 py-3 rounded-xl bg-gray-800/50 border border-gray-700/50 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25 transition-all resize-none" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
                <Calendar className="w-4 h-4 text-gray-500" /> Date
              </label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
                className={`w-full px-4 py-3 rounded-xl bg-gray-800/50 border ${errors.date ? 'border-red-500/50' : 'border-gray-700/50'} text-white focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25 transition-all [color-scheme:dark]`} />
              {errors.date && <p className="mt-1.5 text-xs text-red-400">{errors.date}</p>}
            </div>
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
                <Clock className="w-4 h-4 text-gray-500" /> Start Time
              </label>
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)}
                className={`w-full px-4 py-3 rounded-xl bg-gray-800/50 border ${errors.startTime ? 'border-red-500/50' : 'border-gray-700/50'} text-white focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25 transition-all [color-scheme:dark]`} />
              {errors.startTime && <p className="mt-1.5 text-xs text-red-400">{errors.startTime}</p>}
            </div>
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
                <Clock className="w-4 h-4 text-gray-500" /> End Time <span className="text-gray-600 font-normal">(opt)</span>
              </label>
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-gray-800/50 border border-gray-700/50 text-white focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25 transition-all [color-scheme:dark]" />
            </div>
          </div>

          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
              <MapPin className="w-4 h-4 text-gray-500" /> Venue <span className="text-gray-600 font-normal">(optional)</span>
            </label>
            <input type="text" value={venue} onChange={(e) => setVenue(e.target.value)}
              placeholder="e.g. Emirates Stadium, London"
              className="w-full px-4 py-3 rounded-xl bg-gray-800/50 border border-gray-700/50 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25 transition-all" />
          </div>

          <div>
            <label className="text-sm font-medium text-gray-300 mb-3 block">Sport Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {sportTypes.map((sport) => (
                <button key={sport.value} type="button" onClick={() => setSportType(sport.value)}
                  className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    sportType === sport.value
                      ? `bg-gradient-to-r ${sport.color} text-white shadow-lg`
                      : 'bg-gray-800/50 border border-gray-700/50 text-gray-400 hover:text-white hover:border-gray-600'
                  }`}>
                  {sport.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2 border-t border-gray-800/50">
            <button type="button" onClick={onClose}
              className="flex-1 px-4 py-3 rounded-xl bg-gray-800/50 border border-gray-700/50 text-gray-300 font-medium hover:bg-gray-800 transition-all">
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-white font-semibold hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                isEditing
                  ? 'bg-gradient-to-r from-amber-500 to-orange-600 hover:shadow-amber-500/25'
                  : 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:shadow-cyan-500/25'
              }`}>
              {isSubmitting ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> {isEditing ? 'Updating...' : 'Scheduling...'}</>
              ) : (
                <>{isEditing ? <Pencil className="w-4 h-4" /> : <Calendar className="w-4 h-4" />} {isEditing ? 'Update Stream' : 'Schedule Stream'}</>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ScheduleStreamForm;
