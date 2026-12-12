#pragma once

#include "mnm/domain/battlefield.hpp"

namespace mnm::magic_machines {

struct BarrageRay {
    double angle;
    double length;
    std::vector<domain::Hex> hexes;
};

[[nodiscard]] std::vector<BarrageRay> archer_barrage_rays(const domain::Battlefield& battlefield,
    domain::Hex origin, int facing, std::optional<domain::Hex> target, int projectile_count, int range);

} // namespace mnm::magic_machines
