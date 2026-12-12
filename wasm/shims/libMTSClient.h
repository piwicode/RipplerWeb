#pragma once
// Minimal MTS-ESP no-op shim for WebAssembly builds.

struct MTSClient {};

inline MTSClient* MTS_RegisterClient() { return nullptr; }
inline void MTS_DeregisterClient(MTSClient*) {}
inline double MTS_NoteToFrequency(MTSClient*, char midinote, char) {
    return 440.0 * std::pow(2.0, (static_cast<double>(midinote) - 69.0) / 12.0);
}
