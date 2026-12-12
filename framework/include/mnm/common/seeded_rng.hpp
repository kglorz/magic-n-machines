#pragma once

#include <cstdint>

namespace mnm {

class SeededRng {
public:
    explicit constexpr SeededRng(std::uint32_t seed) noexcept
        : state_{seed == 0 ? increment : seed} {}

    [[nodiscard]] constexpr std::uint32_t next_word() noexcept {
        state_ += increment;
        auto value = state_;
        value = (value ^ (value >> 15U)) * (value | 1U);
        value ^= value + (value ^ (value >> 7U)) * (value | 61U);
        return value ^ (value >> 14U);
    }

    [[nodiscard]] constexpr double next() noexcept {
        return static_cast<double>(next_word()) / 4294967296.0;
    }

    // A zero-width range still consumes a word, as in the reference engine.
    [[nodiscard]] constexpr int integer(int min_inclusive, int max_exclusive) noexcept {
        const auto offset = next() * (static_cast<double>(max_exclusive) - min_inclusive);
        const auto truncated = static_cast<std::int64_t>(offset);
        const auto floor = truncated - (static_cast<double>(truncated) > offset ? 1 : 0);
        return static_cast<int>(static_cast<std::int64_t>(min_inclusive) + floor);
    }

private:
    static constexpr std::uint32_t increment = 0x6d2b79f5U;
    std::uint32_t state_;
};

} // namespace mnm
