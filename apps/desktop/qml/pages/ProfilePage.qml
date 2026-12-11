import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root

    Component.onCompleted: Backend.loadProfile()

    ColumnLayout {
        anchors.centerIn: parent
        width: 460
        spacing: 18

        Text {
            text: "个人中心"
            color: Theme.text
            font.pixelSize: 26
            font.bold: true
        }

        GlassCard {
            Layout.fillWidth: true
            implicitHeight: pfForm.implicitHeight + 56
            ColumnLayout {
                id: pfForm
                anchors.fill: parent
                anchors.margins: 28
                spacing: 13

                Row {
                    spacing: 12
                    Rectangle {
                        width: 56; height: 56; radius: 28
                        gradient: Gradient {
                            GradientStop { position: 0; color: Theme.accent }
                            GradientStop { position: 1; color: Theme.teal }
                        }
                        Text {
                            anchors.centerIn: parent
                            text: Backend.user.username ? Backend.user.username.substring(0, 1).toUpperCase() : "?"
                            color: "white"
                            font.pixelSize: 24
                            font.bold: true
                        }
                    }
                    Column {
                        y: (parent.height - height) / 2
                        spacing: 3
                        Text { text: Backend.user.username || ""; color: Theme.text; font.pixelSize: 18; font.bold: true }
                        Text { text: (Backend.user.email || "") + " · " + (Backend.user.role || ""); color: Theme.textMuted; font.pixelSize: 12 }
                    }
                }

                Text { text: "显示名"; color: Theme.textMuted; font.pixelSize: 12 }
                TextField {
                    id: pfName
                    Layout.fillWidth: true
                    placeholderText: "显示名"
                    text: Backend.profile.displayName || ""
                    color: Theme.text
                    placeholderTextColor: Theme.textMuted
                    background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
                }
                Text { text: "电话"; color: Theme.textMuted; font.pixelSize: 12 }
                TextField {
                    id: pfPhone
                    Layout.fillWidth: true
                    placeholderText: "电话"
                    text: Backend.profile.phone || ""
                    color: Theme.text
                    placeholderTextColor: Theme.textMuted
                    background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
                }

                Row {
                    spacing: 20
                    Text { text: "养殖场 " + (Backend.profile.farmCount || 0); color: Theme.accent2; font.pixelSize: 13 }
                    Text { text: "注册于 " + (Backend.profile.createdAt ? Backend.profile.createdAt.substring(0, 10) : ""); color: Theme.textMuted; font.pixelSize: 13 }
                }

                Rectangle {
                    Layout.fillWidth: true
                    height: 42; radius: 10; color: Theme.accent
                    Text { anchors.centerIn: parent; text: "保存修改"; color: "white"; font.pixelSize: 14; font.bold: true }
                    MouseArea {
                        anchors.fill: parent
                        cursorShape: Qt.PointingHandCursor
                        onClicked: Backend.updateProfile(pfName.text, pfPhone.text)
                    }
                }
            }
        }
    }
}
