#pragma once

#include <array>
#include <cstddef>
#include <optional>
#include <span>
#include <vector>

namespace mnm::domain {

struct Hex {
    int q{};
    int r{};
    bool operator==(const Hex&) const = default;
};

struct HexPoint {
    double x;
    double y;
};

inline constexpr std::array<Hex, 6> hex_directions{{
    {1, 0}, {0, 1}, {-1, 1}, {-1, 0}, {0, -1}, {1, -1},
}};

[[nodiscard]] int hex_distance(Hex first, Hex second) noexcept;
[[nodiscard]] HexPoint project_hex(Hex position) noexcept;

class Battlefield {
public:
    using Cell = std::size_t;

    Battlefield(int rows, int columns);

    [[nodiscard]] int center_distance(Hex hex) const noexcept {
        const auto difference = 2 * hex.r - (rows_ - 1);
        return difference < 0 ? -difference : difference;
    }
    [[nodiscard]] std::size_t size() const noexcept { return coordinates_.size(); }
    [[nodiscard]] std::optional<Cell> cell_at(Hex position) const noexcept;
    [[nodiscard]] Hex coordinate(Cell cell) const { return coordinates_.at(cell); }
    [[nodiscard]] std::span<const Cell> neighbors(Cell cell) const;

private:
    struct NeighborList {
        std::array<Cell, hex_directions.size()> cells{};
        std::size_t size{};
    };

    int rows_;
    int columns_;
    std::vector<Hex> coordinates_;
    std::vector<NeighborList> adjacency_;
};

// Each battle owns its navigation workspace. A const battlefield can be shared
// across battles and threads. Occupied positions include any living combatant.
class Navigation {
public:
    explicit Navigation(const Battlefield& board);

    [[nodiscard]] std::optional<std::vector<std::size_t>> reachable_alternatives(
        Hex preferred, std::span<const Hex> candidates, int range, Hex start,
        std::span<const Hex> occupied);
    [[nodiscard]] std::optional<Hex> advance(Hex target, int range, Hex start,
                                             std::span<const Hex> occupied);

private:
    using Cell = Battlefield::Cell;

    void set_occupancy(std::span<const Hex> occupied);
    void flood(Cell start, std::optional<Hex> preferred_target);
    [[nodiscard]] bool reached(Hex target, int range, Hex start) const;
    Cell require_cell(Hex position) const;

    const Battlefield& board_;
    std::vector<unsigned char> occupied_;
    std::vector<int> steps_;
    std::vector<Cell> first_step_;
    std::vector<Cell> queue_;
};

} // namespace mnm::domain
