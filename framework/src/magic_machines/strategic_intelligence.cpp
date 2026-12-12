#include "search_internal.hpp"

#include <set>
#include <tuple>

namespace mnm::magic_machines {
namespace {

using namespace search;

bool compatible(const StrategicElite& elite) {
    return elite.rules == combat_rules_version && elite.geometry == battlefield_version && elite.evaluation == benchmark_version;
}

std::vector<StrategicElite> curate(std::vector<StrategicElite> entries, int limit) {
    std::ranges::stable_sort(entries, {}, [](const StrategicElite& elite) {
        return std::tuple{-elite.validation.win_rate, -elite.validation.fitness, -elite.validated_at, elite.created_at, elite.id};
    });
    std::vector<StrategicElite> archive;
    for (auto& entry : entries) {
        int peers = 0;
        bool similar = false;
        for (const auto& other : archive) {
            if (other.year != entry.year) continue;
            ++peers;
            const auto& a = entry.pattern;
            const auto& b = other.pattern;
            similar |= hash_formation(entry.formation) == hash_formation(other.formation) ||
                (composition_distance(a, b) < 0.12 && std::abs(a.spread - b.spread) < 0.16 &&
                 std::abs(a.frontline - b.frontline) < 0.2 && std::abs(entry.investment - other.investment) <= 1);
        }
        if (peers < limit && !similar) archive.push_back(std::move(entry));
    }
    return archive;
}

class EpochBudget {
public:
    explicit EpochBudget(const SearchLimits& limits) : limits_{limits} {}
    std::size_t battles{};
    std::size_t remaining() const { return limits_.max_battles - battles; }
    bool expired(Clock::time_point deadline) const {
        return Clock::now() >= deadline || (limits_.cancelled && limits_.cancelled());
    }
    bool permits(Clock::time_point deadline) const { return remaining() > 0 && !expired(deadline); }
private:
    const SearchLimits& limits_;
};

struct Observation {
    Archetype type;
    double fitness, hp, survivor, survival;
    int duration;
    bool won, sudden_death;
};

Observation evaluate(const BenchmarkBattle& scenario, const Army& machines, const TacticalProfile& shared,
    std::uint32_t seed, EpochBudget& budget, TacticalApplication application = {}) {
    auto battle = scenario.battle;
    battle.opponent = machines;
    CombatOptions settings{};
    apply_shared_tactics(settings, shared, application);
    const auto result = simulate(battle, seed, application.enabled && application.apply[0] ? shared : TacticalProfile{},
        application.enabled && application.apply[1] ? shared : TacticalProfile{}, settings.controllers);
    ++budget.battles;
    const auto fitness = score(result, Side::opponent);
    return {scenario.archetype, (fitness.fitness + 0.3) / 1.6, fitness.hp_margin,
        static_cast<double>(result.survivors[1] - result.survivors[0]), fitness.survival_margin,
        result.ticks * combat_tick_ms, fitness.won, result.ticks > 600};
}

StrategicSummary summarize(std::span<const Observation> rows) {
    StrategicSummary result;
    result.samples = count_of(rows);
    for (const auto& row : rows) {
        result.fitness += row.fitness;
        result.win_rate += row.won;
        result.hp_margin += row.hp;
        result.survivor_margin += row.survivor;
        result.survival_margin += row.survival;
        result.duration_ms += row.duration;
        result.sudden_death_rate += row.sudden_death;
        auto& group = result.archetypes[row.type];
        ++group.samples;
        group.fitness += row.fitness;
        group.win_rate += row.won;
    }
    const auto divisor = std::max(1, result.samples);
    for (auto* average : {&result.fitness, &result.win_rate, &result.hp_margin, &result.survivor_margin,
        &result.survival_margin, &result.duration_ms, &result.sudden_death_rate}) *average /= divisor;
    result.worst_fitness = 1;
    for (auto& [type, group] : result.archetypes) {
        group.fitness /= group.samples;
        group.win_rate /= group.samples;
        result.worst_fitness = std::min(result.worst_fitness, group.fitness);
    }
    return result;
}

StrategicDecision validate_formation(std::span<const BenchmarkBattle> scenarios, const Army& challenger,
    const EpochSearchOptions& options, Clock::time_point deadline, EpochBudget& budget) {
    const auto start = Clock::now();
    const auto initial = budget.battles;
    std::vector<Observation> before, after;
    const auto finish = [&](ValidationStatus status, std::optional<StrategicSummary> incumbent = {},
        std::optional<StrategicSummary> candidate = {}) {
        return StrategicDecision{status, std::move(incumbent), std::move(candidate), budget.battles - initial, elapsed(start)};
    };
    for (const auto& scene : scenarios) {
        for (const auto seed : seeds(scene.seed, 2)) {
            if (!budget.permits(deadline)) return finish(ValidationStatus::deadline);
            for (const auto* army : {&scene.battle.opponent, &challenger}) {
                if (!budget.permits(deadline)) return finish(ValidationStatus::deadline);
                auto& rows = army == &challenger ? after : before;
                rows.push_back(evaluate(scene, *army, options.tactical_profile, seed, budget, options.application));
            }
        }
    }
    if (budget.expired(deadline)) return finish(ValidationStatus::deadline);
    auto incumbent = summarize(before);
    auto candidate = summarize(after);
    auto criteria = StrategicPromotion{};
    criteria.minimum_samples = 10;
    const auto status = decide_strategic_promotion(incumbent, candidate, criteria);
    return finish(status, std::move(incumbent), std::move(candidate));
}

struct ArchiveReview {
    std::vector<StrategicElite> archive, awaiting;
    int evaluated{}, validated{};
};

ArchiveReview validate_archive(std::span<const BattleRecord> history, std::vector<StrategicElite> candidates,
    const EpochSearchOptions& options, Clock::time_point deadline, EpochBudget& budget) {
    ArchiveReview review;
    auto valid = candidates;
    std::erase_if(valid, [](const auto& elite) { return !compatible(elite); });
    valid = curate(std::move(valid), options.archive_limit);
    std::set<std::string> archived, stale, formations, revalidated;
    // Reserve one rotation slot for the least recently validated deployment.
    const auto oldest = std::ranges::min_element(valid, {}, &StrategicElite::validated_at);
    CombatOptions settings{};
    apply_shared_tactics(settings, options.tactical_profile, options.application);
    for (const auto& elite : valid) {
        if (&elite == &*oldest) {
            stale.insert(elite.source_battle);
            continue;
        }
        archived.insert(elite.source_battle);
        formations.insert(hash_formation(elite.formation));
    }
    for (const auto& elite : candidates) if (!compatible(elite)) stale.insert(elite.source_battle);
    std::vector<const BattleRecord*> eligible;
    for (auto it = history.rbegin(); it != history.rend(); ++it) {
        const auto battle = battle_identity(*it);
        if (it->army_capacity && it->machine_valor && it->year >= 1 && it->year <= 5 &&
            it->formation_geometry == battlefield_version &&
            (current_outcome(*it, settings.controllers) || stale.contains(battle)) && !archived.contains(battle)) eligible.push_back(&*it);
    }
    std::ranges::stable_sort(eligible, {}, [&](const BattleRecord* row) { return !stale.contains(battle_identity(*row)); });
    for (const auto* log : eligible) {
        if (!budget.permits(deadline) || review.evaluated >= 6) break;
        const auto& army = log->battlefield.opponent;
        const auto hash = hash_formation(army);
        if (formations.contains(hash) || !legal(army, Side::opponent, *log->army_capacity, *log->machine_valor)) continue;
        formations.insert(hash);
        const auto cost = investment(army);
        std::vector<BenchmarkBattle> scenarios;
        for (int kind = 0; kind < 10; ++kind) {
            auto scenario = benchmark_battle(Partition::archive, log->year, static_cast<Archetype>(kind), kind % 2);
            if (cost <= scenario.machine_valor) scenarios.push_back(std::move(scenario));
        }
        if (scenarios.size() < 5) continue;
        if (budget.remaining() < 4 * scenarios.size()) break;
        const auto validation = validate_formation(scenarios, army, options, deadline, budget);
        ++review.evaluated;
        const auto identity = battle_identity(*log);
        if (validation.status == ValidationStatus::deadline) break;
        revalidated.insert(identity);
        std::erase_if(valid, [&](const auto& entry) { return entry.source_battle == identity; });
        if (validation.status != ValidationStatus::accepted || !validation.challenger) continue;
        ++review.validated;
        StrategicElite elite;
        elite.id = "elite-" + identity;
        elite.source_battle = identity;
        elite.epoch = log->epoch;
        elite.year = log->year;
        elite.army_capacity = *log->army_capacity;
        elite.resource_budget = *log->machine_valor;
        elite.investment = cost;
        elite.formation = army;
        elite.pattern = extract_strategy(army, Side::opponent);
        elite.validation = *validation.challenger;
        for (const auto& [category, group] : elite.validation.archetypes) {
            if (group.win_rate > 0.5) elite.strong_matchups.push_back(category);
            if (group.win_rate < 0.5) elite.weak_matchups.push_back(category);
        }
        elite.created_at = log->recorded_at.value_or(options.now);
        elite.validated_at = options.now;
        valid.push_back(std::move(elite));
    }
    review.archive = curate(std::move(valid), options.archive_limit);
    std::erase_if(candidates, [&](const auto& entry) { return compatible(entry) || revalidated.contains(entry.source_battle); });
    review.awaiting = curate(std::move(candidates), options.archive_limit);
    return review;
}

struct PolicyTrial { bool complete{}, valid = true, cutoff{}; StrategicSummary summary; };

PolicyTrial evaluate_policy(const StrategicPolicy& policy, std::span<const BattleRecord> history,
    std::span<const BenchmarkBattle> scenarios, const EpochSearchOptions& options, Clock::time_point deadline,
    EpochBudget& budget) {
    std::map<std::tuple<int, int, int>, GaResult> formations;
    std::vector<Observation> rows;
    PolicyTrial trial;
    for (const auto& scenario : scenarios) {
        if (!budget.permits(deadline)) break;
        const auto key = std::tuple{scenario.year, scenario.machine_valor, scenario.player_valor};
        auto found = formations.find(key);
        if (found == formations.end()) {
            GaOptions ga{};
            apply_strategic_policy(ga, policy, history);
            ga.seed = static_cast<std::uint32_t>(12971 + scenario.year * 911 + scenario.machine_valor * 163);
            ga.epoch = policy.search_epoch;
            ga.year = scenario.year;
            ga.difficulty = policy.difficulty;
            ga.space = scenario.space;
            ga.valor = scenario.machine_valor;
            ga.opponent_valor = scenario.player_valor;
            ga.compact = true;
            ga.limits = options.limits;
            ga.limits.progress = {};
            ga.limits.deadline = deadline;
            ga.limits.max_battles = budget.remaining();
            CombatOptions combat{};
            apply_shared_tactics(combat, options.tactical_profile, options.application);
            ga.controllers = combat.controllers;
            ga.machine_weights = options.application.enabled && options.application.apply[1] ? options.tactical_profile : TacticalProfile{};
            ga.fixed_opponent_weights = options.application.enabled && options.application.apply[0] ? options.tactical_profile : TacticalProfile{};
            auto result = run_genetic_algorithm(ga);
            budget.battles += result.battles;
            trial.cutoff |= result.stop != SearchStop::completed;
            found = formations.emplace(key, std::move(result)).first;
        }
        if (!legal(found->second.formation, Side::opponent, scenario.space, scenario.machine_valor)) {
            trial.valid = false;
            break;
        }
        for (const auto seed : seeds(scenario.seed, 2)) {
            if (!budget.permits(deadline)) break;
            rows.push_back(evaluate(scenario, found->second.formation, options.tactical_profile, seed, budget, options.application));
        }
    }
    trial.complete = trial.valid && rows.size() == scenarios.size() * 2 && !budget.expired(deadline);
    trial.summary = summarize(rows);
    return trial;
}

} // namespace

StrategicPolicy recover_strategic_policy(const StrategicMemory* saved, Difficulty difficulty) {
    StrategicPolicy fresh;
    fresh.difficulty = difficulty;
    if (!saved) return fresh;
    const auto& policy = saved->policy;
    if (policy.rules != fresh.rules || policy.geometry != fresh.geometry || policy.benchmark != fresh.benchmark ||
        policy.evaluation != fresh.evaluation || policy.search_version != fresh.search_version ||
        policy.tactical_policy != fresh.tactical_policy) return fresh;
    return policy;
}

void apply_strategic_policy(GaOptions& options, const StrategicPolicy& policy, std::span<const BattleRecord> history) {
    using namespace search;
    options.history.clear();
    const std::set<std::string_view> ids(policy.history_ids.begin(), policy.history_ids.end());
    for (const auto* row : unique_history(history)) {
        if (ids.contains(battle_identity(*row))) options.history.push_back(*row);
    }
    options.learning_mode = policy.mode;
    options.search_epoch = policy.search_epoch;
    options.behavior = policy.behavior;
    options.elites = policy.archive;
}

ValidationStatus decide_strategic_promotion(const StrategicSummary& incumbent, const StrategicSummary& challenger,
    const StrategicPromotion& criteria) {
    if (incumbent.samples < criteria.minimum_samples || challenger.samples != incumbent.samples) return ValidationStatus::insufficient;
    if (incumbent.archetypes.size() != challenger.archetypes.size()) return ValidationStatus::retained;
    for (const auto& [category, before] : incumbent.archetypes) {
        const auto after = challenger.archetypes.find(category);
        if (after == challenger.archetypes.end() || before.samples != after->second.samples ||
            (before.samples >= criteria.minimum_archetype_samples &&
             (before.fitness - after->second.fitness > criteria.archetype_fitness_loss ||
              before.win_rate - after->second.win_rate > criteria.archetype_win_rate_loss))) return ValidationStatus::retained;
    }
    return challenger.fitness - incumbent.fitness >= criteria.fitness_gain && challenger.win_rate >= incumbent.win_rate &&
        incumbent.worst_fitness - challenger.worst_fitness <= criteria.worst_fitness_loss &&
        incumbent.survival_margin - challenger.survival_margin <= criteria.survival_loss ? ValidationStatus::accepted : ValidationStatus::retained;
}

StrategicUpdate evaluate_epoch_strategy(const EpochSearchOptions& options) {
    using namespace search;
    const auto start = Clock::now();
    const auto deadline = std::min(options.limits.deadline, expiry(start, options.budget_ms));
    const auto archive_deadline = options.limits.deterministic ? deadline : std::min(deadline, expiry(start, 4000));
    auto combined = options.history;
    combined.insert(combined.end(), options.epoch_records.begin(), options.epoch_records.end());
    std::vector<BattleRecord> history;
    for (const auto* row : unique_history(combined)) history.push_back(*row);
    auto incumbent = options.incumbent;
    incumbent.difficulty = options.difficulty;
    auto candidates = incumbent.archive;
    if (options.memory) {
        candidates.insert(candidates.end(), options.memory->policy.archive.begin(), options.memory->policy.archive.end());
        candidates.insert(candidates.end(), options.memory->pending.begin(), options.memory->pending.end());
    }
    EpochBudget budget(options.limits);
    const auto archive = validate_archive(history, std::move(candidates), options, archive_deadline, budget);
    StrategicUpdate update;
    update.archive_battles = budget.battles;
    auto challenger = incumbent;
    ++challenger.revision;
    challenger.search_epoch = 1;
    challenger.history_ids.clear();
    for (const auto& row : std::span(history).last(std::min<std::size_t>(40, history.size()))) {
        challenger.history_ids.push_back(battle_identity(row));
    }
    CombatOptions settings{};
    apply_shared_tactics(settings, options.tactical_profile, options.application);
    challenger.behavior = model_player(history, settings.controllers);
    challenger.archive = archive.archive;
    std::vector<BenchmarkBattle> scenarios;
    for (int year = 1; year <= 5; ++year) {
        for (int variant = 0; variant < 2; ++variant) {
            scenarios.push_back(benchmark_battle(Partition::promotion, year, static_cast<Archetype>((year - 1) * 2 + variant), variant));
        }
    }
    const auto before = evaluate_policy(incumbent, history, scenarios, options, deadline, budget);
    const auto after = before.complete ? std::optional(evaluate_policy(challenger, history, scenarios, options, deadline, budget)) : std::nullopt;
    const bool complete = before.complete && after && after->complete;
    const auto status = complete && !before.cutoff && !after->cutoff ? decide_strategic_promotion(before.summary, after->summary, options.promotion) :
        before.valid && (!after || after->valid) ? ValidationStatus::deadline : ValidationStatus::insufficient;
    update.policy = status == ValidationStatus::accepted ? challenger : options.incumbent;
    update.candidate_archive = archive.archive;
    update.candidate_archive.insert(update.candidate_archive.end(), archive.awaiting.begin(), archive.awaiting.end());
    update.review.source_epoch = options.source_epoch;
    for (const auto& row : options.epoch_records) update.review.source_battle_ids.push_back(battle_identity(row));
    update.review.archive_evaluated = archive.evaluated;
    update.review.archive_validated = archive.validated;
    update.review.decision = {status, complete ? std::optional(before.summary) : std::nullopt,
        complete ? std::optional(after->summary) : std::nullopt, budget.battles - update.archive_battles, elapsed(start)};
    update.battles = budget.battles;
    return update;
}

StrategicMemory commit_strategy(const StrategicMemory* previous, StrategicUpdate update) {
    StrategicMemory next;
    if (update.review.decision.status == ValidationStatus::accepted) {
        next.previous_policy = previous ? previous->policy : recover_strategic_policy(nullptr, update.policy.difficulty);
    } else if (previous) next.previous_policy = previous->previous_policy;
    next.policy = std::move(update.policy);
    next.pending = std::move(update.candidate_archive);
    next.last_review = std::move(update.review);
    return next;
}

} // namespace mnm::magic_machines
