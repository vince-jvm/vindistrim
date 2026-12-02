import React, { useState } from 'react';
import { supabase, supabaseProvisioning } from '@vindi-edu/lib/supabase';
import { CheckCircle2, X, UploadCloud } from 'lucide-react';

interface BulkTeacherUploadProps {
  schoolId: string;
  onClose?: () => void;
  onDone?: () => void;
}

type Row = { full_name: string; email: string; phone?: string; password?: string; is_admin?: boolean; subjects?: string };

export default function BulkTeacherUpload({ schoolId, onClose, onDone }: BulkTeacherUploadProps) {
  const [open, setOpen] = useState(true);
  const [csv, setCsv] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const parseCsv = (text: string): Row[] => {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) return [];
    const header = lines[0].split(',').map(h => h.trim().toLowerCase());
    const rows: Row[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map(c => c.trim());
      const obj: any = {};
      for (let j = 0; j < header.length; j++) {
        obj[header[j]] = cols[j] || '';
      }
      rows.push({
        full_name: obj.full_name || obj.name || '',
        email: (obj.email || '').toLowerCase(),
        phone: obj.phone || '',
        password: obj.password || obj.temp_password || 'TempPass123!',
        is_admin: (obj.is_admin || '').toLowerCase() === 'true' || false,
        subjects: obj.subjects || '',
      });
    }
    return rows;
  };

  const handleUpload = async () => {
    setError('');
    setSuccess('');
    const rows = parseCsv(csv);
    if (rows.length === 0) {
      setError('No valid rows found in CSV. First row should be header: full_name,email,password,phone,is_admin,subjects');
      return;
    }

    setLoading(true);
    try {
      const results: string[] = [];
      for (const r of rows) {
        if (!r.email || !r.full_name) {
          results.push(`Skipped: missing name/email`);
          continue;
        }

        const normalizedEmail = r.email.toLowerCase().trim();

        // Try to find existing profile
        const { data: existing } = await supabase.from('profiles').select('id').eq('email', normalizedEmail).maybeSingle();
        if (existing && existing.id) {
          // update profile
          await supabase.from('profiles').update({ 
            full_name: r.full_name, 
            phone: r.phone || null, 
            role: r.is_admin ? 'admin' : 'teacher', 
            school_id: schoolId, 
            subjects: r.subjects ? r.subjects.split(',').map(s=>s.trim()) : null 
          }).eq('id', existing.id);

          // Ensure school_teachers record exists
          await supabase.from('school_teachers').upsert({
            email: normalizedEmail,
            name: r.full_name,
            phone: r.phone || null,
            school_id: schoolId,
            teacher_id: existing.id,
            status: 'active',
          }, { onConflict: 'email' });

          results.push(`Updated ${normalizedEmail}`);
          continue;
        }

        // Create auth user via signUp (client-side)
        const { data: authData, error: signUpErr } = await supabaseProvisioning.auth.signUp({ 
          email: normalizedEmail, 
          password: r.password || 'TempPass123!', 
          options: { data: { full_name: r.full_name, role: 'teacher', school_id: schoolId } } 
        });
        if (signUpErr) {
          // fallback: upsert profile without auth user
          const { data: profileData } = await supabase.from('profiles').upsert({ 
            email: normalizedEmail, 
            full_name: r.full_name, 
            phone: r.phone || null, 
            role: 'teacher', 
            school_id: schoolId 
          }, { onConflict: 'email' }).select('id').single();

          // Get profile ID for school_teachers linkage
          const profileId = profileData?.id;
          if (profileId) {
            await supabase.from('school_teachers').upsert({
              email: normalizedEmail,
              name: r.full_name,
              phone: r.phone || null,
              school_id: schoolId,
              teacher_id: profileId,
              status: 'active',
            }, { onConflict: 'email' });
          }

          results.push(`Created profile-only ${normalizedEmail} (signup failed: ${signUpErr.message})`);
          continue;
        }

        const newUserId = authData.user?.id;
        if (newUserId) {
          await supabase.from('profiles').upsert({ 
            id: newUserId, 
            email: normalizedEmail, 
            full_name: r.full_name, 
            phone: r.phone || null, 
            role: 'teacher', 
            school_id: schoolId, 
            subjects: r.subjects ? r.subjects.split(',').map(s=>s.trim()) : null 
          }, { onConflict: 'id' });

          // Create school_teachers linkage
          await supabase.from('school_teachers').upsert({
            email: normalizedEmail,
            name: r.full_name,
            phone: r.phone || null,
            school_id: schoolId,
            teacher_id: newUserId,
            status: 'active',
          }, { onConflict: 'email' });

          results.push(`Created ${normalizedEmail}`);
        } else {
          // Profile without auth user
          const { data: profileData } = await supabase.from('profiles').upsert({
            email: normalizedEmail,
            full_name: r.full_name,
            phone: r.phone || null,
            role: 'teacher',
            school_id: schoolId,
          }, { onConflict: 'email' }).select('id').single();

          const profileId = profileData?.id;
          if (profileId) {
            await supabase.from('school_teachers').upsert({
              email: normalizedEmail,
              name: r.full_name,
              phone: r.phone || null,
              school_id: schoolId,
              teacher_id: profileId,
              status: 'active',
            }, { onConflict: 'email' });
          }

          results.push(`Created profile-only ${normalizedEmail}`);
        }
      }

      setSuccess(`Processed ${rows.length} rows. ${results.length} results.`);
      console.info('Bulk upload results:', results);
      if (onDone) onDone();
    } catch (err) {
      console.error('Bulk upload error', err);
      setError(err instanceof Error ? err.message : 'Failed to process CSV');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setOpen(false);
    if (onClose) onClose();
  };

  return open ? (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Bulk Add Teachers</h3>
          <div className="flex items-center gap-2">
            {success && <div className="text-sm text-green-700">{success}</div>}
            <button onClick={handleClose} className="p-2 hover:bg-gray-100 rounded-lg"><X size={18} /></button>
          </div>
        </div>

        <p className="text-sm text-gray-600 mb-3">Paste CSV data or upload a small CSV. First row must be header with columns: <strong>full_name,email,password,phone,is_admin,subjects</strong>.</p>

        <textarea value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={`full_name,email,password,phone,is_admin,subjects\nJohn Doe,john@school.com,Temp123!,+123456789,false,Math`} className="w-full h-40 p-3 border border-gray-200 rounded-lg mb-3" />

        {error && <div className="p-2 bg-rose-50 border border-rose-200 text-rose-700 rounded mb-3">{error}</div>}

        <div className="flex items-center gap-3">
          <button onClick={handleUpload} disabled={loading} className="inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 disabled:opacity-60">
            <UploadCloud size={16} /> {loading ? 'Processing...' : 'Upload'}
          </button>
          <button onClick={handleClose} className="px-4 py-2 border rounded-lg">Cancel</button>
        </div>

        <div className="mt-4 text-xs text-gray-500">Tip: You can generate a CSV from your spreadsheet app with the required headers.</div>
      </div>
    </div>
  ) : null;
}
