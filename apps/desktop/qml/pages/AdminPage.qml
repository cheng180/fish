import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root

    Component.onCompleted: {
        Backend.loadAdminSummary()
        Backend.listAdminUsers(1, 60, "", "")
        Backend.listAdminJobs(1, 60, "")
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 26
        spacing: 16

        Text {
            text: "管理后台"
            color: Theme.text
            font.pixelSize: 24
            font.bold: true
        }

        // 系统总览
        GlassCard {
            Layout.fillWidth: true
            RowLayout {
                anchors.fill: parent
                anchors.margins: 20
                spacing: 30
                Text { text: "用户 " + (Backend.adminSummary.users ? Backend.adminSummary.users.total : 0) + "（活跃 " + (Backend.adminSummary.users ? Backend.adminSummary.users.active : 0) + "）"; color: Theme.text; font.pixelSize: 14 }
                Text { text: "养殖场 " + (Backend.adminSummary.farms || 0); color: Theme.text; font.pixelSize: 14 }
                Text { text: "视频 " + (Backend.adminSummary.videos || 0); color: Theme.text; font.pixelSize: 14 }
                Text { text: "报告 " + (Backend.adminSummary.reports || 0); color: Theme.text; font.pixelSize: 14 }
                Text { text: "任务 " + (Backend.adminSummary.jobs ? Backend.adminSummary.jobs.total : 0); color: Theme.text; font.pixelSize: 14 }
            }
        }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: 16

            // 用户管理
            GlassCard {
                Layout.fillWidth: true
                Layout.fillHeight: true
                ColumnLayout {
                    anchors.fill: parent
                    anchors.margins: 18
                    spacing: 10
                    Text { text: "用户管理"; color: Theme.accent2; font.pixelSize: 14; font.bold: true }
                    ListView {
                        id: userList
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                        clip: true
                        model: Backend.adminUsers
                        spacing: 6
                        delegate: Rectangle {
                            width: userList.width
                            height: 40
                            radius: 8
                            color: Theme.bg1
                            Row {
                                anchors.fill: parent
                                anchors.margins: 12
                                spacing: 10
                                Text { text: modelData.username; color: Theme.text; font.pixelSize: 13; width: 120; elide: Text.ElideRight }
                                Text { text: modelData.role; color: Theme.textMuted; font.pixelSize: 12; width: 70 }
                                Text { text: modelData.status; color: Theme.statusColor(modelData.status); font.pixelSize: 12; width: 80 }
                                Item { width: 1; height: 1 }
                                Rectangle {
                                    width: 60; height: 26; radius: 8
                                    color: modelData.status === "ACTIVE" ? Theme.danger : Theme.success
                                    anchors.verticalCenter: parent.verticalCenter
                                    anchors.right: parent.right
                                    Text {
                                        anchors.centerIn: parent
                                        text: modelData.status === "ACTIVE" ? "停用" : "启用"
                                        color: "white"; font.pixelSize: 12
                                    }
                                    MouseArea {
                                        anchors.fill: parent
                                        cursorShape: Qt.PointingHandCursor
                                        onClicked: Backend.setUserStatus(modelData.id, modelData.status === "ACTIVE" ? "DISABLED" : "ACTIVE")
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // 任务管理
            GlassCard {
                Layout.fillWidth: true
                Layout.fillHeight: true
                ColumnLayout {
                    anchors.fill: parent
                    anchors.margins: 18
                    spacing: 10
                    Text { text: "任务管理"; color: Theme.accent2; font.pixelSize: 14; font.bold: true }
                    ListView {
                        id: jobList
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                        clip: true
                        model: Backend.adminJobs
                        spacing: 6
                        delegate: Rectangle {
                            width: jobList.width
                            height: 40
                            radius: 8
                            color: Theme.bg1
                            Row {
                                anchors.fill: parent
                                anchors.margins: 12
                                spacing: 10
                                Text { text: (modelData.id || "").substring(0, 8); color: Theme.textMuted; font.pixelSize: 12; width: 80 }
                                Text { text: modelData.status; color: Theme.statusColor(modelData.status); font.pixelSize: 12; width: 100 }
                                Item { width: 1; height: 1 }
                                Rectangle {
                                    width: 52; height: 26; radius: 8; color: Theme.surface2
                                    anchors.verticalCenter: parent.verticalCenter
                                    visible: modelData.status === "FAILED"
                                    Text { anchors.centerIn: parent; text: "重试"; color: Theme.text; font.pixelSize: 12 }
                                    MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: Backend.retryAdminJob(modelData.id) }
                                }
                                Rectangle {
                                    width: 52; height: 26; radius: 8; color: Theme.surface2
                                    anchors.verticalCenter: parent.verticalCenter
                                    anchors.right: parent.right
                                    visible: modelData.status === "QUEUED" || modelData.status === "RUNNING"
                                    Text { anchors.centerIn: parent; text: "取消"; color: Theme.text; font.pixelSize: 12 }
                                    MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: Backend.cancelAdminJob(modelData.id) }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
