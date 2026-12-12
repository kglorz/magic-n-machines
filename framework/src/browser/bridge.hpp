#pragma once

#include "mnm/magic_machines/search.hpp"

#include <emscripten/val.h>
#include <array>
#include <cmath>
#include <memory>
#include <stdexcept>

namespace mnm::browser {

using emscripten::val;
using namespace magic_machines;
inline constexpr int abi_version = 1;
inline constexpr std::array class_names{"knight", "barbarian", "assassin", "archer", "mage"};
inline constexpr std::array team_names{"player", "ai"};
inline constexpr std::array controller_names{"advanced", "basic", "legacy"};
inline constexpr std::array difficulty_names{"easy", "normal", "hard"};
inline constexpr std::array mode_names{"baseline", "persistent", "progression"};
inline constexpr std::array stop_names{"completed", "deadline", "evaluation_budget", "stagnation", "insufficient", "disabled", "cancelled"};
inline constexpr std::array validation_names{"accepted", "retained", "insufficient", "deadline"};
inline constexpr std::array archetype_names{"defensive", "aggressive", "infiltration", "ranged", "area",
    "balanced", "synergy", "spread", "compact", "unconventional"};
inline constexpr std::array synergy_names{"vanguard", "dominion", "skirmisher", "precision", "artillery"};
inline constexpr std::array primary_names{"w_allyProtection", "w_cluster", "w_execute", "w_effectiveDamage", "w_splash"};
inline constexpr std::array secondary_names{"w_engagement", "w_nearest", "w_backline", "d_kite", "d_kite"};
inline constexpr std::array patience_names{"p_shield", "p_cleave", "p_shadowSlash", "p_volley", "p_freeze"};

template<class E>
constexpr std::size_t index(E value) { return static_cast<std::size_t>(value); }

inline bool present(const val& value) { return !value.isUndefined() && !value.isNull(); }
inline val field(const val& value, const char* key) { return present(value) ? value[key] : val::undefined(); }
inline unsigned length(const val& value) { return present(value) ? value["length"].as<unsigned>() : 0; }
template<class T>
T read(const val& value, const char* key, T fallback) {
    const auto item = field(value, key);
    return present(item) ? item.as<T>() : fallback;
}
template<class T>
std::optional<T> optional(const val& value, const char* key) {
    const auto item = field(value, key);
    return present(item) ? std::optional(item.as<T>()) : std::nullopt;
}
template<class T>
void set_optional(val& object, const char* key, const std::optional<T>& value) {
    if (value) object.set(key, *value);
}
template<class E, class Labels>
E parse_enum(const val& value, const Labels& names, E fallback) {
    if (!present(value)) return fallback;
    const auto text = value.as<std::string>();
    for (std::size_t i = 0; i < names.size(); ++i) {
        if (text == names[i]) return static_cast<E>(i);
    }
    throw std::invalid_argument("unsupported framework enum: " + text);
}
template<class Container, class Transform>
val array(const Container& values, Transform project) {
    auto result = val::array();
    unsigned i = 0;
    for (const auto& value : values) result.set(i++, project(value));
    return result;
}
template<class Range>
val numbers(const Range& values) { return array(values, [](auto value) { return value; }); }
template<class T, class Transform>
std::vector<T> list(const val& values, Transform parse) {
    std::vector<T> result;
    const auto count = length(values);
    result.reserve(count);
    for (unsigned i = 0; i < count; ++i) result.push_back(parse(values[i]));
    return result;
}
template<class T>
std::vector<T> read_list(const val& values) { return list<T>(values, [](const val& item) { return item.as<T>(); }); }

Army read_army(const val& data, Side side, const val& overrides = val::undefined());
val write_army(const Army& army);
TacticalProfile read_profile(const val& input);
val write_profile(const TacticalProfile& profile);
TacticalApplication read_application(const val& value);
val write_application(TacticalApplication application);
Controllers read_controllers(const val& value);
val write_controllers(Controllers controllers);
val write_score(domain::BattleScore score);
SearchLimits read_limits(const val& options);
val diagnostics();
void count_operation(const char* name);

val run_ga(const val& options, const val& progress);
val run_pso(const val& options, const val& progress);
val review_epoch(const val& options);
val import_intelligence(const val& data);
val export_intelligence(const val& data);
val get_tactical_profile(const val& data);
val simulate(const val& options);
val simulate_batch(const val& options);
val preview(const val& options, const std::string& id, bool barrage, const val& snapshot);

class LiveBattle {
public:
    explicit LiveBattle(const val& options);
    ~LiveBattle();
    val advance(int ticks);
    val events(unsigned start) const;
    val result() const;
    void cancel();
private:
    struct State;
    std::unique_ptr<State> state_;
};

} // namespace mnm::browser
