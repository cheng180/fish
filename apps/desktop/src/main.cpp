#include <QGuiApplication>
#include <QQmlApplicationEngine>
#include <QQmlContext>
#include <QFile>
#include <QDir>
#include <QProcess>
#include <QStandardPaths>
#include <QQuickStyle>
#include <QtQml>

#ifdef FISH_HAS_WEBENGINE
#include <QtWebEngineQuick>
#endif

#include "backend.h"
#include "imageprovider.h"

// 诊断用：把 Qt/QML 日志写到 exe 旁的 qml.log，便于定位 QML 加载错误
static void fileLogger(QtMsgType, const QMessageLogContext &, const QString &msg) {
    static const QString path = QCoreApplication::applicationDirPath() + QStringLiteral("/qml.log");
    QFile f(path);
    if (f.open(QIODevice::Append | QIODevice::Text)) {
        f.write(msg.toUtf8());
        f.write("\n");
    }
}

// 下次启动时应用已下载的更新：解压 → 写替换脚本 → 重启
static bool applyPendingUpdate() {
    const QString base = QStandardPaths::writableLocation(QStandardPaths::AppDataLocation);
    const QString pending = base + QStringLiteral("/pending");
    const QString zip = pending + QStringLiteral("/update.zip");
    if (!QFile::exists(zip)) return false;
    const QString extracted = pending + QStringLiteral("/extracted");
    QDir(extracted).removeRecursively();
    QDir().mkpath(extracted);
    QProcess tar;
    tar.start(QStringLiteral("tar"), { QStringLiteral("-xf"), zip, QStringLiteral("-C"), extracted });
    if (!tar.waitForFinished(180000) || tar.exitCode() != 0) {
        QFile::remove(zip);
        return false;
    }
    const QString appDir = QCoreApplication::applicationDirPath();
    const QString bat = pending + QStringLiteral("/apply.bat");
    QFile b(bat);
    if (!b.open(QIODevice::WriteOnly | QIODevice::Text)) return false;
    const QString script =
        QStringLiteral("@echo off\r\ntimeout /t 2 /nobreak >nul\r\nrobocopy \"")
        + QDir::toNativeSeparators(extracted) + QStringLiteral("\" \"")
        + QDir::toNativeSeparators(appDir)
        + QStringLiteral("\" /E /NFL /NDL /NJH /NJS /NP >nul\r\nstart \"\" \"")
        + QDir::toNativeSeparators(appDir + QStringLiteral("/fish-desktop.exe"))
        + QStringLiteral("\"\r\ndel \"%~f0\"\r\n");
    b.write(script.toLocal8Bit());
    b.close();
    QFile::remove(zip);
    QProcess::startDetached(QStringLiteral("cmd.exe"), { QStringLiteral("/c"), bat });
    return true;
}

int main(int argc, char *argv[]) {
#ifdef FISH_HAS_WEBENGINE
    // 允许 file:// 页面加载本地 3D 资源（BMF 镜像页用 fetch 加载 glb/贴图）
    qputenv("QTWEBENGINE_CHROMIUM_FLAGS",
            "--allow-file-access-from-files --autoplay-policy=no-user-gesture-required");
    QtWebEngineQuick::initialize();
#endif
    QGuiApplication app(argc, argv);
    qInstallMessageHandler(fileLogger);
    // 用 Basic 样式，允许 Button/TextField 等自定义 background/contentItem（默认 Windows 原生样式不支持）
    QQuickStyle::setStyle(QStringLiteral("Basic"));
    app.setOrganizationName(QStringLiteral("fish"));
    app.setApplicationName(QStringLiteral("FishVision"));
    app.setApplicationVersion(QStringLiteral("0.1.2"));

    if (applyPendingUpdate())
        return 0;

    Backend backend;
    backend.loadSettings();

    // 注册 QML 主题单例：import FishDesktop 1.0 → Theme.xxx
    qmlRegisterSingletonType(QUrl(QStringLiteral("qrc:/qml/Theme.qml")),
                             "FishDesktop", 1, 0, "Theme");

    QQmlApplicationEngine engine;
    engine.addImageProvider(QStringLiteral("fish"), new FishImageProvider);
    engine.rootContext()->setContextProperty(QStringLiteral("Backend"), &backend);

    const QUrl url(QStringLiteral("qrc:/qml/main.qml"));
    QObject::connect(
        &engine, &QQmlApplicationEngine::objectCreated, &app,
        [url](QObject *obj, const QUrl &objUrl) {
            if (!obj && url == objUrl)
                QCoreApplication::exit(-1);
        },
        Qt::QueuedConnection);
    engine.load(url);

    return app.exec();
}
