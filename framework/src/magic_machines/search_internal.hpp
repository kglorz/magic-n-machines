#pragma once

#include "mnm/magic_machines/search.hpp"

#include <algorithm>
#include <cmath>
#include <numeric>

namespace mnm::magic_machines::search {

using Clock = SearchLimits::Clock;
using enum UnitClass;
inline constexpr std::array classes{knight, barbarian, assassin, archer, mage};
inline constexpr std::array sorted_classes{archer, assassin, barbarian, knight, mage};
inline constexpr std::array names{"knight", "barbarian", "assassin", "archer", "mage"};
inline constexpr std::array<std::uint32_t, 5> tags{3, 5, 12, 24, 18};
inline constexpr std::array tier_costs{0, 2, 5};
inline constexpr std::array ranges{1, 1, 1, 4, 3};
inline constexpr std::array archetype_names{"defensive", "aggressive", "infiltration", "ranged", "area",
    "balanced", "synergy", "spread", "compact", "unconventional"};
inline constexpr std::array partitions{"training", "tactical", "archive", "promotion", "holdout"};
inline constexpr std::array capacity{3, 4, 5, 6, 7};
inline constexpr std::array low_valor{0, 2, 4, 6, 8};
inline constexpr std::array high_valor{0, 3, 6, 9, 12};
inline const std::array<std::vector<UnitClass>, 6> templates{{
    {knight, knight, barbarian}, {knight, mage, mage}, {barbarian, assassin, archer},
    {archer, archer, mage}, {knight, barbarian, archer, mage}, {knight, barbarian, assassin, archer, mage},
}};

template<class Enum>
constexpr std::size_t index(Enum value) { return static_cast<std::size_t>(value); }
inline int count_of(auto const& values) { return static_cast<int>(values.size()); }
inline int js_round(double value) { return static_cast<int>(std::floor(value + 0.5)); }
inline double fraction(double value) { return std::isfinite(value) ? std::clamp(value, 0.0, 1.0) : 0.5; }
inline double elapsed(Clock::time_point start) {
    return std::chrono::duration<double, std::milli>(Clock::now() - start).count();
}
inline Clock::time_point expiry(Clock::time_point start, double ms) {
    if (!std::isfinite(ms)) return Clock::time_point::max();
    return start + std::chrono::duration_cast<Clock::duration>(std::chrono::duration<double, std::milli>(ms));
}
inline bool stopped(const SearchLimits& limits, Clock::time_point deadline, std::size_t count,
    std::size_t cap, SearchStop& stop) {
    if (limits.cancelled && limits.cancelled()) stop = SearchStop::cancelled;
    else if (Clock::now() >= deadline) stop = SearchStop::deadline;
    else if (count >= cap) stop = SearchStop::evaluation_budget;
    else return false;
    return true;
}
inline std::vector<std::uint32_t> seeds(std::uint32_t seed, std::size_t count) {
    SeededRng rng(seed);
    std::vector<std::uint32_t> result;
    while (result.size() < count) result.push_back(static_cast<std::uint32_t>(rng.integer(0, 0x7fffffff)) + 1);
    return result;
}

const FormationOperators& operators(Side side);
Formation genes(const Army& formation);
Army deploy(Formation genes, Side side, std::string_view prefix);
Army canonical_player(const Army& army);
Army synthetic_player(std::vector<UnitClass> roster, int space, int valor, SeededRng& rng, int variant);
bool legal(const Army& army, Side side, int space, int valor, bool check_ids = true);
int investment(const Army& army);
int depth(domain::Hex cell, Side side);
std::string hash_formation(const Army& army);
std::string ordered_formation(const Army& army);
bool current_outcome(const BattleRecord& record, Controllers controllers);
std::string battle_identity(const BattleRecord& record);
std::vector<const BattleRecord*> unique_history(std::span<const BattleRecord> records);
std::vector<double> profile_key(const TacticalProfile& profile);
std::vector<double> profile_vector(const TacticalProfile& profile, std::span<const UnitClass> active);
TacticalProfile with_vector(TacticalProfile base, std::span<const UnitClass> active, std::span<const double> vector);
TacticalProfile normalized(TacticalProfile profile);
CombatResult simulate(const SearchBattle& battle, std::uint32_t seed, const TacticalProfile& player,
    const TacticalProfile& opponent, Controllers controllers = campaign_controllers);
domain::BattleScore score(const CombatResult& result, Side side);
Archetype archetype_for(const StrategyPattern& pattern);
double composition_distance(const StrategyPattern& left, const StrategyPattern& right);
Army deploy_pattern(const StrategyPattern& pattern, Side side, int space, int valor,
    SeededRng& rng, int variant, bool observed_lanes = false);

// Headless comparisons only. No experiment switches in the campaign or browser ABI.
enum class DeploymentTrial { standard, lottery, distinct };
struct GenerationTrace {
    double mean_screen{};
    int children{}, crossed{}, mutated{}, crossed_better{}, mutated_better{};
};
struct DeploymentAudit {
    std::vector<GenerationTrace> generations;
    std::vector<int> screen;
};
GaResult run_deployment_trial(const GaOptions&, DeploymentTrial, DeploymentAudit*);
enum class TacticalTrial { standard, uniform, no_widening, no_mirror, local, no_recovery };
struct TacticalAudit {
    struct Stage {
        std::size_t battles{};
        double ms{};
        void record(std::size_t cost, Clock::time_point start) { battles += cost; ms += elapsed(start); }
    };
    Stage initial, updates, widening, recovery, mirror;
};
PsoResult run_tactical_trial(const PsoOptions& options, TacticalTrial variant, TacticalAudit* audit = nullptr);

enum class OpponentSource { recent, difficult, diverse, synthetic, predicted, unspecified };
struct Opponent {
    Army formation;
    TacticalProfile weights;
    double weight{};
    bool overclock{};
    OpponentSource source = OpponentSource::unspecified;
};
std::vector<Opponent> sample_opponents(const GaOptions& options, SeededRng& rng, int limit);

} // namespace mnm::magic_machines::search
