# classification 模块工作报告

**负责人：** 姜瀚镇  
**模块：** `training/modules/classification/`  
**工作分支：** `train/cls-evaluation-metrics`

## 一、完成内容

1. 新增 `src/metrics.py`，实现基于检测混淆矩阵的类别级 TP、FP、FN、Precision、Recall 和 F1 计算。
2. 增加死鱼专项统计，包括活鱼误判为死鱼、死鱼误判为活鱼及死鱼漏检数量。
3. 新增 `training/tests/test_cls_metrics.py`，覆盖正常指标计算、死鱼误判漏报及异常输入。
4. 更新 classification README，补充新增评估模块的说明。

## 二、修改范围

本次工作仅涉及 classification 模块的评估辅助代码、测试和文档。

未修改 `fish_train/` 训练框架、基线配置及其他业务模块。

## 三、测试与限制

新增测试覆盖基础计算逻辑，但尚未完成真实模型评估接入和真实数据验证。

当前模块负责混淆矩阵指标计算，不负责检测框 IoU 匹配。场景分层、阈值曲线和视频轨迹去重暂未实现。

## 四、总结

本次工作补充了活鱼/死鱼检测任务的基础类别级评估能力，为后续模型评估和实验记录提供支持。
