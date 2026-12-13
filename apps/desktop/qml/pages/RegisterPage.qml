import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    property string nextModule: ""
    signal back()

    // 左侧品牌区：与登录页保持一致（窄窗自动隐藏）
    Column {
        id: brand
        visible: root.width > 1050
        anchors.left: parent.left
        anchors.leftMargin: 64
        anchors.verticalCenter: parent.verticalCenter
        width: 360
        spacing: 14

        Image {
            source: "qrc:/assets/fish.png"
            width: 80
            height: 80
        }
        Text {
            text: "加入 Fish Vision"
            color: Theme.text
            font.pixelSize: 34
            font.bold: true
            font.letterSpacing: 1
        }
        Text {
            text: "注册后即可建立养殖场档案、上传视频与照片，获取识别与分析报告。"
            color: Theme.textMuted
            font.pixelSize: Theme.fontBody
            wrapMode: Text.WordWrap
            width: parent.width
        }
        Rectangle {
            width: 120
            height: 2
            radius: 1
            gradient: Gradient {
                orientation: Gradient.Horizontal
                GradientStop { position: 0.0; color: Theme.accent }
                GradientStop { position: 1.0; color: "transparent" }
            }
        }
        Repeater {
            model: ["一个账号管理多个养殖场", "分析结果自动归档", "支持管理员统一查看"]
            delegate: Row {
                spacing: 9
                Rectangle {
                    width: 5; height: 5; radius: 3
                    color: Theme.teal
                    anchors.verticalCenter: parent.verticalCenter
                }
                Text {
                    text: modelData
                    color: Theme.textMuted
                    font.pixelSize: Theme.fontBody
                    anchors.verticalCenter: parent.verticalCenter
                }
            }
        }
    }

    GlassCard {
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.horizontalCenterOffset: brand.visible ? 210 : 0
        anchors.verticalCenter: parent.verticalCenter
        width: 420
        height: regForm.implicitHeight + 68

        ColumnLayout {
            id: regForm
            anchors.fill: parent
            anchors.margins: 34
            spacing: 13

            Text {
                text: "注册"
                color: Theme.text
                font.pixelSize: 26
                font.bold: true
            }
            Text {
                text: "创建你的 Fish Vision 账号"
                color: Theme.textMuted
                font.pixelSize: 13
            }

            AppTextField {
                id: regUsername
                Layout.fillWidth: true
                placeholderText: "用户名（3-64 字符）"
                color: Theme.text
                placeholderTextColor: Theme.textMuted
                background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
            }
            AppTextField {
                id: regEmail
                Layout.fillWidth: true
                placeholderText: "邮箱"
                color: Theme.text
                placeholderTextColor: Theme.textMuted
                background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
            }
            RowLayout {
                spacing: 10
                AppTextField {
                    id: regCode
                    Layout.fillWidth: true
                    placeholderText: "邮箱验证码（6 位数字）"
                    color: Theme.text
                    placeholderTextColor: Theme.textMuted
                    background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
                }
                Button {
                    text: Backend.emailCodeCooldown > 0 ? (Backend.emailCodeCooldown + "s") : "发送验证码"
                    enabled: Backend.emailCodeCooldown <= 0
                    onClicked: Backend.requestEmailCode(regEmail.text, true)
                    background: Rectangle { color: Theme.surface2; radius: 8 }
                    contentItem: Text { text: parent.text; color: Theme.text; horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter }
                }
            }
            AppTextField {
                id: regPassword
                Layout.fillWidth: true
                placeholderText: "密码（至少 8 位）"
                echoMode: TextInput.Password
                color: Theme.text
                placeholderTextColor: Theme.textMuted
                background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
            }

            Rectangle {
                Layout.fillWidth: true
                height: 44
                radius: 10
                color: Theme.accent
                Text {
                    anchors.centerIn: parent
                    text: "注册并登录"
                    color: "white"
                    font.pixelSize: 15
                    font.bold: true
                }
                MouseArea {
                    anchors.fill: parent
                    cursorShape: Qt.PointingHandCursor
                    onClicked: Backend.registerUser(regUsername.text, regEmail.text, regCode.text, regPassword.text)
                }
            }

            Text {
                Layout.alignment: Qt.AlignHCenter
                text: "← 返回登录"
                color: Theme.accent2
                font.pixelSize: 13
                MouseArea {
                    anchors.fill: parent
                    cursorShape: Qt.PointingHandCursor
                    onClicked: root.back()
                }
            }
        }
    }
}
