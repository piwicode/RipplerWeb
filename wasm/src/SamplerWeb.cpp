#include "Sampler.h"
#include "EmbeddedSamples.h"
#include <algorithm>
#include <cmath>

void Sampler::setPitch(double semis)
{
    pitchfactor = std::pow(2.0, semis / 12.0);
}

void Sampler::loadEncoded(juce::String)
{
    // Not used in web build; user samples are loaded directly from Float32 PCM
}

void Sampler::loadSample(juce::String)
{
    loadInternalSample(MalletType::kSample1);
}

void Sampler::loadInternalSample(MalletType type)
{
    for (const auto& sample : embedded_samples::kSamples) {
        if (sample.type == type) {
            wavesrate = sample.sampleRate;
            waveform.resize(sample.length);
            constexpr double invScale = 1.0 / 32767.0;
            for (size_t i = 0; i < sample.length; ++i) {
                waveform[i] = static_cast<double>(sample.data[i]) * invScale;
            }
            isUserFile = false;
            return;
        }
    }

    if (type != MalletType::kSample1) {
        loadInternalSample(MalletType::kSample1);
    }
}

void Sampler::loadSampleFromBinary(std::unique_ptr<juce::InputStream>)
{
    loadInternalSample(MalletType::kSample1);
}

double Sampler::waveLerp(double pos)
{
    if (waveform.empty()) return 0.0;
    size_t i = static_cast<size_t>(pos);
    if (i >= waveform.size()) return 0.0;
    double frac = pos - static_cast<double>(i);
    size_t j = (i + 1 < waveform.size()) ? (i + 1) : 0;
    return (1.0 - frac) * waveform[i] + frac * waveform[j];
}

double Sampler::waveCubic(double pos)
{
    int N = static_cast<int>(waveform.size());
    if (N <= 0) return 0.0;
    int i1 = static_cast<int>(pos);
    if (i1 < 0 || i1 >= N) return 0.0;
    double x = pos - static_cast<double>(i1);

    int i0 = (i1 - 1 + N) % N;
    int i2 = (i1 + 1) % N;
    int i3 = (i1 + 2) % N;

    double y0 = waveform[i0];
    double y1 = waveform[i1];
    double y2 = waveform[i2];
    double y3 = waveform[i3];

    double a = -0.5 * y0 + 1.5 * y1 - 1.5 * y2 + 0.5 * y3;
    double b = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
    double c = -0.5 * y0 + 0.5 * y2;
    double d = y1;

    return ((a * x + b) * x + c) * x + d;
}

// Web helper to load decoded mono Float32 PCM directly into Sampler
void samplerLoadUserPCM(Sampler& sampler, const float* samples, int length, double sampleRate)
{
    if (!samples || length <= 0 || sampleRate <= 0.0) return;
    sampler.wavesrate = sampleRate;
    int maxSamples = std::min(static_cast<int>(3.0 * sampleRate), length);
    sampler.waveform.resize(static_cast<size_t>(maxSamples));
    double maxVal = 0.0;
    for (int i = 0; i < maxSamples; ++i) {
        double v = static_cast<double>(samples[i]);
        sampler.waveform[static_cast<size_t>(i)] = v;
        maxVal = std::max(maxVal, std::fabs(v));
    }
    if (maxVal > 0.0) {
        double inv = 1.0 / maxVal;
        for (double& x : sampler.waveform) {
            x *= inv;
        }
    }
    sampler.isUserFile = true;
}
