import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Facebook, Loader2, Send, Shield, Unplug } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import {
  facebookNotificationChannels,
  type FacebookChannelTarget,
  type FacebookNotificationChannel,
  type FacebookPageCandidate,
} from '@/services/facebookNotificationChannels';

type StoreOption = { id: string; name: string };
type OAuthSelection = {
  sessionId: string;
  target: FacebookChannelTarget;
  pages: FacebookPageCandidate[];
};

const FacebookNotificationChannels: React.FC = () => {
  const { user } = useAuth();
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [targetValue, setTargetValue] = useState('profile');
  const [channels, setChannels] = useState<FacebookNotificationChannel[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState('');
  const [oauthSelection, setOAuthSelection] = useState<OAuthSelection | null>(null);
  const [selectedPages, setSelectedPages] = useState<string[]>([]);
  const [messageText, setMessageText] = useState('');
  const [message, setMessage] = useState('');
  const [publishedUrl, setPublishedUrl] = useState('');
  const [publishNeedsConfirmation, setPublishNeedsConfirmation] = useState(false);
  const [loadingStores, setLoadingStores] = useState(true);
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [busy, setBusy] = useState(false);
  const [oauthPending, setOAuthPending] = useState(false);
  const oauthTarget = useRef<FacebookChannelTarget | null>(null);
  const oauthResponses = useRef(new Set<string>());

  const target = useMemo<FacebookChannelTarget | null>(() => {
    if (targetValue === 'profile') {
      return user?.id ? { target_type: 'profile', target_id: user.id } : null;
    }
    const storeId = targetValue.slice('store:'.length);
    return storeId ? { target_type: 'store', target_id: storeId } : null;
  }, [targetValue, user?.id]);

  useEffect(() => {
    let active = true;
    const loadStores = async () => {
      try {
        if (!user?.id) return;
        const { data, error } = await supabase
          .from('stores')
          .select('id,name')
          .eq('user_id', user.id)
          .order('name', { ascending: true });
        if (error) throw error;
        if (active) setStores(data || []);
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : 'Your stores could not be loaded.');
      } finally {
        if (active) setLoadingStores(false);
      }
    };
    void loadStores();
    return () => { active = false; };
  }, [user?.id]);

  const targetId = target?.target_id || '';
  const targetType = targetValue === 'profile' ? 'profile' : 'store';

  useEffect(() => {
    let active = true;
    if (!target) {
      setChannels([]);
      setSelectedChannelId('');
      return () => { active = false; };
    }

    const loadChannels = async () => {
      setLoadingChannels(true);
      setChannels([]);
      setSelectedChannelId('');
      setMessage('');
      setPublishedUrl('');
      try {
        const result = await facebookNotificationChannels.list(target);
        if (active) setChannels(result.channels);
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : 'Facebook Page connections could not be loaded.');
      } finally {
        if (active) setLoadingChannels(false);
      }
    };
    void loadChannels();
    return () => { active = false; };
  }, [target, targetType, targetValue]);

  useEffect(() => {
    if (channels.some((channel) => channel.id === selectedChannelId)) return;
    setSelectedChannelId(channels[0]?.id || '');
  }, [channels, selectedChannelId]);

  useEffect(() => {
    let active = true;
    const handleOAuthMessage = (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const data = payload as { type?: unknown; code?: unknown; state?: unknown; error?: unknown };
      if (data.type !== 'vindi-meta-oauth-callback') return;
      const responseKey = typeof data.state === 'string' ? data.state : String(data.error || '');
      if (oauthResponses.current.has(responseKey)) return;
      oauthResponses.current.add(responseKey);
      if (typeof data.error === 'string' && data.error) {
        setMessage(`Facebook authorization was not completed: ${data.error.slice(0, 300)}`);
        oauthTarget.current = null;
        setOAuthPending(false);
        return;
      }
      if (typeof data.code !== 'string' || typeof data.state !== 'string' || !data.code || !data.state) {
        setMessage('Facebook returned an incomplete authorization response. Start the connection again.');
        oauthTarget.current = null;
        setOAuthPending(false);
        return;
      }
      const connectionTarget = oauthTarget.current;
      if (!connectionTarget) {
        setMessage('Choose a profile or store again, then start Facebook authorization again.');
        setOAuthPending(false);
        return;
      }
      setBusy(true);
      setMessage('Completing Facebook authorization and finding your Pages…');
      void facebookNotificationChannels.completeOAuth(data.code, data.state).then((result) => {
        if (!active) return;
        setOAuthSelection({ sessionId: result.oauth_session_id, target: connectionTarget, pages: result.accounts });
        setSelectedPages(result.accounts.map((page) => page.external_account_id));
        setMessage(`Found ${result.accounts.length} Facebook Page${result.accounts.length === 1 ? '' : 's'}. Choose which to connect.`);
      }).catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : 'Facebook authorization failed.');
      }).finally(() => {
        oauthTarget.current = null;
        if (active) setOAuthPending(false);
        if (active) setBusy(false);
      });
    };
    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin) handleOAuthMessage(event.data);
    };
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('vindi-meta-oauth');
    const onChannelMessage = (event: MessageEvent) => handleOAuthMessage(event.data);
    window.addEventListener('message', onWindowMessage);
    channel?.addEventListener('message', onChannelMessage);
    return () => {
      active = false;
      window.removeEventListener('message', onWindowMessage);
      channel?.removeEventListener('message', onChannelMessage);
      channel?.close();
    };
  }, []);

  const startOAuth = async () => {
    const connectionTarget = target;
    if (!connectionTarget) {
      setMessage('Choose a store you own or sign in again before connecting Facebook.');
      return;
    }
    const popup = window.open('about:blank', 'vindi-meta-oauth', 'popup,width=640,height=760');
    if (!popup) {
      setMessage('Allow pop-ups for VindiStream to connect a Facebook Page.');
      return;
    }
    oauthTarget.current = connectionTarget;
    setOAuthPending(true);
    setBusy(true);
    setMessage('');
    try {
      const result = await facebookNotificationChannels.startOAuth();
      popup.location.assign(result.authorization_url);
      setMessage(`Facebook Login for Business is configured without a direct OAuth scope parameter. Callback: ${result.diagnostics.redirect_uri}. Graph API: ${result.diagnostics.graph_version}.`);
    } catch (error) {
      popup.close();
      oauthTarget.current = null;
      setOAuthPending(false);
      setMessage(error instanceof Error ? error.message : 'Could not start Facebook authorization.');
    } finally {
      setBusy(false);
    }
  };

  const finishOAuth = async (sessionId: string) => {
    await facebookNotificationChannels.finishOAuth(sessionId);
  };

  const connectSelectedPages = async () => {
    if (!oauthSelection || !selectedPages.length) return;
    setBusy(true);
    setMessage('');
    try {
      for (const pageId of selectedPages) {
        await facebookNotificationChannels.connectPage(oauthSelection.sessionId, pageId, oauthSelection.target);
      }
      const result = await facebookNotificationChannels.list(oauthSelection.target);
      await finishOAuth(oauthSelection.sessionId);
      setOAuthSelection(null);
      setSelectedPages([]);
      setChannels(result.channels);
      setMessage('Selected Facebook Pages are connected to this profile or store.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the selected Facebook Pages. You can retry.');
    } finally {
      setBusy(false);
    }
  };

  const cancelOAuthSelection = async () => {
    if (oauthSelection) {
      try {
        await finishOAuth(oauthSelection.sessionId);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not close the Facebook selection.');
        return;
      }
    }
    setOAuthSelection(null);
    setSelectedPages([]);
  };

  const disconnectChannel = async (channel: FacebookNotificationChannel) => {
    setBusy(true);
    setMessage('');
    try {
      await facebookNotificationChannels.disconnect(channel.id);
      if (!target) throw new Error('Choose a profile or store to refresh Facebook Page connections.');
      const result = await facebookNotificationChannels.list(target);
      setChannels(result.channels);
      setMessage(`${channel.page_name} was disconnected.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not disconnect this Facebook Page.');
    } finally {
      setBusy(false);
    }
  };

  const publishUpdate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedChannelId || !messageText.trim()) return;
    setBusy(true);
    setMessage('');
    setPublishedUrl('');
    try {
      const result = await facebookNotificationChannels.publish(
        selectedChannelId,
        messageText.trim(),
        crypto.randomUUID(),
      );
      setMessage('Your update was published to the Facebook Page. Facebook controls whether and when followers see it.');
      setMessageText('');
      setPublishNeedsConfirmation(false);
      if (result.published_url) setPublishedUrl(result.published_url);
      if (target) {
        try {
          const refreshed = await facebookNotificationChannels.list(target);
          setChannels(refreshed.channels);
        } catch (error) {
          setMessage(`The update was published, but Page status could not be refreshed: ${error instanceof Error ? error.message : 'try refreshing the page.'}`);
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Facebook did not confirm the Page update.';
      setMessage(errorMessage);
      if (/check (the )?(facebook )?page/i.test(errorMessage)) setPublishNeedsConfirmation(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-gray-800/50 bg-gray-900/60 p-4 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/15">
          <Facebook className="h-5 w-5 text-blue-400" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-white">Facebook Page updates</h3>
          <p className="mt-1 text-sm text-gray-400">
            Connect a Page to your profile or one of your stores, then publish an update to its Page feed.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 text-xs leading-relaxed text-blue-100">
        Facebook does not allow apps to send unsolicited individual notifications or Messenger blasts to all followers.
        This feature publishes a normal Page post; Facebook decides which followers see it. Messenger requires recipient opt-in.
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1 space-y-1.5 text-sm text-gray-300">
          Connect Page to
          <select
            value={targetValue}
            onChange={(event) => setTargetValue(event.target.value)}
            disabled={busy || Boolean(oauthSelection)}
            className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2.5 text-white focus:border-blue-400 focus:outline-none"
          >
            <option value="profile">My profile</option>
            {stores.map((store) => <option key={store.id} value={`store:${store.id}`}>{store.name}</option>)}
          </select>
        </label>
        <button
          type="button"
          onClick={() => void startOAuth()}
          disabled={busy || oauthPending || loadingStores || Boolean(oauthSelection)}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
          Connect Facebook Page
        </button>
      </div>

      {message && <p role="status" className="rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-gray-200">{message}</p>}

      {oauthSelection && (
        <div className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-4">
          <h4 className="text-sm font-semibold text-white">Choose Pages to connect</h4>
          {oauthSelection.pages.length ? oauthSelection.pages.map((page) => (
            <label key={page.external_account_id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-700 p-3">
              <input
                type="checkbox"
                className="mt-1 accent-blue-500"
                checked={selectedPages.includes(page.external_account_id)}
                disabled={busy}
                onChange={(event) => setSelectedPages((current) => event.target.checked
                  ? [...current, page.external_account_id]
                  : current.filter((id) => id !== page.external_account_id))}
              />
              <span className="min-w-0">
                {page.picture_url && <img src={page.picture_url} alt="" className="mb-2 h-10 w-10 rounded-full object-cover" referrerPolicy="no-referrer" />}
                <span className="block font-medium text-white">{page.display_name}</span>
                <span className="mt-1 block break-all text-xs text-gray-500">Page ID: {page.external_account_id}</span>
              </span>
            </label>
          )) : <p className="text-sm text-amber-200">No Pages with publishing permissions were returned by Facebook.</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => void cancelOAuthSelection()} disabled={busy} className="rounded-lg border border-gray-700 px-3 py-2 text-sm text-gray-300 hover:bg-white/5 disabled:opacity-50">
              Cancel
            </button>
            <button type="button" onClick={() => void connectSelectedPages()} disabled={busy || !selectedPages.length} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50">
              {busy && <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />}Connect selected
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <h4 className="text-sm font-semibold text-white">Connected Pages</h4>
        {loadingChannels ? <p className="text-sm text-gray-400">Loading Facebook Pages…</p>
          : channels.length ? channels.map((channel) => (
            <div key={channel.id} className={`flex items-center gap-3 rounded-xl border p-3 ${selectedChannelId === channel.id ? 'border-blue-500/50 bg-blue-500/5' : 'border-gray-800 bg-black/10'}`}>
              <input
                type="radio"
                name="facebook-page-channel"
                aria-label={`Select ${channel.page_name}`}
                checked={selectedChannelId === channel.id}
                disabled={channel.status !== 'connected' || busy}
                onChange={() => setSelectedChannelId(channel.id)}
                className="accent-blue-500"
              />
              {channel.page_picture_url && <img src={channel.page_picture_url} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" referrerPolicy="no-referrer" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-white">{channel.page_name}</p>
                <p className="text-xs capitalize text-gray-400">{channel.status.replace('_', ' ')}</p>
                {channel.last_error && <p className="mt-1 text-xs text-amber-300">{channel.last_error}</p>}
                {channel.last_published_at && <p className="mt-1 text-xs text-gray-500">Last update: {new Date(channel.last_published_at).toLocaleString()}</p>}
                <label className="mt-2 flex items-center gap-2 text-xs text-gray-300">
                  <input
                    type="checkbox"
                    checked={channel.auto_announce_live}
                    disabled={busy || channel.status !== 'connected'}
                    onChange={(event) => {
                      const enabled = event.target.checked;
                      setBusy(true);
                      setMessage('');
                      void facebookNotificationChannels.setLiveAnnouncement(channel.id, enabled).then(({ channel: updated }) => {
                        setChannels((current) => current.map((item) => item.id === updated.id ? updated : item));
                        setMessage(enabled ? `Live-stream announcements enabled for ${channel.page_name}.` : `Live-stream announcements disabled for ${channel.page_name}.`);
                      }).catch((error) => {
                        setMessage(error instanceof Error ? error.message : 'Could not update the live announcement setting.');
                      }).finally(() => setBusy(false));
                    }}
                    className="accent-blue-500"
                  />
                  Announce when my stream goes live
                </label>
              </div>
              <button
                type="button"
                title={`Disconnect ${channel.page_name}`}
                disabled={busy}
                onClick={() => void disconnectChannel(channel)}
                className="rounded-lg p-2 text-gray-400 transition hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
              >
                <Unplug className="h-4 w-4" />
              </button>
            </div>
          )) : <p className="text-sm text-gray-400">{targetId ? 'No Facebook Pages are connected to this profile or store yet.' : 'Choose a store to manage its Facebook Pages.'}</p>}
      </div>

      <form onSubmit={(event) => void publishUpdate(event)} className="space-y-3 border-t border-gray-800 pt-4">
        <label className="block space-y-1.5 text-sm text-gray-300">
          Update for the selected Page
          <textarea
            value={messageText}
            onChange={(event) => setMessageText(event.target.value)}
            maxLength={2200}
            rows={4}
            required
            placeholder="Write an update for your Facebook Page followers…"
            className="w-full resize-y rounded-lg border border-gray-700 bg-gray-800 px-3 py-2.5 text-white placeholder:text-gray-500 focus:border-blue-400 focus:outline-none"
          />
        </label>
        {publishNeedsConfirmation && (
          <button type="button" onClick={() => setPublishNeedsConfirmation(false)} className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-left text-xs text-amber-200">
            I checked the Facebook Page. Allow another publish attempt.
          </button>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-gray-500">{messageText.length}/2200 characters. Posting is immediate.</p>
          <button
            type="submit"
            disabled={busy || loadingChannels || publishNeedsConfirmation || !selectedChannelId || !messageText.trim()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Publish Page update
          </button>
        </div>
        {publishedUrl && <a href={publishedUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-blue-300 underline hover:text-blue-200">View published update <ExternalLink className="h-3.5 w-3.5" /></a>}
        <p className="flex items-start gap-2 text-xs leading-relaxed text-gray-500">
          <Shield className="mt-0.5 h-4 w-4 shrink-0" />
          Page credentials are encrypted server-side. Only Pages you manage with Meta’s approved publishing permissions can be connected.
        </p>
      </form>
    </section>
  );
};

export default FacebookNotificationChannels;
