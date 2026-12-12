#pragma once
// Minimal JUCE compatibility shim for compiling upstream ripplerx/src/dsp/* without JUCE.

#include <cmath>
#include <cstdint>
#include <memory>
#include <string>

namespace juce {

template <typename FloatType>
struct MathConstants {
    static constexpr FloatType pi = static_cast<FloatType>(3.141592653589793238462643383279502884L);
    static constexpr FloatType twoPi = static_cast<FloatType>(6.283185307179586476925286766559005768L);
    static constexpr FloatType halfPi = static_cast<FloatType>(1.570796326794896619231321691639751442L);
};

// Minimal stubs only needed to parse ripplerx/src/dsp/Sampler.h declarations.
// SamplerWeb.cpp provides the actual web implementation.
using String = std::string;

class InputStream {
public:
    virtual ~InputStream() = default;
};

} // namespace juce
