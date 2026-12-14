#pragma once
#include <array>
#include <cstdint>
#include <memory>
#include <vector>
#include "Globals.h"
#include "SimdVoice.h"
#include "Models.h"
#include "Sampler.h"
#include "Comb.h"
#include "Limiter.h"

// Must match web/src/audio/params.ts ParamId enum 1:1
enum ParamId : int {
    P_MALLET_TYPE = 0,
    P_MALLET_PITCH,
    P_MALLET_FILTER,
    P_MALLET_MIX,
    P_MALLET_RES,
    P_MALLET_STIFF,
    P_MALLET_KTRACK,

    P_A_ON,
    P_A_MODEL,
    P_A_PARTIALS,
    P_A_DECAY,
    P_A_DAMP,
    P_A_TONE,
    P_A_HIT,
    P_A_REL,
    P_A_INHARM,
    P_A_RATIO,
    P_A_CUT,
    P_A_RADIUS,
    P_A_COARSE,
    P_A_FINE,

    P_B_ON,
    P_B_MODEL,
    P_B_PARTIALS,
    P_B_DECAY,
    P_B_DAMP,
    P_B_TONE,
    P_B_HIT,
    P_B_REL,
    P_B_INHARM,
    P_B_RATIO,
    P_B_CUT,
    P_B_RADIUS,
    P_B_COARSE,
    P_B_FINE,

    P_NOISE_OSC,
    P_NOISE_MIX,
    P_NOISE_RES,
    P_NOISE_FILTER_MODE,
    P_NOISE_FILTER_FREQ,
    P_NOISE_FILTER_Q,
    P_NOISE_ATT,
    P_NOISE_DEC,
    P_NOISE_SUS,
    P_NOISE_REL,
    P_NOISE_ATT_TEN,
    P_NOISE_DEC_TEN,
    P_NOISE_REL_TEN,

    P_VEL_MALLET_MIX,
    P_VEL_MALLET_RES,
    P_VEL_MALLET_STIFF,
    P_VEL_NOISE_MIX,
    P_VEL_NOISE_RES,
    P_VEL_NOISE_FREQ,
    P_VEL_NOISE_ATT,
    P_VEL_NOISE_DEC,
    P_VEL_NOISE_SUS,
    P_VEL_NOISE_REL,
    P_VEL_NOISE_Q,
    P_VEL_A_DECAY,
    P_VEL_A_HIT,
    P_VEL_A_INHARM,
    P_VEL_A_DAMP,
    P_VEL_A_TONE,
    P_VEL_B_DECAY,
    P_VEL_B_HIT,
    P_VEL_B_INHARM,
    P_VEL_B_DAMP,
    P_VEL_B_TONE,

    P_COUPLE,
    P_AB_MIX,
    P_AB_SPLIT,
    P_GAIN,
    P_BEND_RANGE,
    P_STEREOIZER,
    P_REUSE_VOICES,
    P_FADEOUT_REPEATS,

    P_CC11_MODE,   // 0=Off, 1=Exciter (Bow/Blow), 2=Exciter+Filter, 3=Gain (Expression)
    P_CC11_DEPTH,  // 0.0..1.0

    P_COUNT
};

enum class MidiMsgType : uint8_t {
    NoteOn = 0,
    NoteOff,
    SustainPedalOn,
    SustainPedalOff,
    PitchWheel,
    Expression
};

struct MidiEvent {
    int offset;
    MidiMsgType type;
    int note;
    int vel;
};

class RipplerEngine
{
public:
    RipplerEngine();
    ~RipplerEngine() = default;

    void init(double sampleRate);
    void setParam(int paramId, float value);
    float getParam(int paramId) const;
    void resetDefaults();
    void resetLastModels();
    void setPolyphony(int voicesCount);
    int getPolyphony() const { return polyphony; }

    void queueNoteOn(int note, int vel, int sampleOffset);
    void queueNoteOff(int note, int sampleOffset);
    void queueSustain(bool on, int sampleOffset);
    void queuePitchBend(int value14Bit, int sampleOffset);
    void queueCC11(int value7Bit, int sampleOffset);
    void allNotesOff();
    void clearVoices();

    void loadUserSample(const float* samples, int length, double sampleRate);

    // Process stereo block and return RMS level of left channel
    float processBlock(float* outL, float* outR, int numSamples);
    int getActiveVoiceCount() const;

private:
    int pickVoice(int note) const;
    void onNote(const MidiEvent& msg);
    void offNote(const MidiEvent& msg);
    void onSlider();

    double srate = 44100.0;
    int polyphony = 8;
    std::array<float, P_COUNT> params{};
    bool paramChanged = true;

    int last_a_model = -1;
    int last_b_model = -1;
    int last_a_partials = -1;
    int last_b_partials = -1;
    MalletType l_mallet_type = MalletType::kImpulse;

    bool sustainPedal = false;
    uint64_t note_press_count = 0;
    uint64_t note_release_count = 0;

    int totalSamplesBend = 88;
    double bendStep = 0.0;
    double startBend = 1.0;
    double curBend = 1.0;
    double targetBend = 1.0;
    int remainingSamplesBend = -1;

    double cc11Target = 0.0;
    double cc11Cur = 0.0;
    double cc11SmoothCoef = 0.002;
    bool cc11Received = false;

    std::vector<MidiEvent> midiQueue;
    std::vector<MidiEvent> sustainPedalNotes;

    std::unique_ptr<Models> models;
    std::unique_ptr<Sampler> malletSampler;
    std::vector<std::unique_ptr<SimdVoice>> voices;
    Comb comb{};
    Limiter limiter{};
};
