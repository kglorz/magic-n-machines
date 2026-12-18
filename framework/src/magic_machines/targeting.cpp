#include "mnm/magic_machines/targeting.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <limits>
#include "mnm/magic_machines/mage_chain.hpp"
#include <stdexcept>
#include <utility>
#include <vector>

namespace mnm::magic_machines {
namespace {

using domain::hex_distance;
using domain::Hex;

bool invisible(const TargetingUnit& unit) {
    return unit.unit_class == UnitClass::assassin && unit.vanish_ticks > 0;
}

double preference(double value) {
    return std::isfinite(value) ? std::clamp(value, 0.0, 1.0) : 0.5;
}

double reflection_risk(const TargetingUnit& source, const TargetingUnit& target,
                       const domain::BasicDamage& damage) {
    if (target.reflective_shield <= 0 || target.reflection_pct <= 0) return 0;
    const auto ordinary = std::max(0.0, target.defense.shield - target.reflective_shield);
    const auto budget = [&](double hit) {
        const auto absorb = std::min(target.defense.shield, hit);
        const auto reflected = std::clamp(absorb - ordinary, 0.0, target.reflective_shield);
        return domain::reflection_damage_budget(reflected, target.reflection_pct);
    };
    const auto expected = budget(damage.normal_hit) * (1 - damage.crit_chance) +
                          budget(damage.critical_hit) * damage.crit_chance;
    const auto net = std::max(0.0, expected - std::max(0.0, source.defense.shield));
    return std::min(1.0, net / std::max(1.0, source.defense.hp));
}

} // namespace

double mage_chain_utility(std::span<const TargetingUnit> units, const TargetingUnit& source,
                          std::size_t target, bool hide_unobserved) {
    const auto rules = mage_chain_rules(source.tier);
    std::array<std::size_t, 4> visited{};
    std::array<domain::Defender, 4> remaining{};
    double total = 0;
    for (int hop = 0; ; ++hop) {
        const auto route = std::span{visited}.first(hop + 1);
        visited[hop] = target;
        const auto defense = [&](std::size_t i) -> domain::Defender& {
            return remaining[std::ranges::find(route, i) - route.begin()];
        };
        remaining[hop] = units[target].defense;
        auto& victim = defense(target);
        const auto hit = domain::predict_hit(victim, source.effective_attack * (hop ? rules.fraction : 1));
        victim.hp -= hit.actual_hp_lost;
        victim.shield -= hit.shield_absorbed;
        if (hop) total += hit.actual_hp_lost / std::max(1.0, units[target].max_hp);
        if (hop == rules.bounces) break;
        const auto next = next_mage_target(units, target, route, rules.radius, [&](auto i) {
            const auto& unit = units[i];
            return unit.alive && unit.side != source.side && !(hide_unobserved && invisible(unit)) &&
                (std::ranges::find(route, i) == route.end() || defense(i).hp > 1e-6);
        }, [&](auto i) { return units[i].id_order; });
        if (!next) break;
        target = *next;
    }
    return total;
}

namespace {

struct Entry {
    std::size_t index;
    int distance;
    double hp_fraction;
    double threat;
};

double opportunity(std::span<const TargetingUnit> units, const TargetingUnit& source,
    const Entry& item, const TargetingRules& rules, TargetPreferences weights) {
    const auto& victim = units[item.index];
    const auto eta = static_cast<double>(item.distance - source.range) * source.movement_ticks;
    if (item.distance > source.range && (!invisible(source) || victim.range <= 1 || eta <= source.vanish_ticks)) return 0;
    const auto hit = [&](const TargetingUnit& actor) {
        return domain::predict_basic_damage(victim.defense, actor.effective_attack, rules.critical_multiplier,
            actor.ambush ? rules.ambush_multiplier : 1, actor.critical_rate, actor.precision_bonus);
    };
    const auto damage = hit(source);
    const double execution = (1 - damage.crit_chance) * (damage.normal >= victim.defense.hp) +
        damage.crit_chance * (damage.critical >= victim.defense.hp);
    const bool assassin = source.unit_class == UnitClass::assassin;
    const auto interval = static_cast<double>(source.interval);
    if (item.distance > source.range) {
        const auto delay = std::max(0.0, eta - source.cooldown);
        return -delay / (interval + delay) * (0.15 + 0.1 * source.energy / std::max(1.0, source.max_energy)) * (1 - execution);
    }
    const auto finish = assassin || source.unit_class == UnitClass::archer ? preference(weights.primary) : 0.5;
    const auto threat = victim.energy / std::max(1.0, victim.max_energy) * interval /
        (interval + std::max({0, victim.disabled_ticks, victim.cooldown}));
    double value = (0.24 + 0.42 * finish) * execution + 0.08 * threat +
        0.25 * damage.expected_hp_damage / victim.max_hp + source.sustain;
    if (assassin) value += finish * execution * std::min(1.0, source.kill_stealth / interval) * 0.2 +
        std::min(1.0, source.vanish_ticks / interval) * preference(weights.secondary) * 0.18;
    if (source.cooldown <= 0 && execution < 1) {
        double committed = 0;
        for (const auto& ally : units) {
            if (&ally == &source || !ally.alive || ally.side != source.side || ally.target != item.index ||
                ally.cooldown > 2 || ally.disabled_ticks || hex_distance(ally.position, victim.position) > ally.range) continue;
            committed += hit(ally).expected_hp_damage;
        }
        if (committed >= victim.defense.hp) value -= 0.16;
        else if (committed > 0 && committed + damage.expected_hp_damage >= victim.defense.hp) value += 0.16;
    }
    return value;
}

double apply_class_score(double score, std::span<const TargetingUnit> units, const TargetingUnit& source,
    const Entry& item, std::span<const Entry> entries, const TargetingRules& rules,
    TargetPreferences weights, double near) {
    const auto& target = units[item.index];
    const auto primary = 0.2 + 0.6 * preference(weights.primary);
    const auto secondary = 0.2 + 0.6 * preference(weights.secondary);
    if (source.unit_class == UnitClass::knight) {
        double weakest_ally = 0;
        double backline_threat = 0;
        double allied_count = 0;
        double allies_threatened = 0;
        for (const auto& ally : units) {
            if (!ally.alive || ally.side != source.side) continue;
            ++allied_count;
            weakest_ally = std::max(weakest_ally, 1 - ally.defense.hp / ally.max_hp);
            const auto distance = hex_distance(ally.position, target.position);
            if (distance <= std::max(1, target.range) && (!rules.frontline_knight ||
                (item.distance <= source.range && target.target == static_cast<std::size_t>(&ally - units.data())))) {
                ++allies_threatened;
            }
            if (rules.frontline_knight || !rules.improved_tactics || item.distance > rules.provocation_radius + 2 ||
                ally.range <= 1 || hex_distance(source.position, ally.position) > rules.provocation_radius) continue;
            const auto reach = std::max(2, target.range);
            if (distance > reach) continue;
            const auto vulnerability = 1 - (ally.defense.hp + ally.defense.shield) / ally.max_hp;
            const auto urgency = static_cast<double>(reach + 1 - distance) / reach;
            backline_threat = std::max(backline_threat, urgency * (0.55 + 0.45 * std::max(0.0, vulnerability)));
        }
        const auto zone_enemies = std::ranges::count_if(entries, [&](const auto& other) {
            return hex_distance(target.position, units[other.index].position) <= rules.provocation_radius;
        });
        const auto coverage = std::clamp((static_cast<double>(zone_enemies) - 1) / 3, 0.0, 1.0);
        const auto protection = std::min(1.0, (allies_threatened / std::max(1.0, allied_count)) *
            (0.5 + 0.5 * weakest_ally) * (0.85 + 0.15 * coverage));
        score += primary * protection;
        score += secondary * near;
        if (rules.improved_tactics && item.distance <= rules.provocation_radius + 2) {
            score += (0.15 + 0.7 * preference(weights.primary)) * backline_threat;
        }
        return score;
    }
    if (source.unit_class == UnitClass::barbarian) {
        const auto clustered = std::ranges::count_if(units, [&](const auto& neighbor) {
            return neighbor.alive && neighbor.side != source.side && (!rules.hide_unobserved || !invisible(neighbor)) &&
                hex_distance(target.position, neighbor.position) <= 1;
        });
        const auto cluster = std::clamp((static_cast<double>(clustered) - 1) / 3, 0.0, 1.0);
        score += primary * cluster;
        score += secondary * near;
        return score;
    }

    const auto damage = domain::predict_basic_damage(target.defense, source.effective_attack,
        rules.critical_multiplier, source.ambush ? rules.ambush_multiplier : 1,
        source.critical_rate, source.precision_bonus);
    if (source.unit_class == UnitClass::assassin) {
        const auto kill_chance = [&](double normal, double critical) {
            return damage.crit_chance * static_cast<double>(critical >= target.defense.hp) +
                   (1 - damage.crit_chance) * static_cast<double>(normal >= target.defense.hp);
        };
        const auto execution = kill_chance(damage.normal, damage.critical);
        const auto missing = std::max(0.0, target.max_hp - target.defense.hp);
        const auto weakened = std::min(1.0, missing / std::max(1.0, target.max_hp) * 1.15);
        double super_execute = 0;
        if (source.energy >= source.max_energy) {
            const auto raw = rules.shadow_slash_damage + missing * rules.shadow_slash_missing_hp_pct;
            const auto normal = domain::predict_hit(target.defense, raw, rules.shadow_slash_pierce);
            const auto critical = domain::predict_hit(target.defense,
                std::ceil(raw * rules.critical_multiplier), rules.shadow_slash_pierce);
            super_execute = kill_chance(normal.actual_hp_lost, critical.actual_hp_lost);
        }
        auto backline = target.range > 1 ? 1.0 : 0.15;
        if (invisible(source) && target.range > 1) {
            const auto eta = static_cast<long long>(std::max(0, item.distance - source.range)) * source.movement_ticks;
            if (eta > source.vanish_ticks) backline *= 0.72;
        }
        const auto execute_score = std::min(1.0, std::max(execution, 0.5 * super_execute + 0.25 * weakened));
        const auto damage_bonus = rules.improved_tactics
            ? 0.25 * (damage.expected_hp_damage / target.max_hp) + (item.distance <= source.range ? 0.08 : 0)
            : 0;
        score += primary * execute_score;
        score += secondary * backline;
        if (rules.improved_tactics) score += damage_bonus;
        return score;
    }

    const auto risk = reflection_risk(source, target, damage);
    if (source.unit_class == UnitClass::archer) {
        const auto maximum = std::max(1.0, target.max_hp);
        const auto effective = std::min(1.0, (damage.normal / maximum) * (1 - damage.crit_chance) +
                                             (damage.critical / maximum) * damage.crit_chance);
        score += primary * effective;
        score -= 0.25 * risk;
        return score;
    }
    const auto splash = mage_chain_utility(units, source, item.index, rules.hide_unobserved);
    score += primary * std::min(1.0, splash / 2);
    score -= 0.2 * risk;
    return score;
}

std::size_t score_pool(std::span<const TargetingUnit> units, const TargetingUnit& source,
                       std::span<const std::size_t> pool, const TargetingRules& rules,
                       TargetPreferences weights) {
    if (pool.size() == 1) return pool.front();

    const auto opening = source.attack_count == 0 && !invisible(source);
    auto opening_distance = std::numeric_limits<int>::max();
    if (opening) {
        for (const auto index : pool) {
            opening_distance = std::min(opening_distance, hex_distance(source.position, units[index].position));
        }
    }
    std::vector<Entry> entries;
    entries.reserve(pool.size());
    for (const auto index : pool) {
        const auto& enemy = units[index];
        const auto distance = hex_distance(source.position, enemy.position);
        if (opening && distance != opening_distance) continue;
        entries.push_back({index, distance, enemy.defense.hp / enemy.max_hp,
            enemy.attack * enemy.attack_speed + (enemy.tier - 1) * 0.5});
    }
    if (entries.size() == 1) return entries.front().index;

    const auto [min_dist, max_dist] = std::ranges::minmax_element(entries, {}, &Entry::distance);
    const auto [min_hp, max_hp] = std::ranges::minmax_element(entries, {}, &Entry::hp_fraction);
    const auto [min_threat, max_threat] = std::ranges::minmax_element(entries, {}, &Entry::threat);
    const auto dist_span = static_cast<double>(std::max(1, max_dist->distance - min_dist->distance));
    const auto hp_span = std::max(1e-6, max_hp->hp_fraction - min_hp->hp_fraction);
    const auto threat_span = std::max(1e-6, max_threat->threat - min_threat->threat);
    const auto nearest = invisible(source) ? 0.05 : 0.2;

    const auto* best = &entries.front();
    auto best_score = -std::numeric_limits<double>::infinity();
    for (const auto& item : entries) {
        const auto near = 1 - (item.distance - min_dist->distance) / dist_span;
        const auto low = 1 - (item.hp_fraction - min_hp->hp_fraction) / hp_span;
        const auto threat = max_threat->threat == min_threat->threat
            ? 0.5 : (item.threat - min_threat->threat) / threat_span;
        auto score = nearest * near + 0.1 * low + 0.1 * threat;
        if (rules.ability_aware) score += opportunity(units, source, item, rules, weights);
        if (rules.improved_tactics && source.target == item.index && item.distance <= source.range) score += 0.08;
        score = apply_class_score(score, units, source, item, entries, rules, weights, near);
        if (score > best_score + 1e-6 ||
            (std::abs(score - best_score) <= 1e-6 &&
                (item.distance < best->distance ||
                 (item.distance == best->distance && units[item.index].id_order < units[best->index].id_order)))) {
            best = &item;
            best_score = score;
        }
    }
    return best->index;
}

} // namespace

std::size_t score_target_pool(std::span<const TargetingUnit> units, std::size_t actor,
    std::span<const std::size_t> candidates, const TargetingRules& rules, TargetPreferences preferences) {
    if (actor >= units.size() || candidates.empty()) throw std::invalid_argument{"invalid target pool"};
    return score_pool(units, units[actor], candidates, rules, preferences);
}

std::optional<std::size_t> select_target(domain::Navigation& navigation,
    std::span<const TargetingUnit> units, std::size_t actor, const TargetingRules& rules,
    TargetPreferences preferences) {
    if (actor >= units.size()) throw std::out_of_range{"invalid targeting source"};
    const auto& source = units[actor];
    std::vector<std::size_t> visible;
    for (std::size_t index = 0; index < units.size(); ++index) {
        const auto& unit = units[index];
        if (!unit.alive || unit.side == source.side || invisible(unit)) continue;
        if (source.active_taunter == index) return index;
        visible.push_back(index);
    }
    if (visible.empty()) return std::nullopt;
    if (rules.frontline_knight && source.unit_class == UnitClass::knight) {
        auto melee = visible;
        std::erase_if(melee, [&](const auto index) {
            return hex_distance(source.position, units[index].position) > source.range;
        });
        if (!melee.empty()) return score_pool(units, source, melee, rules, preferences);
    }
    const auto initial = score_pool(units, source, visible, rules, preferences);
    if (hex_distance(source.position, units[initial].position) <= source.range || visible.size() == 1) return initial;

    std::vector<Hex> occupied;
    std::vector<Hex> candidates;
    for (const auto& unit : units) {
        if (unit.alive) occupied.push_back(unit.position);
    }
    for (const auto index : visible) candidates.push_back(units[index].position);
    const auto alternatives = navigation.reachable_alternatives(
        units[initial].position, candidates, source.range, source.position, occupied);
    if (!alternatives || alternatives->empty()) return initial;

    std::vector<std::size_t> reachable;
    for (const auto index : *alternatives) reachable.push_back(visible[index]);
    return score_pool(units, source, reachable, rules, preferences);
}

} // namespace mnm::magic_machines
