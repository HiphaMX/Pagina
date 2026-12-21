import time
import httpx
import logging
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr
from typing import Optional
from app.core.config import settings
from app.core.mailer import (
    send_chilechillon_confirmation_email,
    send_chilechillon_notification_team
)
from app.core.security import verify_recaptcha

router = APIRouter()
logger = logging.getLogger(__name__)

# Mem cache for reviews
_cached_reviews = None
_cached_time = 0.0

class ChileChillonForm(BaseModel):
    nombre: str
    apellido: Optional[str] = ""
    email: EmailStr
    telefono: str
    perfil: str
    mensaje: Optional[str] = ""
    honeypot: Optional[str] = None
    recaptcha_token: Optional[str] = None

def get_local_reviews():
    import os
    import json
    
    try:
        base_path = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        json_path = os.path.join(base_path, "assets", "chilechillon_reviews.json")
        if os.path.exists(json_path):
            with open(json_path, "r", encoding="utf-8") as f:
                return json.load(f)
    except Exception as e:
        logger.error(f"Error reading reviews JSON database: {str(e)}")
        
    return [
        {
            "name": "Rogelio Chávez",
            "initials": "RC",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Es la primera salsa que realmente no solo pica por picar, sino que amplifica el sabor real de las botanas. En mi mesa de fin de semana ya no puede faltar el Habanero."
        },
        {
            "name": "Alina Torres",
            "initials": "AT",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Sus sabores son muy auténticos! Me encanta la de árbol"
        },
        {
            "name": "Josselin M. Sánchez López",
            "initials": "JS",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "De mis favoritas!!! Más la de tatemado"
        },
        {
            "name": "Chef Mario Cárdenas",
            "initials": "MC",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Implementamos las tres salsas de Chile Chillón directamente en nuestra barra de especialidad. La consistencia del sabor y picor lote por lote nos da total seguridad en la cocina."
        },
        {
            "name": "Noe Vazquez",
            "initials": "NV",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Excelentes todas!"
        },
        {
            "name": "Maria Fernanda Lopez Estrada",
            "initials": "ML",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "El mejor de todos"
        },
        {
            "name": "Alejandra Gutiérrez",
            "initials": "AG",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "La rotación de producto es fantástica. El cliente final regresa buscando exactamente el mismo lote debido a la calidad. Ha sido una excelente adición comercial a nuestro catálogo."
        },
        {
            "name": "Adriana Medina",
            "initials": "AM",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Muy buenas salsas, mi favorita es habanero tatemado en mariscos y especialmente en ceviche de atún!! 100% recomendadas!"
        },
        {
            "name": "Jose Juan Alvarez",
            "initials": "JA",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "La salsa tatemada está deliciosa, es mi favorita. Las demás también son excelentes y van con todo."
        },
        {
            "name": "Daniel Moreno",
            "initials": "DM",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Compré el paquete de las 4 salsas (Árbol, Habanero, Tatemado y Negra) y están increíbles. La salsa Negra con soya y ajo asado le dio un toque único a mis mariscos."
        },
        {
            "name": "Jorge Magdaleno",
            "initials": "JM",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Aderezos muy buenos"
        },
        {
            "name": "America Dalila Mejia Ceballos",
            "initials": "AM",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Riquísimas y fácil de acompañar con todo"
        },
        {
            "name": "Sofía Palacios",
            "initials": "SP",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "El servicio y la rapidez de entrega son excepcionales. Además, las botellas llegaron en perfecto estado. Recomiendo ampliamente la salsa Habanero Tatemado."
        },
        {
            "name": "Andrea Bleibero",
            "initials": "AB",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Están deliciosas sus salsas, se mantienen en buen estado en el refrigerador. Y me gustan para mariscos, pastas y pizza"
        },
        {
            "name": "Israel Godinez",
            "initials": "IG",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Excelentes productos, literalmente van con todo."
        },
        {
            "name": "Héctor Ruiz",
            "initials": "HR",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "La salsa de Árbol tiene el picor exacto que buscaba, bien equilibrado y con ingredientes totalmente naturales. Ya se volvió mi favorita para los tacos del diario."
        },
        {
            "name": "Monserrat Hernandez Maximo",
            "initials": "MH",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Las mejores salsas que he probado"
        },
        {
            "name": "Abraham Vazquezo",
            "initials": "AV",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "De lujo los chilitos!!!"
        },
        {
            "name": "Mariana Villanueva",
            "initials": "MV",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Excelente producto para nuestro restaurante. A los comensales les encanta la variedad y el diseño de la botella llama mucho la atención en la mesa. ¡Un éxito total!"
        },
        {
            "name": "Carlos Ortiz",
            "initials": "CO",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Sabor artesanal garantizado. Llevo comprándolas desde hace meses y la consistencia siempre es la misma. Un producto de calidad impecable."
        },
        {
            "name": "Laura Guzmán",
            "initials": "LG",
            "tag": "Cliente Google",
            "stars": 5,
            "text": "Un picante honesto que de verdad respeta el sabor de la comida. La de Habanero Tatemado con cebolla asada es simplemente espectacular."
        }
    ]

def get_fallback_reviews():
    local_reviews = get_local_reviews()
    total = len(local_reviews)
    rating = 5.0
    if total > 0:
        rating = sum(r.get("stars", 5) for r in local_reviews) / total
    return {
        "rating": round(rating, 1),
        "user_ratings_total": total,
        "reviews": local_reviews
    }

@router.post("/chilechillon")
async def submit_chilechillon_form(form_data: ChileChillonForm):
    if form_data.honeypot:
        logger.warning(f"[SPAM DETECTED] Honeypot field filled for Chile Chillón contact form (email: {form_data.email}).")
        return {"message": "Formulario recibido correctamente"}

    # Validar reCAPTCHA v3 de forma estricta (no opcional)
    if not form_data.recaptcha_token or not form_data.recaptcha_token.strip():
        logger.warning(f"[SPAM DETECTED] Missing or empty reCAPTCHA token for Chile Chillón contact form (email: {form_data.email}).")
        return {"message": "Formulario recibido correctamente"}

    secret_key = settings.CHILECHILLON_RECAPTCHA_SECRET_KEY or settings.HIPHA_RECAPTCHA_SECRET_KEY
    is_human = await verify_recaptcha(form_data.recaptcha_token, secret_key, "ChileChillon")
    if not is_human:
        logger.warning(f"[SPAM DETECTED] reCAPTCHA validation failed for Chile Chillón contact form (email: {form_data.email}).")
        return {"message": "Formulario recibido correctamente"}

    customer_email_sent = await send_chilechillon_confirmation_email(form_data)
    team_email_sent = await send_chilechillon_notification_team(form_data)
    
    if not customer_email_sent and not team_email_sent:
        raise HTTPException(status_code=500, detail="Error al enviar correos")
        
    return {"message": "Formulario recibido correctamente"}

@router.get("/reviews/chilechillon")
async def get_chile_chillon_reviews():
    global _cached_reviews, _cached_time
    
    CACHE_DURATION = 86400.0  # 24 hours
    current_time = time.time()
    
    if _cached_reviews and (current_time - _cached_time < CACHE_DURATION):
        return _cached_reviews
        
    api_key = settings.GOOGLE_PLACES_API_KEY
    if not api_key:
        return get_fallback_reviews()
        
    try:
        async with httpx.AsyncClient() as client:
            # 1. Search for Place ID
            search_url = "https://maps.googleapis.com/maps/api/place/findplacefromtext/json"
            search_params = {
                "input": "Chile Chillón, Ocotlán, Jalisco",
                "inputtype": "textquery",
                "fields": "place_id",
                "key": api_key
            }
            search_res = await client.get(search_url, params=search_params)
            search_data = search_res.json()
            
            if search_data.get("status") != "OK" or not search_data.get("candidates"):
                logger.error(f"Google Place Search failed: {search_data}")
                return get_fallback_reviews()
                
            place_id = search_data["candidates"][0]["place_id"]
            
            # 2. Get Place Details
            details_url = "https://maps.googleapis.com/maps/api/place/details/json"
            details_params = {
                "place_id": place_id,
                "fields": "reviews,rating,user_ratings_total",
                "key": api_key,
                "hl": "es"
            }
            details_res = await client.get(details_url, params=details_params)
            details_data = details_res.json()
            
            if details_data.get("status") != "OK":
                logger.error(f"Google Place Details failed: {details_data}")
                return get_fallback_reviews()
                
            result = details_data.get("result", {})
            rating = result.get("rating", 5.0)
            user_ratings_total = result.get("user_ratings_total", 0)
            api_reviews = result.get("reviews", [])
            
            formatted_reviews = []
            for r in api_reviews:
                name = r.get("author_name", "Usuario de Google")
                parts = name.split()
                initials = "".join([p[0].upper() for p in parts if p])[:2] if parts else "G"
                
                formatted_reviews.append({
                    "name": name,
                    "initials": initials,
                    "tag": f"Cliente Google &middot; {r.get('relative_time_description', 'Hace poco')}",
                    "stars": r.get("rating", 5),
                    "text": r.get("text", "")
                })
            
            # Merge Google reviews with local JSON reviews
            local_reviews = get_local_reviews()
            merged_dict = {}
            
            # Seed with local reviews
            for r in local_reviews:
                key = (r["name"].strip().lower(), r["text"].strip().lower()[:50])
                merged_dict[key] = r
                
            # Overwrite or add Google reviews (fresher)
            for r in formatted_reviews:
                key = (r["name"].strip().lower(), r["text"].strip().lower()[:50])
                merged_dict[key] = r
                
            combined_reviews = list(merged_dict.values())
            
            # Fallback to local if no combined reviews
            if not combined_reviews:
                combined_reviews = local_reviews
                
            response_data = {
                "rating": rating,
                "user_ratings_total": max(user_ratings_total, len(combined_reviews)),
                "reviews": combined_reviews
            }
            
            _cached_reviews = response_data
            _cached_time = current_time
            return response_data
            
    except Exception as e:
        logger.error(f"Exception fetching reviews: {str(e)}")
        return get_fallback_reviews()
