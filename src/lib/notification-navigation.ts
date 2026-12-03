import type { NavigateFunction } from 'react-router-dom';
import type { ViewType } from '@/contexts/AppContext';

type SetCurrentView = (view: ViewType) => void;
type SetActiveStreamId = (streamId: string | null) => void;

export function navigateToNotification(
  value: string,
  navigate: NavigateFunction,
  setCurrentView: SetCurrentView,
  setActiveStreamId: SetActiveStreamId,
): void {
  let target: URL;
  try {
    target = new URL(value, window.location.origin);
  } catch {
    return;
  }
  if (target.origin !== window.location.origin) return;

  const relativeUrl = `${target.pathname}${target.search}${target.hash}`;
  const joinMatch = target.pathname.match(/^\/join\/([a-z0-9-]+)\/?$/i);
  if (joinMatch) {
    sessionStorage.setItem('pending_join_room', joinMatch[1]);
    const tab = target.searchParams.get('tab');
    if (tab === 'chat' || tab === 'prayers') sessionStorage.setItem('pending_join_tab', tab);
    else sessionStorage.removeItem('pending_join_tab');
    setCurrentView('interactive-service');
    return;
  }

  const watchMatch = target.pathname.match(/^\/watch\/([a-z0-9-]+)\/?$/i);
  const view = target.searchParams.get('view');
  const streamId = watchMatch?.[1] || (view === 'viewer' ? target.searchParams.get('stream') : null);
  if (streamId && /^[a-z0-9-]+$/i.test(streamId)) {
    setActiveStreamId(streamId);
    setCurrentView('viewer');
    return;
  }

  const productMatch = target.pathname.match(/^\/products\/[^/]+\/?$/i);
  if (productMatch || view === 'estore') {
    setCurrentView('estore');
    if (productMatch || target.searchParams.has('product')) navigate(relativeUrl);
    return;
  }

  if (view === 'interactive-service') {
    const roomCode = target.searchParams.get('room');
    if (roomCode && /^[a-z0-9-]+$/i.test(roomCode)) {
      sessionStorage.setItem('pending_join_room', roomCode);
      const tab = target.searchParams.get('tab');
      if (tab === 'chat' || tab === 'prayers') sessionStorage.setItem('pending_join_tab', tab);
    }
    setCurrentView('interactive-service');
    return;
  }

  switch (view) {
    case 'my-orders':
      setCurrentView('my-orders');
      return;
    case 'store-office':
      setCurrentView('store-office');
      return;
    case 'live-streams':
      setCurrentView('live-streams');
      return;
    default:
      navigate(relativeUrl);
  }
}
