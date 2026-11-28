import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.models.letrerama_lead import LetreramaLead
from app.core.database import SessionLocal

client = TestClient(app)

def test_letrerama_lead_flow():
    # 1. Enviar cotización desde la landing page
    payload = {
        "nombre": "Restaurante La Parrilla 55",
        "telefono": "33 9988 7766",
        "email": "contacto@laparrilla55.com",
        "empresa": "Parrilla 55 S.A. de C.V.",
        "tiene_vector": "SI",
        "logo_base64": "data:image/svg+xml;base64,PHN2Zz5QYXJyaWxsYTwvc3ZnPg==",
        "logo_filename": "parrilla_logo.svg",
        "tecnica": "letras_3d",
        "medida_ancho": 220.0,
        "medida_alto": 95.0,
        "medida_canto": 8.0,
        "iluminacion": "LED Frontal 6500K",
        "material": "Aluminio rolado negro mate",
        "altura_instalacion": 3.8,
        "direccion_instalacion": "Av. Vallarta 2450, Guadalajara, Jal.",
        "privacidad": True
    }

    response = client.post("/api/contact/letrerama", json=payload)
    assert response.status_code == 200
    assert response.json() == {"message": "Formulario recibido correctamente"}

    # 2. Consultar leads en el endpoint del dashboard
    get_res = client.get("/api/dashboard/letrerama/leads")
    assert get_res.status_code == 200
    data = get_res.json()
    assert "leads" in data
    assert data["total"] >= 1

    # Verificar que el lead recién creado esté presente con sus especificaciones
    found = next((l for l in data["leads"] if l["email"] == "contacto@laparrilla55.com"), None)
    assert found is not None
    assert found["nombre"] == "Restaurante La Parrilla 55"
    assert found["tecnica"] == "letras_3d"
    assert found["medida_ancho"] == 220.0
    assert found["medida_alto"] == 95.0
    assert found["medida_canto"] == 8.0
    assert found["status"] == "NUEVO"
    assert "WEB-" in found["folio"]

    lead_id = found["id"]

    # 3. Obtener detalle por ID
    detail_res = client.get(f"/api/dashboard/letrerama/leads/{lead_id}")
    assert detail_res.status_code == 200
    detail = detail_res.json()
    assert detail["folio"] == found["folio"]
    assert detail["logo_filename"] == "parrilla_logo.svg"

    # 4. Actualizar estatus a COTIZADO
    patch_res = client.patch(
        f"/api/dashboard/letrerama/leads/{lead_id}/status",
        json={"status": "COTIZADO", "notes": "Presupuesto formal enviado por WhatsApp"}
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["lead"]["status"] == "COTIZADO"

    # 5. Verificar estadísticas de dashboard
    stats_res = client.get("/api/dashboard/letrerama/stats")
    assert stats_res.status_code == 200
    stats = stats_res.json()
    assert stats["total_leads"] >= 1
    assert stats["quoted_leads"] >= 1
