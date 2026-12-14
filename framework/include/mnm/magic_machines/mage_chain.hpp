#pragma once

#include "mnm/domain/battlefield.hpp"

#include <algorithm>
#include <optional>
#include <span>
#include <tuple>

namespace mnm::magic_machines {

struct MageChainRules {
    int bounces;
    int radius;
    double fraction;
};

inline constexpr MageChainRules mage_chain_rules(int tier) {
    return tier >= 2 ? MageChainRules{3, 2, 0.5} : MageChainRules{2, 1, 0.3};
}

inline constexpr int mage_flight_ticks(int hop) { return hop == 0 ? 5 : 4; }

// The caller supplies eligibility so forecasts can omit concealed combatants.
// The route itself is identical for every controller and every released attack.
template<class Units, class Eligible, class Rank>
std::optional<std::size_t> next_mage_target(const Units& units, std::size_t current,
    std::span<const std::size_t> visited, int radius, Eligible eligible, Rank rank) {
    std::optional<std::size_t> best;
    std::tuple<bool, int, std::size_t> best_key;
    for (std::size_t i = 0; i < units.size(); ++i) {
        if (i == current || !eligible(i)) continue;
        const auto distance = domain::hex_distance(units[current].position, units[i].position);
        if (distance > radius) continue;
        const auto key = std::tuple{std::ranges::find(visited, i) != visited.end(), distance, rank(i)};
        if (!best || key < best_key) {
            best = i;
            best_key = key;
        }
    }
    return best;
}

} // namespace mnm::magic_machines
