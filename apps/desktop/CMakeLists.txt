cmake_minimum_required(VERSION 3.21)
project(fish-desktop VERSION 0.2.3 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)
set(CMAKE_AUTORCC ON)
set(CMAKE_AUTOUIC ON)

# 动态 Qt 构建，QML 插件运行时加载；这里用经典 add_executable，
# 避免 qt_add_executable 触发 qmlimportscanner（在含中文的路径下会失败）。
find_package(Qt6 REQUIRED COMPONENTS Core Quick Qml Network Multimedia QuickControls2)

# WebEngine 只在 MSVC 套件可用；装了才编进 3D 网页背景，否则退回 2D 水波背景
find_package(Qt6 QUIET COMPONENTS WebEngineQuick)

add_executable(fish-desktop
    src/main.cpp
    src/backend.cpp
    src/imageprovider.cpp
    resources.qrc
    app.rc
)

target_include_directories(fish-desktop PRIVATE src)

target_link_libraries(fish-desktop PRIVATE
    Qt6::Core
    Qt6::Quick
    Qt6::Qml
    Qt6::Network
    Qt6::Multimedia
    Qt6::QuickControls2
)

if(Qt6WebEngineQuick_FOUND)
    target_link_libraries(fish-desktop PRIVATE Qt6::WebEngineQuick)
    target_compile_definitions(fish-desktop PRIVATE FISH_HAS_WEBENGINE=1)
    message(STATUS "fish-desktop: WebEngine enabled (3D web background)")
else()
    message(STATUS "fish-desktop: WebEngine not found (2D background fallback)")
endif()

# GUI app on Windows (no console)
set_target_properties(fish-desktop PROPERTIES
    WIN32_EXECUTABLE TRUE
    MACOSX_BUNDLE TRUE
)
