#include "mnm/domain/battlefield.hpp"

#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <limits>
#include <stdexcept>
#include <tuple>

namespace mnm::domain {

int hex_distance(Hex first, Hex second) noexcept {
    const auto dq = first.q - second.q;
    const auto dr = first.r - second.r;
    return (std::abs(dq) + std::abs(dr) + std::abs(dq + dr)) / 2;
}

HexPoint project_hex(Hex position) noexcept {
    return {std::sqrt(3.0) * (position.q + position.r / 2.0), -1.5 * position.r};
}

Battlefield::Battlefield(int rows, int columns) : rows_{rows}, columns_{columns} {
    if (rows <= 0 || columns <= 0 ||
        static_cast<long long>(rows) * columns > std::numeric_limits<int>::max() / 4) {
        throw std::invalid_argument{"invalid battlefield dimensions"};
    }
    const auto size = static_cast<std::size_t>(rows) * static_cast<std::size_t>(columns);
    coordinates_.reserve(size);
    adjacency_.resize(size);
    for (int row = 0; row < rows; ++row) {
        for (int column = 0; column < columns; ++column) {
            const Hex position{column - row / 2, row};
            auto& adjacent = adjacency_[coordinates_.size()];
            coordinates_.push_back(position);
            for (const auto direction : hex_directions) {
                if (auto neighbor = cell_at({position.q + direction.q, position.r + direction.r})) {
                    adjacent.cells[adjacent.size++] = *neighbor;
                }
            }
        }
    }
}

std::optional<Battlefield::Cell> Battlefield::cell_at(Hex position) const noexcept {
    if (position.r < 0 || position.r >= rows_) return std::nullopt;
    const auto column = static_cast<long long>(position.q) + position.r / 2;
    if (column < 0 || column >= columns_) return std::nullopt;
    return static_cast<Cell>(position.r * columns_ + column);
}

std::span<const Battlefield::Cell> Battlefield::neighbors(Cell cell) const {
    const auto& list = adjacency_.at(cell);
    return {list.cells.data(), list.size};
}

Navigation::Navigation(const Battlefield& board)
    : board_{board}, occupied_(board.size()), steps_(board.size()), first_step_(board.size()) {
    queue_.reserve(board.size());
}

Navigation::Cell Navigation::require_cell(Hex position) const {
    if (auto cell = board_.cell_at(position)) return *cell;
    throw std::invalid_argument{"position outside battlefield"};
}

void Navigation::set_occupancy(std::span<const Hex> positions) {
    std::fill(occupied_.begin(), occupied_.end(), 0);
    for (const auto position : positions) occupied_[require_cell(position)] = 1;
}

void Navigation::flood(Cell start, std::optional<Hex> preferred_target) {
    std::fill(steps_.begin(), steps_.end(), -1);
    queue_.clear();
    steps_[start] = 0;
    for (const auto neighbor : board_.neighbors(start)) {
        if (occupied_[neighbor]) continue;
        steps_[neighbor] = 1;
        first_step_[neighbor] = neighbor;
        queue_.push_back(neighbor);
    }
    if (preferred_target) {
        const auto score = [&](Cell cell) {
            const auto hex = board_.coordinate(cell);
            return std::pair{hex_distance(hex, *preferred_target),
                             board_.center_distance(hex)};
        };
        // Direction order wins exact ties.
        for (auto iterator = queue_.begin(); iterator != queue_.end(); ++iterator) {
            const auto cell = *iterator;
            auto insertion = iterator;
            while (insertion != queue_.begin() && score(cell) < score(*(insertion - 1))) {
                *insertion = *(insertion - 1);
                --insertion;
            }
            *insertion = cell;
        }
    }
    for (std::size_t head = 0; head < queue_.size(); ++head) {
        const auto current = queue_[head];
        for (const auto neighbor : board_.neighbors(current)) {
            if (occupied_[neighbor] || steps_[neighbor] >= 0) continue;
            steps_[neighbor] = steps_[current] + 1;
            first_step_[neighbor] = first_step_[current];
            queue_.push_back(neighbor);
        }
    }
}

bool Navigation::reached(Hex target, int range, Hex start) const {
    if (hex_distance(start, target) <= range) return true;
    if (range == 1) {
        const auto adjacent = board_.neighbors(require_cell(target));
        return std::ranges::any_of(adjacent, [&](Cell cell) { return steps_[cell] >= 0; });
    }
    return std::ranges::any_of(queue_, [&](Cell cell) {
        return hex_distance(board_.coordinate(cell), target) <= range;
    });
}

std::optional<std::vector<std::size_t>> Navigation::reachable_alternatives(
    Hex preferred, std::span<const Hex> candidates, int range, Hex start,
    std::span<const Hex> occupied) {
    require_cell(preferred);
    set_occupancy(occupied);
    const auto start_cell = require_cell(start);
    auto cell = start_cell;
    auto distance = hex_distance(start, preferred);
    while (distance > range) {
        const auto adjacent = board_.neighbors(cell);
        const auto next = std::ranges::find_if(adjacent, [&](Cell neighbor) {
            return !occupied_[neighbor] && hex_distance(board_.coordinate(neighbor), preferred) < distance;
        });
        if (next == adjacent.end()) break;
        cell = *next;
        --distance;
    }
    if (distance <= range) return std::nullopt;

    flood(start_cell, std::nullopt);
    if (reached(preferred, range, start)) return std::nullopt;
    std::vector<std::size_t> result;
    for (std::size_t index = 0; index < candidates.size(); ++index) {
        require_cell(candidates[index]);
        if (reached(candidates[index], range, start)) result.push_back(index);
    }
    return result;
}

std::optional<Hex> Navigation::advance(Hex target, int range, Hex start,
                                       std::span<const Hex> occupied) {
    require_cell(target);
    set_occupancy(occupied);
    flood(require_cell(start), target);

    constexpr auto infinity = std::numeric_limits<int>::max();
    std::tuple best{infinity, infinity, infinity};
    std::optional<Hex> result;
    for (const auto cell : queue_) {
        if (steps_[cell] > std::get<0>(best)) break;
        if (hex_distance(board_.coordinate(cell), target) > range) continue;
        const auto first = board_.coordinate(first_step_[cell]);
        const std::tuple score{steps_[cell], hex_distance(first, target),
                               board_.center_distance(first)};
        if (score < best) {
            best = score;
            result = first;
        }
    }
    if (result) return result;

    const auto start_distance = hex_distance(start, target);
    best = {start_distance, infinity, infinity};
    for (const auto cell : queue_) {
        const auto distance = hex_distance(board_.coordinate(cell), target);
        if (distance >= start_distance) continue;
        const auto first = board_.coordinate(first_step_[cell]);
        const std::tuple score{distance, steps_[cell], board_.center_distance(first)};
        if (score < best) {
            best = score;
            result = first;
        }
    }
    return result;
}

} // namespace mnm::domain
