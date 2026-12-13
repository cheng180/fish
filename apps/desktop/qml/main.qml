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
    visible: false
    color: Theme.bg0
    title: qsTr("Fish Vision")

    property string pendingModule: ""
    property bool entered: false

    function enterMain() {
        if (win.entered) return
        win.entered = true
        splashTimer.stop()
        splash.visible = false
        win.visible = true
    }

    // 登录页（栈深度 1）用更深的海洋色调，与主界面区分
    readonly property bool atLogin: rootStack.depth <= 1

    // 全局背景：装了 WebEngine 用 BMF 3D 海洋场景（真正 3D），否则退回 2D 水波
    Loader {
        id: bgLoader
        anchors.fill: parent
        z: -1
        source: Backend.hasWebEngine
                ? "components/WebOceanBackground.qml"
                : "components/WaveBackground.qml"
        onLoaded: {
            if (item && item.dim !== undefined)
                item.dim = Qt.binding(function() { return win.atLogin ? 0.5 : 0 })
            if (item && item.loadProgress !== undefined)
                splash.progress = Qt.binding(function() { return item.loadProgress })
            if (item && item.ready !== undefined)
                item.ready.connect(win.enterMain)
            else if (!Backend.hasWebEngine)
                win.enterMain()
        }
    }

    // 登录是首屏；未登录不能进入任何功能页
    StackView {
        id: rootStack
        anchors.fill: parent
        initialItem: login
    }

    Component {
        id: login
        LoginPage {
            onOpenRegister: win.showRegister()
        }
    }
    Component {
        id: reg
        RegisterPage {
            onBack: rootStack.pop()
        }
    }
    Component {
        id: home
        HomeLauncher {
            onEnter: function(module) { win.enterApp(module) }
        }
    }
    Component {
        id: app
        AppShell {
            onLogoutRequested: function() {
                Backend.logout()
                rootStack.pop(null)   // 回到登录页
            }
        }
    }

    function showRegister() {
        rootStack.push(reg)
    }
    function enterApp(module) {
        rootStack.push(app, { "initialModule": module })
    }

    Connections {
        target: Backend
        // 登录/注册成功、或 token 有效自动登录 → 进三卡片启动器
        function onLoginSucceeded() { rootStack.push(home) }
        function onRegisterSucceeded() { rootStack.push(home) }
        function onSessionRestored() { rootStack.push(home) }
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

    // —— 启动 Splash（3D 就绪或 15s 超时后进主窗）——
    Splash {
        id: splash
    }

    Timer {
        id: splashTimer
        interval: 15000
        running: true
        onTriggered: win.enterMain()
    }
}
