# underwater/configs（水下数据模块配置）

放**数据版本参数**：一个版本一个文件，命名 `data-NNN-<短名>.yaml`，不原地覆盖已有版本。
版本登记写进 `docs/datasets/dataset-registry.md`（只追加）。

现有：

| 文件 | 版本号 | 说明 |
|---|---|---|
| `data-001-ras-mortdb-uw.yaml` | `data-001-ras-mortdb-uw` | RAS-MortDB 只对 train 施加水下物理退化，val/test 冻结 |

## 字段说明

```yaml
version: data-001-ras-mortdb-uw      # 版本号，写进 manifest
description: ...                     # 可选，人读说明

source:
  root: /root/autodl-tmp/fish/data/ras-mortdb-yolo   # 源数据集目录（含 data.yaml）
  yaml: data.yaml                                    # 相对 root 或绝对路径

output:
  root: runs/underwater/data-001-ras-mortdb-uw       # 输出目录，非空即拒绝写入

splits:
  degrade: [train]                   # 允许施加退化的划分（目前只允许 train）
  frozen: [val, test]                # 原样硬链接、逐文件比对 sha256

degrade:
  family: underwater-physical        # 目前只实现这一族
  strength: [0.35, 1.0]              # 逐图在闭区间内均匀采样
  ratio: 0.8                         # 命中退化概率，其余保留原图
  seed: 20261201                     # 逐图种子的派生基准
  jpeg: true
```

校验是严格的：未知字段、`strength` 不在 `[0,1]` 或 `lo > hi`、`ratio` 越界、
把 `val`/`test` 写进 `degrade`，都会直接抛 `DataVersionError`，不会静默忽略。

```powershell
python training/control/run.py --module underwater --action dry-run
python training/control/run.py --module underwater --action dry-run --override degrade.strength=0.5,0.9
```
