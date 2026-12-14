import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FACTORY_PRESETS } from '../web/src/generated/presets';
import { PARAM_BY_KEY, ParamId } from '../web/src/audio/params';
import { supportsWasmSimd } from '../web/src/audio/AudioEngine';

interface RipplerWasmExports {
  memory: WebAssembly.Memory;
  _initialize?: () => void;
  rippler_init: (sampleRate: number) => void;
  rippler_reset_defaults: () => void;
  rippler_reset_last_models: () => void;
  rippler_set_param: (paramId: number, value: number) => void;
  rippler_get_param: (paramId: number) => number;
  rippler_set_polyphony: (voices: number) => void;
  rippler_note_on: (note: number, vel: number, offset: number) => void;
  rippler_note_off: (note: number, offset: number) => void;
  rippler_sustain: (on: number, offset: number) => void;
  rippler_pitch_bend: (val14: number, offset: number) => void;
  rippler_cc11: (val7: number, offset: number) => void;
  rippler_all_notes_off: () => void;
  rippler_clear_voices: () => void;
  rippler_get_output_left_ptr: () => number;
  rippler_get_output_right_ptr: () => number;
  rippler_alloc_float_buffer: (len: number) => number;
  rippler_free_float_buffer: (ptr: number) => void;
  rippler_load_user_sample: (ptr: number, len: number, srate: number) => void;
  rippler_process: (numSamples: number) => number;
  rippler_get_active_voices: () => number;
  rippler_is_simd_enabled: () => number;
}

async function instantiateWasm(): Promise<RipplerWasmExports> {
  const wasmPath = resolve(import.meta.dir, '../web/public/wasm/ripplerx_simd.wasm');
  const bytes = readFileSync(wasmPath);
  const mod = await WebAssembly.compile(bytes);
  const imports: WebAssembly.Imports = {
    wasi_snapshot_preview1: {
      proc_exit: () => {},
      fd_close: () => 0,
      fd_write: () => 0,
      fd_seek: () => 0,
    },
    env: {
      emscripten_notify_memory_growth: () => {},
    },
  };
  const instance = await WebAssembly.instantiate(mod, imports);
  const exports = instance.exports as unknown as RipplerWasmExports;
  if (typeof exports._initialize === 'function') {
    exports._initialize();
  }
  return exports;
}

describe('RipplerX WASM SIMD128 Engine', () => {
  test('supportsWasmSimd() probe validates true', () => {
    expect(supportsWasmSimd()).toBe(true);
  });

  test('SIMD128 is compiled and enabled', async () => {
    const wasm = await instantiateWasm();
    expect(wasm.rippler_is_simd_enabled()).toBe(1);
  });

  test('All 28 factory presets produce finite, non-silent stereo audio', async () => {
    const wasm = await instantiateWasm();
    wasm.rippler_init(48000);

    const leftPtr = wasm.rippler_get_output_left_ptr();
    const rightPtr = wasm.rippler_get_output_right_ptr();
    const outL = new Float32Array(wasm.memory.buffer, leftPtr, 128);
    const outR = new Float32Array(wasm.memory.buffer, rightPtr, 128);

    for (const preset of FACTORY_PRESETS) {
      wasm.rippler_all_notes_off();
      wasm.rippler_reset_defaults();
      for (const [key, val] of Object.entries(preset.params)) {
        const def = PARAM_BY_KEY.get(key);
        if (def) {
          wasm.rippler_set_param(def.id, val);
        }
      }
      wasm.rippler_reset_last_models();

      wasm.rippler_note_on(60, 100, 0);
      let peak = 0;
      for (let b = 0; b < 32; b++) {
        const rms = wasm.rippler_process(128);
        expect(Number.isFinite(rms)).toBe(true);
        for (let i = 0; i < 128; i++) {
          expect(Number.isFinite(outL[i])).toBe(true);
          expect(Number.isFinite(outR[i])).toBe(true);
          peak = Math.max(peak, Math.abs(outL[i]), Math.abs(outR[i]));
        }
      }
      expect(peak).toBeGreaterThan(1e-4);
    }
  });

  test('Real-time stress benchmark: 8 voices x 2 resonators x 64 partials @ 48kHz', async () => {
    const wasm = await instantiateWasm();
    wasm.rippler_init(48000);
    wasm.rippler_set_polyphony(8);
    wasm.rippler_set_param(ParamId.A_ON, 1);
    wasm.rippler_set_param(ParamId.B_ON, 1);
    wasm.rippler_set_param(ParamId.A_PARTIALS, 4); // 64 partials
    wasm.rippler_set_param(ParamId.B_PARTIALS, 4); // 64 partials
    wasm.rippler_set_param(ParamId.A_DECAY, 5.0);
    wasm.rippler_set_param(ParamId.B_DECAY, 5.0);
    wasm.rippler_reset_last_models();

    for (let v = 0; v < 8; v++) {
      wasm.rippler_note_on(48 + v * 3, 110, 0);
    }

    // Warmup
    for (let b = 0; b < 10; b++) wasm.rippler_process(128);

    // Render 1 second (375 blocks of 128 samples = 48,000 samples)
    const blocks = 375;
    const t0 = performance.now();
    for (let b = 0; b < blocks; b++) {
      wasm.rippler_process(128);
    }
    const elapsedMs = performance.now() - t0;
    const rtFactor = 1000 / elapsedMs;
    console.log(
      `[Benchmark] 8 voices x 2 res x 64 partials (1024 biquads/sample @ 48kHz): 1.0s audio rendered in ${elapsedMs.toFixed(1)} ms (${rtFactor.toFixed(2)}x realtime)`
    );
    expect(elapsedMs).toBeLessThan(500); // Must easily exceed 2x realtime even at max stress
  });

  test('CC11 exciter continuously excites held notes even with mallet_res=0', async () => {
    const wasm = await instantiateWasm();
    wasm.rippler_init(48000);
    wasm.rippler_set_param(ParamId.MALLET_RES, 0.0);
    wasm.rippler_set_param(ParamId.MALLET_MIX, 0.0);
    wasm.rippler_set_param(ParamId.NOISE_RES, 0.0);
    wasm.rippler_set_param(ParamId.NOISE_MIX, 0.0);
    wasm.rippler_set_param(ParamId.CC11_MODE, 2); // Exciter+Filter
    wasm.rippler_set_param(ParamId.CC11_DEPTH, 0.8);

    // Hold a note with CC11 = 0 -> should stay silent
    wasm.rippler_note_on(60, 100, 0);
    wasm.rippler_cc11(0, 0);
    let silentPeak = 0;
    for (let b = 0; b < 8; b++) {
      silentPeak = Math.max(silentPeak, wasm.rippler_process(128));
    }
    expect(silentPeak).toBeLessThan(1e-5);

    // Swell CC11 = 127 while holding the same note -> resonator sings!
    wasm.rippler_cc11(127, 0);
    let swellPeak = 0;
    for (let b = 0; b < 32; b++) {
      const rms = wasm.rippler_process(128);
      expect(Number.isFinite(rms)).toBe(true);
      swellPeak = Math.max(swellPeak, rms);
    }
    expect(swellPeak).toBeGreaterThan(1e-3);
  });
});
