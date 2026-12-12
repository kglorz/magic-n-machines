#pragma once

#include "mnm/common/seeded_rng.hpp"

#include <cstddef>
#include <span>
#include <vector>

namespace mnm::optimization {

struct Score {
    double priority;
    double fitness;
};

[[nodiscard]] constexpr bool better(Score left, Score right) noexcept {
    return left.priority > right.priority || (left.priority == right.priority && left.fitness > right.fitness);
}

[[nodiscard]] std::size_t select_tournament(std::span<const Score> population,
                                           std::size_t draws, SeededRng& rng);

struct Particle {
    std::vector<double> position;
    std::vector<double> velocity;
    std::vector<double> personal_best;
    Score best_score;
};

struct SwarmStep {
    double inertia;
    double cognitive;
    double social;
    double max_velocity;
    double min_position;
    double max_position;
};

void advance_ring_swarm(std::span<Particle> particles, const SwarmStep& config, SeededRng& rng);

} // namespace mnm::optimization
