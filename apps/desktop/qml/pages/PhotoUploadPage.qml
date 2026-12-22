import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Dialogs
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal jobStarted(string jobId)
    signal openJob(string jobId)

    Component.onCompleted: Backend.listFarms(1, 60, "")

    property var selectedFiles: []
    property string pendingJobId: ""
    property string farmName: ""

    // 供拖放（页面内拖放区或窗口级拖入）调用：按扩展名过滤后追加到本批次（上限 50）
    function acceptDroppedPhotos(urls) {
        var arr = root.selectedFiles.slice()
        for (var i = 0; i < urls.length && arr.length < 50; ++i) {
            var p = urls[i].toString()
            if (/\.(jpg|jpeg|png|webp|zip)$/i.test(p))
                arr.push(p)
        }
        if (arr.length !== root.selectedFiles.length) {
            root.selectedFiles = arr
            root.pendingJobId = ""
        }
        return true
    }

    function zipCount() {
        var n = 0
        for (var i = 0; i < selectedFiles.length; ++i)
            if (selectedFiles[i].toString().toLowerCase().endsWith(".zip")) n++
        return n
    }
    function totalBytes() {
        var sum = 0
        for (var i = 0; i < selectedFiles.length; ++i)
            sum += Backend.localFileSize(selectedFiles[i].toString())
        return sum
    }
    function formatBytes(b) {
        if (!b) return "—"
        if (b < 1024) return Math.round(b) + " B"
        if (b < 1024 * 1024) return (b / 1024).toFixed(1) + " KB"
        return (b / 1024 / 1024).toFixed(1) + " MB"
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: Theme.pagePadding
        spacing: Theme.gap

        PageHeader {
            Layout.fillWidth: true
            title: "照片工作台"
            subtitle: "上传单图 / 多图 / ZIP，逐张识别鱼种与数量"
            badge: "JPG · PNG · WEBP · ZIP"
        }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: Theme.gap

            // —— 01 / 输入 ——
            GlassCard {
                Layout.fillWidth: true
                Layout.preferredWidth: 600
                Layout.fillHeight: true

                ColumnLayout {
                    id: phForm
                    anchors.fill: parent
                    anchors.margins: 24
                    spacing: 12

                    Column {
                        spacing: 2
                        Text {
                            text: "01 / INPUT"
                            color: Theme.accent2
                            font.pixelSize: 10
                            font.letterSpacing: 1.6
                        }
                        Text {
                            text: "选择照片或 ZIP"
                            color: Theme.text
                            font.pixelSize: Theme.fontSubtitle
                            font.bold: true
                        }
                    }

                    Text {
                        text: "归属养殖场"
                        color: Theme.textMuted
                        font.pixelSize: Theme.fontCaption
                    }
                    ComboBox {
                        id: farmBox
                        Layout.fillWidth: true
                        model: Backend.farms
                        textRole: "name"
                        currentIndex: -1
                        onCurrentIndexChanged: {
                            root.farmName = currentIndex >= 0 ? Backend.farms[currentIndex].name : ""
                        }
                        background: Rectangle {
                            color: Theme.bg1
                            radius: Theme.radiusSmall
                            border.color: Theme.border
                        }
                        contentItem: Text {
                            text: farmBox.currentIndex >= 0
                                  ? Backend.farms[farmBox.currentIndex].name
                                  : "不指定养殖场"
                            color: Theme.text
                            verticalAlignment: Text.AlignVCenter
                            leftPadding: 10
                        }
                    }

                    Text {
                        Layout.fillWidth: true
                        visible: Backend.farms && Backend.farms.length === 0
                        text: "还没有养殖场，先到「养殖场」新建一个，照片才能按农场归档。"
                        color: Theme.warning
                        font.pixelSize: Theme.fontCaption
                        wrapMode: Text.WordWrap
                    }

                    ModelSelector {
                        id: modelBox
                        Layout.fillWidth: true
                        usageHint: "本批照片将使用"
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                        Layout.minimumHeight: 170
                        radius: Theme.radius
                        color: Qt.rgba(0.06, 0.13, 0.22, 0.75)
                        border.color: (dropHover.hovered || photoDrop.containsDrag)
                                      ? Theme.accent : Theme.border
                        border.width: (dropHover.hovered || photoDrop.containsDrag) ? 2 : 1

                        Column {
                            anchors.centerIn: parent
                            spacing: 8
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: "↥"
                                color: Theme.accent2
                                font.pixelSize: 34
                            }
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: root.selectedFiles.length > 0
                                      ? ("已选 " + root.selectedFiles.length + " 个文件")
                                      : "选择照片或 ZIP"
                                color: root.selectedFiles.length > 0 ? Theme.accent2 : Theme.text
                                font.pixelSize: 15
                                font.bold: true
                            }
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: "把照片 / ZIP 拖到这里，或点击选择 · 可多选；单文件 ≤ 25 MB，一次最多 50 个"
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

                        // 从资源管理器拖入图片 / ZIP（支持多选，追加到本批次）
                        DropArea {
                            id: photoDrop
                            anchors.fill: parent

                            onEntered: function(drag) { drag.acceptProposedAction() }

                            onDropped: function(drop) {
                                if (!drop.hasUrls || drop.urls.length === 0)
                                    return
                                var urls = []
                                for (var i = 0; i < drop.urls.length; ++i)
                                    urls.push(drop.urls[i].toString())
                                root.acceptDroppedPhotos(urls)
                                drop.acceptProposedAction()
                            }
                        }
                    }

                    AppButton {
                        Layout.fillWidth: true
                        Layout.preferredHeight: 46
                        text: "提交分析"
                        fontSize: 15
                        enabled: root.selectedFiles.length > 0
                        onClicked: {
                            var fid = farmBox.currentIndex >= 0
                                    ? Backend.farms[farmBox.currentIndex].id : ""
                            root.farmName = farmBox.currentIndex >= 0
                                    ? Backend.farms[farmBox.currentIndex].name : ""
                            var urls = []
                            for (var i = 0; i < root.selectedFiles.length; i++)
                                urls.push(root.selectedFiles[i].toString())
                            Backend.uploadPhotoAnalysis(urls, fid, modelBox.modelVersion)
                        }
                    }
                }
            }

            // —— 右：本批次文件 + 说明 ——
            ColumnLayout {
                Layout.preferredWidth: 360
                Layout.fillHeight: true
                spacing: Theme.gap

                GlassCard {
                    Layout.fillWidth: true
                    Layout.fillHeight: true

                    ColumnLayout {
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 8

                        RowLayout {
                            Layout.fillWidth: true
                            Column {
                                spacing: 2
                                Text {
                                    text: "02 / SELECTION"
                                    color: Theme.accent2
                                    font.pixelSize: 10
                                    font.letterSpacing: 1.6
                                }
                                Text {
                                    text: "本批次文件"
                                    color: Theme.text
                                    font.pixelSize: Theme.fontSubtitle
                                    font.bold: true
                                }
                            }
                            Item { Layout.fillWidth: true }
                            Rectangle {
                                width: cntText.implicitWidth + 18
                                height: 22
                                radius: 11
                                color: Theme.accentSoft
                                border.color: Theme.outline
                                Text {
                                    id: cntText
                                    anchors.centerIn: parent
                                    text: root.selectedFiles.length + " 个文件"
                                    color: Theme.accent2
                                    font.pixelSize: 10
                                    font.bold: true
                                }
                            }
                        }

                        Rectangle { Layout.fillWidth: true; height: 1; color: Theme.border; opacity: 0.5 }

                        MetricRow { label: "文件数"; value: "" + root.selectedFiles.length }
                        MetricRow {
                            label: "总大小"
                            value: root.selectedFiles.length > 0 ? root.formatBytes(root.totalBytes()) : "—"
                        }
                        MetricRow {
                            label: "压缩包"
                            value: root.zipCount() > 0 ? (root.zipCount() + " 个 ZIP") : "无"
                        }
                        MetricRow {
                            label: "养殖场"
                            value: root.farmName !== "" ? root.farmName : "未指定"
                        }
                        MetricRow {
                            label: "状态"
                            value: root.pendingJobId !== "" ? "已排队，即将跳转" : "待提交"
                            valueColor: root.pendingJobId !== "" ? Theme.success : Theme.text
                        }

                        Item { Layout.fillHeight: true }

                        Text {
                            Layout.fillWidth: true
                            text: "提交后跳转到分析进度页；逐张分割与掩码标注图由模型服务完成。"
                            color: Theme.textMuted
                            font.pixelSize: Theme.fontCaption
                            wrapMode: Text.WordWrap
                        }
                    }
                }

                GlassCard {
                    Layout.fillWidth: true
                    implicitHeight: notes.implicitHeight + 36

                    ColumnLayout {
                        id: notes
                        anchors.fill: parent
                        anchors.margins: 18
                        spacing: 8

                        RowLayout {
                            Layout.fillWidth: true
                            Column {
                                spacing: 2
                                Text {
                                    text: "03 / NOTES"
                                    color: Theme.accent2
                                    font.pixelSize: 10
                                    font.letterSpacing: 1.6
                                }
                                Text {
                                    text: "照片批次怎么分析"
                                    color: Theme.text
                                    font.pixelSize: Theme.fontBody
                                    font.bold: true
                                }
                            }
                            Item { Layout.fillWidth: true }
                        }

                        Repeater {
                            model: [
                                ["输入", "单张 / 多张 / ZIP 批量"],
                                ["检测", "逐张识别鱼种与数量"],
                                ["报告", "汇总指标与明细"]
                            ]
                            delegate: RowLayout {
                                Layout.fillWidth: true
                                spacing: 8
                                Rectangle {
                                    width: 4; height: 4; radius: 2
                                    color: Theme.teal
                                    Layout.alignment: Qt.AlignVCenter
                                }
                                Text {
                                    text: modelData[0]
                                    color: Theme.text
                                    font.pixelSize: Theme.fontCaption
                                    font.bold: true
                                    Layout.preferredWidth: 40
                                }
                                Text {
                                    text: modelData[1]
                                    color: Theme.textMuted
                                    font.pixelSize: 10
                                    Layout.fillWidth: true
                                    elide: Text.ElideRight
                                }
                            }
                        }
                    }
                }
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
            root.pendingJobId = ""
        }
    }

    Connections {
        target: Backend
        function onUploadedPhotos(resp) {
            if (resp.job) {
                root.pendingJobId = resp.job.id
                root.jobStarted(resp.job.id)
            }
        }
    }
}
