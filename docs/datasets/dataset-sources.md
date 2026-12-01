# 鱼类数据集来源说明书

> 版本：v1.0（2026-12-01）
> 维护：潘禹恒（模型组 · 数据集与 baseline）
> 适用范围：`dataset-v0.1` 清单登记的全部外部来源
>
> **本文只回答一个问题：这些数据是从哪来的、怎么重新拿到、能用到什么程度。**
> 数字均为本机实测（2026-12-01 下载并逐项统计），不抄 README；
> 没核对的写 `待核对`，不写"已确认"。
> 数据集内容本身的核对结论见 [`ras-mortdb-verification.md`](./ras-mortdb-verification.md)，
> 登记字段见 [`manifests/dataset-v0.1.yaml`](./manifests/dataset-v0.1.yaml)。

---

## 1. 来源总表

| # | 数据集 | 角色 | 来源平台 | 许可证 | 规模（实测） | 本地状态 |
|---|---|---|---|---|---|---|
| 1 | RAS-MortDB v1.1.0 | **训练主力** | Zenodo | CC BY 4.0 | 3,400 图 / 12,735 框 | 已下载并校验 |
| 2 | pond underwater | 补充（活鱼、高密度） | Mendeley Data | CC BY 4.0 | 586 图 / 10,607 框 | 已下载并校验 |
| 3 | dead_fish_dataset | 补充（无人机俯拍） | Mendeley Data | CC BY 4.0 | 4,766 图 / 40,044 框 | 已下载并校验 |
| 4 | 自采数据 v0.1 | **验证/测试唯一来源** | 团队自采 | 团队内部 | 0（未拍摄） | **未开始** |

三个公开来源合计 8,752 张图、63,386 个框，够跑 baseline、预训练与跨域对照；
但**没有一家能替代第 4 项**（原因见 §6）。

---

## 2. 来源一：RAS-MortDB（训练主力）

### 2.1 出处

| 项 | 内容 |
|---|---|
| 标题 | RAS-MortDB: Fish Mortality Detection Dataset and Model Weights for Recirculating Aquaculture Systems |
| 作者 | Rakesh Ranjan（The Conservation Fund Freshwater Institute） |
| 发布平台 | Zenodo |
| 记录页 | <https://zenodo.org/records/21829219>（v1.1.0 具体版本） |
| 概念 DOI | `10.5281/zenodo.20631781`（永远指向最新版） |
| 代码仓库 | <https://github.com/PA-RRanjan/RAS-MortDB> |
| 许可证 | CC BY 4.0 |

**许可证证据**（不看页面标注，看包内文件）：解压后 `LICENSE` 首行为
`Creative Commons Attribution 4.0 International (CC BY 4.0)`，
版权方 `Copyright (c) 2026 The Conservation Fund`，与页面一致。

### 2.2 获取方式

```bash
# 下载（v1.1.0，785,791,682 字节）
curl -L -o RAS-MortDB-v1.1.0.zip \
  "https://zenodo.org/records/21829219/files/PA-RRanjan/RAS-MortDB-v1.1.0.zip?download=1"
```

Zenodo 的 `/latest` 会路由到最新版本，**要固定版本就必须用具体记录号 21829219**，
否则半年后重跑会拿到不同版本，指标无法对比。

### 2.3 完整性校验

| 项 | 实测值 |
|---|---|
| 文件名 | `RAS-MortDB-v1.1.0.zip` |
| 字节数 | 785,791,682 |
| SHA256 | `b477a3f124989dbfddc7d009d3dd6539f89a0b801e18529620741a2a60b21fbc` |
| MD5 | `69c5da1caf67bcdf56b468a2bdadbdc1` |
| 结构校验 | 6,941 个条目，`zipfile.testzip()` 返回 `None`（无损坏） |

```bash
# 校验（Linux/macOS）
sha256sum RAS-MortDB-v1.1.0.zip
# 校验（Windows PowerShell）
Get-FileHash RAS-MortDB-v1.1.0.zip -Algorithm SHA256
```

### 2.4 实测规模

| 划分 | 图片 | Dead 框 | Live 框 | 空标注 |
|---|---|---|---|---|
| train | 2,800 | 4,408 | 6,418 | 56 |
| valid | 400 | 554 | 734 | 11 |
| test | 200 | 311 | 310 | 5 |
| **合计** | **3,400** | **5,273** | **7,462** | **72（2.1%）** |

- 分辨率统一 **416×416**（Roboflow 导出时已缩放）；标注为 YOLO txt，坐标已归一化；
- **train 的 2,800 张不是 2,800 个样本**：去重后是 1,400 个源图键 × 2 个变体
  （每个文件都带 `.rf.<hash>` 后缀，去掉后缀只剩 1,400 个）；
- 附带材料：`weights/pytorch/` 12 个 `.pt`、`weights/onnx/` 12 个 `.onnx`、
  `training_configs/` 84 份 `args.yaml` —— 可直接当对照基线，不必自己重训。

### 2.5 用途与边界

- **能做**：水下相机区分活鱼 / 死鱼；半商业 RAS 环境，连续采集 90 天，含自然光与补光两种条件。
- **不能做**：当作"换池塘、换鱼种还能用"的证据（见下）。

### 2.6 已知问题（三条，均实测）

1. **类别索引与团队约定相反**。源数据 `0 = Dead`、`1 = Live`，
   团队约定 `0 = live_fish`、`1 = dead_fish` ⇒ **转换时必须 0/1 对调**，
   漏掉这一步两类会整体颠倒，而 loss 曲线看起来完全正常，极难发现。
2. **官方划分严重泄漏**。它按"图片"随机拆分，不是按"桶 + 日期"。
   按 `桶号_日期` 核查：test 中 **199/200（99.5%）**、valid 中 **399/400（99.8%）**
   的图，在 train 里有同桶同日的相邻帧。相邻帧画面几乎一样 ⇒
   **在官方划分上报出的 mAP 会偏高，不能当泛化能力证据**。
3. **元信息自相矛盾**。zip 叫 `v1.1.0`，包内 `CITATION.cff` 却写 `version: 1.0.0`；
   README 的结构图里有 `dataset/data.yaml`，实际包内不存在。
   ⇒ 记版本必须"文件名 + CITATION + SHA256"三个一起记，只信一个会踩坑。

> ⚠ 注意：仓库自带的 `source_key` 泄漏检查查不出第 2 条（它只认"同一张源图的增强副本"，
> 相邻帧是**不同源图**）。实测 `assert_no_leaks` 对这个划分返回 **PASS**。
> 这个 PASS 不能当"划分没问题"的依据。

### 2.7 引用格式

```bibtex
@dataset{ranjan_ras_mortdb_2026,
  author    = {Ranjan, Rakesh},
  title     = {RAS-MortDB: Fish Mortality Detection Dataset and Model Weights
               for Recirculating Aquaculture Systems},
  year      = {2026},
  publisher = {Zenodo},
  doi       = {10.5281/zenodo.20631781},
  url       = {https://zenodo.org/records/21829219}
}
```

---

## 3. 来源二：pond underwater（活鱼 · 高密度 · 浑浊）

### 3.1 出处

| 项 | 内容 |
|---|---|
| 标题 | Annotated underwater fish detection dataset from pond environments |
| 作者 | Vijayalakshmi M、Sasithradevi A |
| 机构 | VIT University – Chennai Campus |
| 平台 | Mendeley Data（Version 1） |
| 记录页 | <https://data.mendeley.com/datasets/7w45jx35hd/1> |
| DOI | `10.17632/7w45jx35hd.1` |
| 发布 | 2024-07-15 |
| 许可证 | CC BY 4.0 |

采集条件（作者描述）：印度金奈 Kolathur 池塘，Crosstour CT9000 水下相机，
60 fps、1 分钟一段，水深 4 m 以内，约 135° 广角；含遮挡、水体浑浊、
单帧高密度、自然光等难点。

### 3.2 获取方式

```bash
# 16.5 MB，一次拿全
curl -L -A "Mozilla/5.0" -o pond-underwater-586.zip \
  "https://data.mendeley.com/public-api/zip/7w45jx35hd/download/1"
```

> Mendeley 的 `HEAD` 请求会返回 403，**只能用 GET**；用 `-I` 探测格式会失败，
> 想看文件头就用 `-o` 下载前 8 字节再 `od -c`。

### 3.3 完整性校验

| 项 | 实测值 |
|---|---|
| 文件名 | `pond-underwater-586.zip` |
| 字节数 | 17,314,678（16.5 MB） |
| SHA256 | `49a33321ca172f5cfe6a890fff83205c0395d912e95aa2dcb563206ef22efd4e` |
| MD5 | `0f111874cf3e6f1236f57ab49174b5be` |
| 结构校验 | `zipfile.testzip()` 返回 `None`；586 张图 / 586 个标注，一一对应 |

### 3.4 实测规模

| 划分 | 图片 | 框数 |
|---|---|---|
| Train | 409 | 7,387 |
| Valid | 118 | 2,154 |
| Test | 59 | 1,066 |
| **合计** | **586** | **10,607** |

- 640×640 JPG，YOLO txt，**单一类别**：活鱼（Orange Chromide，学名 *Etroplus maculatus*）；
- 每张图 2～39 条，中位数 **18 条** —— 属于高密度计数场景；
- 无空标注图。

### 3.5 用途与边界

- **能做**：跨域测试（换池塘、换鱼种、换相机仍能否检出）、预训练、密度估计对照。
- **不能做**：**训死鱼检测**（一类活鱼，没有任何死鱼样本）；
  也不能和 RAS 数据混成一个测试集后直接报一个数——两者水体、视角、鱼种都不同。

---

## 4. 来源三：dead_fish_dataset（无人机俯拍）

### 4.1 出处

| 项 | 内容 |
|---|---|
| 标题 | dead_fish_dataset |
| 作者 | Zhennan TIAN、Heng ZHANG |
| 机构 | University of Nottingham – Ningbo China；South China Normal University |
| 平台 | Mendeley Data（Version 1） |
| 记录页 | <https://data.mendeley.com/datasets/2xjxsvctzr/1> |
| DOI | `10.17632/2xjxsvctzr.1` |
| 发布 | 2024-06-27 |
| 许可证 | CC BY 4.0 |
| 作者描述 | "dataset for YOLOv8 based dead fish UAV detection in aquaculture" |

> ⚠ **旧清单里的链接是错的**：`dataset-v0.1.yaml` 原先写
> `https://unnc.digitalcommonsdata.com/datasets/2xjxsvctzr/1`，该域名**打不开**。
> 正确位置是上面的 `data.mendeley.com`（DOI 前缀 `10.17632` 即 Mendeley Data）。

### 4.2 获取方式

```bash
# 2.3 GB，建议后台跑
curl -L -A "Mozilla/5.0" -o dead_fish_dataset_2.3GB.zip \
  "https://data.mendeley.com/public-api/zip/2xjxsvctzr/download/1"
```

**两层压缩**：外层是 zip，里面只有**一个 rar**（`dead_fish_dataset/dead_fish_dataset.rar`）。
本机没有 7-Zip / WinRAR 也能解 —— Windows 自带的 `tar.exe`（bsdtar）能读 RAR：

```bash
# 从 zip 里取出 rar
python -c "import zipfile,shutil; z=zipfile.ZipFile('dead_fish_dataset_2.3GB.zip'); \
  shutil.copyfileobj(z.open('dead_fish_dataset/dead_fish_dataset.rar'), open('dead_fish_dataset.rar','wb'))"
# 解 rar（2.4 GB，约 19 秒）
"C:/Windows/System32/tar.exe" -xf dead_fish_dataset.rar
```

### 4.3 完整性校验

| 项 | 实测值 |
|---|---|
| 文件名 | `dead_fish_dataset_2.3GB.zip` |
| 字节数 | 2,467,448,108（2.30 GB） |
| SHA256 | `8ac2b710b261a31592ad86ef85cb1f027aa1c53aea91fab04a2dd090dbe0d870` |
| MD5 | `6de4a8d5e96cb0188e14b8dbca47e89d` |
| 内层 rar | 2,468,356,264 字节（zip 用 deflate 压过，所以内层解开后比外层大 908,156 字节，属正常） |

### 4.4 实测规模

| 划分 | 图片 | 框数 |
|---|---|---|
| train | 2,891 | 23,787 |
| val | 1,094 | 9,361 |
| test | 781 | 6,896 |
| **合计** | **4,766** | **40,044** |

- 分辨率以 **1920×1080** 为主（train 里混了约 1% 的 4000×3000）；
- YOLO txt，**单一类别**（死鱼，类别号 `0`）；无空标注图；
- 每张图 1～186 条，中位数 6 条；
- **框极小**：宽度中位数仅图宽的 **0.9%**、高度 1.7% —— 典型小目标检测，
  直接套 416×416 训练会丢目标，需切片或提高输入尺寸。

### 4.5 用途与边界

- **能做**：跨域测试；团队将来做"塘面无人机巡检"时可直接当训练集。
- **不能做**：**不能混进水下训练集当同一任务**——俯拍水面视角、目标尺度、
  光照都与水下相机完全不同，混训会拖累水下场景；只有死鱼类，没有活鱼对照。

---

## 5. 未采用的候选来源（备查）

以下为检索过程中找到、但**不纳入** `dataset-v0.1` 的来源，记录在此以免重复调研。

| 项目（平台） | 图片数 | 类别 | 不采用的原因 |
|---|---|---|---|
| Fish Alive-Dead（Roboflow Universe） | 页面 1,710 | alive / dead | 含 3× 增强，**源图仅约 658**；valid/test 各仅 66 张，评估不稳 |
| JH Aquaculture（Roboflow） | 381 | Fish / Dead Fish / Dead Fish Pile | 有"死鱼堆"特殊形态，与单鱼检测任务不一致 |
| dead_fish（Roboflow，Li Li） | 393 | dead_fish | 只有死鱼类，**无活鱼对照**，无法训二分类 |
| dead fish detector（ikan puyu） | 193 | Alive / dead / Unlabeled | 规模过小，且含未标注类 |
| dead fish detector（Alexanderia Univ） | 68 | — | 规模过小，不可用 |

**Roboflow 的两个通病**（判断时必看）：
1. 页面显示的是**增强后**数量，不看 "Outputs per training example" 会把 658 张看成 1,710 张；
2. 多为二手加工，原始拍摄条件、划分方式、许可证链都不透明 ⇒
   **不适合作为对外指标的依据**，最多做交叉验证。

---

## 6. 缺失的唯一来源：自采数据（val / test）

`dataset-v0.1.yaml` 把 val 与 test 都定为 `self-collected-v0.1`。
这一项**没有任何公开数据集能替代**：要评的是"你们自己的池塘、水质、鱼种、相机位"，
用别人的数据测出来的数字对外不成立。

因此当前的真实状态是：**公开数据够跑 baseline，不够做验收**；卡点不是"找不到数据"，
而是"还没去拍"。拍摄时按清单必须记录：

| 字段 | 说明 |
|---|---|
| 鱼种 / 池塘编号 | 分组切分的依据 |
| 日期与时段 | 同一天同一池塘的帧必须落在同一划分 |
| 相机位置 / 分辨率 / 帧率 | 影响小目标可检出性 |
| 光照条件 | 自然光 / 补光 / 夜间 |
| 浑浊度 | 直接决定域偏移幅度 |

切分规则固定为 **按视频（videoId）整组分**，不与三个公开来源混成一个测试集。

---

## 7. 这类数据集怎么找（方法留档）

按可靠性排序，前两条能拿到可引用、可复现的来源：

1. **论文的 Data Availability 段**（最可靠）。RAS-MortDB 即由此获得：
   找到论文 → 翻到最后 → Zenodo 链接带 DOI 与版本号。
2. **Zenodo / Mendeley Data 站内检索**。关键词组合：
   `fish mortality`、`dead fish detection`、`aquaculture fish detection`、`underwater fish counting`。
   这两个平台的价值在于**有 DOI、有许可证、有版本号**，能直接写进报告引用。
3. **Roboflow Universe**（工程向，YOLO 格式可直接导出，需注册）。
   优点是格式现成，缺点是增强数字虚高、来源不明，只能当补充或交叉验证。

**判断一个数据集能不能用，五个条件缺一不可**：

| 条件 | 检查方法 |
|---|---|
| 许可证允许商用/改作 | 打开包内 `LICENSE`，不看页面标签 |
| 有目标类的**对照类** | 只有"死鱼"没有"活鱼"的，训不出二分类 |
| 标注格式与坐标合法 | 抽样检查是否有越界框、空标注、类别号越界 |
| **划分单位与被评场景一致** | 监控视频必须按视频/日期分组，不能按图片随机拆 |
| 可复现 | 有 DOI + 版本号 + 文件哈希，半年后能拿到同一份 |

---

## 8. 本地存放位置

| 位置 | 内容 |
|---|---|
| `C:\Users\13396\Desktop\鱼类数据集\` | 三个压缩包 + 两个已解压目录 + 标注预览图 + `说明.txt`（使用向） |
| `D:\fish_data\ras-mortdb\raw\` | RAS-MortDB 解压原件（训练与核对用） |
| `D:\fish_data\ras-mortdb\yolo-official\` | 官方划分的 YOLO 索引 |
| `D:\fish_data\ras-mortdb\yolo-grouped\` | 按 `桶号_日期` 重划分的 YOLO 索引 |

原始图像、压缩包、权重**一律不进 Git**，仓库只存元信息与清单。

---

## 9. 变更记录

| 日期 | 变更 |
|---|---|
| 2026-11-30 | 建立骨架，登记四个来源；仅 RAS-MortDB 有部分核对 |
| 2026-12-01 | 三个公开来源全部下载并实测：补齐许可证证据、SHA256、逐划分规模、类别索引；**修正 dead_fish_dataset 的错误链接**；补记两层压缩的解压方法与 Roboflow 备选清单 |
