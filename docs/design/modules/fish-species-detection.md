# 鱼种目标检测模块详细设计（`det`）

## 1. 目标和边界

用**矩形框**识别视频帧中的十类淡水养殖鱼种，输出框、品种、置信度，供数量统计、品种构成和跟踪使用。

- **负责**：十类鱼种检测（`task: detect`）的配置、数据转换与校验、类别级指标、框后处理、误检漏检分析、实验记录。
- **不负责**：活死判断（`modules/classification/`）、实例分割（`modules/segmentation/`）、水下数据增强与版本（`modules/underwater/`）、跟踪与带标注视频渲染（`model-service`）。
- **不做**：本模块只输出矩形框，不做实例分割/掩码（分割由 `seg` 模块负责）；不做品种之外的生物学鉴定和厘米级体积测量。

工作空间：`training/modules/detection/`。**主责（初始建议）：刘浩洋**；主责可变，以 Issue 认领为准。

## 2. 类别（十类淡水鱼种）

| id | 英文名 | 中文名 |
|---|---|---|
| 0 | black_carp | 青鱼 |
| 1 | grass_carp | 草鱼 |
| 2 | silver_carp | 鲢鱼 |
| 3 | crucian_carp | 鲫鱼 |
| 4 | common_carp | 鲤鱼 |
| 5 | sea_bass | 鲈鱼 |
| 6 | mandarin_fish | 鳜鱼 |
| 7 | catfish | 鲶鱼 |
| 8 | tilapia | 罗非鱼 |
| 9 | snakehead | 黑鱼 |

- 顺序即 YOLO 类别 id，由本模块 `fish_train/labels.py` 提供；`data.yaml` 的 `names` 必须一致。
- 中文名在 `CLASSES_ZH` 里，只用于报告与前端展示，不参与类别 id。
- **与二分类模块解耦**：二分类判断「活的还是死的」（`live_fish`/`dead_fish`），本模块判断「是哪一种鱼」。两套类别体系不同是正常的，各自维护自己的 `labels.py`，不要求一致，也不互相 import。

## 3. 接口与目录

```text
training/modules/detection/
├─ api.py                                    # 唯一对外接口（MODULE="det", TASK="detect"）
├─ fish_train/                               # 本模块自带的 YOLO26 框架（独立维护）
├─ configs/exp-002-fish-species-detect.yaml  # 基线（十类、task: detect、yolo26n.pt）
├─ configs/det-NNN-*.yaml                    # 新实验，一实验一文件
└─ src/                                      # 数据转换、框后处理、误检漏检分析
```

控制程序调用：

```powershell
python training/control/run.py --module det --action describe
python training/control/run.py --module det --action dry-run
python training/control/run.py --module det --action train --override train.epochs=5
```

- 结果目录：`runs/det/<exp-id>/`（不入库）
- 实验记录：`docs/model/EXP-NNN-<短名>.md`，写明模块代号 `det`
- 分支：`train/det-<短名>`，直接从最新 `main` 开，PR 直对 `main`

## 4. 数据

**数据来源与格式由本模块负责人确定**（项目当前不指定数据集）。约束：

1. 转换脚本放本模块 `src/`（或 `fish_train/datasets/`），不引用二分类模块的转换代码。
2. 数据版本登记到 `docs/datasets/dataset-registry.md`（只追加，不改已有条目）。
3. 按视频、池塘或拍摄批次切分 train/val/test，防止相邻帧泄漏；保留空标注负样本。
4. 标注格式统一为 YOLO 检测（`class cx cy w h`，归一化），类别映射必须抽图核对。
5. 品种不平衡很常见，样本量要在实验记录里写清。

## 5. 模型与产物

基线：YOLO26 检测结构（`yolo26n.pt` / `yolo26n.yaml`），输入 640。每次运行必须保存：

- 实际生效的 YAML 和命令；
- 环境信息、Git commit、数据集版本和随机种子；
- 整体与类别级指标、推理速度、显存；
- `best.pt`、SHA256、评估 JSON 和固定样例（含预测框的帧/视频关键帧）。

## 6. 评估口径

1. **类别级**：十类各自的 precision、recall、mAP50、mAP50-95，不能只给总 mAP。
2. **样本量**：每个品种的训练/验证样本数一并给出（品种不平衡会掩盖问题）。
3. **易混品种**：鲤鱼/鲫鱼、鲢鱼/鳙鱼等外观接近的组合单独统计混淆情况。
4. **场景分层**：低照度、反光、浑浊、遮挡、密集鱼群、小目标、远距离。
5. **误检漏检**：给出典型误检来源（背景纹理、气泡、饲料颗粒）和漏检场景。
6. smoke 只证明链路通，不能当效果结论。

## 7. 与其它模块的关系

| 模块 | 关系 |
|---|---|
| `cls`（活死二分类） | **完全解耦**：两套类别体系，各自 `labels.py`，互不引用。业务侧可以先检测品种、再判断活死，由推理服务组合，不在训练层耦合 |
| `underwater`（水下数据） | 只通过数据契约协作：`underwater` 产出数据集版本 + manifest，本模块在配置里引用路径 |
| `seg`（实例分割） | 独立模块、独立类别字典和独立训练；本模块不输出 mask，需要掩码请用 `seg` |
| `model-service`（推理） | 本模块只产出权重和评估结果；跟踪、渲染、结果契约由推理服务负责 |

## 8. 风险与后续

- **数据未定**：数据集选型是本模块负责人的第一件事，未定之前只能跑配置级验证（`dry-run`）与 smoke。
- **十类不平衡**：稀有品种（鳜鱼、黑鱼）样本可能很少，需要单独评估召回。
- **易混品种**：外观接近的品种靠单帧检测很难稳定区分，后续可考虑更强 backbone 或引入部位特征。
- **本模块不提供掩码**：下游不要依赖 det 的 mask；需要 mask 请走 `seg` 模块。
