import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal openFarm(string id)

    Component.onCompleted: Backend.listFarms(1, 60, "")

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 26
        spacing: 18

        RowLayout {
            Layout.fillWidth: true
            spacing: Theme.gap

            PageHeader {
                Layout.fillWidth: true
                title: "我的养殖场"
                subtitle: "管理养殖场档案、照片与养殖建议"
                badge: "共 " + (Backend.farms ? Backend.farms.length : 0) + " 个"
            }

            AppButton {
                Layout.alignment: Qt.AlignVCenter
                Layout.preferredHeight: 38
                text: "+ 新建养殖场"
                fontSize: 14
                onClicked: { clearForm(); farmDialog.open() }
            }
        }

        // 卡片网格
        GridView {
            id: grid
            Layout.fillWidth: true
            Layout.fillHeight: true
            clip: true
            cellWidth: 300
            cellHeight: 190
            model: Backend.farms
            delegate: farmCard
        }

        Text {
            Layout.fillWidth: true
            visible: grid.count === 0
            text: "还没有养殖场，点击「新建养殖场」开始"
            color: Theme.textMuted
            horizontalAlignment: Text.AlignHCenter
            font.pixelSize: 14
        }
    }

    Component {
        id: farmCard
        GlassCard {
            width: grid.cellWidth - 18
            height: grid.cellHeight - 18
            MouseArea {
                anchors.fill: parent
                cursorShape: Qt.PointingHandCursor
                onClicked: root.openFarm(modelData.id)
            }
            Column {
                anchors.fill: parent
                anchors.margins: 20
                spacing: 8
                Text {
                    text: modelData.name || "未命名"
                    color: Theme.text
                    font.pixelSize: 18
                    font.bold: true
                    elide: Text.ElideRight
                    width: parent.width
                }
                Text {
                    text: (modelData.location || "未填写位置") + " · " + (modelData.species || "未填写鱼种")
                    color: Theme.textMuted
                    font.pixelSize: 12
                    elide: Text.ElideRight
                    width: parent.width
                }
                Item { width: 1; height: 1 }
                Row {
                    spacing: 14
                    Text { text: "视频 " + (modelData.videoCount || 0); color: Theme.accent2; font.pixelSize: 12 }
                    Text { text: "报告 " + (modelData.reportCount || 0); color: Theme.accent2; font.pixelSize: 12 }
                    Text { text: "照片 " + (modelData.photoCount || 0); color: Theme.accent2; font.pixelSize: 12 }
                }
                Text {
                    text: "进入详情  →"
                    color: Theme.textMuted
                    font.pixelSize: 12
                }
            }
        }
    }

    // 新建/编辑对话框
    Dialog {
        id: farmDialog
        title: "新建养殖场"
        modal: true
        anchors.centerIn: parent
        width: 460
        header: Rectangle {
            height: 46
            color: "transparent"
            Text {
                anchors.left: parent.left
                anchors.leftMargin: 18
                anchors.verticalCenter: parent.verticalCenter
                text: farmDialog.title
                color: Theme.text
                font.pixelSize: 15
                font.bold: true
            }
        }
        background: Rectangle {
            radius: Theme.radius
            border.color: Theme.border
            border.width: 1
            gradient: Gradient {
                GradientStop { position: 0.0; color: Theme.glassTop }
                GradientStop { position: 1.0; color: Theme.glassBottom }
            }
        }
        contentItem: ColumnLayout {
            spacing: 12
            AppTextField { id: fName; Layout.fillWidth: true; placeholderText: "名称（必填）" }
            AppTextField { id: fLocation; Layout.fillWidth: true; placeholderText: "位置" }
            RowLayout {
                spacing: 10
                AppTextField { id: fArea; Layout.fillWidth: true; placeholderText: "面积（亩）" }
                AppTextField { id: fWater; Layout.fillWidth: true; placeholderText: "水体类型" }
            }
            AppTextField { id: fSpecies; Layout.fillWidth: true; placeholderText: "鱼种" }
            AppTextField { id: fDensity; Layout.fillWidth: true; placeholderText: "放养密度" }
            AppTextField { id: fDesc; Layout.fillWidth: true; placeholderText: "描述" }
            RowLayout {
                Layout.fillWidth: true
                spacing: 10
                Item { Layout.fillWidth: true }
                AppButton {
                    Layout.preferredHeight: 38
                    text: "取消"
                    variant: "ghost"
                    onClicked: farmDialog.close()
                }
                AppButton {
                    Layout.preferredHeight: 38
                    text: "创建"
                    onClicked: {
                        var input = { name: fName.text, location: fLocation.text, species: fSpecies.text, description: fDesc.text }
                        if (fArea.text.length > 0) input.areaMu = Number(fArea.text)
                        if (fWater.text.length > 0) input.waterType = fWater.text
                        if (fDensity.text.length > 0) input.stockingDensity = Number(fDensity.text)
                        Backend.createFarm(input)
                        farmDialog.close()
                    }
                }
            }
        }
    }

    Connections {
        target: Backend
        function onCreatedFarm(farm) { Backend.listFarms(1, 60, "") }
    }

    function clearForm() {
        fName.text = ""; fLocation.text = ""; fArea.text = ""
        fWater.text = ""; fSpecies.text = ""; fDensity.text = ""; fDesc.text = ""
    }
}
