# det-006-fishdetm-960（best.pt）

| 项 | 值 |
|---|---|
| 实验 | EXP-20261205-03（runs/det/det-006-fishdetm-960） |
| 配置 | configs/det-006-fishdetm-960.yaml |
| 初始化 | det-005 的 best.pt |
| 规模 / 输入 | yolo26n / 960，50 epoch，batch 16 |
| 同源 val | mAP50 0.9558 / mAP50-95 0.7809 |
| 跨源 test | mAP50 0.7248 / mAP50-95 0.5858 |
| sha256 | 2acbb5576f4da644439fbba6c02e09bc727629cfd80c449c44f65340a3cacd0d |

结论：相对 det-005 只有 +0.006 / +0.001，低于 0.01 判定线，且推理慢 55%，未采纳为最终选型，仅存档。