# 模型训练交付规范（代码与产物入库）

本规范规定**一次训练完成后要交什么、放在哪里、怎么命名、怎么登记**，
适用于 `training/modules/` 下的 `cls`（活死二分类）、`det`（十类检测）、
`seg`（实例分割，含 `seg-jiang` 个人工作区）。

> **边界**：本规范只覆盖训练侧交付物（代码、配置、指标、模型卡、哈希、登记）。
> 大模型文件存到哪里（对象存储 / 服务器目录 / 分发方式）由**部署侧**决定，
> 不属于训练规范范围，训练侧不记录其地址与凭证。

---

## 1. 交付物清单（每次训练）

| # | 交付物 | 位置 | 说明 |
|---|---|---|---|
| 1 | 训练代码与配置 | Git | 模块代码 + `configs/<exp-id>.yaml` + `experiments/<exp-id>/` 快照 |
| 2 | 训练命令与环境 | Git | `experiments/<exp-id>/train-command.md`、`env.txt` |
| 3 | `best.pt` | Git（小体积）或由部署侧保管 | 训练权重（可继续微调） |
| 4 | `best.onnx` / `<modelId>.onnx` | Git（≤ 20 MB）或由部署侧保管 | 部署权重 |
| 5 | `model.card.json` | Git | 模型卡，字段见 §3 |
| 6 | `metrics-val.json` / `metrics-test.json` | Git | 阈值与指标来源 |
| 7 | `manifest.sha256` | Git（放权重目录） | 产物哈希清单 |
| 8 | 登记表行 | Git | `docs/model/model-registry.md`（§4） |
| 9 | 工作报告 | Git | `docs/reports/YYYY-MM-DD-姓名-工作内容/`（§5） |

---

## 2. Git 仓库内的摆放

### 2.1 代码

```text
training/modules/<module>/
├─ api.py
├─ configs/<exp-id>.yaml
├─ src/
├─ experiments/<exp-id>/        # 配置快照 + 训练命令 + env + 结果摘要
└─ weights/<modelId>/           # 见 2.2
```

同一组对照实验，配置必须能 diff 出唯一变量（如 EXP-006 只差 `run.seed`）。

### 2.2 权重目录

```text
training/modules/<module>/weights/<modelId>/
├─ best.pt
├─ best.onnx            （或 <modelId>.onnx）
├─ model.card.json
├─ manifest.sha256
└─ README.md            # 大小、sha256、实验、类别、指标、用法
```

`modelId` 命名：`<module>-<优化短名>-<YYYYMMDD>`，例如
`seg-jiang-uw-20261220`、`cls-exp006-seed0`。

### 2.3 权重入库的例外

`.gitignore` 默认排除 `*.pt / *.pth / *.onnx / *.engine`。满足全部条件时，经维护者同意可入库：
单文件 < 20 MB、需要长期可下载、有固定配置与数据版本可复现。
入库用 `git add -f`，并在 PR 说明理由。先例：
`training/modules/detection/weights/det-002-ten-class/`、
`training/modules/classification/weights/cls-exp006-seed0/`。

超过 20 MB 或不需要随仓库分发的权重：由部署侧保管，仓库只登记哈希与来源。

---

## 3. 模型卡 `model.card.json`

字段以 `training/modules/segmentation/seg-jiang/model.card.template.json` 为参考，至少包含：

```json
{
  "modelId": "cls-exp006-seed0",
  "displayName": "cls · EXP-006 seed0 · 2026-12-08 · val mAP50-95 0.7093",
  "module": "cls",
  "task": "detect",
  "experiment": "EXP-006",
  "createdAt": "2026-12-08",
  "dataset": {"name": "...", "source": "...", "license": "...", "variant": "...",
              "images": 0, "instances": 0, "split": {"train": 0, "val": 0, "test": 0}},
  "classes": [{"id": 0, "name": "live_fish", "zh": "活鱼"},
              {"id": 1, "name": "dead_fish", "zh": "死鱼"}],
  "input": {"imgsz": 416, "format": "NCHW RGB 0-1"},
  "weights": {
    "pt":   {"file": "best.pt",   "bytes": 0, "sha256": "..."},
    "onnx": {"file": "best.onnx", "bytes": 0, "sha256": "...", "opset": 17}
  },
  "thresholds": {"dead": 0.40, "live": 0.35, "low": 0.10, "source": "...metrics.json"},
  "metrics": {"val": {"box": {"mAP50": 0, "mAP50-95": 0}}, "test": {"box": {"mAP50": 0, "mAP50-95": 0}}},
  "outputContract": {"schemaVersion": "cls-frame-1.0", "task": "detect",
                     "healthStates": ["LIVE", "SUSPECTED_DEAD", "UNCERTAIN"]},
  "limitations": ["..."]
}
```

要求：

- `classes` 顺序**必须**与训练一致，不能按字母序猜；
- `thresholds` 只能来自该权重的 `cls-metrics.json`（`perClassOperatingPoint`）；
- 哈希现算；
- `limitations` 如实写，不得写「效果很好」这类无依据结论；
- `artifactUri` 等存放地址字段**可选**：由部署侧填写，训练侧不维护该类字段。

---

## 4. 登记（训练侧）

在 `docs/model/model-registry.md` 追加一行（只追加、不改写历史）：

```text
| modelId | 实验 | 数据版本 | val | test | weights sha256 | onnx sha256 | 仓库路径 | 阈值 | 状态 |
```

`状态`：`待交付` → `已交付` → `已部署`（由部署侧确认后更新）。
「仓库路径」列写 `training/modules/<module>/weights/<modelId>/`。
没有登记行或模型卡的权重，不得进入部署。

---

## 5. 提交流程

1. 训练前：`preflight` 通过，命令与 env 存档；
2. 训练后：`evaluate` 跑 val + test，产出报告；
3. 导出：`export-model` 生成 ONNX + 模型卡；
4. 打包：按 §2.2 整理权重目录，生成 `manifest.sha256`；
5. 登记：更新 `model-registry.md`；
6. 提交：分支 `train/<module>-<短名>`，Conventional Commits，PR 写清数据版本/指标/阈值/哈希；
7. 报告：`docs/reports/YYYY-MM-DD-姓名-工作内容/`（含证据 PNG，同目录）；
8. 通知接入方：模型卡、仓库路径、输出形状与 NMS/阈值要求；大文件分发由部署侧与训练侧另行约定。

---

## 6. 验收清单

- [ ] 配置与 `experiments/<exp-id>/config.yaml` 一致
- [ ] `preflight` 输出已存档
- [ ] val/test 指标、分类别指标、阈值齐全
- [ ] `model.card.json` 字段完整（§3），哈希一致
- [ ] `manifest.sha256` 与文件一致
- [ ] `model-registry.md` 已追加
- [ ] 工作报告目录含 `工作报告.md` + 证据 PNG
- [ ] 权重入库符合 §2.3（或已说明由部署侧保管）
- [ ] 没有提交数据、凭证、密钥

---

## 7. 现状

| 项 | 状态 |
|---|---|
| `cls-exp006-seed0` | 权重与模型卡在 `training/modules/classification/weights/cls-exp006-seed0/`，登记状态「可部署（待接入）」 |
| `det-002-ten-class` | 权重在 `training/modules/detection/weights/det-002-ten-class/` |
| `seg-jiang` | 个人工作区，基线未开始训练；交付按本规范与 `seg-jiang/README.md` |
| 大文件存放 | **部署侧职责**，不在本规范内 |
