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

    property string selectedVideo: ""
    property string selectedVideoName: ""

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: Theme.pagePadding
        spacing: Theme.gap

        PageHeader {
            Layout.fillWidth: true
            title: "视频工作台"
            subtitle: "上传养殖场视频，发起智能识别分析"
            badge: "单文件 ≤ 25MB"
        }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: Theme.gap

            // —— 左：上传表单 ——
            GlassCard {
                Layout.fillWidth: true
                Layout.preferredWidth: 620
                Layout.fillHeight: true

                ColumnLayout {
                    id: upForm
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

                    // 文件选择区
                    Rectangle {
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                        Layout.minimumHeight: 170
                        radius: Theme.radius
                        color: Qt.rgba(0.06, 0.13, 0.22, 0.75)
                        border.color: dropHover.hovered ? Theme.accent : Theme.border
                        border.width: dropHover.hovered ? 2 : 1

                        Column {
                            anchors.centerIn: parent
                            spacing: 10
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: "🎬"
                                font.pixelSize: 34
                                opacity: 0.85
                            }
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: root.selectedVideo ? root.selectedVideoName : "点击选择视频文件"
                                color: root.selectedVideo ? Theme.accent2 : Theme.text
                                font.pixelSize: 15
                                font.bold: true
                                elide: Text.ElideMiddle
                                width: 460
                                horizontalAlignment: Text.AlignHCenter
                            }
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: "mp4 / mov / avi / mkv / webm，单文件 ≤ 25MB"
                                color: Theme.textMuted
                                font.pixelSize: Theme.fontCaption
                            }
                        }
                        MouseArea {
                            id: dropHover
                            anchors.fill: parent
                            hoverEnabled: true
                            cursorShape: Qt.PointingHandCursor
                            onClicked: videoDialog.open()
                        }
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        height: 46
                        radius: Theme.radiusSmall
                        color: Theme.accent
                        opacity: root.selectedVideo ? 1 : 0.5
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
                            enabled: root.selectedVideo
                            onClicked: {
                                var fid = farmBox.currentIndex >= 0
                                        ? Backend.farms[farmBox.currentIndex].id : ""
                                Backend.uploadVideo(root.selectedVideo, fid)
                            }
                        }
                    }
                }
            }

            // —— 右：说明 ——
            ColumnLayout {
                Layout.preferredWidth: 320
                Layout.fillHeight: true
                spacing: Theme.gap

                GlassCard {
                    Layout.fillWidth: true
                    implicitHeight: tips.implicitHeight + 40

                    ColumnLayout {
                        id: tips
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 10

                        Text {
                            text: "支持格式"
                            color: Theme.text
                            font.pixelSize: Theme.fontBody
                            font.bold: true
                        }
                        Repeater {
                            model: ["mp4 / mov / avi / mkv / webm", "单文件不超过 25MB", "建议画面稳定、光照均匀"]
                            delegate: RowLayout {
                                spacing: 8
                                Rectangle {
                                    width: 5; height: 5; radius: 3
                                    color: Theme.teal
                                    Layout.alignment: Qt.AlignVCenter
                                }
                                Text {
                                    text: modelData
                                    color: Theme.textMuted
                                    font.pixelSize: Theme.fontCaption
                                    Layout.fillWidth: true
                                    wrapMode: Text.WordWrap
                                }
                            }
                        }
                    }
                }

                GlassCard {
                    Layout.fillWidth: true
                    implicitHeight: steps.implicitHeight + 40

                    ColumnLayout {
                        id: steps
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 10

                        Text {
                            text: "分析流程"
                            color: Theme.text
                            font.pixelSize: Theme.fontBody
                            font.bold: true
                        }
                        Repeater {
                            model: [
                                ["1", "上传视频", "视频转存到服务端"],
                                ["2", "智能分析", "活鱼识别 / 分割 / 计数"],
                                ["3", "查看结果", "报告与结果视频回放"]
                            ]
                            delegate: RowLayout {
                                spacing: 10
                                Rectangle {
                                    width: 20; height: 20; radius: 10
                                    color: Theme.accentSoft
                                    border.color: Theme.outline
                                    Layout.alignment: Qt.AlignTop
                                    Text {
                                        anchors.centerIn: parent
                                        text: modelData[0]
                                        color: Theme.accent2
                                        font.pixelSize: 11
                                        font.bold: true
                                    }
                                }
                                ColumnLayout {
                                    Layout.fillWidth: true
                                    spacing: 1
                                    Text {
                                        text: modelData[1]
                                        color: Theme.text
                                        font.pixelSize: Theme.fontCaption
                                        font.bold: true
                                    }
                                    Text {
                                        text: modelData[2]
                                        color: Theme.textMuted
                                        font.pixelSize: 10
                                        wrapMode: Text.WordWrap
                                        Layout.fillWidth: true
                                    }
                                }
                            }
                        }
                    }
                }

                Item { Layout.fillHeight: true }
            }
        }
    }

    FileDialog {
        id: videoDialog
        title: "选择视频文件"
        fileMode: FileDialog.OpenFile
        nameFilters: ["视频 (*.mp4 *.mov *.avi *.mkv *.webm)"]
        onAccepted: {
            root.selectedVideo = videoDialog.selectedFile
            root.selectedVideoName = root.selectedVideo.substring(root.selectedVideo.lastIndexOf("/") + 1)
        }
    }

    Connections {
        target: Backend
        function onUploadedVideo(asset) { Backend.createAnalysisJob(asset.id, "") }
        function onJobCreated(job) { root.jobStarted(job.id) }
    }
}
