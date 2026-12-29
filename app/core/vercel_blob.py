"""
Cliente ligero para Vercel Blob (HTTP REST API sobre httpx, sin dependencias extra).

Permite subir imágenes Base64 (WebP/JPEG/PNG/SVG) a Vercel Blob CDN y devolver
URLs públicas inmutables (`https://*.public.blob.vercel-storage.com/...`), evitando
almacenar binarios pesados dentro de Neon PostgreSQL.

Diseño 100% seguro (zero-downtime / zero-loss):
- Si `BLOB_READ_WRITE_TOKEN` no está configurado (dev local o tests), retorna el
  valor original sin error.
- Si falla la red en una subida puntual, registra advertencia y conserva el valor
  original para no bloquear nunca el guardado de un comercio.
"""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import os
import re
from typing import Any, Optional, Tuple
from urllib.parse import urlparse

import httpx

logger = logging.getLogger(__name__)

VERCEL_BLOB_API_BASE = "https://blob.vercel-storage.com"
VERCEL_BLOB_API_VERSION = "7"
_CACHED_BLOB_BASE_URL: Optional[str] = None

MIME_TO_EXT = {
    "image/webp": "webp",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/avif": "avif",
    "image/svg+xml": "svg",
}


def get_blob_token() -> str:
    return (os.getenv("BLOB_READ_WRITE_TOKEN") or "").strip()


def is_blob_configured() -> bool:
    return bool(get_blob_token())


def get_blob_public_base_url() -> Optional[str]:
    """
    Resuelve el dominio público del store de Vercel Blob:
    1) Variable explícita `VERCEL_BLOB_PUBLIC_BASE_URL`
    2) Base URL aprendida de una subida previa en esta instancia
    3) Derivada del token `vercel_blob_rw_<storeId>_<secret>`
    """
    explicit = (os.getenv("VERCEL_BLOB_PUBLIC_BASE_URL") or "").strip().rstrip("/")
    if explicit.startswith("https://"):
        return explicit
    if _CACHED_BLOB_BASE_URL:
        return _CACHED_BLOB_BASE_URL
    token = get_blob_token()
    if not token:
        return None
    parts = token.split("_")
    # Formato estándar: vercel_blob_rw_<storeId>_<secret>
    if len(parts) >= 5 and parts[0] == "vercel" and parts[1] == "blob":
        store_id = parts[3].strip().lower()
        if store_id:
            return f"https://{store_id}.public.blob.vercel-storage.com"
    return None


def _sanitize_segment(raw: str, default: str = "item") -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "-", str(raw or "").strip().lower()).strip("-.")
    return cleaned[:80] or default


def decode_data_uri_image(value: str) -> Optional[Tuple[bytes, str, str]]:
    """
    Decodifica un string `data:image/<tipo>;base64,<payload>`.
    Retorna `(raw_bytes, mime_type, ext)` o `None` si no es un data URI de imagen válido.
    """
    if not isinstance(value, str):
        return None
    s = value.strip()
    if not s.startswith("data:image/") or "," not in s:
        return None
    header, b64_part = s.split(",", 1)
    m = re.match(r"^data:(image/[a-zA-Z0-9.+-]+);base64$", header.strip(), flags=re.IGNORECASE)
    if not m:
        return None
    mime_type = m.group(1).lower()
    ext = MIME_TO_EXT.get(mime_type, "webp")
    try:
        raw_bytes = base64.b64decode(b64_part.strip())
    except Exception as exc:
        logger.warning(f"[VercelBlob] Base64 inválido omitido: {exc}")
        return None
    if not raw_bytes:
        return None
    return raw_bytes, mime_type, ext


def upload_bytes_to_vercel_blob(
    data: bytes,
    pathname: str,
    content_type: str = "image/webp",
    add_random_suffix: bool = False,
    allow_overwrite: bool = True,
    cache_control_max_age: int = 31536000,
) -> Optional[str]:
    """
    Sube bytes directamente a Vercel Blob vía PUT REST API y retorna la URL pública.
    Retorna `None` si no hay token configurado o si ocurre un error de red.
    """
    global _CACHED_BLOB_BASE_URL
    token = get_blob_token()
    if not token or not data:
        return None

    clean_path = pathname.lstrip("/")
    url = f"{VERCEL_BLOB_API_BASE}/{clean_path}"
    headers = {
        "Authorization": f"Bearer {token}",
        "x-api-version": VERCEL_BLOB_API_VERSION,
        "x-content-type": content_type,
        "Content-Type": content_type,
        "x-cache-control-max-age": str(cache_control_max_age),
        "x-add-random-suffix": "1" if add_random_suffix else "0",
        "x-allow-overwrite": "1" if allow_overwrite else "0",
    }

    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.put(url, headers=headers, content=data)
            if resp.status_code >= 400:
                logger.warning(
                    f"[VercelBlob] Error subiendo '{clean_path}': HTTP {resp.status_code} - {resp.text[:200]}"
                )
                return None
            payload = resp.json()
            blob_url = (payload.get("url") or "").strip()
            if blob_url.startswith("https://"):
                parsed = urlparse(blob_url)
                if parsed.scheme and parsed.netloc:
                    _CACHED_BLOB_BASE_URL = f"{parsed.scheme}://{parsed.netloc}"
                return blob_url
            logger.warning(f"[VercelBlob] Respuesta inesperada para '{clean_path}': {payload}")
            return None
    except Exception as exc:
        logger.warning(f"[VercelBlob] Excepción subiendo '{clean_path}': {exc}")
        return None


def put_json_snapshot_to_blob(
    pathname: str,
    data: Any,
    cache_control_max_age: int = 60,
) -> Optional[str]:
    """Publica un snapshot JSON compacto en Vercel Blob sobrescribiendo la ruta fija."""
    if not is_blob_configured():
        return None
    try:
        raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"), default=str).encode("utf-8")
    except Exception as exc:
        logger.warning(f"[VercelBlob] Error serializando snapshot '{pathname}': {exc}")
        return None
    return upload_bytes_to_vercel_blob(
        data=raw,
        pathname=pathname,
        content_type="application/json; charset=utf-8",
        add_random_suffix=False,
        allow_overwrite=True,
        cache_control_max_age=cache_control_max_age,
    )


def fetch_json_snapshot_from_blob(pathname: str, timeout: float = 2.5) -> Optional[Any]:
    """
    Lee un snapshot JSON directamente desde Vercel Blob CDN sin tocar Neon Postgres.
    Retorna `None` si Blob no está configurado, no existe aún (404) o falla la red,
    permitiendo fallback transparente a Neon.
    """
    base_url = get_blob_public_base_url()
    if not base_url:
        return None
    url = f"{base_url}/{pathname.lstrip('/')}"
    try:
        with httpx.Client(timeout=timeout) as client:
            resp = client.get(url, headers={"Cache-Control": "no-cache"})
            if resp.status_code == 200:
                return resp.json()
            return None
    except Exception as exc:
        logger.debug(f"[VercelBlob] Fallback a Neon para snapshot '{pathname}': {exc}")
        return None


def offload_data_uri_to_blob(
    value: Optional[str],
    folder: str,
    name_prefix: str = "img",
) -> Tuple[Optional[str], bool]:
    """
    Si `value` es un `data:image/*;base64,...` y Vercel Blob está configurado, lo sube
    con nombre determinístico por hash SHA-256 (deduplicación automática + caché inmutable)
    y retorna `(blob_url, True)`.

    Si ya es una URL/ruta normal o no hay token configurado, retorna `(value, False)`.
    """
    if not value or not isinstance(value, str):
        return value, False
    s = value.strip()
    if not s.startswith("data:image/"):
        return value, False
    if not is_blob_configured():
        return value, False

    decoded = decode_data_uri_image(s)
    if not decoded:
        return value, False

    raw_bytes, mime_type, ext = decoded
    digest = hashlib.sha256(raw_bytes).hexdigest()[:16]
    safe_folder = "/".join(_sanitize_segment(p, "epizentro") for p in folder.strip("/").split("/") if p)
    safe_prefix = _sanitize_segment(name_prefix, "img")
    pathname = f"{safe_folder}/{safe_prefix}-{digest}.{ext}"

    blob_url = upload_bytes_to_vercel_blob(
        data=raw_bytes,
        pathname=pathname,
        content_type=mime_type,
        add_random_suffix=False,
    )
    if blob_url:
        return blob_url, True
    return value, False


def offload_business_media_payload(
    business_key: str,
    cover_photo: Optional[str] = None,
    photos: Any = None,
    microsite_data: Any = None,
) -> Tuple[Optional[str], Any, Any, int]:
    """
    Recorre `cover_photo`, `photos` y `microsite_data` de un comercio y sube a Vercel Blob
    cualquier imagen embebida en Base64, reemplazándola por su URL pública en CDN.

    Retorna `(cover_photo_out, photos_out, microsite_data_out, uploaded_count)`.
    """
    if not is_blob_configured():
        return cover_photo, photos, microsite_data, 0

    safe_biz = _sanitize_segment(business_key, "negocio")
    folder = f"epizentro/businesses/{safe_biz}"
    uploaded = 0

    # 1. cover_photo
    out_cover = cover_photo
    if isinstance(cover_photo, str) and cover_photo.strip().startswith("data:image/"):
        new_url, changed = offload_data_uri_to_blob(cover_photo, folder=folder, name_prefix="cover")
        if changed and new_url:
            out_cover = new_url
            uploaded += 1

    # 2. photos (lista o JSON string)
    out_photos = photos
    if isinstance(photos, list):
        new_list = []
        for idx, item in enumerate(photos):
            if isinstance(item, str) and item.strip().startswith("data:image/"):
                new_url, changed = offload_data_uri_to_blob(item, folder=folder, name_prefix=f"gallery-{idx}")
                if changed and new_url:
                    new_list.append(new_url)
                    uploaded += 1
                    continue
            new_list.append(item)
        out_photos = new_list

    # 3. microsite_data (dict con cover_photo, featured_section.products[].photo, featured_products[].photo)
    out_md = microsite_data
    if isinstance(microsite_data, dict):
        md_copy = dict(microsite_data)
        md_cp = md_copy.get("cover_photo")
        if isinstance(md_cp, str) and md_cp.strip().startswith("data:image/"):
            new_url, changed = offload_data_uri_to_blob(md_cp, folder=folder, name_prefix="cover")
            if changed and new_url:
                md_copy["cover_photo"] = new_url
                uploaded += 1

        if isinstance(md_copy.get("featured_section"), dict):
            fs = dict(md_copy["featured_section"])
            if isinstance(fs.get("products"), list):
                new_prods = []
                for idx, prod in enumerate(fs["products"]):
                    if isinstance(prod, dict):
                        p_copy = dict(prod)
                        ph = p_copy.get("photo")
                        if isinstance(ph, str) and ph.strip().startswith("data:image/"):
                            new_url, changed = offload_data_uri_to_blob(
                                ph, folder=folder, name_prefix=f"prod-{idx}"
                            )
                            if changed and new_url:
                                p_copy["photo"] = new_url
                                uploaded += 1
                        new_prods.append(p_copy)
                    else:
                        new_prods.append(prod)
                fs["products"] = new_prods
            md_copy["featured_section"] = fs

        if isinstance(md_copy.get("featured_products"), list):
            new_legacy = []
            for idx, prod in enumerate(md_copy["featured_products"]):
                if isinstance(prod, dict):
                    p_copy = dict(prod)
                    ph = p_copy.get("photo")
                    if isinstance(ph, str) and ph.strip().startswith("data:image/"):
                        new_url, changed = offload_data_uri_to_blob(
                            ph, folder=folder, name_prefix=f"legacy-{idx}"
                        )
                        if changed and new_url:
                            p_copy["photo"] = new_url
                            uploaded += 1
                    new_legacy.append(p_copy)
                else:
                    new_legacy.append(prod)
            md_copy["featured_products"] = new_legacy

        out_md = md_copy

    return out_cover, out_photos, out_md, uploaded
