from pydantic_settings import BaseSettings
from pydantic import validator
from typing import Union, Optional


class Settings(BaseSettings):
    PROJECT_NAME: str = "HiphaMX API"
    SQLALCHEMY_DATABASE_URI: str = "sqlite:///./database.db"
    SECRET_KEY: str = "fallback-secret-key-for-dev"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 10080

    WEBFLOW_API_TOKEN: str = ""
    WEBFLOW_SITE_ID: str = ""

    SMTP_HOST: str = ""
    SMTP_PORT: Union[int, str] = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    EMAILS_FROM_EMAIL: str = ""
    EMAILS_FROM_NAME: str = ""
    HIPHA_RECAPTCHA_SECRET_KEY: str = ""

    # AMDI Specific SMTP settings
    AMDI_SMTP_HOST: str = ""
    AMDI_SMTP_PORT: Union[int, str] = 587
    AMDI_SMTP_USER: str = ""
    AMDI_SMTP_PASSWORD: str = ""
    AMDI_EMAILS_FROM_EMAIL: str = "contacto@amdi.mx"
    AMDI_EMAILS_FROM_NAME: str = "AMDI | Adriana Medina Diseño Interior"
    AMDI_RECAPTCHA_SECRET_KEY: str = ""

    # CHILECHILLON Specific SMTP settings
    CHILECHILLON_SMTP_HOST: str = ""
    CHILECHILLON_SMTP_PORT: Union[int, str] = 587
    CHILECHILLON_SMTP_USER: str = ""
    CHILECHILLON_SMTP_PASSWORD: str = ""
    CHILECHILLON_EMAILS_FROM_EMAIL: str = ""
    CHILECHILLON_EMAILS_FROM_NAME: str = ""
    CHILECHILLON_RECAPTCHA_SECRET_KEY: str = ""

    # WHITECLEAN Specific SMTP settings
    WHITECLEAN_SMTP_HOST: str = ""
    WHITECLEAN_SMTP_PORT: Union[int, str] = 587
    WHITECLEAN_SMTP_USER: str = ""
    WHITECLEAN_SMTP_PASSWORD: str = ""
    WHITECLEAN_EMAILS_FROM_EMAIL: str = ""
    WHITECLEAN_EMAILS_FROM_NAME: str = ""
    WHITECLEAN_RECAPTCHA_SECRET_KEY: str = ""

    # GRUPOGARI Specific SMTP settings
    GRUPOGARI_SMTP_HOST: str = ""
    GRUPOGARI_SMTP_PORT: Union[int, str] = 587
    GRUPOGARI_SMTP_USER: str = ""
    GRUPOGARI_SMTP_PASSWORD: str = ""
    GRUPOGARI_EMAILS_FROM_EMAIL: str = ""
    GRUPOGARI_EMAILS_FROM_NAME: str = ""
    GRUPOGARI_RECAPTCHA_SECRET_KEY: str = ""

    # VALENCIA Specific SMTP settings
    VALENCIA_SMTP_HOST: str = ""
    VALENCIA_SMTP_PORT: Union[int, str] = 587
    VALENCIA_SMTP_USER: str = ""
    VALENCIA_SMTP_PASSWORD: str = ""
    VALENCIA_EMAILS_FROM_EMAIL: str = ""
    VALENCIA_EMAILS_FROM_NAME: str = ""
    VALENCIA_RECAPTCHA_SECRET_KEY: str = ""

    # BOTICA Specific SMTP settings
    BOTICA_SMTP_HOST: str = ""
    BOTICA_SMTP_PORT: Union[int, str] = 587
    BOTICA_SMTP_USER: str = ""
    BOTICA_SMTP_PASSWORD: str = ""
    BOTICA_EMAILS_FROM_EMAIL: str = ""
    BOTICA_EMAILS_FROM_NAME: str = ""
    BOTICA_RECAPTCHA_SECRET_KEY: str = ""
    BOTICA_ADMIN_PASSWORD: str = ""


    # HEALTHYICE Specific SMTP settings
    HEALTHYICE_SMTP_HOST: str = ""
    HEALTHYICE_SMTP_PORT: Union[int, str] = 587
    HEALTHYICE_SMTP_USER: str = ""
    HEALTHYICE_SMTP_PASSWORD: str = ""
    HEALTHYICE_EMAILS_FROM_EMAIL: str = ""
    HEALTHYICE_EMAILS_FROM_NAME: str = ""
    HEALTHYICE_RECAPTCHA_SECRET_KEY: str = ""

    # UROONCOLOGY Specific SMTP settings (Pendiente de credenciales)
    UROONCOLOGY_SMTP_HOST: str = ""
    UROONCOLOGY_SMTP_PORT: Union[int, str] = 587
    UROONCOLOGY_SMTP_USER: str = ""
    UROONCOLOGY_SMTP_PASSWORD: str = ""
    UROONCOLOGY_EMAILS_FROM_EMAIL: str = ""
    UROONCOLOGY_EMAILS_FROM_NAME: str = ""
    UROONCOLOGY_RECAPTCHA_SECRET_KEY: str = ""

    # UROLOGIAAVANZADA Specific SMTP settings (Pendiente de credenciales)
    UROLOGIAAVANZADA_SMTP_HOST: str = ""
    UROLOGIAAVANZADA_SMTP_PORT: Union[int, str] = 587
    UROLOGIAAVANZADA_SMTP_USER: str = ""
    UROLOGIAAVANZADA_SMTP_PASSWORD: str = ""
    UROLOGIAAVANZADA_EMAILS_FROM_EMAIL: str = ""
    UROLOGIAAVANZADA_EMAILS_FROM_NAME: str = ""
    UROLOGIAAVANZADA_RECAPTCHA_SECRET_KEY: str = ""

    # JESSICAMENDOZA Specific SMTP settings (Pendiente de credenciales)
    JESSICAMENDOZA_SMTP_HOST: str = ""
    JESSICAMENDOZA_SMTP_PORT: Union[int, str] = 587
    JESSICAMENDOZA_SMTP_USER: str = ""
    JESSICAMENDOZA_SMTP_PASSWORD: str = ""
    JESSICAMENDOZA_EMAILS_FROM_EMAIL: str = "jessbienesraices@gmail.com"
    JESSICAMENDOZA_EMAILS_FROM_NAME: str = "Jessica Mendoza Real Estate"
    JESSICAMENDOZA_RECAPTCHA_SECRET_KEY: str = ""

    # LETRERAMA Specific SMTP settings (Pendiente de credenciales)
    LETRERAMA_SMTP_HOST: str = ""
    LETRERAMA_SMTP_PORT: Union[int, str] = 587
    LETRERAMA_SMTP_USER: str = ""
    LETRERAMA_SMTP_PASSWORD: str = ""
    LETRERAMA_EMAILS_FROM_EMAIL: str = ""
    LETRERAMA_EMAILS_FROM_NAME: str = ""
    LETRERAMA_RECAPTCHA_SECRET_KEY: str = ""

    # ONCOLOGIAROBOTICA Specific SMTP settings (Pendiente de credenciales)
    ONCOLOGIAROBOTICA_SMTP_HOST: str = ""
    ONCOLOGIAROBOTICA_SMTP_PORT: Union[int, str] = 587
    ONCOLOGIAROBOTICA_SMTP_USER: str = ""
    ONCOLOGIAROBOTICA_SMTP_PASSWORD: str = ""
    ONCOLOGIAROBOTICA_EMAILS_FROM_EMAIL: str = "Noreply@oncologia-robotica.com"
    ONCOLOGIAROBOTICA_EMAILS_FROM_NAME: str = "Oncología Robótica"
    ONCOLOGIAROBOTICA_NOTIFICATION_EMAIL: str = "oncodiaz.89@gmail.com"
    ONCOLOGIAROBOTICA_CC_EMAIL: str = "hola@hipha.mx"
    ONCOLOGIAROBOTICA_RECAPTCHA_SECRET_KEY: str = ""

    # JAIRODOMINGUEZ Specific SMTP settings (Pendiente de credenciales)
    JAIRODOMINGUEZ_SMTP_HOST: str = ""
    JAIRODOMINGUEZ_SMTP_PORT: Union[int, str] = 587
    JAIRODOMINGUEZ_SMTP_USER: str = ""
    JAIRODOMINGUEZ_SMTP_PASSWORD: str = ""
    JAIRODOMINGUEZ_EMAILS_FROM_EMAIL: str = "r2urodominguez@hotmail.com"
    JAIRODOMINGUEZ_EMAILS_FROM_NAME: str = "Dr. Jairo Domínguez Arroyo | Cirujano Urólogo"
    JAIRODOMINGUEZ_NOTIFICATION_EMAIL: str = "r2urodominguez@hotmail.com"
    JAIRODOMINGUEZ_CC_EMAIL: str = "hola@hipha.mx"
    JAIRODOMINGUEZ_RECAPTCHA_SECRET_KEY: str = ""

    # IEER Specific SMTP settings (Pendiente de credenciales dedicadas)
    IEER_SMTP_HOST: str = ""
    IEER_SMTP_PORT: Union[int, str] = 587
    IEER_SMTP_USER: str = ""
    IEER_SMTP_PASSWORD: str = ""
    IEER_EMAILS_FROM_EMAIL: str = "karla@ieer.com.mx"
    IEER_EMAILS_FROM_NAME: str = "IEER | Ingeniería Especializada en Energías Renovables"
    IEER_NOTIFICATION_EMAIL: str = "karla@ieer.com.mx"
    IEER_CC_EMAIL: str = "hola@hipha.mx"
    IEER_RECAPTCHA_SECRET_KEY: str = ""

    # LINAYPIEL Specific SMTP & Admin settings (Cliente en firme, pendiente de credenciales SMTP dedicadas)
    LINAYPIEL_SMTP_HOST: str = ""
    LINAYPIEL_SMTP_PORT: Union[int, str] = 587
    LINAYPIEL_SMTP_USER: str = ""
    LINAYPIEL_SMTP_PASSWORD: str = ""
    LINAYPIEL_EMAILS_FROM_EMAIL: str = "citas@linaypiel.com"
    LINAYPIEL_EMAILS_FROM_NAME: str = "Lina y Piel Cosmetology"
    LINAYPIEL_NOTIFICATION_EMAIL: str = "hola@hipha.mx"
    LINAYPIEL_CC_EMAIL: str = "hola@hipha.mx"
    LINAYPIEL_ADMIN_PASSWORD: str = ""
    LINAYPIEL_GOOGLE_CALENDAR_ID: str = ""
    LINAYPIEL_GOOGLE_SERVICE_ACCOUNT_JSON: str = ""
    LINAYPIEL_GOOGLE_TIMEZONE: str = "America/Mexico_City"
    LINAYPIEL_RECAPTCHA_SECRET_KEY: str = ""

    # EPIZENTRO Specific SMTP settings (Configurado por definición con SMTP de la agencia Hipha vía _prepare_project_email)
    EPIZENTRO_SMTP_HOST: str = ""
    EPIZENTRO_SMTP_PORT: Union[int, str] = 587
    EPIZENTRO_SMTP_USER: str = ""
    EPIZENTRO_SMTP_PASSWORD: str = ""
    EPIZENTRO_EMAILS_FROM_EMAIL: str = "hola@epizentro.com"
    EPIZENTRO_EMAILS_FROM_NAME: str = "Epizentro"
    EPIZENTRO_NOTIFICATION_EMAIL: str = "hola@hipha.mx"
    EPIZENTRO_CC_EMAIL: str = "hola@hipha.mx"
    EPIZENTRO_RECAPTCHA_SECRET_KEY: str = ""

    # TUKIPA FITNESS Specific SMTP settings (Fallback automático al SMTP de Hipha vía _prepare_project_email)
    TUKIPA_SMTP_HOST: str = ""
    TUKIPA_SMTP_PORT: Union[int, str] = 587
    TUKIPA_SMTP_USER: str = ""
    TUKIPA_SMTP_PASSWORD: str = ""
    TUKIPA_EMAILS_FROM_EMAIL: str = "hola@tukipafitness.com"
    TUKIPA_EMAILS_FROM_NAME: str = "Tukipa Fitness"
    TUKIPA_NOTIFICATION_EMAIL: str = "abel.medher87@gmail.com, tukipafitness@gmail.com"
    TUKIPA_CC_EMAIL: str = "hola@hipha.mx"
    TUKIPA_SHEETS_WEBAPP_URL: str = ""
    TUKIPA_SHEETS_API_TOKEN: str = "TUKIPA_SHEETS_2026_SECRET_K9X4"
    TUKIPA_DASHBOARD_PASSWORD: str = "Tuk1P4F1tN35S"

    GOOGLE_PLACES_API_KEY: str = ""

    # RECONCILIATION Specific Settings (Multi-Entity)
    RECONCILIATION_RFC: str = "DEGF851127TK1"
    RECONCILIATION_IMAP_HOST: str = "mail.hipha.mx"
    RECONCILIATION_IMAP_PORT: Union[int, str] = 993
    RECONCILIATION_IMAP_USER: str = "factura@hipha.mx"
    RECONCILIATION_IMAP_PASSWORD: str = ""
    RECONCILIATION_IMAP_FOLDER: str = "INBOX"

    # Gemini / Imagen 3 API Configuration
    GEMINI_API_KEY: Optional[str] = None

    # HIPHA Entity
    HIPHA_RECON_RFC: str = "DEGF851127TK1"
    HIPHA_RECON_NAME: str = "HIPHA"
    HIPHA_RECON_IMAP_HOST: str = "mail.hipha.mx"
    HIPHA_RECON_IMAP_PORT: Union[int, str] = 993
    HIPHA_RECON_IMAP_USER: str = "factura@hipha.mx"
    HIPHA_RECON_IMAP_PASSWORD: str = ""
    HIPHA_RECON_IMAP_FOLDER: str = "INBOX"

    # AMDI Entity
    AMDI_RECON_RFC: str = "MEHA850118Q96"
    AMDI_RECON_NAME: str = "AMDI"
    AMDI_RECON_IMAP_HOST: str = "mail.amdi.mx"
    AMDI_RECON_IMAP_PORT: Union[int, str] = 993
    AMDI_RECON_IMAP_USER: str = "factura@amdi.mx"
    AMDI_RECON_IMAP_PASSWORD: str = ""
    AMDI_RECON_IMAP_FOLDER: str = "INBOX"

    @validator("SMTP_PORT", pre=True, always=True)
    @classmethod
    def coerce_port(cls, v):
        if v == "" or v is None:
            return 587
        try:
            return int(v)
        except ValueError:
            return 587

    @validator("AMDI_SMTP_HOST", pre=True, always=True)
    @classmethod
    def get_amdi_host(cls, v):
        import os
        return v or os.getenv("AMDI2_SMTP_HOST", "")

    @validator("AMDI_SMTP_PORT", pre=True, always=True)
    @classmethod
    def get_amdi_port(cls, v):
        import os
        port_val = v or os.getenv("AMDI2_SMTP_PORT", "")
        if port_val == "" or port_val is None:
            return 587
        try:
            return int(port_val)
        except ValueError:
            return 587

    @validator("AMDI_SMTP_USER", pre=True, always=True)
    @classmethod
    def get_amdi_user(cls, v):
        import os
        return v or os.getenv("AMDI2_SMTP_USER", "")

    @validator("AMDI_SMTP_PASSWORD", pre=True, always=True)
    @classmethod
    def get_amdi_password(cls, v):
        import os
        return v or os.getenv("AMDI2_SMTP_PASSWORD", "")

    @validator("AMDI_EMAILS_FROM_EMAIL", pre=True, always=True)
    @classmethod
    def get_amdi_from_email(cls, v):
        import os
        return v or os.getenv("AMDI2_EMAILS_FROM_EMAIL", "") or "contacto@amdi.mx"

    @validator("AMDI_EMAILS_FROM_NAME", pre=True, always=True)
    @classmethod
    def get_amdi_from_name(cls, v):
        import os
        return v or os.getenv("AMDI2_EMAILS_FROM_NAME", "") or "AMDI | Adriana Medina Diseño Interior"

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()


def get_reconciliation_entity_config(account_rfc: Optional[str] = None) -> dict:
    import os
    rfc = (account_rfc or "").strip().upper()
    if rfc == settings.AMDI_RECON_RFC.upper() or rfc == "AMDI":
        return {
            "rfc": settings.AMDI_RECON_RFC,
            "name": settings.AMDI_RECON_NAME,
            "host": settings.AMDI_RECON_IMAP_HOST or os.getenv("AMDI_RECON_IMAP_HOST", "mail.amdi.mx"),
            "port": int(settings.AMDI_RECON_IMAP_PORT or os.getenv("AMDI_RECON_IMAP_PORT", 993) or 993),
            "user": settings.AMDI_RECON_IMAP_USER or os.getenv("AMDI_RECON_IMAP_USER", "factura@amdi.mx"),
            "password": settings.AMDI_RECON_IMAP_PASSWORD or os.getenv("AMDI_RECON_IMAP_PASSWORD", ""),
            "folder": settings.AMDI_RECON_IMAP_FOLDER or os.getenv("AMDI_RECON_IMAP_FOLDER", "INBOX"),
        }
    # Default HIPHA
    return {
        "rfc": settings.HIPHA_RECON_RFC,
        "name": settings.HIPHA_RECON_NAME,
        "host": settings.HIPHA_RECON_IMAP_HOST or os.getenv("HIPHA_RECON_IMAP_HOST", "mail.hipha.mx"),
        "port": int(settings.HIPHA_RECON_IMAP_PORT or os.getenv("HIPHA_RECON_IMAP_PORT", 993) or 993),
        "user": settings.HIPHA_RECON_IMAP_USER or os.getenv("HIPHA_RECON_IMAP_USER", "factura@hipha.mx"),
        "password": settings.HIPHA_RECON_IMAP_PASSWORD or settings.RECONCILIATION_IMAP_PASSWORD or os.getenv("HIPHA_RECON_IMAP_PASSWORD", "") or os.getenv("RECONCILIATION_IMAP_PASSWORD", ""),
        "folder": settings.HIPHA_RECON_IMAP_FOLDER or os.getenv("HIPHA_RECON_IMAP_FOLDER", "INBOX"),
    }

