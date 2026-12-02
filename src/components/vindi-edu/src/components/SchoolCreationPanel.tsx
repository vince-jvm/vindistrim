import React, { useState } from 'react';
import { supabase } from '@vindi-edu/lib/supabase';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import { Building2, AlertCircle, CheckCircle2 } from 'lucide-react';

export default function SchoolCreationPanel() {
  const { user, profile, loadSchoolForAdmin } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    address: '',
    phone: '',
    email: '',
    primary_color: '#4f46e5',
    estore_enabled: false,
    estore_name: '',
  });

  if (!user || profile?.role !== 'admin') return null;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess(false);
    setLoading(true);

    try {
      if (!formData.name.trim()) {
        setError('School name is required');
        setLoading(false);
        return;
      }

      const schoolInsert = {
        name: formData.name.trim(),
        address: formData.address || null,
        phone: formData.phone || null,
        email: formData.email || null,
        primary_color: formData.primary_color || '#4f46e5',
        estore_enabled: !!formData.estore_enabled,
        estore_name: formData.estore_enabled ? (formData.estore_name || '').trim() || null : null,
        created_at: new Date().toISOString(),
      } as Record<string, unknown>;

      (schoolInsert as Record<string, unknown>).owner_user_id = user.id;
      (schoolInsert as Record<string, unknown>).admin_id = user.id;

      const { data: createdSchool, error: dbError } = await supabase
        .from('schools')
        .insert(schoolInsert)
        .select('id')
        .single();

      if (dbError) {
        setError(dbError.message);
        return;
      }

      if (createdSchool?.id) {
        await supabase.from('profiles').update({ school_id: createdSchool.id }).eq('id', user.id);
      }

      setSuccess(true);
      setFormData({ name: '', address: '', phone: '', email: '', primary_color: '#4f46e5', estore_enabled: false, estore_name: '' });
      
      // Reload school data
      await loadSchoolForAdmin();
      
      setTimeout(() => {
        setIsOpen(false);
        setSuccess(false);
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg font-medium hover:shadow-lg transition flex items-center gap-2"
      >
        <Building2 size={20} />
        Create Your School
      </button>

      {isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-6">
              <Building2 className="text-blue-600" size={28} />
              <h2 className="text-2xl font-bold text-gray-900">Create Your School</h2>
            </div>

            {success ? (
              <div className="text-center py-8">
                <CheckCircle2 className="text-green-500 mx-auto mb-3" size={48} />
                <p className="text-green-600 font-medium">School created successfully!</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                    <AlertCircle className="text-red-600 mt-0.5" size={18} />
                    <p className="text-red-700 text-sm">{error}</p>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">School Name *</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    placeholder="e.g., St. Mary's School"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                  <input
                    type="text"
                    name="address"
                    value={formData.address}
                    onChange={handleInputChange}
                    placeholder="School address"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleInputChange}
                    placeholder="Contact phone"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    placeholder="School email"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Primary Color</label>
                    <input
                      type="color"
                      name="primary_color"
                      value={formData.primary_color}
                      onChange={handleInputChange}
                      className="h-11 w-full cursor-pointer rounded-lg border border-gray-300 bg-white p-1"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">School Store</label>
                    <div className="mt-2 flex items-center gap-3 rounded-lg border border-gray-300 px-3 py-2">
                      <input
                        type="checkbox"
                        checked={formData.estore_enabled}
                        onChange={(e) => setFormData(prev => ({ ...prev, estore_enabled: e.target.checked, estore_name: e.target.checked ? prev.estore_name : '' }))}
                      />
                      <span className="text-sm text-gray-700">Enable later</span>
                    </div>
                  </div>
                </div>

                {formData.estore_enabled && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Store Name (optional)</label>
                    <input
                      type="text"
                      name="estore_name"
                      value={formData.estore_name}
                      onChange={handleInputChange}
                      placeholder="e.g., Bluebird School Store"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>
                )}

                <div className="flex gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition disabled:opacity-50"
                  >
                    {loading ? 'Creating...' : 'Create School'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
