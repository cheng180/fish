import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0

Rectangle {
    id: root
    height: 58
    color: Theme.bg1

    signal navigate(string module)
    signal logout()
    signal updateRequested()

    property string active: "farms"

    property var tabs: [
        { "name": "farms",   "label": "养殖场" },
        { "name": "upload",  "label": "工作台" },
        { "name": "photos",  "label": "照片" },
        { "name": "tasks",   "label": "任务" },
        { "name": "reports", "label": "报告" },
        { "name": "performance", "label": "性能测试" },
        { "name": "trace",   "label": "调用轨迹" },
        { "name": "profile", "label": "个人中心" },
        { "name": "admin",   "label": "管理后台", "adminOnly": true }
    ]

    Rectangle {
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: parent.bottom
        height: 1
        color: Theme.border
    }

    RowLayout {
        anchors.fill: parent
        anchors.leftMargin: 20
        anchors.rightMargin: 20
        spacing: 14

        // Brand
        Item {
            Layout.alignment: Qt.AlignVCenter
            implicitWidth: brandRow.implicitWidth
            implicitHeight: brandRow.implicitHeight
            Row {
                id: brandRow
                spacing: 9
                Rectangle {
                    width: 22; height: 22; radius: 6
                    gradient: Gradient {
                        GradientStop { position: 0; color: Theme.accent }
                        GradientStop { position: 1; color: Theme.teal }
                    }
                }
                Text {
                    text: "Fish Farm Intelligence"
                    color: Theme.text
                    font.pixelSize: 16
                    font.bold: true
                    height: 22
                    verticalAlignment: Text.AlignVCenter
                }
            }
            MouseArea {
                anchors.fill: parent
                cursorShape: Qt.PointingHandCursor
                onClicked: { root.active = "farms"; root.navigate("farms") }
            }
        }

        Rectangle { width: 1; height: 26; color: Theme.border; Layout.alignment: Qt.AlignVCenter }

        // Tabs
        Row {
            spacing: 2
            Layout.alignment: Qt.AlignVCenter
            Repeater {
                model: root.tabs
                delegate: Item {
                    width: tabText.implicitWidth + 24
                    height: 38
                    visible: !modelData.adminOnly || (Backend.user && Backend.user.role === "ADMIN")

                    Rectangle {
                        anchors.fill: parent
                        anchors.margins: 3
                        radius: 8
                        border.width: 1
                        border.color: root.active === modelData.name ? Theme.outline : "transparent"
                        color: root.active === modelData.name
                               ? Theme.accentSoft
                               : (tabHover.hovered ? Qt.rgba(1, 1, 1, 0.05) : "transparent")
                        Behavior on color { ColorAnimation { duration: 120 } }
                    }

                    Text {
                        id: tabText
                        anchors.centerIn: parent
                        text: modelData.label
                        color: (root.active === modelData.name || tabHover.hovered)
                               ? Theme.accent2 : Theme.textMuted
                        font.pixelSize: 14
                        font.bold: root.active === modelData.name
                    }

                    // 底部指示条：切换时宽度动画
                    Rectangle {
                        anchors.bottom: parent.bottom
                        anchors.horizontalCenter: parent.horizontalCenter
                        width: root.active === modelData.name ? tabText.implicitWidth : 0
                        height: 2
                        radius: 1
                        color: Theme.accent
                        Behavior on width { NumberAnimation { duration: 160; easing.type: Easing.OutCubic } }
                    }

                    MouseArea {
                        id: tabHover
                        anchors.fill: parent
                        cursorShape: Qt.PointingHandCursor
                        hoverEnabled: true
                        onClicked: { root.active = modelData.name; root.navigate(modelData.name) }
                    }
                }
            }
        }

        Item { Layout.fillWidth: true }

        // 用户徽标
        Rectangle {
            Layout.alignment: Qt.AlignVCenter
            radius: 12
            height: 26
            width: userText.implicitWidth + 22
            color: Theme.surface
            border.color: Theme.border
            Text {
                id: userText
                anchors.centerIn: parent
                text: Backend.user ? (Backend.user.username + " · " + Backend.user.role) : ""
                color: Theme.textMuted
                font.pixelSize: 12
            }
        }

        // 检查更新
        Rectangle {
            Layout.alignment: Qt.AlignVCenter
            width: updText.implicitWidth + 26
            height: 32
            radius: 8
            color: updHover.hovered ? Theme.surface2 : Theme.surface
            border.color: Theme.border
            Text {
                id: updText
                anchors.centerIn: parent
                text: "更新"
                color: Theme.text
                font.pixelSize: 13
            }
            MouseArea {
                id: updHover
                anchors.fill: parent
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: root.updateRequested()
            }
        }

        // 退出
        Rectangle {
            Layout.alignment: Qt.AlignVCenter
            width: logoutText.implicitWidth + 26
            height: 32
            radius: 8
            color: logoutHover.hovered ? Theme.danger : Theme.surface
            border.color: Theme.border
            Text {
                id: logoutText
                anchors.centerIn: parent
                text: "退出"
                color: logoutHover.hovered ? "white" : Theme.text
                font.pixelSize: 13
            }
            MouseArea {
                id: logoutHover
                anchors.fill: parent
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: root.logout()
            }
        }
    }
}
