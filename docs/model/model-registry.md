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

## 存储布局

单文件 < 20 MB 且需要长期可下载的权重，放模块内 `weights/<modelId>/` 并随仓库提交
（与 `training/modules/detection/weights/det-002-ten-class/` 同一口径）：

```text
training/modules/classification/weights/<modelId>/
├─ best.pt                  # 原始训练权重
├─ <modelId>.onnx           # 部署用 ONNX
├─ <modelId>.card.json      # 模型卡：类别、阈值、哈希、环境
└─ README.md                # 大小、sha256、实验、指标、用法、入库说明
```

超过 20 MB 或不需要长期可下载的权重走 Release 附件或外部存储，**不提交到 Git**。
`.gitignore` 仍默认排除 `*.pt/*.onnx`，入库需 `git add -f` 并在 PR 说明理由。

## 登记

| 模型 ID | 实验 | 数据版本 | val mAP50-95 | test mAP50-95 | 权重 SHA256 | ONNX SHA256 | 存储位置 | dead/live 阈值 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `cls-exp006-seed0` | EXP-006（重训，2026-12-08） | `ras-mortdb-grouped-seed0`（`42ce4c41…92fcad`） | 0.7093 | 0.6525 | `12793828…1bd1b4ec`（完整值见下方） | `2531059b…f7e5dae234` | `training/modules/classification/weights/cls-exp006-seed0/`（已入库） | 0.40 / 0.35 | **可部署**：权重/ONNX/模型卡/README 齐全，待 `model-service` 接入 |
| `cls-exp006-seed1` | EXP-006 | 同上 | 0.7072 | 0.6546 | `9f09f075…` | 待导出 | **待上传** | 0.40 / 0.35 | 未部署：权重未保存，需重训补传 |
| `cls-exp006-seed2` | EXP-006 | 同上 | 0.7078 | 0.6591 | `277d8057…` | 待导出 | **待上传** | 0.50 / 0.40 | 未部署：权重未保存，需重训补传 |
| `seg-jiang-baseline-20261213` | EXP-20261213-01 | `Fish1 v1`（10 类，分组切分，manifest `c7b3b05a…`） | 0.7931（mask） | 0.8669（mask） | `c6b2f7e3453fe308…` | `024683f19e11770a…` | `training/modules/segmentation/seg-jiang/weights/seg-jiang-baseline-20261213/` | — | **可部署**：pt/onnx/模型卡/README 齐全，待 `model-service` 选用 |
| `seg-jiang-mosaic-20261214` | EXP-20261214-01 | Fish1 v1 同切分 | 0.8139（mask） | 0.8656（mask） | `9cdec47a…` | 待导出 | 未入库（本地 tar） | — | **实验候选**：val +0.0228，待 seed1 复跑 |
| `seg-jiang-copypaste-20261214` | EXP-20261214-02 | 同上 | 0.7828（mask） | 0.8672（mask） | `b6402de2…` | 待导出 | 未入库（本地 tar） | — | 未采纳：val −0.0083 |
| `seg-jiang-adamw-20261214` | EXP-20261214-03 | 同上 | 0.7761（mask） | 0.8586（mask） | `1527ad0c…` | 待导出 | 未入库（本地 tar） | — | 未采纳：val −0.0150 |
| `seg-jiang-mosaic-20261215` | EXP-20261215-01 | Fish1 v1（分组切分） | **0.8117 ± 0.0030**（mask，3 seeds） | 0.8656（mask，seed0） | `9cdec47a…` | `cba2d9b1…` | `training/modules/segmentation/seg-jiang/weights/seg-jiang-mosaic-20261215/`（已入库） | — | **候选**：3 种子确认有效（+0.0222），可部署 |
| `seg-jiang-mosaic-1024-20261217` | EXP-20261217-01 | Fish1 v1 同切分 | 0.7965（mask，best，训练内 val） | 未测 | `1a890527…` | 待导出 | 未入库（本地 tar） | — | 未采纳：负结果（vs mosaic 640 0.8164） |

完整哈希与校验（`cls-exp006-seed0`，2026-12-08 重训并导出）：


- 权重 `best.pt`：`12793828399306d91ffefb205fca22219a87b82e405a4fc436049e510bd1b4ec`（5.2 MB）
- ONNX：`2531059bde555d75b264a96805073b2cc965001e51ed7ac6138f53f7e5dae234`（9,756,225 字节，
  opset 17，输入 `1×3×416×416`，输出 `1×6×3549`，metadata `names={0: live_fish, 1: dead_fish}`）
- 模型卡：`docs/model/model-cards/cls-exp006-seed0.json`（含阈值、哈希、环境）
- 评估：val mAP50-95 0.7093（live 0.6589 / dead 0.7597），test 0.6525（live 0.6403 / dead 0.6647）；
  工作点 dead P 0.9450 / R 0.9347、误报 35（val）

> 说明：EXP-004/005 与 EXP-006 的 seed1/seed2 权重只存在于当时的 Colab 运行内存盘，
> 未保存到任何持久位置。`cls-exp006-seed0` 已在 2026-12-08 重训补齐；seed1/seed2 仍缺，
> 如需要再跑一次约 55 分钟。`model-service` 在其余重下 `health` 全为 `uncertain` 的原因
> 见 `docs/reports/2026-12-05-程鹏炜-活死分类状态核查/`。

## 下一步（解除阻塞）

1. GPU 额度恢复后，用 `cls-006-seed0` 配置重训一次（约 55 分钟），训练结束后**立刻**：
   - `export-model` 导出 ONNX + 模型卡；
   - 把 `best.pt` / `model.onnx` / `model.card.json` / `cls-metrics.json` 上传到共享存储；
   - 回填本表对应行（把「待上传」换成实际路径与完整 sha256）。
2. 三个种子都补齐更好；至少 seed0 一份先让 `model-service` 能联调。
3. 超过 3 个种子的版本才需要重新评估阈值——阈值随权重走，见设计 §6.2。
