import React, { useState } from 'react';
import { X, Link, Code, Copy, Check, Share2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getSiteOrigin } from '@/lib/site';
import { toast } from '@/components/ui/use-toast';

interface ShareHighlightModalProps {
  isOpen: boolean;
  onClose: () => void;
  clipId: string;
  clipTitle: string;
  fileUrl?: string;
}

const ShareHighlightModal: React.FC<ShareHighlightModalProps> = ({
  isOpen,
  onClose,
  clipId,
  clipTitle,
  fileUrl,
}) => {
  const [copied, setCopied] = useState<string | null>(null);

  if (!isOpen) return null;

  const directLink = `${getSiteOrigin()}?clip=${clipId}`;
  const embedCode = `<iframe src="${directLink}" width="640" height="360" frameborder="0" allowfullscreen></iframe>`;

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
      toast({ title: 'Copied!', description: `${label} copied to clipboard` });

      // Track share
      try {
        await supabase.functions.invoke('manage-clips', {
          body: { action: 'share', clip_id: clipId },
        });
      } catch (e) {}
    } catch (err) {
      toast({ title: 'Copy Failed', description: 'Could not copy to clipboard' });
    }
  };

  const handleSocialShare = (platform: string) => {
    const text = `Check out this clip: ${clipTitle}`;
    const url = directLink;
    let shareUrl = '';

    switch (platform) {
      case 'Twitter':
        shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
        break;
      case 'Facebook':
        shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
        break;
      case 'Reddit':
        shareUrl = `https://reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(text)}`;
        break;
      case 'WhatsApp':
        shareUrl = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
        break;
    }

    if (shareUrl) {
      window.open(shareUrl, '_blank', 'noopener,noreferrer');
    }

    // Track share
    try {
      supabase.functions.invoke('manage-clips', {
        body: { action: 'share', clip_id: clipId },
      });
    } catch (e) {}

    toast({ title: `Shared to ${platform}` });
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-md bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800/50">
          <div className="flex items-center gap-2">
            <Share2 className="w-5 h-5 text-cyan-400" />
            <h3 className="text-lg font-bold text-white">Share Clip</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="text-sm text-gray-400 truncate">
            <span className="text-white font-medium">{clipTitle}</span>
          </div>

          {/* Direct Link */}
          <div>
            <label className="flex items-center gap-2 text-xs font-medium text-gray-400 mb-2">
              <Link className="w-3.5 h-3.5" /> Direct Link
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={directLink}
                className="flex-1 px-3 py-2.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 text-sm font-mono truncate"
              />
              <button
                onClick={() => handleCopy(directLink, 'Link')}
                className="p-2.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-white transition-colors"
              >
                {copied === 'Link' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Embed Code */}
          <div>
            <label className="flex items-center gap-2 text-xs font-medium text-gray-400 mb-2">
              <Code className="w-3.5 h-3.5" /> Embed Code
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={embedCode}
                className="flex-1 px-3 py-2.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 text-xs font-mono truncate"
              />
              <button
                onClick={() => handleCopy(embedCode, 'Embed')}
                className="p-2.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-white transition-colors"
              >
                {copied === 'Embed' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Social Sharing */}
          <div>
            <label className="text-xs font-medium text-gray-400 mb-3 block">Share on Social</label>
            <div className="grid grid-cols-4 gap-2">
              {['Twitter', 'Facebook', 'Reddit', 'WhatsApp'].map((platform) => (
                <button
                  key={platform}
                  onClick={() => handleSocialShare(platform)}
                  className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-gray-800/50 border border-gray-700/50 text-gray-400 hover:text-white hover:border-gray-600 transition-all"
                >
                  <span className="text-xs font-medium">{platform}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShareHighlightModal;
