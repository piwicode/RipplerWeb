# RipplerWeb

A **WebAssembly + SIMD128 + WebMIDI** port of [RipplerX](https://github.com/tiagolr/ripplerx) by **tiagolr** — a physical-modeling synthesizer capable of strings, marimbas, bells, membranes, plates, tubes, and coupled dual-resonator sounds, running directly in the browser.

**Live Demo (GitHub Pages):** https://piwicode.github.io/RipplerWeb/

## Highlights

- **WASM SIMD128 (`f64x2`) Audio Engine**: Compiles upstream `ripplerx/src/dsp/` directly (keeping the `ripplerx` submodule unmodified) with a 16-byte-aligned Structure-of-Arrays `f64x2` SIMD partial bank (`SimdResonator`) for up to 64 partials per resonator at full `double` precision.
- **Zero-Glue AudioWorklet**: Standalone 280 KiB WebAssembly module (including all 14 built-in mallet samples) instantiated directly inside `AudioWorkletProcessor` with zero-copy output buffers.
- **WebMIDI Support**: Play with any hardware or virtual MIDI controller (Note On/Off, Velocity, Sustain Pedal CC 64, 14-bit Pitch Bend, All Notes/Sound Off, hot-plug device selection), plus on-screen piano and QWERTY keyboard (`Z–M` / `Q–P`, `[` / `]` octave).
- **Full Feature Parity**: All 76 parameters, 28 factory presets, 12 physical models, dual resonators (`A + B` / `A > B`), velocity mapping (`Vel Map`), custom user mallet sample upload, stereoizer, limiter, and dark/light themes.

## Building Locally

### Prerequisites
- [Emscripten SDK (`emsdk`)](https://emscripten.org/) (in `PATH`, `~/.emsdk`, or `/tmp/emsdk`)
- [Bun](https://bun.sh/) (or Node.js)
- Python 3 + `ffmpeg` / `ffprobe` (for generating embedded samples and presets from the `ripplerx` submodule)

### Build & Run
```bash
git clone --recurse-submodules --shallow-submodules https://github.com/piwicode/RipplerWeb.git
cd RipplerWeb

# 1. Generate embedded mallet samples & factory presets from ripplerx/resources/
python3 scripts/generate_assets.py

# 2. Build the WebAssembly SIMD128 module
./scripts/build_wasm.sh

# 3. Install frontend dependencies & start dev server
cd web
bun install
bun run dev
```

### Tests
```bash
# WASM SIMD smoke test (all 28 presets) & real-time stress benchmark
bun test ./tests/test_wasm_smoke.ts
```

## Credits & License

- Original synthesizer and DSP models by **tiagolr**: [github.com/tiagolr/ripplerx](https://github.com/tiagolr/ripplerx)
- Licensed under the **GNU General Public License v3.0 (GPL-3.0)** — see [LICENSE](LICENSE).
