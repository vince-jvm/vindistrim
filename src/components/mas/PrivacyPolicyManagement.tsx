import React, { useEffect, useState } from 'react';
import { Check, Clipboard, ExternalLink, FileText, Save } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { getPrivacyPolicy, updatePrivacyPolicy } from '@/lib/adminService';

const policyUrl = typeof window === 'undefined' ? '/privacy-policy' : `${window.location.origin}/privacy-policy`;

const PrivacyPolicyManagement: React.FC = () => {
  const { user } = useAuth();
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let mounted = true;
    getPrivacyPolicy()
      .then((policy) => {
        if (mounted) setContent(policy || '');
      })
      .catch((error) => {
        console.error('Failed to load privacy policy:', error);
        toast({ title: 'Unable to load policy', description: 'The current privacy policy could not be loaded.', variant: 'destructive' });
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const copyPolicyUrl = async () => {
    try {
      await navigator.clipboard.writeText(policyUrl);
      setCopied(true);
      toast({ title: 'URL copied', description: 'The public privacy policy link is ready to share.' });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: 'Copy failed', description: policyUrl, variant: 'destructive' });
    }
  };

  const savePolicy = async () => {
    if (!user?.id) return;
    if (!content.trim()) {
      toast({ title: 'Policy is empty', description: 'Add privacy policy content before saving.', variant: 'destructive' });
      return;
    }

    setSaving(true);
    try {
      const result = await updatePrivacyPolicy(content.trim(), user.id);
      if (!result.success) throw new Error(result.message);
      toast({ title: 'Privacy policy saved', description: 'The public page now uses the updated policy.' });
    } catch (error: any) {
      toast({ title: 'Save failed', description: error?.message || 'The privacy policy could not be saved.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 px-4 pb-10 pt-20 text-gray-200 lg:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-cyan-400">
              <FileText className="h-5 w-5" />
              <span className="text-xs font-bold uppercase tracking-wider">Legal content</span>
            </div>
            <h1 className="text-3xl font-bold text-white">Privacy Policy</h1>
            <p className="mt-2 max-w-2xl text-sm text-gray-400">Edit the policy shown publicly on VindiStream. Plain text keeps the content portable and prevents unsafe markup from being published.</p>
          </div>
          <a href="/privacy-policy" target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-4 py-2 text-sm font-semibold text-gray-200 hover:border-cyan-500/50 hover:text-white">
            <ExternalLink className="h-4 w-4" /> Open public page
          </a>
        </div>

        <div className="rounded-xl border border-gray-800 bg-gray-900 p-4 sm:p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-white">Public URL</p>
              <p className="mt-1 break-all font-mono text-xs text-cyan-300">{policyUrl}</p>
            </div>
            <button onClick={copyPolicyUrl} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-gray-700 px-3 py-2 text-sm font-semibold text-gray-300 hover:border-cyan-500/50 hover:text-white">
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Clipboard className="h-4 w-4" />}
              {copied ? 'Copied' : 'Copy URL'}
            </button>
          </div>

          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            disabled={loading || saving}
            placeholder="Enter the full privacy policy..."
            aria-label="Privacy policy content"
            className="min-h-[30rem] w-full resize-y rounded-lg border border-gray-700 bg-gray-950 p-4 text-sm leading-7 text-gray-200 outline-none placeholder:text-gray-600 focus:border-cyan-500 disabled:cursor-not-allowed disabled:opacity-60"
          />

          <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-gray-500">Use blank lines between paragraphs. Changes are published immediately after saving.</p>
            <button onClick={() => void savePolicy()} disabled={loading || saving} className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50">
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save policy'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PrivacyPolicyManagement;
