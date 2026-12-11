pragma Singleton
import QtQuick

QtObject {
    // —— 海洋蓝配色（偏亮，贴近 BMF 海面）——
    readonly property color bg0: "#0a1c33"          // 深海
    readonly property color bg1: "#0f2a48"          // 深
    readonly property color bg2: "#16395c"          // 面
    readonly property color surface: "#1b4168"      // 卡片
    readonly property color surface2: "#245380"     // 悬浮
    readonly property color accent: "#3cc4f5"       // 海蓝
    readonly property color accent2: "#8ae4ff"      // 亮水蓝
    readonly property color teal: "#55e0d8"
    readonly property color text: "#eaf5ff"
    readonly property color textMuted: "#a9cbe6"
    readonly property color border: "#2f608f"
    readonly property color danger: "#ff6a78"
    readonly property color success: "#4de0a5"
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
