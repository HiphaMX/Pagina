#!/usr/bin/env python3
"""
Script de migración zero-downtime: Base64 en Neon -> Vercel Blob CDN (Epizentro).

Uso:
  # 1. Auditoría sin modificar la base de datos:
  ./venv/bin/python scripts/migrate_epizentro_media_to_blob.py --dry-run

  # 2. Migración real (requiere DATABASE_URL y BLOB_READ_WRITE_TOKEN en el entorno):
  ./venv/bin/python scripts/migrate_epizentro_media_to_blob.py --execute --batch-size 20
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from app.api.projects.epicentro import migrate_epizentro_media_batch
from app.core.database import SessionLocal
from app.core.vercel_blob import is_blob_configured


def main() -> int:
    parser = argparse.ArgumentParser(description="Migrar imágenes Base64 de Epizentro en Neon a Vercel Blob CDN.")
    parser.add_argument("--dry-run", action="store_true", help="Solo audita sin modificar la BD (default si no se pasa --execute).")
    parser.add_argument("--execute", action="store_true", help="Ejecuta la migración real a Vercel Blob.")
    parser.add_argument("--batch-size", type=int, default=20, help="Registros por lote (default: 20).")
    args = parser.parse_args()

    dry_run = not args.execute or args.dry_run
    if not dry_run and not is_blob_configured():
        print("ERROR: BLOB_READ_WRITE_TOKEN no está configurado en las variables de entorno.", file=sys.stderr)
        return 1

    db = SessionLocal()
    try:
        iteration = 0
        while True:
            iteration += 1
            res = migrate_epizentro_media_batch(db, dry_run=dry_run, limit=args.batch_size)
            print(f"[Lote {iteration}] {json.dumps(res, ensure_ascii=False)}")
            if dry_run:
                break
            if res["registrations_migrated"] == 0 and res["cultura_media_migrated"] == 0:
                break
            if res["remaining_business_b64"] == 0 and res["remaining_cultura_b64"] == 0:
                break
    finally:
        db.close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
