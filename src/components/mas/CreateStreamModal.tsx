import React, { useEffect, useRef, useState } from 'react';
import { X, Calendar, Clock, MapPin, Camera, Type, FileText, Loader2, Tv, Smartphone, Monitor, Radio } from 'lucide-react';
import { Image, Upload } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/components/ui/use-toast';
import { getStreamThumbnailValidationError, uploadStreamThumbnail } from '@/lib/stream-thumbnail';

interface CreateStreamModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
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
  { value: 'church', label: 'Church', color: 'from-amber-500 to-yellow-600' },
  { value: 'other', label: 'Other', color: 'from-slate-500 to-gray-600' },
];


const cameraTypes = [
  { value: 'phone', label: 'Phone Camera', icon: Smartphone, desc: 'Stream from mobile device' },
  { value: 'webcam', label: 'Laptop Webcam', icon: Monitor, desc: 'Stream from laptop camera' },
  { value: 'external', label: 'External Camera', icon: Camera, desc: 'Veo Camera / RTMP' },
  { value: 'multi', label: 'Multi-Camera', icon: Tv, desc: 'Multiple camera setup' },
];

const CreateStreamModal: React.FC<CreateStreamModalProps> = ({ isOpen, onClose, onCreated }) => {
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sportType, setSportType] = useState('football');
  const [cameraType, setCameraType] = useState('multi');
  const [venue, setVenue] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState('');
  const thumbnailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!thumbnailFile) {
      setThumbnailPreviewUrl('');
      return;
    }

    const previewUrl = URL.createObjectURL(thumbnailFile);
    setThumbnailPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [thumbnailFile]);

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!title.trim()) newErrors.title = 'Title is required';
    if (title.trim().length < 5) newErrors.title = 'Title must be at least 5 characters';
    if (!date) newErrors.date = 'Date is required';
    if (!time) newErrors.time = 'Time is required';
    if (date && time) {
      const scheduledDate = new Date(`${date}T${time}`);
      if (scheduledDate <= new Date()) {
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
      const startTime = new Date(`${date}T${time}`).toISOString();
      const thumbnailUrl = thumbnailFile
        ? await uploadStreamThumbnail(thumbnailFile, user?.id || '')
        : null;
      const { error } = await supabase.from('streams').insert({
        user_id: user?.id,
        title: title.trim(),
        description: description.trim() || null,
        sport_type: sportType,
        camera_type: cameraType,
        venue: venue.trim() || null,
        start_time: startTime,
        status: 'scheduled',
        viewer_count: 0,
        thumbnail_url: thumbnailUrl,
      });

      if (error) throw error;

      toast({
        title: 'Stream Scheduled',
        description: `"${title}" has been scheduled for ${new Date(startTime).toLocaleString()}`,
      });

      // Reset form
      setTitle('');
      setDescription('');
      setSportType('football');
      setCameraType('multi');
      setVenue('');
      setDate('');
      setTime('');
      setErrors({});
      setThumbnailFile(null);
      if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
      onCreated();
      onClose();
    } catch (err: any) {
      toast({
        title: 'Error',
        description: err.message || 'Failed to create stream',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl shadow-black/50">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-gray-900/95 backdrop-blur-sm border-b border-gray-800/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center">
              <Radio className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Schedule New Stream</h2>
              <p className="text-xs text-gray-500">Set up your upcoming broadcast</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Title */}
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
              <Type className="w-4 h-4 text-gray-500" />
              Stream Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Premier League: Arsenal vs Chelsea"
              className={`w-full px-4 py-3 rounded-xl bg-gray-800/50 border ${
                errors.title ? 'border-red-500/50' : 'border-gray-700/50'
              } text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25 transition-all`}
            />
            {errors.title && <p className="mt-1.5 text-xs text-red-400">{errors.title}</p>}
          </div>

          {/* Description */}
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
              <FileText className="w-4 h-4 text-gray-500" />
              Description <span className="text-gray-600 font-normal">(optional)</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of the match or event..."
              rows={3}
              className="w-full px-4 py-3 rounded-xl bg-gray-800/50 border border-gray-700/50 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25 transition-all resize-none"
            />
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
                <Calendar className="w-4 h-4 text-gray-500" />
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
                className={`w-full px-4 py-3 rounded-xl bg-gray-800/50 border ${
                  errors.date ? 'border-red-500/50' : 'border-gray-700/50'
                } text-white focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25 transition-all [color-scheme:dark]`}
              />
              {errors.date && <p className="mt-1.5 text-xs text-red-400">{errors.date}</p>}
            </div>
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
                <Clock className="w-4 h-4 text-gray-500" />
                Time
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={`w-full px-4 py-3 rounded-xl bg-gray-800/50 border ${
                  errors.time ? 'border-red-500/50' : 'border-gray-700/50'
                } text-white focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25 transition-all [color-scheme:dark]`}
              />
              {errors.time && <p className="mt-1.5 text-xs text-red-400">{errors.time}</p>}
            </div>
          </div>

          {/* Venue */}
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
              <MapPin className="w-4 h-4 text-gray-500" />
              Venue <span className="text-gray-600 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="e.g. Emirates Stadium, London"
              className="w-full px-4 py-3 rounded-xl bg-gray-800/50 border border-gray-700/50 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25 transition-all"
            />
          </div>

          {/* Sport Type */}
          <div>
            <label className="text-sm font-medium text-gray-300 mb-3 block">Sport Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {sportTypes.map((sport) => (
                <button
                  key={sport.value}
                  type="button"
                  onClick={() => setSportType(sport.value)}
                  className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    sportType === sport.value
                      ? `bg-gradient-to-r ${sport.color} text-white shadow-lg`
                      : 'bg-gray-800/50 border border-gray-700/50 text-gray-400 hover:text-white hover:border-gray-600'
                  }`}
                >
                  {sport.label}
                </button>
              ))}
            </div>
          </div>

          {/* Camera Configuration */}
          <div>
            <label className="text-sm font-medium text-gray-300 mb-3 block">Camera Configuration</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {cameraTypes.map((cam) => {
                const Icon = cam.icon;
                return (
                  <button
                    key={cam.value}
                    type="button"
                    onClick={() => setCameraType(cam.value)}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all ${
                      cameraType === cam.value
                        ? 'bg-cyan-500/10 border-2 border-cyan-500/40 text-white'
                        : 'bg-gray-800/50 border-2 border-transparent text-gray-400 hover:text-white hover:bg-gray-800'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      cameraType === cam.value ? 'bg-cyan-500/20' : 'bg-gray-700/50'
                    }`}>
                      <Icon className={`w-4.5 h-4.5 ${cameraType === cam.value ? 'text-cyan-400' : 'text-gray-500'}`} />
                    </div>
                    <div>
                      <div className="text-sm font-medium">{cam.label}</div>
                      <div className="text-xs text-gray-500">{cam.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Thumbnail / Poster */}
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
              <Image className="w-4 h-4 text-gray-500" />
              Thumbnail / Poster Image <span className="text-gray-600 font-normal">(optional)</span>
            </label>
            <input
              ref={thumbnailInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const validationError = getStreamThumbnailValidationError(file);
                if (validationError) {
                  toast({ title: 'Unable to use image', description: validationError });
                  event.target.value = '';
                  return;
                }
                setThumbnailFile(file);
              }}
            />
            <button
              type="button"
              onClick={() => thumbnailInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-700/50 bg-gray-800/50 px-4 py-3 text-sm font-medium text-gray-300 transition-all hover:border-cyan-500/50 hover:text-white"
            >
              <Upload className="w-4 h-4" />
              {thumbnailFile ? 'Choose a different image' : 'Choose image from computer'}
            </button>
            {thumbnailPreviewUrl && (
              <div className="mt-3 relative rounded-xl overflow-hidden border border-gray-700/50 aspect-video bg-gray-800/50">
                <img
                  src={thumbnailPreviewUrl}
                  alt="Thumbnail preview"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setThumbnailFile(null);
                    if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
                  }}
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center text-gray-300 hover:text-white hover:bg-black/80 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <p className="mt-1.5 text-xs text-gray-500">JPEG, PNG, or WebP · up to 10 MB</p>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2 border-t border-gray-800/50">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-3 rounded-xl bg-gray-800/50 border border-gray-700/50 text-gray-300 font-medium hover:bg-gray-800 transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Scheduling...
                </>
              ) : (
                <>
                  <Calendar className="w-4 h-4" />
                  Schedule Stream
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateStreamModal;
