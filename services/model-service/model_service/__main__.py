"""``python -m model_service`` 等价于循环 worker。"""

from __future__ import annotations

from .run_worker import main

if __name__ == "__main__":
    raise SystemExit(main())
