#include "search_internal.hpp"

#include "mnm/optimization/kernels.hpp"

#include <set>
#include <tuple>

namespace mnm::magic_machines {
namespace {

using namespace search;
using ProfileKey = std::vector<double>;
constexpr std::size_t max_alternatives = 4;

struct Trial {
    const SearchBattle* scenario;
    std::uint32_t seed;
    Side candidate;
    TacticalProfile reference;
    ProfileKey reference_key;
};

struct ScoredProfile { TacticalProfile profile; TacticalScore score; };

bool better(const TacticalScore& a, const TacticalScore& b) {
    return a.wins > b.wins || (a.wins == b.wins && a.fitness > b.fitness);
}

bool usable(const TacticalProfile& profile) { return profile.schema == 2 || profile.schema == 3; }

int units(const SearchBattle& scene) { return count_of(scene.player) + count_of(scene.opponent); }

TacticalContext legacy_context(const SearchBattle& scene) {
    TacticalContext context(7);
    const auto count = static_cast<double>(std::max(1, units(scene)));
    int tiers = 0;
    for (const auto* army : {&scene.player, &scene.opponent}) {
        for (const auto& unit : *army) {
            ++context[index(unit.unit_class)];
            tiers += unit.tier - 1;
        }
        int spread = 0;
        for (std::size_t i = 0; i < army->size(); ++i) {
            for (const auto& other : std::span(*army).subspan(i + 1)) {
                spread += domain::hex_distance((*army)[i].position, other.position);
            }
        }
        context[6] += static_cast<double>(spread) / std::max(1, count_of(*army) * (count_of(*army) - 1) * 4);
    }
    for (auto& value : std::span(context).first(5)) value /= count;
    context[5] = static_cast<double>(tiers) / std::max(1, units(scene) * 2);
    context[6] /= 2;
    return context;
}

// Each half is relative to the army's own deployment edge. Compare both
// assignments together, since one shared profile plays both perspectives.
constexpr std::size_t army_features = 20;

TacticalContext context_of(const SearchBattle& scene) {
    TacticalContext context;
    for (auto side : {Side::player, Side::opponent}) {
        const auto& own = side == Side::player ? scene.player : scene.opponent;
        const auto& enemy = side == Side::player ? scene.opponent : scene.player;
        std::array<double, army_features> values{};
        const double count = std::max(1, count_of(own));
        double armor = 0;
        for (const auto& unit : enemy) armor += base_combat_stats(unit.unit_class, unit.tier).defense;
        armor /= std::max(1, count_of(enemy));
        for (const auto& unit : own) {
            const auto stats = base_combat_stats(unit.unit_class, unit.tier);
            ++values[index(unit.unit_class)];
            values[5] += depth(unit.position, side) / 2.0;
            for (const auto& other : own) {
                values[6] += std::abs(unit.position.r - other.position.r) / (6 * std::max(1.0, count - 1));
            }
            values[7] += stats.move_speed / 2;
            values[8] += stats.hp / 300;
            values[9] += stats.range / 4.0;
            values[10] += std::max(1.0, stats.attack - armor) * stats.attack_speed / 30;
            int reach = 10;
            for (const auto& other : enemy) reach = std::min(reach, std::max(0,
                domain::hex_distance(unit.position, other.position) - ranges[index(other.unit_class)]));
            bool screened = false;
            for (const auto& other : own) {
                const int gap = domain::hex_distance(unit.position, other.position);
                screened |= other.unit_class == knight && depth(other.position, side) < depth(unit.position, side) && gap <= 3;
                if (gap == 1) values[19] += 1.0 / 6;
            }
            values[12] += unit.tier == 2;
            values[13] += unit.tier == 3;
            values[14] += stats.range == 1 ? stats.hp / 300 : 0;
            values[15] += stats.range > 1 && !screened ? 1.0 / (1 + reach) : 0;
            values[16] += stats.attack_speed / std::max(1, stats.energy);
            values[17] += screened;
            values[18] += reach / 10.0;
        }
        values[11] = count * count_of(own) / 7;
        for (const auto value : values) context.push_back(value / count);
    }
    return context;
}

double context_distance(const TacticalContext& a, const TacticalContext& b) {
    if (a.size() == 40 && b.size() == 24) {
        TacticalContext prior(a.begin(), a.begin() + 12);
        prior.insert(prior.end(), a.begin() + 20, a.begin() + 32);
        return context_distance(prior, b);
    }
    if (b.size() == 40 && a.size() == 24) return context_distance(b, a);
    if (a.size() != b.size()) return std::numeric_limits<double>::infinity();
    if (a.size() == 7) {
        double sum = 0;
        for (std::size_t i = 0; i < 7; ++i) sum += std::abs(a[i] - b[i]);
        return sum;
    }
    const auto distance = [&](std::size_t offset) {
        double sum = 0;
        for (std::size_t i = 0; i < a.size(); ++i) {
            const auto feature = i % (a.size() / 2);
            const auto weight = feature < 5 ? 0.5 : feature < 12 ? 0.25 : 0.125;
            sum += weight * std::abs(a[i] - b[(i + offset) % b.size()]);
        }
        return sum;
    };
    return std::min(distance(0), distance(a.size() / 2));
}

std::vector<SearchBattle> historical_scenarios(const PsoOptions& options, const TacticalContext& context) {
    if (!options.historical_learning) return {};
    struct Entry { SearchBattle battle; double similarity; };
    std::vector<Entry> candidates;
    for (const auto& record : std::span(options.history).last(std::min<std::size_t>(24, options.history.size()))) {
        if (record.rules != combat_rules_version || record.formation_geometry != battlefield_version ||
            record.battlefield.player.empty() || record.battlefield.opponent.empty()) continue;
        auto battle = record.battlefield;
        battle.id = "history-" + std::to_string(record.epoch) + '-' + std::to_string(record.year) + '-' + std::to_string(record.seed);
        battle.overclock = record.year == 5;
        const auto similarity = context_distance(context, context_of(battle));
        candidates.push_back({std::move(battle), similarity});
    }
    std::ranges::stable_sort(candidates, {}, [](const Entry& entry) {
        return std::tuple{entry.similarity, units(entry.battle)};
    });
    std::vector<SearchBattle> result;
    for (auto& entry : std::span(candidates).first(std::min<std::size_t>(2, candidates.size()))) {
        result.push_back(std::move(entry.battle));
    }
    return result;
}

double evidence(const TacticalAlternative& entry) {
    const auto& v = entry.validation;
    const auto samples = v.challenger ? v.challenger->samples : 0;
    const auto gain = samples && v.incumbent ? v.challenger->fitness - v.incumbent->fitness +
        static_cast<double>(v.challenger->wins - v.incumbent->wins) / samples : 0;
    return gain * samples / (samples + 8.0) + 0.02 * std::clamp(entry.uses, 0, 5);
}

std::vector<TacticalAlternative> update_alternatives(const TacticalMemory& memory,
    std::vector<TacticalAlternative> candidates, const TacticalContext& context) {
    candidates.insert(candidates.end(), memory.alternatives.begin(), memory.alternatives.end());
    std::set<ProfileKey> seen{profile_key(memory.incumbent)};
    std::vector<TacticalAlternative> kept;
    while (!candidates.empty() && kept.size() < max_alternatives) {
        const auto rank = [&](const TacticalAlternative& entry) {
            double novelty = 1;
            for (const auto& other : kept) novelty = std::min(novelty, context_distance(entry.context, other.context));
            return evidence(entry) + 0.1 * novelty + 0.1 / (1 + context_distance(context, entry.context));
        };
        const auto best = std::ranges::max_element(candidates, {}, rank);
        if (seen.insert(profile_key(best->profile)).second) kept.push_back(*best);
        candidates.erase(best);
    }
    return kept;
}

std::vector<Trial> make_trials(std::span<const SearchBattle> scenes, std::uint32_t seed,
    std::span<const TacticalProfile> references) {
    std::vector<std::pair<TacticalProfile, ProfileKey>> unique;
    for (const auto& ref : references) {
        auto key = profile_key(ref);
        const auto old = std::ranges::find_if(unique, [&](const auto& entry) { return entry.second == key; });
        if (old == unique.end()) unique.emplace_back(ref, std::move(key));
        else old->first = ref;
    }
    const auto streams = seeds(seed, scenes.size());
    std::vector<Trial> result;
    for (std::size_t i = 0; i < scenes.size(); ++i) {
        for (const auto& [reference, key] : unique) {
            for (const auto side : {Side::opponent, Side::player}) result.push_back({&scenes[i], streams[i], side, reference, key});
        }
    }
    return result;
}

std::pair<ValidationStatus, const char*> verdict(const TacticalScore& incumbent, const TacticalScore& challenger,
    const TacticalPromotion& thresholds) {
    if (incumbent.samples < thresholds.minimum_samples || challenger.samples != incumbent.samples) return {ValidationStatus::insufficient, "samples"};
    for (std::size_t i = 0; i < incumbent.sides.size(); ++i) {
        if (!incumbent.sides[i].samples || incumbent.sides[i].samples != challenger.sides[i].samples) return {ValidationStatus::insufficient, "samples"};
    }
    for (std::size_t i = 0; i < incumbent.sides.size(); ++i) {
        if (challenger.sides[i].wins < incumbent.sides[i].wins) return {ValidationStatus::retained, "side_wins"};
        if (incumbent.sides[i].fitness - challenger.sides[i].fitness > thresholds.max_side_fitness_loss) return {ValidationStatus::retained, "side_fitness"};
    }
    for (const auto& [key, incumbent_score] : incumbent.contexts) {
        const auto found = challenger.contexts.find(key);
        if (found == challenger.contexts.end() || found->second.samples != incumbent_score.samples ||
            incumbent_score.fitness - found->second.fitness > thresholds.max_context_fitness_loss) return {ValidationStatus::retained, "context_fitness"};
    }
    if (challenger.wins < incumbent.wins) return {ValidationStatus::retained, "wins"};
    if (challenger.fitness - incumbent.fitness < thresholds.fitness_gain) return {ValidationStatus::retained, "gain"};
    return {ValidationStatus::accepted, "accepted"};
}

SearchBattle mirrored(SearchBattle scene) {
    scene.id = "mirrored";
    std::swap(scene.player, scene.opponent);
    for (auto side : {Side::player, Side::opponent}) {
        for (auto& unit : side == Side::player ? scene.player : scene.opponent) {
            unit.side = side;
            unit.position.q = 9 - unit.position.q - 2 * (unit.position.r / 2);
        }
    }
    return scene;
}

class PairedEvaluator {
public:
    PairedEvaluator(const SearchLimits& settings, PsoResult& result, TacticalAudit* audit) : limits_{settings}, result_{result}, audit_(audit) {}

    std::optional<TacticalScore> evaluate(const TacticalProfile& candidate, std::span<const Trial> trials,
        Clock::time_point deadline, std::size_t budget) {
        TacticalScore scorecard;
        auto profile = profile_key(candidate);
        for (const auto& trial : trials) {
            if (limits_.cancelled && limits_.cancelled()) {
                result_.stop = SearchStop::cancelled;
                return {};
            }
            const auto key = Key{profile, trial.scenario->id, trial.seed, trial.candidate, trial.reference_key};
            auto cached = cache_.find(key);
            if (cached == cache_.end()) {
                if (stopped(limits_, deadline, result_.battles, budget, result_.stop)) return {};
                const auto battle = simulate(*trial.scenario, trial.seed,
                    trial.candidate == Side::player ? candidate : trial.reference,
                    trial.candidate == Side::opponent ? candidate : trial.reference);
                cached = cache_.emplace(key, score(battle, trial.candidate)).first;
                ++result_.battles;
            } else ++result_.cache_hits;
            const auto entry = cached->second;
            for (auto* group : {static_cast<TrialGroup*>(&scorecard), &scorecard.sides[index(trial.candidate)],
                &scorecard.contexts[trial.scenario->id]}) {
                ++group->samples;
                group->wins += entry.won;
                group->fitness += entry.fitness;
            }
        }
        const auto normalize = [](TrialGroup& row) { row.fitness /= std::max(1, row.samples); };
        normalize(scorecard);
        for (auto& side : scorecard.sides) normalize(side);
        for (auto& [key, group] : scorecard.contexts) normalize(group);
        ++result_.candidate_evaluations;
        profiles_.insert(std::move(profile));
        result_.distinct_profiles = profiles_.size();
        return scorecard;
    }

    TacticalValidation validate(const char* stage, const TacticalProfile& incumbent, const TacticalProfile& challenger,
        std::span<const Trial> trials, Clock::time_point deadline, const TacticalPromotion& promotion,
        std::span<const Trial> extra = {}) {
        const auto started = Clock::now();
        const auto before = result_.battles;
        auto current = evaluate(incumbent, trials, deadline, limits_.max_battles);
        auto candidate = current ? evaluate(challenger, trials, deadline, limits_.max_battles) : std::nullopt;
        bool extended = false;
        const auto cost = 2 * extra.size();
        const double ms = elapsed(started) / std::max(1.0, static_cast<double>(result_.battles - before));
        if (!extra.empty() && current && candidate && current->wins == candidate->wins &&
            candidate->fitness > current->fitness && cost <= limits_.max_battles - result_.battles &&
            expiry(Clock::now(), ms * static_cast<double>(cost)) < deadline) {
            const auto mirror_start = Clock::now();
            const auto prior = result_.battles;
            extended = true;
            if (result_.match_seeds.back() != extra.front().seed) result_.match_seeds.push_back(extra.front().seed);
            // Reuse the cached first panel. Only a complete paired extension can promote.
            std::vector<Trial> combined(trials.begin(), trials.end());
            combined.insert(combined.end(), extra.begin(), extra.end());
            current = evaluate(incumbent, combined, deadline, limits_.max_battles);
            candidate = current ? evaluate(challenger, combined, deadline, limits_.max_battles) : std::nullopt;
            if (audit_) audit_->mirror.record(result_.battles - prior, mirror_start);
        }
        const auto milliseconds = elapsed(started);
        result_.validation_ms += milliseconds;
        const auto [status, reason] = current && candidate ? verdict(*current, *candidate, promotion) :
            std::pair{ValidationStatus::deadline, result_.stop == SearchStop::cancelled ? "cancelled" :
                result_.stop == SearchStop::evaluation_budget ? "evaluation_budget" : "deadline"};
        TacticalValidation validation{status, std::move(current), std::move(candidate), result_.battles - before, milliseconds};
        result_.attempts.push_back({stage, reason, challenger, validation, extended});
        return validation;
    }

private:
    using Key = std::tuple<ProfileKey, std::string, std::uint32_t, Side, ProfileKey>;
    const SearchLimits& limits_;
    PsoResult& result_;
    TacticalAudit* audit_;
    std::map<Key, domain::BattleScore> cache_;
    std::set<ProfileKey> profiles_;
};

std::vector<optimization::Particle> initialize_swarm(const TacticalProfile& incumbent, const TacticalProfile& fixed,
    const TacticalAlternative* warm, std::span<const UnitClass> active, int count, std::uint32_t seed, SeededRng& rng) {
    const auto base = profile_vector(incumbent, active);
    std::set<std::vector<int>> keys;
    std::vector<std::vector<double>> positions;
    const auto add = [&](std::vector<double> position) {
        std::vector<int> key;
        for (const auto value : position) key.push_back(js_round(value * 1000));
        if (keys.insert(std::move(key)).second) positions.push_back(std::move(position));
    };
    add(base);
    if (warm) add(profile_vector(normalized(warm->profile), active));
    add(profile_vector(fixed, active));
    auto jitter = base;
    for (auto& value : jitter) value = fraction(value + (rng.next() * 2 - 1) * 0.28);
    add(std::move(jitter));
    auto variant = base;
    for (std::size_t i = 0; i < variant.size(); ++i) {
        const auto phase = (i + seed % 3) % 3;
        variant[i] = phase == 0 ? std::max(variant[i], 0.8) : phase == 1 ? std::min(variant[i], 0.25) : 0.5;
    }
    add(std::move(variant));
    while (count_of(positions) < count) {
        auto random = base;
        for (auto& value : random) value = rng.next();
        add(std::move(random));
    }
    std::vector<optimization::Particle> swarm;
    for (const auto& position : std::span(positions).first(static_cast<std::size_t>(count))) {
        auto velocity = position;
        for (auto& value : velocity) value = (rng.next() - 0.5) * 0.28;
        swarm.push_back({position, std::move(velocity), position, {-1, -std::numeric_limits<double>::infinity()}});
    }
    return swarm;
}

double help_weight(const TacticalProfile& profile, UnitClass cls) {
    const auto& w = profile.classes[index(cls)];
    return cls == knight ? w.targeting.primary : w.assistance;
}

TacticalProfile decode_position(const TacticalProfile& incumbent, std::span<const UnitClass> active,
    const SearchBattle& current, std::span<const double> position) {
    constexpr double limit = 0.6;
    auto profile = with_vector(incumbent, active, position);
    // Bound only competing helpers. Collect both armies before applying
    // the constraint so deployment order cannot affect the shared profile.
    std::array<bool, 5> competing{};
    for (const auto* army : {&current.player, &current.opponent}) {
        for (const auto& ally : *army) {
            if (ranges[index(ally.unit_class)] == 1) continue;
            const auto eager = [&](const auto& u) {
                return &u != &ally && help_weight(profile, u.unit_class) > limit;
            };
            if (std::ranges::count_if(*army, eager) < 2) continue;
            for (const auto& u : *army) if (eager(u)) competing[index(u.unit_class)] = true;
        }
    }
    for (auto cls : active) {
        if (competing[index(cls)]) {
            auto& w = profile.classes[index(cls)];
            auto& preference = cls == knight ? w.targeting.primary : w.assistance;
            preference = std::min(preference, std::max(limit, help_weight(incumbent, cls)));
        }
    }
    return profile;
}

void restore_diversity(std::vector<optimization::Particle>& swarm, SeededRng& rng) {
    const auto ranked = [](const auto& a, const auto& b) { return optimization::better(a.best_score, b.best_score); };
    const auto [leader, weakest] = std::ranges::minmax_element(swarm, ranked);
    // Restart one particle around the strongest known point. Its old score is
    // still in the shortlist. The leader and the remaining ring keep their memory.
    for (std::size_t d = 0; d < weakest->position.size(); ++d) {
        weakest->position[d] = fraction(leader->personal_best[d] + 0.5 * (2 * rng.next() - 1));
        weakest->velocity[d] = 0;
    }
    weakest->personal_best = weakest->position;
    weakest->best_score = {-1, -std::numeric_limits<double>::infinity()};
}

} // namespace

TacticalMemory recover_tactical_memory(TacticalMemory saved, std::span<const TacticalProfile> compatible_legacy) {
    TacticalMemory fresh;
    if (saved.version == fresh.version && saved.rules == fresh.rules && saved.geometry == fresh.geometry &&
        saved.policy == fresh.policy && usable(saved.incumbent)) {
        saved.incumbent = normalized(saved.incumbent);
        std::erase_if(saved.alternatives, [](const auto& item) {
            return !usable(item.profile) || (item.context.size() != 7 && item.context.size() != 24 && item.context.size() != 40) || item.validation.status != ValidationStatus::accepted;
        });
        std::erase_if(saved.migration_candidates, [](const auto& item) { return !usable(item); });
        for (auto& profile : saved.migration_candidates) profile = normalized(profile);
        if (saved.alternatives.size() > max_alternatives) saved.alternatives.resize(max_alternatives);
        if (saved.migration_candidates.size() > max_alternatives) saved.migration_candidates.resize(max_alternatives);
        return saved;
    }
    std::set<ProfileKey> seen{profile_key(fresh.incumbent)};
    for (const auto& candidate : compatible_legacy) {
        if (!usable(candidate)) continue;
        auto profile = normalized(candidate);
        if (seen.insert(profile_key(profile)).second) fresh.migration_candidates.push_back(profile);
        if (fresh.migration_candidates.size() == max_alternatives) break;
    }
    return fresh;
}

void apply_shared_tactics(CombatOptions& combat, const TacticalProfile& profile, TacticalApplication application) {
    for (std::size_t side = 0; side < application.apply.size(); ++side) {
        const bool apply = application.enabled && application.apply[side];
        combat.controllers[side] = apply ? CombatController::advanced : CombatController::basic;
        combat.weights[side] = apply ? profile.classes : TacticalProfile{}.classes;
    }
}

ValidationStatus decide_tactical_promotion(const TacticalScore& incumbent, const TacticalScore& challenger,
    const TacticalPromotion& thresholds) {
    return verdict(incumbent, challenger, thresholds).first;
}

PsoResult run_shared_pso(const PsoOptions& options) {
    return search::run_tactical_trial(options, search::TacticalTrial::standard);
}

PsoResult search::run_tactical_trial(const PsoOptions& options, TacticalTrial variant, TacticalAudit* audit) {
    const bool uniform = variant == TacticalTrial::uniform || variant == TacticalTrial::local;
    const auto start = Clock::now();
    PsoResult result;
    result.application = options.application;
    auto& memory = result.memory;
    memory = recover_tactical_memory(options.historical_learning ? options.memory : TacticalMemory{});
    result.profile = memory.incumbent;
    const auto finish = [&] {
        if (result.stop == SearchStop::cancelled) {
            memory = recover_tactical_memory(options.historical_learning ? options.memory : TacticalMemory{});
            result.profile = memory.incumbent;
            result.source = ProfileSource::incumbent;
        }
        result.milliseconds = elapsed(start);
        return std::move(result);
    };
    const auto difficulty_budget = options.difficulty == Difficulty::hard ? 2000 :
        options.difficulty == Difficulty::normal ? 1000 : 750;
    const auto budget = options.budget_ms.value_or((options.application.apply[0] + options.application.apply[1]) * difficulty_budget);
    const auto deadline = std::min(options.limits.deadline,
        options.limits.deterministic ? Clock::time_point::max() : expiry(start, budget));
    const auto year = std::clamp(options.year, 1, 5);
    auto current = options.battle;
    current.id = "current";
    const auto context = context_of(current);
    const auto history = historical_scenarios(options, context);
    result.history_scenarios = count_of(history);
    result.incumbent_age = memory.validated_epoch ? std::max(0, options.epoch - memory.validated_epoch) : 0;
    for (const auto cls : sorted_classes) {
        if (std::ranges::any_of(current.player, [&](const auto& unit) { return unit.unit_class == cls; }) ||
            std::ranges::any_of(current.opponent, [&](const auto& unit) { return unit.unit_class == cls; })) result.active_classes.push_back(cls);
    }
    result.training_seeds = seeds(options.seed + 4099, 1);
    result.match_seeds = seeds(options.seed + 99991, 2);
    result.persistent_seeds = seeds(options.seed + 200003, 4);
    if (!options.application.enabled || (!options.application.apply[0] && !options.application.apply[1])) {
        result.stop = SearchStop::disabled;
        result.source = ProfileSource::disabled;
        return finish();
    }
    if (current.player.empty() || current.opponent.empty()) {
        result.stop = SearchStop::insufficient;
        return finish();
    }
    const auto synthetic = [&](int offset) {
        constexpr std::array kinds{Archetype::infiltration, Archetype::ranged, Archetype::aggressive, Archetype::compact};
        return benchmark_battle(Partition::tactical, year, kinds[static_cast<std::size_t>((year + offset) % 4)],
            static_cast<int>(options.seed % 2)).battle;
    };
    const TacticalProfile fixed;
    const std::array validation_scenarios{current, history.empty() ? synthetic(0) : history[0]};
    const std::array persistent_scenarios{current, history.size() < 2 ? synthetic(1) : history[1], synthetic(2), synthetic(3)};
    PairedEvaluator evaluator(options.limits, result, audit);
    const auto promote = [&](const TacticalProfile& profile, const TacticalValidation& validation, bool reviewed) {
        memory.incumbent = profile;
        ++memory.revision;
        memory.validated_epoch = options.epoch;
        if (reviewed) memory.reviewed_epoch = options.epoch;
        memory.incumbent_context = context;
        memory.validation = validation;
    };
    if (!memory.migration_candidates.empty()) {
        const auto trials = make_trials(persistent_scenarios, options.seed + 290011, std::span(&fixed, 1));
        std::vector<TacticalAlternative> useful;
        for (const auto& saved : memory.migration_candidates) {
            const auto profile = with_vector(memory.incumbent, result.active_classes, profile_vector(saved, result.active_classes));
            const auto validation = evaluator.validate("migration", memory.incumbent, profile, trials, deadline, options.promotion);
            if (!result.migration_validation) result.migration_validation = validation;
            if (validation.status == ValidationStatus::deadline) {
                result.migration_validation = validation;
                return finish();
            }
            if (validation.status == ValidationStatus::accepted) useful.push_back({profile, options.epoch, context, validation});
        }
        memory.migration_candidates.clear();
        if (!useful.empty()) {
            std::ranges::stable_sort(useful, [](const auto& a, const auto& b) { return better(*a.validation.challenger, *b.validation.challenger); });
            auto chosen = useful.front();
            useful.erase(useful.begin());
            result.migration_validation = chosen.validation;
            promote(chosen.profile, chosen.validation, false);
            memory.alternatives = update_alternatives(memory, std::move(useful), context);
            result.profile = memory.incumbent;
            result.source = ProfileSource::migrated;
        }
    }
    const auto incumbent = memory.incumbent;
    const auto incumbent_key = profile_key(incumbent);
    TacticalAlternative* warm = nullptr;
    double best_context = -std::numeric_limits<double>::infinity();
    for (auto& entry : memory.alternatives) {
        const auto distance = context_distance(entry.context.size() == 7 ? legacy_context(current) : context, entry.context);
        const auto rank = evidence(entry) - distance;
        if (distance < 1.1 && rank > best_context &&
            profile_vector(entry.profile, result.active_classes) != profile_vector(incumbent, result.active_classes)) {
            warm = &entry;
            best_context = rank;
        }
    }
    const auto iterations = options.compact ? 3 : options.difficulty == Difficulty::hard ? 7 : 5;
    const auto training_start = Clock::now();
    const auto training_deadline = deadline == Clock::time_point::max() ? deadline : start +
        std::chrono::duration_cast<Clock::duration>((deadline - start) * 0.70);
    SeededRng rng(options.seed);
    auto training = make_trials(std::span(&current, 1), options.seed + 4099, std::span(&incumbent, 1));
    const std::array references{incumbent, fixed};
    const auto match = make_trials(validation_scenarios, options.seed + 99991, references);
    auto match_thresholds = options.promotion;
    match_thresholds.minimum_samples = std::min(match_thresholds.minimum_samples, count_of(match));
    match_thresholds.fitness_gain = 0.01;
    const auto persistent_cost = 4 * match.size();
    const bool reserve_review = options.historical_learning && options.persistent_budget_ms > 0 &&
        options.limits.max_battles - result.battles >= persistent_cost + 2 * match.size() + 4 * training.size();
    // Both challengers can request a mirrored extension. The second reuses
    // the incumbent on both panels, so at most three profiles pay 1.5 panels.
    // Keep room for the initial and first moved pair even at a low ceiling.
    const auto remaining = options.limits.max_battles - result.battles;
    const auto reserve_match = reserve_review ? std::min(remaining - persistent_cost - 4 * training.size(),
        3 * (match.size() + (variant == TacticalTrial::no_mirror ? 0 : match.size() / 2))) : 2 * match.size();
    const auto reserved = reserve_match + (reserve_review ? persistent_cost : 0);
    const auto training_budget = std::max(result.battles, options.limits.max_battles - std::min(options.limits.max_battles, reserved));
    // Reserve a full moved round before allocating the initial population.
    const auto available = training_budget - result.battles;
    const auto count = std::clamp<std::size_t>(available / (2 * training.size()), 2,
        options.difficulty == Difficulty::hard ? 5 : 4);
    auto swarm = initialize_swarm(incumbent, fixed, warm, result.active_classes, static_cast<int>(count), options.seed, rng);
    // The uniform control shares decoding, evaluation, reselection and validation,
    // but each proposal is independent of the velocity and best positions.
    SeededRng proposals(options.seed);
    const auto draw = [&](auto& particle) {
        if (variant == TacticalTrial::local) {
            particle.position = profile_vector(incumbent, result.active_classes);
            for (auto& coordinate : particle.position) coordinate = fraction(coordinate + (proposals.next() - 0.5) * 0.4);
        } else for (auto& coordinate : particle.position) coordinate = proposals.next();
    };
    if (uniform) for (auto& particle : std::span(swarm).subspan(1)) draw(particle);
    const auto before_training = result.battles;
    const auto fits = [&](std::size_t cost) {
        const auto average = elapsed(training_start) / std::max(1.0, static_cast<double>(result.battles - before_training));
        return cost <= training_budget - result.battles &&
            expiry(Clock::now(), average * static_cast<double>(cost)) < training_deadline;
    };
    std::vector<ScoredProfile> shortlist;
    std::optional<TacticalScore> global;
    const auto remember = [&](const TacticalProfile& candidate, const TacticalScore& scorecard) {
        const auto key = profile_key(candidate);
        if (key == incumbent_key) return;
        auto existing = std::ranges::find_if(shortlist, [&](const auto& entry) { return profile_key(entry.profile) == key; });
        if (existing == shortlist.end()) shortlist.push_back({candidate, scorecard});
        else *existing = {candidate, scorecard};
    };
    const auto progress = [&](bool done) {
        if (options.limits.progress) options.limits.progress({result.completed_updates, iterations - 1, result.battles,
            result.best_fitness.value_or(0), elapsed(start), done});
    };
    for (int iteration = 0; iteration < iterations; ++iteration) {
        std::size_t evaluated = 0;
        bool improved = false;
        double total = 0;
        const auto prior_updates = result.evaluated_updates;
        for (std::size_t i = 0; i < swarm.size(); ++i) {
            // Re-estimate on slow devices after two initial paired evaluations.
            if (iteration == 0 && i == 2) {
                while (swarm.size() > 2 && !fits((2 * swarm.size() - i) * training.size())) swarm.pop_back();
                if (i == swarm.size()) break;
            }
            auto& particle = swarm[i];
            const auto before = result.battles;
            const auto candidate = decode_position(incumbent, result.active_classes, current, particle.position);
            const auto began = audit ? Clock::now() : Clock::time_point{};
            const auto scorecard = evaluator.evaluate(candidate, training, training_deadline, training_budget);
            if (audit) {
                auto& stage = !iteration ? audit->initial : particle.best_score.priority < 0 ? audit->recovery : audit->updates;
                stage.record(result.battles - before, began);
            }
            if (!scorecard) break;
            if (iteration == 0 && i == 1 && warm && profile_key(candidate) != incumbent_key &&
                particle.position == profile_vector(warm->profile, result.active_classes)) {
                result.warm_alternatives = 1;
                ++warm->uses;
            }
            ++evaluated;
            if (!iteration) ++result.initial_evaluations;
            else if (particle.best_score.priority < 0) ++result.recovery_evaluations;
            else if (result.battles > before) ++result.evaluated_updates;
            total += scorecard->fitness;
            if (!result.initial_fitness) result.initial_fitness = scorecard->fitness;
            const optimization::Score current_score{static_cast<double>(scorecard->wins), scorecard->fitness};
            if (optimization::better(current_score, particle.best_score)) {
                particle.best_score = current_score;
                particle.personal_best = particle.position;
            }
            if (!global || better(*scorecard, *global)) {
                global = scorecard;
                improved = true;
            }
            remember(candidate, *scorecard);
        }
        if (evaluated != swarm.size()) break;
        if (iteration > 0 && result.evaluated_updates > prior_updates) ++result.completed_updates;
        result.completed_iterations = result.completed_updates;
        result.mean_fitness = total / count_of(swarm);
        result.best_fitness = global->fitness;
        result.stagnant_iterations = improved ? 0 : result.stagnant_iterations + 1;
        std::vector<double> center(swarm.front().position.size());
        for (std::size_t dim = 0; dim < center.size(); ++dim) {
            for (const auto& particle : swarm) center[dim] += particle.position[dim];
            center[dim] /= count_of(swarm);
        }
        double diversity = 0;
        for (const auto& particle : swarm) {
            double distance = 0;
            for (std::size_t dim = 0; dim < center.size(); ++dim) distance += std::abs(particle.position[dim] - center[dim]);
            diversity += distance / count_of(center);
        }
        result.diversity = diversity / count_of(swarm);
        if (iteration > 0) progress(false);
        const bool stalled = !uniform && result.stagnant_iterations >= 2;
        const bool recover = variant != TacticalTrial::no_recovery && stalled && !result.recoveries && iteration + 1 < iterations && fits(swarm.size() * training.size());
        if (stalled && !recover && iteration + 1 < iterations) {
            result.stop = SearchStop::stagnation;
            break;
        }
        if (variant != TacticalTrial::no_widening && iteration == 1 && iterations > 2) {
            auto wider = make_trials(validation_scenarios, options.seed + 4099, std::span(&incumbent, 1));
            const auto cost = swarm.size() * wider.size() * 2;
            if (fits(cost)) {
                const auto before = result.battles;
                const auto began = audit ? Clock::now() : Clock::time_point{};
                std::vector<ScoredProfile> rescored;
                for (const auto& particle : swarm) {
                    const auto candidate = decode_position(incumbent, result.active_classes, current, particle.personal_best);
                    const auto scorecard = evaluator.evaluate(candidate, wider, training_deadline, training_budget);
                    if (!scorecard) continue;
                    rescored.push_back({candidate, *scorecard});
                }
                if (audit) audit->widening.record(result.battles - before, began);
                if (rescored.size() != swarm.size()) break;
                training = std::move(wider);
                result.training_seeds = seeds(options.seed + 4099, 2);
                shortlist.clear();
                global.reset();
                result.stagnant_iterations = 0;
                for (std::size_t n = 0; n < swarm.size(); ++n) {
                    const auto& entry = rescored[n];
                    swarm[n].best_score = {static_cast<double>(entry.score.wins), entry.score.fitness};
                    if (!global || better(entry.score, *global)) global = entry.score;
                    remember(entry.profile, entry.score);
                }
            }
        }
        if (iteration + 1 < iterations) {
            if (uniform) std::ranges::for_each(swarm, draw);
            else optimization::advance_ring_swarm(swarm,
                {0.86 - 0.42 * iteration / (iterations - 1), 1.5, 1.5, 0.2, 0, 1}, rng);
        }
        if (recover) {
            restore_diversity(swarm, rng);
            ++result.recoveries;
            result.stagnant_iterations = 0;
        }
    }
    result.training_ms = elapsed(training_start);
    if (result.completed_updates && result.stop != SearchStop::cancelled) {
        const auto swapped = mirrored(current);
        const auto extra = variant == TacticalTrial::no_mirror ? std::vector<Trial>{} :
            make_trials(std::span(&swapped, 1), options.seed + 180001, references);
        std::ranges::stable_sort(shortlist, [](const auto& a, const auto& b) { return better(a.score, b.score); });
        for (const auto& challenger : std::span(shortlist).first(std::min<std::size_t>(2, shortlist.size()))) {
            // The incumbent panel is cached after the first comparison.
            if (result.match_validation && match.size() > options.limits.max_battles - result.battles) {
                result.stop = SearchStop::evaluation_budget;
                break;
            }
            result.match_validation = evaluator.validate("match", incumbent, challenger.profile, match, deadline, match_thresholds, extra);
            if (result.match_validation->status == ValidationStatus::accepted) {
                result.profile = challenger.profile;
                result.source = ProfileSource::searched;
                break;
            }
            if (result.match_validation->status == ValidationStatus::deadline) break;
        }
    }
    const bool periodic = memory.validated_epoch > 0 &&
        options.epoch - memory.reviewed_epoch.value_or(memory.validated_epoch) >= 2;
    std::optional<TacticalProfile> maintenance;
    if (result.source == ProfileSource::searched) maintenance = result.profile;
    else if (periodic) maintenance = with_vector(incumbent, result.active_classes, profile_vector(fixed, result.active_classes));
    std::optional<TacticalValidation> local;
    if (maintenance && profile_key(*maintenance) != incumbent_key && options.historical_learning &&
        options.persistent_budget_ms > 0 && result.stop != SearchStop::cancelled) {
        const auto trials = make_trials(persistent_scenarios, options.seed + 200003, references);
        const auto maintenance_deadline = std::min(options.limits.deadline, options.limits.deterministic ?
            Clock::time_point::max() : expiry(Clock::now(), options.persistent_budget_ms));
        const auto validation = evaluator.validate("persistent", incumbent, *maintenance, trials, maintenance_deadline, options.promotion);
        result.persistent_validation = validation;
        if (periodic && validation.status != ValidationStatus::deadline) memory.reviewed_epoch = options.epoch;
        if (validation.status == ValidationStatus::accepted) {
            std::vector<TacticalAlternative> alternatives;
            if (memory.validation && memory.validation->status == ValidationStatus::accepted) {
                alternatives.push_back({incumbent, memory.validated_epoch, memory.incumbent_context.value_or(context), *memory.validation});
            }
            promote(*maintenance, validation, true);
            memory.alternatives = update_alternatives(memory, std::move(alternatives), context);
        } else if (validation.status == ValidationStatus::retained && result.source == ProfileSource::searched) {
            // A specialist must pass a separate paired test in its own context.
            const auto swapped = mirrored(current);
            const std::array scenes{current, swapped, current, swapped};
            const auto panel = make_trials(scenes, options.seed + 310013, std::span(&incumbent, 1));
            if (2 * panel.size() <= options.limits.max_battles - result.battles && Clock::now() < maintenance_deadline) {
                local = evaluator.validate("context", incumbent, result.profile, panel, maintenance_deadline, options.promotion);
            }
        }
    }
    if (local && local->status == ValidationStatus::accepted && result.stop != SearchStop::cancelled) {
        memory.alternatives = update_alternatives(memory, {{result.profile, options.epoch, context, *local}}, context);
        result.contextual_profile_accepted = std::ranges::any_of(memory.alternatives, [&](const auto& entry) {
            return profile_key(entry.profile) == profile_key(result.profile);
        });
    }
    progress(true);
    return finish();
}

} // namespace mnm::magic_machines
