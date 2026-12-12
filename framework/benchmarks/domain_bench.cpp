#include "mnm/domain/battlefield.hpp"
#include "mnm/domain/combat_math.hpp"

#include <array>
#include <benchmark/benchmark.h>

namespace {

using namespace mnm::domain;

void advance_around_screen(benchmark::State& state) {
    const Battlefield board{7, 10};
    Navigation paths{board};
    const std::array occupied{Hex{0, 0}, Hex{2, 2}, Hex{4, 2}, Hex{5, 3}, Hex{6, 4}};
    for (auto _ : state) {
        auto next = paths.advance(occupied.back(), 1, occupied.front(), occupied);
        benchmark::DoNotOptimize(next);
    }
}
BENCHMARK(advance_around_screen);

void predict_shielded_hit(benchmark::State& state) {
    double attack = 28;
    for (auto _ : state) {
        benchmark::DoNotOptimize(attack);
        auto damage = predict_basic_damage({40, 5, 10}, attack, 1.5, 1.3, 0.12, 0.04);
        benchmark::DoNotOptimize(damage);
    }
}
BENCHMARK(predict_shielded_hit);

} // namespace
