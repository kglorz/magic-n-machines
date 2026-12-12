#include "../src/magic_machines/search_internal.hpp"
#include "mnm/optimization/kernels.hpp"

#include <atomic>
#include <bit>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <thread>

namespace {
using namespace mnm::magic_machines;
using namespace mnm::magic_machines::search;
using mnm::optimization::Score;
constexpr Controllers basic{CombatController::basic, CombatController::basic};
constexpr int repeats = 4;
constexpr std::array stops{"completed","deadline","budget","stagnation","insufficient","disabled","cancelled"};

struct Row {
    std::ostream& out;
    Row(std::ostream& stream, int id, std::string_view arm) : out(stream) {
        out << "{\"id\":" << id << ",\"arm\":\"" << arm << '"';
    }
    ~Row() { out << "}\n"; }
    void add(std::string_view key, auto value) { out << ",\"" << key << "\":" << value; }
    void str(std::string_view key, std::string_view value) { add(key, std::quoted(value)); }
};

std::string code(const Army& army) {
    std::ostringstream text;
    for (const auto& u : army) text << names[index(u.unit_class)] << u.tier << '@' << u.position.q << '/' << u.position.r << ' ';
    return text.str();
}

struct Fixture {
    int id, year, variant;
    std::uint32_t seed;
    BenchmarkBattle field;
    Army novel;
    std::vector<BattleRecord> history;
    Fixture(int n) : id(n), year(n % 5 + 1), variant(22 + n / 50 * 2 + (year + n / 5) % 2),
        seed(523981u + 120011u * n),
        field(benchmark_battle(Partition::holdout, year, static_cast<Archetype>((n / 5) % 10), variant)) {
        mnm::SeededRng rng(seed + 233);
        novel = synthetic_player({archer, archer, barbarian, assassin, knight, barbarian, mage},
            field.space, field.player_valor, rng, static_cast<int>(seed % 8));
        if (!legal(novel, Side::player, field.space, field.player_valor) ||
            !legal(field.battle.player, Side::player, field.space, field.player_valor)) throw std::runtime_error("fixture");
        for (int i = 0; i < 3; ++i) {
            const int shift = i == 0 ? 3 : 0;
            const auto prior = benchmark_battle(Partition::archive, year,
                static_cast<Archetype>((index(field.archetype) + shift) % 10), variant + 2 * i);
            BattleRecord row;
            row.epoch = i + 1;
            row.year = year;
            row.seed = prior.seed;
            row.army_capacity = prior.space;
            row.machine_valor = prior.machine_valor;
            row.battlefield = prior.battle;
            const auto r = simulate(prior.battle, row.seed, {}, {});
            row.winner = r.winner;
            row.player_hp_fraction = r.remaining_hp_fraction[0];
            row.opponent_hp_fraction = r.remaining_hp_fraction[1];
            history.push_back(row);
        }
    }
    GaOptions options(int cap) const {
        GaOptions g{};
        g.seed = seed + 4077 + (year - 1) * 77;
        g.epoch = 4;
        g.year = year;
        g.learning_mode = LearningMode::progression;
        g.space = field.space;
        g.valor = field.machine_valor;
        g.opponent_valor = field.player_valor;
        g.fixed_opponent_weights = TacticalProfile{};
        g.limits.deterministic = true;
        g.limits.max_battles = cap;
        g.history = history;
        g.behavior = model_player(g.history);
        return g;
    }
};

struct Metrics {
    int wins{}, survivors{}, ticks{}, attacks{}, idle{}, switches{}, reversals{}, ready_idle{}, moves{}, blocked{}, intercepts{};
    double fitness{}, hp{}, damage{}, healing{}, engage{};
    void play(const SearchBattle& field, const Army& army, std::uint32_t seed, const TacticalProfile& human = {},
        const TacticalProfile& machine = {}, Controllers controllers = campaign_controllers, bool trace = false) {
        auto roster = field.player;
        roster.insert(roster.end(), army.begin(), army.end());
        CombatOptions options{};
        options.overclock = field.overclock;
        options.seed = seed;
        options.controllers = controllers;
        options.weights = {human.classes, machine.classes};
        CombatBattle battle(roster, options);
        if (trace) {
            struct Track {
                mnm::domain::Hex last, prior;
                Combatant target = no_combatant;
                int actions{};
            };
            std::vector<Track> tracks;
            for (const auto& u : battle.units()) tracks.push_back({u.position, u.position});
            while (battle.step()) {
                for (std::size_t i = field.player.size(); i < roster.size(); ++i) {
                    const auto& u = battle.units()[i];
                    if (!u.alive) continue;
                    auto& t = tracks[i];
                    if (u.target != no_combatant) {
                        switches += t.target != no_combatant && t.target != u.target && battle.units()[t.target].alive;
                        t.target = u.target;
                    }
                    const int actions = u.attacks + u.telemetry.supers;
                    if (u.position != t.last) {
                        reversals += u.position == t.prior && actions == t.actions;
                        t.prior = t.last;
                        t.last = u.position;
                    } else if (!u.cast && !u.freeze_ticks && !u.stun_ticks && u.action_cooldown <= 0 && actions == t.actions) {
                        ready_idle += std::ranges::any_of(battle.units(), [&](const CombatUnit& v) {
                            return v.side != u.side && v.alive && !v.opening_vanish && !v.kill_vanish &&
                                hex_distance(v.position, u.position) <= u.range;
                        });
                    }
                    if (actions != t.actions) t.prior = t.last;
                    t.actions = actions;
                }
            }
        }
        const auto result = battle.run();
        const auto value = score(result, Side::opponent);
        wins += value.won;
        fitness += value.fitness / repeats;
        hp += value.hp_margin / repeats;
        survivors += result.survivors[1] - result.survivors[0];
        ticks += result.ticks;
        damage += result.damage_dealt[1];
        blocked += result.telemetry[1].move_blocked_by_no_path;
        for (const auto& u : battle.units()) if (u.side == Side::opponent) {
            attacks += u.attacks;
            healing += u.telemetry.healing;
            moves += u.telemetry.moves;
            idle += u.telemetry.idle_ticks;
            intercepts += u.telemetry.taunted_hits_intercepted;
            engage += (u.telemetry.first_engagement_tick < 0 ? result.ticks : u.telemetry.first_engagement_tick) / double(army.size());
        }
    }
    void write(Row& row, bool trace = false) const {
        row.add("wins", wins); row.add("fitness", fitness); row.add("hp", hp);
        row.add("survivors", survivors); row.add("ticks", ticks); row.add("attacks", attacks);
        row.add("moves", moves); row.add("healing", healing); row.add("damage", damage);
        row.add("idle", idle); row.add("engage", engage); row.add("blocked", blocked); row.add("intercepts", intercepts);
        if (trace) {
            row.add("switches", switches); row.add("reversals", reversals); row.add("readyIdle", ready_idle);
        }
    }
};

Metrics final_panel(const Fixture& f, const Army& army, const TacticalProfile& human = {}, const TacticalProfile& machine = {},
    Controllers controllers = campaign_controllers, bool trace = false) {
    if (!legal(army, Side::opponent, f.field.space, f.field.machine_valor) || count_of(army) != f.field.space)
        throw std::runtime_error("illegal deployment");
    Metrics result;
    for (auto seed : seeds(f.seed + 400003, repeats)) result.play(f.field.battle, army, seed, human, machine, controllers, trace);
    return result;
}

int transfer(const Fixture& f, const Army& army, const TacticalProfile& profile = {}) {
    int wins = 0;
    for (auto s : seeds(f.seed + 700001, repeats))
        wins += simulate({"", f.novel, army, f.year == 5}, s, profile, profile).winner == Side::opponent;
    return wins;
}

struct Leader { Army army; Score value; };

struct Search {
    GaResult result;
    DeploymentAudit audit;
    std::vector<Leader> leaders;
    std::vector<Opponent> panel;
    GaOptions ga;
    Search(GaOptions options, DeploymentTrial trial = DeploymentTrial::standard) : ga(std::move(options)) {
        ga.observe_finalist = [&](const Army& army, double wins, double fitness) {
            for (auto& l : leaders) if (ordered_formation(l.army) == ordered_formation(army)) return;
            leaders.push_back({army, {wins, fitness}});
        };
        result = run_deployment_trial(ga, trial, &audit);
        std::ranges::stable_sort(leaders, [](const auto& a, const auto& b) { return better(a.value, b.value); });
        mnm::SeededRng rng(ga.seed);
        panel = sample_opponents(ga, rng, 6);
        if (leaders.empty() || ordered_formation(leaders.front().army) != ordered_formation(result.formation))
            throw std::runtime_error("winner");
    }
    Score replay(const Army& army, const TacticalProfile& profile, double& hp) const {
        Score total{};
        double weight = 0;
        for (std::size_t j = 0; j < panel.size(); ++j) {
            const auto& foe = panel[j];
            weight += foe.weight;
            for (auto seed : seeds(ga.seed + 4049, 2)) {
                const auto trial = score(simulate({"", foe.formation, army, foe.overclock}, seed + std::uint32_t(j * 1009),
                    profile, profile, ga.controllers), Side::opponent);
                total.priority += trial.won ? foe.weight / 2 : 0;
                total.fitness += trial.fitness * foe.weight / 2;
                hp += trial.hp_margin * foe.weight / 2;
            }
        }
        hp /= weight;
        return {total.priority / weight, total.fitness / weight};
    }
    void write(Row& r) const {
        const auto& g = result;
        r.str("army", code(g.formation)); r.add("ga", g.battles); r.add("gaMs", g.milliseconds);
        r.add("generations", g.completed_generations); r.add("planned", g.configured_generations);
        r.add("initial", g.evaluated_initial_population); r.add("population", g.configured_population);
        r.str("gaStop", stops[index(g.stop)]); r.add("compositions", g.composition_diversity);
        r.add("formations", g.unique_formations); r.add("duplicates", g.duplicate_retries);
        r.add("elites", g.historical_starts); r.add("predicted", g.win_rate); r.add("prediction", g.fitness);
        std::ostringstream trace;
        for (std::size_t i = 0; i < g.diversity.size(); ++i) {
            const auto& t = audit.generations[i];
            trace << g.diversity[i].compositions << '/' << g.diversity[i].formations << '/' << g.fitness_history[i]
                << '/' << t.mean_screen << '/' << t.crossed << '/' << t.crossed_better << '/' << t.mutated << '/' << t.mutated_better << ' ';
        }
        r.str("trace", trace.str());
    }
};

void strategy(std::ostream& out, const Fixture& f, int cap) {
    const auto run = [&](std::string_view label, GaOptions options, DeploymentTrial trial) {
        Search search(options, trial);
        Row r(out, f.id, label);
        search.write(r);
        const auto& army = search.result.formation;
        final_panel(f, army).write(r);
        r.add("transfer", transfer(f, army));
        if (label != "ga") return;
        double hp = 0;
        const auto validated = search.replay(army, {}, hp);
        if (validated.priority != search.result.win_rate || validated.fitness != search.result.fitness)
            throw std::runtime_error("prediction mismatch");
        r.add("predHp", hp);
        std::ostringstream panel, ranking;
        for (const auto& foe : search.panel) panel << index(foe.source) << '/' << foe.weight << '/' << code(foe.formation) << '|';
        r.str("panel", panel.str());
        for (const auto& entry : search.leaders) {
            const auto actual = final_panel(f, entry.army);
            ranking << entry.value.priority << '/' << entry.value.fitness << '/' << actual.wins << '/' << actual.fitness << ' ';
        }
        r.str("ranking", ranking.str());
    };
    auto options = f.options(cap);
    run("ga", options, DeploymentTrial::standard);
    run("lottery", options, DeploymentTrial::lottery);
    run("distinct", options, DeploymentTrial::distinct);
    options.history.clear();
    options.behavior.reset();
    run("blind", options, DeploymentTrial::standard);
    mnm::SeededRng rng(options.seed);
    const auto& op = operators(Side::opponent);
    const std::array mix{knight, archer, barbarian, mage, assassin, knight, archer};
    for (bool random : {true, false}) {
        auto genes = random ? op.random(options.space, options.valor, rng) :
            op.place_classes(mix, options.space, options.valor, rng, 0);
        auto army = deploy(genes, Side::opponent, "ai_u_");
        Row row(out, f.id, random ? "random" : "fixed");
        row.str("army", code(army));
        final_panel(f, army).write(row);
        row.add("transfer", transfer(f, army));
    }
}


std::string profile_id(const TacticalProfile& p) {
    std::uint64_t hash = 14695981039346656037ull;
    for (double value : profile_key(p)) {
        hash ^= std::bit_cast<std::uint64_t>(value);
        hash *= 1099511628211ull;
    }
    return std::to_string(hash);
}

PsoOptions tuning(const Fixture& f, const Army& army, int cap) {
    PsoOptions p{};
    p.epoch = 4;
    p.year = f.year;
    p.seed = f.seed + 313 * f.year;
    p.battle = f.field.battle;
    p.battle.opponent = army;
    p.limits.deterministic = true;
    p.limits.max_battles = cap;
    p.persistent_budget_ms = 850;
    p.history = f.history;
    return p;
}

void diagnostics(Row& r, const PsoResult& p, const TacticalAudit& audit) {
    r.str("profile", profile_id(p.profile)); r.add("pso", p.battles); r.add("psoMs", p.milliseconds);
    r.add("trainingMs", p.training_ms); r.add("validationMs", p.validation_ms);
    r.add("particles", p.initial_evaluations); r.add("advanced", p.completed_updates);
    r.add("updated", p.evaluated_updates); r.add("profiles", p.distinct_profiles);
    r.add("recoveries", p.recoveries); r.str("psoStop", stops[index(p.stop)]);
    r.add("accepted", p.source == ProfileSource::searched); r.add("context", p.contextual_profile_accepted);
    r.add("alternatives", p.memory.alternatives.size()); r.add("warm", p.warm_alternatives);
    r.add("persistent", p.persistent_validation && p.persistent_validation->status == ValidationStatus::accepted);
    std::ostringstream stages;
    for (auto stage : {audit.initial, audit.updates, audit.widening, audit.recovery, audit.mirror})
        stages << stage.battles << '/' << stage.ms << ' ';
    r.str("stages", stages.str());
    std::size_t validation = 0;
    for (const auto& a : p.attempts) validation += a.validation.battles;
    r.add("validation", validation);
    if (validation + audit.initial.battles + audit.updates.battles + audit.widening.battles + audit.recovery.battles != p.battles)
        throw std::runtime_error("unaccounted tactical work");
}

void attempts(std::ostream& out, const Fixture& f, std::string_view source, const PsoOptions& options, const PsoResult& p) {
    for (const auto& a : p.attempts) {
        const auto& v = a.validation;
        Row r(out, f.id, "attempt");
        r.str("source", source); r.str("stage", a.stage); r.str("reason", a.reason);
        r.add("extended", a.extended); r.add("battles", v.battles); r.add("ms", v.milliseconds);
        r.str("candidate", profile_id(a.challenger)); r.str("incumbent", profile_id(options.memory.incumbent));
        if (!v.incumbent || !v.challenger) continue;
        const auto& b = *v.incumbent;
        const auto& c = *v.challenger;
        r.add("samples", b.samples); r.add("before", b.fitness); r.add("after", c.fitness);
        r.add("delta", c.fitness - b.fitness); r.add("winDiff", double(c.wins - b.wins) / b.samples);
        std::ostringstream pairs;
        const auto pair = [&](const auto& x, const auto& y) {
            pairs << x.samples << '/' << x.wins << '/' << y.wins << '/' << x.fitness << '/' << y.fitness << ' ';
        };
        for (std::size_t i : {0u, 1u}) pair(b.sides[i], c.sides[i]);
        for (const auto& [key, ctx] : b.contexts) { pairs << key << '='; pair(ctx, c.contexts.at(key)); }
        r.str("paired", pairs.str());
        if (source == "B" && a.stage == "match") {
            const auto& army = options.battle.opponent;
            const auto m = final_panel(f, army, {}, a.challenger);
            const auto h = final_panel(f, army, a.challenger, {});
            r.add("laterNetWins", m.wins - h.wins);
            r.add("laterSharedWins", final_panel(f, army, a.challenger, a.challenger).wins);
        }
    }
}

// Precommit test. Tuning sees one sampled historical or projected opponent only.
// Rerank on the complete common panel. Ties never dislodge the original.
void coordinate(std::ostream& out, const Fixture& f, const Search& s, PsoOptions options) {
    const auto& foe = s.panel[static_cast<std::size_t>(s.audit.screen.front())];
    options.battle = {"proxy", foe.formation, s.result.formation, foe.overclock};
    const auto p = run_shared_pso(options);
    attempts(out, f, "proxy", options, p);
    const bool changed = profile_key(p.profile) != profile_key(s.ga.machine_weights);
    Score best{};
    int choice = 0, work = 0;
    std::vector<const Leader*> shortlist;
    for (auto& l : s.leaders) {
        const auto pattern = extract_strategy(l.army, Side::opponent);
        if (std::ranges::any_of(shortlist, [&](auto* prev) {
            return composition_distance(pattern, extract_strategy(prev->army, Side::opponent)) < 0.1;
        })) continue;
        shortlist.push_back(&l);
        if (shortlist.size() == 3) break;
    }
    for (int size = 1; size <= 3; ++size) {
        if (changed && size <= count_of(shortlist)) {
            double hp = 0;
            const auto now = s.replay(shortlist[size - 1]->army, p.profile, hp);
            work += 2 * count_of(s.panel);
            if (size == 1 || better(now, best)) { best = now; choice = size - 1; }
        }
        Row r(out, f.id, "proxy" + std::to_string(size));
        r.add("changed", changed); r.add("available", shortlist.size()); r.add("choice", choice);
        r.add("extra", size == 1 || shortlist.size() == 1 ? 0 : work); r.add("pso", p.battles); r.add("psoMs", p.milliseconds);
        r.str("profile", profile_id(p.profile)); r.str("army", code(shortlist[choice]->army));
        final_panel(f, shortlist[choice]->army, p.profile, p.profile).write(r);
    }
}

void tactics(std::ostream& out, const Fixture& f, int cap, bool confirm) {
    Search s(f.options(cap));
    const auto& army = s.result.formation;
    auto options = tuning(f, army, cap);
    const auto compare = [&](std::string_view arm, const TacticalProfile& human, const TacticalProfile& machine,
        const Search& search, const Controllers& control, const PsoResult* result = nullptr, const TacticalAudit* audit = nullptr) {
        Row r(out, f.id, arm);
        search.write(r);
        r.str("playerProfile", profile_id(human)); r.str("machineProfile", profile_id(machine));
        final_panel(f, search.result.formation, human, machine, control, true).write(r, true);
        if (result) {
            diagnostics(r, *result, *audit);
            r.add("transfer", transfer(f, search.result.formation, result->profile));
            if (arm != "B") {
                r.add("net", final_panel(f, army, {}, machine).wins - final_panel(f, army, human, {}).wins);
            }
        }
    };
    if (confirm) {
        TacticalAudit audit;
        const auto p = run_tactical_trial(options, TacticalTrial::standard, &audit);
        compare("B", p.profile, p.profile, s, campaign_controllers, &p, &audit);
        attempts(out, f, "B", options, p);
        coordinate(out, f, s, options);
        return;
    }
    compare("A", {}, {}, s, campaign_controllers);
    compare("E", {}, {}, s, basic);
    auto rule = f.options(cap);
    rule.controllers = basic;
    rule.behavior = model_player(rule.history, basic);
    Search foundational(rule);
    compare("E_search", {}, {}, foundational, basic);
    const auto tune = [&](std::string_view arm, TacticalTrial mode) {
        TacticalAudit audit;
        const auto p = run_tactical_trial(options, mode, &audit);
        attempts(out, f, arm, options, p);
        compare(arm, p.profile, p.profile, s, campaign_controllers, &p, &audit);
        if (arm == "B") {
            compare("C", {}, p.profile, s, campaign_controllers);
            compare("D", p.profile, {}, s, campaign_controllers);
        }
        return p.recoveries;
    };
    const auto recovered = tune("B", TacticalTrial::standard);
    tune("uniform", TacticalTrial::uniform);
    tune("local", TacticalTrial::local);
    if (recovered) tune("no_recovery", TacticalTrial::no_recovery);
    coordinate(out, f, s, options);
}


void counters(std::ostream& out, const Fixture& f, int cap) {
    // Select only on offline training streams, then test all choices on fresh streams.
    auto options = f.options(cap);
    const auto emit = [&](std::string_view label, const Army& army, int work, double ms) {
        Row r(out, f.id, label);
        r.str("army", code(army)); r.add("ga", work); r.add("gaMs", ms);
        Metrics result;
        for (auto seed : seeds(f.seed + 2800007, repeats)) result.play(f.field.battle, army, seed);
        result.write(r);
    };
    for (const auto type : {"normal", "expanded", "independent"}) {
        const std::string_view label = type;
        options.limits.max_battles = label == "normal" ? 96 : cap;
        Search search(options, label == "independent" ? DeploymentTrial::lottery : DeploymentTrial::standard);
        emit(label, search.result.formation, static_cast<int>(search.result.battles), search.result.milliseconds);
    }
    mnm::SeededRng rng(f.seed + 6131);
    const auto& op = operators(Side::opponent);
    const auto start = Clock::now();
    Leader best{};
    for (int i = 0; i < cap / repeats; ++i) {
        auto army = deploy(op.random(options.space, options.valor, rng), Side::opponent, "ai_u_");
        if (!legal(army, Side::opponent, options.space, options.valor)) throw std::runtime_error("counter");
        Metrics result;
        for (auto seed : seeds(f.seed + 2600003, repeats)) result.play(f.field.battle, army, seed);
        Score value{double(result.wins), result.fitness};
        if (!i || better(value, best.value)) best = {army, value};
    }
    emit("offline", best.army, cap / repeats * repeats, elapsed(start));
}

// Fixed capacity slices isolate exposure from resource growth and victory gating.
void sequence(std::ostream& out, Fixture f, int cap, std::string_view arm) {
    const bool forget = arm == "reset";
    const auto root = f.seed;
    const auto opening = f.field;
    const auto shifted = benchmark_battle(Partition::holdout, f.year,
        static_cast<Archetype>((index(opening.archetype) + 3) % 10), f.variant + 6);
    StrategicMemory memory;
    TacticalMemory tactics;
    std::vector<BattleRecord> history;
    for (int epoch = 1; epoch <= 7; ++epoch) {
        f.seed = root + 7919 * epoch;
        f.field = epoch == 5 || epoch == 6 ? shifted : opening;
        if (epoch == 4) {
            // Substitute one class and use the shifted lane layout, retaining the legal investment.
            auto& units = f.field.battle.player;
            for (std::size_t i = 0; i < units.size(); ++i) units[i].position = shifted.battle.player[i].position;
            units[0].unit_class = shifted.battle.player[0].unit_class;
            std::swap(units.front().tier, units.back().tier);
        }
        auto ga = f.options(cap);
        ga.epoch = epoch;
        ga.seed = f.seed + epoch * 1000 + 77 * f.year;
        ga.machine_weights = tactics.incumbent;
        ga.fixed_opponent_weights = tactics.incumbent;
        apply_strategic_policy(ga, memory.policy, history);
        if (arm == "observations") ga.history = history;
        ga.behavior = model_player(ga.history);
        Search s(ga);
        const auto& army = s.result.formation;
        auto options = tuning(f, army, 128);
        options.epoch = epoch;
        options.memory = tactics;
        options.history = history;
        TacticalAudit audit;
        const auto p = run_tactical_trial(options, TacticalTrial::standard, &audit);
        attempts(out, f, std::string(arm) + std::to_string(epoch), options, p);
        BattleRecord log;
        log.epoch = epoch;
        log.year = f.year;
        log.seed = f.seed;
        log.battlefield = options.battle;
        log.army_capacity = f.field.space;
        log.machine_valor = f.field.machine_valor;
        log.player_weights = p.profile;
        const auto actual = simulate(log.battlefield, log.seed, p.profile, p.profile);
        log.winner = actual.winner;
        log.player_hp_fraction = actual.remaining_hp_fraction[0];
        log.opponent_hp_fraction = actual.remaining_hp_fraction[1];
        EpochSearchOptions review{};
        review.epoch_records = {log};
        review.history = history;
        review.source_epoch = epoch;
        review.now = epoch;
        review.incumbent = memory.policy;
        review.memory = memory;
        review.tactical_profile = p.memory.incumbent;
        review.limits.deterministic = true;
        review.limits.max_battles = 640;
        review.budget_ms = std::numeric_limits<double>::infinity();
        auto update = evaluate_epoch_strategy(review);
        Row r(out, f.id, arm);
        r.add("epoch", epoch); r.str("human", code(log.battlefield.player)); r.add("seed", log.seed);
        r.add("history", ga.history.size()); r.add("archive", ga.elites.size()); r.add("revision", memory.policy.revision);
        r.str("incumbent", profile_id(tactics.incumbent)); r.add("tacticalRevision", tactics.revision);
        s.write(r); diagnostics(r, p, audit);
        r.add("review", update.battles); r.add("reviewMs", update.review.decision.milliseconds);
        r.add("reviewStatus", index(update.review.decision.status)); r.add("validated", update.review.archive_validated);
        r.add("actual", log.winner == Side::opponent);
        final_panel(f, army, p.profile, p.profile).write(r);
        r.add("incumbentWins", final_panel(f, army, tactics.incumbent, tactics.incumbent).wins);
        r.add("transfer", transfer(f, army, p.profile));
        for (const auto& e : ga.elites) if (legal(e.formation, Side::opponent, ga.space, ga.valor) &&
            count_of(e.formation) == ga.space) {
            r.add("reuseWins", final_panel(f, e.formation, tactics.incumbent, tactics.incumbent).wins);
            break;
        }
        if (!forget) {
            memory = commit_strategy(&memory, std::move(update));
            history.push_back(log);
            tactics = p.memory;
        }
    }
}


// Learn from two past identical deployments. The next encounter either repeats
// the old board exactly or switches to an unseen roster. No current-board input.
void recurring(std::ostream& out, Fixture f, int cap) {
    auto& prior = f.history.back();
    prior.epoch = 3;
    f.history[1] = prior;
    f.history[1].epoch = 2;
    f.history[1].seed += 5917;
    const auto past = simulate(prior.battlefield, f.history[1].seed, {}, {});
    f.history[1].winner = past.winner;
    f.history[1].player_hp_fraction = past.remaining_hp_fraction[0];
    f.history[1].opponent_hp_fraction = past.remaining_hp_fraction[1];
    f.field.battle.player = prior.battlefield.player;
    auto g = f.options(cap);
    g.history.erase(g.history.begin());
    g.behavior = model_player(g.history);
    auto blind = g;
    blind.history.clear();
    blind.behavior.reset();
    const auto emit = [&](std::string_view label, const Search& s) {
        Row row(out, f.id, label);
        row.str("repeat", code(prior.battlefield.player));
        s.write(row);
        final_panel(f, s.result.formation).write(row);
        row.add("switch", transfer(f, s.result.formation));
    };
    Search fresh(blind);
    emit("reset", fresh);
    emit("repeat", Search(g));

    // Validate a previous GA winner from an independent search stream.
    blind.seed += 48317;
    Search old(blind);
    auto record = prior;
    record.battlefield.opponent = old.result.formation;
    const auto result = simulate(record.battlefield, record.seed, {}, {});
    record.winner = result.winner;
    record.player_hp_fraction = result.remaining_hp_fraction[0];
    record.opponent_hp_fraction = result.remaining_hp_fraction[1];
    EpochSearchOptions review{};
    review.epoch_records = {record};
    review.source_epoch = 3;
    review.now = 3;
    review.limits.deterministic = true;
    // Archive assessment costs 20 or 40 battles. Do not promote a full policy.
    review.limits.max_battles = 40;
    review.budget_ms = std::numeric_limits<double>::infinity();
    const auto update = evaluate_epoch_strategy(review);
    Row row(out, f.id, "elite");
    row.add("evaluated", update.review.archive_evaluated);
    row.add("validated", update.review.archive_validated);
    row.add("review", update.battles);
    row.add("previousGa", old.result.battles);
    row.str("prior", code(old.result.formation));
    if (update.review.archive_validated) {
        const auto& entry = update.candidate_archive.front();
        final_panel(f, entry.formation).write(row);
        row.add("switch", transfer(f, entry.formation));
        row.add("same", final_panel(f, fresh.result.formation).wins);
        g.elites = update.candidate_archive;
        Search reuse(g);
        row.add("starts", reuse.result.historical_starts);
        row.add("withElite", final_panel(f, reuse.result.formation).wins);
        row.add("ga", reuse.result.battles);
    }
}

} // namespace

int main(int argc, char** argv) {
    if (argc != 6) return 1;
    const std::string suite = argv[1];
    const int start = std::stoi(argv[2]), count = std::stoi(argv[3]), cap = std::stoi(argv[4]), threads = std::stoi(argv[5]);
    if (start < 0 || count < 1 || count > 1000 || cap < 60 || threads < 1 || threads > 16) return 1;
    std::vector<std::string> rows(static_cast<std::size_t>(count));
    std::atomic<int> next{};
    {
        std::vector<std::jthread> workers;
        for (int n = 0; n < threads; ++n) workers.emplace_back([&] {
            for (int i = next++; i < count; i = next++) {
                std::ostringstream out;
                out << std::setprecision(12);
                const Fixture f(suite == "learning" ? (start + i) * 5 + (start + i) % 3 : start + i);
                {
                    Row row(out, f.id, "fixture");
                    row.str("scenario", f.field.battle.id); row.str("human", code(f.field.battle.player));
                    row.str("novel", code(f.novel)); row.add("seed", f.seed); row.add("year", f.year);
                    row.add("valor", f.field.machine_valor); row.add("humanValor", f.field.player_valor);
                    row.add("cap", cap); row.add("rules", combat_rules_version); row.add("policy", tactical_policy_version);
                }
                if (suite == "strategy") strategy(out, f, cap);
                else if (suite == "tactics" || suite == "confirm") tactics(out, f, cap, suite == "confirm");
                else if (suite == "counter") counters(out, f, cap);
                else if (suite == "recurring") recurring(out, f, cap);
                else if (suite == "learning") {
                    for (auto arm : {"reset", "retain", "observations"}) sequence(out, f, cap, arm);
                } else throw std::runtime_error("unknown suite");
                rows[i] = out.str();
            }
        });
    }
    for (auto& row : rows) std::cout << row;
}
