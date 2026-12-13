# seg-jiang 调优计划（超参数 / 训练策略优先）

基线：`seg-jiang-baseline-20261213`（YOLO26n-seg，640，50 ep，SGD lr0 0.01）
val mask mAP50-95 **0.7911**，test 0.8669；弱类 `heiyu` 0.5307、`luofeiyu` 0.3729。

## 1. 约束（保证可比）

- 同一数据与切分：`runs/seg/data/fish10-seg`，`manifest.json` sha256 `c7b3b05a…`；
- 同 seed（0）、同 50 epoch、同评估口径（conf 0.001 / iou 0.6，val 为主）；
- **单变量**：每个配置只改一个维度（mosaic+close_mosaic 视为一组，copy_paste 与模式视为一组）；
- 判定阈值：val mask mAP50-95 提升 **≥ 0.005** 才认为有效；同时观察 `heiyu`、`luofeiyu`。

## 2. 实验矩阵

| 编号 | 配置 | 变量 | 假设 | 预估耗时 |
|---|---|---|---|---|
| O0 | 基线 + `eval.tta=true` | 推理期 TTA | 翻转/多尺度融合可小幅提升，**无需重训** | 5 min |
| O1 | `seg-jiang-mosaic.yaml` | mosaic 0.8 + close_mosaic 10 | 提升小目标与遮挡鲁棒性，`heiyu` 受益 | ~40 min |
| O2 | `seg-jiang-copypaste.yaml` | copy_paste 0.3 | 实例粘贴增加分割样本多样性，弱类受益 | ~40 min |
| O3 | `seg-jiang-adamw.yaml` | AdamW + lr 0.0015 | 后期收敛更稳，可能优于 SGD | ~40 min |
| O4 | `seg-jiang-multiscale.yaml` | multi_scale 0.5 | 训练尺度抖动，提升跨尺度泛化 | ~40 min |
| O5 | `seg-jiang-imgsz768.yaml` | imgsz 768 + batch 8 | 掩码边界更细，弱类小目标受益 | ~70 min |
| O6 | `seg-jiang-yolo26s.yaml` | yolo26s-seg + batch 8 | 容量换精度，验证是否欠拟合 | ~80 min |

合计约 5 小时 GPU；可按 O0 → O1 → O2 → O3 先跑前四个（约 2 小时）。

## 3. 执行方式

```bash
# 单个
python training/control/run.py --module seg --action train \
  --config training/modules/segmentation/seg-jiang/configs/seg-jiang-mosaic.yaml

# 全部（放在 training/ 下执行）
bash training/modules/segmentation/seg-jiang/code/run_optimization.sh

# TTA（不重训，直接对基线权重评估）
python training/control/run.py --module seg --action evaluate \
  --config training/modules/segmentation/seg-jiang/configs/seg-jiang-baseline.yaml \
  --weights <baseline>/best.pt --split val --override eval.tta=true
```

## 4. 记录要求

每个实验结束后：

1. 新建 `docs/model/EXP-20261214-0X-seg-jiang-<变体>.md`（复制基线记录结构，含失败案例）；
2. 导出 ONNX（640）并更新模型卡；
3. 在 `model-registry.md` 追加一行（状态「实验候选」）；
4. 在本 README 的「实验索引」加一行；
5. 报告 `docs/reports/2026-12-14-姜瀚镇-分割调优-<变体>/`，证据图至少含训练曲线与分类别对比。

## 5. 决策与风险

- 提升 ≥ 0.005 才进入「候选」；若多个实验有效，再做 2–3 个组合实验（如 mosaic + copy_paste）；
- **无种子方差**：单次结果可能受随机性影响，最终候选需再跑 seed 1 验证；
- imgsz 768 与 yolo26s 需注意 T4 显存（batch 已降到 8，OOM 再降）；
- 数据处理（裁剪、弱类过采样）优先级低于本矩阵，仅在训练策略收益见顶后再做。
