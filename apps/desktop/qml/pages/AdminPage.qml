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
        anchors.margins: Theme.pagePadding
        spacing: Theme.gap

        PageHeader {
            Layout.fillWidth: true
            title: "管理后台"
            subtitle: "系统总览、用户与任务管理"
            badge: "ADMIN"
            badgeColor: Theme.warning
        }

        // 系统总览指标
        RowLayout {
            Layout.fillWidth: true
            spacing: Theme.gap

            StatTile {
                Layout.fillWidth: true
                label: "用户"
                value: Backend.adminSummary.users ? Backend.adminSummary.users.total : 0
                hint: "活跃 " + (Backend.adminSummary.users ? Backend.adminSummary.users.active : 0)
                accent: Theme.accent
            }
            StatTile {
                Layout.fillWidth: true
                label: "养殖场"
                value: Backend.adminSummary.farms || 0
                accent: Theme.teal
            }
            StatTile {
                Layout.fillWidth: true
                label: "视频"
                value: Backend.adminSummary.videos || 0
                accent: Theme.accent2
            }
            StatTile {
                Layout.fillWidth: true
                label: "报告"
                value: Backend.adminSummary.reports || 0
                accent: Theme.violet
            }
            StatTile {
                Layout.fillWidth: true
                label: "任务"
                value: Backend.adminSummary.jobs ? Backend.adminSummary.jobs.total : 0
                accent: Theme.warning
            }
        }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: Theme.gap

            // 用户管理
            GlassCard {
                Layout.fillWidth: true
                Layout.fillHeight: true

                ColumnLayout {
                    anchors.fill: parent
                    anchors.margins: 18
                    spacing: 10

                    RowLayout {
                        Layout.fillWidth: true
                        Text {
                            text: "用户管理"
                            color: Theme.text
                            font.pixelSize: Theme.fontBody
                            font.bold: true
                        }
                        Item { Layout.fillWidth: true }
                        Text {
                            text: Backend.adminUsers ? Backend.adminUsers.length : 0
                            color: Theme.textMuted
                            font.pixelSize: Theme.fontCaption
                        }
                    }

                    Rectangle { Layout.fillWidth: true; height: 1; color: Theme.border; opacity: 0.5 }

                    ListView {
                        id: userList
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                        clip: true
                        model: Backend.adminUsers
                        spacing: 6
                        delegate: Rectangle {
                            width: userList.width
                            height: 44
                            radius: Theme.radiusSmall
                            color: Qt.rgba(0.07, 0.15, 0.25, 0.85)
                            border.color: userHover.hovered ? Theme.outline : "transparent"
                            border.width: 1

                            RowLayout {
                                anchors.fill: parent
                                anchors.leftMargin: 12
                                anchors.rightMargin: 12
                                spacing: 10

                                Text {
                                    text: modelData.username
                                    color: Theme.text
                                    font.pixelSize: 13
                                    Layout.preferredWidth: 120
                                    elide: Text.ElideRight
                                }
                                Text {
                                    text: modelData.role
                                    color: Theme.textMuted
                                    font.pixelSize: 11
                                    Layout.preferredWidth: 70
                                }
                                Rectangle {
                                    Layout.preferredWidth: statusTxt.implicitWidth + 16
                                    Layout.preferredHeight: 22
                                    radius: 11
                                    color: Qt.rgba(Theme.statusColor(modelData.status).r,
                                                   Theme.statusColor(modelData.status).g,
                                                   Theme.statusColor(modelData.status).b, 0.16)
                                    border.color: Qt.rgba(Theme.statusColor(modelData.status).r,
                                                          Theme.statusColor(modelData.status).g,
                                                          Theme.statusColor(modelData.status).b, 0.5)
                                    Text {
                                        id: statusTxt
                                        anchors.centerIn: parent
                                        text: modelData.status
                                        color: Theme.statusColor(modelData.status)
                                        font.pixelSize: 10
                                    }
                                }
                                Item { Layout.fillWidth: true }
                                Rectangle {
                                    Layout.preferredWidth: 62
                                    Layout.preferredHeight: 26
                                    radius: Theme.radiusSmall
                                    color: modelData.status === "ACTIVE" ? Theme.danger : Theme.success
                                    Text {
                                        anchors.centerIn: parent
                                        text: modelData.status === "ACTIVE" ? "停用" : "启用"
                                        color: "white"
                                        font.pixelSize: 11
                                        font.bold: true
                                    }
                                    MouseArea {
                                        anchors.fill: parent
                                        cursorShape: Qt.PointingHandCursor
                                        onClicked: Backend.setUserStatus(modelData.id,
                                            modelData.status === "ACTIVE" ? "DISABLED" : "ACTIVE")
                                    }
                                }
                            }

                            MouseArea {
                                id: userHover
                                anchors.fill: parent
                                hoverEnabled: true
                                acceptedButtons: Qt.NoButton
                            }
                        }
                    }

                    Text {
                        Layout.fillWidth: true
                        visible: userList.count === 0
                        text: "暂无用户"
                        color: Theme.textMuted
                        font.pixelSize: Theme.fontCaption
                        horizontalAlignment: Text.AlignHCenter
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

                    RowLayout {
                        Layout.fillWidth: true
                        Text {
                            text: "任务管理"
                            color: Theme.text
                            font.pixelSize: Theme.fontBody
                            font.bold: true
                        }
                        Item { Layout.fillWidth: true }
                        Text {
                            text: Backend.adminJobs ? Backend.adminJobs.length : 0
                            color: Theme.textMuted
                            font.pixelSize: Theme.fontCaption
                        }
                    }

                    Rectangle { Layout.fillWidth: true; height: 1; color: Theme.border; opacity: 0.5 }

                    ListView {
                        id: jobList
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                        clip: true
                        model: Backend.adminJobs
                        spacing: 6
                        delegate: Rectangle {
                            width: jobList.width
                            height: 44
                            radius: Theme.radiusSmall
                            color: Qt.rgba(0.07, 0.15, 0.25, 0.85)
                            border.color: jobHover.hovered ? Theme.outline : "transparent"
                            border.width: 1

                            RowLayout {
                                anchors.fill: parent
                                anchors.leftMargin: 12
                                anchors.rightMargin: 12
                                spacing: 10

                                Rectangle {
                                    width: 4; height: 22; radius: 2
                                    color: Theme.statusColor(modelData.status)
                                }
                                Text {
                                    text: "ID " + (modelData.id || "").substring(0, 8)
                                    color: Theme.textMuted
                                    font.pixelSize: 11
                                    Layout.preferredWidth: 96
                                }
                                Text {
                                    text: modelData.status
                                    color: Theme.statusColor(modelData.status)
                                    font.pixelSize: 11
                                    Layout.preferredWidth: 100
                                }
                                Item { Layout.fillWidth: true }
                                Rectangle {
                                    Layout.preferredWidth: 54
                                    Layout.preferredHeight: 26
                                    radius: Theme.radiusSmall
                                    color: Theme.surface2
                                    visible: modelData.status === "FAILED"
                                    Text {
                                        anchors.centerIn: parent
                                        text: "重试"
                                        color: Theme.text
                                        font.pixelSize: 11
                                    }
                                    MouseArea {
                                        anchors.fill: parent
                                        cursorShape: Qt.PointingHandCursor
                                        onClicked: Backend.retryAdminJob(modelData.id)
                                    }
                                }
                                Rectangle {
                                    Layout.preferredWidth: 54
                                    Layout.preferredHeight: 26
                                    radius: Theme.radiusSmall
                                    color: Theme.surface2
                                    visible: modelData.status === "QUEUED" || modelData.status === "RUNNING"
                                    Text {
                                        anchors.centerIn: parent
                                        text: "取消"
                                        color: Theme.text
                                        font.pixelSize: 11
                                    }
                                    MouseArea {
                                        anchors.fill: parent
                                        cursorShape: Qt.PointingHandCursor
                                        onClicked: Backend.cancelAdminJob(modelData.id)
                                    }
                                }
                            }

                            MouseArea {
                                id: jobHover
                                anchors.fill: parent
                                hoverEnabled: true
                                acceptedButtons: Qt.NoButton
                            }
                        }
                    }

                    Text {
                        Layout.fillWidth: true
                        visible: jobList.count === 0
                        text: "暂无任务"
                        color: Theme.textMuted
                        font.pixelSize: Theme.fontCaption
                        horizontalAlignment: Text.AlignHCenter
                    }
                }
            }
        }
    }
}
