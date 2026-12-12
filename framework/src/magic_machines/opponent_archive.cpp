#include "search_internal.hpp"

#include <set>

namespace mnm::magic_machines::search {
namespace {

using enum OpponentSource;

std::vector<const BattleRecord*> observations(const GaOptions& options) {
    std::vector<const BattleRecord*> entries;
    for (const auto* source : {&options.history, &options.current_epoch}) {
        for (const auto& entry : *source) entries.push_back(&entry);
    }
    return entries;
}

std::vector<Opponent> build_archive(const GaOptions& options, SeededRng& rng, int limit) {
    const auto valor = options.opponent_valor.value_or(options.valor);
    auto all = observations(options);
    std::erase_if(all, [&](const BattleRecord* entry) {
        return entry->formation_geometry != battlefield_version ||
            !legal(entry->battlefield.player, Side::player, options.space, valor, false);
    });
    std::vector<const BattleRecord*> recent_logs;
    for (const auto& entry : options.current_epoch) {
        if (std::ranges::find(all, &entry) != all.end()) recent_logs.push_back(&entry);
    }
    if (count_of(recent_logs) > limit) recent_logs.erase(recent_logs.begin(), recent_logs.end() - limit);
    std::erase_if(all, [&](const BattleRecord* entry) { return std::ranges::find(recent_logs, entry) != recent_logs.end(); });
    auto difficult_logs = all;
    std::erase_if(difficult_logs, [&](const BattleRecord* row) {
        return row->winner != Side::player || !current_outcome(*row, options.controllers);
    });
    std::ranges::stable_sort(difficult_logs, {}, [](const BattleRecord* row) { return -row->player_hp_fraction; });
    if (count_of(difficult_logs) > limit) difficult_logs.resize(static_cast<std::size_t>(limit));
    std::set<unsigned> signatures;
    std::vector<const BattleRecord*> diverse_logs;
    for (auto it = all.rbegin(); it != all.rend() && count_of(diverse_logs) < limit; ++it) {
        unsigned signature = 0;
        for (const auto& unit : (*it)->battlefield.player) signature |= 1U << index(unit.unit_class);
        if (signatures.insert(signature).second) diverse_logs.push_back(*it);
    }
    std::set<std::string> seen;
    std::vector<Opponent> generated;
    const auto generated_count = std::max(1, js_round(limit * 0.15));
    for (int i = 0, attempt = 0; i < generated_count && attempt < generated_count * 8; ++attempt) {
        std::vector<UnitClass> roster;
        if (i % 2 == 0) roster = templates[static_cast<std::size_t>(i) % templates.size()];
        else {
            for (int slot = 0; slot < options.space; ++slot) roster.push_back(classes[static_cast<std::size_t>(rng.integer(0, 5))]);
        }
        auto army = synthetic_player(std::move(roster), options.space, valor, rng, i);
        if (!seen.insert(hash_formation(army)).second) continue;
        generated.push_back({std::move(army), {}, 0, options.year == 5, synthetic});
        ++i;
    }
    const auto unique = [&](const auto& records, OpponentSource source) {
        std::vector<Opponent> result;
        for (const auto* entry : records) {
            if (!seen.insert(hash_formation(entry->battlefield.player)).second) continue;
            const auto weights = current_outcome(*entry, options.controllers) ? entry->player_weights : TacticalProfile{};
            if (count_of(result) < limit) result.push_back({canonical_player(entry->battlefield.player), weights, 0, entry->year == 5, source});
        }
        return result;
    };
    std::array groups{unique(recent_logs, recent), unique(difficult_logs, difficult), unique(diverse_logs, diverse), std::move(generated)};
    const std::array initial_weights{0.45, 0.20, 0.20, 0.15};
    double total = 0;
    for (std::size_t i = 0; i < groups.size(); ++i) if (!groups[i].empty()) total += initial_weights[i];
    std::vector<Opponent> result;
    for (std::size_t i = 0; i < groups.size(); ++i) {
        auto& group = groups[i];
        if (group.empty()) continue;
        const auto category = initial_weights[i] / total;
        const auto take = std::min(count_of(group), std::max(1, js_round(limit * category)));
        for (auto& sample : std::span(group).first(static_cast<std::size_t>(take))) {
            sample.weight = category / take;
            result.push_back(std::move(sample));
        }
    }
    if (result.empty()) result.push_back({synthetic_player(templates[5], options.space, valor, rng, 0), {}, 1, options.year == 5});
    const auto sum = std::accumulate(result.begin(), result.end(), 0.0, [](double s, const Opponent& sample) { return s + sample.weight; });
    for (auto& sample : result) sample.weight /= sum;
    if (count_of(result) > std::max(1, limit)) result.resize(static_cast<std::size_t>(std::max(1, limit)));
    return result;
}

std::array<double, 5> category_weights(double predictability) {
    const auto value = std::isfinite(predictability) ? std::clamp(predictability, 0.0, 1.0) : 0;
    const bool lower = value <= 0.5;
    const auto offset = lower ? value * 2 : (value - 0.5) * 2;
    const auto mix = [&](double low, double mid, double high) { return lower ? low + (mid - low) * offset : mid + (high - mid) * offset; };
    return {mix(0.30, 0.55, 0.75), mix(0.30, 0.20, 0.15), mix(0.25, 0.15, 0.05), mix(0.15, 0.10, 0.05), 0};
}

std::vector<Opponent> sample_progression(const GaOptions& options, SeededRng& rng, int limit) {
    const auto valor = options.opponent_valor.value_or(options.valor);
    const bool improved = options.improved_opponent_model;
    auto recent_logs = observations(options);
    if (!improved) recent_logs.resize(options.history.size());
    std::set<std::pair<int, int>> history_slots;
    std::erase_if(recent_logs, [&](const BattleRecord* row) {
        return !history_slots.emplace(row->epoch, row->year).second || row->formation_geometry != battlefield_version || row->battlefield.player.empty();
    });
    std::ranges::reverse(recent_logs);
    auto difficult_logs = recent_logs;
    std::erase_if(difficult_logs, [&](const BattleRecord* row) {
        return row->winner != Side::player || !current_outcome(*row, options.controllers);
    });
    std::ranges::stable_sort(difficult_logs, [](const BattleRecord* a, const BattleRecord* b) {
        return b->player_hp_fraction - b->opponent_hp_fraction - (a->player_hp_fraction - a->opponent_hp_fraction) < 0;
    });
    std::set<Archetype> archetypes;
    std::vector<const BattleRecord*> diverse_logs;
    for (const auto* log : recent_logs) {
        if (archetypes.insert(archetype_for(extract_strategy(log->battlefield.player, Side::player))).second) diverse_logs.push_back(log);
    }
    const auto& behavior = options.behavior;
    // Weight a stable, repeated strategy more strongly than a historical
    // average during a transition. Keep explicit room for unseen armies.
    double stability = behavior ? fraction(behavior->predictability) : 0;
    if (improved && behavior && recent_logs.size() >= 2) {
        const auto first = extract_strategy(recent_logs[0]->battlefield.player, Side::player);
        const auto second = extract_strategy(recent_logs[1]->battlefield.player, Side::player);
        const auto shift = composition_distance(first, second);
        if (shift >= 0.5) stability *= 0.5;
        else if (shift <= 0.15) stability = std::min(0.85, stability + 0.15);
    }
    if (improved && !recent_logs.empty()) {
        const auto latest = extract_strategy(recent_logs.front()->battlefield.player, Side::player);
        std::ranges::stable_sort(diverse_logs, {}, [&](const auto* record) {
            const auto pattern = extract_strategy(record->battlefield.player, Side::player);
            return -composition_distance(latest, pattern) - 0.25 * std::abs(latest.spread - pattern.spread);
        });
    }
    const bool predict = behavior && (improved ? behavior->samples >= 2 && stability >= 0.25 :
        behavior->confidence >= 0.55 && behavior->change_rate <= 0.6);
    auto weights = category_weights(stability);
    if (improved) {
        if (behavior) {
            weights[index(difficult)] *= 1 + 0.5 * fraction(behavior->difficult_rate);
            weights[index(synthetic)] = std::max(0.10, weights[index(synthetic)]);
        }
        weights[index(predicted)] = predict ? weights[index(recent)] * 0.25 : 0;
        weights[index(recent)] -= weights[index(predicted)];
    } else {
        weights = {0.35, 0.25, 0.15, behavior && behavior->change_rate > 0.6 ? 0.30 : 0.10, 0.15};
    }
    int prediction = 0, generated = 0;
    const int offset = rng.integer(0, 10);
    const auto make_synthetic = [&]() -> std::optional<Opponent> {
        if (generated >= 20) return std::nullopt;
        if (improved && generated % 3 == 1) {
            const auto cls = classes[static_cast<std::size_t>((offset + generated / 3) % 5)];
            ++generated;
            auto army = synthetic_player(std::vector<UnitClass>(static_cast<std::size_t>(options.space), cls),
                options.space, valor, rng, generated);
            return Opponent{std::move(army), {}, 0, options.year == 5, synthetic};
        }
        const auto fixture = benchmark_battle(Partition::training, options.year, static_cast<Archetype>((offset + generated) % 10), generated);
        ++generated;
        auto army = fixture.battle.player;
        if (!legal(army, Side::player, options.space, valor) || count_of(army) != options.space) {
            army = deploy_pattern(extract_strategy(army, Side::player), Side::player, options.space, valor, rng, generated);
        }
        return Opponent{std::move(army), {}, 0, fixture.battle.overclock, synthetic};
    };
    const auto make_history = [&](const BattleRecord& row, OpponentSource source) {
        const auto& raw = row.battlefield.player;
        const auto scheduled = row.year >= 1 && row.year <= 5 ? capacity[static_cast<std::size_t>(row.year - 1)] : 7;
        const auto army = legal(raw, Side::player, options.space, valor) &&
            (!improved || count_of(raw) >= options.space || count_of(raw) < row.army_capacity.value_or(scheduled))
            ? canonical_player(raw) : deploy_pattern(extract_strategy(raw, Side::player), Side::player,
                options.space, valor, rng, row.year, improved);
        return Opponent{army, current_outcome(row, options.controllers) ? row.player_weights : TacticalProfile{}, 0,
            options.year == 5, source};
    };
    struct Group { OpponentSource source; std::vector<const BattleRecord*> logs; std::size_t consumed{}; int chosen{}; };
    std::vector<Group> groups{{recent, std::move(recent_logs)}, {difficult, std::move(difficult_logs)},
        {predicted, {}}, {diverse, std::move(diverse_logs)}, {synthetic, {}}};
    std::set<std::string> seen;
    std::vector<Opponent> sampled;
    const auto accept = [&](Opponent sample) {
        const auto key = hash_formation(sample.formation);
        if (seen.contains(key) || !legal(sample.formation, Side::player, options.space, valor)) return false;
        seen.insert(key);
        sampled.push_back(std::move(sample));
        return true;
    };
    if (auto initial = make_synthetic()) accept(std::move(*initial));
    groups.back().chosen = count_of(sampled);
    while (count_of(sampled) < limit && !groups.empty()) {
        std::ranges::stable_sort(groups, {}, [&](const Group& group) { return -weights[index(group.source)] / (group.chosen + 1); });
        auto& group = groups.front();
        std::optional<Opponent> candidate;
        if (group.source == synthetic) candidate = make_synthetic();
        else if (group.source == predicted) {
            if (predict && prediction < 2) candidate = Opponent{deploy_pattern(*behavior, Side::player, options.space, valor,
                rng, prediction++, improved), {}, 0, options.year == 5, predicted};
        } else if (group.consumed < group.logs.size()) {
            candidate = make_history(*group.logs[group.consumed++], group.source);
        }
        if (!candidate) groups.erase(groups.begin());
        else if (accept(std::move(*candidate))) ++group.chosen;
    }
    std::array<int, 5> counts{};
    std::vector<OpponentSource> order;
    for (const auto& row : sampled) if (counts[index(row.source)]++ == 0) order.push_back(row.source);
    if (improved && counts[index(recent)] && !counts[index(predicted)]) weights[index(recent)] += weights[index(predicted)];
    if (improved && counts[index(predicted)] && !counts[index(recent)]) weights[index(predicted)] += weights[index(recent)];
    // Observations supplied outside the validated policy must not crowd out
    // independent opponents. Preserve their relative weights within each group.
    if (improved && options.observed_history && counts[index(synthetic)]) {
        double observed = 0;
        for (const auto source : order) if (source != synthetic) observed += weights[index(source)];
        weights[index(synthetic)] = std::max(weights[index(synthetic)], observed);
    }
    double total = 0;
    for (const auto source : order) total += weights[index(source)];
    for (auto& row : sampled) row.weight = weights[index(row.source)] / (total * counts[index(row.source)]);
    return sampled;
}

} // namespace

std::vector<Opponent> sample_opponents(const GaOptions& options, SeededRng& rng, int limit) {
    return options.learning_mode == LearningMode::progression ? sample_progression(options, rng, limit) :
        build_archive(options, rng, limit);
}

} // namespace mnm::magic_machines::search
