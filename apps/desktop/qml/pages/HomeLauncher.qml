import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal enter(string module)

    // 背景柔光，避免大片空场
    Rectangle {
        width: 620
        height: 620
        radius: 310
        color: Qt.rgba(0.24, 0.77, 0.96, 0.07)
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.verticalCenter: parent.verticalCenter
        anchors.verticalCenterOffset: -60
    }
    Rectangle {
        width: 380
        height: 380
        radius: 190
        color: Qt.rgba(0.33, 0.88, 0.85, 0.06)
        anchors.left: parent.left
        anchors.bottom: parent.bottom
        anchors.leftMargin: 40
        anchors.bottomMargin: 20
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: Theme.pagePadding
        spacing: Theme.gapLarge

        // —— 顶部：问候 + 版本 ——
        RowLayout {
            Layout.fillWidth: true
            spacing: 10

            Column {
                spacing: 3
                Text {
                    text: Backend.user && Backend.user.username
                          ? ("欢迎回来，" + Backend.user.username)
                          : "欢迎回来"
                    color: Theme.text
                    font.pixelSize: Theme.fontSubtitle
                    font.bold: true
                    style: Text.Raised
                    styleColor: "#aa000000"
                }
                Text {
                    text: Backend.user && Backend.user.role
                          ? ("当前身份 · " + Backend.user.role)
                          : "请选择下方的功能入口"
                    color: Theme.textMuted
                    font.pixelSize: Theme.fontCaption
                    style: Text.Raised
                    styleColor: "#99000000"
                }
            }

            Item { Layout.fillWidth: true }

            Rectangle {
                Layout.alignment: Qt.AlignVCenter
                width: verText.implicitWidth + 20
                height: 24
                radius: 12
                color: Theme.accentSoft
                border.color: Theme.outline
                border.width: 1
                Text {
                    id: verText
                    anchors.centerIn: parent
                    text: "v" + Backend.appVersion
                    color: Theme.accent2
                    font.pixelSize: 11
                }
            }
        }

        // —— Hero ——
        Column {
            Layout.alignment: Qt.AlignHCenter
            spacing: 12

            Image {
                source: "qrc:/assets/fish.png"
                width: 72
                height: 72
                anchors.horizontalCenter: parent.horizontalCenter
            }

            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                text: "Fish Vision"
                color: Theme.text
                font.pixelSize: 44
                font.bold: true
                font.letterSpacing: 2
            }

            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                text: "养殖鱼类视频 / 照片智能识别与分析"
                color: Theme.textMuted
                font.pixelSize: 15
                font.letterSpacing: 3
            }

            Rectangle {
                width: 120
                height: 2
                radius: 1
                anchors.horizontalCenter: parent.horizontalCenter
                gradient: Gradient {
                    orientation: Gradient.Horizontal
                    GradientStop { position: 0.0; color: "transparent" }
                    GradientStop { position: 0.5; color: Theme.accent }
                    GradientStop { position: 1.0; color: "transparent" }
                }
            }

            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                text: "选择一条路线潜入系统"
                color: Theme.textMuted
                font.pixelSize: Theme.fontCaption
                opacity: 0.8
            }
        }

        // —— 三个模块入口 ——
        RowLayout {
            Layout.fillWidth: true
            Layout.alignment: Qt.AlignHCenter
            spacing: Theme.gapLarge

            ModuleCard {
                Layout.fillWidth: true
                Layout.maximumWidth: 300
                Layout.preferredHeight: 268
                icon: "🌊"
                title: "养殖场档案"
                subtitle: "FARM ARCHIVE"
                desc: "管理养殖场档案、照片与养殖建议"
                bullets: ["养殖场列表与详情", "照片档案与批注", "养殖建议与规范"]
                accent: Theme.teal
                onClicked: root.enter("farms")
            }
            ModuleCard {
                Layout.fillWidth: true
                Layout.maximumWidth: 300
                Layout.preferredHeight: 268
                icon: "🔬"
                title: "处理分析系统"
                subtitle: "ANALYSIS SYSTEM"
                desc: "上传视频 / 照片，发起智能分析"
                bullets: ["视频与照片上传", "活鱼识别 / 分割 / 水下增强", "任务进度与结果回放"]
                accent: Theme.accent
                onClicked: root.enter("upload")
            }
            ModuleCard {
                Layout.fillWidth: true
                Layout.maximumWidth: 300
                Layout.preferredHeight: 268
                icon: "📈"
                title: "报告记录"
                subtitle: "REPORT ARCHIVE"
                desc: "查询历史分析报告与结果回放"
                bullets: ["按时间 / 养殖场检索", "指标汇总与对比", "结果视频回放"]
                accent: Theme.violet
                onClicked: root.enter("reports")
            }
        }

        Item { Layout.fillHeight: true }

        // —— 底部信息条 ——
        Rectangle {
            Layout.fillWidth: true
            height: 44
            radius: Theme.radiusSmall
            color: Qt.rgba(0.02, 0.06, 0.12, 0.62)
            border.color: Theme.outline
            border.width: 1

            RowLayout {
                anchors.fill: parent
                anchors.leftMargin: Theme.gap
                anchors.rightMargin: Theme.gap
                spacing: Theme.gap

                Text {
                    text: "● 服务在线"
                    color: Theme.success
                    font.pixelSize: Theme.fontCaption
                }
                Text {
                    text: "后端 · " + Backend.baseUrl
                    color: Theme.textMuted
                    font.pixelSize: Theme.fontCaption
                    elide: Text.ElideRight
                    Layout.fillWidth: true
                }
                Text {
                    text: "v" + Backend.appVersion
                    color: Theme.textMuted
                    font.pixelSize: Theme.fontCaption
                }
            }
        }
    }
}
