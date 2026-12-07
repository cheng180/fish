# det-007-fishdetm-mosaic（best.pt）

| 项 | 值 |
|---|---|
| 实验 | EXP-20261205-04 |
| 配置 | configs/det-007-fishdetm-mosaic.yaml |
| 初始化 | det-005 best.pt |
| 规模 / 输入 | yolo26n / 640，50 epoch，batch 16，mosaic 0.5 + close_mosaic 10 |
| 同源 val | mAP50 0.9571 / mAP50-95 0.7846 |
| 跨源 test | mAP50 0.7265 / mAP50-95 0.5941 |
| 训练用时 | 5,133 s |
| sha256 | 81d5da304681df2ac811aff825aea9771df6b2dccae74b345634553cd91ebeaa |

跨源比 det-005 高 +0.008 / +0.010，mAP50 未过 0.01 判定线；因零推理代价，mosaic 0.5 作为后续实验的默认增强。