# 数据集登记表

这里只登记数据集元信息，不存放原始数据、权重或视频。每次使用前核对许可证、下载地址、文件哈希和适用范围。

| 数据集 | 当前用途 | 视角/环境 | 标签 | 许可证/状态 |
|---|---|---|---|---|
| RAS-MortDB | 死鱼检测 baseline（EXP-001） | 半商业 RAS，环境光 + 补光，416×416 | 检测框两类：`Dead` / `Live` | CC BY 4.0，版权 Rakesh Ranjan；**已下载并校验 md5**，见下表 |
| dead_fish_dataset | 死鱼补充候选 | UAV/俯视养殖场景 | 死鱼检测 | 页面标注 CC BY 4.0；待核对文件 |
| pond underwater fish detection | 水下活鱼检测和增强 | 水下池塘、浑浊、遮挡、高密度 | 活鱼框 | Mendeley 页面；待核对文件 |
| fish-farm-self-collected-v0.1 | 最终验证/测试 | 实际养殖场视频 | `LIVE` / `SUSPECTED_DEAD` / `UNCERTAIN` | 团队内部；需授权记录 |

## 登记要求

- 下载日期、版本、URL、文件哈希和本地保存位置。
- 原始样本数、清洗后样本数、类别数、分辨率、视角和场景分布。
- 训练/验证/测试划分规则和防泄漏说明。
- 许可证、署名要求、是否允许二次分发。
- 对本项目的用途：baseline、补充训练、验证、测试或仅参考。

## RAS-MortDB v1.0.0 下载记录

下载与校验时间：2026-11-30。原始数据不进 Git，仓库只保留本记录。

| 项 | 值 |
|---|---|
| 数据集 | RAS-MortDB: RAS Fish Mortality Detection Dataset and Model Weights，v1.0.0 |
| 上游 | <https://github.com/PA-RRanjan/RAS-MortDB>；Zenodo record `20631781` |
| 下载地址 | `https://zenodo.org/api/records/20631781/files/PA-RRanjan/RAS-MortDB-v1.0.0.zip/content` |
| 文件 | `PA-RRanjan/RAS-MortDB-v1.0.0.zip`，785,424,877 字节 |
| MD5 | `3a9a2a7fff2e180275b55ab2c42e20b4`（与 Zenodo 记录一致） |
| 许可证 | CC BY 4.0，Copyright (c) 2026 Rakesh Ranjan（The Conservation Fund Freshwater Institute） |
| 引用 | Ranjan, R. et al. *Does YOLO26 truly offer advantages over its predecessors for Edge-Deployed Object Detection? A Benchmark Case Study in Aquaculture*（同行评审中） |
| 服务器路径 | `/root/autodl-tmp/fish/data/RAS-MortDB-v1.0.0.zip`（750 MB）；解压后 `/root/autodl-tmp/fish/data/ras-mortdb/`（876 MB） |
| 本机备份 | `artifacts/RAS-MortDB-v1.0.0.zip`（工作区，不进 Git） |

包内容（`unzip -l` 实测）：

- `dataset/{train,valid,test}/{images,labels}`：YOLO 格式，`.txt` 每行 `class cx cy w h`（归一化）。
- `weights/pytorch`、`weights/onnx`：12 个 Ultralytics YOLO 架构权重，各 13 个文件。
- `inference/`：示例推理脚本；`README.md`、`CITATION.cff`、`LICENSE`。

样本统计（本次实测，按图像文件与标注文件计数）：

| 集合 | 源图数 | 图像文件 | 标注文件 | 框数 | 空标注文件 | 类别计数 |
|---|---|---|---|---|---|---|
| train | 1400 | 2800 | 2800 | 10826 | 56 | `{1: 6418, 0: 4408}` |
| valid | 400 | 400 | 400 | 1288 | 11 | `{1: 734, 0: 554}` |
| test | 200 | 200 | 200 | 621 | 5 | `{0: 311, 1: 310}` |
| 合计 | 2000 | 3400 | 3400 | 12735 | 72 | `{1: 7152, 0: 5273}` |

要点：

- 服务器上 `md5sum` 复核一致（`3a9a2a7f…`），解压后 `train/valid/test` 图像数为 2800/400/200，与包内清单一致。
- 图像统一 416×416（抽样 80 张确认）；训练时 `model.min_size` 不应超过该值，否则等于放大插值。
- train 的图像文件数是源图的 2 倍，说明原作者在 train 上做了增强副本；valid/test 基本 1:1。
- **划分可以整段沿用**：按文件名去掉 `.rf.<hash>` 增强后缀得到源图键，train/valid/test 三集合的源图键交集为 0，即同一张源图（含其增强副本）不会跨集合出现，满足仓库的防泄漏要求，不需要重新随机划分。
- **待确认**：zip 内没有 `data.yaml`，README 只写 `Classes: Dead, Live`。类别索引 `0`/`1` 与 `Dead`/`Live` 的对应关系尚未核对，训练前要抽几张图可视化确认，不能靠字母序猜。
- 标签到本项目的映射（训练用单类检测）：所有框 `class = "fish"`；`Dead → health=SUSPECTED_DEAD`，`Live → health=LIVE`；`UNCERTAIN` 本次不使用。
- 二次分发：CC BY 4.0 允许，但必须保留署名与许可说明；本项目只在报告和 PR 中引用，不再单独分发原始包。

## data-001-ras-mortdb-uw（RAS-MortDB 的水下退化派生版本）

登记时间：2026-12-01。由 `underwater` 模块的 `build_dataset_version` 物化，
**不是新采集的数据**，只在本机/服务器生成、不进 Git（产物约 65 MB，manifest 另行引用）。

| 项 | 值 |
|---|---|
| 版本号 | `data-001-ras-mortdb-uw` |
| 派生自 | RAS-MortDB v1.0.0 官方划分（见上一节），类别已重映射为团队口径 `0=live_fish / 1=dead_fish` |
| 参数文件 | `training/modules/underwater/configs/data-001-ras-mortdb-uw.yaml` |
| 生成方式 | `underwater.build_dataset_version(source, output, options)`，用法见模块 README「用法（路径 A）」 |
| 退化族 | `underwater-physical`（Jaffe–McGlamey 简化：通道衰减 + 后向散射 + 浑浊 + 暗角 + 运动模糊 + 噪声 + JPEG） |
| 参数 | 强度 `U(0.35, 1.0)` 逐图均匀采样、命中率 `0.80`、种子 `20261201` |
| 生效范围 | **仅 `train`**；`val` / `test` 硬链接原样，逐文件 sha256 与源一致 |
| 许可证 | 继承 RAS-MortDB 的 CC BY 4.0（衍生作品需保留署名） |
| 服务器路径 | `runs/underwater/data-001-ras-mortdb-uw/`（相对 `training/`） |
| 本机路径 | `D:/fish_data/ras-mortdb/yolo-team-uw-001/` |
| 用途 | `cls` 的 A1 对照实验（EXP-003），验证水下物理退化是否提升跨水域鲁棒性 |

实测规模（`manifest.json` 的 `splits`）：

| 集合 | 模式 | 图片 | 其中退化 | 保留原图 | 框数 | 空标签 | 质检问题 |
|---|---|---|---|---|---|---|---|
| train | degrade | 2800 | 2238 | 562 | 10826 | 56 | 0 |
| val | frozen | 400 | 0 | 400 | 1288 | 11 | 0 |
| test | frozen | 200 | 0 | 200 | 621 | 5 | 0 |

要点：

- 类别分布与源数据集一致（train `live_fish` 6418 / `dead_fish` 4408，死鱼占 40.7%），
  退化**没有增删任何一个框**，所以 A0/A1 的差异只可能来自像素分布。
- `val`/`test` 的 `sourceSha256 == outputSha256` 全量成立，是「测试集没被动过」的机器可验证证据。
- 目录内 `MANIFEST.md` 是人读摘要，`manifest.json` 记录每张图实际用到的退化参数，可单张复查；
  两次独立物化的 `outputBytes` 完全一致（64,882,922 B），可复现。
- 引用现有模型时用 `--override data.root=<版本目录>`，不要复制目录后再改内容。

---

## 十类鱼种检测数据集（det-001-ten-class）

| 项 | 内容 |
|---|---|
| 版本 | `fish-ten-class-v1` |
| 用途 | `det` 模块十类鱼种目标检测基线（DET-001） |
| 类别（10） | tilapia 罗非鱼 / crucian_carp 鲫鱼 / common_carp 鲤鱼 / catfish 鲶鱼 / mullet 鲻鱼 / rohu 印度鲮 / grass_carp 草鱼 / silver_carp 鲢鱼 / milkfish 虱目鱼 / european_perch 欧洲河鲈 |
| 来源（7） | TilapiaVision（Mendeley `bnst7jsdcx`，CC BY 4.0）、Golden crucian（Zenodo 7410176 / 7237529，CC BY 4.0）、SylFishBD（Kaggle `shakibabsar42/sylfishbd`，CC0）、fish-lvore（Roboflow `cselabfu/fish-lvore` v3，MIT）、fish-pytorch（Roboflow `project-b9wgf/fish-pytorch-sqszj-yd27p` v1，CC BY 4.0）、fish-data（Roboflow `fish-detection-d7azy/fish-data-cgott` v2，CC BY 4.0）、roboflow-fish-detection（Roboflow `personstickball/fish-detection-taxj6` v1） |
| 标注格式 | YOLO 检测（`class cx cy w h`，归一化） |
| 划分 | 跨源测试集：`fish-data` 整源不参与训练；其余按「来源 + 文件名 50 帧一块」分组，9:1 划 train/val，同组不跨集合 |
| 每类封顶 | 图像上限 5,000（仅罗非鱼触发，其余全量） |
| 实测规模 | train 10,571 图 / val 1,200 图 / test 453 图；框：鲫 15,998、罗非 11,135、鲤 1,614、鲶 1,077、鲻 801、草 633、印度鲮 624、鲢 484、虱目 337、欧洲河鲈 153，合计 33,856 |
| 生成方式 | `training/modules/detection/src/build_ten_class_dataset.py`（只读原始数据，输出到新目录） |
| 标签映射 | `fish_train/labels.py` 的 `SOURCE_LABEL_MAP`；`Black Rohu`、`boal`、`pabda`、`Pangasius`、`Mudfish` 等不在十类内，已丢弃 |
| 已知限制 | `fish-data` 中没有 `crucian_carp` 与 `common_carp` 样本，这两类无法在跨源 test 上评估；类间样本量相差约 105 倍 |
| 服务器路径 | `/root/fish/data/fish-ten-class` |
| 本机路径 | `samples/detect/fish-ten-class/` |

## RAS-MortDB v1.1.0（EXP-004 起的数据源）

登记时间：2026-12-02，2026-12-06 补记上游 GitHub 副本与类名更正。
与 v1.0.0 是同一批图像；v1.1.0 只多了 84 份 `args.yaml` 与 README 性能表。

| 项 | 值 |
|---|---|
| 数据集 | RAS-MortDB v1.1.0（Zenodo record `21829219`，concept `20631780`） |
| Zenodo 包 | 785,791,682 字节，md5 `69c5da1caf67bcdf56b468a2bdadbdc1` |
| 上游 GitHub 副本 | <https://github.com/PA-RRanjan/RAS-MortDB> 的 `dataset/`：train 2800/2800、valid 400/400、test 200/200（图/标签），**与 Zenodo 包同一份 Roboflow 导出**；2026-12-06 Zenodo 故障期间用 `git clone --filter=blob:none --sparse` 取得，实测框数 5273+7462=12735，与 Zenodo 版一致 |
| 许可 | CC BY 4.0，Copyright (c) 2026 Rakesh Ranjan |
| 类别 | 源标签 **`0=Dead`、`1=Live`**，必须重映射为团队 `0=live_fish / 1=dead_fish` |

> ⚠ **2026-12-06 更正**：`build-grouped` 早期版本只复制标签、未做上述重映射，
> EXP-004/005 因此把两类名字对调（总体 mAP 不受影响）。当前实现对
> `source→team` 默认重映射（`--label-map 0:1,1:0`），EXP-006 起生效。

## ras-mortdb-grouped-seed0（按「桶号+日期」整组重划分）

登记时间：2026-12-02。**不是新采集数据**，由 `cls` 的 `src/split_builder.py` 从 v1.1.0 生成，产物不进 Git。

| 项 | 值 |
|---|---|
| 版本号 | `ras-mortdb-grouped-seed0` |
| 派生自 | RAS-MortDB v1.1.0 |
| 组键 | 文件名中的 `tl_XXXX` + `YYYYMMDD`，全库 52 组 |
| 划分策略 | 同组只进一个划分；`seed=0`；按图像数贪心均衡到 7:1.5:1.5 |
| 实测规模 | 52 组；train 2381 / val 511 / test 508 张；框（重映射后）`live_fish` 7462、`dead_fish` 5273；空标注 39 / 19 / 14 |
| `groupManifestSha256` | `42ce4c416ee2c2422923a622b6818b780c6543fa8e5f9a978df71d759792fcad`（同包 + seed 0 必须复现此值） |
| 泄漏检查 | 弱口径（源图键）+ 强口径（组键）均通过 |
| 用途 | `cls` 的 EXP-004/005/006 对照实验 |

说明：数据集版本构建原本归 `underwater` 模块；本版本是 `cls` 为回答「官方划分高估多少」
生成的可复现划分，先登记在此。若数据模块要接管版本管理，迁移 CLI 与登记条目即可。


## 十二类鱼种实例分割数据集（Fish1 v1）

登记时间：2026-12-07。原始数据集不进入 Git；仓库只保留本记录、切分脚本和配置。

| 项 | 值 |
|---|---|
| 版本 | Fish1 v1（Roboflow export 2026-12-07） |
| 用途 | `seg` 十二类鱼种实例分割基线（SEG-001） |
| 上游 | <https://universe.roboflow.com/yolov8-z3vfi/fish1-pv4ki> |
| 许可证 | **CC BY 4.0**（保留 Roboflow/上游署名与许可说明） |
| 本地原始目录 | `D:/deepfish/数据集/Fish1.v1i.yolo26`（只读，不入 Git） |
| 文件 | `data.yaml`、`train/images/`、`train/labels/`；无官方 valid/test |
| 规模 | 2857 张图像 / 2857 个标签 / 3164 个实例；640×640；Roboflow 已 resize/stretch，无额外增强 |
| 标注格式 | YOLO26 实例分割多边形：`class x1 y1 x2 y2 ...`（归一化，每行一个实例） |
| 类别顺序 | `caoyu, heiyu, jiyu, lianyu, luofeiyu, luyu, nianyu, qingdaofu, xiahuyu, xunyu, yongyu, ziyu` |

类别实例数：

| id | 标签 | 中文名 | 实例数 |
|---|---|---|---:|
| 0 | caoyu | 草鱼 | 3 |
| 1 | heiyu | 黑鱼 | 224 |
| 2 | jiyu | 鲫鱼 | 265 |
| 3 | lianyu | 鲢鱼 | 238 |
| 4 | luofeiyu | 罗非鱼 | 364 |
| 5 | luyu | 鲈鱼 | 301 |
| 6 | nianyu | 鲶鱼 | 332 |
| 7 | qingdaofu | 清道夫 | 320 |
| 8 | xiahuyu | 虾虎鱼 | 614 |
| 9 | xunyu | 鲟鱼 | 18 |
| 10 | yongyu | 鳙鱼 | 274 |
| 11 | ziyu | 鲻鱼 | 211 |

派生切分版本（本地生成，不入 Git）：

| 项 | 值 |
|---|---|
| 版本号 | `fish12-seg-v1`（本机临时命名） |
| 生成命令 | `python training/modules/segmentation/src/prepare_fish12_seg.py --source <原始目录> --out runs/seg/data/fish12-seg --overwrite` |
| 切分规则 | 按源图键（去 `.rf.<hash>`）分组；每组按稀有主类分层；80/10/10；分组 <10 的类全部 train |
| seed | 20261207 |
| 本机规模 | train 2289 图 / 2495 实例；val 284 图 / 353 实例；test 284 图 / 316 实例 |
| manifest | `runs/seg/data/fish12-seg/manifest.json`（记录各 split 类别实例数、源 data.yaml sha256、生成时间） |
| 已知限制 | 原始只有 train，自建 val/test 不能冒充官方划分；`caoyu`（3）/`xunyu`（18）实例极少，val/test 无覆盖；类别分布不均衡，报告必须按类别评估 |
| 用途 | `seg` 的 SEG-001 基线；正式训练前必须抽样检查多边形标注质量 |

说明：本数据集来自 Roboflow Universe 的第三方用户项目，本仓库只登记来源和用途，
不提交原始图片/标签/压缩包；对外发布模型或报告时保留 CC BY 4.0 署名与来源链接。

## 十类鱼种实例分割数据集（Fish1 v1，当前 SEG-002 / seg_pan）

登记时间：2026-12-08。此条是当前生效的十类口径；上面的「十二类鱼种实例分割数据集（Fish1 v1）」保留为 SEG-001 历史记录。

| 项 | 值 |
|---|---|
| 版本 | `fish10-seg-v1`（SEG-002 主基线）；`fish10-seg-grouped`（seg_pan 去重分组） |
| 用途 | `seg` 十类训练、SEG-002 基线、潘禹恒 E0/E1 水下退化增强对照；当前部署 `seg-002-fish10` |
| 来源 | Fish1 v1（Roboflow `yolov8-z3vfi/fish1-pv4ki`，CC BY 4.0） |
| 本地原始目录 | `D:/deepfish/数据集/Fish1.v1i.yolo26`（只读，不入 Git） |
| 类别 | 源 12 类去掉 `caoyu`（3 实例）/`xunyu`（18 实例）后重编号为 10 类：`heiyu, jiyu, lianyu, luofeiyu, luyu, nianyu, qingdaofu, xiahuyu, yongyu, ziyu` |
| 规模 | 2,846 图 / 3,143 实例 / 640×640 / YOLO26 分割多边形 |
| SEG-002 切分 | 按源图分组，train 2,278 / val 284 / test 284；test mask mAP50 0.933 / mask mAP50-95 0.871 |
| seg_pan grouped 切分 | 先去重（154 组 / 326 张 / 172 张多余副本），再按源图分组，train 2,277 / val 283 / test 286；不能与 SEG-002 的随机 test 直接横向比较 |
| 泄漏结论 | SEG-002 随机切分 test 约 10.6% 与训练同源；独立口径量化虚高约 1.1pp，SEG-002 的 0.933 基本可信 |
| 生成命令 | `make_fish10_source.py`（12→10）→ `prepare_fish12_seg.py`（切分）；seg_pan 见 `seg_pan/scripts/dedupe_and_split.py` |
| 已知限制 | 数据是网络图/标本照，不是养殖现场；原数据只有 train；合成退化不等于真实浑水；seg_pan 组内样本量翻倍因素未完全排除 |
| 详细报告 | `seg_pan/seg_pan/docs/工作报告.md`、`docs/model/EXP-20261207-01-seg-fish10-baseline.md` |

说明：`seg_pan` 权重已按用户要求入库，带 `model.card.json`；E1 候选只有 `best.pt`，接入 model-service 前需导出 ONNX。原始图片/标签仍不入库。
