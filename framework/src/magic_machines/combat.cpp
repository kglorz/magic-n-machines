#include "mnm/magic_machines/combat.hpp"
#include "mnm/magic_machines/mage_chain.hpp"

#include "mnm/common/seeded_rng.hpp"
#include "mnm/magic_machines/ability_geometry.hpp"

#include <algorithm>
#include <cmath>
#include <limits>
#include <stdexcept>
#include <tuple>
#include <utility>

namespace mnm::magic_machines {
namespace {

using domain::Hex;
using domain::hex_distance;
using domain::hex_directions;
using domain::project_hex;
using domain::round_combat_precision;
using domain::HexPoint;

constexpr int ticks_per_second = 1000 / combat_tick_ms;
constexpr int normal_ticks = 30 * ticks_per_second;
constexpr int drain_per_tick = 1;
constexpr int hard_cap = normal_ticks + 1200 / drain_per_tick;
constexpr int patience_ticks = 3 * ticks_per_second;
constexpr int interception_steps = 2;
constexpr int barrage_range = 6;
constexpr double crit_multiplier = 1.5;
constexpr double ambush_multiplier = 1.3;
constexpr double missing_hp_fraction = 0.2;
constexpr double retaliation_step = 12.0 / ticks_per_second * 1.7320508075688772;

enum Synergy { vanguard, dominion, skirmisher, precision, artillery, synergy_count };

struct ClassStats {
    double hp, attack, defense, attack_speed, move_speed, crit_rate;
    int range, energy, starting_energy;
    std::array<Synergy, 2> synergies;
};

// Live rules from classes.ts and casting.ts. The parity runner exercises the
// TypeScript reference directly so these tables can't silently drift.
constexpr std::array<ClassStats, 5> class_stats{{
    {227, 11, 7, 0.8, 2, 0.05, 1, 5, 0, {vanguard, dominion}},
    {180, 14, 4, 1.0, 2, 0.15, 1, 6, 0, {vanguard, skirmisher}},
    {120, 15, 2, 1.5, 2, 0.2, 1, 5, 0, {skirmisher, precision}},
    {114, 11, 2, 1.3, 1, 0.2, 4, 6, 0, {precision, artillery}},
    {126, 14, 2, 0.9, 1, 0.1, 3, 6, 2, {artillery, dominion}},
}};
constexpr std::array<double, 3> tier_multiplier{1, 1.1, 1.32};
constexpr std::array<CombatCast, 5> super_casts{{
    {0, 8, 2, 3, true}, {0, 10, 3, 4, true}, {}, {0, 9, 3, 3, true}, {0, 12, 4, 5, true},
}};
constexpr CombatCast provocation_cast{0, 5, 1, 2, false};
constexpr CombatCast frenzy_cast{0, 6, 1, 3, false};

const domain::Battlefield& battlefield() {
    static const domain::Battlefield board(7, 10);
    return board;
}

std::size_t index(Side side) { return static_cast<std::size_t>(side); }
Side opposing(Side side) { return side == Side::player ? Side::opponent : Side::player; }
std::size_t index(UnitClass unit_class) { return static_cast<std::size_t>(unit_class); }
bool is_class(const CombatUnit& unit, UnitClass unit_class) { return unit.unit_class == unit_class; }
int vanish_ticks(const CombatUnit& unit) { return std::max(unit.opening_vanish, unit.kill_vanish); }
bool invisible(const CombatUnit& unit) { return is_class(unit, UnitClass::assassin) && vanish_ticks(unit) > 0; }
bool disabled(const CombatUnit& unit) { return unit.freeze_ticks > 0 || unit.stun_ticks > 0; }
bool attack_locked(const CombatUnit& unit) { return unit.cast && unit.cast->locks_basic; }
bool ranged(const CombatUnit& unit) { return unit.range > 1; }
bool in_zone(Hex position, Side side) {
    const auto column = position.q + position.r / 2;
    return side == Side::player ? column <= 2 : column >= 7;
}
int distance(const CombatUnit& source, const CombatUnit& target) { return hex_distance(source.position, target.position); }
Hex push_from(Hex origin, Hex target) { return {2 * target.q - origin.q, 2 * target.r - origin.r}; }
double clamp01(double value) { return std::clamp(value, 0.0, 1.0); }
double positive(double value) { return std::max(0.0, value); }
int round_ticks(double value) { return static_cast<int>(std::round(value)); }
double preference(double value) { return std::isfinite(value) ? clamp01(value) : 0.5; }
void decrement(int& timer) { if (timer > 0) --timer; }
void gain(CombatUnit& unit, int energy) {
    if (unit.alive) unit.energy = std::min(unit.max_energy, unit.energy + energy);
}
double self_shield(const CombatUnit& unit) { return std::round(unit.max_hp * (unit.tier == 3 ? 0.3 : 0.2)); }
double reflect_pct(const CombatUnit& unit) { return unit.tier == 3 ? 0.5 : 0.3; }
double effective_hp(const CombatUnit& unit) { return (unit.hp + unit.shield) / unit.max_hp; }
domain::Defender defender(const CombatUnit& unit) { return {unit.hp, unit.defense, unit.shield}; }
double effective_attack(const CombatUnit& unit) {
    return unit.frenzy_ticks > 0 ? unit.attack * (unit.tier >= 2 ? 1.25 : 1.15) : unit.attack;
}
bool contains(std::span<const Hex> cells, Hex hex) { return std::ranges::find(cells, hex) != cells.end(); }
std::optional<Combatant> optional_id(Combatant id) {
    return id == no_combatant ? std::nullopt : std::optional{id};
}

int facing_toward(Hex from, Hex to, int fallback) {
    if (from == to) return fallback;
    static const auto vectors = [] {
        std::array<HexPoint, 6> result{};
        for (std::size_t i = 0; i < result.size(); ++i) {
            const auto [x, y] = project_hex(hex_directions[i]);
            const auto length = std::hypot(x, y);
            result[i] = {x / length, y / length};
        }
        return result;
    }();
    const auto a = project_hex(from);
    const auto b = project_hex(to);
    const auto length = std::hypot(b.x - a.x, b.y - a.y);
    const auto x = (b.x - a.x) / length;
    const auto y = (b.y - a.y) / length;
    double best = -std::numeric_limits<double>::infinity();
    for (std::size_t i = 0; i < vectors.size(); ++i) {
        const auto dot = vectors[i].x * x + vectors[i].y * y;
        if (dot > best) {
            best = dot;
            fallback = static_cast<int>(i);
        }
    }
    return fallback;
}

bool rear_landing(const CombatUnit& target, Hex cell) {
    const int incoming = facing_toward(target.position, cell, target.facing);
    const int second = (target.facing + 2) % 6;
    const int fourth = (target.facing + 4) % 6;
    const int sign = target.facing >= 4 ? 1 : (target.facing == 1 || target.facing == 2 ? -1 : 0);
    const int other = hex_directions[static_cast<std::size_t>(fourth)].r * sign >
        hex_directions[static_cast<std::size_t>(second)].r * sign ? fourth : second;
    return incoming == (target.facing + 3) % 6 || incoming == other;
}

struct FrostField { Side side; Hex center; int ticks; };
struct ShieldGrant { Combatant source; double remaining; };
struct Intervention {
    Combatant target, ally;
    int urgency;
    std::optional<Hex> step{};
    int steps{};
    bool taunt_coverage{};
};
struct ShadowStrike {
    Combatant target;
    int distance;
    std::vector<Hex> landings;
    Hex assigned{};
};
struct BarragePlan { Combatant aim; std::vector<std::vector<Combatant>> hits; std::vector<BarrageRay> rays; };
constexpr int heal_interval = 3, ramp_interval = 2, basic_energy = 1;
double super_threshold(const CombatUnit& unit, double weight, CombatController controller) {
    const auto patience = preference(weight);
    const double wasted = controller == CombatController::advanced && unit.energy >= unit.max_energy ?
        static_cast<double>(basic_energy) / std::max(1, unit.max_energy) : 0;
    return 0.03 + patience * 0.15 - (1 - patience) * wasted;
}
double healing(const CombatUnit& unit) { return std::ceil(unit.max_hp * 0.04); }
int ramp_cap(const CombatUnit& unit) { return unit.tier >= 2 ? 5 : 3; }
double freeze_seconds(const CombatUnit& unit) { return unit.tier == 3 ? 2 : 1.5; }
struct BarrageValue { double damage{}, risk{}; int kills{}; };
double barrage_damage(const CombatUnit& unit) { return unit.tier == 3 ? 18 : 21; }
double barrage_pierce(const CombatUnit& unit) { return unit.tier == 3 ? 2 : 0; }

} // namespace

BaseCombatStats base_combat_stats(UnitClass unit_class, int tier) {
    const auto& stats = class_stats.at(index(unit_class));
    const auto scale = tier_multiplier.at(static_cast<std::size_t>(tier - 1));
    return {std::round(stats.hp * scale), std::round(stats.attack * scale), std::round(stats.defense * scale),
        stats.attack_speed, stats.move_speed, stats.range, stats.energy};
}

struct MageChain {
    int id;
    Combatant source;
    std::array<Combatant, 4> route;
    Hex origin;
    double primary, secondary;
    bool critical;
    int arrival;
    int hop{};
};

struct CombatBattle::State {
    CombatOptions options;
    SeededRng rng;
    const domain::Battlefield& board = battlefield();
    domain::Navigation navigation{board};
    std::vector<CombatUnit> units;
    std::vector<CombatOverrides> overrides;
    std::vector<std::size_t> id_order;
    std::vector<Combatant> order;
    std::vector<TargetingUnit> targeting;
    std::vector<CombatEvent> events;
    std::vector<CombatDecision> decisions;
    std::vector<CombatProjectile> retaliation;
    int projectile_sequence{};
    std::vector<MageChain> chains;
    int chain_sequence{};
    std::vector<FrostField> frost;
    std::vector<std::vector<ShieldGrant>> shield_grants;
    std::array<std::array<int, synergy_count>, 2> synergy_ranks{};
    std::array<domain::FitnessSide, 2> initial_fitness{};
    std::array<CombatTeamTelemetry, 2> team_telemetry{};

    int tick{};
    int limit;
    int wipe_tick{-1};
    bool done{};

    State(std::span<const Deployment> deployments, CombatOptions settings);
    bool step();
    void finish();
    bool team_wiped() const;
    std::array<domain::FitnessSide, 2> fitness() const;
    void emit(CombatEventKind kind, Combatant actor = no_combatant, Combatant target = no_combatant,
        Hex location = {}, double value = 0, bool critical = false, double detail = 0,
        double aux = 0, double hit_value = 0);
    std::vector<Combatant> enemies(const CombatUnit& source, bool visible_only) const;
    std::vector<Hex> occupied(Combatant exclude = no_combatant, const Side* observed_by = nullptr) const;
    Combatant occupant(Hex cell, Combatant exclude = no_combatant, const Side* observed_by = nullptr) const;
    std::vector<Hex> neighbors(Hex start) const;
    const TacticalWeights& weights(const CombatUnit& unit) const;
    int rank(const CombatUnit& unit, Synergy synergy) const;
    int taunt_radius(const CombatUnit& unit) const;
    double shadow_base(bool master) const;
    double shadow_raw(const CombatUnit& victim, bool master) const;
    int kill_stealth_ticks(const CombatUnit& unit) const;
    int move_interval(const CombatUnit& unit) const;
    int action_interval(Combatant id) const;
    double critical_rate(const CombatUnit& unit) const;
    int dominion_duration(const CombatUnit& unit, double base) const;
    void rescale(CombatUnit& unit, int previous) const;
    void start_cast(Combatant id, CombatCast cast);
    void end_stealth(Combatant id);
    void reveal_opening(Combatant id, bool deferred = false);
    void reveal_kill(Combatant id);
    void activate_stealth(Combatant id, int previous = 0);
    void vanguard_mana(CombatUnit& unit, double lost);
    void provocation(Combatant id);
    void eliminate(Combatant target, Combatant source, bool reflected, bool batched);
    void spend_grants(Combatant recipient, double amount, bool credit);
    double absorb_shield(Combatant recipient, double absorbed);
    double damage(Combatant source, Combatant target, double raw, double pierce = 0,
        bool reflective = false, bool critical = false, bool batched = false, bool skip_provocation = false,
        int presentation = 0);
    void advance_retaliation();
    void cancel_retaliation();
    void update_timers(Combatant id);
    void advance_sudden_death();
    TargetingRules targeting_rules(const CombatUnit& unit, CombatController controller) const;
    void update_targeting();
    Combatant score_pool(Combatant id, std::vector<Combatant> pool, CombatController controller);
    Combatant select(Combatant id, CombatController controller);
    Combatant active_taunter(const CombatUnit& unit) const;
    std::optional<Intervention> intervene(Combatant id, Combatant ordinary, CombatController controller,
        bool can_move, bool can_attack, bool assume_ready = false);
    void relocate(Combatant id, Hex step, Combatant target = no_combatant);
    void move(Combatant id, Combatant target, CombatController controller);
    void action(Combatant id);
    domain::BasicDamage predicted_attack(const CombatUnit& unit, const CombatUnit& victim) const;
    void chain_event(CombatEventKind kind, const MageChain& chain);
    void advance_chains();
    void cancel_chains(bool all);
    void basic_attack(Combatant id, Combatant target);
    std::vector<Hex> landings(Combatant victim, Combatant exclude = no_combatant) const;
    Combatant shadow_target(Combatant id) const;
    Combatant bubble_recipient(Combatant id) const;
    double basic_utility(Combatant id, Combatant target, CombatController controller);
    double super_utility(Combatant id, Combatant target, CombatController controller) const;
    void spend_super(Combatant id);
    void cast_super(Combatant id, Combatant target);
    bool cast_clones(Combatant id, Combatant target, CombatController controller);
    std::optional<BarragePlan> barrage_plan(Combatant id, Combatant preferred, CombatController controller);
    BarrageValue barrage_value(const CombatUnit& unit, const BarragePlan& plan) const;
    bool cast_barrage(Combatant id, Combatant preferred, CombatController controller, bool moved);
};

CombatBattle::State::State(std::span<const Deployment> deployments, CombatOptions settings)
    : options{std::move(settings)}, rng{options.seed},
      limit{options.training_tick_limit ? std::clamp(*options.training_tick_limit, 1, normal_ticks) : hard_cap} {
    std::vector<Deployment> sorted(deployments.begin(), deployments.end());
    std::ranges::sort(sorted, {}, &Deployment::id);
    for (std::size_t i = 0; i < sorted.size(); ++i) {
        if (sorted[i].id.find_first_not_of(" \t\r\n") == std::string::npos ||
            (i > 0 && sorted[i - 1].id == sorted[i].id)) {
            throw std::invalid_argument{"battle requires unique nonempty unit IDs"};
        }
    }
    std::vector<std::string> ordered_ids;
    for (const auto& unit : sorted) ordered_ids.push_back(unit.id);
    if (std::ranges::any_of(sorted, [](const Deployment& unit) { return unit.iteration_order.has_value(); })) {
        std::ranges::sort(sorted, {}, &Deployment::iteration_order);
        for (std::size_t i = 0; i < sorted.size(); ++i) {
            if (!sorted[i].iteration_order || (i > 0 && sorted[i - 1].iteration_order == sorted[i].iteration_order)) {
                throw std::invalid_argument{"battle roster ranks must be present and unique"};
            }
        }
    }
    std::array<std::array<int, synergy_count>, 2> counts{};
    std::array<std::array<unsigned, synergy_count>, 2> contributors{};
    std::vector<bool> cells(board.size());
    for (const auto& placed : sorted) {
        const auto cell = board.cell_at(placed.position);
        if (!cell || cells[*cell]) throw std::invalid_argument{"invalid or occupied deployment hex"};
        cells[*cell] = true;
        const auto& stats = class_stats.at(index(placed.unit_class));
        const auto base = base_combat_stats(placed.unit_class, placed.tier);
        const auto& ov = placed.overrides;
        CombatUnit unit{};
        unit.id = placed.id;
        unit.side = placed.side;
        unit.unit_class = placed.unit_class;
        unit.tier = placed.tier;
        unit.position = placed.position;
        unit.max_hp = std::max(1.0, ov.max_hp.value_or(base.hp));
        unit.hp = std::clamp(ov.hp.value_or(unit.max_hp), 1.0, unit.max_hp);
        unit.attack = positive(ov.attack.value_or(base.attack));
        unit.defense = positive(ov.defense.value_or(base.defense));
        unit.attack_speed = stats.attack_speed;
        unit.move_speed = stats.move_speed;
        unit.range = stats.range;
        unit.crit_rate = stats.crit_rate;
        unit.max_energy = stats.energy;
        unit.energy = std::clamp(ov.energy.value_or(stats.starting_energy), 0, stats.energy);
        unit.attacks = std::max(0, ov.attacks.value_or(0));
        unit.incoming_attacks = std::max(0, ov.incoming_attacks.value_or(0));
        unit.speed_stacks = std::max(0, ov.speed_stacks.value_or(0));
        unit.action_cooldown = std::max(0, ov.initial_action_cooldown.value_or(2));
        unit.facing = (ov.facing.value_or(unit.side == Side::player ? 0 : 3) % 6 + 6) % 6;
        if (is_class(unit, UnitClass::assassin)) {
            const auto& seconds = options.balance_overrides.opening_stealth_seconds;
            const int opening = seconds ? round_ticks((*seconds)[unit.tier >= 2] * ticks_per_second) :
                (unit.tier >= 2 ? 50 : 40) + (options.assassin_experiment == AssassinExperiment::opening_stealth ? 20 : 0);
            unit.opening_vanish = std::max(0, ov.opening_vanish.value_or(opening));
            unit.ambush = ov.opening_vanish.value_or(1) > 0 && unit.tier >= 2;
            unit.telemetry.passives = unit.opening_vanish > 0 ? 1 : 0;
        } else if (ov.opening_vanish) {
            unit.opening_vanish = std::max(0, *ov.opening_vanish);
        }
        unit.telemetry.opening_stealth_ticks = unit.opening_vanish;
        const auto side = index(unit.side);
        auto& totals = initial_fitness.at(side);
        totals.initial_hp += unit.max_hp;
        totals.max_initial_unit_hp = std::max(totals.max_initial_unit_hp, unit.max_hp);
        ++totals.initial_count;
        for (const auto synergy : stats.synergies) {
            ++counts[side][synergy];
            contributors[side][synergy] |= 1U << index(unit.unit_class);
        }
        units.push_back(std::move(unit));
        overrides.push_back(ov);
        id_order.push_back(static_cast<std::size_t>(std::ranges::lower_bound(ordered_ids, placed.id) - ordered_ids.begin()));
    }
    for (std::size_t side = 0; side < counts.size(); ++side) {
        for (int tag = 0; tag < synergy_count; ++tag) {
            const auto i = static_cast<std::size_t>(tag);
            const auto flags = contributors[side][i];
            const bool diverse = (flags & (flags - 1U)) != 0;
            synergy_ranks[side][i] = counts[side][i] >= 3 && diverse ? 3 : counts[side][i] >= 2 ? 2 : 0;
        }
    }
    order.reserve(units.size());
    targeting.reserve(units.size());
    shield_grants.resize(units.size());
    if (team_wiped() && options.training_tail_ticks <= 0) finish();
}

void CombatBattle::State::emit(CombatEventKind kind, Combatant actor, Combatant target, Hex position,
                               double value, bool critical, double detail, double aux, double hit_value) {
    if (options.record_events) events.push_back({tick, kind, actor, target, position, value, critical,
        actor == no_combatant ? position : units[actor].position, detail, aux, hit_value});
}

std::vector<Combatant> CombatBattle::State::enemies(const CombatUnit& source, bool visible_only) const {
    std::vector<Combatant> result;
    for (Combatant i = 0; i < units.size(); ++i) {
        const auto& unit = units[i];
        if (unit.alive && unit.side != source.side && (!visible_only || !invisible(unit))) result.push_back(i);
    }
    return result;
}

std::vector<Hex> CombatBattle::State::occupied(Combatant exclude, const Side* observed_by) const {
    std::vector<Hex> result;
    for (Combatant i = 0; i < units.size(); ++i) {
        const auto& unit = units[i];
        if (i != exclude && unit.alive && (!observed_by || unit.side == *observed_by || !invisible(unit))) {
            result.push_back(unit.position);
        }
    }
    return result;
}

Combatant CombatBattle::State::occupant(Hex cell, Combatant exclude, const Side* observed_by) const {
    for (Combatant i = 0; i < units.size(); ++i) {
        const auto& unit = units[i];
        if (i != exclude && unit.alive && unit.position == cell &&
            (!observed_by || unit.side == *observed_by || !invisible(unit))) return i;
    }
    return no_combatant;
}

std::vector<Hex> CombatBattle::State::neighbors(Hex start) const {
    std::vector<Hex> result;
    for (const auto cell : board.neighbors(board.cell_at(start).value())) result.push_back(board.coordinate(cell));
    return result;
}

const TacticalWeights& CombatBattle::State::weights(const CombatUnit& unit) const {
    return options.weights[index(unit.side)][index(unit.unit_class)];
}

int CombatBattle::State::rank(const CombatUnit& unit, Synergy synergy) const {
    const auto& eligible = class_stats[index(unit.unit_class)].synergies;
    return std::ranges::find(eligible, synergy) == eligible.end() ? 0 : synergy_ranks[index(unit.side)][synergy];
}

int CombatBattle::State::taunt_radius(const CombatUnit& unit) const {
    return unit.tier >= 2 ? 3 : options.balance_overrides.tier_one_taunt_radius.value_or(2);
}

double CombatBattle::State::shadow_base(bool master) const {
    const auto& attack = options.balance_overrides.shadow_slash_attack;
    return attack ? (*attack)[master] : master ? 25 : 30;
}

double CombatBattle::State::shadow_raw(const CombatUnit& victim, bool master) const {
    return shadow_base(master) + positive(victim.max_hp - victim.hp) *
        options.balance_overrides.shadow_slash_missing_hp_fraction.value_or(missing_hp_fraction);
}

int CombatBattle::State::kill_stealth_ticks(const CombatUnit& unit) const {
    const auto& seconds = options.balance_overrides.kill_stealth_seconds;
    return seconds ? round_ticks((*seconds)[unit.tier >= 2] * ticks_per_second) : unit.tier >= 2 ? 30 : 20;
}

int CombatBattle::State::move_interval(const CombatUnit& unit) const {
    const auto skirmish = rank(unit, skirmisher);
    const auto& bonus = options.balance_overrides.stealth_move_bonus;
    return static_cast<int>(domain::movement_interval_ticks(domain::effective_movement_speed(unit.move_speed, {
        unit.frenzy_ticks ? (unit.tier >= 2 ? 0.4 : 0.25) : 0,
        skirmish == 3 ? 0.2 : skirmish == 2 ? 0.1 : 0,
        invisible(unit) ? (bonus ? (*bonus)[unit.tier >= 2] : unit.tier >= 2 ? 1.0 : 0.75) : 0,
        unit.move_slow_ticks > 0 ? 0.5 : 0,
        options.assassin_experiment == AssassinExperiment::opening_mobility && unit.opening_vanish > 0 ? 1.25 : 1,
    }), combat_tick_ms));
}

int CombatBattle::State::action_interval(Combatant id) const {
    const auto& unit = units[id];
    const auto bonus = rank(unit, artillery);
    const auto speed = unit.attack_speed * (bonus == 3 ? 1.1 : bonus == 2 ? 1.05 : 1) *
        (1 + unit.speed_stacks * 0.15) * (unit.frenzy_ticks ? (unit.tier >= 2 ? 1.75 : 1.5) : 1) *
        (unit.attack_slow_ticks ? 0.7 : 1);
    return std::max(2, round_ticks(ticks_per_second / std::max(0.2, speed)));
}

double CombatBattle::State::critical_rate(const CombatUnit& unit) const {
    const auto bonus = rank(unit, precision);
    return std::min(1.0, unit.crit_rate + (bonus == 3 ? 0.1 : bonus == 2 ? 0.05 : 0));
}

int CombatBattle::State::dominion_duration(const CombatUnit& unit, double base) const {
    const auto bonus = rank(unit, dominion);
    return round_ticks(std::min(2.5, base * (bonus == 3 ? 1.25 : bonus == 2 ? 1.15 : 1)) * ticks_per_second);
}

void CombatBattle::State::rescale(CombatUnit& unit, int previous) const {
    if (!unit.alive || unit.move_cooldown <= 0 || previous <= 0) return;
    const int next = move_interval(unit);
    if (next != previous) unit.move_cooldown = std::max(1, round_ticks(unit.move_cooldown * static_cast<double>(next) / previous));
}

void CombatBattle::State::start_cast(Combatant id, CombatCast cast) {
    auto& unit = units[id];
    if (!unit.alive || cast.duration_ticks == 0) return;
    cast.started_tick = tick;
    const auto end = tick + cast.duration_ticks;
    unit.move_lock_until = std::max(unit.move_lock_until, end);
    ++unit.telemetry.stationary_casts;
    if (attack_locked(unit) && !cast.locks_basic) {
        if (end > unit.cast->started_tick + unit.cast->duration_ticks) unit.pending_passive = cast;
        return;
    }
    unit.cast = cast;
    unit.pending_passive.reset();
}

void CombatBattle::State::end_stealth(Combatant id) {
    auto& unit = units[id];
    const int previous = move_interval(unit);
    const bool hidden = invisible(unit);
    unit.opening_vanish = unit.kill_vanish = 0;
    unit.ambush = false;
    rescale(unit, previous);
    if (hidden) emit(CombatEventKind::reveal, id, no_combatant, unit.position);
}

void CombatBattle::State::reveal_opening(Combatant id, bool deferred) {
    auto& unit = units[id];
    if (!unit.opening_vanish) return;
    const int previous = move_interval(unit);
    unit.opening_vanish = 0;
    if (!deferred) rescale(unit, previous);
    if (!invisible(unit)) emit(CombatEventKind::reveal, id, no_combatant, unit.position);
}

void CombatBattle::State::reveal_kill(Combatant id) {
    auto& unit = units[id];
    if (!unit.kill_vanish) return;
    const int previous = move_interval(unit);
    unit.kill_vanish = 0;
    rescale(unit, previous);
    if (!invisible(unit)) emit(CombatEventKind::reveal, id, no_combatant, unit.position);
}

void CombatBattle::State::activate_stealth(Combatant id, int previous) {
    auto& unit = units[id];
    if (!previous) previous = move_interval(unit);
    unit.kill_vanish = kill_stealth_ticks(unit);
    unit.ambush = unit.tier >= 2;
    rescale(unit, previous);
    ++unit.telemetry.passives;
    ++unit.telemetry.kill_stealth_activations;
    for (auto& other : units) {
        if (other.alive && other.side != unit.side && other.target == id) other.target = no_combatant;
    }
    emit(CombatEventKind::vanish, id, no_combatant, unit.position, unit.kill_vanish);
}

void CombatBattle::State::vanguard_mana(CombatUnit& unit, double lost) {
    const int bonus = rank(unit, vanguard);
    if (!bonus || lost <= 0) return;
    const auto& thresholds = options.balance_overrides.vanguard_thresholds;
    const double threshold = thresholds ? (*thresholds)[bonus == 3] : bonus == 3 ? 16 : 20;
    if (!(threshold > 0)) throw std::invalid_argument{"Vanguard mana threshold must be positive"};
    unit.hp_loss_remainder += lost;
    const int before = unit.energy;
    while (unit.hp_loss_remainder >= threshold) {
        unit.hp_loss_remainder -= threshold;
        gain(unit, 1);
    }
    unit.telemetry.vanguard_mana += unit.energy - before;
    unit.telemetry.vanguard_hp_lost += lost;
}

void CombatBattle::State::provocation(Combatant id) {
    auto& knight = units[id];
    if (++knight.incoming_attacks % 5 != 0) return;
    const int duration = dominion_duration(knight, knight.tier >= 2 ? 1.5 : 1);
    int affected = 0;
    for (const auto enemy : enemies(knight, true)) {
        auto& target = units[enemy];
        if (distance(knight, target) > taunt_radius(knight)) continue;
        if (duration >= target.taunt_ticks) {
            target.taunt_ticks = duration;
            target.taunter = id;
            emit(CombatEventKind::taunt, id, enemy, target.position, duration, false, taunt_radius(knight));
        }
        ++affected;
    }
    if (!affected) return;
    ++knight.telemetry.passives;
    ++knight.telemetry.taunt_activations;
    knight.telemetry.taunt_affected += affected;
    start_cast(id, provocation_cast);
    emit(CombatEventKind::passive, id, no_combatant, knight.position);
}

void CombatBattle::State::eliminate(Combatant target, Combatant source, bool reflected, bool batched) {
    auto& unit = units[target];
    unit.hp = unit.shield = unit.reflective_shield = unit.reflect_pct = 0;
    unit.shield_ticks = unit.taunt_ticks = unit.reflection_ticks = unit.move_lock_until = 0;
    unit.taunter = unit.shatterer = no_combatant;
    unit.freeze_source = unit.stun_source = no_combatant;
    shield_grants[target].clear();
    unit.alive = false;
    unit.cast.reset();
    unit.pending_passive.reset();
    unit.telemetry.death_tick = tick;
    if (is_class(unit, UnitClass::assassin)) end_stealth(target);
    for (auto& other : units) {
        if (other.alive && other.taunter == target) {
            other.taunter = no_combatant;
            other.taunt_ticks = 0;
        }
    }
    if (source != no_combatant) {
        auto& killer = units[source];
        ++killer.kills;
        if (reflected) ++killer.telemetry.reflected_kills;
        else if (killer.alive && !batched) {
            gain(killer, 1);
            if (is_class(killer, UnitClass::assassin)) activate_stealth(source);
        }
    }
    if (ranged(unit) && std::ranges::any_of(units, [&](const CombatUnit& ally) {
        return ally.alive && ally.side == unit.side && is_class(ally, UnitClass::knight) &&
            ally.telemetry.ally_protection_value == 0;
    })) ++team_telemetry[index(unit.side)].unprotected_backline_deaths;
    emit(CombatEventKind::defeat, source, target, unit.position);
}

void CombatBattle::State::spend_grants(Combatant recipient, double amount, bool credit) {
    auto& grants = shield_grants[recipient];
    for (auto& grant : grants) {
        if (amount <= 1e-6) break;
        const auto used = std::min(grant.remaining, amount);
        if (credit) {
            auto& telemetry = units[grant.source].telemetry;
            telemetry.shield_absorbed_for_allies += used;
            telemetry.ally_protection_value += used;
        }
        grant.remaining -= used;
        amount -= used;
    }
    std::erase_if(grants, [](const ShieldGrant& grant) { return grant.remaining <= 1e-6; });
}

double CombatBattle::State::absorb_shield(Combatant recipient, double absorbed) {
    if (absorbed <= 0) return 0;
    auto& unit = units[recipient];
    const double absorbed_reflective = std::clamp(absorbed - positive(unit.shield - unit.reflective_shield),
        0.0, unit.reflective_shield);
    unit.shield = positive(round_combat_precision(unit.shield - absorbed));
    unit.reflective_shield = positive(round_combat_precision(unit.reflective_shield - absorbed_reflective));
    if (unit.shield <= 1e-6) unit.shield = 0;
    if (unit.reflective_shield <= 1e-6 || unit.shield == 0) {
        unit.reflective_shield = unit.reflect_pct = 0;
        unit.reflection_ticks = 0;
    }
    unit.telemetry.shield_absorbed += absorbed;
    spend_grants(recipient, absorbed - absorbed_reflective, true);
    if (unit.shield == 0) shield_grants[recipient].clear();
    return absorbed_reflective;
}

double CombatBattle::State::damage(Combatant source, Combatant target, double raw, double pierce,
                                  bool reflective, bool critical, bool batched, bool skip_provocation, int presentation) {
    auto& unit = units[target];
    if (!unit.alive) return 0;
    const auto hit = domain::predict_hit(defender(unit), raw, pierce);
    const double pct = unit.reflect_pct;
    const double reflected = absorb_shield(target, hit.shield_absorbed);
    unit.hp = positive(round_combat_precision(unit.hp - hit.actual_hp_lost));
    if (unit.hp <= 1e-6) unit.hp = 0;
    unit.damage_taken += hit.total_hit_value;
    unit.telemetry.hp_damage_taken += hit.actual_hp_lost;
    if (unit.telemetry.first_engagement_tick < 0) unit.telemetry.damage_before_engagement += hit.actual_hp_lost;
    if (source != no_combatant) {
        auto& attacker = units[source];
        attacker.damage_dealt += hit.actual_hp_lost;
        attacker.telemetry.overkill += hit.overkill;
        if (attacker.telemetry.first_engagement_tick < 0) attacker.telemetry.first_engagement_tick = tick;
        if (ranged(unit) || in_zone(unit.position, opposing(attacker.side))) attacker.telemetry.accessed_backline = true;
        if (attacker.taunt_ticks > 0 && attacker.taunter == target) {
            ++unit.telemetry.taunted_hits_intercepted;
            unit.telemetry.ally_protection_value += 8;
        }
    }
    emit(CombatEventKind::damage, source, target, unit.position, hit.actual_hp_lost, critical, presentation,
        hit.shield_absorbed, hit.total_hit_value);
    if (reflective && reflected > 0 && pct > 0 && source != no_combatant && source != target) {
        const double budget = domain::reflection_damage_budget(reflected, pct);
        if (budget > 0) {
            retaliation.push_back({target, source, project_hex(unit.position), budget, tick, 0, ++projectile_sequence,
                unit.position, reflected, pct});
            ++unit.telemetry.retaliation_launched;
            ++unit.telemetry.reflected_ranged_hits;
            unit.telemetry.reflection_budget += budget;
            unit.telemetry.reflection_absorbed += reflected;
            emit(CombatEventKind::retaliation_launch, target, source, unit.position, budget, false, projectile_sequence, pct);
        }
    }
    vanguard_mana(unit, hit.actual_hp_lost);
    if (is_class(unit, UnitClass::knight) && source != no_combatant && !skip_provocation) provocation(target);
    if (unit.hp <= 0) {
        eliminate(target, source != no_combatant && units[source].alive ? source : no_combatant, false, batched);
    }
    return hit.actual_hp_lost;
}

void CombatBattle::State::advance_retaliation() {
    std::erase_if(retaliation, [&](CombatProjectile& projectile) {
        auto& source = units[projectile.source];
        auto& target = units[projectile.target];
        if (!target.alive) {
            ++source.telemetry.retaliation_cancelled;
            emit(CombatEventKind::retaliation_cancel, projectile.source, projectile.target, target.position,
                0, false, projectile.id, projectile.reflect_pct);
            return true;
        }
        ++projectile.elapsed_ticks;
        const auto point = project_hex(target.position);
        const auto dx = point.x - projectile.position.x;
        const auto dy = point.y - projectile.position.y;
        const auto distance = std::hypot(dx, dy);
        if (distance > retaliation_step + 1e-6) {
            projectile.position.x += dx * (1 / distance) * retaliation_step;
            projectile.position.y += dy * (1 / distance) * retaliation_step;
            return false;
        }
        const double absorbed = std::min(target.shield, projectile.damage_budget);
        absorb_shield(projectile.target, absorbed);
        const double remainder = positive(projectile.damage_budget - absorbed);
        const double lost = target.hp - remainder <= 1e-6 ? target.hp : round_combat_precision(std::min(target.hp, remainder));
        target.hp = positive(round_combat_precision(target.hp - lost));
        if (target.hp <= 1e-6) target.hp = 0;
        target.damage_taken += projectile.damage_budget;
        target.telemetry.hp_damage_taken += lost;
        if (target.telemetry.first_engagement_tick < 0) target.telemetry.damage_before_engagement += lost;
        source.damage_dealt += lost;
        source.telemetry.reflected_hp_damage += lost;
        source.telemetry.reflected_damage_absorbed += absorbed;
        ++source.telemetry.retaliation_impacts;
        emit(CombatEventKind::retaliation_impact, projectile.source, projectile.target, target.position, lost,
            false, projectile.id, projectile.reflect_pct, projectile.damage_budget);
        vanguard_mana(target, lost);
        if (target.hp <= 0) eliminate(projectile.target, projectile.source, true, false);
        return true;
    });
}

void CombatBattle::State::cancel_retaliation() {
    for (const auto& projectile : retaliation) {
        ++units[projectile.source].telemetry.retaliation_cancelled;
        emit(CombatEventKind::retaliation_cancel, projectile.source, projectile.target, units[projectile.target].position,
            0, false, projectile.id, projectile.reflect_pct);
    }
    retaliation.clear();
}

void CombatBattle::State::update_timers(Combatant id) {
    auto& unit = units[id];
    if (!unit.alive) return;
    if (unit.cast && tick >= unit.cast->started_tick + unit.cast->duration_ticks) {
        unit.cast = std::exchange(unit.pending_passive, std::nullopt);
        if (unit.cast && tick >= unit.cast->started_tick + unit.cast->duration_ticks) unit.cast.reset();
    }
    const int previous = move_interval(unit);
    const bool was_hidden = invisible(unit);
    if (is_class(unit, UnitClass::barbarian) && !unit.frenzy_used && unit.hp < unit.max_hp * 0.5) {
        unit.frenzy_used = true;
        unit.frenzy_ticks = 7 * ticks_per_second;
        ++unit.telemetry.passives;
        start_cast(id, frenzy_cast);
        emit(CombatEventKind::passive, id, no_combatant, unit.position);
    }
    decrement(unit.frenzy_ticks);
    decrement(unit.opening_vanish);
    decrement(unit.kill_vanish);
    decrement(unit.attack_slow_ticks);
    decrement(unit.move_slow_ticks);
    rescale(unit, previous);
    if (was_hidden && !invisible(unit)) emit(CombatEventKind::reveal, id, no_combatant, unit.position);
    if (unit.shield_ticks > 0 && --unit.shield_ticks == 0) {
        team_telemetry[index(unit.side)].unused_shield_expired += unit.shield;
        unit.shield = unit.reflective_shield = unit.reflect_pct = 0;
        unit.reflection_ticks = 0;
        shield_grants[id].clear();
    }
    if (unit.reflection_ticks > 0 && --unit.reflection_ticks == 0) {
        team_telemetry[index(unit.side)].unused_shield_expired += unit.reflective_shield;
        unit.shield = positive(round_combat_precision(unit.shield - unit.reflective_shield));
        unit.reflective_shield = unit.reflect_pct = 0;
        if (unit.shield == 0) unit.shield_ticks = 0;
    }
    if (unit.taunt_ticks > 0 && --unit.taunt_ticks == 0) unit.taunter = no_combatant;
    if (unit.stun_ticks > 0 && --unit.stun_ticks == 0) unit.stun_source = no_combatant;
    if (unit.freeze_ticks > 0 && --unit.freeze_ticks == 0) {
        unit.freeze_source = no_combatant;
        if (unit.shatterer != no_combatant) {
            const auto source = std::exchange(unit.shatterer, no_combatant);
            damage(source, id, 11, 0, false, false, false, true, 3);
        }
    }
    if (unit.alive && !disabled(unit)) {
        decrement(unit.action_cooldown);
        decrement(unit.move_cooldown);
        if (unit.energy >= unit.max_energy && !attack_locked(unit)) ++unit.super_wait;
    }
}

void CombatBattle::State::advance_sudden_death() {
    if (tick == normal_ticks + 1) {

        cancel_chains(true);
        cancel_retaliation();
        for (Combatant id = 0; id < units.size(); ++id) {
            auto& unit = units[id];
            if (is_class(unit, UnitClass::assassin)) end_stealth(id);
            unit.cast.reset();
            unit.pending_passive.reset();
            unit.move_lock_until = 0;
        }
        emit(CombatEventKind::sudden_death);
    }
    for (Combatant id = 0; id < units.size(); ++id) {
        auto& unit = units[id];
        if (!unit.alive) continue;
        if (options.record_research) {
            unit.telemetry.sudden_death_frenzy_ticks += unit.frenzy_ticks > 0;
            unit.telemetry.sudden_death_cc_ticks += disabled(unit) || unit.taunt_ticks > 0;
        }
        const auto drain = std::min<double>(drain_per_tick, unit.hp);
        unit.hp -= drain;
        unit.telemetry.sudden_death_damage += drain;
        auto& side = team_telemetry[index(unit.side)];
        side.sudden_death_damage += drain;
        if (unit.hp <= 0) {
            unit.alive = false;
            unit.telemetry.death_tick = tick;
            unit.telemetry.killed_by_sudden_death = true;
            ++side.sudden_death_deaths;
            emit(CombatEventKind::defeat, no_combatant, id, unit.position);
        }
    }
}

TargetingRules CombatBattle::State::targeting_rules(const CombatUnit& unit, CombatController controller) const {
    return {taunt_radius(unit), crit_multiplier, ambush_multiplier, shadow_base(unit.tier == 3),
        options.balance_overrides.shadow_slash_missing_hp_fraction.value_or(missing_hp_fraction),
        unit.tier == 3 ? 3.0 : 0.0, true, true, controller == CombatController::advanced,
        controller == CombatController::advanced};
}

void CombatBattle::State::update_targeting() {
    targeting.clear();
    for (Combatant id = 0; id < units.size(); ++id) {
        const auto& unit = units[id];
        targeting.push_back({unit.position, defender(unit), unit.side, unit.unit_class, unit.tier, unit.range,
            unit.max_hp, unit.attack, unit.attack_speed, effective_attack(unit),
            unit.crit_rate, critical_rate(unit) - unit.crit_rate, unit.reflective_shield, unit.reflect_pct,
            static_cast<double>(unit.energy), static_cast<double>(unit.max_energy), unit.attacks, unit.facing,
            vanish_ticks(unit), move_interval(unit), unit.alive, unit.ambush,
            id_order[id], optional_id(unit.target), optional_id(active_taunter(unit)),
            unit.action_cooldown, std::max({unit.freeze_ticks, unit.stun_ticks, int(attack_locked(unit))}),
            action_interval(id), kill_stealth_ticks(unit)});
        auto& view = targeting.back();
        if (is_class(unit, UnitClass::barbarian)) {
            if ((unit.attacks + 1) % heal_interval == 0)
                view.sustain = std::min(unit.max_hp - unit.hp, healing(unit)) / unit.max_hp;
            view.sustain += 0.12 * clamp01(static_cast<double>(unit.frenzy_ticks) / view.interval);
        } else if (is_class(unit, UnitClass::archer)) {
            view.sustain = 0.08 * clamp01(static_cast<double>(unit.speed_stacks +
                ((unit.attacks + 1) % ramp_interval == 0)) / ramp_cap(unit));
        }
    }
}

Combatant CombatBattle::State::active_taunter(const CombatUnit& unit) const {
    if (!unit.taunt_ticks || unit.taunter == no_combatant) return no_combatant;
    const auto& source = units[unit.taunter];
    return source.alive && !invisible(source) && source.side != unit.side ? unit.taunter : no_combatant;
}

Combatant CombatBattle::State::score_pool(Combatant id, std::vector<Combatant> pool, CombatController controller) {
    if (pool.empty()) return no_combatant;
    if (pool.size() == 1) return pool.front();
    const auto& unit = units[id];
    if (controller == CombatController::basic) {
        std::ranges::sort(pool, {}, [&](Combatant other) { return std::pair{distance(unit, units[other]), id_order[other]}; });
        std::vector<Hex> candidates;
        for (const auto other : pool) candidates.push_back(units[other].position);
        if (const auto reachable = navigation.reachable_alternatives(candidates.front(), candidates,
            unit.range, unit.position, occupied(id)); reachable && !reachable->empty()) return pool[reachable->front()];
        return pool.front();
    }
    update_targeting();
    return score_target_pool(targeting, id, pool, targeting_rules(unit, controller), weights(unit).targeting);
}

Combatant CombatBattle::State::select(Combatant id, CombatController controller) {
    const auto& unit = units[id];
    if (const auto taunter = active_taunter(unit); taunter != no_combatant) return taunter;
    const auto visible = enemies(unit, true);
    if (visible.empty()) return no_combatant;
    if (visible.size() == 1) return visible.front();
    if (controller == CombatController::basic) return score_pool(id, visible, controller);
    update_targeting();
    return select_target(navigation, targeting, id, targeting_rules(unit, controller), weights(unit).targeting)
        .value_or(no_combatant);
}

std::optional<Intervention> CombatBattle::State::intervene(Combatant id, Combatant ordinary,
    CombatController controller, bool can_move, bool can_attack, bool assume_ready) {
    if (controller == CombatController::basic) return std::nullopt;
    const auto& unit = units[id];
    const bool knight = is_class(unit, UnitClass::knight);
    if (!knight && (controller == CombatController::legacy || !can_attack)) return std::nullopt;
    std::vector<Combatant> allies;
    for (Combatant ally = 0; ally < units.size(); ++ally) {
        if (ally != id && units[ally].alive && units[ally].side == unit.side && ranged(units[ally])) allies.push_back(ally);
    }
    if (allies.empty()) return std::nullopt;
    const auto visible = enemies(unit, true);
    const int radius = taunt_radius(unit);
    const auto ready_enemy = [&](Combatant other) {
        if (assume_ready) return true;
        const auto& enemy = units[other];
        const auto forced = active_taunter(enemy);
        const auto intended = controller == CombatController::legacy ? id : enemy.target;
        const int interval = controller == CombatController::legacy ? action_interval(other) :
            overrides[other].attack_interval.value_or(action_interval(other));
        return overrides[other].allow_basic && enemy.action_cooldown <= interval &&
            !disabled(enemy) && !attack_locked(enemy) && (forced == no_combatant || forced == intended);
    };
    std::vector<Combatant> incoming;
    if (knight && unit.incoming_attacks % 5 == 4) {
        for (const auto other : visible) {
            if (units[other].target == id && ready_enemy(other)) incoming.push_back(other);
        }
    }
    const auto exposed = [&](Hex cell) {
        return std::ranges::any_of(incoming, [&](Combatant enemy) {
            return hex_distance(cell, units[enemy].position) <= units[enemy].range;
        });
    };
    const auto has_melee = [&](Hex cell) {
        return std::ranges::any_of(visible, [&](Combatant enemy) {
            return hex_distance(cell, units[enemy].position) <= unit.range;
        });
    };
    const bool keep_melee = knight && unit.action_cooldown <= 0 && !attack_locked(unit) && has_melee(unit.position);
    const int max_reach = knight ? std::max(unit.range + (can_move ? interception_steps : 0),
        incoming.empty() ? 0 : radius + static_cast<int>(can_move)) :
        unit.range + (ranged(unit) ? 1 : interception_steps);
    auto adjacent = neighbors(unit.position);
    std::erase_if(adjacent, [&](Hex cell) { return occupant(cell, id, &unit.side) != no_combatant; });

    // The two-layer local BFS uses observable occupancy. Destination occupancy
    // is checked again against all living units when the selected action runs.
    struct Route { Hex cell, first; int steps; };
    std::vector<Route> routes;
    if (can_move && !ranged(unit)) {
        routes.push_back({unit.position, unit.position, 0});
        for (std::size_t i = 0; i < routes.size(); ++i) {
            const auto route = routes[i];
            if (route.steps >= interception_steps) continue;
            for (const auto step : neighbors(route.cell)) {
                if (occupant(step, id, &unit.side) != no_combatant ||
                    std::ranges::find(routes, step, &Route::cell) != routes.end()) continue;
                routes.push_back({step, route.steps ? route.first : step, route.steps + 1});
            }
        }
    }
    std::vector<Intervention> candidates;
    for (const auto other : visible) {
        const auto& target = units[other];
        const int reach = distance(unit, target);
        if (reach > max_reach) continue;
        for (const auto ally_id : allies) {
            const auto& ally = units[ally_id];
            const auto threat_distance = distance(target, ally);
            const bool targeting_ally = target.target == ally_id;
            if (target.range == 1 ? threat_distance > 1 && (!targeting_ally || threat_distance > 2) : !targeting_ally) continue;
            const bool attacking = targeting_ally && threat_distance <= target.range &&
                (knight ? !disabled(target) && !attack_locked(target) : ready_enemy(other));
            Intervention plan{other, ally_id, attacking ? 0 : threat_distance == 1 ? 1 : 2};
            if (reach <= unit.range || (knight && reach <= radius && exposed(unit.position))) {
                plan.taunt_coverage = knight && reach <= radius && exposed(unit.position);
            } else if (can_move) {
                if (knight && reach > radius && !incoming.empty()) {
                    const auto step = std::ranges::find_if(adjacent, [&](Hex cell) {
                        return hex_distance(cell, target.position) <= radius && exposed(cell) && (!keep_melee || has_melee(cell));
                    });
                    if (step != adjacent.end()) {
                        plan.step = *step;
                        plan.steps = 1;
                        plan.taunt_coverage = true;
                    }
                }
                if (!plan.step && ranged(unit)) {
                    for (const auto cell : adjacent) {
                        const int dist = hex_distance(cell, target.position);
                        if (dist > unit.range || (plan.step && dist <= hex_distance(*plan.step, target.position))) continue;
                        if (std::ranges::any_of(visible, [&](Combatant enemy) {
                            return units[enemy].range == 1 && hex_distance(cell, units[enemy].position) == 1;
                        })) continue;
                        plan.step = cell;
                        plan.steps = 1;
                    }
                } else if (!plan.step && reach <= unit.range + interception_steps) {
                    int first_distance = std::numeric_limits<int>::max();
                    for (const auto cell : neighbors(target.position)) {
                        const auto route = std::ranges::find(routes, cell, &Route::cell);
                        if (route == routes.end()) continue;
                        const int approach = hex_distance(route->first, target.position);
                        if (!plan.step || std::pair{route->steps, approach} < std::pair{plan.steps, first_distance}) {
                            plan.step = route->first;
                            plan.steps = route->steps;
                            first_distance = approach;
                        }
                    }
                }
                if (!plan.step) continue;
            } else {
                continue;
            }
            candidates.push_back(plan);
        }
    }
    if (candidates.empty()) return std::nullopt;
    if (knight) std::ranges::sort(candidates, {}, [&](const Intervention& plan) {
        return std::tuple{plan.urgency, effective_hp(units[plan.ally]), plan.steps, id_order[plan.target], id_order[plan.ally]};
    });
    if (controller == CombatController::legacy) {
        const auto committed = std::ranges::find_if(candidates, [&](const Intervention& plan) {
            return plan.target == unit.protection_target && plan.ally == unit.protection_ally &&
                plan.urgency == candidates.front().urgency;
        });
        return committed != candidates.end() ? *committed : candidates.front();
    }

    const auto& profile = weights(unit);
    const bool in_range = ordinary != no_combatant && distance(unit, units[ordinary]) <= unit.range;
    const double engagement = ordinary == no_combatant ? 0 :
        0.57 + (in_range ? 0.16 : 0) + (knight ? preference(profile.targeting.secondary) * 0.18 : 0.09);
    double best = engagement;
    std::optional<Intervention> choice;
    std::vector<CombatAssistanceScore> evidence;
    const double preference_score = preference(knight ? profile.targeting.primary : profile.assistance) * 1.04;
    constexpr std::array urgency{0.42, 0.27, 0.15};
    for (const auto& plan : candidates) {
        if (!can_attack && !plan.taunt_coverage) continue;
        const auto& target = units[plan.target];
        const auto& ally = units[plan.ally];
        const double vulnerability = (1 - std::min(1.0, effective_hp(ally))) * 0.24;
        const double contribution = std::min(1.0, std::max(1.0, unit.attack - target.defense) /
            std::max(1.0, target.hp + target.shield)) * 0.22 + (plan.taunt_coverage ? 0.28 : 0) +
            (is_class(unit, UnitClass::mage) && unit.energy >= unit.max_energy ? 0.10 : 0);
        const bool ready = in_range && unit.action_cooldown <= 0;
        const double cost = plan.steps * (ready ? 0.13 : 0.085) + (plan.steps && ready &&
            plan.step && hex_distance(*plan.step, units[ordinary].position) > unit.range ? 0.42 : 0);
        const auto coverage = std::ranges::count_if(units, [&](const CombatUnit& other) {
            return other.alive && &other != &unit && &other != &ally && other.side == unit.side &&
                !disabled(other) && !attack_locked(other) &&
                ((other.protection_target == plan.target && distance(other, target) <= other.range + interception_steps) ||
                 (other.target == plan.target && distance(other, target) <= other.range));
        });
        const bool reversing = plan.step && *plan.step == unit.previous_step && tick <= unit.commitment_until &&
            unit.attacks == unit.attacks_at_step && plan.urgency != 0;
        const double duplication = (coverage ? 0.54 + static_cast<double>(coverage - 1) * 0.44 +
            (plan.steps && !plan.taunt_coverage ? 0.25 : 0) : 0) + (reversing ? 0.28 : 0);
        const double commitment = unit.protection_target == plan.target && unit.protection_ally == plan.ally ? 0.07 : 0;
        const auto urgency_score = urgency[static_cast<std::size_t>(plan.urgency)];
        const auto score = preference_score + urgency_score + vulnerability + contribution + commitment - cost - duplication;
        if (options.record_tactical_decisions) {
            evidence.push_back({plan.target, plan.ally, score, preference_score, urgency_score, vulnerability,
                contribution, cost, duplication});
        }
        if (score > best) {
            best = score;
            choice = plan;
        }
    }
    if (!evidence.empty()) {
        const auto kind = !choice ? CombatDecisionKind::engage :
            choice->taunt_coverage ? CombatDecisionKind::prepare_taunt : CombatDecisionKind::assist;
        decisions.push_back({tick, id, choice ? choice->target : ordinary, choice ? choice->ally : no_combatant,
            kind, engagement, std::move(evidence)});
    }
    return choice;
}

void CombatBattle::State::relocate(Combatant id, Hex location, Combatant target) {
    auto& unit = units[id];
    unit.previous_step = unit.position;
    unit.attacks_at_step = unit.attacks;
    if (target == no_combatant) unit.facing = facing_toward(unit.position, location, unit.facing);
    unit.position = location;
    if (target != no_combatant) unit.facing = facing_toward(location, units[target].position, unit.facing);
    unit.move_cooldown = move_interval(unit);
    unit.commitment_until = tick + 2 * unit.move_cooldown;
    ++unit.telemetry.moves;
    emit(CombatEventKind::move, id, target, location);
}

void CombatBattle::State::move(Combatant id, Combatant target_id, CombatController controller) {
    auto& unit = units[id];
    const auto& target = units[target_id];
    auto adjacent = neighbors(unit.position);
    std::erase_if(adjacent, [&](Hex cell) { return occupant(cell, id) != no_combatant; });
    const auto range = distance(unit, target);
    auto& telemetry = team_telemetry[index(unit.side)];
    if (adjacent.empty()) {
        telemetry.move_blocked_by_no_path += range > unit.range;
        return;
    }
    const auto& profile = weights(unit);
    if (ranged(unit) && controller != CombatController::basic && range < unit.range &&
        range < unit.range + (1 - unit.range) * (1 - preference(profile.kite))) {
        const auto visible = enemies(unit, true);
        auto nearest = target_id;
        for (const auto enemy : visible) {
            if (distance(unit, units[enemy]) < distance(unit, units[nearest])) nearest = enemy;
        }
        const auto danger = [&](Hex cell) {
            double total = 0;
            for (const auto id : visible) {
                const auto& enemy = units[id];
                const auto distance = hex_distance(cell, enemy.position);
                const bool disabled_enemy = disabled(enemy);
                const int reach = enemy.range + (enemy.range == 1 && !disabled_enemy ? 1 : 0);
                if (distance <= reach) total += (distance <= enemy.range ? 2 : 1) * (disabled_enemy ? 0.25 : 1);
            }
            return total;
        };
        const auto current = danger(unit.position);
        auto observed = controller == CombatController::advanced ? neighbors(unit.position) : adjacent;
        std::optional<Hex> kite;
        double best = -std::numeric_limits<double>::infinity();
        for (const auto cell : observed) {
            if (occupant(cell, id, &unit.side) != no_combatant) continue;
            const auto enemy_distance = hex_distance(cell, units[nearest].position);
            const auto target_distance = hex_distance(cell, target.position);
            if (enemy_distance <= distance(unit, units[nearest]) || target_distance > unit.range) continue;
            const auto risk = danger(cell);
            if (risk > current || (controller == CombatController::advanced && risk == current &&
                unit.energy >= unit.max_energy && unit.action_cooldown <= 0)) continue;
            const auto score = enemy_distance * 10 - target_distance - risk * 12;
            if (score > best) {
                best = score;
                kite = cell;
            }
        }
        if (kite && occupant(*kite, id) == no_combatant) {
            relocate(id, *kite, target_id);
            ++telemetry.kite_moves;
            return;
        }
        ++telemetry.kite_blocked;
    } else if (ranged(unit) && controller != CombatController::basic && range <= 1 &&
        std::ranges::any_of(adjacent, [&](Hex cell) {
            const auto d = hex_distance(cell, target.position);
            return d > range && d <= unit.range;
        })) {
        ++telemetry.kite_missed;
    }
    if (range <= unit.range) {
        ++telemetry.hold_ticks;
        return;
    }
    std::optional<Hex> step;
    if (controller != CombatController::basic) {
        double best = -std::numeric_limits<double>::infinity();
        const auto visible = enemies(unit, true);
        for (const auto cell : adjacent) {
            const auto dist = hex_distance(cell, target.position);
            if (dist > unit.range) continue;
            const auto cluster = is_class(unit, UnitClass::barbarian) ? std::ranges::count_if(visible, [&](Combatant other) {
                return hex_distance(cell, units[other].position) == 1;
            }) : 0;
            const auto score = -dist - std::abs(cell.r - unit.position.r) * 0.01 +
                static_cast<double>(cluster) * preference(profile.targeting.primary);
            if (score > best) {
                best = score;
                step = cell;
            }
        }
    }
    if (!step) step = navigation.advance(target.position, unit.range, unit.position, occupied(id));
    if (step) relocate(id, *step, target_id);
    else ++telemetry.move_blocked_by_no_path;
}

domain::BasicDamage CombatBattle::State::predicted_attack(const CombatUnit& unit, const CombatUnit& victim) const {
    return domain::predict_basic_damage(defender(victim), effective_attack(unit), crit_multiplier,
        unit.ambush ? ambush_multiplier : 1, critical_rate(unit), 0);
}

void CombatBattle::State::chain_event(CombatEventKind kind, const MageChain& chain) {
    if (!options.record_events) return;
    const auto target = chain.route[chain.hop];
    events.push_back({tick, kind, chain.source, target, units[target].position,
        static_cast<double>(mage_flight_ticks(chain.hop)), chain.hop == 0 && chain.critical, chain.origin,
        static_cast<double>(chain.id), static_cast<double>(chain.hop)});
}

void CombatBattle::State::cancel_chains(bool all) {
    std::erase_if(chains, [&](const MageChain& chain) {
        if (!all && units[chain.route[chain.hop]].alive) return false;
        chain_event(CombatEventKind::mage_cancel, chain);
        return true;
    });
}

void CombatBattle::State::advance_chains() {
    // Keep release order even when several segments arrive on the same tick.
    std::erase_if(chains, [&](MageChain& chain) {
        auto& caster = units[chain.source];
        const auto target = chain.route[chain.hop];
        if (!units[target].alive || team_wiped()) {
            chain_event(CombatEventKind::mage_cancel, chain);
            return true;
        }
        if (tick < chain.arrival) return false;
        chain_event(CombatEventKind::mage_impact, chain);
        const bool primary = chain.hop == 0;
        damage(chain.source, target, primary ? chain.primary : chain.secondary, 0,
            primary, primary && chain.critical, false, false, primary ? 1 : 2);
        if (!primary) {
            ++team_telemetry[index(caster.side)].splash_hits;
            if (chain.hop == 1) ++caster.telemetry.passives;
            if (chain.hop == 2) ++team_telemetry[index(opposing(caster.side))].multi_hits_taken;
        }
        const auto rules = mage_chain_rules(caster.tier);
        if (chain.hop == rules.bounces || team_wiped()) return true;
        const auto next = next_mage_target(units, target, std::span{chain.route}.first(chain.hop + 1),
            rules.radius, [&](auto i) { return units[i].alive && units[i].side != caster.side; },
            [&](auto i) { return id_order[i]; });
        if (!next) return true;
        chain.origin = units[target].position;
        chain.route[++chain.hop] = *next;
        chain.arrival = tick + mage_flight_ticks(chain.hop);
        chain_event(CombatEventKind::mage_launch, chain);
        return false;
    });
}

void CombatBattle::State::basic_attack(Combatant id, Combatant target) {
    auto& unit = units[id];
    auto& telemetry = team_telemetry[index(unit.side)];
    const auto& victim = units[target];
    if (unit.taunt_ticks > 0 && unit.taunter == target) {
        ++telemetry.forced_attacks;
        ++units[target].telemetry.taunt_redirects;
    } else {
        ++telemetry.free_attacks;
        if (is_class(unit, UnitClass::assassin)) {
            if (ranged(victim)) ++telemetry.assassin_backline_attacks;
            else ++telemetry.assassin_frontline_attacks;
            if (victim.hp / std::max(1.0, victim.max_hp) <= 0.45) ++telemetry.low_hp_executes;
            if (predicted_attack(unit, victim).normal < victim.hp &&
                std::ranges::any_of(enemies(unit, true), [&](Combatant other) {
                    return other != target && distance(unit, units[other]) <= unit.range &&
                        predicted_attack(unit, units[other]).normal >= units[other].hp;
                })) ++telemetry.missed_executions;
        }
    }
    if (is_class(unit, UnitClass::assassin)) reveal_kill(id);
    unit.facing = facing_toward(unit.position, units[target].position, unit.facing);
    ++unit.attacks;
    const bool critical = rng.next() < critical_rate(unit);
    const auto attack = effective_attack(unit);
    auto raw = critical ? std::ceil(attack * crit_multiplier) : attack;
    if (unit.ambush) {
        raw *= ambush_multiplier;
        unit.ambush = false;
        ++unit.telemetry.passives;
        emit(CombatEventKind::passive, id, target, unit.position);
    }
    const bool mage = is_class(unit, UnitClass::mage);
    emit(CombatEventKind::basic_attack, id, target, victim.position, raw, critical, mage ? chain_sequence + 1 : 0);
    if (mage) {
        chains.push_back({++chain_sequence, id, {target}, unit.position, raw,
            attack * mage_chain_rules(unit.tier).fraction, critical, tick + mage_flight_ticks(0)});
        chain_event(CombatEventKind::mage_launch, chains.back());
        gain(unit, basic_energy);
        return;
    }
    damage(id, target, raw, 0, ranged(unit), critical, false, false, 1);
    if (is_class(unit, UnitClass::assassin)) reveal_opening(id);
    gain(unit, basic_energy);
    if (is_class(unit, UnitClass::barbarian) && unit.attacks % heal_interval == 0 && unit.alive) {
        const auto heal = healing(unit);
        const auto restored = std::min(unit.max_hp - unit.hp, heal);
        unit.telemetry.healing += restored;
        unit.telemetry.overhealing += positive(heal - restored);
        if (restored > 0) {
            ++unit.telemetry.passives;
            unit.hp += restored;
            emit(CombatEventKind::heal, id, id, unit.position, restored);
        }
    }
    if (is_class(unit, UnitClass::archer) && unit.attacks % ramp_interval == 0 &&
        unit.speed_stacks < ramp_cap(unit)) {
        ++unit.speed_stacks;
        ++unit.telemetry.passives;
        emit(CombatEventKind::passive, id, no_combatant, unit.position, unit.speed_stacks);
    }
}

std::vector<Hex> CombatBattle::State::landings(Combatant victim, Combatant exclude) const {
    const auto& target = units[victim];
    auto cells = neighbors(target.position);
    std::erase_if(cells, [&](Hex cell) { return occupant(cell, exclude) != no_combatant; });
    std::stable_sort(cells.begin(), cells.end(), [&](Hex a, Hex b) {
        return rear_landing(target, a) > rear_landing(target, b);
    });
    return cells;
}

Combatant CombatBattle::State::shadow_target(Combatant id) const {
    const auto& unit = units[id];
    auto visible = enemies(unit, true);
    std::ranges::sort(visible, {}, [&](Combatant other) { return std::pair{-distance(unit, units[other]), other}; });
    const int radius = options.assassin_experiment == AssassinExperiment::teleport_reach ? 5 : 4;
    for (const auto target : visible) {
        if (distance(unit, units[target]) <= radius && !landings(target, id).empty()) return target;
    }
    return no_combatant;
}

Combatant CombatBattle::State::bubble_recipient(Combatant id) const {
    const auto& unit = units[id];
    if (unit.tier != 3) return no_combatant;
    const auto amount = std::round(unit.max_hp * 0.2);
    auto best = no_combatant;
    for (Combatant ally = 0; ally < units.size(); ++ally) {
        const auto& other = units[ally];
        if (ally == id || !other.alive || other.side != unit.side ||
            other.shield >= amount || distance(unit, other) > 5) continue;
        if (best == no_combatant || std::tuple{effective_hp(other), other.hp, id_order[ally]} <
            std::tuple{effective_hp(units[best]), units[best].hp, id_order[best]}) best = ally;
    }
    return best;
}

double CombatBattle::State::basic_utility(Combatant id, Combatant target, CombatController controller) {
    const auto& unit = units[id];
    const auto& victim = units[target];
    double utility = predicted_attack(unit, victim).expected_hp_damage / std::max(1.0, victim.max_hp);
    if (is_class(unit, UnitClass::mage)) {
        update_targeting();
        utility += mage_chain_utility(targeting, targeting[id], target, controller != CombatController::legacy);
    }
    return clamp01(utility);
}

double CombatBattle::State::super_utility(Combatant id, Combatant target, CombatController controller) const {
    const auto& unit = units[id];
    const bool master = unit.tier == 3;
    const auto visible = enemies(unit, controller != CombatController::legacy || is_class(unit, UnitClass::knight));
    switch (unit.unit_class) {
    case UnitClass::knight: {
        const auto capacity = std::max(1.0, self_shield(unit));
        const auto prevention = [&](Combatant target_id, double grant) {
            const auto& recipient = units[target_id];
            double total = 0;
            for (const auto other : visible) {
                const auto& enemy = units[other];
                if (!disabled(enemy) && distance(enemy, recipient) <= enemy.range)
                    total += predicted_attack(enemy, recipient).expected_hp_damage * (enemy.target == target_id ? 1 : 0.25);
            }
            return clamp01(total / std::max(1.0, grant));
        };
        auto need = positive(1 - unit.shield / capacity);
        if (controller == CombatController::advanced) need *= 0.8 + 0.2 * prevention(id, need * capacity);
        double ally_need = 0;
        if (const auto ally = bubble_recipient(id); ally != no_combatant) {
            const auto amount = std::round(unit.max_hp * 0.2);
            ally_need = (amount - units[ally].shield) / amount;
            if (controller == CombatController::advanced) ally_need *= prevention(ally, ally_need * amount);
        }
        if (need <= 0 && ally_need <= 0) return 0;
        double threats = 0, incoming = 0;
        for (const auto enemy_id : visible) {
            const auto& enemy = units[enemy_id];
            const auto range = distance(unit, enemy);
            if (range <= std::max(taunt_radius(unit), enemy.range)) ++threats;
            if (ranged(enemy) && range <= enemy.range + 1) {
                incoming += domain::predict_hit({unit.hp, unit.defense, 0}, effective_attack(enemy)).total_hit_value *
                    std::min(2.0, enemy.attack_speed);
            }
        }
        const auto reflect = domain::reflection_damage_budget(std::min(capacity, incoming), reflect_pct(unit));
        return clamp01(0.43 * need + 0.35 * ally_need + 0.12 * (threats / std::max(1.0, static_cast<double>(visible.size()))) +
            0.12 * std::min(1.0, reflect / std::max(1.0, unit.max_hp * 0.12)) +
            0.06 * clamp01(1 - unit.hp / std::max(1.0, unit.max_hp)));
    }
    case UnitClass::barbarian: {
        double damage = 0;
        int collisions = 0;
        for (const auto enemy_id : visible) {
            const auto& enemy = units[enemy_id];
            if (distance(unit, enemy) != 1) continue;
            const auto hit = domain::predict_hit(defender(enemy), master ? 38 : 30, master ? 3 : 0);
            damage += (hit.actual_hp_lost + hit.shield_absorbed) / std::max(1.0, enemy.max_hp);
            if (master) {
                const auto cell = push_from(unit.position, enemy.position);
                if (!board.cell_at(cell) || occupant(cell, no_combatant,
                    controller == CombatController::legacy ? nullptr : &unit.side) != no_combatant) ++collisions;
            }
        }
        return clamp01(damage * 0.45 + collisions * 0.12);
    }
    case UnitClass::assassin: {
        const auto victim_id = shadow_target(id);
        if (victim_id == no_combatant) return 0;
        const auto& victim = units[victim_id];
        const auto raw = shadow_raw(victim, false);
        const auto normal = domain::predict_hit(defender(victim), raw);
        const auto crit = domain::predict_hit(defender(victim), std::ceil(raw * crit_multiplier));
        const auto chance = critical_rate(unit);
        const auto kills = (1 - chance) * (normal.actual_hp_lost >= victim.hp) + chance * (crit.actual_hp_lost >= victim.hp);
        const auto expected = (normal.actual_hp_lost + normal.shield_absorbed) * (1 - chance) +
            (crit.actual_hp_lost + crit.shield_absorbed) * chance;
        return clamp01(0.45 * kills + 0.35 * std::min(1.0, expected / victim.max_hp) + 0.2);
    }
    case UnitClass::archer:
        return 0;
    case UnitClass::mage: {
        if (target == no_combatant) return 0;
        double damage = 0;
        double control = 0;
        int uncovered = 0;
        for (const auto enemy_id : visible) {
            const auto& enemy = units[enemy_id];
            if (distance(enemy, units[target]) > 1) continue;
            const auto hit = domain::predict_hit(defender(enemy), master ? 36 : 30);
            damage += (hit.actual_hp_lost + hit.shield_absorbed) / std::max(1.0, enemy.max_hp);
            if (controller == CombatController::advanced) {
                const auto free = dominion_duration(unit, freeze_seconds(unit)) -
                    std::max({enemy.freeze_ticks, enemy.stun_ticks, enemy.action_cooldown});
                if (hit.actual_hp_lost < enemy.hp) control += 0.19 * clamp01(free / (2.0 * action_interval(enemy_id))) *
                    (0.7 + 0.3 * enemy.energy / std::max(1, enemy.max_energy));
            } else if (!disabled(enemy)) control += 0.08;
            if (master && std::ranges::none_of(frost, [&](const FrostField& field) {
                return field.ticks > 0 && hex_distance(field.center, enemy.position) <= 1;
            })) ++uncovered;
        }
        return clamp01(damage * 0.25 + control + uncovered * 0.025);
    }
    }
    return 0;
}

void CombatBattle::State::spend_super(Combatant id) {
    auto& unit = units[id];
    unit.energy = 0;
    unit.super_wait = 0;
    ++unit.telemetry.supers;
    if (rank(unit, vanguard)) ++unit.telemetry.vanguard_supers;
}

void CombatBattle::State::cast_super(Combatant id, Combatant target) {
    auto& unit = units[id];
    const bool master = unit.tier == 3;
    auto& tactical = team_telemetry[index(unit.side)];
    if (target != no_combatant && !is_class(unit, UnitClass::assassin)) {
        unit.facing = facing_toward(unit.position, units[target].position, unit.facing);
    }
    if (is_class(unit, UnitClass::assassin)) {
        target = shadow_target(id);
        if (target == no_combatant) return;
    }
    emit(CombatEventKind::super, id, target, target == no_combatant ? unit.position : units[target].position,
        0, false, unit.facing);
    switch (unit.unit_class) {
    case UnitClass::knight: {
        const auto capacity = self_shield(unit);
        const auto added = positive(capacity - unit.shield);
        const auto old_reflection = unit.reflective_shield;
        unit.shield = std::max(unit.shield, capacity);
        unit.reflective_shield = std::max(unit.reflective_shield, capacity);
        unit.reflect_pct = reflect_pct(unit);
        unit.shield_ticks = unit.reflection_ticks = 5 * ticks_per_second;
        spend_grants(id, unit.reflective_shield - old_reflection - added, false);
        unit.telemetry.shield_granted_self += added;
        emit(CombatEventKind::shield, id, id, unit.position, added);
        if (const auto ally = bubble_recipient(id); ally != no_combatant) {
            auto& recipient = units[ally];
            const auto amount = std::round(unit.max_hp * 0.2);
            const auto granted = amount - recipient.shield;
            recipient.shield = amount;
            recipient.shield_ticks = 5 * ticks_per_second;
            shield_grants[ally].push_back({id, granted});
            unit.telemetry.shield_granted_allies += granted;
            emit(CombatEventKind::shield, id, ally, recipient.position, granted);
        }
        break;
    }
    case UnitClass::barbarian: {
        const auto adjacent = neighbors(unit.position);
        const auto living = enemies(unit, false);
        const auto count = std::ranges::count_if(living, [&](Combatant enemy) { return distance(unit, units[enemy]) == 1; });
        ++tactical.cleave_casts;
        tactical.cleave_hits += static_cast<int>(count);
        if (count <= 1 && std::ranges::any_of(living, [&](Combatant enemy) {
            return std::ranges::any_of(living, [&](Combatant other) {
                return other != enemy && distance(units[enemy], units[other]) <= 1;
            });
        })) ++tactical.cleave_single_target_with_cluster;
        for (const auto cell : adjacent) {
            const auto victim = occupant(cell);
            if (victim == no_combatant || units[victim].side == unit.side) continue;
            auto& enemy = units[victim];
            damage(id, victim, master ? 38 : 30, master ? 3 : 0);
            if (!master || !enemy.alive) continue;
            const auto next = push_from(unit.position, enemy.position);
            if (board.cell_at(next) && occupant(next) == no_combatant) {
                enemy.position = next;
                emit(CombatEventKind::knockback, id, victim, next);
            }
            if (enemy.stun_ticks <= ticks_per_second) {
                enemy.stun_ticks = ticks_per_second;
                enemy.stun_source = id;
            }
            emit(CombatEventKind::stun, id, victim, enemy.position, ticks_per_second);
        }
        break;
    }
    case UnitClass::assassin: {
        reveal_kill(id);
        const auto landing = landings(target, id).front();
        emit(CombatEventKind::teleport, id, target, landing);
        unit.position = landing;
        unit.facing = facing_toward(unit.position, units[target].position, unit.facing);
        unit.target = target;
        const bool critical = rng.next() < critical_rate(unit);
        const auto attack = shadow_raw(units[target], false);
        unit.telemetry.super_damage += damage(id, target, critical ? std::ceil(attack * crit_multiplier) : attack,
            0, false, critical, false, false, 4);
        ++unit.telemetry.super_relocations;
        unit.telemetry.super_kills += !units[target].alive;
        reveal_opening(id);
        break;
    }
    case UnitClass::mage: {
        const auto center = units[target].position;
        if (master) frost.push_back({unit.side, center, 4 * ticks_per_second});
        const auto duration = dominion_duration(unit, freeze_seconds(unit));
        const auto living = enemies(unit, false);
        int hits = 0;
        for (const auto enemy_id : living) {
            auto& enemy = units[enemy_id];
            if (hex_distance(center, enemy.position) > 1) continue;
            ++hits;
            damage(id, enemy_id, master ? 36 : 30);
            if (!enemy.alive) continue;
            if (master && (enemy.shatterer == no_combatant || duration >= enemy.freeze_ticks)) enemy.shatterer = id;
            if (duration >= enemy.freeze_ticks) enemy.freeze_source = id;
            enemy.freeze_ticks = std::max(enemy.freeze_ticks, duration);
            emit(CombatEventKind::freeze, id, enemy_id, enemy.position, duration);
        }
        int max_cluster = hits;
        for (const auto enemy : living) {
            const auto count = std::ranges::count_if(living, [&](Combatant other) { return distance(units[enemy], units[other]) <= 1; });
            max_cluster = std::max(max_cluster, static_cast<int>(count));
        }
        ++tactical.nova_casts;
        tactical.nova_hits += hits;
        tactical.nova_max_cluster += max_cluster;
        if (hits >= 2) ++team_telemetry[index(opposing(unit.side))].multi_hits_taken;
        break;
    }
    case UnitClass::archer:
        return;
    }
    spend_super(id);
    start_cast(id, super_casts[index(unit.unit_class)]);
}

bool CombatBattle::State::cast_clones(Combatant id, Combatant target, CombatController controller) {
    auto& unit = units[id];
    std::vector<ShadowStrike> strikes;
    for (const auto victim : enemies(unit, true)) {
        const auto range = distance(unit, units[victim]);
        if (range > 5) continue;
        auto cells = landings(victim);
        if (!cells.empty()) strikes.push_back({victim, range, std::move(cells)});
    }
    std::ranges::sort(strikes, {}, [&](const ShadowStrike& strike) {
        return std::pair{-strike.distance, id_order[strike.target]};
    });
    std::vector<Combatant> reservations(board.size(), no_combatant);
    const auto reserve = [&](auto&& self, Combatant strike, std::vector<bool>& visited) -> bool {
        auto& candidate = strikes[strike];
        for (const Hex cell : candidate.landings) {
            const auto index = board.cell_at(cell).value();
            if (visited[index] || reservations[index] != no_combatant) continue;
            reservations[index] = strike;
            candidate.assigned = cell;
            return true;
        }
        for (const Hex cell : candidate.landings) {
            const auto index = board.cell_at(cell).value();
            if (visited[index]) continue;
            visited[index] = true;
            if (reservations[index] != no_combatant && self(self, reservations[index], visited)) {
                reservations[index] = strike;
                candidate.assigned = cell;
                return true;
            }
        }
        return false;
    };
    std::vector<Combatant> selected;
    for (Combatant i = 0; i < strikes.size() && selected.size() < 3; ++i) {
        std::vector<bool> visited(board.size());
        if (reserve(reserve, i, visited)) selected.push_back(i);
    }
    if (selected.empty()) return false;
    const auto chance = critical_rate(unit);
    const auto& profile = weights(unit);
    const auto execution = 0.2 + 0.25 * preference(profile.targeting.primary);
    const auto backline = 0.03 + 0.09 * preference(profile.targeting.secondary);
    constexpr double pierce = 3;
    double utility = 0.12;
    for (const auto strike : selected) {
        const auto& victim = units[strikes[strike].target];
        const auto raw = shadow_raw(victim, true);
        const auto normal = domain::predict_hit(defender(victim), raw, pierce);
        const auto crit = domain::predict_hit(defender(victim), std::ceil(raw * crit_multiplier), pierce);
        const auto expected = normal.actual_hp_lost * (1 - chance) + crit.actual_hp_lost * chance;
        const auto kill_chance = (normal.actual_hp_lost >= victim.hp) * (1 - chance) + (crit.actual_hp_lost >= victim.hp) * chance;
        utility += 0.5 * expected / victim.max_hp + execution * kill_chance;
        if (ranged(victim)) utility += backline * expected / victim.hp;
    }
    const auto basic = distance(unit, units[target]) <= unit.range ? basic_utility(id, target, CombatController::advanced) : 0;
    if (controller != CombatController::basic && unit.super_wait < patience_ticks &&
        std::min(1.0, utility) - basic < super_threshold(unit, profile.super_patience, controller)) return false;

    spend_super(id);
    const auto origin = unit.position;
    reveal_kill(id);
    emit(CombatEventKind::super, id, no_combatant, unit.position, chance, false, unit.facing, strikes.size());
    const auto reveal_interval = unit.opening_vanish ? move_interval(unit) : 0;
    auto winner = selected.front();
    double highest_damage = -1;
    bool killed = false;
    for (const auto strike : selected) {
        const auto victim = strikes[strike].target;
        const bool critical = rng.next() < chance;
        const auto raw = shadow_raw(units[victim], true);
        const auto lost = damage(id, victim, critical ? std::ceil(raw * crit_multiplier) : raw, pierce, false, critical, true);
        emit(CombatEventKind::clone_strike, id, victim, strikes[strike].assigned, lost, critical,
            facing_toward(strikes[strike].assigned, units[victim].position, unit.facing), !units[victim].alive);
        unit.telemetry.super_damage += lost;
        unit.telemetry.super_kills += !units[victim].alive;
        unit.telemetry.clone_kills += !units[victim].alive;
        if (strike == selected.front() && reveal_interval) {
            if (!units[victim].alive) unit.kill_vanish = kill_stealth_ticks(unit);
            reveal_opening(id, true);
        }
        killed |= !units[victim].alive;
        if (lost > highest_damage + 1e-9) {
            highest_damage = lost;
            winner = strike;
        }
    }
    emit(CombatEventKind::clone_relocate, id, strikes[winner].target, strikes[winner].assigned, killed ? 1 : 0);
    unit.position = strikes[winner].assigned;
    unit.facing = facing_toward(unit.position, units[strikes[winner].target].position, unit.facing);
    ++unit.telemetry.super_relocations;
    const auto backline_side = opposing(unit.side);
    if (!in_zone(origin, backline_side) && in_zone(unit.position, backline_side)) unit.telemetry.accessed_backline = true;
    if (killed) {
        gain(unit, 1);
        activate_stealth(id, reveal_interval);
    } else if (reveal_interval) {
        rescale(unit, reveal_interval);
    }
    unit.target = select(id, options.controllers[index(unit.side)]);
    for (Combatant other = 0; other < units.size(); ++other) {
        auto& enemy = units[other];
        if (enemy.alive && enemy.side != unit.side && enemy.target == id) enemy.target = select(other, options.controllers[index(enemy.side)]);
    }
    return true;
}

BarrageValue CombatBattle::State::barrage_value(const CombatUnit& unit, const BarragePlan& plan) const {
    BarrageValue result;
    std::vector<domain::Defender> remaining;
    remaining.reserve(units.size());
    for (const auto& target : units) remaining.push_back(defender(target));
    for (const auto& ray : plan.hits) for (const auto target : ray) {
        const auto& enemy = units[target];
        auto& victim = remaining[target];
        if (invisible(enemy) || victim.hp <= 0) continue;
        const auto hit = domain::predict_hit(victim, barrage_damage(unit), barrage_pierce(unit));
        result.damage += (hit.actual_hp_lost + hit.shield_absorbed) / enemy.max_hp;
        result.kills += hit.actual_hp_lost >= victim.hp;
        const auto ordinary = positive(victim.shield - enemy.reflective_shield);
        const auto shield = std::clamp(hit.shield_absorbed - ordinary, 0.0, enemy.reflective_shield);
        result.risk += clamp01(positive(domain::reflection_damage_budget(shield, enemy.reflect_pct) - unit.shield) /
            std::max(1.0, unit.hp));
        victim.hp -= hit.actual_hp_lost;
        victim.shield -= hit.shield_absorbed;
    }
    return result;
}

std::optional<BarragePlan> CombatBattle::State::barrage_plan(Combatant id, Combatant preferred, CombatController controller) {
    const auto& unit = units[id];
    auto candidates = enemies(unit, false);
    std::erase_if(candidates, [&](Combatant other) { return distance(unit, units[other]) > barrage_range; });
    const auto aim = [&](Combatant target) -> std::optional<BarragePlan> {
        const auto aim_hex = units[target].position;
        auto rays = archer_barrage_rays(board, unit.position, unit.facing, aim_hex, unit.tier == 3 ? 5 : 3, barrage_range);
        if (std::ranges::none_of(rays, [&](const BarrageRay& ray) { return contains(ray.hexes, aim_hex); })) return std::nullopt;
        BarragePlan plan{target, {}, {}};
        std::vector<int> counts(units.size());
        for (const auto& ray : rays) {
            auto& hits = plan.hits.emplace_back();
            for (const auto enemy : candidates) {
                if (counts[enemy] >= 3 || !contains(ray.hexes, units[enemy].position)) continue;
                ++counts[enemy];
                hits.push_back(enemy);
            }
        }
        plan.rays = std::move(rays);
        return plan;
    };
    if (controller == CombatController::advanced && active_taunter(unit) == no_combatant) {
        std::optional<BarragePlan> best;
        double highest = -std::numeric_limits<double>::infinity();
        for (const auto target : candidates) {
            if (invisible(units[target])) continue;
            auto plan = aim(target);
            if (!plan) continue;
            const auto value = barrage_value(unit, *plan);
            const auto score = value.damage + preference(weights(unit).targeting.primary) * value.kills - value.risk +
                (target == preferred ? 0.04 : 0);
            if (score > highest) {
                best = std::move(plan);
                highest = score;
            }
        }
        return best;
    }
    if (std::ranges::find(candidates, preferred) != candidates.end() && !invisible(units[preferred])) {
        if (auto plan = aim(preferred)) return plan;
    }
    if (preferred != no_combatant && active_taunter(unit) == preferred) return std::nullopt;
    auto alternative = candidates;
    std::erase_if(alternative, [&](Combatant other) { return other == preferred || invisible(units[other]); });
    while (!alternative.empty()) {
        const auto target = score_pool(id, alternative, controller);
        if (auto plan = aim(target)) return plan;
        std::erase(alternative, target);
    }
    return std::nullopt;
}

bool CombatBattle::State::cast_barrage(Combatant id, Combatant preferred, CombatController controller, bool moved) {
    if (moved) return false;
    auto& unit = units[id];
    const auto plan = barrage_plan(id, preferred, controller);
    if (!plan) return false;
    const double raw = barrage_damage(unit);
    const double pierce = barrage_pierce(unit);
    if (controller != CombatController::basic && unit.super_wait < patience_ticks) {
        double risk = 0;
        int visible_hits = 0;
        if (controller == CombatController::legacy) for (const auto& ray : plan->hits) {
            for (const auto target : ray) {
                const auto& enemy = units[target];
                if (controller == CombatController::advanced && invisible(enemy)) continue;
                ++visible_hits;
                const auto hit = domain::predict_hit(defender(enemy), raw, pierce);
                const auto ordinary = positive(enemy.shield - enemy.reflective_shield);
                const auto shield = std::clamp(hit.shield_absorbed - ordinary, 0.0, enemy.reflective_shield);
                const auto reflected = domain::reflection_damage_budget(shield, enemy.reflect_pct);
                risk += std::min(1.0, positive(reflected - unit.shield) / std::max(1.0, unit.hp)) * 0.14;
            }
        }
        const auto basic = distance(unit, units[preferred]) <= unit.range ? basic_utility(id, preferred, controller) : 0;
        auto utility = visible_hits * 0.12 - risk;
        if (controller == CombatController::advanced) {
            const auto value = barrage_value(unit, *plan);
            utility = value.damage * (0.7 + preference(weights(unit).targeting.primary) * 0.6) - value.risk * 0.14;
        }
        if (clamp01(utility) - basic < super_threshold(unit, weights(unit).super_patience, controller)) return false;
    }
    if (options.record_events) {
        emit(CombatEventKind::super, id, plan->aim, units[plan->aim].position);
        for (std::size_t i = 0; i < plan->rays.size(); ++i) {
            const auto& ray = plan->rays[i];
            emit(CombatEventKind::barrage_ray, id, plan->aim, unit.position, ray.angle, false, ray.length,
                static_cast<double>(plan->hits[i].size()));
        }
    }
    unit.facing = facing_toward(unit.position, units[plan->aim].position, unit.facing);
    auto& tactical = team_telemetry[index(unit.side)];
    ++tactical.barrage_casts;
    std::vector<bool> hit_units(units.size());
    for (const auto& ray : plan->hits) {
        tactical.barrage_potential_hits += static_cast<int>(ray.size());
        for (const auto target : ray) {
            if (!units[target].alive) continue;
            damage(id, target, raw, pierce, true, false, false, false, 5);
            hit_units[target] = true;
            ++tactical.barrage_hits;
        }
    }
    if (std::ranges::count(hit_units, true) >= 2) ++team_telemetry[index(opposing(unit.side))].multi_hits_taken;
    spend_super(id);
    start_cast(id, super_casts[index(unit.unit_class)]);
    return true;
}

void CombatBattle::State::action(Combatant id) {
    auto& unit = units[id];
    if (!unit.alive) return;
    const auto controller = options.controllers[index(unit.side)];
    const auto& settings = overrides[id];
    const bool lock_move = unit.cast || unit.move_lock_until > tick;
    const bool lock_attack = attack_locked(unit);
    auto& tactical = team_telemetry[index(unit.side)];
    const bool knight = is_class(unit, UnitClass::knight);
    const bool taunted = (controller == CombatController::advanced || (controller == CombatController::legacy && knight)) &&
        active_taunter(unit) != no_combatant;
    std::optional<Intervention> response;
    if (controller == CombatController::legacy && knight) {
        if (!taunted) response = intervene(id, no_combatant, controller, settings.allow_move, settings.allow_basic);
        unit.protection_target = response ? response->target : no_combatant;
        unit.protection_ally = response ? response->ally : no_combatant;
    }
    if (lock_move) {
        ++tactical.cast_locked_ticks;
        ++unit.telemetry.cast_lock_ticks;
    }
    if (disabled(unit)) {
        if (controller == CombatController::advanced) unit.protection_target = unit.protection_ally = no_combatant;
        ++tactical.move_blocked_by_cc;
        return;
    }
    const auto ordinary = response ? no_combatant : select(id, controller);
    if (controller == CombatController::advanced) {
        if (!taunted) response = intervene(id, ordinary, controller, !lock_move && settings.allow_move,
            !lock_attack && settings.allow_basic);
        unit.protection_target = response ? response->target : no_combatant;
        unit.protection_ally = response ? response->ally : no_combatant;
    }
    auto target = response ? response->target : ordinary;
    unit.target = target;
    if (target == no_combatant && !knight) return;

    const auto previous = unit.position;
    if (unit.move_cooldown <= 0 && !lock_move && settings.allow_move) {
        if (response) {
            if (response->step && occupant(*response->step) == no_combatant) {
                relocate(id, *response->step);
            } else if (response->step) {
                response.reset();
                unit.protection_target = unit.protection_ally = no_combatant;
                target = ordinary == no_combatant ? select(id, controller) : ordinary;
                if (target != no_combatant) move(id, target, controller);
            } else if (!response->taunt_coverage && controller == CombatController::advanced &&
                ranged(unit) && target != no_combatant) {
                move(id, target, controller);
            }
        } else if (target != no_combatant) {
            move(id, target, controller);
        }
    } else if (target != no_combatant) {
        const auto dist = distance(unit, units[target]);
        const bool kite = controller != CombatController::basic && ranged(unit) && dist < unit.range &&
            dist < unit.range + (1 - unit.range) * (1 - preference(weights(unit).kite));
        const bool wants_move = response ? response->step.has_value() : dist > unit.range || kite;
        if (lock_move) {
            if (unit.move_cooldown <= 0 && wants_move) ++tactical.move_blocked_by_cast;
        } else if (unit.move_cooldown > 0 && wants_move) {
            ++tactical.move_blocked_by_cooldown;
        }
    }
    const bool blocked = controller == CombatController::advanced && !taunted && ranged(unit) &&
        unit.action_cooldown <= 0 && unit.move_cooldown <= 0;
    if ((response || blocked) && target != no_combatant && distance(unit, units[target]) > unit.range) {
        auto melee = enemies(unit, true);
        std::erase_if(melee, [&](Combatant enemy) { return distance(unit, units[enemy]) > unit.range; });
        if (!melee.empty()) target = score_pool(id, std::move(melee), controller);
    }
    unit.target = target;
    const bool moved = previous != unit.position;
    if (moved) {
        if (options.record_research) --unit.telemetry.idle_ticks;
        unit.telemetry.invisible_moves += invisible(unit);
        if (is_class(unit, UnitClass::assassin)) {
            if (unit.kills > 0) ++unit.telemetry.post_kill_moves;
            if (in_zone(unit.position, opposing(unit.side))) unit.telemetry.accessed_backline = true;
        }
    }
    if (unit.action_cooldown > 0 || lock_attack) return;
    const bool in_range = target != no_combatant && distance(unit, units[target]) <= unit.range;
    bool acted = false;
    if (settings.allow_super && unit.energy >= unit.max_energy) {
        if (is_class(unit, UnitClass::archer) && target != no_combatant) {
            acted = cast_barrage(id, target, controller, moved);
        } else if (is_class(unit, UnitClass::assassin) && unit.tier == 3 && target != no_combatant) {
            acted = cast_clones(id, target, controller);
        } else {
            auto aim = target;
            auto utility = super_utility(id, target, controller);
            if (is_class(unit, UnitClass::mage) && controller != CombatController::basic && !taunted) {
                if (!in_range) utility = 0;
                for (const auto enemy : enemies(unit, true)) {
                    if (enemy == target || distance(unit, units[enemy]) > unit.range) continue;
                    const auto value = super_utility(id, enemy, controller);
                    if (value > utility + (1 - preference(weights(unit).targeting.primary)) * 0.06) {
                        utility = value;
                        aim = enemy;
                    }
                }
            }
            if (controller == CombatController::advanced) utility -= 0.1 * clamp01(
                static_cast<double>(super_casts[index(unit.unit_class)].duration_ticks) / action_interval(id) - 1);
            const auto basic = target != no_combatant && ((!knight && controller != CombatController::advanced) ||
                in_range) ? basic_utility(id, target, controller) : 0;
            const auto threshold = super_threshold(unit, weights(unit).super_patience, controller);
            if ((controller == CombatController::basic || (utility > 0.02 && (unit.super_wait >= patience_ticks ||
                utility - basic >= threshold))) && (knight || is_class(unit, UnitClass::assassin) ||
                (aim != no_combatant && distance(unit, units[aim]) <= unit.range)) &&
                (!moved || super_casts[index(unit.unit_class)].duration_ticks == 0)) {
                cast_super(id, aim);
                acted = true;
            }
        }
    }
    if (acted && options.record_research && unit.telemetry.first_super_tick < 0) unit.telemetry.first_super_tick = tick;
    if (!acted && in_range && settings.allow_basic) {
        basic_attack(id, target);
        acted = true;
    }
    if (acted) {
        if (options.record_research && !moved) --unit.telemetry.idle_ticks;
        unit.action_cooldown = settings.attack_interval.value_or(action_interval(id));
    }
}

bool CombatBattle::State::team_wiped() const {
    std::array<bool, 2> living{};
    for (const auto& unit : units) {
        if (unit.alive) living[index(unit.side)] = true;
    }
    return !living[0] || !living[1];
}

std::array<domain::FitnessSide, 2> CombatBattle::State::fitness() const {
    auto totals = initial_fitness;
    for (const auto& unit : units) {
        if (!unit.alive) continue;
        auto& side = totals[index(unit.side)];
        side.remaining_hp += unit.hp;
        side.max_remaining_unit_hp = std::max(side.max_remaining_unit_hp, unit.hp);
        ++side.alive_count;
    }
    return totals;
}

void CombatBattle::State::finish() {
    cancel_chains(true);
    cancel_retaliation();
    for (Combatant id = 0; id < units.size(); ++id) {
        if (is_class(units[id], UnitClass::assassin)) end_stealth(id);
    }
    done = true;
}

bool CombatBattle::State::step() {
    if (done) return false;
    if (team_wiped() && wipe_tick < 0) wipe_tick = tick;
    if (tick >= limit || (wipe_tick >= 0 && tick - wipe_tick >= options.training_tail_ticks)) {
        finish();
        return false;
    }
    ++tick;
    if (tick > normal_ticks) {
        advance_sudden_death();
    } else {
        for (auto& unit : units) {
            if (!unit.alive) continue;
            if (options.record_research) ++unit.telemetry.idle_ticks;
            unit.telemetry.freeze_ticks += unit.freeze_ticks > 0;
            unit.telemetry.stun_ticks += unit.stun_ticks > 0;
            unit.telemetry.taunt_ticks += unit.taunt_ticks > 0;
            unit.telemetry.stealth_ticks += invisible(unit);
            if (unit.taunt_ticks > 0 && unit.taunter != no_combatant) {
                ++units[unit.taunter].telemetry.taunt_ticks_inflicted;
            }
            const auto source = unit.freeze_ticks > 0 ? unit.freeze_source :
                unit.stun_ticks > 0 ? unit.stun_source : no_combatant;
            if (source != no_combatant) ++units[source].telemetry.cc_ticks_inflicted;
            else if (unit.taunt_ticks > 0 && unit.taunter != no_combatant) {
                ++units[unit.taunter].telemetry.cc_ticks_inflicted;
            }
        }
        advance_retaliation();
        advance_chains();
        if (options.overclock && tick % (2 * ticks_per_second) == 0) {
            for (auto& unit : units) gain(unit, 1);
            emit(CombatEventKind::overclock);
        }
        for (Combatant id = 0; id < units.size(); ++id) update_timers(id);
        for (auto& field : frost) {
            --field.ticks;
            for (auto& unit : units) {
                if (!unit.alive || unit.side == field.side || unit.freeze_ticks > 0 ||
                    hex_distance(unit.position, field.center) > 1) continue;
                const auto previous = move_interval(unit);
                unit.attack_slow_ticks = std::max(2, unit.attack_slow_ticks);
                unit.move_slow_ticks = std::max(2, unit.move_slow_ticks);
                rescale(unit, previous);
            }
        }
        std::erase_if(frost, [](const FrostField& field) { return field.ticks <= 0; });
        order.clear();
        for (Combatant id = 0; id < units.size(); ++id) {
            if (units[id].alive) order.push_back(id);
        }
        for (auto size = order.size(); size > 1; --size) {
            const auto other = static_cast<std::size_t>(rng.integer(0, static_cast<int>(size)));
            std::swap(order[size - 1], order[other]);
        }
        for (const auto id : order) action(id);
    }
    if (team_wiped() && wipe_tick < 0) wipe_tick = tick;
    cancel_chains(wipe_tick >= 0);
    if (tick >= limit || (wipe_tick >= 0 && tick - wipe_tick >= options.training_tail_ticks)) finish();
    return true;
}

CombatBattle::CombatBattle(std::span<const Deployment> deployments, CombatOptions options)
    : state_{std::make_unique<State>(deployments, std::move(options))} {}
CombatBattle::~CombatBattle() = default;
CombatBattle::CombatBattle(CombatBattle&&) noexcept = default;
CombatBattle& CombatBattle::operator=(CombatBattle&&) noexcept = default;
bool CombatBattle::step() { return state_->step(); }
bool CombatBattle::finished() const noexcept { return state_->done; }
int CombatBattle::tick() const noexcept { return state_->tick; }
std::span<const CombatUnit> CombatBattle::units() const noexcept { return state_->units; }
std::span<const CombatEvent> CombatBattle::events() const noexcept { return state_->events; }
std::span<const CombatProjectile> CombatBattle::projectiles() const noexcept { return state_->retaliation; }
std::span<const CombatDecision> CombatBattle::decisions() const noexcept { return state_->decisions; }

Combatant CombatBattle::opening_target(Combatant actor) {
    const auto& unit = state_->units.at(actor);
    const auto mode = state_->options.controllers[index(unit.side)];
    const auto ordinary = state_->select(actor, mode);
    if (mode == CombatController::advanced || (mode == CombatController::legacy && is_class(unit, UnitClass::knight))) {
        if (const auto response = state_->intervene(actor, ordinary, mode, true, true, true)) return response->target;
    }
    return ordinary;
}

std::optional<BarragePreview> CombatBattle::preview_barrage(Combatant actor) {
    const auto& unit = state_->units.at(actor);
    if (!unit.alive || !is_class(unit, UnitClass::archer)) return std::nullopt;
    const auto mode = state_->options.controllers[index(unit.side)];
    auto target = state_->select(actor, mode);
    if (mode == CombatController::advanced && state_->active_taunter(unit) == no_combatant) {
        if (const auto intervention = state_->intervene(actor, target, mode, false, true)) target = intervention->target;
    }
    auto plan = state_->barrage_plan(actor, target, mode);
    if (!plan) return std::nullopt;
    return BarragePreview{unit.position, plan->aim, std::move(plan->rays)};
}

void CombatBattle::load_preview_units(std::span<const CombatUnit> units) {
    if (state_->tick != 0 || units.size() != state_->units.size()) throw std::invalid_argument("invalid preview roster");
    for (std::size_t i = 0; i < units.size(); ++i) {
        if (units[i].id != state_->units[i].id || units[i].unit_class != state_->units[i].unit_class ||
            units[i].side != state_->units[i].side || !state_->board.cell_at(units[i].position)) {
            throw std::invalid_argument("invalid preview unit");
        }
        state_->units[i] = units[i];
    }
}

CombatResult CombatBattle::run() {
    while (step()) {}
    return result();
}

CombatResult CombatBattle::result() const {
    const auto fitness = state_->fitness();
    CombatResult result{};
    result.ticks = tick();
    result.fitness = fitness;
    result.telemetry = state_->team_telemetry;
    for (std::size_t side = 0; side < fitness.size(); ++side) {
        result.survivors[side] = static_cast<int>(fitness[side].alive_count);
        result.remaining_hp_fraction[side] = domain::round_hp_fraction(fitness[side].remaining_hp /
            std::max(1.0, fitness[side].initial_hp));
    }
    for (const auto& unit : units()) result.damage_dealt[index(unit.side)] += unit.damage_dealt;
    if (result.survivors[0] && !result.survivors[1]) result.winner = Side::player;
    else if (result.survivors[1] && !result.survivors[0]) result.winner = Side::opponent;
    else if (std::abs(result.remaining_hp_fraction[0] - result.remaining_hp_fraction[1]) > 1e-6) {
        result.winner = result.remaining_hp_fraction[0] > result.remaining_hp_fraction[1] ? Side::player : Side::opponent;
    } else {
        result.winner = result.survivors[0] >= result.survivors[1] ? Side::player : Side::opponent;
    }
    return result;
}

} // namespace mnm::magic_machines
