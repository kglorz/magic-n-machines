#pragma once

namespace mnm::domain {

struct Defender {
    double hp;
    double defense;
    double shield;
};

struct HitOutcome {
    double raw_damage;
    double total_hit_value;
    double shield_absorbed;
    double actual_hp_lost;
    double overkill;
};

struct BasicDamage {
    double normal;
    double critical;
    double normal_hit;
    double critical_hit;
    double expected_hp_damage;
    double crit_chance;
};

[[nodiscard]] HitOutcome predict_hit(Defender defender, double raw_damage, double ignore_defense = 0);

// The game adapter resolves class, tier and synergy modifiers before calling this.
[[nodiscard]] BasicDamage predict_basic_damage(Defender defender, double attack,
    double crit_multiplier, double ambush_multiplier, double crit_rate, double precision_bonus);

[[nodiscard]] double reflection_damage_budget(double absorbed, double percent);
[[nodiscard]] double round_combat_precision(double value);
[[nodiscard]] double round_hp_fraction(double value);

struct MovementModifiers {
    double frenzy;
    double skirmisher;
    double stealth;
    double frost_penalty;
    double opening_multiplier;
};

[[nodiscard]] double effective_movement_speed(double base_speed, MovementModifiers modifiers);
[[nodiscard]] double movement_interval_ticks(double effective_speed, double tick_ms);

enum class CastPhase { windup, release, recovery };

[[nodiscard]] double cast_ticks(double duration_ms, double tick_ms);
[[nodiscard]] CastPhase cast_phase(double windup_ms, double release_ms, double elapsed_ms);

struct FitnessSide {
    double remaining_hp;
    double initial_hp;
    double max_remaining_unit_hp;
    double max_initial_unit_hp;
    double alive_count;
    double initial_count;
};

struct BattleScore {
    double fitness;
    double hp_margin;
    double survival_margin;
    double unit_margin;
    bool won;
};

[[nodiscard]] BattleScore score_battle(FitnessSide allied, FitnessSide enemy, bool won);

} // namespace mnm::domain
