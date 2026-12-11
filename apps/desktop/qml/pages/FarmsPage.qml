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
            Column {
                Layout.fillWidth: true
                Text {
                    text: "我的养殖场"
                    color: Theme.text
                    font.pixelSize: 24
                    font.bold: true
                }
                Text {
                    text: "管理养殖场档案、照片与养殖建议"
                    color: Theme.textMuted
                    font.pixelSize: 13
                }
            }
            Rectangle {
                height: 38
                width: newFarmText.implicitWidth + 30
                radius: 9
                color: Theme.accent
                Text {
                    id: newFarmText
                    anchors.centerIn: parent
                    text: "+ 新建养殖场"
                    color: "white"
                    font.pixelSize: 14
                    font.bold: true
                }
                MouseArea {
                    anchors.fill: parent
                    cursorShape: Qt.PointingHandCursor
                    onClicked: { clearForm(); farmDialog.open() }
                }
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
            color: Theme.surface2
            radius: Theme.radius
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
        background: Rectangle { color: Theme.surface; radius: Theme.radius; border.color: Theme.border }
        contentItem: ColumnLayout {
            spacing: 12
            TextField { id: fName; Layout.fillWidth: true; placeholderText: "名称（必填）"; color: Theme.text; placeholderTextColor: Theme.textMuted; background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border } }
            TextField { id: fLocation; Layout.fillWidth: true; placeholderText: "位置"; color: Theme.text; placeholderTextColor: Theme.textMuted; background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border } }
            RowLayout {
                spacing: 10
                TextField { id: fArea; Layout.fillWidth: true; placeholderText: "面积（亩）"; color: Theme.text; placeholderTextColor: Theme.textMuted; background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border } }
                TextField { id: fWater; Layout.fillWidth: true; placeholderText: "水体类型"; color: Theme.text; placeholderTextColor: Theme.textMuted; background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border } }
            }
            TextField { id: fSpecies; Layout.fillWidth: true; placeholderText: "鱼种"; color: Theme.text; placeholderTextColor: Theme.textMuted; background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border } }
            TextField { id: fDensity; Layout.fillWidth: true; placeholderText: "放养密度"; color: Theme.text; placeholderTextColor: Theme.textMuted; background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border } }
            TextField { id: fDesc; Layout.fillWidth: true; placeholderText: "描述"; color: Theme.text; placeholderTextColor: Theme.textMuted; background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border } }
            RowLayout {
                Layout.fillWidth: true
                spacing: 10
                Item { Layout.fillWidth: true }
                Button {
                    text: "取消"; onClicked: farmDialog.close()
                    background: Rectangle { color: Theme.surface2; radius: 8 }
                    contentItem: Text { text: parent.text; color: Theme.text; horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter }
                }
                Button {
                    text: "创建"
                    onClicked: {
                        var input = { name: fName.text, location: fLocation.text, species: fSpecies.text, description: fDesc.text }
                        if (fArea.text.length > 0) input.areaMu = Number(fArea.text)
                        if (fWater.text.length > 0) input.waterType = fWater.text
                        if (fDensity.text.length > 0) input.stockingDensity = Number(fDensity.text)
                        Backend.createFarm(input)
                        farmDialog.close()
                    }
                    background: Rectangle { color: Theme.accent; radius: 8 }
                    contentItem: Text { text: parent.text; color: "white"; horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter }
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
