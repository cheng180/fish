import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    property string initialModule: ""
    property string currentModule: ""
    signal logoutRequested()
    signal updateRequested()

    ColumnLayout {
        anchors.fill: parent
        spacing: 0

        TopBar {
            id: topBar
            Layout.fillWidth: true
            onNavigate: function(module) { topBar.active = module; show(module) }
            onLogout: root.logoutRequested()
            onUpdateRequested: root.updateRequested()
        }

        StackView {
            id: content
            Layout.fillWidth: true
            Layout.fillHeight: true

            // 页面切换淡入淡出，避免生硬跳变
            pushEnter: Transition { NumberAnimation { property: "opacity"; from: 0; to: 1; duration: 160 } }
            pushExit: Transition { NumberAnimation { property: "opacity"; from: 1; to: 0.5; duration: 120 } }
            popEnter: Transition { NumberAnimation { property: "opacity"; from: 0.5; to: 1; duration: 120 } }
            popExit: Transition { NumberAnimation { property: "opacity"; from: 1; to: 0; duration: 120 } }
        }
    }

    Component { id: farmsPage; FarmsPage { onOpenFarm: function(id) { content.push(farmDetail, { farmId: id }) } } }
    Component { id: uploadPage; UploadPage {
        onJobStarted: function(id) { content.push(analysisPage, { jobId: id }) }
        onOpenJob: function(id) { content.push(analysisPage, { jobId: id }) }
    } }
    Component { id: photosPage; PhotoUploadPage {
        onJobStarted: function(id) { content.push(analysisPage, { jobId: id }) }
        onOpenJob: function(id) { content.push(analysisPage, { jobId: id }) }
    } }
    Component { id: tasksPage; TasksPage {
        onOpenAnalysis: function(id) { content.push(analysisPage, { jobId: id }) }
        onOpenDetail: function(id) { content.push(taskDetail, { jobId: id }) }
    } }
    Component { id: reportsPage; ReportsPage { onOpenDetail: function(id) { content.push(taskDetail, { jobId: id }) } } }
    Component { id: performancePage; PerformancePage {} }
    Component { id: tracePage; TracePage {} }
    Component { id: profilePage; ProfilePage {} }
    Component { id: adminPage; AdminPage {} }

    Component { id: farmDetail; FarmDetailPage { onBack: content.pop() } }
    Component { id: taskDetail; TaskDetailPage { onBack: content.pop() } }
    Component { id: analysisPage; AnalysisPage {
        onOpenReport: function(id) { content.push(taskDetail, { jobId: id }) }
        onBack: content.pop()
    } }

    // 全窗口拖入文件：视频 → 视频工作台，图片 / ZIP → 照片工作台
    function handleDroppedUrls(urls) {
        var videos = []
        var photos = []
        for (var i = 0; i < urls.length; i++) {
            var u = urls[i].toString()
            var low = u.toLowerCase()
            if (/\.(mp4|mov|avi|mkv|webm)$/.test(low)) videos.push(u)
            else if (/\.(jpg|jpeg|png|webp|zip)$/.test(low)) photos.push(u)
        }
        if (videos.length > 0) {
            if (root.currentModule !== "upload")
                show("upload")
            topBar.active = "upload"
            if (content.currentItem && typeof content.currentItem.acceptDroppedVideo === "function")
                content.currentItem.acceptDroppedVideo(videos[0])
            return true
        }
        if (photos.length > 0) {
            if (root.currentModule !== "photos")
                show("photos")
            topBar.active = "photos"
            if (content.currentItem && typeof content.currentItem.acceptDroppedPhotos === "function")
                content.currentItem.acceptDroppedPhotos(photos)
            return true
        }
        return false
    }

    function show(module) {
        root.currentModule = module
        var target
        switch (module) {
            case "upload": target = uploadPage; break
            case "photos": target = photosPage; break
            case "tasks": target = tasksPage; break
            case "reports": target = reportsPage; break
            case "performance": target = performancePage; break
            case "trace": target = tracePage; break
            case "profile": target = profilePage; break
            case "admin": target = adminPage; break
            default: target = farmsPage
        }
        if (content.depth === 0) content.push(target)
        else content.replace(target)
    }

    Component.onCompleted: {
        var m = initialModule || "farms"
        topBar.active = m
        show(m)
    }
}
