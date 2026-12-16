#include "backend.h"

#include <QCoreApplication>
#include <QDateTime>
#include <QDebug>
#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QHttpMultiPart>
#include <QHttpPart>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QMimeDatabase>
#include <QProcess>
#include <QRegularExpression>
#include <QSaveFile>
#include <QTcpServer>
#include <QTcpSocket>
#include <QHostAddress>
#include <QNetworkReply>
#include <QSettings>
#include <QStandardPaths>
#include <QUrl>
#include <QUrlQuery>
#include <QUuid>

#ifdef Q_OS_WIN
#  define WIN32_LEAN_AND_MEAN
#  define NOMINMAX
#  include <windows.h>
#  include <wincrypt.h>
#  pragma comment(lib, "crypt32.lib")
#endif

// 用 Windows DPAPI 加密保存的密码：只有当前用户能解密，
// 配置文件被拷到别的机器也用不了（比明文/Base64 靠谱）。
static QString protectSecret(const QString &plain)
{
    if (plain.isEmpty())
        return QString();
#ifdef Q_OS_WIN
    QByteArray in = plain.toUtf8();
    DATA_BLOB din{ DWORD(in.size()), reinterpret_cast<BYTE *>(in.data()) };
    DATA_BLOB dout{ 0, nullptr };
    if (!CryptProtectData(&din, L"fish-desktop", nullptr, nullptr, nullptr,
                          CRYPTPROTECT_UI_FORBIDDEN, &dout))
        return QString();
    QByteArray out(reinterpret_cast<const char *>(dout.pbData), int(dout.cbData));
    LocalFree(dout.pbData);
    return QString::fromLatin1(out.toBase64());
#else
    return QString::fromLatin1(plain.toUtf8().toBase64());
#endif
}

static QString unprotectSecret(const QString &encoded)
{
    if (encoded.isEmpty())
        return QString();
#ifdef Q_OS_WIN
    const QByteArray in = QByteArray::fromBase64(encoded.toLatin1());
    DATA_BLOB din{ DWORD(in.size()), reinterpret_cast<BYTE *>(const_cast<char *>(in.constData())) };
    DATA_BLOB dout{ 0, nullptr };
    if (!CryptUnprotectData(&din, nullptr, nullptr, nullptr, nullptr,
                            CRYPTPROTECT_UI_FORBIDDEN, &dout))
        return QString();
    const QString out = QString::fromUtf8(reinterpret_cast<const char *>(dout.pbData),
                                          int(dout.cbData));
    LocalFree(dout.pbData);
    return out;
#else
    return QString::fromUtf8(QByteArray::fromBase64(encoded.toLatin1()));
#endif
}

static Backend *s_instance = nullptr;

Backend::Backend(QObject *parent) : QObject(parent) {
    s_instance = this;
}

Backend *Backend::instance() { return s_instance; }

QString Backend::configPath() const {
    // 配置写在用户可写目录。装到 Program Files 时 exe 同目录不可写，
    // QSettings 保存会静默失败，表现为每次启动都要重新登录。
    static const QString cached = [] {
        const QString dir = QStandardPaths::writableLocation(QStandardPaths::AppConfigLocation);
        QDir().mkpath(dir);
        const QString path = dir + QStringLiteral("/config.ini");
        const QString legacy = QCoreApplication::applicationDirPath() + QStringLiteral("/config.ini");
        if (!QFile::exists(path) && QFile::exists(legacy))
            QFile::copy(legacy, path);   // 旧便携版配置迁移过来
        return path;
    }();
    return cached;
}

void Backend::setAutoLogin(bool v) {
    if (m_autoLogin == v)
        return;
    m_autoLogin = v;
    QSettings s(configPath(), QSettings::IniFormat);
    s.setValue(QStringLiteral("auth/autoLogin"), v);
    s.sync();
    emit autoLoginChanged();
}

double Backend::localFileSize(const QString &pathOrUrl) {
    QString p = pathOrUrl;
    const QUrl u(pathOrUrl);
    if (u.isLocalFile())
        p = u.toLocalFile();
    return double(QFileInfo(p).size());
}

void Backend::setRememberMe(bool v) {
    if (m_rememberMe == v)
        return;
    m_rememberMe = v;
    QSettings s(configPath(), QSettings::IniFormat);
    s.setValue(QStringLiteral("auth/rememberMe"), v);
    if (!v)
        dropSavedCredentials();
    s.sync();
    emit rememberMeChanged();
}

void Backend::storeCredentials(const QString &user, const QString &pass) {
    QSettings s(configPath(), QSettings::IniFormat);
    if (m_rememberMe && !user.isEmpty()) {
        m_savedUser = user;
        m_savedPass = pass;
        s.setValue(QStringLiteral("auth/rememberMe"), true);
        s.setValue(QStringLiteral("auth/savedUser"), user);
        s.setValue(QStringLiteral("auth/savedPass"), protectSecret(pass));
    } else {
        m_savedUser.clear();
        m_savedPass.clear();
        s.remove(QStringLiteral("auth/savedUser"));
        s.remove(QStringLiteral("auth/savedPass"));
    }
    s.sync();
    emit savedCredentialsChanged();
}

void Backend::dropSavedCredentials() {
    m_savedUser.clear();
    m_savedPass.clear();
    QSettings s(configPath(), QSettings::IniFormat);
    s.remove(QStringLiteral("auth/savedUser"));
    s.remove(QStringLiteral("auth/savedPass"));
    s.sync();
    emit savedCredentialsChanged();
}

void Backend::setBaseUrl(const QString &u) {
    QString v = u.trimmed();
    if (v.isEmpty()) v = QStringLiteral("https://fish.pengweicheng.cn");
    while (v.endsWith('/')) v.chop(1);
    if (v != m_baseUrl) {
        m_baseUrl = v;
        emit baseUrlChanged();
    }
}

void Backend::setBusy(bool b) {
    if (b != m_busy) {
        m_busy = b;
        emit busyChanged();
    }
}

void Backend::startBusy() {
    ++m_pending;
    setBusy(true);
}

void Backend::endBusy() {
    --m_pending;
    if (m_pending <= 0) {
        m_pending = 0;
        setBusy(false);
    }
}

void Backend::setLastError(const QString &code, const QString &message) {
    m_lastError = QVariantMap{{QStringLiteral("code"), code},
                              {QStringLiteral("message"), message}};
    emit lastErrorChanged();
}

void Backend::clearError() {
    if (!m_lastError.isEmpty()) {
        m_lastError.clear();
        emit lastErrorChanged();
    }
}

QString Backend::imageSource(const QString &apiPath) const {
    QString p = apiPath;
    if (p.startsWith(QStringLiteral("/api/v1"))) p = p.mid(7);
    if (!p.startsWith('/')) p.prepend('/');
    return QStringLiteral("image://fish/") + QString::fromLatin1(QUrl::toPercentEncoding(p));
}

// ---------------------------------------------------------------- 閰嶇疆

void Backend::loadSettings() {
    QSettings s(configPath(), QSettings::IniFormat);
    setBaseUrl(s.value(QStringLiteral("server/baseUrl"),
                       QStringLiteral("https://fish.pengweicheng.cn")).toString());
    m_token = s.value(QStringLiteral("auth/token")).toString();
    m_rememberMe = s.value(QStringLiteral("auth/rememberMe"), false).toBool();
    m_autoLogin = s.value(QStringLiteral("auth/autoLogin"), false).toBool();
    if (m_rememberMe) {
        m_savedUser = s.value(QStringLiteral("auth/savedUser")).toString();
        m_savedPass = unprotectSecret(s.value(QStringLiteral("auth/savedPass")).toString());
    }
    emit rememberMeChanged();
    emit autoLoginChanged();
    emit savedCredentialsChanged();
    if (!m_token.isEmpty()) {
        emit authChanged();
        refreshMe();
    }
}

void Backend::saveServerUrl(const QString &url) {
    setBaseUrl(url);
    QSettings s(configPath(), QSettings::IniFormat);
    s.setValue(QStringLiteral("server/baseUrl"), m_baseUrl);
    s.sync();
}

bool Backend::hasWebEngine() const {
#ifdef FISH_HAS_WEBENGINE
    return true;
#else
    return false;
#endif
}

void Backend::startWebServer() {
    if (m_webServer) return;
    m_webServer = new QTcpServer(this);
    if (!m_webServer->listen(QHostAddress::LocalHost, 0)) {
        m_webPort = 0;
        return;
    }
    m_webPort = m_webServer->serverPort();
    connect(m_webServer, &QTcpServer::newConnection, this, [this]() {
        while (m_webServer->hasPendingConnections()) {
            QTcpSocket *sock = m_webServer->nextPendingConnection();
            connect(sock, &QTcpSocket::readyRead, sock, [sock]() {
                if (!sock->canReadLine()) return;
                const QByteArray line = sock->readLine().trimmed();
                const int sp1 = line.indexOf(' ');
                const int sp2 = line.lastIndexOf(' ');
                if (sp1 < 0 || sp2 <= sp1) { sock->disconnectFromHost(); return; }
                QString path = QString::fromUtf8(line.mid(sp1 + 1, sp2 - sp1 - 1));
                const int q = path.indexOf('?');
                if (q >= 0) path = path.left(q);
                path = QUrl::fromPercentEncoding(path.toUtf8());
                if (path.isEmpty() || path == QLatin1String("/"))
                    path = QStringLiteral("/the-sea-we-breathe/index.html");
                const QString file = [&]() {
                    QString f = QCoreApplication::applicationDirPath()
                        + QStringLiteral("/webui") + path;
                    if (QFileInfo(f).isDir()) f += QStringLiteral("/index.html");
                    return f;
                }();
                QFile f(file);
                if (!f.exists() || !f.open(QIODevice::ReadOnly)) {
                    sock->write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                    sock->disconnectFromHost();
                    return;
                }
                const QByteArray data = f.readAll();
                const QByteArray mime = QMimeDatabase().mimeTypeForFile(file).name().toUtf8();
                QByteArray resp = "HTTP/1.1 200 OK\r\n";
                resp += "Content-Type: " + mime + "\r\n";
                resp += "Content-Length: " + QByteArray::number(data.size()) + "\r\n";
                resp += "Cache-Control: max-age=3600\r\n";
                resp += "Connection: close\r\n\r\n";
                sock->write(resp);
                sock->write(data);
                sock->disconnectFromHost();
            });
            connect(sock, &QTcpSocket::disconnected, sock, &QTcpSocket::deleteLater);
        }
    });
}

QString Backend::webSceneUrl(const QString &scene) {
    const QString s = scene.isEmpty() ? QStringLiteral("blue-carbon-habitats") : scene;
    if (!m_webServer || m_webPort == 0) startWebServer();
    if (m_webPort == 0) return QString();
    return QStringLiteral("http://127.0.0.1:%1/scene.html?scene=%2")
        .arg(m_webPort).arg(s);
}

// ---------------------------------------------------------------- 璇锋眰搴曞眰

// ---------------------------------------------------------------- 调用轨迹脱敏

// 与 web 端 docs/design/request-tracing.md 对齐：这些键对应的值永远不进轨迹
static bool traceSensitiveKey(const QString &key)
{
    static const QRegularExpression re(
        QStringLiteral("(password|passwd|token|secret|authorization|cookie|captcha|email|phone|credential|signature|^image$)"),
        QRegularExpression::CaseInsensitiveOption);
    return re.match(key).hasMatch();
}

static QJsonValue traceRedactValue(const QJsonValue &value)
{
    if (value.isArray()) {
        QJsonArray out;
        const QJsonArray in = value.toArray();
        for (const auto &v : in)
            out.append(traceRedactValue(v));
        return out;
    }
    if (value.isObject()) {
        QJsonObject out;
        const QJsonObject in = value.toObject();
        for (auto it = in.begin(); it != in.end(); ++it) {
            out.insert(it.key(), traceSensitiveKey(it.key())
                       ? QJsonValue(QStringLiteral("[redacted]"))
                       : traceRedactValue(it.value()));
        }
        return out;
    }
    if (value.isString()) {
        QString s = value.toString();
        s.replace(QRegularExpression(QStringLiteral("Bearer\\s+[A-Za-z0-9._~+/=-]+"),
                                     QRegularExpression::CaseInsensitiveOption),
                  QStringLiteral("Bearer [redacted]"));
        s.replace(QRegularExpression(QStringLiteral("eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}")),
                  QStringLiteral("[jwt redacted]"));
        return s;
    }
    return value;
}

static QString tracePreview(const QByteArray &raw, int maxLength = 1400)
{
    if (raw.isEmpty())
        return QString();
    const QString text = QString::fromUtf8(raw).trimmed();
    if (text.isEmpty())
        return QString();
    QJsonParseError err;
    const QJsonDocument doc = QJsonDocument::fromJson(raw, &err);
    if (err.error == QJsonParseError::NoError && !doc.isNull()) {
        const QJsonDocument redacted = doc.isArray()
                ? QJsonDocument(traceRedactValue(doc.array()).toArray())
                : QJsonDocument(traceRedactValue(doc.object()).toObject());
        return QString::fromUtf8(redacted.toJson(QJsonDocument::Indented)).left(maxLength);
    }
    return traceRedactValue(QJsonValue(text)).toString().left(maxLength);
}

static QVariantMap traceHeaders(const QList<QPair<QByteArray, QByteArray>> &pairs)
{
    QVariantMap out;
    for (const auto &p : pairs) {
        const QString key = QString::fromLatin1(p.first).trimmed();
        if (key.isEmpty() || traceSensitiveKey(key))
            continue;
        out.insert(key, QString::fromUtf8(p.second).left(300));
    }
    return out;
}

static QVariantMap traceRequestHeaders(const QNetworkRequest &req)
{
    QVariantMap out;
    for (const QByteArray &rawKey : req.rawHeaderList()) {
        const QString key = QString::fromLatin1(rawKey).trimmed();
        if (key.isEmpty() || traceSensitiveKey(key))
            continue;
        out.insert(key, QString::fromUtf8(req.rawHeader(rawKey)).left(300));
    }
    return out;
}

void Backend::tagTrace(QNetworkReply *reply, const QString &method, const QString &path,
                       const QByteArray &requestBody, const QString &kind)
{
    reply->setProperty("traceMethod", method);
    reply->setProperty("tracePath", path);
    reply->setProperty("traceBody", requestBody.left(8192));
    reply->setProperty("traceKind", kind);
    reply->setProperty("traceStart", QDateTime::currentMSecsSinceEpoch());
}

void Backend::recordTrace(QNetworkReply *reply, const QByteArray &responseData, qint64 responseBytes)
{
    if (!reply)
        return;
    const QString method = reply->property("traceMethod").toString();
    if (method.isEmpty())
        return;
    const qint64 started = reply->property("traceStart").toLongLong();
    const qint64 duration = qMax<qint64>(0, QDateTime::currentMSecsSinceEpoch() - started);
    const int status = reply->attribute(QNetworkRequest::HttpStatusCodeAttribute).toInt();
    const bool ok = reply->error() == QNetworkReply::NoError && status >= 200 && status < 300;
    const QString kind = reply->property("traceKind").toString();
    const QString id = QUuid::createUuid().toString(QUuid::WithoutBraces);

    QVariantMap timing;
    timing.insert(QStringLiteral("totalMs"), double(duration));
    // Qt 不暴露 DNS / TCP / TLS 阶段耗时，按 web 端容错约定置 0
    timing.insert(QStringLiteral("dnsMs"), 0);
    timing.insert(QStringLiteral("connectMs"), 0);
    timing.insert(QStringLiteral("tlsMs"), 0);
    timing.insert(QStringLiteral("ttfbMs"), 0);
    timing.insert(QStringLiteral("downloadMs"), 0);

    QVariantMap t;
    t.insert(QStringLiteral("id"), id);
    t.insert(QStringLiteral("traceId"), id);
    t.insert(QStringLiteral("startedAt"), double(started));
    t.insert(QStringLiteral("method"), method);
    t.insert(QStringLiteral("path"), reply->property("tracePath").toString());
    t.insert(QStringLiteral("url"), reply->url().toString());
    t.insert(QStringLiteral("protocol"), reply->url().scheme());
    t.insert(QStringLiteral("status"), status);
    t.insert(QStringLiteral("ok"), ok);
    t.insert(QStringLiteral("durationMs"), double(duration));
    t.insert(QStringLiteral("requestHeaders"), traceRequestHeaders(reply->request()));
    t.insert(QStringLiteral("responseHeaders"), traceHeaders(reply->rawHeaderPairs()));
    t.insert(QStringLiteral("requestBodyPreview"), kind == QStringLiteral("blob")
             ? QString() : tracePreview(reply->property("traceBody").toByteArray()));
    t.insert(QStringLiteral("responseBodyPreview"), kind == QStringLiteral("blob")
             ? QString() : tracePreview(responseData));
    t.insert(QStringLiteral("responseBytes"), double(responseBytes >= 0 ? responseBytes : responseData.size()));
    t.insert(QStringLiteral("kind"), kind.isEmpty() ? QStringLiteral("api") : kind);
    if (!ok) {
        QString failure = reply->errorString();
        if (failure.isEmpty() && status > 0)
            failure = QStringLiteral("HTTP %1").arg(status);
        t.insert(QStringLiteral("failure"), failure.left(300));
    }
    t.insert(QStringLiteral("timing"), timing);

    m_httpTraces.prepend(t);
    while (m_httpTraces.size() > 200)
        m_httpTraces.removeLast();
    emit httpTracesChanged();
}

QNetworkRequest Backend::makeRequest(const QString &pathWithQuery) const {
    QUrl url(m_baseUrl + QStringLiteral("/api/v1") + pathWithQuery);
    QNetworkRequest req(url);
    req.setHeader(QNetworkRequest::UserAgentHeader, QStringLiteral("fish-desktop/0.1"));
    if (!m_token.isEmpty())
        req.setRawHeader("Authorization", QByteArray("Bearer ") + m_token.toUtf8());
    return req;
}

void Backend::finishJson(QNetworkReply *reply, JsonCb cb) {
    connect(reply, &QNetworkReply::finished, this, [this, reply, cb]() {
        reply->deleteLater();
        endBusy();
        const int status =
            reply->attribute(QNetworkRequest::HttpStatusCodeAttribute).toInt();
        const QByteArray data = reply->readAll();
        recordTrace(reply, data);
        QJsonParseError perr;
        const QJsonDocument doc = QJsonDocument::fromJson(data, &perr);
        QJsonValue body;
        if (doc.isObject()) body = doc.object();
        else if (doc.isArray()) body = doc.array();

        const bool httpOk = (status >= 200 && status < 300) && reply->error() == QNetworkReply::NoError;
        if (!httpOk) {
            QString code = QStringLiteral("HTTP_ERROR");
            QString msg = reply->errorString().isEmpty() ? QStringLiteral("璇锋眰澶辫触") : reply->errorString();
            if (doc.isObject()) {
                const QJsonObject o = doc.object();
                if (o.contains(QStringLiteral("code")))
                    code = o.value(QStringLiteral("code")).toString(code);
                else if (o.contains(QStringLiteral("error")))
                    code = o.value(QStringLiteral("error")).toString(code);
                if (o.value(QStringLiteral("message")).isString())
                    msg = o.value(QStringLiteral("message")).toString(msg);
                else if (o.value(QStringLiteral("message")).isArray()) {
                    const QJsonArray a = o.value(QStringLiteral("message")).toArray();
                    QStringList sl;
                    for (const auto &v : a) sl << v.toString();
                    if (!sl.isEmpty()) msg = sl.join(QStringLiteral("; "));
                }
            }
            if (status == 401 && m_token.size()) {
                m_token.clear();
                m_user.clear();
                QSettings s(configPath(), QSettings::IniFormat);
                s.remove(QStringLiteral("auth/token"));
                emit authChanged();
            }
            if (cb) cb(false, status, code, msg, body);
            return;
        }
        if (cb) cb(true, status, QString(), QString(), body);
    });
}

void Backend::getJson(const QString &path, const QUrlQuery &query, JsonCb cb) {
    startBusy();
    QString p = path;
    if (!query.isEmpty()) p += QStringLiteral("?") + query.toString(QUrl::FullyEncoded);
    QNetworkReply *reply = m_nam.get(makeRequest(p));
    tagTrace(reply, QStringLiteral("GET"), p, QByteArray(), QStringLiteral("api"));
    finishJson(reply, cb);
}

void Backend::postJson(const QString &path, const QJsonObject &body, JsonCb cb) {
    startBusy();
    QNetworkRequest req = makeRequest(path);
    req.setHeader(QNetworkRequest::ContentTypeHeader, QStringLiteral("application/json"));
    const QByteArray payload = QJsonDocument(body).toJson(QJsonDocument::Compact);
    QNetworkReply *reply = m_nam.post(req, payload);
    tagTrace(reply, QStringLiteral("POST"), path, payload, QStringLiteral("api"));
    finishJson(reply, cb);
}

void Backend::patchJson(const QString &path, const QJsonObject &body, JsonCb cb) {
    startBusy();
    QNetworkRequest req = makeRequest(path);
    req.setHeader(QNetworkRequest::ContentTypeHeader, QStringLiteral("application/json"));
    const QByteArray payload = QJsonDocument(body).toJson(QJsonDocument::Compact);
    QNetworkReply *reply = m_nam.sendCustomRequest(req, "PATCH", payload);
    tagTrace(reply, QStringLiteral("PATCH"), path, payload, QStringLiteral("api"));
    finishJson(reply, cb);
}

void Backend::deleteJson(const QString &path, JsonCb cb) {
    startBusy();
    QNetworkReply *reply = m_nam.deleteResource(makeRequest(path));
    tagTrace(reply, QStringLiteral("DELETE"), path, QByteArray(), QStringLiteral("api"));
    finishJson(reply, cb);
}

void Backend::postMultipart(const QString &path, const QList<QHttpPart> &parts, JsonCb cb) {
    startBusy();
    auto *multi = new QHttpMultiPart(QHttpMultiPart::FormDataType);
    for (const auto &p : parts) multi->append(p);
    QNetworkReply *reply = m_nam.post(makeRequest(path), multi);
    tagTrace(reply, QStringLiteral("POST"), path, QByteArrayLiteral("[multipart/form-data]"),
             QStringLiteral("api"));
    multi->setParent(reply);
    finishJson(reply, cb);
}

void Backend::getBinary(const QString &path, BinCb cb) {
    startBusy();
    QNetworkReply *reply = m_nam.get(makeRequest(path));
    connect(reply, &QNetworkReply::finished, this, [this, reply, cb]() {
        reply->deleteLater();
        endBusy();
        const QByteArray data = reply->readAll();
        const int status =
            reply->attribute(QNetworkRequest::HttpStatusCodeAttribute).toInt();
        const bool ok = reply->error() == QNetworkReply::NoError && (status >= 200 && status < 300);
        if (cb) cb(ok, ok ? data : QByteArray());
    });
}

void Backend::applyAuth(const QJsonObject &obj) {
    m_token = obj.value(QStringLiteral("accessToken")).toString();
    m_user = obj.value(QStringLiteral("user")).toObject().toVariantMap();
    QSettings s(configPath(), QSettings::IniFormat);
    s.setValue(QStringLiteral("auth/token"), m_token);
    s.sync();
    emit authChanged();
}

// ---------------------------------------------------------------- 璁よ瘉

void Backend::login(const QString &username, const QString &password,
                    const QString &captchaId, const QString &captchaCode) {
    clearError();
    QJsonObject body{{QStringLiteral("username"), username},
                     {QStringLiteral("password"), password}};
    if (!captchaId.isEmpty()) {
        body[QStringLiteral("captchaId")] = captchaId;
        body[QStringLiteral("captchaCode")] = captchaCode;
    }
    postJson(QStringLiteral("/auth/login"), body, [this, username, password](bool ok, int, const QString &code,
                                                         const QString &msg, const QJsonValue &body) {
        if (!ok) { setLastError(code, msg); return; }
        applyAuth(body.toObject());
        storeCredentials(username, password);
        emit loginSucceeded();
    });
}

void Backend::registerUser(const QString &username, const QString &email,
                           const QString &emailCode, const QString &password) {
    clearError();
    QJsonObject body{{QStringLiteral("username"), username},
                     {QStringLiteral("email"), email},
                     {QStringLiteral("emailCode"), emailCode},
                     {QStringLiteral("password"), password}};
    postJson(QStringLiteral("/auth/register"), body,
             [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                 if (!ok) { setLastError(code, msg); return; }
                 applyAuth(body.toObject());
                 emit registerSucceeded();
             });
}

void Backend::requestEmailCode(const QString &email, bool isRegister) {
    clearError();
    const QString path = isRegister ? QStringLiteral("/auth/register/email-code")
                                    : QStringLiteral("/auth/login/email-code/request");
    postJson(path, QJsonObject{{QStringLiteral("email"), email}},
             [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                 if (!ok) { setLastError(code, msg); return; }
                 const QJsonObject o = body.toObject();
                 m_emailCodeCooldown = o.value(QStringLiteral("cooldownSeconds")).toInt(0);
                 emit emailCodeCooldownChanged();
             });
}

void Backend::loginWithEmailCode(const QString &email, const QString &code) {
    clearError();
    postJson(QStringLiteral("/auth/login/email-code/verify"),
             QJsonObject{{QStringLiteral("email"), email}, {QStringLiteral("code"), code}},
             [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                 if (!ok) { setLastError(code, msg); return; }
                 applyAuth(body.toObject());
                 emit loginSucceeded();
             });
}

void Backend::getCaptcha() {
    getJson(QStringLiteral("/auth/captcha"), QUrlQuery(),
            [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                const QJsonObject o = body.toObject();
                m_captchaId = o.value(QStringLiteral("captchaId")).toString();
                m_captchaSvg = o.value(QStringLiteral("image")).toString();
                emit captchaChanged();
            });
}

QString Backend::appVersion() const {
    return QCoreApplication::applicationVersion();
}

static bool versionNewer(const QString &a, const QString &b) {
    const QStringList pa = a.split(QLatin1Char('.')), pb = b.split(QLatin1Char('.'));
    const int n = qMax(pa.size(), pb.size());
    for (int i = 0; i < n; ++i) {
        const int va = i < pa.size() ? pa.at(i).toInt() : 0;
        const int vb = i < pb.size() ? pb.at(i).toInt() : 0;
        if (va != vb) return va > vb;
    }
    return false;
}

void Backend::checkUpdate() {
    // 用 releases.atom 而不是 REST API：不存在未认证 60 次/小时的限流
    QNetworkRequest req{QUrl(QStringLiteral("https://github.com/cheng180/fish/releases.atom"))};
    req.setHeader(QNetworkRequest::UserAgentHeader, QStringLiteral("fish-desktop"));
    QNetworkReply *reply = m_nam.get(req);
    connect(reply, &QNetworkReply::finished, this, [this, reply]() {
        reply->deleteLater();
        if (reply->error() != QNetworkReply::NoError) {
            emit updateCheckFailed(reply->errorString());
            return;
        }
        const QString xml = QString::fromUtf8(reply->readAll());
        const QRegularExpression re(QStringLiteral("<id>tag:github.com,2008:Repository/\\d+/([^<]+)</id>"));
        const QRegularExpressionMatch m = re.match(xml);
        if (!m.hasMatch()) {
            emit updateCheckFailed(QStringLiteral("无法解析版本信息"));
            return;
        }
        const QString tag = m.captured(1);
        m_latestVersion = tag.startsWith(QLatin1Char('v')) ? tag.mid(1) : tag;
        m_latestNotes.clear();
        m_updateUrl = QStringLiteral("https://github.com/cheng180/fish/releases/download/%1/fish-desktop-win64-%1.zip").arg(tag);
        m_updateAvailable = versionNewer(m_latestVersion, appVersion());
        emit updateStateChanged();
        emit updateChecked(m_updateAvailable);
    });
}

void Backend::downloadUpdate() {
    if (m_updating || m_updateUrl.isEmpty()) return;
    m_updating = true;
    m_updateProgress = 0;
    emit updateProgressChanged();
    QNetworkRequest req{QUrl(m_updateUrl)};
    req.setHeader(QNetworkRequest::UserAgentHeader, QStringLiteral("fish-desktop"));
    req.setAttribute(QNetworkRequest::RedirectPolicyAttribute, QNetworkRequest::NoLessSafeRedirectPolicy);
    m_updateReply = m_nam.get(req);
    connect(m_updateReply, &QNetworkReply::downloadProgress, this, [this](qint64 r, qint64 t) {
        if (t > 0) { m_updateProgress = double(r) / double(t); emit updateProgressChanged(); }
    });
    connect(m_updateReply, &QNetworkReply::finished, this, [this]() {
        QNetworkReply *reply = m_updateReply;
        m_updateReply = nullptr;
        if (!reply) return;
        reply->deleteLater();
        if (reply->error() != QNetworkReply::NoError) {
            m_updating = false;
            emit updateProgressChanged();
            emit updateCheckFailed(reply->errorString());
            return;
        }
        const QString dir = QStandardPaths::writableLocation(QStandardPaths::AppDataLocation)
            + QStringLiteral("/pending");
        QDir().mkpath(dir);
        QFile f(dir + QStringLiteral("/update.zip"));
        if (!f.open(QIODevice::WriteOnly)) {
            m_updating = false;
            emit updateProgressChanged();
            emit updateCheckFailed(QStringLiteral("无法写入更新文件"));
            return;
        }
        f.write(reply->readAll());
        f.close();
        m_updating = false;
        m_updateProgress = 1.0;
        emit updateProgressChanged();
        emit updateReady();
    });
}

void Backend::restartApp() {
    QProcess::startDetached(QCoreApplication::applicationFilePath(), QStringList());
    QCoreApplication::quit();
}

void Backend::logout() {
    m_token.clear();
    m_user.clear();
    QSettings s(configPath(), QSettings::IniFormat);
    s.remove(QStringLiteral("auth/token"));
    emit authChanged();
}

void Backend::refreshMe() {
    getJson(QStringLiteral("/auth/me"), QUrlQuery(),
            [this](bool ok, int, const QString &, const QString &, const QJsonValue &body) {
                if (!ok) return;  // 401 宸插湪涓婂眰娓?token
                const QJsonObject o = body.toObject();
                if (o.contains(QStringLiteral("user")))
                    m_user = o.value(QStringLiteral("user")).toObject().toVariantMap();
                emit authChanged();
                emit sessionRestored();
            });
}

// ---------------------------------------------------------------- 涓汉璧勬枡

void Backend::loadProfile() {
    getJson(QStringLiteral("/users/me"), QUrlQuery(),
            [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                m_profile = body.toObject().toVariantMap();
                emit profileChanged();
            });
}

void Backend::updateProfile(const QString &displayName, const QString &phone) {
    QJsonObject body;
    if (!displayName.isEmpty()) body[QStringLiteral("displayName")] = displayName;
    if (!phone.isEmpty()) body[QStringLiteral("phone")] = phone;
    patchJson(QStringLiteral("/users/me"), body,
              [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                  if (!ok) { setLastError(code, msg); return; }
                  m_profile = body.toObject().toVariantMap();
                  emit profileChanged();
                  emit updatedProfile(m_profile);
              });
}

// ---------------------------------------------------------------- 鍏绘畺鍦?
static QUrlQuery query(const QList<QPair<QString, QString>> &pairs) {
    QUrlQuery q;
    for (const auto &p : pairs)
        if (!p.second.isEmpty()) q.addQueryItem(p.first, p.second);
    return q;
}

void Backend::listFarms(int page, int pageSize, const QString &q) {
    getJson(QStringLiteral("/farms"),
            query({{QStringLiteral("page"), QString::number(page)},
                   {QStringLiteral("pageSize"), QString::number(pageSize)},
                   {QStringLiteral("q"), q}}),
            [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                const QJsonObject o = body.toObject();
                m_farms = o.value(QStringLiteral("items")).toArray().toVariantList();
                emit farmsChanged();
            });
}

void Backend::createFarm(const QVariantMap &input) {
    QJsonObject body = QJsonObject::fromVariantMap(input);
    postJson(QStringLiteral("/farms"), body,
             [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                 if (!ok) { setLastError(code, msg); return; }
                 emit createdFarm(body.toObject().toVariantMap());
             });
}

void Backend::loadFarm(const QString &id) {
    getJson(QStringLiteral("/farms/") + id, QUrlQuery(),
            [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                m_currentFarm = body.toObject().toVariantMap();
                emit currentFarmChanged();
            });
}

void Backend::updateFarm(const QString &id, const QVariantMap &input) {
    patchJson(QStringLiteral("/farms/") + id, QJsonObject::fromVariantMap(input),
              [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                  if (!ok) { setLastError(code, msg); return; }
                  m_currentFarm = body.toObject().toVariantMap();
                  emit currentFarmChanged();
                  emit updatedFarm(m_currentFarm);
              });
}

void Backend::loadFarmSummary(const QString &id) {
    getJson(QStringLiteral("/farms/") + id + QStringLiteral("/summary"), QUrlQuery(),
            [this](bool ok, int, const QString &, const QString &, const QJsonValue &body) {
                if (!ok) return;
                m_farmSummary = body.toObject().toVariantMap();
                emit farmSummaryChanged();
            });
}

void Backend::loadFarmAdvice(const QString &id) {
    getJson(QStringLiteral("/farms/") + id + QStringLiteral("/advice"), QUrlQuery(),
            [this](bool ok, int, const QString &, const QString &, const QJsonValue &body) {
                if (!ok) return;
                m_farmAdvice = body.toObject().toVariantMap();
                emit farmAdviceChanged();
            });
}

void Backend::listFarmReports(const QString &id, int page, int pageSize,
                              const QString &status, const QString &q) {
    getJson(QStringLiteral("/farms/") + id + QStringLiteral("/reports"),
            query({{QStringLiteral("page"), QString::number(page)},
                   {QStringLiteral("pageSize"), QString::number(pageSize)},
                   {QStringLiteral("status"), status},
                   {QStringLiteral("q"), q}}),
            [this](bool ok, int, const QString &, const QString &, const QJsonValue &body) {
                if (!ok) return;
                m_farmReports = body.toObject().value(QStringLiteral("items")).toArray().toVariantList();
                emit farmReportsChanged();
            });
}

void Backend::listFarmPhotos(const QString &id, int page, int pageSize) {
    getJson(QStringLiteral("/farms/") + id + QStringLiteral("/photos"),
            query({{QStringLiteral("page"), QString::number(page)},
                   {QStringLiteral("pageSize"), QString::number(pageSize)}}),
            [this](bool ok, int, const QString &, const QString &, const QJsonValue &body) {
                if (!ok) return;
                m_farmPhotos = body.toObject().value(QStringLiteral("items")).toArray().toVariantList();
                emit farmPhotosChanged();
            });
}

void Backend::uploadFarmPhoto(const QString &id, const QString &fileUrl, const QString &caption) {
    const QString local = QUrl(fileUrl).toLocalFile();
    QFile f(local);
    if (!f.open(QIODevice::ReadOnly)) {
        setLastError(QStringLiteral("IO_ERROR"), QStringLiteral("鏃犳硶璇诲彇鏂囦欢"));
        return;
    }
    const QByteArray bytes = f.readAll();
    QMimeDatabase db;
    const QString mime = db.mimeTypeForFile(local, QMimeDatabase::MatchExtension).name();

    QHttpPart filePart;
    filePart.setHeader(QNetworkRequest::ContentDispositionHeader,
                       QVariant(QStringLiteral("form-data; name=\"file\"; filename=\"%1\"")
                                    .arg(QFileInfo(local).fileName())));
    filePart.setHeader(QNetworkRequest::ContentTypeHeader, QVariant(mime));
    filePart.setBody(bytes);

    QList<QHttpPart> parts{filePart};
    if (!caption.isEmpty()) {
        QHttpPart cap;
        cap.setHeader(QNetworkRequest::ContentDispositionHeader,
                      QVariant(QStringLiteral("form-data; name=\"caption\"")));
        cap.setBody(caption.toUtf8());
        parts << cap;
    }
    postMultipart(QStringLiteral("/farms/") + id + QStringLiteral("/photos"), parts,
                  [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &) {
                      if (!ok) { setLastError(code, msg); return; }
                      // 鍒锋柊鐓х墖鍒楄〃鐢辫皟鐢ㄦ柟鍐冲畾锛涜繖閲屽彧鍥炴墽鎴愬姛
                      emit farmPhotosChanged();
                  });
}

void Backend::deleteFarmPhoto(const QString &farmId, const QString &photoId) {
    deleteJson(QStringLiteral("/farms/") + farmId + QStringLiteral("/photos/") + photoId,
               [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &) {
                   if (!ok) { setLastError(code, msg); return; }
                   emit farmPhotosChanged();
               });
}

// ---------------------------------------------------------------- 瑙嗛 / 鐓х墖鍒嗘瀽

static QHttpPart makeFilePart(const QString &local, const QString &name) {
    QFile f(local);
    f.open(QIODevice::ReadOnly);
    const QByteArray bytes = f.readAll();
    QMimeDatabase db;
    const QString mime = db.mimeTypeForFile(local, QMimeDatabase::MatchExtension).name();
    QHttpPart part;
    part.setHeader(QNetworkRequest::ContentDispositionHeader,
                   QVariant(QStringLiteral("form-data; name=\"%1\"; filename=\"%2\"")
                                .arg(name, QFileInfo(local).fileName())));
    part.setHeader(QNetworkRequest::ContentTypeHeader, QVariant(mime));
    part.setBody(bytes);
    return part;
}

void Backend::uploadVideo(const QString &fileUrl, const QString &farmId) {
    const QString local = QUrl(fileUrl).toLocalFile();
    if (local.isEmpty() || !QFile::exists(local)) {
        setLastError(QStringLiteral("IO_ERROR"), QStringLiteral("文件不存在"));
        return;
    }
    QList<QHttpPart> parts{makeFilePart(local, QStringLiteral("file"))};
    if (!farmId.isEmpty()) {
        QHttpPart p;
        p.setHeader(QNetworkRequest::ContentDispositionHeader,
                    QVariant(QStringLiteral("form-data; name=\"farmId\"")));
        p.setBody(farmId.toUtf8());
        parts << p;
    }
    postMultipart(QStringLiteral("/videos"), parts,
                  [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                      if (!ok) { setLastError(code, msg); return; }
                      emit uploadedVideo(body.toObject().toVariantMap());
                  });
}

void Backend::uploadPhotoAnalysis(const QVariantList &fileUrls, const QString &farmId,
                                  const QString &modelVersion) {
    QList<QHttpPart> parts;
    for (const auto &fu : fileUrls) {
        const QString raw = fu.toString();
        QString local = raw;
        if (raw.startsWith(QStringLiteral("file:"), Qt::CaseInsensitive))
            local = QUrl(raw).toLocalFile();
        if (local.isEmpty() || !QFile::exists(local)) continue;
        parts << makeFilePart(local, QStringLiteral("files"));
    }
    if (parts.isEmpty()) {
        setLastError(QStringLiteral("IO_ERROR"), QStringLiteral("娌℃湁鍙笂浼犵殑鏂囦欢"));
        return;
    }
    if (!farmId.isEmpty()) {
        QHttpPart p;
        p.setHeader(QNetworkRequest::ContentDispositionHeader,
                    QVariant(QStringLiteral("form-data; name=\"farmId\"")));
        p.setBody(farmId.toUtf8());
        parts << p;
    }
    if (!modelVersion.isEmpty()) {
        QHttpPart p;
        p.setHeader(QNetworkRequest::ContentDispositionHeader,
                    QVariant(QStringLiteral("form-data; name=\"modelVersion\"")));
        p.setBody(modelVersion.toUtf8());
        parts << p;
    }
    postMultipart(QStringLiteral("/photo-analysis"), parts,
                  [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                      if (!ok) { setLastError(code, msg); return; }
                      emit uploadedPhotos(body.toObject().toVariantMap());
                  });
}

// ---------------------------------------------------------------- 浠诲姟

void Backend::listJobs(int page, int pageSize, const QString &status, const QString &videoId) {
    getJson(QStringLiteral("/analysis-jobs"),
            query({{QStringLiteral("page"), QString::number(page)},
                   {QStringLiteral("pageSize"), QString::number(pageSize)},
                   {QStringLiteral("status"), status},
                   {QStringLiteral("videoId"), videoId}}),
            [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                m_jobs = body.toObject().value(QStringLiteral("items")).toArray().toVariantList();
                emit jobsChanged();
            });
}

void Backend::createAnalysisJob(const QString &videoId, const QString &modelVersion) {
    QJsonObject body{{QStringLiteral("videoId"), videoId}};
    if (!modelVersion.isEmpty())
        body[QStringLiteral("modelVersion")] = modelVersion;
    postJson(QStringLiteral("/analysis-jobs"), body,
             [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                 if (!ok) { setLastError(code, msg); return; }
                 emit jobCreated(body.toObject().toVariantMap());
             });
}

void Backend::loadJob(const QString &id) {
    // 轮询可能并发，给请求编号：晚到的旧响应不许把已显示的新状态写回去
    const int seq = ++m_jobSeq;
    getJson(QStringLiteral("/analysis-jobs/") + id, QUrlQuery(),
            [this, seq](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                if (seq < m_jobAppliedSeq)
                    return;
                m_jobAppliedSeq = seq;
                m_currentJob = body.toObject().toVariantMap();
                emit currentJobChanged();
            });
}

void Backend::listAttempts(const QString &id) {
    getJson(QStringLiteral("/analysis-jobs/") + id + QStringLiteral("/attempts"), QUrlQuery(),
            [this](bool ok, int, const QString &, const QString &, const QJsonValue &body) {
                if (!ok) return;
                m_attempts = body.toObject().value(QStringLiteral("items")).toArray().toVariantList();
                emit attemptsChanged();
            });
}

void Backend::cancelJob(const QString &id) {
    postJson(QStringLiteral("/analysis-jobs/") + id + QStringLiteral("/cancel"), QJsonObject(),
             [this, id](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                 if (!ok) { setLastError(code, msg); return; }
                 m_jobAppliedSeq = ++m_jobSeq;
                 m_currentJob = body.toObject().toVariantMap();
                 emit currentJobChanged();
             });
}

void Backend::loadReport(const QString &id) {
    getJson(QStringLiteral("/analysis-jobs/") + id + QStringLiteral("/report"), QUrlQuery(),
            [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                m_report = body.toObject().toVariantMap();
                emit reportChanged();
            });
}

// 结果视频缓存：<CacheLocation>/result-<jobId>.mp4 + .json 元数据（记录任务 updatedAt 判断新鲜度）
static QString resultVideoDir()
{
    return QStandardPaths::writableLocation(QStandardPaths::CacheLocation);
}

static QString resultVideoFilePath(const QString &id)
{
    return resultVideoDir() + QStringLiteral("/result-") + id + QStringLiteral(".mp4");
}

static QString resultVideoMetaPath(const QString &id)
{
    return resultVideoDir() + QStringLiteral("/result-") + id + QStringLiteral(".json");
}

void Backend::fetchResultVideo(const QString &id, const QString &updatedAt) {
    if (id.isEmpty())
        return;

    // 同一任务已在下载：不重复发起
    if (m_resultVideoDownloading && m_resultVideoJobId == id)
        return;

    QDir().mkpath(resultVideoDir());
    const QString path = resultVideoFilePath(id);
    const QString metaPath = resultVideoMetaPath(id);
    const QFileInfo fi(path);

    // 缓存命中判定：文件非空，且元数据里的 updatedAt 与当前任务一致
    bool fresh = fi.exists() && fi.size() > 0;
    if (fresh && !updatedAt.isEmpty()) {
        QFile mf(metaPath);
        QJsonObject meta;
        if (mf.open(QIODevice::ReadOnly))
            meta = QJsonDocument::fromJson(mf.readAll()).object();
        fresh = meta.value(QStringLiteral("updatedAt")).toString() == updatedAt;
    }

    if (fresh) {
        m_resultVideoPath = path;
        m_resultVideoDownloading = false;
        m_resultVideoError.clear();
        m_resultVideoProgress = 1.0;
        m_resultVideoReceived = fi.size();
        m_resultVideoTotal = fi.size();
        emit resultVideoPathChanged();
        emit resultVideoProgressChanged();
        emit resultVideoStateChanged();
        emit resultVideoReady(path);
        return;
    }

    // 旧缓存失效：删掉再下
    if (fi.exists())
        QFile::remove(path);
    QFile::remove(metaPath);
    if (m_resultVideoFile) {
        m_resultVideoFile->cancelWriting();
        delete m_resultVideoFile;
        m_resultVideoFile = nullptr;
    }
    if (m_resultVideoReply) {
        QNetworkReply *old = m_resultVideoReply;
        m_resultVideoReply = nullptr;
        old->disconnect(this);
        old->abort();
        old->deleteLater();
    }

    m_resultVideoJobId = id;
    m_resultVideoPath.clear();
    m_resultVideoDownloading = true;
    m_resultVideoProgress = 0;
    m_resultVideoReceived = 0;
    m_resultVideoTotal = 0;
    m_resultVideoError.clear();
    emit resultVideoPathChanged();
    emit resultVideoProgressChanged();
    emit resultVideoStateChanged();

    m_resultVideoFile = new QSaveFile(path);
    if (!m_resultVideoFile->open(QIODevice::WriteOnly)) {
        delete m_resultVideoFile;
        m_resultVideoFile = nullptr;
        m_resultVideoDownloading = false;
        m_resultVideoError = QStringLiteral("无法写入缓存文件");
        emit resultVideoStateChanged();
        return;
    }

    QNetworkReply *reply = m_nam.get(makeRequest(QStringLiteral("/analysis-jobs/") + id + QStringLiteral("/result-video")));
    m_resultVideoReply = reply;
    tagTrace(reply, QStringLiteral("GET"),
             QStringLiteral("/analysis-jobs/") + id + QStringLiteral("/result-video"),
             QByteArray(), QStringLiteral("blob"));

    connect(reply, &QNetworkReply::readyRead, this, [this, reply]() {
        if (reply != m_resultVideoReply || !m_resultVideoFile)
            return;
        const QByteArray chunk = reply->readAll();
        if (!chunk.isEmpty())
            m_resultVideoFile->write(chunk);
    });

    connect(reply, &QNetworkReply::downloadProgress, this, [this, reply](qint64 received, qint64 total) {
        if (reply != m_resultVideoReply)
            return;
        m_resultVideoReceived = received;
        m_resultVideoTotal = total > 0 ? total : 0;
        m_resultVideoProgress = m_resultVideoTotal > 0
                ? qBound(0.0, double(received) / double(m_resultVideoTotal), 1.0) : 0.0;
        emit resultVideoProgressChanged();
    });

    connect(reply, &QNetworkReply::finished, this, [this, reply, path, metaPath, updatedAt]() {
        reply->deleteLater();
        if (reply != m_resultVideoReply)
            return;
        m_resultVideoReply = nullptr;

        const int status = reply->attribute(QNetworkRequest::HttpStatusCodeAttribute).toInt();
        const bool ok = reply->error() == QNetworkReply::NoError && status >= 200 && status < 300;
        recordTrace(reply, QByteArray(),
                    reply->header(QNetworkRequest::ContentLengthHeader).toLongLong());
        QSaveFile *file = m_resultVideoFile;
        m_resultVideoFile = nullptr;

        if (!ok || !file) {
            if (file) {
                file->cancelWriting();
                delete file;
            }
            m_resultVideoDownloading = false;
            m_resultVideoProgress = 0;
            m_resultVideoReceived = 0;
            m_resultVideoTotal = 0;
            m_resultVideoError = status == 404
                    ? QStringLiteral("结果视频不可用")
                    : QStringLiteral("结果视频加载失败")
                      + (reply->errorString().isEmpty() ? QString()
                                                        : QStringLiteral("：") + reply->errorString());
            emit resultVideoProgressChanged();
            emit resultVideoStateChanged();
            return;
        }

        const QByteArray rest = reply->readAll();
        if (!rest.isEmpty())
            file->write(rest);
        if (!file->commit()) {
            delete file;
            m_resultVideoDownloading = false;
            m_resultVideoProgress = 0;
            m_resultVideoReceived = 0;
            m_resultVideoTotal = 0;
            m_resultVideoError = QStringLiteral("保存结果视频失败");
            emit resultVideoProgressChanged();
            emit resultVideoStateChanged();
            return;
        }
        delete file;

        // 写元数据，下次据此判断缓存新鲜度
        QJsonObject metaObj;
        metaObj.insert(QStringLiteral("jobId"), m_resultVideoJobId);
        metaObj.insert(QStringLiteral("updatedAt"), updatedAt);
        QSaveFile meta(metaPath);
        if (meta.open(QIODevice::WriteOnly)) {
            meta.write(QJsonDocument(metaObj).toJson(QJsonDocument::Compact));
            meta.commit();
        }

        const qint64 size = QFileInfo(path).size();
        m_resultVideoDownloading = false;
        m_resultVideoProgress = 1.0;
        m_resultVideoReceived = size;
        m_resultVideoTotal = size;
        m_resultVideoError.clear();
        m_resultVideoPath = path;
        emit resultVideoPathChanged();
        emit resultVideoProgressChanged();
        emit resultVideoStateChanged();
        emit resultVideoReady(path);
    });
}

void Backend::cancelResultVideo() {
    if (!m_resultVideoDownloading && !m_resultVideoReply)
        return;
    if (m_resultVideoReply) {
        QNetworkReply *r = m_resultVideoReply;
        m_resultVideoReply = nullptr;
        r->disconnect(this);
        r->abort();
        r->deleteLater();
    }
    if (m_resultVideoFile) {
        m_resultVideoFile->cancelWriting();
        delete m_resultVideoFile;
        m_resultVideoFile = nullptr;
    }
    m_resultVideoDownloading = false;
    m_resultVideoProgress = 0;
    m_resultVideoReceived = 0;
    m_resultVideoTotal = 0;
    m_resultVideoError = QStringLiteral("下载已取消");
    emit resultVideoProgressChanged();
    emit resultVideoStateChanged();
}

// ---------------------------------------------------------------- 鎶ュ憡涓績

void Backend::listReports(int page, int pageSize, const QString &q,
                          const QString &farmId, const QString &status) {
    getJson(QStringLiteral("/reports"),
            query({{QStringLiteral("page"), QString::number(page)},
                   {QStringLiteral("pageSize"), QString::number(pageSize)},
                   {QStringLiteral("q"), q},
                   {QStringLiteral("farmId"), farmId},
                   {QStringLiteral("status"), status}}),
            [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                m_reports = body.toObject().value(QStringLiteral("items")).toArray().toVariantList();
                emit reportsChanged();
            });
}

// ---------------------------------------------------------------- 绠＄悊鍚庡彴

void Backend::loadAdminSummary() {
    getJson(QStringLiteral("/admin/system/summary"), QUrlQuery(),
            [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                m_adminSummary = body.toObject().toVariantMap();
                emit adminSummaryChanged();
            });
}

void Backend::listAdminUsers(int page, int pageSize, const QString &status, const QString &q) {
    getJson(QStringLiteral("/admin/users"),
            query({{QStringLiteral("page"), QString::number(page)},
                   {QStringLiteral("pageSize"), QString::number(pageSize)},
                   {QStringLiteral("status"), status},
                   {QStringLiteral("q"), q}}),
            [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                m_adminUsers = body.toObject().value(QStringLiteral("items")).toArray().toVariantList();
                emit adminUsersChanged();
            });
}

void Backend::setUserStatus(const QString &id, const QString &status) {
    patchJson(QStringLiteral("/admin/users/") + id + QStringLiteral("/status"),
              QJsonObject{{QStringLiteral("status"), status}},
              [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &) {
                  if (!ok) { setLastError(code, msg); return; }
                  emit adminUsersChanged();
              });
}

void Backend::listAdminJobs(int page, int pageSize, const QString &status) {
    getJson(QStringLiteral("/admin/jobs"),
            query({{QStringLiteral("page"), QString::number(page)},
                   {QStringLiteral("pageSize"), QString::number(pageSize)},
                   {QStringLiteral("status"), status}}),
            [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                m_adminJobs = body.toObject().value(QStringLiteral("items")).toArray().toVariantList();
                emit adminJobsChanged();
            });
}

void Backend::retryAdminJob(const QString &id) {
    postJson(QStringLiteral("/admin/jobs/") + id + QStringLiteral("/retry"), QJsonObject(),
             [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &) {
                 if (!ok) { setLastError(code, msg); return; }
                 emit adminJobsChanged();
             });
}

void Backend::cancelAdminJob(const QString &id) {
    postJson(QStringLiteral("/admin/jobs/") + id + QStringLiteral("/cancel"), QJsonObject(),
             [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &) {
                 if (!ok) { setLastError(code, msg); return; }
                 emit adminJobsChanged();
             });
}

// ---------------------------------------------------------------- 模型目录

void Backend::listModelVersions(const QString &task) {
    getJson(QStringLiteral("/model-versions"),
            query({{QStringLiteral("task"), task}}),
            [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                m_modelVersions = body.toArray().toVariantList();
                emit modelVersionsChanged();
            });
}

// ---------------------------------------------------------------- 性能测试

void Backend::listPerformanceRuns() {
    getJson(QStringLiteral("/performance-tests"), QUrlQuery(),
            [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                if (!ok) { setLastError(code, msg); return; }
                m_performanceRuns = body.toObject().value(QStringLiteral("items")).toArray().toVariantList();
                emit performanceRunsChanged();
            });
}

void Backend::startPerformanceRun(int concurrency, int durationSeconds) {
    if (m_performanceStarting)
        return;
    m_performanceStarting = true;
    emit performanceStateChanged();
    QJsonObject body;
    body.insert(QStringLiteral("concurrency"), concurrency);
    body.insert(QStringLiteral("durationSeconds"), durationSeconds);
    postJson(QStringLiteral("/performance-tests"), body,
             [this](bool ok, int, const QString &code, const QString &msg, const QJsonValue &body) {
                 m_performanceStarting = false;
                 emit performanceStateChanged();
                 if (!ok) { setLastError(code, msg); return; }
                 const QVariantMap run = body.toObject().toVariantMap();
                 m_performanceRuns.prepend(run);
                 emit performanceRunsChanged();
                 emit performanceRunStarted(run);
             });
}

// ---------------------------------------------------------------- 调用轨迹

void Backend::clearHttpTraces() {
    if (m_httpTraces.isEmpty())
        return;
    m_httpTraces.clear();
    emit httpTracesChanged();
}

bool Backend::exportHttpTraces(const QString &path) {
    QString local = path;
    const QUrl u(path);
    if (u.isLocalFile())
        local = u.toLocalFile();
    QFile f(local);
    if (!f.open(QIODevice::WriteOnly | QIODevice::Truncate))
        return false;
    f.write(QJsonDocument::fromVariant(m_httpTraces).toJson(QJsonDocument::Indented));
    f.close();
    return true;
}


