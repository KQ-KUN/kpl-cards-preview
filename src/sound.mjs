let context;
let foilNoise;
const cues = {
  tear: [[182,.03,.08,'triangle'],[429,.16,.13,'sine']],
  flip: [[380,0,.06,'triangle'],[570,.03,.10,'sine']],
  next: [[290,0,.08,'triangle']],
  rare: [[392,0,.16,'triangle'],[587,.07,.18,'sine'],[784,.13,.3,'sine'],[988,.19,.28,'sine']],
  ultra: [[330,0,.19,'sine'],[523,.10,.28,'triangle'],[659,.17,.31,'sine'],[784,.23,.31,'sine'],[1047,.29,.39,'sine']]
};

function rustle() {
  if (!foilNoise) {
    foilNoise = context.createBuffer(1, Math.ceil(context.sampleRate * .21), context.sampleRate);
    const samples = foilNoise.getChannelData(0);
    let noise = 571;
    for (let i = 0; i < samples.length; i++) {
      noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0;
      samples[i] = (noise / 4294967296) * 2 - 1;
    }
  }
  const source = context.createBufferSource();
  const band = context.createBiquadFilter();
  const envelope = context.createGain();
  const onset = context.currentTime;
  source.buffer = foilNoise;
  band.type = 'bandpass';
  band.frequency.setValueAtTime(970, onset);
  band.frequency.exponentialRampToValueAtTime(2900, onset + .15);
  envelope.gain.setValueAtTime(.001, onset);
  envelope.gain.exponentialRampToValueAtTime(.16, onset + .08);
  envelope.gain.exponentialRampToValueAtTime(.001, onset + .2);
  source.connect(band).connect(envelope).connect(context.destination);
  source.start(onset);
}

export function playCue(name, enabled) {
  if (!enabled || !globalThis.AudioContext) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    if (name === 'tear') rustle();
    for (const [pitch, delay, time, type] of cues[name]) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const onset = context.currentTime + delay;
      oscillator.type = type;
      oscillator.frequency.value = pitch;
      envelope.gain.setValueAtTime(.001, onset);
      envelope.gain.exponentialRampToValueAtTime(.08, onset + .012);
      envelope.gain.exponentialRampToValueAtTime(.001, onset + time);
      oscillator.connect(envelope).connect(context.destination);
      oscillator.start(onset);
      oscillator.stop(onset + time);
    }
  } catch {
    // Browser audio is optional and never delays the draw.
  }
}
