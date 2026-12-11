import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal enter(string module)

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
}
