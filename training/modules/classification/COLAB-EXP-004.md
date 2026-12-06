# 在 Colab 上跑 EXP-004（陪跑手册）

目标：在 Colab GPU 上按「桶号 + 日期」整组划分跑一次二分类训练，产出
`cls-eval/` 五件套与权重哈希，回填 `docs/model/EXP-004-ras-mortdb-grouped.md`。

规则：**每个 Cell 的预期输出对不上就停下**，把输出贴回给负责人；不要在报错后继续往下点。
整份手册对应一个 10 epoch、416 输入的基线，T4 上预计 25–40 分钟训练 + 2 分钟评估。


> **数据源备选（2026-12-06）**：Zenodo 出现 504/403 期间，可直接用上游 GitHub 仓库的
> 同一份导出：
>
> ```bash
> git clone --depth 1 --filter=blob:none --sparse https://github.com/PA-RRanjan/RAS-MortDB.git /content/ras_src
> cd /content/ras_src && git sparse-checkout set dataset
> ```
>
> 然后 `build-grouped --source /content/ras_src`。实测 train 2800/2800、valid 400/400、
> test 200/200，框数 12735（Dead 5273 / Live 7462）与 Zenodo 包一致。
> 注意标签是 `0=Dead / 1=Live`，`build-grouped` 默认会重映射成团队口径。

## Cell 0：确认 GPU 运行时

```python
!nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv
import sys, platform
print(sys.version)
print(platform.platform())
```

预期：`Tesla T4`、约 `15360 MiB`。**没有 GPU 就换运行时（Runtime → Change runtime type → T4 GPU）**，
CPU 跑出来的是 smoke，不能写进实验记录。

## Cell 1：拿代码（二选一）

1A 已推送分支（推荐）：

```python
%cd /content
!git clone -b train/cls-eval-pipeline https://github.com/<你的账号>/fish.git
%cd /content/fish
!git log --oneline -1
```

1B 没有推送时，用仓库快照 zip 上传（**不要**直接把整个工作区目录压成包）：

```python
from google.colab import files
uploaded = files.upload()          # 选 fish-cls-eval-pipeline.zip（约 6 MB）
!rm -rf /content/fish && mkdir -p /content/fish
!unzip -q /content/fish-cls-eval-pipeline.zip -d /content/fish
%cd /content/fish
!ls
!ls training/modules/classification/COLAB-EXP-004.md
```

打包正确姿势（在仓库根执行，产物顶层就是 `training/`、`docs/`）：

```bash
git -C fish archive --format=zip -o fish-cls-eval-pipeline.zip HEAD
```

常见坑：

| 现象 | 原因 | 处理 |
|---|---|---|
| `/content/fish/fish/training` | 压了整个工作区目录 | 重新打包，顶层必须是 `training/` |
| 包里有 `runs/`、`training/data/`、`.git/` | 直接压了工作区 | 用 `git archive`，或打包时排除这些目录 |
| 解压后缺 `COLAB-EXP-004.md` | 用了旧快照 | 重新导出当前分支 HEAD 的 zip |

zip 里没有 `.git`，所以 `git log` 会失败（手册里的命令带 fallback，不影响训练）；
但 PR 评审仍以**推送后的分支**为准，快照只用来先跑实验。

预期：能看到 `training/`、`docs/`、`README.md`；`git log` 显示 `fix(cls): derive report dir ...` 或更新。

## Cell 2：装依赖

```python
!pip -q install "ultralytics>=8.4.200" pyyaml pillow numpy
import ultralytics, torch
print("ultralytics", ultralytics.__version__, "| torch", torch.__version__, "| cuda", torch.cuda.is_available())
```

预期：`cuda True`，`ultralytics 8.4.x`。Colab 自带 CUDA 版 torch，`pip` 不会降级它；
如果出现 `cuda False`，回 Cell 0 检查运行时。

## Cell 3：下载数据并校验

```python
!mkdir -p /content/data /content/fish/data
!curl -L --retry 3 -o /content/data-ras-mortdb.zip \
  "https://zenodo.org/api/records/21829219/files/PA-RRanjan/RAS-MortDB-v1.1.0.zip/content"
!md5sum /content/data-ras-mortdb.zip
!ls -lh /content/data-ras-mortdb.zip
```

预期：`785791682` 字节、md5 `69c5da1caf67bcdf56b468a2bdadbdc1`。
**md5 不对就不要继续**（Zenodo 断流会给出半截文件）。

## Cell 4：解压

```python
!apt-get -qq install -y unzip > /dev/null
!mkdir -p /content/data/RAS-MortDB-v1.1.0        # 没有这行 unzip 会报 cannot create extraction directory
!unzip -q /content/data-ras-mortdb.zip -d /content/data/RAS-MortDB-v1.1.0
!ls -lh /content/data/RAS-MortDB-v1.1.0
!find /content/data/RAS-MortDB-v1.1.0 -maxdepth 2 -type d | head -20
```

预期：能看到 `dataset/`、`weights/`、`README.md` 等；`dataset` 下有 `train valid test`。

**检查点**：`find` 会暴露 Zenodo 包是否多套了一层目录（例如 `PA-RRanjan/`）。
Cell 5 的 `--source` 必须指向**包含 `dataset/` 的那个目录**，不是固定路径。

## Cell 5：按「桶号 + 日期」整组重划分

```python
%cd /content/fish/training
!python -m modules.classification.src.cli build-grouped \
  --source /content/data/RAS-MortDB-v1.1.0 \
  --out /content/fish/data/ras-mortdb-grouped \
  --link copy
```

预期（关键字段）：

```text
"totalImages": 3400,
"totalGroups": 52,
"imagesPerSplit": {"train": ~2380, "val": ~510, "test": ~510},
"leakage": {"clean": true, ...}
```

检查点：`train+val+test` 必须等于 3400，组数必须 52，`leakage.clean` 必须 `true`。
若组数不是 52：组键正则和文件命名不匹配，停下来贴输出。

## Cell 6：训练前自检（会拦住绝大多数坑）

```python
%cd /content/fish/training
!python -m modules.classification.src.cli preflight \
  --data /content/fish/data/ras-mortdb-grouped/data.yaml \
  --config modules/classification/configs/cls-004-ras-mortdb-grouped.yaml
```

预期最后一行：`PREFLIGHT OK | errors=0 warnings=...`；`checks.groups.count = 52`、
`checks.leakage.clean = true`、`checks.env.cudaAvailable = true`。

出现 `PREFLIGHT FAILED` 时按 `errors` 修，不要带着 error 开始训练。常见：

| errors / warnings | 含义 | 处理 |
|---|---|---|
| `torch 不可用` | 没装或装坏 | 回 Cell 2 |
| `CUDA 不可用` | 运行时是 CPU | 回 Cell 0 换 GPU 运行时 |
| `data.root 不存在` | 划分没建到配置路径 | 回 Cell 5，`--out` 必须与配置一致 |
| `组键或源图键跨集合泄漏` | 划分有 bug | 停下来贴 manifest，**不要训练** |
| `组数 ... 预期 52` | 文件名规则不符 | 贴输出确认数据版本 |

## Cell 7：训练（EXP-004 唯一变量 = 划分）

```python
%cd /content/fish/training
!python control/run.py --module cls --action train \
  --config modules/classification/configs/cls-004-ras-mortdb-grouped.yaml
```

预期：最后打印 `summary.json` 一类的 JSON，含 `bestWeights`、`bestWeightsSha256`、
`finalEpoch`；`runs/exp-004-ras-mortdb-grouped/` 里有 `config.yaml`、`env.json`、
`results.csv`、`metrics.jsonl`、`summary.json`。

检查点：把 `bestWeightsSha256` 和最后一个 epoch 的 `metrics/mAP50(B)` 贴回。
若 OOM：`--override train.batch=2`（并记录为「batch 与基线不同」，实验记录里要写明）。
若超时：`runs/` 在内存盘，先 Cell 9 打包再断开。

## Cell 8：评估 + 完整报告

```python
%cd /content/fish/training
!python control/run.py --module cls --action evaluate \
  --config modules/classification/configs/cls-004-ras-mortdb-grouped.yaml \
  --weights runs/exp-004-ras-mortdb-grouped/weights/best.pt \
  --split val
```

预期：输出里 `cls.schemaVersion = cls-eval-1.0`，`paths` 指向
`runs/exp-004-ras-mortdb-grouped-val/cls-eval/` 下五份文件；
`cls.operatingPoint.feasible` 与阈值应出现在输出里。

检查点：贴 `cls.operatingPoint`（threshold/feasible）、`cls.counts`、`cls.deadFish`。

## Cell 9：打包含报告与权重哈希

```python
%cd /content/fish/training
!cat runs/exp-004-ras-mortdb-grouped-val/cls-eval/cls-report.md | head -60
!cd runs/exp-004-ras-mortdb-grouped-val/cls-eval && \
  zip -q /content/cls-eval.zip cls-metrics.json cls-report.md cls-curves.png cls-strata.png cls-records.jsonl
!ls -lh /content/cls-eval.zip
```

把 `cls-eval.zip`（含 `split-manifest.json`、`summary.json`、`results.csv`）下载回本机，
放到 `docs/reports/<日期>-姜瀚镇-EXP-004-训练/` 之外的本地目录（**产物不入库**，只回填数字与哈希）。

**必须带上 `split-manifest.json`**：它记录 52 组→划分的映射、每划分图像/空标注数、两道泄漏检查
和 `groupManifestSha256`。少了它，实验记录里的「划分可复现」就只剩一句口头承诺。

## 回填清单（负责人执行）

1. `docs/model/EXP-004-ras-mortdb-grouped.md` §3 回填各划分图像/框数（来自 `split-manifest.json`）。
2. §5 回填：mAP、类别级 P/R/F1、死鱼四项计数、工作点、`mortality` 分层、权重 SHA256、
   报告路径。
3. §6 结论：与 EXP-001 的差值、是否支持「官方划分高估」的假设。
4. 工作报告追加一段「EXP-004 已跑」并把状态从「未运行」改为「已运行」。
5. 若指标明显异常（例如 dead_fish recall 很低），先查工作点是否 `feasible=false`，
   再查分层样本量，不要直接改结论。


## 附：跑 EXP-005（40 epoch）时只需改三处

数据、划分、自检、打包流程与上面完全一样，只换配置和权重路径：

```python
%cd /content/fish/training
CONFIG = "modules/classification/configs/cls-005-ras-mortdb-grouped-40ep.yaml"

!python control/run.py --module cls --action train --config {CONFIG}
!python control/run.py --module cls --action evaluate --config {CONFIG} \
  --weights runs/exp-005-ras-mortdb-grouped-40ep/weights/best.pt --split val
!python control/run.py --module cls --action evaluate --config {CONFIG} \
  --weights runs/exp-005-ras-mortdb-grouped-40ep/weights/best.pt --split test
```

差异点只有两个：`epochs=40`（T4 约 50–55 分钟）、输出目录换成
`runs/exp-005-ras-mortdb-grouped-40ep*`。**不要重建划分**，直接用 EXP-004 那份
（`groupManifestSha256` 必须是 `42ce4c41…92fcad`，用 `check-leakage` 复核一次即可）。
