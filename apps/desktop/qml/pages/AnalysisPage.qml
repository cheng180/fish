import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    property string jobId: ""
    signal openReport(string jobId)
    signal back()

    // 进度显示：只认当前任务，且单调不回退
    property bool polling: true
    property real shownPercent: 0
    property string lastStatus: ""
    // StackView.status 只能挂在 Item 上；放进 Timer 的绑定里会得到 false
    readonly property bool pageActive: StackView.status === StackView.Active

    Component.onCompleted: Backend.loadJob(jobId)

    Timer {
        id: poll
        interval: 2000
        repeat: true
        // 页面不在前台时不轮询，避免覆盖其他页面的任务数据
        running: root.polling && root.pageActive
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
                    Text { text: Math.round(root.shownPercent) + "%"; color: Theme.accent2; font.pixelSize: 18; font.bold: true; Layout.fillWidth: true }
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
                    text: "MODEL " + (Backend.currentJob.modelVersion && Backend.currentJob.modelVersion !== "default" ? Backend.currentJob.modelVersion : "默认模型")
                          + " · ATTEMPT " + (Backend.currentJob.attemptCount || 0)
                    color: Theme.textMuted
                    font.pixelSize: 10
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
                    AppButton {
                        visible: Backend.currentJob.status === "SUCCEEDED"
                        Layout.fillWidth: true
                        Layout.preferredHeight: 42
                        text: "查看完整报告"
                        fontSize: 14
                        onClicked: { Backend.loadReport(jobId); root.openReport(jobId) }
                    }
                    AppButton {
                        visible: Backend.currentJob.status === "SUCCEEDED" || Backend.currentJob.status === "FAILED" || Backend.currentJob.status === "CANCELLED"
                        Layout.fillWidth: true
                        Layout.preferredHeight: 42
                        text: "返回"
                        variant: "ghost"
                        fontSize: 14
                        onClicked: root.back()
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
            // 别的任务的回包不污染本页
            if (Backend.currentJob.id !== root.jobId)
                return
            var s = Backend.currentJob.status
            // 任务重新排队（重新分析）时重置基线
            if (s === "QUEUED" && (root.lastStatus === "SUCCEEDED" || root.lastStatus === "FAILED" || root.lastStatus === "CANCELLED"))
                root.shownPercent = 0
            root.lastStatus = s

            var p = Number(Backend.currentJob.progress)
            if (!isNaN(p)) {
                var clamped = Math.max(0, Math.min(100, p))
                // 同任务内进度只增不减
                root.shownPercent = Math.max(root.shownPercent, clamped)
                progressTrack.frac = root.shownPercent / 100
            }
            if (s === "SUCCEEDED" || s === "FAILED" || s === "CANCELLED") {
                root.polling = false
                if (s === "SUCCEEDED") Backend.loadReport(jobId)
            }
        }
    }
}
