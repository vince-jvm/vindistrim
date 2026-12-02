import { afterEach, describe, expect, it, vi } from 'vitest';

type MockRoomRecord = { listeners: Record<string, (...args: unknown[]) => void> };

const { rooms } = vi.hoisted(() => ({ rooms: [] as MockRoomRecord[] }));

vi.mock('livekit-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('livekit-client')>();

  class MockRoom {
    listeners: Record<string, (...args: unknown[]) => void> = {};
    remoteParticipants = new Map();
    state = 'connected';

    constructor() {
      rooms.push(this);
    }

    on(event: string, listener: (...args: unknown[]) => void) {
      this.listeners[event] = listener;
    }

    disconnect() {}
  }

  return { ...actual, Room: MockRoom };
});

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

import { LiveKitViewer } from './livekit';
import { RoomEvent } from 'livekit-client';

class TestMediaStream {
  private tracks: MediaStreamTrack[];

  constructor(tracks: MediaStreamTrack[] = []) {
    this.tracks = [...tracks];
  }

  getTracks() {
    return [...this.tracks];
  }

  getVideoTracks() {
    return this.tracks.filter((track) => track.kind === 'video');
  }

  addTrack(track: MediaStreamTrack) {
    if (!this.tracks.includes(track)) this.tracks.push(track);
  }

  removeTrack(track: MediaStreamTrack) {
    this.tracks = this.tracks.filter((candidate) => candidate !== track);
  }
}

describe('LiveKitViewer remote tracks', () => {
  afterEach(() => {
    rooms.length = 0;
    vi.unstubAllGlobals();
  });

  it('emits a new stream snapshot when video arrives after audio and when video is removed', () => {
    vi.stubGlobal('MediaStream', TestMediaStream);
    const onRemoteStream = vi.fn();
    const viewer = new LiveKitViewer('stream-id', { onRemoteStream });
    const room = rooms[0];
    const audioTrack = { kind: 'audio' } as MediaStreamTrack;
    const videoTrack = { kind: 'video' } as MediaStreamTrack;
    const audioPublication = { kind: 'audio' };
    const videoPublication = { kind: 'video', setVideoQuality: vi.fn() };

    room.listeners[RoomEvent.TrackSubscribed]({ mediaStreamTrack: audioTrack }, audioPublication, {});
    const audioSnapshot = onRemoteStream.mock.calls[0][0] as TestMediaStream;

    room.listeners[RoomEvent.TrackSubscribed]({ mediaStreamTrack: videoTrack }, videoPublication, {});
    const videoSnapshot = onRemoteStream.mock.calls[1][0] as TestMediaStream;

    expect(videoSnapshot).not.toBe(audioSnapshot);
    expect(videoSnapshot.getVideoTracks()).toEqual([videoTrack]);

    room.listeners[RoomEvent.TrackUnsubscribed]({ mediaStreamTrack: videoTrack }, videoPublication);
    const afterUnsubscribe = onRemoteStream.mock.calls[2][0] as TestMediaStream;

    expect(afterUnsubscribe).not.toBe(videoSnapshot);
    expect(afterUnsubscribe.getVideoTracks()).toHaveLength(0);
    viewer.disconnect();
  });
});
