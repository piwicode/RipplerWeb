#include "SimdVoice.h"
#include <cmath>

double SimdVoice::note2freq(int _note) const
{
    return 440.0 * std::pow(2.0, (_note - 69) / 12.0);
}

void SimdVoice::trigger(uint64_t timestamp, double _srate, int _note, double _vel, MalletType _malletType,
    double _malletFreq, double _mallet_ktrack, bool skip_fadeout)
{
    srate = _srate;
    malletType = _malletType;
    malletFreq = _malletFreq;

    newVel = _vel;
    newNote = _note;
    newFreq = note2freq(newNote);
    malletKtrack = _mallet_ktrack;

    isRelease = false;
    isPressed = true;
    pressed_ts = timestamp;

    if (skip_fadeout) {
        triggerStart(false);
    } else if ((resA.on && resA.active) || (resB.on && resB.active)) {
        isFading = true;
        fadeTotalSamples = static_cast<int>(globals::REPEAT_NOTE_FADE_MS * 0.001 * srate);
        if (fadeTotalSamples < 1) fadeTotalSamples = 1;
        fadeSamples = fadeTotalSamples;
        updateResonators();
    } else {
        triggerStart(true);
    }
}

double SimdVoice::fadeOut()
{
    fadeSamples--;
    if (fadeSamples <= 0) {
        isFading = false;
        triggerStart(true);
    }
    return isFading ? static_cast<double>(fadeSamples) / static_cast<double>(fadeTotalSamples) : 1.0;
}

void SimdVoice::triggerStart(bool reset)
{
    if (reset) {
        resA.clear();
        resB.clear();
    }
    note = newNote;
    vel = newVel;
    freq = newFreq;

    mallet.trigger(malletType, srate, malletFreq, note, malletKtrack);
    noise.attack(vel);
    if (resA.on) resA.activate();
    if (resB.on) resB.activate();
    updateResonators();
}

void SimdVoice::release(uint64_t timestamp)
{
    isRelease = true;
    isPressed = false;
    release_ts = timestamp;
    noise.release();
    updateResonators();
}

void SimdVoice::clear()
{
    mallet.clear();
    noise.clear();
    resA.clear();
    resB.clear();
    cc11Filter.clear(0.0);
    cc11LastCutoff = -1.0;
}

void SimdVoice::setCoupling(bool _couple, double _split)
{
    couple = _couple;
    split = _split;
}

void SimdVoice::setPitch(double a_coarse, double b_coarse, double a_fine, double b_fine, double _pitch_bend)
{
    aPitchFactor = std::pow(2.0, (a_coarse + a_fine / 100.0) / 12.0);
    bPitchFactor = std::pow(2.0, (b_coarse + b_fine / 100.0) / 12.0);
    pitchBend = _pitch_bend;
}

void SimdVoice::setRatio(double _a_ratio, double _b_ratio)
{
    a_ratio = _a_ratio;
    b_ratio = _b_ratio;
}

void SimdVoice::applyPitch(std::array<double, 64>& model, double factor)
{
    for (double& ratio : model) {
        ratio *= factor;
    }
}

void SimdVoice::applyPitchBend(double bend)
{
    if (bend != pitchBend) {
        pitchBend = bend;
        if (resA.on) resA.applyPitchBend(bend);
        if (resB.on) resB.applyPitchBend(bend);
    }
}

double SimdVoice::processOscillators(bool isA)
{
    auto& res = isA ? resA : resB;
    auto& phases = isA ? aPhases : bPhases;

    double finalVal = 0.0;
    if (!res.on) return finalVal;

    const bool isTube = (res.nmodel == OpenTube || res.nmodel == ClosedTube);
    const double invSrate = 1.0 / srate;

    if (isTube) {
        phases[0] += res.waveguide.f_k * invSrate;
        if (phases[0] > 1.0) phases[0] -= 1.0;
        finalVal += (res.nmodel == OpenTube)
            ? (phases[0] * -2.0 + 1.0)
            : (phases[0] < 0.5 ? -1.0 : 1.0);
    } else {
        for (int i = 0; i < res.npartials; ++i) {
            if (!res.out_of_range[i]) {
                double ph = phases[static_cast<size_t>(i)] + res.f_k[i] * invSrate;
                if (ph > 1.0) ph -= 1.0;
                phases[static_cast<size_t>(i)] = ph;
                finalVal += Partial::sinLUT(ph);
            }
        }
    }

    finalVal *= isTube ? 0.125 : 0.004;
    return finalVal;
}

double SimdVoice::freqShift(double fa, double fb) const
{
    const double avg = (fa + fb) * 0.5;
    const double k = split + std::cos(avg) * 0.2;
    const double diff = (fa - fb) * 0.5;
    const double ks = k * 0.4;
    const double w = avg + std::sqrt(diff * diff + ks * ks);
    return std::fabs(std::fmax(fa, fb) - w);
}

std::tuple<std::array<double, 64>, std::array<double, 64>> SimdVoice::calcFrequencyShifts(
    const std::array<double, 64>& aModel,
    const std::array<double, 64>& bModel) const
{
    std::array<double, 64> aShifts = aModel;
    std::array<double, 64> bShifts = bModel;

    if (freq <= 0.0) return { aShifts, bShifts };
    const double invFreq = 1.0 / freq;

    for (int i = 0; i < 64; ++i) {
        const double fa = aModel[static_cast<size_t>(i)];
        for (int j = 0; j < 64; ++j) {
            const double fb = bModel[static_cast<size_t>(j)];
            if (std::fabs(fa - fb) <= 4.0) {
                const double shift = freqShift(fa * freq, fb * freq) * invFreq;
                aShifts[static_cast<size_t>(i)] += (fa > fb) ? shift : -shift;
                bShifts[static_cast<size_t>(j)] += (fa > fb) ? -shift : shift;
            }
        }
    }

    return { aShifts, bShifts };
}

void SimdVoice::updateResonators()
{
    std::array<double, 64> aModel = models.aModels[static_cast<size_t>(resA.nmodel)];
    std::array<double, 64> bModel = models.bModels[static_cast<size_t>(resB.nmodel)];
    std::array<double, 64> aGain = models.getGains(static_cast<ModalModels>(resA.nmodel));
    std::array<double, 64> bGain = models.getGains(static_cast<ModalModels>(resB.nmodel));

    if (resA.nmodel == ModalModels::Djembe) {
        aModel = models.calcDjembe(freq, a_ratio);
    }
    if (resB.nmodel == ModalModels::Djembe) {
        bModel = models.calcDjembe(freq, b_ratio);
    }

    if (aPitchFactor != 1.0) applyPitch(aModel, aPitchFactor);
    if (bPitchFactor != 1.0) applyPitch(bModel, bPitchFactor);

    if (couple && resA.on && resB.on) {
        auto [aShifts, bShifts] = calcFrequencyShifts(aModel, bModel);
        aModel = aShifts;
        bModel = bShifts;
    }

    if (resA.on) resA.update(freq, vel, isRelease, pitchBend, aModel, aGain);
    if (resB.on) resB.update(freq, vel, isRelease, pitchBend, bModel, bGain);
}

double SimdVoice::processCC11Exciter(double expr, double noiseOsc, bool filterSweep)
{
    // Fast xorshift32 bipolar white noise (-1..1)
    uint32_t x = rngState;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    rngState = x;
    const double white = (static_cast<double>(x) * (2.0 / 4294967295.0)) - 1.0;

    double osc = 0.0;
    if (noiseOsc > 0.0) {
        osc = processOscillators(true) + processOscillators(false);
    }

    double sig = white * (1.0 - noiseOsc) + osc * noiseOsc;

    // Smooth LP filter: fixed warm bow/blow cutoff (6 kHz) or expressive sweep (220 Hz .. 14 kHz)
    const double targetCutoff = filterSweep
        ? (220.0 * std::pow(14000.0 / 220.0, expr))
        : 6000.0;
    if (std::fabs(targetCutoff - cc11LastCutoff) > 4.0) {
        cc11Filter.lp(srate, targetCutoff, 0.707);
        cc11LastCutoff = targetCutoff;
    }
    sig = cc11Filter.df1(sig);

    // Musical quadratic drive curve so soft expression stays delicate and full expression sings
    return sig * (expr * expr * 0.35);
}
