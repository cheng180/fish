import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Dialogs
import FishDesktop 1.0
import "../components"

Item {
    id: root

    property string query: ""
    property string statusFilter: "all"
    property string selectedId: ""
    property string exportStatus: ""

    readonly property var traces: Backend.httpTraces
    readonly property var filtered: filteredTraces()
    readonly property var current: currentTrace()
    readonly property int errorCount: countErrors()
    readonly property real averageMs: avgMs()

    Component.onCompleted: {
        // 空会话也先做一次只读调用，保证页面有可观察样本（与 web 一致）
        Backend.listPerformanceRuns()
    }

    function durationText(ms) {
        var v = Number(ms || 0)
        return (v < 10 ? v.toFixed(1) : v.toFixed(0)) + " ms"
    }
    function protocolLabel(p) {
        if (p === "h2") return "HTTP/2"
        if (p === "h3") return "HTTP/3"
        if (p === "https") return "HTTPS"
        if (p === "http") return "HTTP"
        return p || "未知"
    }
    function fmtDate(ms) {
        var d = new Date(Number(ms || 0))
        function pad(n) { return n < 10 ? "0" + n : "" + n }
        return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds())
    }
    function isOk(t) {
        return t.ok === true || t.ok === "true"
    }
    function statusColor(t) {
        if (!isOk(t)) return Theme.danger
        var s = Number(t.status || 0)
        if (s >= 500) return Theme.danger
        if (s >= 400) return Theme.warning
        return Theme.success
    }
    function methodColor(m) {
        if (m === "GET") return Theme.accent2
        if (m === "POST") return Theme.teal
        if (m === "PATCH" || m === "PUT") return Theme.warning
        if (m === "DELETE") return Theme.danger
        return Theme.textMuted
    }
    function filteredTraces() {
        var src = Backend.httpTraces
        var out = []
        var kw = root.query.trim().toLowerCase()
        for (var i = 0; i < src.length; i++) {
            var t = src[i]
            if (root.statusFilter === "ok" && !isOk(t)) continue
            if (root.statusFilter === "error" && isOk(t)) continue
            if (kw.length > 0) {
                var hay = (t.method + " " + t.path + " " + t.status + " " + (t.protocol || "")).toLowerCase()
                if (hay.indexOf(kw) < 0) continue
            }
            out.push(t)
        }
        return out
    }
    function currentTrace() {
        var list = root.filtered
        if (list.length === 0) return undefined
        for (var i = 0; i < list.length; i++)
            if (list[i].id === root.selectedId) return list[i]
        return list[0]
    }
    function countErrors() {
        var n = 0
        var src = Backend.httpTraces
        for (var i = 0; i < src.length; i++)
            if (!isOk(src[i])) n++
        return n
    }
    function avgMs() {
        var src = Backend.httpTraces
        if (src.length === 0) return 0
        var sum = 0
        for (var i = 0; i < src.length; i++)
            sum += Number(src[i].durationMs || 0)
        return sum / src.length
    }
    function protocolsText() {
        var seen = {}
        var out = []
        var src = Backend.httpTraces
        for (var i = 0; i < src.length; i++) {
            var p = src[i].protocol || "unknown"
            if (!seen[p]) {
                seen[p] = true
                out.push(protocolLabel(p))
            }
        }
        return out.length ? out.join(" / ") : "—"
    }
    function headerLines(obj) {
        if (!obj) return "无"
        var keys = Object.keys(obj)
        if (keys.length === 0) return "无"
        var lines = []
        for (var i = 0; i < keys.length; i++)
            lines.push(keys[i] + ": " + obj[keys[i]])
        return lines.join("\n")
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: Theme.pagePadding
        spacing: Theme.gap

        PageHeader {
            Layout.fillWidth: true
            title: "调用轨迹"
            subtitle: "记录当前会话实际发起的 API 调用：方法、路径、状态、耗时与脱敏后的头部/响应体预览"
            badge: "仅当前会话 · 最多 200 条"
        }

        RowLayout {
            Layout.fillWidth: true
            spacing: Theme.gap
            StatTile { Layout.fillWidth: true; label: "调用数"; value: root.traces.length; accent: Theme.accent }
            StatTile { Layout.fillWidth: true; label: "错误"; value: root.errorCount; accent: Theme.danger; hint: "非 2xx / 网络错误" }
            StatTile { Layout.fillWidth: true; label: "平均耗时"; value: root.durationText(root.averageMs); accent: Theme.teal }
            StatTile { Layout.fillWidth: true; label: "协议"; value: root.protocolsText(); accent: Theme.violet }
        }

        RowLayout {
            Layout.fillWidth: true
            spacing: 10
            AppTextField {
                Layout.fillWidth: true
                placeholderText: "筛选：方法、路径、状态码…"
                onTextChanged: root.query = text
            }
            ComboBox {
                id: statusBox
                Layout.preferredWidth: 110
                model: ["全部结果", "仅成功", "仅失败"]
                currentIndex: 0
                onCurrentIndexChanged: root.statusFilter = currentIndex === 1 ? "ok" : (currentIndex === 2 ? "error" : "all")
                background: Rectangle { color: Theme.bg1; radius: Theme.radiusSmall; border.color: Theme.border }
                contentItem: Text { text: statusBox.displayText; color: Theme.text; verticalAlignment: Text.AlignVCenter; leftPadding: 10 }
            }
            AppButton {
                Layout.preferredHeight: 38
                text: "清空"
                variant: "ghost"
                onClicked: { Backend.clearHttpTraces(); root.selectedId = "" }
            }
            AppButton {
                Layout.preferredHeight: 38
                text: "导出 JSON"
                enabled: root.traces.length > 0
                onClicked: traceDialog.open()
            }
            Text {
                visible: root.exportStatus.length > 0
                text: root.exportStatus
                color: Theme.textMuted
                font.pixelSize: 10
            }
        }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: Theme.gap
            visible: root.filtered.length > 0

            // 时间线
            GlassCard {
                Layout.preferredWidth: 460
                Layout.fillHeight: true
                ListView {
                    id: traceList
                    anchors.fill: parent
                    anchors.margins: 12
                    clip: true
                    spacing: 2
                    model: root.filtered
                    delegate: Rectangle {
                        width: ListView.view.width
                        height: 50
                        radius: Theme.radiusSmall
                        color: (root.current && root.current.id === modelData.id)
                               ? Theme.accentSoft : "transparent"
                        border.width: 1
                        border.color: (root.current && root.current.id === modelData.id)
                                      ? Theme.outline : "transparent"

                        RowLayout {
                            anchors.fill: parent
                            anchors.leftMargin: 8
                            anchors.rightMargin: 8
                            spacing: 10
                            Rectangle {
                                Layout.preferredWidth: 54
                                Layout.preferredHeight: 20
                                radius: 5
                                color: Qt.rgba(Theme.accent.r, Theme.accent.g, Theme.accent.b, 0.15)
                                Text {
                                    anchors.centerIn: parent
                                    text: modelData.method
                                    color: root.methodColor(modelData.method)
                                    font.pixelSize: 10
                                    font.bold: true
                                }
                            }
                            ColumnLayout {
                                Layout.fillWidth: true
                                spacing: 2
                                Text {
                                    Layout.fillWidth: true
                                    text: modelData.path
                                    color: Theme.text
                                    font.pixelSize: 11
                                    elide: Text.ElideMiddle
                                }
                                Text {
                                    text: root.fmtDate(modelData.startedAt) + " · " + root.protocolLabel(modelData.protocol)
                                    color: Theme.textMuted
                                    font.pixelSize: 9
                                }
                            }
                            ColumnLayout {
                                spacing: 2
                                Text {
                                    Layout.alignment: Qt.AlignRight
                                    text: modelData.status || "ERR"
                                    color: root.statusColor(modelData)
                                    font.pixelSize: 11
                                    font.bold: true
                                }
                                Text {
                                    Layout.alignment: Qt.AlignRight
                                    text: root.durationText(modelData.durationMs)
                                    color: Theme.textMuted
                                    font.pixelSize: 9
                                }
                            }
                        }
                        MouseArea {
                            anchors.fill: parent
                            cursorShape: Qt.PointingHandCursor
                            onClicked: root.selectedId = modelData.id
                        }
                    }
                }
            }

            // 详情
            GlassCard {
                Layout.fillWidth: true
                Layout.fillHeight: true
                Flickable {
                    id: detailFlick
                    anchors.fill: parent
                    anchors.margins: 18
                    clip: true
                    contentWidth: width
                    contentHeight: detailCol.implicitHeight
                    flickableDirection: Flickable.VerticalFlick
                    boundsBehavior: Flickable.StopAtBounds

                    ColumnLayout {
                        id: detailCol
                        width: parent.width
                        spacing: 8

                        RowLayout {
                            Layout.fillWidth: true
                            spacing: 10
                            Text {
                                text: root.current ? root.current.method : ""
                                color: root.current ? root.methodColor(root.current.method) : Theme.text
                                font.pixelSize: 13
                                font.bold: true
                            }
                            Text {
                                Layout.fillWidth: true
                                text: root.current ? root.current.path : ""
                                color: Theme.text
                                font.pixelSize: 13
                                font.bold: true
                                elide: Text.ElideMiddle
                            }
                            Text {
                                text: root.current ? (root.current.status || "ERR") : ""
                                color: root.current ? root.statusColor(root.current) : Theme.text
                                font.pixelSize: 13
                                font.bold: true
                            }
                        }

                        Text {
                            Layout.fillWidth: true
                            text: root.current && root.isOk(root.current)
                                  ? "调用成功"
                                  : ("调用失败" + (root.current && root.current.failure ? "：" + root.current.failure : ""))
                            color: root.current && root.isOk(root.current) ? Theme.success : Theme.danger
                            font.pixelSize: 11
                            wrapMode: Text.WordWrap
                        }

                        Text {
                            Layout.fillWidth: true
                            text: root.current
                                  ? ("协议 " + root.protocolLabel(root.current.protocol)
                                     + " · 总耗时 " + root.durationText(root.current.durationMs)
                                     + " · 类型 " + (root.current.kind === "blob" ? "二进制资源" : "API")
                                     + " · 响应 " + root.current.responseBytes + " bytes")
                                  : ""
                            color: Theme.textMuted
                            font.pixelSize: 10
                            wrapMode: Text.WordWrap
                        }
                        Text {
                            Layout.fillWidth: true
                            text: root.current ? root.current.url : ""
                            color: Theme.textMuted
                            font.pixelSize: 10
                            elide: Text.ElideMiddle
                        }
                        Text {
                            Layout.fillWidth: true
                            text: root.current ? ("Trace ID " + root.current.traceId) : ""
                            color: Theme.textMuted
                            font.pixelSize: 9
                            elide: Text.ElideMiddle
                        }
                        Text {
                            Layout.fillWidth: true
                            text: "分阶段耗时：桌面端由 Qt 网络栈发起，DNS / 连接 / TLS 阶段耗时不可得，仅显示总耗时。"
                            color: Theme.textMuted
                            font.pixelSize: 9
                            wrapMode: Text.WordWrap
                        }

                        Text { text: "请求头"; color: Theme.text; font.pixelSize: 11; font.bold: true }
                        Text {
                            Layout.fillWidth: true
                            text: root.current ? root.headerLines(root.current.requestHeaders) : ""
                            color: Theme.textMuted
                            font.pixelSize: 10
                            wrapMode: Text.WrapAnywhere
                        }

                        Text { text: "响应头"; color: Theme.text; font.pixelSize: 11; font.bold: true }
                        Text {
                            Layout.fillWidth: true
                            text: root.current ? root.headerLines(root.current.responseHeaders) : ""
                            color: Theme.textMuted
                            font.pixelSize: 10
                            wrapMode: Text.WrapAnywhere
                        }

                        Text { text: "请求体预览"; color: Theme.text; font.pixelSize: 11; font.bold: true }
                        Text {
                            Layout.fillWidth: true
                            text: root.current && root.current.requestBodyPreview && root.current.requestBodyPreview.length > 0
                                  ? root.current.requestBodyPreview : "无请求体"
                            color: Theme.textMuted
                            font.pixelSize: 10
                            wrapMode: Text.WrapAnywhere
                        }

                        Text { text: "响应体预览"; color: Theme.text; font.pixelSize: 11; font.bold: true }
                        Text {
                            Layout.fillWidth: true
                            text: root.current && root.current.responseBodyPreview && root.current.responseBodyPreview.length > 0
                                  ? root.current.responseBodyPreview : "无响应体 / 二进制资源"
                            color: Theme.textMuted
                            font.pixelSize: 10
                            wrapMode: Text.WrapAnywhere
                        }
                    }
                    ScrollBar.vertical: ScrollBar { policy: ScrollBar.AsNeeded }
                }
            }
        }

        GlassCard {
            Layout.fillWidth: true
            Layout.fillHeight: true
            visible: root.filtered.length === 0
            ColumnLayout {
                anchors.centerIn: parent
                spacing: 8
                Text {
                    text: root.traces.length > 0 ? "没有匹配的轨迹" : "还没有调用轨迹"
                    color: Theme.text
                    font.pixelSize: Theme.fontSubtitle
                    font.bold: true
                }
                Text {
                    text: "在养殖场、工作台、报告等页面操作后，这里的 API 调用会自动出现。当前页面只采集本客户端的 API 调用；性能快照在「性能测试」页。"
                    color: Theme.textMuted
                    font.pixelSize: Theme.fontCaption
                    wrapMode: Text.WordWrap
                    width: 520
                    horizontalAlignment: Text.AlignHCenter
                }
            }
        }
    }

    FileDialog {
        id: traceDialog
        title: "导出调用轨迹"
        fileMode: FileDialog.SaveFile
        nameFilters: ["JSON (*.json)"]
        defaultSuffix: "json"
        onAccepted: {
            if (Backend.exportHttpTraces(selectedFile))
                root.exportStatus = "已导出"
            else
                root.exportStatus = "导出失败"
        }
    }
}
