#include "mnm/magic_machines/combat.hpp"

#include <algorithm>
#include <chrono>
#include <iomanip>
#include <iostream>
#include <stdexcept>
#include <string_view>

namespace {

using namespace mnm::magic_machines;

struct Scenario {
    CombatOptions options;
    std::vector<Deployment> formation;
};

template<class T>
std::optional<T> read_override() {
    T value{};
    if (!(std::cin >> value)) throw std::runtime_error{"invalid override in combat scenario"};
    return value >= 0 ? std::optional{value} : std::nullopt;
}

std::optional<std::array<double, 2>> read_pair() {
    const auto first = read_override<double>();
    const auto second = read_override<double>();
    if (first && second) return std::array{*first, *second};
    return std::nullopt;
}

Scenario read_scenario() {
    Scenario scenario{};
    int left{}, right{}, experiment{}, max_ticks{};
    std::size_t count{};
    auto& options = scenario.options;
    std::cin >> options.seed >> options.overclock >> left >> right >> experiment >> max_ticks >> options.training_tail_ticks >> count;
    if (!std::cin || count > 70) throw std::runtime_error{"invalid combat scenario header"};
    options.controllers = {static_cast<CombatController>(left), static_cast<CombatController>(right)};
    options.assassin_experiment = static_cast<AssassinExperiment>(experiment);
    if (max_ticks > 0) options.training_tick_limit = max_ticks;
    for (auto& profile : options.weights) {
        for (auto& weight : profile) {
            std::cin >> weight.targeting.primary >> weight.targeting.secondary >> weight.assistance >> weight.kite >> weight.super_patience;
        }
    }
    auto& balance = options.balance_overrides;
    balance.vanguard_thresholds = read_pair();
    balance.opening_stealth_seconds = read_pair();
    balance.kill_stealth_seconds = read_pair();
    balance.stealth_move_bonus = read_pair();
    balance.shadow_slash_attack = read_pair();
    balance.tier_one_taunt_radius = read_override<int>();
    balance.shadow_slash_missing_hp_fraction = read_override<double>();
    for (std::size_t i = 0; i < count; ++i) {
        auto& unit = scenario.formation.emplace_back();
        int side{}, type{};
        std::cin >> std::quoted(unit.id) >> side >> type >> unit.tier >> unit.position.q >> unit.position.r;
        unit.iteration_order = read_override<std::size_t>();
        unit.side = static_cast<Side>(side);
        unit.unit_class = static_cast<UnitClass>(type);
        auto& ov = unit.overrides;
        ov.max_hp = read_override<double>();
        ov.hp = read_override<double>();
        ov.attack = read_override<double>();
        ov.defense = read_override<double>();
        ov.energy = read_override<int>();
        ov.attacks = read_override<int>();
        ov.incoming_attacks = read_override<int>();
        ov.speed_stacks = read_override<int>();
        ov.opening_vanish = read_override<int>();
        ov.facing = read_override<int>();
        ov.initial_action_cooldown = read_override<int>();
        ov.attack_interval = read_override<int>();
        std::cin >> ov.allow_move >> ov.allow_basic >> ov.allow_super;
    }
    if (!std::cin) throw std::runtime_error{"incomplete combat scenario"};
    return scenario;
}

int wire_id(Combatant id) { return id == no_combatant ? -1 : static_cast<int>(id); }

template<class... Fields>
void row(char type, Fields... fields) {
    std::cout << type;
    ((std::cout << ' ' << fields), ...);
    std::cout << '\n';
}

void snapshot(const CombatBattle& battle) {
    int index = 0;
    for (const auto& u : battle.units()) {
        row('T', battle.tick(), index++, u.position.q, u.position.r, u.hp, u.max_hp,
            u.attack, u.defense, u.attack_speed, u.move_speed, u.range, u.crit_rate, u.energy, u.max_energy,
            u.shield, u.reflective_shield, u.reflect_pct, u.shield_ticks, u.reflection_ticks,
            u.taunt_ticks, u.freeze_ticks, u.stun_ticks, u.attack_slow_ticks, u.move_slow_ticks,
            u.attacks, u.incoming_attacks, u.speed_stacks, u.frenzy_ticks, u.opening_vanish, u.kill_vanish,
            u.action_cooldown, u.move_cooldown, u.super_wait, u.facing, wire_id(u.target),
            wire_id(u.taunter), wire_id(u.protection_target), wire_id(u.protection_ally),
            u.alive, u.ambush, u.frenzy_used, u.kills, u.damage_dealt, u.damage_taken, u.hp_loss_remainder,
            u.cast ? u.cast->started_tick : -1, u.cast ? u.cast->duration_ticks : 0,
            u.cast && u.cast->locks_basic);
    }
    for (const auto& projectile : battle.projectiles()) {
        row('P', battle.tick(), projectile.source, projectile.target, projectile.position.x, projectile.position.y,
            projectile.damage_budget, projectile.launched_tick, projectile.elapsed_ticks);
    }
}

bool same_unit(const CombatUnit& a, const CombatUnit& b) {
    return a.position == b.position && a.hp == b.hp && a.shield == b.shield && a.damage_dealt == b.damage_dealt &&
        a.energy == b.energy && a.target == b.target && a.attacks == b.attacks && a.alive == b.alive &&
        a.telemetry.supers == b.telemetry.supers && a.telemetry.death_tick == b.telemetry.death_tick;
}

void compare_modes(const Scenario& scenario, const CombatBattle& stepped, const CombatResult& expected) {
    CombatBattle headless(scenario.formation, scenario.options);
    const auto actual = headless.run();
    if (expected.winner != actual.winner || expected.ticks != actual.ticks ||
        expected.remaining_hp_fraction != actual.remaining_hp_fraction || expected.damage_dealt != actual.damage_dealt ||
        expected.survivors != actual.survivors || !std::ranges::equal(stepped.units(), headless.units(), same_unit) ||
        !headless.events().empty() || !headless.decisions().empty()) {
        throw std::runtime_error{"native incremental and headless modes diverged"};
    }
}

void trace(Scenario scenario) {
    auto live_options = scenario.options;
    live_options.record_events = true;
    live_options.record_research = true;
    live_options.record_tactical_decisions = true;
    scenario.options.record_research = true;
    CombatBattle battle(scenario.formation, live_options);
    snapshot(battle);
    while (battle.step()) snapshot(battle);
    const auto result = battle.result();
    compare_modes(scenario, battle, result);
    row('R', static_cast<int>(result.winner), result.ticks, result.survivors[0], result.survivors[1],
        result.remaining_hp_fraction[0], result.remaining_hp_fraction[1], result.damage_dealt[0], result.damage_dealt[1]);
    for (const auto& side : result.fitness) {
        row('F', side.initial_hp, side.remaining_hp, side.max_initial_unit_hp, side.max_remaining_unit_hp,
            side.initial_count, side.alive_count);
    }
    for (const auto& u : battle.units()) {
        const auto& t = u.telemetry;
        row('U', t.supers, t.passives, u.kills, t.hp_damage_taken, t.healing, t.overhealing, t.shield_absorbed,
            t.shield_granted_self, t.shield_granted_allies, t.retaliation_launched, t.retaliation_impacts,
            t.retaliation_cancelled, t.reflected_kills, t.reflected_hp_damage, t.vanguard_mana, t.taunt_activations,
            t.taunt_affected, t.stationary_casts, t.sudden_death_damage, t.kill_stealth_activations,
            t.shield_absorbed_for_allies, t.ally_protection_value, t.overkill, t.vanguard_hp_lost,
            t.reflection_budget, t.reflection_absorbed, t.taunted_hits_intercepted, t.taunt_redirects,
            t.taunt_ticks_inflicted * combat_tick_ms, t.vanguard_supers, t.reflected_ranged_hits,
            t.first_engagement_tick < 0 ? -1 : t.first_engagement_tick * combat_tick_ms,
            t.stealth_ticks * combat_tick_ms, t.death_tick < 0 ? -1 : t.death_tick * combat_tick_ms,
            t.cc_ticks_inflicted * combat_tick_ms, t.cast_lock_ticks * combat_tick_ms,
            t.opening_stealth_ticks * combat_tick_ms, t.invisible_moves, t.post_kill_moves,
            t.super_kills, t.clone_kills, t.super_relocations, t.idle_ticks * combat_tick_ms, t.moves,
            t.first_super_tick < 0 ? -1 : t.first_super_tick * combat_tick_ms,
            t.sudden_death_cc_ticks * combat_tick_ms, t.sudden_death_frenzy_ticks * combat_tick_ms,
            t.damage_before_engagement, t.reflected_damage_absorbed, t.super_damage, t.accessed_backline,
            t.killed_by_sudden_death);
    }
    for (const auto& team : result.telemetry) {
        row('A', team.forced_attacks, team.free_attacks, team.missed_executions, team.low_hp_executes,
            team.assassin_backline_attacks, team.assassin_frontline_attacks, team.kite_moves, team.kite_blocked,
            team.kite_missed, team.barrage_casts, team.barrage_hits, team.barrage_potential_hits, team.cleave_casts,
            team.cleave_hits, team.cleave_single_target_with_cluster, team.nova_casts, team.nova_hits,
            team.nova_max_cluster, team.splash_hits, team.multi_hits_taken, team.unprotected_backline_deaths,
            team.cast_locked_ticks, team.move_blocked_by_cast, team.move_blocked_by_cc, team.move_blocked_by_cooldown,
            team.move_blocked_by_no_path, team.hold_ticks, team.unused_shield_expired,
            team.sudden_death_deaths, team.sudden_death_damage);
    }
    for (const auto& event : battle.events()) {
        if (event.kind == CombatEventKind::defeat) {
            row('K', event.tick, wire_id(event.actor), wire_id(event.target));
        }
    }
    for (const auto& decision : battle.decisions()) {
        row('D', decision.tick, decision.actor, wire_id(decision.target), wire_id(decision.ally),
            static_cast<int>(decision.kind), decision.engagement_score, decision.assistance.size());
        for (const auto& score : decision.assistance) {
            row('S', score.target, score.ally, score.score, score.preference, score.urgency, score.vulnerability,
                score.contribution, score.intervention_cost, score.duplication_cost);
        }
    }
    row('X');
}

void benchmark(const std::vector<Scenario>& scenarios, int repetitions) {
    using Clock = std::chrono::steady_clock;
    for (const auto& scenario : scenarios) {
        CombatBattle battle(scenario.formation, scenario.options);
        static_cast<void>(battle.run());
    }
    for (int sample = 0; sample < 5; ++sample) {
        std::uint64_t ticks = 0;
        const auto start = Clock::now();
        for (int i = 0; i < repetitions; ++i) {
            for (const auto& scenario : scenarios) {
                CombatBattle battle(scenario.formation, scenario.options);
                ticks += static_cast<std::uint64_t>(battle.run().ticks);
            }
        }
        const auto seconds = std::chrono::duration<double>(Clock::now() - start).count();
        row('B', scenarios.size() * static_cast<std::size_t>(repetitions), seconds, ticks);
    }
}

} // namespace

int main(int argc, char* argv[]) {
    try {
        std::ios::sync_with_stdio(false);
        std::cout << std::setprecision(17);
        std::string_view mode = argc > 1 ? argv[1] : "";
        std::size_t count{};
        if (!(std::cin >> count) || !count) throw std::runtime_error{"expected the combat scenario count"};
        std::vector<Scenario> scenarios;
        for (std::size_t i = 0; i < count; ++i) scenarios.push_back(read_scenario());
        if (mode == "--bench" && argc == 3) {
            const auto repetitions = std::stoi(argv[2]);
            if (repetitions < 1) throw std::runtime_error{"expected a positive benchmark repetition count"};
            benchmark(scenarios, repetitions);
        } else if (mode.empty()) {
            for (auto& scenario : scenarios) trace(std::move(scenario));
        } else {
            throw std::runtime_error{"expected no arguments or --bench repetitions"};
        }
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
