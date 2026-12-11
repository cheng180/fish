import QtQuick
import QtWebEngineQuick
import FishDesktop 1.0

// 3D 网页背景：用 WebEngine 嵌入 BMF 海洋场景（与网页同一套 WebGL 引擎，真正复刻）
Item {
    id: root
    property string scene: "blue-carbon-habitats"

    WebEngineView {
        id: view
        anchors.fill: parent
        url: Backend.webSceneUrl(root.scene)
        backgroundColor: Theme.bg0
        opacity: 0.92

        onLoadingChanged: {
            if (loadRequest.status === WebEngineView.LoadSucceededStatus)
                inject.start()
        }
    }

    property int ticks: 0
    Timer {
        id: inject
        interval: 1500
        repeat: true
        onTriggered: {
            root.ticks++
            view.runJavaScript(
                "(function(){try{" +
                "if(!document.getElementById('fv-hide')){" +
                "var st=document.createElement('style');st.id='fv-hide';" +
                "st.textContent='.header,.js-header,.hud,.js-hud,.js-navbar,.audio-btn-container,.js-audio-btn,.journey-progress-container,.js-project-nav,.js-custom-cursor-container,.js-cursor-controller,.js-site-loader,.site-loader__content,.cmplz-cookiebanner{opacity:0!important;pointer-events:none!important}';" +
                "(document.head||document.documentElement).appendChild(st);}" +
                "document.querySelectorAll('.js-enter-site').forEach(function(el){el.click();});" +
                "}catch(e){}})();")
            // 只在启动阶段点「进入」约 12 秒，之后保持场景不再触发 loader
            if (root.ticks > 8) inject.stop()
        }
    }
}
