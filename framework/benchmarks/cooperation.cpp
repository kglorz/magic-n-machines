#include "../src/magic_machines/search_internal.hpp"
#include "mnm/optimization/kernels.hpp"

#include <atomic>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <thread>

namespace {
using namespace mnm::magic_machines;
using namespace mnm::magic_machines::search;
using mnm::optimization::Score;

struct Finalist {
    Army army;
    Score score;
};

// The shortlist includes the original winner. Stable ties preserve GA order.
struct Shortlist {
    std::vector<Finalist> leaders;
    void observe(const Army& army, double wins, double fitness) {
        const auto key = hash_formation(army);
        for (auto it = leaders.begin(); it != leaders.end(); ++it) {
            if (hash_formation(it->army) != key) continue;
            if (!better(Score{wins, fitness}, it->score)) return;
            leaders.erase(it);
            break;
        }
        leaders.push_back({army, {wins, fitness}});
        std::ranges::stable_sort(leaders, [](const Finalist& a, const Finalist& b) { return better(a.score, b.score); });
        if (leaders.size() > 3) leaders.pop_back();
    }
};

struct Review {
    int choice{}, battles{};
    double ms{};
};

// This experiment uses Normal's complete six-opponent, two-seed comparison.
// Regenerate only the GA panel. The actual player deployment is private to PSO.
Review review(const GaOptions& ga, const Shortlist& pool, const TacticalProfile& profile,
    TacticalApplication application, bool audit = false) {
    Review result;
    if (pool.leaders.size() < 2 || (!audit && profile_key(ga.machine_weights) == profile_key(profile))) return result;
    const auto start = Clock::now();
    mnm::SeededRng rng(ga.seed);
    const auto panel = sample_opponents(ga, rng, 6);
    const auto streams = seeds(ga.seed + 4049, 2);
    CombatOptions config{};
    apply_shared_tactics(config, profile, application);
    const TacticalProfile player{.classes = config.weights[0]}, machine{.classes = config.weights[1]};
    Score best{};
    for (int i = 0; i < count_of(pool.leaders); ++i) {
        const auto& entry = pool.leaders[i];
        Score value{};
        double total = 0;
        for (std::size_t j = 0; j < panel.size(); ++j) {
            const auto& foe = panel[j];
            total += foe.weight;
            for (const auto seed : streams) {
                const auto trial = score(simulate({"", foe.formation, entry.army, foe.overclock},
                    seed + static_cast<std::uint32_t>(j * 1009), player, machine, config.controllers), Side::opponent);
                ++result.battles;
                value.priority += trial.won ? foe.weight / 2 : 0;
                value.fitness += trial.fitness * foe.weight / 2;
            }
        }
        value.priority /= total;
        value.fitness /= total;
        if (audit && (entry.score.priority != value.priority || entry.score.fitness != value.fitness))
            throw std::runtime_error("GA panel reconstruction mismatch");
        if (!i || better(value, best)) {
            best = value;
            result.choice = i;
        }
    }
    result.ms = elapsed(start);
    return result;
}

struct Metrics {
    int strategic{}, tactical{}, combined{}, transfer{};
    double tactical_fit{}, combined_fit{};
    void write(std::ostream& out) const {
        out << ',' << strategic << ',' << tactical << ',' << tactical_fit / 12 << ',' << combined
            << ',' << combined_fit / 6 << ',' << transfer;
    }
};

Metrics evaluate(const BenchmarkBattle& field, const Army& army, const Army& unseen,
    const TacticalProfile& profile, TacticalApplication application) {
    CombatOptions config{};
    apply_shared_tactics(config, profile, application);
    const TacticalProfile player{.classes = config.weights[0]}, machine{.classes = config.weights[1]};
    SearchBattle scene{"", field.battle.player, army, field.battle.overclock};
    Metrics metrics;
    for (const auto seed : seeds(field.seed + 950021, 6)) {
        metrics.strategic += simulate(scene, seed, {}, {}, config.controllers).winner == Side::opponent;
        // Isolate tactical quality from deployment strength. Evaluate the profile
        // once on each side against the incumbent, as in shared PSO validation.
        for (const auto side : {Side::player, Side::opponent}) {
            const auto trial = score(simulate(scene, seed, side == Side::player ? profile : TacticalProfile{},
                side == Side::opponent ? profile : TacticalProfile{}), side);
            metrics.tactical += trial.won;
            metrics.tactical_fit += trial.fitness;
        }
        const auto live = score(simulate(scene, seed, player, machine, config.controllers), Side::opponent);
        metrics.combined += live.won;
        metrics.combined_fit += live.fitness;
        metrics.transfer += simulate({"", unseen, army, scene.overclock}, seed, player, machine,
            config.controllers).winner == Side::opponent;
    }
    return metrics;
}

std::string measure(int id, bool both, bool audit) {
    const int year = id % 5 + 1, variant = id / 50;
    const auto kind = static_cast<Archetype>((id / 5) % 10);
    const auto field = benchmark_battle(Partition::training, year, kind, variant);
    const auto unseen = benchmark_battle(Partition::holdout, year, kind, variant + 2);
    TacticalApplication application{true, {both, true}};
    CombatOptions config{};
    apply_shared_tactics(config, {}, application);
    GaOptions ga{};
    ga.seed = field.seed + 5000 + year * 77;
    ga.epoch = 5;
    ga.year = year;
    ga.learning_mode = LearningMode::progression;
    ga.space = field.space;
    ga.valor = field.machine_valor;
    ga.opponent_valor = field.player_valor;
    ga.controllers = config.controllers;
    ga.fixed_opponent_weights = TacticalProfile{};
    ga.limits.deterministic = true;
    ga.limits.max_battles = 120;
    const auto regime = (id + id / 5 + variant) % 4;
    if (regime) {
        for (int i = 0; i < 4; ++i) {
            const auto offset = regime == 1 ? 0 : regime == 2 ? (i < 2 ? 4 : 0) : i + 1;
            const auto prior = benchmark_battle(Partition::archive, year,
                static_cast<Archetype>((index(kind) + offset) % 10), variant + 2 * i);
            BattleRecord record;
            record.battlefield = prior.battle;
            record.epoch = i + 1;
            record.year = year;
            record.seed = prior.seed;
            record.controllers = config.controllers;
            record.army_capacity = prior.space;
            record.machine_valor = prior.machine_valor;
            const auto played = simulate(prior.battle, prior.seed, {}, {}, config.controllers);
            record.winner = played.winner;
            record.player_hp_fraction = played.remaining_hp_fraction[0];
            record.opponent_hp_fraction = played.remaining_hp_fraction[1];
            ga.history.push_back(record);
        }
        ga.behavior = model_player(ga.history, ga.controllers);
    }
    Shortlist pool;
    ga.observe_finalist = [&](const Army& army, double wins, double fitness) { pool.observe(army, wins, fitness); };
    const auto initial = run_genetic_algorithm(ga);
    if (pool.leaders.empty() || ordered_formation(pool.leaders.front().army) != ordered_formation(initial.formation))
        throw std::runtime_error("Shortlist lost GA winner");
    for (const auto& entry : pool.leaders) {
        if (!legal(entry.army, Side::opponent, ga.space, ga.valor) || count_of(entry.army) != ga.space)
            throw std::runtime_error("Illegal finalist");
    }
    PsoOptions pso{};
    pso.seed = field.seed + year * 313;
    pso.epoch = ga.epoch;
    pso.year = year;
    pso.history = ga.history;
    pso.application = application;
    pso.battle = field.battle;
    pso.battle.opponent = initial.formation;
    pso.limits.deterministic = true;
    pso.limits.max_battles = 128;
    pso.persistent_budget_ms = 850;
    const auto tactics = run_shared_pso(pso);
    if (audit) review(ga, pool, {}, application, true);
    const auto check = review(ga, pool, tactics.profile, application);
    if (initial.battles > 120 || tactics.battles > 128 || check.battles > 36)
        throw std::runtime_error("Exceeded simulation cap");
    const auto baseline = evaluate(field, initial.formation, unseen.battle.player, tactics.profile, application);
    const auto updated = check.choice ? evaluate(field, pool.leaders[check.choice].army,
        unseen.battle.player, tactics.profile, application) : baseline;
    std::ostringstream out;
    out << std::setprecision(12) << id << ',' << both << ',' << year << ',' << index(kind) << ',' << regime
        << ',' << initial.battles << ',' << tactics.battles << ',' << initial.milliseconds << ',' << tactics.milliseconds
        << ',' << pool.leaders.size() << ',' << (profile_key(tactics.profile) != profile_key(ga.machine_weights))
        << ',' << check.battles << ',' << check.ms << ',' << check.choice;
    baseline.write(out);
    updated.write(out);
    return out.str();
}
} // namespace

int main(int argc, char** argv) {
    const int count = argc > 1 ? std::stoi(argv[1]) : 100;
    const bool audit = argc > 2 && std::string_view(argv[2]) == "audit";
    const int first = argc > 3 ? std::stoi(argv[3]) : 0;
    if (count < 1 || first < 0) return 1;
    std::vector<std::string> rows(static_cast<std::size_t>(count * 2));
    std::atomic<int> next{};
    {
        std::vector<std::jthread> workers;
        for (int n = 0; n < 4; ++n) workers.emplace_back([&] {
            for (int i = next++; i < count * 2; i = next++) rows[i] = measure(first + i / 2, i % 2, audit);
        });
    }
    std::cout << "id,both,year,kind,regime,ga,pso,gaMs,psoMs,leaders,changed,extra,extraMs,choice,"
        "strategy,tactics,tacticFit,wins,fitness,transfer,strategy2,tactics2,tacticFit2,wins2,fitness2,transfer2\n";
    for (const auto& row : rows) std::cout << row << '\n';
}
