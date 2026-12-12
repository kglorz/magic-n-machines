#pragma once

#include "mnm/common/seeded_rng.hpp"
#include "mnm/domain/battlefield.hpp"
#include "mnm/magic_machines/unit_class.hpp"

#include <array>
#include <cstdint>
#include <optional>
#include <span>
#include <vector>

namespace mnm::magic_machines {

struct Gene {
    UnitClass unit_class;
    int tier;
    domain::Hex position;
};

struct FormationRules {
    int first_column;
    int last_column;
    int center_row;
    std::array<int, 3> tier_costs;
    std::array<std::uint32_t, 5> class_tags;
    bool front_at_last_column = false;
};

using Formation = std::vector<Gene>;

// Canonical genes are ordered by axial q then r. The application assigns
// ai_u_1, ai_u_2, etc. in that order when creating placed units.
class FormationOperators {
public:
    FormationOperators(const domain::Battlefield& board, FormationRules rules);

    [[nodiscard]] bool legal(std::span<const Gene> genes, int space, int valor) const;
    [[nodiscard]] Formation repair(std::span<const Gene> raw, int space, int valor, SeededRng& rng) const;
    [[nodiscard]] Formation place_classes(std::span<const UnitClass> classes,
        int space, int valor, SeededRng& rng, int variant) const;
    [[nodiscard]] Formation place_template(std::span<const UnitClass> classes,
        int space, int valor, SeededRng& rng, int variant) const;
    [[nodiscard]] Formation random(int space, int valor, SeededRng& rng) const;
    [[nodiscard]] Formation crossover(std::span<const Gene> left, std::span<const Gene> right,
        int space, int valor, SeededRng& rng) const;
    [[nodiscard]] Formation mutate(std::span<const Gene> genes, int space, int valor, SeededRng& rng) const;

private:
    [[nodiscard]] int cap(int space) const;
    [[nodiscard]] int cost(int tier) const;
    [[nodiscard]] int upgrade_cost(int tier) const;
    [[nodiscard]] int investment(std::span<const Gene> genes) const;
    [[nodiscard]] std::uint32_t tags(UnitClass unit_class) const;
    [[nodiscard]] bool in_zone(domain::Hex position) const;
    [[nodiscard]] int depth(domain::Hex position) const;
    [[nodiscard]] std::optional<domain::Hex> nearest_free(domain::Hex origin,
        std::span<const domain::Hex> occupied) const;

    FormationRules rules_;
    std::vector<domain::Hex> cells_;
};

} // namespace mnm::magic_machines
