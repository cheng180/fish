import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Dialogs
import FishDesktop 1.0
import "../components"

Item {
    id: root
    property string farmId: ""
    signal back()

    Component.onCompleted: {
        Backend.loadFarm(farmId)
        Backend.loadFarmSummary(farmId)
        Backend.loadFarmAdvice(farmId)
        Backend.listFarmReports(farmId, 1, 30, "", "")
        Backend.listFarmPhotos(farmId, 1, 60)
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 26
        spacing: 16

        // 头部
        RowLayout {
            Layout.fillWidth: true
            spacing: 12
            // 返回：给足热区，别只让箭头字形可点
            Rectangle {
                Layout.alignment: Qt.AlignTop
                width: 34
                height: 34
                radius: 9
                color: backHover.hovered ? Theme.surface2 : "transparent"
                border.color: backHover.hovered ? Theme.outline : "transparent"

                Text {
                    anchors.centerIn: parent
                    text: "←"
                    color: Theme.accent2
                    font.pixelSize: 18
                }
                MouseArea {
                    id: backHover
                    anchors.fill: parent
                    hoverEnabled: true
                    cursorShape: Qt.PointingHandCursor
                    onClicked: root.back()
                }
            }
            PageHeader {
                Layout.fillWidth: true
                title: Backend.currentFarm.name || "养殖场详情"
                subtitle: (Backend.currentFarm.location || "未填写位置")
                          + " · " + (Backend.currentFarm.species || "未填写鱼种")
            }
            AppButton {
                Layout.alignment: Qt.AlignVCenter
                Layout.preferredHeight: 38
                text: "保存档案"
                fontSize: 14
                onClicked: {
                    Backend.updateFarm(farmId, {
                        name: efName.text, location: efLocation.text,
                        species: efSpecies.text, waterType: efWater.text,
                        description: efDesc.text
                    })
                }
            }
        }

        Flickable {
            Layout.fillWidth: true
            Layout.fillHeight: true
            clip: true
            flickableDirection: Flickable.VerticalFlick
            contentWidth: width
            contentHeight: fdContent.implicitHeight
            boundsBehavior: Flickable.StopAtBounds

            ColumnLayout {
                id: fdContent
                width: parent.width
                spacing: 16

                // 档案编辑
                GlassCard {
                    Layout.fillWidth: true
                    implicitHeight: fdArchive.implicitHeight + 40
                    ColumnLayout {
                        id: fdArchive
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 10
                        Text { text: "养殖场档案"; color: Theme.text; font.pixelSize: Theme.fontBody; font.bold: true }
                        AppTextField { id: efName; Layout.fillWidth: true; placeholderText: "名称"; text: Backend.currentFarm.name || "" }
                        AppTextField { id: efLocation; Layout.fillWidth: true; placeholderText: "位置"; text: Backend.currentFarm.location || "" }
                        AppTextField { id: efSpecies; Layout.fillWidth: true; placeholderText: "鱼种"; text: Backend.currentFarm.species || "" }
                        AppTextField { id: efWater; Layout.fillWidth: true; placeholderText: "水体类型"; text: Backend.currentFarm.waterType || "" }
                        AppTextField { id: efDesc; Layout.fillWidth: true; placeholderText: "描述"; text: Backend.currentFarm.description || "" }
                    }
                }

                // 汇总指标
                GlassCard {
                    Layout.fillWidth: true
                    implicitHeight: fdSummary.implicitHeight + 40
                    ColumnLayout {
                        id: fdSummary
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 10
                        Text { text: "汇总指标"; color: Theme.text; font.pixelSize: Theme.fontBody; font.bold: true }
                        RowLayout {
                            Layout.fillWidth: true
                            spacing: Theme.gap
                            StatTile {
                                Layout.fillWidth: true
                                label: "视频"
                                value: Backend.farmSummary.videoCount || 0
                                accent: Theme.accent
                            }
                            StatTile {
                                Layout.fillWidth: true
                                label: "任务"
                                value: Backend.farmSummary.jobCount || 0
                                accent: Theme.accent2
                            }
                            StatTile {
                                Layout.fillWidth: true
                                label: "报告"
                                value: Backend.farmSummary.reportCount || 0
                                accent: Theme.violet
                            }
                            StatTile {
                                Layout.fillWidth: true
                                label: "平均单帧鱼数"
                                value: Backend.farmSummary.averageFishPerFrame !== undefined
                                       ? Number(Backend.farmSummary.averageFishPerFrame).toFixed(1) : "—"
                                accent: Theme.teal
                            }
                        }
                    }
                }

                // 养殖建议
                GlassCard {
                    Layout.fillWidth: true
                    visible: Backend.farmAdvice.items !== undefined && Backend.farmAdvice.items.length > 0
                    implicitHeight: fdAdvice.implicitHeight + 40
                    ColumnLayout {
                        id: fdAdvice
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 8
                        Text { text: "养殖建议"; color: Theme.text; font.pixelSize: Theme.fontBody; font.bold: true }
                        Repeater {
                            model: Backend.farmAdvice.items || []
                            delegate: Column {
                                Layout.fillWidth: true
                                spacing: 2
                                Text {
                                    text: "• " + modelData.title
                                    color: modelData.level === "action" ? Theme.warning : (modelData.level === "warning" ? Theme.warning : Theme.text)
                                    font.pixelSize: 13
                                    font.bold: modelData.level !== "info"
                                }
                                Text { text: modelData.detail; color: Theme.textMuted; font.pixelSize: 12; wrapMode: Text.WordWrap; width: parent.width }
                            }
                        }
                    }
                }

                // 报告归档
                GlassCard {
                    Layout.fillWidth: true
                    implicitHeight: fdReports.implicitHeight + 40
                    ColumnLayout {
                        id: fdReports
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 8
                        Text { text: "报告归档"; color: Theme.text; font.pixelSize: Theme.fontBody; font.bold: true }
                        Repeater {
                            model: Backend.farmReports
                            delegate: Rectangle {
                                Layout.fillWidth: true
                                height: 38
                                radius: Theme.radiusSmall
                                color: reportHover.hovered ? Qt.rgba(0.10, 0.22, 0.36, 0.9)
                                                          : Qt.rgba(0.07, 0.15, 0.25, 0.75)
                                border.width: 1
                                border.color: reportHover.hovered ? Theme.outline : "transparent"

                                RowLayout {
                                    anchors.fill: parent
                                    anchors.leftMargin: 12
                                    anchors.rightMargin: 12
                                    spacing: 10
                                    Text {
                                        text: modelData.fileName || ""
                                        color: Theme.text
                                        font.pixelSize: Theme.fontCaption
                                        elide: Text.ElideRight
                                        Layout.fillWidth: true
                                    }
                                    Rectangle {
                                        width: stText.implicitWidth + 16
                                        height: 20
                                        radius: 10
                                        color: Qt.rgba(Theme.statusColor(modelData.status).r,
                                                       Theme.statusColor(modelData.status).g,
                                                       Theme.statusColor(modelData.status).b, 0.16)
                                        border.color: Qt.rgba(Theme.statusColor(modelData.status).r,
                                                              Theme.statusColor(modelData.status).g,
                                                              Theme.statusColor(modelData.status).b, 0.5)
                                        Text {
                                            id: stText
                                            anchors.centerIn: parent
                                            text: modelData.status || ""
                                            color: Theme.statusColor(modelData.status)
                                            font.pixelSize: 10
                                        }
                                    }
                                    Text {
                                        text: (modelData.createdAt || "").substring(0, 10)
                                        color: Theme.textMuted
                                        font.pixelSize: 10
                                    }
                                }

                                MouseArea {
                                    id: reportHover
                                    anchors.fill: parent
                                    hoverEnabled: true
                                    acceptedButtons: Qt.NoButton
                                }
                            }
                        }
                        Text { visible: Backend.farmReports.length === 0; text: "暂无归档报告"; color: Theme.textMuted; font.pixelSize: 12 }
                    }
                }

                // 照片
                GlassCard {
                    Layout.fillWidth: true
                    implicitHeight: fdPhotos.implicitHeight + 40
                    ColumnLayout {
                        id: fdPhotos
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 10
                        RowLayout {
                            Layout.fillWidth: true
                            Text { text: "养殖场照片"; color: Theme.text; font.pixelSize: Theme.fontBody; font.bold: true; Layout.fillWidth: true }
                            AppButton {
                                Layout.alignment: Qt.AlignVCenter
                                Layout.preferredHeight: 32
                                text: "+ 上传照片"
                                variant: "ghost"
                                fontSize: 12
                                onClicked: photoDialog.open()
                            }
                        }
                        GridView {
                            Layout.fillWidth: true
                            Layout.preferredHeight: 160
                            clip: true
                            cellWidth: 150
                            cellHeight: 150
                            model: Backend.farmPhotos
                            delegate: Rectangle {
                                width: 138; height: 138; radius: 10; color: Theme.bg1; border.color: Theme.border
                                Image {
                                    anchors.fill: parent
                                    anchors.margins: 4
                                    source: Backend.imageSource(modelData.url || "")
                                    fillMode: Image.PreserveAspectCrop
                                    smooth: true
                                }
                            }
                        }
                        Text { visible: Backend.farmPhotos.length === 0; text: "暂无照片"; color: Theme.textMuted; font.pixelSize: 12 }
                    }
                }
            }
            ScrollBar.vertical: ScrollBar { policy: ScrollBar.AsNeeded }
        }
    }

    FileDialog {
        id: photoDialog
        title: "选择养殖场照片"
        fileMode: FileDialog.OpenFile
        nameFilters: ["图片 (*.jpg *.jpeg *.png *.webp)"]
        onAccepted: {
            Backend.uploadFarmPhoto(farmId, photoDialog.selectedFile, "")
            Backend.listFarmPhotos(farmId, 1, 60)
        }
    }
}
