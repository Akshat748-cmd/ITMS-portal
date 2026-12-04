"""Load shared root .env configuration with stdlib only."""
from __future__ import annotations

import os
from pathlib import Path

ROOT_ENV = Path(__file__).resolve().parent.parent / ".env"


def _load_env(path: Path) -> None:
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, val)


_load_env(ROOT_ENV)

SIM_SEED = int(os.getenv("SIM_SEED", "11"))
SIM_TICK_SECONDS = float(os.getenv("SIM_TICK_SECONDS", "2.0"))
SIM_TIME_SCALE = int(os.getenv("SIM_TIME_SCALE", "30"))
CORS_ORIGINS = [x.strip() for x in os.getenv("CORS_ORIGINS", "*").split(",") if x.strip()]

