import QtQuick
import QtQuick.Shapes
import FishDesktop 1.0

// 页面海洋背景：深色渐变 + 缓慢波动光带 + 上升气泡
Item {
    id: root

    Rectangle {
        anchors.fill: parent
        gradient: Gradient {
            GradientStop { position: 0; color: Theme.bg0 }
            GradientStop { position: 0.55; color: Theme.bg1 }
            GradientStop { position: 1; color: "#0c1c33" }
        }
    }

    // 底部柔光
    Rectangle {
        anchors.bottom: parent.bottom
        anchors.horizontalCenter: parent.horizontalCenter
        width: parent.width * 0.9
        height: parent.height * 0.5
        radius: width / 2
        gradient: Gradient {
            GradientStop { position: 0; color: "transparent" }
            GradientStop { position: 1; color: Qt.rgba(0.18, 0.55, 0.78, 0.18) }
        }
    }

    Bubbles {
        anchors.fill: parent
        count: root.width > 1100 ? 16 : 10
    }
}
