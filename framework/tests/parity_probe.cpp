#include "mnm/common/seeded_rng.hpp"
#include "mnm/domain/battlefield.hpp"
#include "mnm/domain/combat_math.hpp"
#include "mnm/magic_machines/ability_geometry.hpp"
#include "mnm/magic_machines/formation.hpp"
#include "mnm/magic_machines/targeting.hpp"
#include "mnm/optimization/kernels.hpp"

#include <cstdint>
#include <iomanip>
#include <iostream>
#include <limits>
#include <stdexcept>
#include <string>
#include <vector>

namespace {

using namespace mnm::domain;
using namespace mnm::magic_machines;

template<class... Values>
void read(Values&... values) {
    if (!(std::cin >> ... >> values)) throw std::runtime_error{"invalid probe input"};
}

template<class First, class... Values>
void write(First first, Values... values) {
    std::cout << first;
    ((std::cout << ' ' << values), ...);
    std::cout << '\n';
}

Hex read_hex() {
    Hex position{};
    read(position.q, position.r);
    return position;
}

std::vector<Hex> read_hexes(std::size_t maximum) {
    std::size_t size{};
    read(size);
    if (size > maximum) throw std::runtime_error{"too many cells"};
    std::vector<Hex> positions(size);
    for (auto& position : positions) position = read_hex();
    return positions;
}

FitnessSide read_fitness_side() {
    FitnessSide side{};
    read(side.remaining_hp, side.initial_hp, side.max_remaining_unit_hp,
         side.max_initial_unit_hp, side.alive_count, side.initial_count);
    return side;
}

TargetingUnit read_targeting_unit(std::size_t unit_count) {
    TargetingUnit unit{};
    int side{}, unit_class{}, target{}, taunter{};
    unit.position = read_hex();
    read(unit.defense.hp, unit.defense.defense, unit.defense.shield, side, unit_class, unit.tier,
         unit.range, unit.max_hp, unit.attack, unit.attack_speed, unit.effective_attack,
         unit.critical_rate, unit.precision_bonus, unit.reflective_shield, unit.reflection_pct,
         unit.energy, unit.max_energy, unit.attack_count, unit.facing, unit.vanish_ticks,
         unit.movement_ticks, unit.alive, unit.ambush, unit.id_order, target, taunter);
    if (side < 0 || side > 1 || unit_class < 0 || unit_class > 4 ||
        target < -1 || target >= static_cast<int>(unit_count) ||
        taunter < -1 || taunter >= static_cast<int>(unit_count)) {
        throw std::runtime_error{"invalid targeting state"};
    }
    unit.side = static_cast<Side>(side);
    unit.unit_class = static_cast<UnitClass>(unit_class);
    if (target >= 0) unit.target = static_cast<std::size_t>(target);
    if (taunter >= 0) unit.active_taunter = static_cast<std::size_t>(taunter);
    return unit;
}

UnitClass read_class() {
    int unit_class{};
    read(unit_class);
    if (unit_class < 0 || unit_class > 4) throw std::runtime_error{"invalid unit class"};
    return static_cast<UnitClass>(unit_class);
}

Formation read_formation(std::size_t maximum) {
    std::size_t size{};
    read(size);
    if (size > maximum) throw std::runtime_error{"formation exceeds probe capacity"};
    Formation genes(size);
    for (auto& gene : genes) {
        gene.unit_class = read_class();
        read(gene.tier);
        gene.position = read_hex();
    }
    return genes;
}

void probe_formation(const FormationOperators& operators, std::string operation, std::size_t limit) {
    int space{}, valor{};
    std::uint32_t seed{};
    read(space, valor, seed);
    mnm::SeededRng rng{seed};
    Formation formation;
    if (operation == "random-formation") {
        formation = operators.random(space, valor, rng);
    } else if (operation == "place-classes") {
        int variant{};
        std::size_t size{};
        read(variant, size);
        if (size > limit) throw std::runtime_error{"too many classes"};
        std::vector<UnitClass> choices(size);
        for (auto& unit_class : choices) unit_class = read_class();
        formation = operators.place_classes(choices, space, valor, rng, variant);
    } else {
        const auto left = read_formation(limit);
        if (operation == "crossover") {
            const auto right = read_formation(limit);
            formation = operators.crossover(left, right, space, valor, rng);
        } else if (operation == "mutate") {
            formation = operators.mutate(left, space, valor, rng);
        } else {
            formation = operators.repair(left, space, valor, rng);
        }
    }
    write(formation.size(), operators.legal(formation, space, valor), rng.next_word());
    for (const auto& gene : formation) {
        write(static_cast<int>(gene.unit_class), gene.tier, gene.position.q, gene.position.r);
    }
}

} // namespace

int main() {
    std::cout << std::setprecision(std::numeric_limits<double>::max_digits10);
    try {
        int rows{}, columns{};
        read(rows, columns);
        const Battlefield board{rows, columns};
        Navigation navigation{board};
        FormationRules formation_rules{};
        read(formation_rules.first_column, formation_rules.last_column, formation_rules.center_row);
        for (auto& price : formation_rules.tier_costs) read(price);
        for (auto& tags : formation_rules.class_tags) read(tags);
        const FormationOperators formation_operators{board, formation_rules};
        for (std::string operation; std::cin >> operation;) {
            if (operation == "rng") {
                std::uint32_t seed{};
                std::size_t count{};
                int minimum{}, maximum{};
                read(seed, count, minimum, maximum);
                mnm::SeededRng rng{seed};
                write(count);
                for (std::size_t i = 0; i < count; ++i) {
                    const auto word = rng.next_word();
                    write(word, rng.integer(minimum, maximum));
                }
            } else if (operation == "random-formation" || operation == "place-classes" ||
                       operation == "crossover" || operation == "mutate" || operation == "repair") {
                probe_formation(formation_operators, operation, board.size());
            } else if (operation == "tournament") {
                std::uint32_t seed{};
                std::size_t size{}, draws{}, rounds{};
                read(seed, size, draws, rounds);
                std::vector<mnm::optimization::Score> scores(size);
                for (auto& score : scores) read(score.priority, score.fitness);
                mnm::SeededRng rng{seed};
                for (std::size_t round = 0; round < rounds; ++round) {
                    write(mnm::optimization::select_tournament(scores, draws, rng));
                }
                write(rng.next_word());
            } else if (operation == "swarm") {
                std::uint32_t seed{};
                std::size_t size{}, dimensions{};
                mnm::optimization::SwarmStep config{0, 1.5, 1.5, 0.2, 0, 1};
                read(seed, size, dimensions, config.inertia);
                std::vector<mnm::optimization::Particle> particles(size);
                for (auto& particle : particles) {
                    read(particle.best_score.priority, particle.best_score.fitness);
                    particle.position.resize(dimensions);
                    particle.velocity.resize(dimensions);
                    particle.personal_best.resize(dimensions);
                    for (std::size_t i = 0; i < dimensions; ++i) {
                        read(particle.position[i], particle.velocity[i], particle.personal_best[i]);
                    }
                }
                mnm::SeededRng rng{seed};
                mnm::optimization::advance_ring_swarm(particles, config, rng);
                for (const auto& particle : particles) {
                    for (std::size_t i = 0; i < dimensions; ++i) write(particle.position[i], particle.velocity[i]);
                }
                write(rng.next_word());
            } else if (operation == "timing") {
                double tick_ms{}, duration{}, windup{}, release{}, elapsed{};
                read(tick_ms, duration, windup, release, elapsed);
                write(cast_ticks(duration, tick_ms), static_cast<int>(cast_phase(windup, release, elapsed)));
            } else if (operation == "movement") {
                double base_speed{}, tick_ms{};
                MovementModifiers modifiers{};
                read(base_speed, tick_ms, modifiers.frenzy, modifiers.skirmisher, modifiers.stealth,
                     modifiers.frost_penalty, modifiers.opening_multiplier);
                const auto speed = effective_movement_speed(base_speed, modifiers);
                write(speed, movement_interval_ticks(speed, tick_ms));
            } else if (operation == "reflection") {
                double absorbed{}, percent{};
                read(absorbed, percent);
                write(reflection_damage_budget(absorbed, percent));
            } else if (operation == "hit") {
                Defender defender{};
                double raw{}, pierce{};
                read(defender.hp, defender.defense, defender.shield, raw, pierce);
                const auto hit = predict_hit(defender, raw, pierce);
                write(hit.raw_damage, hit.total_hit_value, hit.shield_absorbed, hit.actual_hp_lost, hit.overkill);
            } else if (operation == "basic") {
                Defender defender{};
                double attack{}, critical{}, ambush{}, rate{}, precision{};
                read(defender.hp, defender.defense, defender.shield, attack, critical, ambush, rate, precision);
                const auto damage = predict_basic_damage(defender, attack, critical, ambush, rate, precision);
                write(damage.normal, damage.critical, damage.normal_hit, damage.critical_hit,
                      damage.expected_hp_damage, damage.crit_chance);
            } else if (operation == "fitness") {
                const auto allied = read_fitness_side();
                const auto enemy = read_fitness_side();
                bool won{};
                read(won);
                const auto score = score_battle(allied, enemy, won);
                write(score.fitness, score.hp_margin, score.survival_margin, score.unit_margin, score.won);
            } else if (operation == "barrage") {
                const auto origin = read_hex();
                int facing{}, count{}, range{};
                bool has_target{};
                read(facing, count, range, has_target);
                const auto target = has_target ? std::optional{read_hex()} : std::nullopt;
                const auto rays = archer_barrage_rays(board, origin, facing, target, count, range);
                write(rays.size());
                for (const auto& ray : rays) {
                    write(ray.angle, ray.length);
                    std::cout << ray.hexes.size();
                    for (const auto hex : ray.hexes) std::cout << ' ' << hex.q << ' ' << hex.r;
                    std::cout << '\n';
                }
            } else if (operation == "target") {
                TargetingRules rules{};
                TargetPreferences preferences{};
                std::size_t unit_count{}, actor{};
                read(unit_count, actor, rules.provocation_radius, rules.critical_multiplier,
                     rules.ambush_multiplier, rules.shadow_slash_damage, rules.shadow_slash_missing_hp_pct,
                     rules.shadow_slash_pierce, rules.mage_splash_fraction, rules.mage_splash_count,
                     rules.improved_tactics, preferences.primary, preferences.secondary);
                if (unit_count > board.size()) throw std::runtime_error{"too many units"};
                std::vector<TargetingUnit> units(unit_count);
                for (auto& unit : units) unit = read_targeting_unit(unit_count);
                const auto target = select_target(navigation, units, actor, rules, preferences);
                if (target) write(*target);
                else write(-1);
            } else if (operation == "path") {
                int range{};
                read(range);
                const auto start = read_hex();
                const auto target = read_hex();
                const auto occupied = read_hexes(board.size());
                const auto candidates = read_hexes(board.size());
                const auto next = navigation.advance(target, range, start, occupied);
                if (next) write(1, next->q, next->r);
                else write(0);
                const auto alternatives = navigation.reachable_alternatives(target, candidates, range, start, occupied);
                if (alternatives) {
                    std::cout << alternatives->size();
                    for (const auto index : *alternatives) std::cout << ' ' << index;
                    std::cout << '\n';
                } else {
                    write(-1);
                }
            } else {
                throw std::runtime_error{"unknown probe operation"};
            }
        }
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
