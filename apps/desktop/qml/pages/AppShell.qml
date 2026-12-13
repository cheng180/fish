import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root
    property string initialModule: ""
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
    Component { id: profilePage; ProfilePage {} }
    Component { id: adminPage; AdminPage {} }

    Component { id: farmDetail; FarmDetailPage {} }
    Component { id: taskDetail; TaskDetailPage {} }
    Component { id: analysisPage; AnalysisPage { onOpenReport: function(id) { content.push(taskDetail, { jobId: id }) } } }

    function show(module) {
        var target
        switch (module) {
            case "upload": target = uploadPage; break
            case "photos": target = photosPage; break
            case "tasks": target = tasksPage; break
            case "reports": target = reportsPage; break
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
