import QtQuick
import FishDesktop 1.0

Rectangle {
    id: toast
    width: 0
    height: 0
    visible: false
    opacity: 0
    color: Theme.surface2
    radius: Theme.radiusSmall
    border.color: Theme.danger
    border.width: 1

    function show(msg) {
        label.text = msg
        width = Math.min(Math.max(label.implicitWidth + 48, 220), 560)
        height = label.implicitHeight + 30
        opacity = 1
        visible = true
        hideTimer.restart()
    }

    Text {
        id: label
        anchors.centerIn: parent
        width: parent.width - 40
        color: Theme.text
        wrapMode: Text.WordWrap
        horizontalAlignment: Text.AlignHCenter
        font.pixelSize: 14
    }

    Timer {
        id: hideTimer
        interval: 4200
        onTriggered: opacity = 0
    }

    Behavior on opacity {
        NumberAnimation { duration: 220 }
    }
    onOpacityChanged: if (opacity === 0) visible = false
}
