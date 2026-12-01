# underwater/src（水下数据模块实现）

本目录是 `../api.py` 背后的实现，不对外暴露；其它模块只通过 `api.py` 使用本模块。

| 文件 | 职责 |
|---|---|
| `operators.py` | 退化算子。Jaffe–McGlamey 简化模型 `I = J·t + B·(1−t)`，`t = exp(−β·d)`；通道衰减 → 后向散射 → 浑浊 → 暗角/补光 → 运动模糊 → 噪声 → JPEG。`sample_params(rng, strength)` / `apply(img, params)` / `describe(params)`。**只改光度、不改几何**，所以标注框不需要变换；`s = 0` 逐像素返回原图。 |
| `version_config.py` | `data-NNN` 配置的加载与严格校验（`DataVersionError`），含点号覆盖（`degrade.strength=0.5,0.9`）。 |
| `build.py` | 物化：源数据集 → 新版本目录 + `data.yaml` + `manifest.json` + `MANIFEST.md`。只退化 `splits.degrade`；`splits.frozen` 原样硬链接并逐文件比对 sha256；标签文件不重写；逐图种子由 `blake2b(seed|split|文件名)` 派生。 |

依赖：`numpy` + `opencv`（`ultralytics` 自带），**不依赖 `fish_train`**——
数据模块不需要训练框架，也不应该 import 别人模块里的框架副本。

```powershell
python -m pytest training/tests/test_underwater.py -q
python training/tests/test_module_contract.py
```

尚未实现（按设计文档第 5 节，属于跨模块工作）：

- **路径 B：在线增强钩子。** 需要在 `cls`/`seg` 各自的 `fish_train` 里加
  `build_augmentation(config)`，由该模块主责改，本模块不越界。
- 反光/折射的显式建模、遮挡合成（当前浑浊与暗角只是近似）。
