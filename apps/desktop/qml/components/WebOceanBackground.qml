import QtQuick
import QtWebEngine
import FishDesktop 1.0

// 3D 网页背景：WebEngine 加载本地 HTTP 服务上的 BMF 海洋场景。
// 驱动逻辑（隐藏站点 UI、进入场景）都在 webui/scene.html 里，QML 只负责放一个 WebView。
Item {
    id: root
    property string scene: "blue-carbon-habitats"
    // 登录页用更深的色调，和主界面区分
    property real dim: 0.0
    // 供 Splash 显示进度（0..1）
    property real loadProgress: 0.05
    signal ready()

    WebEngineView {
        id: web
        anchors.fill: parent
        url: Backend.webSceneUrl(root.scene)
        backgroundColor: "#0a1c33"
        opacity: 0.94
        onLoadProgressChanged: {
            root.loadProgress = Math.max(0.05, loadProgress / 100.0)
            if (loadProgress >= 100)
                readyTimer.start()
        }
    }

    // 页面 100% 后再给场景一点渲染时间
    Timer {
        id: readyTimer
        interval: 1500
        repeat: false
        onTriggered: {
            root.loadProgress = 1.0
            root.ready()
        }
    }

    Rectangle {
        anchors.fill: parent
        color: "#03101d"
        opacity: root.dim
    }
}
