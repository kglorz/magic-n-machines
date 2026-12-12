#include "bridge.hpp"

#include <emscripten/bind.h>

#include <algorithm>
#include <map>

namespace mnm::browser {
namespace {

std::map<std::string, unsigned> operations;

val write_hex(domain::Hex cell) {
    auto object = val::object();
    object.set("q", cell.q);
    object.set("r", cell.r);
    return object;
}

CombatOverrides training(const val& data) {
    CombatOverrides result;
    result.max_hp = optional<double>(data, "maxHp");
    result.hp = optional<double>(data, "hp");
    result.attack = optional<double>(data, "atk");
    result.defense = optional<double>(data, "def");
    result.energy = optional<int>(data, "energy");
    result.attacks = optional<int>(data, "attackCount");
    result.incoming_attacks = optional<int>(data, "incomingAttackCount");
    result.speed_stacks = optional<int>(data, "atkSpeedStacks");
    result.opening_vanish = optional<int>(data, "initialVanishTicks");
    result.facing = optional<int>(data, "facingDir");
    result.initial_action_cooldown = optional<int>(data, "initialActionCooldownTicks");
    result.attack_interval = optional<int>(data, "basicAttackIntervalTicks");
    result.allow_move = read(data, "allowMove", true);
    result.allow_basic = read(data, "allowBasicAttack", true);
    result.allow_super = read(data, "allowSuper", true);
    return result;
}

} // namespace

Army read_army(const val& data, Side side, const val& overrides) {
    return list<Deployment>(data, [&](const val& unit) {
        Deployment item;
        item.id = read(unit, "id", std::string{});
        item.side = side;
        item.unit_class = parse_enum(field(unit, "classId"), class_names, UnitClass::knight);
        item.tier = read(unit, "tier", 1);
        item.position = {read(unit, "q", 0), read(unit, "r", 0)};
        item.iteration_order = optional<std::size_t>(unit, "iterationOrder");
        if (present(overrides)) item.overrides = training(overrides[item.id]);
        return item;
    });
}

val write_army(const Army& army) {
    return array(army, [](const auto& unit) {
        auto object = write_hex(unit.position);
        object.set("id", unit.id);
        object.set("classId", class_names[index(unit.unit_class)]);
        object.set("tier", unit.tier);
        return object;
    });
}

TacticalProfile read_profile(const val& input) {
    TacticalProfile result;
    result.schema = read(input, "schemaVersion", 3);
    for (std::size_t i = 0; i < class_names.size(); ++i) {
        auto& weights = result.classes[i];
        const auto item = field(input, class_names[i]);
        weights.targeting.primary = read(item, primary_names[i], 0.5);
        auto& secondary = i >= 3 ? weights.kite : weights.targeting.secondary;
        secondary = read(item, secondary_names[i], 0.5);
        weights.super_patience = read(item, patience_names[i], 0.5);
        weights.assistance = result.schema == 2 ? 0.5 : read(item, "w_assistance", 0.5);
    }
    return result;
}

val write_profile(const TacticalProfile& profile) {
    auto result = val::object();
    result.set("schemaVersion", profile.schema);
    for (std::size_t i = 0; i < class_names.size(); ++i) {
        const auto& weights = profile.classes[i];
        auto item = val::object();
        item.set(primary_names[i], weights.targeting.primary);
        item.set(secondary_names[i], i >= 3 ? weights.kite : weights.targeting.secondary);
        item.set(patience_names[i], weights.super_patience);
        if (profile.schema != 2 && i != 0) item.set("w_assistance", weights.assistance);
        result.set(class_names[i], item);
    }
    return result;
}

TacticalApplication read_application(const val& value) {
    const auto sides = field(value, "applyTo");
    return {read(value, "enabled", true), {read(sides, "player", true), read(sides, "ai", true)}};
}

val write_application(TacticalApplication application) {
    auto result = val::object();
    auto sides = val::object();
    sides.set("player", application.apply[0]);
    sides.set("ai", application.apply[1]);
    result.set("enabled", application.enabled);
    result.set("applyTo", sides);
    return result;
}

Controllers read_controllers(const val& value) {
    return {parse_enum(field(value, "player"), controller_names, CombatController::advanced),
        parse_enum(field(value, "ai"), controller_names, CombatController::advanced)};
}

val write_controllers(Controllers controllers) {
    auto result = val::object();
    for (std::size_t i = 0; i < controllers.size(); ++i) result.set(team_names[i], controller_names[index(controllers[i])]);
    return result;
}

val write_score(domain::BattleScore score) {
    auto result = val::object();
    result.set("fitness", score.fitness);
    result.set("hpMargin", score.hp_margin);
    result.set("survivalMargin", score.survival_margin);
    result.set("unitMargin", score.unit_margin);
    result.set("won", score.won);
    return result;
}

SearchLimits read_limits(const val& options) {
    SearchLimits limits;
    limits.deterministic = read(options, "deterministicSearch", false);
    const auto battles = optional<double>(options, "maxBattles");
    if (battles && std::isfinite(*battles)) {
        limits.max_battles = static_cast<std::size_t>(std::clamp(*battles, 0.0,
            static_cast<double>(std::numeric_limits<std::size_t>::max())));
    }
    const auto milliseconds = optional<double>(options, "deadlineMs");
    if (milliseconds && std::isfinite(*milliseconds)) {
        limits.deadline = SearchLimits::Clock::now() + std::chrono::duration_cast<SearchLimits::Clock::duration>(
            std::chrono::duration<double, std::milli>(*milliseconds));
    }
    return limits;
}

void count_operation(const char* name) { ++operations[name]; }

val diagnostics() {
    auto result = val::object();
    result.set("abi", abi_version);
    result.set("rulesVersion", combat_rules_version);
    result.set("battlefieldVersion", battlefield_version);
#ifdef __EMSCRIPTEN_PTHREADS__
    result.set("mode", "threads");
#else
    result.set("mode", "single");
#endif
    auto backends = val::object();
    auto counts = val::object();
    for (const auto* name : {"ga", "pso", "combat", "fitness", "epoch"}) backends.set(name, "cpp-wasm");
    for (const auto& [name, count] : operations) counts.set(name, count);
    result.set("backends", backends);
    result.set("calls", counts);
    return result;
}

} // namespace mnm::browser

EMSCRIPTEN_BINDINGS(mnm_browser) {
    using namespace mnm::browser;
    emscripten::function("diagnostics", &diagnostics);
    emscripten::function("runGA", &run_ga);
    emscripten::function("runPSO", &run_pso);
    emscripten::function("reviewEpoch", &review_epoch);
    emscripten::function("importIntelligence", &import_intelligence);
    emscripten::function("exportIntelligence", &export_intelligence);
    emscripten::function("tacticalProfile", &get_tactical_profile);
    emscripten::function("simulate", &simulate);
    emscripten::function("simulateBatch", &simulate_batch);
    emscripten::function("preview", &preview);
    emscripten::class_<LiveBattle>("LiveBattle")
        .constructor<const val&>()
        .function("advance", &LiveBattle::advance)
        .function("events", &LiveBattle::events)
        .function("result", &LiveBattle::result)
        .function("cancel", &LiveBattle::cancel);
}
