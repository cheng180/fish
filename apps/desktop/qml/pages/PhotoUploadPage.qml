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

    ColumnLayout {
        anchors.centerIn: parent
        width: 560
        spacing: 20

        Text {
            text: "照片工作台"
            color: Theme.text
            font.pixelSize: 26
            font.bold: true
        }
        Text {
            text: "上传单图 / 多图 / ZIP，逐张识别鱼种与数量"
            color: Theme.textMuted
            font.pixelSize: 14
        }

        GlassCard {
            Layout.fillWidth: true
            implicitHeight: phForm.implicitHeight + 52
            ColumnLayout {
                id: phForm
                anchors.fill: parent
                anchors.margins: 26
                spacing: 14

                Text { text: "挂靠养殖场（可选）"; color: Theme.textMuted; font.pixelSize: 12 }
                ComboBox {
                    id: farmBox
                    Layout.fillWidth: true
                    model: Backend.farms
                    textRole: "name"
                    currentIndex: -1
                    background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
                    contentItem: Text { text: farmBox.currentIndex >= 0 ? Backend.farms[farmBox.currentIndex].name : "不挂靠养殖场"; color: Theme.text; verticalAlignment: Text.AlignVCenter; leftPadding: 10 }
                }

                Rectangle {
                    Layout.fillWidth: true
                    height: 120
                    radius: 12
                    color: Theme.bg1
                    border.color: Theme.border
                    Column {
                        anchors.centerIn: parent
                        spacing: 8
                        Text {
                            anchors.horizontalCenter: parent.horizontalCenter
                            text: root.selectedFiles.length > 0 ? ("已选 " + root.selectedFiles.length + " 个文件") : "点击选择图片或 ZIP"
                            color: root.selectedFiles.length > 0 ? Theme.accent2 : Theme.textMuted
                            font.pixelSize: 14
                        }
                        Text {
                            anchors.horizontalCenter: parent.horizontalCenter
                            text: "jpg / png / webp / zip，一次 ≤ 50 个文件"
                            color: Theme.textMuted
                            font.pixelSize: 11
                        }
                    }
                    MouseArea {
                        anchors.fill: parent
                        cursorShape: Qt.PointingHandCursor
                        onClicked: photoDialog.open()
                    }
                }

                Rectangle {
                    Layout.fillWidth: true
                    height: 46
                    radius: 10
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
                            var fid = farmBox.currentIndex >= 0 ? Backend.farms[farmBox.currentIndex].id : ""
                            var urls = []
                            for (var i = 0; i < root.selectedFiles.length; i++)
                                urls.push(root.selectedFiles[i].toString())
                            Backend.uploadPhotoAnalysis(urls, fid)
                        }
                    }
                }
            }
        }
    }

    property var selectedFiles: []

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
