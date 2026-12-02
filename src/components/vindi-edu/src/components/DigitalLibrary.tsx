import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { BookOpen, Tv, Loader2, AlertCircle, FileText, Video, Download } from 'lucide-react';

interface TVChannel {
  id: string;
  channel_name: string;
  channel_description: string;
  channel_url: string;
  thumbnail_url?: string;
  category: string;
  is_live: boolean;
}

interface StudyMaterial {
  id: string;
  title: string;
  subject: string;
  material_type: 'pdf' | 'document' | 'video' | 'image' | 'other';
  file_url: string;
  download_count: number;
  uploaded_by: string;
  class_id: string;
}

interface DigitalLibraryItem {
  type: 'channel' | 'material';
  data: TVChannel | StudyMaterial;
}

export default function DigitalLibrary() {
  const { profile, school } = useAuth();
  const [items, setItems] = useState<DigitalLibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<'all' | 'channels' | 'materials'>('all');
  const [error, setError] = useState('');

  const materialSubjects = ['all', 'science', 'mathematics', 'english', 'history', 'geography', 'languages', 'arts', 'pe'];

  useEffect(() => {
    if (profile?.id) {
      loadDigitalLibrary();
    }
  }, [profile?.id, profile?.school_id, school?.id, selectedCategory, selectedType]);

  const loadDigitalLibrary = async () => {
    if (!school?.id || !profile?.id) return;

    try {
      setLoading(true);
      setError('');
      const libraryItems: DigitalLibraryItem[] = [];

      const schoolId = school?.id || profile.school_id;

      // Load TV Channels (all students in the school can see them)
      if (schoolId && (selectedType === 'all' || selectedType === 'channels')) {
        const { data: channels, error: channelError } = await supabase
          .from('school_tv_channels')
          .select('*')
          .eq('school_id', schoolId)
          .eq('status', 'active')
          .order('created_at', { ascending: false });

        if (channelError) throw channelError;

        const filteredChannels = channels || [];
        const categoryFiltered =
          selectedCategory === 'all'
            ? filteredChannels
            : filteredChannels.filter((c) => c.category === selectedCategory);

        categoryFiltered.forEach((channel) => {
          libraryItems.push({
            type: 'channel',
            data: channel,
          });
        });
      }

      // Load Study Materials (only for student's classes)
      if ((selectedType === 'all' || selectedType === 'materials') && profile.role === 'student') {
        // Get classes student is enrolled in
        const { data: enrollments, error: enrollmentError } = await supabase
          .from('class_enrollments')
          .select('class_id')
          .eq('student_id', profile.id);

        if (enrollmentError) throw enrollmentError;

        if (enrollments && enrollments.length > 0) {
          const enrolledClassIds = enrollments.map((e) => e.class_id).filter(Boolean);
          const { data: classes, error: classError } = await supabase
            .from('classes')
            .select('id, school_id')
            .in('id', enrolledClassIds);

          if (classError) throw classError;

          const classIds = (classes || [])
            .filter((classRow) => !schoolId || classRow.school_id === schoolId)
            .map((classRow) => classRow.id);

          if (classIds.length === 0) {
            setItems(libraryItems);
            return;
          }

          const { data: materials, error: materialError } = await supabase
            .from('study_materials')
            .select('*')
            .in('class_id', classIds)
            .order('created_at', { ascending: false });

          if (materialError) throw materialError;

          const filteredMaterials = materials || [];
          const subjectFiltered =
            selectedCategory === 'all'
              ? filteredMaterials
              : filteredMaterials.filter((m) => m.subject.toLowerCase() === selectedCategory);

          subjectFiltered.forEach((material) => {
            libraryItems.push({
              type: 'material',
              data: material,
            });
          });
        }
      }

      setItems(libraryItems);
    } catch (err: any) {
      console.error('Error loading digital library:', err);
      setError(err.message || 'Failed to load digital library');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = (url: string, title: string) => {
    // Track download in material
    const a = document.createElement('a');
    a.href = url;
    a.download = title;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const trackChannelView = async (channelId: string) => {
    try {
      await supabase
        .from('tv_channel_views')
        .insert({
          channel_id: channelId,
          student_id: profile?.id,
        });
    } catch (err) {
      console.error('Error tracking channel view:', err);
    }
  };

  const getMaterialIcon = (materialType: string) => {
    switch (materialType) {
      case 'video':
        return <Video className="w-5 h-5 text-blue-600" />;
      case 'pdf':
      case 'document':
        return <FileText className="w-5 h-5 text-red-600" />;
      default:
        return <BookOpen className="w-5 h-5 text-purple-600" />;
    }
  };

  if (!profile || profile.role === 'admin') return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <BookOpen className="w-7 h-7 text-purple-600" />
          Digital Library
        </h2>
        <p className="text-gray-600 mt-1">Access school TV channels and class study materials</p>
      </div>

      {/* Filter Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-white p-4 rounded-lg border border-gray-200">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Content Type</label>
          <div className="flex gap-2">
            {(['all', 'channels', 'materials'] as const).map((type) => (
              <button
                key={type}
                onClick={() => setSelectedType(type)}
                className={`px-4 py-2 rounded-lg font-medium transition ${
                  selectedType === type
                    ? 'bg-purple-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {type === 'all' ? 'All' : type === 'channels' ? 'Channels' : 'Materials'}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            {selectedType === 'materials' ? 'Subject' : 'Category'}
          </label>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
          >
            {(selectedType === 'materials' ? materialSubjects : ['all', 'general', 'science', 'mathematics', 'languages', 'arts', 'sports', 'assembly', 'other']).map((cat) => (
              <option key={cat} value={cat}>
                {cat.charAt(0).toUpperCase() + cat.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
          <p className="text-red-700">{error}</p>
        </div>
      )}

      {/* Content Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
        </div>
      ) : items.length === 0 ? (
        <div className="p-12 bg-gray-50 rounded-lg text-center">
          <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-600 font-medium">No content found</p>
          <p className="text-sm text-gray-500 mt-1">
            {selectedType === 'materials' && profile.role === 'student'
              ? 'Your teachers will add study materials here'
              : 'No TV channels or materials available yet'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item, idx) => {
            if (item.type === 'channel') {
              const channel = item.data as TVChannel;
              return (
                <div
                  key={`channel-${channel.id}`}
                  className="bg-white rounded-lg shadow-md hover:shadow-xl transition overflow-hidden border border-gray-100"
                >
                  {channel.thumbnail_url && (
                    <img
                      src={channel.thumbnail_url}
                      alt={channel.channel_name}
                      className="w-full h-48 object-cover"
                      onError={(e) => (e.currentTarget.style.display = 'none')}
                    />
                  )}
                  {!channel.thumbnail_url && (
                    <div className="w-full h-48 bg-gradient-to-br from-purple-400 to-pink-400 flex items-center justify-center">
                      <Tv className="w-12 h-12 text-white" />
                    </div>
                  )}

                  <div className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <h3 className="font-bold text-gray-900 flex-1">{channel.channel_name}</h3>
                      {channel.is_live && (
                        <span className="bg-red-600 text-white text-xs px-2 py-0.5 rounded-full font-bold flex-shrink-0 ml-2">
                          LIVE
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-gray-600 line-clamp-2 mb-3">{channel.channel_description}</p>

                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded capitalize font-medium">
                        {channel.category}
                      </span>
                    </div>

                    <a
                      href={channel.channel_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackChannelView(channel.id)}
                      className="w-full py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-medium rounded-lg hover:shadow-lg transition flex items-center justify-center gap-2"
                    >
                      <Tv className="w-4 h-4" />
                      Watch Now
                    </a>
                  </div>
                </div>
              );
            } else {
              const material = item.data as StudyMaterial;
              return (
                <div
                  key={`material-${material.id}`}
                  className="bg-white rounded-lg shadow-md hover:shadow-xl transition overflow-hidden border border-gray-100 p-4 flex flex-col"
                >
                  <div className="flex items-start gap-3 mb-3">
                    {getMaterialIcon(material.material_type)}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-gray-900 truncate">{material.title}</h3>
                      <p className="text-xs text-gray-500 capitalize">{material.subject}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between py-3 border-t border-gray-100 text-xs text-gray-600">
                    <span className="capitalize font-medium">{material.material_type}</span>
                    <span className="flex items-center gap-1">
                      <Download className="w-3 h-3" />
                      {material.download_count || 0} downloads
                    </span>
                  </div>

                  <button
                    onClick={() => handleDownload(material.file_url, material.title)}
                    className="w-full mt-auto py-2 bg-gradient-to-r from-blue-600 to-blue-500 text-white font-medium rounded-lg hover:shadow-lg transition flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    Download
                  </button>
                </div>
              );
            }
          })}
        </div>
      )}

      {/* Student Info */}
      {profile.role === 'student' && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <p className="text-sm text-blue-700">
            📚 This library shows TV channels for your school and study materials for your classes. Check back regularly for new content!
          </p>
        </div>
      )}
    </div>
  );
}
