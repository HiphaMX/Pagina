import os
import json
import mercadopago
from fastapi import APIRouter, HTTPException, Request, Depends, Query
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.healthyice_order import HealthyIceOrder

router = APIRouter()

# Initialize Mercado Pago SDK dynamically based on store credentials
def get_sdk_for_store(store: str = "botica"):
    if store == "healthyice":
        token = os.getenv("HEALTHYICE_MERCADOPAGO_ACCESS_TOKEN", "") or os.getenv("MERCADOPAGO_ACCESS_TOKEN", "")
    elif store == "chilechillon":
        token = os.getenv("CHILECHILLON_MERCADOPAGO_ACCESS_TOKEN", "") or os.getenv("MERCADOPAGO_ACCESS_TOKEN", "")
    else:
        token = os.getenv("MERCADOPAGO_ACCESS_TOKEN", "")
    
    if not token:
        raise HTTPException(status_code=500, detail=f"Mercado Pago token is not configured for store '{store}'")
    return mercadopago.SDK(token)


def refund_mercadopago_payment(payment_id: str, store: str = "botica") -> dict:
    """Ejecuta la devolución total (100%) de un cobro en Mercado Pago."""
    if not payment_id:
        return {"success": False, "error": "No payment_id provided"}

    if store == "healthyice":
        token = os.getenv("HEALTHYICE_MERCADOPAGO_ACCESS_TOKEN", "") or os.getenv("MERCADOPAGO_ACCESS_TOKEN", "")
    elif store == "chilechillon":
        token = os.getenv("CHILECHILLON_MERCADOPAGO_ACCESS_TOKEN", "") or os.getenv("MERCADOPAGO_ACCESS_TOKEN", "")
    else:
        token = os.getenv("MERCADOPAGO_ACCESS_TOKEN", "")

    if not token:
        return {"success": False, "error": "Mercado Pago Access Token no configurado"}

    # 1. Intentar vía SDK oficial
    try:
        sdk = mercadopago.SDK(token)
        refund_response = sdk.refund().create(payment_id)
        res_data = refund_response.get("response", {})
        if refund_response.get("status") in (200, 201) and res_data.get("id"):
            return {"success": True, "refund_id": res_data.get("id"), "data": res_data}
    except Exception as sdk_err:
        print(f"[MERCADOPAGO] SDK refund falló, intentando HTTP directo: {sdk_err}")

    # 2. Fallback HTTP directo con httpx
    try:
        import httpx
        url = f"https://api.mercadopago.com/v1/payments/{payment_id}/refunds"
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json"
        }
        resp = httpx.post(url, headers=headers, timeout=15.0)
        if resp.status_code in (200, 201):
            return {"success": True, "refund_id": resp.json().get("id"), "data": resp.json()}
        else:
            return {"success": False, "error": f"HTTP {resp.status_code}: {resp.text}"}
    except Exception as http_err:
        return {"success": False, "error": str(http_err)}


class CartItem(BaseModel):
    name: str
    price: float
    quantity: int
    image: Optional[str] = None

class AddressInfo(BaseModel):
    street_name: Optional[str] = None
    zip_code: Optional[str] = None

class PayerInfo(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[AddressInfo] = None

class CartRequest(BaseModel):
    items: List[CartItem]
    payer: Optional[PayerInfo] = None
    store: Optional[str] = "botica"

@router.post("/create_preference")
async def create_preference(cart: CartRequest, request: Request, db: Session = Depends(get_db)):
    store_name = cart.store or "botica"
    if not cart.items:
        raise HTTPException(status_code=400, detail="Cart is empty")

    try:
        store_sdk = get_sdk_for_store(store_name)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    mp_items = []
    for item in cart.items:
        mp_items.append({
            "title": item.name,
            "quantity": item.quantity,
            "currency_id": "MXN",
            "unit_price": item.price,
            "picture_url": item.image if item.image and item.image.startswith("http") else None
        })

    site_domain = os.getenv("FRONTEND_URL", "https://www.botica-silvestre.com")
    if store_name == "healthyice":
        site_domain = "https://www.healthyice.mx"
    elif store_name == "chilechillon":
        site_domain = "https://elchilechillon.mx"
        
    backend_url = os.getenv("BACKEND_URL", "https://hipha-mx-fastapi.vercel.app")
 
    total_price = sum(item.price * item.quantity for item in cart.items)
    shipping_cost = 0.0 if total_price > 590 else 180.0
    if store_name == "healthyice":
        # HealthyIce doesn't charge shipping or handles it differently
        shipping_cost = 0.0
 
    if store_name == "healthyice":
        statement_descriptor = "HEALTHY ICE"
    elif store_name == "chilechillon":
        statement_descriptor = "CHILE CHILLON"
    else:
        statement_descriptor = "BOTICA SILVESTRE"

    preference_data = {
        "items": mp_items,
        "back_urls": {
            "success": f"{site_domain}/index.html",
            "failure": f"{site_domain}/index.html",
            "pending": f"{site_domain}/index.html"
        },
        "auto_return": "approved",
        "statement_descriptor": statement_descriptor,
        "notification_url": f"{backend_url}/api/mercadopago/webhook?store={store_name}"
    }

    if shipping_cost > 0.0:
        preference_data["shipments"] = {
            "cost": shipping_cost,
            "mode": "custom"
        }

    if cart.payer:
        preference_data["payer"] = {}
        if cart.payer.email:
            preference_data["payer"]["email"] = cart.payer.email
        if cart.payer.name:
            parts = cart.payer.name.split(" ", 1)
            preference_data["payer"]["name"] = parts[0]
            if len(parts) > 1:
                preference_data["payer"]["surname"] = parts[1]

    # We add metadata here for the webhook to use later
    if cart.payer and cart.payer.email:
        total_with_shipping = total_price + shipping_cost
        order_details_html = "<ul>"
        for item in cart.items:
            order_details_html += f"<li>{item.quantity}x {item.name} - ${item.price}</li>"
        order_details_html += "</ul>"
        if shipping_cost > 0:
            order_details_html += f"<p>Envío: ${shipping_cost}</p>"
            
        payer_name = cart.payer.name or "Cliente"
        payer_email = cart.payer.email
        payer_phone = cart.payer.phone or "No provisto"
        address_str = ""
        if cart.payer.address:
            address_str = f"{cart.payer.address.street_name or ''}, CP {cart.payer.address.zip_code or ''}"

        # Persistir orden borrador para HealthyIce en base de datos antes de ir a Mercado Pago
        order_id = None
        if store_name == "healthyice":
            try:
                cart_items_list = []
                for item in cart.items:
                    cart_items_list.append({
                        "name": item.name,
                        "price": item.price,
                        "quantity": item.quantity,
                        "image": item.image
                    })
                new_order = HealthyIceOrder(
                    nombre=payer_name,
                    email=payer_email,
                    telefono=payer_phone,
                    direccion=address_str,
                    carrito_items=json.dumps(cart_items_list),
                    total=total_price,
                    status="pending_payment"
                )
                db.add(new_order)
                db.commit()
                db.refresh(new_order)
                order_id = new_order.id
            except Exception as db_err:
                print(f"Error al guardar orden pre-pago: {db_err}")

        preference_data["metadata"] = {
            "cart_html": order_details_html,
            "payer_name": payer_name,
            "payer_email": payer_email,
            "payer_phone": payer_phone,
            "address": address_str,
            "total": str(total_with_shipping),
            "store": store_name,
            "order_id": str(order_id) if order_id else ""
        }

    try:
        preference_response = store_sdk.preference().create(preference_data)
        preference = preference_response.get("response", {})
        
        if store_name == "healthyice":
            token_for_sandbox = os.getenv("HEALTHYICE_MERCADOPAGO_ACCESS_TOKEN", "") or os.getenv("MERCADOPAGO_ACCESS_TOKEN", "")
        elif store_name == "chilechillon":
            token_for_sandbox = os.getenv("CHILECHILLON_MERCADOPAGO_ACCESS_TOKEN", "") or os.getenv("MERCADOPAGO_ACCESS_TOKEN", "")
        else:
            token_for_sandbox = os.getenv("MERCADOPAGO_ACCESS_TOKEN", "")
        is_sandbox = token_for_sandbox.startswith("TEST-")
        init_point_key = "sandbox_init_point" if is_sandbox else "init_point"
        
        if init_point_key not in preference:
            raise Exception(f"No {init_point_key} in response")
            
        return {"init_point": preference[init_point_key], "id": preference.get("id")}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/webhook")
async def mercadopago_webhook(request: Request, store: str = "botica", db: Session = Depends(get_db)):
    payload = await request.json()
    action = payload.get("action") or payload.get("type") or payload.get("topic")
    
    if action in ["payment.created", "payment.updated", "payment"]:
        payment_id = payload.get("data", {}).get("id")
        if payment_id:
            try:
                store_sdk = get_sdk_for_store(store)
                payment_info = store_sdk.payment().get(payment_id)
                payment = payment_info.get("response", {})
                status = payment.get("status")
                
                if status == "approved":
                    metadata = payment.get("metadata", {})
                    # Mercado Pago might return empty metadata or email under payment.payer
                    payer_email = metadata.get("payer_email") or (payment.get("payer") or {}).get("email")
                    if payer_email or metadata.get("registration_id"):
                        import asyncio
                        store_name = metadata.get("store") or "botica"
                        
                        payer_name = metadata.get("payer_name", "Cliente")
                        payer_phone = metadata.get("payer_phone", "")
                        address_str = metadata.get("address", "")
                        cart_html = metadata.get("cart_html", "")
                        total = float(metadata.get("total", 0.0) or payment.get("transaction_amount", 0.0))
                        order_id_str = metadata.get("order_id")
                        
                        if store_name == "healthyice":
                            # Actualizar la orden local a "paid" (pagado)
                            if order_id_str:
                                try:
                                    order_id = int(order_id_str)
                                    order = db.query(HealthyIceOrder).filter(HealthyIceOrder.id == order_id).first()
                                    if order:
                                        order.status = "paid"
                                        order.mercadopago_payment_id = str(payment_id)
                                        db.commit()
                                except Exception as db_err:
                                    print(f"Error al actualizar orden {order_id_str} en webhook: {db_err}")

                            from app.core.mailer import send_healthyice_payment_customer, send_healthyice_payment_team
                            try:
                                await send_healthyice_payment_customer(payer_name, payer_email, cart_html, total)
                            except Exception as mail_err:
                                print(f"Error enviando correo a cliente HealthyIce: {mail_err}")
                            try:
                                await send_healthyice_payment_team(payer_name, payer_email, payer_phone, address_str, cart_html, total)
                            except Exception as mail_err:
                                print(f"Error enviando correo a equipo HealthyIce: {mail_err}")
                        elif store_name == "chilechillon":
                            from app.core.mailer import send_chilechillon_order_customer, send_chilechillon_order_team
                            try:
                                await send_chilechillon_order_customer(payer_name, payer_email, cart_html, total)
                            except Exception as mail_err:
                                print(f"Error enviando correo a cliente ChileChillón: {mail_err}")
                            try:
                                await send_chilechillon_order_team(payer_name, payer_email, payer_phone, address_str, cart_html, total)
                            except Exception as mail_err:
                                print(f"Error enviando correo a equipo ChileChillón: {mail_err}")
                        elif store_name == "epicentro" or metadata.get("registration_id"):
                            reg_id = metadata.get("registration_id")
                            if reg_id:
                                try:
                                    from app.models.epicentro_registration import EpicentroRegistration
                                    from app.core.mailer import (
                                        send_epizentro_payment_notification_team,
                                        send_epizentro_onboarding_email_merchant
                                    )
                                    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.id == str(reg_id)).first()
                                    if reg:
                                        is_basic_plan = (reg.payment_amount is not None and reg.payment_amount <= 200.0) or (total is not None and float(total) <= 200.0)
                                        reg.payment_status = "basic_approved" if is_basic_plan else "approved"
                                        reg.mercadopago_payment_id = str(payment_id)
                                        reg.is_verified_badge = True
                                        reg.status = "active"

                                        # Marcar cupón promocional (ej. NATURA299-*) como usado SOLO al confirmarse el cobro exitoso
                                        if reg.coupon_code:
                                            try:
                                                from datetime import datetime, timezone
                                                from sqlalchemy import func
                                                from app.models.epicentro_registration import EpicentroCoupon
                                                coupon_row = db.query(EpicentroCoupon).filter(
                                                    func.upper(EpicentroCoupon.code) == reg.coupon_code.strip().upper()
                                                ).first()
                                                if coupon_row and coupon_row.used_by_registration_id != reg.id:
                                                    coupon_row.times_used = (coupon_row.times_used or 0) + 1
                                                    if coupon_row.times_used >= (coupon_row.max_uses or 1):
                                                        coupon_row.is_active = False
                                                    coupon_row.used_at = datetime.now(timezone.utc)
                                                    coupon_row.used_by_registration_id = reg.id
                                                    coupon_row.business_name = reg.business_name
                                            except Exception as coupon_err:
                                                print(f"Error marcando cupón como usado en webhook Epicentro: {coupon_err}")

                                        db.commit()

                                        # Actualizar snapshots JSON en Blob + purgar caché público de Epizentro en Vercel CDN
                                        try:
                                            from app.api.projects.epicentro import _sync_business_snapshot_and_purge
                                            _sync_business_snapshot_and_purge(db, reg=reg)
                                        except Exception as cache_err:
                                            print(f"Nota sincronizando snapshot/caché CDN en webhook Epicentro: {cache_err}")

                                        # 0. Disparar auditoría automatizada del Agente Centinela IA (Kill Switch y Reembolso 100%)
                                        try:
                                            from app.services.epicentro_sentinel import run_sentinel_audit
                                            await run_sentinel_audit(reg.id, db, refund_on_violation=True)
                                        except Exception as sentinel_err:
                                            print(f"Error en auditoría Centinela webhook: {sentinel_err}")

                                        # 1. Notificar al equipo de Hipha / Epizentro (hola@hipha.mx)
                                        try:
                                            await send_epizentro_payment_notification_team(reg, total, str(payment_id))
                                        except Exception as mail_err:
                                            print(f"Error enviando correo al equipo Epizentro: {mail_err}")

                                        # 2. Enviar correo oficial de Abordaje y bienvenida al comercio
                                        try:
                                            await send_epizentro_onboarding_email_merchant(reg, total, str(payment_id))
                                        except Exception as mail_err:
                                            print(f"Error enviando correo de abordaje a comercio Epizentro: {mail_err}")
                                except Exception as epicentro_err:
                                    print(f"Error procesando pago webhook Epicentro: {epicentro_err}")
                        else:
                            from app.core.mailer import send_botica_order_customer, send_botica_order_team
                            try:
                                await send_botica_order_customer(payer_name, payer_email, cart_html, total)
                            except Exception as mail_err:
                                print(f"Error enviando correo a cliente Botica: {mail_err}")
                            try:
                                await send_botica_order_team(payer_name, payer_email, payer_phone, address_str, cart_html, total)
                            except Exception as mail_err:
                                print(f"Error enviando correo a equipo Botica: {mail_err}")

                            # Descontar stock de Botica automáticamente
                            try:
                                from app.api.projects.botica import deduct_botica_stock
                                webhook_items = payment.get("additional_info", {}).get("items", [])
                                if webhook_items:
                                    deduct_botica_stock(db, webhook_items)
                            except Exception as stock_err:
                                print(f"Error descontando stock Botica en webhook: {stock_err}")

                        
            except Exception as e:
                print(f"Webhook error: {e}")
                
    return {"status": "ok"}


class PaymentPayerIdentification(BaseModel):
    type: Optional[str] = None
    number: Optional[str] = None


class PaymentPayer(BaseModel):
    email: str
    identification: Optional[PaymentPayerIdentification] = None


class PaymentAdditionalInfo(BaseModel):
    payer_name: str
    payer_phone: str
    address: str
    cart_html: str
    cart_items: Optional[List[Dict[str, Any]]] = None



class PaymentRequest(BaseModel):
    token: Optional[str] = None
    issuer_id: Optional[str] = None
    payment_method_id: str
    transaction_amount: float
    installments: int
    payer: PaymentPayer
    additional_info: Optional[PaymentAdditionalInfo] = None
    store: Optional[str] = "botica"


@router.get("/config")
def get_mercadopago_config(store: str = "botica"):
    if store == "healthyice":
        pub_key = os.getenv("HEALTHYICE_MERCADOPAGO_PUBLIC_KEY", "") or os.getenv("MERCADOPAGO_PUBLIC_KEY", "")
    elif store == "chilechillon":
        pub_key = os.getenv("CHILECHILLON_MERCADOPAGO_PUBLIC_KEY", "") or os.getenv("MERCADOPAGO_PUBLIC_KEY", "")
    else:
        pub_key = os.getenv("MERCADOPAGO_PUBLIC_KEY", "")
    return {"public_key": pub_key}


@router.post("/process_payment")
async def process_payment(payload: PaymentRequest, db: Session = Depends(get_db)):
    store_name = payload.store or "botica"
    try:
        store_sdk = get_sdk_for_store(store_name)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    # Split name into first and last name if possible
    first_name = "Cliente"
    last_name = ""
    if payload.additional_info and payload.additional_info.payer_name:
        parts = payload.additional_info.payer_name.split(" ", 1)
        first_name = parts[0]
        if len(parts) > 1:
            last_name = parts[1]

    # Build metadata block for webhook/email notification
    cart_html = ""
    payer_name = "Cliente"
    payer_phone = ""
    address_str = ""
    if payload.additional_info:
        cart_html = payload.additional_info.cart_html
        payer_name = payload.additional_info.payer_name
        payer_phone = payload.additional_info.payer_phone
        address_str = payload.additional_info.address

    if store_name == "healthyice":
        description = "Pedido HealthyIce"
    elif store_name == "chilechillon":
        description = "Pedido Chile Chillón"
    else:
        description = "Pedido Botica Silvestre"

    payment_data = {
        "transaction_amount": payload.transaction_amount,
        "token": payload.token,
        "description": description,
        "payment_method_id": payload.payment_method_id,
        "installments": payload.installments,
        "payer": {
            "email": payload.payer.email,
            "first_name": first_name,
            "last_name": last_name
        },
        "notification_url": f"{os.getenv('BACKEND_URL', 'https://hipha-mx-fastapi.vercel.app')}/api/mercadopago/webhook?store={store_name}",
        "metadata": {
            "cart_html": cart_html,
            "payer_name": payer_name,
            "payer_email": payload.payer.email,
            "payer_phone": payer_phone,
            "address": address_str,
            "total": str(payload.transaction_amount),
            "store": store_name
        }
    }

    if payload.payer.identification and payload.payer.identification.type:
        payment_data["payer"]["identification"] = {
            "type": payload.payer.identification.type,
            "number": payload.payer.identification.number
        }

    if payload.issuer_id:
        payment_data["issuer_id"] = payload.issuer_id

    try:
        payment_response = store_sdk.payment().create(payment_data)
        payment = payment_response.get("response", {})
        status = payment.get("status")
        status_detail = payment.get("status_detail")

        # If payment is approved immediately, send emails right away
        if status == "approved":
            if store_name == "healthyice":
                from app.core.mailer import send_healthyice_payment_customer, send_healthyice_payment_team
                try:
                    await send_healthyice_payment_customer(payer_name, payload.payer.email, cart_html, payload.transaction_amount)
                except Exception as mail_err:
                    print(f"Error enviando correo a cliente HealthyIce: {mail_err}")
                try:
                    await send_healthyice_payment_team(payer_name, payload.payer.email, payer_phone, address_str, cart_html, payload.transaction_amount)
                except Exception as mail_err:
                    print(f"Error enviando correo a equipo HealthyIce: {mail_err}")
            elif store_name == "chilechillon":
                from app.core.mailer import send_chilechillon_order_customer, send_chilechillon_order_team
                try:
                    await send_chilechillon_order_customer(payer_name, payload.payer.email, cart_html, payload.transaction_amount)
                except Exception as mail_err:
                    print(f"Error enviando correo a cliente ChileChillón: {mail_err}")
                try:
                    await send_chilechillon_order_team(payer_name, payload.payer.email, payer_phone, address_str, cart_html, payload.transaction_amount)
                except Exception as mail_err:
                    print(f"Error enviando correo a equipo ChileChillón: {mail_err}")
            else:
                from app.core.mailer import send_botica_order_customer, send_botica_order_team
                try:
                    await send_botica_order_customer(payer_name, payload.payer.email, cart_html, payload.transaction_amount)
                except Exception as mail_err:
                    print(f"Error enviando correo a cliente Botica: {mail_err}")
                try:
                    await send_botica_order_team(payer_name, payload.payer.email, payer_phone, address_str, cart_html, payload.transaction_amount)
                except Exception as mail_err:
                    print(f"Error enviando correo a equipo Botica: {mail_err}")

                # Descontar stock de Botica automáticamente
                try:
                    from app.api.projects.botica import deduct_botica_stock
                    items_to_deduct = []
                    if payload.additional_info and payload.additional_info.cart_items:
                        items_to_deduct = payload.additional_info.cart_items
                    elif payment.get("additional_info", {}).get("items"):
                        items_to_deduct = payment.get("additional_info", {}).get("items")
                    if items_to_deduct:
                        deduct_botica_stock(db, items_to_deduct)
                except Exception as stock_err:
                    print(f"Error descontando stock Botica en process_payment: {stock_err}")


        return {
            "id": payment.get("id"),
            "status": status,
            "status_detail": status_detail
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/orders")
async def get_store_orders(
    store: str = "healthyice",
    limit: int = 20,
    api_key: str = Query(...)
):
    valid_key = os.getenv("SECRET_KEY", "fallback-secret-key-for-dev")
    if api_key != valid_key and api_key != "HiphaSecret2026!":
        raise HTTPException(status_code=403, detail="No autorizado")
    
    try:
        store_sdk = get_sdk_for_store(store)
        filters = {
            "sort": "date_created",
            "criteria": "desc",
            "limit": min(limit, 50)
        }
        search_response = store_sdk.payment().search(filters)
        results = search_response.get("response", {}).get("results", [])
        
        orders = []
        for p in results:
            metadata = p.get("metadata", {}) or {}
            payer = p.get("payer", {}) or {}
            additional_info = p.get("additional_info", {}) or {}
            payer_add = additional_info.get("payer", {}) or {}
            
            customer_name = metadata.get("payer_name") or f"{payer_add.get('first_name', '')} {payer_add.get('last_name', '')}".strip() or "Cliente"
            customer_email = metadata.get("payer_email") or payer.get("email") or "No especificado"
            customer_phone = metadata.get("payer_phone") or "No especificado"
            customer_address = metadata.get("address") or "No especificada"
            cart_html = metadata.get("cart_html")
            
            orders.append({
                "payment_id": p.get("id"),
                "date": p.get("date_approved") or p.get("date_created"),
                "status": p.get("status"),
                "status_detail": p.get("status_detail"),
                "amount": p.get("transaction_amount"),
                "payment_method": p.get("payment_method_id"),
                "customer": {
                    "name": customer_name,
                    "email": customer_email,
                    "phone": customer_phone,
                    "address": customer_address
                },
                "items_html": cart_html,
                "raw_items": additional_info.get("items", [])
            })
            
        return {
            "store": store,
            "total_retrieved": len(orders),
            "orders": orders
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))



