#include "mnm/magic_machines/search.hpp"

#include <iomanip>
#include <iostream>
#include <stdexcept>
#include <string_view>

namespace {

using namespace mnm::magic_machines;

template<class T>
void emit(T value) { std::cout << ' ' << value; }

void profile(const TacticalProfile& weights) {
    for (std::size_t i = 0; i < weights.classes.size(); ++i) {
        const auto& item = weights.classes[i];
        emit(item.targeting.primary);
        emit(i >= 3 ? item.kite : item.targeting.secondary);
        emit(item.super_patience);
        if (i != 0) emit(item.assistance);
    }
}

void validation(const std::optional<TacticalValidation>& check) {
    emit(check ? static_cast<int>(check->status) : -1);
    emit(check ? check->battles : 0);
    if (!check) return;
    for (const auto* score : {&check->incumbent, &check->challenger}) {
        emit(score->has_value());
        if (!*score) continue;
        const auto& total = **score;
        emit(total.samples);
        emit(total.wins);
        emit(total.fitness);
        for (const auto& side : total.sides) {
            emit(side.samples);
            emit(side.wins);
            emit(side.fitness);
        }
    }
}

std::vector<BattleRecord> history() {
    constexpr std::array types{Archetype::infiltration, Archetype::ranged, Archetype::aggressive};
    std::vector<BattleRecord> rows;
    for (std::size_t i = 0; i < types.size(); ++i) {
        const auto fixture = benchmark_battle(Partition::training, 3, types[i], static_cast<int>(i % 2));
        BattleRecord record;
        record.battlefield = fixture.battle;
        record.epoch = static_cast<int>(i) + 1;
        record.year = 3;
        record.seed = fixture.seed;
        record.winner = i % 2 ? Side::opponent : Side::player;
        record.player_hp_fraction = 0.25 + static_cast<double>(i) * 0.15;
        record.opponent_hp_fraction = 0.2;
        record.army_capacity = fixture.space;
        record.machine_valor = fixture.machine_valor;
        rows.push_back(std::move(record));
    }
    return rows;
}

TacticalProfile tuned() {
    TacticalProfile profile;
    profile.classes[0].targeting.primary = 0.85;
    profile.classes[2].targeting.secondary = 0.8;
    profile.classes[3].kite = 0.2;
    return profile;
}

void ga_case(int id) {
    GaOptions options{};
    options.seed = id == 0 ? 593U : id == 1 ? 2027U : id == 2 ? 38611U : 921U;
    options.epoch = id >= 2 ? 4 : 1;
    options.year = id >= 2 ? 3 : 1;
    options.space = id >= 2 ? 5 : 3;
    options.valor = id == 0 ? 5 : id >= 2 ? 4 : 0;
    options.difficulty = id == 2 ? Difficulty::normal : Difficulty::easy;
    options.compact = id >= 1 && id <= 2;
    options.limits.deterministic = true;
    if (id == 1) options.learning_mode = LearningMode::persistent;
    if (id == 2) {
        options.learning_mode = LearningMode::progression;
        options.history = history();
        options.machine_weights = tuned();
        StrategicElite elite;
        elite.year = 3;
        elite.formation = options.history.front().battlefield.opponent;
        elite.pattern = extract_strategy(elite.formation, Side::opponent);
        options.elites.push_back(elite);
    }
    if (id == 3) options.improved_execution = false;
    if (id == 4) {
        options.learning_mode = LearningMode::progression;
        options.limits.max_battles = 3;
    }
    const auto result = run_genetic_algorithm(options);
    if (id == 4 && (result.battles != 2 || result.stop != SearchStop::evaluation_budget ||
        result.completed_generations != 0 || result.formation.empty())) throw std::runtime_error{"GA budget exceeded"};
    std::cout << "ga " << id;
    for (const auto value : {result.completed_generations, result.configured_generations, result.configured_population,
        result.evaluated_initial_population, static_cast<int>(result.stage), static_cast<int>(result.stop),
        result.historical_opponents, result.predicted_opponents, static_cast<int>(result.source)}) emit(value);
    for (const auto value : {result.battles, result.evaluation_requests, result.cache_hits, result.finalist_evaluations,
        result.unique_formations, result.composition_diversity}) emit(value);
    emit(result.fitness);
    emit(result.win_rate);
    emit(result.fitness_history.size());
    for (const auto value : result.fitness_history) emit(value);
    for (const auto value : result.class_appearances) emit(value);
    for (const auto value : result.tier_sum) emit(value);
    emit(result.player_model ? result.player_model->samples : 0);
    emit(result.player_model ? result.player_model->predictability : 0);
    emit(result.observed_class ? static_cast<int>(*result.observed_class) : -1);
    for (const auto& unit : result.formation) {
        emit(unit.id);
        emit(static_cast<int>(unit.unit_class));
        emit(unit.tier);
        emit(unit.position.q);
        emit(unit.position.r);
    }
    std::cout << " @ " << result.milliseconds << '\n';
}

void pso_case(int id) {
    PsoOptions options{};
    options.seed = id == 0 || id == 1 ? 593U : id == 2 ? 3007U : 117U;
    options.year = id < 2 ? 1 : 3;
    options.epoch = id >= 2 ? 4 : 1;
    options.battle = benchmark_battle(Partition::tactical, options.year,
        id < 2 ? Archetype::compact : Archetype::infiltration, id < 2 ? 0 : 1).battle;
    options.difficulty = id < 2 ? Difficulty::normal : Difficulty::hard;
    options.compact = id == 2;
    options.limits.deterministic = true;
    constexpr std::array<std::size_t, 7> caps{90, 90, 120, 1, 90, 120, 240};
    options.limits.max_battles = caps.at(static_cast<std::size_t>(id));
    if (id == 1) options.application.apply[0] = false;
    if (id >= 2) {
        options.history = history();
        options.memory.incumbent = tuned();
        options.memory.revision = 1;
        options.memory.validated_epoch = 1;
        options.persistent_budget_ms = 4000;
        TacticalAlternative alternative;
        alternative.epoch = 2;
        alternative.profile.classes[0].super_patience = 0.15;
        alternative.context = id == 6 ? TacticalContext{0.1, 0, 0.5, 0.1, 0.3, 0.15, 0.2} :
            TacticalContext{0.2, 0.2, 0.2, 0.2, 0.2, 0.1, 0.4};
        alternative.validation.status = ValidationStatus::accepted;
        options.memory.alternatives.push_back(alternative);
    }
    if (id == 3) options.memory.migration_candidates.push_back(TacticalProfile{});
    if (id == 4) options.application.enabled = false;
    if (id == 5) options.memory.migration_candidates.push_back(TacticalProfile{});
    const auto result = run_shared_pso(options);
    if (id == 6 && result.warm_alternatives != 1) throw std::runtime_error{"contextual warm start did not activate"};
    std::cout << "pso " << id;
    for (const auto value : {static_cast<int>(result.stop), static_cast<int>(result.source), result.completed_iterations,
        result.completed_updates, result.evaluated_updates, result.stagnant_iterations, result.history_scenarios,
        result.warm_alternatives, result.incumbent_age}) emit(value);
    for (const auto value : {result.battles, result.cache_hits, result.candidate_evaluations, result.distinct_profiles}) emit(value);
    for (const auto value : {result.initial_fitness.value_or(-2), result.best_fitness.value_or(-2),
        result.mean_fitness.value_or(-2), result.diversity}) emit(value);
    for (const auto& seeds : {result.training_seeds, result.match_seeds, result.persistent_seeds}) {
        emit(seeds.size());
        for (const auto seed : seeds) emit(seed);
    }
    emit(result.contextual_profile_accepted);
    profile(result.profile);
    profile(result.memory.incumbent);
    emit(result.memory.revision);
    emit(result.memory.validated_epoch);
    emit(result.memory.reviewed_epoch.value_or(-1));
    emit(result.memory.alternatives.size());
    for (const auto& item : result.memory.alternatives) {
        emit(item.epoch);
        profile(item.profile);
    }
    emit(result.memory.migration_candidates.size());
    validation(result.match_validation);
    validation(result.persistent_validation);
    validation(result.migration_validation);
    CombatOptions combat{};
    apply_shared_tactics(combat, result.profile, result.application);
    for (const auto controller : combat.controllers) emit(static_cast<int>(controller));
    std::cout << " @ " << result.milliseconds << '\n';
}

void review_case(int id) {
    EpochSearchOptions options;
    options.history = history();
    options.epoch_records = {options.history.back()};
    options.history.pop_back();
    options.source_epoch = 3;
    options.difficulty = Difficulty::easy;
    options.incumbent.difficulty = options.difficulty;
    options.tactical_profile = tuned();
    options.now = 100;
    options.budget_ms = std::numeric_limits<double>::infinity();
    options.limits.deterministic = true;
    if (id == 1) options.limits.max_battles = 3;
    auto result = evaluate_epoch_strategy(options);
    if (id == 1 && (result.battles > 3 || result.review.decision.status != ValidationStatus::deadline ||
        result.policy.revision != options.incumbent.revision)) throw std::runtime_error{"strategic review budget exceeded"};
    const auto memory = commit_strategy(nullptr, result);
    const auto& decision = result.review.decision;
    std::cout << "review " << id;
    for (const auto value : {static_cast<int>(decision.status), result.policy.revision, result.policy.search_epoch,
        result.review.archive_evaluated, result.review.archive_validated, static_cast<int>(result.candidate_archive.size()),
        static_cast<int>(memory.previous_policy.has_value())}) emit(value);
    emit(decision.simulations);
    for (const auto* score : {&decision.incumbent, &decision.challenger}) {
        emit(score->has_value());
        if (!*score) continue;
        const auto& group = **score;
        emit(group.samples);
        for (const auto value : {group.fitness, group.win_rate, group.hp_margin, group.survivor_margin, group.survival_margin,
            group.sudden_death_rate, group.duration_ms, group.worst_fitness}) emit(value);
    }
    std::cout << " @ " << decision.milliseconds << " @ " << result.battles << '\n';
}

} // namespace

int main(int argc, char** argv) {
    try {
        std::cout << std::setprecision(17);
        if (argc != 3) throw std::runtime_error{"expected ga, pso or review followed by a case number"};
        const std::string_view algorithm(argv[1]);
        const int id = std::stoi(argv[2]);
        if (algorithm == "ga") ga_case(id);
        else if (algorithm == "pso") pso_case(id);
        else if (algorithm == "review") review_case(id);
        else throw std::runtime_error{"unknown optimization"};
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
