import QtQuick
import FishDesktop 1.0

// 上升气泡粒子：轻量水主题动效
Item {
    id: root
    property int count: 14
    property real maxSize: 26

    Repeater {
        model: root.count
        delegate: Rectangle {
            id: b
            property real size: 4 + Math.random() * root.maxSize
            property real startX: Math.random() * (root.width - size)
            property real drift: (Math.random() - 0.5) * 70
            property real dur: 7000 + Math.random() * 9000
            property real delay: Math.random() * 8000
            property real maxOpacity: 0.25 + Math.random() * 0.5

            width: size
            height: size
            radius: size / 2
            color: "transparent"
            border.color: Theme.accent2
            border.width: 1.5
            x: startX
            y: root.height + 40
            opacity: 0

            ParallelAnimation {
                running: true
                loops: Animation.Infinite

                SequentialAnimation {
                    // 上升
                    PauseAnimation { duration: b.delay }
                    NumberAnimation { target: b; property: "y"; from: root.height + 40; to: -b.size * 2; duration: b.dur; easing.type: Easing.InOutSine }
                }

                SequentialAnimation {
                    // 淡入
                    PauseAnimation { duration: b.delay }
                    NumberAnimation { target: b; property: "opacity"; from: 0; to: b.maxOpacity; duration: 900 }
                }

                SequentialAnimation {
                    // 水平漂移
                    PauseAnimation { duration: b.delay }
                    NumberAnimation { target: b; property: "x"; from: b.startX; to: b.startX + b.drift; duration: b.dur / 2; easing.type: Easing.InOutSine }
                    NumberAnimation { target: b; property: "x"; from: b.startX + b.drift; to: b.startX; duration: b.dur / 2; easing.type: Easing.InOutSine }
                }
            }
        }
    }
}
