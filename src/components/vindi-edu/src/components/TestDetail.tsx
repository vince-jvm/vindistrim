import React from 'react';
import { X, Calendar, Clock, BookOpen, Award, AlertCircle, ChevronRight } from 'lucide-react';

interface TestDetailProps {
  title: string;
  subject: string;
  testDate: string;
  duration: number;
  totalMarks: number;
  topics: string[];
  description: string;
  onClose: () => void;
}

export default function TestDetail({ title, subject, testDate, duration, totalMarks, topics, description, onClose }: TestDetailProps) {
  const calculateDaysLeft = () => {
    const today = new Date();
    const test = new Date(testDate);
    const diffTime = test.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return 'Test today';
    if (diffDays === 1) return 'Test tomorrow';
    return `In ${diffDays} days`;
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const getStatusColor = () => {
    const today = new Date();
    const test = new Date(testDate);
    const diffTime = test.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return 'bg-gray-100 text-gray-700';
    if (diffDays === 0) return 'bg-rose-100 text-rose-700';
    if (diffDays <= 3) return 'bg-amber-100 text-amber-700';
    return 'bg-blue-100 text-blue-700';
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl my-8">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-6 rounded-t-2xl text-white flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold">{title}</h2>
            <p className="text-blue-100">{subject}</p>
          </div>
          <button onClick={onClose} className="text-white/80 hover:text-white">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Test Details Grid */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
              <div className="flex items-center gap-2 mb-2">
                <Calendar className="w-5 h-5 text-blue-600" />
                <p className="text-sm text-blue-700 font-medium">Test Date & Time</p>
              </div>
              <p className="font-bold text-gray-900">{formatDate(testDate)}</p>
              <p className={`text-sm font-semibold mt-1 px-2 py-1 rounded-lg w-fit ${getStatusColor()}`}>
                {calculateDaysLeft()}
              </p>
            </div>

            <div className="p-4 bg-gradient-to-br from-amber-50 to-orange-50 rounded-xl border border-amber-200">
              <div className="flex items-center gap-2 mb-2">
                <Clock className="w-5 h-5 text-amber-600" />
                <p className="text-sm text-amber-700 font-medium">Duration</p>
              </div>
              <p className="font-bold text-gray-900">{duration} minutes</p>
              <p className="text-sm text-amber-600 mt-1">Please arrive 5 minutes early</p>
            </div>

            <div className="p-4 bg-gradient-to-br from-emerald-50 to-teal-50 rounded-xl border border-emerald-200">
              <div className="flex items-center gap-2 mb-2">
                <Award className="w-5 h-5 text-emerald-600" />
                <p className="text-sm text-emerald-700 font-medium">Total Marks</p>
              </div>
              <p className="font-bold text-gray-900">{totalMarks} marks</p>
              <p className="text-sm text-emerald-600 mt-1">Passing: 50% ({Math.round(totalMarks * 0.5)} marks)</p>
            </div>

            <div className="p-4 bg-gradient-to-br from-purple-50 to-pink-50 rounded-xl border border-purple-200">
              <div className="flex items-center gap-2 mb-2">
                <BookOpen className="w-5 h-5 text-purple-600" />
                <p className="text-sm text-purple-700 font-medium">Question Types</p>
              </div>
              <p className="font-bold text-gray-900">Multiple Choice & Written</p>
              <p className="text-sm text-purple-600 mt-1">Show working for all steps</p>
            </div>
          </div>

          {/* About Test */}
          <div>
            <h3 className="font-bold text-gray-900 mb-2">About This Test</h3>
            <p className="p-4 bg-gray-50 rounded-xl border border-gray-200 text-gray-700 leading-relaxed">
              {description}
            </p>
          </div>

          {/* Topics to Study */}
          <div>
            <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-600" />
              Topics to Study ({topics.length})
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {topics.map((topic, idx) => (
                <div key={idx} className="flex items-start gap-2 p-3 bg-blue-50 rounded-lg border border-blue-200">
                  <ChevronRight className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                  <span className="text-sm text-gray-700">{topic}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Study Tips */}
          <div className="p-4 bg-gradient-to-r from-amber-50 to-orange-50 rounded-xl border border-amber-200">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-amber-900 mb-2">📚 Study Tips</p>
                <ul className="text-sm text-amber-800 space-y-1">
                  <li>• Review class notes and textbook chapters</li>
                  <li>• Practice past papers if available</li>
                  <li>• Ask your teacher for clarification before the test</li>
                  <li>• Get good sleep the night before</li>
                  <li>• Read each question carefully during the test</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Rules */}
          <div>
            <h3 className="font-bold text-gray-900 mb-3">Test Rules</h3>
            <div className="space-y-2">
              {[
                'Keep your eyes on your own paper',
                'No talking during the test',
                'No phones, calculators (unless allowed), or notes',
                'Raise your hand if you need help',
                'Return all papers when finished',
                'Late arrivals will not be given extra time'
              ].map((rule, idx) => (
                <div key={idx} className="flex items-start gap-3 p-2 border-l-2 border-blue-300 bg-blue-50">
                  <span className="text-blue-600 font-bold">•</span>
                  <span className="text-gray-700">{rule}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3">
            <button className="flex-1 bg-blue-600 text-white py-3 rounded-xl font-medium hover:bg-blue-700 transition">
              Add to Calendar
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
