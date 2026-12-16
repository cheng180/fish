import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0

// 分析模型选择：「名称:版本」，默认选 isDefault，否则第一个
ColumnLayout {
    id: root
    property string modelVersion: ""
    property var modelValues: []
    property string usageHint: ""

    spacing: 6

    Component.onCompleted: {
        Backend.listModelVersions("segment")
        rebuild()
    }

    Connections {
        target: Backend
        function onModelVersionsChanged() { root.rebuild() }
    }

    function rebuild() {
        var arr = Backend.modelVersions
        var labels = []
        var values = []
        var defIdx = 0
        for (var i = 0; i < arr.length; i++) {
            var m = arr[i]
            var v = m.name + ":" + m.version
            values.push(v)
            labels.push((m.displayName || v) + (m.isDefault ? "（默认）" : "（实验）"))
            if (m.isDefault)
                defIdx = i
        }
        root.modelValues = values
        box.model = labels
        if (arr.length > 0) {
            box.currentIndex = defIdx
            root.modelVersion = values[defIdx]
        } else {
            box.currentIndex = -1
            root.modelVersion = ""
        }
    }

    Text {
        text: "分析模型"
        color: Theme.textMuted
        font.pixelSize: Theme.fontCaption
    }

    ComboBox {
        id: box
        Layout.fillWidth: true
        currentIndex: -1

        onCurrentIndexChanged: {
            root.modelVersion = currentIndex >= 0 && currentIndex < root.modelValues.length
                    ? root.modelValues[currentIndex] : ""
        }
        background: Rectangle {
            color: Theme.bg1
            radius: Theme.radiusSmall
            border.color: Theme.border
        }
        contentItem: Text {
            text: box.currentIndex >= 0 && box.currentIndex < root.modelValues.length
                  ? (box.model[box.currentIndex] || "") : "默认模型"
            color: Theme.text
            verticalAlignment: Text.AlignVCenter
            leftPadding: 10
            elide: Text.ElideRight
        }
    }

    Text {
        Layout.fillWidth: true
        visible: root.modelVersion.length > 0 && root.usageHint.length > 0
        text: root.usageHint + " " + root.modelVersion + " 处理；模型版本会写入任务和报告。"
        color: Theme.textMuted
        font.pixelSize: Theme.fontCaption
        wrapMode: Text.WordWrap
    }
}
