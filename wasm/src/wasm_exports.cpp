#include "RipplerEngine.h"
#include <cstdlib>
#include <memory>

#if defined(__EMSCRIPTEN__)
#include <emscripten/emscripten.h>
#define RIPPLER_EXPORT EMSCRIPTEN_KEEPALIVE
#else
#define RIPPLER_EXPORT
#endif

namespace {
constexpr int kMaxBlockSize = 1024;
std::unique_ptr<RipplerEngine> g_engine;
alignas(16) float g_outL[kMaxBlockSize];
alignas(16) float g_outR[kMaxBlockSize];
}

extern "C" {

RIPPLER_EXPORT void rippler_init(double sampleRate)
{
    if (!g_engine) {
        g_engine = std::make_unique<RipplerEngine>();
    }
    g_engine->init(sampleRate);
}

RIPPLER_EXPORT void rippler_reset_defaults()
{
    if (g_engine) g_engine->resetDefaults();
}

RIPPLER_EXPORT void rippler_reset_last_models()
{
    if (g_engine) g_engine->resetLastModels();
}

RIPPLER_EXPORT void rippler_set_param(int paramId, float value)
{
    if (g_engine) g_engine->setParam(paramId, value);
}

RIPPLER_EXPORT float rippler_get_param(int paramId)
{
    return g_engine ? g_engine->getParam(paramId) : 0.0f;
}

RIPPLER_EXPORT void rippler_set_polyphony(int voices)
{
    if (g_engine) g_engine->setPolyphony(voices);
}

RIPPLER_EXPORT void rippler_note_on(int note, int velocity, int sampleOffset)
{
    if (g_engine) g_engine->queueNoteOn(note, velocity, sampleOffset);
}

RIPPLER_EXPORT void rippler_note_off(int note, int sampleOffset)
{
    if (g_engine) g_engine->queueNoteOff(note, sampleOffset);
}

RIPPLER_EXPORT void rippler_sustain(int on, int sampleOffset)
{
    if (g_engine) g_engine->queueSustain(on != 0, sampleOffset);
}

RIPPLER_EXPORT void rippler_pitch_bend(int value14Bit, int sampleOffset)
{
    if (g_engine) g_engine->queuePitchBend(value14Bit, sampleOffset);
}

RIPPLER_EXPORT void rippler_cc11(int value7Bit, int sampleOffset)
{
    if (g_engine) g_engine->queueCC11(value7Bit, sampleOffset);
}

RIPPLER_EXPORT void rippler_all_notes_off()
{
    if (g_engine) g_engine->allNotesOff();
}

RIPPLER_EXPORT void rippler_clear_voices()
{
    if (g_engine) g_engine->clearVoices();
}

RIPPLER_EXPORT float* rippler_get_output_left_ptr()
{
    return g_outL;
}

RIPPLER_EXPORT float* rippler_get_output_right_ptr()
{
    return g_outR;
}

RIPPLER_EXPORT float* rippler_alloc_float_buffer(int length)
{
    if (length <= 0) return nullptr;
    return static_cast<float*>(std::malloc(static_cast<size_t>(length) * sizeof(float)));
}

RIPPLER_EXPORT void rippler_free_float_buffer(float* ptr)
{
    std::free(ptr);
}

RIPPLER_EXPORT void rippler_load_user_sample(const float* ptr, int length, double sampleRate)
{
    if (g_engine && ptr && length > 0) {
        g_engine->loadUserSample(ptr, length, sampleRate);
    }
}

RIPPLER_EXPORT float rippler_process(int numSamples)
{
    if (!g_engine || numSamples <= 0) return 0.0f;
    int n = (numSamples > kMaxBlockSize) ? kMaxBlockSize : numSamples;
    return g_engine->processBlock(g_outL, g_outR, n);
}

RIPPLER_EXPORT int rippler_get_active_voices()
{
    return g_engine ? g_engine->getActiveVoiceCount() : 0;
}

RIPPLER_EXPORT int rippler_is_simd_enabled()
{
#if defined(__wasm_simd128__)
    return 1;
#else
    return 0;
#endif
}

} // extern "C"
