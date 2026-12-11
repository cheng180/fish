import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal openDetail(string jobId)

    Component.onCompleted: refresh()

    function refresh() { Backend.listReports(1, 60, searchField.text, "", "") }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 26
        spacing: 16

        RowLayout {
            Layout.fillWidth: true
            spacing: 14
            Column {
                Layout.fillWidth: true
                Text { text: "报告中心"; color: Theme.text; font.pixelSize: 24; font.bold: true }
                Text { text: "历史分析报告归档与查询"; color: Theme.textMuted; font.pixelSize: 13 }
            }
            TextField {
                id: searchField
                width: 220
                placeholderText: "关键词搜索"
                color: Theme.text
                placeholderTextColor: Theme.textMuted
                background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
                onAccepted: refresh()
            }
            Rectangle {
                height: 36; width: 60; radius: 9; color: Theme.surface2; border.color: Theme.border
                Text { anchors.centerIn: parent; text: "查询"; color: Theme.text; font.pixelSize: 13 }
                MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: refresh() }
            }
        }

        ListView {
            id: list
            Layout.fillWidth: true
            Layout.fillHeight: true
            clip: true
            model: Backend.reports
            spacing: 10
            delegate: Rectangle {
                width: list.width
                height: 68
                radius: 10
                color: Theme.surface
                border.color: Theme.border
                Row {
                    anchors.fill: parent
                    anchors.margins: 16
                    spacing: 16
                    Text {
                        text: modelData.fileName || ""
                        color: Theme.text
                        font.pixelSize: 14
                        font.bold: true
                        elide: Text.ElideRight
                        width: 260
                        anchors.verticalCenter: parent.verticalCenter
                    }
                    Text {
                        text: modelData.farmName || "未挂靠养殖场"
                        color: Theme.textMuted
                        font.pixelSize: 12
                        anchors.verticalCenter: parent.verticalCenter
                        width: 140
                    }
                    Text {
                        text: modelData.mediaType === "PHOTO" ? "照片" : "视频"
                        color: Theme.textMuted
                        font.pixelSize: 12
                        anchors.verticalCenter: parent.verticalCenter
                        width: 60
                    }
                    Text {
                        text: "平均单帧 " + (modelData.averageFishPerFrame !== undefined ? Number(modelData.averageFishPerFrame).toFixed(1) : "-")
                        color: Theme.accent2
                        font.pixelSize: 12
                        anchors.verticalCenter: parent.verticalCenter
                        width: 110
                    }
                    Text {
                        text: (modelData.createdAt || "").substring(0, 16).replace("T", " ")
                        color: Theme.textMuted
                        font.pixelSize: 12
                        anchors.verticalCenter: parent.verticalCenter
                    }
                    Item { width: 1; height: 1 }
                    Text {
                        text: "→"
                        color: Theme.accent2
                        font.pixelSize: 18
                        anchors.verticalCenter: parent.verticalCenter
                        anchors.right: parent.right
                    }
                }
                MouseArea {
                    anchors.fill: parent
                    cursorShape: Qt.PointingHandCursor
                    onClicked: root.openDetail(modelData.jobId)
                }
            }
        }

        Text {
            Layout.fillWidth: true
            visible: list.count === 0
            text: "暂无报告"
            color: Theme.textMuted
            horizontalAlignment: Text.AlignHCenter
            font.pixelSize: 14
        }
    }
}
