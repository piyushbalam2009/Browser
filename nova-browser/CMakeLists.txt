cmake_minimum_required(VERSION 3.24)
project(NovaBrowser VERSION 0.1.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

option(NOVA_BUILD_SHELL "Build standalone Nova Engine Shell" ON)
option(NOVA_ENABLE_TESTS "Enable CTest integration targets" ON)

find_program(CARGO_EXECUTABLE cargo REQUIRED)

set(NOVA_RUST_TARGET_DIR "${CMAKE_CURRENT_SOURCE_DIR}/target")
if(CMAKE_BUILD_TYPE STREQUAL "Release")
  set(NOVA_CARGO_PROFILE "--release")
  set(NOVA_CARGO_OUT_DIR "${NOVA_RUST_TARGET_DIR}/release")
else()
  set(NOVA_CARGO_PROFILE "")
  set(NOVA_CARGO_OUT_DIR "${NOVA_RUST_TARGET_DIR}/debug")
endif()

add_custom_target(nova_rust_workspace ALL
  COMMAND ${CARGO_EXECUTABLE} build --workspace ${NOVA_CARGO_PROFILE}
  WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}
  COMMENT "Building Nova Browser Rust engine workspace via Cargo"
)

if(NOVA_ENABLE_TESTS)
  enable_testing()
  add_test(
    NAME nova_rust_unit_tests
    COMMAND ${CARGO_EXECUTABLE} test --workspace
    WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}
  )
endif()
