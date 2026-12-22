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

    property string selectedVideo: ""
    property string selectedVideoName: ""
    property string jobId: ""
    property string videoId: ""
    property string farmName: ""
    readonly property var cur: Backend.currentJob
    // StackView.status 只能挂在 Item 上；放进 Timer 的绑定里会得到 false
    readonly property bool pageActive: StackView.status === StackView.Active

    function isTerminal(s) {
        return s === "SUCCEEDED" || s === "FAILED" || s === "CANCELLED"
    }

    // 供拖放（页面内拖放区或窗口级拖入）调用：选中一个合法视频文件
    function acceptDroppedVideo(url) {
        var p = String(url)
        if (!/\.(mp4|mov|avi|mkv|webm)$/i.test(p))
            return false
        root.selectedVideo = p
        root.selectedVideoName = p.substring(p.lastIndexOf("/") + 1)
        return true
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: Theme.pagePadding
        spacing: Theme.gap

        PageHeader {
            Layout.fillWidth: true
            title: "视频工作台"
            subtitle: "选择养殖场并上传池塘视频，系统排队交给模型服务分析"
            badge: "MP4 · MOV · AVI · MKV"
        }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: Theme.gap

            // —— 01 / 输入 ——
            GlassCard {
                Layout.fillWidth: true
                Layout.preferredWidth: 600
                Layout.fillHeight: true

                ColumnLayout {
                    id: upForm
                    anchors.fill: parent
                    anchors.margins: 24
                    spacing: 12

                    Column {
                        spacing: 2
                        Text {
                            text: "01 / INPUT"
                            color: Theme.accent2
                            font.pixelSize: 10
                            font.letterSpacing: 1.6
                        }
                        Text {
                            text: "上传池塘视频"
                            color: Theme.text
                            font.pixelSize: Theme.fontSubtitle
                            font.bold: true
                        }
                    }

                    Text {
                        text: "归属养殖场"
                        color: Theme.textMuted
                        font.pixelSize: Theme.fontCaption
                    }
                    ComboBox {
                        id: farmBox
                        Layout.fillWidth: true
                        model: Backend.farms
                        textRole: "name"
                        currentIndex: -1
                        onCurrentIndexChanged: {
                            root.farmName = currentIndex >= 0 ? Backend.farms[currentIndex].name : ""
                        }
                        background: Rectangle {
                            color: Theme.bg1
                            radius: Theme.radiusSmall
                            border.color: Theme.border
                        }
                        contentItem: Text {
                            text: farmBox.currentIndex >= 0
                                  ? Backend.farms[farmBox.currentIndex].name
                                  : "不指定养殖场"
                            color: Theme.text
                            verticalAlignment: Text.AlignVCenter
                            leftPadding: 10
                        }
                    }

                    Text {
                        Layout.fillWidth: true
                        visible: Backend.farms && Backend.farms.length === 0
                        text: "还没有养殖场，先到「养殖场」新建一个，视频才能按农场归档。"
                        color: Theme.warning
                        font.pixelSize: Theme.fontCaption
                        wrapMode: Text.WordWrap
                    }

                    ModelSelector {
                        id: modelBox
                        Layout.fillWidth: true
                        usageHint: "任务将使用"
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                        Layout.minimumHeight: 170
                        radius: Theme.radius
                        color: Qt.rgba(0.06, 0.13, 0.22, 0.75)
                        border.color: (dropHover.hovered || videoDrop.containsDrag)
                                      ? Theme.accent : Theme.border
                        border.width: (dropHover.hovered || videoDrop.containsDrag) ? 2 : 1

                        Column {
                            anchors.centerIn: parent
                            spacing: 8
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: "↥"
                                color: Theme.accent2
                                font.pixelSize: 34
                            }
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: root.selectedVideo ? root.selectedVideoName : "选择视频文件"
                                color: root.selectedVideo ? Theme.accent2 : Theme.text
                                font.pixelSize: 15
                                font.bold: true
                                elide: Text.ElideMiddle
                                width: 440
                                horizontalAlignment: Text.AlignHCenter
                            }
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: "把视频拖到这里，或点击选择 · MP4 / MOV / AVI / MKV，单文件 ≤ 25MB"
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

                        // 从资源管理器拖入视频
                        DropArea {
                            id: videoDrop
                            anchors.fill: parent

                            onEntered: function(drag) { drag.acceptProposedAction() }

                            onDropped: function(drop) {
                                if (!drop.hasUrls || drop.urls.length === 0)
                                    return
                                if (root.acceptDroppedVideo(drop.urls[0].toString()))
                                    drop.acceptProposedAction()
                            }
                        }
                    }

                    AppButton {
                        Layout.fillWidth: true
                        Layout.preferredHeight: 46
                        text: "提交分析"
                        fontSize: 15
                        enabled: root.selectedVideo !== ""
                        onClicked: {
                            var fid = farmBox.currentIndex >= 0
                                    ? Backend.farms[farmBox.currentIndex].id : ""
                            root.farmName = farmBox.currentIndex >= 0
                                    ? Backend.farms[farmBox.currentIndex].name : ""
                            Backend.uploadVideo(root.selectedVideo, fid)
                        }
                    }

                    RowLayout {
                        Layout.fillWidth: true
                        spacing: 8
                        Text {
                            text: "照片工作台 →"
                            color: Theme.accent2
                            font.pixelSize: Theme.fontCaption
                        }
                        Text {
                            text: "单张 / 多张照片或 ZIP 可在照片工作台逐张检测"
                            color: Theme.textMuted
                            font.pixelSize: 10
                            Layout.fillWidth: true
                            elide: Text.ElideRight
                        }
                    }
                }
            }

            // —— 02 / 当前任务 ——
            GlassCard {
                Layout.preferredWidth: 360
                Layout.fillHeight: true

                ColumnLayout {
                    anchors.fill: parent
                    anchors.margins: 20
                    spacing: 8

                    RowLayout {
                        Layout.fillWidth: true

                        Column {
                            spacing: 2
                            Text {
                                text: "02 / PROCESSING"
                                color: Theme.accent2
                                font.pixelSize: 10
                                font.letterSpacing: 1.6
                            }
                            Text {
                                text: "当前任务"
                                color: Theme.text
                                font.pixelSize: Theme.fontSubtitle
                                font.bold: true
                            }
                        }

                        Item { Layout.fillWidth: true }

                        Rectangle {
                            visible: root.jobId !== ""
                            width: stText.implicitWidth + 18
                            height: 22
                            radius: 11
                            color: Qt.rgba(Theme.statusColor(root.cur.status).r,
                                           Theme.statusColor(root.cur.status).g,
                                           Theme.statusColor(root.cur.status).b, 0.16)
                            border.color: Qt.rgba(Theme.statusColor(root.cur.status).r,
                                                  Theme.statusColor(root.cur.status).g,
                                                  Theme.statusColor(root.cur.status).b, 0.5)
                            Text {
                                id: stText
                                anchors.centerIn: parent
                                text: root.cur.status || ""
                                color: Theme.statusColor(root.cur.status)
                                font.pixelSize: 10
                                font.bold: true
                            }
                        }
                    }

                    Rectangle { Layout.fillWidth: true; height: 1; color: Theme.border; opacity: 0.5 }

                    MetricRow { label: "养殖场"; value: root.farmName !== "" ? root.farmName : "—" }
                    MetricRow { label: "视频"; value: root.videoId !== "" ? root.videoId.substring(0, 8) : "—" }
                    MetricRow { label: "任务"; value: root.jobId !== "" ? root.jobId.substring(0, 8) : "—" }
                    MetricRow { label: "进度"; value: root.jobId !== "" ? (root.cur.progress || 0) + "%" : "—" }
                    MetricRow {
                        label: "阶段"
                        value: (root.cur.progressDetail && root.cur.progressDetail.stage)
                               ? root.cur.progressDetail.stage : "—"
                    }
                    MetricRow {
                        label: "attempt"
                        value: root.cur.attemptCount !== undefined ? ("" + root.cur.attemptCount) : "—"
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        Layout.topMargin: 4
                        height: 8
                        radius: 4
                        visible: root.jobId !== ""
                        color: Theme.bg0
                        border.color: Theme.border
                        border.width: 1
                        Rectangle {
                            width: parent.width * Math.min(1, Math.max(0.02,
                                   (root.cur.progress || 0) / 100))
                            height: parent.height
                            radius: 4
                            color: Theme.statusColor(root.cur.status)
                        }
                    }

                    Text {
                        Layout.fillWidth: true
                        visible: root.cur.failureMessage !== undefined && root.cur.failureMessage !== ""
                        text: (root.cur.failureCode || "") + " " + (root.cur.failureMessage || "")
                        color: Theme.danger
                        font.pixelSize: Theme.fontCaption
                        wrapMode: Text.WordWrap
                    }

                    Item { Layout.fillHeight: true }

                    Text {
                        Layout.fillWidth: true
                        visible: root.jobId === ""
                        text: "提交后，这里会显示任务状态、进度与阶段，每 2 秒刷新一次。"
                        color: Theme.textMuted
                        font.pixelSize: Theme.fontCaption
                        wrapMode: Text.WordWrap
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        height: 40
                        radius: Theme.radiusSmall
                        visible: root.jobId !== ""
                        color: Theme.accent
                        Text {
                            anchors.centerIn: parent
                            text: "查看任务详情与报告"
                            color: "white"
                            font.pixelSize: 13
                            font.bold: true
                        }
                        MouseArea {
                            anchors.fill: parent
                            cursorShape: Qt.PointingHandCursor
                            onClicked: root.openJob(root.jobId)
                        }
                    }

                    Text {
                        Layout.fillWidth: true
                        text: "没有 worker 领取时，任务会停在排队中。"
                        color: Theme.textMuted
                        font.pixelSize: 10
                        wrapMode: Text.WordWrap
                        opacity: 0.85
                    }
                }
            }
        }
    }

    Timer {
        interval: 2000
        repeat: true
        // 页面不在前台时停止轮询，避免覆盖其他页面的任务数据
        running: root.jobId !== "" && root.pageActive
                 && !(root.cur.id === root.jobId && root.isTerminal(root.cur.status))
        onTriggered: Backend.loadJob(root.jobId)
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
        function onUploadedVideo(asset) {
            root.videoId = asset.id
            Backend.createAnalysisJob(asset.id, modelBox.modelVersion)
        }
        function onJobCreated(job) {
            root.jobId = job.id
            Backend.loadJob(job.id)
            root.jobStarted(job.id)
        }
    }
}
