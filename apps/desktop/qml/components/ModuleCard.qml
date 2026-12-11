import QtQuick
import FishDesktop 1.0

// 首页启动器模块入口卡
Item {
    id: root
    property string title: ""
    property string subtitle: ""
    property string desc: ""
    property color accent: Theme.accent
    signal clicked()

    Rectangle {
        id: bg
        anchors.fill: parent
        radius: Theme.radius
        color: Qt.rgba(0.07, 0.14, 0.24, 0.72)
        border.color: hover.hovered ? root.accent : Theme.border
        border.width: hover.hovered ? 1.5 : 1

        // 顶部色带
        Rectangle {
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.top: parent.top
            height: 4
            radius: Theme.radius
            gradient: Gradient {
                GradientStop { position: 0; color: root.accent }
                GradientStop { position: 1; color: "transparent" }
            }
        }

        Column {
            anchors.fill: parent
            anchors.margins: 22
            spacing: 10

            Text {
                text: root.subtitle
                color: root.accent
                font.pixelSize: 11
                font.letterSpacing: 2
                font.bold: true
            }
            Text {
                text: root.title
                color: Theme.text
                font.pixelSize: 22
                font.bold: true
            }
            Text {
                text: root.desc
                color: Theme.textMuted
                font.pixelSize: 13
                wrapMode: Text.WordWrap
                width: parent.width
            }
            Item { width: 1; height: 1 }  // spacer

            Text {
                text: "进入  →"
                color: Theme.accent2
                font.pixelSize: 13
                opacity: hover.hovered ? 1 : 0.6
            }
        }
    }

    MouseArea {
        id: hover
        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: root.clicked()
    }

    Behavior on scale {
        NumberAnimation { duration: 120 }
    }
    states: State {
        when: hover.hovered
        PropertyChanges { target: root; scale: 1.03 }
    }
}
