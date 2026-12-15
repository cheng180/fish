# EXP-20261215-01：seg-jiang mosaic 增强的三种子确认

## 1. 实验身份

- 实验编号：EXP-20261215-01
- 日期：2026-12-15
- 负责人：姜瀚镇（`seg` 协助 / 个人工作区）
- 模块：`seg`（`training/modules/segmentation/seg-jiang/`）
- 配置：`seg-jiang-mosaic.yaml`（seed 0/1/2）与 `seg-jiang-baseline.yaml`（seed 0/1/2）
- 环境：Colab T4、Python 3.13.18、torch 2.14.1+cu130、ultralytics 8.4.239（seed0 为 8.4.236）
- 前序：`EXP-20261214-01`（mosaic seed0）、`EXP-20261213-01`（baseline seed0）

## 2. 假设和变量

唯一变量仍是 `augment.mosaic 0.8 + train.close_mosaic 10`。EXP-20261214-01 只证明 seed0 上 val +0.0228，
本次补 seed1/seed2，回答「提升是否可重复、是否超过种子噪声」。

## 3. 数据集

Fish1 v1（10 类，分组切分），2846 图 / 3143 实例；train 2278 / val 284 / test 284；
`manifest.json` sha256 `c7b3b05a421005c9eae1c72234c50181830c56c46bea0faab831ce0034c5a79c`。

## 4. 训练配置

同基线（640、50 epoch、batch 16、SGD lr0 0.01、AMP、deterministic），mosaic 组仅 `mosaic=0.8, close_mosaic=10`；
seed 各为 0/1/2；单次训练约 0.6–0.67 小时。

## 5. 结果

### 5.1 三种子 val mask / box mAP50-95

| seed | baseline mask | baseline box | mosaic mask | mosaic box | mosaic `heiyu` | mosaic `luofeiyu` |
|---|---|---|---|---|---|---|
| 0 | 0.7911 | 0.7831 | 0.8139 | 0.7984 | 0.6063 | 0.4498 |
| 1 | 0.7818 | 0.7599 | 0.8082 | 0.7854 | 0.6150 | 0.4040 |
| 2 | 0.7954 | 0.7893 | 0.8129 | 0.7866 | — | — |
| **mean** | **0.7894** | 0.7774 | **0.8117** | 0.7901 | | |
| **std** | **0.0070** | 0.0155 | **0.0030** | 0.0072 | | |

- 差值（mosaic − baseline）均值 **+0.0222**（mask）、+0.0127（box）；
- seed0 权重 ONNX 测 test：mask 0.8656 / box 0.8409（baseline seed0 0.8669 / 0.8509），**test 未提升**；
- seed2 的 `heiyu`/`luofeiyu` 未单独记录（`results.csv` 只有总体指标）。

### 5.2 产物

- `weights/seg-jiang-mosaic-20261215/`：best.pt（seed0，sha `9cdec47a3c6b118f…`）、
  best.onnx（640，opset 17，sha `cba2d9b107e04848…`）、模型卡、README、results.csv、args.yaml。

## 6. 结论

- **mosaic 确认有效**：三种子均值 +0.0222，且三个种子**各自**都高于对应基线种子
  （+0.0228 / +0.0264 / +0.0175），超过基线种子标准差（0.0070）3 倍；
- 弱类 `heiyu` 稳定提升（0.53→0.61）、`luofeiyu` 提升但波动（0.37→0.40~0.45）；
- **test 未提升**（seed0 对比 −0.0013 mask）：对外以 val 为主口径并保留该意见；
- 结论：mosaic 定为候选训练策略，交付模型 `seg-jiang-mosaic-20261215`（seed0 权重）。

## 7. 复现检查

- [x] 三个种子同数据同切分（manifest `c7b3b05a…`）
- [x] 配置与 args.yaml 一致（仅 mosaic/close_mosaic 差异）
- [x] baseline 与 mosaic 各 3 种子，均 50 epoch
- [x] ONNX 640 已导出并校验（opset 17，输入 1×3×640×640）
- [x] 模型卡哈希与文件一致
- [ ] seed1/2 的 test 指标未单独记录
- [ ] MinIO/artifactUri 由部署侧负责，未填写

### 复现命令

```bash
python training/modules/segmentation/src/make_fish10_source.py --source <Fish1> --out runs/seg/data/fish10-source --overwrite
python training/modules/segmentation/src/prepare_fish12_seg.py --source runs/seg/data/fish10-source --out runs/seg/data/fish10-seg --overwrite
python training/control/run.py --module seg --action train --config <mosaic.yaml> --override run.name=seg-jiang-mosaic-seedS --override run.seed=S
python -c "from ultralytics import YOLO; YOLO('runs/seg/seg-jiang-mosaic/weights/best.pt').export(format='onnx', imgsz=640, opset=17)"
```
