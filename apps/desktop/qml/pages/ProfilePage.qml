import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root

    Component.onCompleted: Backend.loadProfile()

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: Theme.pagePadding
        spacing: Theme.gap

        PageHeader {
            Layout.fillWidth: true
            title: "个人中心"
            subtitle: "账号信息与个人资料"
            badge: Backend.user.role || ""
        }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: Theme.gap

            // —— 左：账号卡片 ——
            GlassCard {
                Layout.preferredWidth: 320
                Layout.fillHeight: true

                ColumnLayout {
                    anchors.fill: parent
                    anchors.margins: 24
                    spacing: 16

                    Rectangle {
                        width: 64
                        height: 64
                        radius: 32
                        gradient: Gradient {
                            GradientStop { position: 0; color: Theme.accent }
                            GradientStop { position: 1; color: Theme.teal }
                        }
                        Text {
                            anchors.centerIn: parent
                            text: Backend.user.username
                                  ? Backend.user.username.substring(0, 1).toUpperCase() : "?"
                            color: "white"
                            font.pixelSize: 26
                            font.bold: true
                        }
                    }

                    ColumnLayout {
                        Layout.fillWidth: true
                        spacing: 3
                        Text {
                            text: Backend.user.username || ""
                            color: Theme.text
                            font.pixelSize: 20
                            font.bold: true
                        }
                        Text {
                            text: Backend.user.email || ""
                            color: Theme.textMuted
                            font.pixelSize: Theme.fontCaption
                            elide: Text.ElideRight
                            Layout.fillWidth: true
                        }
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        height: 1
                        color: Theme.border
                        opacity: 0.6
                    }

                    RowLayout {
                        Layout.fillWidth: true
                        spacing: 10

                        StatTile {
                            Layout.fillWidth: true
                            label: "养殖场"
                            value: Backend.profile.farmCount || 0
                            accent: Theme.teal
                        }
                    }

                    ColumnLayout {
                        Layout.fillWidth: true
                        spacing: 4
                        Text {
                            text: "注册时间"
                            color: Theme.textMuted
                            font.pixelSize: 10
                        }
                        Text {
                            text: Backend.profile.createdAt
                                  ? Backend.profile.createdAt.substring(0, 10) : "—"
                            color: Theme.text
                            font.pixelSize: Theme.fontBody
                        }
                    }

                    Item { Layout.fillHeight: true }
                }
            }

            // —— 右：资料表单 ——
            GlassCard {
                Layout.fillWidth: true
                Layout.fillHeight: true

                ColumnLayout {
                    id: pfForm
                    anchors.fill: parent
                    anchors.margins: 26
                    spacing: 12

                    Text {
                        text: "基本资料"
                        color: Theme.text
                        font.pixelSize: Theme.fontSubtitle
                        font.bold: true
                    }
                    Text {
                        text: "显示名和电话会出现在报告与导出的记录里"
                        color: Theme.textMuted
                        font.pixelSize: Theme.fontCaption
                    }

                    Text {
                        text: "显示名"
                        color: Theme.textMuted
                        font.pixelSize: Theme.fontCaption
                        Layout.topMargin: 6
                    }
                    TextField {
                        id: pfName
                        Layout.fillWidth: true
                        placeholderText: "显示名"
                        text: Backend.profile.displayName || ""
                        color: Theme.text
                        placeholderTextColor: Theme.textMuted
                        background: Rectangle {
                            color: Theme.bg1
                            radius: Theme.radiusSmall
                            border.color: Theme.border
                        }
                    }

                    Text {
                        text: "电话"
                        color: Theme.textMuted
                        font.pixelSize: Theme.fontCaption
                    }
                    TextField {
                        id: pfPhone
                        Layout.fillWidth: true
                        placeholderText: "电话"
                        text: Backend.profile.phone || ""
                        color: Theme.text
                        placeholderTextColor: Theme.textMuted
                        background: Rectangle {
                            color: Theme.bg1
                            radius: Theme.radiusSmall
                            border.color: Theme.border
                        }
                    }

                    Item { Layout.fillHeight: true }

                    Rectangle {
                        Layout.fillWidth: true
                        Layout.preferredWidth: 200
                        Layout.maximumWidth: 220
                        Layout.alignment: Qt.AlignRight
                        height: 44
                        radius: Theme.radiusSmall
                        color: Theme.accent
                        Text {
                            anchors.centerIn: parent
                            text: "保存修改"
                            color: "white"
                            font.pixelSize: 14
                            font.bold: true
                        }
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
}
