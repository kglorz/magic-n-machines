#include "bridge.hpp"

#include <emscripten/val.h>
#include <algorithm>
#include <exception>
#ifdef __EMSCRIPTEN_PTHREADS__
#include <emscripten/threading.h>
#include <thread>
#endif

namespace mnm::browser {
namespace {

struct Request {
    Army units;
    CombatOptions settings{};
    std::string faction;
    bool snapshots{}, logs{}, telemetry{};
};

std::optional<std::array<double, 2>> option_pair(const val& config, const char* key) {
    const auto value = field(config, key);
    if (length(value) != 2) return std::nullopt;
    return std::array{value[0U].as<double>(), value[1U].as<double>()};
}

Request read_request(const val& input) {
    Request result;
    auto& options = result.settings;
    options.seed = read(input, "seed", std::uint32_t{});
    options.controllers = read_controllers(field(input, "controllers"));
    options.weights = {read_profile(field(input, "playerWeights")).classes, read_profile(field(input, "aiWeights")).classes};
    options.overclock = read(input, "isOverclock", false);
    constexpr std::array experiments{"none", "opening-stealth", "opening-mobility", "teleport-reach"};
    options.assassin_experiment = parse_enum(field(input, "assassinExperiment"), experiments, AssassinExperiment::none);
    const auto overrides = field(input, "balanceOverrides");
    auto& b = options.balance_overrides;
    b.vanguard_thresholds = option_pair(overrides, "vanguardThresholds");
    b.opening_stealth_seconds = option_pair(overrides, "assassinOpenStealthSec");
    b.kill_stealth_seconds = option_pair(overrides, "assassinKillStealthSec");
    b.stealth_move_bonus = option_pair(overrides, "assassinStealthMovePct");
    b.shadow_slash_attack = option_pair(overrides, "assassinSuperRaw");
    b.tier_one_taunt_radius = optional<int>(overrides, "knightProvocationRadiusT1");
    b.shadow_slash_missing_hp_fraction = optional<double>(overrides, "assassinSuperMissingHpPct");
    const auto demo = field(input, "trainingDemo");
    const auto unit_overrides = field(demo, "unitOverrides");
    options.training_tick_limit = optional<int>(demo, "maxTicks");
    options.training_tail_ticks = read(demo, "tailTicksAfterTeamWipe", 0);
    result.units = read_army(field(input, "playerFormation"), Side::player, unit_overrides);
    auto opponents = read_army(field(input, "aiFormation"), Side::opponent, unit_overrides);
    result.units.insert(result.units.end(), std::make_move_iterator(opponents.begin()), std::make_move_iterator(opponents.end()));
    result.faction = read(input, "playerFaction", std::string("magic"));
    result.snapshots = read(input, "recordSnapshots", false);
    result.logs = read(input, "recordLogs", false);
    result.telemetry = read(input, "recordTelemetry", true);
    options.record_research = result.telemetry && read(input, "recordResearch", false);
    options.record_events = result.snapshots || result.logs || read(input, "recordEvents", false);
    options.record_tactical_decisions = read(input, "recordTacticalDecisions", false);
    return result;
}

constexpr int end_of_normal_combat = 600;
int wire(Combatant id) { return id == no_combatant ? -1 : static_cast<int>(id); }

template<class... Fields>
void push(std::vector<double>& output, Fields... values) { (output.push_back(static_cast<double>(values)), ...); }

val copy_buffer(std::span<const double> values) {
    if (values.empty()) return val::global("Float64Array").new_(0);
    return val(emscripten::typed_memory_view(values.size(), values.data())).call<val>("slice");
}

void pack_unit(std::vector<double>& out, const CombatUnit& unit) {
    push(out, unit.position.q, unit.position.r, unit.hp, unit.energy, unit.shield, unit.shield_ticks,
        unit.reflective_shield, unit.reflect_pct, unit.reflection_ticks, unit.taunt_ticks, wire(unit.taunter),
        unit.freeze_ticks, unit.stun_ticks, unit.attack_slow_ticks, unit.move_slow_ticks, unit.attacks,
        unit.incoming_attacks, unit.speed_stacks, unit.hp_loss_remainder, unit.frenzy_ticks, unit.frenzy_used,
        unit.opening_vanish, unit.kill_vanish, unit.ambush, unit.action_cooldown, unit.move_cooldown,
        unit.super_wait, unit.facing, wire(unit.target), unit.alive, unit.kills, unit.damage_dealt,
        unit.damage_taken, wire(unit.protection_target), wire(unit.protection_ally), wire(unit.freeze_source),
        unit.cast ? unit.cast->started_tick : -1, unit.cast ? unit.cast->duration_ticks : 0,
        unit.cast ? unit.cast->windup_ticks : 0, unit.cast ? unit.cast->release_ticks : 0,
        unit.cast && unit.cast->locks_basic);
}

void pack_frame(std::vector<double>& out, const CombatBattle& battle) {
    push(out, battle.tick());
    for (const auto& unit : battle.units()) pack_unit(out, unit);
    const auto projectiles = battle.projectiles();
    push(out, projectiles.size());
    for (const auto& p : projectiles) {
        push(out, wire(p.source), wire(p.target), p.position.x, p.position.y, p.damage_budget, p.launched_tick, p.elapsed_ticks,
            p.id, p.start.q, p.start.r, p.absorbed, p.reflect_pct);
    }
}

val packed_events(std::span<const CombatEvent> events) {
    std::vector<double> out;
    out.reserve(events.size() * 13);
    for (const auto& e : events) push(out, e.tick, index(e.kind), wire(e.actor), wire(e.target), e.position.q,
        e.position.r, e.value, e.critical, e.origin.q, e.origin.r, e.detail, e.aux, e.hit_value);
    return copy_buffer(out);
}

val roster(std::span<const CombatUnit> units) {
    return array(units, [](const CombatUnit& unit) {
        auto x = val::object();
        x.set("id", unit.id);
        x.set("team", team_names[index(unit.side)]);
        x.set("classId", class_names[index(unit.unit_class)]);
        x.set("tier", unit.tier);
        x.set("maxHp", unit.max_hp);
        x.set("atk", unit.attack);
        x.set("def", unit.defense);
        x.set("baseAtkSpeed", unit.attack_speed);
        x.set("moveSpeed", unit.move_speed);
        x.set("range", unit.range);
        x.set("critRate", unit.crit_rate);
        x.set("maxEnergy", unit.max_energy);
        return x;
    });
}

val fitness_side(const domain::FitnessSide& side) {
    auto x = val::object();
    x.set("initialHp", side.initial_hp);
    x.set("remainingHp", side.remaining_hp);
    x.set("maxInitialUnitHp", side.max_initial_unit_hp);
    x.set("maxRemainingUnitHp", side.max_remaining_unit_hp);
    x.set("initialCount", side.initial_count);
    x.set("aliveCount", side.alive_count);
    return x;
}

val write_unit_telemetry(const CombatUnit& u, int tick, bool research) {
    auto x = val::object();
    const auto& t = u.telemetry;
    x.set("id", u.id);
    x.set("team", team_names[index(u.side)]);
    x.set("classId", class_names[index(u.unit_class)]);
    x.set("tier", u.tier);
    x.set("actualDamageDealt", u.damage_dealt);
    x.set("actualDamageTaken", t.hp_damage_taken);
    x.set("overkillDealt", t.overkill);
    x.set("healingDone", t.healing);
    x.set("overhealing", t.overhealing);
    x.set("shieldGrantedSelf", t.shield_granted_self);
    x.set("shieldGrantedAllies", t.shield_granted_allies);
    x.set("shieldAbsorbed", t.shield_absorbed);
    x.set("shieldAbsorbedForAllies", t.shield_absorbed_for_allies);
    x.set("allyProtectionValue", t.ally_protection_value);
    x.set("tauntedHitsIntercepted", t.taunted_hits_intercepted);
    x.set("kills", u.kills);
    x.set("supersCast", t.supers);
    x.set("passiveActivations", t.passives);
    x.set("ccInflictedMs", t.cc_ticks_inflicted * combat_tick_ms);
    x.set("basicAttacks", u.attacks);
    x.set("survivedMs", (t.death_tick < 0 ? tick : t.death_tick) * combat_tick_ms);
    x.set("diedAtMs", t.death_tick < 0 ? val::null() : val(t.death_tick * combat_tick_ms));
    x.set("finalHp", u.hp);
    x.set("maxHp", u.max_hp);
    x.set("survived", u.alive);
    x.set("suddenDeathDamageTaken", t.sudden_death_damage);
    x.set("killedBySuddenDeath", t.killed_by_sudden_death);
    x.set("castLockMs", t.cast_lock_ticks * combat_tick_ms);
    x.set("stationaryCasts", t.stationary_casts);
    x.set("vanguardHpLost", t.vanguard_hp_lost);
    x.set("vanguardManaGained", t.vanguard_mana);
    x.set("vanguardSuperCasts", t.vanguard_supers);
    x.set("tauntActivations", t.taunt_activations);
    x.set("tauntAffectedEnemies", t.taunt_affected);
    x.set("tauntTotalDurationMs", t.taunt_ticks_inflicted * combat_tick_ms);
    x.set("tauntRedirects", t.taunt_redirects);
    x.set("openingStealthMs", t.opening_stealth_ticks * combat_tick_ms);
    x.set("killStealthActivations", t.kill_stealth_activations);
    x.set("invisibleHexesMoved", t.invisible_moves);
    x.set("totalStealthMs", t.stealth_ticks * combat_tick_ms);
    x.set("firstEngagementMs", t.first_engagement_tick < 0 ? val::null() : val(t.first_engagement_tick * combat_tick_ms));
    x.set("accessedBackline", t.accessed_backline);
    x.set("damageTakenBeforeEngagement", t.damage_before_engagement);
    x.set("superDamageDealt", t.super_damage);
    x.set("superKills", t.super_kills);
    x.set("cloneKills", t.clone_kills);
    x.set("superRelocations", t.super_relocations);
    x.set("postKillMoves", t.post_kill_moves);
    x.set("eligibleRangedAttacksAbsorbed", t.reflected_ranged_hits);
    x.set("eligibleShieldAbsorbed", t.reflection_absorbed);
    x.set("reflectionDamageBudget", t.reflection_budget);
    x.set("retaliationProjectilesLaunched", t.retaliation_launched);
    x.set("retaliationImpacts", t.retaliation_impacts);
    x.set("retaliationCancelled", t.retaliation_cancelled);
    x.set("reflectedDamageAbsorbedByShields", t.reflected_damage_absorbed);
    x.set("reflectedHpDamageDealt", t.reflected_hp_damage);
    x.set("reflectedKills", t.reflected_kills);
    if (research) {
        if (t.first_super_tick >= 0) x.set("firstSuperMs", t.first_super_tick * combat_tick_ms);
        x.set("ccReceivedMs", t.sudden_death_cc_ticks * combat_tick_ms);
        x.set("frenzyMs", t.sudden_death_frenzy_ticks * combat_tick_ms);
        x.set("voluntaryMoves", t.moves);
        x.set("idleMs", t.idle_ticks * combat_tick_ms);
    }
    return x;
}

val write_tactical(const CombatTeamTelemetry& t) {
    auto x = val::object();
    x.set("attacksForcedByTaunt", t.forced_attacks);
    x.set("freeTargetAttacks", t.free_attacks);
    x.set("missedExecutions", t.missed_executions);
    x.set("lowHpExecutes", t.low_hp_executes);
    x.set("assassinBacklineAttacks", t.assassin_backline_attacks);
    x.set("assassinFrontlineAttacks", t.assassin_frontline_attacks);
    x.set("rangedKiteMoves", t.kite_moves);
    x.set("rangedKiteBlocked", t.kite_blocked);
    x.set("rangedKiteOpportunitiesMissed", t.kite_missed);
    x.set("rangedMeleeHitsWhileAbleToKite", 0);
    x.set("barrageCasts", t.barrage_casts);
    x.set("barrageTotalHits", t.barrage_hits);
    x.set("barragePotentialHits", t.barrage_potential_hits);
    x.set("cleaveCasts", t.cleave_casts);
    x.set("cleaveTotalTargetsHit", t.cleave_hits);
    x.set("cleaveSingleTargetCastsWhenClusterAvailable", t.cleave_single_target_with_cluster);
    x.set("pillarCasts", t.nova_casts);
    x.set("pillarTotalTargetsHit", t.nova_hits);
    x.set("pillarMaxClusterAvailable", t.nova_max_cluster);
    x.set("mageSplashHits", t.splash_hits);
    x.set("unusedShieldExpired", t.unused_shield_expired);
    x.set("aoeMultiHitsTaken", t.multi_hits_taken);
    x.set("backlineDeathsWithoutProtection", t.unprotected_backline_deaths);
    x.set("castLockedTicks", t.cast_locked_ticks);
    x.set("moveBlockedByCastLock", t.move_blocked_by_cast);
    x.set("moveBlockedByCc", t.move_blocked_by_cc);
    x.set("moveBlockedByCooldown", t.move_blocked_by_cooldown);
    x.set("moveBlockedByNoPath", t.move_blocked_by_no_path);
    x.set("tacticalHoldTicks", t.hold_ticks);
    return x;
}

val write_telemetry(const CombatResult& result, std::span<const CombatUnit> units, bool research) {
    auto x = val::object();
    x.set("normalDurationMs", std::min(result.ticks, end_of_normal_combat) * combat_tick_ms);
    x.set("suddenDeathDurationMs", std::max(0, result.ticks - end_of_normal_combat) * combat_tick_ms);
    x.set("enteredSuddenDeath", result.ticks > end_of_normal_combat);
    x.set("units", array(units, [&](const auto& unit) { return write_unit_telemetry(unit, result.ticks, research); }));
    auto teams = val::object();
    auto tactics = val::object();
    auto tactical_teams = val::object();
    for (std::size_t side = 0; side < team_names.size(); ++side) {
        auto t = val::object();
        const auto label = team_names[side];
        t.set("team", label);
        t.set("survivingUnits", result.survivors[side]);
        t.set("remainingHpPct", result.remaining_hp_fraction[side]);
        t.set("actualDamageDealt", result.damage_dealt[side]);
        t.set("suddenDeathDamageTaken", result.telemetry[side].sudden_death_damage);
        t.set("suddenDeathDeaths", result.telemetry[side].sudden_death_deaths);
        int count = 0, kills = 0, supers = 0, passives = 0, cc = 0, eligible = 0,
            launched = 0, impacts = 0, cancelled = 0, reflected_kills = 0;
        double hp = 0, initial = 0, taken = 0, healing = 0, granted = 0, absorbed = 0, protection = 0,
            reflection_absorbed = 0, budget = 0, reflected_absorbed = 0, reflected_damage = 0;
        for (const auto& u : units) {
            if (index(u.side) != side) continue;
            const auto& s = u.telemetry;
            ++count;
            if (u.alive) hp += u.hp;
            initial += u.max_hp;
            taken += s.hp_damage_taken;
            healing += s.healing;
            granted += s.shield_granted_self + s.shield_granted_allies;
            absorbed += s.shield_absorbed;
            kills += u.kills;
            supers += s.supers;
            passives += s.passives;
            cc += s.cc_ticks_inflicted * combat_tick_ms;
            protection += s.ally_protection_value;
            eligible += s.reflected_ranged_hits;
            reflection_absorbed += s.reflection_absorbed;
            budget += s.reflection_budget;
            launched += s.retaliation_launched;
            impacts += s.retaliation_impacts;
            cancelled += s.retaliation_cancelled;
            reflected_absorbed += s.reflected_damage_absorbed;
            reflected_damage += s.reflected_hp_damage;
            reflected_kills += s.reflected_kills;
        }
        t.set("unitCount", count);
        t.set("remainingHp", hp);
        t.set("initialHp", std::max(1.0, initial));
        t.set("actualDamageTaken", taken);
        t.set("healingDone", healing);
        t.set("shieldGranted", granted);
        t.set("shieldAbsorbed", absorbed);
        t.set("kills", kills);
        t.set("supersCast", supers);
        t.set("passiveActivations", passives);
        t.set("ccInflictedMs", cc);
        t.set("allyProtectionValue", protection);
        t.set("eligibleRangedAttacksAbsorbed", eligible);
        t.set("eligibleShieldAbsorbed", reflection_absorbed);
        t.set("reflectionDamageBudget", budget);
        t.set("retaliationProjectilesLaunched", launched);
        t.set("retaliationImpacts", impacts);
        t.set("retaliationCancelled", cancelled);
        t.set("reflectedDamageAbsorbedByShields", reflected_absorbed);
        t.set("reflectedHpDamageDealt", reflected_damage);
        t.set("reflectedKills", reflected_kills);
        teams.set(label, t);
        tactical_teams.set(label, write_tactical(result.telemetry[side]));
    }
    tactics.set("byTeam", tactical_teams);
    x.set("teams", teams);
    x.set("tactical", tactics);
    return x;
}

val write_battle(const CombatBattle& battle, const Request& request) {
    const auto result = battle.result();
    auto x = val::object();
    x.set("battlefieldVersion", battlefield_version);
    x.set("rulesVersion", combat_rules_version);
    x.set("playerFaction", request.faction);
    x.set("winner", team_names[index(result.winner)]);
    x.set("ticks", result.ticks);
    x.set("durationMs", result.ticks * combat_tick_ms);
    x.set("seed", request.settings.seed);
    x.set("playerRemainingHpPct", result.remaining_hp_fraction[0]);
    x.set("aiRemainingHpPct", result.remaining_hp_fraction[1]);
    x.set("playerSurvivors", result.survivors[0]);
    x.set("aiSurvivors", result.survivors[1]);
    x.set("playerTotalDamage", result.damage_dealt[0]);
    x.set("aiTotalDamage", result.damage_dealt[1]);
    if (request.settings.controllers != legacy_controllers) {
        auto policy = val::object();
        policy.set("controllers", write_controllers(request.settings.controllers));
        policy.set("tacticalPolicyVersion", tactical_policy_version);
        x.set("combatPolicy", policy);
    }
    auto fitness = val::object();
    auto scores = val::object();
    for (std::size_t side = 0; side < team_names.size(); ++side) {
        fitness.set(team_names[side], fitness_side(result.fitness[side]));
        scores.set(team_names[side], write_score(domain::score_battle(result.fitness[side], result.fitness[1 - side],
            index(result.winner) == side)));
    }
    x.set("fitnessSnapshot", fitness);
    x.set("nativeFitness", scores);
    if (request.telemetry) x.set("telemetry", write_telemetry(result, battle.units(), request.settings.record_research));
    if (request.settings.record_tactical_decisions) {
        const auto unit_id = [&](Combatant id) { return id == no_combatant ? val::null() : val(battle.units()[id].id); };
        x.set("tacticalDecisions", array(battle.decisions(), [&](const auto& decision) {
            auto d = val::object();
            constexpr std::array actions{"engage", "assist", "prepare_taunt"};
            d.set("tick", decision.tick);
            d.set("unitId", unit_id(decision.actor));
            d.set("targetId", unit_id(decision.target));
            if (decision.ally != no_combatant) d.set("allyId", unit_id(decision.ally));
            d.set("action", actions[index(decision.kind)]);
            d.set("engagementScore", decision.engagement_score);
            d.set("assistance", array(decision.assistance, [&](const auto& evidence) {
                auto a = val::object();
                a.set("targetId", unit_id(evidence.target));
                a.set("allyId", unit_id(evidence.ally));
                a.set("score", evidence.score);
                a.set("preference", evidence.preference);
                a.set("urgency", evidence.urgency);
                a.set("vulnerability", evidence.vulnerability);
                a.set("contribution", evidence.contribution);
                a.set("interventionCost", evidence.intervention_cost);
                a.set("duplicationCost", evidence.duplication_cost);
                return a;
            }));
            return d;
        }));
    }
    std::vector<double> final;
    pack_frame(final, battle);
    x.set("finalFrame", copy_buffer(final));
    x.set("roster", roster(battle.units()));
    x.set("overclock", request.settings.overclock);
    x.set("unitStride", 41);
    x.set("projectileStride", 12);
    x.set("eventStride", 13);
    return x;
}

} // namespace

struct LiveBattle::State {
    Request request;
    CombatBattle battle;
    bool cancelled{}, initial_sent{};
    explicit State(Request settings) : request{std::move(settings)}, battle{request.units, request.settings} {}
};

LiveBattle::LiveBattle(const val& input) : state_{std::make_unique<State>(read_request(input))} {
    count_operation("combat");
}
LiveBattle::~LiveBattle() = default;

val LiveBattle::advance(int ticks) {
    if (ticks < 0 || ticks > 1000) throw std::range_error("invalid combat tick batch");
    if (state_->cancelled) throw std::runtime_error("combat session was cancelled");
    auto x = val::object();
    std::vector<double> out;
    if (!state_->initial_sent) {
        pack_frame(out, state_->battle);
        x.set("roster", roster(state_->battle.units()));
        state_->initial_sent = true;
    }
    for (int i = 0; i < ticks && state_->battle.step(); ++i) pack_frame(out, state_->battle);
    x.set("frames", copy_buffer(out));
    x.set("tick", state_->battle.tick());
    x.set("done", state_->battle.finished());
    x.set("eventCount", state_->battle.events().size());
    return x;
}

val LiveBattle::events(unsigned start) const {
    const auto store = state_->battle.events();
    if (start > store.size()) throw std::range_error("invalid combat event cursor");
    return packed_events(store.subspan(start));
}

val LiveBattle::result() const {
    if (!state_->battle.finished()) throw std::runtime_error("combat session has not finished");
    auto x = write_battle(state_->battle, state_->request);
    if (state_->request.settings.record_events) x.set("events", events(0));
    count_operation("fitness");
    return x;
}

void LiveBattle::cancel() { state_->cancelled = true; }

val simulate(const val& input) {
    auto request = read_request(input);
    count_operation("combat");
    CombatBattle battle(request.units, request.settings);
    std::vector<double> frames;
    if (request.snapshots) {
        pack_frame(frames, battle);
        while (battle.step()) pack_frame(frames, battle);
    } else static_cast<void>(battle.run());
    auto x = write_battle(battle, request);
    if (request.snapshots) x.set("frames", copy_buffer(frames));
    if (request.settings.record_events) x.set("events", packed_events(battle.events()));
    count_operation("fitness");
    return x;
}

val simulate_batch(const val& input) {
    auto requests = list<Request>(input, read_request);
    std::vector<std::unique_ptr<CombatBattle>> battles(requests.size());
    const auto run = [&](std::size_t start, std::size_t step) {
        for (std::size_t i = start; i < requests.size(); i += step) {
            auto& request = requests[i];
            request.settings.record_events = false;
            request.settings.record_tactical_decisions = false;
            auto battle = std::make_unique<CombatBattle>(request.units, request.settings);
            static_cast<void>(battle->run());
            battles[i] = std::move(battle);
        }
    };
#ifdef __EMSCRIPTEN_PTHREADS__
    // Main-thread browser calls cannot block on a pthread join. The worker
    // variant uses two independent simulation lanes and returns input order.
    if (requests.size() > 1 && !emscripten_is_main_browser_thread()) {
        std::exception_ptr worker_error;
        std::jthread worker([&] {
            try { run(1, 2); } catch (...) { worker_error = std::current_exception(); }
        });
        run(0, 2);
        worker.join();
        if (worker_error) std::rethrow_exception(worker_error);
        count_operation("parallelBatch");
    } else run(0, 1);
#else
    run(0, 1);
#endif
    auto result = val::array();
    for (std::size_t i = 0; i < requests.size(); ++i) {
        result.set(i, write_battle(*battles[i], requests[i]));
        count_operation("combat");
        count_operation("fitness");
    }
    return result;
}

val preview(const val& input, const std::string& id, bool barrage, const val& snapshot) {
    auto request = read_request(input);
    if (present(snapshot)) {
        const domain::Battlefield board(7, 10);
        for (std::size_t i = 0; i < request.units.size(); ++i) request.units[i].position = board.coordinate(i);
    }
    CombatBattle battle(request.units, request.settings);
    const auto find_id = [&](const std::string& label) -> Combatant {
        const auto list = battle.units();
        const auto result = std::ranges::find(list, label, &CombatUnit::id);
        return result == list.end() ? no_combatant : static_cast<Combatant>(result - list.begin());
    };
    if (present(snapshot)) {
        std::vector<CombatUnit> units(battle.units().begin(), battle.units().end());
        for (unsigned i = 0, total = length(snapshot); i < total; ++i) {
            const auto data = snapshot[i];
            const auto position = find_id(read(data, "id", std::string{}));
            if (position == no_combatant) continue;
            auto& u = units[position];
            u.position = {read(data, "q", 0), read(data, "r", 0)};
            u.alive = read(data, "alive", true);
            u.hp = read(data, "hp", u.hp);
            u.max_hp = read(data, "maxHp", u.max_hp);
            u.attack = read(data, "atk", u.attack);
            u.defense = read(data, "def", u.defense);
            u.shield = read(data, "shield", 0.0);
            u.reflective_shield = read(data, "reflectiveShield", 0.0);
            u.reflect_pct = read(data, "reflectiveShieldPct", 0.0);
            u.energy = read(data, "energy", 0);
            u.max_energy = read(data, "maxEnergy", u.max_energy);
            u.taunt_ticks = read(data, "tauntTicks", 0);
            u.taunter = find_id(read(data, "tauntSourceId", std::string{}));
            u.freeze_ticks = read(data, "freezeTicks", 0);
            u.stun_ticks = read(data, "stunTicks", 0);
            u.attacks = read(data, "attackCount", 0);
            u.incoming_attacks = read(data, "incomingAttackCount", 0);
            u.frenzy_ticks = read(data, "frenzyTicks", 0);
            u.opening_vanish = read(data, "initialVanishTicks", 0);
            u.kill_vanish = read(data, "killVanishTicks", 0);
            u.ambush = read(data, "vanishBonusReady", false);
            u.action_cooldown = read(data, "actionCooldownTicks", 2);
            u.facing = read(data, "facingDir", 0);
            u.target = find_id(read(data, "targetId", std::string{}));
            u.protection_target = find_id(read(data, "protectionTargetId", std::string{}));
            u.protection_ally = find_id(read(data, "protectionAllyId", std::string{}));
            const auto cast = field(data, "activeCast");
            if (present(cast)) u.cast = CombatCast{0, 1, 0, 0, read(cast, "locksBasicAttack", false)};
        }
        battle.load_preview_units(units);
    }
    const auto actor = find_id(id);
    if (actor == no_combatant) return val::null();
    const auto hex = [](domain::Hex cell) {
        auto value = val::object();
        value.set("q", cell.q);
        value.set("r", cell.r);
        return value;
    };
    if (barrage) {
        const auto plan = battle.preview_barrage(actor);
        if (!plan) return val::null();
        auto result = val::object();
        result.set("origin", hex(plan->origin));
        result.set("rays", array(plan->rays, [&](const BarrageRay& ray) {
            auto value = val::object();
            value.set("angle", ray.angle);
            value.set("length", ray.length);
            value.set("hexes", array(ray.hexes, hex));
            return value;
        }));
        return result;
    }
    const auto target = battle.opening_target(actor);
    if (target == no_combatant) return val::null();
    const auto& unit = battle.units()[target];
    auto result = hex(unit.position);
    result.set("id", unit.id);
    result.set("team", team_names[index(unit.side)]);
    result.set("classId", class_names[index(unit.unit_class)]);
    result.set("tier", unit.tier);
    return result;
}

} // namespace mnm::browser
