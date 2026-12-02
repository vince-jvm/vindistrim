import React, { useState, useRef } from 'react';
import { useFileUpload, getFileStatus } from '@/hooks/useFileUpload';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import { Upload, FileText, AlertCircle, Check, Loader2, X } from 'lucide-react';

interface FileUploadPanelProps {
  schoolId: string;
  onUploadSuccess?: (fileId: string) => void;
}

export default function FileUploadPanel({ schoolId, onUploadSuccess }: FileUploadPanelProps) {
  const { user, profile } = useAuth();
  const { uploadFile, uploadProgress, resetProgress } = useFileUpload();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileType, setFileType] = useState<
    'syllabus' | 'curriculum' | 'textbook' | 'notes' | 'lesson_plan' | 'assignment' | 'resource' | 'other'
  >('resource');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [showGeneratingStatus, setShowGeneratingStatus] = useState(false);
  const [generationStatus, setGenerationStatus] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Check if user can upload
  const canUpload = profile && ['teacher', 'admin', 'super'].includes(profile.role);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Check file size (max 50MB)
      if (file.size > 50 * 1024 * 1024) {
        alert('File size must be less than 50MB');
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const file = e.dataTransfer.files?.[0];
    if (file) {
      if (file.size > 50 * 1024 * 1024) {
        alert('File size must be less than 50MB');
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      alert('Please select a file');
      return;
    }

    try {
      const result = await uploadFile(selectedFile, fileType, schoolId, {
        description,
        subject,
        gradeLevel,
      });

      setShowGeneratingStatus(true);
      setGenerationStatus('Processing file with AI...');

      // Poll for completion
      const pollInterval = setInterval(async () => {
        try {
          const status = await getFileStatus(result.fileId);

          if (status.status === 'completed') {
            clearInterval(pollInterval);
            setGenerationStatus('Content generated successfully!');

            // Wait a moment then reset
            setTimeout(() => {
              resetForm();
              onUploadSuccess?.(result.fileId);
            }, 2000);
          } else if (status.status === 'error') {
            clearInterval(pollInterval);
            setGenerationStatus(`Error: ${status.processing_error || 'Unknown error'}`);
          } else {
            setGenerationStatus('Processing file with AI...');
          }
        } catch (error) {
          console.error('Error checking status:', error);
        }
      }, 2000);

      // Safety timeout after 5 minutes
      setTimeout(() => {
        clearInterval(pollInterval);
        if (showGeneratingStatus) {
          setGenerationStatus(
            'Processing is taking longer than expected. You can view the file later.'
          );
        }
      }, 5 * 60 * 1000);
    } catch (error: any) {
      console.error('Upload error:', error);
    }
  };

  const resetForm = () => {
    setSelectedFile(null);
    setFileType('resource');
    setDescription('');
    setSubject('');
    setGradeLevel('');
    setShowGeneratingStatus(false);
    setGenerationStatus('');
    resetProgress();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  if (!canUpload) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-3">
        <AlertCircle className="w-5 h-5 text-red-600" />
        <p className="text-red-700">Only teachers and admins can upload files.</p>
      </div>
    );
  }

  if (showGeneratingStatus) {
    const isProcessing = generationStatus.includes('Processing');
    const isSuccess = generationStatus.includes('successfully');
    const isError = generationStatus.includes('Error');

    return (
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="text-center space-y-4">
          {isProcessing && (
            <>
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600" />
              <h3 className="font-semibold text-gray-900">Processing File</h3>
              <p className="text-sm text-gray-600">
                Our AI is analyzing your file and generating content for teachers...
              </p>
            </>
          )}

          {isSuccess && (
            <>
              <div className="mx-auto w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                <Check className="w-6 h-6 text-green-600" />
              </div>
              <h3 className="font-semibold text-gray-900">Upload Complete!</h3>
              <p className="text-sm text-gray-600">
                Your file has been processed and content has been generated.
              </p>
            </>
          )}

          {isError && (
            <>
              <div className="mx-auto w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                <X className="w-6 h-6 text-red-600" />
              </div>
              <h3 className="font-semibold text-gray-900">Processing Error</h3>
              <p className="text-sm text-red-600">{generationStatus}</p>
              <button
                onClick={resetForm}
                className="mt-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Try Again
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6 space-y-4">
      <h3 className="font-semibold text-gray-900 flex items-center gap-2">
        <Upload className="w-5 h-5" />
        Upload Educational Material
      </h3>

      {/* File Upload Area */}
      <div
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition"
      >
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          className="hidden"
          accept=".pdf,.doc,.docx,.txt,.xlsx,.xls,.ppt,.pptx,.jpg,.png,.zip"
        />
        <div onClick={() => fileInputRef.current?.click()} className="space-y-2">
          <FileText className="w-8 h-8 mx-auto text-gray-400" />
          {selectedFile ? (
            <>
              <p className="font-medium text-gray-900">{selectedFile.name}</p>
              <p className="text-sm text-gray-500">
                {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
              </p>
            </>
          ) : (
            <>
              <p className="font-medium text-gray-900">
                Drag and drop your file here or click to browse
              </p>
              <p className="text-sm text-gray-500">
                Supported: PDF, Word, Excel, PowerPoint, Images (Max 50MB)
              </p>
            </>
          )}
        </div>
      </div>

      {/* File Details Form */}
      {selectedFile && (
        <div className="space-y-3 bg-gray-50 p-4 rounded-lg">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-gray-700">File Type</label>
              <select
                value={fileType}
                onChange={(e) => setFileType(e.target.value as any)}
                className="mt-1 w-full border border-gray-300 rounded-lg p-2 text-sm"
              >
                <option value="syllabus">Course Syllabus</option>
                <option value="curriculum">Curriculum</option>
                <option value="textbook">Textbook</option>
                <option value="notes">Course Notes</option>
                <option value="lesson_plan">Lesson Plan</option>
                <option value="assignment">Assignment</option>
                <option value="resource">Learning Resource</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-gray-700">Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Mathematics"
                className="mt-1 w-full border border-gray-300 rounded-lg p-2 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-gray-700">Grade Level</label>
              <input
                type="text"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                placeholder="e.g., Grade 5"
                className="mt-1 w-full border border-gray-300 rounded-lg p-2 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-gray-700">Status</label>
              {uploadProgress.isLoading ? (
                <div className="mt-1 flex items-center gap-2 text-sm text-blue-600">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {uploadProgress.progress}%
                </div>
              ) : (
                <p className="mt-1 text-sm text-gray-600">Ready to upload</p>
              )}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-gray-700">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add optional description or notes about this file..."
              className="mt-1 w-full border border-gray-300 rounded-lg p-2 text-sm h-16"
            />
          </div>

          {uploadProgress.error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-2 text-red-700 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <div>{uploadProgress.error}</div>
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={handleUpload}
              disabled={uploadProgress.isLoading}
              className="flex-1 bg-blue-600 text-white py-2 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-60 transition flex items-center justify-center gap-2"
            >
              {uploadProgress.isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Upload & Process
                </>
              )}
            </button>
            <button
              onClick={resetForm}
              className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
