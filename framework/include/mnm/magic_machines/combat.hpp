#pragma once

#include "mnm/domain/battlefield.hpp"
#include "mnm/domain/combat_math.hpp"
#include "mnm/magic_machines/targeting.hpp"
#include "mnm/magic_machines/ability_geometry.hpp"

#include <array>
#include <cstdint>
#include <memory>
#include <optional>
#include <span>
#include <string>
#include <vector>

namespace mnm::magic_machines {

inline constexpr int combat_tick_ms = 50;
inline constexpr int combat_rules_version = 14;

using Combatant = std::size_t;
inline constexpr Combatant no_combatant = static_cast<Combatant>(-1);

enum class CombatController { advanced, basic, legacy };
enum class AssassinExperiment { none, opening_stealth, opening_mobility, teleport_reach };
enum class CombatEventKind {
    move, basic_attack, super, passive, damage, heal, shield, taunt, freeze, stun,
    knockback, vanish, reveal, retaliation_launch, retaliation_impact, retaliation_cancel,
    defeat, overclock, sudden_death, teleport, clone_strike, clone_relocate, barrage_ray,
    mage_launch, mage_impact, mage_cancel
};

struct TacticalWeights {
    TargetPreferences targeting{};
    double assistance = 0.5;
    double kite = 0.5;
    double super_patience = 0.5;
};

struct CombatOverrides {
    std::optional<double> max_hp, hp, attack, defense;
    std::optional<int> energy, attacks, incoming_attacks, speed_stacks, opening_vanish, facing,
        initial_action_cooldown, attack_interval;
    bool allow_move = true;
    bool allow_basic = true;
    bool allow_super = true;
};

struct Deployment {
    std::string id;
    Side side = Side::player;
    UnitClass unit_class = UnitClass::knight;
    int tier = 1;
    domain::Hex position{};
    CombatOverrides overrides{};
    // Supply the precomputed reference roster order when replaying IDs sorted
    // by a client locale. All deployments must provide distinct ranks.
    std::optional<std::size_t> iteration_order;
};

struct BaseCombatStats {
    double hp, attack, defense, attack_speed, move_speed;
    int range, energy;
};

[[nodiscard]] BaseCombatStats base_combat_stats(UnitClass unit_class, int tier);

struct CombatBalanceOverrides {
    std::optional<std::array<double, 2>> vanguard_thresholds, opening_stealth_seconds,
        kill_stealth_seconds, stealth_move_bonus, shadow_slash_attack;
    std::optional<int> tier_one_taunt_radius;
    std::optional<double> shadow_slash_missing_hp_fraction;
};

struct CombatOptions {
    std::uint32_t seed;
    std::array<CombatController, 2> controllers{CombatController::advanced, CombatController::advanced};
    std::array<std::array<TacticalWeights, 5>, 2> weights{};
    AssassinExperiment assassin_experiment = AssassinExperiment::none;
    CombatBalanceOverrides balance_overrides{};
    bool overclock = false;
    bool record_events = false;
    bool record_research = false;
    bool record_tactical_decisions = false;
    std::optional<int> training_tick_limit;
    int training_tail_ticks = 0;
};

struct CombatCast {
    int started_tick{};
    int duration_ticks{};
    int windup_ticks{};
    int release_ticks{};
    bool locks_basic{};
};

struct UnitCombatTelemetry {
    int supers{}, passives{}, moves{}, stationary_casts{}, death_tick{-1};
    int retaliation_launched{}, retaliation_impacts{}, retaliation_cancelled{}, reflected_kills{};
    int vanguard_mana{}, taunt_activations{}, taunt_affected{}, freeze_ticks{}, stun_ticks{}, taunt_ticks{};
    int stealth_ticks{}, kill_stealth_activations{};
    double hp_damage_taken{}, healing{}, overhealing{}, shield_absorbed{}, shield_granted_self{},
        shield_granted_allies{}, reflected_hp_damage{}, sudden_death_damage{}, shield_absorbed_for_allies{},
        ally_protection_value{}, overkill{}, vanguard_hp_lost{}, reflection_budget{}, reflection_absorbed{};
    int taunted_hits_intercepted{}, taunt_redirects{}, taunt_ticks_inflicted{},
        cc_ticks_inflicted{}, vanguard_supers{}, reflected_ranged_hits{}, first_engagement_tick{-1},
        cast_lock_ticks{}, opening_stealth_ticks{}, invisible_moves{}, post_kill_moves{}, super_kills{},
        clone_kills{}, super_relocations{}, idle_ticks{}, first_super_tick{-1}, sudden_death_cc_ticks{},
        sudden_death_frenzy_ticks{};
    double damage_before_engagement{}, reflected_damage_absorbed{}, super_damage{};
    bool accessed_backline{}, killed_by_sudden_death{};
};

struct CombatUnit {
    std::string id;
    Side side{};
    UnitClass unit_class{};
    int tier{};
    domain::Hex position{};
    double hp{}, max_hp{}, attack{}, defense{}, attack_speed{}, move_speed{}, crit_rate{};
    int range{}, energy{}, max_energy{};
    double shield{}, reflective_shield{}, reflect_pct{}, hp_loss_remainder{};
    int shield_ticks{}, reflection_ticks{}, taunt_ticks{}, freeze_ticks{}, stun_ticks{},
        attack_slow_ticks{}, move_slow_ticks{}, attacks{}, incoming_attacks{}, speed_stacks{},
        frenzy_ticks{}, opening_vanish{}, kill_vanish{}, action_cooldown{2}, move_cooldown{2},
        super_wait{}, facing{}, kills{};
    Combatant target{no_combatant}, taunter{no_combatant}, shatterer{no_combatant},
        protection_target{no_combatant}, protection_ally{no_combatant};
    Combatant freeze_source{no_combatant}, stun_source{no_combatant};
    double damage_dealt{}, damage_taken{};
    bool alive{true}, ambush{}, frenzy_used{};
    int move_lock_until{};
    domain::Hex previous_step{};
    int commitment_until{-1}, attacks_at_step{};
    std::optional<CombatCast> cast, pending_passive;
    UnitCombatTelemetry telemetry{};
};

struct CombatEvent {
    int tick;
    CombatEventKind kind;
    Combatant actor, target;
    domain::Hex position;
    double value;
    bool critical;
    domain::Hex origin{};
    double detail{}, aux{}, hit_value{};
};

struct CombatProjectile {
    Combatant source, target;
    domain::HexPoint position;
    double damage_budget;
    int launched_tick, elapsed_ticks;
    int id{};
    domain::Hex start{};
    double absorbed{}, reflect_pct{};
};

struct CombatAssistanceScore {
    Combatant target, ally;
    double score, preference, urgency, vulnerability, contribution, intervention_cost, duplication_cost;
};

enum class CombatDecisionKind { engage, assist, prepare_taunt };

struct CombatDecision {
    int tick;
    Combatant actor, target, ally;
    CombatDecisionKind kind;
    double engagement_score;
    std::vector<CombatAssistanceScore> assistance;
};

struct BarragePreview {
    domain::Hex origin;
    Combatant aim;
    std::vector<BarrageRay> rays;
};

struct CombatTeamTelemetry {
    int forced_attacks{}, free_attacks{}, missed_executions{}, low_hp_executes{},
        assassin_backline_attacks{}, assassin_frontline_attacks{}, kite_moves{}, kite_blocked{},
        kite_missed{}, barrage_casts{}, barrage_hits{}, barrage_potential_hits{},
        cleave_casts{}, cleave_hits{}, cleave_single_target_with_cluster{}, nova_casts{}, nova_hits{},
        nova_max_cluster{}, splash_hits{}, multi_hits_taken{}, unprotected_backline_deaths{},
        cast_locked_ticks{}, move_blocked_by_cast{}, move_blocked_by_cc{}, move_blocked_by_cooldown{},
        move_blocked_by_no_path{}, hold_ticks{}, sudden_death_deaths{};
    double unused_shield_expired{}, sudden_death_damage{};
};

struct CombatResult {
    Side winner;
    int ticks;
    std::array<int, 2> survivors;
    std::array<double, 2> remaining_hp_fraction;
    std::array<double, 2> damage_dealt;
    std::array<domain::FitnessSide, 2> fitness;
    std::array<CombatTeamTelemetry, 2> telemetry;
};

// A battle owns all mutable state and RNG. Headless and incremental clients
// advance the same tick loop. Events contain mechanics only.
class CombatBattle {
public:
    CombatBattle(std::span<const Deployment> deployments, CombatOptions options);
    ~CombatBattle();
    CombatBattle(CombatBattle&&) noexcept;
    CombatBattle& operator=(CombatBattle&&) noexcept;

    // False once no further tick can be executed.
    bool step();
    [[nodiscard]] CombatResult run();
    [[nodiscard]] CombatResult result() const;
    [[nodiscard]] bool finished() const noexcept;
    [[nodiscard]] int tick() const noexcept;
    [[nodiscard]] std::span<const CombatUnit> units() const noexcept;
    [[nodiscard]] std::span<const CombatEvent> events() const noexcept;
    [[nodiscard]] std::span<const CombatProjectile> projectiles() const noexcept;
    [[nodiscard]] std::span<const CombatDecision> decisions() const noexcept;
    [[nodiscard]] Combatant opening_target(Combatant actor);
    [[nodiscard]] std::optional<BarragePreview> preview_barrage(Combatant actor);
    void load_preview_units(std::span<const CombatUnit> units);

private:
    struct State;
    std::unique_ptr<State> state_;
};

} // namespace mnm::magic_machines
