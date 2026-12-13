import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Dialogs
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal jobStarted(string jobId)

    Component.onCompleted: Backend.listFarms(1, 60, "")

    property var selectedFiles: []

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: Theme.pagePadding
        spacing: Theme.gap

        PageHeader {
            Layout.fillWidth: true
            title: "照片工作台"
            subtitle: "上传单图 / 多图 / ZIP，逐张识别鱼种与数量"
            badge: "一次 ≤ 50 个文件"
        }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: Theme.gap

            GlassCard {
                Layout.fillWidth: true
                Layout.preferredWidth: 620
                Layout.fillHeight: true

                ColumnLayout {
                    id: phForm
                    anchors.fill: parent
                    anchors.margins: 26
                    spacing: 14

                    Text {
                        text: "挂靠养殖场（可选）"
                        color: Theme.textMuted
                        font.pixelSize: Theme.fontCaption
                    }
                    ComboBox {
                        id: farmBox
                        Layout.fillWidth: true
                        model: Backend.farms
                        textRole: "name"
                        currentIndex: -1
                        background: Rectangle {
                            color: Theme.bg1
                            radius: Theme.radiusSmall
                            border.color: Theme.border
                        }
                        contentItem: Text {
                            text: farmBox.currentIndex >= 0
                                  ? Backend.farms[farmBox.currentIndex].name
                                  : "不挂靠养殖场"
                            color: Theme.text
                            verticalAlignment: Text.AlignVCenter
                            leftPadding: 10
                        }
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                        Layout.minimumHeight: 170
                        radius: Theme.radius
                        color: Qt.rgba(0.06, 0.13, 0.22, 0.75)
                        border.color: dropHover.hovered ? Theme.accent : Theme.border
                        border.width: dropHover.hovered ? 2 : 1

                        Column {
                            anchors.centerIn: parent
                            spacing: 10
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: "🖼"
                                font.pixelSize: 34
                                opacity: 0.85
                            }
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: root.selectedFiles.length > 0
                                      ? ("已选 " + root.selectedFiles.length + " 个文件")
                                      : "点击选择图片或 ZIP"
                                color: root.selectedFiles.length > 0 ? Theme.accent2 : Theme.text
                                font.pixelSize: 15
                                font.bold: true
                            }
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: "jpg / png / webp / zip，一次 ≤ 50 个文件"
                                color: Theme.textMuted
                                font.pixelSize: Theme.fontCaption
                            }
                        }
                        MouseArea {
                            id: dropHover
                            anchors.fill: parent
                            hoverEnabled: true
                            cursorShape: Qt.PointingHandCursor
                            onClicked: photoDialog.open()
                        }
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        height: 46
                        radius: Theme.radiusSmall
                        color: Theme.accent
                        opacity: root.selectedFiles.length > 0 ? 1 : 0.5
                        Text {
                            anchors.centerIn: parent
                            text: "上传并分析"
                            color: "white"
                            font.pixelSize: 15
                            font.bold: true
                        }
                        MouseArea {
                            anchors.fill: parent
                            cursorShape: Qt.PointingHandCursor
                            enabled: root.selectedFiles.length > 0
                            onClicked: {
                                var fid = farmBox.currentIndex >= 0
                                        ? Backend.farms[farmBox.currentIndex].id : ""
                                var urls = []
                                for (var i = 0; i < root.selectedFiles.length; i++)
                                    urls.push(root.selectedFiles[i].toString())
                                Backend.uploadPhotoAnalysis(urls, fid)
                            }
                        }
                    }
                }
            }

            ColumnLayout {
                Layout.preferredWidth: 320
                Layout.fillHeight: true
                spacing: Theme.gap

                GlassCard {
                    Layout.fillWidth: true
                    implicitHeight: tips.implicitHeight + 40

                    ColumnLayout {
                        id: tips
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 10

                        Text {
                            text: "支持格式"
                            color: Theme.text
                            font.pixelSize: Theme.fontBody
                            font.bold: true
                        }
                        Repeater {
                            model: ["jpg / jpeg / png / webp", "可打包成 zip 批量上传", "单次最多 50 个文件"]
                            delegate: RowLayout {
                                spacing: 8
                                Rectangle {
                                    width: 5; height: 5; radius: 3
                                    color: Theme.teal
                                    Layout.alignment: Qt.AlignVCenter
                                }
                                Text {
                                    text: modelData
                                    color: Theme.textMuted
                                    font.pixelSize: Theme.fontCaption
                                    Layout.fillWidth: true
                                    wrapMode: Text.WordWrap
                                }
                            }
                        }
                    }
                }

                GlassCard {
                    Layout.fillWidth: true
                    implicitHeight: steps.implicitHeight + 40

                    ColumnLayout {
                        id: steps
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 10

                        Text {
                            text: "分析流程"
                            color: Theme.text
                            font.pixelSize: Theme.fontBody
                            font.bold: true
                        }
                        Repeater {
                            model: [
                                ["1", "上传图片", "单图或批量 ZIP"],
                                ["2", "逐张识别", "鱼种与数量统计"],
                                ["3", "查看报告", "汇总指标与明细"]
                            ]
                            delegate: RowLayout {
                                spacing: 10
                                Rectangle {
                                    width: 20; height: 20; radius: 10
                                    color: Theme.accentSoft
                                    border.color: Theme.outline
                                    Layout.alignment: Qt.AlignTop
                                    Text {
                                        anchors.centerIn: parent
                                        text: modelData[0]
                                        color: Theme.accent2
                                        font.pixelSize: 11
                                        font.bold: true
                                    }
                                }
                                ColumnLayout {
                                    Layout.fillWidth: true
                                    spacing: 1
                                    Text {
                                        text: modelData[1]
                                        color: Theme.text
                                        font.pixelSize: Theme.fontCaption
                                        font.bold: true
                                    }
                                    Text {
                                        text: modelData[2]
                                        color: Theme.textMuted
                                        font.pixelSize: 10
                                        wrapMode: Text.WordWrap
                                        Layout.fillWidth: true
                                    }
                                }
                            }
                        }
                    }
                }

                Item { Layout.fillHeight: true }
            }
        }
    }

    FileDialog {
        id: photoDialog
        title: "选择图片或 ZIP"
        fileMode: FileDialog.OpenFiles
        nameFilters: ["图片/压缩包 (*.jpg *.jpeg *.png *.webp *.zip)"]
        onAccepted: {
            // 转成纯字符串列表（QUrl 直接传给 C++ 会丢值）
            var arr = []
            for (var i = 0; i < photoDialog.selectedFiles.length; i++)
                arr.push(photoDialog.selectedFiles[i].toString())
            root.selectedFiles = arr
        }
    }

    Connections {
        target: Backend
        function onUploadedPhotos(resp) { if (resp.job) root.jobStarted(resp.job.id) }
    }
}
