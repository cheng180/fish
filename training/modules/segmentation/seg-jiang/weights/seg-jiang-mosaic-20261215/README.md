# seg-jiang mosaic（2026-12-15，3 seeds 确认）

在 Fish1 v1 分组切分上验证 `mosaic 0.8 + close_mosaic 10`：三个种子 val mask mAP50-95
**0.8139 / 0.8082 / 0.8129**（mean **0.8117** ± std 0.0030），
基线三种子 0.7911 / 0.7818 / 0.7954（mean 0.7894 ± 0.0070）。
提升 **+0.0222**，约为基线种子标准差的 3 倍，**mosaic 确认为有效训练策略**。

| 文件 | 大小 | 说明 |
|---|---|---|
| `best.pt` | 6,616,349 B | mosaic seed0 权重（val mask 0.8139） |
| `best.onnx` | 11,134,899 B | ONNX（opset 17，输入 1×3×640×640；Ultralytics 8.4.225 导出） |
| `model.card.json` | — | 模型卡（3-seed 统计、哈希、限制） |
| `results.csv` / `args.yaml` | — | 训练记录与参数存档 |

## 校验值

```text
best.pt    sha256 9cdec47a3c6b118fd6788c4ecc2f7e0c1dec801f9bcc95bcaa56fe87948c9d1b
best.onnx  sha256 cba2d9b107e04848e37ebcf8b143d9da71cdc1a613ede80d0bef78fb82d3b788
```

## 用法

```python
from ultralytics import YOLO
m = YOLO("training/modules/segmentation/seg-jiang/weights/seg-jiang-mosaic-20261215/best.pt")
r = m.predict("fish.jpg", imgsz=640, conf=0.25)
```

## 入库说明

两个文件均 < 20 MB，按 det-002 先例经维护者同意用 `git add -f` 入库。
来源实验：`docs/model/EXP-20261215-01-seg-jiang-mosaic-seeds.md`；基线：`weights/seg-jiang-baseline-20261213/`。
