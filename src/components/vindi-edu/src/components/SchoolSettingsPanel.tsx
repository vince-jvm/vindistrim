import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Settings, Upload, X, Loader2, CheckCircle2, AlertCircle, Image as ImageIcon } from 'lucide-react';

interface SchoolSettings {
  id?: string;
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  logo_url?: string;
  primary_color?: string;
  estore_enabled?: boolean;
  estore_name?: string;
}

export default function SchoolSettingsPanel() {
  const { user, profile, school, loadSchoolForAdmin } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [settings, setSettings] = useState<SchoolSettings>({
    name: '',
    address: '',
    phone: '',
    email: '',
    logo_url: '',
    primary_color: '#4f46e5',
    estore_enabled: false,
    estore_name: '',
  });

  useEffect(() => {
    if (school) {
      setSettings({
        id: school.id,
        name: school.name,
        address: school.address || '',
        phone: school.phone || '',
        email: school.email || '',
        logo_url: school.logo_url || '',
        primary_color: (school as any).primary_color || '#4f46e5',
        estore_enabled: !!(school as any).estore_enabled,
        estore_name: (school as any).estore_name || '',
      });
      setPreviewUrl(school.logo_url || '');
    }
  }, [school, isOpen]);

  if (!user || profile?.role !== 'admin' || !school) return null;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setSettings(prev => ({ ...prev, [name]: value }));
  };

  const handleLogoUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const url = e.target.value;
    setSettings(prev => ({ ...prev, logo_url: url }));
    if (url) {
      setPreviewUrl(url);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setError('Please select an image file');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('File size must be less than 5MB');
      return;
    }

    setUploading(true);
    setError('');

    try {
      // Create a unique filename
      const timestamp = Date.now();
      const random = Math.random().toString(36).substring(7);
      const extension = file.name.split('.').pop();
      const fileName = `school-logos/${school?.id}/${timestamp}-${random}.${extension}`;

      // Upload to Supabase storage
      const { data, error: uploadError } = await supabase.storage
        .from('school-assets')
        .upload(fileName, file, {
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: urlData } = supabase.storage
        .from('school-assets')
        .getPublicUrl(fileName);

      const publicUrl = urlData?.publicUrl;
      if (!publicUrl) throw new Error('Failed to get public URL');

      // Update settings with new logo URL
      setSettings(prev => ({ ...prev, logo_url: publicUrl }));
      setPreviewUrl(publicUrl);
      setSuccess('Logo uploaded successfully! Click Save to apply changes.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload logo');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (!settings.id) {
        throw new Error('School ID not found');
      }

      const normalizedStoreName = settings.estore_enabled ? (settings.estore_name || '').trim() : '';

      const { error: updateError } = await supabase
        .from('schools')
        .update({
          name: settings.name.trim(),
          address: settings.address || null,
          phone: settings.phone || null,
          email: settings.email || null,
          logo_url: settings.logo_url || null,
          primary_color: settings.primary_color || '#4f46e5',
          estore_enabled: !!settings.estore_enabled,
          estore_name: normalizedStoreName || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', settings.id);

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setSuccess('School settings updated successfully!');
      await loadSchoolForAdmin();

      setTimeout(() => {
        setIsOpen(false);
        setSuccess('');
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
        className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-lg font-medium hover:shadow-lg transition flex items-center gap-2 text-sm"
        title="Customize school theme and logo"
      >
        <Settings size={16} />
        School Settings
      </button>

      {isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl p-6 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <Settings className="text-indigo-600" size={28} />
                <h2 className="text-2xl font-bold text-gray-900">School Settings</h2>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                  <AlertCircle className="text-red-600 mt-0.5" size={18} />
                  <p className="text-red-700 text-sm">{error}</p>
                </div>
              )}

              {success && (
                <div className="p-3 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3">
                  <CheckCircle2 className="text-green-600" size={18} />
                  <p className="text-green-700 text-sm">{success}</p>
                </div>
              )}

              {/* School Logo Section */}
              <div className="border-2 border-dashed border-indigo-300 rounded-lg p-6 bg-indigo-50">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <ImageIcon size={20} className="text-indigo-600" />
                  School Logo
                </h3>

                {/* Logo Preview */}
                {previewUrl && (
                  <div className="mb-6 flex justify-center">
                    <div className="relative">
                      <img
                        src={previewUrl}
                        alt="School Logo Preview"
                        className="max-w-xs max-h-48 object-contain rounded-lg border border-gray-300 shadow-md"
                      />
                      <p className="text-center text-sm text-gray-600 mt-2">Current Logo Preview</p>
                    </div>
                  </div>
                )}

                {/* File Upload */}
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Upload Logo Image</label>
                  <div className="relative">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileSelect}
                      disabled={uploading}
                      className="hidden"
                      id="logo-file-input"
                    />
                    <label
                      htmlFor="logo-file-input"
                      className="flex items-center justify-center w-full px-4 py-3 border-2 border-indigo-300 rounded-lg cursor-pointer hover:bg-indigo-100 transition disabled:opacity-50"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="animate-spin mr-2" size={18} />
                          Uploading...
                        </>
                      ) : (
                        <>
                          <Upload size={18} className="text-indigo-600 mr-2" />
                          <span className="text-sm font-medium text-gray-700">Click to upload image</span>
                        </>
                      )}
                    </label>
                  </div>
                  <p className="text-xs text-gray-500 mt-2">PNG, JPG, GIF up to 5MB</p>
                </div>

                {/* URL Input */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Or paste Logo URL</label>
                  <input
                    type="url"
                    name="logo_url"
                    value={settings.logo_url}
                    onChange={handleLogoUrlChange}
                    placeholder="https://example.com/logo.png"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none text-sm"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    You can also paste the full URL of your school logo directly
                  </p>
                </div>
              </div>

              {/* School Information Section */}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">School Information</h3>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">School Name *</label>
                    <input
                      type="text"
                      name="name"
                      value={settings.name}
                      onChange={handleInputChange}
                      placeholder="School name"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                    <input
                      type="text"
                      name="address"
                      value={settings.address}
                      onChange={handleInputChange}
                      placeholder="School address"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                      <input
                        type="tel"
                        name="phone"
                        value={settings.phone}
                        onChange={handleInputChange}
                        placeholder="Contact phone"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                      <input
                        type="email"
                        name="email"
                        value={settings.email}
                        onChange={handleInputChange}
                        placeholder="School email"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
                      />
                    </div>
                  </div>
                  
                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 items-start">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Primary Color</label>
                      <input type="color" name="primary_color" value={settings.primary_color || '#4f46e5'} onChange={(e) => setSettings(prev => ({ ...prev, primary_color: e.target.value }))} className="w-20 h-10 p-0 border border-gray-300 rounded" />
                      <p className="text-xs text-gray-500 mt-2">Pick a primary theme color for the school profile</p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">School Store</label>
                      <div className="flex items-center gap-3 mb-2">
                        <input type="checkbox" checked={!!settings.estore_enabled} onChange={(e) => setSettings(prev => ({ ...prev, estore_enabled: e.target.checked, estore_name: e.target.checked ? prev.estore_name || '' : '' }))} />
                        <span className="text-sm text-gray-700">Enable school e-store</span>
                      </div>
                      <input
                        type="text"
                        placeholder="Store name (optional)"
                        value={settings.estore_name || ''}
                        onChange={(e) => setSettings(prev => ({ ...prev, estore_name: e.target.value }))}
                        disabled={!settings.estore_enabled}
                        className="w-full px-3 py-2 border border-gray-300 rounded disabled:bg-gray-100 disabled:text-gray-500"
                      />
                      <p className="text-xs text-gray-500 mt-2">Optional: enable the store later at any time and leave it blank until you are ready.</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Form Actions */}
              <div className="flex gap-3 justify-end pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-6 py-2 text-gray-700 font-medium border border-gray-300 rounded-lg hover:bg-gray-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || uploading}
                  className="px-6 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-medium rounded-lg hover:shadow-lg transition disabled:opacity-60 flex items-center gap-2"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
