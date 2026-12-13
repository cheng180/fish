import QtQuick
import FishDesktop 1.0

// 上升气泡粒子：轻量水主题动效
Item {
    id: root
    property int count: 14
    property real maxSize: 26
    property real borderWidth: 1.5
    /// 0 = 只有描边（默认，保持原观感）；>0 时填充颜色并加高光点
    property real fillAlpha: 0.0
    property color bubbleColor: Theme.accent2
    property real minAlpha: 0.25
    property real maxAlpha: 0.75
    /// 入场最大延迟：Splash 只活几秒，不能等 8 秒才冒出来
    property int maxDelay: 8000
    property int durMin: 7000
    property int durMax: 16000
    property int fadeDuration: 900
    /// true = 气泡从窗口内部随机高度起步（适合只活几秒的 Splash，
    /// 否则气泡都在下边缘以外，前一两秒画面里看不到）
    property bool spreadStart: false

    Repeater {
        model: root.count
        delegate: Item {
            id: b
            property real size: 4 + Math.random() * root.maxSize
            property real startX: Math.random() * (root.width - size)
            property real drift: (Math.random() - 0.5) * 70
            property real dur: root.durMin + Math.random() * (root.durMax - root.durMin)
            property real delay: Math.random() * root.maxDelay
            property real maxOpacity: root.minAlpha + Math.random() * (root.maxAlpha - root.minAlpha)
            property real startY: root.spreadStart
                                  ? root.height * (0.05 + Math.random() * 0.95)
                                  : root.height + 40

            width: size
            height: size
            x: startX
            y: startY
            opacity: 0

            Rectangle {
                anchors.fill: parent
                radius: width / 2
                color: root.bubbleColor
                opacity: root.fillAlpha
                visible: root.fillAlpha > 0
            }

            Rectangle {
                anchors.fill: parent
                radius: width / 2
                color: "transparent"
                border.color: root.bubbleColor
                border.width: root.borderWidth
            }

            // 高光点，让气泡更有体积感
            Rectangle {
                width: Math.max(2, parent.width * 0.2)
                height: width
                radius: width / 2
                color: "white"
                opacity: root.fillAlpha > 0 ? 0.6 : 0
                visible: root.fillAlpha > 0
                x: parent.width * 0.22
                y: parent.height * 0.18
            }

            ParallelAnimation {
                running: true
                loops: Animation.Infinite

                SequentialAnimation {
                    // 上升
                    PauseAnimation { duration: b.delay }
                    NumberAnimation { target: b; property: "y"; from: b.startY; to: -b.size * 2; duration: b.dur; easing.type: Easing.InOutSine }
                }

                SequentialAnimation {
                    // 淡入
                    PauseAnimation { duration: b.delay }
                    NumberAnimation { target: b; property: "opacity"; from: 0; to: b.maxOpacity; duration: root.fadeDuration }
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
