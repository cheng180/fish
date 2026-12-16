import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtMultimedia
import FishDesktop 1.0

// 播放器控制条：播放/暂停、时间、进度拖动、静音、音量、全屏
RowLayout {
    id: root
    property var mediaPlayer: null
    property var audioOutput: null
    property bool showFullscreenToggle: true
    property bool fullscreenState: false
    signal toggleFullscreenRequested()

    spacing: 10

    function fmt(ms) {
        var total = Math.max(0, Math.floor((ms || 0) / 1000))
        var h = Math.floor(total / 3600)
        var m = Math.floor((total % 3600) / 60)
        var s = total % 60
        function pad(n) { return n < 10 ? "0" + n : "" + n }
        return h > 0 ? (h + ":" + pad(m) + ":" + pad(s)) : (pad(m) + ":" + pad(s))
    }

    AppButton {
        Layout.preferredHeight: 30
        Layout.preferredWidth: 62
        text: root.mediaPlayer && root.mediaPlayer.playbackState === MediaPlayer.PlayingState ? "暂停" : "播放"
        variant: "ghost"
        fontSize: 12
        onClicked: {
            if (!root.mediaPlayer)
                return
            if (root.mediaPlayer.playbackState === MediaPlayer.PlayingState)
                root.mediaPlayer.pause()
            else
                root.mediaPlayer.play()
        }
    }

    Text {
        text: root.fmt(root.mediaPlayer ? root.mediaPlayer.position : 0)
              + " / " + root.fmt(root.mediaPlayer ? root.mediaPlayer.duration : 0)
        color: Theme.textMuted
        font.pixelSize: 11
    }

    Slider {
        id: seekBar
        Layout.fillWidth: true
        Layout.preferredHeight: 22
        from: 0
        to: root.mediaPlayer && root.mediaPlayer.duration > 0 ? root.mediaPlayer.duration : 1
        value: 0
        enabled: root.mediaPlayer && root.mediaPlayer.duration > 0

        onPressedChanged: if (pressed && root.mediaPlayer) root.mediaPlayer.position = value
        onValueChanged: if (pressed && root.mediaPlayer) root.mediaPlayer.position = value

        background: Rectangle {
            x: seekBar.leftPadding
            y: seekBar.topPadding + seekBar.availableHeight / 2 - height / 2
            width: seekBar.availableWidth
            height: 4
            radius: 2
            color: Theme.border
            Rectangle {
                width: seekBar.visualPosition * parent.width
                height: parent.height
                radius: 2
                color: Theme.accent
            }
        }
        handle: Rectangle {
            x: seekBar.leftPadding + seekBar.visualPosition * (seekBar.availableWidth - width)
            y: seekBar.topPadding + seekBar.availableHeight / 2 - height / 2
            width: 12
            height: 12
            radius: 6
            color: "white"
            border.color: Theme.accent
            border.width: 2
        }
    }

    AppButton {
        Layout.preferredHeight: 30
        Layout.preferredWidth: 68
        text: root.audioOutput && root.audioOutput.muted ? "取消静音" : "静音"
        variant: "ghost"
        fontSize: 12
        onClicked: if (root.audioOutput) root.audioOutput.muted = !root.audioOutput.muted
    }

    Slider {
        id: volBar
        Layout.preferredWidth: 84
        Layout.preferredHeight: 22
        from: 0
        to: 100
        value: 80

        onValueChanged: if (pressed && root.audioOutput) root.audioOutput.volume = value / 100

        background: Rectangle {
            x: volBar.leftPadding
            y: volBar.topPadding + volBar.availableHeight / 2 - height / 2
            width: volBar.availableWidth
            height: 4
            radius: 2
            color: Theme.border
            Rectangle {
                width: volBar.visualPosition * parent.width
                height: parent.height
                radius: 2
                color: Theme.teal
            }
        }
        handle: Rectangle {
            x: volBar.leftPadding + volBar.visualPosition * (volBar.availableWidth - width)
            y: volBar.topPadding + volBar.availableHeight / 2 - height / 2
            width: 10
            height: 10
            radius: 5
            color: "white"
            border.color: Theme.teal
            border.width: 2
        }
    }

    AppButton {
        visible: root.showFullscreenToggle
        Layout.preferredHeight: 30
        Layout.preferredWidth: 76
        text: root.fullscreenState ? "退出全屏" : "全屏"
        variant: "ghost"
        fontSize: 12
        onClicked: root.toggleFullscreenRequested()
    }

    Connections {
        target: root.mediaPlayer
        function onPositionChanged() {
            if (!seekBar.pressed)
                seekBar.value = root.mediaPlayer.position
        }
    }

    Connections {
        target: root.audioOutput
        function onVolumeChanged() {
            if (!volBar.pressed)
                volBar.value = root.audioOutput.volume * 100
        }
        function onMutedChanged() {
            if (!volBar.pressed)
                volBar.value = root.audioOutput.volume * 100
        }
    }

    Component.onCompleted: {
        if (root.audioOutput)
            volBar.value = root.audioOutput.volume * 100
        if (root.mediaPlayer)
            seekBar.value = root.mediaPlayer.position
    }
}
