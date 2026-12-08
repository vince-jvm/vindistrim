export async function startCallRingtone(): Promise<() => void> {
  if (typeof AudioContext === 'undefined') {
    throw new Error('Audio playback is not available on this device.');
  }

  const context = new AudioContext();
  try {
    await context.resume();
  } catch (error) {
    await context.close();
    throw error;
  }
  let stopped = false;

  const playRing = () => {
    if (stopped || context.state !== 'running') return;
    const startAt = context.currentTime + 0.05;

    [0, 0.45].forEach((offset) => {
      [440, 480].forEach((frequency) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, startAt + offset);
        gain.gain.linearRampToValueAtTime(0.07, startAt + offset + 0.025);
        gain.gain.setValueAtTime(0.07, startAt + offset + 0.32);
        gain.gain.linearRampToValueAtTime(0.0001, startAt + offset + 0.38);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(startAt + offset);
        oscillator.stop(startAt + offset + 0.4);
        oscillator.onended = () => {
          oscillator.disconnect();
          gain.disconnect();
        };
      });
    });
  };

  playRing();
  const intervalId = window.setInterval(playRing, 3000);
  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    void context.close().catch((error: unknown) => {
      console.error('Could not stop the incoming-call ringtone:', error);
    });
  };
}

export async function startOutgoingRingtone(): Promise<() => void> {
  if (typeof AudioContext === 'undefined') {
    throw new Error('Audio playback is not available on this device.');
  }

  const context = new AudioContext();
  try {
    await context.resume();
  } catch (error) {
    await context.close();
    throw error;
  }
  let stopped = false;

  const playDialingTone = () => {
    if (stopped || context.state !== 'running') return;
    const startAt = context.currentTime + 0.05;

    [440, 480].forEach((frequency) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(0.05, startAt + 0.05);
      gain.gain.setValueAtTime(0.05, startAt + 1.95);
      gain.gain.linearRampToValueAtTime(0.0001, startAt + 2.0);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + 2.05);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    });
  };

  playDialingTone();
  const intervalId = window.setInterval(playDialingTone, 4000);
  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    void context.close().catch((error: unknown) => {
      console.error('Could not stop the outgoing-call ringtone:', error);
    });
  };
}

