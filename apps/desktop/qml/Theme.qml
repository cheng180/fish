pragma Singleton
import QtQuick

QtObject {
    // —— 深海蓝配色（贴近 BMF 海洋）——
    readonly property color bg0: "#040a14"          // 最深
    readonly property color bg1: "#081527"          // 深
    readonly property color bg2: "#0d1f38"          // 面
    readonly property color surface: "#122540"      // 卡片
    readonly property color surface2: "#17304f"     // 悬浮
    readonly property color accent: "#2fb2e6"       // 海蓝
    readonly property color accent2: "#6fd6f5"      // 亮水蓝
    readonly property color teal: "#3fd0c9"
    readonly property color text: "#e6f2fb"
    readonly property color textMuted: "#8fb2cc"
    readonly property color border: "#1d3a5e"
    readonly property color danger: "#ff5d6c"
    readonly property color success: "#41d69b"
    readonly property color warning: "#ffc36b"

    readonly property int radius: 14
    readonly property int radiusSmall: 9

    // 各状态色（任务状态映射）
    function statusColor(s) {
        switch (s) {
        case "SUCCEEDED": case "READY": case "ACTIVE": return success
        case "FAILED": case "DISABLED": return danger
        case "RUNNING": case "PROCESSING": case "PROBING": case "QUEUED": return accent
        case "CANCELLED": case "RETIRED": return textMuted
        default: return textMuted
        }
    }
}
