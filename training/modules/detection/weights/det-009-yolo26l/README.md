# det-009-yolo26l（best.pt）

| 项 | 值 |
|---|---|
| 实验 | EXP-20261205-06 |
| 配置 | configs/det-009-yolo26l.yaml |
| 初始化 | COCO yolo26l.pt |
| 规模 / 输入 | yolo26l（26.2 M 参数）/ 640，50 epoch，batch 16，mosaic 0.5 |
| 同源 val | mAP50 0.9609 / mAP50-95 0.8063 |
| 跨源 test | mAP50 0.7413 / mAP50-95 0.6231 |
| 训练用时 | 10,608 s |
| sha256 | 06f95e8b98f4ec61621c0c0f4083342981d67b536e1787f2be42420832d98834 |

相对 det-008 为 −0.005 / −0.0005，容量在 m 见顶，未采纳；权重入库仅为留档与后续复现。