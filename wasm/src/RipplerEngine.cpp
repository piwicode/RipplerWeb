#include "RipplerEngine.h"
#include <algorithm>
#include <cmath>

// Declared in SamplerWeb.cpp
void samplerLoadUserPCM(Sampler& sampler, const float* samples, int length, double sampleRate);

static inline float skewTo01(float val, float skew) {
    float c = std::fmax(0.0f, std::fmin(1.0f, val));
    return std::pow(c, skew);
}

static inline float skewFrom01(float norm, float skew) {
    float c = std::fmax(0.0f, std::fmin(1.0f, norm));
    return std::pow(c, 1.0f / skew);
}

static inline int choiceToPartials(int choice) {
    switch (choice) {
        case 0: return 4;
        case 1: return 8;
        case 2: return 16;
        case 3: return 32;
        case 4: return 64;
        case 5: return 1;
        case 6: return 2;
        default: return 32;
    }
}

RipplerEngine::RipplerEngine()
{
    models = std::make_unique<Models>();
    malletSampler = std::make_unique<Sampler>();
    voices.reserve(globals::MAX_POLYPHONY);
    for (int i = 0; i < globals::MAX_POLYPHONY; ++i) {
        voices.push_back(std::make_unique<SimdVoice>(*models, *malletSampler));
    }
    midiQueue.reserve(128);
    sustainPedalNotes.reserve(64);
    params[P_CC11_MODE] = 0.0f;
    params[P_CC11_DEPTH] = 0.75f;
    resetDefaults();
}

void RipplerEngine::resetDefaults()
{
    params[P_MALLET_TYPE] = 0.0f;
    params[P_MALLET_PITCH] = 0.0f;
    params[P_MALLET_FILTER] = 0.0f;
    params[P_MALLET_MIX] = 0.0f;
    params[P_MALLET_RES] = 0.8f;
    params[P_MALLET_STIFF] = 600.0f;
    params[P_MALLET_KTRACK] = 0.0f;

    params[P_A_ON] = 1.0f;
    params[P_A_MODEL] = 0.0f;
    params[P_A_PARTIALS] = 3.0f; // 32 partials
    params[P_A_DECAY] = 1.0f;
    params[P_A_DAMP] = 0.0f;
    params[P_A_TONE] = 0.0f;
    params[P_A_HIT] = 0.26f;
    params[P_A_REL] = 1.0f;
    params[P_A_INHARM] = 0.0001f;
    params[P_A_RATIO] = 1.0f;
    params[P_A_CUT] = 0.0f;
    params[P_A_RADIUS] = 0.5f;
    params[P_A_COARSE] = 0.0f;
    params[P_A_FINE] = 0.0f;

    params[P_B_ON] = 0.0f;
    params[P_B_MODEL] = 0.0f;
    params[P_B_PARTIALS] = 3.0f;
    params[P_B_DECAY] = 1.0f;
    params[P_B_DAMP] = 0.0f;
    params[P_B_TONE] = 0.0f;
    params[P_B_HIT] = 0.26f;
    params[P_B_REL] = 1.0f;
    params[P_B_INHARM] = 0.0001f;
    params[P_B_RATIO] = 1.0f;
    params[P_B_CUT] = 0.0f;
    params[P_B_RADIUS] = 0.5f;
    params[P_B_COARSE] = 0.0f;
    params[P_B_FINE] = 0.0f;

    params[P_NOISE_OSC] = 0.0f;
    params[P_NOISE_MIX] = 0.0f;
    params[P_NOISE_RES] = 0.0f;
    params[P_NOISE_FILTER_MODE] = 2.0f; // HP
    params[P_NOISE_FILTER_FREQ] = 20.0f;
    params[P_NOISE_FILTER_Q] = 0.707f;
    params[P_NOISE_ATT] = 1.0f;
    params[P_NOISE_DEC] = 500.0f;
    params[P_NOISE_SUS] = 0.0f;
    params[P_NOISE_REL] = 500.0f;
    params[P_NOISE_ATT_TEN] = 0.4f;
    params[P_NOISE_DEC_TEN] = 0.4f;
    params[P_NOISE_REL_TEN] = 0.4f;

    for (int i = P_VEL_MALLET_MIX; i <= P_VEL_B_TONE; ++i) {
        params[i] = 0.0f;
    }

    params[P_COUPLE] = 0.0f;
    params[P_AB_MIX] = 0.5f;
    params[P_AB_SPLIT] = 0.01f;
    params[P_GAIN] = 0.0f;
    params[P_BEND_RANGE] = 2.0f;
    params[P_STEREOIZER] = 1.0f;
    params[P_REUSE_VOICES] = 0.0f;
    params[P_FADEOUT_REPEATS] = 0.0f;

    paramChanged = true;
}

void RipplerEngine::init(double sampleRate)
{
    srate = (sampleRate > 0.0) ? sampleRate : 44100.0;
    totalSamplesBend = std::max(1, static_cast<int>(globals::BEND_GLIDE_MS * 0.001 * srate));
    cc11SmoothCoef = 1.0 - std::exp(-1.0 / (0.012 * srate));
    Partial::initA1LUT(srate);
    comb.init(srate);
    limiter.init(srate);
    resetLastModels();
    clearVoices();
    onSlider();
    paramChanged = false;
}

void RipplerEngine::setParam(int paramId, float value)
{
    if (paramId < 0 || paramId >= P_COUNT) return;
    if (params[paramId] != value) {
        params[paramId] = value;
        paramChanged = true;
    }
}

float RipplerEngine::getParam(int paramId) const
{
    if (paramId < 0 || paramId >= P_COUNT) return 0.0f;
    return params[paramId];
}

void RipplerEngine::resetLastModels()
{
    last_a_model = static_cast<int>(params[P_A_MODEL]);
    last_b_model = static_cast<int>(params[P_B_MODEL]);
    last_a_partials = static_cast<int>(params[P_A_PARTIALS]);
    last_b_partials = static_cast<int>(params[P_B_PARTIALS]);
    paramChanged = true;
}

void RipplerEngine::setPolyphony(int voicesCount)
{
    polyphony = std::max(1, std::min(globals::MAX_POLYPHONY, voicesCount));
    clearVoices();
    onSlider();
}

void RipplerEngine::queueNoteOn(int note, int vel, int sampleOffset)
{
    if (vel <= 0) {
        queueNoteOff(note, sampleOffset);
        return;
    }
    midiQueue.push_back({ std::max(0, sampleOffset), MidiMsgType::NoteOn, note, vel });
}

void RipplerEngine::queueNoteOff(int note, int sampleOffset)
{
    midiQueue.push_back({ std::max(0, sampleOffset), MidiMsgType::NoteOff, note, 0 });
}

void RipplerEngine::queueSustain(bool on, int sampleOffset)
{
    midiQueue.push_back({ std::max(0, sampleOffset), on ? MidiMsgType::SustainPedalOn : MidiMsgType::SustainPedalOff, 0, 0 });
}

void RipplerEngine::queuePitchBend(int value14Bit, int sampleOffset)
{
    midiQueue.push_back({ std::max(0, sampleOffset), MidiMsgType::PitchWheel, 0, value14Bit });
}

void RipplerEngine::queueCC11(int value7Bit, int sampleOffset)
{
    int clamped = std::max(0, std::min(127, value7Bit));
    midiQueue.push_back({ std::max(0, sampleOffset), MidiMsgType::Expression, 0, clamped });
}

void RipplerEngine::allNotesOff()
{
    sustainPedal = false;
    sustainPedalNotes.clear();
    midiQueue.clear();
    clearVoices();
}

void RipplerEngine::clearVoices()
{
    for (int i = 0; i < globals::MAX_POLYPHONY; ++i) {
        voices[i]->clear();
        voices[i]->resA.active = false;
        voices[i]->resB.active = false;
        voices[i]->isPressed = false;
        voices[i]->isRelease = true;
    }
}

void RipplerEngine::loadUserSample(const float* samples, int length, double sampleRate)
{
    samplerLoadUserPCM(*malletSampler, samples, length, sampleRate);
}

int RipplerEngine::pickVoice(int note) const
{
    const bool reuseVoices = params[P_REUSE_VOICES] >= 0.5f;
    if (reuseVoices) {
        for (int i = 0; i < polyphony; ++i) {
            if (voices[i]->note == note) return i;
        }
    }

    int pick = 0;
    for (int i = 1; i < polyphony; ++i) {
        const auto& v1 = voices[i];
        const auto& v2 = voices[pick];

        if (!v1->isPressed && v2->isPressed) {
            pick = i;
        } else if (v1->isPressed && !v2->isPressed) {
            // keep pick
        } else if (!v1->isPressed && !v2->isPressed) {
            if (v1->release_ts < v2->release_ts) pick = i;
        } else {
            if (v1->pressed_ts < v2->pressed_ts) pick = i;
        }
    }
    return pick;
}

void RipplerEngine::onNote(const MidiEvent& msg)
{
    int nvoice = pickVoice(msg.note);
    SimdVoice& voice = *voices[nvoice];

    const bool reuse_voices = params[P_REUSE_VOICES] >= 0.5f;
    const bool fadeout_repeats = params[P_FADEOUT_REPEATS] >= 0.5f;
    const bool skip_fadeout = reuse_voices && !fadeout_repeats && voice.note == msg.note;

    const auto mallet_type = static_cast<MalletType>(static_cast<int>(params[P_MALLET_TYPE]));
    const double mallet_stiff = static_cast<double>(params[P_MALLET_STIFF]);
    const double mallet_ktrack = static_cast<double>(params[P_MALLET_KTRACK]);
    const double vel_mallet_stiff = static_cast<double>(params[P_VEL_MALLET_STIFF]);
    const double velNorm = static_cast<double>(msg.vel) / 127.0;
    const double malletFreq = std::fmax(100.0, std::fmin(5000.0,
        std::exp(std::log(mallet_stiff) + velNorm * vel_mallet_stiff * 2.0 * (std::log(5000.0) - std::log(100.0)))));

    voice.trigger(++note_press_count, srate, msg.note, velNorm, mallet_type, malletFreq, mallet_ktrack, skip_fadeout);
}

void RipplerEngine::offNote(const MidiEvent& msg)
{
    for (int i = 0; i < polyphony; ++i) {
        SimdVoice& voice = *voices[i];
        if (voice.note == msg.note && !voice.isRelease) {
            voice.release(++note_release_count);
        }
    }
}

void RipplerEngine::onSlider()
{
    const auto mallet_type = static_cast<MalletType>(static_cast<int>(params[P_MALLET_TYPE]));
    const double mallet_pitch = params[P_MALLET_PITCH];
    const double mallet_filter = params[P_MALLET_FILTER];

    const double noise_filter_freq = params[P_NOISE_FILTER_FREQ];
    const int noise_filter_mode = static_cast<int>(params[P_NOISE_FILTER_MODE]);
    const double noise_filter_q = params[P_NOISE_FILTER_Q];
    const double noise_att = params[P_NOISE_ATT];
    const double noise_dec = params[P_NOISE_DEC];
    const double noise_sus = params[P_NOISE_SUS];
    const double noise_rel = params[P_NOISE_REL];
    const double noise_att_ten = params[P_NOISE_ATT_TEN];
    const double noise_dec_ten = params[P_NOISE_DEC_TEN];
    const double noise_rel_ten = params[P_NOISE_REL_TEN];
    const double vel_noise_freq = params[P_VEL_NOISE_FREQ];
    const double vel_noise_q = params[P_VEL_NOISE_Q];
    const double vel_noise_att = params[P_VEL_NOISE_ATT];
    const double vel_noise_dec = params[P_VEL_NOISE_DEC];
    const double vel_noise_sus = params[P_VEL_NOISE_SUS];
    const double vel_noise_rel = params[P_VEL_NOISE_REL];

    const bool a_on = params[P_A_ON] >= 0.5f;
    const int a_model = static_cast<int>(params[P_A_MODEL]);
    const int a_partials_choice = static_cast<int>(params[P_A_PARTIALS]);
    const double a_decay = params[P_A_DECAY];
    const double a_damp = params[P_A_DAMP];
    const double a_tone = params[P_A_TONE];
    const double a_hit = params[P_A_HIT];
    const double a_rel = params[P_A_REL];
    const double a_inharm = params[P_A_INHARM];
    double a_ratio = params[P_A_RATIO];
    const double a_cut = params[P_A_CUT];
    const double a_radius = params[P_A_RADIUS];

    const bool b_on = params[P_B_ON] >= 0.5f;
    const int b_model = static_cast<int>(params[P_B_MODEL]);
    const int b_partials_choice = static_cast<int>(params[P_B_PARTIALS]);
    const double b_decay = params[P_B_DECAY];
    const double b_damp = params[P_B_DAMP];
    const double b_tone = params[P_B_TONE];
    const double b_hit = params[P_B_HIT];
    const double b_rel = params[P_B_REL];
    const double b_inharm = params[P_B_INHARM];
    double b_ratio = params[P_B_RATIO];
    const double b_cut = params[P_B_CUT];
    const double b_radius = params[P_B_RADIUS];

    const double vel_a_decay = params[P_VEL_A_DECAY];
    const double vel_a_hit = params[P_VEL_A_HIT];
    const double vel_a_inharm = params[P_VEL_A_INHARM];
    const double vel_a_damp = params[P_VEL_A_DAMP];
    const double vel_a_tone = params[P_VEL_A_TONE];
    const double vel_b_decay = params[P_VEL_B_DECAY];
    const double vel_b_hit = params[P_VEL_B_HIT];
    const double vel_b_inharm = params[P_VEL_B_INHARM];
    const double vel_b_damp = params[P_VEL_B_DAMP];
    const double vel_b_tone = params[P_VEL_B_TONE];

    const double a_coarse = params[P_A_COARSE];
    const double a_fine = params[P_A_FINE];
    const double b_coarse = params[P_B_COARSE];
    const double b_fine = params[P_B_FINE];

    const bool couple = params[P_COUPLE] >= 0.5f;
    const double split = static_cast<double>(params[P_AB_SPLIT]) * 100.0;

    if (a_model != last_a_model) {
        a_ratio = (a_model == Beam) ? 2.0 : (a_model == Djembe) ? 1.0 : 0.78;
        params[P_A_RATIO] = static_cast<float>(a_ratio);
        clearVoices();
        last_a_model = a_model;
    }
    if (b_model != last_b_model) {
        b_ratio = (b_model == Beam) ? 2.0 : (b_model == Djembe) ? 1.0 : 0.78;
        params[P_B_RATIO] = static_cast<float>(b_ratio);
        clearVoices();
        last_b_model = b_model;
    }
    if (last_a_partials != a_partials_choice) {
        clearVoices();
        last_a_partials = a_partials_choice;
    }
    if (last_b_partials != b_partials_choice) {
        clearVoices();
        last_b_partials = b_partials_choice;
    }

    const int a_partials = choiceToPartials(a_partials_choice);
    const int b_partials = choiceToPartials(b_partials_choice);

    if (a_model == ModalModels::Beam) models->recalcBeam(true, a_ratio);
    else if (a_model == ModalModels::Membrane) models->recalcMembrane(true, a_ratio);
    else if (a_model == ModalModels::Plate) models->recalcPlate(true, a_ratio);

    if (b_model == ModalModels::Beam) models->recalcBeam(false, b_ratio);
    else if (b_model == ModalModels::Membrane) models->recalcMembrane(false, b_ratio);
    else if (b_model == ModalModels::Plate) models->recalcPlate(false, b_ratio);

    if (mallet_type != l_mallet_type) {
        l_mallet_type = mallet_type;
        if (mallet_type > MalletType::kUserFile) {
            malletSampler->loadInternalSample(mallet_type);
        }
        clearVoices();
    }

    malletSampler->setPitch(mallet_pitch);

    for (int i = 0; i < polyphony; ++i) {
        SimdVoice& voice = *voices[i];
        voice.noise.init(srate, noise_filter_mode, noise_filter_freq, noise_filter_q, noise_att,
            noise_dec, noise_sus, noise_rel, vel_noise_freq, vel_noise_q, noise_att_ten, noise_dec_ten, noise_rel_ten,
            vel_noise_att, vel_noise_dec, vel_noise_sus, vel_noise_rel);
        voice.setPitch(a_coarse, b_coarse, a_fine, b_fine, curBend);
        voice.setRatio(a_ratio, b_ratio);
        voice.resA.setParams(srate, a_on, a_model, a_partials, a_decay, a_damp, a_tone, a_hit, a_rel,
            a_inharm, a_cut, a_radius, vel_a_decay, vel_a_hit, vel_a_inharm, vel_a_damp, vel_a_tone);
        voice.resB.setParams(srate, b_on, b_model, b_partials, b_decay, b_damp, b_tone, b_hit, b_rel,
            b_inharm, b_cut, b_radius, vel_b_decay, vel_b_hit, vel_b_inharm, vel_b_damp, vel_b_tone);
        voice.setCoupling(couple, split);
        voice.updateResonators();
        if (mallet_type >= MalletType::kUserFile) {
            voice.mallet.setFilter(mallet_filter);
        }
    }
}

int RipplerEngine::getActiveVoiceCount() const
{
    int count = 0;
    for (int i = 0; i < polyphony; ++i) {
        if (voices[i]->resA.active || voices[i]->resB.active || voices[i]->isPressed) {
            ++count;
        }
    }
    return count;
}

float RipplerEngine::processBlock(float* outL, float* outR, int numSamples)
{
    if (paramChanged) {
        onSlider();
        paramChanged = false;
    }

    const bool a_on = params[P_A_ON] >= 0.5f;
    const bool b_on = params[P_B_ON] >= 0.5f;
    const double mallet_mix = params[P_MALLET_MIX];
    const double mallet_res = params[P_MALLET_RES];
    const double vel_mallet_mix = params[P_VEL_MALLET_MIX];
    const double vel_mallet_res = params[P_VEL_MALLET_RES];
    const double noise_osc = params[P_NOISE_OSC];
    constexpr float kNoiseSkew = 0.3f;
    const float noise_mix_norm = skewTo01(params[P_NOISE_MIX], kNoiseSkew);
    const float noise_res_norm = skewTo01(params[P_NOISE_RES], kNoiseSkew);
    const float vel_noise_mix = params[P_VEL_NOISE_MIX];
    const float vel_noise_res = params[P_VEL_NOISE_RES];
    const bool couple = params[P_COUPLE] >= 0.5f;
    const double ab_mix = params[P_AB_MIX];
    const double gain = std::pow(10.0, static_cast<double>(params[P_GAIN]) / 20.0);
    const double bend_range = params[P_BEND_RANGE];
    const bool stereoizer = params[P_STEREOIZER] >= 0.5f;
    const int cc11_mode = static_cast<int>(std::round(params[P_CC11_MODE]));
    const double cc11_depth = std::fmax(0.0, std::fmin(1.0, static_cast<double>(params[P_CC11_DEPTH])));

    auto setBendTarget = [this, bend_range](double pitchWheel) {
        double normalized = (pitchWheel - 8192.0) / 8191.0;
        startBend = curBend;
        targetBend = std::pow(2.0, normalized * bend_range / 12.0);
        remainingSamplesBend = totalSamplesBend;
        bendStep = (targetBend - startBend) / static_cast<double>(totalSamplesBend);
    };

    auto interpolatePitchBend = [this]() {
        if (remainingSamplesBend > 0) {
            curBend += bendStep;
            --remainingSamplesBend;
            if (remainingSamplesBend == 0) {
                curBend = targetBend;
            }
        }
    };

    midiQueue.erase(
        std::remove_if(midiQueue.begin(), midiQueue.end(), [](const MidiEvent& m) { return m.offset < 0; }),
        midiQueue.end()
    );

    double sumSqL = 0.0;

    for (int sample = 0; sample < numSamples; ++sample) {
        interpolatePitchBend();
        cc11Cur += (cc11Target - cc11Cur) * cc11SmoothCoef;

        for (auto& msg : midiQueue) {
            if (msg.offset == 0) {
                if (msg.type == MidiMsgType::NoteOn) {
                    onNote(msg);
                    sustainPedalNotes.erase(
                        std::remove_if(sustainPedalNotes.begin(), sustainPedalNotes.end(),
                            [&msg](const MidiEvent& m) { return m.note == msg.note; }),
                        sustainPedalNotes.end()
                    );
                } else if (msg.type == MidiMsgType::NoteOff) {
                    if (!sustainPedal) {
                        offNote(msg);
                    } else {
                        sustainPedalNotes.push_back(msg);
                    }
                } else if (msg.type == MidiMsgType::SustainPedalOn) {
                    sustainPedal = true;
                } else if (msg.type == MidiMsgType::SustainPedalOff) {
                    sustainPedal = false;
                    for (auto& n : sustainPedalNotes) {
                        offNote(n);
                    }
                    sustainPedalNotes.clear();
                } else if (msg.type == MidiMsgType::PitchWheel) {
                    setBendTarget(static_cast<double>(msg.vel));
                } else if (msg.type == MidiMsgType::Expression) {
                    cc11Received = true;
                    cc11Target = static_cast<double>(msg.vel) / 127.0;
                }
            }
            msg.offset -= 1;
        }

        double dirOut = 0.0;
        double aOut = 0.0;
        double bOut = 0.0;

        const double cc11Expr = (cc11_mode == 1 || cc11_mode == 2) ? (cc11Cur * cc11_depth) : 0.0;
        const bool cc11FilterSweep = (cc11_mode == 2);

        for (int i = 0; i < polyphony; ++i) {
            SimdVoice& voice = *voices[i];
            double resOut = 0.0;

            if (remainingSamplesBend >= 0) {
                voice.applyPitchBend(curBend);
                if (remainingSamplesBend == 0 && i == polyphony - 1) {
                    remainingSamplesBend = -1;
                }
            }

            const double voiceFadeOutEnv = voice.isFading ? voice.fadeOut() : 1.0;

            const double msample = voice.mallet.process();
            if (msample != 0.0) {
                dirOut += msample * std::fmax(0.0, std::fmin(1.0, mallet_mix + vel_mallet_mix * voice.vel)) * voiceFadeOutEnv;
                resOut += msample * std::fmax(0.0, std::fmin(1.0, mallet_res + vel_mallet_res * voice.vel));
            }

            const double noiseSample = voice.noise.process();
            if (voice.noise.env.state != 0) {
                const double osc = (noise_osc > 0.0 && (noise_res_norm > 0.0f || vel_noise_res > 0.0f))
                    ? voice.noise.processOSC(voice.processOscillators(false) + voice.processOscillators(true)) * noise_osc
                    : 0.0;
                dirOut += noiseSample * static_cast<double>(skewFrom01(noise_mix_norm + vel_noise_mix * static_cast<float>(voice.vel), kNoiseSkew)) * voiceFadeOutEnv;
                resOut += (noiseSample * (1.0 - noise_osc) + osc) * static_cast<double>(skewFrom01(noise_res_norm + vel_noise_res * static_cast<float>(voice.vel), kNoiseSkew));
            }

            // CC11 continuous exciter (bow/blow) on held voices
            if (cc11Expr > 1e-4 && voice.isPressed) {
                if (a_on && !voice.resA.active) voice.resA.activate();
                if (b_on && !voice.resB.active) voice.resB.activate();
                resOut += voice.processCC11Exciter(cc11Expr, noise_osc, cc11FilterSweep);
            }

            double out_from_a = 0.0;
            if (a_on) {
                double out = voice.resA.process(resOut);
                if (voice.resA.cut != 0.0) {
                    out = voice.resA.filter.df1(out);
                }
                aOut += out * voiceFadeOutEnv;
                out_from_a = out;
            }

            if (b_on) {
                double out = voice.resB.process((a_on && couple) ? out_from_a : resOut);
                if (voice.resB.cut != 0.0) {
                    out = voice.resB.filter.df1(out);
                }
                bOut += out * voiceFadeOutEnv;
            }
        }

        double resOut = 0.0;
        if (a_on && b_on) {
            resOut = couple ? bOut : (aOut * (1.0 - ab_mix) + bOut * ab_mix);
        } else {
            resOut = aOut + bOut;
        }

        double totalOut = dirOut + resOut * gain;
        if (cc11_mode == 3) {
            const double eff = cc11Received ? cc11Cur : 1.0;
            totalOut *= (1.0 - cc11_depth) + cc11_depth * eff;
        }

        double spl0, spl1;
        if (stereoizer) {
            std::tie(spl0, spl1) = comb.process(totalOut);
        } else {
            spl0 = totalOut;
            spl1 = totalOut;
        }

        auto [left, right] = limiter.process(spl0, spl1);

        const float fL = static_cast<float>(left);
        const float fR = static_cast<float>(right);
        outL[sample] = fL;
        outR[sample] = fR;
        sumSqL += static_cast<double>(fL) * static_cast<double>(fL);
    }

    return (numSamples > 0) ? static_cast<float>(std::sqrt(sumSqL / static_cast<double>(numSamples))) : 0.0f;
}
