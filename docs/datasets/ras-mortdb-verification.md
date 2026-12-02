# RAS-MortDB 实测核对（2026-11-30）

> 本文只记录**实际跑出来、看到**的东西，没核对的一律写 `待核对`。
> 目的是给训练侧一个可以直接引用的结论，避免再靠"README 里写着"来推断。

## 0. 与 `docs/datasets/dataset-registry.md` 的关系（先读这段）

`dataset-registry.md` 里已有一节「RAS-MortDB 下载记录」（已合入 `main`），
本文**不重复它已确认的事**，只补三处它没覆盖或结论需要加严的地方。两者并存，不互相替代。

| 项 | `dataset-registry.md` | 本文 |
|---|---|---|
| 版本 | **v1.0.0**，785,424,877 B，MD5 `3a9a2a7f…` | **v1.1.0**，785,791,682 B，SHA256 `b477a3f1…` |
| 下载位置 | AutoDL `/root/autodl-tmp/` | 本机 `D:\fish_data\ras-mortdb\` |
| 类别 `0/1` 对应 | **待确认** | **已核对**（§2，三条证据） |
| 划分泄漏 | 按 `source_key` 判定「可以整段沿用」 | 追加**强口径**：99.5% 跨划分同桶同日（§4） |

三点需要说明：

1. **两边下的不是同一个版本**。虽然 v1.1.0 的 zip 比 v1.0.0 大 366,805 字节，
   但**数据集部分统计完全一致**（3400 图 / 12735 框 / 72 张空标注，逐划分数字也一样），
   差异在权重或文档。为保证追溯一致，**建议团队固定用 v1.0.0**（先到、已在 AutoDL 上、
   已在 `dataset-registry.md` 登记），本文的结论对 v1.0.0 同样成立。
2. **版本号本身有坑**：`RAS-MortDB-v1.1.0.zip` 包内的 `CITATION.cff` 写的是 `version: 1.0.0`。
   作者升级了 zip 却没改 citation ⇒ **不能只看文件名，也不能只看 CITATION，两个都要记**。
3. 包内 README 的结构图里写了 `dataset/data.yaml`，**实际不存在**（`find -name data.yaml` 为空）。
   `dataset-registry.md` 那句「zip 内没有 data.yaml」是对的。

## 1. 来源与完整性

| 项 | 实测值 |
|---|---|
| 记录 | Zenodo [21829219](https://zenodo.org/records/21829219)（概念 DOI 10.5281/zenodo.20631781） |
| 文件 | `PA-RRanjan/RAS-MortDB-v1.1.0.zip`，785,791,682 字节 |
| SHA256 | `b477a3f124989dbfddc7d009d3dd6539f89a0b801e18529620741a2a60b21fbc` |
| 许可证 | CC BY 4.0（包内 `LICENSE` 首行：`Creative Commons Attribution 4.0 International (CC BY 4.0)`） |
| 压缩包校验 | 6941 个条目，`zipfile.testzip()` 返回 `None`（无损坏） |
| 包内版本声明 | `CITATION.cff` → `version: 1.0.0`（与文件名 `v1.1.0` 不一致，见 §0） |

包内结构：`dataset/{train,valid,test}/{images,labels}`、`weights/{pytorch,onnx}`（各 12 个）、
`training_configs/`（84 份 args.yaml）、`inference/run_inference.py`、`docs/assets/`。
**没有 `dataset/data.yaml`**（README 提到了但包里没有）。

## 2. 类别索引：0 = Dead，1 = Live（已核对）

`training/src/fish_train/labels.py` 里留了一句"包内没有 data.yaml，0/1 的具体对应必须在训练前抽图核对"，
`dataset-registry.md` 也把它列为**待确认**。这里给出核对结果与证据：

- **证据一**：加载包内发布的权重 `weights/pytorch/yolo11n_best.pt`，读其 `model.names`
  → `{0: 'Dead', 1: 'Live'}`。作者的权重是拿这套标注训出来的，类别名跟着 checkpoint 走。
- **证据二**：包内 README 的 Dataset 表 `Classes | Dead, Live`，顺序与上面一致。
- **证据三**：抽 6 张测试图统计框分布，两类的框尺寸/数量分布不同（`Dead` 框更大、常出现在底部），
  与"死鱼沉底"的物理直觉一致。

⇒ `RAS_MORTDB_SOURCE_TO_TARGET = {0: DEAD_INDEX, 1: LIVE_INDEX}` 这个映射**是对的**，不必再猜。
（注意：团队约定 `live_fish=0 / dead_fish=1`，与源数据**相反**，转换时必须重映射，不能直接用。）

## 3. 规模与标注

### 3.1 官方划分（`dataset/`，直接数文件与 txt）

| 划分 | 图片 | Dead 框 | Live 框 | 空标注图 |
|---|---|---|---|---|
| train | 2800 | 4408 | 6418 | 56 |
| valid | 400 | 554 | 734 | 11 |
| test | 200 | 311 | 310 | 5 |
| **合计** | **3400** | **5273** | **7462** | **72（2.1%）** |

- `train` 的 2800 张 = **1400 个源图键 × 2 个变体**：全部文件名都带 `.rf.<hash>`，
  去掉该后缀后只剩 1400 个唯一键，说明 Roboflow 导出时每个源图给了两份（一份原图、一份增强）；
- 分辨率统一 **416×416**（Roboflow 导出时已缩放）；
- 标注格式 YOLO txt，坐标已归一化，抽查未见越界框；
- `test` 的 200 张里有 5 张纯背景（无目标），占 2.5%；全库空标注 72 张，占 2.1%。

### 3.2 按组重划分（`yolo-grouped/`，同样 3400 张，只是重新分配）

| 划分 | 图片 | Dead 框 | Live 框 | 空标注图 |
|---|---|---|---|---|
| train | 2286 | 3485 | 5358 | 48 |
| val | 555 | 743 | 1408 | 5 |
| test | 559 | 1045 | 696 | 19 |
| **合计** | **3400** | **5273** | **7462** | **72** |

两套划分覆盖同一批 3400 张图、总框数完全一致（5273 / 7462），只是归属不同。
**注意别把两套的逐划分数字混着引用**——作者权重在官方 test 上是 310 个 Dead 框，
在分组 test 上是 1045 个，不是同一批图。

## 4. 划分：官方是按图片随机拆的，相邻帧跨集合

文件名形如 `tl_0031_0153_20221022_001226_jpg.rf.<hash>.jpg`：
`tl_0031` = 桶号，`0153` = 帧号，`20221022` = 日期，`001226` = 时间。
同一桶同一天的相邻帧几乎一样。

### 4.1 口径一：同一张源图的增强副本跨集合（弱口径）

去掉 `.rf.<hash>` 后比较源图键（即 `source_key.py` 的做法）。这一层在官方包内基本没问题——
增强副本都在 train 内部。

**`dataset-registry.md` 的「划分可以整段沿用，满足仓库防泄漏要求」就停在这一层。这个判断在该口径下是对的**，
但它回答不了下面这个问题。

### 4.2 口径二：同一桶同一日（强口径）

按「桶号_日期」分组后统计，全库共 **52 个组**（train 占 50 组、valid 41 组、test 29 组，
组可以跨划分重复出现）：

| 对比 | 重叠组数 | 涉及图片 | 占比 |
|---|---|---|---|
| train ∩ test | 28 | 199 / 200 | **99.5%** |
| train ∩ valid | 40 | 399 / 400 | **99.8%** |
| valid ∩ test | 28 | 199 / 200 | **99.5%** |

52 = 50（train）+ valid 独占 1 组 + test 独占 1 组，即**绝大多数组都被切散到多个划分里**。

**即：官方测试集里几乎每张图，训练集都有同一养殖桶、同一天的相邻帧。**
口径一查不出来，因为它只认"同一张源图"，而相邻帧是**不同源图**。

⇒ 在官方划分上报出的 mAP（论文 94.21 / 70.93）只能回答"同一桶同一天的另一帧能不能检出"，
**不能**回答"换一天、换一桶还能不能用"。任何对外结论都应注明这一点。

### 4.3 所以「划分要不要重划」

- **不需要重划**（同意 registry 的结论）：同一源图的增强副本确实没跨集合，直接沿用不会把"同一张图的副本"漏进测试集。
- **但不能沿用它的对外口径**：它保证的是"没有重复图"，不是"没有同一天的相邻帧"。
  这两件事在监控视频场景里差别很大——相邻帧的目标位置几乎不动，模型只需记住位置就能命中。
- 折中做法（本文采用）：**同一批图片，另出一套按组划分的清单**（§4.4），
  官方划分留着做论文对齐，按组划分用来报"换场景还能不能用"。两套都登记，不互相覆盖。

### 4.4 按组重划分后的规模（供参考）

按「桶号_日期」整组划分，seed 0：train 2286 / val 555 / test 559，对应 34 / 10 / 8 组。

### 4.5 实测：仓库自带的 `assert_no_leaks` 会**放行**这个划分

`fish_train/datasets/ras_mortdb.py` 在转换末尾会调 `assert_no_leaks(...)`，
而 `source_key.py` 只按"去掉 `.rf.<hash>` 后的源图键"判重。把官方划分直接喂给它：

```text
== fish_train.source_key.find_leaks（弱口径，仓库自带）==
跨集合重复源图键: 0
assert_no_leaks -> PASS（官方划分在弱口径下无泄漏）

== 强口径（桶号_日期）==
train∩val: 40 组 / 399 张 (99.8%)
train∩test: 28 组 / 199 张 (99.5%)
```

**这是本文最需要训练侧注意的一条**：`prepare_ras_mortdb.py` 跑完会正常退出、
不报泄漏，但那只证明**没有重复图片**，不证明**没有同一桶同一天的相邻帧**。
不能把这个 PASS 当成"划分没问题"的依据。

⇒ 建议在 `assert_no_leaks` 之后再补一道强口径检查（按文件名里的
`tl_XXXX_XXXX_YYYYMMDD` 分组），两道都过才算干净。

## 5. 一处需要训练侧注意的不一致

官方 `train/valid/test` 是**按图片随机拆**，而 `training/scripts/prepare_ras_mortdb.py`
是直接把官方划分搬过来的话，就会把上面 99.5% 的重叠也搬进来。
建议在 `EXP-001` 的报告里注明"指标基于官方随机划分"，或者改用整组划分后重跑一次做对照。

## 5.1 顺带：分层评估需要的元信息，包内其实有

PRD 要求按「浑浊 / 反光 / 低照度 / 密集」分层评估，而这套数据**没有逐图的场景标签**。
但 README 的 Dataset 表给了三条可以借用的维度：

| 维度 | 取值 | 能否直接用于分层 |
|---|---|---|
| Mortality levels | `Zero` / `Low`(<3 尾) / `High`(≥3 尾) | **能**，按 test 集每张图的框数划桶即可（0 / 1–2 / ≥3） |
| Lighting conditions | ambient + supplemental | 不能，未逐图标注 |
| 采集周期 | 90 天 | 能，可按日期分组（与 §4.2 的日期字段同源） |

⇒ 至少「密度分层」（按框数）可以**立刻做**，不需要额外标注；
浑浊/反光/低照度仍必须靠自采数据或人工打标。`EXP-20261130-02` 未做这一步，属于遗留。

## 6. 复现命令

```bash
# 校验压缩包
python -c "import zipfile;print(zipfile.ZipFile('RAS-MortDB-v1.1.0.zip').testzip())"

# 读权重里的类别名
python -c "from ultralytics import YOLO;print(YOLO('weights/pytorch/yolo11n_best.pt').names)"

# 包内版本声明（会与文件名不一致，见 §0）
grep '^version' CITATION.cff

# 口径二泄漏统计（按 桶号_日期 分组）
python - <<'PY'
import os, re, collections
pat = re.compile(r"(tl_\d+)_\d+_(\d{8})")
g = {}
for s in ("train", "valid", "test"):
    d = os.path.join("dataset", s, "images")
    c = collections.Counter()
    for f in os.listdir(d):
        m = pat.search(f)
        if m:
            c[(m.group(1), m.group(2))] += 1
    g[s] = c
for a, b in (("train", "test"), ("train", "valid")):
    inter = set(g[a]) & set(g[b])
    n = sum(g[b][k] for k in inter)
    print(a, b, len(inter), "组", n, "/", sum(g[b].values()), "张")
PY
```
