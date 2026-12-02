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

## RAS-MortDB v1.1.0（EXP-004 数据源）

登记时间：2026-12-02。与 v1.0.0 **是同一批图像**，v1.1.0 只多了 84 次训练运行的
`args.yaml` 和 README 里的模型性能表，因此图像/框数统计沿用 v1.0.0（§「RAS-MortDB v1.0.0 下载记录」）。

| 项 | 值 |
|---|---|
| 数据集 | RAS-MortDB v1.1.0（Zenodo record `21829219`，concept `20631780`） |
| 下载地址 | `https://zenodo.org/api/records/21829219/files/PA-RRanjan/RAS-MortDB-v1.1.0.zip/content` |
| 文件 | 785,791,682 字节，md5 `69c5da1caf67bcdf56b468a2bdadbdc1` |
| 许可证 | CC BY 4.0，Copyright (c) 2026 Rakesh Ranjan |
| 与 v1.0.0 的差异 | 新增 84 份 `args.yaml`、README 增加性能表与超参表；图像/标签未变 |
| 用途 | `cls` 的 EXP-004（防泄漏划分）数据源 |

## ras-mortdb-grouped-seed0（按「桶号+日期」整组重划分）

登记时间：2026-12-02。**不是新采集数据**，由 `cls` 模块的
`src/split_builder.py`（CLI：`build-grouped`）从 v1.1.0 生成，产物不进 Git。

| 项 | 值 |
|---|---|
| 版本号 | `ras-mortdb-grouped-seed0` |
| 派生自 | RAS-MortDB v1.1.0 |
| 组键 | 文件名 `tl_0031_0153_20221022_001226_jpg.rf.<hash>.jpg` 中的 `tl_0031` + `20221022`，全库 52 组 |
| 划分策略 | 同一组只进一个划分；`seed=0`；按**图像数**贪心均衡到 7:1.5:1.5 |
| 泄漏检查 | 弱口径（去掉 `.rf.<hash>` 的源图键）与强口径（桶号_日期 组键）都必须跨集合为空 |
| manifest | `<输出目录>/split-manifest.json`：组→划分、每划分图像数、空标注数、两道检查结果、组清单 SHA256 |
| 实测规模（2026-12-02，seed 0） | 52 组；train 2381 / val 511 / test 508 张；框 `live_fish` 5273、`dead_fish` 7462（与全库一致，未丢框）；空标注 39 / 19 / 14 |
| `groupManifestSha256` | `42ce4c416ee2c2422923a622b6818b780c6543fa8e5f9a978df71d759792fcad`（同包 + seed 0 必须复现此值） |
| 用途 | `cls` 做 EXP-004 的防泄漏对照（唯一主要变量 = 划分） |
| 与 `dataset-v0.1-grouped` 的关系 | 两套独立实现，组数与比例相同、组分配可能不同；绝对值不可直接对比 |

说明：数据集版本构建原本归 `underwater` 模块；本版本是 `cls` 为回答「官方划分高估多少」
而生成的可复现划分，先登记在此。若数据模块要接管版本管理，迁移 CLI 与登记条目即可，
原始图像与统计口径不变。
