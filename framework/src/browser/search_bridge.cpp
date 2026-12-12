#include "bridge.hpp"

#include <algorithm>

namespace mnm::browser {
namespace {

template<class T>
void read_classes(const val& input, std::array<T, 5>& result) {
    for (std::size_t i = 0; i < result.size(); ++i) result[i] = read(input, class_names[i], T{});
}

template<class T, std::size_t N>
val keyed(const std::array<T, N>& values, const std::array<const char*, N>& keys) {
    auto result = val::object();
    for (std::size_t i = 0; i < N; ++i) result.set(keys[i], values[i]);
    return result;
}

BattleRecord record(const val& data) {
    BattleRecord row;
    row.epoch = read(data, "epoch", 1);
    row.year = read(data, "year", 1);
    row.seed = read(data, "seed", std::uint32_t{});
    row.battlefield = {read(data, "battleId", std::string{}), read_army(field(data, "playerFormation"), Side::player),
        read_army(field(data, "aiFormation"), Side::opponent), row.year == 5};
    row.rules = read(data, "rulesVersion", 0);
    row.geometry = read(data, "battlefieldVersion", 0);
    row.formation_geometry = read(data, "formationBattlefieldVersion", 0);
    const auto policy = field(data, "combatPolicy");
    row.tactical_policy = read(policy, "tacticalPolicyVersion", 0);
    row.controllers = present(policy) ? read_controllers(field(policy, "controllers")) : legacy_controllers;
    row.winner = parse_enum(field(data, "winner"), team_names, Side::opponent);
    row.player_hp_fraction = read(data, "playerRemainingHpPct", 0.0);
    row.opponent_hp_fraction = read(data, "aiRemainingHpPct", 0.0);
    row.player_weights = read_profile(field(data, "playerWeights"));
    const auto budget = field(data, "budget");
    row.army_capacity = optional<int>(budget, "armyCapacity");
    row.machine_valor = optional<int>(budget, "aiChips");
    if (const auto time = optional<double>(data, "recordedAt")) row.recorded_at = static_cast<std::int64_t>(*time);
    const auto tactics = field(field(field(data, "telemetry"), "tactical"), "byTeam");
    row.tactical_observed = present(tactics);
    row.infiltration_loss = read(field(tactics, "player"), "assassinBacklineAttacks", 0) > 0 &&
        read(field(tactics, "ai"), "backlineDeathsWithoutProtection", 0) > 0;
    return row;
}

void read_pattern(const val& data, StrategyPattern& result) {
    read_classes(field(data, "proportions"), result.proportions);
    read_classes(field(data, "tierInvestment"), result.tier_investment);
    read_classes(field(data, "depthByClass"), result.depth);
    read_classes(field(data, "laneByClass"), result.lane);
    result.has_lanes = present(field(data, "laneByClass"));
    const auto tiers = field(data, "tierDistribution");
    constexpr std::array names{"1", "2", "3"};
    for (std::size_t i = 0; i < names.size(); ++i) result.tier_distribution[i] = read(tiers, names[i], 0.0);
    const auto ranks = field(data, "synergyRanks");
    for (std::size_t i = 0; i < synergy_names.size(); ++i) result.synergy_ranks[i] = read(ranks, synergy_names[i], 0);
    result.synergies = list<int>(field(data, "synergies"), [](const val& value) { return parse_enum(value, synergy_names, 0); });
    result.frontline = read(data, "frontline", 0.0);
    result.ranged = read(data, "ranged", 0.0);
    result.spread = read(data, "spread", 0.0);
    result.protection = read(data, "protection", 0.0);
    result.carry = parse_enum(field(data, "carryClass"), class_names, UnitClass::knight);
}

val write_pattern(const StrategyPattern& result) {
    auto object = val::object();
    object.set("proportions", keyed(result.proportions, class_names));
    object.set("tierInvestment", keyed(result.tier_investment, class_names));
    object.set("depthByClass", keyed(result.depth, class_names));
    if (result.has_lanes) object.set("laneByClass", keyed(result.lane, class_names));
    object.set("tierDistribution", keyed(result.tier_distribution, std::array{"1", "2", "3"}));
    auto synergies = val::object();
    for (std::size_t i = 0; i < synergy_names.size(); ++i) if (result.synergy_ranks[i]) synergies.set(synergy_names[i], result.synergy_ranks[i]);
    object.set("synergyRanks", synergies);
    object.set("synergies", array(result.synergies, [](int tag) { return synergy_names[index(tag)]; }));
    object.set("frontline", result.frontline);
    object.set("ranged", result.ranged);
    object.set("spread", result.spread);
    object.set("protection", result.protection);
    object.set("carryClass", class_names[index(result.carry)]);
    return object;
}

PlayerModel read_model(const val& input) {
    PlayerModel output;
    read_pattern(input, output);
    read_classes(field(input, "appearances"), output.appearances);
    read_classes(field(input, "averageCopies"), output.average_copies);
    output.samples = read(input, "sampleCount", 0);
    output.change_rate = read(input, "compositionChangeRate", 0.0);
    output.repetition_rate = read(input, "repeatedRate", 0.0);
    output.difficult_rate = read(input, "difficultMatchupRate", 0.0);
    output.confidence = read(input, "confidence", 0.0);
    output.predictability = read(input, "predictability", 0.0);
    output.infiltration_loss_rate = optional<double>(input, "infiltrationLossRate");
    return output;
}

val write_model(const PlayerModel& model) {
    auto result = write_pattern(model);
    result.set("appearances", keyed(model.appearances, class_names));
    result.set("averageCopies", keyed(model.average_copies, class_names));
    result.set("sampleCount", model.samples);
    result.set("compositionChangeRate", model.change_rate);
    result.set("repeatedRate", model.repetition_rate);
    result.set("difficultMatchupRate", model.difficult_rate);
    result.set("confidence", model.confidence);
    result.set("predictability", model.predictability);
    set_optional(result, "infiltrationLossRate", model.infiltration_loss_rate);
    return result;
}

StrategicSummary read_summary(const val& input) {
    StrategicSummary result;
    result.samples = read(input, "samples", 0);
    result.fitness = read(input, "fitness", 0.0);
    result.win_rate = read(input, "winRate", 0.0);
    result.hp_margin = read(input, "hpMargin", 0.0);
    result.survivor_margin = read(input, "survivorMargin", 0.0);
    result.survival_margin = read(input, "survivalMargin", 0.0);
    result.sudden_death_rate = read(input, "suddenDeathRate", 0.0);
    result.duration_ms = read(input, "durationMs", 0.0);
    result.worst_fitness = read(input, "worstFitness", 0.0);
    const auto groups = field(input, "byArchetype");
    for (std::size_t i = 0; i < archetype_names.size(); ++i) {
        const auto group = field(groups, archetype_names[i]);
        if (present(group)) result.archetypes[static_cast<Archetype>(i)] =
            {read(group, "samples", 0), read(group, "fitness", 0.0), read(group, "winRate", 0.0)};
    }
    return result;
}

val write_summary(const StrategicSummary& input) {
    auto a = val::object();
    a.set("samples", input.samples);
    a.set("fitness", input.fitness);
    a.set("winRate", input.win_rate);
    a.set("hpMargin", input.hp_margin);
    a.set("survivorMargin", input.survivor_margin);
    a.set("survivalMargin", input.survival_margin);
    a.set("suddenDeathRate", input.sudden_death_rate);
    a.set("durationMs", input.duration_ms);
    a.set("worstFitness", input.worst_fitness);
    auto sub = val::object();
    for (const auto& [name, group] : input.archetypes) {
        auto value = val::object();
        value.set("samples", group.samples);
        value.set("fitness", group.fitness);
        value.set("winRate", group.win_rate);
        sub.set(archetype_names[index(name)], value);
    }
    a.set("byArchetype", sub);
    return a;
}

StrategicElite read_elite(const val& input) {
    StrategicElite elite;
    elite.id = read(input, "id", std::string{});
    elite.source_battle = read(input, "sourceBattleId", std::string{});
    elite.epoch = read(input, "sourceEpoch", 0);
    elite.year = read(input, "sourceYear", 0);
    elite.army_capacity = read(input, "armyCapacity", 0);
    elite.resource_budget = read(input, "resourceBudget", 0);
    elite.investment = read(input, "resourceInvestment", 0);
    elite.formation = read_army(field(input, "formation"), Side::opponent);
    read_pattern(field(input, "pattern"), elite.pattern);
    elite.validation = read_summary(field(input, "validation"));
    const auto archetype = [](const val& item) { return parse_enum(item, archetype_names, Archetype::balanced); };
    elite.strong_matchups = list<Archetype>(field(input, "successfulMatchupTags"), archetype);
    elite.weak_matchups = list<Archetype>(field(input, "weakMatchupTags"), archetype);
    elite.rules = read(input, "rulesVersion", 0);
    elite.geometry = read(input, "battlefieldVersion", 0);
    elite.evaluation = read(input, "evaluationVersion", std::string{});
    elite.created_at = static_cast<std::int64_t>(read(input, "createdAt", 0.0));
    elite.validated_at = static_cast<std::int64_t>(read(input, "lastValidatedAt", 0.0));
    return elite;
}

val write_elite(const StrategicElite& elite) {
    auto x = val::object();
    x.set("id", elite.id);
    x.set("sourceBattleId", elite.source_battle);
    x.set("sourceEpoch", elite.epoch);
    x.set("sourceYear", elite.year);
    x.set("armyCapacity", elite.army_capacity);
    x.set("resourceBudget", elite.resource_budget);
    x.set("resourceInvestment", elite.investment);
    x.set("formation", write_army(elite.formation));
    x.set("pattern", write_pattern(elite.pattern));
    x.set("validation", write_summary(elite.validation));
    x.set("successfulMatchupTags", array(elite.strong_matchups, [](Archetype item) { return archetype_names[index(item)]; }));
    x.set("weakMatchupTags", array(elite.weak_matchups, [](Archetype item) { return archetype_names[index(item)]; }));
    x.set("rulesVersion", elite.rules);
    x.set("battlefieldVersion", elite.geometry);
    x.set("evaluationVersion", elite.evaluation);
    x.set("createdAt", static_cast<double>(elite.created_at));
    x.set("lastValidatedAt", static_cast<double>(elite.validated_at));
    return x;
}

StrategicPolicy read_policy(const val& input) {
    if (!present(input)) return {};
    StrategicPolicy result;
    result.revision = read(input, "revision", 0);
    result.rules = read(input, "rulesVersion", 0);
    result.geometry = read(input, "battlefieldVersion", 0);
    result.tactical_policy = read(input, "tacticalPolicyVersion", 0);
    result.search_version = read(input, "searchVersion", 0);
    result.search_epoch = read(input, "searchEpoch", 1);
    result.benchmark = read(input, "benchmarkVersion", std::string{});
    result.evaluation = read(input, "evaluationVersion", std::string{});
    result.mode = parse_enum(field(input, "mode"), mode_names, LearningMode::progression);
    result.difficulty = parse_enum(field(input, "difficulty"), difficulty_names, Difficulty::normal);
    result.history_ids = read_list<std::string>(field(input, "historyIds"));
    result.archive = list<StrategicElite>(field(input, "archive"), read_elite);
    if (present(field(input, "behavior"))) result.behavior = read_model(input["behavior"]);
    return result;
}

val write_policy(const StrategicPolicy& policy) {
    auto x = val::object();
    x.set("revision", policy.revision);
    x.set("rulesVersion", policy.rules);
    x.set("battlefieldVersion", policy.geometry);
    x.set("tacticalPolicyVersion", policy.tactical_policy);
    x.set("searchVersion", policy.search_version);
    x.set("searchEpoch", policy.search_epoch);
    x.set("benchmarkVersion", policy.benchmark);
    x.set("evaluationVersion", policy.evaluation);
    x.set("mode", mode_names[index(policy.mode)]);
    x.set("difficulty", difficulty_names[index(policy.difficulty)]);
    x.set("historyIds", numbers(policy.history_ids));
    x.set("archive", array(policy.archive, write_elite));
    if (policy.behavior) x.set("behavior", write_model(*policy.behavior));
    return x;
}

TrialGroup read_group(const val& data) {
    return {read(data, "samples", 0), read(data, "wins", 0), read(data, "fitness", 0.0)};
}

val write_group(const TrialGroup& value) {
    auto x = val::object();
    x.set("samples", value.samples);
    x.set("wins", value.wins);
    x.set("fitness", value.fitness);
    return x;
}

TacticalScore read_tactical_score(const val& data) {
    TacticalScore result;
    static_cast<TrialGroup&>(result) = read_group(data);
    const auto sides = field(data, "sides");
    for (std::size_t i = 0; i < team_names.size(); ++i) result.sides[i] = read_group(field(sides, team_names[i]));
    const auto contexts = field(data, "contexts");
    if (present(contexts)) {
        const auto keys = val::global("Object").call<val>("keys", contexts);
        for (const auto& key : read_list<std::string>(keys)) result.contexts.emplace(key, read_group(contexts[key]));
    }
    return result;
}

val write_tactical_score(const TacticalScore& score) {
    auto x = write_group(score);
    auto sides = val::object();
    auto groups = val::object();
    for (std::size_t i = 0; i < team_names.size(); ++i) sides.set(team_names[i], write_group(score.sides[i]));
    for (const auto& [key, group] : score.contexts) groups.set(key, write_group(group));
    x.set("sides", sides);
    x.set("contexts", groups);
    return x;
}

TacticalValidation read_validation(const val& data) {
    TacticalValidation result;
    result.status = parse_enum(field(data, "status"), validation_names, ValidationStatus::insufficient);
    result.battles = read(data, "battles", std::size_t{});
    result.milliseconds = read(data, "milliseconds", 0.0);
    if (present(field(data, "incumbent"))) result.incumbent = read_tactical_score(data["incumbent"]);
    if (present(field(data, "challenger"))) result.challenger = read_tactical_score(data["challenger"]);
    return result;
}

val write_validation(const TacticalValidation& result) {
    auto x = val::object();
    x.set("status", validation_names[index(result.status)]);
    x.set("battles", result.battles);
    x.set("milliseconds", result.milliseconds);
    if (result.incumbent) x.set("incumbent", write_tactical_score(*result.incumbent));
    if (result.challenger) x.set("challenger", write_tactical_score(*result.challenger));
    return x;
}

TacticalMemory read_tactical_memory(const val& data) {
    if (!present(data)) return {};
    TacticalMemory memory;
    memory.version = read(data, "version", 0);
    memory.rules = read(data, "rulesVersion", 0);
    memory.geometry = read(data, "battlefieldVersion", 0);
    memory.policy = read(data, "policyVersion", 0);
    memory.incumbent = read_profile(field(data, "incumbent"));
    memory.revision = read(data, "revision", 0);
    memory.validated_epoch = read(data, "validatedEpoch", 0);
    memory.reviewed_epoch = optional<int>(data, "reviewedEpoch");
    if (present(field(data, "incumbentContext"))) memory.incumbent_context = read_list<double>(data["incumbentContext"]);
    if (present(field(data, "validation"))) memory.validation = read_validation(data["validation"]);
    memory.alternatives = list<TacticalAlternative>(field(data, "alternatives"), [](const val& item) {
        return TacticalAlternative{read_profile(field(item, "profile")), read(item, "epoch", 0),
            read_list<double>(field(item, "context")), read_validation(field(item, "validation")), read(item, "uses", 0)};
    });
    memory.migration_candidates = list<TacticalProfile>(field(data, "migrationCandidates"), read_profile);
    return memory;
}

val write_tactical_memory(const TacticalMemory& result) {
    auto x = val::object();
    x.set("version", result.version);
    x.set("rulesVersion", result.rules);
    x.set("battlefieldVersion", result.geometry);
    x.set("policyVersion", result.policy);
    x.set("incumbent", write_profile(result.incumbent));
    x.set("revision", result.revision);
    x.set("validatedEpoch", result.validated_epoch);
    set_optional(x, "reviewedEpoch", result.reviewed_epoch);
    if (result.incumbent_context) x.set("incumbentContext", numbers(*result.incumbent_context));
    if (result.validation) x.set("validation", write_validation(*result.validation));
    x.set("alternatives", array(result.alternatives, [](const TacticalAlternative& alternative) {
        auto item = val::object();
        item.set("profile", write_profile(alternative.profile));
        item.set("epoch", alternative.epoch);
        if (alternative.uses) item.set("uses", alternative.uses);
        item.set("context", numbers(alternative.context));
        item.set("validation", write_validation(alternative.validation));
        return item;
    }));
    x.set("migrationCandidates", array(result.migration_candidates, write_profile));
    return x;
}

bool interrupted(SearchStop stop) {
    return stop == SearchStop::deadline || stop == SearchStop::evaluation_budget || stop == SearchStop::cancelled;
}

val write_progress(const SearchProgress& p, bool ga) {
    auto x = val::object();
    x.set(ga ? "generation" : "iteration", p.completed);
    x.set(ga ? "totalGenerations" : "totalIterations", p.configured);
    x.set("bestFitness", p.best_fitness);
    x.set("battlesSimulated", p.battles);
    x.set("elapsedMs", p.milliseconds);
    x.set("done", p.done);
    x.set("fitnessHistory", val::array());
    if (ga) x.set("statusText", "Generation " + std::to_string(p.completed) + "/" + std::to_string(p.configured));
    return x;
}

} // namespace

val run_ga(const val& data, const val& progress) {
    GaOptions options{};
    options.seed = read(data, "seed", std::uint32_t{});
    options.epoch = read(data, "epoch", 1);
    options.year = read(data, "year", 1);
    options.space = read(data, "spaceCap", 3);
    options.valor = read(data, "valorCap", 0);
    options.search_epoch = optional<int>(data, "searchEpoch");
    options.opponent_valor = optional<int>(data, "opponentValorCap");
    options.difficulty = parse_enum(field(data, "difficulty"), difficulty_names, Difficulty::normal);
    const auto mode = field(data, "learningMode");
    if (present(mode)) options.learning_mode = parse_enum(mode, mode_names, LearningMode::baseline);
    options.machine_weights = read_profile(field(data, "aiWeights"));
    if (present(field(data, "fixedOpponentWeights"))) options.fixed_opponent_weights = read_profile(data["fixedOpponentWeights"]);
    options.controllers = read_controllers(field(data, "controllers"));
    options.history = list<BattleRecord>(field(data, "trainingHistory"), record);
    options.current_epoch = list<BattleRecord>(field(data, "currentEpochLogs"), record);
    if (present(field(data, "observedHistory"))) options.observed_history = list<BattleRecord>(data["observedHistory"], record);
    options.elites = list<StrategicElite>(field(data, "eliteStrategies"), read_elite);
    if (present(field(data, "behavior"))) options.behavior = read_model(data["behavior"]);
    options.compact = read(data, "compactSearch", false);
    options.improved_execution = read(data, "improvedExecution", true);
    options.improved_opponent_model = read(data, "improvedOpponentModel", true);
    options.limits = read_limits(data);
    if (present(progress)) options.limits.progress = [&](const auto& p) { progress(write_progress(p, true)); };
    const auto result = run_genetic_algorithm(options);
    count_operation("ga");
    if (result.battles) count_operation("fitness");
    auto x = val::object();
    x.set("formation", write_army(result.formation));
    x.set("fitness", result.fitness);
    x.set("winRate", result.win_rate);
    x.set("fitnessHistory", numbers(result.fitness_history));
    x.set("generationsRun", result.completed_generations);
    x.set("battlesSimulated", result.battles);
    x.set("elapsedMs", result.milliseconds);
    x.set("classAppearances", keyed(result.class_appearances, class_names));
    x.set("tierSum", keyed(result.tier_sum, class_names));
    x.set("candidateCount", result.finalist_evaluations);
    x.set("uniqueFormationsEvaluated", result.unique_formations);
    x.set("evaluationRequests", result.evaluation_requests);
    x.set("cacheHits", result.cache_hits);
    x.set("cacheMisses", result.battles);
    x.set("cutoffReason", interrupted(result.stop) ? "deadline" : "completed");
    auto d = val::object();
    d.set("configuredPopulation", result.configured_population);
    d.set("evaluatedInitialPopulation", result.evaluated_initial_population);
    d.set("configuredGenerations", result.configured_generations);
    d.set("averageSimulationMs", result.average_simulation_ms);
    constexpr std::array stages{"fallback", "screen", "refinement", "finalist"};
    d.set("selectionStage", stages[index(result.stage)]);
    d.set("stopReason", stop_names[index(result.stop)]);
    d.set("compositionDiversity", result.composition_diversity);
    d.set("diversity", array(result.diversity, [](const PopulationDiversity& entry) {
        auto row = val::object();
        row.set("compositions", entry.compositions);
        row.set("formations", entry.formations);
        row.set("largestComposition", entry.largest_composition);
        return row;
    }));
    d.set("duplicateRetries", result.duplicate_retries);
    d.set("mutationBoosts", result.mutation_boosts);
    d.set("randomStarts", result.random_starts);
    d.set("historicalStarts", result.historical_starts);
    d.set("eliteEvaluations", result.elite_evaluations);
    x.set("diagnostics", d);
    if (options.learning_mode && options.learning_mode != LearningMode::baseline) {
        auto intel = val::object();
        constexpr std::array sources{"search", "elite", "pattern"};
        intel.set("source", sources[index(result.source)]);
        intel.set("historicalOpponents", result.historical_opponents);
        intel.set("predictedOpponents", result.predicted_opponents);
        if (result.player_model) intel.set("predictability", result.player_model->predictability);
        if (result.observed_class) {
            intel.set("observedClass", class_names[index(*result.observed_class)]);
            if (result.player_model) intel.set("observationCount", result.player_model->samples);
        }
        x.set("intelligence", intel);
    }
    return x;
}

val run_pso(const val& data, const val& progress) {
    PsoOptions options{};
    options.seed = read(data, "seed", std::uint32_t{});
    options.battle = {"current", read_army(field(data, "playerFormation"), Side::player),
        read_army(field(data, "aiFormation"), Side::opponent), read(data, "isOverclock", false)};
    options.difficulty = parse_enum(field(data, "difficulty"), difficulty_names, Difficulty::normal);
    options.epoch = read(data, "epoch", 1);
    options.year = read(data, "year", 1);
    options.application = read_application(field(data, "application"));
    options.memory = read_tactical_memory(field(data, "memory"));
    options.history = list<BattleRecord>(field(data, "history"), record);
    options.historical_learning = read(data, "historicalLearning", true);
    options.compact = read(data, "compactSearch", false);
    options.budget_ms = optional<double>(data, "budgetMs");
    options.persistent_budget_ms = read(data, "persistentBudgetMs", 0.0);
    const auto promotion = field(data, "promotion");
    options.promotion.minimum_samples = read(promotion, "minimumSamples", options.promotion.minimum_samples);
    options.promotion.fitness_gain = read(promotion, "fitnessGain", options.promotion.fitness_gain);
    options.promotion.max_side_fitness_loss = read(promotion, "maxSideFitnessLoss", options.promotion.max_side_fitness_loss);
    options.promotion.max_context_fitness_loss = read(promotion, "maxContextFitnessLoss", options.promotion.max_context_fitness_loss);
    options.limits = read_limits(data);
    if (present(progress)) options.limits.progress = [&](const auto& p) { progress(write_progress(p, false)); };
    const auto result = run_shared_pso(options);
    count_operation("pso");
    if (result.battles) count_operation("fitness");
    auto x = val::object();
    auto d = val::object();
    constexpr std::array sources{"incumbent", "searched", "migrated", "disabled"};
    d.set("application", write_application(result.application));
    d.set("termination", stop_names[index(result.stop)]);
    d.set("profileSource", sources[index(result.source)]);
    const auto sides = static_cast<int>(options.application.apply[0]) + static_cast<int>(options.application.apply[1]);
    const auto budget = options.budget_ms.value_or((options.difficulty == Difficulty::hard ? 2000 :
        options.difficulty == Difficulty::normal ? 1000 : 750) * sides);
    d.set("budgetMs", options.limits.deterministic ? val::null() : val(budget));
    d.set("initialEvaluations", result.initial_evaluations);
    d.set("recoveries", result.recoveries);
    d.set("recoveryEvaluations", result.recovery_evaluations);
    d.set("promotionAttempts", array(result.attempts, [](const PromotionAttempt& attempt) {
        auto row = val::object();
        row.set("stage", attempt.stage);
        row.set("reason", attempt.reason);
        row.set("status", validation_names[index(attempt.validation.status)]);
        row.set("extended", attempt.extended);
        row.set("battles", attempt.validation.battles);
        if (attempt.validation.incumbent && attempt.validation.challenger) {
            row.set("samples", attempt.validation.incumbent->samples);
            row.set("gain", attempt.validation.challenger->fitness - attempt.validation.incumbent->fitness);
        }
        return row;
    }));
    d.set("completedIterations", result.completed_iterations);
    d.set("advancedSwarmIterations", result.completed_updates);
    d.set("evaluatedUpdates", result.evaluated_updates);
    d.set("candidateEvaluations", result.candidate_evaluations);
    d.set("distinctProfilesEvaluated", result.distinct_profiles);
    d.set("battles", result.battles);
    d.set("initialFitness", result.initial_fitness ? val(*result.initial_fitness) : val::null());
    d.set("bestFitness", result.best_fitness ? val(*result.best_fitness) : val::null());
    d.set("meanFitness", result.mean_fitness ? val(*result.mean_fitness) : val::null());
    d.set("diversity", result.diversity);
    d.set("stagnantIterations", result.stagnant_iterations);
    d.set("trainingMs", result.training_ms);
    d.set("validationMs", result.validation_ms);
    if (result.match_validation) d.set("matchValidation", write_validation(*result.match_validation));
    if (result.persistent_validation) d.set("persistentValidation", write_validation(*result.persistent_validation));
    if (result.migration_validation) d.set("migrationValidation", write_validation(*result.migration_validation));
    if (result.contextual_profile_accepted) d.set("contextualProfileAccepted", true);
    d.set("activeClasses", array(result.active_classes, [](UnitClass cls) { return class_names[index(cls)]; }));
    d.set("historyScenarios", result.history_scenarios);
    d.set("warmAlternatives", result.warm_alternatives);
    d.set("incumbentAge", result.incumbent_age);
    d.set("trainingSeeds", numbers(result.training_seeds));
    d.set("matchSeeds", numbers(result.match_seeds));
    d.set("persistentSeeds", numbers(result.persistent_seeds));
    x.set("shared", d);
    x.set("sharedMemory", write_tactical_memory(result.memory));
    x.set("sharedProfile", write_profile(result.profile));
    x.set("cacheHits", result.cache_hits);
    x.set("cacheMisses", result.battles);
    x.set("battlesSimulated", result.battles);
    x.set("elapsedMs", result.milliseconds);
    x.set("cutoffReason", interrupted(result.stop) ? "deadline" : result.completed_updates ? "completed" : "none");
    return x;
}

val review_epoch(const val& data) {
    EpochSearchOptions options;
    options.tactical_profile = read_profile(field(data, "tacticalProfile"));
    options.application = read_application(field(data, "tacticalApplication"));
    options.history = list<BattleRecord>(field(data, "history"), record);
    options.epoch_records = list<BattleRecord>(field(data, "epochLogs"), record);
    options.source_epoch = read(data, "sourceEpoch", 1);
    options.now = static_cast<std::int64_t>(read(data, "now", 0.0));
    options.incumbent = read_policy(field(data, "incumbent"));
    options.difficulty = parse_enum(field(data, "difficulty"), difficulty_names, Difficulty::normal);
    options.budget_ms = read(data, "budgetMs", options.budget_ms);
    options.archive_limit = read(data, "archiveLimitPerYear", options.archive_limit);
    options.limits = read_limits(data);
    const auto memory = field(data, "memory");
    if (present(memory)) {
        options.memory.emplace();
        options.memory->policy = read_policy(field(memory, "policy"));
        options.memory->pending = list<StrategicElite>(field(memory, "pendingStrategies"), read_elite);
    }
    const auto criteria = field(data, "promotionCriteria");
    options.promotion.fitness_gain = read(criteria, "fitnessGain", options.promotion.fitness_gain);
    options.promotion.minimum_samples = read(criteria, "minimumSamples", options.promotion.minimum_samples);
    options.promotion.minimum_archetype_samples = read(criteria, "minimumArchetypeSamples", options.promotion.minimum_archetype_samples);
    options.promotion.archetype_fitness_loss = read(criteria, "archetypeFitnessLoss", options.promotion.archetype_fitness_loss);
    options.promotion.archetype_win_rate_loss = read(criteria, "archetypeWinRateLoss", options.promotion.archetype_win_rate_loss);
    options.promotion.worst_fitness_loss = read(criteria, "worstFitnessLoss", options.promotion.worst_fitness_loss);
    options.promotion.survival_loss = read(criteria, "survivalLoss", options.promotion.survival_loss);
    const auto result = evaluate_epoch_strategy(options);
    count_operation("epoch");
    if (result.battles) count_operation("fitness");
    auto x = val::object();
    auto decision = val::object();
    decision.set("status", validation_names[index(result.review.decision.status)]);
    if (result.review.decision.incumbent) decision.set("incumbent", write_summary(*result.review.decision.incumbent));
    if (result.review.decision.challenger) decision.set("challenger", write_summary(*result.review.decision.challenger));
    decision.set("runtimeMs", result.review.decision.milliseconds);
    decision.set("simulations", result.review.decision.simulations);
    x.set("sourceEpoch", result.review.source_epoch);
    x.set("sourceBattleIds", numbers(result.review.source_battle_ids));
    x.set("baseRevision", options.incumbent.revision);
    x.set("sourceSeeds", array(options.epoch_records, [](const BattleRecord& row) { return val(row.seed); }));
    x.set("policy", write_policy(result.policy));
    x.set("candidateArchive", array(result.candidate_archive, write_elite));
    x.set("archiveSimulations", result.archive_battles);
    x.set("archiveEvaluated", result.review.archive_evaluated);
    x.set("archiveValidated", result.review.archive_validated);
    x.set("decision", decision);
    return x;
}

val import_intelligence(const val& data) {
    if (read(data, "abi", 0) != abi_version) throw std::invalid_argument("unsupported intelligence state ABI");
    auto x = val::object();
    x.set("abi", abi_version);
    const auto tactical = field(data, "tactical");
    x.set("tactical", write_tactical_memory(recover_tactical_memory(read_tactical_memory(tactical))));
    if (const auto strategic = field(data, "strategic"); present(strategic)) {
        auto clone = val::global("Object").call<val>("assign", val::object(), strategic);
        StrategicMemory memory;
        memory.policy = read_policy(field(strategic, "policy"));
        clone.set("policy", write_policy(recover_strategic_policy(&memory, memory.policy.difficulty)));
        x.set("strategic", clone);
    }
    return x;
}

val export_intelligence(const val& data) { return import_intelligence(data); }

val get_tactical_profile(const val& data) {
    return write_profile(recover_tactical_memory(read_tactical_memory(data)).incumbent);
}

} // namespace mnm::browser
