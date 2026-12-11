import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal openAnalysis(string jobId)
    signal openDetail(string jobId)

    Component.onCompleted: refresh()

    function refresh() { Backend.listJobs(1, 60, "", "") }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 26
        spacing: 16

        RowLayout {
            Layout.fillWidth: true
            Column {
                Layout.fillWidth: true
                Text { text: "任务"; color: Theme.text; font.pixelSize: 24; font.bold: true }
                Text { text: "视频 / 照片分析任务与结果"; color: Theme.textMuted; font.pixelSize: 13 }
            }
            Rectangle {
                height: 36; width: refText.implicitWidth + 28; radius: 9; color: Theme.surface2; border.color: Theme.border
                Text { id: refText; anchors.centerIn: parent; text: "刷新"; color: Theme.text; font.pixelSize: 13 }
                MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: refresh() }
            }
        }

        ListView {
            id: list
            Layout.fillWidth: true
            Layout.fillHeight: true
            clip: true
            model: Backend.jobs
            spacing: 10
            delegate: Rectangle {
                width: list.width
                height: 64
                radius: 10
                color: Theme.surface
                border.color: Theme.border
                Row {
                    anchors.fill: parent
                    anchors.margins: 16
                    spacing: 16
                    Rectangle {
                        width: 10; height: 10; radius: 5
                        color: Theme.statusColor(modelData.status)
                        anchors.verticalCenter: parent.verticalCenter
                    }
                    Text {
                        text: (modelData.mediaType === "PHOTO" ? "照片" : "视频") + " 任务"
                        color: Theme.text
                        font.pixelSize: 15
                        font.bold: true
                        anchors.verticalCenter: parent.verticalCenter
                        width: 120
                    }
                    Text {
                        text: modelData.status || ""
                        color: Theme.statusColor(modelData.status)
                        font.pixelSize: 13
                        anchors.verticalCenter: parent.verticalCenter
                        width: 110
                    }
                    Text {
                        text: (modelData.status === "RUNNING" || modelData.status === "QUEUED" || modelData.status === "CREATED") ? (Math.round(modelData.progress || 0) + "%") : ""
                        color: Theme.accent2
                        font.pixelSize: 13
                        anchors.verticalCenter: parent.verticalCenter
                        width: 60
                    }
                    Text {
                        text: "ID " + (modelData.id || "").substring(0, 8)
                        color: Theme.textMuted
                        font.pixelSize: 12
                        anchors.verticalCenter: parent.verticalCenter
                    }
                    Item { width: 1; height: 1; anchors.verticalCenter: parent.verticalCenter }
                    Text {
                        text: (modelData.createdAt || "").substring(0, 16).replace("T", " ")
                        color: Theme.textMuted
                        font.pixelSize: 12
                        anchors.verticalCenter: parent.verticalCenter
                    }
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
                    onClicked: {
                        var s = modelData.status
                        if (s === "CREATED" || s === "QUEUED" || s === "RUNNING")
                            root.openAnalysis(modelData.id)
                        else
                            root.openDetail(modelData.id)
                    }
                }
            }
        }

        Text {
            Layout.fillWidth: true
            visible: list.count === 0
            text: "暂无任务，去工作台上传视频或照片吧"
            color: Theme.textMuted
            horizontalAlignment: Text.AlignHCenter
            font.pixelSize: 14
        }
    }
}
