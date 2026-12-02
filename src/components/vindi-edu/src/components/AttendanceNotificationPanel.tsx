import React, { useState, useEffect } from 'react';
import { supabase } from '@vindi-edu/lib/supabase';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import { Bell, Check, AlertCircle } from 'lucide-react';

interface AttendanceNotification {
  id: string;
  student_id: string;
  student_name: string;
  class_id: string;
  class_name: string;
  attendance_date: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  read: boolean;
  created_at: string;
}

export default function AttendanceNotificationPanel() {
  const { user, profile } = useAuth();
  const [notifications, setNotifications] = useState<AttendanceNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  if (!user || profile?.role !== 'parent') return null;

  useEffect(() => {
    loadNotifications();
    // Poll for new notifications every 30 seconds
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, [user?.id]);

  const loadNotifications = async () => {
    try {
      const { data, error } = await supabase
        .from('attendance_notifications')
        .select(`
          id,
          student_id,
          profiles!student_id(full_name),
          class_id,
          classes!class_id(name),
          attendance_date,
          status,
          read,
          created_at
        `)
        .eq('parent_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        console.error('Error loading notifications:', error);
        return;
      }

      const formatted = (data || []).map(notif => ({
        id: notif.id,
        student_id: notif.student_id,
        student_name: (notif.profiles as any)?.full_name || 'Unknown',
        class_id: notif.class_id,
        class_name: (notif.classes as any)?.name || 'Unknown Class',
        attendance_date: notif.attendance_date,
        status: notif.status,
        read: notif.read,
        created_at: notif.created_at,
      }));

      setNotifications(formatted);
      setUnreadCount(formatted.filter(n => !n.read).length);
      setLoading(false);
    } catch (err) {
      console.error('Error in loadNotifications:', err);
      setLoading(false);
    }
  };

  const handleMarkAsRead = async (notificationId: string) => {
    try {
      await supabase
        .from('attendance_notifications')
        .update({ read: true, read_at: new Date().toISOString() })
        .eq('id', notificationId);

      await loadNotifications();
    } catch (err) {
      console.error('Error marking as read:', err);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'present':
        return 'bg-green-50 border-green-200 text-green-700';
      case 'absent':
        return 'bg-red-50 border-red-200 text-red-700';
      case 'late':
        return 'bg-yellow-50 border-yellow-200 text-yellow-700';
      case 'excused':
        return 'bg-blue-50 border-blue-200 text-blue-700';
      default:
        return 'bg-gray-50 border-gray-200 text-gray-700';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'present':
        return '✓ Present';
      case 'absent':
        return '✗ Absent';
      case 'late':
        return '⏰ Late';
      case 'excused':
        return 'ℹ Excused';
      default:
        return status;
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric', 
      year: 'numeric' 
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Bell className="text-blue-600" size={24} />
          <h2 className="text-xl font-bold text-gray-900">Attendance Notifications</h2>
          {unreadCount > 0 && (
            <span className="inline-flex items-center justify-center w-6 h-6 text-xs font-bold text-white bg-red-600 rounded-full">
              {unreadCount}
            </span>
          )}
        </div>
      </div>

      {loading ? (
        <div className="text-center py-8 text-gray-500">
          Loading notifications...
        </div>
      ) : notifications.length === 0 ? (
        <div className="p-8 text-center bg-gray-50 rounded-lg border border-gray-200">
          <Bell className="mx-auto text-gray-400 mb-3" size={32} />
          <p className="text-gray-600 font-medium">No attendance notifications yet</p>
          <p className="text-sm text-gray-500 mt-1">
            You'll receive notifications when teachers mark your child's attendance
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map(notif => (
            <div
              key={notif.id}
              className={`p-4 rounded-lg border-l-4 transition cursor-pointer ${
                notif.read
                  ? 'bg-white border-l-gray-300 hover:bg-gray-50'
                  : `${getStatusColor(notif.status)} border-l-blue-500`
              }`}
              onClick={() => !notif.read && handleMarkAsRead(notif.id)}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-gray-900">
                      {notif.student_name}
                    </h3>
                    <span className={`px-2 py-0.5 text-xs font-medium rounded ${getStatusColor(notif.status).split(' ')[0]} ${getStatusColor(notif.status).split(' ')[1] || ''} ${getStatusColor(notif.status).split(' ').slice(2).join(' ')}`}>
                      {getStatusIcon(notif.status)}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 mb-1">
                    {notif.class_name}
                  </p>
                  <p className="text-xs text-gray-500">
                    {formatDate(notif.attendance_date)} • {new Date(notif.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                {!notif.read && (
                  <div className="w-3 h-3 rounded-full bg-blue-600 mt-1 flex-shrink-0" />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {unreadCount > 0 && (
        <button
          onClick={() => {
            notifications.forEach(n => {
              if (!n.read) handleMarkAsRead(n.id);
            });
          }}
          className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition"
        >
          Mark All as Read
        </button>
      )}
    </div>
  );
}
