#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include "Resonator.h"
#include "Models.h"
#include "Partial.h"
#include "SimdResonator.h"
#include "RipplerEngine.h"

int main()
{
    constexpr double kSampleRate = 48000.0;
    constexpr int kNumSamples = 2048;
    Partial::initA1LUT(kSampleRate);

    Models models;
    const int partialCounts[] = { 1, 2, 4, 16, 32, 64 };
    double worstErr = 0.0;

    for (int m = 0; m < 12; ++m) {
        for (int npartials : partialCounts) {
            Resonator ref;
            SimdResonator dut;

            ref.setParams(kSampleRate, true, m, npartials, 1.5, -0.2, 0.15, 0.26, 0.5, 0.01, 0.0, 0.5, 0.1, 0.1, 0.1, 0.1, 0.1);
            dut.setParams(kSampleRate, true, m, npartials, 1.5, -0.2, 0.15, 0.26, 0.5, 0.01, 0.0, 0.5, 0.1, 0.1, 0.1, 0.1, 0.1);

            auto modelArr = models.aModels[static_cast<size_t>(m)];
            auto gainArr = models.getGains(static_cast<ModalModels>(m));

            ref.activate();
            dut.activate();
            ref.update(261.625565, 0.8, false, 1.0, modelArr, gainArr);
            dut.update(261.625565, 0.8, false, 1.0, modelArr, gainArr);

            double maxErr = 0.0;
            double energy = 0.0;
            for (int n = 0; n < kNumSamples; ++n) {
                if (n == 512) {
                    ref.applyPitchBend(1.059463);
                    dut.applyPitchBend(1.059463);
                }
                double in = (n == 0) ? 1.0 : (n < 16 ? 0.1 * std::sin(n * 0.5) : 0.0);
                double yRef = ref.process(in);
                double yDut = dut.process(in);
                double err = std::fabs(yRef - yDut);
                if (err > maxErr) maxErr = err;
                energy += yDut * yDut;
            }
            if (maxErr > worstErr) worstErr = maxErr;
            if (maxErr > 1e-10 || energy <= 0.0 || !std::isfinite(energy)) {
                std::fprintf(stderr, "FAIL model=%d partials=%d maxErr=%e energy=%e\n", m, npartials, maxErr, energy);
                return 1;
            }
        }
    }

    std::printf("PASS Resonator equivalence across 12 models x 6 partial counts (worst maxErr = %.3e)\n", worstErr);

    // Full RipplerEngine smoke test (impulse + sample mallet + sustain + pitch bend)
    RipplerEngine engine;
    engine.init(kSampleRate);
    engine.queueNoteOn(60, 100, 0);
    engine.queueNoteOn(64, 90, 16);
    engine.queuePitchBend(10000, 64);

    std::vector<float> outL(128), outR(128);
    float peak = 0.0f;
    for (int block = 0; block < 32; ++block) {
        float rms = engine.processBlock(outL.data(), outR.data(), 128);
        if (!std::isfinite(rms)) {
            std::fprintf(stderr, "FAIL non-finite RMS at block %d\n", block);
            return 1;
        }
        for (int i = 0; i < 128; ++i) {
            if (!std::isfinite(outL[i]) || !std::isfinite(outR[i])) {
                std::fprintf(stderr, "FAIL non-finite sample\n");
                return 1;
            }
            peak = std::fmax(peak, std::fabs(outL[i]));
        }
    }
    if (peak < 1e-4f) {
        std::fprintf(stderr, "FAIL RipplerEngine silent output (peak=%e)\n", peak);
        return 1;
    }

    // Test built-in sample mallet (kSample1 = 12)
    engine.setParam(P_MALLET_TYPE, 12.0f);
    engine.queueNoteOn(67, 110, 0);
    float samplePeak = 0.0f;
    for (int block = 0; block < 16; ++block) {
        engine.processBlock(outL.data(), outR.data(), 128);
        for (float v : outL) samplePeak = std::fmax(samplePeak, std::fabs(v));
    }
    if (samplePeak < 1e-4f) {
        std::fprintf(stderr, "FAIL sample mallet silent output (peak=%e)\n", samplePeak);
        return 1;
    }

    std::printf("PASS RipplerEngine smoke test (impulse peak=%.4f, sample mallet peak=%.4f)\n", peak, samplePeak);
    return 0;
}
