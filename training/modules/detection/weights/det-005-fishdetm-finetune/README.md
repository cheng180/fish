# det-005-fishdetm-finetune（best.pt）

| 项 | 值 |
|---|---|
| 实验 | EXP-20261205-02（runs/det/det-005-fishdetm-finetune） |
| 配置 | configs/det-005-fishdetm-finetune.yaml |
| 初始化 | FishDet-M 单类预训练权重（det-004） |
| 规模 / 输入 | yolo26n / 640，50 epoch，batch 16 |
| 同源 val | mAP50 0.9526 / mAP50-95 0.7795 |
| 跨源 test | mAP50 0.7185 / mAP50-95 0.5845（固定 453 图 / 557 框） |
| sha256 | 9c75223cc4d39b17b552a1cee4e231d63931688b15c3db9314ae50ddda78b6b0 |

首个在跨源上超过 ±0.01 判定线的改动（对照 det-003 基线 +0.025 / +0.019），推理速度与基线一致。