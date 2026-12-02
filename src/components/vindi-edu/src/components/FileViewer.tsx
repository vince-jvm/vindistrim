import React, { useState, useEffect } from 'react';
import {
  getSchoolFiles,
  getFileDownloadUrl,
  deleteFile,
  getFileStatus,
} from '@/hooks/useFileUpload';
import { Loader2, Download, Trash2, Eye, AlertCircle, Check, FileText } from 'lucide-react';

interface FileViewerProps {
  schoolId: string;
}

interface FileRecord {
  id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  status: 'processing' | 'completed' | 'error' | 'cancelled';
  storage_path: string;
  generated_summary: string | null;
  generated_content: string | null;
  key_topics: string[] | null;
  description: string | null;
  subject: string | null;
  grade_level: string | null;
  created_at: string;
  processing_error: string | null;
}

export default function FileViewer({ schoolId }: FileViewerProps) {
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState<FileRecord | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    loadFiles();
    const interval = setInterval(loadFiles, 5000); // Poll every 5 seconds
    return () => clearInterval(interval);
  }, [schoolId]);

  const loadFiles = async () => {
    try {
      const data = await getSchoolFiles(schoolId, 100);
      setFiles(data || []);
    } catch (error) {
      console.error('Error loading files:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (fileId: string, storagePath: string) => {
    if (!confirm('Are you sure you want to delete this file?')) return;

    setDeleting(fileId);
    try {
      await deleteFile(fileId, storagePath);
      setFiles((prev) => prev.filter((f) => f.id !== fileId));
      if (selectedFile?.id === fileId) {
        setSelectedFile(null);
        setShowDetails(false);
      }
    } catch (error) {
      console.error('Error deleting file:', error);
      alert('Failed to delete file');
    } finally {
      setDeleting(null);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusBadge = (status: string) => {
    const badges: Record<string, { color: string; icon: any }> = {
      completed: {
        color: 'bg-green-100 text-green-700',
        icon: <Check className="w-4 h-4" />,
      },
      processing: {
        color: 'bg-blue-100 text-blue-700',
        icon: <Loader2 className="w-4 h-4 animate-spin" />,
      },
      error: { color: 'bg-red-100 text-red-700', icon: <AlertCircle className="w-4 h-4" /> },
      cancelled: {
        color: 'bg-gray-100 text-gray-700',
        icon: <FileText className="w-4 h-4" />,
      },
    };

    const badge = badges[status] || badges.cancelled;

    return (
      <div className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${badge.color}`}>
        {badge.icon}
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
        <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-3" />
        <p className="text-gray-600">Loading files...</p>
      </div>
    );
  }

  if (files.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
        <FileText className="w-8 h-8 mx-auto text-gray-400 mb-3" />
        <p className="text-gray-600">No files uploaded yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Files List */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="px-4 py-3 text-left font-medium text-gray-700">File Name</th>
                <th className="px-4 py-3 text-left font-medium text-gray-700">Type</th>
                <th className="px-4 py-3 text-left font-medium text-gray-700">Subject</th>
                <th className="px-4 py-3 text-left font-medium text-gray-700">Status</th>
                <th className="px-4 py-3 text-left font-medium text-gray-700">Size</th>
                <th className="px-4 py-3 text-left font-medium text-gray-700">Date</th>
                <th className="px-4 py-3 text-center font-medium text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {files.map((file) => (
                <tr key={file.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-900 truncate">{file.file_name}</div>
                    {file.description && (
                      <p className="text-xs text-gray-500 truncate">{file.description}</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-block px-2 py-1 bg-gray-100 rounded text-xs font-medium text-gray-700">
                      {file.file_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{file.subject || '—'}</td>
                  <td className="px-4 py-3">{getStatusBadge(file.status)}</td>
                  <td className="px-4 py-3 text-gray-600">{formatFileSize(file.file_size)}</td>
                  <td className="px-4 py-3 text-gray-600">{formatDate(file.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-center gap-2">
                      {file.status === 'completed' && (
                        <button
                          onClick={() => {
                            setSelectedFile(file);
                            setShowDetails(true);
                          }}
                          className="p-1.5 hover:bg-blue-50 rounded text-blue-600 transition"
                          title="View details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}
                      <a
                        href={getFileDownloadUrl(file.storage_path)}
                        download
                        className="p-1.5 hover:bg-green-50 rounded text-green-600 transition"
                        title="Download"
                      >
                        <Download className="w-4 h-4" />
                      </a>
                      <button
                        onClick={() => handleDelete(file.id, file.storage_path)}
                        disabled={deleting === file.id}
                        className="p-1.5 hover:bg-red-50 rounded text-red-600 disabled:opacity-50 transition"
                        title="Delete"
                      >
                        {deleting === file.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Details Modal */}
      {showDetails && selectedFile && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-96 overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Generated Content</h2>
              <button
                onClick={() => setShowDetails(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                ✕
              </button>
            </div>

            <div className="px-6 py-4 space-y-4">
              <div>
                <h3 className="font-medium text-gray-900 mb-1">File: {selectedFile.file_name}</h3>
                <p className="text-sm text-gray-600">{selectedFile.description}</p>
              </div>

              {selectedFile.generated_summary && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-2">Summary</h4>
                  <p className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg">
                    {selectedFile.generated_summary}
                  </p>
                </div>
              )}

              {selectedFile.key_topics && selectedFile.key_topics.length > 0 && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-2">Key Topics</h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedFile.key_topics.map((topic, idx) => (
                      <span
                        key={idx}
                        className="inline-block px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedFile.generated_content && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-2">Detailed Analysis</h4>
                  <div className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg whitespace-pre-wrap">
                    {selectedFile.generated_content}
                  </div>
                </div>
              )}

              {selectedFile.status === 'error' && selectedFile.processing_error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-red-700">{selectedFile.processing_error}</div>
                </div>
              )}
            </div>

            <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-3 flex gap-2">
              <a
                href={getFileDownloadUrl(selectedFile.storage_path)}
                download
                className="flex-1 bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 flex items-center justify-center gap-2 transition"
              >
                <Download className="w-4 h-4" />
                Download File
              </a>
              <button
                onClick={() => setShowDetails(false)}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-100 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
