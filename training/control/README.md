# 控制程序（`training/control/`）

统一调度三个功能模块的入口。**模块之间不互相 import**，跨模块动作全部由这里调用各模块
`api.py` 暴露的接口完成。

## 为什么要有它

隔离思想：每个功能模块是一个主文件夹（`training/modules/<module>/`），只对外暴露接口；
如果模块 A 直接 import 模块 B，耦合就回来了。控制程序把「谁调用谁」集中到一处，
新增模块只改一张注册表。

## 模块注册表

`run.py` 里的 `MODULES`：

```python
MODULES = {
    "cls": "modules.classification.api",     # 活鱼死鱼二分类（姜瀚镇）
    "det": "modules.detection.api",        # 十类鱼种目标检测（刘浩洋）
    "underwater": "modules.underwater.api",  # 水下数据（潘宇恒，接口声明）
}
```

加载时会校验接口完整性（`REQUIRED_API`）和 `MODULE` 字段与注册代号是否一致，避免某个模块
漏实现或写错代号。

## 用法

```powershell
python training/control/run.py --list                          # 列出模块与状态
python training/control/run.py --module cls --action describe  # 模块元信息
python training/control/run.py --module cls --action dry-run   # 只解析并打印配置
python training/control/run.py --module cls --action train --override train.epochs=20
python training/control/run.py --module det --action train --config training/modules/detection/configs/exp-002-fish-species-detect.yaml
python training/control/run.py --module cls --action evaluate --weights runs/cls/exp-001/weights/best.pt
python training/control/run.py --module cls --action export --weights runs/cls/exp-001/weights/best.pt
```

## 统一接口契约

每个模块的 `api.py` 必须提供：

```python
MODULE          # 模块代号，必须与注册表一致
TITLE           # 中文标题
OWNER           # 当前主责
TASK            # detect（cls/det）/ data（underwater）；本项目不使用 segment
describe()      # -> dict 元信息
load_config(config_path=None, overrides=None)   # -> Config
train(config)                                   # -> dict
evaluate(config, weights, split=None)           # -> dict
export(weights, output=None, **kwargs)          # -> dict
```

不符合契约的模块会被控制程序直接拒绝（报缺哪个符号）。

## 新增模块的步骤

1. 建 `training/modules/<name>/`，写 `api.py`（实现上面的契约）和 `README.md`。
2. 在 `control/run.py` 的 `MODULES` 里加一行。
3. 在 `docs/design/modules/` 补该模块的详细设计，并更新 `model-image-understanding.md` 的模块表。
4. 分支 `train/<name>-<短名>`，PR 直对 `main`。
