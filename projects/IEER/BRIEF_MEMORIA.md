# 📋 BRIEF MEMORIA — IEER (Ingeniería Especializada en Energías Renovables)

> *Este archivo es la memoria viva del proyecto. Se actualiza en cada fase. Todo el equipo de agentes (KAM, BrandMind, DesignFlow, SiteSentinel, GEOPilot) lo lee antes de ejecutar.*

**Proyecto ID:** `IEER-202611`  
**Fecha de inicio:** Noviembre 2026  
**Última actualización:** 2026-12-21  
**Responsable KAM:** KAM v2.0  
**Estado:** `[x] Discovery` → `[x] Estrategia (BrandMind)` → `[x] Producción Web (DesignFlow)` → `[x] Modo Demo Desactivado` → `[x] Alta como Cliente en Firme` → `[ ] Validación DNS Dominio Propio`  

---

## 🏢 DATOS DEL CLIENTE

| Campo | Detalle |
|---|---|
| **Nombre de la marca** | IEER (Ingeniería Especializada en Energías Renovables) |
| **Industria / Nicho** | Alta Ingeniería Solar · Micro-Redes · Almacenamiento Industrial en Litio LFP · Sistemas Off-Grid de Lujo |
| **Dominio oficial** | `ieer.com.mx` (y `www.ieer.com.mx`) |
| **URL provisional / preview** | `https://hipha.mx/ieer/` |
| **Canales de contacto** | WhatsApp: [+52 33 4370 4351](https://wa.me/523343704351) · Correo: `karla@ieer.com.mx` |
| **Titular / Contacto** | Karla Neues Zeitalter |
| **Cobertura Operativa** | Todo el territorio de la República Mexicana |

---

## 🎯 OBJETIVO DEL PROYECTO

> Consolidar a **IEER** como el referente nacional de ingeniería en micro-redes de alta capacidad y sistemas de almacenamiento inteligente en litio, resolviendo la vulnerabilidad de industrias, el bombeo continuo en el campo agropecuario y la total independencia en residencias de descanso y arquitectura de lujo sin depender de las fluctuaciones o ausencias de CFE.

---

## 🎨 DIRECCIÓN DE ARTE & ESTÉTICA
- **Concepto:** *Organic Nature & Luxury Tech* (Fusión de texturas naturales minerales y precisión de ingeniería).
- **Paleta de Colores:**
  - `Fondo Principal:` `#080b0c` (Deep Obsidian Slate / Negro mineral ultra-oscuro)
  - `Cards & Paneles:` `rgba(12, 16, 18, 0.65)`
  - `Acento de Lujo (Energía):` `#a98567` (Warm Bronze / Bronce tierra)
  - `Acento de Luz (Texto):` `#e3ddd5` (Alabaster Cream)
  - `Bordes sutiles:` `rgba(169, 133, 103, 0.12)`
- **Tipografías:**
  - `Display / Títulos:` *Outfit* (pesos ultra-ligeros para elegancia minimalista)
  - `Tech / Badges:` *Space Grotesk* y *Syncopate*
  - `Acento Signature:` *Google Sans Flex* (Semibold 600)

---

## 🏗️ ARQUITECTURA TÉCNICA DEL SITIO
1. **Landing Principal (`index.html`):**
   - Hero interactivo con simulación de inversor y curva solar en tiempo real (Canvas).
   - Módulo de sectores (Industrial, Agropecuario, Residencial Premium, Cargas Críticas).
   - Radar concéntrico de cobertura nacional (estilo Zerocircle).
   - Formulario de consulta técnica conectado a `/api/contact/ieer`.
   - Botón directo de WhatsApp flotante hacia `+52 33 4370 4351`.
2. **Landing Pages Dedicadas por Segmento:**
   - `comercial.html` (`/comercial`): Especializada en almacenamiento BESS comercial e industrial, Peak Shaving, continuidad de línea (<10 ms) y retorno de inversión.
   - `agricola.html` (`/agricola`): Especializada en bombeo solar fotovoltaico de 10 a 150 HP, sustitución de diésel y pivotes/goteo tecnificado.
   - `residencial.html` (`/residencial`): Especializada en residencias de descanso, villas de lujo, cero decibelios e integración arquitectónica coplanar.
3. **IEER Journal (Artículos Técnicos Especializados):**
   - `blog.html`: Repositorio Editorial Completo (`/blog`) con buscador y filtrado interactivo por categorías (Almacenamiento, Micro-Redes, Calidad de Energía, Normativa, Agropecuario).
   - `articulo-autonomia.html`: La Nueva Era de la Autonomía Energética Industrial.
   - `articulo-calidad-energia.html`: Calidad de Energía: El Silencioso Pilar de la Eficiencia.
   - `articulo-offgrid.html`: Integración de Sistemas Off-Grid en Arquitectura Luxury.
   - `articulo-codigo-red.html`: Código de Red 2.0: Guía de Cumplimiento Técnico en Media y Alta Tensión.
   - `articulo-bombeo-solar.html`: Bombeo Solar de Alto Rendimiento en Pozo Profundo y Superficie: Cero Diésel.
   - `articulo-baterias-litio.html`: Baterías Litio LFP vs. Plomo-Ácido: Ciclo de Vida, LCOS y Retorno de Inversión.
4. **Web Agéntica & GEO:**
   - `llms.txt`: Resumen semántico para modelos de lenguaje (Gemini, ChatGPT, Perplexity).
   - `robots.txt`: Permisos explícitos para buscadores y motores de grounding IA.
   - `sitemap.xml`: Índice canónico XML de páginas y artículos técnicos.

---

## 🔐 HISTORIAL DE CAMBIOS Y PROTOCOLOS
- **2026-11-09:** Aprobación de la transición de Prospecto a **Cliente en Firme**.
- **2026-11-09:** Desactivación y retiro definitivo del script modular `hipha-demo-guard.js`.
- **2026-11-09:** Configuración de enrutamiento por host `^(www\.)?ieer\.com\.mx$` en `vercel.json`.
- **2026-11-09:** Implementación de endpoint de backend `/api/contact/ieer` y funciones SMTP de fallback seguro en `mailer.py`.
- **2026-11-09:** Incorporación a `AgencyClient` en base de datos y al monitoreo continuo de `WebGuardian`.
- **2026-11-10:** Integración de la sección de Comprobación de Experiencia y Certeza Operativa debajo del Hero1 (estilo Design Flow, bento grid de 3 pilares: tiempo de respuesta ≤ 24h, ciclo integral de 4 etapas, y alcances de 5 kW a +100 kW en laboratorios, fábricas, clínicas, spa y hotelería). Despliegue en producción verificado.
- **2026-11-10:** Corrección de geometría adaptativa de la cápsula de navegación.
- **2026-11-10:** Reestructuración editorial de la sección de Blog en `index.html`: retiro del texto 'CONSTRUYENDO EL FUTURO ENERGÉTICO', categorización de las 3 fichas insignias como 'Publicaciones Recientes', incorporación de CTAs 'Ver todas las publicaciones' (cabecera) y 'Ver más publicaciones' (pie). Creación de la página completa `blog.html` (`/blog`) con filtrado dinámico por categorías y enrutamiento configurado en `vercel.json`. Despliegue verificado en producción.
- **2026-11-10 / 2026-11-11:** Limpieza de UI en `index.html`: retiro del botón 'Ver más publicaciones' inferior y de la etiqueta 'IEER Journal · Publicaciones Recientes'. Incorporación de botones CTA 'Ver más' en cada slide del Mega Parallax Slider de Segmentos apuntando a sus respectivas landings (`/comercial`, `/agricola`, `/residencial`). Actualización de opciones del formulario de contacto (Residencial, Complejo Industrial, Hotelería / Spa / Wellness, Hospitales / UCIs / Laboratorios).
- **2026-11-10 / 2026-11-11:** Creación de 3 landings de segmento de mercado con diseño Luxury Tech y UX optimizada en móvil: `comercial.html`, `agricola.html`, `residencial.html`.
- **2026-11-10 / 2026-11-11:** Creación de 3 artículos técnicos completos con análisis matemático, fórmulas de ingeniería, tablas comparativas: `articulo-codigo-red.html`, `articulo-bombeo-solar.html`, `articulo-baterias-litio.html`. Actualización de `blog.html` para enlazar artículos directamente en lugar de enlaces WhatsApp externos. Actualización de `vercel.json` y `llms.txt`, y creación de `sitemap.xml`.
- **2026-11-11 (Ajustes de Diseño & UX Móvil · DesignFlow & KAM):**
  - **Centrado Móvil Total (<= 768px):** Justificación y alineación centrada de títulos, subtítulos, párrafos descriptivos, formularios interactivos, especificaciones técnicas, tarjetas de solución y elementos de interfaz en `index.html` y todas las páginas del ecosistema (`agricola.html`, `comercial.html`, `residencial.html`, `blog.html`, `preguntas-frecuentes.html`, `aviso-de-privacidad.html` y los 6 artículos técnicos del journal).
  - **Homologación de Navbar:** Estandarización de la barra de navegación en cápsula flotante a lo largo de todo el sitio sin variaciones de estilo entre la home y las secciones. Incorporación de animación de hamburguesa a cruz ("X") y fondo desenfocado con `backdrop-filter: blur(20px)` en menús desplegables móviles.
  - **Tipografía de Marca IEER en Navbar:** Aplicación de la tipografía geométrica seleccionada `Syncopate` (`var(--font-future)`, 700, `0.18em` tracking, uppercase) en `.nav-brand-link` sobre la misma posición física en todas las páginas.
  - **Rediseño del Footer & Corrección de Descuadre:** Retiro del isotipo SVG vertical de 180px (`IEER2.svg`) y sustitución por la tipografía de marca `IEER` (`Syncopate`, 1.85rem, letter-spacing `0.22em`, color alabastro `#e3ddd5`), alineando perfectamente la columna de marca con las columnas de Soluciones, Navegación y Contacto en desktop, y centrado visual completo en dispositivos móviles.
  - **Actualización de Autoría del Blog:** Homologación de todas las firmas de los artículos técnicos del journal a `Frank D. // Ingeniería Especializada en Energías Renovables`, actualizando avatares visuales (`FD`), cajas de autor y bloques de metadatos estructurados Schema.org JSON-LD (`TechArticle`).
  - **Ficha Especializada Hospitales & Laboratorios (`comercial.html`):** Sustitución de la ficha de plazas comerciales por *Hospitales & Laboratorios*: icono `ph-hospital`, respaldo eléctrico de grado médico para quirófanos, áreas UCI, equipos de diagnóstico y bancos de reactivos, con especificaciones de transferencia sub-ciclo (<10 ms), cadena de frío 24/7 y cumplimiento normativo NOM-001-SEDE Art. 517.
- **2026-11-11 (Nueva Categoría Industrial, Landing Dedicada & Limpieza de Formularios):**
  - **Retiro de Complejo Industrial en Formularios:** Eliminada la opción `Complejo Industrial` de todos los menús desplegables de formularios de contacto (`comercial.html`, `agricola.html`, `index.html`) para evitar duplicidad y canalizar proyectos industriales hacia su flujo dedicado.
  - **Mega Parallax Slider Home (`index.html`):** Integración de la 4ta categoría **Industrial** (`switchSector(3)`). Adición de fondo con `Assets/industrial_storage.jpg`, botón de navegación 'Industrial' en cápsula superior, título masivo 'INDUSTRIAL' y ficha técnica con badge `CONTINUIDAD PESADA —`, subtítulo *Resiliencia & Código de Red*, descripción técnica sobre sistemas BESS MWh, Peak Shaving y filtrado de armónicos, y botón CTA 'Ver más' enlazado a `/industrial`. Actualización del script de autoplay y swipe táctil con módulo dinámico (`totalSectors`).
  - **Nueva Landing Industrial (`industrial.html`):** Creación de la página completa de alta ingeniería para el sector industrial y BESS (`/industrial`), con diseño Luxury Tech & Heavy Engineering, hero con `industrial_storage.jpg`, métricas clave (<10 ms conmutación sub-ciclo, 100% Código de Red 2.0, MWh capacidad modular BESS), 3 fichas de solución (*Plantas de Manufactura & Ensamblaje*, *Parques Industriales & Logísticos*, *Centros de Datos & Cargas Críticas*), y formulario de diagnóstico especializado con campo de demanda contratada (kW) y giro industrial.
  - **Homologación de Footer en Todo el Ecosistema:** Inclusión de `Industrial` en la columna de Soluciones de las 14 páginas web (`index.html`, `industrial.html`, `comercial.html`, `agricola.html`, `residencial.html`, `blog.html`, `preguntas-frecuentes.html`, `aviso-de-privacidad.html` y los 6 artículos técnicos).
  - **Enrutamiento y Web Agéntica:** Regla limpia agregada en `vercel.json` (`/industrial` -> `/projects/IEER/industrial`), actualización de `sitemap.xml` con prioridad 0.9 y cita semántica en `llms.txt`.
- **2026-11-11 (Homologación de Metadatos SEO/OG, Nomenclatura Blog y Footer Industrial):**
  - **Metadatos y Títulos Homologados:** Actualización precisa de etiquetas `<title>` y `og:title` en todas las páginas: Home (`IEER | Ingeniería Especializada en Energías Renovables`), Industrial, Comercial y Servicios, Agrícola (`Bombeo Solar y Continuidad Energética | IEER`), Residencial Luxury (`Autonomía Solar y Confort sin Límites | IEER`), Blog (`IEER Blog | Todas las Publicaciones`) y Preguntas Frecuentes (`Preguntas Frecuentes | IEER Ingeniería Especializada en Energías Renovables`).
  - **Transición Editorial de Journal a Blog:** Homologación en todo el ecosistema de la denominación 'Blog' en reemplazo de 'Journal' (títulos, cápsulas de retorno, enlaces de navegación, badges, textos de botones y enlaces de autor).
  - **Alineación de Enlace en Footer:** Homologación en las 14 páginas del texto de solución a solo `Industrial` (retirando `& BESS`).
- **2026-11-11 (Formulario Home - Sector Industrial):**
  - **Inclusión de Sector Industrial:** Adición de `<option value="Sector Industrial">Sector Industrial</option>` como primera opción de selección en el selector de sector (`#contact-sector`) del formulario de diagnóstico de la página principal (`index.html`), habilitando la recepción y canalización de proyectos industriales desde la Home. Despliegue en producción verificado.
- **2026-11-11 (Badges Hero de Landings de Sector - Retiro de "Segmento"):**
  - **Limpieza de Nomenclatura en Badges:** Eliminación de la palabra `Segmento` en las etiquetas superiores (hero badge capsules) de las 4 landings (`industrial.html`, `agricola.html`, `comercial.html` y `residencial.html`), pasando a ser: *Industrial & Gran Escala*, *Agropecuario & Bombeo Solar*, *Comercial & Servicios* y *Residencial Luxury & Off-Grid*. Despliegue verificado en producción.
- **2026-11-20 (Integración del Logotipo Oficial en Footer y Favicon del Navegador):**
  - **Actualización de Marca en Footer:** Integración del nuevo logotipo oficial vectorizado (`LogoIEER.svg`) en la columna de marca (`.footer-brand`) del footer interactivo en las 14 páginas del ecosistema web (`index.html`, `industrial.html`, `comercial.html`, `agricola.html`, `residencial.html`, `blog.html`, `preguntas-frecuentes.html`, `aviso-de-privacidad.html` y los 6 artículos técnicos del journal).
  - **Estilos Adaptativos y Métricas:** Implementación de `.footer-brand-link` y `.footer-brand-logo` (`height: 40px; width: auto; max-width: 220px; object-fit: contain;`) asegurando preservación de CLS con atributos nativos `width="201"` y `height="40"`, centrado automático en viewport móvil (`<= 768px`) y perfecta alineación con las columnas de Soluciones, Navegación y Contacto en desktop.
  - **Favicon & Icono de Pestañas (`ICO.svg`):** Integración de `ICO.svg` como favicon oficial SVG y Apple Touch Icon en las 14 páginas (`<link rel="icon" type="image/svg+xml" href="/Assets/Logotipo/ICO.svg">` y `<link rel="apple-touch-icon" href="/Assets/Logotipo/ICO.svg">`), actualizando adicionalmente los esquemas semánticos Schema.org JSON-LD para referenciar el logotipo oficial vectorizado `LogoIEER.svg`.
- **2026-11-20 (Prueba de Isotipo ICO.svg en Versión Móvil de Navbar):**
  - **Integración de Isotipo en Navbar Móvil:** Implementación del isotipo oficial en paralelogramo (`ICO.svg`) en la cápsula flotante de navegación móvil (`.nav-brand-link`) con dimensiones compactas (`height: 26px; width: auto; max-height: 28px; width="66"`), logrando máxima pureza visual, amplio respiro negativo y balance simétrico con el botón hamburguesa en las 8 páginas principales con menú de navegación.
- **2026-12-09 (Sección "Descubre más sobre la empresa" + Catálogo IEER v3):**
  - **Nueva Sección Institucional en Home (`#presentacion`):** Integración de tarjeta glassmorphism *Luxury Tech* en `index.html` entre la barra de Métricas (`.metrics`) y Sectores (`#sectores`), con título *"Descubre más sobre la empresa"*, descripción ejecutiva y botón CTA *"Ver Presentación"* conectado al PDF público en Google Drive (`Catálogo IEER completo v3.pdf`, verificado con permiso `anyoneWithLink` / `reader`). Totalmente centrado y adaptativo en móvil (`<= 768px`).
- **2026-12-09 (Sección "Soluciones que entregan certeza" - 9 Familias de Proyecto):**
  - **Nuevo Grid 3×3 en Home (`#soluciones`):** Integración justo arriba de la sección de Blog (`#blog`) en `index.html`, presentando las 9 familias de proyecto del catálogo oficial (*Residencial*, *Comercial*, *Industrial*, *Media tensión*, *Bombeo solar*, *Respaldo y peak shaving*, *Sistemas híbridos*, *Sistemas aislados* y *Proyectos específicos*) con sus rangos técnicos, iconos Phosphor semánticos y estética *Luxury Tech* (centrado completo en desktop y móvil).
- **2026-12-09 (Secciones "Servicios que respaldan" y "Tecnología que integramos"):**
  - **Servicios que respaldan (`#respaldo`):** Integración debajo de `#soluciones` y antes de `#blog` en `index.html`, con badge `RESPALDO`, grid 2×2 (*Análisis de ingeniería*, *Gestoría ante CFE*, *Monitoreo y mantenimiento*, *Garantías extendidas*) y banner destacado de *Soporte técnico con folio y reporte firmado*, todo centrado y con estética *Luxury Tech*.
  - **Tecnología que integramos (`#tecnologia`):** Banda institucional previa al Blog destacando *Growatt · Victron Energy · Lorenz · Luxen · Jinko Solar* y la premisa de selección por ingeniería.
- **2026-12-18 (Ajustes Hero1 - Copy, CTA y Reloj Solar Virtual):**
  - **Párrafo descriptivo Hero1 (`index.html`):** Actualizado con el texto oficial detallando respaldo energético, paneles solares On Grid, plantas de luz autónomas Off Grid, sistemas híbridos, bombeo solar / conversión de motor a solar y análisis de calidad de energía.
  - **CTA Principal Hero1:** Botón `Consultar Proyecto` sustituido por `Inicia tu proyecto aquí`.
  - **Reloj Solar Virtual visible above-the-fold:** Reubicado en la parte superior de `.hero-hud-card` (justo debajo de `Hacienda Los Lobos | Live`, con banda destacada `.hud-virtual-clock`) y optimizado el espaciado vertical de `.hero`, `.hero-content` y `.hero-hud-card` para que el reloj y el monitor sean visibles de inmediato al abrir la página.
  - **Título Hero1:** Simplificado a `Energía sin límites` (combinando alabastro y bronce).
  - **Monitor Hero — Caso Real Hacienda Los Lobos:** Sustituido `IEER Core Monitor` por `Hacienda Los Lobos` (`Caso Real · 20 paneles de 710 W · Tarifa DAC`), incorporando métricas reales en cápsulas (`78 kWh/día`, `$5.50/kWh`, `$429/día`), ticker en vivo `Ahorro Acumulado por Bimestre` (`$25,740.00 MXN`) y curva solar calibrada a `10.21 kW` pico (`78.0 kWh/día` exactos) en tarifa DAC.
  - **Badge Hero1:** Reemplazado `Micro-Redes de Lujo` por `Plantas de luz con baterías de litio`.
  - **Formulario Dinámico `#contacto` ("Arma tu proyecto"):** Invertidos badge (`ENERGÍA INFINITA`) y título (`Arma tu proyecto`). Reestructurado en `01 Datos Generales` (+ campo condicional `Otro` en Sector) y `02 Tipo de solución que necesitas` con 6 ramas condicionales técnicas (`Interconexión (On Grid)`, `Aislado (Off Grid)`, `Bombeo solar`, `Respaldo`, `Híbrido` y `Estudio de calidad de energía`), conectado a `/api/contact/ieer` y correo de notificación en `mailer.py`.
  - **Asset Industrial (`Assets/industrial_storage.jpg`):** Reemplazado logotipo `AURUM ENERGY` por **BALDOR** en verde neón manteniendo intacto el gabinete, iluminación y encuadre (actualizado automáticamente en Home, `industrial.html`, `blog.html` y `articulo-autonomia.html`).
- **2026-12-21 (Homologación Total del Formulario Dinámico en todo el Ecosistema IEER):**
  - **Homologación en las 4 Landings de Sector (`industrial.html`, `residencial.html`, `agricola.html`, `comercial.html`):** Replicada al 100% la arquitectura y lógica condicional del formulario de `index.html`: `01 Datos Generales` (con Sector pre-seleccionado según cada landing + opción `Otro` desplegable) y `02 Tipo de solución que necesitas` con las 6 ramas condicionales dinámicas, envío completo (`solucion`, `sector_otro`, `detalles_solucion`) a `/api/contact/ieer` y mensaje de confirmación unificado (*"Un asesor se pondrá en contacto con usted para analizar su proyecto."*).
  - **Submenú `Soluciones` en Navbar + 6 Nuevas Páginas Dedicadas:** Eliminada la sección `#soluciones` del Home (`index.html`), retirado el enlace `Servicios` de las 14 navbars, integrado el submenú desplegable `Soluciones` (9 familias, desktop + acordeón móvil), y creadas y nutridas las 6 nuevas páginas (`media-tension.html`, `bombeo-solar.html`, `respaldo-y-peak-shaving.html`, `sistemas-hibridos.html`, `sistemas-aislados.html`, `proyectos-especificos.html`) con estructura completa (`.sector-hero`, `.metrics-section`, `.solutions-section`, formulario dinámico homologado, footer y subfooter) + bloque *Desglose del Proyecto* con datos oficiales del cliente en las 4 landings existentes (`residencial.html`, `comercial.html`, `industrial.html`, `agricola.html`).
