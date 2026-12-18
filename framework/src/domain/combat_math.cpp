#include "mnm/domain/combat_math.hpp"

#include <algorithm>
#include <cmath>

namespace mnm::domain {

HitOutcome predict_hit(Defender defender, double raw_damage, double ignore_defense) {
    const auto total_hit = std::max(1.0, raw_damage - std::max(0.0, defender.defense - ignore_defense));
    const auto shield = std::min(std::max(0.0, defender.shield), total_hit);
    const auto after_shield = std::max(0.0, total_hit - shield);
    const auto lost_hp = std::min(std::max(0.0, defender.hp), after_shield);
    return {raw_damage, total_hit, shield, lost_hp, std::max(0.0, after_shield - lost_hp)};
}

BasicDamage predict_basic_damage(Defender defender, double attack, double crit_multiplier,
                                 double ambush_multiplier, double crit_rate, double precision_bonus) {
    const auto normal = predict_hit(defender, attack * ambush_multiplier);
    const auto critical = predict_hit(defender, std::ceil(attack * crit_multiplier) * ambush_multiplier);
    const auto chance = std::min(1.0, crit_rate + precision_bonus);
    return {normal.actual_hp_lost, critical.actual_hp_lost, normal.total_hit_value,
            critical.total_hit_value, normal.actual_hp_lost * (1 - chance) + critical.actual_hp_lost * chance,
            chance};
}

namespace {

double round_positive(double value) {
    const auto lower = std::floor(value);
    return lower + static_cast<double>(value - lower >= 0.5);
}

double round_fixed(double value, double decimal_scale) {
    const auto scaled = value * decimal_scale;
    const auto lower = std::floor(scaled);
    const auto fraction = scaled - lower;
    // toFixed rounds the exact scaled binary value. Resolve cases where the
    // intermediate multiplication rounded onto a decimal halfway point.
    const auto round_up = fraction > 0.5 ||
        (fraction == 0.5 && std::fma(value, decimal_scale, -scaled) >= 0);
    return (lower + static_cast<double>(round_up)) / decimal_scale;
}

double clamp_margin(double value) {
    return std::isfinite(value) ? std::clamp(value, -1.0, 1.0) : 0.0;
}

} // namespace

double reflection_damage_budget(double absorbed, double percent) {
    if (absorbed <= 0 || percent <= 0) return 0;
    return round_combat_precision(absorbed * percent);
}

double round_combat_precision(double value) {
    return round_fixed(value, 1000000.0);
}

double round_hp_fraction(double value) {
    return round_fixed(value, 10000.0);
}

double effective_movement_speed(double base_speed, MovementModifiers modifiers) {
    if (base_speed <= 0) return 0;
    const auto multipliers = 1 + modifiers.frenzy + modifiers.skirmisher + modifiers.stealth;
    return std::max(0.1, round_fixed(base_speed * multipliers *
        (1 - modifiers.frost_penalty) * modifiers.opening_multiplier, 1000.0));
}

double movement_interval_ticks(double effective_speed, double tick_ms) {
    if (effective_speed <= 0) return 1000000;
    return std::max(1.0, round_positive(1000 / effective_speed / tick_ms));
}

double cast_ticks(double duration_ms, double tick_ms) {
    if (!std::isfinite(duration_ms) || duration_ms <= 0) return 0;
    return std::max(1.0, round_positive(duration_ms / std::max(1.0, tick_ms)));
}

CastPhase cast_phase(double windup_ms, double release_ms, double elapsed_ms) {
    if (elapsed_ms < windup_ms) return CastPhase::windup;
    if (elapsed_ms < windup_ms + release_ms) return CastPhase::release;
    return CastPhase::recovery;
}

BattleScore score_battle(FitnessSide allied, FitnessSide enemy, bool won) {
    auto ratio = [](FitnessSide s, double remaining, double initial) {
        return s.alive_count && initial > 0 ? remaining / initial : 0.0;
    };
    const auto hp = clamp_margin(ratio(allied, allied.remaining_hp, allied.initial_hp) -
                                 ratio(enemy, enemy.remaining_hp, enemy.initial_hp));
    const auto survival = clamp_margin(ratio(allied, allied.max_remaining_unit_hp, allied.max_initial_unit_hp) -
                                       ratio(enemy, enemy.max_remaining_unit_hp, enemy.max_initial_unit_hp));
    const auto units = clamp_margin(allied.alive_count / std::max(1.0, allied.initial_count) -
                                    enemy.alive_count / std::max(1.0, enemy.initial_count));
    return {static_cast<double>(won) + 0.15 * hp + 0.1 * survival + 0.05 * units,
            hp, survival, units, won};
}

} // namespace mnm::domain
