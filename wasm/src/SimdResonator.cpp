#include "SimdResonator.h"
#include <cmath>
#include <cstring>
#include "JuceHeader.h"

#if defined(__wasm_simd128__)
#include <wasm_simd128.h>
#endif

SimdResonator::SimdResonator()
{
    clear();
}

void SimdResonator::setParams(double _srate, bool _on, int model, int _partials, double _decay, double _damp, double _tone, double _hit,
    double _rel, double _inharm, double _cut, double _radius, double _vel_decay, double _vel_hit, double _vel_inharm,
    double _vel_damp, double _vel_tone)
{
    on = _on;
    nmodel = model;
    npartials = _partials;
    decay = _decay;
    radius = _radius;
    srate = _srate;
    cut = _cut;

    damp = _damp;
    tone = _tone;
    hit = _hit;
    rel = _rel;
    inharm = _inharm;
    vel_decay = _vel_decay;
    vel_hit = _vel_hit;
    vel_inharm = _vel_inharm;
    vel_damp = _vel_damp;
    vel_tone = _vel_tone;

    auto freq = 20.0 * std::pow(20000.0 / 20.0, cut < 0.0 ? 1.0 + cut : cut);
    if (_cut < 0.0) {
        filter.lp(srate, freq, 0.707);
    } else {
        filter.hp(srate, freq, 0.707);
    }

    waveguide.decay = decay;
    waveguide.radius = radius;
    waveguide.is_closed = (model == ClosedTube);
    waveguide.srate = srate;
    waveguide.vel_decay = vel_decay;
    waveguide.rel = _rel;
}

void SimdResonator::update(double freq, double vel, bool isRelease, double pitch_bend,
    const std::array<double, 64>& model, const std::array<double, 64>& modelGain)
{
    if (nmodel == OpenTube || nmodel == ClosedTube) {
        waveguide.update(model[0] * freq, vel, pitch_bend, isRelease);
        return;
    }

    const double ratio_max = model[model.size() - 1];
    const double alpha = juce::MathConstants<double>::twoPi / srate;
    const double twoPiOverSrate = juce::MathConstants<double>::twoPi / srate;
    const double logInharm = std::log(inharm);
    const double negLogMin = -std::log(0.0001);
    const double logDecay = std::log(decay);
    const double decaySpan = std::log(100.0) - std::log(0.01);
    const double inharm_clamped = std::fmax(0.0, std::fmin(1.0, std::exp(logInharm + vel * vel_inharm * negLogMin) - 0.0001));
    double decay_base = std::fmax(0.01, std::fmin(100.0, std::exp(logDecay + vel * vel_decay * decaySpan)));
    if (isRelease) {
        decay_base *= rel;
    }
    const double damp_base = std::fmin(1.0, std::fmax(-1.0, damp + vel_damp * 2.0 * vel));
    const double tone_base = std::fmin(1.0, std::fmax(-1.0, tone + vel_tone * 2.0 * vel));
    const double hit_clamped = std::fmax(0.02, std::fmin(0.5, hit + vel_hit * vel / 2.0));

    for (int i = 0; i < globals::MAX_PARTIALS; ++i) {
        const int k = i + 1;
        const double ratio = model[static_cast<size_t>(i)];
        const double inharm_k = std::sqrt(1.0 + inharm_clamped * (ratio - 1.0) * (ratio - 1.0));
        const double fk_base = freq * ratio * inharm_k;
        const double fk = fk_base * pitch_bend;
        base_f_k[i] = fk_base;
        f_k[i] = fk;

        bool oor = (fk >= 20000.0 || fk < 1.0 || decay_base == 0.0);
        out_of_range[i] = oor ? 1 : 0;

        const double f_max = std::fmin(20000.0, freq * ratio_max * inharm_k);
        const double omega = twoPiOverSrate * fk;

        const double damp_k = damp_base <= 0.0
            ? std::pow(freq / fk, damp_base * 2.0)
            : std::pow(f_max / fk, damp_base * 2.0);
        const double decay_k = decay_base / damp_k;

        const double tone_gain = tone_base <= 0.0
            ? std::pow(fk / freq, tone_base * 2.0)
            : std::pow(fk / f_max, tone_base * 2.0);

        const double amp_k = std::fabs(std::sin(juce::MathConstants<double>::pi * static_cast<double>(k) * hit_clamped)) * 35.0;

        const double b0 = alpha * tone_gain * amp_k * modelGain[static_cast<size_t>(i)];
        const double a0 = decay_k ? (1.0 + alpha / decay_k) : 0.0;
        const double a1 = -2.0 * std::cos(omega);
        const double a2 = decay_k ? (1.0 - alpha / decay_k) : 0.0;

        const double ia0 = (a0 != 0.0) ? (1.0 / a0) : 0.0;
        inv_a0[i] = ia0;
        raw_b0_norm[i] = b0 * ia0;
        raw_a2_norm[i] = a2 * ia0;

        if (oor || i >= npartials) {
            b0_norm[i] = 0.0;
            a1_norm[i] = 0.0;
            a2_norm[i] = 0.0;
        } else {
            b0_norm[i] = raw_b0_norm[i];
            a1_norm[i] = a1 * ia0;
            a2_norm[i] = raw_a2_norm[i];
        }
    }
}

void SimdResonator::applyPitchBend(double bend)
{
    if (!active) return;

    if (nmodel == OpenTube || nmodel == ClosedTube) {
        waveguide.applyPitchBend(bend);
        return;
    }

    for (int p = 0; p < npartials; ++p) {
        const double fk = base_f_k[p] * bend;
        f_k[p] = fk;
        if (fk < 1.0 || fk > 20000.0) {
            out_of_range[p] = 1;
            b0_norm[p] = 0.0;
            a1_norm[p] = 0.0;
            a2_norm[p] = 0.0;
        } else {
            out_of_range[p] = 0;
            const double a1 = Partial::a1LUT(fk);
            b0_norm[p] = raw_b0_norm[p];
            a1_norm[p] = a1 * inv_a0[p];
            a2_norm[p] = raw_a2_norm[p];
        }
    }
}

void SimdResonator::activate()
{
    active = true;
    silence = 0;
}

double SimdResonator::process(double input)
{
    double out = 0.0;

    if (active) {
        if (nmodel == OpenTube || nmodel == ClosedTube) {
            out = waveguide.process(input);
        } else {
            const double dx = input - x2;
            x2 = x1;
            x1 = input;

            const int count = (npartials + 1) & ~1; // round up to even (unused lane has zeroed coeffs)

#if defined(__wasm_simd128__)
            const v128_t v_dx = wasm_f64x2_splat(dx);
            v128_t v_sum0 = wasm_f64x2_const(0.0, 0.0);
            v128_t v_sum1 = wasm_f64x2_const(0.0, 0.0);

            int p = 0;
            // 2x unrolled f64x2 loop (4 partials per iteration)
            for (; p + 3 < count; p += 4) {
                v128_t vb0_0 = wasm_v128_load(&b0_norm[p]);
                v128_t va1_0 = wasm_v128_load(&a1_norm[p]);
                v128_t va2_0 = wasm_v128_load(&a2_norm[p]);
                v128_t vy1_0 = wasm_v128_load(&y1[p]);
                v128_t vy2_0 = wasm_v128_load(&y2[p]);

                v128_t vb0_1 = wasm_v128_load(&b0_norm[p + 2]);
                v128_t va1_1 = wasm_v128_load(&a1_norm[p + 2]);
                v128_t va2_1 = wasm_v128_load(&a2_norm[p + 2]);
                v128_t vy1_1 = wasm_v128_load(&y1[p + 2]);
                v128_t vy2_1 = wasm_v128_load(&y2[p + 2]);

                v128_t vy_0 = wasm_f64x2_sub(
                    wasm_f64x2_mul(vb0_0, v_dx),
                    wasm_f64x2_add(wasm_f64x2_mul(va1_0, vy1_0), wasm_f64x2_mul(va2_0, vy2_0))
                );
                v128_t vy_1 = wasm_f64x2_sub(
                    wasm_f64x2_mul(vb0_1, v_dx),
                    wasm_f64x2_add(wasm_f64x2_mul(va1_1, vy1_1), wasm_f64x2_mul(va2_1, vy2_1))
                );

                wasm_v128_store(&y2[p], vy1_0);
                wasm_v128_store(&y1[p], vy_0);
                wasm_v128_store(&y2[p + 2], vy1_1);
                wasm_v128_store(&y1[p + 2], vy_1);

                v_sum0 = wasm_f64x2_add(v_sum0, vy_0);
                v_sum1 = wasm_f64x2_add(v_sum1, vy_1);
            }
            for (; p < count; p += 2) {
                v128_t vb0 = wasm_v128_load(&b0_norm[p]);
                v128_t va1 = wasm_v128_load(&a1_norm[p]);
                v128_t va2 = wasm_v128_load(&a2_norm[p]);
                v128_t vy1 = wasm_v128_load(&y1[p]);
                v128_t vy2 = wasm_v128_load(&y2[p]);

                v128_t vy = wasm_f64x2_sub(
                    wasm_f64x2_mul(vb0, v_dx),
                    wasm_f64x2_add(wasm_f64x2_mul(va1, vy1), wasm_f64x2_mul(va2, vy2))
                );

                wasm_v128_store(&y2[p], vy1);
                wasm_v128_store(&y1[p], vy);
                v_sum0 = wasm_f64x2_add(v_sum0, vy);
            }
            v128_t v_total = wasm_f64x2_add(v_sum0, v_sum1);
            out = wasm_f64x2_extract_lane(v_total, 0) + wasm_f64x2_extract_lane(v_total, 1);
#else
            for (int p = 0; p < count; ++p) {
                double vy = b0_norm[p] * dx - (a1_norm[p] * y1[p] + a2_norm[p] * y2[p]);
                y2[p] = y1[p];
                y1[p] = vy;
                out += vy;
            }
#endif
        }
    }

    if (std::fabs(out) + std::fabs(input) > 0.00001) {
        silence = 0;
    } else {
        silence += 1;
    }

    if (silence >= static_cast<int>(srate)) {
        active = false;
    }

    return out;
}

void SimdResonator::clear()
{
    std::memset(y1, 0, sizeof(y1));
    std::memset(y2, 0, sizeof(y2));
    x1 = 0.0;
    x2 = 0.0;
    waveguide.clear();
    filter.clear(0.0);
}
