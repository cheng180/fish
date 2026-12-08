"""水下物理退化算子（Jaffe–McGlamey 简化模型）。

对应设计文档：``docs/design/modules/underwater-data-processing.md``。

为什么不用 HSV 色相抖动
-----------------------

死鱼的判据是「鱼体发白、失去镜面反光」。用 ``hsv_h`` 大幅改色相会把发白的死鱼
染成青绿，直接破坏类别判据，等于教模型学噪声。这里改成**按通道衰减 + 后向散射合成**：
红光先掉、蓝绿后掉，颜色变化是物理结果而不是随机涂抹，鱼的明度关系仍然保留。

物理模型
--------

    I_c(x) = J_c(x) · t_c(x) + B_c · (1 − t_c(x)),      t_c = exp(−β_c · d)

``β_c`` 是各通道衰减系数（1/m），``d`` 是拍摄距离（m），``B_c`` 是后向散射的遮罩光
（veiling light）。红光衰减最快，所以水下画面天然偏青绿。

三条设计约束
------------

1. **只改光度、不改几何。** 标注框不需要跟着变换，不存在「框和鱼错位」的风险；
   几何增广仍交给 Ultralytics 自带的 ``fliplr`` / ``scale`` / ``mosaic``。
2. **强度 ``s ∈ [0, 1]`` 只缩放水体效应。** ``s = 0`` 时逐像素返回原图（有断言），
   因此「不配就是关闭」，不会污染既有实验的对照。
3. **参数可复现。** 同一 ``seed`` 必然得到同一组参数，且随机数的**抽取顺序与 ``s`` 无关**，
   所以强度扫描是同一组随机数的缩放版本，强度效应不会被采样噪声掩盖。

用法::

    rng = np.random.default_rng(20261201)
    params = sample_params(rng, strength=0.6)   # 采样一组物理参数
    out = apply(img_u8_rgb, params)             # uint8 HWC RGB 进 / 出
    print(describe(params))                     # 写进 manifest 便于复核
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

import cv2
import numpy as np

__all__ = [
    "UnderwaterParams",
    "STRENGTH_LEVELS",
    "sample_params",
    "apply",
    "describe",
]

#: 证据图与强度扫描使用的五档强度
STRENGTH_LEVELS: tuple[float, ...] = (0.0, 0.25, 0.5, 0.75, 1.0)

# 各通道衰减系数基准值（1/m）。清水典型量级 β_R≈0.4、β_G≈0.11、β_B≈0.07。
# 红光最快，与「水下偏青绿」的观感一致；浑浊水体按强度整体放大。
BETA_BASE = np.array([0.42, 0.115, 0.075], dtype=np.float32)

# 后向散射遮罩光（RGB，归一化亮度）。偏青绿，模拟悬浮颗粒把补光散射回镜头。
# 注意：红光分量必须远低于场景红通道（RAS 原图红通道均值约 0.14），
# 否则「加散射」会同时把被衰减掉的红色补回来，两个效应互相抵消，退化看不出来。
BACKSCATTER_BASE = np.array([0.035, 0.22, 0.26], dtype=np.float32)

# 单张图固定抽 19 个均匀数 + 2 个整数种子；条数改动会让历史参数全部漂移。
_DRAWS = 19


@dataclass(frozen=True)
class UnderwaterParams:
    """一组可复现的水下退化参数。全部数值都会写进 manifest。"""

    strength: float
    depth_m: float
    beta: tuple[float, float, float]
    backscatter: tuple[float, float, float]
    veil_scale: float
    turbidity: float
    turbidity_sigma: float
    vignette: float
    light_gain: float
    light_center: tuple[float, float]
    motion_len: int
    motion_angle: float
    noise_sigma: float
    jpeg_quality: int
    field_seed: int
    noise_seed: int


def _lowfreq_field(rng: np.random.Generator, h: int, w: int,
                   lo: float = 0.85, hi: float = 1.15, cells: int = 4) -> np.ndarray:
    """生成低频乘性场，让散射在画面内有空间起伏，而不是加一层均匀色罩。"""
    grid = rng.uniform(lo, hi, size=(cells, cells)).astype(np.float32)
    return cv2.resize(grid, (w, h), interpolation=cv2.INTER_LINEAR)


def _radial_mask(h: int, w: int) -> np.ndarray:
    """以画面中心为原点的归一化半径平方（0 在中心，1 在四角）。"""
    yy = np.linspace(-1.0, 1.0, h, dtype=np.float32)[:, None]
    xx = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]
    return np.clip((xx * xx + yy * yy) / 2.0, 0.0, 1.0).astype(np.float32)


def _motion_kernel(length: int, angle_deg: float) -> np.ndarray:
    """按角度生成一维运动模糊核。"""
    kernel = np.zeros((length, length), dtype=np.float32)
    kernel[length // 2, :] = 1.0
    rot = cv2.getRotationMatrix2D((length / 2 - 0.5, length / 2 - 0.5), angle_deg, 1.0)
    kernel = cv2.warpAffine(kernel, rot, (length, length))
    total = kernel.sum()
    return kernel / total if total > 0 else kernel


def sample_params(rng: np.random.Generator, strength: float) -> UnderwaterParams:
    """按强度采样一组物理参数。

    ``strength = 0`` 时所有退化量归零，``apply`` 会原样返回输入图像。

    **随机数的抽取顺序与 ``strength`` 无关**（固定抽 19 个均匀数再逐项映射），
    因此同一种子下 ``s=0.25`` 与 ``s=1.0`` 是同一组随机数的缩放版本，
    强度扫描才能直接比较。
    """
    s = float(np.clip(strength, 0.0, 1.0))
    u = rng.random(_DRAWS)
    seeds = rng.integers(0, 2**31 - 1, size=2)

    # 距离保持物理量级（0.8~3.2 m），不随强度变化；强度只缩放「水有多脏」。
    depth = 0.8 + float(u[0]) * 2.4

    # 衰减系数 ±15% 抖动，乘 s 使 s=0 时 t≡1
    beta = BETA_BASE * s * (0.85 + u[1:4].astype(np.float32) * 0.30)

    veil_scale = float(s * (0.50 + u[4] * 1.10))
    backscatter = tuple((BACKSCATTER_BASE * (0.9 + u[5:8].astype(np.float32) * 0.2)).tolist())

    turbidity = float(s * (0.12 + u[8] * 0.50))
    turbidity_sigma = float(s * (1.2 + u[9] * 5.0))

    vignette = float(s * u[10] * 0.65)
    light_gain = float(1.0 + s * u[11] * 0.35)
    light_center = (float(0.15 + u[12] * 0.70), float(0.15 + u[13] * 0.70))

    # 运动模糊：概率随强度上升，是否命中由固定的 u[14] 决定
    if u[14] < 0.6 * s:
        motion_len = int(3 + u[15] * 9)
        motion_angle = float(u[16] * 180.0)
    else:
        motion_len, motion_angle = 0, 0.0

    noise_sigma = float(s * (0.005 + u[17] * 0.045))

    # 视频抽帧链路本身有 JPEG 压缩，按强度下调质量
    jpeg_quality = int(max(35, 95 - s * (20.0 + u[18] * 35.0))) if s > 0 else 95

    return UnderwaterParams(
        strength=s,
        depth_m=depth,
        beta=tuple(float(b) for b in beta),
        backscatter=backscatter,
        veil_scale=veil_scale,
        turbidity=turbidity,
        turbidity_sigma=turbidity_sigma,
        vignette=vignette,
        light_gain=light_gain,
        light_center=light_center,
        motion_len=motion_len,
        motion_angle=motion_angle,
        noise_sigma=noise_sigma,
        jpeg_quality=jpeg_quality,
        field_seed=int(seeds[0]),
        noise_seed=int(seeds[1]),
    )


def apply(img: np.ndarray, params: UnderwaterParams) -> np.ndarray:
    """对 ``uint8 HWC RGB`` 图像施加水下退化，返回同形状 ``uint8``。"""
    if img.ndim != 3 or img.shape[2] != 3:
        raise ValueError(f"需要 HWC RGB 三通道图像，实际 shape={img.shape}")
    if img.dtype != np.uint8:
        raise ValueError(f"需要 uint8 输入，实际 dtype={img.dtype}")

    if params.strength <= 0.0:
        return img.copy()

    h, w = img.shape[:2]
    y = img.astype(np.float32) / 255.0

    # ① 通道衰减 + 后向散射（veiling light 带低频空间起伏）
    t = np.exp(-np.asarray(params.beta, dtype=np.float32) * params.depth_m)  # (3,)
    veil_rgb = np.asarray(params.backscatter, dtype=np.float32) * params.veil_scale * (1.0 - t)
    field = _lowfreq_field(np.random.default_rng(params.field_seed), h, w)
    y = y * t[None, None, :] + (veil_rgb[None, None, :] * field[..., None])

    # ② 浑浊：散射会把图像糊掉并抬升暗部，混合后补一点增益避免整体发灰
    if params.turbidity > 0.0 and params.turbidity_sigma > 0.0:
        blurred = cv2.GaussianBlur(y, (0, 0), params.turbidity_sigma)
        y = (1.0 - params.turbidity) * y + params.turbidity * (blurred * 1.05)

    # ③ 光照不均：径向暗角 + 定向补光（RAS 灯具在桶顶，光斑常在一侧）
    if params.vignette > 0.0:
        y = y * (1.0 - params.vignette * _radial_mask(h, w))[..., None]
    if params.light_gain > 1.0:
        cy = int(params.light_center[0] * (h - 1))
        cx = int(params.light_center[1] * (w - 1))
        yy = np.arange(h, dtype=np.float32)[:, None] - cy
        xx = np.arange(w, dtype=np.float32)[None, :] - cx
        sigma = max(h, w) * 0.35
        spot = np.exp(-(xx * xx + yy * yy) / (2.0 * sigma * sigma))
        y = y * (1.0 + (params.light_gain - 1.0) * spot[..., None])

    # ④ 运动模糊
    if params.motion_len >= 3:
        y = cv2.filter2D(
            y, -1, _motion_kernel(params.motion_len, params.motion_angle),
            borderType=cv2.BORDER_REPLICATE,
        )

    y = np.clip(y, 0.0, 1.0)

    # ⑤ 传感器噪声：亮处噪声大，近似泊松特性
    if params.noise_sigma > 0.0:
        noise_rng = np.random.default_rng(params.noise_seed)
        shot = noise_rng.normal(0.0, params.noise_sigma, size=y.shape).astype(np.float32)
        y = np.clip(y + shot * np.sqrt(np.clip(y, 1e-3, 1.0)), 0.0, 1.0)

    out = np.clip(y * 255.0, 0.0, 255.0).round().astype(np.uint8)

    # ⑥ JPEG 重压缩：源数据是视频抽帧，真实链路也带压缩
    if params.jpeg_quality < 95:
        ok, buf = cv2.imencode(".jpg", out, [int(cv2.IMWRITE_JPEG_QUALITY), params.jpeg_quality])
        if ok:
            out = cv2.imdecode(buf, cv2.IMREAD_COLOR)

    return out


def describe(params: UnderwaterParams) -> dict[str, Any]:
    """把参数摊平成可直接写进 JSON 的字典（浮点保留 4 位，便于比对）。"""
    out: dict[str, Any] = {}
    for key, value in asdict(params).items():
        if isinstance(value, float):
            out[key] = round(value, 4)
        elif isinstance(value, tuple):
            out[key] = [round(v, 4) if isinstance(v, float) else v for v in value]
        else:
            out[key] = value
    return out
