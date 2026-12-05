# fish-volume-models

`scripts/bake-fish-volumes.py` 的源模型与 KTX2 模板。

| 文件 | 用途 | 来源 / 许可 |
|---|---|---|
| `crucian_carp.obj` | 展品 CRUCIAN CARP / 旧 GRASS CARP 的网格（6382 三角面） | 用户提供的「鲫鱼_草鱼」OBJ（爱给网 aigei.com 资源，仅本地学习使用，未声明再分发授权） |
| `goldfish.obj` | 旧展品 CRUCIAN CARP 的网格（35710 三角面，水密） | 用户用 Meshy AI 生成的 Ruby-Eyed Goldfish（2026-12-04），用户自有 |
| `mandarin_fish.glb` | 旧展品 MANDARIN FISH 的网格 | Quaternius 低模鱼（CC0，经 Hugging Face `codepawl/quaternius-glb` 获取） |
| `shark.obj` | 展品 SHARK 的网格（2410 顶点 / 4784 三角面，程序化生成） | `scripts/make-shark-model.py` 生成，无外部版权素材 |
| `catfish.glb` | 展品 CATFISH 的网格（ArmoredCatfish，1466 三角面） | `D:\deepfish\models\fish\ArmoredCatfish.glb` 复制，Quaternius 低模（CC0） |
| `volume-template.ktx2` | KTX2 头部 / DFD / KVD 模板（64³ RGBA8 Zstd） | 取自 igloo.inc 参考站的 `x_64.ktx2`，仅用于本地学习与格式对齐，版权归原站点 |

重新烘焙（需要 Python 3.11+、numpy、pillow，且 PATH 中有 zstd）：

```powershell
$env:ZSTD_BIN='D:\cpp mingw\ucrt64\bin\zstd.exe'
python scripts/bake-fish-volumes.py                            # 全部 preset
python scripts/bake-fish-volumes.py shark crucian catfish      # 只烘当前尾部三个展品
python scripts/bake-fish-volumes.py grassy|goldfish|mandarin   # 旧 preset（保留兼容）
```

输出到 `apps/web/public/assets/images/volumes/fish_*.ktx2`（旧 preset 仍输出 `peachesbody_64/x_64/medium_32`）。
体积纹理语义：RGB=外法线 `(n*0.5+0.5)`，A=有符号距离 `(dist/4+0.5)`，表面 0.5。

当前首页尾部展品配置（`apps/web/public/assets/App3D-fish40.js` 的 `Be.links`）：

| 展品标题 | url | vdb | scale | 模型 |
|---|---|---|---|---|
| SHARK | `/upload` | `fish_shark` | 1.5 | `shark.obj` |
| CRUCIAN CARP | `/tasks` | `fish_crucian` | 1.15 | `crucian_carp.obj` |
| CATFISH | `/login` | `fish_catfish` | 1.35 | `catfish.glb` |
