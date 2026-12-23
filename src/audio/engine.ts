/** The mixing desk, on any audio context so it can also be rendered offline and measured. */
export interface Rig { ctx: BaseAudioContext; music: GainNode; sfx: GainNode; noise: AudioBuffer }

/** Linear below `KNEE`, then bending towards a ceiling under full scale: nothing can clip. */
const KNEE = 0.7, HEADROOM = 0.25;

function ceilingCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = i / 1024 - 1, a = Math.abs(x);
    curve[i] = a <= KNEE ? x : Math.sign(x) * (KNEE + HEADROOM * Math.tanh((a - KNEE) / HEADROOM));
  }
  return curve;
}

/** Slider position to gain: ears hear loudness roughly as a power of amplitude. */
export const loudness = (v: number): number => v * v;

export function createRig(ctx: BaseAudioContext): Rig {
  const ceiling = ctx.createWaveShaper();
  ceiling.curve = ceilingCurve();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.knee.value = 8;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.22;
  // The compressor adds its own make-up gain: leave room for it here.
  const master = ctx.createGain();
  master.gain.value = 0.95;
  master.connect(limiter).connect(ceiling).connect(ctx.destination);
  const music = ctx.createGain(), sfx = ctx.createGain();
  // Takes the edge off: an hour of this must not tire anyone.
  const soften = ctx.createBiquadFilter();
  soften.type = 'lowpass';
  soften.frequency.value = 6500;
  soften.Q.value = 0.5;
  music.connect(master);
  sfx.connect(soften).connect(master);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  // A fixed generator: offline renders must be repeatable.
  for (let i = 0, seed = 1; i < data.length; i++) {
    seed = (Math.imul(seed, 48271) >>> 0) % 2147483647 || 1;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  return { ctx, music, sfx, noise };
}
