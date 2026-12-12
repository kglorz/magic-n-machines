#include "search_internal.hpp"

#include <bit>
#include <tuple>

namespace mnm::magic_machines {
namespace search {

Archetype archetype_for(const StrategyPattern& pattern) {
    constexpr std::array class_archetypes{Archetype::defensive, Archetype::aggressive, Archetype::infiltration,
        Archetype::ranged, Archetype::area};
    const auto primary = static_cast<std::size_t>(std::ranges::max_element(pattern.proportions) - pattern.proportions.begin());
    if (pattern.proportions[primary] >= 0.5) return class_archetypes[primary];
    if (pattern.spread >= 0.55) return Archetype::spread;
    if (pattern.synergies.size() >= 2) return Archetype::synergy;
    if (pattern.spread <= 0.15) return Archetype::compact;
    return Archetype::balanced;
}

double composition_distance(const StrategyPattern& left, const StrategyPattern& right) {
    double result = 0;
    for (std::size_t i = 0; i < classes.size(); ++i) result += std::abs(left.proportions[i] - right.proportions[i]);
    return result / 2;
}

Army deploy_pattern(const StrategyPattern& pattern, Side side, int space, int valor,
    SeededRng& rng, int variant, bool observed_lanes) {
    const auto count = std::clamp(space, 0, 21);
    const auto pivot = static_cast<std::size_t>(rng.integer(0, 5));
    const auto center = 3 + (variant % 3 - 1);
    Formation formation;
    std::array<int, 5> copies{}, spent{};
    const auto priority = [&](std::size_t cls) {
        const auto matches = std::ranges::any_of(pattern.synergies, [&](int tag) { return (tags[cls] & (1U << tag)) != 0; });
        return pattern.proportions[cls] * count - copies[cls] + 0.1 * matches;
    };
    for (int i = 0; i < count; ++i) {
        auto cls = pivot;
        for (std::size_t n = 1; n < classes.size(); ++n) {
            const auto candidate = (n + pivot) % classes.size();
            if (priority(candidate) > priority(cls)) cls = candidate;
        }
        const auto target_depth = js_round(pattern.depth[cls] * 2);
        const bool grouped = pattern.protection >= 0.5 && (classes[cls] == knight || ranges[cls] > 1);
        const auto spread = grouped ? pattern.spread / 2 : pattern.spread;
        const auto anchor = observed_lanes && pattern.has_lanes ? js_round(pattern.lane[cls] * 3 * 2) : center;
        const auto lane = anchor + js_round(spread * 3 * (i % 2 ? -1 : 1) * i / count);
        const auto rating = [&](domain::Hex cell) {
            return std::tuple{2 * std::abs(depth(cell, side) - target_depth) + std::abs(cell.r - lane), cell.r, cell.q};
        };
        std::optional<domain::Hex> chosen;
        const int first = side == Side::player ? 0 : 7;
        for (int row = 0; row < 7; ++row) {
            for (int col = first; col < first + 3; ++col) {
                const domain::Hex cell{col - row / 2, row};
                if (std::ranges::find(formation, cell, &Gene::position) != formation.end()) continue;
                if (!chosen || rating(cell) < rating(*chosen)) chosen = cell;
            }
        }
        ++copies[cls];
        formation.push_back({classes[cls], 1, chosen.value()});
    }
    int remaining = valor;
    const auto upgrade_priority = [&](const Gene& unit) {
        const auto cls = index(unit.unit_class);
        return pattern.tier_investment[cls] * valor - spent[cls] + (unit.unit_class == pattern.carry);
    };
    const auto cost = [](int tier) { return tier_costs[static_cast<std::size_t>(tier)] - tier_costs[static_cast<std::size_t>(tier - 1)]; };
    while (remaining >= 2) {
        Gene* target = nullptr;
        for (auto& unit : formation) {
            if (unit.tier == 3 || remaining < cost(unit.tier)) continue;
            if (!target || std::pair{upgrade_priority(unit), unit.tier} > std::pair{upgrade_priority(*target), target->tier}) target = &unit;
        }
        if (!target) break;
        const auto valor_used = cost(target->tier++);
        remaining -= valor_used;
        spent[index(target->unit_class)] += valor_used;
    }
    return deploy(std::move(formation), side, side == Side::player ? "player_pattern_" : "ai_pattern_");
}

} // namespace search

StrategyPattern extract_strategy(const Army& army, Side side) {
    using namespace search;
    StrategyPattern pattern;
    const auto count = std::max(1, count_of(army));
    const auto upgrades = std::max(1, investment(army));
    std::array<int, 5> copies{}, contributors{};
    std::array<unsigned, 5> distinct{};
    int frontline = 0, ranged = 0, protected_ranged = 0;
    int first_row = 6, last_row = 0;
    for (const auto& unit : army) {
        const auto cls = index(unit.unit_class);
        const auto tier = static_cast<std::size_t>(unit.tier - 1);
        const auto cell_depth = depth(unit.position, side);
        ++copies[cls];
        pattern.proportions[cls] += 1.0 / count;
        pattern.tier_investment[cls] += static_cast<double>(tier_costs[tier]) / upgrades;
        pattern.depth[cls] += cell_depth / 2.0;
        pattern.lane[cls] += unit.position.r / 6.0;
        pattern.tier_distribution[tier] += 1.0 / count;
        frontline += cell_depth == 0;
        first_row = std::min(first_row, unit.position.r);
        last_row = std::max(last_row, unit.position.r);
        for (std::size_t tag = 0; tag < contributors.size(); ++tag) {
            if (!(tags[cls] & (1U << tag))) continue;
            ++contributors[tag];
            distinct[tag] |= 1U << cls;
        }
        if (ranges[cls] <= 1) continue;
        ++ranged;
        if (std::ranges::any_of(army, [&](const Deployment& ally) {
            return (ally.unit_class == knight || ally.unit_class == barbarian) &&
                std::abs(unit.position.r - ally.position.r) <= 1 && depth(ally.position, side) < cell_depth;
        })) ++protected_ranged;
    }
    for (std::size_t cls = 0; cls < classes.size(); ++cls) {
        pattern.depth[cls] = copies[cls] ? pattern.depth[cls] / copies[cls] : 0.5;
        pattern.lane[cls] = copies[cls] ? pattern.lane[cls] / copies[cls] : 0.5;
        if (std::pair{pattern.tier_investment[cls], pattern.proportions[cls]} >
            std::pair{pattern.tier_investment[index(pattern.carry)], pattern.proportions[index(pattern.carry)]}) pattern.carry = classes[cls];
    }
    for (std::size_t tag = 0; tag < contributors.size(); ++tag) {
        if (contributors[tag] < 2) continue;
        pattern.synergy_ranks[tag] = contributors[tag] >= 3 && std::popcount(distinct[tag]) > 1 ? 3 : 2;
        pattern.synergies.push_back(static_cast<int>(tag));
    }
    pattern.frontline = static_cast<double>(frontline) / count;
    pattern.ranged = static_cast<double>(ranged) / count;
    pattern.spread = army.empty() ? 0 : (last_row - first_row) / 6.0;
    pattern.protection = static_cast<double>(protected_ranged) / std::max(1, ranged);
    return pattern;
}

std::optional<PlayerModel> model_player(std::span<const BattleRecord> history, Controllers controllers) {
    using namespace search;
    auto observations = unique_history(history);
    std::erase_if(observations, [](const BattleRecord* row) {
        return row->formation_geometry != battlefield_version || row->battlefield.player.empty();
    });
    if (observations.empty()) return std::nullopt;
    const auto recent = std::span(observations).last(std::min<std::size_t>(40, observations.size()));
    PlayerModel model;
    std::optional<StrategyPattern> previous;
    std::array<double, 5> synergies{}, rank_three{};
    std::vector<int> synergy_order;
    double total = 0, change = 0, repeated = 0, transitions = 0, continuity = 0;
    double outcomes = 0, difficult = 0, infiltration = 0, infiltration_loss = 0;
    for (std::size_t i = 0; i < recent.size(); ++i) {
        const auto& log = *recent[i];
        const auto pattern = extract_strategy(log.battlefield.player, Side::player);
        const auto weight = std::max(0.08, std::pow(0.86, static_cast<double>(recent.size() - i - 1)));
        total += weight;
        model.frontline += weight * pattern.frontline;
        model.ranged += weight * pattern.ranged;
        model.spread += weight * pattern.spread;
        model.protection += weight * pattern.protection;
        for (std::size_t tier = 0; tier < model.tier_distribution.size(); ++tier) {
            model.tier_distribution[tier] += weight * pattern.tier_distribution[tier];
        }
        if (current_outcome(log, controllers)) {
            outcomes += weight;
            if (log.tactical_observed) infiltration += weight;
            if (log.winner == Side::player) {
                difficult += weight;
                if (log.tactical_observed && log.infiltration_loss) infiltration_loss += weight;
            }
        }
        if (previous) {
            const auto distance = composition_distance(*previous, pattern);
            const auto spread_difference = std::abs(previous->spread - pattern.spread);
            transitions += weight;
            if (distance >= 0.25) change += weight;
            if (distance <= 0.15 && spread_difference <= 0.2) repeated += weight;
            double deployment = 0;
            for (std::size_t cls = 0; cls < classes.size(); ++cls) {
                const auto common = std::min(previous->proportions[cls], pattern.proportions[cls]);
                deployment += common * (std::abs(previous->depth[cls] - pattern.depth[cls]) +
                    std::abs(previous->lane[cls] - pattern.lane[cls])) / 2;
            }
            continuity += weight * std::max(0.0, 1 - 0.8 * distance - 0.2 * ((deployment + spread_difference) / 2));
        }
        previous = pattern;
        for (std::size_t cls = 0; cls < classes.size(); ++cls) {
            const auto share = pattern.proportions[cls];
            model.appearances[cls] += weight * (share > 0);
            model.average_copies[cls] += weight * share * count_of(log.battlefield.player);
            model.proportions[cls] += weight * share;
            model.tier_investment[cls] += weight * pattern.tier_investment[cls];
            model.depth[cls] += weight * (share > 0) * pattern.depth[cls];
            model.lane[cls] += weight * (share > 0) * pattern.lane[cls];
        }
        for (const int tag : pattern.synergies) {
            const auto idx = static_cast<std::size_t>(tag);
            if (synergies[idx] == 0) synergy_order.push_back(tag);
            synergies[idx] += weight;
            if (pattern.synergy_ranks[idx] == 3) rank_three[idx] += weight;
        }
    }
    for (std::size_t cls = 0; cls < classes.size(); ++cls) {
        const auto appearance = model.appearances[cls];
        model.depth[cls] = appearance ? model.depth[cls] / appearance : 0.5;
        model.lane[cls] = appearance ? model.lane[cls] / appearance : 0.5;
        model.appearances[cls] /= total;
        model.average_copies[cls] /= total;
        model.proportions[cls] /= total;
        model.tier_investment[cls] /= total;
        if (std::pair{model.tier_investment[cls], model.proportions[cls]} >
            std::pair{model.tier_investment[index(model.carry)], model.proportions[index(model.carry)]}) model.carry = classes[cls];
    }
    for (const auto tag : synergy_order) {
        const auto idx = static_cast<std::size_t>(tag);
        if (synergies[idx] / total < 0.35) continue;
        model.synergies.push_back(tag);
        model.synergy_ranks[idx] = rank_three[idx] / total >= 0.35 ? 3 : 2;
    }
    for (auto& distribution : model.tier_distribution) distribution /= total;
    model.frontline /= total;
    model.ranged /= total;
    model.spread /= total;
    model.protection /= total;
    model.change_rate = change / (transitions ? transitions : 1);
    model.repetition_rate = repeated / (transitions ? transitions : 1);
    model.difficult_rate = difficult / (outcomes ? outcomes : 1);
    if (infiltration > 0) model.infiltration_loss_rate = infiltration_loss / infiltration;
    model.samples = count_of(recent);
    model.confidence = 1 - std::pow(0.82, model.samples);
    model.predictability = continuity / (transitions + 0.75);
    return model;
}

} // namespace mnm::magic_machines
