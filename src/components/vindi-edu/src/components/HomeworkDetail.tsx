import React from 'react';
import { X, Calendar, Clock, FileText, ChevronRight, Upload } from 'lucide-react';

interface HomeworkDetailProps {
  id?: string;
  title: string;
  subject: string;
  dueDate: string;
  description: string;
  attachmentUrl?: string;
  onClose: () => void;
  onSubmit?: (homeworkId: string, title: string, subject: string, dueDate: string) => void;
}

export default function HomeworkDetail({ id = '1', title, subject, dueDate, description, attachmentUrl, onClose, onSubmit }: HomeworkDetailProps) {
  const calculateDaysLeft = () => {
    const today = new Date();
    const due = new Date(dueDate);
    const diffTime = due.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return 'Due today';
    if (diffDays === 1) return 'Due tomorrow';
    return `Due in ${diffDays} days`;
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  };

  const getStatusColor = () => {
    const today = new Date();
    const due = new Date(dueDate);
    const diffTime = due.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return 'bg-gray-100 text-gray-700';
    if (diffDays === 0) return 'bg-rose-100 text-rose-700';
    if (diffDays <= 2) return 'bg-amber-100 text-amber-700';
    return 'bg-emerald-100 text-emerald-700';
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl my-8">
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-500 to-orange-600 p-6 rounded-t-2xl text-white flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold">{title}</h2>
            <p className="text-amber-100">{subject}</p>
          </div>
          <button onClick={onClose} className="text-white/80 hover:text-white">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Due Date */}
          <div className="flex items-start gap-4 p-4 bg-gradient-to-r from-amber-50 to-orange-50 rounded-xl border border-amber-200">
            <div className="w-12 h-12 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
              <Calendar className="w-6 h-6 text-amber-600" />
            </div>
            <div className="flex-1">
              <p className="text-sm text-amber-700 font-medium">Due Date</p>
              <p className="text-lg font-bold text-amber-900">{formatDate(dueDate)}</p>
              <p className="text-sm text-amber-600">{calculateDaysLeft()}</p>
            </div>
            <div className={`px-3 py-1 rounded-lg text-sm font-semibold ${getStatusColor()}`}>
              {calculateDaysLeft()}
            </div>
          </div>

          {/* Description */}
          <div>
            <h3 className="font-bold text-gray-900 mb-2 flex items-center gap-2">
              <FileText className="w-5 h-5 text-gray-600" />
              About This Assignment
            </h3>
            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 text-gray-700 leading-relaxed">
              {description}
            </div>
          </div>

          {/* Instructions */}
          <div>
            <h3 className="font-bold text-gray-900 mb-3">Instructions</h3>
            <div className="space-y-2">
              {[
                'Complete all questions carefully',
                'Write neatly or type your answers',
                'Show all working for calculations',
                'Submit via the assignment portal or email',
                'Late submissions will be marked down'
              ].map((instr, idx) => (
                <div key={idx} className="flex items-start gap-3 p-2">
                  <ChevronRight className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">{instr}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Submission */}
          <div className="p-4 bg-blue-50 rounded-xl border border-blue-200">
            <p className="text-sm text-blue-700 mb-3">
              <Clock className="w-4 h-4 inline mr-1" />
              <span className="font-medium">Submission Information</span>
            </p>
            <ul className="text-sm text-blue-600 space-y-1">
              <li>• Submit your work by the due date</li>
              <li>• You can submit multiple times before the deadline</li>
              <li>• Your teacher will grade and provide feedback within 3 days</li>
            </ul>
          </div>

          {/* Attachment */}
          {attachmentUrl && (
            <div>
              <h3 className="font-bold text-gray-900 mb-2">Attachment</h3>
              <button className="w-full p-4 bg-gray-100 hover:bg-gray-200 rounded-xl transition flex items-center justify-between">
                <span className="text-gray-700 font-medium">homework-worksheet.pdf</span>
                <ChevronRight className="w-5 h-5 text-gray-600" />
              </button>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3">
            <button 
              onClick={() => onSubmit?.(id, title, subject, dueDate)}
              className="flex-1 bg-amber-600 text-white py-3 rounded-xl font-medium hover:bg-amber-700 transition flex items-center justify-center gap-2"
            >
              <Upload className="w-5 h-5" />
              Submit Assignment
            </button>
            <button onClick={onClose} className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-xl font-medium hover:bg-gray-300 transition">
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
