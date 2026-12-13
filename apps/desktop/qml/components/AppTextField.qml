import QtQuick
import QtQuick.Controls
import FishDesktop 1.0

// 统一输入框：聚焦时描边高亮 + 颜色过渡
TextField {
    id: root

    color: Theme.text
    placeholderTextColor: Theme.textMuted
    font.pixelSize: Theme.fontBody
    leftPadding: 12
    rightPadding: 12
    implicitHeight: 38

    background: Rectangle {
        radius: Theme.radiusSmall
        color: Theme.bg1
        border.width: root.activeFocus ? 1.5 : 1
        border.color: root.activeFocus ? Theme.outline : Theme.border
        Behavior on border.color { ColorAnimation { duration: 120 } }
    }
}
