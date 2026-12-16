import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FishDesktop 1.0
import "../components"

Item {
    id: root

    property string selectedId: ""
    property int startConcurrency: 2
    property int startDuration: 8

    readonly property bool isAdmin: Backend.user && Backend.user.role === "ADMIN"
    readonly property var selected: currentRun()
    readonly property var summary: root.selected && root.selected.summary ? root.selected.summary : null
    readonly property var timeline: root.summary && root.summary.timeline ? root.summary.timeline : []
    readonly property var endpoints: root.summary && root.summary.endpoints ? root.summary.endpoints : []
    readonly property var rtVals: buildSeries(root.timeline, "avgMs", "p95Ms")
    readonly property var tpVals: buildSeries(root.timeline, "successThroughput", "errors")
    readonly property var visibleEndpoints: root.endpoints.slice(0, 8)

    function currentRun() {
        var list = Backend.performanceRuns
        for (var i = 0; i < list.length; i++)
            if (list[i].id === root.selectedId)
                return list[i]
        return list.length > 0 ? list[0] : undefined
    }
    function buildSeries(items, k1, k2) {
        var a = []
        var b = []
        for (var i = 0; i < items.length; i++) {
            a.push(Number(items[i][k1] || 0))
            b.push(Number(items[i][k2] || 0))
        }
        return { "a": a, "b": b }
    }
    function num(v, digits) {
        var n = Number(v)
        if (!isFinite(n)) return "0"
        return digits === undefined ? String(n) : n.toFixed(digits)
    }
    function pct(v) {
        return (Number(v || 0) * 100).toFixed(2) + "%"
    }
    function fmtDate(iso) {
        if (!iso) return "—"
        var d = new Date(iso)
        if (isNaN(d.getTime())) return String(iso).substring(0, 19).replace("T", " ")
        function pad(n) { return n < 10 ? "0" + n : "" + n }
        return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())
                + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds())
    }
    function endpointMax() {
        var m = 1
        for (var i = 0; i < root.visibleEndpoints.length; i++)
            m = Math.max(m, Number(root.visibleEndpoints[i].p95Ms || 0))
        return m
    }
    function statusText(s) {
        return s === "RUNNING" ? "运行中" : (s === "FAILED" ? "失败" : "完成")
    }
    function isRunning() {
        return root.selected !== undefined && root.selected.status === "RUNNING"
    }

    Component.onCompleted: Backend.listPerformanceRuns()

    Connections {
        target: Backend
        function onPerformanceRunStarted(run) { root.selectedId = run.id }
    }

    Timer {
        interval: 1500
        repeat: true
        running: root.isRunning()
        onTriggered: Backend.listPerformanceRuns()
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: Theme.pagePadding
        spacing: Theme.gap

        PageHeader {
            Layout.fillWidth: true
            title: "性能测试"
            subtitle: "站内只读性能快照：响应时间、吞吐量、错误率与接口对比"
            badge: "低并发 · 只读"
        }

        Flickable {
            Layout.fillWidth: true
            Layout.fillHeight: true
            clip: true
            flickableDirection: Flickable.VerticalFlick
            contentWidth: width
            contentHeight: content.implicitHeight
            boundsBehavior: Flickable.StopAtBounds

            ColumnLayout {
                id: content
                width: parent.width
                spacing: Theme.gap

                // 管理员：发起运行
                GlassCard {
                    Layout.fillWidth: true
                    visible: root.isAdmin
                    implicitHeight: formColumn.implicitHeight + 40
                    ColumnLayout {
                        id: formColumn
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 10
                        Text { text: "运行性能快照"; color: Theme.text; font.pixelSize: Theme.fontBody; font.bold: true }
                        RowLayout {
                            spacing: 12
                            Text { text: "并发线程（1–3）"; color: Theme.textMuted; font.pixelSize: Theme.fontCaption }
                            ComboBox {
                                id: concBox
                                Layout.preferredWidth: 90
                                model: ["1", "2", "3"]
                                currentIndex: 1
                                background: Rectangle { color: Theme.bg1; radius: Theme.radiusSmall; border.color: Theme.border }
                                contentItem: Text { text: concBox.displayText; color: Theme.text; verticalAlignment: Text.AlignVCenter; leftPadding: 10 }
                            }
                            Text { text: "持续时间（秒）"; color: Theme.textMuted; font.pixelSize: Theme.fontCaption }
                            ComboBox {
                                id: durBox
                                Layout.preferredWidth: 110
                                model: ["5 秒", "8 秒", "10 秒", "15 秒"]
                                currentIndex: 1
                                background: Rectangle { color: Theme.bg1; radius: Theme.radiusSmall; border.color: Theme.border }
                                contentItem: Text { text: durBox.displayText; color: Theme.text; verticalAlignment: Text.AlignVCenter; leftPadding: 10 }
                            }
                            Item { Layout.fillWidth: true }
                            AppButton {
                                Layout.preferredHeight: 36
                                text: (Backend.performanceStarting || root.isRunning()) ? "测试中…" : "开始性能测试"
                                enabled: !Backend.performanceStarting && !root.isRunning()
                                onClicked: {
                                    var durations = [5, 8, 10, 15]
                                    Backend.startPerformanceRun(concBox.currentIndex + 1, durations[durBox.currentIndex])
                                }
                            }
                        }
                        Text {
                            Layout.fillWidth: true
                            text: "只读接口固定为 health / auth/me / farms / reports / model-versions；并发和时长有上限，不执行上传、写入或删除。所有登录用户可查看历史。"
                            color: Theme.textMuted
                            font.pixelSize: Theme.fontCaption
                            wrapMode: Text.WordWrap
                        }
                    }
                }

                Text {
                    Layout.fillWidth: true
                    visible: !root.isAdmin
                    text: "性能测试由管理员发起；所有登录用户可以查看最近结果。"
                    color: Theme.textMuted
                    font.pixelSize: Theme.fontCaption
                }

                Text {
                    visible: root.selected !== undefined
                    text: "最近一次结果"
                    color: Theme.text
                    font.pixelSize: Theme.fontBody
                    font.bold: true
                }

                GlassCard {
                    Layout.fillWidth: true
                    visible: root.selected !== undefined
                    implicitHeight: runColumn.implicitHeight + 40
                    ColumnLayout {
                        id: runColumn
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 12

                        RowLayout {
                            Layout.fillWidth: true
                            spacing: 14
                            Text {
                                text: "状态：" + root.statusText(root.selected ? root.selected.status : "")
                                color: Theme.statusColor(root.selected ? root.selected.status : "")
                                font.pixelSize: Theme.fontCaption
                                font.bold: true
                            }
                            Text { text: "并发 " + (root.selected ? root.selected.concurrency : "—"); color: Theme.textMuted; font.pixelSize: Theme.fontCaption }
                            Text { text: "时长 " + (root.selected ? root.selected.durationSeconds : "—") + "s"; color: Theme.textMuted; font.pixelSize: Theme.fontCaption }
                            Text { text: "开始 " + root.fmtDate(root.selected ? root.selected.startedAt : ""); color: Theme.textMuted; font.pixelSize: Theme.fontCaption }
                            Item { Layout.fillWidth: true }
                        }
                        Text {
                            Layout.fillWidth: true
                            text: "目标：" + (root.selected ? (root.selected.target || "—") : "")
                            color: Theme.textMuted
                            font.pixelSize: 10
                            elide: Text.ElideMiddle
                        }
                        Text {
                            visible: root.selected !== undefined && root.selected.status === "RUNNING"
                            text: "测试运行中，正在采集样点…"
                            color: Theme.textMuted
                            font.pixelSize: Theme.fontCaption
                        }
                        Text {
                            visible: root.selected !== undefined && root.selected.status === "FAILED"
                            Layout.fillWidth: true
                            text: "测试失败：" + (root.selected ? (root.selected.errorMessage || "未知错误") : "")
                            color: Theme.danger
                            font.pixelSize: Theme.fontCaption
                            wrapMode: Text.WordWrap
                        }

                        GridLayout {
                            Layout.fillWidth: true
                            visible: root.summary !== null
                            columns: 3
                            columnSpacing: Theme.gap
                            rowSpacing: Theme.gap
                            StatTile { Layout.fillWidth: true; label: "总请求"; value: root.summary ? root.summary.totalRequests : "—"; accent: Theme.accent }
                            StatTile { Layout.fillWidth: true; label: "吞吐量"; value: root.summary ? root.num(root.summary.throughput, 1) + " req/s" : "—"; accent: Theme.accent2 }
                            StatTile { Layout.fillWidth: true; label: "平均响应"; value: root.summary ? root.num(root.summary.avgMs) + " ms" : "—"; hint: root.summary ? "P95 " + root.num(root.summary.p95Ms) + " ms" : ""; accent: Theme.teal }
                            StatTile { Layout.fillWidth: true; label: "P99"; value: root.summary ? root.num(root.summary.p99Ms) + " ms" : "—"; hint: root.summary ? "最大 " + root.num(root.summary.maxMs) + " ms" : ""; accent: Theme.warning }
                            StatTile { Layout.fillWidth: true; label: "错误率"; value: root.summary ? root.pct(root.summary.errorRate) : "—"; hint: root.summary ? root.summary.errorCount + " 个错误" : ""; accent: Theme.danger }
                            StatTile { Layout.fillWidth: true; label: "成功吞吐"; value: root.summary ? root.num(root.summary.successThroughput, 1) + " req/s" : "—"; accent: Theme.violet }
                        }

                        // 两张时间序列图
                        RowLayout {
                            Layout.fillWidth: true
                            visible: root.summary !== null
                            spacing: Theme.gap

                            ColumnLayout {
                                Layout.fillWidth: true
                                spacing: 4
                                Text { text: "Response Times Over Time"; color: Theme.text; font.pixelSize: Theme.fontCaption; font.bold: true }
                                Text { text: "响应时间随时间变化（ms）"; color: Theme.textMuted; font.pixelSize: 10 }
                                PerfChart {
                                    Layout.fillWidth: true
                                    chartType: "line"
                                    series: [
                                        { "name": "平均响应时间", "color": Theme.accent, "values": root.rtVals.a },
                                        { "name": "P95", "color": Theme.warning, "values": root.rtVals.b }
                                    ]
                                }
                                RowLayout {
                                    spacing: 14
                                    Row { spacing: 5; Rectangle { width: 9; height: 9; radius: 2; color: Theme.accent; anchors.verticalCenter: parent.verticalCenter } Text { text: "平均响应时间"; color: Theme.textMuted; font.pixelSize: 10 } }
                                    Row { spacing: 5; Rectangle { width: 9; height: 9; radius: 2; color: Theme.warning; anchors.verticalCenter: parent.verticalCenter } Text { text: "P95"; color: Theme.textMuted; font.pixelSize: 10 } }
                                }
                            }

                            ColumnLayout {
                                Layout.fillWidth: true
                                spacing: 4
                                Text { text: "Throughput"; color: Theme.text; font.pixelSize: Theme.fontCaption; font.bold: true }
                                Text { text: "每秒成功 / 失败请求"; color: Theme.textMuted; font.pixelSize: 10 }
                                PerfChart {
                                    Layout.fillWidth: true
                                    chartType: "bar"
                                    series: [
                                        { "name": "成功吞吐 req/s", "color": Theme.accent, "values": root.tpVals.a },
                                        { "name": "错误 req/s", "color": Theme.danger, "values": root.tpVals.b }
                                    ]
                                }
                                RowLayout {
                                    spacing: 14
                                    Row { spacing: 5; Rectangle { width: 9; height: 9; radius: 2; color: Theme.accent; anchors.verticalCenter: parent.verticalCenter } Text { text: "成功吞吐 req/s"; color: Theme.textMuted; font.pixelSize: 10 } }
                                    Row { spacing: 5; Rectangle { width: 9; height: 9; radius: 2; color: Theme.danger; anchors.verticalCenter: parent.verticalCenter } Text { text: "错误 req/s"; color: Theme.textMuted; font.pixelSize: 10 } }
                                }
                            }
                        }

                        // 逐接口响应对比
                        ColumnLayout {
                            Layout.fillWidth: true
                            visible: root.endpoints.length > 0
                            spacing: 6
                            Text { text: "Response Times by Endpoint"; color: Theme.text; font.pixelSize: Theme.fontCaption; font.bold: true }
                            Text { text: "各接口平均响应与 P95（ms）"; color: Theme.textMuted; font.pixelSize: 10 }
                            Repeater {
                                model: root.visibleEndpoints
                                delegate: RowLayout {
                                    Layout.fillWidth: true
                                    spacing: 10
                                    Text {
                                        Layout.preferredWidth: 170
                                        text: modelData.endpoint
                                        color: Theme.text
                                        font.pixelSize: 10
                                        elide: Text.ElideMiddle
                                    }
                                    Item {
                                        Layout.fillWidth: true
                                        Layout.preferredHeight: 16
                                        Rectangle {
                                            width: parent.width * Math.min(1, Number(modelData.avgMs || 0) / root.endpointMax())
                                            height: 7
                                            radius: 3
                                            color: Theme.accent
                                        }
                                        Rectangle {
                                            y: 9
                                            width: parent.width * Math.min(1, Number(modelData.p95Ms || 0) / root.endpointMax())
                                            height: 7
                                            radius: 3
                                            color: Theme.warning
                                        }
                                    }
                                    Text {
                                        text: root.num(modelData.avgMs) + "/" + root.num(modelData.p95Ms) + " ms"
                                        color: Theme.textMuted
                                        font.pixelSize: 10
                                    }
                                }
                            }
                            RowLayout {
                                spacing: 14
                                Row { spacing: 5; Rectangle { width: 9; height: 9; radius: 2; color: Theme.accent; anchors.verticalCenter: parent.verticalCenter } Text { text: "平均"; color: Theme.textMuted; font.pixelSize: 10 } }
                                Row { spacing: 5; Rectangle { width: 9; height: 9; radius: 2; color: Theme.warning; anchors.verticalCenter: parent.verticalCenter } Text { text: "P95"; color: Theme.textMuted; font.pixelSize: 10 } }
                            }
                        }

                        // 接口明细
                        ColumnLayout {
                            Layout.fillWidth: true
                            visible: root.endpoints.length > 0
                            spacing: 4
                            Text { text: "接口明细"; color: Theme.text; font.pixelSize: Theme.fontCaption; font.bold: true }
                            RowLayout {
                                Layout.fillWidth: true
                                spacing: 8
                                Text { Layout.fillWidth: true; text: "接口"; color: Theme.textMuted; font.pixelSize: 10 }
                                Text { Layout.preferredWidth: 50; text: "请求"; color: Theme.textMuted; font.pixelSize: 10; horizontalAlignment: Text.AlignRight }
                                Text { Layout.preferredWidth: 46; text: "错误"; color: Theme.textMuted; font.pixelSize: 10; horizontalAlignment: Text.AlignRight }
                                Text { Layout.preferredWidth: 64; text: "错误率"; color: Theme.textMuted; font.pixelSize: 10; horizontalAlignment: Text.AlignRight }
                                Text { Layout.preferredWidth: 70; text: "平均"; color: Theme.textMuted; font.pixelSize: 10; horizontalAlignment: Text.AlignRight }
                                Text { Layout.preferredWidth: 70; text: "P95"; color: Theme.textMuted; font.pixelSize: 10; horizontalAlignment: Text.AlignRight }
                                Text { Layout.preferredWidth: 70; text: "最大"; color: Theme.textMuted; font.pixelSize: 10; horizontalAlignment: Text.AlignRight }
                            }
                            Repeater {
                                model: root.endpoints
                                delegate: Rectangle {
                                    Layout.fillWidth: true
                                    height: 28
                                    radius: 6
                                    color: Qt.rgba(1, 1, 1, 0.02)
                                    RowLayout {
                                        anchors.fill: parent
                                        anchors.leftMargin: 8
                                        anchors.rightMargin: 8
                                        spacing: 8
                                        Text { Layout.fillWidth: true; text: modelData.endpoint; color: Theme.text; font.pixelSize: 10; elide: Text.ElideMiddle }
                                        Text { Layout.preferredWidth: 50; text: modelData.requests; color: Theme.text; font.pixelSize: 10; horizontalAlignment: Text.AlignRight }
                                        Text { Layout.preferredWidth: 46; text: modelData.errors; color: modelData.errors > 0 ? Theme.danger : Theme.textMuted; font.pixelSize: 10; horizontalAlignment: Text.AlignRight }
                                        Text { Layout.preferredWidth: 64; text: root.pct(modelData.errorRate); color: Theme.textMuted; font.pixelSize: 10; horizontalAlignment: Text.AlignRight }
                                        Text { Layout.preferredWidth: 70; text: root.num(modelData.avgMs) + " ms"; color: Theme.textMuted; font.pixelSize: 10; horizontalAlignment: Text.AlignRight }
                                        Text { Layout.preferredWidth: 70; text: root.num(modelData.p95Ms) + " ms"; color: Theme.textMuted; font.pixelSize: 10; horizontalAlignment: Text.AlignRight }
                                        Text { Layout.preferredWidth: 70; text: root.num(modelData.maxMs) + " ms"; color: Theme.textMuted; font.pixelSize: 10; horizontalAlignment: Text.AlignRight }
                                    }
                                }
                            }
                        }
                    }
                }

                GlassCard {
                    Layout.fillWidth: true
                    visible: root.selected === undefined
                    implicitHeight: emptyColumn.implicitHeight + 40
                    ColumnLayout {
                        id: emptyColumn
                        anchors.fill: parent
                        anchors.margins: 20
                        spacing: 8
                        Text { text: "还没有性能测试记录"; color: Theme.text; font.pixelSize: Theme.fontSubtitle; font.bold: true }
                        Text {
                            Layout.fillWidth: true
                            text: root.isAdmin ? "点击上方按钮运行第一次只读性能快照。" : "管理员运行后，这里会显示最近结果。"
                            color: Theme.textMuted
                            font.pixelSize: Theme.fontCaption
                            wrapMode: Text.WordWrap
                        }
                    }
                }

                // 运行历史
                GlassCard {
                    Layout.fillWidth: true
                    implicitHeight: histColumn.implicitHeight + 36
                    ColumnLayout {
                        id: histColumn
                        anchors.fill: parent
                        anchors.margins: 18
                        spacing: 6
                        Text { text: "运行历史"; color: Theme.text; font.pixelSize: Theme.fontBody; font.bold: true }
                        Text {
                            visible: Backend.performanceRuns.length === 0
                            text: "暂无历史记录。"
                            color: Theme.textMuted
                            font.pixelSize: Theme.fontCaption
                        }
                        Repeater {
                            model: Backend.performanceRuns
                            delegate: Rectangle {
                                Layout.fillWidth: true
                                height: 34
                                radius: Theme.radiusSmall
                                color: (root.selected && root.selected.id === modelData.id)
                                       ? Theme.accentSoft : "transparent"
                                border.width: 1
                                border.color: (root.selected && root.selected.id === modelData.id)
                                              ? Theme.outline : "transparent"

                                RowLayout {
                                    anchors.fill: parent
                                    anchors.leftMargin: 10
                                    anchors.rightMargin: 10
                                    spacing: 10
                                    Text {
                                        Layout.preferredWidth: 140
                                        text: root.fmtDate(modelData.startedAt)
                                        color: Theme.text
                                        font.pixelSize: 10
                                        elide: Text.ElideRight
                                    }
                                    Text { Layout.preferredWidth: 50; text: root.statusText(modelData.status); color: Theme.statusColor(modelData.status); font.pixelSize: 10 }
                                    Text { Layout.preferredWidth: 52; text: "并发 " + modelData.concurrency; color: Theme.textMuted; font.pixelSize: 10 }
                                    Text { Layout.preferredWidth: 60; text: "时长 " + modelData.durationSeconds + "s"; color: Theme.textMuted; font.pixelSize: 10 }
                                    Text { Layout.preferredWidth: 66; text: modelData.summary ? (modelData.summary.totalRequests + " 请求") : "—"; color: Theme.textMuted; font.pixelSize: 10 }
                                    Text { Layout.preferredWidth: 66; text: modelData.summary ? root.pct(modelData.summary.errorRate) : "—"; color: Theme.textMuted; font.pixelSize: 10 }
                                    Text { Layout.preferredWidth: 90; text: modelData.summary ? (root.num(modelData.summary.throughput, 1) + " req/s") : "—"; color: Theme.textMuted; font.pixelSize: 10 }
                                    Item { Layout.fillWidth: true }
                                    AppButton {
                                        Layout.preferredHeight: 26
                                        Layout.preferredWidth: 56
                                        text: "查看"
                                        variant: "ghost"
                                        fontSize: 10
                                        onClicked: root.selectedId = modelData.id
                                    }
                                }
                            }
                        }
                    }
                }
            }
            ScrollBar.vertical: ScrollBar { policy: ScrollBar.AsNeeded }
        }
    }
}
