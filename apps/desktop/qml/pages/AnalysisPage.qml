import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    property string jobId: ""
    signal openReport(string jobId)

    WaveBackground { anchors.fill: parent }
    Bubbles { anchors.fill: parent; count: 20 }

    Component.onCompleted: {
        Backend.loadJob(jobId)
        poll.start()
    }

    Timer {
        id: poll
        interval: 2000
        repeat: true
        onTriggered: Backend.loadJob(jobId)
    }

    ColumnLayout {
        anchors.centerIn: parent
        width: 620
        spacing: 22

        Text {
            Layout.alignment: Qt.AlignHCenter
            text: statusTitle()
            color: Theme.text
            font.pixelSize: 26
            font.bold: true
        }

        GlassCard {
            Layout.fillWidth: true
            implicitHeight: anForm.implicitHeight + 60
            ColumnLayout {
                id: anForm
                anchors.fill: parent
                anchors.margins: 30
                spacing: 18

                // 进度条（用显式 frac 驱动动画，避免绑定/动画互相干扰导致每次归零）
                Rectangle {
                    id: progressTrack
                    Layout.fillWidth: true
                    height: 12
                    radius: 6
                    color: Theme.bg1
                    property real frac: 0
                    Behavior on frac { NumberAnimation { duration: 350; easing.type: Easing.OutCubic } }
                    Rectangle {
                        id: progressFill
                        height: parent.height
                        radius: 6
                        width: progressTrack.width * progressTrack.frac
                        gradient: Gradient {
                            GradientStop { position: 0; color: Theme.accent }
                            GradientStop { position: 1; color: Theme.teal }
                        }
                    }
                }

                Row {
                    Layout.fillWidth: true
                    Text { text: Math.round(Backend.currentJob.progress || 0) + "%"; color: Theme.accent2; font.pixelSize: 18; font.bold: true; Layout.fillWidth: true }
                    Text { text: stageLabel(); color: Theme.textMuted; font.pixelSize: 13 }
                }

                Row {
                    Layout.fillWidth: true
                    visible: Backend.currentJob.progressDetail !== undefined
                    spacing: 20
                    Text { text: "已处理帧 " + (Backend.currentJob.progressDetail.processedFrames !== undefined ? Backend.currentJob.progressDetail.processedFrames : "-"); color: Theme.textMuted; font.pixelSize: 13 }
                    Text { text: "总帧 " + (Backend.currentJob.progressDetail.totalFrames !== undefined ? Backend.currentJob.progressDetail.totalFrames : "-"); color: Theme.textMuted; font.pixelSize: 13 }
                }

                Text {
                    Layout.fillWidth: true
                    text: failureText()
                    visible: failureText().length > 0
                    color: Theme.danger
                    font.pixelSize: 13
                    wrapMode: Text.WordWrap
                }

                // 完成态统计
                ColumnLayout {
                    Layout.fillWidth: true
                    visible: Backend.currentJob.status === "SUCCEEDED"
                    spacing: 8
                    Text { text: "平均单帧鱼数 " + (Backend.report.counts ? Number(Backend.report.counts.averageFishPerFrame).toFixed(2) : "-"); color: Theme.text; font.pixelSize: 16; font.bold: true }
                    Repeater {
                        model: Backend.report.species || []
                        delegate: Text {
                            text: modelData.label + "  " + modelData.count + "（" + Math.round(modelData.ratio * 100) + "%）"
                            color: Theme.textMuted
                            font.pixelSize: 13
                        }
                    }
                }

                // 完成/失败操作按钮
                RowLayout {
                    Layout.fillWidth: true
                    spacing: 12
                    Rectangle {
                        visible: Backend.currentJob.status === "SUCCEEDED"
                        Layout.fillWidth: true
                        height: 42; radius: 10; color: Theme.accent
                        Text { anchors.centerIn: parent; text: "查看完整报告"; color: "white"; font.pixelSize: 14; font.bold: true }
                        MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: { Backend.loadReport(jobId); root.openReport(jobId) } }
                    }
                    Rectangle {
                        visible: Backend.currentJob.status === "SUCCEEDED" || Backend.currentJob.status === "FAILED" || Backend.currentJob.status === "CANCELLED"
                        Layout.fillWidth: true
                        height: 42; radius: 10; color: Theme.surface2; border.color: Theme.border
                        Text { anchors.centerIn: parent; text: "返回"; color: Theme.text; font.pixelSize: 14 }
                        MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: StackView.view.pop() }
                    }
                }
            }
        }
    }

    function statusTitle() {
        switch (Backend.currentJob.status) {
            case "SUCCEEDED": return "分析完成"
            case "FAILED": return "分析失败"
            case "CANCELLED": return "已取消"
            case "RUNNING": return "正在分析…"
            default: return "排队中…"
        }
    }
    function stageLabel() {
        var d = Backend.currentJob.progressDetail
        return d && d.stage ? d.stage : (Backend.currentJob.status || "")
    }
    function failureText() {
        var s = Backend.currentJob.status
        if (s === "FAILED") return Backend.currentJob.failureMessage || "分析失败"
        if (s === "CANCELLED") return "任务已取消"
        return ""
    }

    Connections {
        target: Backend
        function onCurrentJobChanged() {
            var p = Number(Backend.currentJob.progress)
            if (!isNaN(p)) progressTrack.frac = Math.max(0, Math.min(100, p)) / 100
            var s = Backend.currentJob.status
            if (s === "SUCCEEDED" || s === "FAILED" || s === "CANCELLED") {
                poll.stop()
                if (s === "SUCCEEDED") Backend.loadReport(jobId)
            }
        }
    }
}
