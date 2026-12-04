# fish-volume-models

`scripts/bake-fish-volumes.py` 的源模型与 KTX2 模板。

| 文件 | 用途 | 来源 / 许可 |
|---|---|---|
| `crucian_carp.obj` | 展品 GRASS CARP 的网格（6382 三角面） | 用户提供的「鲫鱼_草鱼」OBJ（爱给网 aigei.com 资源，仅本地学习使用，未声明再分发授权） |
| `goldfish.obj` | 展品 CRUCIAN CARP 的网格（35710 三角面，水密） | 用户用 Meshy AI 生成的 Ruby-Eyed Goldfish（2026-12-04），用户自有 |
| `mandarin_fish.glb` | 展品 MANDARIN FISH 的网格 | Quaternius 低模鱼（CC0，经 Hugging Face `codepawl/quaternius-glb` 获取） |
| `volume-template.ktx2` | KTX2 头部 / DFD / KVD 模板（64³ RGBA8 Zstd） | 取自 igloo.inc 参考站的 `x_64.ktx2`，仅用于本地学习与格式对齐，版权归原站点 |

重新烘焙：

```powershell
# 需要 Python 3.11+、numpy、pillow，且 PATH 中有 zstd
python scripts/bake-fish-volumes.py
python scripts/bake-fish-volumes.py grassy|goldfish|mandarin
```

输出到 `apps/web/public/assets/images/volumes/fish_*.ktx2`。体积纹理语义：RGB=外法线 `(n*0.5+0.5)`，A=有符号距离 `(dist/4+0.5)`，表面 0.5。
