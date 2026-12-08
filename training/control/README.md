# 控制程序（`training/control/`）

统一调度**四个功能模块**的入口。**模块之间不互相 import**，跨模块动作全部由这里调用各模块
`api.py` 暴露的接口完成。

## 为什么要有它

隔离思想：每个功能模块是一个主文件夹（`training/modules/<module>/`），只对外暴露接口；
如果模块 A 直接 import 模块 B，耦合就回来了。控制程序把「谁调用谁」集中到一处，
新增模块只改一张注册表。

## 模块注册表

`run.py` 里的 `MODULES`：

```python
MODULES = {
    "cls": "modules.classification.api",      # 活鱼死鱼二分类（姜瀚镇）
    "det": "modules.detection.api",           # 十类鱼种目标检测（刘浩洋）
    "seg": "modules.segmentation.api",        # 十类鱼种实例分割（刘浩洋，潘禹恒协作）
    "underwater": "modules.underwater.api",   # 水下数据（潘禹恒，数据模块）
}
```

加载时会校验：

- 接口完整性（`REQUIRED_API`，含 `TASK`）；
- `MODULE` 字段与注册代号一致；
- `TASK` 只能是 `detect` / `segment` / `data`；
- `--list` 会直接暴露每个模块的 owner/task/config/framework，方便先看状态再跑。

## 用法

```powershell
python training/control/run.py --list                            # 列出四个模块与状态
python training/control/run.py --module cls --action describe    # 模块元信息
python training/control/run.py --module seg --action describe
python training/control/run.py --module seg --action dry-run     # 只解析并打印配置
python training/control/run.py --module det --action train --config training/modules/detection/configs/exp-002-fish-species-detect.yaml
python training/control/run.py --module seg --action train --override train.device=0
python training/control/run.py --module seg --action evaluate --weights training/modules/segmentation/weights/seg-002-fish10/best.pt
python training/control/run.py --module cls --action export --weights runs/cls/exp-001/weights/best.pt
```

## 统一接口契约

每个模块的 `api.py` 必须提供：

```python
MODULE          # 模块代号，必须与注册表一致
TITLE           # 中文标题
OWNER           # 当前主责
TASK            # detect（cls/det）/ segment（seg）/ data（underwater）
describe()      # -> dict 元信息
load_config(config_path=None, overrides=None)   # -> Config
train(config)                                   # -> dict
evaluate(config, weights, split=None)           # -> dict
export(weights, output=None, **kwargs)          # -> dict
```

`seg` 还提供 `COLLABORATORS`；`underwater` 不实现训练接口，`train/evaluate/export`
按数据模块契约抛 `NotImplementedError`。

不符合契约的模块会被控制程序直接拒绝（报缺哪个符号或 task 不合法）。

## 数据准备与训练的关系

- `control/run.py` **只负责调度训练/评估/导出**，不负责准备数据；
- `seg` 训练前先运行：
  `python training/modules/segmentation/src/make_fish10_source.py --source <Fish1.v1i.yolo26> --out runs/seg/data/fish10-source --overwrite; then prepare_fish12_seg.py --source runs/seg/data/fish10-source --out runs/seg/data/fish10-seg`
- `cls`/`det` 的数据准备工具在各自模块里，不通过 control 自动执行；
- `underwater` 通过 `build_dataset_version` 产出数据版本，再由训练模块配置引用。

## 新增模块的步骤

1. 建 `training/modules/<name>/`，写 `api.py`（实现上面的契约）和 `README.md`；
2. 在 `control/run.py` 的 `MODULES` 里加一行；
3. 若是训练模块，自带一份 `fish_train`，不要 import 其它模块；
4. 在 `docs/design/modules/` 补详细设计，并更新 `model-image-understanding.md` 的模块表；
5. 更新 `training/tests/test_module_contract.py`；
6. 分支 `train/<name>-<短名>`，PR 直对 `main`。
