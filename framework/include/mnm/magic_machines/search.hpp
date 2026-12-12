#pragma once

#include "mnm/magic_machines/combat.hpp"
#include "mnm/magic_machines/formation.hpp"

#include <chrono>
#include <functional>
#include <limits>
#include <map>
#include <string_view>

namespace mnm::magic_machines {

inline constexpr int battlefield_version = 5;
inline constexpr int tactical_policy_version = 1;
inline constexpr std::string_view benchmark_version = "him-benchmark-2";

using Army = std::vector<Deployment>;
using Controllers = std::array<CombatController, 2>;
inline constexpr Controllers campaign_controllers{CombatController::advanced, CombatController::advanced};
inline constexpr Controllers legacy_controllers{CombatController::legacy, CombatController::legacy};

enum class Difficulty { easy, normal, hard };
enum class LearningMode { baseline, persistent, progression };
enum class SearchStop { completed, deadline, evaluation_budget, stagnation, insufficient, disabled, cancelled };
enum class ValidationStatus { accepted, retained, insufficient, deadline };

struct SearchProgress {
    int completed, configured;
    std::size_t battles;
    double best_fitness, milliseconds;
    bool done;
};

struct SearchLimits {
    using Clock = std::chrono::steady_clock;
    bool deterministic = false;
    std::size_t max_battles = std::numeric_limits<std::size_t>::max();
    Clock::time_point deadline = Clock::time_point::max();
    std::function<bool()> cancelled;
    std::function<void(const SearchProgress&)> progress;
};

struct TacticalProfile {
    int schema = 3;
    std::array<TacticalWeights, 5> classes{};
};

struct TacticalApplication {
    bool enabled = true;
    std::array<bool, 2> apply{true, true};
};

struct SearchBattle {
    std::string id;
    Army player, opponent;
    bool overclock = false;
};

struct BattleRecord {
    SearchBattle battlefield;
    int epoch = 1, year = 1;
    std::uint32_t seed{};
    int rules = combat_rules_version, geometry = battlefield_version, formation_geometry = battlefield_version;
    int tactical_policy = tactical_policy_version;
    Controllers controllers = campaign_controllers;
    Side winner = Side::opponent;
    double player_hp_fraction{}, opponent_hp_fraction{};
    TacticalProfile player_weights;
    std::optional<int> army_capacity, machine_valor;
    std::optional<std::int64_t> recorded_at;
    bool tactical_observed{}, infiltration_loss{};
};

struct TrialGroup {
    int samples{}, wins{};
    double fitness{};
};

struct TacticalScore : TrialGroup {
    std::array<TrialGroup, 2> sides{};
    std::map<std::string, TrialGroup> contexts;
};

struct TacticalValidation {
    ValidationStatus status = ValidationStatus::insufficient;
    std::optional<TacticalScore> incumbent, challenger;
    std::size_t battles{};
    double milliseconds{};
};

using TacticalContext = std::vector<double>;

struct TacticalAlternative {
    TacticalProfile profile;
    int epoch{};
    TacticalContext context;
    TacticalValidation validation;
    int uses{};
};

struct TacticalMemory {
    int version = 1, rules = combat_rules_version, geometry = battlefield_version, policy = tactical_policy_version;
    TacticalProfile incumbent;
    int revision{}, validated_epoch{};
    std::optional<int> reviewed_epoch;
    std::optional<TacticalContext> incumbent_context;
    std::optional<TacticalValidation> validation;
    std::vector<TacticalAlternative> alternatives;
    std::vector<TacticalProfile> migration_candidates;
};

struct TacticalPromotion {
    int minimum_samples = 8;
    double fitness_gain = 0.02, max_side_fitness_loss = 0.16, max_context_fitness_loss = 0.28;
};

struct PsoOptions {
    std::uint32_t seed;
    SearchBattle battle;
    Difficulty difficulty = Difficulty::normal;
    int epoch = 1, year = 1;
    TacticalApplication application;
    TacticalMemory memory;
    std::vector<BattleRecord> history;
    bool historical_learning = true, compact = false;
    std::optional<double> budget_ms;
    double persistent_budget_ms{};
    TacticalPromotion promotion;
    SearchLimits limits;
};

enum class ProfileSource { incumbent, searched, migrated, disabled };

struct PromotionAttempt {
    std::string stage, reason;
    TacticalProfile challenger;
    TacticalValidation validation;
    bool extended{};
};

struct PsoResult {
    TacticalProfile profile;
    TacticalMemory memory;
    TacticalApplication application;
    SearchStop stop = SearchStop::completed;
    ProfileSource source = ProfileSource::incumbent;
    std::size_t battles{}, cache_hits{}, candidate_evaluations{}, distinct_profiles{};
    std::vector<PromotionAttempt> attempts;
    int initial_evaluations{}, recoveries{}, recovery_evaluations{};
    int completed_iterations{}, completed_updates{}, evaluated_updates{}, stagnant_iterations{};
    int history_scenarios{}, warm_alternatives{}, incumbent_age{};
    std::optional<double> initial_fitness, best_fitness, mean_fitness;
    double diversity{}, milliseconds{}, training_ms{}, validation_ms{};
    std::vector<UnitClass> active_classes;
    std::vector<std::uint32_t> training_seeds, match_seeds, persistent_seeds;
    std::optional<TacticalValidation> match_validation, persistent_validation, migration_validation;
    bool contextual_profile_accepted{};
};

[[nodiscard]] TacticalMemory recover_tactical_memory(TacticalMemory saved,
    std::span<const TacticalProfile> compatible_legacy = {});
void apply_shared_tactics(CombatOptions& combat, const TacticalProfile& profile, TacticalApplication application);
[[nodiscard]] ValidationStatus decide_tactical_promotion(const TacticalScore& incumbent,
    const TacticalScore& challenger, const TacticalPromotion& thresholds = {});
[[nodiscard]] PsoResult run_shared_pso(const PsoOptions& options);

enum class Archetype { defensive, aggressive, infiltration, ranged, area, balanced, synergy, spread, compact, unconventional };
enum class Partition { training, tactical, archive, promotion, holdout };

struct BenchmarkBattle {
    SearchBattle battle;
    Archetype archetype;
    int year, space, machine_valor, player_valor;
    std::uint32_t seed;
};

[[nodiscard]] BenchmarkBattle benchmark_battle(Partition partition, int year, Archetype archetype, int variant = 0);

struct StrategyPattern {
    std::array<double, 5> proportions{}, tier_investment{}, depth{}, lane{};
    std::array<double, 3> tier_distribution{};
    std::array<int, 5> synergy_ranks{};
    std::vector<int> synergies;
    double frontline{}, ranged{}, spread{}, protection{};
    UnitClass carry = UnitClass::knight;
    bool has_lanes = true;
};

struct PlayerModel : StrategyPattern {
    std::array<double, 5> appearances{}, average_copies{};
    int samples{};
    double change_rate{}, repetition_rate{}, difficult_rate{}, confidence{}, predictability{};
    std::optional<double> infiltration_loss_rate;
};

struct StrategicSummary {
    struct Group { int samples{}; double fitness{}, win_rate{}; };
    int samples{};
    double fitness{}, win_rate{}, hp_margin{}, survivor_margin{}, survival_margin{}, sudden_death_rate{},
        duration_ms{}, worst_fitness{};
    std::map<Archetype, Group> archetypes;
};

struct StrategicElite {
    std::string id, source_battle;
    int epoch{}, year{}, army_capacity{}, resource_budget{}, investment{};
    Army formation;
    StrategyPattern pattern;
    StrategicSummary validation;
    std::vector<Archetype> strong_matchups, weak_matchups;
    int rules = combat_rules_version, geometry = battlefield_version;
    std::string evaluation{benchmark_version};
    std::int64_t created_at{}, validated_at{};
};

enum class CandidateSource { search, elite, pattern };
enum class SelectionStage { fallback, screen, refinement, finalist };

struct GaOptions {
    std::uint32_t seed;
    int epoch = 1, year = 1, space = 3, valor{};
    std::optional<int> search_epoch, opponent_valor;
    Difficulty difficulty = Difficulty::normal;
    std::optional<LearningMode> learning_mode;
    TacticalProfile machine_weights;
    std::optional<TacticalProfile> fixed_opponent_weights;
    Controllers controllers = campaign_controllers;
    std::vector<BattleRecord> history, current_epoch;
    std::optional<std::vector<BattleRecord>> observed_history;
    std::vector<StrategicElite> elites;
    std::optional<PlayerModel> behavior;
    bool compact = false, improved_execution = true, improved_opponent_model = true;
    SearchLimits limits;
    // Optional native benchmark observer, invoked only after a complete first screen.
    std::function<void(const Army&, bool)> observe_screen;
    // Research only. Each observation has completed the full opponent and seed panel.
    std::function<void(const Army&, double, double)> observe_finalist;
};

struct PopulationDiversity {
    int compositions{}, formations{}, largest_composition{};
};

struct GaResult {
    Army formation;
    double fitness{}, win_rate{}, milliseconds{}, average_simulation_ms{};
    std::vector<double> fitness_history;
    SearchStop stop = SearchStop::completed;
    int completed_generations{}, configured_generations{}, configured_population{}, evaluated_initial_population{};
    std::size_t battles{}, evaluation_requests{}, cache_hits{}, finalist_evaluations{}, unique_formations{}, composition_diversity{};
    std::array<int, 5> class_appearances{}, tier_sum{};
    SelectionStage stage = SelectionStage::fallback;
    CandidateSource source = CandidateSource::search;
    std::vector<PopulationDiversity> diversity;
    int duplicate_retries{}, mutation_boosts{}, random_starts{}, historical_starts{}, elite_evaluations{};
    int historical_opponents{}, predicted_opponents{};
    std::optional<UnitClass> observed_class;
    std::optional<PlayerModel> player_model;
};

[[nodiscard]] StrategyPattern extract_strategy(const Army& army, Side side);
[[nodiscard]] std::optional<PlayerModel> model_player(std::span<const BattleRecord> history,
    Controllers controllers = campaign_controllers);
[[nodiscard]] GaResult run_genetic_algorithm(const GaOptions& options);

struct StrategicPolicy {
    int revision{}, rules = combat_rules_version, geometry = battlefield_version, tactical_policy = tactical_policy_version,
        search_version = 2, search_epoch = 1;
    std::string benchmark{benchmark_version}, evaluation = "win-hp-survival-1";
    LearningMode mode = LearningMode::progression;
    Difficulty difficulty = Difficulty::normal;
    std::vector<std::string> history_ids;
    std::vector<StrategicElite> archive;
    std::optional<PlayerModel> behavior;
};

struct StrategicPromotion {
    double fitness_gain = 0.02, archetype_fitness_loss = 0.13, archetype_win_rate_loss = 0.5,
        worst_fitness_loss = 0.2, survival_loss = 0.1;
    int minimum_samples = 20, minimum_archetype_samples = 2;
};

struct StrategicDecision {
    ValidationStatus status = ValidationStatus::insufficient;
    std::optional<StrategicSummary> incumbent, challenger;
    std::size_t simulations{};
    double milliseconds{};
};

struct StrategicReview {
    int source_epoch{}, archive_evaluated{}, archive_validated{};
    std::vector<std::string> source_battle_ids;
    StrategicDecision decision;
};

struct StrategicMemory {
    int version = 1;
    StrategicPolicy policy;
    std::optional<StrategicPolicy> previous_policy;
    std::vector<StrategicElite> pending;
    std::optional<StrategicReview> last_review;
};

struct StrategicUpdate {
    StrategicReview review;
    StrategicPolicy policy;
    std::vector<StrategicElite> candidate_archive;
    std::size_t archive_battles{}, battles{};
};

struct EpochSearchOptions {
    TacticalProfile tactical_profile;
    TacticalApplication application;
    std::vector<BattleRecord> history, epoch_records;
    int source_epoch = 1, archive_limit = 5;
    std::int64_t now{};
    StrategicPolicy incumbent;
    std::optional<StrategicMemory> memory;
    Difficulty difficulty = Difficulty::normal;
    double budget_ms = 20000;
    StrategicPromotion promotion;
    SearchLimits limits;
};

[[nodiscard]] StrategicPolicy recover_strategic_policy(const StrategicMemory* saved, Difficulty difficulty);
void apply_strategic_policy(GaOptions& options, const StrategicPolicy& policy, std::span<const BattleRecord> history);
[[nodiscard]] ValidationStatus decide_strategic_promotion(const StrategicSummary& incumbent,
    const StrategicSummary& challenger, const StrategicPromotion& thresholds = {});
[[nodiscard]] StrategicUpdate evaluate_epoch_strategy(const EpochSearchOptions& options);
[[nodiscard]] StrategicMemory commit_strategy(const StrategicMemory* previous, StrategicUpdate update);

} // namespace mnm::magic_machines
