#include "../src/magic_machines/search_internal.hpp"

#include <atomic>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <thread>

namespace {
using namespace mnm::magic_machines;
using namespace mnm::magic_machines::search;

struct Fixture {
    GaOptions options{};
    std::vector<Army> holdouts;
};

Fixture fixture(int id, int cap) {
    Fixture f;
    auto& o = f.options;
    const int year = id % 5 + 1, regime = (id / 5) % 4, variant = id / 20;
    const int kind = (id * 3 + variant + regime) % 10;
    const auto scenario = [&](Partition part, int style, int v) {
        return benchmark_battle(part, year, static_cast<Archetype>(style % 10), v);
    };
    const auto field = scenario(Partition::holdout, kind, variant);
    o.seed = static_cast<std::uint32_t>(100103 + id * 3571);
    o.learning_mode = LearningMode::progression;
    o.epoch = regime == 0 ? 1 : 5;
    o.year = year;
    o.space = field.space;
    o.valor = field.machine_valor;
    o.opponent_valor = field.player_valor;
    o.fixed_opponent_weights = TacticalProfile{};
    o.limits.deterministic = true;
    o.limits.max_battles = static_cast<std::size_t>(cap);
    // Cold, repeated, recently switched and varied observations. All records
    // are from prior Epochs. Derive outcomes from the same combat engine.
    if (regime) {
        for (int i = 0; i < 4; ++i) {
            const int past = regime == 1 ? kind : regime == 2 ? (i < 2 ? kind + 4 : kind) : kind + i + 1;
            const auto prior = scenario(Partition::archive, past, variant + 2 * i);
            BattleRecord record;
            record.battlefield = prior.battle;
            record.epoch = i + 1;
            record.year = year;
            record.seed = prior.seed;
            record.army_capacity = o.space;
            const auto battle = simulate(prior.battle, prior.seed, {}, {});
            record.winner = battle.winner;
            record.player_hp_fraction = battle.remaining_hp_fraction[0];
            record.opponent_hp_fraction = battle.remaining_hp_fraction[1];
            o.history.push_back(record);
            if (battle.winner == Side::opponent) {
                StrategicElite elite;
                elite.year = year;
                elite.epoch = record.epoch;
                elite.formation = prior.battle.opponent;
                elite.pattern = extract_strategy(elite.formation, Side::opponent);
                o.elites.push_back(elite);
            }
        }
    }
    for (int i = 0; i < 4; ++i) {
        const auto style = i < 2 ? kind : kind + (i == 2 ? 3 : 7);
        f.holdouts.push_back(scenario(Partition::holdout, style, variant + 2 * i).battle.player);
    }
    return f;
}

GaResult control(const GaOptions& o, const std::string& mode) {
    const auto& op = operators(Side::opponent);
    mnm::SeededRng rng(o.seed);
    GaResult result;
    if (mode == "random") result.formation = deploy(op.random(o.space, o.valor, rng), Side::opponent, "ai_u_");
    else {
        const std::array balanced{knight, archer, barbarian, mage, assassin, knight, archer};
        std::vector<UnitClass> roster(balanced.begin(), balanced.end());
        if (mode != "fixed") {
            const auto cls = std::ranges::find(names, std::string_view(mode));
            if (cls == names.end()) throw std::invalid_argument("unknown control");
            std::ranges::fill(roster, classes[static_cast<std::size_t>(cls - names.begin())]);
        }
        result.formation = deploy(op.place_classes(roster, o.space, o.valor, rng, 0), Side::opponent, "ai_u_");
    }
    return result;
}

struct Panel {
    int wins{};
    double fitness{}, hp{};
    void play(const GaOptions& o, const Army& machine, const Army& player, std::uint32_t seed) {
        const auto battle = simulate({"", player, machine, o.year == 5}, seed, {}, {});
        const auto trial = score(battle, Side::opponent);
        wins += trial.won;
        fitness += trial.fitness;
        hp += battle.remaining_hp_fraction[1] - battle.remaining_hp_fraction[0];
    }
};

std::string measure(int id, int cap, const std::string& mode) {
    auto [options, holdouts] = fixture(id, cap);
    std::vector<std::pair<Army, bool>> screen;
    if (mode == "screen") options.observe_screen = [&](const Army& a, bool kept) { screen.emplace_back(a, kept); };
    const auto result = mode == "ga" || mode == "screen" ? run_genetic_algorithm(options) : control(options, mode);
    if (result.battles > options.limits.max_battles || !legal(result.formation, Side::opponent, options.space, options.valor)
        || count_of(result.formation) != options.space) throw std::runtime_error("invalid deployment or budget");
    const auto streams = seeds(options.seed + 950021, holdouts.size() * 3);
    Panel matched, varied;
    for (std::size_t i = 0; i < streams.size(); ++i) {
        (i < 6 ? matched : varied).play(options, result.formation, holdouts[i / 3], streams[i]);
    }
    // Audit discarded chromosomes on an independent common panel. These
    // results never enter selection, mutation or the search cost.
    std::array<int, 2> best{-1, -1};
    for (const auto& [army, kept] : screen) {
        Panel panel;
        for (std::size_t i = 0; i < holdouts.size(); ++i) panel.play(options, army, holdouts[i], streams[i * 3]);
        best[kept] = std::max(best[kept], panel.wins);
    }
    std::array<int, 5> roster{};
    for (const auto& unit : result.formation) ++roster[index(unit.unit_class)];
    std::ostringstream row;
    row << std::setprecision(10) << id << ',' << options.year << ',' << (id / 5) % 4 << ',' << options.space << ','
        << options.valor << ',' << result.battles << ',' << result.completed_generations << ',' << result.configured_population
        << ',' << result.unique_formations << ',' << result.composition_diversity << ',' << result.finalist_evaluations
        << ',' << index(result.stage) << ',' << matched.wins << ',' << varied.wins << ',' << (matched.fitness + varied.fitness) / 12
        << ',' << (matched.hp + varied.hp) / 12 << ',' << best[0] << ',' << best[1];
    for (auto n : roster) row << ',' << n;
    if (result.diversity.empty()) row << ",,,,";
    else {
        for (const auto& d : {result.diversity.front(), result.diversity.back()})
            row << ',' << d.compositions << ',' << d.formations;
    }
    row << ',' << result.random_starts << ',' << result.historical_starts << ',' << result.elite_evaluations
        << ',' << result.duplicate_retries << ',' << result.mutation_boosts;
    return row.str();
}
} // namespace

int main(int argc, char** argv) {
    const int count = argc > 1 ? std::stoi(argv[1]) : 40;
    const int cap = argc > 2 ? std::stoi(argv[2]) : 120;
    const std::string mode = argc > 3 ? argv[3] : "ga";
    const int start = argc > 4 ? std::stoi(argv[4]) : 0;
    if (count < 1 || cap < 0 || start < 0) return 1;
    std::vector<std::string> rows(static_cast<std::size_t>(count));
    std::atomic<int> next{};
    {
        std::vector<std::jthread> workers;
        for (int n = 0; n < 4; ++n) workers.emplace_back([&] {
            for (int i = next++; i < count; i = next++) rows[static_cast<std::size_t>(i)] = measure(start + i, cap, mode);
        });
    }
    std::cout << "id,year,regime,space,valor,battles,generations,population,formations,compositions,finalists,stage,"
                 "matched,varied,fitness,hp,dropped,kept,knight,barbarian,assassin,archer,mage,firstComps,firstForms,"
                 "lastComps,lastForms,randomStarts,historyStarts,eliteScreens,retries,boosts\n";
    for (const auto& row : rows) std::cout << row << '\n';
}
