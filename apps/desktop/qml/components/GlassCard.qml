import QtQuick
import FishDesktop 1.0

// 深色玻璃拟态卡片：渐变卡面 + 细边框 + 顶部高光 + 底部投影线
Rectangle {
    id: card
    radius: Theme.radius
    color: "transparent"

    gradient: Gradient {
        GradientStop { position: 0.0; color: Theme.glassTop }
        GradientStop { position: 1.0; color: Theme.glassBottom }
    }

    property real elevation: 1.0
    /// 悬浮时加一层高亮描边（卡片本身交互由使用方负责）
    property bool hovered: false

    border.width: 1
    border.color: hovered ? Theme.outline : Theme.border

    // 顶部高光
    Rectangle {
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.top: parent.top
        anchors.margins: 1
        height: 1
        radius: Theme.radius
        color: Qt.rgba(0.54, 0.82, 1.0, 0.35)
    }

    // 底部投影线，让卡片有"浮起来"的感觉
    Rectangle {
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: parent.bottom
        anchors.leftMargin: 10
        anchors.rightMargin: 10
        height: 1
        color: Qt.rgba(0, 0, 0, 0.25)
        visible: card.elevation > 0
    }
}
