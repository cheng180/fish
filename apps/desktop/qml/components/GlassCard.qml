import QtQuick
import FishDesktop 1.0

// 深色玻璃拟态卡片：圆角 + 半透明面 + 细边框 + 顶部高光
Rectangle {
    id: card
    radius: Theme.radius
    color: Qt.rgba(0.07, 0.14, 0.24, 0.72)
    border.color: Theme.border
    border.width: 1

    property real elevation: 1.0

    // 顶部高光
    Rectangle {
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.top: parent.top
        height: 1
        radius: Theme.radius
        color: Qt.rgba(0.44, 0.76, 0.96, 0.28)
    }

    layer.enabled: true
    layer.effect: null
}
