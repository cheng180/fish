import QtQuick
import QtQuick.Layouts
import FishDesktop 1.0

// 统一页头：标题 + 可选徽标 + 副标题。
// 注意：这里不能把默认属性 alias 给操作区——否则本文件内部声明的子元素
// 也会被塞进操作区，布局会错。操作按钮请放在页头同级（RowLayout 里）。
Item {
    id: root
    property string title: ""
    property string subtitle: ""
    property string badge: ""
    property color badgeColor: Theme.accent

    implicitHeight: 64
    width: parent ? parent.width : 0

    Column {
        id: textCol
        anchors.left: parent.left
        anchors.verticalCenter: parent.verticalCenter
        spacing: 6

        Row {
            spacing: 10

            Text {
                text: root.title
                color: Theme.text
                font.pixelSize: 24
                font.bold: true
            }

            Rectangle {
                visible: root.badge !== ""
                anchors.verticalCenter: parent.verticalCenter
                width: badgeText.implicitWidth + 18
                height: 20
                radius: 10
                color: Qt.rgba(root.badgeColor.r, root.badgeColor.g, root.badgeColor.b, 0.18)
                border.color: Qt.rgba(root.badgeColor.r, root.badgeColor.g, root.badgeColor.b, 0.55)

                Text {
                    id: badgeText
                    anchors.centerIn: parent
                    text: root.badge
                    color: root.badgeColor
                    font.pixelSize: 11
                    font.bold: true
                }
            }
        }

        Text {
            visible: root.subtitle !== ""
            text: root.subtitle
            color: Theme.textMuted
            font.pixelSize: Theme.fontBody
        }
    }

    // 页头下沿的细分隔线，把标题区和内容区分开
    Rectangle {
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: parent.bottom
        height: 1
        color: Theme.border
        opacity: 0.45
    }
}
