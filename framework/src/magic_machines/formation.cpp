#include "mnm/magic_machines/formation.hpp"

#include <algorithm>
#include <cstdlib>
#include <stdexcept>
#include <tuple>
#include <utility>

namespace mnm::magic_machines {
namespace {

using domain::Hex;
using domain::hex_distance;

constexpr std::array classes{UnitClass::knight, UnitClass::barbarian, UnitClass::assassin,
                             UnitClass::archer, UnitClass::mage};
constexpr std::size_t tag_count = 5;

std::size_t pick_index(std::size_t size, SeededRng& rng) {
    return static_cast<std::size_t>(rng.integer(0, static_cast<int>(size)));
}

template<class Value>
bool contains(std::span<const Value> values, Value value) {
    return std::ranges::find(values, value) != values.end();
}

std::tuple<int, int> row_column(Hex position) {
    return {position.r, position.q};
}

} // namespace

FormationOperators::FormationOperators(const domain::Battlefield& board, FormationRules rules) : rules_{rules} {
    for (domain::Battlefield::Cell index = 0; index < board.size(); ++index) {
        const auto position = board.coordinate(index);
        if (const auto column = position.q + position.r / 2;
            column >= rules_.first_column && column <= rules_.last_column) cells_.push_back(position);
    }
    const Hex center{rules_.first_column + 1 - rules_.center_row / 2, rules_.center_row};
    if (!in_zone(center) || rules_.tier_costs[0] != 0 ||
        rules_.tier_costs[1] <= 0 || rules_.tier_costs[2] <= rules_.tier_costs[1]) {
        throw std::invalid_argument{"invalid formation rules"};
    }
}

int FormationOperators::cap(int space) const {
    return std::clamp(space, 0, static_cast<int>(cells_.size()));
}

int FormationOperators::cost(int tier) const {
    return rules_.tier_costs.at(static_cast<std::size_t>(tier - 1));
}

int FormationOperators::upgrade_cost(int tier) const {
    return cost(tier + 1) - cost(tier);
}

int FormationOperators::investment(std::span<const Gene> genes) const {
    int total = 0;
    for (const auto& gene : genes) total += cost(gene.tier);
    return total;
}

std::uint32_t FormationOperators::tags(UnitClass unit_class) const {
    return rules_.class_tags.at(static_cast<std::size_t>(unit_class));
}

bool FormationOperators::in_zone(Hex position) const {
    return contains<Hex>(cells_, position);
}

int FormationOperators::depth(Hex position) const {
    const auto column = position.q + position.r / 2;
    return rules_.front_at_last_column ? rules_.last_column - column : column - rules_.first_column;
}

std::optional<Hex> FormationOperators::nearest_free(Hex origin, std::span<const Hex> occupied) const {
    std::optional<Hex> result;
    const auto ranking = [&](Hex cell) {
        return std::tuple_cat(std::tuple{hex_distance(cell, origin), std::abs(cell.r - origin.r)}, row_column(cell));
    };
    for (const auto cell : cells_) {
        if (contains(occupied, cell)) continue;
        if (!result || ranking(cell) < ranking(*result)) result = cell;
    }
    return result;
}

bool FormationOperators::legal(std::span<const Gene> genes, int space, int valor) const {
    if (genes.empty() || genes.size() > static_cast<std::size_t>(cap(space))) return false;
    std::vector<Hex> occupied;
    for (const auto& gene : genes) {
        if (gene.tier < 1 || gene.tier > 3 || static_cast<std::size_t>(gene.unit_class) >= classes.size() ||
            !in_zone(gene.position) || contains<Hex>(occupied, gene.position)) return false;
        occupied.push_back(gene.position);
    }
    return investment(genes) <= valor;
}

Formation FormationOperators::repair(std::span<const Gene> raw, int space, int valor, SeededRng& rng) const {
    const auto capacity = static_cast<std::size_t>(cap(space));
    const auto kept = raw.first(std::min(raw.size(), capacity));
    Formation genes(kept.begin(), kept.end());
    std::vector<Hex> occupied;
    std::vector<std::size_t> relocate;
    for (std::size_t index = 0; index < genes.size(); ++index) {
        const auto& gene = genes[index];
        if (in_zone(gene.position) && !contains<Hex>(occupied, gene.position)) occupied.push_back(gene.position);
        else relocate.push_back(index);
    }
    for (const auto index : relocate) {
        auto& gene = genes[index];
        gene.position = nearest_free(gene.position, occupied).value();
        occupied.push_back(gene.position);
    }
    const Hex center{rules_.first_column + 1 - rules_.center_row / 2, rules_.center_row};
    while (genes.size() < capacity) {
        const auto position = nearest_free(center, occupied).value();
        occupied.push_back(position);
        const auto affinity = !genes.empty() && rng.next() < 0.45 ? tags(genes.back().unit_class) : 0;
        std::vector<UnitClass> matching;
        for (const auto unit_class : classes) {
            if ((tags(unit_class) & affinity) != 0) matching.push_back(unit_class);
        }
        const auto available = matching.empty() ? std::span<const UnitClass>{classes} : std::span<const UnitClass>{matching};
        genes.push_back({available[pick_index(available.size(), rng)], 1, position});
    }
    while (investment(genes) > valor) {
        Gene* downgrade = nullptr;
        for (auto& gene : genes) {
            const auto ranking = [](const Gene& candidate) {
                return std::tuple_cat(std::tuple{candidate.tier}, row_column(candidate.position));
            };
            if (gene.tier > 1 && (!downgrade || ranking(gene) < ranking(*downgrade))) downgrade = &gene;
        }
        if (downgrade == nullptr) break;
        --downgrade->tier;
    }
    std::ranges::sort(genes, {}, [](const Gene& gene) { return std::pair{gene.position.q, gene.position.r}; });
    return genes;
}

Formation FormationOperators::place_classes(std::span<const UnitClass> choices, int space, int valor,
                                             SeededRng& rng, int variant) const {
    return repair(place_template(choices, space, valor, rng, variant), space, valor, rng);
}

Formation FormationOperators::place_template(std::span<const UnitClass> choices, int space, int valor,
                                              SeededRng& rng, int variant) const {
    Formation genes;
    std::vector<Hex> occupied;
    const auto count = std::min(static_cast<std::size_t>(cap(space)), choices.size());
    const auto lane_order = variant % 2 == 0 ? 1 : -1;
    const auto center = rules_.center_row;
    const auto lane_anchor = variant % 3 == 0 ? center : variant % 3 == 1 ? center - 2 : center + 2;
    for (std::size_t index = 0; index < count; ++index) {
        const auto unit_class = choices[index];
        const auto desired_depth = unit_class == UnitClass::knight || unit_class == UnitClass::barbarian ? 0
            : unit_class == UnitClass::assassin || unit_class == UnitClass::mage ? 1 : 2;
        const auto lane = variant % 4 == 3 ? (static_cast<int>(index) * 3) % (center * 2 + 1) : lane_anchor;
        const auto ranking = [&](Hex cell) {
            return std::tuple{std::abs(depth(cell) - desired_depth), std::abs(cell.r - lane), lane_order * cell.r, cell.q};
        };
        std::optional<Hex> best;
        for (const auto cell : cells_) {
            if (!contains<Hex>(occupied, cell) && (!best || ranking(cell) < ranking(*best))) best = cell;
        }
        genes.push_back({unit_class, 1, best.value()});
        occupied.push_back(best.value());
    }
    auto remaining = valor;
    while (remaining >= upgrade_cost(1)) {
        std::vector<Gene*> upgrades;
        for (auto& gene : genes) {
            if (gene.tier < 3 && remaining >= upgrade_cost(gene.tier)) upgrades.push_back(&gene);
        }
        if (upgrades.empty()) break;
        auto& chosen = *upgrades[pick_index(upgrades.size(), rng)];
        remaining -= upgrade_cost(chosen.tier);
        ++chosen.tier;
    }
    return genes;
}

Formation FormationOperators::random(int space, int valor, SeededRng& rng) const {
    std::vector<UnitClass> choices;
    for (int index = 0; index < space; ++index) choices.push_back(classes[pick_index(classes.size(), rng)]);
    const auto variant = rng.integer(0, 12);
    return place_classes(choices, space, valor, rng, variant);
}

Formation FormationOperators::crossover(std::span<const Gene> left, std::span<const Gene> right,
                                        int space, int valor, SeededRng& rng) const {
    Formation genes;
    const auto append = [&](const Gene& gene) {
        const auto duplicate = std::ranges::any_of(genes, [&](const auto& other) {
            return gene.position == other.position && gene.unit_class == other.unit_class;
        });
        if (!duplicate) genes.push_back(gene);
    };
    const auto append_partition = [&](const auto& predicate) {
        for (const auto& gene : left) if (predicate(gene)) append(gene);
        for (const auto& gene : right) if (!predicate(gene)) append(gene);
    };
    const auto mode = rng.next();
    if (mode < 0.4) {
        const auto split = rng.integer(0, 2);
        append_partition([&](const Gene& gene) { return depth(gene.position) <= split; });
    } else if (mode < 0.65) {
        append_partition([&](const Gene& gene) { return gene.position.r <= rules_.center_row; });
    } else if (mode < 0.9) {
        const auto tag = std::uint32_t{1} << pick_index(tag_count, rng);
        append_partition([&](const Gene& gene) { return (tags(gene.unit_class) & tag) != 0; });
    } else {
        const auto max_cut = std::max(2, static_cast<int>(std::min(left.size(), right.size())));
        const auto cut = static_cast<std::size_t>(rng.integer(1, max_cut));
        for (const auto& gene : left.first(std::min(cut, left.size()))) append(gene);
        for (const auto& gene : right.subspan(std::min(cut, right.size()))) append(gene);
    }
    return repair(genes, space, valor, rng);
}

Formation FormationOperators::mutate(std::span<const Gene> input, int space, int valor, SeededRng& rng) const {
    if (input.empty()) return random(space, valor, rng);
    Formation genes(input.begin(), input.end());
    const auto roll = rng.next();
    const auto index = pick_index(genes.size(), rng);
    auto& target = genes[index];
    if (roll < 0.20) {
        std::vector<Hex> occupied;
        for (const auto& gene : genes) occupied.push_back(gene.position);
        if (const auto next = nearest_free(target.position, occupied)) target.position = *next;
    } else if (roll < 0.35) {
        if (genes.size() > 1) {
            const auto other = pick_index(genes.size() - 1, rng);
            std::swap(target.position, genes[other < index ? other : other + 1].position);
        }
    } else if (roll < 0.50) {
        std::vector<UnitClass> alternatives;
        for (const auto unit_class : classes) if (unit_class != target.unit_class) alternatives.push_back(unit_class);
        target.unit_class = alternatives[pick_index(alternatives.size(), rng)];
    } else if (roll < 0.65) {
        std::vector<std::pair<Gene*, Gene*>> transfers;
        for (auto& donor : genes) {
            if (donor.tier <= 1) continue;
            for (auto& recipient : genes) {
                if (&donor != &recipient && recipient.tier < 3 &&
                    upgrade_cost(donor.tier - 1) == upgrade_cost(recipient.tier)) {
                    transfers.emplace_back(&donor, &recipient);
                }
            }
        }
        if (!transfers.empty()) {
            const auto [donor, recipient] = transfers[pick_index(transfers.size(), rng)];
            --donor->tier;
            ++recipient->tier;
        }
    } else if (roll < 0.80) {
        for (std::size_t index_tag = 0; index_tag < tag_count; ++index_tag) {
            const auto tag = std::uint32_t{1} << index_tag;
            std::vector<Gene*> recipients;
            for (auto& gene : genes) if ((tags(gene.unit_class) & tag) == 0) recipients.push_back(&gene);
            if (genes.size() - recipients.size() >= 2) continue;
            if (!recipients.empty()) {
                std::vector<UnitClass> pool;
                for (const auto unit_class : classes) if ((tags(unit_class) & tag) != 0) pool.push_back(unit_class);
                auto& recipient = *recipients[pick_index(recipients.size(), rng)];
                recipient.unit_class = pool.at(pick_index(pool.size(), rng));
            }
            break;
        }
    } else if (roll < 0.90) {
        std::vector<Gene*> group;
        std::vector<Hex> occupied;
        for (auto& gene : genes) {
            if (hex_distance(gene.position, target.position) <= 1) group.push_back(&gene);
            else occupied.push_back(gene.position);
        }
        const auto dq = rng.integer(-1, 2);
        const auto dr = rng.integer(-1, 2);
        const auto moved = [&](const Gene& gene) { return Hex{gene.position.q + dq, gene.position.r + dr}; };
        const auto can_move = std::ranges::all_of(group, [&](const Gene* gene) {
            auto position = moved(*gene);
            return in_zone(position) && !contains<Hex>(occupied, position);
        });
        if (can_move) for (auto* gene : group) gene->position = moved(*gene);
    } else {
        target.tier = target.tier == 3 ? 1 : target.tier + 1;
    }
    return repair(genes, space, valor, rng);
}

} // namespace mnm::magic_machines
