# seg-jiang 调优计划（超参数 / 训练策略优先）

基线：`seg-jiang-baseline-20261213`（YOLO26n-seg，640，50 ep，SGD lr0 0.01）
val mask mAP50-95 **0.7911**，test 0.8669；弱类 `heiyu` 0.5307、`luofeiyu` 0.3729。

## 1. 约束（保证可比）

- 同一数据与切分：`runs/seg/data/fish10-seg`，`manifest.json` sha256 `c7b3b05a…`；
- 同 seed（0）、同 50 epoch、同评估口径（conf 0.001 / iou 0.6，val 为主）；
- **单变量**：每个配置只改一个维度；
- 判定阈值：val mask mAP50-95 提升 **≥ 0.005** 才认为有效；同时观察 `heiyu`、`luofeiyu`。

## 2. 矩阵与结果（2026-12-14 完成 O0–O3）

| 编号 | 配置 | 变量 | val mask | test mask | 结论 |
|---|---|---|---|---|---|
| O0 | 基线 + `eval.tta=true` | 推理期 TTA | 0.7911（与基线一致） | — | **不可用**：YOLO26 不支持 `augment=True`，框架自动回退单尺度 |
| O1 | `seg-jiang-mosaic` | mosaic 0.8 + close_mosaic 10 | **0.8139** | 0.8656 | **候选**：val +0.0228，弱类双升，待 seed1 复跑 |
| O2 | `seg-jiang-copypaste` | copy_paste 0.3 | 0.7828 | 0.8672 | 不采纳：val −0.0083 |
| O3 | `seg-jiang-adamw` | AdamW + lr 0.0015 | 0.7761 | 0.8586 | 不采纳：val −0.0150，收敛不足 |
| O4 | `seg-jiang-multiscale` | multi_scale 0.5 | 未跑 | 未跑 | 待跑 |
| O5 | `seg-jiang-mosaic-1024`（mosaic 基础上 imgsz 1024 + batch 8） | imgsz 1024 | 0.7965（best） | 未测 | **负结果**：vs mosaic 640 0.8164（−0.0199），上采样无信息，不采纳 |
| O6 | `seg-jiang-yolo26s` | yolo26s-seg + batch 8 | 未跑 | 未跑 | 待跑（容量验证） |

## 2.1 种子复跑结果（2026-12-15）

| 组 | seed0 | seed1 | seed2 | mean ± std |
|---|---|---|---|---|
| baseline val mask | 0.7911 | 0.7818 | 0.7954 | 0.7894 ± 0.0070 |
| mosaic val mask | 0.8139 | 0.8082 | 0.8129 | **0.8117 ± 0.0030** |

mosaic 三种子各自 > 对应基线种子，均值 **+0.0222**（约为基线 std 的 3 倍）→ **确认有效**，
交付 `weights/seg-jiang-mosaic-20261215/`（seed0 权重导出 ONNX 640）；test 未提升，保留意见。

## 2.2 imgsz 1024 负结果（2026-12-17）

在 mosaic 640 基础上只改 `imgsz=1024`（batch 8）：训练内 val mask best 0.7965（mosaic 640 seed0 为 0.8164），
box 0.7390 vs 0.7837 → **不采纳**，原图 640 上采样无信息。详见 `EXP-20261217-01`。
当前最优配置仍为 **mosaic 640**（三种子 0.8117 ± 0.0030）。

## 3. 下一步（优先级）

1. **mosaic seed 1 复跑** + **基线 seed 1 复跑**（各约 40 分钟）→ 估计种子噪声，确认 mosaic 是否真实有效；
2. 若确认，导出 ONNX（640）并入库候选；
3. 若 mosaic 被证伪，转 O5（imgsz 768），它最直接针对 `heiyu` 这类小目标；
4. O4/O6 放在最后，仅在仍有时间预算时跑。

## 4. 执行方式

```bash
# 单个
python training/control/run.py --module seg --action train \
  --config training/modules/segmentation/seg-jiang/configs/seg-jiang-mosaic.yaml

# 全部（放在 training/ 下执行）
bash training/modules/segmentation/seg-jiang/code/run_optimization.sh
```

## 5. 记录要求

每个实验：EXP 记录 → 登记表一行 → README 索引 → 工作报告；有效者再导出 ONNX 与入库。
