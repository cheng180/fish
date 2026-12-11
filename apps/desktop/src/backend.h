#pragma once

#include <QObject>
#include <QNetworkAccessManager>
#include <QVariant>
#include <QJsonObject>
#include <QHttpPart>
#include <functional>

class FishImageProvider;

/**
 * Backend：桌面客户端的 QML 门面。
 *
 * 所有后端交互（REST /api/v1，JWT Bearer）都封装在这里；返回数据一律用
 * QVariantList / QVariantMap 直通 JSON 契约（字段名与 packages/contracts 一一对应），
 * QML 用 modelData.field 访问。
 *
 * 异步结果通过属性变更（NOTIFY）+ 少量信号回传；错误统一进 lastError。
 */
class QTcpServer;

class Backend : public QObject {
    Q_OBJECT

    // ---- 配置 ----
    Q_PROPERTY(QString baseUrl READ baseUrl WRITE setBaseUrl NOTIFY baseUrlChanged)
    Q_PROPERTY(bool busy READ busy NOTIFY busyChanged)
    Q_PROPERTY(bool hasWebEngine READ hasWebEngine CONSTANT)

    // ---- 认证 ----
    Q_PROPERTY(bool loggedIn READ loggedIn NOTIFY authChanged)
    Q_PROPERTY(QVariantMap user READ user NOTIFY authChanged)
    Q_PROPERTY(QString captchaSvg READ captchaSvg NOTIFY captchaChanged)
    Q_PROPERTY(QString captchaId READ captchaId NOTIFY captchaChanged)
    Q_PROPERTY(int emailCodeCooldown READ emailCodeCooldown NOTIFY emailCodeCooldownChanged)

    // ---- 数据 ----
    Q_PROPERTY(QVariantList farms READ farms NOTIFY farmsChanged)
    Q_PROPERTY(QVariantMap currentFarm READ currentFarm NOTIFY currentFarmChanged)
    Q_PROPERTY(QVariantMap farmSummary READ farmSummary NOTIFY farmSummaryChanged)
    Q_PROPERTY(QVariantMap farmAdvice READ farmAdvice NOTIFY farmAdviceChanged)
    Q_PROPERTY(QVariantList farmReports READ farmReports NOTIFY farmReportsChanged)
    Q_PROPERTY(QVariantList farmPhotos READ farmPhotos NOTIFY farmPhotosChanged)
    Q_PROPERTY(QVariantList jobs READ jobs NOTIFY jobsChanged)
    Q_PROPERTY(QVariantMap currentJob READ currentJob NOTIFY currentJobChanged)
    Q_PROPERTY(QVariantList attempts READ attempts NOTIFY attemptsChanged)
    Q_PROPERTY(QVariantMap report READ report NOTIFY reportChanged)
    Q_PROPERTY(QVariantList reports READ reports NOTIFY reportsChanged)
    Q_PROPERTY(QVariantMap profile READ profile NOTIFY profileChanged)
    Q_PROPERTY(QVariantMap adminSummary READ adminSummary NOTIFY adminSummaryChanged)
    Q_PROPERTY(QVariantList adminUsers READ adminUsers NOTIFY adminUsersChanged)
    Q_PROPERTY(QVariantList adminJobs READ adminJobs NOTIFY adminJobsChanged)

    // ---- 二进制结果 ----
    Q_PROPERTY(QString resultVideoPath READ resultVideoPath NOTIFY resultVideoPathChanged)

    // ---- 错误 ----
    Q_PROPERTY(QVariantMap lastError READ lastError NOTIFY lastErrorChanged)

public:
    explicit Backend(QObject *parent = nullptr);
    static Backend *instance();

    QString baseUrl() const { return m_baseUrl; }
    void setBaseUrl(const QString &u);
    bool busy() const { return m_busy; }
    bool hasWebEngine() const;
    // 3D 网页背景页：exe 旁 webui/the-sea-we-breathe/journeys/<scene>/index.html?section=1
    Q_INVOKABLE QString webSceneUrl(const QString &scene);
    bool loggedIn() const { return !m_token.isEmpty(); }
    QVariantMap user() const { return m_user; }
    QString captchaSvg() const { return m_captchaSvg; }
    QString captchaId() const { return m_captchaId; }
    int emailCodeCooldown() const { return m_emailCodeCooldown; }
    QVariantList farms() const { return m_farms; }
    QVariantMap currentFarm() const { return m_currentFarm; }
    QVariantMap farmSummary() const { return m_farmSummary; }
    QVariantMap farmAdvice() const { return m_farmAdvice; }
    QVariantList farmReports() const { return m_farmReports; }
    QVariantList farmPhotos() const { return m_farmPhotos; }
    QVariantList jobs() const { return m_jobs; }
    QVariantMap currentJob() const { return m_currentJob; }
    QVariantList attempts() const { return m_attempts; }
    QVariantMap report() const { return m_report; }
    QVariantList reports() const { return m_reports; }
    QVariantMap profile() const { return m_profile; }
    QVariantMap adminSummary() const { return m_adminSummary; }
    QVariantList adminUsers() const { return m_adminUsers; }
    QVariantList adminJobs() const { return m_adminJobs; }
    QString resultVideoPath() const { return m_resultVideoPath; }
    QVariantMap lastError() const { return m_lastError; }

    QString token() const { return m_token; }

    // ---- 配置 ----
    Q_INVOKABLE void loadSettings();
    Q_INVOKABLE void saveServerUrl(const QString &url);
    Q_INVOKABLE void clearError();
    // 构造鉴权图片源：传入 /api/v1 之后的路径（可带 /api/v1 前缀），返回 image://fish/... 编码串
    Q_INVOKABLE QString imageSource(const QString &apiPath) const;

    // ---- 认证 ----
    Q_INVOKABLE void login(const QString &username, const QString &password,
                           const QString &captchaId, const QString &captchaCode);
    Q_INVOKABLE void registerUser(const QString &username, const QString &email,
                                  const QString &emailCode, const QString &password);
    Q_INVOKABLE void requestEmailCode(const QString &email, bool isRegister);
    Q_INVOKABLE void loginWithEmailCode(const QString &email, const QString &code);
    Q_INVOKABLE void getCaptcha();
    Q_INVOKABLE void logout();
    Q_INVOKABLE void refreshMe();

    // ---- 个人资料 ----
    Q_INVOKABLE void loadProfile();
    Q_INVOKABLE void updateProfile(const QString &displayName, const QString &phone);

    // ---- 养殖场 ----
    Q_INVOKABLE void listFarms(int page, int pageSize, const QString &q);
    Q_INVOKABLE void createFarm(const QVariantMap &input);
    Q_INVOKABLE void loadFarm(const QString &id);
    Q_INVOKABLE void updateFarm(const QString &id, const QVariantMap &input);
    Q_INVOKABLE void loadFarmSummary(const QString &id);
    Q_INVOKABLE void loadFarmAdvice(const QString &id);
    Q_INVOKABLE void listFarmReports(const QString &id, int page, int pageSize,
                                     const QString &status, const QString &q);
    Q_INVOKABLE void listFarmPhotos(const QString &id, int page, int pageSize);
    Q_INVOKABLE void uploadFarmPhoto(const QString &id, const QString &fileUrl, const QString &caption);
    Q_INVOKABLE void deleteFarmPhoto(const QString &farmId, const QString &photoId);

    // ---- 视频 / 照片分析 ----
    Q_INVOKABLE void uploadVideo(const QString &fileUrl, const QString &farmId);
    Q_INVOKABLE void uploadPhotoAnalysis(const QVariantList &fileUrls, const QString &farmId);

    // ---- 任务 ----
    Q_INVOKABLE void listJobs(int page, int pageSize, const QString &status, const QString &videoId);
    Q_INVOKABLE void createAnalysisJob(const QString &videoId, const QString &modelVersion);
    Q_INVOKABLE void loadJob(const QString &id);
    Q_INVOKABLE void listAttempts(const QString &id);
    Q_INVOKABLE void cancelJob(const QString &id);
    Q_INVOKABLE void loadReport(const QString &id);
    Q_INVOKABLE void fetchResultVideo(const QString &id);

    // ---- 报告中心 ----
    Q_INVOKABLE void listReports(int page, int pageSize, const QString &q,
                                 const QString &farmId, const QString &status);

    // ---- 管理后台 ----
    Q_INVOKABLE void loadAdminSummary();
    Q_INVOKABLE void listAdminUsers(int page, int pageSize, const QString &status, const QString &q);
    Q_INVOKABLE void setUserStatus(const QString &id, const QString &status);
    Q_INVOKABLE void listAdminJobs(int page, int pageSize, const QString &status);
    Q_INVOKABLE void retryAdminJob(const QString &id);
    Q_INVOKABLE void cancelAdminJob(const QString &id);

signals:
    void baseUrlChanged();
    void busyChanged();
    void authChanged();
    void captchaChanged();
    void emailCodeCooldownChanged();
    void farmsChanged();
    void currentFarmChanged();
    void farmSummaryChanged();
    void farmAdviceChanged();
    void farmReportsChanged();
    void farmPhotosChanged();
    void jobsChanged();
    void currentJobChanged();
    void attemptsChanged();
    void reportChanged();
    void reportsChanged();
    void profileChanged();
    void adminSummaryChanged();
    void adminUsersChanged();
    void adminJobsChanged();
    void resultVideoPathChanged();
    void lastErrorChanged();

    // 关键动作成功通知（供 QML 跳转/刷新）
    void loginSucceeded();
    void registerSucceeded();
    void sessionRestored();
    void uploadedVideo(const QVariantMap &asset);
    void uploadedPhotos(const QVariantMap &resp);
    void jobCreated(const QVariantMap &job);
    void resultVideoReady(const QString &localPath);
    void createdFarm(const QVariantMap &farm);
    void updatedFarm(const QVariantMap &farm);
    void updatedProfile(const QVariantMap &profile);

private:
    using JsonCb = std::function<void(bool ok, int http, const QString &code,
                                      const QString &msg, const QJsonValue &body)>;
    using BinCb = std::function<void(bool ok, const QByteArray &data)>;

    void getJson(const QString &path, const QUrlQuery &query, JsonCb cb);
    void postJson(const QString &path, const QJsonObject &body, JsonCb cb);
    void patchJson(const QString &path, const QJsonObject &body, JsonCb cb);
    void deleteJson(const QString &path, JsonCb cb);
    void postMultipart(const QString &path, const QList<QHttpPart> &parts, JsonCb cb);
    void getBinary(const QString &path, BinCb cb);

    QNetworkRequest makeRequest(const QString &pathWithQuery) const;
    void finishJson(QNetworkReply *reply, JsonCb cb);
    void setLastError(const QString &code, const QString &message);
    void applyAuth(const QJsonObject &obj);
    void setBusy(bool b);
    void startBusy();
    void endBusy();
    int m_pending = 0;

    QString configPath() const;

    // 状态
    QString m_baseUrl = QStringLiteral("http://127.0.0.1:3001");
    QString m_token;
    QVariantMap m_user;
    QString m_captchaSvg;
    QString m_captchaId;
    int m_emailCodeCooldown = 0;
    bool m_busy = false;
    QTcpServer *m_webServer = nullptr;
    int m_webPort = 0;
    void startWebServer();

    QVariantList m_farms;
    QVariantMap m_currentFarm;
    QVariantMap m_farmSummary;
    QVariantMap m_farmAdvice;
    QVariantList m_farmReports;
    QVariantList m_farmPhotos;
    QVariantList m_jobs;
    QVariantMap m_currentJob;
    QVariantList m_attempts;
    QVariantMap m_report;
    QVariantList m_reports;
    QVariantMap m_profile;
    QVariantMap m_adminSummary;
    QVariantList m_adminUsers;
    QVariantList m_adminJobs;
    QString m_resultVideoPath;
    QVariantMap m_lastError;

    QNetworkAccessManager m_nam;
    friend class FishImageProvider;
};
