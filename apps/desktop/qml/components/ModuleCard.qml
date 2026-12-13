import QtQuick
import FishDesktop 1.0

// 首页启动器模块入口卡：图标 + 编号 + 标题 + 说明 + 能力点
Item {
    id: root
    property string icon: ""
    property string title: ""
    property string subtitle: ""
    property string desc: ""
    property var bullets: []
    property color accent: Theme.accent
    signal clicked()

    Rectangle {
        id: bg
        anchors.fill: parent
        radius: Theme.radius
        border.color: hover.hovered ? root.accent : Theme.border
        border.width: hover.hovered ? 1.5 : 1

        gradient: Gradient {
            GradientStop {
                position: 0.0
                color: Qt.rgba(root.accent.r, root.accent.g, root.accent.b, hover.hovered ? 0.30 : 0.22)
            }
            GradientStop { position: 0.55; color: Qt.rgba(0.05, 0.11, 0.19, 0.90) }
            GradientStop { position: 1.0; color: Qt.rgba(0.03, 0.08, 0.14, 0.95) }
        }

        // 顶部色带
        Rectangle {
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.top: parent.top
            anchors.margins: 1
            height: 3
            radius: Theme.radius
            gradient: Gradient {
                GradientStop { position: 0; color: root.accent }
                GradientStop { position: 1; color: "transparent" }
            }
        }

        // 右上角的柔光
        Rectangle {
            width: 120
            height: 120
            radius: 60
            color: Qt.rgba(root.accent.r, root.accent.g, root.accent.b, 0.10)
            anchors.right: parent.right
            anchors.top: parent.top
            anchors.rightMargin: -40
            anchors.topMargin: -40
        }

        // 图标底座
        Rectangle {
            id: iconBadge
            width: 46
            height: 46
            radius: 12
            color: Qt.rgba(root.accent.r, root.accent.g, root.accent.b, 0.18)
            border.color: Qt.rgba(root.accent.r, root.accent.g, root.accent.b, 0.55)
            border.width: 1
            anchors.left: parent.left
            anchors.top: parent.top
            anchors.margins: 20

            Text {
                anchors.centerIn: parent
                text: root.icon
                font.pixelSize: 22
            }
        }

        Text {
            anchors.right: parent.right
            anchors.top: parent.top
            anchors.margins: 20
            text: root.subtitle
            color: root.accent
            font.pixelSize: 10
            font.letterSpacing: 2
            font.bold: true
        }

        Column {
            id: body
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.top: iconBadge.bottom
            anchors.leftMargin: 20
            anchors.rightMargin: 20
            anchors.topMargin: 14
            spacing: 8

            Text {
                text: root.title
                color: Theme.text
                font.pixelSize: 20
                font.bold: true
            }

            Text {
                text: root.desc
                color: Theme.textMuted
                font.pixelSize: Theme.fontBody
                wrapMode: Text.WordWrap
                width: parent.width
            }

            Column {
                spacing: 4
                width: parent.width

                Repeater {
                    model: root.bullets
                    delegate: Row {
                        spacing: 7
                        Rectangle {
                            width: 4
                            height: 4
                            radius: 2
                            color: root.accent
                            anchors.verticalCenter: parent.verticalCenter
                        }
                        Text {
                            text: modelData
                            color: Theme.textMuted
                            font.pixelSize: Theme.fontCaption
                            anchors.verticalCenter: parent.verticalCenter
                        }
                    }
                }
            }
        }

        Text {
            anchors.left: parent.left
            anchors.bottom: parent.bottom
            anchors.leftMargin: 20
            anchors.bottomMargin: 16
            text: "进入  →"
            color: Theme.accent2
            font.pixelSize: 13
            opacity: hover.hovered ? 1 : 0.65
        }
    }

    MouseArea {
        id: hover
        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: root.clicked()
    }

    scale: hover.hovered ? 1.025 : 1.0
    Behavior on scale {
        NumberAnimation { duration: 120 }
    }
}
