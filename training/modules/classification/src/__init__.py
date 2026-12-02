"""``cls`` 模块的内部实现：匹配、指标、阈值扫描、分层和报告生成。

这里的东西**不是**对外接口。对外只有 ``modules/classification/api.py``；
其它模块或控制程序要跑二分类，走 ``training/control/run.py --module cls``。
"""
