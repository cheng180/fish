# `seg-jiang` 代码目录

个人训练/评估/导出脚本可以放这里，例如：

```text
code/
├─ train_seg_jiang.py
├─ eval_seg_jiang.py
└─ export_seg_jiang.py
```

约束：

- 优先复用 `training/modules/segmentation/fish_train/` 和 `training/control/run.py`；
- 需要改框架时，复制到本目录再改，并写清楚与共享实现的差异；
- 不要修改共享 `configs/`、`src/`、`fish_train/` 来夹带个人实验；
- 脚本必须固定 seed、数据版本、输入尺寸，输出可复现命令。
