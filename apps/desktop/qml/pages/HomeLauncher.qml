import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal enter(string module)

    WaveBackground { anchors.fill: parent }

    ColumnLayout {
        anchors.centerIn: parent
        spacing: 34

        Column {
            Layout.alignment: Qt.AlignHCenter
            spacing: 10
            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                text: "Fish Vision"
                color: Theme.text
                font.pixelSize: 46
                font.bold: true
                font.letterSpacing: 2
            }
            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                text: "养殖鱼类视频 / 照片智能识别与分析"
                color: Theme.textMuted
                font.pixelSize: 16
                font.letterSpacing: 3
            }
        }

        RowLayout {
            Layout.alignment: Qt.AlignHCenter
            spacing: 26

            ModuleCard {
                Layout.preferredWidth: 250
                Layout.preferredHeight: 210
                title: "养殖场档案"
                subtitle: "FARM ARCHIVE"
                desc: "管理养殖场档案、照片与养殖建议"
                accent: Theme.teal
                onClicked: root.enter("farms")
            }
            ModuleCard {
                Layout.preferredWidth: 250
                Layout.preferredHeight: 210
                title: "处理分析系统"
                subtitle: "ANALYSIS SYSTEM"
                desc: "上传视频 / 照片，发起智能分析"
                accent: Theme.accent
                onClicked: root.enter("upload")
            }
            ModuleCard {
                Layout.preferredWidth: 250
                Layout.preferredHeight: 210
                title: "报告记录"
                subtitle: "REPORT ARCHIVE"
                desc: "查询历史分析报告与结果回放"
                accent: "#6f8df0"
                onClicked: root.enter("reports")
            }
        }

        Text {
            Layout.alignment: Qt.AlignHCenter
            text: "选择一条路线潜入系统"
            color: Theme.textMuted
            font.pixelSize: 13
            opacity: 0.75
        }
    }

    // 服务器设置（右下角）
    Row {
        anchors.right: parent.right
        anchors.bottom: parent.bottom
        anchors.margins: 18
        spacing: 10
        Text {
            height: parent.height
            verticalAlignment: Text.AlignVCenter
            text: "服务器 " + Backend.baseUrl
            color: Theme.textMuted
            font.pixelSize: 12
        }
        Rectangle {
            width: 32; height: 32; radius: 8
            color: Theme.surface
            border.color: Theme.border
            Text {
                anchors.centerIn: parent
                text: "⚙"
                color: Theme.text
                font.pixelSize: 16
            }
            MouseArea {
                anchors.fill: parent
                cursorShape: Qt.PointingHandCursor
                onClicked: serverDialog.open()
            }
        }
    }

    Dialog {
        id: serverDialog
        title: "服务器设置"
        modal: true
        anchors.centerIn: parent
        width: 420
        header: Rectangle {
            height: 46
            color: Theme.surface2
            radius: Theme.radius
            Text {
                anchors.left: parent.left
                anchors.leftMargin: 18
                anchors.verticalCenter: parent.verticalCenter
                text: serverDialog.title
                color: Theme.text
                font.pixelSize: 15
                font.bold: true
            }
        }
        background: Rectangle {
            color: Theme.surface
            radius: Theme.radius
            border.color: Theme.border
        }
        contentItem: ColumnLayout {
            spacing: 16
            Label {
                text: "后端地址（/api/v1 前缀自动拼接）"
                color: Theme.textMuted
                font.pixelSize: 12
            }
            TextField {
                id: serverField
                Layout.fillWidth: true
                text: Backend.baseUrl
                color: Theme.text
                background: Rectangle {
                    color: Theme.bg1
                    radius: 8
                    border.color: Theme.border
                }
            }
            RowLayout {
                Layout.fillWidth: true
                spacing: 10
                Item { Layout.fillWidth: true }
                Button {
                    text: "取消"
                    onClicked: serverDialog.close()
                    background: Rectangle { color: Theme.surface2; radius: 8 }
                    contentItem: Text { text: parent.text; color: Theme.text; horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter }
                }
                Button {
                    text: "保存"
                    onClicked: { Backend.saveServerUrl(serverField.text); serverDialog.close() }
                    background: Rectangle { color: Theme.accent; radius: 8 }
                    contentItem: Text { text: parent.text; color: "white"; horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter }
                }
            }
        }
    }
}
