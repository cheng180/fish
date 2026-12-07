# 模型版本登记表

本表登记**可部署模型产物**的元信息，是 `model-service` 取模型的唯一入口。
**权重与 ONNX 不进 Git**（`.gitignore` 已屏蔽 `*.pt/*.pth/*.onnx/*.engine`），只登记
哈希、存储位置和配套指标；模型卡（`*.card.json`，纯文本）随仓库提交。

## 约定

1. 一个版本一行，**只追加**，已上线的行不改写；下线用状态位标记。
2. 每次训练完成，按以下顺序补齐：
   - 训练产物：`best.pt`（或 `last.pt`）→ 计算 sha256；
   - 导出：`python -m modules.classification.src.cli export-model --weights best.pt --out model.onnx --metrics cls-metrics.json --model-id <id>`；
   - 上传：`best.pt` + `model.onnx` + `model.card.json` 放到团队共享存储
     （Google Drive `fish_models/<modelId>/` 或对象存储，**不要放 Git**）；
   - 登记：在本表追加一行，并把 `model.card.json` 提交到 `docs/model/model-cards/<modelId>.json`。
3. 阈值必须来自该模型对应 `cls-metrics.json` 的 `perClassOperatingPoint`，不是拍出来的。
4. 没有本表记录、或没有对应 `model.card.json` 的权重，`model-service` 不得加载。

## 存储布局（共享存储侧）

```text
fish_models/<modelId>/
├─ best.pt            # 原始训练权重（sha256 与本表一致）
├─ model.onnx         # 部署用 ONNX（opset 17，imgsz 416）
├─ model.card.json    # 模型卡：类别、阈值、哈希、环境
└─ cls-metrics.json   # 该权重的评估报告（含阈值与分层）
```

## 登记

| 模型 ID | 实验 | 数据版本 | val mAP50-95 | test mAP50-95 | 权重 SHA256 | ONNX SHA256 | 存储位置 | dead/live 阈值 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `cls-exp006-seed0` | EXP-006 | `ras-mortdb-grouped-seed0`（`42ce4c41…92fcad`） | 0.7087 | 0.6518 | `3e64aea4…`（完整值见 EXP-006 记录） | 待导出 | **待上传** | 0.55 / 0.40 | 未部署：权重未保存，需重训补传 |
| `cls-exp006-seed1` | EXP-006 | 同上 | 0.7072 | 0.6546 | `9f09f075…` | 待导出 | **待上传** | 0.40 / 0.35 | 未部署：权重未保存，需重训补传 |
| `cls-exp006-seed2` | EXP-006 | 同上 | 0.7078 | 0.6591 | `277d8057…` | 待导出 | **待上传** | 0.50 / 0.40 | 未部署：权重未保存，需重训补传 |

> 说明：EXP-004/005 的权重同样只存在于当时的 Colab 运行内存盘，未保存到任何持久位置；
> 这三个种子的 `best.pt` 也不在交付的 `exp006-seed*.zip` 里（包里只有评估产物）。
> 因此**当前没有任何可部署的 cls 权重**，这也是 `model-service` 只跑检测模型、
> 报告里 `health` 全为 `uncertain` 的原因（见 `docs/reports/2026-12-05-程鹏炜-活死分类状态核查/`）。

## 下一步（解除阻塞）

1. GPU 额度恢复后，用 `cls-006-seed0` 配置重训一次（约 55 分钟），训练结束后**立刻**：
   - `export-model` 导出 ONNX + 模型卡；
   - 把 `best.pt` / `model.onnx` / `model.card.json` / `cls-metrics.json` 上传到共享存储；
   - 回填本表对应行（把「待上传」换成实际路径与完整 sha256）。
2. 三个种子都补齐更好；至少 seed0 一份先让 `model-service` 能联调。
3. 超过 3 个种子的版本才需要重新评估阈值——阈值随权重走，见设计 §6.2。
