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

## 版本化清单

具体版本、划分数量、哈希与来源状态写在清单文件里，登记表只保留用途和许可结论：

- `docs/datasets/manifests/dataset-v0.1.yaml`：dataset-v0.1 的来源、角色、划分与哈希
- `docs/datasets/manifests/sample-video-v0.1.yaml`：三支固定验收样例
- `docs/datasets/dataset-sources.md`：来源说明书（链接、DOI、许可证证据、下载与校验命令）
- 标注规则见 `docs/datasets/annotation-spec-v0.1.md`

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
