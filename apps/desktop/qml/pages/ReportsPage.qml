import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal openDetail(string jobId)

    Component.onCompleted: refresh()

    function refresh() { Backend.listReports(1, 60, searchField.text, "", "") }

    // —— 只读统计 ——
    function reportCount() { return Backend.reports ? Backend.reports.length : 0 }
    function countMedia(t) {
        if (!Backend.reports) return 0
        var n = 0
        for (var i = 0; i < Backend.reports.length; ++i)
            if (Backend.reports[i].mediaType === t) n++
        return n
    }
    function avgFishPerFrame() {
        if (!Backend.reports || Backend.reports.length === 0) return "—"
        var sum = 0, n = 0
        for (var i = 0; i < Backend.reports.length; ++i) {
            var v = Backend.reports[i].averageFishPerFrame
            if (v !== undefined && v !== null) { sum += Number(v); n++ }
        }
        return n > 0 ? (sum / n).toFixed(1) : "—"
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: Theme.pagePadding
        spacing: Theme.gap

        RowLayout {
            Layout.fillWidth: true
            spacing: Theme.gap

            PageHeader {
                Layout.fillWidth: true
                title: "报告中心"
                subtitle: "历史分析报告归档与查询"
                badge: reportCount() + " 份报告"
            }

            TextField {
                id: searchField
                Layout.alignment: Qt.AlignVCenter
                width: 220
                height: 36
                placeholderText: "关键词搜索"
                color: Theme.text
                placeholderTextColor: Theme.textMuted
                background: Rectangle {
                    color: Theme.bg1
                    radius: Theme.radiusSmall
                    border.color: Theme.border
                }
                onAccepted: refresh()
            }

            Rectangle {
                Layout.alignment: Qt.AlignVCenter
                height: 36
                width: 62
                radius: Theme.radiusSmall
                color: Theme.accent
                Text {
                    anchors.centerIn: parent
                    text: "查询"
                    color: "white"
                    font.pixelSize: 13
                    font.bold: true
                }
                MouseArea {
                    anchors.fill: parent
                    cursorShape: Qt.PointingHandCursor
                    onClicked: refresh()
                }
            }
        }

        // 指标行
        RowLayout {
            Layout.fillWidth: true
            spacing: Theme.gap

            StatTile {
                Layout.fillWidth: true
                label: "报告总数"
                value: reportCount()
                accent: Theme.violet
            }
            StatTile {
                Layout.fillWidth: true
                label: "视频报告"
                value: countMedia("VIDEO")
                accent: Theme.accent
            }
            StatTile {
                Layout.fillWidth: true
                label: "照片报告"
                value: countMedia("PHOTO")
                accent: Theme.teal
            }
            StatTile {
                Layout.fillWidth: true
                label: "平均单帧鱼数"
                value: avgFishPerFrame()
                accent: Theme.accent2
            }
        }

        ListView {
            id: list
            Layout.fillWidth: true
            Layout.fillHeight: true
            clip: true
            model: Backend.reports
            spacing: 10

            delegate: Rectangle {
                width: list.width
                height: 74
                radius: Theme.radiusSmall
                border.width: rowHover.hovered ? 1.5 : 1
                border.color: rowHover.hovered ? Theme.outline : Theme.border

                gradient: Gradient {
                    orientation: Gradient.Horizontal
                    GradientStop { position: 0.0; color: Qt.rgba(0.08, 0.17, 0.29, 0.88) }
                    GradientStop { position: 0.55; color: Qt.rgba(0.06, 0.13, 0.22, 0.86) }
                    GradientStop { position: 1.0; color: Qt.rgba(0.05, 0.11, 0.19, 0.86) }
                }

                RowLayout {
                    anchors.fill: parent
                    anchors.leftMargin: 16
                    anchors.rightMargin: 16
                    spacing: 14

                    // 媒体类型徽标
                    Rectangle {
                        Layout.alignment: Qt.AlignVCenter
                        width: 38
                        height: 38
                        radius: 10
                        color: Qt.rgba(0.24, 0.77, 0.96, 0.14)
                        border.color: Qt.rgba(0.24, 0.77, 0.96, 0.45)
                        Text {
                            anchors.centerIn: parent
                            text: modelData.mediaType === "PHOTO" ? "🖼" : "🎬"
                            font.pixelSize: 18
                        }
                    }

                    Column {
                        Layout.preferredWidth: 250
                        spacing: 4
                        Text {
                            text: modelData.fileName || "未命名报告"
                            color: Theme.text
                            font.pixelSize: 14
                            font.bold: true
                            elide: Text.ElideRight
                            width: parent.width
                        }
                        Text {
                            text: (modelData.farmName || "未挂靠养殖场")
                            color: Theme.textMuted
                            font.pixelSize: 11
                            elide: Text.ElideRight
                            width: parent.width
                        }
                    }

                    Rectangle {
                        Layout.alignment: Qt.AlignVCenter
                        width: avgText.implicitWidth + 22
                        height: 26
                        radius: 13
                        color: Qt.rgba(0.24, 0.77, 0.96, 0.14)
                        border.color: Qt.rgba(0.24, 0.77, 0.96, 0.45)
                        Text {
                            id: avgText
                            anchors.centerIn: parent
                            text: "平均单帧 "
                                  + (modelData.averageFishPerFrame !== undefined
                                     ? Number(modelData.averageFishPerFrame).toFixed(1) : "-")
                            color: Theme.accent2
                            font.pixelSize: 11
                        }
                    }

                    Item { Layout.fillWidth: true }

                    Text {
                        text: (modelData.createdAt || "").substring(0, 16).replace("T", " ")
                        color: Theme.textMuted
                        font.pixelSize: 11
                        Layout.alignment: Qt.AlignVCenter
                    }

                    Text {
                        text: "查看 →"
                        color: Theme.accent2
                        font.pixelSize: 12
                        Layout.alignment: Qt.AlignVCenter
                        opacity: rowHover.hovered ? 1 : 0.6
                    }
                }

                MouseArea {
                    id: rowHover
                    anchors.fill: parent
                    hoverEnabled: true
                    cursorShape: Qt.PointingHandCursor
                    onClicked: root.openDetail(modelData.jobId)
                }
            }
        }

        Column {
            Layout.fillWidth: true
            Layout.alignment: Qt.AlignHCenter
            visible: list.count === 0
            spacing: 10
            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                text: "📄"
                font.pixelSize: 38
                opacity: 0.7
            }
            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                text: "暂无报告"
                color: Theme.text
                font.pixelSize: 16
                font.bold: true
            }
            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                text: "分析任务完成后，报告会自动归档到这里"
                color: Theme.textMuted
                font.pixelSize: Theme.fontBody
            }
        }
    }
}
