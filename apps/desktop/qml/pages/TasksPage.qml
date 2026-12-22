import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal openAnalysis(string jobId)
    signal openDetail(string jobId)

    Component.onCompleted: refresh()

    function refresh() { Backend.listJobs(1, 60, "", "") }

    // StackView.status 只能挂在 Item 上；放进 Timer 的绑定里会得到 false
    readonly property bool pageActive: StackView.status === StackView.Active

    function hasActiveJobs() {
        if (!Backend.jobs) return false
        for (var i = 0; i < Backend.jobs.length; ++i) {
            var s = Backend.jobs[i].status
            if (s !== "SUCCEEDED" && s !== "FAILED" && s !== "CANCELLED") return true
        }
        return false
    }

    // 有未结束任务时自动刷新，任务列表里的进度条才会动
    Timer {
        interval: 2500
        repeat: true
        running: root.pageActive && root.hasActiveJobs()
        onTriggered: root.refresh()
    }

    // —— 指标统计（只读展示，不改动任务逻辑）——
    function countAll() {
        return Backend.jobs ? Backend.jobs.length : 0
    }
    function countIf(needles) {
        if (!Backend.jobs) return 0
        var n = 0
        for (var i = 0; i < Backend.jobs.length; ++i) {
            var s = Backend.jobs[i].status
            for (var k = 0; k < needles.length; ++k)
                if (s === needles[k]) { n++; break }
        }
        return n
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
                title: "任务"
                subtitle: "视频 / 照片分析任务与结果"
                badge: countAll() + " 个任务"
            }

            AppButton {
                Layout.alignment: Qt.AlignVCenter
                Layout.preferredHeight: 36
                text: "刷新"
                variant: "ghost"
                onClicked: refresh()
            }
        }

        // 关键指标行
        RowLayout {
            Layout.fillWidth: true
            spacing: Theme.gap

            StatTile {
                Layout.fillWidth: true
                label: "全部任务"
                value: countAll()
                accent: Theme.accent
            }
            StatTile {
                Layout.fillWidth: true
                label: "进行中"
                value: countIf(["CREATED", "QUEUED", "RUNNING", "PROCESSING"])
                accent: Theme.accent2
            }
            StatTile {
                Layout.fillWidth: true
                label: "已完成"
                value: countIf(["SUCCEEDED", "READY"])
                accent: Theme.success
            }
            StatTile {
                Layout.fillWidth: true
                label: "失败 / 取消"
                value: countIf(["FAILED", "CANCELLED"])
                accent: Theme.danger
            }
        }

        // 任务列表
        ListView {
            id: list
            Layout.fillWidth: true
            Layout.fillHeight: true
            clip: true
            model: Backend.jobs
            spacing: 10

            delegate: Rectangle {
                id: rowItem
                width: list.width
                height: 72
                radius: Theme.radiusSmall
                border.width: rowHover.hovered ? 1.5 : 1
                border.color: rowHover.hovered ? Theme.outline : Theme.border

                gradient: Gradient {
                    orientation: Gradient.Horizontal
                    GradientStop { position: 0.0; color: Qt.rgba(0.07, 0.16, 0.27, 0.88) }
                    GradientStop { position: 0.55; color: Qt.rgba(0.06, 0.13, 0.22, 0.86) }
                    GradientStop { position: 1.0; color: Qt.rgba(0.05, 0.11, 0.19, 0.86) }
                }

                RowLayout {
                    anchors.fill: parent
                    anchors.leftMargin: 16
                    anchors.rightMargin: 16
                    spacing: 14

                    // 状态灯 + 竖条
                    Rectangle {
                        width: 4
                        height: 34
                        radius: 2
                        color: Theme.statusColor(modelData.status)
                        Layout.alignment: Qt.AlignVCenter
                    }

                    Column {
                        Layout.preferredWidth: 140
                        spacing: 3
                        Text {
                            text: (modelData.mediaType === "PHOTO" ? "照片任务" : "视频任务")
                            color: Theme.text
                            font.pixelSize: 14
                            font.bold: true
                        }
                        Text {
                            text: "ID " + (modelData.id || "").substring(0, 8)
                            color: Theme.textMuted
                            font.pixelSize: 11
                        }
                        Text {
                            text: modelData.modelVersion || "默认模型"
                            color: Theme.textMuted
                            font.pixelSize: 10
                            elide: Text.ElideRight
                            width: parent.width
                        }
                    }

                    // 状态胶囊
                    Rectangle {
                        Layout.alignment: Qt.AlignVCenter
                        width: statusText.implicitWidth + 20
                        height: 24
                        radius: 12
                        color: Qt.rgba(Theme.statusColor(modelData.status).r,
                                       Theme.statusColor(modelData.status).g,
                                       Theme.statusColor(modelData.status).b, 0.16)
                        border.color: Qt.rgba(Theme.statusColor(modelData.status).r,
                                              Theme.statusColor(modelData.status).g,
                                              Theme.statusColor(modelData.status).b, 0.5)
                        Text {
                            id: statusText
                            anchors.centerIn: parent
                            text: modelData.status || "—"
                            color: Theme.statusColor(modelData.status)
                            font.pixelSize: 11
                            font.bold: true
                        }
                    }

                    // 进度条（仅进行中显示）
                    Item {
                        Layout.preferredWidth: 150
                        Layout.alignment: Qt.AlignVCenter
                        height: 8
                        visible: modelData.status === "RUNNING" || modelData.status === "QUEUED"
                                  || modelData.status === "CREATED" || modelData.status === "PROCESSING"

                        Rectangle {
                            anchors.fill: parent
                            radius: 4
                            color: Theme.bg0
                            border.color: Theme.border
                            border.width: 1
                        }
                        Rectangle {
                            width: Math.max(4, parent.width * Math.min(1, Math.max(0, (modelData.progress || 0) / 100)))
                            height: parent.height
                            radius: 4
                            color: Theme.accent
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
                        text: "→"
                        color: Theme.accent2
                        font.pixelSize: 18
                        Layout.alignment: Qt.AlignVCenter
                        opacity: rowHover.hovered ? 1 : 0.55
                    }
                }

                MouseArea {
                    id: rowHover
                    anchors.fill: parent
                    hoverEnabled: true
                    cursorShape: Qt.PointingHandCursor
                    onClicked: {
                        var s = modelData.status
                        if (s === "CREATED" || s === "QUEUED" || s === "RUNNING" || s === "PROCESSING")
                            root.openAnalysis(modelData.id)
                        else
                            root.openDetail(modelData.id)
                    }
                }
            }
        }

        // 空状态
        Column {
            Layout.fillWidth: true
            Layout.alignment: Qt.AlignHCenter
            visible: list.count === 0
            spacing: 10
            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                text: "🐟"
                font.pixelSize: 40
                opacity: 0.7
            }
            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                text: "还没有任务"
                color: Theme.text
                font.pixelSize: 16
                font.bold: true
            }
            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                text: "去工作台上传视频或照片，发起第一次分析"
                color: Theme.textMuted
                font.pixelSize: Theme.fontBody
            }
        }
    }
}
