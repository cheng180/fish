import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal openRegister()

    // 进入登录页自动拉取验证码
    Component.onCompleted: Backend.getCaptcha()

    // 验证码错误时自动换一张
    Connections {
        target: Backend
        function onLastErrorChanged() {
            if (Backend.lastError.code === "CODE_INVALID")
                Backend.getCaptcha()
        }
    }

    GlassCard {
        anchors.centerIn: parent
        width: 420
        height: loginForm.implicitHeight + 68

        ColumnLayout {
            id: loginForm
            anchors.fill: parent
            anchors.margins: 34
            spacing: 14

            Text {
                text: "登录"
                color: Theme.text
                font.pixelSize: 26
                font.bold: true
            }
            Text {
                text: "潜入 Fish Vision 分析系统"
                color: Theme.textMuted
                font.pixelSize: 13
            }

            // 模式切换
            RowLayout {
                id: modeRow
                Layout.fillWidth: true
                spacing: 0
                Rectangle {
                    Layout.fillWidth: true; Layout.preferredHeight: 34; radius: 8
                    color: loginMode === "password" ? Theme.accent : "transparent"
                    Text {
                        anchors.centerIn: parent
                        text: "密码登录"
                        color: loginMode === "password" ? "white" : Theme.textMuted
                        font.pixelSize: 13
                    }
                    MouseArea {
                        anchors.fill: parent
                        onClicked: loginMode = "password"
                    }
                }
                Rectangle {
                    Layout.fillWidth: true; Layout.preferredHeight: 34; radius: 8
                    color: loginMode === "email" ? Theme.accent : "transparent"
                    Text {
                        anchors.centerIn: parent
                        text: "邮箱验证码"
                        color: loginMode === "email" ? "white" : Theme.textMuted
                        font.pixelSize: 13
                    }
                    MouseArea {
                        anchors.fill: parent
                        onClicked: loginMode = "email"
                    }
                }
            }

            ColumnLayout {
                id: form
                spacing: 12
                visible: loginMode === "password"

                TextField {
                    id: usernameField
                    Layout.fillWidth: true
                    placeholderText: "用户名或邮箱"
                    color: Theme.text
                    placeholderTextColor: Theme.textMuted
                    background: Rectangle {
                        color: Theme.bg1
                        radius: 8
                        border.color: Theme.border
                    }
                }
                TextField {
                    id: passwordField
                    Layout.fillWidth: true
                    placeholderText: "密码"
                    echoMode: TextInput.Password
                    color: Theme.text
                    placeholderTextColor: Theme.textMuted
                    background: Rectangle {
                        color: Theme.bg1
                        radius: 8
                        border.color: Theme.border
                    }
                }
                RowLayout {
                    spacing: 10
                    TextField {
                        id: captchaField
                        Layout.fillWidth: true
                        placeholderText: "图形验证码"
                        color: Theme.text
                        placeholderTextColor: Theme.textMuted
                        background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
                    }
                    Rectangle {
                        Layout.preferredWidth: 120
                        Layout.preferredHeight: 40
                        radius: 8
                        color: Theme.bg1
                        border.color: Theme.border
                        clip: true
                        Image {
                            anchors.fill: parent
                            anchors.margins: 2
                            source: Backend.captchaSvg
                            fillMode: Image.PreserveAspectFit
                            cache: false
                        }
                        MouseArea {
                            anchors.fill: parent
                            cursorShape: Qt.PointingHandCursor
                            onClicked: Backend.getCaptcha()
                        }
                    }
                }
            }

            ColumnLayout {
                id: emailForm
                spacing: 12
                visible: loginMode === "email"

                TextField {
                    id: loginEmailField
                    Layout.fillWidth: true
                    placeholderText: "邮箱"
                    color: Theme.text
                    placeholderTextColor: Theme.textMuted
                    background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
                }
                RowLayout {
                    spacing: 10
                    TextField {
                        id: loginCodeField
                        Layout.fillWidth: true
                        placeholderText: "6 位验证码"
                        color: Theme.text
                        placeholderTextColor: Theme.textMuted
                        background: Rectangle { color: Theme.bg1; radius: 8; border.color: Theme.border }
                    }
                    Button {
                        text: "发送"
                        onClicked: Backend.requestEmailCode(loginEmailField.text, false)
                        background: Rectangle { color: Theme.surface2; radius: 8 }
                        contentItem: Text { text: parent.text; color: Theme.text; horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter }
                    }
                }
            }

            // 登录按钮
            Rectangle {
                Layout.fillWidth: true
                height: 44
                radius: 10
                color: Theme.accent
                Text {
                    anchors.centerIn: parent
                    text: "登录"
                    color: "white"
                    font.pixelSize: 15
                    font.bold: true
                }
                MouseArea {
                    anchors.fill: parent
                    cursorShape: Qt.PointingHandCursor
                    onClicked: {
                        if (loginMode === "password")
                            Backend.login(usernameField.text, passwordField.text,
                                          Backend.captchaId, captchaField.text)
                        else
                            Backend.loginWithEmailCode(loginEmailField.text, loginCodeField.text)
                    }
                }
            }

            Row {
                Layout.alignment: Qt.AlignHCenter
                spacing: 6
                Text {
                    text: "没有账号？"
                    color: Theme.textMuted
                    font.pixelSize: 13
                }
                Text {
                    text: "注册"
                    color: Theme.accent2
                    font.pixelSize: 13
                    font.bold: true
                    MouseArea {
                        anchors.fill: parent
                        cursorShape: Qt.PointingHandCursor
                        onClicked: root.openRegister()
                    }
                }
            }
        }
    }

    property string loginMode: "password"
}
