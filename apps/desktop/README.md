# Fish Vision 妗岄潰瀹㈡埛绔紙Qt6 + Qt Quick锛?
Windows 妗岄潰瀹㈡埛绔細杩炲悓涓€涓悗绔?API锛坄/api/v1`锛孞WT Bearer锛夛紝澶嶅埢缃戦〉鍓嶇鏍稿績涓氬姟鍔熻兘锛涘悗绔唬鐮侀浂鏀瑰姩銆傛繁鑹叉繁娴疯摑銆屾按涓婚銆峌I銆?
## 鍓嶇疆鐜

- Qt 6.5锛坄mingw_64` 濂椾欢锛? 瀵瑰簲 MinGW 11.2 宸ュ叿閾撅紙`E:\Qt\Tools\mingw1120_64`锛?- CMake 鈮?3.21銆丯inja

## 鏋勫缓

```powershell
$env:Path = "E:\Qt\Tools\mingw1120_64\bin;E:\Qt\Tools\CMake_64\bin;$env:Path"
cmake -S apps/desktop -B build/desktop -G Ninja `
  -DCMAKE_BUILD_TYPE=Release `
  -DCMAKE_PREFIX_PATH=E:/Qt/6.5.3/mingw_64
cmake --build build/desktop
```

## 鍏嶅畨瑁呬究鎼虹増鎵撳寘

```powershell
E:\Qt\6.5.3\mingw_64\bin\windeployqt.exe --qmldir apps/desktop/qml build/desktop/fish-desktop.exe
```

涔嬪悗 `build/desktop/` 鏁翠釜鐩綍鍗冲彲鎷疯礉鍒嗗彂锛堝惈 Qt DLL 涓?QML 妯″潡锛夈€傛湇鍔″櫒鍦板潃涓?token 瀛?exe 鏃?`config.ini`銆?
## 杩愯

鍚姩鍓嶉渶鍚庣鍙揪锛堥粯璁?`https://fish.pengweicheng.cn`锛屽彲鍦ㄩ椤靛彸涓嬭榻胯疆淇敼锛夛細

```powershell
.\build\desktop\fish-desktop.exe
```

## 缁撴瀯

- `src/`锛欳++17锛坄Backend` QML 闂ㄩ潰 + 閴存潈鍥剧墖 provider + 鍏ュ彛锛?- `qml/`锛歈ML 鐣岄潰锛坄Theme` 娣辨捣钃濅富棰樸€乣pages/` 鍚勪笟鍔￠〉銆乣components/` 澶嶇敤鎺т欢锛?- `CMakeLists.txt`銆乣resources.qrc`

瀵瑰簲璇︾粏璁捐锛歚docs/design/modules/desktop-client.md`銆?
