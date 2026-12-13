# Fish Vision 桌面客户端（Qt6 + Qt Quick）

Windows 桌面客户端：连同一个后端 API（`/api/v1`，JWT Bearer），复刻网页前端核心业务功能；后端代码零改动。深色深海蓝「水主题」UI。

## 前置环境

- Qt 6.5（`mingw_64` 套件）+ 对应 MinGW 11.2 工具链（`E:\Qt\Tools\mingw1120_64`）
- CMake ≥ 3.21、Ninja

## 构建

```powershell
$env:Path = "E:\Qt\Tools\mingw1120_64\bin;E:\Qt\Tools\CMake_64\bin;$env:Path"
cmake -S apps/desktop -B build/desktop -G Ninja `
  -DCMAKE_BUILD_TYPE=Release `
  -DCMAKE_PREFIX_PATH=E:/Qt/6.5.3/mingw_64
cmake --build build/desktop
```

## 免安装便携版打包

```powershell
E:\Qt\6.5.3\mingw_64\bin\windeployqt.exe --qmldir apps/desktop/qml build/desktop/fish-desktop.exe
```

之后 `build/desktop/` 整个目录即可拷贝分发（含 Qt DLL 与 QML 模块）。服务器地址与 token 存 exe 旁 `config.ini`。

## 运行

启动前需后端可达（默认 `https://fish.pengweicheng.cn`，可在首页右下角齿轮修改）：

```powershell
.\build\desktop\fish-desktop.exe
```

## 结构

- `src/`：C++17（`Backend` QML 门面 + 鉴权图片 provider + 入口）
- `qml/`：QML 界面（`Theme` 深海蓝主题、`pages/` 各业务页、`components/` 复用控件）
- `CMakeLists.txt`、`resources.qrc`

对应详细设计：`docs/design/modules/desktop-client.md`。

## 发布版

- GitHub Release: <https://github.com/cheng180/fish/releases/tag/v0.2.0-remote>
- 默认 `config.ini` 的 `[server] baseUrl=https://fish.pengweicheng.cn`。
