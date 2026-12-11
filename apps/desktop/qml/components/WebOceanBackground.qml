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

    WebEngineView {
        anchors.fill: parent
        url: Backend.webSceneUrl(root.scene)
        backgroundColor: "#0a1c33"
        opacity: 0.94
    }

    Rectangle {
        anchors.fill: parent
        color: "#03101d"
        opacity: root.dim
    }
}
