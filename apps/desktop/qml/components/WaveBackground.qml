import QtQuick
import FishDesktop 1.0

// 动态海洋背景：深色渐变 + Canvas 动画水波 + 水下光带 + 上升气泡
Item {
    id: root

    // 深色海洋渐变
    Rectangle {
        anchors.fill: parent
        gradient: Gradient {
            GradientStop { position: 0; color: Theme.bg0 }
            GradientStop { position: 0.55; color: Theme.bg1 }
            GradientStop { position: 1; color: "#0c1c33" }
        }
    }

    // 顶部水下光带（自上方射入的柔光）
    Rectangle {
        anchors.top: parent.top
        anchors.horizontalCenter: parent.horizontalCenter
        width: parent.width * 0.85
        height: parent.height * 0.42
        gradient: Gradient {
            GradientStop { position: 0; color: Qt.rgba(0.26, 0.64, 0.84, 0.10) }
            GradientStop { position: 1; color: "transparent" }
        }
    }

    // 动画水波：Canvas 逐帧重绘 3 层正弦波
    Canvas {
        id: waveCanvas
        anchors.fill: parent
        property real phase: 0
        property var layers: [
            { amp: 24, k: 0.0062, sp: 0.7, yf: 0.70, color: Qt.rgba(0.18, 0.52, 0.76, 0.10) },
            { amp: 17, k: 0.0095, sp: 1.1, yf: 0.80, color: Qt.rgba(0.26, 0.70, 0.86, 0.10) },
            { amp: 11, k: 0.0140, sp: 1.7, yf: 0.90, color: Qt.rgba(0.40, 0.86, 0.96, 0.07) }
        ]
        onPaint: {
            var ctx = getContext("2d")
            ctx.reset()
            var w = width, h = height
            for (var i = 0; i < layers.length; i++) {
                var L = layers[i]
                ctx.beginPath()
                ctx.moveTo(0, h)
                for (var x = 0; x <= w; x += 6) {
                    var y = L.yf * h
                        + Math.sin(x * L.k + phase * L.sp) * L.amp
                        + Math.sin(x * L.k * 2.3 - phase * L.sp * 0.6) * L.amp * 0.35
                    ctx.lineTo(x, y)
                }
                ctx.lineTo(w, h)
                ctx.closePath()
                ctx.fillStyle = L.color
                ctx.fill()
            }
        }
        Timer {
            interval: 33
            running: true
            repeat: true
            onTriggered: {
                waveCanvas.phase = (waveCanvas.phase + 0.05) % 628.3
                waveCanvas.requestPaint()
            }
        }
    }

    // 上升气泡
    Bubbles {
        anchors.fill: parent
        count: root.width > 1100 ? 18 : 12
    }
}
