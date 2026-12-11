import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Dialogs
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal jobStarted(string jobId)

    Component.onCompleted: Backend.listFarms(1, 60, "")

    ColumnLayout {
        anchors.centerIn: parent
        width: 560
        spacing: 20

        Text {
            text: "视频工作台"
            color: Theme.text
            font.pixelSize: 26
            font.bold: true
        }
        Text {
            text: "上传养殖场视频，发起智能识别分析"
            color: Theme.textMuted
            font.pixelSize: 14
        }

        GlassCard {
            Layout.fillWidth: true
            implicitHeight: upForm.implicitHeight + 52
            ColumnLayout {
                id: upForm
                anchors.fill: parent
                anchors.margins: 26
                spacing: 14

                Text { text: "挂靠养殖场（可选）"; color: Theme.textMuted; font.pixelSize: 12 }
                ComboBox {
                    id: farmBox
                    Layout.fillWidth: true
                    model: Backend.farms
                    textRole: "name"
                    currentIndex: -1
                    background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
                    contentItem: Text { text: farmBox.currentIndex >= 0 ? Backend.farms[farmBox.currentIndex].name : "不挂靠养殖场"; color: Theme.text; verticalAlignment: Text.AlignVCenter; leftPadding: 10 }
                }

                // 文件选择区
                Rectangle {
                    Layout.fillWidth: true
                    height: 120
                    radius: 12
                    color: Theme.bg1
                    border.color: Theme.border
                    border.width: 1
                    Column {
                        anchors.centerIn: parent
                        spacing: 8
                        Text {
                            anchors.horizontalCenter: parent.horizontalCenter
                            text: selectedVideo ? selectedVideoName : "点击选择视频文件"
                            color: selectedVideo ? Theme.accent2 : Theme.textMuted
                            font.pixelSize: 14
                            elide: Text.ElideMiddle
                            width: 480
                            horizontalAlignment: Text.AlignHCenter
                        }
                        Text {
                            anchors.horizontalCenter: parent.horizontalCenter
                            text: "mp4 / mov / avi 等，单文件 ≤ 25MB"
                            color: Theme.textMuted
                            font.pixelSize: 11
                        }
                    }
                    MouseArea {
                        anchors.fill: parent
                        cursorShape: Qt.PointingHandCursor
                        onClicked: videoDialog.open()
                    }
                }

                Rectangle {
                    Layout.fillWidth: true
                    height: 46
                    radius: 10
                    color: Theme.accent
                    opacity: selectedVideo ? 1 : 0.5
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
                        enabled: selectedVideo
                        onClicked: {
                            var fid = farmBox.currentIndex >= 0 ? Backend.farms[farmBox.currentIndex].id : ""
                            Backend.uploadVideo(selectedVideo, fid)
                        }
                    }
                }
            }
        }
    }

    property string selectedVideo: ""
    property string selectedVideoName: ""

    FileDialog {
        id: videoDialog
        title: "选择视频文件"
        fileMode: FileDialog.OpenFile
        nameFilters: ["视频 (*.mp4 *.mov *.avi *.mkv *.webm)"]
        onAccepted: {
            selectedVideo = videoDialog.selectedFile
            selectedVideoName = selectedVideo.substring(selectedVideo.lastIndexOf("/") + 1)
        }
    }

    Connections {
        target: Backend
        function onUploadedVideo(asset) { Backend.createAnalysisJob(asset.id, "") }
        function onJobCreated(job) { root.jobStarted(job.id) }
    }
}
