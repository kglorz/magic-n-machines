#include "../src/magic_machines/search_internal.hpp"

#include <atomic>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <thread>

namespace {
using namespace mnm::magic_machines;
using namespace mnm::magic_machines::search;

SearchBattle mirror(SearchBattle scene) {
    std::swap(scene.player, scene.opponent);
    for (auto side : {Side::player, Side::opponent}) {
        for (auto& unit : side == Side::player ? scene.player : scene.opponent) {
            unit.side = side;
            unit.position.q = 9 - unit.position.q - 2 * (unit.position.r / 2);
        }
    }
    return scene;
}

// Observe voluntary actions in the real tick loop. These are conservative
// warning signals, not claims about the intent of an individual move.
struct Behavior {
    int ticks{}, moves{}, longest_idle{}, reversals{}, retreats{}, crowded{}, abandoned{}, duplicate{}, oscillations{};

    void observe(const SearchBattle& scene, const TacticalProfile& candidate, Side side, std::uint32_t seed) {
        Army roster = scene.player;
        roster.insert(roster.end(), scene.opponent.begin(), scene.opponent.end());
        CombatOptions config{};
        config.seed = seed;
        config.overclock = scene.overclock;
        config.weights[index(side)] = candidate.classes;
        CombatBattle battle(roster, config);
        struct Track {
            mnm::domain::Hex last, previous;
            int moves{}, actions{}, idle{};
            bool reversed{};
        };
        std::vector<Track> tracks;
        for (const auto& unit : battle.units()) tracks.push_back({unit.position, unit.position});
        while (battle.step() && battle.tick() <= 30000 / combat_tick_ms) {
            const auto units = battle.units();
            for (std::size_t i = 0; i < units.size(); ++i) {
                const auto& unit = units[i];
                if (!unit.alive || unit.side != side) continue;
                auto& t = tracks[i];
                ++ticks;
                const bool moved = unit.telemetry.moves != t.moves;
                const auto actions = unit.attacks + unit.telemetry.supers;
                const bool acted = actions != t.actions;
                const bool ready = !unit.cast && !unit.freeze_ticks && !unit.stun_ticks &&
                    unit.action_cooldown <= 0 && unit.move_cooldown <= 0 && unit.move_lock_until <= battle.tick();
                t.idle = ready && !acted && !moved ? t.idle + 1 : 0;
                longest_idle = std::max(longest_idle, t.idle);
                int adjacent = 0, before = 100, after = 100;
                bool covered = false;
                for (const auto& other : units) {
                    if (!other.alive || &other == &unit) continue;
                    if (other.side == side) {
                        adjacent += hex_distance(unit.position, other.position) == 1;
                        covered |= unit.protection_ally != no_combatant && other.protection_ally == unit.protection_ally &&
                            other.protection_target == unit.protection_target;
                    } else if (moved && !other.opening_vanish && !other.kill_vanish) {
                        before = std::min(before, hex_distance(t.last, other.position));
                        after = std::min(after, hex_distance(unit.position, other.position));
                    }
                }
                crowded += adjacent >= 3;
                duplicate += covered;
                if (moved) {
                    ++moves;
                    const bool reverse = unit.position == t.previous && !acted;
                    reversals += reverse;
                    oscillations += reverse && t.reversed;
                    t.reversed = reverse;
                    retreats += after > before && after > unit.range;
                    abandoned += unit.action_cooldown <= 0 && !unit.cast && before <= unit.range && after > unit.range;
                }
                if (acted || (!moved && unit.position != t.last)) t.reversed = false;
                if (acted || moved || unit.position != t.last) t.previous = moved && !acted ? t.last : unit.position;
                t.moves = unit.telemetry.moves;
                t.actions = actions;
                t.last = unit.position;
            }
        }
    }

    void write(std::ostream& out) const {
        out << ',' << ticks << ',' << moves << ',' << longest_idle << ',' << reversals << ',' << retreats
            << ',' << crowded << ',' << abandoned << ',' << duplicate << ',' << oscillations;
    }
};

struct Outcome {
    int wins{};
    double fitness{};
};

Outcome follow_up(const SearchBattle& scene, const TacticalProfile& candidate, std::uint32_t seed) {
    const TacticalProfile fixed;
    Outcome outcome;
    for (auto stream : seeds(seed, 3)) {
        for (auto side : {Side::player, Side::opponent}) {
            const auto result = simulate(scene, stream, side == Side::player ? candidate : fixed,
                side == Side::opponent ? candidate : fixed);
            const auto trial = score(result, side);
            outcome.wins += trial.won;
            outcome.fitness += trial.fitness / 6;
        }
    }
    return outcome;
}

PsoOptions fixture(int id, int cap, bool history) {
    const int year = (id / 10) % 5 + 1;
    const auto scene = benchmark_battle(Partition::training, year, static_cast<Archetype>(id % 10), id / 50);
    PsoOptions options{};
    options.seed = scene.seed + 84191;
    options.year = year;
    options.epoch = 4;
    options.battle = scene.battle;
    options.limits.deterministic = true;
    options.limits.max_battles = static_cast<std::size_t>(cap);
    if (history) {
        for (int i = 0; i < 10; ++i) {
            const auto past = benchmark_battle(Partition::archive, year, static_cast<Archetype>(i), id / 50 + 1);
            BattleRecord record;
            record.battlefield = past.battle;
            record.year = year;
            record.seed = past.seed;
            options.history.push_back(record);
        }
    }
    return options;
}

// Independent uniform profiles, with the same active dimensions, two-sided
// simulator, seed panels, validation gates and total battle cap as the swarm.
PsoResult random_search(const PsoOptions& options) {
    PsoResult result;
    const TacticalProfile fixed;
    mnm::SeededRng rng(options.seed);
    constexpr std::array kinds{Archetype::infiltration, Archetype::ranged, Archetype::aggressive, Archetype::compact};
    const auto other = benchmark_battle(Partition::tactical, options.year, kinds[options.year % 4], options.seed % 2);
    const std::array scenes{options.battle, other.battle};
    std::vector<UnitClass> active;
    for (auto cls : sorted_classes) {
        const auto has = [cls](const Deployment& d) { return d.unit_class == cls; };
        if (std::ranges::any_of(scenes[0].player, has) || std::ranges::any_of(scenes[0].opponent, has)) active.push_back(cls);
    }
    auto vector = profile_vector(fixed, active);
    const auto evaluate = [&](const TacticalProfile& candidate, bool validate) {
        TacticalScore card;
        const auto streams = seeds(options.seed + (validate ? 99991 : 4099), 2);
        for (std::size_t i = 0; i < scenes.size(); ++i) {
            for (auto side : {Side::player, Side::opponent}) {
                const auto battle = simulate(scenes[i], streams[i], side == Side::player ? candidate : fixed,
                    side == Side::opponent ? candidate : fixed);
                const auto trial = score(battle, side);
                ++result.battles;
                for (auto group : {static_cast<TrialGroup*>(&card), &card.sides[index(side)], &card.contexts[scenes[i].id]}) {
                    ++group->samples;
                    group->wins += trial.won;
                    group->fitness += trial.fitness;
                }
            }
        }
        card.fitness /= 4;
        for (auto& side : card.sides) side.fitness /= 2;
        for (auto& [id, group] : card.contexts) group.fitness /= 2;
        return card;
    };
    struct Entry { TacticalProfile profile; TacticalScore score; };
    std::vector<Entry> samples;
    while (result.battles + 4 + 12 <= options.limits.max_battles) {
        for (auto& value : vector) value = rng.next();
        const auto profile = with_vector(fixed, active, vector);
        samples.push_back({profile, evaluate(profile, false)});
    }
    std::ranges::stable_sort(samples, [](const Entry& a, const Entry& b) {
        return std::tie(a.score.wins, a.score.fitness) > std::tie(b.score.wins, b.score.fitness);
    });
    if (samples.empty()) return result;
    const auto incumbent = evaluate(fixed, true);
    TacticalPromotion gate;
    gate.fitness_gain = 0.01;
    gate.minimum_samples = 4;
    for (const auto& candidate : std::span(samples).first(std::min<std::size_t>(2, samples.size()))) {
        if (decide_tactical_promotion(incumbent, evaluate(candidate.profile, true), gate) == ValidationStatus::accepted) {
            result.profile = candidate.profile;
            result.source = ProfileSource::searched;
            break;
        }
    }
    return result;
}

std::string benchmark(int id, int cap, const std::string& mode) {
    auto options = fixture(id, cap, mode == "history");
    if (mode == "persistent") options.persistent_budget_ms = 850;
    auto result = mode == "fixed" ? PsoResult{} : mode == "random" ? random_search(options) : run_shared_pso(options);
    if (mode == "persistent") {
        // Score what a later Year actually inherits. Report only the memory gate.
        result.profile = result.memory.incumbent;
        std::erase_if(result.attempts, [](const auto& a) { return a.stage != "persistent"; });
    }
    const auto unseen = benchmark_battle(Partition::holdout, options.year, static_cast<Archetype>(id % 10), id / 50 + 1);
    std::ostringstream row;
    row << std::setprecision(12) << id << ',' << result.battles << ',' << result.completed_updates << ','
        << result.evaluated_updates << ',' << (result.stop == SearchStop::stagnation) << ','
        << (mode == "persistent" ? result.memory.revision > 0 : result.source == ProfileSource::searched);
    for (const auto& scene : {options.battle, mirror(options.battle), unseen.battle, mirror(unseen.battle)}) {
        const auto outcome = follow_up(scene, result.profile, options.seed + 415031);
        row << ',' << outcome.wins << ',' << outcome.fitness;
    }
    row << ',' << result.initial_evaluations << ',' << result.recovery_evaluations << ',' << result.attempts.size();
    for (std::size_t i = 0; i < 2; ++i) {
        if (i >= result.attempts.size()) {
            row << ",,,,";
            continue;
        }
        const auto& attempt = result.attempts[i];
        const auto follow = follow_up(options.battle, attempt.challenger, options.seed + 415031);
        row << ',' << attempt.reason << ',' << attempt.extended << ',' << follow.wins << ',' << follow.fitness;
    }
    if (mode == "audit" && result.source == ProfileSource::searched) {
        for (const auto& profile : {result.profile, TacticalProfile{}}) {
            Behavior behavior;
            for (const auto& scene : {options.battle, mirror(options.battle)}) {
                for (auto seed : seeds(options.seed + 415031, 3)) {
                    for (auto side : {Side::player, Side::opponent}) behavior.observe(scene, profile, side, seed);
                }
            }
            behavior.write(row);
        }
    } else if (mode == "audit") row << std::string(18, ',');
    return row.str();
}
} // namespace

int main(int argc, char** argv) {
    const int count = argc > 1 ? std::stoi(argv[1]) : 100;
    const int cap = argc > 2 ? std::stoi(argv[2]) : 96;
    const std::string mode = argc > 3 ? argv[3] : "pso";
    const int start = argc > 4 ? std::stoi(argv[4]) : 0;
    if (count < 1 || cap < 0 || start < 0 ||
        (mode != "fixed" && mode != "pso" && mode != "history" && mode != "random" && mode != "audit" && mode != "persistent")) {
        std::cerr << "Usage: mnm_pso_benchmark [count] [cap] [pso|history|random|fixed|audit|persistent] [start]\n";
        return 1;
    }
    std::vector<std::string> rows(static_cast<std::size_t>(count));
    std::atomic<int> next{};
    const auto worker = [&] {
        for (int i = next++; i < count; i = next++) rows[static_cast<std::size_t>(i)] = benchmark(i + start, cap, mode);
    };
    {
        std::vector<std::jthread> jobs;
        for (int i = 0; i < 4; ++i) jobs.emplace_back(worker);
    }
    std::cout << "id,battles,rounds,updates,stalled,accepted,wins,fitness,mirrorWins,mirrorFitness,"
                 "holdoutWins,holdoutFitness,holdoutMirrorWins,holdoutMirrorFitness,initial,restarts,attempts,"
                 "reason1,extended1,wins1,fitness1,reason2,extended2,wins2,fitness2";
    if (mode == "audit") {
        for (const auto prefix : {"selected", "fixed"}) {
            for (const auto metric : {"Ticks", "Moves", "LongestIdle", "Reversals", "Retreats", "Crowded", "Abandoned", "Duplicate", "Oscillations"})
                std::cout << ',' << prefix << metric;
        }
    }
    std::cout << '\n';
    for (const auto& row : rows) std::cout << row << '\n';
}
