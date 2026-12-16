import QtQuick
import QtQuick.Controls
import FishDesktop 1.0

// 轻量 Canvas 图表：折线（line）与堆叠柱（bar），用于性能测试页
Canvas {
    id: root
    property var series: []          // [{ name, color, values: [number...] }]
    property string chartType: "line"
    property int yTicks: 4
    property string unit: ""

    implicitHeight: 190
    antialiasing: true

    onSeriesChanged: requestPaint()
    onChartTypeChanged: requestPaint()
    onWidthChanged: requestPaint()
    onHeightChanged: requestPaint()

    function countX() {
        var n = 0
        for (var i = 0; i < series.length; i++)
            n = Math.max(n, series[i].values.length)
        return n
    }

    function maxValue() {
        var m = 0
        if (chartType === "bar") {
            for (var i = 0; i < countX(); i++) {
                var s = 0
                for (var k = 0; k < series.length; k++)
                    s += Number(series[k].values[i] || 0)
                m = Math.max(m, s)
            }
        } else {
            for (var a = 0; a < series.length; a++)
                for (var b = 0; b < series[a].values.length; b++)
                    m = Math.max(m, Number(series[a].values[b] || 0))
        }
        return m
    }

    function niceMax(v) {
        if (v <= 1) return 1
        var exp = Math.pow(10, Math.floor(Math.log(v) / Math.LN10))
        var f = v / exp
        var nf = f <= 1 ? 1 : (f <= 2 ? 2 : (f <= 5 ? 5 : 10))
        return nf * exp
    }

    function fmt(v) {
        if (v >= 100) return Math.round(v)
        if (v >= 10) return Math.round(v * 10) / 10
        return Math.round(v * 100) / 100
    }

    onPaint: {
        var ctx = getContext("2d")
        ctx.clearRect(0, 0, width, height)
        ctx.save()

        var padL = 46, padR = 12, padT = 14, padB = 24
        var plotW = Math.max(1, width - padL - padR)
        var plotH = Math.max(1, height - padT - padB)
        var n = countX()
        var maxV = niceMax(maxValue())

        ctx.font = "10px sans-serif"
        ctx.lineWidth = 1
        ctx.strokeStyle = Qt.rgba(Theme.border.r, Theme.border.g, Theme.border.b, 0.6)
        ctx.fillStyle = Theme.textMuted

        for (var t = 0; t <= yTicks; t++) {
            var val = maxV * t / yTicks
            var y = padT + plotH - (val / maxV) * plotH
            ctx.beginPath()
            ctx.moveTo(padL, y)
            ctx.lineTo(padL + plotW, y)
            ctx.stroke()
            ctx.fillText(fmt(val) + unit, 4, y + 3)
        }

        if (n > 0) {
            if (chartType === "line") {
                for (var s = 0; s < series.length; s++) {
                    var dv = series[s].values
                    if (!dv.length) continue
                    ctx.beginPath()
                    ctx.lineWidth = 2
                    ctx.strokeStyle = series[s].color
                    for (var i = 0; i < dv.length; i++) {
                        var x = padL + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW)
                        var yy = padT + plotH - (Number(dv[i] || 0) / maxV) * plotH
                        if (i === 0) ctx.moveTo(x, yy)
                        else ctx.lineTo(x, yy)
                    }
                    ctx.stroke()
                }
            } else {
                var band = plotW / n
                var barW = Math.max(2, band * 0.62)
                for (var xi = 0; xi < n; xi++) {
                    var accum = 0
                    var left = padL + xi * band + (band - barW) / 2
                    for (var k = 0; k < series.length; k++) {
                        var v = Number(series[k].values[xi] || 0)
                        var hh = (v / maxV) * plotH
                        var top = padT + plotH - ((accum + v) / maxV) * plotH
                        ctx.fillStyle = series[k].color
                        ctx.fillRect(left, top, barW, hh)
                        accum += v
                    }
                }
            }
            ctx.fillStyle = Theme.textMuted
            ctx.fillText("0s", padL, height - 6)
            ctx.fillText((n - 1) + "s", padL + plotW - 16, height - 6)
        } else {
            ctx.fillStyle = Theme.textMuted
            ctx.fillText("暂无数据", padL + 6, padT + plotH / 2)
        }

        ctx.restore()
    }
}
