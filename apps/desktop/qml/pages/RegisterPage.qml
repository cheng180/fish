import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    property string nextModule: ""
    signal back()

    WaveBackground { anchors.fill: parent }

    GlassCard {
        anchors.centerIn: parent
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

            TextField {
                id: regUsername
                Layout.fillWidth: true
                placeholderText: "用户名（3-64 字符）"
                color: Theme.text
                placeholderTextColor: Theme.textMuted
                background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
            }
            TextField {
                id: regEmail
                Layout.fillWidth: true
                placeholderText: "邮箱"
                color: Theme.text
                placeholderTextColor: Theme.textMuted
                background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
            }
            RowLayout {
                spacing: 10
                TextField {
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
            TextField {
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
