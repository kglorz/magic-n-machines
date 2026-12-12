#include "../src/magic_machines/search_internal.hpp"

#include <atomic>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <thread>

namespace {
using namespace mnm::magic_machines;
using namespace mnm::magic_machines::search;

// All schedules, stream offsets and budgets belong to this protocol version.
constexpr auto protocol = "mnm-study-1";
constexpr int ga_cap = 96, pso_cap = 96, memory_cap = 128, review_cap = 640;
constexpr int trials = 4;
constexpr Controllers basic{CombatController::basic, CombatController::basic};
constexpr TacticalApplication machine_only{true, {false, true}};
constexpr TacticalApplication neither{false, {false, false}};

struct Case {
    int id, epoch, variant;
    std::uint32_t seed;
    BenchmarkBattle field;
    Army validation, novel;
};

auto roster(const Army& army) {
    std::array<int, 5> counts{};
    for (const auto& u : army) ++counts[index(u.unit_class)];
    return counts;
}

Case fixture(int id, int epoch, int year, Archetype style, int variant, std::uint32_t seed) {
    auto field = benchmark_battle(Partition::training, year, style, variant);
    auto validation = benchmark_battle(Partition::archive, year, style, variant + 20);
    // Reserve a class multiset outside all ten benchmark recipes at this capacity.
    mnm::SeededRng rng(seed + 700001);
    auto novel = synthetic_player({archer, archer, barbarian, assassin, knight, barbarian, mage},
        field.space, field.player_valor, rng, static_cast<int>(seed % 8));
    for (int k = 0; k < 10; ++k) {
        const auto known = benchmark_battle(Partition::training, year, static_cast<Archetype>(k), variant);
        if (roster(known.battle.player) == roster(novel)) throw std::runtime_error("Holdout roster overlaps training");
    }
    for (const Army* army : {&novel, &validation.battle.player, &field.battle.player}) {
        if (!legal(*army, Side::player, field.space, field.player_valor)) throw std::runtime_error("Illegal player army");
    }
    return {id, epoch, variant, seed, std::move(field), std::move(validation.battle.player), std::move(novel)};
}

struct Setup {
    TacticalProfile player, machine;
    Controllers controllers;
    Setup(TacticalApplication application, const TacticalProfile& profile) {
        CombatOptions config{};
        apply_shared_tactics(config, profile, application);
        controllers = config.controllers;
        player.classes = config.weights[0];
        machine.classes = config.weights[1];
    }
    CombatResult play(const Case& c, const Army& army, const Army& opponent, std::uint32_t seed) const {
        return simulate({"", opponent, army, c.field.battle.overclock}, seed, player, machine, controllers);
    }
};

BattleRecord observation(const Case& c, const Army& army, const Setup& setup) {
    BattleRecord row;
    row.epoch = c.epoch;
    row.year = c.field.year;
    row.seed = c.seed + 400003;
    row.battlefield = {"", c.field.battle.player, army, c.field.battle.overclock};
    row.player_weights = setup.player;
    row.controllers = setup.controllers;
    row.army_capacity = c.field.space;
    row.machine_valor = c.field.machine_valor;
    const auto result = setup.play(c, army, c.field.battle.player, row.seed);
    row.winner = result.winner;
    row.player_hp_fraction = result.remaining_hp_fraction[0];
    row.opponent_hp_fraction = result.remaining_hp_fraction[1];
    return row;
}

GaOptions deployment(const Case& c, const Setup& setup) {
    GaOptions ga{};
    ga.seed = c.seed + 101;
    ga.epoch = c.epoch;
    ga.year = c.field.year;
    ga.learning_mode = LearningMode::progression;
    ga.space = c.field.space;
    ga.valor = c.field.machine_valor;
    ga.opponent_valor = c.field.player_valor;
    ga.controllers = setup.controllers;
    ga.machine_weights = setup.machine;
    ga.fixed_opponent_weights = setup.player;
    ga.limits.deterministic = true;
    ga.limits.max_battles = ga_cap;
    return ga;
}

PsoOptions tactics(const Case& c, const Army& army, TacticalApplication app) {
    PsoOptions p{};
    p.seed = c.seed + 100003;
    p.epoch = c.epoch;
    p.year = c.field.year;
    p.application = app;
    p.battle = c.field.battle;
    p.battle.opponent = army;
    p.limits.deterministic = true;
    p.limits.max_battles = pso_cap;
    return p;
}

struct Panel {
    int wins{};
    double fitness{};
    void add(const CombatResult& result, Side side = Side::opponent) {
        const auto trial = score(result, side);
        wins += trial.won;
        fitness += trial.fitness / trials;
    }
};

struct Run {
    std::string name;
    TacticalApplication application;
    GaResult ga;
    PsoResult pso;
    bool reused{};
    int ga_budget{}, pso_budget{}, policy_revision{}, tactical_revision{};
    std::size_t history{};
    explicit Run(std::string label, TacticalApplication app = neither) : name(std::move(label)), application(app) {}
    void search(const GaOptions& options) {
        ga_budget = ga_cap;
        history = options.history.size();
        ga = run_genetic_algorithm(options);
    }
    void tune(const PsoOptions& options, TacticalTrial variant = TacticalTrial::standard) {
        pso_budget = static_cast<int>(options.limits.max_battles);
        tactical_revision = options.memory.revision;
        pso = variant == TacticalTrial::standard ? run_shared_pso(options) : run_tactical_trial(options, variant);
    }
};

std::string key(const Army& army) {
    auto value = hash_formation(army);
    std::ranges::replace(value, ',', '/');
    return value;
}

constexpr auto header =
    "protocol,framework,rules,policy,board,compiler,suite,id,epoch,year,style,variant,scenario,config,humanity,machines,"
    "seed,fieldSeed,gaSeed,psoSeed,observationSeed,validationSeed,matchedSeed,novelSeed,space,machineValor,humanValor,spent,"
    "gaCap,psoCap,reviewCap,reusedGa,gaBattles,generations,finalists,compositions,formations,duplicates,boosts,gaMs,"
    "psoBattles,iterations,proposals,profiles,recoveries,extensions,accepted,psoMs,history,policyRevision,tacticalRevision,"
    "archiveStarts,warmStarts,reviewBattles,archiveValidated,promoted,reviewMs,validationWins,matchedWins,matchedFitness,"
    "novelWins,novelFitness,humanTacticalWins,machineTacticalWins,scoringBattles,scoringMs,formation,novelFormation";

void write(std::ostream& out, std::string_view suite, const Case& c, const Run& run, const StrategicUpdate* review = nullptr) {
    const auto& g = run.ga;
    const auto& p = run.pso;
    const auto& f = c.field;
    if (!legal(g.formation, Side::opponent, f.space, f.machine_valor) || count_of(g.formation) != f.space ||
        g.battles > static_cast<std::size_t>(run.ga_budget) || p.battles > static_cast<std::size_t>(run.pso_budget) ||
        (review && (review->battles > review_cap || review->review.decision.status == ValidationStatus::deadline)))
        throw std::runtime_error("Invalid deployment or incomplete experiment");
    const Setup setup(run.application, p.profile);
    const auto start = Clock::now();
    Panel validation, matched, novel, human, machine;
    const auto validation_seed = c.seed + 500009, matched_seed = c.seed + 600011, novel_seed = c.seed + 800011;
    for (int i = 0; i < trials; ++i) {
        validation.add(setup.play(c, g.formation, c.validation, validation_seed + i));
        matched.add(setup.play(c, g.formation, f.battle.player, matched_seed + i));
        novel.add(setup.play(c, g.formation, c.novel, novel_seed + i));
        // Separate, two-sided tactical attribution. Never used for search or memory.
        if (run.application.enabled) {
            SearchBattle scene{"", c.novel, g.formation, f.battle.overclock};
            human.add(simulate(scene, novel_seed + i, p.profile, {}), Side::player);
            machine.add(simulate(scene, novel_seed + i, {}, p.profile));
        }
    }
    const auto scoring_ms = elapsed(start);
    const auto mode = [](CombatController value) { return value == CombatController::basic ? "basic" : "advanced"; };
    out << std::setprecision(12) << protocol << ',' << MNM_FRAMEWORK_VERSION << ',' << combat_rules_version << ','
        << tactical_policy_version << ',' << battlefield_version << ',' << MNM_COMPILER << ',' << suite << ',' << c.id
        << ',' << c.epoch << ',' << f.year << ',' << archetype_names[index(f.archetype)] << ',' << c.variant
        << ',' << f.battle.id << ',' << run.name << ',' << mode(setup.controllers[0]) << ',' << mode(setup.controllers[1])
        << ',' << c.seed << ',' << f.seed << ',' << c.seed + 101 << ',' << c.seed + 100003 << ',' << c.seed + 400003
        << ',' << validation_seed << ',' << matched_seed << ',' << novel_seed << ',' << f.space << ',' << f.machine_valor
        << ',' << f.player_valor << ',' << investment(g.formation) << ',' << run.ga_budget << ',' << run.pso_budget
        << ',' << (suite == "learning" ? review_cap : 0) << ',' << run.reused << ',' << g.battles << ','
        << g.completed_generations << ',' << g.finalist_evaluations << ',' << g.composition_diversity << ',' << g.unique_formations
        << ',' << g.duplicate_retries << ',' << g.mutation_boosts << ',' << g.milliseconds << ',' << p.battles << ','
        << p.completed_updates << ',' << p.candidate_evaluations << ',' << p.distinct_profiles << ',' << p.recoveries << ','
        << std::ranges::count_if(p.attempts, [](const auto& a) { return a.extended; }) << ','
        << (p.source == ProfileSource::searched) << ',' << p.milliseconds << ',' << run.history << ',' << run.policy_revision
        << ',' << run.tactical_revision << ',' << g.historical_starts << ',' << p.warm_alternatives << ','
        << (review ? review->battles : 0) << ',' << (review ? review->review.archive_validated : 0) << ','
        << (review && review->review.decision.status == ValidationStatus::accepted) << ','
        << (review ? review->review.decision.milliseconds : 0) << ',' << validation.wins << ',' << matched.wins << ','
        << matched.fitness << ',' << novel.wins << ',' << novel.fitness << ',';
    if (run.application.enabled) out << human.wins << ',' << machine.wins;
    else out << ',';
    out << ',' << trials * (run.application.enabled ? 5 : 3) << ',' << scoring_ms << ',' << key(g.formation)
        << ',' << key(c.novel) << '\n';
}

// A common basic-control deployment isolates the tactical contribution.
// The campaign-shaped arm separately searches with advanced controllers on both sides.
void matrix(std::ostream& out, const Case& c) {
    const auto& op = operators(Side::opponent);
    const std::array template_units{knight, archer, barbarian, mage, assassin, knight, archer};
    mnm::SeededRng recipe(c.seed + 101), random(c.seed + 101);
    Run rule("rule"), lottery("random_army");
    rule.ga.formation = deploy(op.place_classes(template_units, c.field.space, c.field.machine_valor, recipe, 0),
        Side::opponent, "ai_u_");
    lottery.ga.formation = deploy(op.random(c.field.space, c.field.machine_valor, random), Side::opponent, "ai_u_");
    const auto emit = [&](const Run& r) { write(out, "matrix", c, r); };
    emit(rule);
    emit(lottery);
    auto options = deployment(c, Setup(neither, {}));
    for (int i = 0; i < 3; ++i) {
        const auto style = static_cast<Archetype>((index(c.field.archetype) + (i == 0 ? 4 : 0)) % 10);
        const auto prior = fixture(c.id, i + 1, c.field.year, style, c.variant + 2 * i + 2, c.seed + 37 * (i + 1));
        options.history.push_back(observation(prior, prior.field.battle.opponent, Setup(neither, {})));
    }
    options.behavior = model_player(options.history, basic);
    Run ga("ga");
    ga.search(options);
    emit(ga);
    Run sampler("ga_old_sampler"), execution("ga_old_execution");
    auto previous = options;
    previous.improved_opponent_model = false;
    sampler.search(previous);
    emit(sampler);
    previous = options;
    previous.improved_execution = false;
    execution.search(previous);
    emit(execution);

    const auto tactical = [&](std::string name, const Run& source, bool tune,
        TacticalTrial variant = TacticalTrial::standard) {
        Run r(std::move(name), machine_only);
        r.ga = source.ga;
        r.ga_budget = source.ga_budget;
        r.history = source.history;
        r.reused = source.ga_budget > 0;
        if (tune) r.tune(tactics(c, r.ga.formation, r.application), variant);
        emit(r);
    };
    tactical("fixed", rule, false);
    tactical("random_parameters", rule, true, TacticalTrial::uniform);
    tactical("pso", rule, true);
    tactical("pso_no_widening", rule, true, TacticalTrial::no_widening);
    tactical("pso_no_mirror", rule, true, TacticalTrial::no_mirror);
    tactical("ga_fixed", ga, false);
    tactical("hybrid", ga, true);
}

void learning(std::ostream& out, int id, std::uint32_t root, bool retain) {
    constexpr std::array styles{Archetype::infiltration, Archetype::infiltration, Archetype::ranged,
        Archetype::ranged, Archetype::unconventional, Archetype::infiltration};
    StrategicMemory strategic;
    TacticalMemory tactical;
    std::vector<BattleRecord> history;
    for (int epoch = 1; epoch <= count_of(styles); ++epoch) {
        std::vector<BattleRecord> logs;
        for (int year = 1; year <= 3; ++year) {
            const auto c = fixture(id, epoch, year, styles[epoch - 1], id, root + 97 * epoch + 7919 * year);
            Run r(retain ? "retain" : "reset", TacticalApplication{});
            r.policy_revision = strategic.policy.revision;
            auto ga = deployment(c, Setup(r.application, tactical.incumbent));
            apply_strategic_policy(ga, strategic.policy, history);
            ga.current_epoch = logs;
            r.search(ga);
            auto p = tactics(c, r.ga.formation, r.application);
            p.limits.max_battles = memory_cap;
            p.persistent_budget_ms = 850;
            p.memory = tactical;
            p.history = history;
            p.history.insert(p.history.end(), logs.begin(), logs.end());
            r.tune(p);
            tactical = r.pso.memory;
            logs.push_back(observation(c, r.ga.formation, Setup(r.application, r.pso.profile)));
            if (year < 3) {
                write(out, "learning", c, r);
                continue;
            }
            EpochSearchOptions review{};
            review.incumbent = strategic.policy;
            review.memory = strategic;
            review.history = history;
            review.epoch_records = logs;
            review.source_epoch = epoch;
            review.now = epoch;
            review.tactical_profile = tactical.incumbent;
            review.limits.deterministic = true;
            review.limits.max_battles = review_cap;
            review.budget_ms = std::numeric_limits<double>::infinity();
            auto update = evaluate_epoch_strategy(review);
            write(out, "learning", c, r, &update);
            if (retain) {
                strategic = commit_strategy(&strategic, std::move(update));
                history.insert(history.end(), logs.begin(), logs.end());
            } else tactical = {};
        }
    }
}

std::string measure(std::string_view suite, int id, std::uint32_t root) {
    std::ostringstream out;
    const auto seed = root + 120011 * id;
    if (suite == "learning") {
        learning(out, id, seed, false);
        learning(out, id, seed, true);
    } else {
        const auto year = id % 5 + 1;
        const auto style = static_cast<Archetype>((id / 5 + (suite == "speed" ? 3 * id : 0)) % 10);
        const auto c = fixture(id, 4, year, style, 2 * (id / 50) + (id / 5 + year) % 2, seed);
        if (suite == "matrix") matrix(out, c);
        else {
            Run run("campaign", TacticalApplication{});
            run.search(deployment(c, Setup(run.application, {})));
            run.tune(tactics(c, run.ga.formation, run.application));
            write(out, suite, c, run);
        }
    }
    return out.str();
}
} // namespace

int main(int argc, char** argv) {
    if (argc != 5) return 1;
    const std::string suite = argv[1];
    const int count = std::stoi(argv[2]), threads = std::stoi(argv[4]);
    const auto root = static_cast<std::uint32_t>(std::stoul(argv[3]));
    if ((suite != "matrix" && suite != "learning" && suite != "speed") ||
        count < 1 || count > 1000 || threads < 1 || threads > 32) return 1;
    std::vector<std::string> results(static_cast<std::size_t>(count));
#ifdef __EMSCRIPTEN__
    if (threads != 1) return 1;
    for (int id = 0; id < count; ++id) results[id] = measure(suite, id, root);
#else
    std::atomic<int> next{};
    {
        std::vector<std::jthread> workers;
        for (int n = 0; n < threads; ++n) workers.emplace_back([&] {
            for (int id = next++; id < count; id = next++) results[id] = measure(suite, id, root);
        });
    }
#endif
    std::cout << header << '\n';
    for (const auto& row : results) std::cout << row;
}
