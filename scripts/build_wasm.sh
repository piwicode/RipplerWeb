#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

# Locate em++
if ! command -v em++ >/dev/null 2>&1; then
  if [ -f "/tmp/emsdk/emsdk_env.sh" ]; then
    # shellcheck disable=SC1091
    source "/tmp/emsdk/emsdk_env.sh" >/dev/null 2>&1
  elif [ -f "$HOME/.emsdk/emsdk_env.sh" ]; then
    # shellcheck disable=SC1091
    source "$HOME/.emsdk/emsdk_env.sh" >/dev/null 2>&1
  else
    echo "ERROR: em++ not found. Install emsdk in /tmp/emsdk or ~/.emsdk." >&2
    exit 1
  fi
fi

# Ensure generated assets exist
if [ ! -f "wasm/generated/EmbeddedSamples.h" ] || [ ! -f "web/src/generated/presets.ts" ]; then
  python3 scripts/generate_assets.py
fi

mkdir -p web/public/wasm

EXPORTS='["_rippler_init","_rippler_reset_defaults","_rippler_reset_last_models","_rippler_set_param","_rippler_get_param","_rippler_set_polyphony","_rippler_note_on","_rippler_note_off","_rippler_sustain","_rippler_pitch_bend","_rippler_cc11","_rippler_all_notes_off","_rippler_clear_voices","_rippler_get_output_left_ptr","_rippler_get_output_right_ptr","_rippler_alloc_float_buffer","_rippler_free_float_buffer","_rippler_load_user_sample","_rippler_process","_rippler_get_active_voices","_rippler_is_simd_enabled"]'

em++ \
  -std=c++20 \
  -O3 \
  -msimd128 \
  -flto \
  -fno-rtti \
  -Iwasm/shims \
  -Iwasm/generated \
  -Iwasm/src \
  -Iripplerx/src \
  -Iripplerx/src/dsp \
  ripplerx/src/dsp/Envelope.cpp \
  ripplerx/src/dsp/Filter.cpp \
  ripplerx/src/dsp/Mallet.cpp \
  ripplerx/src/dsp/Models.cpp \
  ripplerx/src/dsp/Noise.cpp \
  ripplerx/src/dsp/Partial.cpp \
  ripplerx/src/dsp/Waveguide.cpp \
  wasm/src/SamplerWeb.cpp \
  wasm/src/SimdResonator.cpp \
  wasm/src/SimdVoice.cpp \
  wasm/src/RipplerEngine.cpp \
  wasm/src/wasm_exports.cpp \
  -s STANDALONE_WASM=1 \
  --no-entry \
  -s ALLOW_MEMORY_GROWTH=0 \
  -s INITIAL_MEMORY=16777216 \
  -s TOTAL_STACK=1048576 \
  -s EXPORTED_FUNCTIONS="$EXPORTS" \
  -o web/public/wasm/ripplerx_simd.wasm

ls -lh web/public/wasm/ripplerx_simd.wasm
echo "Built web/public/wasm/ripplerx_simd.wasm successfully."
