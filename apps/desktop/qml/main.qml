import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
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
    property bool dropActive: false

    function enterMain() {
        if (win.entered) return
        win.entered = true
        splashTimer.stop()
        SplashWindow.visible = false
        win.visible = true
        // 自动登录：登录态已恢复就直接进启动器，不再停在登录页
        if (Backend.autoLogin && Backend.loggedIn && rootStack.depth === 1)
            rootStack.push(home)
        updateDelay.restart()
    }

    // 全窗口拖入文件：只有已登录的 AppShell 才接受拖放
    function canAcceptDrop(drag) {
        if (!drag || !drag.hasUrls) return false
        var cur = rootStack.currentItem
        if (!cur || typeof cur.handleDroppedUrls !== "function") return false
        for (var i = 0; i < drag.urls.length; ++i) {
            var low = drag.urls[i].toString().toLowerCase()
            if (/\.(mp4|mov|avi|mkv|webm|jpg|jpeg|png|webp|zip)$/.test(low)) return true
        }
        return false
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
            if (item && item.loadProgress !== undefined && typeof SplashRoot !== "undefined" && SplashRoot)
                SplashRoot.progress = Qt.binding(function() { return item.loadProgress })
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
            onUpdateRequested: win.showUpdate()
        }
    }
    Component {
        id: updatePage
        UpdatePage {
            onBack: rootStack.pop()
        }
    }

    function showRegister() {
        rootStack.push(reg)
    }
    function enterApp(module) {
        rootStack.push(app, { "initialModule": module })
    }
    function showUpdate() {
        rootStack.push(updatePage)
    }

    Connections {
        target: Backend
        // 登录/注册成功、或 token 有效自动登录 → 进三卡片启动器
        // 自动登录时 onAuthChanged 已经推进过一次，这里要防重复入栈
        function onLoginSucceeded() { if (rootStack.depth === 1) rootStack.push(home) }
        // 启动时用本地 token 恢复登录态（/auth/me 成功）→ 直接进主界面
        function onSessionRestored() {
            if (Backend.autoLogin && rootStack.depth === 1)
                rootStack.push(home)
        }
        function onAuthChanged() {
            if (Backend.autoLogin && Backend.loggedIn && rootStack.depth === 1)
                rootStack.push(home)
        }
        function onRegisterSucceeded() { rootStack.push(home) }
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

    // —— Splash 由 C++ 的独立 QQuickView 承载，3D 就绪或 15s 超时后进主窗 ——
    Timer {
        id: splashTimer
        interval: 15000
        running: true
        onTriggered: win.enterMain()
    }

    // 启动后检查更新（进主窗时触发，见 enterMain）
    Timer {
        id: updateDelay
        interval: 1200
        repeat: false
        onTriggered: Backend.checkUpdate()
    }

    Connections {
        target: Backend
        function onUpdateChecked(hasUpdate) {
            if (hasUpdate && win.entered)
                updateDialog.open()
        }
        function onUpdateCheckFailed(message) {
            if (win.entered)
                toast.show("检查更新失败：" + message)
        }
    }

    Dialog {
        id: updateDialog
        title: "发现新版本"
        modal: true
        anchors.centerIn: parent
        width: 420
        header: Rectangle {
            height: 46
            color: Theme.surface2
            radius: Theme.radius
            Text {
                anchors.left: parent.left
                anchors.leftMargin: 18
                anchors.verticalCenter: parent.verticalCenter
                text: updateDialog.title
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
            spacing: 14
            Text {
                Layout.fillWidth: true
                text: "发现新版本 v" + Backend.latestVersion + "，当前 v" + Backend.appVersion
                color: Theme.text
                font.pixelSize: 14
                wrapMode: Text.WordWrap
            }
            RowLayout {
                Layout.fillWidth: true
                spacing: 10
                Item { Layout.fillWidth: true }
                Button {
                    text: "稍后"
                    onClicked: updateDialog.close()
                    background: Rectangle { color: Theme.surface2; radius: 8 }
                    contentItem: Text { text: parent.text; color: Theme.text; horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter }
                }
                Button {
                    text: "去更新"
                    onClicked: {
                        updateDialog.close()
                        win.showUpdate()
                    }
                    background: Rectangle { color: Theme.accent; radius: 8 }
                    contentItem: Text { text: parent.text; color: "white"; horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter }
                }
            }
        }
    }

    // —— 全窗口拖入导入：视频→视频工作台，照片/ZIP→照片工作台 ——
    DropArea {
        id: windowDrop
        anchors.fill: parent
        z: 500
        onEntered: function(drag) {
            if (win.canAcceptDrop(drag)) {
                drag.acceptProposedAction()
                win.dropActive = true
            }
        }
        onExited: win.dropActive = false
        onDropped: function(drop) {
            win.dropActive = false
            if (!drop.hasUrls) return
            var urls = []
            for (var i = 0; i < drop.urls.length; ++i) urls.push(drop.urls[i].toString())
            var cur = rootStack.currentItem
            if (cur && typeof cur.handleDroppedUrls === "function" && cur.handleDroppedUrls(urls))
                drop.acceptProposedAction()
        }
    }

    Rectangle {
        id: dropOverlay
        anchors.fill: parent
        z: 600
        radius: Theme.radius
        visible: win.dropActive
        color: Qt.rgba(0.02, 0.08, 0.16, 0.78)
        border.color: Theme.accent
        border.width: 2
        Column {
            anchors.centerIn: parent
            spacing: 10
            Image { anchors.horizontalCenter: parent.horizontalCenter; source: "qrc:/assets/fish.png"; width: 72; height: 72 }
            Text { anchors.horizontalCenter: parent.horizontalCenter; text: "松开鼠标，开始导入"; color: "white"; font.pixelSize: 22; font.bold: true }
            Text { anchors.horizontalCenter: parent.horizontalCenter; text: "视频 → 视频工作台　·　照片 / ZIP → 照片工作台"; color: Theme.textMuted; font.pixelSize: 13 }
        }
    }
}
