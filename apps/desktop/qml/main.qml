import QtQuick
import QtQuick.Controls
import FishDesktop 1.0
import "pages"
import "components"

ApplicationWindow {
    id: win
    width: 1280
    height: 800
    minimumWidth: 1000
    minimumHeight: 640
    visible: true
    color: Theme.bg0
    title: qsTr("Fish Vision")

    property string pendingModule: ""

    // 全局背景：装了 WebEngine 用 BMF 3D 海洋场景（真正 3D），否则退回 2D 水波
    Loader {
        anchors.fill: parent
        z: -1
        source: Backend.hasWebEngine
                ? "components/WebOceanBackground.qml"
                : "components/WaveBackground.qml"
    }

    StackView {
        id: rootStack
        anchors.fill: parent
        initialItem: home
    }

    Component {
        id: home
        HomeLauncher {
            onEnter: function(module) { win.showLogin(module) }
        }
    }
    Component {
        id: login
        LoginPage {
            onOpenRegister: win.showRegister()
            onBack: rootStack.pop()
        }
    }
    Component {
        id: reg
        RegisterPage {
            onBack: rootStack.pop()
        }
    }
    Component {
        id: app
        AppShell {
            onLogoutRequested: function() {
                Backend.logout()
                rootStack.pop(null)
            }
        }
    }

    function showLogin(module) {
        pendingModule = module
        rootStack.push(login)
    }
    function showRegister() {
        rootStack.push(reg)
    }
    function enterApp(module) {
        rootStack.pop(null)
        rootStack.push(app, { "initialModule": module })
    }

    Connections {
        target: Backend
        function onLoginSucceeded() { enterApp(pendingModule) }
        function onRegisterSucceeded() { enterApp(pendingModule) }
        function onSessionRestored() { enterApp("farms") }
    }

    // —— 全局错误提示 ——
    Toast {
        id: toast
        anchors.horizontalCenter: parent.horizontalCenter
        y: 24
        z: 100
    }
    Connections {
        target: Backend
        function onLastErrorChanged() {
            if (Object.keys(Backend.lastError).length > 0)
                toast.show(Backend.lastError.message || (Backend.lastError.code || "错误"))
        }
    }

    // —— 全局忙碌指示 ——
    BusyIndicator {
        anchors.centerIn: parent
        z: 99
        running: Backend.busy
        visible: Backend.busy
    }
}
