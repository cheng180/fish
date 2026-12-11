#pragma once

#include <QQuickAsyncImageProvider>
#include <QHash>
#include <QImage>
#include <QNetworkAccessManager>

class FishImageProvider;

/** 单个异步图片请求的响应对象。 */
class FishImageResponse : public QQuickImageResponse {
public:
    // 网络异步拉取
    FishImageResponse(FishImageProvider *provider, const QUrl &url, const QString &token);
    // 命中缓存，立即完成
    FishImageResponse(const QImage &image);
    QQuickTextureFactory *textureFactory() const override;

private:
    QImage m_image;
};

/**
 * 鉴权二进制图片的异步 provider。
 *
 * QML 用法：Image.source = Backend.imageSource("/analysis-jobs/<id>/result-photo/<name>")
 * id 是 URL 编码的 /api/v1 之后的路径；provider 会带上 Bearer 拉取并缓存。
 */
class FishImageProvider : public QQuickAsyncImageProvider {
public:
    FishImageProvider();

    QQuickImageResponse *requestImageResponse(const QString &id, const QSize &requestedSize) override;

    QNetworkAccessManager &nam() { return m_nam; }
    QImage cached(const QString &key) const;
    void store(const QString &key, const QImage &img);

private:
    QNetworkAccessManager m_nam;
    QHash<QString, QImage> m_cache;
};
