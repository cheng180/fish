# `seg_pan` — 水下退化增强支线（潘禹恒）

> **归属**：潘禹恒（`seg` 模块协作身份）
> **性质**：个人实验工作区。**不参与模块契约** —— `api.py` 不引用本目录，`fish_train/` 不 import 这里，
> `training/control/run.py` 也不会加载它。删掉整个 `seg_pan/` 对模块功能零影响。
> **建立日期**：2026-12-08

---

## 0. 一句话

这里装的是 `seg` 模块的一条支线实验：**Fish1 十类分割数据重做去重分组划分 + 水下光度退化增强**，
训练出 E0 / E1 两个对照模型，并把权重按 `model.card.json` 规范入库，供后续「换不同成员的模型来评测」时直接取用。

核心产出：**同一份数据，加了水下退化增强的模型，在同源精度不掉一分的前提下，把浑水条件下的精度从
0.887 拉到 0.954（mask mAP50 +6.65pp），召回从 0.764 拉到 0.916（+15.3pp）。**

---

## 1. 为什么要单开一个文件夹

| | 上游 `segmentation/`（刘浩洋主责） | 本目录 `seg_pan/` |
|---|---|---|
| 定位 | 模块正式实现，对外唯一入口 `api.py` | 个人实验支线，无对外接口 |
| 数据划分 | 源图分组 80/10/10（2278 / 284 / 284） | **去重 + 源图分组**（2277 / 283 / 286），另建三档退化 test |
| 增强 | `AugmentConfig` 的通用 YOLO 增强开关 | **水下光度退化**（离线预生成副本，不改框架） |
| 权重 | `weights/seg-002-fish10/` | `seg_pan/weights/exp22-fish1-*/` |
| 报告 | `docs/model/EXP-NNN-*.md` | `seg_pan/docs/` |

这样分的原因有三条，都不是为了绕开规范：

1. **不碰共享目录**。`configs/` 里已有 `seg-002/003/004` 三个正式编号，`src/` 的 README 明确写了
   「不放通用训练逻辑」。我的训练脚本、评估矩阵脚本属于一次性实验代码，塞进 `src/` 会破坏那条约定。
2. **权重可回滚**。三个 `.pt` 共 19 MB，放在个人子目录里，出问题整体删除即可，不污染模块权重池。
3. **报告与代码同处**。`docs/` 下放详细报告、团队格式工作报告和三张配图，避免代码与结论分居两处后对不上。

> 关于报告位置：团队规范里正式报告应落 `docs/reports/YYYY-MM-DD-姓名-工作内容/`。本次按要求把
> 报告与配图收在 `seg_pan/docs/`（与代码同目录，便于对照）。**如需按规范登记，整体平移即可，内容不用改。**

---

## 2. 与已上传内容的一致性核查

上传前逐项核对过与 `main` 分支 `training/modules/segmentation/` 的关系，**结论：无冲突**。
下面四条是核查依据，第五条是顺手发现的、**我没有改动**的上游小问题。

### 2.1 路径：无任何同名

`main` 分支该目录下现有条目（2026-12-08 核查）：

```
README.md  api.py
configs/{seg-002-fish10-seg, seg-003-fish10-crops, seg-004-fish10-all-aug}.yaml
fish_train/{__init__, config, envinfo, labels, seed}.py + datasets/ + engine/
src/{README.md, __init__.py, make_crop_dataset.py, make_fish10_source.py, prepare_fish12_seg.py}
weights/seg-002-fish10/{best.onnx, best.pt, model.card.json}
```

`seg_pan` 是**全新目录**，与上面任何文件都不重名；我的脚本名（`train_seg.py` / `eval_matrix.py` /
`uw_seg_aug.py` 等）与 `src/` 里的三个 `make_*` / `prepare_*` 也不冲突。**是纯新增，没有覆盖。**

### 2.2 类别表：逐项一致，id 语义可直接对齐

`fish_train/labels.py` 的 `CLASSES` 与我数据集的 10 类**顺序完全相同**：

| id | 上游 `labels.py` | 本目录 `data.yaml` | 中文名 |
|---:|---|---|---|
| 0 | heiyu | 黑鱼 | 黑鱼 |
| 1 | jiyu | 鲫鱼 | 鲫鱼 |
| 2 | lianyu | 鲢鱼 | 鲢鱼 |
| 3 | luofeiyu | 罗非鱼 | 罗非鱼 |
| 4 | luyu | 鲈鱼 | 鲈鱼 |
| 5 | nianyu | 鲶鱼 | 鲶鱼 |
| 6 | qingdaofu | 清道夫 | 清道夫 |
| 7 | xiahuyu | 虾虎鱼 | 虾虎鱼 |
| 8 | yongyu | 鳙鱼 | 鳙鱼 |
| 9 | ziyu | 鲻鱼 | 鲻鱼 |

**唯一差异是显示名用拼音还是中文，类别 id 的语义完全一致** —— 本目录的权重输出的 `classId` 可以
直接按上游 `labels.py` 解读，不需要任何映射表。这一点很重要，是「换模型来测」能成立的前提。

> 补充：`fish_train/datasets/yolo_yaml.py` 是**用 `labels.CLASSES` 自己生成** `names` 的，不读我数据集里
> 的中文 `names`。所以走模块评估时中文名会被规范化成拼音，不影响 id。

### 2.3 增强语义：和上游"明确关闭 bgr"**不是同一件事**

上游 `AugmentConfig` 里只有 `hsv_*` / `degrees` / `mosaic` / `mixup` / `copy_paste` / `erasing` 等通用项，
**没有任何水下相关字段**；并且 `seg-004` 的注释里明确关了 `bgr`，理由是「交换 RGB 通道会破坏颜色分布，
而鱼种判别高度依赖体色」。

我的水下退化**看起来**撞在这条上，实际相反，必须说清楚：

| | 上游关掉的 `bgr` | 本目录的水下退化 |
|---|---|---|
| 作用对象 | **替换**原图颜色 | **新增副本**，原图一张不动 |
| 是否可逆 | 训练时随机、永久丢信息 | 原图与退化图同时在场，分布被**扩增**而非被改写 |
| 目标 | 无目标地改色调 | **对准**实测失分的那一维（浊度→对比度/色偏/散射） |
| 原图精度 | — | 实测 **0.9699 → 0.9699，掉 0.00pp**；召回 +4.32pp |

一句话：**`bgr` 是把自然色彩先验抹掉，我这是把缺的浑水分布补进来。** 前者会让模型"色盲"，
后者让模型"见过脏水"。实测也支持这个区分——如果退化是破坏性的，同源精度不可能一分不掉。

### 2.4 结论层面：与 SEG-004「增强全开无效」互补，不矛盾

`SEG-004`（增强全开 + TTA）的结果落在噪声内，与本目录「+6.65pp」并不冲突，因为**测的不是同一个东西**：

- SEG-004 的评估集是同源 `test`（mask mAP50 已 0.933，接近饱和）⇒ **增益本来就不存在于那个维度**，怎么加都测不出来。
- 本目录额外造了 `T2`（退化 0.6）与 `T3`（退化 1.0，**训练从未见过**）两档评估集 ⇒ 增益才有地方显形。
- 最硬的证据：增益只在 `T3` 上出现（+6.65pp），在 `T1` 上是 **+0.00pp**。若增强带来了普适提升，`T1` 也该涨。

> **方法学结论（建议写进 playbook）**：增强类交付物**必须带上配套的评估集**，只交脚本别人无法验证价值。
> 这条比 +6.65pp 本身更值得留。

### 2.5 顺手发现、**未改动**的上游小不一致

`api.py` 的模块标题写的是 `TITLE = "十二类鱼种实例分割"`，docstring 也还写着"十二类"，但 `README.md`
与 `fish_train/labels.py` 都已是**十类**（去掉了草鱼 3 个实例、鲟鱼 18 个实例）。属于文案未同步，不影响运行。
**这是刘浩洋的文件，我没有动**，留给他或 owner 判断是否顺手改。

---

## 3. 目录结构

```
seg_pan/
├─ README.md                      本文件
├─ configs/
│  └─ exp22-fish1-grouped.yaml    与上游同 schema 的配置，可直接喂 run.py（路径需改）
├─ scripts/
│  ├─ README.md                   每个脚本一句话 + 依赖 + 跑法
│  ├─ uw_operators.py             水下退化算子库（唯一真正可复用的部分）
│  ├─ uw_seg_aug.py               把 train 划分生成退化副本
│  ├─ make_test_uw.py             生成 T2/T3 两档退化 test
│  ├─ audit_fish1.py              Fish1 收包审计（重复/来源/尺寸）
│  ├─ dedupe_and_split.py         去重 + 源图分组划分
│  ├─ train_seg.py                训练入口（直调 ultralytics）
│  ├─ eval_matrix.py              模型 × 测试集评估矩阵
│  ├─ run_demo.py                 实机演示：单图四格对照（E0/E1 × 原图/浑水）
│  └─ demo_stats.py               实机复核：N 张图按 IoU 真匹配算 P/R（独立于 val 口径）
├─ weights/
│  ├─ INDEX.md                    三个模型是什么、能比什么、不能比什么
│  ├─ exp22-fish1-E0-grouped/     {best.pt, model.card.json}
│  ├─ exp22-fish1-E1-grouped-uw06/{best.pt, model.card.json}
│  └─ exp22-fish1-L0-lhy-random/  {best.pt, model.card.json}
└─ docs/
   ├─ 工作报告.md                 团队格式报告（3.2k 字，10 节）
   ├─ EXP-22_水下退化增强收益.md   技术详版（含公式与逐类数字）
   ├─ uw_aug_effect.jpg           主图：三档水体对比
   ├─ fish1_quality.jpg           数据审计图
   └─ fish1_uw_levels.jpg         退化强度可视化
```

---

## 4. 怎么用

### 4.1 选不同成员的模型来评测（本目录的主要用途）

`weights/` 下每个子目录都带 `model.card.json`，schema 与上游 `weights/seg-002-fish10/model.card.json`
**完全一致**。所以可以用一条命令列出所有成员的模型：

```bash
# 在仓库根目录
ls training/modules/segmentation/**/weights/*/model.card.json
```

三个模型的关键区别（详见 `weights/INDEX.md`）：

| 模型 | 训练数据 | 训练集大小 | 用途 |
|---|---|---:|---|
| `exp22-fish1-E0-grouped` | 去重分组划分，原图 | 2277 | **基线**（无增强） |
| `exp22-fish1-E1-grouped-uw06` | 同上 + 退化 0.6 副本 | 4554 | **推荐用于浑水场景** |
| `exp22-fish1-L0-lhy-random` | 随机切分复现上游 | 2278 | 仅用于核对上游数字 |

**A. 走模块统一入口**（与 SEG-002 同一套评估口径，`box`/`mask` 双块，输出 eval-2.0 JSON）：

```bash
python training/control/run.py --module seg --action evaluate \
  --weights training/modules/segmentation/seg_pan/weights/exp22-fish1-E1-grouped-uw06/best.pt \
  --config training/modules/segmentation/seg_pan/configs/exp22-fish1-grouped.yaml \
  --override data.root=<你的数据集目录> --split test
```

注意 `data.root` 必须指到一个**含 `data.yaml`** 的目录；`configs/exp22-fish1-grouped.yaml` 里的路径是占位值。

**B. 直接调 ultralytics**（最快，不经过模块，适合临时对比）：

```python
from ultralytics import YOLO
m = YOLO("training/modules/segmentation/seg_pan/weights/exp22-fish1-E1-grouped-uw06/best.pt")
r = m.val(data="<数据集>/data.yaml", split="test", imgsz=640, conf=0.001, iou=0.6)
print(r.seg.map50, r.seg.map)   # mask mAP50 / mask mAP50-95
```

**C. 想跑「浑水」那一档**：先用 `scripts/make_test_uw.py` 把任意 test 切分生成退化副本，
再用同一批权重评一遍。这就是 `T2`/`T3` 的由来。

### 4.2 复现训练

```bash
# 1) 审计原始包（可选，确认数据没坏）
python scripts/audit_fish1.py

# 2) 去重 + 源图分组划分
python scripts/dedupe_and_split.py --src <Fish1原始train目录> --out <输出目录>

# 3) 基线 E0（不加增强）
python scripts/train_seg.py --data <划分目录>/data.yaml --name E0-grouped --epochs 50 --batch 16

# 4) 造退化副本，再训 E1
python scripts/uw_seg_aug.py  --src <划分目录> --out <退化数据目录> --strength 0.6
python scripts/train_seg.py   --data <退化数据目录>/data.yaml --name E1-grouped-uw06 --epochs 50 --batch 16

# 5) 评估矩阵（模型 × 测试集）
python scripts/eval_matrix.py --models E0-grouped=<E0 best.pt> E1-uw06=<E1 best.pt> \
    --tests T1_clean T2_uw06 T3_uw10
```

各脚本首行的 docstring 里有完整参数说明；**所有默认路径是 `D:/fish_data/...`，换机器必须改**
（或用命令行参数覆盖）。

### 4.3 实机复核（拿到权重后自证，不依赖别人给的数字）

```bash
# 单图四格面板：同一张图，E0/E1 × 原图/退化1.0，直接看出差别
python scripts/run_demo.py --img <test图.jpg> \
  --e0 weights/exp22-fish1-E0-grouped/best.pt \
  --e1 weights/exp22-fish1-E1-grouped-uw06/best.pt --conf 0.25

# 60 张图聚合：自己解析 GT 多边形→外接框→贪心 IoU 匹配，不走 ultralytics 的 val
python scripts/demo_stats.py --n 60 --conf 0.25
```

实测结果（2026-12-08，60 张 test 图，conf≥0.25，IoU≥0.5，只比同类）：

| 水体 | 指标 | E0 无增强 | E1 +退化 | 差 |
|---|---|---:|---:|---|
| T1 原图 | 召回 | 0.952 | 0.968 | +1.6pp |
| T1 原图 | 精度 | 0.952 | 0.968 | +1.6pp |
| T3 退化1.0 | 召回 | 0.492 | **0.683** | **+19.0pp** |
| T3 退化1.0 | 精度 | 0.449 | **0.632** | **+18.3pp** |

**这条复核的意义**：它用完全独立的口径（自写匹配 + 部署常用阈值 0.25）重跑了一遍，
方向与评估矩阵一致，且幅度更大 —— 说明前面的 mAP 结论不是靠 `conf=0.001` 这种宽松阈值撑出来的。
图见 `docs/demo_stats.jpg` 与 `docs/demo_e0_vs_e1.jpg`。

> 注意：这是 **60 张子集**、**单 seed**、**单档退化强度**，只能说明"能跑通且方向一致"，不能替代完整评估。

### 4.4 只要退化算子

`scripts/uw_operators.py` 是自包含的（只依赖 numpy + PIL），三个公开函数：

```python
import numpy as np
from uw_operators import sample_params, apply, describe

rng    = np.random.default_rng(20261208)
params = sample_params(rng, strength=0.6)   # 强度 0~1
img2   = apply(img, params)                 # img: HxWx3 uint8
print(describe(params))                     # 本次抽到的参数（可复现、可记录）
```

它实现了 Jaffe–McGlamey 简化模型 `I = J·e^(−βd) + B·(1−e^(−βd))`，外加色偏、散射、
景深模糊、低照度噪声几项，`strength ∈ [0,1]` 统一线性插值。**labels 不需要改**（纯光度变换，不动几何与掩码）。
`describe()` 返回该次抽样的全部参数，便于在报告里写清"用的到底是哪一档退化"。

---

## 5. 三个模型：能比什么、不能比什么

**能比**：同一划分、同一评估集下，三者互为对照（例如都在 `T3_uw10` 上比，看谁最抗浑水）。

**不能比 —— 三条硬禁令**：

1. **不能与上游 `seg-002-fish10` 的 test 0.933 直接比大小。** 测试集不同：上游是源图分组随机切分
   （284 张），本目录是**去重后**分组切分（286 张，剔除了跨划分重复）。换了尺子，数字不可通约。
2. **不能跨 `T1`/`T2`/`T3` 横向比较模型强弱。** `T3` 是训练从未见过的强度，`T2` E1 见过、
   E0 没见过 —— 这是设计使然，不是模型差异。
3. **不能把 `T3` 上的 +6.65pp 说成「解决了真实水下」。** `T3` 是合成退化，鱼体轮廓始终清晰可辨。
   真实浑水里鱼退化成 20–40px 剪影时（EXP-20 实测），这套增强**救不回来**。

`L0-lhy-random` 的存在只为第四条：它复现上游随机切分（0.9452 vs 上游 0.933，差 1.2pp，落在同源重复泄漏的
可解释范围内），用来证明「我的训练流程没跑偏」。**它不是候选模型。**

---

## 6. 核心结论（六行）

1. **同源零代价**：`T1` mask mAP50 `0.9699 → 0.9699`，掉 `0.00pp`；召回反而 `0.9132 → 0.9564`（+4.32pp）。
2. **跨域大幅改善**：`T3`（训练未见强度）mask mAP50 `0.8874 → 0.9539`（**+6.65pp**），
   更严的 mAP50-95 `0.7747 → 0.8851`（**+11.04pp**），召回 `0.7637 → 0.9164`（**+15.27pp**）。
3. **掉点被压平**：`T1→T3`，E0 掉 8.25pp（召回掉 14.95pp），E1 只掉 **1.60pp**（召回掉 4.00pp）。
4. **增益落在弱类**：`T3` 下鳙鱼 `0.730→0.937`、鲢鱼 `0.779→1.000`、鲈鱼 `0.910→1.000`；
   仅黑鱼（`0.914→0.880`）、清道夫（`0.939→0.909`）小幅回落 —— 是**拉短板上岸**，不是全面变强。
5. **为什么有效**：增强对准了实测失分的那一维。上游 SEG-004「增强全开」无效，不是因为增强强度不够，
   而是同源 test 已饱和、**缺维度**。
6. **附带确认**：上游随机切分存在源图重复泄漏（实测 1.1pp），与 EXP-20 的 99.5% 源图级泄漏结论方向一致。

---

## 7. 边界与未完成

| # | 未完成 / 局限 | 影响 | 状态 |
|---:|---|---|---|
| 1 | **E1b 对照（原图×2，隔离"数据量翻倍"）被中止** | +6.65pp 不能 100% 归给退化多样性。间接证据：若增益来自样本量，`T1` 也该涨，但 `T1` 实测完全持平 | 未决，报告已如实写入「局限 1」 |
| 2 | 退化强度只试了 `0.6` | `0.35` / `1.0` 未做，最优点未知 | 待做 |
| 3 | 单 seed（seed=0） | 无多 seed 方差，`T1` 召回的 +4.32pp 在 ±0.02 噪声边缘，不宜单独引用 | 待做 |
| 4 | **没有真实水下视频/图像** | 合成退化 ≠ 真实水下，全链路验证缺一层 | 阻塞：缺 `3.mp4` 等真实素材 |
| 5 | 只训了 50ep、yolo26n-seg、640 | 未做更大模型 / 更高分辨率的对照 | 未做 |
| 6 | 未导出 ONNX | `weights/` 下只有 `best.pt`，deploy 侧还需 `export` | 需要时 `run.py --action export` |

---

## 8. 数据与许可证

- 源数据：**Fish1 v1**，Roboflow `yolov8-z3vfi/fish1-pv4ki`，**CC BY 4.0**。
- 原始数据与派生的划分/退化副本**均不入库**（体积 + 许可证边界），只入 `manifest` 与脚本。
- 类别体系为本模块自有的十类，与 `det`（十类检测）、`cls`（活死二分类）**互不要求一致**（三套体系解耦，这是上游既定设计）。

---

## 9. 有问题找谁

- 本目录内容、复现问题：**潘禹恒**
- `seg` 模块契约、类别表、`weights/` 池规范：**刘浩洋**
- 合并与目录归属争议：仓库 owner
