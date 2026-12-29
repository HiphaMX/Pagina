"""
Helper centralizado de caché en Vercel Edge CDN y purga instantánea por tags.

Permite servir lecturas públicas de Epizentro desde el CDN de Vercel (sin despertar
Neon Postgres en cada visita) y purgar las etiquetas afectadas inmediatamente cuando
un administrador o comercio guarda cambios.
"""

from __future__ import annotations

import logging
import os
import re
from typing import Iterable, List, Optional

import httpx

logger = logging.getLogger(__name__)

VERCEL_EDGE_CACHE_DELETE_URL = "https://api.vercel.com/v1/edge-cache/dangerously-delete-by-tags"
VERCEL_EDGE_CACHE_INVALIDATE_URL = "https://api.vercel.com/v1/edge-cache/invalidate-by-tags"

DEFAULT_VERCEL_PROJECT = "hipha-mx-fastapi"
DEFAULT_VERCEL_TEAM_ID = "team_Ak6NMQulJy2wR0Lk1GbmijVj"


def _get_vercel_purge_token() -> str:
    return (
        os.getenv("VERCEL_CACHE_PURGE_TOKEN")
        or os.getenv("VERCEL_TOKEN")
        or os.getenv("VERCEL_API_TOKEN")
        or ""
    ).strip()


def has_vercel_purge_credentials() -> bool:
    return bool(_get_vercel_purge_token())


def _sanitize_tag(raw: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._:-]+", "-", str(raw or "").strip().lower()).strip("-")
    return cleaned[:128]


def _normalize_tags(tags: Iterable[str]) -> List[str]:
    seen = set()
    result: List[str] = []
    for raw in tags:
        tag = _sanitize_tag(raw)
        if tag and tag not in seen:
            seen.add(tag)
            result.append(tag)
    return result


def build_public_cache_headers(
    tags: Iterable[str],
    s_maxage_with_purge: int = 3600,
    s_maxage_fallback: int = 120,
    swr_with_purge: int = 86400,
    swr_fallback: int = 600,
) -> dict[str, str]:
    """
    Construye cabeceras HTTP para que el navegador valide contra el CDN (max-age=0)
    mientras Vercel Edge CDN cachea la respuesta (s-maxage) con etiquetas purgables.

    Si aún no hay token de purga configurado en producción, usa automáticamente un
    TTL corto de respaldo (120 s) para reducir >80% el tráfico a Neon sin riesgo de
    datos viejos por horas.
    """
    has_purge = has_vercel_purge_credentials()
    s_maxage = s_maxage_with_purge if has_purge else s_maxage_fallback
    swr = swr_with_purge if has_purge else swr_fallback

    clean_tags = _normalize_tags(tags)
    cc_value = f"public, max-age=0, s-maxage={s_maxage}, stale-while-revalidate={swr}"
    headers = {
        "Cache-Control": cc_value,
        "CDN-Cache-Control": f"public, s-maxage={s_maxage}, stale-while-revalidate={swr}",
    }
    if clean_tags:
        headers["Vercel-Cache-Tag"] = ", ".join(clean_tags)
    return headers


def apply_public_cache_headers(
    response,
    tags: Iterable[str],
    s_maxage_with_purge: int = 3600,
    s_maxage_fallback: int = 120,
    swr_with_purge: int = 86400,
    swr_fallback: int = 600,
) -> None:
    headers = build_public_cache_headers(
        tags=tags,
        s_maxage_with_purge=s_maxage_with_purge,
        s_maxage_fallback=s_maxage_fallback,
        swr_with_purge=swr_with_purge,
        swr_fallback=swr_fallback,
    )
    for k, v in headers.items():
        response.headers[k] = v


def purge_vercel_cache_tags(tags: Iterable[str], hard_delete: bool = True) -> dict:
    """
    Purga etiquetas en Vercel Edge CDN de forma inmediata y segura (nunca lanza
    excepción que interrumpa el guardado de datos en Neon).
    """
    clean_tags = _normalize_tags(tags)
    if not clean_tags:
        return {"skipped": True, "reason": "empty_tags"}

    token = _get_vercel_purge_token()
    if not token:
        return {"skipped": True, "reason": "missing_token", "tags": clean_tags}

    project_id = (
        os.getenv("VERCEL_PROJECT_ID")
        or os.getenv("VERCEL_PROJECT_NAME")
        or DEFAULT_VERCEL_PROJECT
    ).strip()
    team_id = (
        os.getenv("VERCEL_TEAM_ID")
        or os.getenv("VERCEL_ORG_ID")
        or DEFAULT_VERCEL_TEAM_ID
    ).strip()

    vercel_env = (os.getenv("VERCEL_ENV") or "production").strip().lower()
    target = "preview" if vercel_env == "preview" else "production"

    params = {"projectIdOrName": project_id}
    if team_id:
        params["teamId"] = team_id

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }

    # Vercel acepta hasta 16 tags por petición
    batches = [clean_tags[i : i + 16] for i in range(0, len(clean_tags), 16)]
    primary_url = VERCEL_EDGE_CACHE_DELETE_URL if hard_delete else VERCEL_EDGE_CACHE_INVALIDATE_URL
    results = []

    try:
        with httpx.Client(timeout=3.5) as client:
            for batch in batches:
                body = {"tags": batch, "target": target}
                resp = client.post(primary_url, params=params, headers=headers, json=body)
                if resp.status_code >= 400 and hard_delete:
                    # Fallback seguro a soft-invalidation si hard_delete no está habilitado
                    resp = client.post(
                        VERCEL_EDGE_CACHE_INVALIDATE_URL,
                        params=params,
                        headers=headers,
                        json=body,
                    )
                results.append({"status": resp.status_code, "tags": batch})
                if resp.status_code >= 400:
                    logger.warning(
                        f"[VercelCache] Error purgando tags {batch}: HTTP {resp.status_code} - {resp.text[:200]}"
                    )
                else:
                    logger.info(f"[VercelCache] Tags purgados en Vercel CDN ({target}): {batch}")
    except Exception as exc:
        logger.warning(f"[VercelCache] No se pudo purgar CDN (no bloqueante): {exc}")
        return {"ok": False, "error": str(exc), "tags": clean_tags}

    return {"ok": all(r["status"] < 400 for r in results), "results": results}


def _founder_alias_tags(slug_or_name: str) -> List[str]:
    low = (slug_or_name or "").strip().lower()
    aliases: List[str] = []
    if any(k in low for k in ("chill", "chile-chillon", "chilechillon")):
        aliases.extend(["chile-chillon", "chilechillon", "el-chile-chillon", "reg-chile-chillon"])
    elif "botica" in low:
        aliases.extend(["botica-silvestre", "boticasilvestre", "reg-botica-silvestre"])
    elif "amdi" in low:
        aliases.extend(["amdi", "amdi-diseno-interior", "reg-amdi"])
    elif "jessica" in low:
        aliases.extend(["jessica-mendoza", "jessicamendoza"])
    elif "valencia" in low:
        aliases.extend(["valencia-servicios", "valenciaservicios"])
    return aliases


def collect_epizentro_business_tags(
    reg=None,
    slug: Optional[str] = None,
    reg_id: Optional[str] = None,
    extra_tags: Optional[Iterable[str]] = None,
) -> List[str]:
    tags: List[str] = ["epizentro-businesses"]
    candidates: List[str] = []
    if reg is not None:
        if getattr(reg, "slug", None):
            candidates.append(str(reg.slug))
        if getattr(reg, "id", None):
            candidates.append(str(reg.id))
        if getattr(reg, "business_name", None):
            candidates.extend(_founder_alias_tags(str(reg.business_name)))
    if slug:
        candidates.append(str(slug))
        candidates.extend(_founder_alias_tags(str(slug)))
    if reg_id:
        candidates.append(str(reg_id))

    for cand in candidates:
        c = _sanitize_tag(cand)
        if c:
            tags.append(f"epizentro-biz-{c}")
            tags.append(f"epizentro-og-{c}")
            tags.append(f"epizentro-media-{c}")

    if extra_tags:
        tags.extend(extra_tags)
    return _normalize_tags(tags)


def purge_epizentro_business_cache(
    reg=None,
    slug: Optional[str] = None,
    reg_id: Optional[str] = None,
    extra_tags: Optional[Iterable[str]] = None,
) -> dict:
    tags = collect_epizentro_business_tags(
        reg=reg, slug=slug, reg_id=reg_id, extra_tags=extra_tags
    )
    return purge_vercel_cache_tags(tags, hard_delete=True)


def purge_epizentro_cultura_cache(slug: Optional[str] = None, article_id: Optional[str] = None) -> dict:
    tags = ["epizentro-cultura"]
    if slug:
        tags.append(f"epizentro-article-{_sanitize_tag(slug)}")
    if article_id:
        tags.append(f"epizentro-article-{_sanitize_tag(article_id)}")
    return purge_vercel_cache_tags(tags, hard_delete=True)
