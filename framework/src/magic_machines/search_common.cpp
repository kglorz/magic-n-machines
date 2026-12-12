#include "search_internal.hpp"

#include <set>
#include <tuple>

namespace mnm::magic_machines {
namespace search {
namespace {

auto gene_order(const Gene& gene) {
    return std::tuple{gene.position.q, gene.position.r, names[index(gene.unit_class)], gene.tier};
}

std::array<double, 4> class_vector(const TacticalProfile& profile, UnitClass unit_class) {
    const auto& weights = profile.classes[index(unit_class)];
    return {weights.targeting.primary, ranges[index(unit_class)] > 1 ? weights.kite : weights.targeting.secondary,
        weights.super_patience, weights.assistance};
}

} // namespace

const FormationOperators& operators(Side side) {
    static const domain::Battlefield board(7, 10);
    static const FormationOperators player(board, {0, 2, 3, tier_costs, tags, true});
    static const FormationOperators machines(board, {7, 9, 3, tier_costs, tags});
    return side == Side::player ? player : machines;
}

Formation genes(const Army& formation) {
    Formation result;
    for (const auto& unit : formation) result.push_back({unit.unit_class, unit.tier, unit.position});
    return result;
}

Army deploy(Formation formation, Side side, std::string_view prefix) {
    std::ranges::sort(formation, {}, gene_order);
    Army result;
    for (const auto& gene : formation) {
        result.push_back({std::string(prefix) + std::to_string(result.size() + 1), side,
            gene.unit_class, gene.tier, gene.position, {}, std::nullopt});
    }
    return result;
}

Army canonical_player(const Army& army) { return deploy(genes(army), Side::player, "p_archive_"); }

Army synthetic_player(std::vector<UnitClass> roster, int space, int valor, SeededRng& rng, int variant) {
    while (count_of(roster) < std::min(space, 21)) roster.push_back(classes[static_cast<std::size_t>(rng.integer(0, 5))]);
    return deploy(operators(Side::player).place_template(roster, space, valor, rng, variant), Side::player, "p_archive_");
}

bool legal(const Army& army, Side side, int space, int valor, bool check_ids) {
    if (!operators(side).legal(genes(army), space, valor)) return false;
    if (!check_ids) return true;
    std::set<std::string_view> ids;
    return std::ranges::all_of(army, [&](const Deployment& unit) {
        return unit.id.find_first_not_of(" \r\n\t") != std::string::npos && ids.insert(unit.id).second;
    });
}

int investment(const Army& army) {
    return std::accumulate(army.begin(), army.end(), 0, [](int sum, const Deployment& unit) {
        return sum + tier_costs.at(static_cast<std::size_t>(unit.tier - 1));
    });
}

int depth(domain::Hex cell, Side side) {
    int column = cell.q + cell.r / 2;
    return side == Side::player ? 2 - column : column - 7;
}

std::string hash_formation(const Army& army) {
    auto formation = genes(army);
    std::ranges::sort(formation, {}, gene_order);
    std::string key;
    for (const auto& gene : formation) {
        key += static_cast<char>('a' + index(gene.unit_class));
        key += ':' + std::to_string(gene.tier) + ':' + std::to_string(gene.position.q) + ',' + std::to_string(gene.position.r) + '|';
    }
    return key;
}

std::string ordered_formation(const Army& army) {
    std::string key;
    for (const auto& unit : army) {
        key += std::to_string(unit.id.size()) + ':' + unit.id + ':' + std::to_string(index(unit.unit_class)) + ':' +
            std::to_string(unit.tier) + ':' + std::to_string(unit.position.q) + ',' + std::to_string(unit.position.r) + '|';
    }
    return key;
}

bool current_outcome(const BattleRecord& record, Controllers controllers) {
    return record.geometry == battlefield_version && record.rules == combat_rules_version &&
        (record.tactical_policy == 0 || record.tactical_policy == tactical_policy_version) &&
        (record.tactical_policy == 0 ? legacy_controllers : record.controllers) == controllers;
}

std::string battle_identity(const BattleRecord& record) {
    return record.battlefield.id.empty() ? "epoch-" + std::to_string(record.epoch) + "-year-" + std::to_string(record.year) :
        record.battlefield.id;
}

std::vector<const BattleRecord*> unique_history(std::span<const BattleRecord> records) {
    std::set<std::pair<int, int>> seen;
    std::vector<const BattleRecord*> result;
    for (const auto& row : records) {
        if (seen.emplace(row.epoch, row.year).second) result.push_back(&row);
    }
    return result;
}

std::vector<double> profile_vector(const TacticalProfile& profile, std::span<const UnitClass> active) {
    std::vector<double> result;
    for (const auto unit_class : active) {
        const auto values = class_vector(profile, unit_class);
        const int count = unit_class == knight || profile.schema == 2 ? 3 : 4;
        for (const auto value : std::span(values).first(static_cast<std::size_t>(count))) result.push_back(fraction(value));
    }
    return result;
}

std::vector<double> profile_key(const TacticalProfile& profile) { return profile_vector(profile, classes); }

TacticalProfile with_vector(TacticalProfile base, std::span<const UnitClass> active, std::span<const double> vec) {
    std::size_t d = 0;
    for (const auto unit_class : active) {
        TacticalWeights weights;
        weights.targeting.primary = fraction(vec[d++]);
        auto& movement = ranges[index(unit_class)] > 1 ? weights.kite : weights.targeting.secondary;
        movement = fraction(vec[d++]);
        weights.super_patience = fraction(vec[d++]);
        if (unit_class != knight && base.schema != 2) weights.assistance = fraction(vec[d++]);
        base.classes[index(unit_class)] = weights;
    }
    return base;
}

TacticalProfile normalized(TacticalProfile profile) {
    if (profile.schema == 2) {
        for (auto& weights : profile.classes) weights.assistance = 0.5;
    }
    profile.schema = 3;
    return with_vector(TacticalProfile{}, classes, profile_vector(profile, classes));
}

CombatResult simulate(const SearchBattle& battle, std::uint32_t seed, const TacticalProfile& player,
    const TacticalProfile& opponent, Controllers controllers) {
    Army army = battle.player;
    for (auto& unit : army) unit.side = Side::player;
    const auto middle = army.size();
    army.insert(army.end(), battle.opponent.begin(), battle.opponent.end());
    for (auto& unit : std::span(army).subspan(middle)) unit.side = Side::opponent;
    CombatOptions options{};
    options.seed = seed;
    options.overclock = battle.overclock;
    options.controllers = controllers;
    options.weights = {player.classes, opponent.classes};
    return CombatBattle(army, options).run();
}

domain::BattleScore score(const CombatResult& result, Side side) {
    const auto own = index(side);
    return domain::score_battle(result.fitness[own], result.fitness[1 - own], side == result.winner);
}

} // namespace search

BenchmarkBattle benchmark_battle(Partition partition, int year, Archetype archetype, int variant) {
    using namespace search;
    constexpr std::array roots{307003, 611953, 1031213, 1517173, 2369881};
    constexpr std::array<std::array<UnitClass, 7>, 10> rosters{{
        {knight, knight, mage, knight, archer, knight, barbarian},
        {barbarian, barbarian, knight, barbarian, assassin, barbarian, mage},
        {assassin, assassin, knight, assassin, archer, assassin, mage},
        {archer, archer, knight, archer, mage, archer, barbarian},
        {mage, mage, knight, mage, archer, mage, assassin},
        {knight, archer, barbarian, mage, assassin, knight, archer},
        {knight, barbarian, knight, assassin, barbarian, knight, archer},
        {barbarian, archer, mage, assassin, archer, knight, mage},
        {knight, mage, archer, knight, mage, archer, barbarian},
        {mage, assassin, mage, assassin, mage, assassin, barbarian},
    }};
    const auto slot = index(archetype);
    const int root = roots.at(index(partition));
    const auto year_index = static_cast<std::size_t>(year - 1);
    const int space = capacity.at(year_index);
    const bool high = variant % 2 == 1;
    const int ai_valor = high ? high_valor[year_index] : low_valor[year_index];
    const int player_valor = high ? low_valor[year_index] : high_valor[year_index];
    const auto seed = static_cast<std::uint32_t>(root + year * 613 + static_cast<int>(slot) * 3719 + variant * 12503);
    SeededRng rng(seed + 11);
    const int placement = archetype == Archetype::spread ? 3 + 4 * (variant % 3) :
        archetype == Archetype::compact ? (root + variant) % 3 : (root + variant + static_cast<int>(slot)) % 8;
    const auto& roster = rosters[slot];
    const auto machine_slot = (slot + static_cast<std::size_t>(variant + year + 3)) % rosters.size();
    SearchBattle battle;
    battle.id = std::string(partitions[index(partition)]) + '-' + std::to_string(year) + '-' +
        archetype_names[slot] + '-' + std::to_string(variant);
    battle.player = synthetic_player({roster.begin(), roster.end()}, space, player_valor, rng, placement);
    battle.opponent = deploy(operators(Side::opponent).place_classes(rosters[machine_slot], space, ai_valor, rng, placement + 2),
        Side::opponent, "ai_u_");
    battle.overclock = year == 5;
    return {std::move(battle), archetype, year, space, ai_valor, player_valor, seed + 40009};
}

} // namespace mnm::magic_machines
