import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtMultimedia
import FishDesktop 1.0
import "../components"

Item {
    id: root
    property string jobId: ""
    signal back()

    Component.onCompleted: {
        Backend.loadJob(jobId)
        Backend.listAttempts(jobId)
        Backend.loadReport(jobId)
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 26
        spacing: 14

        RowLayout {
            Layout.fillWidth: true
            spacing: 12
            // 返回：给足热区，别只让箭头字形可点
            Rectangle {
                Layout.alignment: Qt.AlignTop
                width: 34
                height: 34
                radius: 9
                color: backHover.hovered ? Theme.surface2 : "transparent"
                border.color: backHover.hovered ? Theme.outline : "transparent"

                Text {
                    anchors.centerIn: parent
                    text: "←"
                    color: Theme.accent2
                    font.pixelSize: 18
                }
                MouseArea {
                    id: backHover
                    anchors.fill: parent
                    hoverEnabled: true
                    cursorShape: Qt.PointingHandCursor
                    onClicked: root.back()
                }
            }
            Column {
                Layout.fillWidth: true
                Text {
                    text: "任务详情"
                    color: Theme.text
                    font.pixelSize: 24
                    font.bold: true
                }
                Text {
                    text: "ID " + jobId + " · " + (Backend.currentJob.status || "")
                    color: Theme.statusColor(Backend.currentJob.status)
                    font.pixelSize: 13
                }
            }
        }

        Flickable {
            Layout.fillWidth: true
            Layout.fillHeight: true
            clip: true
            flickableDirection: Flickable.VerticalFlick
            contentWidth: width
            contentHeight: contentColumn.implicitHeight
            boundsBehavior: Flickable.StopAtBounds

            ColumnLayout {
                id: contentColumn
                width: parent.width
                spacing: 14

                // 统计
                GlassCard {
                    Layout.fillWidth: true
                    implicitHeight: tdStats.implicitHeight + 40
                    ColumnLayout {
                        id: tdStats
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 10
                        Text { text: "分析统计"; color: Theme.accent2; font.pixelSize: 14; font.bold: true }
                        Row {
                            spacing: 24
                            Text { text: "平均单帧鱼数 " + (Backend.report.counts ? Number(Backend.report.counts.averageFishPerFrame).toFixed(2) : "-"); color: Theme.text; font.pixelSize: 15; font.bold: true }
                            Text { text: "健康(正常/疑似死亡/不确定) " + (Backend.report.health ? (Backend.report.health.normal + "/" + Backend.report.health.suspectedDead + "/" + Backend.report.health.uncertain) : "-"); color: Theme.textMuted; font.pixelSize: 13 }
                        }
                        Text {
                            text: "鱼种分布"
                            color: Theme.textMuted
                            font.pixelSize: 12
                            visible: (Backend.report.species || []).length > 0
                        }
                        Repeater {
                            model: Backend.report.species || []
                            delegate: Rectangle {
                                Layout.fillWidth: true
                                height: 26
                                color: "transparent"
                                Row {
                                    anchors.fill: parent
                                    spacing: 10
                                    Text { text: modelData.label; color: Theme.text; font.pixelSize: 13; width: 140 }
                                    Text { text: modelData.count + " 条"; color: Theme.textMuted; font.pixelSize: 13; width: 80 }
                                    Text { text: Math.round(modelData.ratio * 100) + "%"; color: Theme.accent2; font.pixelSize: 13 }
                                }
                            }
                        }
                    }
                }

                // 结果视频
                GlassCard {
                    Layout.fillWidth: true
                    visible: Backend.currentJob.mediaType !== "PHOTO" && Backend.currentJob.status === "SUCCEEDED"
                    implicitHeight: tdVideo.implicitHeight + 40
                    ColumnLayout {
                        id: tdVideo
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 12
                        RowLayout {
                            Layout.fillWidth: true
                            Text { text: "结果视频（检测叠加）"; color: Theme.accent2; font.pixelSize: 14; font.bold: true; Layout.fillWidth: true }
                            Rectangle {
                                Layout.preferredWidth: dlText.implicitWidth + 24
                                Layout.preferredHeight: 32
                                radius: 8; color: Theme.surface2
                                Text { id: dlText; anchors.centerIn: parent; text: "加载视频"; color: Theme.text; font.pixelSize: 13 }
                                MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: Backend.fetchResultVideo(jobId) }
                            }
                        }
                        Rectangle {
                            Layout.fillWidth: true
                            Layout.preferredHeight: 320
                            radius: 10
                            color: "#000"
                            VideoOutput {
                                id: videoOut
                                anchors.fill: parent
                                fillMode: VideoOutput.PreserveAspectFit
                            }
                            MediaPlayer {
                                id: player
                                videoOutput: videoOut
                                onSourceChanged: if (source.toString().length > 0) play()
                            }
                        }
                        Row {
                            spacing: 12
                            Rectangle {
                                width: 64; height: 30; radius: 8; color: Theme.accent
                                Text { anchors.centerIn: parent; text: "播放"; color: "white"; font.pixelSize: 12 }
                                MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: player.play() }
                            }
                            Rectangle {
                                width: 64; height: 30; radius: 8; color: Theme.surface2
                                Text { anchors.centerIn: parent; text: "暂停"; color: Theme.text; font.pixelSize: 12 }
                                MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: player.pause() }
                            }
                        }
                    }
                }

                // 逐张标注图（照片任务）
                GlassCard {
                    Layout.fillWidth: true
                    visible: Backend.currentJob.mediaType === "PHOTO" && Backend.currentJob.status === "SUCCEEDED"
                    implicitHeight: tdPhotos.implicitHeight + 40
                    ColumnLayout {
                        id: tdPhotos
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 10
                        Text { text: "逐张标注结果"; color: Theme.accent2; font.pixelSize: 14; font.bold: true }
                        GridView {
                            Layout.fillWidth: true
                            Layout.preferredHeight: 340
                            clip: true
                            cellWidth: 300
                            cellHeight: 320
                            model: Backend.report.photos || []
                            delegate: Column {
                                width: 286; height: 310
                                spacing: 6
                                Rectangle {
                                    width: 286; height: 240; radius: 10; color: Theme.bg1; border.color: Theme.border
                                    Image {
                                        anchors.fill: parent
                                        anchors.margins: 4
                                        source: Backend.imageSource("/analysis-jobs/" + jobId + "/result-photo/" + (modelData.annotatedImageKey || modelData.fileName || ""))
                                        fillMode: Image.PreserveAspectFit
                                        smooth: true
                                    }
                                }
                                Text { text: modelData.fileName || ""; color: Theme.text; font.pixelSize: 12; elide: Text.ElideMiddle; width: parent.width }
                                Text { text: "识别 " + (modelData.fishCount || 0) + " 条"; color: Theme.accent2; font.pixelSize: 12 }
                            }
                        }
                    }
                }

                // Attempts
                GlassCard {
                    Layout.fillWidth: true
                    implicitHeight: tdAttempts.implicitHeight + 40
                    ColumnLayout {
                        id: tdAttempts
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 8
                        Text { text: "执行记录 (attempt)"; color: Theme.accent2; font.pixelSize: 14; font.bold: true }
                        Repeater {
                            model: Backend.attempts
                            delegate: Row {
                                Layout.fillWidth: true
                                spacing: 14
                                Text { text: "#" + (modelData.attemptNo || "-"); color: Theme.textMuted; font.pixelSize: 12 }
                                Text { text: modelData.status || ""; color: Theme.statusColor(modelData.status); font.pixelSize: 12 }
                                Text { text: modelData.errorMessage || ""; color: Theme.danger; font.pixelSize: 11; elide: Text.ElideRight; width: 300 }
                            }
                        }
                        Text { visible: Backend.attempts.length === 0; text: "无记录"; color: Theme.textMuted; font.pixelSize: 12 }
                    }
                }
            }
            ScrollBar.vertical: ScrollBar { policy: ScrollBar.AsNeeded }
        }
    }

    Connections {
        target: Backend
        function onResultVideoPathChanged() {
            if (Backend.resultVideoPath.length > 0) {
                player.source = "file:///" + Backend.resultVideoPath
                player.play()
            }
        }
        function onCurrentJobChanged() {
            if (Backend.currentJob.mediaType !== "PHOTO" && Backend.currentJob.status === "SUCCEEDED"
                    && Backend.resultVideoPath.length === 0)
                Backend.fetchResultVideo(jobId)
        }
    }
}
