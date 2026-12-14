import type { PerformanceEndpointStat, PerformanceTimelinePoint } from "@fish/contracts";

const WIDTH = 640;
const HEIGHT = 220;
const PAD_LEFT = 48;
const PAD_RIGHT = 16;
const PAD_TOP = 18;
const PAD_BOTTOM = 30;
const COLORS = {
  avg: "#3b8fb4",
  p95: "#e0a43b",
  error: "#d9534f",
  grid: "#d7e3ec",
  axis: "#71889a",
};

function fmt(value: number, digits = 0): string {
  return Number.isFinite(value) ? value.toFixed(digits) : "0";
}

function empty(message: string) {
  return <p className="perf-empty">{message}</p>;
}

export function ResponseTimeChart({ timeline }: { timeline: PerformanceTimelinePoint[] }) {
  if (!timeline.length) return empty("暂无响应时间数据");
  const max = Math.max(1, ...timeline.map((point) => Math.max(point.avgMs, point.p95Ms)));
  const niceMax = Math.ceil(max / 50) * 50 || 50;
  const plotW = WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotH = HEIGHT - PAD_TOP - PAD_BOTTOM;
  const x = (index: number) =>
    PAD_LEFT + (timeline.length === 1 ? plotW / 2 : (index / (timeline.length - 1)) * plotW);
  const y = (value: number) => PAD_TOP + plotH - (value / niceMax) * plotH;
  const path = (key: "avgMs" | "p95Ms") =>
    timeline.map((point, index) => `${index === 0 ? "M" : "L"} ${x(index).toFixed(1)} ${y(point[key]).toFixed(1)}`).join(" ");

  return (
    <div className="perf-chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="响应时间趋势">
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const value = niceMax * ratio;
          return (
            <g key={ratio}>
              <line x1={PAD_LEFT} x2={WIDTH - PAD_RIGHT} y1={y(value)} y2={y(value)} stroke={COLORS.grid} />
              <text x={PAD_LEFT - 8} y={y(value) + 4} textAnchor="end" fontSize="10" fill={COLORS.axis}>
                {fmt(value)}
              </text>
            </g>
          );
        })}
        <path d={path("avgMs")} fill="none" stroke={COLORS.avg} strokeWidth={2.2} />
        <path d={path("p95Ms")} fill="none" stroke={COLORS.p95} strokeWidth={2.2} />
        <text x={PAD_LEFT} y={HEIGHT - 8} fontSize="10" fill={COLORS.axis}>
          0s
        </text>
        <text x={WIDTH - PAD_RIGHT} y={HEIGHT - 8} textAnchor="end" fontSize="10" fill={COLORS.axis}>
          {timeline.length - 1}s
        </text>
      </svg>
      <div className="perf-legend">
        <span><i style={{ background: COLORS.avg }} />平均响应时间</span>
        <span><i style={{ background: COLORS.p95 }} />P95</span>
      </div>
    </div>
  );
}

export function ThroughputChart({ timeline }: { timeline: PerformanceTimelinePoint[] }) {
  if (!timeline.length) return empty("暂无吞吐量数据");
  const max = Math.max(1, ...timeline.map((point) => point.throughput));
  const plotW = WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotH = HEIGHT - PAD_TOP - PAD_BOTTOM;
  const gap = timeline.length > 40 ? 0.15 : 1.4;
  const barW = Math.max(1, plotW / timeline.length - gap);
  const y = (value: number) => PAD_TOP + plotH - (value / max) * plotH;

  return (
    <div className="perf-chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="吞吐量趋势">
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const value = max * ratio;
          return (
            <g key={ratio}>
              <line
                x1={PAD_LEFT}
                x2={WIDTH - PAD_RIGHT}
                y1={y(value)}
                y2={y(value)}
                stroke={COLORS.grid}
              />
              <text x={PAD_LEFT - 8} y={y(value) + 4} textAnchor="end" fontSize="10" fill={COLORS.axis}>
                {fmt(value, 1)}
              </text>
            </g>
          );
        })}
        {timeline.map((point, index) => {
          const left = PAD_LEFT + index * (plotW / timeline.length) + gap / 2;
          const successHeight = (point.successThroughput / max) * plotH;
          const errorHeight = (point.errors / max) * plotH;
          return (
            <g key={point.second}>
              <rect
                x={left}
                y={PAD_TOP + plotH - successHeight}
                width={barW}
                height={successHeight}
                fill={COLORS.avg}
              />
              <rect
                x={left}
                y={PAD_TOP + plotH - successHeight - errorHeight}
                width={barW}
                height={errorHeight}
                fill={COLORS.error}
              />
            </g>
          );
        })}
        <text x={PAD_LEFT} y={HEIGHT - 8} fontSize="10" fill={COLORS.axis}>
          0s
        </text>
        <text x={WIDTH - PAD_RIGHT} y={HEIGHT - 8} textAnchor="end" fontSize="10" fill={COLORS.axis}>
          {timeline.length - 1}s
        </text>
      </svg>
      <div className="perf-legend">
        <span><i style={{ background: COLORS.avg }} />成功吞吐 req/s</span>
        <span><i style={{ background: COLORS.error }} />错误 req/s</span>
      </div>
    </div>
  );
}

export function EndpointTimeChart({ endpoints }: { endpoints: PerformanceEndpointStat[] }) {
  if (!endpoints.length) return empty("暂无接口响应数据");
  const visible = endpoints.slice(0, 8);
  const rowHeight = 34;
  const height = Math.max(190, visible.length * rowHeight + 28);
  const labelW = 190;
  const plotW = WIDTH - labelW - 52;
  const max = Math.max(1, ...visible.map((endpoint) => endpoint.p95Ms));

  return (
    <div className="perf-chart">
      <svg viewBox={`0 0 ${WIDTH} ${height}`} role="img" aria-label="接口响应时间对比">
        {visible.map((endpoint, index) => {
          const top = index * rowHeight + 12;
          const label = endpoint.endpoint.length > 24 ? `${endpoint.endpoint.slice(0, 22)}…` : endpoint.endpoint;
          return (
            <g key={endpoint.endpoint}>
              <text x={0} y={top + 13} fontSize="11" fill={COLORS.axis}>
                {label}
              </text>
              <rect x={labelW} y={top + 2} width={plotW} height={9} rx={4} fill={COLORS.grid} />
              <rect
                x={labelW}
                y={top + 2}
                width={Math.max(2, (endpoint.avgMs / max) * plotW)}
                height={9}
                rx={4}
                fill={COLORS.avg}
              />
              <rect
                x={labelW}
                y={top + 15}
                width={Math.max(2, (endpoint.p95Ms / max) * plotW)}
                height={6}
                rx={3}
                fill={COLORS.p95}
              />
              <text x={WIDTH - 4} y={top + 12} textAnchor="end" fontSize="10" fill={COLORS.axis}>
                {fmt(endpoint.avgMs)}/{fmt(endpoint.p95Ms)} ms
              </text>
            </g>
          );
        })}
      </svg>
      <div className="perf-legend">
        <span><i style={{ background: COLORS.avg }} />平均</span>
        <span><i style={{ background: COLORS.p95 }} />P95</span>
      </div>
    </div>
  );
}
