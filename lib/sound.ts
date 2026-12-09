// Harici ses dosyası olmadan Web Audio API ile kısa "ding" sesi.
// Tarayıcılar sesi ancak kullanıcı ekrana bir kez dokunduktan sonra çalmaya izin verir;
// bu yüzden ekranlar ilk dokunuşta unlockAudio() çağırır.

type AudioContextCtor = typeof AudioContext;

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (ctx) return ctx;
  const w = window as Window & { webkitAudioContext?: AudioContextCtor };
  const Ctor: AudioContextCtor | undefined = window.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }
  return ctx;
}

/** Ses motorunu kullanıcı etkileşimiyle açar. Çalışır durumdaysa true döner. */
export async function unlockAudio(): Promise<boolean> {
  const c = getContext();
  if (!c) return false;
  if ((c.state as string) !== 'running') {
    try {
      await c.resume();
    } catch {
      return false;
    }
  }
  return (c.state as string) === 'running';
}

export function isAudioRunning(): boolean {
  return ctx !== null && (ctx.state as string) === 'running';
}

/** Üç notalı kısa ding sesi çalar. */
export function playBeep(): void {
  const c = getContext();
  if (!c) return;

  const start = () => {
    const t0 = c.currentTime + 0.02;
    const tone = (frequency: number, at: number, duration: number) => {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, t0 + at);
      gain.gain.setValueAtTime(0.0001, t0 + at);
      gain.gain.exponentialRampToValueAtTime(0.6, t0 + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + duration);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t0 + at);
      osc.stop(t0 + at + duration + 0.05);
    };
    tone(880, 0, 0.22);
    tone(1175, 0.2, 0.22);
    tone(1568, 0.4, 0.5);
  };

  if ((c.state as string) === 'running') {
    start();
  } else {
    c.resume()
      .then(start)
      .catch(() => undefined);
  }
}
