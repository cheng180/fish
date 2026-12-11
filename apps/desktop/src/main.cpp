#include <QGuiApplication>
#include <QQmlApplicationEngine>
#include <QQmlContext>
#include <QtQml>

#include "backend.h"
#include "imageprovider.h"

int main(int argc, char *argv[]) {
    QGuiApplication app(argc, argv);
    app.setOrganizationName(QStringLiteral("fish"));
    app.setApplicationName(QStringLiteral("FishVision"));
    app.setApplicationVersion(QStringLiteral("0.1.0"));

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
