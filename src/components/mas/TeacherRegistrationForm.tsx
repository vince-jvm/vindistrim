import React, { useState } from 'react';
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';
import { toast } from '@/components/ui/use-toast';
import {
  User, Mail, Lock, Eye, EyeOff, Loader2, CheckCircle,
  GraduationCap, BookOpen, Users, AlertCircle
} from 'lucide-react';

interface TeacherRegistrationFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
}

const TeacherRegistrationForm: React.FC<TeacherRegistrationFormProps> = ({
  onSuccess,
  onCancel
}) => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    specialization: '',
    experience: '',
    qualifications: ''
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.name.trim()) {
      newErrors.name = 'Full name is required';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters';
    } else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(formData.password)) {
      newErrors.password = 'Password must contain uppercase, lowercase, and number';
    }

    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match';
    }

    if (!formData.specialization.trim()) {
      newErrors.specialization = 'Subject specialization is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsLoading(true);

    try {
      // Create the teacher account
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          data: {
            name: formData.name,
            role: 'teacher',
            specialization: formData.specialization,
            experience: formData.experience,
            qualifications: formData.qualifications,
          }
        }
      });

      if (authError) {
        throw authError;
      }

      if (authData.user) {
        // Create teacher profile in users table
        const { error: profileError } = await supabase
          .from('users')
          .insert({
            id: authData.user.id,
            name: formData.name,
            email: formData.email,
            role: 'teacher',
            subscription: 'free',
            specialization: formData.specialization,
            experience_years: parseInt(formData.experience) || 0,
            qualifications: formData.qualifications,
          });

        if (profileError) {
          console.error('Profile creation error:', profileError);
          // Don't throw here as auth was successful
        }

        toast({
          title: 'Account Created Successfully!',
          description: 'Your teacher account has been created. Please check your email to verify your account.',
        });

        onSuccess?.();
      }
    } catch (error: any) {
      console.error('Registration error:', error);
      toast({
        title: 'Registration Failed',
        description: error.message || 'An error occurred during registration',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500/20 to-cyan-600/20 border border-blue-500/30 flex items-center justify-center mx-auto mb-4">
            <GraduationCap className="w-8 h-8 text-blue-400" />
          </div>
          <h2 className="text-2xl font-bold text-white">Teacher Registration</h2>
          <p className="text-gray-400 mt-2">Create your teacher account to start managing classes</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Personal Information */}
          <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6 space-y-4">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <User className="w-5 h-5" />
              Personal Information
            </h3>

            <div>
              <label className="block text-sm text-gray-400 mb-2">Full Name *</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                className={`w-full p-3 bg-gray-800 rounded-lg border text-white placeholder-gray-500 ${
                  errors.name ? 'border-red-500' : 'border-gray-700'
                }`}
                placeholder="Enter your full name"
              />
              {errors.name && (
                <p className="text-red-400 text-sm mt-1 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.name}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm text-gray-400 mb-2">Email Address *</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
                className={`w-full p-3 bg-gray-800 rounded-lg border text-white placeholder-gray-500 ${
                  errors.email ? 'border-red-500' : 'border-gray-700'
                }`}
                placeholder="teacher@example.com"
              />
              {errors.email && (
                <p className="text-red-400 text-sm mt-1 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.email}
                </p>
              )}
            </div>
          </div>

          {/* Security */}
          <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6 space-y-4">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <Lock className="w-5 h-5" />
              Security
            </h3>

            <div>
              <label className="block text-sm text-gray-400 mb-2">Password *</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={formData.password}
                  onChange={(e) => handleInputChange('password', e.target.value)}
                  className={`w-full p-3 bg-gray-800 rounded-lg border text-white placeholder-gray-500 pr-10 ${
                    errors.password ? 'border-red-500' : 'border-gray-700'
                  }`}
                  placeholder="Create a strong password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-red-400 text-sm mt-1 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.password}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm text-gray-400 mb-2">Confirm Password *</label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={formData.confirmPassword}
                  onChange={(e) => handleInputChange('confirmPassword', e.target.value)}
                  className={`w-full p-3 bg-gray-800 rounded-lg border text-white placeholder-gray-500 pr-10 ${
                    errors.confirmPassword ? 'border-red-500' : 'border-gray-700'
                  }`}
                  placeholder="Confirm your password"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.confirmPassword && (
                <p className="text-red-400 text-sm mt-1 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.confirmPassword}
                </p>
              )}
            </div>
          </div>

          {/* Professional Information */}
          <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6 space-y-4">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5" />
              Professional Information
            </h3>

            <div>
              <label className="block text-sm text-gray-400 mb-2">Subject Specialization *</label>
              <input
                type="text"
                value={formData.specialization}
                onChange={(e) => handleInputChange('specialization', e.target.value)}
                className={`w-full p-3 bg-gray-800 rounded-lg border text-white placeholder-gray-500 ${
                  errors.specialization ? 'border-red-500' : 'border-gray-700'
                }`}
                placeholder="e.g. Mathematics, Physics, English"
              />
              {errors.specialization && (
                <p className="text-red-400 text-sm mt-1 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.specialization}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm text-gray-400 mb-2">Years of Experience</label>
              <input
                type="number"
                value={formData.experience}
                onChange={(e) => handleInputChange('experience', e.target.value)}
                className="w-full p-3 bg-gray-800 rounded-lg border border-gray-700 text-white placeholder-gray-500"
                placeholder="e.g. 5"
                min="0"
              />
            </div>

            <div>
              <label className="block text-sm text-gray-400 mb-2">Qualifications</label>
              <textarea
                value={formData.qualifications}
                onChange={(e) => handleInputChange('qualifications', e.target.value)}
                className="w-full p-3 bg-gray-800 rounded-lg border border-gray-700 text-white placeholder-gray-500 h-24 resize-none"
                placeholder="List your educational qualifications and certifications"
              />
            </div>
          </div>

          {/* Submit Buttons */}
          <div className="flex gap-3">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 px-4 py-3 rounded-lg bg-gray-800 text-gray-300 hover:bg-gray-700 transition-colors"
                disabled={isLoading}
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="flex-1 px-4 py-3 rounded-lg bg-gradient-to-r from-blue-500 to-cyan-600 text-white font-medium hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating Account...
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  Create Teacher Account
                </>
              )}
            </button>
          </div>
        </form>

        {/* Password Requirements */}
        <div className="mt-6 bg-blue-500/10 border border-blue-500/25 rounded-lg p-4">
          <h4 className="text-blue-400 font-medium mb-2">Password Requirements:</h4>
          <ul className="text-sm text-gray-300 space-y-1">
            <li>• At least 8 characters long</li>
            <li>• Contains uppercase letter</li>
            <li>• Contains lowercase letter</li>
            <li>• Contains at least one number</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default TeacherRegistrationForm;