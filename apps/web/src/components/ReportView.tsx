import type { Report } from "@fish/contracts";

/** 报告视图：只展示后端返回的结构化字段，不重新计算任何指标；照片批次按单张口径改文案。 */
export function ReportView({ report }: { report: Report }) {
  const isPhoto = report.mediaType === "PHOTO" || (report.photos?.length ?? 0) > 0;
  const photoCount = report.photos?.length;
  const sizeMethod = report.size.method === "mask" ? "实例掩码" : "检测框";
  const hasRelativeLength = report.size.averageRelativeLength !== undefined;
  const hasRelativeArea = report.size.averageRelativeArea !== undefined;
  const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
  const num = (value: number | undefined, digits = 1) =>
    value === undefined ? "—" : value.toFixed(digits);

  return (
    <div className="report-view">
      <div className="report-header">
        <div>
          <p className="eyebrow">Report</p>
          <h2>{report.video.fileName}</h2>
        </div>
        <span className="badge">schema {report.schemaVersion}</span>
      </div>

      <div className="report-metrics">
        <div className="metric-card">
          <span>{isPhoto ? "平均每张鱼数" : "平均单帧鱼数"}</span>
          <strong>{report.counts.averageFishPerFrame.toFixed(2)}</strong>
          <small>{isPhoto ? "单张照片检测均值" : "单帧检测均值"}</small>
        </div>
        {isPhoto ? (
          <div className="metric-card">
            <span>照片数</span>
            <strong>{photoCount ?? "—"}</strong>
            <small>逐张检测结果</small>
          </div>
        ) : (
          <div className="metric-card">
            <span>视频内鱼数（轨迹）</span>
            <strong>{report.counts.trackCount}</strong>
            <small>跟踪去重后</small>
          </div>
        )}
        {isPhoto && (
          <div className="metric-card">
            <span>照片批次说明</span>
            <strong>单帧检测</strong>
            <small>不做轨迹跟踪，无“视频内鱼数”指标</small>
          </div>
        )}
        <div className="metric-card">
          <span>正常 / 疑似死亡 / 不确定</span>
          <strong>
            {report.health.normal} / {report.health.suspectedDead} / {report.health.uncertain}
          </strong>
          <small>需人工复核</small>
        </div>
        <div className="metric-card">
          <span>尺寸口径</span>
          <strong>{sizeMethod} · {report.size.unit === "pixel" ? "像素" : "相对大小"}</strong>
          <small>{report.size.method === "mask" ? "基于实例掩码" : "基于检测框；相对值不是厘米"}</small>
        </div>
        {hasRelativeLength && (
          <div className="metric-card">
            <span>平均相对长边</span>
            <strong>{percent(report.size.averageRelativeLength!)}</strong>
            <small>长边 / 画面长边，不是厘米</small>
          </div>
        )}
        {hasRelativeArea && (
          <div className="metric-card">
            <span>平均相对面积</span>
            <strong>{percent(report.size.averageRelativeArea!)}</strong>
            <small>框面积 / 画面面积</small>
          </div>
        )}
      </div>

      {report.size.note && <p className="panel-note">{report.size.note}</p>}
      {report.counts.note && <p className="panel-note">{report.counts.note}</p>}

      <h3 className="section-title">种类分布</h3>
      <table className="data-table">
        <thead>
          <tr><th>类别</th><th>数量</th><th>占比</th><th>平均置信度</th></tr>
        </thead>
        <tbody>
          {report.species.map((item) => (
            <tr key={item.label}>
              <td>{item.label}</td>
              <td>{item.count}</td>
              <td>{(item.ratio * 100).toFixed(1)}%</td>
              <td>{item.averageConfidence !== undefined ? item.averageConfidence.toFixed(2) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {report.size.perClass && report.size.perClass.length > 0 && (
        <>
          <h3 className="section-title">各类尺寸明细</h3>
          <p className="panel-note">
            相对长边 = 长边 / 画面长边；相对面积 = 框面积 / 画面面积。尺寸是画面内相对值，
            无相机标定/景深校正时不换算厘米或体重；method={sizeMethod}。
          </p>
          <table className="data-table">
            <thead>
              <tr>
                <th>类别</th>
                <th>数量</th>
                <th>平均面积(px²)</th>
                <th>平均长边(px)</th>
                <th>平均宽×高(px)</th>
                <th>相对长边</th>
                <th>相对面积</th>
              </tr>
            </thead>
            <tbody>
              {report.size.perClass.map((item) => (
                <tr key={item.label}>
                  <td>{item.label}</td>
                  <td>{item.count}</td>
                  <td>{num(item.averagePixels)}</td>
                  <td>{num(item.averageLengthPixels)}</td>
                  <td>
                    {num(item.averageWidthPixels)} × {num(item.averageHeightPixels)}
                  </td>
                  <td>{item.averageRelativeLength !== undefined ? percent(item.averageRelativeLength) : "—"}</td>
                  <td>{item.averageRelativeArea !== undefined ? percent(item.averageRelativeArea) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h3 className="section-title">处理信息</h3>
      <div className="metric-list">
        <div><span>模型</span><strong>{report.processing.modelName}</strong></div>
        <div><span>模型版本</span><strong>{report.processing.modelVersion}</strong></div>
        <div><span>处理耗时</span><strong>{report.processing.durationMs !== undefined ? `${(report.processing.durationMs / 1000).toFixed(1)}s` : "—"}</strong></div>
        <div><span>attempt</span><strong>{report.processing.attemptId ?? "—"}</strong></div>
        <div><span>生成时间</span><strong>{new Date(report.generatedAt).toLocaleString()}</strong></div>
      </div>

      <h3 className="section-title">{isPhoto ? "逐张复核提示" : "需要人工关注的时间段"}</h3>
      {report.risks.length === 0 ? (
        <p className="panel-note">
          {isPhoto ? "本批次没有自动风险提示，请对照照片卡片逐张复核。" : "没有记录风险时间段。"}
        </p>
      ) : (
        <table className="data-table">
          <thead><tr><th>类型</th><th>时间</th><th>说明</th></tr></thead>
          <tbody>
            {report.risks.map((risk, index) => (
              <tr key={`${risk.type}-${index}`}>
                <td>{risk.type}</td>
                <td>
                  {(risk.startMs / 1000).toFixed(1)}s
                  {risk.endMs !== undefined ? ` - ${(risk.endMs / 1000).toFixed(1)}s` : ""}
                </td>
                <td>{risk.note ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {report.limitations && report.limitations.length > 0 && (
        <>
          <h3 className="section-title">限制说明</h3>
          <ul className="limitation-list">
            {report.limitations.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </>
      )}
    </div>
  );
}
