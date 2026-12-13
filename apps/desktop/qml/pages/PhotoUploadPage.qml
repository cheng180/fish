import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Dialogs
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal jobStarted(string jobId)
    signal openJob(string jobId)

    Component.onCompleted: {
        Backend.listFarms(1, 60, "")
        Backend.listJobs(1, 20, "", "")
    }

    property var selectedFiles: []

    // 只看照片任务，最多 15 条
    function recentJobs() {
        var out = []
        if (!Backend.jobs) return out
        for (var i = 0; i < Backend.jobs.length && out.length < 15; ++i) {
            if (Backend.jobs[i].mediaType === "PHOTO") out.push(Backend.jobs[i])
        }
        return out
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: Theme.pagePadding
        spacing: Theme.gap

        PageHeader {
            Layout.fillWidth: true
            title: "照片工作台"
            subtitle: "上传单图 / 多图 / ZIP，逐张识别鱼种与数量"
            badge: "一次 ≤ 50 个文件"
        }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: Theme.gap

            GlassCard {
                Layout.fillWidth: true
                Layout.preferredWidth: 600
                Layout.fillHeight: true

                ColumnLayout {
                    id: phForm
                    anchors.fill: parent
                    anchors.margins: 26
                    spacing: 14

                    Text {
                        text: "挂靠养殖场（可选）"
                        color: Theme.textMuted
                        font.pixelSize: Theme.fontCaption
                    }
                    ComboBox {
                        id: farmBox
                        Layout.fillWidth: true
                        model: Backend.farms
                        textRole: "name"
                        currentIndex: -1
                        background: Rectangle {
                            color: Theme.bg1
                            radius: Theme.radiusSmall
                            border.color: Theme.border
                        }
                        contentItem: Text {
                            text: farmBox.currentIndex >= 0
                                  ? Backend.farms[farmBox.currentIndex].name
                                  : "不挂靠养殖场"
                            color: Theme.text
                            verticalAlignment: Text.AlignVCenter
                            leftPadding: 10
                        }
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                        Layout.minimumHeight: 180
                        radius: Theme.radius
                        color: Qt.rgba(0.06, 0.13, 0.22, 0.75)
                        border.color: dropHover.hovered ? Theme.accent : Theme.border
                        border.width: dropHover.hovered ? 2 : 1

                        Column {
                            anchors.centerIn: parent
                            spacing: 10
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: "🖼"
                                font.pixelSize: 34
                                opacity: 0.85
                            }
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: root.selectedFiles.length > 0
                                      ? ("已选 " + root.selectedFiles.length + " 个文件")
                                      : "点击选择图片或 ZIP"
                                color: root.selectedFiles.length > 0 ? Theme.accent2 : Theme.text
                                font.pixelSize: 15
                                font.bold: true
                            }
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: "jpg / png / webp / zip，一次 ≤ 50 个文件"
                                color: Theme.textMuted
                                font.pixelSize: Theme.fontCaption
                            }
                        }
                        MouseArea {
                            id: dropHover
                            anchors.fill: parent
                            hoverEnabled: true
                            cursorShape: Qt.PointingHandCursor
                            onClicked: photoDialog.open()
                        }
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        height: 46
                        radius: Theme.radiusSmall
                        color: Theme.accent
                        opacity: root.selectedFiles.length > 0 ? 1 : 0.5
                        Text {
                            anchors.centerIn: parent
                            text: "上传并分析"
                            color: "white"
                            font.pixelSize: 15
                            font.bold: true
                        }
                        MouseArea {
                            anchors.fill: parent
                            cursorShape: Qt.PointingHandCursor
                            enabled: root.selectedFiles.length > 0
                            onClicked: {
                                var fid = farmBox.currentIndex >= 0
                                        ? Backend.farms[farmBox.currentIndex].id : ""
                                var urls = []
                                for (var i = 0; i < root.selectedFiles.length; i++)
                                    urls.push(root.selectedFiles[i].toString())
                                Backend.uploadPhotoAnalysis(urls, fid)
                            }
                        }
                    }
                }
            }

            // —— 右：最近任务与进度 ——
            GlassCard {
                Layout.preferredWidth: 360
                Layout.fillHeight: true

                ColumnLayout {
                    anchors.fill: parent
                    anchors.margins: 18
                    spacing: 10

                    RowLayout {
                        Layout.fillWidth: true
                        Text {
                            text: "最近的图片任务"
                            color: Theme.text
                            font.pixelSize: Theme.fontBody
                            font.bold: true
                        }
                        Item { Layout.fillWidth: true }
                        Text {
                            text: recentList.count
                            color: Theme.textMuted
                            font.pixelSize: Theme.fontCaption
                        }
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        height: 1
                        color: Theme.border
                        opacity: 0.5
                    }

                    ListView {
                        id: recentList
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                        clip: true
                        spacing: 8
                        model: root.recentJobs()

                        delegate: Rectangle {
                            width: recentList.width
                            height: 64
                            radius: Theme.radiusSmall
                            color: Qt.rgba(0.07, 0.15, 0.25, 0.85)
                            border.width: 1
                            border.color: rowHover.hovered ? Theme.outline : "transparent"

                            ColumnLayout {
                                anchors.fill: parent
                                anchors.leftMargin: 12
                                anchors.rightMargin: 12
                                anchors.topMargin: 9
                                anchors.bottomMargin: 9
                                spacing: 5

                                RowLayout {
                                    Layout.fillWidth: true
                                    Text {
                                        text: "ID " + (modelData.id || "").substring(0, 8)
                                        color: Theme.textMuted
                                        font.pixelSize: 10
                                    }
                                    Item { Layout.fillWidth: true }
                                    Text {
                                        text: modelData.status || ""
                                        color: Theme.statusColor(modelData.status)
                                        font.pixelSize: 10
                                        font.bold: true
                                    }
                                }

                                Rectangle {
                                    Layout.fillWidth: true
                                    height: 6
                                    radius: 3
                                    color: Theme.bg0
                                    border.color: Theme.border
                                    border.width: 1

                                    Rectangle {
                                        width: parent.width * Math.min(1, Math.max(0.02,
                                               (modelData.progress || 0) / 100))
                                        height: parent.height
                                        radius: 3
                                        color: Theme.statusColor(modelData.status)
                                    }
                                }

                                Text {
                                    text: (modelData.createdAt || "").substring(0, 16).replace("T", " ")
                                    color: Theme.textMuted
                                    font.pixelSize: 9
                                }
                            }

                            MouseArea {
                                id: rowHover
                                anchors.fill: parent
                                hoverEnabled: true
                                cursorShape: Qt.PointingHandCursor
                                onClicked: root.openJob(modelData.id)
                            }
                        }
                    }

                    Column {
                        Layout.fillWidth: true
                        Layout.alignment: Qt.AlignHCenter
                        visible: recentList.count === 0
                        spacing: 8
                        Text {
                            anchors.horizontalCenter: parent.horizontalCenter
                            text: "🖼"
                            font.pixelSize: 30
                            opacity: 0.7
                        }
                        Text {
                            anchors.horizontalCenter: parent.horizontalCenter
                            text: "还没有图片任务"
                            color: Theme.textMuted
                            font.pixelSize: Theme.fontCaption
                        }
                        Text {
                            anchors.horizontalCenter: parent.horizontalCenter
                            text: "上传后进度会显示在这里"
                            color: Theme.textMuted
                            font.pixelSize: 10
                            opacity: 0.8
                        }
                    }
                }
            }
        }
    }

    FileDialog {
        id: photoDialog
        title: "选择图片或 ZIP"
        fileMode: FileDialog.OpenFiles
        nameFilters: ["图片/压缩包 (*.jpg *.jpeg *.png *.webp *.zip)"]
        onAccepted: {
            // 转成纯字符串列表（QUrl 直接传给 C++ 会丢值）
            var arr = []
            for (var i = 0; i < photoDialog.selectedFiles.length; i++)
                arr.push(photoDialog.selectedFiles[i].toString())
            root.selectedFiles = arr
        }
    }

    Connections {
        target: Backend
        function onUploadedPhotos(resp) { if (resp.job) root.jobStarted(resp.job.id) }
    }
}
