#include "mnm/common/seeded_rng.hpp"
#include "mnm/domain/battlefield.hpp"
#include "mnm/domain/combat_math.hpp"
#include "mnm/optimization/kernels.hpp"

#include <array>
#include <gtest/gtest.h>

namespace {

using namespace mnm::domain;

TEST(SeededRng, ZeroSeedUsesReferenceSeed) {
    mnm::SeededRng zero{0};
    mnm::SeededRng explicit_seed{0x6d2b79f5U};
    for (int draw = 0; draw < 1024; ++draw) EXPECT_EQ(zero.next_word(), explicit_seed.next_word());
}

TEST(Battlefield, OrderedNeighborsAtBottomLeftCorner) {
    const Battlefield board{7, 10};
    const auto cell = board.cell_at({0, 0});
    ASSERT_TRUE(cell.has_value());
    const auto adjacent = board.neighbors(*cell);
    ASSERT_EQ(adjacent.size(), 2U);
    EXPECT_EQ(board.coordinate(adjacent[0]), (Hex{1, 0}));
    EXPECT_EQ(board.coordinate(adjacent[1]), (Hex{0, 1}));
}

TEST(Navigation, ScreenedTargetTriggersReachabilityFallback) {
    const Battlefield board{7, 10};
    Navigation paths{board};
    const std::array occupied{Hex{0, 0}, Hex{1, 0}, Hex{0, 1}, Hex{6, 0}};
    const std::array targets{occupied.front(), occupied.back()};
    const auto result = paths.reachable_alternatives(targets[0], targets, 1, {4, 0}, occupied);
    ASSERT_TRUE(result.has_value());
    EXPECT_EQ(*result, (std::vector<std::size_t>{1}));
    EXPECT_EQ(paths.advance(targets[1], 1, {4, 0}, occupied), (Hex{5, 0}));
}

TEST(Damage, AppliesDefenseShieldAndOverkillInOrder) {
    const auto hit = predict_hit({5, 4, 3}, 18, 2);
    EXPECT_DOUBLE_EQ(hit.total_hit_value, 16);
    EXPECT_DOUBLE_EQ(hit.shield_absorbed, 3);
    EXPECT_DOUBLE_EQ(hit.actual_hp_lost, 5);
    EXPECT_DOUBLE_EQ(hit.overkill, 8);
}

TEST(BattleFitness, UsesWinningSideAndNormalizesEachMargin) {
    const FitnessSide winner{50, 100, 30, 55, 2, 3};
    const FitnessSide loser{10, 50, 10, 45, 1, 2};
    const auto score = score_battle(winner, loser, true);
    EXPECT_DOUBLE_EQ(score.hp_margin, 0.3);
    EXPECT_DOUBLE_EQ(score.survival_margin, 20.0 / 55);
    EXPECT_DOUBLE_EQ(score.unit_margin, 2.0 / 3 - 0.5);
    EXPECT_DOUBLE_EQ(score.fitness, 1 + 0.15 * 0.3 + 0.1 * (20.0 / 55) + 0.05 * (2.0 / 3 - 0.5));
}

TEST(Optimization, SingleCandidateTournamentConsumesEachDraw) {
    const std::array scores{mnm::optimization::Score{1, 0.75}};
    mnm::SeededRng tournament{7};
    mnm::SeededRng reference{7};
    EXPECT_EQ(mnm::optimization::select_tournament(scores, 3, tournament), 0U);
    for (int draw = 0; draw < 3; ++draw) static_cast<void>(reference.next_word());
    EXPECT_EQ(tournament.next_word(), reference.next_word());
}

TEST(Optimization, RingStepClampsVelocityBeforePosition) {
    std::array particles{mnm::optimization::Particle{{0.95}, {1.0}, {0.95}, {0, 0}}};
    mnm::SeededRng rng{7};
    mnm::optimization::advance_ring_swarm(particles, {0.9, 1.5, 1.5, 0.2, 0, 1}, rng);
    EXPECT_DOUBLE_EQ(particles[0].velocity[0], 0.2);
    EXPECT_DOUBLE_EQ(particles[0].position[0], 1);
}

} // namespace
