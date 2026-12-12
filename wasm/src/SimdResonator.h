#pragma once
#include <array>
#include <cstdint>
#include "Globals.h"
#include "Partial.h"
#include "Waveguide.h"
#include "Filter.h"
#include "Models.h"

// 16-byte-aligned Structure-of-Arrays (SoA) Resonator with WASM SIMD128 (f64x2)
// acceleration for the 64-partial modal biquad bank.
class SimdResonator
{
public:
    SimdResonator();
    ~SimdResonator() = default;

    void setParams(double srate, bool on, int model, int partials, double decay, double damp, double tone, double hit,
        double rel, double inharm, double cut, double radius, double vel_decay, double vel_hit, double vel_inharm,
        double vel_damp, double vel_tone);

    void activate();
    void update(double frequency, double vel, bool isRelease, double pitch_bend,
        const std::array<double, 64>& model, const std::array<double, 64>& modelGain);
    void clear();
    double process(double x);
    void applyPitchBend(double bend);

    int silence = 0;
    bool active = false;
    double srate = 44100.0;
    bool on = false;
    int nmodel = 0;
    int npartials = 32;
    double decay = 1.0;
    double radius = 0.5;
    double cut = 0.0;

    // Shared partial parameters
    double damp = 0.0;
    double tone = 0.0;
    double hit = 0.26;
    double rel = 1.0;
    double inharm = 0.0001;
    double vel_decay = 0.0;
    double vel_hit = 0.0;
    double vel_inharm = 0.0;
    double vel_damp = 0.0;
    double vel_tone = 0.0;

    // SoA partial bank (64 partials, 16-byte aligned for WASM v128 loads/stores)
    alignas(16) double b0_norm[globals::MAX_PARTIALS] = {};
    alignas(16) double a1_norm[globals::MAX_PARTIALS] = {};
    alignas(16) double a2_norm[globals::MAX_PARTIALS] = {};
    alignas(16) double y1[globals::MAX_PARTIALS] = {};
    alignas(16) double y2[globals::MAX_PARTIALS] = {};

    // Unmasked coefficients for pitch-bend re-enable
    alignas(16) double raw_b0_norm[globals::MAX_PARTIALS] = {};
    alignas(16) double raw_a2_norm[globals::MAX_PARTIALS] = {};
    alignas(16) double inv_a0[globals::MAX_PARTIALS] = {};
    alignas(16) double base_f_k[globals::MAX_PARTIALS] = {};
    alignas(16) double f_k[globals::MAX_PARTIALS] = {};
    uint8_t out_of_range[globals::MAX_PARTIALS] = {};

    // Shared input delay line across all 64 partials (since b2 == -b0 and all partials share input x)
    double x1 = 0.0;
    double x2 = 0.0;

    Waveguide waveguide{};
    Filter filter{};
};
