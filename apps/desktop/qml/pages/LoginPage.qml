import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    signal openRegister()

    // 进入登录页自动拉取验证码；勾了记住密码就回填账号
    Component.onCompleted: {
        Backend.getCaptcha()
        if (Backend.rememberMe) {
            usernameField.text = Backend.savedUsername
            passwordField.text = Backend.savedPassword
        }
    }

    // 验证码错误时自动换一张
    Connections {
        target: Backend
        function onLastErrorChanged() {
            if (Backend.lastError.code === "CODE_INVALID")
                Backend.getCaptcha()
        }
    }

    // 左侧品牌区：宽窗时显示，窄窗自动隐藏（不影响登录逻辑）
    Column {
        id: brand
        visible: root.width > 1050
        anchors.left: parent.left
        anchors.leftMargin: 64
        anchors.verticalCenter: parent.verticalCenter
        width: 380
        spacing: 14

        Image {
            source: "qrc:/assets/fish.png"
            width: 88
            height: 88
        }

        Text {
            text: "Fish Vision"
            color: Theme.text
            font.pixelSize: 40
            font.bold: true
            font.letterSpacing: 2
        }

        Text {
            text: "养殖鱼类视频 / 照片智能识别与分析"
            color: Theme.textMuted
            font.pixelSize: 15
            font.letterSpacing: 1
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
            model: ["活鱼 / 死鱼识别", "活鱼分割与计数", "水下图像增强", "分析报告与结果回放"]
            delegate: Row {
                spacing: 9
                Rectangle {
                    width: 5
                    height: 5
                    radius: 3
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
                    onAccepted: passwordField.forceActiveFocus()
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
                    onAccepted: captchaField.forceActiveFocus()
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
                        onAccepted: root.doLogin()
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
                        onAccepted: root.doLogin()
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

            // 记住用户名和密码
            RowLayout {
                Layout.fillWidth: true
                spacing: 8

                Item {
                    width: 18
                    height: 18
                    Layout.alignment: Qt.AlignVCenter

                    Rectangle {
                        anchors.fill: parent
                        radius: 4
                        color: root.rememberChecked ? Theme.accent : "transparent"
                        border.color: root.rememberChecked ? Theme.accent : Theme.border
                        border.width: 1.5

                        Text {
                            anchors.centerIn: parent
                            text: "✓"
                            color: "white"
                            font.pixelSize: 12
                            font.bold: true
                            visible: root.rememberChecked
                        }
                    }

                    MouseArea {
                        anchors.fill: parent
                        cursorShape: Qt.PointingHandCursor
                        onClicked: {
                            root.rememberChecked = !root.rememberChecked
                            Backend.rememberMe = root.rememberChecked
                        }
                    }
                }

                Text {
                    text: "记住用户名和密码"
                    color: Theme.textMuted
                    font.pixelSize: 12
                    Layout.alignment: Qt.AlignVCenter
                    MouseArea {
                        anchors.fill: parent
                        cursorShape: Qt.PointingHandCursor
                        onClicked: {
                            root.rememberChecked = !root.rememberChecked
                            Backend.rememberMe = root.rememberChecked
                        }
                    }
                }

                Item { Layout.fillWidth: true }
            }

            // 自动登录
            RowLayout {
                Layout.fillWidth: true
                spacing: 8

                Item {
                    width: 18
                    height: 18
                    Layout.alignment: Qt.AlignVCenter

                    Rectangle {
                        anchors.fill: parent
                        radius: 4
                        color: root.autoLoginChecked ? Theme.accent : "transparent"
                        border.color: root.autoLoginChecked ? Theme.accent : Theme.border
                        border.width: 1.5

                        Text {
                            anchors.centerIn: parent
                            text: "✓"
                            color: "white"
                            font.pixelSize: 12
                            font.bold: true
                            visible: root.autoLoginChecked
                        }
                    }

                    MouseArea {
                        anchors.fill: parent
                        cursorShape: Qt.PointingHandCursor
                        onClicked: {
                            root.autoLoginChecked = !root.autoLoginChecked
                            Backend.autoLogin = root.autoLoginChecked
                        }
                    }
                }

                Text {
                    text: "自动登录（下次启动直接进入）"
                    color: Theme.textMuted
                    font.pixelSize: 12
                    Layout.alignment: Qt.AlignVCenter
                    MouseArea {
                        anchors.fill: parent
                        cursorShape: Qt.PointingHandCursor
                        onClicked: {
                            root.autoLoginChecked = !root.autoLoginChecked
                            Backend.autoLogin = root.autoLoginChecked
                        }
                    }
                }

                Item { Layout.fillWidth: true }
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
                    onClicked: root.doLogin()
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
    property bool rememberChecked: Backend.rememberMe
    property bool autoLoginChecked: Backend.autoLogin

    function doLogin() {
        if (loginMode === "password")
            Backend.login(usernameField.text, passwordField.text,
                          Backend.captchaId, captchaField.text)
        else
            Backend.loginWithEmailCode(loginEmailField.text, loginCodeField.text)
    }

    // 没聚焦到输入框时按回车也能登录
    Keys.onReturnPressed: doLogin()
    Keys.onEnterPressed: doLogin()
}
