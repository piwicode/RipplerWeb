#pragma once
#include <array>
#include <cstdint>
#include <tuple>
#include "Mallet.h"
#include "Noise.h"
#include "SimdResonator.h"
#include "Models.h"
#include "Sampler.h"

class SimdVoice
{
public:
    SimdVoice(Models& m, Sampler& s) : mallet(s), models(m) {}
    ~SimdVoice() = default;

    double note2freq(int _note) const;
    void trigger(uint64_t timestamp, double srate, int _note, double vel, MalletType malletType,
        double malletFreq, double malletKTrack, bool skip_fade);
    void triggerStart(bool reset);
    double fadeOut();
    void release(uint64_t timestamp);
    void clear();
    void setPitch(double a_coarse, double b_coarse, double a_fine, double b_fine, double pitch_bend);
    void setRatio(double _a_ratio, double _b_ratio);
    void applyPitch(std::array<double, 64>& model, double factor);
    void applyPitchBend(double bend);
    double processOscillators(bool isA);
    double freqShift(double fa, double fb) const;
    std::tuple<std::array<double, 64>, std::array<double, 64>> calcFrequencyShifts(
        const std::array<double, 64>& aModel,
        const std::array<double, 64>& bModel
    ) const;
    void setCoupling(bool _couple, double _split);
    void updateResonators();
    double processCC11Exciter(double expr, double noiseOsc, bool filterSweep);

    int note = 0;
    double freq = 0.0;
    double vel = 0.0;
    bool isRelease = false;
    bool isPressed = false;
    bool couple = false;
    double malletKtrack = 0.0;
    double split = 0.0;
    double srate = 44100.0;
    double a_ratio = 1.0;
    double b_ratio = 1.0;
    uint64_t pressed_ts = 0;
    uint64_t release_ts = 0;

    bool isFading = false;
    int fadeTotalSamples = 0;
    int fadeSamples = 0;
    MalletType malletType = kImpulse;
    double malletFreq = 0.0;
    double newFreq = 0.0;
    double newVel = 0.0;
    int newNote = 0;

    double aPitchFactor = 1.0;
    double bPitchFactor = 1.0;
    double pitchBend = 1.0;

    Mallet mallet;
    Noise noise{};
    SimdResonator resA{};
    SimdResonator resB{};

private:
    Models& models;
    alignas(16) std::array<double, 64> aPhases = {};
    alignas(16) std::array<double, 64> bPhases = {};
    Filter cc11Filter{};
    double cc11LastCutoff = -1.0;
    uint32_t rngState = 0x12345678u;
};
