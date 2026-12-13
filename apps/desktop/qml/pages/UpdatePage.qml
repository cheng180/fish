import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal back()

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 26
        spacing: 14

        RowLayout {
            Layout.fillWidth: true
            spacing: 12

            Text {
                text: "←"
                color: Theme.accent2
                font.pixelSize: 22
                MouseArea {
                    anchors.fill: parent
                    cursorShape: Qt.PointingHandCursor
                    onClicked: root.back()
                }
            }
            Column {
                Layout.fillWidth: true
                Text {
                    text: "软件更新"
                    color: Theme.text
                    font.pixelSize: 24
                    font.bold: true
                }
                Text {
                    text: "当前版本 v" + Backend.appVersion
                    color: Theme.textMuted
                    font.pixelSize: 13
                }
            }
        }

        GlassCard {
            Layout.fillWidth: true
            implicitHeight: body.implicitHeight + 40

            ColumnLayout {
                id: body
                anchors.fill: parent
                anchors.margins: 20
                spacing: 12

                Text {
                    Layout.fillWidth: true
                    text: Backend.updateAvailable
                          ? "发现新版本 v" + Backend.latestVersion
                          : "已是最新版本"
                    color: Backend.updateAvailable ? Theme.success : Theme.textMuted
                    font.pixelSize: 18
                    font.bold: true
                }

                Text {
                    Layout.fillWidth: true
                    visible: Backend.latestNotes.length > 0
                    text: Backend.latestNotes
                    color: Theme.textMuted
                    font.pixelSize: 12
                    wrapMode: Text.WordWrap
                    maximumLineCount: 12
                    elide: Text.ElideRight
                }

                Item {
                    Layout.fillWidth: true
                    Layout.preferredHeight: 8
                    visible: Backend.updating || Backend.updateProgress > 0
                    Rectangle {
                        anchors.fill: parent
                        radius: 4
                        color: Theme.bg1
                        border.color: Theme.border
                    }
                    Rectangle {
                        width: parent.width * Math.max(0.01, Math.min(1, Backend.updateProgress))
                        height: parent.height
                        radius: 4
                        color: Theme.accent
                        Behavior on width { NumberAnimation { duration: 150 } }
                    }
                }

                Text {
                    visible: Backend.updateProgress > 0
                    text: "已下载 " + Math.round(Backend.updateProgress * 100) + "%"
                    color: Theme.textMuted
                    font.pixelSize: 12
                }

                RowLayout {
                    spacing: 10
                    Rectangle {
                        Layout.preferredWidth: 110
                        Layout.preferredHeight: 38
                        radius: 8
                        color: Theme.surface2
                        Text {
                            anchors.centerIn: parent
                            text: "检查更新"
                            color: Theme.text
                            font.pixelSize: 13
                        }
                        MouseArea {
                            anchors.fill: parent
                            cursorShape: Qt.PointingHandCursor
                            onClicked: Backend.checkUpdate()
                        }
                    }
                    Rectangle {
                        Layout.preferredWidth: 110
                        Layout.preferredHeight: 38
                        radius: 8
                        visible: Backend.updateAvailable && Backend.updateProgress < 1
                        color: Backend.updating ? Theme.bg1 : Theme.accent
                        Text {
                            anchors.centerIn: parent
                            text: Backend.updating ? "下载中…" : "下载更新"
                            color: "white"
                            font.pixelSize: 13
                        }
                        MouseArea {
                            anchors.fill: parent
                            enabled: !Backend.updating
                            cursorShape: Qt.PointingHandCursor
                            onClicked: Backend.downloadUpdate()
                        }
                    }
                    Rectangle {
                        Layout.preferredWidth: 130
                        Layout.preferredHeight: 38
                        radius: 8
                        visible: Backend.updateProgress >= 1
                        color: Theme.teal
                        Text {
                            anchors.centerIn: parent
                            text: "重启并安装"
                            color: "white"
                            font.pixelSize: 13
                        }
                        MouseArea {
                            anchors.fill: parent
                            cursorShape: Qt.PointingHandCursor
                            onClicked: Backend.restartApp()
                        }
                    }
                }

                Text {
                    Layout.fillWidth: true
                    text: "下载完成后点「重启并安装」，程序会在下次启动时替换为新版本。"
                    color: Theme.textMuted
                    font.pixelSize: 11
                    wrapMode: Text.WordWrap
                }
            }
        }

        Item { Layout.fillHeight: true }
    }
}
