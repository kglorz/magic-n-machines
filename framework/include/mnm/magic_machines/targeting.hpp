#pragma once

#include "mnm/domain/battlefield.hpp"
#include "mnm/domain/combat_math.hpp"
#include "mnm/magic_machines/unit_class.hpp"

#include <optional>
#include <span>

namespace mnm::magic_machines {

enum class Side { player, opponent };

struct TargetingUnit {
    domain::Hex position;
    domain::Defender defense;
    Side side;
    UnitClass unit_class;
    int tier;
    int range;
    double max_hp;
    double attack;
    double attack_speed;
    double effective_attack;
    double critical_rate;
    double precision_bonus;
    double reflective_shield;
    double reflection_pct;
    double energy;
    double max_energy;
    int attack_count;
    int facing;
    int vanish_ticks;
    int movement_ticks;
    bool alive;
    bool ambush;
    // Indexes identify combatants. ID ordering breaks exact score ties.
    std::size_t id_order;
    std::optional<std::size_t> target;
    std::optional<std::size_t> active_taunter;
    int cooldown{}, disabled_ticks{}, interval{1}, kill_stealth{};
    double sustain{};
};

struct TargetingRules {
    int provocation_radius;
    double critical_multiplier;
    double ambush_multiplier;
    double shadow_slash_damage;
    double shadow_slash_missing_hp_pct;
    double shadow_slash_pierce;
    bool improved_tactics;
    bool frontline_knight = false;
    bool hide_unobserved = false;
    bool ability_aware = false;
};

struct TargetPreferences {
    // The class profile maps specific weights onto these two score terms.
    double primary = 0.5;
    double secondary = 0.5;
};

[[nodiscard]] std::optional<std::size_t> select_target(
    domain::Navigation& navigation, std::span<const TargetingUnit> units, std::size_t actor,
    const TargetingRules& rules, TargetPreferences preferences);

[[nodiscard]] std::size_t score_target_pool(std::span<const TargetingUnit> units, std::size_t actor,
    std::span<const std::size_t> candidates, const TargetingRules& rules, TargetPreferences preferences);
[[nodiscard]] double mage_chain_utility(std::span<const TargetingUnit> units, const TargetingUnit& source,
    std::size_t target, bool hide_unobserved);

} // namespace mnm::magic_machines
