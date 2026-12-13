import QtQuick
import QtQuick.Layouts
import FishDesktop 1.0

// 指标行：左侧灰色标签 + 右侧值，用于「当前任务 / 本批次文件」这类面板
RowLayout {
    id: root
    property string label: ""
    property string value: "—"
    property color valueColor: Theme.text

    spacing: 8

    Text {
        text: root.label
        color: Theme.textMuted
        font.pixelSize: Theme.fontCaption
        Layout.alignment: Qt.AlignVCenter
    }
    Item { Layout.fillWidth: true }
    Text {
        text: root.value
        color: root.valueColor
        font.pixelSize: Theme.fontBody
        elide: Text.ElideRight
        horizontalAlignment: Text.AlignRight
        Layout.maximumWidth: 200
        Layout.alignment: Qt.AlignVCenter
    }
}
