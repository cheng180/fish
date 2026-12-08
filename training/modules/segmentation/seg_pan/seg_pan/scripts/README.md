# `seg_pan/scripts` — 脚本说明

全部为**一次性实验脚本**，不是模块代码：不被 `api.py` 引用，不参与 `fish_train/` 的契约。
依赖：`python>=3.10`、`ultralytics`、`numpy`、`Pillow`、`pyyaml`（无额外私有依赖）。

## 运行顺序

```
audit_fish1.py  →  dedupe_and_split.py  →  train_seg.py(E0)
                                       ↘  uw_seg_aug.py → train_seg.py(E1)
make_test_uw.py  →  eval_matrix.py
```

## 逐个说明

| 脚本 | 做什么 | 参数 | 备注 |
|---|---|---|---|
| `audit_fish1.py` | 审计 Fish1 收包：来源图去重、尺寸分布、类别实例数、是否只有 train 一个划分 | **无命令行参数**，路径是文件顶层常量 | 159 行，其中 `parse_stem` 从 Roboflow 文件名还原源图 id，是后面分组划分的基础 |
| `dedupe_and_split.py` | 内容哈希去重 + **按源图分组**的 80/10/10 划分（防同源增强跨划分泄漏） | **无命令行参数**，`SRC` / `OUT` / `OUT_DET` 为顶层常量 | 同时产出 det 用的划分；对 640×640 全量图做 dHash/pHash 双哈希 |
| `make_test_uw.py` | 把同一批 test 图生成两档退化副本（0.6 / 1.0），得到 T2 / T3 | `--src` `--out` `--seed` | **只动图不动标签**，所以 T2/T3 与 T1 严格同标签、同框、同掩码，可直接横向比 |
| `uw_seg_aug.py` | 把 train 划分生成退化副本，与原图合并成新数据集 | `--src` `--out` `--strength`(默认 0.6) `--copies`(默认 1) `--seed`(默认 20261208) `--overwrite` | val/test **原样复制不退化**，保证验证口径不被污染 |
| `train_seg.py` | 训练 + 训完自动在 `test` 上评一遍并落 `eval_result.json` | `--data` `--name` `--epochs` `--imgsz` `--batch` `--weights` `--eval-split` `--project` | 超参与 SEG-002 逐项对齐（见下） |
| `eval_matrix.py` | 模型 × 测试集的评估矩阵，输出 CSV | `--models name=path...` `--tests T1_clean T2_uw06 T3_uw10` `--imgsz` `--out` `--append` | `--append` 可分批追加，九个模型/测试组合一张表 |
| `run_demo.py` | 实机演示：同一张图，E0/E1 × 原图/浑水 四格面板，输出 `demo_e0_vs_e1.jpg` | `--img` `--e0` `--e1` `--conf` `--imgsz` `--out` | 需要 `uw_operators.py` 同目录；中文用 `msyh` 字体（仅 Windows） |
| `demo_stats.py` | 实机复核：N 张图自己解析 GT 多边形→外接框→贪心 IoU 匹配，算 P/R，输出 `demo_stats.json` | `--n` `--conf` `--e0` `--e1` | **不依赖 ultralytics 的 val**，用来独立验证评估矩阵方向 |
| `uw_operators.py` | **退化算子库**（唯一建议复用的文件） | 无 CLI，`sample_params()` / `apply()` / `describe()` | 纯 numpy+PIL，可与任何数据集或框架搭配 |

## 两条移植注意

1. **`audit_fish1.py` 与 `dedupe_and_split.py` 没有 argparse**，路径写在文件顶部的 `ROOT` / `SRC` / `OUT` 常量里。
   换机器改那 2–3 行即可。当时是一次性跑通就够，没做参数化。
2. **其余脚本的默认路径都是 `D:/fish_data/...`**（我的本机布局）。换机器请用命令行参数覆盖，
   或全局替换该前缀。

## `train_seg.py` 与 SEG-002 的超参对齐声明

显式传入：`imgsz 640` / `50ep` / `batch 16` / `SGD` / `lr0 0.01` / `cos_lr` / `warmup 1.0` /
`weight_decay 5e-4` / `amp` / `seed 0` / `deterministic` / `patience 0` / `mosaic 0` / `mixup 0` /
`copy_paste 0` / `scale 0.5` / `fliplr 0.5` / `flipud 0` / `hsv 0.015·0.7·0.4`。

未显式传入、取 ultralytics 默认值的项（`translate 0.1` / `shear 0` / `perspective 0` /
`erasing 0.4` / `crop_fraction 1.0` / `multi_scale 0` / `bgr 0`）与 `seg-002` 配置的
`AugmentConfig` 默认值**逐一相同**。

唯一差异：`workers`（本机 4，上游 8）与 `close_mosaic`（本机未传=10，上游 0）——
后者因 `mosaic` 已为 0 而不产生任何效果。**均不影响指标。**
