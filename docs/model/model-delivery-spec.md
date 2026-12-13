# 模型训练交付规范（代码入库 + 权重上传 MinIO）

本规范规定**一次训练完成后要交什么、放在哪里、怎么命名、怎么登记**。
适用于 `training/modules/` 下的 `cls`（活死二分类）、`det`（十类鱼种检测）、
`underwater`（水下数据）三个模块。

> 背景：项目已部署在 <https://fish.pengweicheng.cn/>，运行时由 `services/model-service`
> 读取模型仓库（MinIO）中的权重。训练侧只管"产出 + 交付"，不要把大文件塞进 Git 的历史里。
> `.gitignore` 默认屏蔽 `*.pt / *.pth / *.onnx / *.engine`，入库属于例外，见 §2.3。

---

## 1. 交付物清单（每次训练）

| # | 交付物 | 位置 | 说明 |
|---|---|---|---|
| 1 | 训练代码与配置 | Git 仓库 | 模块代码 + `configs/<exp-id>.yaml` + 本次实验的代码快照（§2.1） |
| 2 | 训练命令与结果摘要 | Git 仓库 | `experiments/<exp-id>/`（§2.2） |
| 3 | `best.pt` | **MinIO** | 训练原始权重（可选，用于继续微调） |
| 4 | `model.onnx` | **MinIO** | 部署权重，opset 17，静态输入 |
| 5 | `model.card.json` | **MinIO + Git** | 类别、输入尺寸、阈值、哈希、环境（§3） |
| 6 | `metrics-val.json` / `metrics-test.json` | **MinIO** | 该权重的评估报告（阈值来源） |
| 7 | `manifest.sha256` | **MinIO** | 上面所有文件的哈希清单（§4.2） |
| 8 | 登记表行 | Git 仓库 | `docs/model/model-registry.md`（§5） |
| 9 | 工作报告 | Git 仓库 | `docs/reports/YYYY-MM-DD-姓名-工作内容/`（§6） |

**原则**：仓库里放"能复现 + 能追溯"的东西（代码、配置、指标、哈希、登记），
**权重本体放 MinIO**；只有单文件 < 20 MB 且需长期可下载的权重，才按第 2.3 条例外入库。

---

## 2. Git 仓库内的摆放

### 2.1 代码：模块目录 + 配置

```text
training/modules/<module>/
├─ api.py                  # 统一接口，不跨模块 import
├─ configs/<exp-id>.yaml   # 一次实验一个配置，参数在 YAML 里，不写死在代码
├─ src/ ...                # 本模块实现
└─ experiments/<exp-id>/   # 本次实验的"代码快照"，见 2.2
```

配置要求：除了 `run.name`、`run.seed` 这类实验身份字段，**同一组对照实验的配置必须能 diff 出
唯一变量**（例如 EXP-006 三种子只差 `run.seed`）。

### 2.2 实验文件夹：`experiments/<exp-id>/`

每个实验建一个独立文件夹，避免"只交权重、说不清怎么来的"：

```text
training/modules/<module>/experiments/<exp-id>/
├─ config.yaml        # 本次实际使用的配置（从 configs/ 拷贝，不再改）
├─ train-command.md   # 训练/评估的完整命令（含 --weights、--split）
├─ env.txt            # preflight 输出或 python/torch/ultralytics 版本
└─ results.md         # 关键指标摘要（val/test、分类别、工作点阈值）
```

命名：`<exp-id>` 必须是 `docs/model/` 里实验记录的编号（如 `exp-006-seed0`），
能一眼对应到 `EXP-006` 记录。

### 2.3 权重入库的例外（默认不入 Git）

`.gitignore` 默认排除权重。满足**全部**条件时，经维护者同意后可入库：

| 判据 | 可以入库 | 应当放 MinIO |
|---|---|---|
| 单文件大小 | < 20 MB | ≥ 20 MB |
| 需要长期可下载 | 是 | 否，或按版本轮换 |
| 可复现 | 有固定配置 + 数据版本 + 哈希 | 只有本次产物、无来源 |

入库位置：`training/modules/<module>/weights/<model-id>/`，必须同时提交
`README.md`（哈希、实验、类别、指标、用法、入库说明）与 `model.card.json`。
现有先例：`training/modules/detection/weights/det-002-ten-class/`、
`training/modules/classification/weights/cls-exp006-seed0/`。

---

## 3. 模型卡 `model.card.json`

由训练侧生成（`cli export-model`），**必须**包含：

```json
{
  "schemaVersion": "cls-model-card-1.0",
  "modelId": "cls-exp006-seed0",
  "task": "detect",
  "classes": ["live_fish", "dead_fish"],
  "imgsz": 416,
  "thresholds": {"dead": 0.40, "live": 0.35, "low": 0.10, "source": ".../cls-metrics.json"},
  "onnx": {"path": "...", "bytes": 9756225, "sha256": "2531059b…", "opset": 17, "dynamic": false},
  "weights": {"path": "...", "sha256": "12793828…"},
  "env": {"python": "3.13.18", "torch": "2.14.1+cu130", "ultralytics": "8.4.228"}
}
```

要求：

- `classes` 的顺序**必须**与训练时一致（`0=live_fish, 1=dead_fish`），不能按字母序猜；
- `thresholds` 只能取自该权重的 `cls-metrics.json`（`perClassOperatingPoint`），不能拍；
- 哈希现算，不手填；
- 输出形状写进 `metrics`/README（cls 为 `1×6×3549`，`end2end=false` 需自做 NMS）。

---

## 4. MinIO 上传（按 `deploy/aliyun/` 现状）

### 4.1 真实布局（已与部署侧核对）

```text
MinIO 服务   http://47.99.72.89:9000     （服务器本机 127.0.0.1:9000，控制台 9000/9090）
bucket       fish-models
key 前缀     models/
文件名       <model-id>.onnx             ← 扁平命名，不再分模块子目录
```

worker 启动时由 `deploy/aliyun/download_models.sh` 按固定 key 列表下载到 `/models`，
已存在则跳过。**当前列表已包含** `models/cls-exp006-seed0.onnx`。

| 交付件 | MinIO key |
|---|---|
| 部署权重 | `models/<model-id>.onnx` |
| 训练权重（可选） | `models/<model-id>.pt` |
| 模型卡 | `models/<model-id>.card.json` |
| val/test 指标 | `models/<model-id>-val.json`、`models/<model-id>-test.json` |
| 哈希清单 | `models/<model-id>.manifest.sha256` |

`_` 命名与 worker 下载列表一一对应；**新增模型必须同步改列表**（见 4.3）。

### 4.2 上传（从 Windows 直接推）

```powershell
curl.exe --aws-sigv4 "aws:amz:us-east-1:s3" --user "<ACCESS_KEY>:<SECRET_KEY>" `
  -T .\model.onnx "http://47.99.72.89:9000/fish-models/models/cls-exp006-seed0.onnx"
```

在服务器上也可以：

```bash
mc alias set fish http://127.0.0.1:9000 <ACCESS_KEY> <SECRET_KEY>
mc cp ./model.onnx fish/fish-models/models/cls-exp006-seed0.onnx
mc ls fish/fish-models/models/
```

上传后回读校验：

```bash
curl -fsS --aws-sigv4 "aws:amz:us-east-1:s3" --user "<KEY>:<SECRET>" \
  "http://47.99.72.89:9000/fish-models/models/cls-exp006-seed0.onnx" -o /tmp/check.onnx
sha256sum /tmp/check.onnx
```

### 4.3 让运行时用上这个模型

1. 在 `deploy/aliyun/download_models.sh` 的 `for key in` 列表里加一行 `models/<model-id>.onnx`；
2. 服务器 `.env.worker` 的 `MODEL_PATH` / `MODEL_NAME` / `MODEL_VERSION` 指向新模型
   （`.env.worker.example` 同步更新，供他人复现）；
3. `docker restart fish-worker`，`docker logs --tail 50 fish-worker` 确认下载/加载；
4. 在 `docs/model/model-registry.md` 把状态从「已上传待接入」改为「可部署」。

### 4.4 安全注意

- 仓库里的 `deploy/aliyun/README.md`、`download_models.sh` **已包含明文示例凭证**
  （`cheng` / 明文 secret）。本规范要求：真实 secret 只放服务器 `.env.worker`（权限 600），
  文档与脚本只留占位符；建议维护者轮换一次该凭证，并评估 9000 端口是否需要限制来源 IP。
- 上传账号只给「写入 `models/` 前缀 + 读取」权限，删除权限只留维护者。

## 5. 登记（仓库侧，上传后立刻做）

在 `docs/model/model-registry.md` 追加一行（**只追加、不改写历史**）：

```text
| `cls-exp006-seed0` | EXP-006 | 数据版本 | val | test | weights sha256 | onnx sha256 | MinIO URI | 阈值 | 状态 |
```

`状态` 取值：`待上传` → `已上传待接入` → `可部署`（`model-service` 加载并验收后）。
没有登记行或模型卡的权重，运行时**不得加载**。

---

## 6. 提交流程（一次训练从头到尾）

1. **训练前**：`preflight` 通过（环境/类别顺序/划分/泄漏），命令与输出存档；
2. **训练后**：`evaluate` 跑 val + test，产出 `cls-eval` 五件套；
3. **导出**：`cli export-model` 生成 ONNX + `model.card.json`；
4. **打包**：按 §4.1 准备好 6 个文件，生成 `manifest.sha256`；
5. **上传 MinIO**：按 §4.3，回读校验哈希；
6. **登记**：更新 `model-registry.md`（MinIO URI + 哈希 + 阈值 + 状态）；
7. **提交**：
   - 分支：`train/<module>-<短名>`（如 `train/cls-exp006-seed0`）；
   - 提交信息：Conventional Commits，例如
     `feat(cls): export cls-exp006-seed0 and register it in MinIO`；
   - PR 正文写明：数据版本与哈希、指标、阈值、MinIO 路径、是否有入库例外；
8. **报告**：`docs/reports/YYYY-MM-DD-姓名-工作内容/工作报告.md`，证据 PNG 与报告同目录；
9. **通知接入方**：把 `model.card.json`、MinIO 路径、输出形状/NMS 要求发给
   `model-service` 维护者。

---

## 7. 验收清单（提交前自查）

- [ ] `configs/<exp-id>.yaml` 与 `experiments/<exp-id>/config.yaml` 一致
- [ ] `preflight` 输出已存档（`env.txt`）
- [ ] val/test 指标写进 `results.md`，分类别指标与工作点阈值齐全
- [ ] `model.card.json` 字段完整，哈希与文件一致
- [ ] MinIO 六个文件齐全，`sha256sum -c` 通过
- [ ] `model-registry.md` 已追加登记行
- [ ] 工作报告目录含 `工作报告.md` + 至少一张证据 PNG
- [ ] 权重/ONNX 没有直接提交进 Git（除非符合 §2.3 例外并有说明）
- [ ] 没有把数据、凭证、`.env`、密钥提交进仓库

---

## 8. 已确认与待确认

已从 `deploy/aliyun/` 确认（无需再问）：

| 项 | 事实 |
|---|---|
| MinIO 地址 | `http://47.99.72.89:9000`（服务器本机 `127.0.0.1:9000`） |
| bucket | `fish-models` |
| key 前缀 | `models/`，文件名 `<model-id>.onnx` |
| 运行时读取 | `download_models.sh` 启动下载到 `/models`，已存在则跳过 |
| cls 的 key | `models/cls-exp006-seed0.onnx`（**已在下载列表中**） |
| 项目地址 | <https://fish.pengweicheng.cn/>（Nginx 反代，80/443） |

仍待确认（属于接入实现，不影响上传）：

| 项 | 状态 | 负责人 |
|---|---|---|
| cls 运行时接入（ONNX 二次推理、NMS、阈值、health 映射） | 未实现，设计 §6.2 已定义 | 程鹏炜 |
| 上传账号是否新建只写账号、是否轮换现有凭证明文 | 待定 | 程鹏炜 / 维护者 |
| 模型卡与指标是否也放 MinIO（当前 worker 只取 `.onnx`） | 建议放，便于追溯 | 双方 |
