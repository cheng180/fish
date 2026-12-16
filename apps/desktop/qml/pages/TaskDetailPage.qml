import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import QtMultimedia
import FishDesktop 1.0
import "../components"

Item {
    id: root
    property string jobId: ""
    signal back()

    // 结果视频：加载 / 播放 / 全屏
    property bool autoRequested: false
    property int videoRetries: 0
    property bool cancelledByUser: false
    property bool jobTerminal: false
    property bool reportLoaded: false
    property bool fullscreen: false
    property real pendingFsSeek: -1
    readonly property bool pageActive: StackView.status === StackView.Active && !root.fullscreen

    Component.onCompleted: {
        root.jobTerminal = false
        root.reportLoaded = false
        Backend.loadJob(jobId)
        Backend.listAttempts(jobId)
        Backend.loadReport(jobId)
    }

    // 任务未到终态时（视频收尾/生成报告阶段）持续轮询，与 web 端一致
    Timer {
        id: jobPoll
        interval: 2000
        repeat: true
        running: root.pageActive && !root.jobTerminal
        onTriggered: Backend.loadJob(root.jobId)
    }

    // 结果视频可能刚生成、文件尚未落盘：失败后自动补拉最多 3 次（用户取消不重试）
    Timer {
        id: videoRetryTimer
        interval: 1200
        onTriggered: {
            if (Backend.currentJob.id === root.jobId && Backend.currentJob.status === "SUCCEEDED")
                Backend.fetchResultVideo(root.jobId, Backend.currentJob.updatedAt || "")
        }
    }

    function fmtBytes(b) {
        if (!b || b <= 0) return "0 B"
        if (b < 1024) return b + " B"
        if (b < 1024 * 1024) return (b / 1024).toFixed(1) + " KB"
        return (b / 1024 / 1024).toFixed(1) + " MB"
    }

    function activePlayer() {
        return root.fullscreen ? fsPlayer : player
    }

    function togglePlay() {
        var p = activePlayer()
        if (p.playbackState === MediaPlayer.PlayingState) p.pause()
        else p.play()
    }

    function seekBy(ms) {
        var p = activePlayer()
        if (p.duration > 0)
            p.position = Math.max(0, Math.min(p.duration, p.position + ms))
    }

    function enterFullscreen() {
        if (root.fullscreen || player.source.toString().length === 0)
            return
        root.fullscreen = true
        fsAudio.volume = audioOut.volume
        fsAudio.muted = audioOut.muted
        player.pause()
        root.pendingFsSeek = player.position
        // 全屏窗口的播放器只在进入全屏时挂载文件，平时不占用第二个解码器
        fsPlayer.source = player.source
        fsWindow.showFullScreen()
        fsPlayer.play()
    }

    function exitFullscreen() {
        if (!root.fullscreen)
            return
        root.fullscreen = false
        var pos = fsPlayer.position
        var wasPlaying = fsPlayer.playbackState === MediaPlayer.PlayingState
        fsPlayer.pause()
        fsPlayer.source = ""
        root.pendingFsSeek = -1
        fsWindow.hide()
        audioOut.volume = fsAudio.volume
        audioOut.muted = fsAudio.muted
        player.position = pos
        if (wasPlaying) player.play()
    }

    function toggleFullscreen() {
        if (root.fullscreen) exitFullscreen()
        else enterFullscreen()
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
            PageHeader {
                Layout.fillWidth: true
                title: "任务详情"
                subtitle: "ID " + jobId
                badge: Backend.currentJob.status || ""
                badgeColor: Theme.statusColor(Backend.currentJob.status)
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
                        Text { text: "分析统计"; color: Theme.text; font.pixelSize: Theme.fontBody; font.bold: true }
                        Text {
                            text: "模型版本 " + (Backend.currentJob.modelVersion || "—")
                            color: Theme.textMuted
                            font.pixelSize: Theme.fontCaption
                        }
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
                    visible: Backend.currentJob.id === root.jobId
                             && Backend.currentJob.mediaType !== "PHOTO"
                             && Backend.currentJob.status === "SUCCEEDED"
                    implicitHeight: tdVideo.implicitHeight + 40
                    ColumnLayout {
                        id: tdVideo
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 12
                        Text { text: "结果视频（检测叠加）"; color: Theme.text; font.pixelSize: Theme.fontBody; font.bold: true; Layout.fillWidth: true }

                        // 视频画面：单击播放/暂停，双击全屏
                        Rectangle {
                            Layout.fillWidth: true
                            Layout.preferredHeight: 320
                            radius: 10
                            color: "#000"
                            clip: true

                            VideoOutput {
                                id: videoOut
                                anchors.fill: parent
                                fillMode: VideoOutput.PreserveAspectFit
                            }
                            Text {
                                anchors.centerIn: parent
                                visible: player.source.toString().length === 0
                                text: Backend.resultVideoDownloading ? "正在下载结果视频…" : ""
                                color: Theme.textMuted
                                font.pixelSize: 13
                            }
                            MouseArea {
                                anchors.fill: parent
                                onClicked: videoClick.restart()
                                onDoubleClicked: { videoClick.stop(); root.toggleFullscreen() }
                            }
                            Timer {
                                id: videoClick
                                interval: 220
                                onTriggered: root.togglePlay()
                            }
                        }

                        AudioOutput {
                            id: audioOut
                            volume: 0.8
                        }

                        MediaPlayer {
                            id: player
                            videoOutput: videoOut
                            audioOutput: audioOut
                            onSourceChanged: if (source.toString().length > 0) play()
                        }

                        // 控制条
                        PlayerControls {
                            Layout.fillWidth: true
                            mediaPlayer: player
                            audioOutput: audioOut
                            fullscreenState: root.fullscreen
                            onToggleFullscreenRequested: root.toggleFullscreen()
                        }

                        // 下载进度（播放器下方）
                        RowLayout {
                            Layout.fillWidth: true
                            spacing: 10
                            visible: Backend.resultVideoDownloading

                            Rectangle {
                                Layout.fillWidth: true
                                Layout.minimumWidth: 120
                                height: 10
                                radius: 5
                                color: Theme.bg1
                                Rectangle {
                                    width: parent.width * Math.max(0, Math.min(1, Backend.resultVideoProgress))
                                    height: parent.height
                                    radius: 5
                                    color: Theme.accent
                                }
                            }
                            Text {
                                text: Math.round(Backend.resultVideoProgress * 100) + "%"
                                color: Theme.accent2
                                font.pixelSize: 12
                                font.bold: true
                            }
                            Text {
                                text: Backend.resultVideoTotal > 0
                                      ? root.fmtBytes(Backend.resultVideoReceived) + " / " + root.fmtBytes(Backend.resultVideoTotal)
                                      : root.fmtBytes(Backend.resultVideoReceived)
                                color: Theme.textMuted
                                font.pixelSize: 11
                            }
                            AppButton {
                                Layout.preferredHeight: 30
                                text: "取消"
                                variant: "ghost"
                                fontSize: 12
                                onClicked: {
                                    root.cancelledByUser = true
                                    Backend.cancelResultVideo()
                                }
                            }
                        }

                        // 失败 / 取消后的重试
                        RowLayout {
                            Layout.fillWidth: true
                            spacing: 10
                            visible: !Backend.resultVideoDownloading && Backend.resultVideoError.length > 0
                            Text {
                                Layout.fillWidth: true
                                text: Backend.resultVideoError
                                color: Theme.danger
                                font.pixelSize: 12
                                elide: Text.ElideRight
                            }
                            AppButton {
                                Layout.preferredHeight: 30
                                text: "重试"
                                fontSize: 12
                                onClicked: {
                                    root.cancelledByUser = false
                                    root.videoRetries = 0
                                    Backend.fetchResultVideo(root.jobId, Backend.currentJob.updatedAt || "")
                                }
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
                        Text { text: "逐张标注结果"; color: Theme.text; font.pixelSize: Theme.fontBody; font.bold: true }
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
                        Text { text: "执行记录 (attempt)"; color: Theme.text; font.pixelSize: Theme.fontBody; font.bold: true }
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
            var p = Backend.resultVideoPath
            // 路径里带任务 ID，避免把别的任务的结果视频挂到本页
            if (p.length > 0 && p.indexOf("result-" + root.jobId) >= 0) {
                player.source = "file:///" + p
                player.play()
            }
        }
        function onCurrentJobChanged() {
            if (Backend.currentJob.id !== root.jobId)
                return
            var s = Backend.currentJob.status
            root.jobTerminal = (s === "SUCCEEDED" || s === "FAILED" || s === "CANCELLED")
            if (!root.autoRequested && s === "SUCCEEDED"
                    && Backend.currentJob.mediaType !== "PHOTO") {
                root.autoRequested = true
                Backend.fetchResultVideo(root.jobId, Backend.currentJob.updatedAt || "")
            }
            // 任务完成后再拉一次报告（页面打开时任务可能仍在运行，报告尚不可用）
            if (s === "SUCCEEDED" && !root.reportLoaded) {
                root.reportLoaded = true
                Backend.loadReport(root.jobId)
            }
        }
        function onResultVideoStateChanged() {
            if (Backend.currentJob.id !== root.jobId)
                return
            if (!Backend.resultVideoDownloading && Backend.resultVideoError.length > 0
                    && !root.cancelledByUser && root.videoRetries < 2
                    && Backend.currentJob.status === "SUCCEEDED") {
                root.videoRetries += 1
                videoRetryTimer.restart()
            }
        }
    }

    // 快捷键（仅本页处于前台且未全屏时生效）
    Shortcut { sequence: "Space"; enabled: root.pageActive; onActivated: root.togglePlay() }
    Shortcut { sequence: "Left"; enabled: root.pageActive; onActivated: root.seekBy(-5000) }
    Shortcut { sequence: "Right"; enabled: root.pageActive; onActivated: root.seekBy(5000) }
    Shortcut { sequence: "F"; enabled: root.pageActive; onActivated: root.toggleFullscreen() }
    Shortcut { sequence: "M"; enabled: root.pageActive; onActivated: audioOut.muted = !audioOut.muted }

    // —— 全屏播放窗口 ——
    Window {
        id: fsWindow
        visible: false
        title: "结果视频"
        color: "#000"
        flags: Qt.Window | Qt.FramelessWindowHint

        Rectangle {
            anchors.fill: parent
            color: "#000"
            focus: true

            Keys.onEscapePressed: root.exitFullscreen()
            Keys.onSpacePressed: root.togglePlay()
            Keys.onLeftPressed: root.seekBy(-5000)
            Keys.onRightPressed: root.seekBy(5000)
            Keys.onPressed: function(event) {
                if (event.key === Qt.Key_F) {
                    root.exitFullscreen()
                    event.accepted = true
                } else if (event.key === Qt.Key_M) {
                    fsAudio.muted = !fsAudio.muted
                    event.accepted = true
                }
            }

            VideoOutput {
                id: fsVideoOut
                anchors.fill: parent
                fillMode: VideoOutput.PreserveAspectFit
            }
            AudioOutput {
                id: fsAudio
                volume: 0.8
            }
            MediaPlayer {
                id: fsPlayer
                videoOutput: fsVideoOut
                audioOutput: fsAudio
                onMediaStatusChanged: {
                    if (mediaStatus === MediaPlayer.LoadedMedia && root.pendingFsSeek >= 0) {
                        position = root.pendingFsSeek
                        root.pendingFsSeek = -1
                    }
                }
            }
            MouseArea {
                anchors.fill: parent
                onClicked: fsClick.restart()
                onDoubleClicked: { fsClick.stop(); root.exitFullscreen() }
            }
            Timer {
                id: fsClick
                interval: 220
                onTriggered: root.togglePlay()
            }
            Rectangle {
                anchors.left: parent.left
                anchors.right: parent.right
                anchors.bottom: parent.bottom
                height: 58
                color: Qt.rgba(0, 0, 0, 0.55)

                PlayerControls {
                    anchors.fill: parent
                    anchors.margins: 8
                    mediaPlayer: fsPlayer
                    audioOutput: fsAudio
                    fullscreenState: true
                    onToggleFullscreenRequested: root.exitFullscreen()
                }
            }
        }
        onVisibleChanged: if (!visible && root.fullscreen) root.exitFullscreen()
    }
}
