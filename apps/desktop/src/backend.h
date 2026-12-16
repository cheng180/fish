#pragma once

#include <QObject>
#include <QNetworkAccessManager>
#include <QVariant>
#include <QJsonObject>
#include <QHttpPart>
#include <functional>

class FishImageProvider;

/**
 * Backend锛氭闈㈠鎴风鐨?QML 闂ㄩ潰銆? *
 * 鎵€鏈夊悗绔氦浜掞紙REST /api/v1锛孞WT Bearer锛夐兘灏佽鍦ㄨ繖閲岋紱杩斿洖鏁版嵁涓€寰嬬敤
 * QVariantList / QVariantMap 鐩撮€?JSON 濂戠害锛堝瓧娈靛悕涓?packages/contracts 涓€涓€瀵瑰簲锛夛紝
 * QML 鐢?modelData.field 璁块棶銆? *
 * 寮傛缁撴灉閫氳繃灞炴€у彉鏇达紙NOTIFY锛? 灏戦噺淇″彿鍥炰紶锛涢敊璇粺涓€杩?lastError銆? */
class QTcpServer;
class QSaveFile;

class Backend : public QObject {
    Q_OBJECT

    // ---- 閰嶇疆 ----
    Q_PROPERTY(QString baseUrl READ baseUrl WRITE setBaseUrl NOTIFY baseUrlChanged)
    Q_PROPERTY(bool busy READ busy NOTIFY busyChanged)
    Q_PROPERTY(bool hasWebEngine READ hasWebEngine CONSTANT)

    // ---- 璁よ瘉 ----
    Q_PROPERTY(bool loggedIn READ loggedIn NOTIFY authChanged)
    Q_PROPERTY(QVariantMap user READ user NOTIFY authChanged)
    Q_PROPERTY(QString captchaSvg READ captchaSvg NOTIFY captchaChanged)
    Q_PROPERTY(QString captchaId READ captchaId NOTIFY captchaChanged)
    Q_PROPERTY(int emailCodeCooldown READ emailCodeCooldown NOTIFY emailCodeCooldownChanged)

    // ---- 鏁版嵁 ----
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

    // ---- 模型目录 / 性能测试 / 调用轨迹 ----
    Q_PROPERTY(QVariantList modelVersions READ modelVersions NOTIFY modelVersionsChanged)
    Q_PROPERTY(QVariantList performanceRuns READ performanceRuns NOTIFY performanceRunsChanged)
    Q_PROPERTY(bool performanceStarting READ performanceStarting NOTIFY performanceStateChanged)
    Q_PROPERTY(QVariantList httpTraces READ httpTraces NOTIFY httpTracesChanged)

    // ---- 浜岃繘鍒剁粨鏋?----
    Q_PROPERTY(QString resultVideoPath READ resultVideoPath NOTIFY resultVideoPathChanged)
    Q_PROPERTY(bool resultVideoDownloading READ resultVideoDownloading NOTIFY resultVideoStateChanged)
    Q_PROPERTY(double resultVideoProgress READ resultVideoProgress NOTIFY resultVideoProgressChanged)
    Q_PROPERTY(qint64 resultVideoReceived READ resultVideoReceived NOTIFY resultVideoProgressChanged)
    Q_PROPERTY(qint64 resultVideoTotal READ resultVideoTotal NOTIFY resultVideoProgressChanged)
    Q_PROPERTY(QString resultVideoError READ resultVideoError NOTIFY resultVideoStateChanged)

    // ---- 閿欒 ----
    Q_PROPERTY(QVariantMap lastError READ lastError NOTIFY lastErrorChanged)

    // ---- 更新 ----
    Q_PROPERTY(QString appVersion READ appVersion CONSTANT)
    Q_PROPERTY(bool updateAvailable READ updateAvailable NOTIFY updateStateChanged)
    Q_PROPERTY(QString latestVersion READ latestVersion NOTIFY updateStateChanged)
    Q_PROPERTY(QString latestNotes READ latestNotes NOTIFY updateStateChanged)
    Q_PROPERTY(QString updateUrl READ updateUrl NOTIFY updateStateChanged)
    Q_PROPERTY(double updateProgress READ updateProgress NOTIFY updateProgressChanged)
    Q_PROPERTY(bool updating READ updating NOTIFY updateProgressChanged)

    // ---- 记住用户名 / 密码 ----
    Q_PROPERTY(bool rememberMe READ rememberMe WRITE setRememberMe NOTIFY rememberMeChanged)
    Q_PROPERTY(QString savedUsername READ savedUsername NOTIFY savedCredentialsChanged)
    Q_PROPERTY(QString savedPassword READ savedPassword NOTIFY savedCredentialsChanged)
    Q_PROPERTY(bool autoLogin READ autoLogin WRITE setAutoLogin NOTIFY autoLoginChanged)

public:
    explicit Backend(QObject *parent = nullptr);
    static Backend *instance();

    QString baseUrl() const { return m_baseUrl; }
    void setBaseUrl(const QString &u);
    bool busy() const { return m_busy; }
    bool hasWebEngine() const;
    // 3D 缃戦〉鑳屾櫙椤碉細exe 鏃?webui/the-sea-we-breathe/journeys/<scene>/index.html?section=1
    Q_INVOKABLE QString webSceneUrl(const QString &scene);
    bool loggedIn() const { return !m_token.isEmpty(); }
    QVariantMap user() const { return m_user; }
    QString captchaSvg() const { return m_captchaSvg; }
    QString captchaId() const { return m_captchaId; }
    int emailCodeCooldown() const { return m_emailCodeCooldown; }
    QString appVersion() const;
    bool updateAvailable() const { return m_updateAvailable; }
    QString latestVersion() const { return m_latestVersion; }
    QString latestNotes() const { return m_latestNotes; }
    QString updateUrl() const { return m_updateUrl; }
    double updateProgress() const { return m_updateProgress; }
    bool updating() const { return m_updating; }

    bool rememberMe() const { return m_rememberMe; }
    void setRememberMe(bool v);
    QString savedUsername() const { return m_savedUser; }
    QString savedPassword() const { return m_savedPass; }
    bool autoLogin() const { return m_autoLogin; }
    void setAutoLogin(bool v);
    /// 供 QML 统计待上传文件大小（接受本地路径或 file:// URL）
    Q_INVOKABLE double localFileSize(const QString &pathOrUrl);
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
    QVariantList modelVersions() const { return m_modelVersions; }
    QVariantList performanceRuns() const { return m_performanceRuns; }
    bool performanceStarting() const { return m_performanceStarting; }
    QVariantList httpTraces() const { return m_httpTraces; }
    QString resultVideoPath() const { return m_resultVideoPath; }
    bool resultVideoDownloading() const { return m_resultVideoDownloading; }
    double resultVideoProgress() const { return m_resultVideoProgress; }
    qint64 resultVideoReceived() const { return m_resultVideoReceived; }
    qint64 resultVideoTotal() const { return m_resultVideoTotal; }
    QString resultVideoError() const { return m_resultVideoError; }
    QVariantMap lastError() const { return m_lastError; }

    QString token() const { return m_token; }

    // ---- 閰嶇疆 ----
    Q_INVOKABLE void loadSettings();
    Q_INVOKABLE void saveServerUrl(const QString &url);
    Q_INVOKABLE void clearError();
    // 图片源：传入 /api/v1 之后的路径
    Q_INVOKABLE QString imageSource(const QString &apiPath) const;
    // ---- 璁よ瘉 ----
    Q_INVOKABLE void login(const QString &username, const QString &password,
                           const QString &captchaId, const QString &captchaCode);
    Q_INVOKABLE void registerUser(const QString &username, const QString &email,
                                  const QString &emailCode, const QString &password);
    Q_INVOKABLE void requestEmailCode(const QString &email, bool isRegister);
    Q_INVOKABLE void loginWithEmailCode(const QString &email, const QString &code);
    Q_INVOKABLE void getCaptcha();
    Q_INVOKABLE void checkUpdate();
    Q_INVOKABLE void downloadUpdate();
    Q_INVOKABLE void restartApp();
    Q_INVOKABLE void logout();
    Q_INVOKABLE void refreshMe();

    // ---- 涓汉璧勬枡 ----
    Q_INVOKABLE void loadProfile();
    Q_INVOKABLE void updateProfile(const QString &displayName, const QString &phone);

    // ---- 鍏绘畺鍦?----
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

    // ---- 瑙嗛 / 鐓х墖鍒嗘瀽 ----
    Q_INVOKABLE void uploadVideo(const QString &fileUrl, const QString &farmId);
    Q_INVOKABLE void uploadPhotoAnalysis(const QVariantList &fileUrls, const QString &farmId,
                                         const QString &modelVersion);

    // ---- 浠诲姟 ----
    Q_INVOKABLE void listJobs(int page, int pageSize, const QString &status, const QString &videoId);
    Q_INVOKABLE void createAnalysisJob(const QString &videoId, const QString &modelVersion);
    Q_INVOKABLE void loadJob(const QString &id);
    Q_INVOKABLE void listAttempts(const QString &id);
    Q_INVOKABLE void cancelJob(const QString &id);
    Q_INVOKABLE void loadReport(const QString &id);
    Q_INVOKABLE void fetchResultVideo(const QString &id, const QString &updatedAt);
    Q_INVOKABLE void cancelResultVideo();

    // ---- 鎶ュ憡涓績 ----
    Q_INVOKABLE void listReports(int page, int pageSize, const QString &q,
                                 const QString &farmId, const QString &status);

    // ---- 绠＄悊鍚庡彴 ----
    Q_INVOKABLE void loadAdminSummary();
    Q_INVOKABLE void listAdminUsers(int page, int pageSize, const QString &status, const QString &q);
    Q_INVOKABLE void setUserStatus(const QString &id, const QString &status);
    Q_INVOKABLE void listAdminJobs(int page, int pageSize, const QString &status);
    Q_INVOKABLE void retryAdminJob(const QString &id);
    Q_INVOKABLE void cancelAdminJob(const QString &id);

    // ---- 模型目录 ----
    Q_INVOKABLE void listModelVersions(const QString &task);

    // ---- 性能测试 ----
    Q_INVOKABLE void listPerformanceRuns();
    Q_INVOKABLE void startPerformanceRun(int concurrency, int durationSeconds);

    // ---- 调用轨迹 ----
    Q_INVOKABLE void clearHttpTraces();
    Q_INVOKABLE bool exportHttpTraces(const QString &path);

signals:
    void baseUrlChanged();
    void busyChanged();
    void authChanged();
    void captchaChanged();
    void updateChecked(bool hasUpdate);
    void updateCheckFailed(const QString &message);
    void updateStateChanged();
    void updateProgressChanged();
    void updateReady();
    void rememberMeChanged();
    void savedCredentialsChanged();
    void autoLoginChanged();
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
    void modelVersionsChanged();
    void performanceRunsChanged();
    void performanceStateChanged();
    void httpTracesChanged();
    void performanceRunStarted(const QVariantMap &run);
    void resultVideoPathChanged();
    void resultVideoStateChanged();
    void resultVideoProgressChanged();
    void lastErrorChanged();

    // 动作成功通知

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
    void tagTrace(QNetworkReply *reply, const QString &method, const QString &path,
                  const QByteArray &requestBody, const QString &kind);
    void recordTrace(QNetworkReply *reply, const QByteArray &responseData, qint64 responseBytes = -1);
    void setLastError(const QString &code, const QString &message);
    void applyAuth(const QJsonObject &obj);
    void setBusy(bool b);
    void startBusy();
    void endBusy();
    int m_pending = 0;

    QString configPath() const;

    // 后端地址

    QString m_baseUrl = QStringLiteral("https://fish.pengweicheng.cn");
    QString m_token;
    bool m_rememberMe = false;
    bool m_autoLogin = false;
    QString m_savedUser;
    QString m_savedPass;

    void storeCredentials(const QString &user, const QString &pass);
    void dropSavedCredentials();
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
    QVariantList m_modelVersions;
    QVariantList m_performanceRuns;
    bool m_performanceStarting = false;
    QVariantList m_httpTraces;
    QString m_resultVideoPath;
    QNetworkReply *m_resultVideoReply = nullptr;
    QSaveFile *m_resultVideoFile = nullptr;
    QString m_resultVideoJobId;
    bool m_resultVideoDownloading = false;
    double m_resultVideoProgress = 0;
    qint64 m_resultVideoReceived = 0;
    qint64 m_resultVideoTotal = 0;
    QString m_resultVideoError;
    int m_jobSeq = 0;
    int m_jobAppliedSeq = 0;
    QVariantMap m_lastError;

    QNetworkAccessManager m_nam;
    QString m_latestVersion;
    QString m_latestNotes;
    QString m_updateUrl;
    bool m_updateAvailable = false;
    bool m_updating = false;
    double m_updateProgress = 0;
    QNetworkReply *m_updateReply = nullptr;
    friend class FishImageProvider;
};

