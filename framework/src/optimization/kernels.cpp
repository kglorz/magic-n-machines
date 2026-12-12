#include "mnm/optimization/kernels.hpp"

#include <algorithm>
#include <cmath>
#include <limits>
#include <stdexcept>

namespace mnm::optimization {

std::size_t select_tournament(std::span<const Score> population, std::size_t draws, SeededRng& rng) {
    if (population.empty() || population.size() > static_cast<std::size_t>(std::numeric_limits<int>::max()) || draws == 0) {
        throw std::invalid_argument{"invalid tournament size"};
    }
    const auto size = static_cast<int>(population.size());
    auto selected = static_cast<std::size_t>(rng.integer(0, size));
    for (std::size_t draw = 1; draw < draws; ++draw) {
        const auto candidate = static_cast<std::size_t>(rng.integer(0, size));
        if (better(population[candidate], population[selected])) selected = candidate;
    }
    return selected;
}

void advance_ring_swarm(std::span<Particle> particles, const SwarmStep& config, SeededRng& rng) {
    if (!std::isfinite(config.inertia) || !std::isfinite(config.cognitive) || !std::isfinite(config.social) ||
        !std::isfinite(config.max_velocity) || config.max_velocity < 0 ||
        !std::isfinite(config.min_position) || !std::isfinite(config.max_position) ||
        config.min_position > config.max_position) {
        throw std::invalid_argument{"invalid swarm update configuration"};
    }
    if (particles.empty()) return;
    const auto dimensions = particles.front().position.size();
    for (const auto& particle : particles) {
        if (particle.position.size() != dimensions || particle.velocity.size() != dimensions ||
            particle.personal_best.size() != dimensions) {
            throw std::invalid_argument{"inconsistent particle dimensions"};
        }
    }
    for (std::size_t index = 0; index < particles.size(); ++index) {
        auto& self = particles[index];
        const auto& left = particles[index == 0 ? particles.size() - 1 : index - 1];
        const auto& right = particles[(index + 1) % particles.size()];
        const auto& current = better(left.best_score, self.best_score) ? left : self;
        const auto& best = better(right.best_score, current.best_score) ? right : current;
        for (std::size_t dimension = 0; dimension < dimensions; ++dimension) {
            const auto position = self.position[dimension];
            const auto cognitive = config.cognitive * rng.next() * (self.personal_best[dimension] - position);
            const auto social = config.social * rng.next() * (best.personal_best[dimension] - position);
            auto& velocity = self.velocity[dimension];
            velocity = std::clamp(config.inertia * velocity + cognitive + social,
                                  -config.max_velocity, config.max_velocity);
            self.position[dimension] = std::clamp(position + velocity, config.min_position, config.max_position);
        }
    }
}

} // namespace mnm::optimization
