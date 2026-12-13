import QtQuick
import QtQuick.Controls
import FishDesktop 1.0
import "components"

// 启动 Splash：鱼形 Logo + 海浪气泡 + 预加载进度。
// 根节点是 Item，由 C++ 用独立的 QQuickView 承载。
// 不能写成 Window 并嵌在 ApplicationWindow 里——父窗 visible:false 时
// 子窗口的 visible 会被压成 false，Splash 永远不显示。
Item {
    id: root
    width: 460
    height: 340

    property real progress: 0.05

    Rectangle {
        anchors.fill: parent
        gradient: Gradient {
            GradientStop { position: 0; color: Theme.bg0 }
            GradientStop { position: 1; color: Theme.bg2 }
        }

        Bubbles {
            anchors.fill: parent
            count: 10
        }

        Column {
            anchors.centerIn: parent
            spacing: 14

            Image {
                source: "qrc:/assets/app.png"
                width: 96
                height: 96
                anchors.horizontalCenter: parent.horizontalCenter
            }

            Text {
                text: "Fish Vision"
                color: Theme.text
                font.pixelSize: 30
                font.bold: true
                anchors.horizontalCenter: parent.horizontalCenter
            }

            Text {
                text: "养殖鱼类视频 / 照片智能识别与分析"
                color: Theme.textMuted
                font.pixelSize: 13
                anchors.horizontalCenter: parent.horizontalCenter
            }

            Item {
                width: 280
                height: 8
                anchors.horizontalCenter: parent.horizontalCenter

                Rectangle {
                    anchors.fill: parent
                    radius: 4
                    color: Theme.bg1
                    border.color: Theme.border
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
                text: "正在加载海洋场景… " + Math.round(Math.min(1, root.progress) * 100) + "%"
                color: Theme.textMuted
                font.pixelSize: 12
                anchors.horizontalCenter: parent.horizontalCenter
            }
        }
    }
}
