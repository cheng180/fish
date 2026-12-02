
from __future__ import annotations

import pytest

from modules.classification.src.metrics import calculate_metrics


def test_calculate_metrics():
    matrix = [
        [80, 10, 10],
        [5, 70, 5],
        [3, 7, 0],
    ]

    result = calculate_metrics(matrix)

    live = result["perClass"]["live_fish"]
    dead = result["perClass"]["dead_fish"]

    assert live["tp"] == 80
    assert live["fp"] == 8
    assert live["fn"] == 20
    assert live["precision"] == pytest.approx(80 / 88)
    assert live["recall"] == pytest.approx(0.8)

    assert dead["tp"] == 70
    assert dead["fp"] == 17
    assert dead["fn"] == 10
    assert dead["precision"] == pytest.approx(70 / 87)
    assert dead["recall"] == pytest.approx(0.875)


def test_dead_fish_errors():
    matrix = [
        [80, 10, 10],
        [5, 70, 5],
        [3, 7, 0],
    ]

    result = calculate_metrics(matrix)
    dead = result["deadFish"]

    assert dead["livePredictedAsDead"] == 10
    assert dead["deadPredictedAsLive"] == 5
    assert dead["deadMissed"] == 5


def test_invalid_matrix_size():
    with pytest.raises(ValueError):
        calculate_metrics([[1, 2], [3, 4]])


def test_negative_value_is_rejected():
    with pytest.raises(ValueError):
        calculate_metrics([
            [1, -1, 0],
            [0, 1, 0],
            [0, 0, 0],
        ])
