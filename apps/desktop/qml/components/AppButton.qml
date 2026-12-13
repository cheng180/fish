import QtQuick
import FishDesktop 1.0

// 统一按钮：primary / ghost / danger 三种形态，带悬浮与按压反馈
Item {
    id: root
    property string text: ""
    property string variant: "primary"
    property int fontSize: 13
    signal clicked()

    implicitHeight: 40
    implicitWidth: label.implicitWidth + 40

    Rectangle {
        id: bg
        anchors.fill: parent
        radius: Theme.radiusSmall
        border.width: root.variant === "ghost" ? 1 : 0
        border.color: root.variant === "ghost"
                      ? (mouse.hovered ? Theme.outline : Theme.border)
                      : "transparent"
        color: {
            if (!root.enabled)
                return Qt.rgba(1, 1, 1, 0.06)
            if (root.variant === "primary")
                return mouse.hovered ? Qt.lighter(Theme.accent, 1.12) : Theme.accent
            if (root.variant === "danger")
                return mouse.hovered ? Qt.lighter(Theme.danger, 1.1) : Theme.danger
            return mouse.hovered ? Theme.surface2 : Qt.rgba(1, 1, 1, 0.04)
        }
        Behavior on color { ColorAnimation { duration: 120 } }

        scale: mouse.pressed ? 0.97 : 1.0
        Behavior on scale { NumberAnimation { duration: 90 } }
    }

    Text {
        id: label
        anchors.centerIn: parent
        text: root.text
        color: root.enabled
               ? (root.variant === "ghost" ? Theme.text : "white")
               : Theme.textMuted
        font.pixelSize: root.fontSize
        font.bold: root.variant !== "ghost"
    }

    MouseArea {
        id: mouse
        anchors.fill: parent
        hoverEnabled: true
        enabled: root.enabled
        cursorShape: Qt.PointingHandCursor
        onClicked: root.clicked()
    }
}
