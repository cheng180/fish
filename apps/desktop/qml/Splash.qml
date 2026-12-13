import QtQuick
import QtQuick.Controls
import FishDesktop 1.0
import "components"

// 启动 Splash：鱼形 Logo + 上浮气泡 + 预加载进度。
// 窗口背景完全透明（QQuickView 设 Qt.transparent），只画鱼、气泡和文字。
// 文字用「白字 + 深色描边」，这样在浅色和深色桌面上都能看清，不需要底板。
Item {
    id: root
    width: 460
    height: 340

    property real progress: 0.05

    Bubbles {
        anchors.fill: parent
        count: 34
        maxSize: 40
        borderWidth: 2.4
        fillAlpha: 0.16
        minAlpha: 0.45
        maxAlpha: 0.95
        maxDelay: 150
        durMin: 2600
        durMax: 5200
        fadeDuration: 350
        spreadStart: true
    }

    Column {
        anchors.centerIn: parent
        spacing: 12

        Image {
            source: "qrc:/assets/fish.png"
            width: 120
            height: 120
            anchors.horizontalCenter: parent.horizontalCenter
        }

        Text {
            text: "Fish Vision"
            color: "white"
            font.pixelSize: 28
            font.bold: true
            style: Text.Outline
            styleColor: "#d9000000"
            anchors.horizontalCenter: parent.horizontalCenter
        }

        Text {
            text: "养殖鱼类视频 / 照片智能识别与分析"
            color: "white"
            font.pixelSize: 13
            style: Text.Outline
            styleColor: "#d9000000"
            anchors.horizontalCenter: parent.horizontalCenter
        }

        Item {
            width: 260
            height: 8
            anchors.horizontalCenter: parent.horizontalCenter

            Rectangle {
                anchors.fill: parent
                radius: 4
                color: "#59000000"
                border.color: "#b3ffffff"
                border.width: 1
            }
            Rectangle {
                width: Math.max(6, parent.width * Math.max(0.03, Math.min(1, root.progress)))
                height: parent.height
                radius: 4
                color: Theme.accent
                Behavior on width { NumberAnimation { duration: 220 } }
            }
        }

        Text {
            text: "正在加载资源… " + Math.round(Math.min(1, root.progress) * 100) + "%"
            color: "white"
            font.pixelSize: 12
            style: Text.Outline
            styleColor: "#d9000000"
            anchors.horizontalCenter: parent.horizontalCenter
        }
    }
}
