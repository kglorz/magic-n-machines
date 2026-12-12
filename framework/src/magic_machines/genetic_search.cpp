#include "search_internal.hpp"

#include "mnm/optimization/kernels.hpp"

#include <deque>
#include <set>
#include <tuple>

namespace mnm::magic_machines {
namespace {

using namespace search;

struct Parameters { int count, generations, opponents, seeds_per_opponent, milliseconds; };

Parameters parameters(const GaOptions& options) {
    constexpr std::array base{Parameters{10, 4, 3, 2, 2000}, Parameters{20, 10, 6, 2, 3000}, Parameters{28, 14, 10, 3, 4800}};
    auto result = base[index(options.difficulty)];
    if (options.compact) {
        result.count = 5 + static_cast<int>(index(options.difficulty)) * 2;
        result.generations = 1;
        result.opponents = 2;
        result.seeds_per_opponent = 1;
    }
    return result;
}

struct Individual {
    Army units;
    optimization::Score score{};
    std::string hash;
    CandidateSource source = CandidateSource::search;
    bool random{}, crossed{}, mutated{};
    optimization::Score parent_screen{};
};

Individual individual(Army army, CandidateSource source = CandidateSource::search) {
    auto hash = hash_formation(army);
    return {std::move(army), {}, std::move(hash), source};
}

using Composition = std::array<int, 5>;

Composition composition(const Army& army) {
    Composition counts{};
    for (const auto& u : army) ++counts[index(u.unit_class)];
    return counts;
}

PopulationDiversity diversity_of(std::span<const Individual> population) {
    std::map<Composition, int> counts;
    std::set<std::string> formations;
    int largest = 0;
    for (const auto& c : population) {
        largest = std::max(largest, ++counts[composition(c.units)]);
        formations.insert(c.hash);
    }
    return {count_of(counts), count_of(formations), largest};
}

bool better(const Individual& a, const Individual& b) { return optimization::better(a.score, b.score); }

std::array<int, 4> quotas(int count, std::array<double, 4> weights, bool normalized) {
    std::array<int, 4> assigned{};
    std::array<double, 4> remainder{};
    std::array<std::size_t, 4> ranks{0, 1, 2, 3};
    int unassigned = count;
    const auto total = std::accumulate(weights.begin(), weights.end(), 0.0);
    for (std::size_t i = 0; i < weights.size(); ++i) {
        const auto weight = normalized ? count * weights[i] : total > 0 ? count * weights[i] / total : 0;
        assigned[i] = static_cast<int>(std::floor(weight));
        unassigned -= assigned[i];
        remainder[i] = weight - assigned[i];
    }
    std::ranges::stable_sort(ranks, {}, [&](auto i) { return -remainder[i]; });
    for (const auto i : std::span(ranks).first(static_cast<std::size_t>(std::clamp(unassigned, 0, count_of(ranks))))) {
        if (weights[i] > 0) ++assigned[i];
    }
    return assigned;
}

class Chromosomes {
public:
    Chromosomes(int space, int valor) : space_{space}, valor_{valor} {}

    Army random(SeededRng& rng) const { return machine(op_.random(space_, valor_, rng)); }
    Army place(std::span<const UnitClass> roster, SeededRng& rng, int variant) const {
        return machine(op_.place_classes(roster, space_, valor_, rng, variant));
    }
    Army synergy(SeededRng& rng, int variant) const {
        std::vector<UnitClass> matching, roster;
        const auto tag = static_cast<unsigned>(variant % 5);
        for (const auto cls : classes) if (tags[index(cls)] & (1U << tag)) matching.push_back(cls);
        while (count_of(roster) < std::min(3, space_)) roster.push_back(matching[roster.size() % matching.size()]);
        while (count_of(roster) < space_) roster.push_back(classes[static_cast<std::size_t>(rng.integer(0, 5))]);
        return place(roster, rng, variant);
    }
    Army repaired(const Army& raw, SeededRng& rng) const { return machine(op_.repair(genes(raw), space_, valor_, rng)); }
    Army crossover(const Army& a, const Army& b, SeededRng& rng) const {
        return machine(op_.crossover(genes(a), genes(b), space_, valor_, rng));
    }
    Army mutate(const Army& a, SeededRng& rng) const { return machine(op_.mutate(genes(a), space_, valor_, rng)); }
    Army explore(SeededRng& rng, int variant) const {
        std::vector<UnitClass> roster;
        const auto cls = classes[static_cast<std::size_t>(variant % 5)];
        const auto other = classes[static_cast<std::size_t>((variant + 2) % 5)];
        for (int i = 0; i < space_; ++i) roster.push_back(variant >= 5 && i % 2 ? other : cls);
        auto army = machine(op_.place_classes(roster, space_, 0, rng, variant));
        std::vector<Deployment*> order;
        for (auto& unit : army) order.push_back(&unit);
        std::ranges::sort(order, {}, [](const Deployment* u) { return std::pair{-ranges[index(u->unit_class)], u->id}; });
        int remaining = valor_;
        if (variant % 2 == 0) {
            for (auto* unit : order) {
                if (remaining < 5) break;
                unit->tier = 3;
                remaining -= 5;
            }
        }
        for (auto* unit : order) {
            if (remaining < 2) break;
            if (unit->tier != 1) continue;
            unit->tier = 2;
            remaining -= 2;
        }
        return army;
    }

private:
    int space_, valor_;
    const FormationOperators& op_ = operators(Side::opponent);
    static Army machine(Formation formation) { return deploy(std::move(formation), Side::opponent, "ai_u_"); }
};

std::vector<Individual> seed_learned(const GaOptions& options, const Chromosomes& make, SeededRng& rng, int count) {
    std::vector<const StrategicElite*> compatible, ready;
    for (const auto& elite : options.elites) {
        if (elite.rules != combat_rules_version || elite.geometry != battlefield_version || elite.evaluation != benchmark_version) continue;
        compatible.push_back(&elite);
        if (elite.year <= options.year && legal(elite.formation, Side::opponent, options.space, options.valor)) ready.push_back(&elite);
    }
    const auto mix = compatible.empty() ? std::array{0, 0, 40, 35, 25} : std::array{20, 15, 30, 15, 20};
    const bool transfer = options.learning_mode == LearningMode::progression && !compatible.empty();
    const auto random = static_cast<int>(std::ceil(count * mix[4] / 100.0));
    const auto slots = quotas(count - random, {ready.empty() ? 0.0 : static_cast<double>(mix[0]),
        transfer ? static_cast<double>(mix[1]) : 0.0, static_cast<double>(mix[2]), static_cast<double>(mix[3])}, false);
    std::vector<Individual> result;
    std::set<std::string> seen;
    const auto push = [&](Army units, CandidateSource source = CandidateSource::search, bool duplicate = false) {
        auto candidate = individual(std::move(units), source);
        if ((!duplicate && seen.contains(candidate.hash)) || !legal(candidate.units, Side::opponent, options.space, options.valor)) return;
        seen.insert(candidate.hash);
        result.push_back(std::move(candidate));
    };
    for (int i = 0; i < std::min(count_of(ready), slots[0]); ++i) push(ready[static_cast<std::size_t>(i)]->formation, CandidateSource::elite);
    for (int i = 0; i < slots[1]; ++i) {
        push(deploy_pattern(compatible[static_cast<std::size_t>(i) % compatible.size()]->pattern, Side::opponent,
            options.space, options.valor, rng, i), CandidateSource::pattern);
    }
    for (int i = 0; i < slots[2]; ++i) push(make.synergy(rng, i));
    for (int i = 0; i < slots[3]; ++i) push(make.place(templates[static_cast<std::size_t>(i) % templates.size()], rng, i));
    for (int attempt = 0; count_of(result) < count && attempt < count * 10; ++attempt) {
        push(make.random(rng), CandidateSource::search, attempt >= count * 8);
    }
    return result;
}

// Interleave sources so that shortening the population after calibration
// cannot discard the entire random or historical cohort.
std::vector<Individual> seed_adaptive(const GaOptions& options, const Chromosomes& make, SeededRng& rng, int count) {
    const auto& model = options.behavior;
    const bool stable = model && model->predictability >= 0.45 && model->change_rate < 0.5;
    const auto matchup = model ? archetype_for(*model) : Archetype::balanced;
    struct Entry { const StrategicElite* elite; bool direct; int relevance; };
    std::vector<Entry> candidates;
    for (const auto& e : options.elites) {
        if (e.rules != combat_rules_version || e.geometry != battlefield_version || e.evaluation != benchmark_version) continue;
        const bool direct = e.year <= options.year && count_of(e.formation) == options.space &&
            legal(e.formation, Side::opponent, options.space, options.valor);
        if (!direct && options.learning_mode != LearningMode::progression) continue;
        const auto matches = [&](const auto& tags) { return model && std::ranges::find(tags, matchup) != tags.end(); };
        candidates.push_back({&e, direct, static_cast<int>(matches(e.strong_matchups)) - static_cast<int>(matches(e.weak_matchups))});
    }
    std::ranges::stable_sort(candidates, {}, [&](const Entry& x) {
        const auto& e = *x.elite;
        return std::tuple{-x.relevance, !x.direct, std::abs(e.year - options.year), -e.validation.win_rate, -e.epoch};
    });
    std::vector<Entry> archive;
    std::set<Archetype> types;
    for (auto entry : candidates) {
        // Leave weak matchups to fresh exploration. Probe one uncertain representative.
        if (entry.relevance < 0 || (!archive.empty() &&
            (entry.elite->validation.samples && entry.elite->validation.win_rate < 0.5))) continue;
        if (types.insert(archetype_for(entry.elite->pattern)).second) archive.push_back(entry);
    }
    std::vector<Individual> result;
    std::set<std::string> seen;
    SeededRng exploration(options.seed + 3109);
    const auto offset = exploration.integer(0, 5);
    std::size_t historical = 0;
    int variant = 0, pair_index = 0;
    for (int i = 0; i < count; ++i) {
        Individual candidate;
        if (i % 5 == 2) {
            candidate = individual(make.random(rng));
            candidate.random = true;
        } else if (i % (stable ? 4 : 8) == 0 && historical < archive.size()) {
            const auto entry = archive[historical++];
            candidate = entry.direct ? individual(entry.elite->formation, CandidateSource::elite) :
                individual(deploy_pattern(entry.elite->pattern, Side::opponent, options.space, options.valor, rng, i), CandidateSource::pattern);
        } else if (i % 2 == 1) {
            // Cover all five complementary pairs before the single-class
            // starts. Archive and random slots must not skip a pair.
            const auto n = pair_index++;
            candidate = individual(make.explore(exploration, (n + offset) % 5 + (n < 5 ? 5 : 0)));
        } else {
            // Rotate the synergy tags when only a few will fit.
            const auto n = variant < 5 ? (variant + offset) % 5 : variant;
            ++variant;
            candidate = individual(n < 5 ? make.synergy(rng, n) :
                make.place(templates[static_cast<std::size_t>(n) % templates.size()], rng, n));
        }
        for (int retry = 0; seen.contains(candidate.hash) && retry < 8; ++retry) {
            candidate = individual(make.random(rng));
            candidate.random = true;
        }
        if (seen.insert(candidate.hash).second) result.push_back(std::move(candidate));
    }
    return result;
}

std::vector<Individual> seed_baseline(const GaOptions& options, const Chromosomes& make, SeededRng& rng, int count) {
    const auto slots = quotas(count, {0.35, 0.25, 0.20, 0.20}, true);
    std::vector<Individual> result;
    const auto push = [&](Army units) { result.push_back(individual(std::move(units))); };
    for (int i = 0; i < slots[0] && count_of(result) < count; ++i) push(make.synergy(rng, i));
    for (int i = 0; i < slots[1] && count_of(result) < count; ++i) push(make.place(templates[static_cast<std::size_t>(i) % templates.size()], rng, i));
    int used = 0;
    for (auto iterator = options.history.rbegin(); iterator != options.history.rend() && used < slots[2]; ++iterator) {
        const auto& row = *iterator;
        if (current_outcome(row, options.controllers) && row.formation_geometry == battlefield_version &&
            row.winner == Side::opponent && legal(row.battlefield.opponent, Side::opponent, options.space, options.valor, false)) {
            push(make.repaired(row.battlefield.opponent, rng));
            ++used;
        }
    }
    int fallback = 0;
    for (int i = used; i < slots[2]; ++i) {
        const auto roll = rng.next();
        if (roll < 0.4375) push(make.synergy(rng, fallback++));
        else if (roll < 0.75) {
            const auto& roster = templates[static_cast<std::size_t>(fallback++) % templates.size()];
            push(make.place(roster, rng, fallback));
        } else push(make.random(rng));
    }
    for (int i = 0; i < slots[3]; ++i) push(make.random(rng));
    while (count_of(result) < count) push(make.random(rng));
    return result;
}

void interleave_exploration(std::vector<Individual>& population, const Chromosomes& make, std::uint32_t seed, int count) {
    SeededRng rng(seed + 3109);
    const auto offset = rng.integer(0, 5);
    std::set<std::string> seen;
    std::vector<Individual> mixed;
    const auto add = [&](const Individual& candidate) {
        if (seen.insert(candidate.hash).second) mixed.push_back(candidate);
    };
    for (int i = 0; i < count / 2; ++i) {
        if (i < count_of(population)) add(population[static_cast<std::size_t>(i)]);
        add(individual(make.explore(rng, (i + offset) % 5 + (i % 2 ? 5 : 0))));
    }
    for (const auto& candidate : population) add(candidate);
    mixed.insert(mixed.end(), population.begin(), population.end());
    if (count_of(mixed) > count) mixed.resize(static_cast<std::size_t>(count));
    population = std::move(mixed);
}

class FormationEvaluator {
public:
    FormationEvaluator(const GaOptions& options, const std::vector<Opponent>& opponents, GaResult& result,
        Clock::time_point deadline)
        : options_{options}, opponents_{opponents}, result_{result}, deadline_{deadline}, seeds_{seeds(options.seed + 4049, 3)} {
        for (const auto& foe : opponents) {
            opponent_keys_.emplace_back(ordered_formation(foe.formation),
                profile_key(options_.fixed_opponent_weights.value_or(foe.weights)), foe.overclock);
        }
    }
    std::optional<optimization::Score> evaluate(const Individual& candidate, std::span<const std::size_t> indices, int seed_count) {
        const bool ordered = options_.improved_execution || (options_.learning_mode && options_.learning_mode != LearningMode::baseline);
        const auto candidate_key = ordered ? ordered_formation(candidate.units) : candidate.hash;
        const auto trial_seed = [&](std::size_t opponent_index, int repeat) {
            return seeds_[static_cast<std::size_t>(repeat)] + static_cast<std::uint32_t>(opponent_index * 1009);
        };
        const auto trial_key = [&](std::size_t opponent_index, std::uint32_t seed) {
            return Key{candidate_key, opponent_keys_[opponent_index], seed};
        };
        const auto remaining = options_.limits.max_battles - result_.battles;
        if (remaining < indices.size() * static_cast<std::size_t>(seed_count)) {
            // A candidate can still fit if earlier rounds cached part of its panel.
            if (stopped(options_.limits, deadline_, 0, std::numeric_limits<std::size_t>::max(), result_.stop)) return {};
            std::size_t missing = 0;
            for (const auto opponent_index : indices) {
                for (int repeat = 0; repeat < seed_count; ++repeat) {
                    if (!cache_.contains(trial_key(opponent_index, trial_seed(opponent_index, repeat))) && ++missing > remaining) {
                        result_.stop = SearchStop::evaluation_budget;
                        return {};
                    }
                }
            }
        }
        double fitness = 0, wins = 0, weight = 0;
        for (const auto opponent_index : indices) {
            const auto& opponent = opponents_[opponent_index];
            weight += opponent.weight;
            for (int repeat = 0; repeat < seed_count; ++repeat) {
                if (stopped(options_.limits, deadline_, 0, std::numeric_limits<std::size_t>::max(), result_.stop)) return {};
                const auto seed = trial_seed(opponent_index, repeat);
                const auto key = trial_key(opponent_index, seed);
                auto found = cache_.find(key);
                if (found == cache_.end()) {
                    if (result_.battles >= options_.limits.max_battles) {
                        result_.stop = SearchStop::evaluation_budget;
                        return {};
                    }
                    const auto started = Clock::now();
                    const auto battle = simulate({"", opponent.formation, candidate.units, opponent.overclock}, seed,
                        options_.fixed_opponent_weights.value_or(opponent.weights), options_.machine_weights, options_.controllers);
                    simulation_ms_ += elapsed(started);
                    ++result_.battles;
                    found = cache_.emplace(key, score(battle, Side::opponent)).first;
                    insertion_order_.push_back(key);
                    if (cache_.size() > 12000) {
                        cache_.erase(insertion_order_.front());
                        insertion_order_.pop_front();
                    }
                } else ++result_.cache_hits;
                ++result_.evaluation_requests;
                fitness += found->second.fitness * opponent.weight / seed_count;
                if (found->second.won) wins += opponent.weight / seed_count;
                evaluated_opponents_.insert(opponent_index);
            }
        }
        if (weight > 0) {
            fitness /= weight;
            wins /= weight;
        }
        return optimization::Score{wins, fitness};
    }

    void remember(const Individual& candidate) {
        evaluated_.insert(candidate.hash);
        compositions_.insert(composition(candidate.units));
    }

    void summarize() const {
        result_.average_simulation_ms = result_.battles ? simulation_ms_ / static_cast<double>(result_.battles) : 0;
        result_.unique_formations = evaluated_.size();
        result_.composition_diversity = compositions_.size();
        for (const auto i : evaluated_opponents_) {
            const auto source = opponents_[i].source;
            if (source == OpponentSource::predicted) ++result_.predicted_opponents;
            else if (source != OpponentSource::unspecified && source != OpponentSource::synthetic) ++result_.historical_opponents;
        }
    }

private:
    using OpponentKey = std::tuple<std::string, std::vector<double>, bool>;
    using Key = std::tuple<std::string, OpponentKey, std::uint32_t>;
    const GaOptions& options_;
    const std::vector<Opponent>& opponents_;
    GaResult& result_;
    Clock::time_point deadline_;
    std::vector<std::uint32_t> seeds_;
    double simulation_ms_{};
    std::vector<OpponentKey> opponent_keys_;
    std::map<Key, domain::BattleScore> cache_;
    std::deque<Key> insertion_order_;
    std::set<std::string> evaluated_;
    std::set<std::size_t> evaluated_opponents_;
    std::set<std::array<int, 5>> compositions_;
};

std::vector<std::size_t> spread_indices(int count, int opponents) {
    const auto amount = std::min(count, opponents);
    std::vector<std::size_t> result;
    for (int i = 0; i < amount; ++i) {
        result.push_back(amount == 1 ? 0 : static_cast<std::size_t>(js_round(static_cast<double>(i * (opponents - 1)) / (amount - 1))));
    }
    return result;
}

} // namespace

GaResult run_genetic_algorithm(const GaOptions& input) {
    return search::run_deployment_trial(input, search::DeploymentTrial::standard, nullptr);
}

GaResult search::run_deployment_trial(const GaOptions& input, DeploymentTrial trial, DeploymentAudit* audit) {
    const auto start = Clock::now();
    auto options = input;
    options.space = std::clamp(options.space, 0, 21);
    const auto improved = options.improved_execution;
    const bool modern = options.learning_mode && options.learning_mode != LearningMode::baseline;
    auto params = parameters(options);
    const auto deadline = std::min(options.limits.deadline, options.limits.deterministic ?
        Clock::time_point::max() : expiry(start, params.milliseconds));
    SeededRng rng(options.seed);
    if (options.learning_mode == LearningMode::progression && options.improved_opponent_model) {
        std::erase_if(options.current_epoch, [&](const BattleRecord& record) {
            return record.epoch != options.epoch || record.year >= options.year;
        });
        if (options.observed_history) {
            options.history = *options.observed_history;
            std::erase_if(options.history, [&](const BattleRecord& record) { return record.epoch >= options.epoch; });
        }
        auto observed = options.history;
        observed.insert(observed.end(), options.current_epoch.begin(), options.current_epoch.end());
        if (auto model = model_player(observed, options.controllers)) options.behavior = std::move(model);
    }
    const auto opponents = sample_opponents(options, rng, params.opponents);
    GaResult result;
    result.configured_generations = params.generations;
    const Chromosomes make(options.space, options.valor);
    const bool learned = modern && improved && options.space > 0;
    auto population = learned ? seed_adaptive(options, make, rng, params.count) :
        modern ? seed_learned(options, make, rng, params.count) : seed_baseline(options, make, rng, params.count);
    if (improved && !learned && options.space > 0) interleave_exploration(population, make, options.seed, params.count);
    const bool lottery = trial == DeploymentTrial::lottery;
    if (lottery) for (auto& entry : population) entry = individual(make.random(rng));
    params.count = count_of(population);
    result.configured_population = params.count;
    FormationEvaluator evaluator(options, opponents, result, deadline);
    std::vector<std::size_t> indices(opponents.size());
    std::iota(indices.begin(), indices.end(), 0);
    auto ranked = indices;
    std::ranges::stable_sort(ranked, {}, [&](auto index) { return -opponents[index].weight; });
    const auto prefix = [](const auto& pool, int count) { return std::span(pool).first(static_cast<std::size_t>(std::min(count, count_of(pool)))); };
    if (trial == DeploymentTrial::distinct && ranked.size() > 2) {
        const auto first = composition(opponents[ranked.front()].formation);
        const auto next = std::find_if(ranked.begin() + 1, ranked.end(), [&](auto n) {
            return composition(opponents[n].formation) != first;
        });
        if (next != ranked.end()) std::rotate(ranked.begin() + 1, next, next + 1);
    }
    const auto spread_screen = spread_indices(2, count_of(opponents));
    const auto spread_refine = spread_indices(4, count_of(opponents));
    const auto screen = improved ? prefix(ranked, 2) : std::span(spread_screen);
    const auto refine = improved ? prefix(ranked, 4) : std::span(spread_refine);
    if (audit) for (auto n : screen) audit->screen.push_back(static_cast<int>(n));
    const int base_refinement = options.difficulty == Difficulty::hard ? 12 : options.difficulty == Difficulty::normal ? 8 : 4;
    int refinement_limit = base_refinement;
    int finalist_limit = 2 + static_cast<int>(index(options.difficulty));
    int refinement_seeds = std::min(2, params.seeds_per_opponent);
    const bool adaptive = improved && !options.compact && options.space > 0;
    // The first four screens double as a throughput sample. Resize only
    // before ranking, keeping every candidate on the same nested panels.
    const auto plan = [&] {
        double budget = static_cast<double>(options.limits.max_battles);
        if (deadline != Clock::time_point::max()) {
            const double elapsed_ms = std::max(0.001, elapsed(start));
            const double remaining = std::chrono::duration<double, std::milli>(deadline - Clock::now()).count();
            budget = std::min(budget, static_cast<double>(result.battles) * (1 + std::max(0.0, remaining) / elapsed_ms));
        }
        params.count = std::min(params.count, static_cast<int>(std::clamp(std::floor(budget / 10), 6.0, 18.0)));
        population.resize(static_cast<std::size_t>(params.count));
        result.configured_population = params.count;
        refinement_limit = std::min(base_refinement, (params.count + 2) / 3);
        if (budget < 240) finalist_limit = 2;
        if (budget < 480) refinement_seeds = 1;
        // A finalist already has the screen and refinement results in cache.
        const int cost = params.count * count_of(screen) +
            refinement_limit * (count_of(refine) * refinement_seeds - count_of(screen)) +
            finalist_limit * (count_of(indices) * params.seeds_per_opponent - count_of(refine) * refinement_seeds);
        params.generations = static_cast<int>(std::clamp(std::ceil(budget / std::max(1, cost - 2 * count_of(indices))),
            1.0, static_cast<double>(params.generations)));
        result.configured_generations = params.generations;
    };
    std::optional<Individual> best, screened, refined;
    const auto update = [](std::optional<Individual>& destination, const Individual& challenger) {
        if (!destination || better(challenger, *destination)) destination = challenger;
    };
    const auto evaluate_batch = [&](std::vector<Individual>& batch, std::span<const std::size_t> trials, int seed_count) {
        std::vector<optimization::Score> scores;
        for (const auto& candidate : batch) {
            const auto value = evaluator.evaluate(candidate, trials, seed_count);
            if (!value) return false;
            scores.push_back(*value);
        }
        for (std::size_t i = 0; i < scores.size(); ++i) {
            batch[i].score = scores[i];
            evaluator.remember(batch[i]);
        }
        return true;
    };
    for (int generation = 1; generation <= params.generations && !population.empty() && !opponents.empty(); ++generation) {
        if (improved) {
            for (std::size_t i = 0; i < population.size(); ++i) {
                if (adaptive && generation == 1 && i == 4) plan();
                auto& candidate = population[i];
                const auto value = evaluator.evaluate(candidate, screen, 1);
                if (!value) break;
                candidate.score = *value;
                evaluator.remember(candidate);
                if (generation == 1) {
                    ++result.evaluated_initial_population;
                    result.random_starts += candidate.random;
                    result.historical_starts += candidate.source != CandidateSource::search;
                    result.elite_evaluations += candidate.source == CandidateSource::elite;
                }
                update(screened, candidate);
            }
            if (result.stop != SearchStop::completed) break;
        } else {
            if (!evaluate_batch(population, screen, 1)) break;
            if (generation == 1) result.evaluated_initial_population = count_of(population);
        }
        std::ranges::stable_sort(population, better);
        if (audit) {
            auto& trace = audit->generations.emplace_back();
            for (const auto& c : population) {
                trace.mean_screen += c.score.fitness / count_of(population);
                trace.children += c.crossed || c.mutated;
                trace.crossed += c.crossed;
                trace.mutated += c.mutated;
                trace.crossed_better += c.crossed && optimization::better(c.score, c.parent_screen);
                trace.mutated_better += c.mutated && optimization::better(c.score, c.parent_screen);
            }
        }
        const auto top = prefix(population, refinement_limit);
        std::vector<Individual> refinement(top.begin(), top.end());
        if (trial == DeploymentTrial::distinct && refinement.size() >= 3) {
            // Reserve a slot when the leaders all share a roster.
            const auto first = composition(refinement.front().units);
            if (std::ranges::all_of(refinement, [&](const auto& c) { return composition(c.units) == first; })) {
                const auto alt = std::ranges::find_if(population, [&](const auto& c) { return composition(c.units) != first; });
                if (alt != population.end()) refinement.back() = *alt;
            }
        }
        if (generation == 1 && options.observe_screen) {
            for (const auto& c : population) {
                options.observe_screen(c.units, std::ranges::find(refinement, c.hash, &Individual::hash) != refinement.end());
            }
        }
        const auto seed_count = refinement_seeds;
        if (improved) {
            for (auto& candidate : refinement) {
                const auto value = evaluator.evaluate(candidate, refine, seed_count);
                if (!value) break;
                candidate.score = *value;
                update(refined, candidate);
            }
            if (result.stop != SearchStop::completed) break;
        } else if (!evaluate_batch(refinement, refine, seed_count)) break;
        std::ranges::stable_sort(refinement, better);
        const auto top_finalists = prefix(refinement, finalist_limit);
        std::vector<Individual> finalists(top_finalists.begin(), top_finalists.end());
        if (modern || improved) {
            for (auto& candidate : finalists) {
                const auto value = evaluator.evaluate(candidate, indices, params.seeds_per_opponent);
                if (!value) break;
                candidate.score = *value;
                ++result.finalist_evaluations;
                if (options.observe_finalist) options.observe_finalist(candidate.units, value->priority, value->fitness);
                update(best, candidate);
            }
            if (result.stop != SearchStop::completed) break;
        } else {
            if (!evaluate_batch(finalists, indices, params.seeds_per_opponent)) break;
            result.finalist_evaluations += finalists.size();
        }
        std::ranges::stable_sort(finalists, better);
        update(best, finalists.front());
        result.diversity.push_back(diversity_of(population));
        result.completed_generations = generation;
        result.fitness_history.push_back(best->score.fitness);
        for (const auto& candidate : finalists) {
            for (const auto& unit : candidate.units) {
                ++result.class_appearances[index(unit.unit_class)];
                result.tier_sum[index(unit.unit_class)] += unit.tier;
            }
        }
        if (options.limits.progress) options.limits.progress({generation, params.generations, result.battles,
            best->score.fitness, elapsed(start), false});
        if (generation >= params.generations || stopped(options.limits, deadline, 0,
            std::numeric_limits<std::size_t>::max(), result.stop)) break;
        const auto elite = prefix(finalists, 2);
        std::vector<Individual> next(elite.begin(), elite.end());
        for (auto& c : next) c.crossed = c.mutated = false;
        if (lottery) {
            while (count_of(next) < params.count) next.push_back(individual(make.random(rng)));
            population = std::move(next);
            continue;
        }
        std::set<std::string> seen;
        std::map<Composition, int> copies;
        for (const auto& candidate : next) {
            seen.insert(candidate.hash);
            ++copies[composition(candidate.units)];
        }
        const auto& diversity = result.diversity.back();
        const bool collapsed = adaptive && (diversity.compositions * 2 < count_of(population) ||
            diversity.largest_composition * 3 > count_of(population));
        if (collapsed) ++result.mutation_boosts;
        std::vector<optimization::Score> parent_scores;
        for (const auto& parent : refinement) parent_scores.push_back(parent.score);
        int duplicate_attempts = 0;
        while (count_of(next) < params.count) {
            if (adaptive && duplicate_attempts >= params.count * 8) break;
            const auto& a = refinement[optimization::select_tournament(parent_scores, 3, rng)];
            const auto& b = refinement[optimization::select_tournament(parent_scores, 3, rng)];
            const bool crossed = rng.next() < 0.75;
            auto units = crossed ? make.crossover(a.units, b.units, rng) : a.units;
            const bool mutated = rng.next() < (collapsed ? 0.95 : 0.70);
            if (mutated) units = make.mutate(units, rng);
            const bool fresh = adaptive && (duplicate_attempts >= params.count * 2 || (collapsed && next.size() == 2));
            if (fresh) units = make.random(rng);
            auto candidate = individual(std::move(units));
            if (audit && !fresh) {
                candidate.crossed = crossed;
                candidate.mutated = mutated;
                candidate.parent_screen = std::ranges::find(population, a.hash, &Individual::hash)->score;
            }
            if (adaptive) {
                auto& peers = copies[composition(candidate.units)];
                if (seen.contains(candidate.hash) || (peers >= std::max(2, params.count / 4) && duplicate_attempts < params.count * 2)) {
                    ++duplicate_attempts;
                    ++result.duplicate_retries;
                    continue;
                }
                ++peers;
            } else if ((modern || improved) && seen.contains(candidate.hash) && duplicate_attempts++ < params.count * 4) continue;
            seen.insert(candidate.hash);
            if (candidate.hash == a.hash) candidate.source = a.source;
            next.push_back(std::move(candidate));
        }
        population = std::move(next);
    }
    result.stage = best ? SelectionStage::finalist : refined ? SelectionStage::refinement :
        screened ? SelectionStage::screen : SelectionStage::fallback;
    if (!best) best = refined ? refined : screened;
    if (!best) best = population.empty() ? individual(make.random(rng)) : individual(population.front().units, population.front().source);
    if (result.completed_generations < params.generations && Clock::now() >= deadline && result.stop == SearchStop::completed) {
        result.stop = SearchStop::deadline;
    }
    result.formation = best->units;
    result.fitness = best->score.fitness;
    result.win_rate = best->score.priority;
    result.source = best->source;
    result.player_model = options.behavior;
    if (options.behavior && (options.behavior->confidence >= 0.55 || options.behavior->predictability >= 0.25)) {
        auto ordered = classes;
        std::ranges::stable_sort(ordered, {}, [&](UnitClass cls) { return -options.behavior->proportions[index(cls)]; });
        const auto observed = std::ranges::find_if(ordered, [&](UnitClass cls) {
            return options.behavior->appearances[index(cls)] >= 0.65 && options.behavior->proportions[index(cls)] >= 0.3;
        });
        if (observed != ordered.end()) result.observed_class = *observed;
    }
    evaluator.summarize();
    result.milliseconds = elapsed(start);
    if (options.limits.progress) options.limits.progress({result.completed_generations, params.generations, result.battles,
        result.fitness, result.milliseconds, true});
    return result;
}

} // namespace mnm::magic_machines
