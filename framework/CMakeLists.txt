cmake_minimum_required(VERSION 3.24)
project(mnm_framework VERSION 0.1.0 LANGUAGES CXX)

include(CTest)
option(MNM_GOOGLETEST "Build GoogleTest suites" OFF)
option(MNM_BENCHMARKS "Build Google Benchmark workloads" OFF)
option(MNM_FETCH_DEPS "Download the enabled native test and benchmark dependencies" OFF)
option(MNM_SANITIZERS "Enable AddressSanitizer and UndefinedBehaviorSanitizer" OFF)
option(MNM_BROWSER_THREADS "Build the WebAssembly browser module with pthreads" OFF)

add_library(mnm_build_options INTERFACE)
target_compile_features(mnm_build_options INTERFACE cxx_std_20)
set(CMAKE_CXX_EXTENSIONS OFF)
if(MSVC)
    target_compile_options(mnm_build_options INTERFACE /W4 /fp:strict)
else()
    target_compile_options(mnm_build_options INTERFACE -Wall -Wextra -Wpedantic -Wconversion -ffp-contract=off)
endif()
if(EMSCRIPTEN)
    target_compile_options(mnm_build_options INTERFACE -fexceptions)
    if(MNM_BROWSER_THREADS)
        target_compile_options(mnm_build_options INTERFACE -pthread)
        target_link_options(mnm_build_options INTERFACE -pthread)
    endif()
endif()
if(MNM_SANITIZERS)
    if(MSVC OR EMSCRIPTEN OR MINGW OR NOT CMAKE_CXX_COMPILER_ID MATCHES "^(AppleClang|Clang|GNU)$")
        message(FATAL_ERROR "This sanitizer preset requires native Clang or GCC with ASan and UBSan support")
    endif()
    target_compile_options(mnm_build_options INTERFACE -fsanitize=address,undefined -fno-omit-frame-pointer)
    target_link_options(mnm_build_options INTERFACE -fsanitize=address,undefined)
endif()

add_library(mnm_domain STATIC
    src/domain/battlefield.cpp
    src/domain/combat_math.cpp
)
add_library(mnm::domain ALIAS mnm_domain)
target_include_directories(mnm_domain PUBLIC include)
target_link_libraries(mnm_domain PUBLIC mnm_build_options)

add_library(mnm_optimization STATIC src/optimization/kernels.cpp)
add_library(mnm::optimization ALIAS mnm_optimization)
target_include_directories(mnm_optimization PUBLIC include)
target_link_libraries(mnm_optimization PUBLIC mnm_build_options)

add_library(mnm_magic_machines STATIC
    src/magic_machines/ability_geometry.cpp
    src/magic_machines/combat.cpp
    src/magic_machines/formation.cpp
    src/magic_machines/genetic_search.cpp
    src/magic_machines/opponent_archive.cpp
    src/magic_machines/search_common.cpp
    src/magic_machines/shared_pso.cpp
    src/magic_machines/strategic_intelligence.cpp
    src/magic_machines/strategy.cpp
    src/magic_machines/targeting.cpp
)
add_library(mnm::magic_machines ALIAS mnm_magic_machines)
target_link_libraries(mnm_magic_machines PUBLIC mnm::domain PRIVATE mnm::optimization)

if(EMSCRIPTEN)
    add_executable(mnm_browser
        src/browser/bridge.cpp
        src/browser/combat_bridge.cpp
        src/browser/search_bridge.cpp
    )
    set_target_properties(mnm_browser PROPERTIES SUFFIX ".mjs")
    target_link_libraries(mnm_browser PRIVATE mnm::magic_machines)
    target_link_options(mnm_browser PRIVATE --no-entry --bind -fexceptions
        -sENVIRONMENT=web,worker,node -sMODULARIZE=1 -sEXPORT_ES6=1 -sALLOW_MEMORY_GROWTH=1
        -sEXPORT_EXCEPTION_HANDLING_HELPERS=1)
    if(MNM_BROWSER_THREADS)
        target_link_options(mnm_browser PRIVATE -sPTHREAD_POOL_SIZE=2 -sPTHREAD_POOL_SIZE_STRICT=2)
    endif()
endif()

# Explicit headless target, excluded from both game and default native builds.
add_executable(mnm_study EXCLUDE_FROM_ALL benchmarks/study.cpp)
target_link_libraries(mnm_study PRIVATE mnm::magic_machines)
target_compile_definitions(mnm_study PRIVATE MNM_FRAMEWORK_VERSION="${PROJECT_VERSION}"
    MNM_COMPILER="${CMAKE_CXX_COMPILER_ID}-${CMAKE_CXX_COMPILER_VERSION}")
if(EMSCRIPTEN)
    set_target_properties(mnm_study PROPERTIES SUFFIX ".mjs")
    target_link_options(mnm_study PRIVATE -sENVIRONMENT=node -sEXIT_RUNTIME=1 -sALLOW_MEMORY_GROWTH=1)
endif()

if(BUILD_TESTING)
    add_executable(mnm_parity_probe tests/parity_probe.cpp)
    target_link_libraries(mnm_parity_probe PRIVATE mnm::magic_machines mnm::optimization)
    add_executable(mnm_combat_probe tests/combat_probe.cpp)
    target_link_libraries(mnm_combat_probe PRIVATE mnm::magic_machines)
    add_executable(mnm_search_probe tests/search_probe.cpp)
    target_link_libraries(mnm_search_probe PRIVATE mnm::magic_machines)
    if(NOT EMSCRIPTEN)
        add_executable(mnm_pso_benchmark EXCLUDE_FROM_ALL benchmarks/pso.cpp)
        target_link_libraries(mnm_pso_benchmark PRIVATE mnm::magic_machines)
        add_executable(mnm_cooperation_benchmark EXCLUDE_FROM_ALL benchmarks/cooperation.cpp)
        target_link_libraries(mnm_cooperation_benchmark PRIVATE mnm::magic_machines)
        add_executable(mnm_regression EXCLUDE_FROM_ALL benchmarks/regression.cpp)
        target_link_libraries(mnm_regression PRIVATE mnm::magic_machines)
        add_executable(mnm_ga_benchmark EXCLUDE_FROM_ALL benchmarks/ga.cpp)
        target_link_libraries(mnm_ga_benchmark PRIVATE mnm::magic_machines)
        add_test(NAME Search.GeneticEvaluationBudget COMMAND mnm_search_probe ga 4)
        add_test(NAME Search.StrategicReviewEvaluationBudget COMMAND mnm_search_probe review 1)
    endif()
    if(EMSCRIPTEN)
        foreach(probe mnm_parity_probe mnm_combat_probe mnm_search_probe)
            set_target_properties(${probe} PROPERTIES SUFFIX ".mjs")
            target_link_options(${probe} PRIVATE -sENVIRONMENT=node -sEXIT_RUNTIME=1 -sALLOW_MEMORY_GROWTH=1)
        endforeach()
    endif()
endif()

if(BUILD_TESTING AND MNM_GOOGLETEST AND NOT EMSCRIPTEN)
    if(MNM_FETCH_DEPS)
        include(FetchContent)
        FetchContent_Declare(googletest
            GIT_REPOSITORY https://github.com/google/googletest.git
            GIT_TAG v1.17.0
            GIT_SHALLOW TRUE
        )
        set(gtest_force_shared_crt ON CACHE BOOL "" FORCE)
        FetchContent_MakeAvailable(googletest)
    else()
        find_package(GTest CONFIG REQUIRED)
    endif()
    add_executable(mnm_tests tests/domain_test.cpp)
    target_link_libraries(mnm_tests PRIVATE mnm::domain mnm::optimization GTest::gtest_main)
    include(GoogleTest)
    gtest_discover_tests(mnm_tests)
endif()

if(MNM_BENCHMARKS AND NOT EMSCRIPTEN)
    if(MNM_FETCH_DEPS)
        include(FetchContent)
        FetchContent_Declare(benchmark
            GIT_REPOSITORY https://github.com/google/benchmark.git
            GIT_TAG v1.9.5
            GIT_SHALLOW TRUE
        )
        set(BENCHMARK_ENABLE_TESTING OFF CACHE BOOL "" FORCE)
        FetchContent_MakeAvailable(benchmark)
    else()
        find_package(benchmark CONFIG REQUIRED)
    endif()
    add_executable(mnm_benchmarks benchmarks/domain_bench.cpp)
    target_link_libraries(mnm_benchmarks PRIVATE mnm::domain benchmark::benchmark_main)
endif()
