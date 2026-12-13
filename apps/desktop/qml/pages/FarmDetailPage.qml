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
            Column {
                Layout.fillWidth: true
                Text {
                    text: Backend.currentFarm.name || "养殖场详情"
                    color: Theme.text
                    font.pixelSize: 24
                    font.bold: true
                }
                Text {
                    text: (Backend.currentFarm.location || "") + " · " + (Backend.currentFarm.species || "")
                    color: Theme.textMuted
                    font.pixelSize: 13
                }
            }
            Rectangle {
                height: 36; width: saveText.implicitWidth + 30; radius: 9; color: Theme.accent
                Text { id: saveText; anchors.centerIn: parent; text: "保存档案"; color: "white"; font.pixelSize: 14; font.bold: true }
                MouseArea {
                    anchors.fill: parent; cursorShape: Qt.PointingHandCursor
                    onClicked: {
                        Backend.updateFarm(farmId, {
                            name: efName.text, location: efLocation.text,
                            species: efSpecies.text, waterType: efWater.text,
                            description: efDesc.text
                        })
                    }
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
                        Text { text: "养殖场档案"; color: Theme.accent2; font.pixelSize: 14; font.bold: true }
                        TextField { id: efName; Layout.fillWidth: true; placeholderText: "名称"; text: Backend.currentFarm.name || ""; color: Theme.text; placeholderTextColor: Theme.textMuted; background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border } }
                        TextField { id: efLocation; Layout.fillWidth: true; placeholderText: "位置"; text: Backend.currentFarm.location || ""; color: Theme.text; placeholderTextColor: Theme.textMuted; background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border } }
                        TextField { id: efSpecies; Layout.fillWidth: true; placeholderText: "鱼种"; text: Backend.currentFarm.species || ""; color: Theme.text; placeholderTextColor: Theme.textMuted; background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border } }
                        TextField { id: efWater; Layout.fillWidth: true; placeholderText: "水体类型"; text: Backend.currentFarm.waterType || ""; color: Theme.text; placeholderTextColor: Theme.textMuted; background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border } }
                        TextField { id: efDesc; Layout.fillWidth: true; placeholderText: "描述"; text: Backend.currentFarm.description || ""; color: Theme.text; placeholderTextColor: Theme.textMuted; background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border } }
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
                        Text { text: "汇总指标"; color: Theme.accent2; font.pixelSize: 14; font.bold: true }
                        Row {
                            spacing: 26
                            Text { text: "视频 " + (Backend.farmSummary.videoCount || 0); color: Theme.text; font.pixelSize: 15 }
                            Text { text: "任务 " + (Backend.farmSummary.jobCount || 0); color: Theme.text; font.pixelSize: 15 }
                            Text { text: "报告 " + (Backend.farmSummary.reportCount || 0); color: Theme.text; font.pixelSize: 15 }
                            Text { text: "平均单帧鱼数 " + (Backend.farmSummary.averageFishPerFrame !== undefined ? Number(Backend.farmSummary.averageFishPerFrame).toFixed(1) : "-"); color: Theme.text; font.pixelSize: 15 }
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
                        Text { text: "养殖建议"; color: Theme.accent2; font.pixelSize: 14; font.bold: true }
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
                        Text { text: "报告归档"; color: Theme.accent2; font.pixelSize: 14; font.bold: true }
                        Repeater {
                            model: Backend.farmReports
                            delegate: Rectangle {
                                Layout.fillWidth: true
                                height: 30
                                color: "transparent"
                                Row {
                                    anchors.fill: parent
                                    spacing: 10
                                    Text { text: modelData.fileName || ""; color: Theme.text; font.pixelSize: 13; elide: Text.ElideRight; width: 260 }
                                    Text { text: modelData.status || ""; color: Theme.statusColor(modelData.status); font.pixelSize: 12 }
                                    Text { text: (modelData.createdAt || "").substring(0, 10); color: Theme.textMuted; font.pixelSize: 12 }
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
                            Text { text: "养殖场照片"; color: Theme.accent2; font.pixelSize: 14; font.bold: true; Layout.fillWidth: true }
                            Rectangle {
                                height: 32; width: upPhotoText.implicitWidth + 24; radius: 8; color: Theme.surface2
                                Text { id: upPhotoText; anchors.centerIn: parent; text: "+ 上传照片"; color: Theme.text; font.pixelSize: 13 }
                                MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: photoDialog.open() }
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
