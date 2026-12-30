import os
import json
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from google.analytics.data_v1beta import BetaAnalyticsDataClient
from google.analytics.data_v1beta.types import (
    DateRange,
    Dimension,
    Metric,
    RunReportRequest,
    MetricAggregation,
)

# Diccionario de clientes y sus IDs de propiedad (Fallback estático completo)
CLIENTS = {
    "Botica Silvestre": "536773153",
    "Uro Oncology": "449411973",
    "White Clean": "291043945",
    "Hipha": "536740396",
    "AMDI": "274628817",
    "Dr. Jairo Domínguez": "274579082",
    "Centro de Urología Avanzada": "274665439",
    "DAM Pisos": "527686536",
    "El Ofertón del Piso": "527662743",
    "El Chile Chillón": "544057625",
    "Jessica Mendoza": "547488396",
    "Letrerama": "555315028",
    "Grupo Gari": "555407699",
    "Valencia Servicios": "555402565",
    "Oncología Robótica": "558168081",
    "Epizentro": "563745142",
    "Tukipa Fitness": "572010481",
}

def get_ga4_credentials():
    """Inicializa y retorna las credenciales de Google OAuth usando el token en memoria (env var) o archivo."""
    creds = None

    # 1. Intentar cargar directamente desde variable de entorno (Vercel Serverless)
    ga_token_env = os.environ.get("GA_TOKEN_JSON")
    if ga_token_env:
        try:
            token_data = json.loads(ga_token_env)
            creds = Credentials.from_authorized_user_info(token_data)
        except Exception as e:
            print(f"Error parseando GA_TOKEN_JSON desde variable de entorno: {e}")
            creds = None

    # 2. Si no viene en env var, buscar en filesystem local o /tmp
    if not creds:
        if os.environ.get("VERCEL") == "1":
            secrets_dir = "/tmp/.secrets"
        else:
            secrets_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), '.secrets')
            
        token_file = os.path.join(secrets_dir, 'token.json')
        if os.path.exists(token_file):
            creds = Credentials.from_authorized_user_file(token_file)

    if not creds:
        raise FileNotFoundError("No se encontró el token de acceso de Google Analytics (ni en GA_TOKEN_JSON ni en token.json)")

    # 3. Refrescar token automáticamente si ha expirado
    if creds.expired and creds.refresh_token:
        try:
            creds.refresh(Request())
        except Exception as e:
            print(f"Error refrescando credenciales de Google Analytics: {e}")

    return creds

def get_ga4_client():
    """Inicializa y retorna el cliente de GA4 usando credenciales autenticadas."""
    creds = get_ga4_credentials()
    return BetaAnalyticsDataClient(credentials=creds)

def get_discovered_clients():
    """
    Descubre dinámicamente todas las propiedades de GA4 usando la Admin API.
    Si la API no está disponible o falla, retorna el diccionario estático CLIENTS como fallback.
    """
    try:
        creds = get_ga4_credentials()
        if not creds.valid and creds.refresh_token:
            creds.refresh(Request())

        import requests
        resp = requests.get(
            "https://analyticsadmin.googleapis.com/v1beta/accountSummaries",
            headers={"Authorization": f"Bearer {creds.token}"},
            timeout=8
        )
        if resp.status_code == 200:
            data = resp.json()
            discovered = {}
            for acc in data.get("accountSummaries", []):
                for prop in acc.get("propertySummaries", []):
                    prop_id = prop.get("property", "").replace("properties/", "")
                    # Omitir propiedad de prueba inactiva y ex-clientes dados de baja
                    if prop_id in ("437684943", "537288803"):
                        continue
                    display_name = prop.get("displayName", f"Propiedad {prop_id}")
                    # Normalizar nombres limpios
                    display_name = display_name.replace(" - GA4", "").strip()
                    if display_name.lower() in ("healthyice", "healthy ice"):
                        continue
                    if display_name == "Jessica Mendoza Bienes Raices":
                        display_name = "Jessica Mendoza"
                    elif display_name == "EL OFERTON DEL PISO":
                        display_name = "El Ofertón del Piso"
                    elif display_name == "DAM PISOS":
                        display_name = "DAM Pisos"
                    elif display_name == "Dr Jairo Dominguez":
                        display_name = "Dr. Jairo Domínguez"
                    elif display_name.lower() in ("oncologia robotica", "oncología robótica"):
                        display_name = "Oncología Robótica"
                    if prop_id:
                        discovered[display_name] = prop_id
            if discovered:
                return discovered
    except Exception as e:
        print(f"Info: Usando fallback estático de clientes (Admin API no disponible: {e})")

    return CLIENTS

def get_basic_metrics(property_id: str, start_date: str = "30daysAgo", end_date: str = "today"):
    """Obtiene métricas básicas (nuevos usuarios, total usuarios, vistas) para un periodo dado."""
    try:
        client = get_ga4_client()
        request = RunReportRequest(
            property=f"properties/{property_id}",
            dimensions=[Dimension(name="date")],
            metrics=[
                Metric(name="newUsers"),
                Metric(name="activeUsers"),
                Metric(name="screenPageViews")
            ],
            date_ranges=[DateRange(start_date=start_date, end_date=end_date)],
            metric_aggregations=[MetricAggregation.TOTAL]
        )
        response = client.run_report(request)
        
        # Procesar resultados para gráficas
        dates_data = []
        total_new_users = 0
        total_active_users = 0
        total_views = 0
        
        for row in response.rows:
            date_str = row.dimension_values[0].value
            new_u = int(row.metric_values[0].value) if len(row.metric_values) > 0 else 0
            act_u = int(row.metric_values[1].value) if len(row.metric_values) > 1 else 0
            views = int(row.metric_values[2].value) if len(row.metric_values) > 2 else 0
            
            total_new_users += new_u
            total_active_users += act_u
            total_views += views
            
            dates_data.append({
                "date": f"{date_str[:4]}-{date_str[4:6]}-{date_str[6:]}",
                "newUsers": new_u,
                "activeUsers": act_u,
                "views": views
            })
            
        # Ordenar por fecha
        dates_data.sort(key=lambda x: x["date"])

        # Usar totales consolidados desduplicados oficiales de GA4
        if response.totals and len(response.totals[0].metric_values) >= 3:
            tot = response.totals[0]
            summary_new = int(tot.metric_values[0].value)
            summary_active = int(tot.metric_values[1].value)
            summary_views = int(tot.metric_values[2].value)
        else:
            summary_new = total_new_users
            summary_active = total_active_users
            summary_views = total_views
            
        return {
            "summary": {
                "newUsers": summary_new,
                "activeUsers": summary_active,
                "views": summary_views
            },
            "trend": dates_data
        }
    except Exception as e:
        print(f"Error fetching data for property {property_id}: {str(e)}")
        return {"error": str(e), "summary": {"newUsers": 0, "activeUsers": 0, "views": 0}, "trend": []}

def get_top_sections(property_id: str, start_date: str = "30daysAgo", end_date: str = "today", limit: int = 10):
    """Obtiene las secciones más visitadas consolidando visitas por URL canónica."""
    try:
        client = get_ga4_client()
        request = RunReportRequest(
            property=f"properties/{property_id}",
            dimensions=[Dimension(name="pagePath"), Dimension(name="pageTitle")],
            metrics=[Metric(name="screenPageViews")],
            date_ranges=[DateRange(start_date=start_date, end_date=end_date)],
            limit=100
        )
        response = client.run_report(request)
        
        aggregated = {}
        for row in response.rows:
            raw_path = row.dimension_values[0].value or "/"
            # Normalizar path: remover query parameters y barra final innecesaria
            clean_path = raw_path.split('?')[0].split('#')[0].rstrip('/') or '/'
            title = (row.dimension_values[1].value or clean_path).strip()
            views = int(row.metric_values[0].value) if row.metric_values else 0

            if clean_path not in aggregated:
                aggregated[clean_path] = {
                    "path": clean_path,
                    "title": title,
                    "views": views,
                    "max_views": views
                }
            else:
                aggregated[clean_path]["views"] += views
                # Preservar el título asociado al mayor volumen de visitas
                if views > aggregated[clean_path]["max_views"]:
                    aggregated[clean_path]["title"] = title
                    aggregated[clean_path]["max_views"] = views

        sorted_sections = sorted(aggregated.values(), key=lambda s: s["views"], reverse=True)
        return [{
            "path": s["path"],
            "title": s["title"],
            "views": s["views"]
        } for s in sorted_sections[:limit]]
    except Exception as e:
        print(f"Error fetching top sections for property {property_id}: {str(e)}")
        return []

def normalize_traffic_source(source_raw: str) -> str:
    """Normaliza y unifica orígenes de tráfico (ej. subdominios móviles de redes sociales)."""
    s = (source_raw or "").strip().lower()
    if s in ("(direct)", "direct"):
        return "Directo"
    if "google" in s:
        return "Google"
    if "facebook" in s or s.startswith("fb") or "fb.me" in s:
        return "Facebook"
    if "instagram" in s:
        return "Instagram"
    if "whatsapp" in s or "wa.me" in s:
        return "WhatsApp"
    if "chatgpt" in s or "openai" in s:
        return "ChatGPT / AI"
    if "bing" in s:
        return "Bing"
    if "yahoo" in s:
        return "Yahoo"
    if "tiktok" in s:
        return "TikTok"
    if "linkedin" in s:
        return "LinkedIn"
    if "twitter" in s or "t.co" in s or "x.com" in s:
        return "X (Twitter)"
    return source_raw.capitalize()

def get_traffic_sources(property_id: str, start_date: str = "30daysAgo", end_date: str = "today", limit: int = 5):
    """Obtiene los orígenes de tráfico principales consolidando subdominios y fuentes afines."""
    try:
        client = get_ga4_client()
        request = RunReportRequest(
            property=f"properties/{property_id}",
            dimensions=[Dimension(name="sessionSource")],
            metrics=[
                Metric(name="screenPageViews"),
                Metric(name="sessions"),
                Metric(name="activeUsers")
            ],
            date_ranges=[DateRange(start_date=start_date, end_date=end_date)],
            limit=50
        )
        response = client.run_report(request)
        aggregated = {}
        for row in response.rows:
            raw_source = row.dimension_values[0].value
            norm_source = normalize_traffic_source(raw_source)
            views = int(row.metric_values[0].value) if len(row.metric_values) > 0 else 0
            sessions = int(row.metric_values[1].value) if len(row.metric_values) > 1 else 0
            users = int(row.metric_values[2].value) if len(row.metric_values) > 2 else 0

            if norm_source not in aggregated:
                aggregated[norm_source] = {
                    "source": norm_source,
                    "views": views,
                    "sessions": sessions,
                    "users": users
                }
            else:
                aggregated[norm_source]["views"] += views
                aggregated[norm_source]["sessions"] += sessions
                aggregated[norm_source]["users"] += users

        sorted_sources = sorted(aggregated.values(), key=lambda s: s["views"], reverse=True)
        return sorted_sources[:limit]
    except Exception as e:
        print(f"Error fetching traffic sources for property {property_id}: {str(e)}")
        return []


def get_key_events(property_id: str, start_date: str = "30daysAgo", end_date: str = "today"):
    """Obtiene el conteo de los 3 eventos clave de conversión: generate_lead, whatsapp_click y phone_click."""
    counts = {
        "generate_lead": 0,
        "whatsapp_click": 0,
        "phone_click": 0,
        "total_conversions": 0,
    }
    try:
        client = get_ga4_client()
        request = RunReportRequest(
            property=f"properties/{property_id}",
            dimensions=[Dimension(name="eventName")],
            metrics=[Metric(name="eventCount")],
            date_ranges=[DateRange(start_date=start_date, end_date=end_date)],
            limit=100,
        )
        response = client.run_report(request)
        for row in response.rows:
            ev_name = (row.dimension_values[0].value or "").strip()
            ev_count = int(row.metric_values[0].value) if row.metric_values else 0
            if ev_name in ("generate_lead", "whatsapp_click", "phone_click"):
                counts[ev_name] += ev_count
        counts["total_conversions"] = (
            counts["generate_lead"] + counts["whatsapp_click"] + counts["phone_click"]
        )
        return counts
    except Exception as e:
        print(f"Error fetching key events for property {property_id}: {str(e)}")
        return counts

def get_audience_breakdown(property_id: str, start_date: str = "30daysAgo", end_date: str = "today"):
    """Obtiene el desglose de dispositivos, demografía (género y edad) y principales ubicaciones."""
    results = {
        "devices": [],
        "demographics": {
            "gender": [],
            "age": []
        },
        "locations": []
    }
    try:
        client = get_ga4_client()

        # 1. Dispositivos (Móvil vs Desktop vs Tablet)
        try:
            req_dev = RunReportRequest(
                property=f"properties/{property_id}",
                dimensions=[Dimension(name="deviceCategory")],
                metrics=[Metric(name="activeUsers")],
                date_ranges=[DateRange(start_date=start_date, end_date=end_date)]
            )
            res_dev = client.run_report(req_dev)
            for row in res_dev.rows:
                cat = row.dimension_values[0].value
                label = "Móvil" if cat == "mobile" else ("Escritorio" if cat == "desktop" else "Tablet")
                results["devices"].append({
                    "device": label,
                    "raw": cat,
                    "users": int(row.metric_values[0].value) if row.metric_values else 0
                })
        except Exception as ed:
            print(f"Error fetching devices for property {property_id}: {ed}")

        # 2. Demografía (Género y Edad)
        try:
            req_gen = RunReportRequest(
                property=f"properties/{property_id}",
                dimensions=[Dimension(name="userGender")],
                metrics=[Metric(name="activeUsers")],
                date_ranges=[DateRange(start_date=start_date, end_date=end_date)]
            )
            res_gen = client.run_report(req_gen)
            for row in res_gen.rows:
                g = row.dimension_values[0].value
                label_g = "Mujer" if g == "female" else ("Hombre" if g == "male" else g.capitalize())
                results["demographics"]["gender"].append({
                    "gender": label_g,
                    "users": int(row.metric_values[0].value) if row.metric_values else 0
                })
        except Exception as eg:
            print(f"Error fetching gender for property {property_id}: {eg}")

        try:
            req_age = RunReportRequest(
                property=f"properties/{property_id}",
                dimensions=[Dimension(name="userAgeBracket")],
                metrics=[Metric(name="activeUsers")],
                date_ranges=[DateRange(start_date=start_date, end_date=end_date)]
            )
            res_age = client.run_report(req_age)
            for row in res_age.rows:
                results["demographics"]["age"].append({
                    "bracket": row.dimension_values[0].value,
                    "users": int(row.metric_values[0].value) if row.metric_values else 0
                })
        except Exception as ea:
            print(f"Error fetching age for property {property_id}: {ea}")

        # 3. Principales Ciudades / Ubicaciones
        try:
            req_city = RunReportRequest(
                property=f"properties/{property_id}",
                dimensions=[Dimension(name="city")],
                metrics=[Metric(name="activeUsers")],
                date_ranges=[DateRange(start_date=start_date, end_date=end_date)],
                limit=6
            )
            res_city = client.run_report(req_city)
            for row in res_city.rows:
                city_name = row.dimension_values[0].value
                if city_name and city_name != "(not set)":
                    results["locations"].append({
                        "city": city_name,
                        "users": int(row.metric_values[0].value) if row.metric_values else 0
                    })
        except Exception as ec:
            print(f"Error fetching locations for property {property_id}: {ec}")

        return results
    except Exception as e:
        print(f"Error general en get_audience_breakdown para {property_id}: {e}")
        return results

