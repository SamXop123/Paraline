/**
 * A believable stand-in for the app's audio feed, for the website previews.
 *
 * It produces what the desktop renderer hands the themes: a smoothed overall
 * level plus bass / mids / highs bands that move the way real music does
 * (levels from the helper's RMS x 3, smoothed ~0.2 per 60 Hz frame):
 *   - kicks every ~0.6-0.9 s: an instant punch with an exponential decay
 *   - hi-hats on the off-beats, now and then a doubled 16th
 *   - mids that swell and fall on slow incommensurate waves
 * Idle (nobody hovering) is a calm breathing level of ~0.14-0.22 with no kicks.
 *
 * One object is reused for every frame: no per-frame allocation.
 */
export interface SyntheticAudioFrame {
  smoothedLevel: number;
  audioBands: { bass: number; mids: number; highs: number };
}

export interface SyntheticAudio {
  /** Advances by dt seconds; `engaged` = kicks and hats on, otherwise idle breathing. */
  step(dt: number, engaged: boolean): SyntheticAudioFrame;
}

const KICK_DECAY = 15;         // 1/s: a ~65 ms punch tail
const HAT_DECAY = 34;          // 1/s
const LEVEL_RESPONSE = 13.4;   // 1/s, == 0.2 per 60 Hz frame
const ENGAGE_RATE = 2.2;       // 1/s: fade between idle and engaged

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

export function createSyntheticAudio(seed = 12345): SyntheticAudio {
  let rngState = seed >>> 0;
  const random = () => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  let t = 0;
  let engage = 0;
  let kick = 0;
  let hat = 0;
  let nextKick = 0.35;
  let hatAt: number[] = [];
  let level = 0.18;
  const frame: SyntheticAudioFrame = { smoothedLevel: 0.18, audioBands: { bass: 0.15, mids: 0.17, highs: 0.09 } };

  return {
    step(dt, engaged) {
      const step = Math.min(0.1, Math.max(0, dt));
      t += step;
      engage += ((engaged ? 1 : 0) - engage) * (1 - Math.exp(-ENGAGE_RATE * step));

      // Transients only while engaged.
      if (engaged && t >= nextKick) {
        const gap = 0.6 + 0.3 * random();
        kick = 0.78 + 0.22 * random();
        // A hat on the off-beat, sometimes a doubled 16th a little later.
        hatAt = [t + gap * 0.5];
        if (random() < 0.35) hatAt.push(t + gap * 0.75);
        nextKick = t + gap;
      } else if (!engaged && t >= nextKick) {
        nextKick = t + 0.4;
      }
      kick *= Math.exp(-KICK_DECAY * step);
      hat *= Math.exp(-HAT_DECAY * step);
      for (let i = hatAt.length - 1; i >= 0; i--) {
        if (t >= hatAt[i]) {
          hat = 0.7 + 0.3 * random();
          hatAt.splice(i, 1);
        }
      }
      if (engage < 0.02 && kick < 1e-3) kick = 0;

      const tune = 0.5 + 0.5 * Math.sin(t * 1.3) * Math.sin(t * 0.37 + 1);
      const swell = 0.5 + 0.5 * Math.sin(t * 0.21 + 2) * Math.sin(t * 0.53);
      const jitter = () => 0.01 * (random() - 0.5);

      // Engaged: the music.
      const loud = 1.15;
      const musicLevel = clamp01(loud * (0.12 + 0.06 * kick + 0.03 * tune + 0.025 * swell + jitter()) * 3) + 0.003;
      const musicBass = clamp01(loud * (0.08 + 0.2 * kick + 0.012 * swell + jitter()) * 3);
      const musicMids = clamp01(loud * (0.08 + 0.07 * tune + 0.025 * swell + jitter()) * 3);
      const musicHighs = clamp01(loud * (0.05 + 0.09 * hat + jitter()) * 3);

      // Idle: slow atmospheric breathing, level ~0.14-0.22.
      const idleLevel = 0.18 + 0.035 * Math.sin(t * 0.5) + 0.012 * Math.sin(t * 1.3 + 1);
      const idleBass = 0.15 + 0.035 * Math.sin(t * 0.37 + 1);
      const idleMids = 0.17 + 0.04 * Math.sin(t * 0.6);
      const idleHighs = 0.09 + 0.02 * Math.sin(t * 0.9 + 2);

      const mixTo = (idle: number, music: number) => idle + (music - idle) * engage;
      const response = 1 - Math.exp(-LEVEL_RESPONSE * step);
      level += (mixTo(idleLevel, musicLevel) - level) * response;
      const bands = frame.audioBands;
      bands.bass += (mixTo(idleBass, musicBass) - bands.bass) * response;
      bands.mids += (mixTo(idleMids, musicMids) - bands.mids) * response;
      bands.highs += (mixTo(idleHighs, musicHighs) - bands.highs) * response;
      frame.smoothedLevel = level;
      return frame;
    }
  };
}
