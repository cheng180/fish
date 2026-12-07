# det-008-yolo26m（best.pt）—— 最终选型

| 项 | 值 |
|---|---|
| 实验 | EXP-20261205-05 |
| 配置 | configs/det-008-yolo26m.yaml |
| 初始化 | COCO yolo26m.pt |
| 规模 / 输入 | yolo26m（21.8 M 参数）/ 640，50 epoch，batch 16，mosaic 0.5 |
| 同源 val | mAP50 0.9644 / mAP50-95 0.8012 |
| 跨源 test | mAP50 0.7459 / mAP50-95 0.6236 |
| 训练用时 | 8,711 s |
| sha256 | 358d73e2fa7bbf8fb04b555c6ad13a83f026f88ec54cdb14a26692cc9c59e9c9 |

相对基线上涨 +0.052 / +0.058，相对 det-007 +0.019 / +0.030，两项均超过 ±0.01 判定线，六个实验里的最终选型。