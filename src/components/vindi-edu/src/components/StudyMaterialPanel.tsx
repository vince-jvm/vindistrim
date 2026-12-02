import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Upload, FileText, Trash2, Download, Loader2, AlertCircle, CheckCircle2, Plus } from 'lucide-react';
import { supabase } from '@vindi-edu/lib/supabase';

interface Material {
  id: string;
  title: string;
  file_name: string;
  subject: string;
  material_type: string;
  created_at: string;
  download_count: number;
  file_url?: string;
}

interface StudyMaterialPanelProps {
  classId?: string;
  className?: string;
  isTeacher?: boolean;
}

export default function StudyMaterialPanel({ classId = '', className = '', isTeacher = true }: StudyMaterialPanelProps) {
  const { profile } = useAuth();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    subject: '',
    material_type: 'document',
    file: null as File | null,
  });

  useEffect(() => {
    if (classId) {
      loadMaterials();
    }
  }, [classId, profile]);

  const loadMaterials = async () => {
    if (!classId) return;
    
    try {
      setLoading(true);
      const { data, error: err } = await supabase
        .from('study_materials')
        .select('id, title, file_name, subject, material_type, created_at, download_count, file_url')
        .eq('class_id', classId)
        .eq('is_published', true)
        .order('created_at', { ascending: false });

      if (err) throw err;
      setMaterials(data || []);
    } catch (err: any) {
      console.error('Error loading materials:', err);
      setError('Failed to load study materials');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.file || !formData.title || !formData.subject || !classId) {
      setError('Please fill in all fields');
      return;
    }

    setUploading(true);
    setError('');

    try {
      // Generate unique file path
      const fileExt = formData.file.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
      const filePath = `materials/${classId}/${fileName}`;

      // Upload to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from('study-materials')
        .upload(filePath, formData.file);

      if (uploadError) throw uploadError;

      // Get public URL
      const { data } = supabase.storage
        .from('study-materials')
        .getPublicUrl(filePath);

      // Save metadata to database
      const { error: dbError } = await supabase
        .from('study_materials')
        .insert({
          class_id: classId,
          uploaded_by: profile?.id,
          title: formData.title,
          subject: formData.subject,
          material_type: formData.material_type,
          file_url: data?.publicUrl,
          file_name: formData.file.name,
          file_size: formData.file.size,
          file_type: formData.file.type,
          is_published: true,
        });

      if (dbError) throw dbError;

      setSuccess('Material uploaded successfully!');
      setFormData({ title: '', subject: '', material_type: 'document', file: null });
      setIsOpen(false);
      await loadMaterials();

      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to upload material');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (material: Material) => {
    try {
      if (!material.file_url) return;

      // Track download
      await supabase
        .from('material_downloads')
        .insert({
          material_id: material.id,
          student_id: profile?.id,
        });

      // Open file in new tab
      window.open(material.file_url, '_blank');
    } catch (err) {
      console.error('Error tracking download:', err);
    }
  };

  const handleDelete = async (materialId: string) => {
    if (!window.confirm('Are you sure you want to delete this material?')) return;

    try {
      const { error: err } = await supabase
        .from('study_materials')
        .delete()
        .eq('id', materialId);

      if (err) throw err;
      await loadMaterials();
      setSuccess('Material deleted');
      setTimeout(() => setSuccess(''), 2000);
    } catch (err: any) {
      setError(err.message || 'Failed to delete material');
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  if (isTeacher) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="font-bold text-gray-900">Study Materials</h3>
            <p className="text-sm text-gray-500">Upload resources for {className}</p>
          </div>
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> Upload Material
          </button>
        </div>

        {isOpen && (
          <form onSubmit={handleFileUpload} className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Chapter 5: Photosynthesis"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  placeholder="Biology"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Material Type</label>
              <select
                value={formData.material_type}
                onChange={(e) => setFormData({ ...formData, material_type: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
              >
                <option value="document">Document (PDF, Word, etc.)</option>
                <option value="video">Video</option>
                <option value="audio">Audio</option>
                <option value="image">Image</option>
                <option value="link">Link</option>
              </select>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Upload File</label>
              <input
                type="file"
                required
                onChange={(e) => setFormData({ ...formData, file: e.target.files?.[0] || null })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={uploading}
                className="flex-1 bg-emerald-600 text-white py-2 rounded-lg font-medium hover:bg-emerald-700 disabled:opacity-60 transition flex items-center justify-center gap-2"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {uploading ? 'Uploading...' : 'Upload'}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="flex-1 bg-gray-200 text-gray-700 py-2 rounded-lg font-medium hover:bg-gray-300 transition"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {success && (
          <div className="flex items-start gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700 mb-4">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}

        <div className="space-y-2">
          {loading ? (
            <div className="text-center py-8 text-gray-500">Loading materials...</div>
          ) : materials.length > 0 ? (
            materials.map((material) => (
              <div key={material.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <FileText className="w-5 h-5 text-blue-600 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-gray-900 truncate">{material.title}</p>
                    <p className="text-xs text-gray-500">{material.subject} • {formatDate(material.created_at)}</p>
                  </div>
                </div>
                {isTeacher && (
                  <button
                    onClick={() => handleDelete(material.id)}
                    className="text-red-600 hover:bg-red-50 p-2 rounded-lg transition"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          ) : (
            <div className="text-center py-8 text-gray-500">No materials uploaded yet</div>
          )}
        </div>
      </div>
    );
  }

  // Student view
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div>
        <h3 className="font-bold text-gray-900 mb-4">Study Materials</h3>
        <div className="space-y-2">
          {loading ? (
            <div className="text-center py-8 text-gray-500">Loading materials...</div>
          ) : materials.length > 0 ? (
            materials.map((material) => (
              <div key={material.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <FileText className="w-5 h-5 text-blue-600 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-gray-900 truncate">{material.title}</p>
                    <p className="text-xs text-gray-500">{material.subject} • {material.download_count} downloads</p>
                  </div>
                </div>
                <button
                  onClick={() => handleDownload(material)}
                  className="text-emerald-600 hover:bg-emerald-50 p-2 rounded-lg transition flex-shrink-0"
                  title="Download"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>
            ))
          ) : (
            <div className="text-center py-8 text-gray-500">No materials available yet</div>
          )}
        </div>
      </div>
    </div>
  );
}
