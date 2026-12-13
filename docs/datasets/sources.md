# 数据集来源总表

> 本文件只记录**来源、许可、用途和已知限制**，不存放原始数据。  
> 原始数据、切分产物、视频和压缩包一律不进 Git；详细版本记录见 [`dataset-registry.md`](dataset-registry.md)。

## 1. 分割（seg）

### Fish1 v1（十类鱼种实例分割基线，SEG-001/002）

- 页面：<https://universe.roboflow.com/yolov8-z3vfi/fish1-pv4ki>
- 直接下载：<https://universe.roboflow.com/yolov8-z3vfi/fish1-pv4ki/dataset/1/download>
- 许可：**CC BY 4.0**（保留 Roboflow/上游署名）
- 导出：2026-12-07，YOLO26 分割格式
- 规模：2857 张 640×640，3164 个实例，12 类
- 官方只有 train，没有官方 val/test；本项目按源图分组重新切 80/10/10
- 本项目口径：去掉 `caoyu`（3 实例）和 `xunyu`（18 实例），收敛为 10 类
- 用途：`seg-002-fish10` 基线、`seg-jiang` 训练/优化
- 注意：同源测试集分数不代表真实水下场景；报告必须写清限制

十类顺序：

```text
heiyu, jiyu, lianyu, luofeiyu, luyu, nianyu, qingdaofu, xiahuyu, yongyu, ziyu
```

### 10 类分割的派生版本

| 版本 | 来源 | 说明 |
|---|---|---|
| `fish10-source` | Fish1 v1 | 去掉 caoyu/xunyu，重编号 0–9 |
| `fish10-seg` | `fish10-source` | 按源图分组切 80/10/10，`manifest.json` 可复现 |
| `data-001-ras-mortdb-uw` | RAS-MortDB v1.0.0 | 水下退化增强的**分类**派生，不是分割数据；只作对照 |

## 2. 死鱼 / 活死分类（cls）

### RAS-MortDB v1.0.0 / v1.1.0

- 项目页：<https://github.com/PA-RRanjan/RAS-MortDB>
- Zenodo v1.0.0：<https://zenodo.org/records/20631781>
- Zenodo v1.1.0：record `21829219`
- 许可：**CC BY 4.0**，Copyright (c) 2026 Rakesh Ranjan（The Conservation Fund Freshwater Institute）
- 内容：半商业 RAS 场景，416×416，检测框两类 `Dead` / `Live`
- 规模：train 2800 图 / valid 400 / test 200（v1.0.0 包内清单）
- 用途：`cls` 活死二分类、`det` 死鱼检测 baseline
- 注意：源标签 `0=Dead, 1=Live`，团队口径是 `0=live_fish, 1=dead_fish`，必须重映射

### dead_fish_dataset

- 页面：<https://unnc.digitalcommonsdata.com/datasets/2xjxsvctzr/1>
- 许可：页面标注 CC BY 4.0；下载后仍需核对 LICENSE
- 内容：UAV/俯视养殖场死鱼检测，YOLOv8 格式
- 用途：死鱼补充候选/跨域测试，不能和水下数据混成无分层测试集

### pond underwater fish detection

- 页面：<https://data.mendeley.com/datasets/7w45jx35hd/1>
- 许可：Mendeley 页面为准，下载后核对
- 内容：水下池塘、浑浊、遮挡、高密度活鱼
- 用途：水下补充训练/增强，不是死鱼标签

### 自采数据 `fish-farm-self-collected-v0.1`

- 来源：团队实际养殖场视频
- 许可：团队内部，需授权记录
- 用途：最终验证/测试；必须按视频/池塘/拍摄批次切分，禁止相邻帧跨 train/test

## 3. 检测（det）十类鱼种

`det-001-ten-class` / `det-002-ten-class` 由多个公开源合并，类别映射见 `fish_train/labels.py`：

| 来源 | 链接 | 许可/备注 |
|---|---|---|
| TilapiaVision | <https://data.mendeley.com/datasets/bnst7jsdcx/1> | CC BY 4.0 |
| Golden crucian | <https://zenodo.org/records/7410176>、<https://zenodo.org/records/7237529> | CC BY 4.0 |
| SylFishBD | <https://www.kaggle.com/datasets/shakibabsar42/sylfishbd> | CC0 |
| fish-lvore | <https://universe.roboflow.com/cselabfu/fish-lvore/dataset/3> | MIT |
| fish-pytorch | <https://universe.roboflow.com/project-b9wgf/fish-pytorch-sqszj-yd27p/dataset/1> | CC BY 4.0 |
| fish-data | <https://universe.roboflow.com/fish-detection-d7azy/fish-data-cgott/dataset/2> | CC BY 4.0；整源作为跨源 test，不参与训练 |
| roboflow-fish-detection | <https://universe.roboflow.com/personstickball/fish-detection-taxj6/dataset/1> | 页面许可为准 |

十类：tilapia、crucian_carp、common_carp、catfish、mullet、rohu、grass_carp、silver_carp、milkfish、european_perch。

注意：

- `fish-data` 中没有 `crucian_carp` / `common_carp`，这两类无法在跨源 test 评估；
- 类别样本量差异约 105 倍，报告必须按类拆指标；
- 各源许可不同，合并训练/对外展示前逐项核对。

## 4. 水下退化增强

`data-001-ras-mortdb-uw` 是 **RAS-MortDB 的派生版本**，不是新采集数据：

- 来源：RAS-MortDB v1.0.0 官方划分；
- 增强：通道衰减、后向散射、浑浊、暗角、运动模糊、噪声、JPEG；
- 仅 train 生效，val/test 硬链接原图；
- 参数、manifest、逐图 sha256 见 `dataset-registry.md`；
- 用途：`cls` A1 对照实验（EXP-003）。

## 5. 使用规则

1. 每次使用前核对：来源 URL、下载日期、版本、许可证、文件哈希；
2. 原始数据不进 Git；`docs/datasets/dataset-registry.md` 只追加，不覆盖历史；
3. 训练/验证/测试必须按源图/视频/池塘分组，禁止同源泄漏；
4. 报告和模型卡必须写数据集名称、版本、manifest sha256、类别顺序；
5. 对外展示/再分发前确认许可证；CC BY 必须保留署名；
6. 没有来源记录的数据不能进正式训练。
