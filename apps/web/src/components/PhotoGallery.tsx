import { useEffect, useState } from "react";
import type { PhotoFinding } from "@fish/contracts";
import { apiClient } from "../api/client.js";

/** 主要鱼种取数量最多的前两类，用“类别 占比”表示，和报告口径保持一致。 */
function topSpeciesText(photo: PhotoFinding): string {
  if (photo.species.length === 0) return "—";
  return [...photo.species]
    .sort((a, b) => b.count - a.count || b.ratio - a.ratio)
    .slice(0, 2)
    .map((item) => `${item.label} ${(item.ratio * 100).toFixed(0)}%`)
    .join(" / ");
}

/**
 * 照片批次的逐张标注图网格。
 * 标注图接口需要 Bearer，所以每张图先换成 blob URL 再交给 <img>；
 * 列表变化或组件卸载时统一 revoke，避免内存泄漏。
 */
export function PhotoGallery({ jobId, photos }: { jobId: string; photos: PhotoFinding[] }) {
  const [urls, setUrls] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState<Record<number, boolean>>({});

  useEffect(() => {
    const candidates = photos.filter((photo) => photo.annotatedImageKey);
    if (candidates.length === 0) {
      // 没有照片时也要复位旧状态；返回同一个对象避免无意义的重渲染。
      setUrls((current) => (Object.keys(current).length === 0 ? current : {}));
      setFailed((current) => (Object.keys(current).length === 0 ? current : {}));
      return;
    }

    let cancelled = false;
    const created: string[] = [];
    setUrls({});
    setFailed({});

    const load = async () => {
      await Promise.all(
        candidates.map(async (photo) => {
          const key = photo.annotatedImageKey;
          if (!key) return;
          const url = await apiClient.fetchResultPhoto(jobId, key).catch(() => undefined);
          if (cancelled) {
            if (url) URL.revokeObjectURL(url);
            return;
          }
          if (!url) {
            setFailed((current) => ({ ...current, [photo.index]: true }));
            return;
          }
          created.push(url);
          setUrls((current) => ({ ...current, [photo.index]: url }));
        }),
      );
    };
    void load();

    return () => {
      cancelled = true;
      created.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [jobId, photos]);

  if (photos.length === 0) {
    return (
      <p className="panel-note">
        该照片批次还没有逐张检测结果；任务成功完成后，这里会显示每张照片的标注图与鱼数。
      </p>
    );
  }

  return (
    <div className="photo-gallery">
      {photos.map((photo) => {
        const url = urls[photo.index];
        const hasKey = Boolean(photo.annotatedImageKey);
        return (
          <article className="photo-gallery-card" key={`${photo.index}-${photo.fileName}`}>
            <div className="photo-gallery-frame" aria-label={`${photo.fileName} 标注图`}>
              {url ? (
                <img src={url} alt={`${photo.fileName} 的检测标注图`} loading="lazy" />
              ) : failed[photo.index] ? (
                <span>标注图加载失败</span>
              ) : hasKey ? (
                <span>标注图加载中…</span>
              ) : (
                <span>未生成标注图</span>
              )}
            </div>
            <div className="photo-gallery-body">
              <div className="photo-gallery-head">
                <strong title={photo.fileName}>{photo.fileName}</strong>
                <span className="photo-gallery-index">#{String(photo.index + 1).padStart(2, "0")}</span>
              </div>
              <p className="photo-gallery-meta">
                {photo.width} × {photo.height} px · 检出 {photo.fishCount} 尾
              </p>
              <p className="photo-gallery-meta">主要鱼种：{topSpeciesText(photo)}</p>
              <p className="photo-gallery-meta">
                置信度：{photo.averageConfidence !== undefined ? photo.averageConfidence.toFixed(2) : "—"}
              </p>
              {photo.note && <p className="photo-gallery-note">{photo.note}</p>}
            </div>
          </article>
        );
      })}
    </div>
  );
}
