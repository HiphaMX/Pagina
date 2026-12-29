#!/usr/bin/env python3
"""
Script CLI para reconstruir todos los snapshots JSON públicos de Epizentro en Vercel Blob.

Uso (requiere DATABASE_URL y BLOB_READ_WRITE_TOKEN en el entorno):
  ./venv/bin/python scripts/rebuild_epizentro_snapshots.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from app.api.projects.epicentro import rebuild_all_epizentro_snapshots
from app.core.database import SessionLocal


def main() -> int:
    db = SessionLocal()
    try:
        res = rebuild_all_epizentro_snapshots(db)
        print(json.dumps(res, ensure_ascii=False, indent=2))
    finally:
        db.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
