#include "imageprovider.h"
#include "backend.h"

#include <QNetworkReply>
#include <QQuickTextureFactory>
#include <QTimer>
#include <QUrl>

FishImageProvider::FishImageProvider() : QQuickAsyncImageProvider() {}

QImage FishImageProvider::cached(const QString &key) const {
    return m_cache.value(key);
}

void FishImageProvider::store(const QString &key, const QImage &img) {
    if (m_cache.size() > 512) m_cache.clear();  // 简单上限，演示用途够用
    m_cache.insert(key, img);
}

QQuickImageResponse *FishImageProvider::requestImageResponse(const QString &id,
                                                             const QSize &requestedSize) {
    Q_UNUSED(requestedSize);
    const QString path = QUrl::fromPercentEncoding(id.toUtf8());
    Backend *b = Backend::instance();
    const QString base = b ? b->baseUrl() : QStringLiteral("http://127.0.0.1:3001");
    const QString token = b ? b->token() : QString();
    const QUrl url(base + QStringLiteral("/api/v1") + path);
    const QString key = url.toString();

    if (m_cache.contains(key))
        return new FishImageResponse(cached(key));

    return new FishImageResponse(this, url, token);
}

// ---------------------------------------------------------------------------

FishImageResponse::FishImageResponse(FishImageProvider *provider, const QUrl &url,
                                     const QString &token)
    : QQuickImageResponse() {
    QNetworkRequest req(url);
    req.setRawHeader("Authorization", QByteArray("Bearer ") + token.toUtf8());
    QNetworkReply *reply = provider->nam().get(req);
    connect(reply, &QNetworkReply::finished, this, [this, provider, url, reply]() {
        reply->deleteLater();
        if (reply->error() == QNetworkReply::NoError) {
            m_image = QImage::fromData(reply->readAll());
            if (!m_image.isNull())
                provider->store(url.toString(), m_image);
        }
        emit finished();
    });
}

FishImageResponse::FishImageResponse(const QImage &image)
    : QQuickImageResponse(), m_image(image) {
    // 缓存命中：下一事件循环立即完成
    QTimer::singleShot(0, this, [this]() { emit finished(); });
}

QQuickTextureFactory *FishImageResponse::textureFactory() const {
    return QQuickTextureFactory::textureFactoryForImage(m_image);
}
