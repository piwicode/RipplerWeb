// Canonical RipplerX parameter definitions matching wasm/src/RipplerEngine.h 1:1

export enum ParamId {
  MALLET_TYPE = 0,
  MALLET_PITCH,
  MALLET_FILTER,
  MALLET_MIX,
  MALLET_RES,
  MALLET_STIFF,
  MALLET_KTRACK,

  A_ON,
  A_MODEL,
  A_PARTIALS,
  A_DECAY,
  A_DAMP,
  A_TONE,
  A_HIT,
  A_REL,
  A_INHARM,
  A_RATIO,
  A_CUT,
  A_RADIUS,
  A_COARSE,
  A_FINE,

  B_ON,
  B_MODEL,
  B_PARTIALS,
  B_DECAY,
  B_DAMP,
  B_TONE,
  B_HIT,
  B_REL,
  B_INHARM,
  B_RATIO,
  B_CUT,
  B_RADIUS,
  B_COARSE,
  B_FINE,

  NOISE_OSC,
  NOISE_MIX,
  NOISE_RES,
  NOISE_FILTER_MODE,
  NOISE_FILTER_FREQ,
  NOISE_FILTER_Q,
  NOISE_ATT,
  NOISE_DEC,
  NOISE_SUS,
  NOISE_REL,
  NOISE_ATT_TEN,
  NOISE_DEC_TEN,
  NOISE_REL_TEN,

  VEL_MALLET_MIX,
  VEL_MALLET_RES,
  VEL_MALLET_STIFF,
  VEL_NOISE_MIX,
  VEL_NOISE_RES,
  VEL_NOISE_FREQ,
  VEL_NOISE_ATT,
  VEL_NOISE_DEC,
  VEL_NOISE_SUS,
  VEL_NOISE_REL,
  VEL_NOISE_Q,
  VEL_A_DECAY,
  VEL_A_HIT,
  VEL_A_INHARM,
  VEL_A_DAMP,
  VEL_A_TONE,
  VEL_B_DECAY,
  VEL_B_HIT,
  VEL_B_INHARM,
  VEL_B_DAMP,
  VEL_B_TONE,

  COUPLE,
  AB_MIX,
  AB_SPLIT,
  GAIN,
  BEND_RANGE,
  STEREOIZER,
  REUSE_VOICES,
  FADEOUT_REPEATS,

  CC11_MODE,
  CC11_DEPTH,

  COUNT,
}

export interface ParamDef {
  id: ParamId;
  key: string;
  label: string;
  min: number;
  max: number;
  defaultValue: number;
  step?: number;
  skew?: number;
  bipolar?: boolean;
  unit?: string;
  choices?: string[];
  velKey?: string;
}

export const MALLET_TYPE_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: 'Impulse' },
  { value: 11, label: 'User File...' },
  { value: 12, label: 'Click 1' },
  { value: 13, label: 'Click 2' },
  { value: 14, label: 'Click 3' },
  { value: 15, label: 'Click 4' },
  { value: 16, label: 'Click 5' },
  { value: 17, label: 'Click 6' },
  { value: 18, label: 'Blip' },
  { value: 19, label: 'Blop' },
  { value: 20, label: 'Metal 1' },
  { value: 21, label: 'Metal 2' },
  { value: 22, label: 'Wood' },
  { value: 23, label: 'Strike' },
  { value: 24, label: 'Perc 1' },
  { value: 25, label: 'Perc 2' },
];

export const MODEL_NAMES = [
  'String',
  'Beam',
  'Squared',
  'Membrane',
  'Plate',
  'Drumhead',
  'Marimba',
  'Open Tube',
  'Closed Tube',
  'Marimba2',
  'Bell',
  'Djembe',
];

export const PARTIAL_CHOICES: { value: number; label: string }[] = [
  { value: 5, label: '1' },
  { value: 6, label: '2' },
  { value: 0, label: '4' },
  { value: 1, label: '8' },
  { value: 2, label: '16' },
  { value: 3, label: '32' },
  { value: 4, label: '64' },
];

export const NOISE_FILTER_MODES = ['LP', 'BP', 'HP'];
export const COUPLE_MODES = ['A + B', 'A > B'];
export const CC11_MODES = ['Off', 'Exciter', 'Exciter+Filter', 'Gain'];

export const PARAMS: ParamDef[] = [
  { id: ParamId.MALLET_TYPE, key: 'mallet_type', label: 'Mallet Type', min: 0, max: 25, defaultValue: 0, step: 1 },
  { id: ParamId.MALLET_PITCH, key: 'mallet_pitch', label: 'Pitch', min: -24, max: 24, defaultValue: 0, bipolar: true, unit: 'st' },
  { id: ParamId.MALLET_FILTER, key: 'mallet_filter', label: 'Filter', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.MALLET_MIX, key: 'mallet_mix', label: 'Mix', min: 0, max: 1, defaultValue: 0, velKey: 'vel_mallet_mix' },
  { id: ParamId.MALLET_RES, key: 'mallet_res', label: 'Res', min: 0, max: 1, defaultValue: 0.8, velKey: 'vel_mallet_res' },
  { id: ParamId.MALLET_STIFF, key: 'mallet_stiff', label: 'Stiff', min: 100, max: 5000, defaultValue: 600, step: 1, skew: 0.3, unit: 'Hz', velKey: 'vel_mallet_stiff' },
  { id: ParamId.MALLET_KTRACK, key: 'mallet_ktrack', label: 'KTrack', min: 0, max: 1, defaultValue: 0 },

  { id: ParamId.A_ON, key: 'a_on', label: 'A ON', min: 0, max: 1, defaultValue: 1, step: 1 },
  { id: ParamId.A_MODEL, key: 'a_model', label: 'A Model', min: 0, max: 11, defaultValue: 0, step: 1, choices: MODEL_NAMES },
  { id: ParamId.A_PARTIALS, key: 'a_partials', label: 'A Partials', min: 0, max: 6, defaultValue: 3, step: 1 },
  { id: ParamId.A_DECAY, key: 'a_decay', label: 'Decay', min: 0.01, max: 100, defaultValue: 1, step: 0.01, skew: 0.2, unit: 's', velKey: 'vel_a_decay' },
  { id: ParamId.A_DAMP, key: 'a_damp', label: 'Material', min: -1, max: 1, defaultValue: 0, bipolar: true, velKey: 'vel_a_damp' },
  { id: ParamId.A_TONE, key: 'a_tone', label: 'Tone', min: -1, max: 1, defaultValue: 0, bipolar: true, velKey: 'vel_a_tone' },
  { id: ParamId.A_HIT, key: 'a_hit', label: 'Hit', min: 0.02, max: 0.5, defaultValue: 0.26, velKey: 'vel_a_hit' },
  { id: ParamId.A_REL, key: 'a_rel', label: 'Release', min: 0.001, max: 1, defaultValue: 1 },
  { id: ParamId.A_INHARM, key: 'a_inharm', label: 'Inharm', min: 0.0001, max: 1, defaultValue: 0.0001, step: 0.0001, skew: 0.3, velKey: 'vel_a_inharm' },
  { id: ParamId.A_RATIO, key: 'a_ratio', label: 'Ratio', min: 0.1, max: 10, defaultValue: 1, step: 0.01, skew: 0.3 },
  { id: ParamId.A_CUT, key: 'a_cut', label: 'LowCut', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.A_RADIUS, key: 'a_radius', label: 'Radius', min: 0, max: 1, defaultValue: 0.5 },
  { id: ParamId.A_COARSE, key: 'a_coarse', label: 'A Coarse', min: -48, max: 48, defaultValue: 0, step: 1, bipolar: true, unit: 'st' },
  { id: ParamId.A_FINE, key: 'a_fine', label: 'A Fine', min: -99, max: 99, defaultValue: 0, step: 1, bipolar: true, unit: 'ct' },

  { id: ParamId.B_ON, key: 'b_on', label: 'B ON', min: 0, max: 1, defaultValue: 0, step: 1 },
  { id: ParamId.B_MODEL, key: 'b_model', label: 'B Model', min: 0, max: 11, defaultValue: 0, step: 1, choices: MODEL_NAMES },
  { id: ParamId.B_PARTIALS, key: 'b_partials', label: 'B Partials', min: 0, max: 6, defaultValue: 3, step: 1 },
  { id: ParamId.B_DECAY, key: 'b_decay', label: 'Decay', min: 0.01, max: 100, defaultValue: 1, step: 0.01, skew: 0.2, unit: 's', velKey: 'vel_b_decay' },
  { id: ParamId.B_DAMP, key: 'b_damp', label: 'Material', min: -1, max: 1, defaultValue: 0, bipolar: true, velKey: 'vel_b_damp' },
  { id: ParamId.B_TONE, key: 'b_tone', label: 'Tone', min: -1, max: 1, defaultValue: 0, bipolar: true, velKey: 'vel_b_tone' },
  { id: ParamId.B_HIT, key: 'b_hit', label: 'Hit', min: 0.02, max: 0.5, defaultValue: 0.26, velKey: 'vel_b_hit' },
  { id: ParamId.B_REL, key: 'b_rel', label: 'Release', min: 0.001, max: 1, defaultValue: 1 },
  { id: ParamId.B_INHARM, key: 'b_inharm', label: 'Inharm', min: 0.0001, max: 1, defaultValue: 0.0001, step: 0.0001, skew: 0.3, velKey: 'vel_b_inharm' },
  { id: ParamId.B_RATIO, key: 'b_ratio', label: 'Ratio', min: 0.1, max: 10, defaultValue: 1, step: 0.01, skew: 0.3 },
  { id: ParamId.B_CUT, key: 'b_cut', label: 'LowCut', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.B_RADIUS, key: 'b_radius', label: 'Radius', min: 0, max: 1, defaultValue: 0.5 },
  { id: ParamId.B_COARSE, key: 'b_coarse', label: 'B Coarse', min: -48, max: 48, defaultValue: 0, step: 1, bipolar: true, unit: 'st' },
  { id: ParamId.B_FINE, key: 'b_fine', label: 'B Fine', min: -99, max: 99, defaultValue: 0, step: 1, bipolar: true, unit: 'ct' },

  { id: ParamId.NOISE_OSC, key: 'noise_osc', label: 'Osc', min: 0, max: 1, defaultValue: 0 },
  { id: ParamId.NOISE_MIX, key: 'noise_mix', label: 'Mix', min: 0, max: 1, defaultValue: 0, skew: 0.3, velKey: 'vel_noise_mix' },
  { id: ParamId.NOISE_RES, key: 'noise_res', label: 'Res', min: 0, max: 1, defaultValue: 0, skew: 0.3, velKey: 'vel_noise_res' },
  { id: ParamId.NOISE_FILTER_MODE, key: 'noise_filter_mode', label: 'Mode', min: 0, max: 2, defaultValue: 2, step: 1, choices: NOISE_FILTER_MODES },
  { id: ParamId.NOISE_FILTER_FREQ, key: 'noise_filter_freq', label: 'Freq', min: 20, max: 20000, defaultValue: 20, step: 1, skew: 0.3, unit: 'Hz', velKey: 'vel_noise_freq' },
  { id: ParamId.NOISE_FILTER_Q, key: 'noise_filter_q', label: 'Q', min: 0.707, max: 4, defaultValue: 0.707, velKey: 'vel_noise_q' },
  { id: ParamId.NOISE_ATT, key: 'noise_att', label: 'Attack', min: 1, max: 20000, defaultValue: 1, step: 1, skew: 0.3, unit: 'ms', velKey: 'vel_noise_att' },
  { id: ParamId.NOISE_DEC, key: 'noise_dec', label: 'Decay', min: 1, max: 20000, defaultValue: 500, step: 1, skew: 0.3, unit: 'ms', velKey: 'vel_noise_dec' },
  { id: ParamId.NOISE_SUS, key: 'noise_sus', label: 'Sus', min: 0, max: 1, defaultValue: 0, velKey: 'vel_noise_sus' },
  { id: ParamId.NOISE_REL, key: 'noise_rel', label: 'Release', min: 1, max: 20000, defaultValue: 500, step: 1, skew: 0.3, unit: 'ms', velKey: 'vel_noise_rel' },
  { id: ParamId.NOISE_ATT_TEN, key: 'noise_att_ten', label: 'Att Ten', min: -1, max: 1, defaultValue: 0.4, bipolar: true },
  { id: ParamId.NOISE_DEC_TEN, key: 'noise_dec_ten', label: 'Dec Ten', min: -1, max: 1, defaultValue: 0.4, bipolar: true },
  { id: ParamId.NOISE_REL_TEN, key: 'noise_rel_ten', label: 'Rel Ten', min: -1, max: 1, defaultValue: 0.4, bipolar: true },

  { id: ParamId.VEL_MALLET_MIX, key: 'vel_mallet_mix', label: 'Vel Mix', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_MALLET_RES, key: 'vel_mallet_res', label: 'Vel Res', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_MALLET_STIFF, key: 'vel_mallet_stiff', label: 'Vel Stiff', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_NOISE_MIX, key: 'vel_noise_mix', label: 'Vel Mix', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_NOISE_RES, key: 'vel_noise_res', label: 'Vel Res', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_NOISE_FREQ, key: 'vel_noise_freq', label: 'Vel Freq', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_NOISE_ATT, key: 'vel_noise_att', label: 'Vel Att', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_NOISE_DEC, key: 'vel_noise_dec', label: 'Vel Dec', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_NOISE_SUS, key: 'vel_noise_sus', label: 'Vel Sus', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_NOISE_REL, key: 'vel_noise_rel', label: 'Vel Rel', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_NOISE_Q, key: 'vel_noise_q', label: 'Vel Q', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_A_DECAY, key: 'vel_a_decay', label: 'Vel Decay', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_A_HIT, key: 'vel_a_hit', label: 'Vel Hit', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_A_INHARM, key: 'vel_a_inharm', label: 'Vel Inharm', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_A_DAMP, key: 'vel_a_damp', label: 'Vel Material', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_A_TONE, key: 'vel_a_tone', label: 'Vel Tone', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_B_DECAY, key: 'vel_b_decay', label: 'Vel Decay', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_B_HIT, key: 'vel_b_hit', label: 'Vel Hit', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_B_INHARM, key: 'vel_b_inharm', label: 'Vel Inharm', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_B_DAMP, key: 'vel_b_damp', label: 'Vel Material', min: -1, max: 1, defaultValue: 0, bipolar: true },
  { id: ParamId.VEL_B_TONE, key: 'vel_b_tone', label: 'Vel Tone', min: -1, max: 1, defaultValue: 0, bipolar: true },

  { id: ParamId.COUPLE, key: 'couple', label: 'Coupling', min: 0, max: 1, defaultValue: 0, step: 1, choices: COUPLE_MODES },
  { id: ParamId.AB_MIX, key: 'ab_mix', label: 'A:B', min: 0, max: 1, defaultValue: 0.5 },
  { id: ParamId.AB_SPLIT, key: 'ab_split', label: 'Split', min: 0.01, max: 1, defaultValue: 0.01, step: 0.001, skew: 0.5 },
  { id: ParamId.GAIN, key: 'gain', label: 'Gain', min: -24, max: 24, defaultValue: 0, bipolar: true, unit: 'dB' },
  { id: ParamId.BEND_RANGE, key: 'bend_range', label: 'Bend Range', min: 1, max: 24, defaultValue: 2, step: 1, unit: 'st' },
  { id: ParamId.STEREOIZER, key: 'stereoizer', label: 'Stereoizer', min: 0, max: 1, defaultValue: 1, step: 1 },
  { id: ParamId.REUSE_VOICES, key: 'reuse_voices', label: 'Reuse Voices', min: 0, max: 1, defaultValue: 0, step: 1 },
  { id: ParamId.FADEOUT_REPEATS, key: 'fadeout_repeats', label: 'Fadeout Repeats', min: 0, max: 1, defaultValue: 0, step: 1 },
  { id: ParamId.CC11_MODE, key: 'cc11_mode', label: 'CC11 Mode', min: 0, max: 3, defaultValue: 0, step: 1, choices: CC11_MODES },
  { id: ParamId.CC11_DEPTH, key: 'cc11_depth', label: 'CC11 Depth', min: 0, max: 1, defaultValue: 0.75 },
];

export const PARAM_BY_KEY = new Map<string, ParamDef>(PARAMS.map((p) => [p.key, p]));
export const PARAM_BY_ID = new Map<ParamId, ParamDef>(PARAMS.map((p) => [p.id, p]));

export function valueToNorm(def: ParamDef, val: number): number {
  const clamped = Math.max(def.min, Math.min(def.max, val));
  const linear = (clamped - def.min) / (def.max - def.min || 1);
  if (def.skew && def.skew !== 1) {
    return Math.pow(Math.max(0, Math.min(1, linear)), def.skew);
  }
  return linear;
}

export function normToValue(def: ParamDef, norm: number): number {
  const c = Math.max(0, Math.min(1, norm));
  const linear = def.skew && def.skew !== 1 ? Math.pow(c, 1 / def.skew) : c;
  let val = def.min + linear * (def.max - def.min);
  if (def.step && def.step >= 1) {
    val = Math.round(val / def.step) * def.step;
  }
  return Math.max(def.min, Math.min(def.max, val));
}

export function formatParamValue(def: ParamDef, val: number): string {
  if (def.choices) {
    return def.choices[Math.round(val)] ?? String(val);
  }
  if (def.key === 'a_cut' || def.key === 'b_cut' || def.key === 'mallet_filter') {
    if (Math.abs(val) < 0.005) return 'Off';
    const freq = 20 * Math.pow(1000, val < 0 ? 1 + val : val);
    const kind = val < 0 ? 'LP' : 'HP';
    return freq >= 1000 ? `${kind} ${(freq / 1000).toFixed(1)}k` : `${kind} ${Math.round(freq)}Hz`;
  }
  if (def.unit === 'Hz') {
    return val >= 1000 ? `${(val / 1000).toFixed(2)} kHz` : `${Math.round(val)} Hz`;
  }
  if (def.unit === 'ms') {
    return val >= 1000 ? `${(val / 1000).toFixed(2)} s` : `${Math.round(val)} ms`;
  }
  if (def.unit === 's') {
    return val >= 10 ? `${val.toFixed(1)} s` : `${val.toFixed(2)} s`;
  }
  if (def.unit === 'dB') {
    return `${val >= 0 ? '+' : ''}${val.toFixed(1)} dB`;
  }
  if (def.unit === 'st' || def.unit === 'ct') {
    return `${val >= 0 ? '+' : ''}${Math.round(val)} ${def.unit}`;
  }
  if (def.min === -1 && def.max === 1) {
    return `${val >= 0 ? '+' : ''}${Math.round(val * 100)}%`;
  }
  if (def.min === 0 && def.max === 1) {
    return `${Math.round(val * 100)}%`;
  }
  return val.toFixed(2);
}
