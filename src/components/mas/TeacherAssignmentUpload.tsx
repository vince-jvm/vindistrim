import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Upload, X, AlertCircle, CheckCircle } from 'lucide-react';
import assignmentService from '@/lib/assignmentService';
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';

interface TeacherAssignmentUploadProps {
  classId: string;
  teacherId: string;
  onAssignmentCreated?: () => void;
}

export default function TeacherAssignmentUpload({
  classId,
  teacherId,
  onAssignmentCreated,
}: TeacherAssignmentUploadProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [publishNow, setPublishNow] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate PDF file
    if (file.type !== 'application/pdf') {
      setError('Please select a PDF file');
      setSelectedFile(null);
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setError('File size must be less than 50MB');
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
    setError('');
  };

  const handleUpload = async () => {
    if (!title.trim() || !selectedFile) {
      setError('Please fill in title and select a file');
      return;
    }

    setIsLoading(true);
    setError('');
    setSuccess('');

    try {
      // Create unique file path
      const timestamp = Date.now();
      const fileName = `${classId}/${timestamp}-${selectedFile.name}`;

      // Upload to Supabase Storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('assignments')
        .upload(fileName, selectedFile);

      if (uploadError) throw uploadError;

      // Create assignment record in database
      await assignmentService.createAssignment(
        classId,
        teacherId,
        title,
        description,
        instructions,
        uploadData.path,
        'pdf',
        dueDate || undefined,
        publishNow,
        publishNow ? new Date().toISOString() : undefined
      );

      setSuccess('Assignment uploaded successfully!');
      setTitle('');
      setDescription('');
      setInstructions('');
      setDueDate('');
      setSelectedFile(null);

      // Reset file input
      const fileInput = document.getElementById('assignment-file') as HTMLInputElement;
      if (fileInput) fileInput.value = '';

      setTimeout(() => {
        setSuccess('');
        onAssignmentCreated?.();
      }, 2000);
    } catch (err) {
      console.error('Upload error:', err);
      setError(err instanceof Error ? err.message : 'Failed to upload assignment');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-2xl bg-slate-900 border-slate-700 p-6">
      <h3 className="text-lg font-semibold text-white mb-4">Upload Assignment</h3>

      <div className="space-y-4">
        {/* Title */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">
            Assignment Title *
          </label>
          <Input
            placeholder="e.g., Chapter 5 Reading Assignment"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="bg-slate-800 border-slate-600 text-white placeholder-gray-500"
          />
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">
            Description
          </label>
          <Textarea
            placeholder="Brief description of the assignment"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            className="bg-slate-800 border-slate-600 text-white placeholder-gray-500"
          />
        </div>

        {/* Instructions */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">
            Instructions
          </label>
          <Textarea
            placeholder="Detailed instructions for students"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={3}
            className="bg-slate-800 border-slate-600 text-white placeholder-gray-500"
          />
        </div>

        {/* Due Date */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">
            Due Date
          </label>
          <Input
            type="datetime-local"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="bg-slate-800 border-slate-600 text-white"
          />
        </div>

        {/* File Upload */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Assignment File (PDF) *
          </label>
          <div className="relative">
            <input
              id="assignment-file"
              type="file"
              accept=".pdf"
              onChange={handleFileSelect}
              className="hidden"
            />
            <label
              htmlFor="assignment-file"
              className="flex items-center justify-center w-full px-4 py-8 border-2 border-dashed border-slate-600 rounded-lg cursor-pointer hover:border-slate-500 hover:bg-slate-800/50 transition"
            >
              <div className="text-center">
                <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                <p className="text-gray-400">Click to upload or drag PDF</p>
                <p className="text-xs text-gray-500 mt-1">PDF up to 50MB</p>
              </div>
            </label>
          </div>

          {selectedFile && (
            <div className="mt-2 flex items-center justify-between bg-slate-800 p-3 rounded border border-slate-700">
              <span className="text-sm text-gray-300">{selectedFile.name}</span>
              <button
                onClick={() => {
                  setSelectedFile(null);
                  const fileInput = document.getElementById('assignment-file') as HTMLInputElement;
                  if (fileInput) fileInput.value = '';
                }}
                className="text-gray-400 hover:text-gray-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Error Message */}
        {error && (
          <div className="flex items-start gap-3 p-3 bg-red-900/20 border border-red-800 rounded text-red-300">
            <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
            <span className="text-sm">{error}</span>
          </div>
        )}

        {/* Success Message */}
        {success && (
          <div className="flex items-start gap-3 p-3 bg-green-900/20 border border-green-800 rounded text-green-300">
            <CheckCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
            <span className="text-sm">{success}</span>
          </div>
        )}

        {/* Upload Button */}
        <div className="flex gap-2">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-gray-300">
              <input type="checkbox" checked={publishNow} onChange={(e) => setPublishNow(e.target.checked)} />
              <span>Publish now</span>
            </label>
            <Button
              onClick={handleUpload}
              disabled={isLoading || !selectedFile || !title.trim()}
              className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600"
            >
              {isLoading ? 'Uploading...' : publishNow ? 'Publish Assignment' : 'Save Draft'}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
