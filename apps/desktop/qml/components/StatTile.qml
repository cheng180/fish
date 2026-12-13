import QtQuick
import FishDesktop 1.0

// 数据小方块：用于页头下方的关键指标行
Item {
    id: root
    property string label: ""
    property string value: "—"
    property color accent: Theme.accent
    property string hint: ""

    implicitHeight: 74
    implicitWidth: 150

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusSmall
        color: Qt.rgba(root.accent.r, root.accent.g, root.accent.b, 0.10)
        border.color: Qt.rgba(root.accent.r, root.accent.g, root.accent.b, 0.35)
        border.width: 1

        // 左侧强调竖条
        Rectangle {
            anchors.left: parent.left
            anchors.top: parent.top
            anchors.bottom: parent.bottom
            anchors.margins: 8
            width: 3
            radius: 2
            color: root.accent
        }

        Column {
            anchors.left: parent.left
            anchors.leftMargin: 20
            anchors.right: parent.right
            anchors.rightMargin: 12
            anchors.verticalCenter: parent.verticalCenter
            spacing: 2

            Text {
                text: root.value
                color: Theme.text
                font.pixelSize: 22
                font.bold: true
                elide: Text.ElideRight
                width: parent.width
            }
            Text {
                text: root.label
                color: Theme.textMuted
                font.pixelSize: Theme.fontCaption
                elide: Text.ElideRight
                width: parent.width
            }
            Text {
                visible: root.hint !== ""
                text: root.hint
                color: root.accent
                font.pixelSize: 10
                elide: Text.ElideRight
                width: parent.width
            }
        }
    }
}
