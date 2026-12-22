#include <QGuiApplication>
#include <QQmlApplicationEngine>
#include <QQmlContext>
#include <QFile>
#include <QDir>
#include <QDirIterator>
#include <QProcess>
#include <QStandardPaths>
#include <QQuickView>
#include <QColor>
#include <QQuickStyle>
#include <QCryptographicHash>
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
// 判断两个文件内容是否相同：大小不同直接算不同，大小相同以 SHA-256 为准。
// 更新包的 zip 时间戳只有 2 秒精度，解压后与已安装文件可能差 1 秒，
// 单靠 robocopy 默认的大小+时间比对会把没变的 DLL 也重新复制一遍。
static bool sameFileContent(const QString &a, const QString &b)
{
    const QFileInfo fa(a), fb(b);
    if (!fa.exists() || !fb.exists() || fa.size() != fb.size())
        return false;
    QFile f1(a), f2(b);
    if (!f1.open(QIODevice::ReadOnly) || !f2.open(QIODevice::ReadOnly))
        return false;
    QCryptographicHash h1(QCryptographicHash::Sha256), h2(QCryptographicHash::Sha256);
    if (!h1.addData(&f1) || !h2.addData(&f2))
        return false;
    return h1.result() == h2.result();
}

// 从解压目录里删掉与安装目录内容相同的文件，robocopy 就只会复制新增/变化的文件
static int pruneUnchangedExtracted(const QString &extracted, const QString &appDir)
{
    QStringList unchanged;
    QDirIterator it(extracted, QDir::Files | QDir::NoDotAndDotDot, QDirIterator::Subdirectories);
    const QDir base(extracted);
    while (it.hasNext()) {
        const QString src = it.next();
        const QString dst = appDir + QLatin1Char('/') + base.relativeFilePath(src);
        if (sameFileContent(src, dst))
            unchanged << src;
    }
    int removed = 0;
    for (const QString &p : unchanged) {
        if (QFile::remove(p))
            ++removed;
    }
    return removed;
}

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
    pruneUnchangedExtracted(extracted, appDir);
    const QString bat = pending + QStringLiteral("/apply.bat");
    QFile b(bat);
    if (!b.open(QIODevice::WriteOnly | QIODevice::Text)) return false;
    const QString script =
        QStringLiteral("@echo off\r\ntimeout /t 2 /nobreak >nul\r\nrobocopy \"")
        + QDir::toNativeSeparators(extracted) + QStringLiteral("\" \"")
        + QDir::toNativeSeparators(appDir)
        + QStringLiteral("\" /E /NFL /NDL /NJH /NJS /NP >nul\r\nstart \"\" \"")
        + QDir::toNativeSeparators(appDir + QStringLiteral("/fish-desktop.exe"))
        + QStringLiteral("\"\r\nrd /s /q \"")
        + QDir::toNativeSeparators(extracted)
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
    // 必须早于 QGuiApplication：挪到后面 Qt 会警告 deprecated 且未来可能失败
    QtWebEngineQuick::initialize();
#endif
    // Qt 6.5 的 FFmpeg 后端在 Windows 上默认启用 D3D11 硬解，存在帧池被占用的已知问题
    // （QTBUG-125956，6.8 才修复），会导致结果视频间歇花屏。结果视频帧率低，软件解码足够；
    // 若用户已显式设置该变量则尊重用户配置。
    if (!qEnvironmentVariableIsSet("QT_FFMPEG_DECODING_HW_DEVICE_TYPES"))
        qputenv("QT_FFMPEG_DECODING_HW_DEVICE_TYPES", ",");

    QGuiApplication app(argc, argv);
    qInstallMessageHandler(fileLogger);
    // 用 Basic 样式，允许 Button/TextField 等自定义 background/contentItem（默认 Windows 原生样式不支持）
    QQuickStyle::setStyle(QStringLiteral("Basic"));
    app.setOrganizationName(QStringLiteral("fish"));
    app.setApplicationName(QStringLiteral("FishVision"));
    app.setApplicationVersion(QStringLiteral("0.2.4"));

    // 注册 QML 主题单例（Splash 也要用，所以提前注册）
    qmlRegisterSingletonType(QUrl(QStringLiteral("qrc:/qml/Theme.qml")),
                             "FishDesktop", 1, 0, "Theme");

    // 先弹 Splash。主 QML 与 WebEngine 初始化要 2s 上下，这期间必须有东西可见。
    // 必须用独立顶层窗口承载；嵌在 ApplicationWindow 里时父窗 visible:false，
    // 子窗口的 visible 会被压成 false，Splash 永远不显示。
    QQuickView splashView;
    // 置顶，否则启动瞬间会被浏览器等前台窗口盖住，等于没显示
    splashView.setFlags(Qt::SplashScreen | Qt::FramelessWindowHint | Qt::WindowStaysOnTopHint);
    splashView.setColor(Qt::transparent);
    splashView.setSource(QUrl(QStringLiteral("qrc:/qml/Splash.qml")));
    splashView.show();
    // 让首帧真正画出来，否则后面的初始化会把渲染一直挡住
    QCoreApplication::processEvents(QEventLoop::AllEvents, 60);

    if (applyPendingUpdate())
        return 0;

    Backend backend;
    backend.loadSettings();

    QQmlApplicationEngine engine;
    engine.addImageProvider(QStringLiteral("fish"), new FishImageProvider);
    engine.rootContext()->setContextProperty(QStringLiteral("Backend"), &backend);
    engine.rootContext()->setContextProperty(QStringLiteral("SplashWindow"), &splashView);
    // 注意：不能叫 Splash——qml/Splash.qml 的类型名就是 Splash，会被类型解析抢先
    if (splashView.rootObject())
        engine.rootContext()->setContextProperty(QStringLiteral("SplashRoot"),
                                                 splashView.rootObject());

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
