#include "mnm/magic_machines/ability_geometry.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <limits>
#include <numbers>
#include <utility>

namespace mnm::magic_machines {
namespace {

using domain::Hex;
using domain::HexPoint;
constexpr auto pi = std::numbers::pi_v<double>;
constexpr auto ray_spread = (14 * pi) / 180;
constexpr auto ray_epsilon = 1e-8;
constexpr auto hit_radius = 0.68;

struct CellCenter {
    Hex hex;
    HexPoint point;
};

double aim_angle(Hex origin, int facing, std::optional<Hex> target) {
    constexpr std::array angles{0.0, -pi / 3, (-2 * pi) / 3, pi, (2 * pi) / 3, pi / 3};
    const auto angle = facing >= 0 && facing < static_cast<int>(angles.size())
        ? angles[static_cast<std::size_t>(facing)] : 0;
    if (!target) return angle;
    const auto start = domain::project_hex(origin);
    const auto end = domain::project_hex(*target);
    const auto dx = end.x - start.x;
    const auto dy = end.y - start.y;
    return std::hypot(dx, dy) > 1e-6 ? std::atan2(dy, dx) : angle;
}

BarrageRay cast_ray(std::span<const CellCenter> cells, HexPoint origin, double angle) {
    const auto apothem = std::sqrt(3.0) / 2;
    const auto ux = std::cos(angle);
    const auto uy = std::sin(angle);
    const std::array axes{HexPoint{1, 0}, HexPoint{0.5, apothem}, HexPoint{-0.5, apothem}};
    struct Interval { double start; double end; };
    std::vector<Interval> intervals;
    std::vector<std::pair<Hex, double>> hits;
    intervals.reserve(cells.size());
    hits.reserve(cells.size());
    for (const auto& cell : cells) {
        const auto dx = cell.point.x - origin.x;
        const auto dy = cell.point.y - origin.y;
        auto start = 0.0;
        auto end = std::numeric_limits<double>::infinity();
        for (const auto axis : axes) {
            const auto center = dx * axis.x + dy * axis.y;
            const auto rate = axis.x * ux + axis.y * uy;
            if (std::abs(rate) < ray_epsilon) {
                if (std::abs(center) > apothem + ray_epsilon) end = -1;
                continue;
            }
            const auto first = (center - apothem) / rate;
            const auto last = (center + apothem) / rate;
            start = std::max(start, std::min(first, last));
            end = std::min(end, std::max(first, last));
        }
        if (end + ray_epsilon < start) continue;
        intervals.push_back({start, end});
        const auto distance = dx * ux + dy * uy;
        if (distance > 0.1 && std::abs(dx * -uy + dy * ux) <= hit_radius) hits.emplace_back(cell.hex, distance);
    }

    std::ranges::sort(intervals, {}, &Interval::start);
    BarrageRay result{angle, 0, {}};
    for (const auto& interval : intervals) {
        if (interval.start > result.length + ray_epsilon) break;
        result.length = std::max(result.length, interval.end);
    }
    for (const auto& [hex, distance] : hits) {
        if (distance <= result.length + ray_epsilon) result.hexes.push_back(hex);
    }
    return result;
}

} // namespace

std::vector<BarrageRay> archer_barrage_rays(const domain::Battlefield& battlefield, Hex origin, int facing,
    std::optional<Hex> target, int projectile_count, int range) {
    if (!battlefield.cell_at(origin) ||
        (target && (!battlefield.cell_at(*target) || *target == origin || domain::hex_distance(origin, *target) > range))) {
        return {};
    }
    const auto base_angle = aim_angle(origin, facing, target);
    const auto count = std::max(1, projectile_count);
    const auto origin_point = domain::project_hex(origin);
    std::vector<CellCenter> cells;
    for (domain::Battlefield::Cell cell = 0; cell < battlefield.size(); ++cell) {
        const auto hex = battlefield.coordinate(cell);
        if (domain::hex_distance(hex, origin) <= range) cells.push_back({hex, domain::project_hex(hex)});
    }
    std::vector<BarrageRay> rays;
    rays.reserve(static_cast<std::size_t>(count));
    for (int index = 0; index < count; ++index) {
        const auto angle = count == 1 ? base_angle : base_angle - ray_spread + (2 * ray_spread * index) / (count - 1);
        rays.push_back(cast_ray(cells, origin_point, angle));
    }
    return rays;
}

} // namespace mnm::magic_machines
