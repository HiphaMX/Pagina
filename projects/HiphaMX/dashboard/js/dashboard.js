// Variables globales
const isLocal = window.location.hostname === 'localhost' || 
                window.location.hostname === '127.0.0.1' || 
                window.location.hostname === '' || 
                window.location.protocol === 'file:';

const API_BASE = isLocal ? 'http://localhost:8000/api/dashboard' : '/api/dashboard';
const AUTH_BASE = isLocal ? 'http://localhost:8000/api/auth' : '/api/auth';
const SAT_API_BASE = isLocal ? 'http://localhost:8000/api/sat' : '/api/sat';

let trendChartInstance = null;
let sourceChartInstance = null;
let deviceChartInstance = null;
let sourceReportChartInstance = null;
let currentClientDetailsData = null;

// Elementos del DOM
const loginScreen = document.getElementById('loginScreen');
const loginForm = document.getElementById('loginForm');
const usernameInput = document.getElementById('usernameInput');
const passwordInput = document.getElementById('passwordInput');
const loginError = document.getElementById('loginError');
const dashboardLayout = document.getElementById('dashboardLayout');

const clientListContainer = document.getElementById('clientListContainer');
const dateSelect = document.getElementById('dateRangeSelect');
const trafficCustomDatesContainer = document.getElementById('trafficCustomDatesContainer');
const trafficCustomStartDate = document.getElementById('trafficCustomStartDate');
const trafficCustomEndDate = document.getElementById('trafficCustomEndDate');
const btnApplyTrafficCustomDates = document.getElementById('btnApplyTrafficCustomDates');
const detailsEmptyState = document.getElementById('detailsEmptyState');
const detailsContent = document.getElementById('detailsContent');

// Elementos de Navegación de Pestañas
const navLinkTraffic = document.getElementById('navLinkTraffic');
const navLinkWorkflow = document.getElementById('navLinkWorkflow');
const navLinkClients = document.getElementById('navLinkClients');
const navLinkQuotations = document.getElementById('navLinkQuotations');
const navLinkSocial = document.getElementById('navLinkSocial');
const navLinkReconciliation = document.getElementById('navLinkReconciliation');
const navLinkWebHealth = document.getElementById('navLinkWebHealth');
const trafficSection = document.getElementById('trafficSection');
const workflowSection = document.getElementById('workflowSection');
const clientsSection = document.getElementById('clientsSection');
const quotationsSection = document.getElementById('quotationsSection');
const socialSection = document.getElementById('socialSection');
const reconciliationSection = document.getElementById('reconciliationSection');
const webHealthSection = document.getElementById('webHealthSection');
const headerTitle = document.getElementById('headerTitle');
const headerSubtitle = document.getElementById('headerSubtitle');
const trafficDateSelector = document.getElementById('trafficDateSelector');

// Elementos de Detalle
const elClientName = document.getElementById('detailClientName');
const elKpiNewUsers = document.getElementById('kpiNewUsers');
const elKpiActiveUsers = document.getElementById('kpiActiveUsers');
const elKpiViews = document.getElementById('kpiViews');
const elTopList = document.getElementById('topSectionsList');

// Inicialización
document.addEventListener('DOMContentLoaded', () => {
    // Purgar demos de localStorage preventivamente
    purgeDefaultTasks();
    initSidebarAndMobileControls();

    const token = localStorage.getItem('dashboard_token');
    if (token) {
        showDashboard();
        // Verificar validez del token en segundo plano para evitar sesiones zombies expiradas
        fetch('/api/auth/me', {
            headers: { 'Authorization': `Bearer ${token}` }
        }).then(res => {
            if (res.status === 401 || res.status === 403) {
                handleSessionExpired("Tu sesión ha expirado. Por favor ingresa nuevamente.");
            }
        }).catch(err => {
            console.warn('No se pudo verificar token en inicio:', err);
        });
    } else {
        showLogin();
    }

    loginForm.addEventListener('submit', handleLogin);

    // Eventos de Cerrar Sesión
    const logoutHandler = (e) => {
        if (e) e.preventDefault();
        localStorage.removeItem('dashboard_token');
        showLogin();
    };

    const navLinkLogout = document.getElementById('navLinkLogout');
    if (navLinkLogout) navLinkLogout.addEventListener('click', logoutHandler);

    const btnTopLogout = document.getElementById('btnTopLogout');
    if (btnTopLogout) btnTopLogout.addEventListener('click', logoutHandler);

    // Botón Refrescar
    const btnReloadOverview = document.getElementById('btnReloadOverview');
    if (btnReloadOverview) {
        btnReloadOverview.addEventListener('click', (e) => {
            e.preventDefault();
            loadOverviewData();
            const activeClient = document.querySelector('.client-item.active');
            if (activeClient) {
                loadClientDetails(activeClient.dataset.id, activeClient.dataset.name);
            }
        });
    }

    initTrafficCustomDateDefaults();

    dateSelect.addEventListener('change', () => {
        const customContainer = document.getElementById('trafficCustomDatesContainer');
        if (dateSelect.value === 'custom') {
            if (customContainer) customContainer.classList.remove('hidden');
            initTrafficCustomDateDefaults();
            return;
        } else {
            if (customContainer) customContainer.classList.add('hidden');
        }

        loadOverviewData();
        // Si hay un cliente seleccionado, recargarlo también
        const activeClient = document.querySelector('.client-item.active');
        if (activeClient) {
            loadClientDetails(activeClient.dataset.id, activeClient.dataset.name);
        }
    });

    const btnApplyDates = document.getElementById('btnApplyTrafficCustomDates');
    if (btnApplyDates) {
        btnApplyDates.addEventListener('click', (e) => {
            e.preventDefault();
            loadOverviewData();
            const activeClient = document.querySelector('.client-item.active');
            if (activeClient) {
                loadClientDetails(activeClient.dataset.id, activeClient.dataset.name);
            }
        });
    }

    // Eventos del Modal de Reporte Ejecutivo PDF
    const btnOpenReport = document.getElementById('btnOpenClientReportModal');
    if (btnOpenReport) {
        btnOpenReport.addEventListener('click', (e) => {
            e.preventDefault();
            openClientReportModal();
        });
    }

    const btnCloseReportX = document.getElementById('btnCloseReportModalX');
    if (btnCloseReportX) {
        btnCloseReportX.addEventListener('click', () => closeClientReportModal());
    }

    const btnCloseReportFooter = document.getElementById('btnCloseReportModalFooter');
    if (btnCloseReportFooter) {
        btnCloseReportFooter.addEventListener('click', () => closeClientReportModal());
    }

    const btnPrintPdf = document.getElementById('btnPrintReportPdf');
    if (btnPrintPdf) {
        btnPrintPdf.addEventListener('click', (e) => {
            e.preventDefault();
            printClientReport();
        });
    }

    const btnCopySummary = document.getElementById('btnCopyReportSummary');
    if (btnCopySummary) {
        btnCopySummary.addEventListener('click', (e) => {
            e.preventDefault();
            copyExecutiveReportSummary();
        });
    }

    const btnEmailRep = document.getElementById('btnEmailReport');
    if (btnEmailRep) {
        btnEmailRep.addEventListener('click', (e) => {
            e.preventDefault();
            shareReportViaEmail();
        });
    }

    // Control de Navegación de Pestañas
    if (navLinkWorkflow) {
        navLinkWorkflow.addEventListener('click', (e) => {
            e.preventDefault();
            setActiveTab(navLinkWorkflow, workflowSection);
            headerTitle.textContent = "Flujo de Trabajo Semanal (L-V)";
            headerSubtitle.textContent = "Agenda de entregas de diseño";
            if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
            window.location.hash = 'workflow';
            initWorkflowModule();
        });
    }

    if (navLinkClients) {
        navLinkClients.addEventListener('click', (e) => {
            e.preventDefault();
            setActiveTab(navLinkClients, clientsSection);
            headerTitle.textContent = "Directorio de Clientes & Retainers";
            headerSubtitle.textContent = "Control de suscripciones, fechas de corte y comunicación directa";
            if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
            window.location.hash = 'clients';
            initClientsDirectoryModule();
            loadClientsDirectory();
        });
    }

    if (navLinkQuotations) {
        navLinkQuotations.addEventListener('click', (e) => {
            e.preventDefault();
            setActiveTab(navLinkQuotations, quotationsSection);
            headerTitle.textContent = "Cotizador & Propuestas Ejecutivas";
            headerSubtitle.textContent = "Generador de cotizaciones comerciales y propuestas personalizadas en PDF oficial";
            if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
            window.location.hash = 'quotations';
            initQuotationsModule();
        });
    }

    if (navLinkTraffic) {
        navLinkTraffic.addEventListener('click', (e) => {
            e.preventDefault();
            setActiveTab(navLinkTraffic, trafficSection);
            headerTitle.textContent = "Centro de Control de Tráfico";
            headerSubtitle.textContent = "Clasificación de cuentas por volumen de usuarios nuevos";
            if (trafficDateSelector) trafficDateSelector.classList.remove('hidden');
            window.location.hash = 'traffic';
            loadOverviewData();
        });
    }

    if (navLinkSocial) {
        navLinkSocial.addEventListener('click', (e) => {
            e.preventDefault();
            setActiveTab(navLinkSocial, socialSection);
            headerTitle.textContent = "Observatorio Social Media";
            headerSubtitle.textContent = "Monitoreo y crecimiento de seguidores en Instagram y Facebook";
            if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
            window.location.hash = 'social';
            initSocialObservatoryModule();
            loadSocialObservatory();
        });
    }

    if (navLinkReconciliation) {
        navLinkReconciliation.addEventListener('click', (e) => {
            e.preventDefault();
            setActiveTab(navLinkReconciliation, reconciliationSection);
            headerTitle.textContent = "Conciliación Bancaria & Fiscal";
            headerSubtitle.textContent = "Cruce inteligente de estados de cuenta BBVA contra facturas CFDI (SAT)";
            if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
            window.location.hash = 'reconciliation';
            initReconciliationModule();
            loadReconciliationData();
        });
    }

    if (navLinkWebHealth) {
        navLinkWebHealth.addEventListener('click', (e) => {
            e.preventDefault();
            setActiveTab(navLinkWebHealth, webHealthSection);
            headerTitle.textContent = "Monitoreo Web & Agente Guardián";
            headerSubtitle.textContent = "Auditoría en tiempo real de infraestructura, SSL, correo y GEO de clientes";
            if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
            window.location.hash = 'web-health';
            initWebHealthModule();
            loadWebHealthOverview();
        });
    }
});

function showDashboard() {
    loginScreen.classList.add('hidden');
    dashboardLayout.classList.remove('hidden');
    purgeDefaultTasks();
    initSidebarAndMobileControls();
    
    initClientsDirectoryModule();
    loadClientsDirectory(); // Carga en background para sincronizar los selectores de clientes
    initWorkflowModule();

    // Detección de pestaña por URL hash o parámetro de búsqueda (soporta recarga directa o enlaces profundos)
    const urlParams = new URLSearchParams(window.location.search);
    const deepSearch = urlParams.get('search') || urlParams.get('uuid');
    const currentHash = (window.location.hash || '').toLowerCase();
    if (deepSearch || currentHash === '#reconciliation' || currentHash === '#conciliacion') {
        setActiveTab(navLinkReconciliation, reconciliationSection);
        headerTitle.textContent = "Conciliación Bancaria & Fiscal";
        headerSubtitle.textContent = "Cruce inteligente de estados de cuenta BBVA contra facturas CFDI (SAT)";
        if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
        if (deepSearch) {
            currentReconSearch = deepSearch.trim();
        }
        initReconciliationModule();
        if (deepSearch) {
            const searchInput = document.getElementById('reconSearchInput');
            if (searchInput) searchInput.value = currentReconSearch;
        }
        loadReconciliationData();
    } else if (currentHash === '#web-health' || currentHash === '#webhealth' || currentHash === '#guardian') {
        setActiveTab(navLinkWebHealth, webHealthSection);
        headerTitle.textContent = "Monitoreo Web & Agente Guardián";
        headerSubtitle.textContent = "Auditoría en tiempo real de infraestructura, SSL, correo y GEO de clientes";
        if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
        initWebHealthModule();
        loadWebHealthOverview();
    } else if (currentHash === '#reconciliation' || currentHash === '#conciliacion') {
        setActiveTab(navLinkReconciliation, reconciliationSection);
        headerTitle.textContent = "Conciliación Bancaria & Fiscal";
        headerSubtitle.textContent = "Cruce inteligente de estados de cuenta BBVA contra facturas CFDI (SAT)";
        if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
        initReconciliationModule();
        loadReconciliationData();
    } else if (currentHash === '#clients' || currentHash === '#clientes') {
        setActiveTab(navLinkClients, clientsSection);
        headerTitle.textContent = "Directorio de Clientes & Retainers";
        headerSubtitle.textContent = "Control centralizado de clientes, igualas mensuales y facturación";
        if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
        loadClientsDirectory();
    } else if (currentHash === '#quotations' || currentHash === '#cotizador') {
        setActiveTab(navLinkQuotations, quotationsSection);
        headerTitle.textContent = "Cotizador & Propuestas Ejecutivas";
        headerSubtitle.textContent = "Generador de cotizaciones comerciales y propuestas personalizadas en PDF oficial";
        if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
        initQuotationsModule();
    } else if (currentHash === '#social') {
        setActiveTab(navLinkSocial, socialSection);
        headerTitle.textContent = "Observatorio Social Media";
        headerSubtitle.textContent = "Monitoreo y crecimiento de seguidores en Instagram y Facebook";
        if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
        initSocialObservatoryModule();
        loadSocialObservatory();
    } else if (currentHash === '#traffic' || currentHash === '#trafico') {
        setActiveTab(navLinkTraffic, trafficSection);
        headerTitle.textContent = "Centro de Control de Tráfico";
        headerSubtitle.textContent = "Clasificación de cuentas por volumen de usuarios nuevos";
        if (trafficDateSelector) trafficDateSelector.classList.remove('hidden');
        loadOverviewData();
    } else {
        // Activar por defecto el Flujo Semanal
        setActiveTab(navLinkWorkflow, workflowSection);
        headerTitle.textContent = "Flujo de Trabajo Semanal (L-V)";
        headerSubtitle.textContent = "Agenda de entregas de diseño";
        if (trafficDateSelector) trafficDateSelector.classList.add('hidden');
    }
}

function showLogin() {
    loginScreen.classList.remove('hidden');
    dashboardLayout.classList.add('hidden');
}

async function handleLogin(e) {
    e.preventDefault();
    loginError.classList.add('hidden');

    const username = (usernameInput.value || '').trim();
    const password = passwordInput.value || '';

    // Usar FormData para OAuth2PasswordRequestForm
    const formData = new FormData();
    formData.append('username', username);
    formData.append('password', password);

    const adminEmails = ['hola@hipha.mx', 'efe.creativo@gmail.com', 'contacto@hipha.mx'];
    const isAdminCandidate = adminEmails.includes(username.toLowerCase()) || username.toLowerCase().endsWith('@hipha.mx');

    try {
        const response = await fetch(`${AUTH_BASE}/login`, {
            method: 'POST',
            body: formData
        });

        if (response.ok) {
            const data = await response.json();
            localStorage.setItem('dashboard_token', data.access_token);
            showDashboard();
            return;
        }

        // Si el backend explícitamente rechazó las credenciales con 401
        if (response.status === 401) {
            loginError.textContent = "Usuario o contraseña incorrectos.";
            loginError.classList.remove('hidden');
            return;
        }

        console.warn("Respuesta inesperada del servidor:", response.status);
    } catch (error) {
        console.error("Error al conectar con la API de autenticación:", error);
    }

    loginError.textContent = "Error al conectar con el servidor. Intente nuevamente.";
    loginError.classList.remove('hidden');
}

function handleSessionExpired(customMsg) {
    if (typeof saveQuotationDraftToStorage === 'function') {
        try {
            saveQuotationDraftToStorage();
        } catch (e) {
            console.warn('Error guardando borrador al expirar sesión:', e);
        }
    }
    localStorage.removeItem('dashboard_token');
    showLogin();
    if (loginError) {
        loginError.textContent = customMsg || "Tu sesión ha expirado o no es válida. Por favor ingresa nuevamente.";
        loginError.classList.remove('hidden');
    }
}

function getAuthHeaders() {
    const token = localStorage.getItem('dashboard_token');
    return {
        'Authorization': `Bearer ${token}`
    };
}

// Funciones de gestión de fechas de tráfico
function getSelectedTrafficDates() {
    const val = dateSelect ? dateSelect.value : '30daysAgo';
    if (val === 'custom') {
        const startInput = document.getElementById('trafficCustomStartDate');
        const endInput = document.getElementById('trafficCustomEndDate');
        const start = (startInput && startInput.value) ? startInput.value : '365daysAgo';
        const end = (endInput && endInput.value) ? endInput.value : 'today';

        let diffDays = 365;
        try {
            const d1 = new Date(start);
            const d2 = (end === 'today' || !end) ? new Date() : new Date(end);
            diffDays = Math.max(1, Math.round(Math.abs(d2 - d1) / (1000 * 60 * 60 * 24)));
        } catch (e) {
            diffDays = 365;
        }

        let badge = 'INFORME EJECUTIVO ANUAL';
        if (diffDays <= 14) {
            badge = 'INFORME EJECUTIVO SEMANAL';
        } else if (diffDays <= 45) {
            badge = 'INFORME EJECUTIVO MENSUAL';
        } else if (diffDays <= 135) {
            badge = 'INFORME EJECUTIVO TRIMESTRAL';
        } else if (diffDays <= 270) {
            badge = 'INFORME EJECUTIVO SEMESTRAL';
        } else {
            badge = 'INFORME EJECUTIVO ANUAL';
        }

        return {
            start: start,
            end: end,
            label: `Del ${start} al ${end}`,
            badge: badge,
            diffDays: diffDays
        };
    }

    const labelMap = {
        '7daysAgo': 'Últimos 7 días',
        '30daysAgo': 'Últimos 30 días',
        '90daysAgo': 'Últimos 90 días',
        '180daysAgo': 'Últimos 6 meses',
        '365daysAgo': 'Último año (12 meses)'
    };

    const badgeMap = {
        '7daysAgo': 'INFORME EJECUTIVO SEMANAL',
        '30daysAgo': 'INFORME EJECUTIVO MENSUAL',
        '90daysAgo': 'INFORME EJECUTIVO TRIMESTRAL',
        '180daysAgo': 'INFORME EJECUTIVO SEMESTRAL',
        '365daysAgo': 'INFORME EJECUTIVO ANUAL'
    };

    return {
        start: val,
        end: 'today',
        label: labelMap[val] || val,
        badge: badgeMap[val] || 'INFORME EJECUTIVO ANUAL'
    };
}

function initTrafficCustomDateDefaults() {
    const startInput = document.getElementById('trafficCustomStartDate');
    const endInput = document.getElementById('trafficCustomEndDate');
    if (startInput && !startInput.value) {
        const d = new Date();
        d.setFullYear(d.getFullYear() - 1);
        startInput.value = d.toISOString().split('T')[0];
    }
    if (endInput && !endInput.value) {
        endInput.value = new Date().toISOString().split('T')[0];
    }
}

// Función para cargar el listado general
async function loadOverviewData() {
    clientListContainer.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Sincronizando con Google Analytics...</p></div>';
    
    const dates = getSelectedTrafficDates();
    try {
        const response = await fetch(`${API_BASE}/metrics/overview?start_date=${encodeURIComponent(dates.start)}&end_date=${encodeURIComponent(dates.end)}`, {
            headers: getAuthHeaders()
        });

        if (response.status === 401 || response.status === 403) {
            // Token expirado o inválido, redirigir a login
            localStorage.removeItem('dashboard_token');
            showLogin();
            return;
        }

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.detail || `Error del servidor (${response.status})`);
        }

        const result = await response.json();
        renderClientList(result.data);
    } catch (error) {
        console.error("Error al cargar overview:", error);
        clientListContainer.innerHTML = `<div style="padding:1.5rem; text-align:center;">
            <p style="color: #ff5555; margin-bottom: 0.8rem; font-size: 0.9rem;">⚠️ ${error.message || 'Error de conexión con el servidor.'}</p>
            <button onclick="localStorage.removeItem('dashboard_token'); showLogin();" style="background:var(--accent-cyan); color:#101729; border:none; padding:0.4rem 0.8rem; border-radius:6px; cursor:pointer; font-size:0.8rem; font-weight:600;">Re-iniciar Sesión</button>
        </div>`;
    }
}

function renderClientList(clients) {
    clientListContainer.innerHTML = '';
    
    if(!clients || !Array.isArray(clients) || clients.length === 0) {
        clientListContainer.innerHTML = '<div style="padding:1rem; text-align:center; color:var(--text-muted);"><p>No se encontraron cuentas con métricas para este rango.</p></div>';
        return;
    }

    clients.forEach(client => {
        const item = document.createElement('div');
        item.className = 'client-item';
        item.dataset.id = client.property_id;
        item.dataset.name = client.name;
        
        const newUsers = client.summary.newUsers || 0;
        
        item.innerHTML = `
            <div class="client-info">
                <h4>${client.name}</h4>
                <span>ID: ${client.property_id}</span>
            </div>
            <div class="client-metric">
                <span class="val">+${newUsers.toLocaleString()}</span>
                <span style="font-size:0.75rem; color:var(--text-muted)">Nuevos</span>
            </div>
        `;
        
        item.addEventListener('click', () => {
            // Quitar clase active de todos
            document.querySelectorAll('.client-item').forEach(el => el.classList.remove('active'));
            item.classList.add('active');
            
            loadClientDetails(client.property_id, client.name);
        });
        
        clientListContainer.appendChild(item);
    });
}

async function loadClientDetails(propertyId, clientName) {
    // Mostrar loading state
    detailsEmptyState.classList.add('hidden');
    detailsContent.classList.remove('hidden');
    
    elClientName.textContent = `Cargando ${clientName}...`;
    elKpiNewUsers.textContent = '...';
    elKpiActiveUsers.textContent = '...';
    elKpiViews.textContent = '...';
    elTopList.innerHTML = '';
    
    if (trendChartInstance) {
        trendChartInstance.destroy();
    }

    const dates = getSelectedTrafficDates();
    
    try {
        const response = await fetch(`${API_BASE}/metrics/client/${propertyId}?start_date=${encodeURIComponent(dates.start)}&end_date=${encodeURIComponent(dates.end)}`, {
            headers: getAuthHeaders()
        });

        if (response.status === 401 || response.status === 403) {
            localStorage.removeItem('dashboard_token');
            showLogin();
            return;
        }

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.detail || `Error del servidor (${response.status})`);
        }

        const data = await response.json();
        renderDetails(data);
    } catch (error) {
        console.error("Error cargando detalles", error);
        elClientName.textContent = error.message || "Error al cargar datos";
    }
}


function consolidateTopSections(sections) {
    if (!sections || !Array.isArray(sections)) return [];
    const map = new Map();
    sections.forEach(sec => {
        if (!sec) return;
        const rawPath = sec.path || '/';
        const cleanPath = (rawPath.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/');
        const title = (sec.title || cleanPath).trim();
        const views = parseInt(sec.views, 10) || 0;

        if (!map.has(cleanPath)) {
            map.set(cleanPath, {
                path: cleanPath,
                title: title,
                views: views,
                maxViewsForTitle: views
            });
        } else {
            const existing = map.get(cleanPath);
            existing.views += views;
            if (views > existing.maxViewsForTitle) {
                existing.title = title;
                existing.maxViewsForTitle = views;
            }
        }
    });

    return Array.from(map.values())
        .sort((a, b) => b.views - a.views)
        .map(({ path, title, views }) => ({ path, title, views }));
}

function renderDetails(data) {
    currentClientDetailsData = data;
    elClientName.textContent = data.client.name;
    
    // KPIs
    elKpiNewUsers.textContent = (data.metrics.summary.newUsers || 0).toLocaleString();
    elKpiActiveUsers.textContent = (data.metrics.summary.activeUsers || 0).toLocaleString();
    elKpiViews.textContent = (data.metrics.summary.views || 0).toLocaleString();

    // Indicadores Clave de Conversión (Eventos GA4)
    const keyEvents = data.key_events || {};
    const elKpiLeads = document.getElementById('kpiEventLeads');
    const elKpiWhatsapp = document.getElementById('kpiEventWhatsapp');
    const elKpiPhone = document.getElementById('kpiEventPhone');
    if (elKpiLeads) elKpiLeads.textContent = (keyEvents.generate_lead || 0).toLocaleString();
    if (elKpiWhatsapp) elKpiWhatsapp.textContent = (keyEvents.whatsapp_click || 0).toLocaleString();
    if (elKpiPhone) elKpiPhone.textContent = (keyEvents.phone_click || 0).toLocaleString();
    
    // Top 10 List (Consolidado por URL canónica para evitar duplicados por títulos históricos)
    elTopList.innerHTML = '';
    const consolidated = consolidateTopSections(data.top_sections);
    data.top_sections = consolidated;
    if (consolidated && consolidated.length > 0) {
        consolidated.slice(0, 10).forEach(sec => {
            const li = document.createElement('li');
            li.className = 'top-section-item';
            
            // Limitar longitud del título y limpiar sufijo de precio si existe
            let title = (sec.title || sec.path).replace(/\s*\$\d+(?:\.\d+)?.*$/, '').trim();
            if(title.length > 40) title = title.substring(0, 40) + '...';
            
            li.innerHTML = `
                <span>${title} <span class="top-section-path">${sec.path}</span></span>
                <strong>${sec.views.toLocaleString()} <span style="font-size:0.7rem;font-weight:normal;color:var(--text-muted)">vistas</span></strong>
            `;
            elTopList.appendChild(li);
        });
    } else {
        elTopList.innerHTML = '<li class="top-section-item">No hay datos de páginas.</li>';
    }

    // Gráfica
    renderChart(data.metrics.trend);
    renderSourceChart(data.traffic_sources);
}

function renderChart(trendData) {
    const ctx = document.getElementById('trendChart').getContext('2d');
    
    if (trendChartInstance) {
        trendChartInstance.destroy();
    }
    
    if (!trendData || trendData.length === 0) return;

    const labels = trendData.map(d => {
        // Convertir YYYY-MM-DD a algo más legible
        const parts = d.date.split('-');
        return `${parts[2]}/${parts[1]}`; 
    });
    const dataViews = trendData.map(d => d.views);
    const dataUsers = trendData.map(d => d.newUsers);

    // Gradiente para la línea principal
    let gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(0, 229, 255, 0.5)');   
    gradient.addColorStop(1, 'rgba(0, 229, 255, 0.0)');

    trendChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Vistas de Página',
                    data: dataViews,
                    borderColor: '#00e5ff',
                    backgroundColor: gradient,
                    borderWidth: 2,
                    tension: 0.4,
                    fill: true,
                    pointRadius: 0,
                    pointHoverRadius: 6
                },
                {
                    label: 'Nuevos Usuarios',
                    data: dataUsers,
                    borderColor: '#b388ff',
                    backgroundColor: 'transparent',
                    borderWidth: 2,
                    tension: 0.4,
                    pointRadius: 0,
                    pointHoverRadius: 6
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                legend: {
                    labels: { color: '#94a3b8' }
                }
            },
            scales: {
                x: {
                    grid: { color: 'rgba(148, 163, 184, 0.1)', drawBorder: false },
                    ticks: { color: '#94a3b8', maxTicksLimit: 12 }
                },
                y: {
                    grid: { color: 'rgba(148, 163, 184, 0.1)', drawBorder: false },
                    ticks: { color: '#94a3b8' },
                    beginAtZero: true
                }
            }
        }
    });
}

function renderSourceChart(sourceData) {
    const ctx = document.getElementById('sourceChart').getContext('2d');
    
    if (sourceChartInstance) {
        sourceChartInstance.destroy();
    }
    
    if (!sourceData || sourceData.length === 0) return;

    const labels = sourceData.map(d => d.source);
    const dataViews = sourceData.map(d => d.views);

    sourceChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: dataViews,
                backgroundColor: [
                    '#00e5ff',
                    '#b388ff',
                    '#3b82f6',
                    '#f43f5e',
                    '#f59e0b',
                    '#10b981'
                ],
                borderWidth: 0,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: '#94a3b8', font: { size: 11 } }
                }
            },
            cutout: '70%'
        }
    });
}

// --- Módulo de Reporte Ejecutivo PDF Branded Hipha ---
function openClientReportModal() {
    if (!currentClientDetailsData) {
        alert("Por favor selecciona un cliente de la lista para exportar su reporte.");
        return;
    }

    const data = currentClientDetailsData;
    const clientName = data.client?.name || 'Cliente';
    const dates = getSelectedTrafficDates();
    
    // 1. Títulos y fechas
    const reportClientHeading = document.getElementById('reportClientHeading');
    const reportPeriodText = document.getElementById('reportPeriodText');
    const reportSelectedPeriodLabel = document.getElementById('reportSelectedPeriodLabel');
    const reportDateEmission = document.getElementById('reportDateEmission');
    const reportBadgeDoc = document.getElementById('reportBadgeDoc');
    
    if (reportClientHeading) reportClientHeading.textContent = clientName;
    if (reportPeriodText) reportPeriodText.textContent = dates.label;
    if (reportSelectedPeriodLabel) reportSelectedPeriodLabel.textContent = dates.label;
    if (reportBadgeDoc) reportBadgeDoc.textContent = dates.badge || 'INFORME EJECUTIVO ANUAL';
    if (reportDateEmission) {
        const today = new Date();
        const options = { year: 'numeric', month: 'long', day: 'numeric' };
        reportDateEmission.textContent = today.toLocaleDateString('es-MX', options);
    }

    // 2. KPIs
    const newUsers = data.metrics?.summary?.newUsers || 0;
    const activeUsers = data.metrics?.summary?.activeUsers || 0;
    const views = data.metrics?.summary?.views || 0;

    const elReportKpiNewUsers = document.getElementById('reportKpiNewUsers');
    const elReportKpiActiveUsers = document.getElementById('reportKpiActiveUsers');
    const elReportKpiViews = document.getElementById('reportKpiViews');
    const elReportKpiDailyAvg = document.getElementById('reportKpiDailyAvg');

    if (elReportKpiNewUsers) elReportKpiNewUsers.textContent = newUsers.toLocaleString();
    if (elReportKpiActiveUsers) elReportKpiActiveUsers.textContent = activeUsers.toLocaleString();
    if (elReportKpiViews) elReportKpiViews.textContent = views.toLocaleString();

    // Calcular días para el promedio diario
    const trendDays = (data.metrics?.trend && data.metrics.trend.length > 0) ? data.metrics.trend.length : 30;
    const dailyAvg = Math.round(views / Math.max(1, trendDays));
    if (elReportKpiDailyAvg) elReportKpiDailyAvg.textContent = dailyAvg.toLocaleString();

    // 2.1 Indicadores Clave de Conversión (Eventos GA4)
    const keyEvents = data.key_events || {};
    const elReportKpiLeads = document.getElementById('reportKpiLeads');
    const elReportKpiWhatsapp = document.getElementById('reportKpiWhatsapp');
    const elReportKpiPhone = document.getElementById('reportKpiPhone');
    if (elReportKpiLeads) elReportKpiLeads.textContent = (keyEvents.generate_lead || 0).toLocaleString();
    if (elReportKpiWhatsapp) elReportKpiWhatsapp.textContent = (keyEvents.whatsapp_click || 0).toLocaleString();
    if (elReportKpiPhone) elReportKpiPhone.textContent = (keyEvents.phone_click || 0).toLocaleString();

    // 3. Gráficas y Widgets Analíticos de la Primera Página
    // 3.1 Gráfica de Canales de Captación (Doughnut nítido dedicado sin leyenda embebida)
    const reportSourceImg = document.getElementById('reportSourceImg');
    const sourceReportCanvas = document.getElementById('sourceChartCanvasReport');
    if (data.traffic_sources && data.traffic_sources.length > 0 && sourceReportCanvas) {
        const ctxSrc = sourceReportCanvas.getContext('2d');
        if (sourceReportChartInstance) {
            sourceReportChartInstance.destroy();
        }
        sourceReportChartInstance = new Chart(ctxSrc, {
            type: 'doughnut',
            data: {
                labels: data.traffic_sources.map(s => s.source),
                datasets: [{
                    data: data.traffic_sources.map(s => s.views),
                    backgroundColor: ['#00e5ff', '#3b82f6', '#b388ff', '#f43f5e', '#f59e0b', '#10b981'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: false,
                animation: false,
                plugins: {
                    legend: { display: false }
                },
                cutout: '62%'
            }
        });
        if (reportSourceImg) {
            reportSourceImg.src = sourceReportChartInstance.toBase64Image('image/png', 1);
            reportSourceImg.style.display = 'block';
        }
    } else if (sourceChartInstance && reportSourceImg) {
        reportSourceImg.src = sourceChartInstance.toBase64Image('image/png', 1);
        reportSourceImg.style.display = 'block';
    } else if (reportSourceImg) {
        reportSourceImg.style.display = 'none';
    }

    const reportSourceBreakdown = document.getElementById('reportSourceBreakdown');
    if (reportSourceBreakdown && data.traffic_sources && data.traffic_sources.length > 0) {
        const totalSourceViews = data.traffic_sources.reduce((acc, s) => acc + s.views, 0) || 1;
        const srcColors = ['#00e5ff', '#b388ff', '#3b82f6', '#f43f5e', '#f59e0b', '#10b981'];
        reportSourceBreakdown.innerHTML = data.traffic_sources.slice(0, 3).map((s, idx) => {
            const pct = Math.round((s.views / totalSourceViews) * 100);
            return `
                <div class="legend-item-row">
                    <span><span class="legend-color-dot" style="background:${srcColors[idx % srcColors.length]};"></span>${escapeHtml(s.source)}</span>
                    <strong style="color:#ffffff;">${pct}% <span style="font-size:0.65rem; color:#94a3b8; font-weight:normal;">(${s.views.toLocaleString()} vistas)</span></strong>
                </div>
            `;
        }).join('');
    }

    // 3.3 Gráfica y Desglose de Dispositivos de Acceso
    const deviceData = data.audience?.devices || [];
    const reportDeviceImg = document.getElementById('reportDeviceImg');
    const reportDeviceBreakdown = document.getElementById('reportDeviceBreakdown');

    if (deviceData.length > 0) {
        const totalDevUsers = deviceData.reduce((acc, d) => acc + d.users, 0) || 1;
        const devCanvas = document.getElementById('deviceChartCanvas');
        if (devCanvas) {
            const ctxDev = devCanvas.getContext('2d');
            if (deviceChartInstance) {
                deviceChartInstance.destroy();
            }
            deviceChartInstance = new Chart(ctxDev, {
                type: 'doughnut',
                data: {
                    labels: deviceData.map(d => d.device),
                    datasets: [{
                        data: deviceData.map(d => d.users),
                        backgroundColor: ['#00e5ff', '#3b82f6', '#b388ff', '#f59e0b'],
                        borderWidth: 0
                    }]
                },
                options: {
                    responsive: false,
                    animation: false,
                    plugins: {
                        legend: { display: false }
                    },
                    cutout: '62%'
                }
            });
            if (reportDeviceImg) {
                reportDeviceImg.src = deviceChartInstance.toBase64Image('image/png', 1);
                reportDeviceImg.style.display = 'block';
            }
        }

        if (reportDeviceBreakdown) {
            const devColors = ['#00e5ff', '#3b82f6', '#b388ff'];
            reportDeviceBreakdown.innerHTML = deviceData.slice(0, 3).map((d, i) => {
                const pct = Math.round((d.users / totalDevUsers) * 100);
                const icon = d.device.toLowerCase().includes('móvil') ? '📱' : (d.device.toLowerCase().includes('escritorio') ? '💻' : '📟');
                return `
                    <div class="legend-item-row">
                        <span><span class="legend-color-dot" style="background:${devColors[i % devColors.length]};"></span>${icon} ${d.device}</span>
                        <strong style="color:#ffffff;">${pct}% <span style="font-size:0.65rem; color:#94a3b8; font-weight:normal;">(${d.users.toLocaleString()} usuarios)</span></strong>
                    </div>
                `;
            }).join('');
        }
    } else {
        if (reportDeviceImg) reportDeviceImg.style.display = 'none';
        if (reportDeviceBreakdown) reportDeviceBreakdown.innerHTML = '<span style="color:#64748b; font-size:0.7rem;">Sin datos de dispositivos</span>';
    }

    // 3.4 Perfil de Audiencia (Demografía de Género/Edad o Ubicaciones Geográficas)
    const reportAudienceTitle = document.getElementById('reportAudienceTitle');
    const reportAudienceContent = document.getElementById('reportAudienceContent');
    const genderData = data.audience?.demographics?.gender || [];
    const ageData = data.audience?.demographics?.age || [];
    const locationData = data.audience?.locations || [];

    if (reportAudienceContent) {
        reportAudienceContent.innerHTML = '';
        if (genderData.length > 0 || ageData.length > 0) {
            if (reportAudienceTitle) reportAudienceTitle.textContent = '👥 Demografía de Audiencia';
            let html = '';
            if (genderData.length > 0) {
                const totalGender = genderData.reduce((acc, g) => acc + g.users, 0) || 1;
                html += '<div style="margin-bottom:0.35rem;">';
                genderData.forEach(g => {
                    const pct = Math.round((g.users / totalGender) * 100);
                    const color = g.gender.toLowerCase().includes('mujer') ? '#f43f5e' : '#00e5ff';
                    html += `
                        <div class="audience-metric-item" style="margin-bottom:0.25rem;">
                            <div class="audience-metric-labels">
                                <span>${g.gender}</span>
                                <strong>${pct}%</strong>
                            </div>
                            <div class="audience-bar-track">
                                <div class="audience-bar-fill" style="width:${pct}%; background:${color};"></div>
                            </div>
                        </div>
                    `;
                });
                html += '</div>';
            }
            if (ageData.length > 0) {
                const totalAge = ageData.reduce((acc, a) => acc + a.users, 0) || 1;
                html += '<div style="display:flex; flex-direction:column; gap:0.25rem;">';
                ageData.slice(0, 3).forEach(a => {
                    const pct = Math.round((a.users / totalAge) * 100);
                    html += `
                        <div class="audience-metric-item">
                            <div class="audience-metric-labels">
                                <span>Edad ${a.bracket}</span>
                                <strong>${pct}%</strong>
                            </div>
                            <div class="audience-bar-track">
                                <div class="audience-bar-fill" style="width:${pct}%; background:linear-gradient(90deg, #3b82f6, #00e5ff);"></div>
                            </div>
                        </div>
                    `;
                });
                html += '</div>';
            }
            reportAudienceContent.innerHTML = html;
        } else if (locationData.length > 0) {
            if (reportAudienceTitle) reportAudienceTitle.textContent = '📍 Top Ciudades & Región';
            const totalLoc = locationData.reduce((acc, l) => acc + l.users, 0) || 1;
            let html = '<div style="display:flex; flex-direction:column; gap:0.35rem;">';
            const locColors = ['#00e5ff', '#3b82f6', '#b388ff', '#10b981'];
            locationData.slice(0, 4).forEach((loc, idx) => {
                const pct = Math.round((loc.users / totalLoc) * 100);
                html += `
                    <div class="audience-metric-item">
                        <div class="audience-metric-labels">
                            <span>#${idx + 1} ${escapeHtml(loc.city)}</span>
                            <strong>${pct}% <span style="font-size:0.65rem; color:#94a3b8; font-weight:normal;">(${loc.users.toLocaleString()})</span></strong>
                        </div>
                        <div class="audience-bar-track">
                            <div class="audience-bar-fill" style="width:${pct}%; background:${locColors[idx % locColors.length]};"></div>
                        </div>
                    </div>
                `;
            });
            html += '</div>';
            reportAudienceContent.innerHTML = html;
        } else {
            if (reportAudienceTitle) reportAudienceTitle.textContent = '👥 Perfil de Audiencia';
            reportAudienceContent.innerHTML = '<span style="color:#64748b; font-size:0.72rem; text-align:center; padding:0.8rem 0;">Audiencia consolidada en tráfico directo y orgánico nacional.</span>';
        }
    }

    // 4. Tabla Top Secciones con porcentajes de tracción (Página 2)
    const reportTableBody = document.getElementById('reportTableBody');
    if (reportTableBody) {
        reportTableBody.innerHTML = '';
        const topSections = consolidateTopSections(data.top_sections || []);
        data.top_sections = topSections;
        const maxViews = topSections.length > 0 ? topSections[0].views : 1;

        if (topSections.length === 0) {
            reportTableBody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:1.2rem; color:#64748b;">No hay secciones registradas para este período.</td></tr>';
        } else {
            topSections.slice(0, 10).forEach((sec, idx) => {
                const tr = document.createElement('tr');
                const percent = Math.min(100, Math.max(1, Math.round((sec.views / Math.max(1, maxViews)) * 100)));
                let rawTitle = (sec.title || sec.path || 'Página').trim();
                
                // Limpieza inteligente de precios en el título si existen (ej. "Salsa Chile de Árbol Artesanal $35" -> "Salsa Chile de Árbol Artesanal")
                rawTitle = rawTitle.replace(/\s*\$\d+(?:\.\d+)?.*$/, '').trim();

                // Limpieza inteligente de sufijos repetitivos de marca / portal (ej. "Pisos y recubrimientos | Distribuidor Azulejero de México")
                if (rawTitle.includes(' | ')) {
                    const parts = rawTitle.split(' | ');
                    if (parts[0].trim().length > 0) {
                        rawTitle = parts[0].trim();
                    }
                } else if (rawTitle.includes(' - ')) {
                    const parts = rawTitle.split(' - ');
                    if (parts[0].trim().length > 0 && parts[1] && clientName && parts[1].toLowerCase().includes(clientName.toLowerCase())) {
                        rawTitle = parts[0].trim();
                    }
                }
                if (sec.path === '/' && (rawTitle.toLowerCase().includes('distribuidor') || rawTitle.toLowerCase().includes('chile chillón') || rawTitle.toLowerCase().includes('inicio'))) {
                    rawTitle = 'Página Principal (Inicio)';
                }
                
                tr.innerHTML = `
                    <td class="report-rank-cell">#${idx + 1}</td>
                    <td>
                        <strong class="report-page-title" title="${escapeHtml(sec.title || rawTitle)}">${escapeHtml(rawTitle)}</strong>
                        <span class="report-path-sub">${escapeHtml(sec.path)}</span>
                    </td>
                    <td class="report-views-cell">
                        ${sec.views.toLocaleString()}
                    </td>
                    <td style="text-align:right;">
                        <div class="traction-bar-container">
                            <div class="traction-bar-track">
                                <div class="traction-bar-fill" style="width: ${percent}%;"></div>
                            </div>
                            <span class="traction-bar-text">${percent}%</span>
                        </div>
                    </td>
                `;
                reportTableBody.appendChild(tr);
            });
        }
    }

    // 5. Diagnóstico Ejecutivo Hipha
    const reportInsightsSummary = document.getElementById('reportInsightsSummary');
    if (reportInsightsSummary) {
        const topSource = (data.traffic_sources && data.traffic_sources.length > 0) ? data.traffic_sources[0].source : 'Búsqueda Orgánica / Directo';
        const topSection = (data.top_sections && data.top_sections.length > 0) ? data.top_sections[0] : null;
        const topSectionName = topSection ? (topSection.title || topSection.path) : 'la página principal';
        const topSectionViews = topSection ? topSection.views.toLocaleString() : '0';
        const topDevice = (deviceData.length > 0) ? `dispositivos <strong>${deviceData[0].device}</strong>` : 'dispositivos móviles y de escritorio';

        reportInsightsSummary.innerHTML = `Durante el período analizado (<strong>${escapeHtml(dates.label)}</strong>), el sitio web de <strong>${escapeHtml(clientName)}</strong> registró una sólida presencia digital, alcanzando <strong>${newUsers.toLocaleString()} nuevos usuarios</strong> y acumulando <strong>${views.toLocaleString()} vistas totales</strong> con un ritmo de interacción estimado en <strong>~${dailyAvg.toLocaleString()} vistas por día</strong>.<span class="insights-spacer" style="display:block; margin-top:0.25rem;"></span>El canal con mayor efectividad para la adquisición fue <strong>${escapeHtml(topSource)}</strong> con navegación predominante en ${topDevice}, mientras que el contenido con mayor tracción e interés fue <strong>"${escapeHtml(topSectionName)}"</strong> (${topSectionViews} vistas), consolidándose como el principal activo de conversión y visibilidad del portal.`;
    }

    const modal = document.getElementById('clientReportModal');
    if (modal) modal.classList.remove('hidden');
}

function closeClientReportModal() {
    const modal = document.getElementById('clientReportModal');
    if (modal) modal.classList.add('hidden');
}

function printClientReport() {
    if (!currentClientDetailsData) return;
    const clientName = currentClientDetailsData.client?.name || 'Cliente';
    const dates = getSelectedTrafficDates();
    const originalTitle = document.title;
    document.title = `${dates.badge || 'Reporte Desempeño Web'} - ${clientName} - Hipha`;

    // 1. Refrescar imágenes de alta resolución de las gráficas circulares
    try {
        if (sourceReportChartInstance) {
            sourceReportChartInstance.stop();
            sourceReportChartInstance.render();
            const reportSourceImg = document.getElementById('reportSourceImg');
            if (reportSourceImg) {
                reportSourceImg.src = sourceReportChartInstance.toBase64Image('image/png', 1);
                reportSourceImg.style.display = 'block';
            }
        } else if (sourceChartInstance) {
            sourceChartInstance.stop();
            sourceChartInstance.render();
            const reportSourceImg = document.getElementById('reportSourceImg');
            if (reportSourceImg) {
                reportSourceImg.src = sourceChartInstance.toBase64Image('image/png', 1);
                reportSourceImg.style.display = 'block';
            }
        }
        if (deviceChartInstance) {
            deviceChartInstance.stop();
            deviceChartInstance.render();
            const reportDeviceImg = document.getElementById('reportDeviceImg');
            if (reportDeviceImg) {
                reportDeviceImg.src = deviceChartInstance.toBase64Image('image/png', 1);
                reportDeviceImg.style.display = 'block';
            }
        }
    } catch (err) {
        console.warn("Error refrescando gráficas para PDF:", err);
    }

    // 2. Activar clase de impresión para compatibilidad total
    document.body.classList.add('is-printing-report');

    let cleaned = false;
    const cleanUpPrint = () => {
        if (cleaned) return;
        cleaned = true;
        document.body.classList.remove('is-printing-report');
        document.title = originalTitle;
        window.removeEventListener('afterprint', cleanUpPrint);
    };
    window.addEventListener('afterprint', cleanUpPrint);

    // Micro-pausa (150ms) para garantizar que el navegador haya decodificado el bitmap antes de congelar para imprimir
    setTimeout(() => {
        window.print();
        setTimeout(cleanUpPrint, 60000);
    }, 150);
}

function copyExecutiveReportSummary() {
    if (!currentClientDetailsData) return;
    const data = currentClientDetailsData;
    const clientName = data.client?.name || 'Cliente';
    const dates = getSelectedTrafficDates();
    const newUsers = data.metrics?.summary?.newUsers || 0;
    const activeUsers = data.metrics?.summary?.activeUsers || 0;
    const views = data.metrics?.summary?.views || 0;
    const trendDays = (data.metrics?.trend && data.metrics.trend.length > 0) ? data.metrics.trend.length : 30;
    const dailyAvg = Math.round(views / Math.max(1, trendDays));

    const topSections = data.top_sections || [];
    let top3Str = '';
    topSections.slice(0, 3).forEach((sec, idx) => {
        top3Str += `  ${idx + 1}. ${sec.title || sec.path} (${sec.views.toLocaleString()} vistas)\n`;
    });
    if (!top3Str) top3Str = '  Sin páginas registradas\n';

    const topSource = (data.traffic_sources && data.traffic_sources.length > 0) ? data.traffic_sources[0].source : 'Orgánico / Directo';
    const deviceStr = (data.audience?.devices && data.audience.devices.length > 0)
        ? `• 📱 Dispositivo Predominante: ${data.audience.devices[0].device} (${Math.round((data.audience.devices[0].users / (data.audience.devices.reduce((a, b) => a + b.users, 0) || 1)) * 100)}%)\n`
        : '';

    const summaryText = `📊 *${dates.badge || 'REPORTE DE DESEMPEÑO WEB'} • HIPHA*\n` +
        `🏢 *Cliente:* ${clientName}\n` +
        `🗓️ *Período:* ${dates.label}\n\n` +
        `📈 *Métricas Clave de Rendimiento:*\n` +
        `• 👥 Nuevos Usuarios: +${newUsers.toLocaleString()}\n` +
        `• 🌐 Usuarios Activos: ${activeUsers.toLocaleString()}\n` +
        `• 👁️ Vistas de Página: ${views.toLocaleString()}\n` +
        `• ⚡ Promedio Diario: ~${dailyAvg.toLocaleString()} vistas/día\n` +
        deviceStr + `\n` +
        `🏆 *Top Secciones Más Visitadas:*\n${top3Str}\n` +
        `🥧 *Canal Principal de Captación:* ${topSource}\n\n` +
        `✅ _Reporte verificado con Google Analytics 4 API_\n` +
        `🚀 *Equipo Hipha* • https://hipha.mx`;

    navigator.clipboard.writeText(summaryText).then(() => {
        const btn = document.getElementById('btnCopyReportSummary');
        if (btn) {
            const origHtml = btn.innerHTML;
            btn.innerHTML = '<span>✅ ¡Resumen Copiado!</span>';
            btn.style.color = '#34d399';
            setTimeout(() => {
                btn.innerHTML = origHtml;
                btn.style.color = '';
            }, 2500);
        }
    }).catch(err => {
        console.error("Error al copiar al portapapeles:", err);
        alert("No se pudo copiar automáticamente. Por favor inténtalo de nuevo.");
    });
}

function shareReportViaEmail() {
    if (!currentClientDetailsData) return;
    const data = currentClientDetailsData;
    const clientName = data.client?.name || 'Cliente';
    const dates = getSelectedTrafficDates();
    const newUsers = data.metrics?.summary?.newUsers || 0;
    const activeUsers = data.metrics?.summary?.activeUsers || 0;
    const views = data.metrics?.summary?.views || 0;
    const trendDays = (data.metrics?.trend && data.metrics.trend.length > 0) ? data.metrics.trend.length : 30;
    const dailyAvg = Math.round(views / Math.max(1, trendDays));

    // Cerrar modal de reporte
    closeClientReportModal();

    // Buscar si existe el cliente en clientsDirectoryData para prellenar su email
    let clientEmail = '';
    if (typeof clientsDirectoryData !== 'undefined' && Array.isArray(clientsDirectoryData)) {
        const found = clientsDirectoryData.find(c => (c.name || '').toLowerCase() === clientName.toLowerCase());
        if (found && found.contact_email) {
            clientEmail = found.contact_email;
        }
    }

    const emailSubject = `${dates.badge || 'Reporte de Rendimiento Web'} (${dates.label}) • Hipha`;
    const emailBody = `Hola,\n\nEsperamos que te encuentres muy bien. Te compartimos el ${dates.badge || 'informe oficial de rendimiento y analíticas web'} correspondiente a ${dates.label} para ${clientName}:\n\n` +
        `• Nuevos Usuarios: +${newUsers.toLocaleString()}\n` +
        `• Usuarios Activos: ${activeUsers.toLocaleString()}\n` +
        `• Vistas Totales de Página: ${views.toLocaleString()}\n` +
        `• Promedio Diario Estimado: ~${dailyAvg.toLocaleString()} vistas/día\n\n` +
        `El sitio web mantiene un monitoreo continuo en tiempo real para optimizar la velocidad y la tasa de conversión.\n\nCualquier duda o comentario sobre este desempeño, quedamos a tu completa disposición.\n\nSaludos cordiales,\nEquipo Hipha\nhola@hipha.mx`;

    // Abrir modal de correo
    if (typeof openSendAgencyEmailModal === 'function') {
        openSendAgencyEmailModal(clientEmail, clientName);
        const inputSubject = document.getElementById('emailInputSubject');
        const inputBody = document.getElementById('emailInputBody');
        if (inputSubject) inputSubject.value = emailSubject;
        if (inputBody) inputBody.value = emailBody;
    }
}

// --- Control General de Pestañas ---
function setActiveTab(activeLink, activeSection) {
    document.querySelectorAll('.nav-link').forEach(el => el.classList.remove('active'));
    if (activeLink) activeLink.classList.add('active');
    
    if (trafficSection) trafficSection.classList.add('hidden');
    if (workflowSection) workflowSection.classList.add('hidden');
    if (clientsSection) clientsSection.classList.add('hidden');
    if (quotationsSection) quotationsSection.classList.add('hidden');
    if (socialSection) socialSection.classList.add('hidden');
    if (reconciliationSection) reconciliationSection.classList.add('hidden');
    if (webHealthSection) webHealthSection.classList.add('hidden');
    
    if (activeSection) {
        activeSection.classList.remove('hidden');
    }
}

// --- Purga de Tareas Creadas por Defecto / Demo ---
function purgeDefaultTasks() {
    try {
        const demoIds = [1001, 1002, 1003, 1004];
        const demoTitles = [
            'Diseño Carrusel Instagram (Promoción Semanal)',
            'Banner Web Principal & Adaptación Mobile',
            'Adaptación de Logotipo para Papelería',
            'Infografía Médica para Redes Sociales'
        ];

        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('hipha_wf_tasks_')) {
                const raw = localStorage.getItem(key);
                if (raw) {
                    try {
                        const parsed = JSON.parse(raw);
                        if (Array.isArray(parsed)) {
                            const cleaned = parsed.filter(t => !demoIds.includes(Number(t.id)) && !demoTitles.includes(t.title));
                            if (cleaned.length !== parsed.length) {
                                localStorage.setItem(key, JSON.stringify(cleaned));
                            }
                        }
                    } catch (e) {}
                }
            }
        }
    } catch (e) {
        console.warn("Error purgando tareas por defecto:", e);
    }
}

// --- Control de Barra Lateral Colapsable y Drawer Móvil ---
function initSidebarAndMobileControls() {
    const dashboardSidebar = document.getElementById('dashboardSidebar');
    const dashboardLayout = document.getElementById('dashboardLayout');
    const btnToggleSidebar = document.getElementById('btnToggleSidebar');
    const btnMobileMenu = document.getElementById('btnMobileMenu');
    const sidebarBackdrop = document.getElementById('sidebarBackdrop');

    // Restaurar estado de barra lateral colapsada
    const savedCollapsed = localStorage.getItem('hipha_sidebar_collapsed');
    if (savedCollapsed === '1' && dashboardSidebar && dashboardLayout) {
        dashboardSidebar.classList.add('collapsed');
        dashboardLayout.classList.add('sidebar-collapsed');
    }

    // Botón toggle de barra lateral en Desktop
    if (btnToggleSidebar && dashboardSidebar && dashboardLayout) {
        if (!btnToggleSidebar.dataset.bound) {
            btnToggleSidebar.dataset.bound = 'true';
            btnToggleSidebar.addEventListener('click', (e) => {
                e.stopPropagation();
                const isCollapsed = dashboardSidebar.classList.toggle('collapsed');
                dashboardLayout.classList.toggle('sidebar-collapsed', isCollapsed);
                localStorage.setItem('hipha_sidebar_collapsed', isCollapsed ? '1' : '0');
            });
        }
    }

    // Menú móvil (Hamburguesa)
    const closeMobileDrawer = () => {
        if (dashboardSidebar) dashboardSidebar.classList.remove('mobile-open');
        if (sidebarBackdrop) sidebarBackdrop.classList.add('hidden');
    };

    const openMobileDrawer = () => {
        if (dashboardSidebar) dashboardSidebar.classList.add('mobile-open');
        if (sidebarBackdrop) sidebarBackdrop.classList.remove('hidden');
    };

    if (btnMobileMenu && !btnMobileMenu.dataset.bound) {
        btnMobileMenu.dataset.bound = 'true';
        btnMobileMenu.addEventListener('click', (e) => {
            e.stopPropagation();
            if (dashboardSidebar && dashboardSidebar.classList.contains('mobile-open')) {
                closeMobileDrawer();
            } else {
                openMobileDrawer();
            }
        });
    }

    if (sidebarBackdrop && !sidebarBackdrop.dataset.bound) {
        sidebarBackdrop.dataset.bound = 'true';
        sidebarBackdrop.addEventListener('click', closeMobileDrawer);
    }

    // Cerrar drawer al hacer clic en enlaces en móvil
    document.querySelectorAll('.nav-link').forEach(link => {
        if (!link.dataset.drawerBound) {
            link.dataset.drawerBound = 'true';
            link.addEventListener('click', () => {
                if (window.innerWidth <= 768) {
                    closeMobileDrawer();
                }
            });
        }
    });

    // Control de pills de navegación diaria en móvil (Lun, Mar, Mié, Jue, Vie)
    const mobilePills = document.querySelectorAll('.mobile-day-pill');
    mobilePills.forEach(pill => {
        if (!pill.dataset.bound) {
            pill.dataset.bound = 'true';
            pill.addEventListener('click', () => {
                mobilePills.forEach(p => p.classList.remove('active'));
                pill.classList.add('active');

                const day = pill.dataset.day;
                const colId = 'col' + day.charAt(0).toUpperCase() + day.slice(1);
                const targetCol = document.getElementById(colId);
                if (targetCol) {
                    targetCol.scrollIntoView({
                        behavior: 'smooth',
                        block: 'nearest',
                        inline: 'center'
                    });
                }
            });
        }
    });

    // Sincronizar pill activa al hacer swipe táctil en el tablero móvil
    const boardGrid = document.getElementById('workflowBoardGrid');
    if (boardGrid && !boardGrid.dataset.bound) {
        boardGrid.dataset.bound = 'true';
        let scrollTimeout;
        boardGrid.addEventListener('scroll', () => {
            clearTimeout(scrollTimeout);
            scrollTimeout = setTimeout(() => {
                if (window.innerWidth > 768) return;
                const gridLeft = boardGrid.getBoundingClientRect().left;
                const gridCenter = gridLeft + (boardGrid.clientWidth / 2);
                let closestCol = null;
                let minDistance = Infinity;

                document.querySelectorAll('.workflow-col').forEach(col => {
                    const rect = col.getBoundingClientRect();
                    const colCenter = rect.left + (rect.width / 2);
                    const dist = Math.abs(gridCenter - colCenter);
                    if (dist < minDistance) {
                        minDistance = dist;
                        closestCol = col;
                    }
                });

                if (closestCol) {
                    const day = closestCol.dataset.day;
                    mobilePills.forEach(p => {
                        p.classList.toggle('active', p.dataset.day === day);
                    });
                }
            }, 80);
        }, { passive: true });
    }
}

// ========================================================
// MÓDULO DE FLUJO SEMANAL DE TRABAJO (AGENDA L-V 9AM - 1PM)
// ========================================================

let workflowInitialized = false;
let currentWeekOffset = 0;
let currentWeekId = '';
let currentWeekMonday = null;
let workflowTasks = [];
let currentWfClientFilter = 'all';

const WORKFLOW_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const WORKFLOW_DAILY_LIMIT = 4.0; // 9:00 AM a 1:00 PM = 4 horas
const WORKFLOW_WEEKLY_LIMIT = 20.0; // 5 días x 4 horas

// Clientes base para el flujo de trabajo semanal
const WORKFLOW_MONTHLY_RETAINER_CLIENTS = [
    'Tukipa Fitness',
    'El Chile Chillón',
    'DAM Pisos',
    'Botica Silvestre',
    'AMDI'
];

// Obtiene dinámicamente todos los clientes validados y activos en la Agenda de Proyectos
function getActiveWorkflowClients() {
    const clients = new Set();
    if (Array.isArray(clientsDirectoryData) && clientsDirectoryData.length > 0) {
        clientsDirectoryData.forEach(c => {
            if (c.name && c.in_workflow && (c.status || 'active') !== 'inactive') {
                clients.add(c.name.trim());
            }
        });
    }
    // Si aún no hay clientes marcados en el directorio o la red está cargando, asegurar las marcas base
    if (clients.size === 0) {
        WORKFLOW_MONTHLY_RETAINER_CLIENTS.forEach(c => clients.add(c));
    }
    return Array.from(clients).sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

const CLIENT_COLOR_PALETTE = {
    'tukipa fitness': { bg: 'rgba(249, 115, 22, 0.15)', text: '#fb923c', border: 'rgba(249, 115, 22, 0.35)' },
    'el chile chillón': { bg: 'rgba(239, 68, 68, 0.15)', text: '#f87171', border: 'rgba(239, 68, 68, 0.35)' },
    'chile chillón': { bg: 'rgba(239, 68, 68, 0.15)', text: '#f87171', border: 'rgba(239, 68, 68, 0.35)' },
    'chilechillon': { bg: 'rgba(239, 68, 68, 0.15)', text: '#f87171', border: 'rgba(239, 68, 68, 0.35)' },
    'dam pisos': { bg: 'rgba(217, 119, 6, 0.15)', text: '#f59e0b', border: 'rgba(217, 119, 6, 0.35)' },
    'botica silvestre': { bg: 'rgba(132, 204, 22, 0.15)', text: '#a3e635', border: 'rgba(132, 204, 22, 0.35)' },
    'amdi': { bg: 'rgba(245, 158, 11, 0.15)', text: '#fbbf24', border: 'rgba(245, 158, 11, 0.35)' },
    'letrerama': { bg: 'rgba(0, 229, 255, 0.15)', text: '#00e5ff', border: 'rgba(0, 229, 255, 0.35)' },
    'grupo gari': { bg: 'rgba(168, 85, 247, 0.15)', text: '#c084fc', border: 'rgba(168, 85, 247, 0.35)' },
    'jessica mendoza': { bg: 'rgba(236, 72, 153, 0.15)', text: '#f472b6', border: 'rgba(236, 72, 153, 0.35)' },
    'valencia servicios': { bg: 'rgba(16, 185, 129, 0.15)', text: '#34d399', border: 'rgba(16, 185, 129, 0.35)' },
    'white clean': { bg: 'rgba(226, 232, 240, 0.15)', text: '#e2e8f0', border: 'rgba(226, 232, 240, 0.35)' },
    'uro-oncology': { bg: 'rgba(99, 102, 241, 0.15)', text: '#818cf8', border: 'rgba(99, 102, 241, 0.35)' },
    'urología avanzada': { bg: 'rgba(14, 165, 233, 0.15)', text: '#38bdf8', border: 'rgba(14, 165, 233, 0.35)' },
    'hipha': { bg: 'rgba(0, 229, 255, 0.2)', text: '#00e5ff', border: 'rgba(0, 229, 255, 0.4)' },
    'epizentro': { bg: 'rgba(99, 102, 241, 0.15)', text: '#818cf8', border: 'rgba(99, 102, 241, 0.35)' },
    'epicentro': { bg: 'rgba(99, 102, 241, 0.15)', text: '#818cf8', border: 'rgba(99, 102, 241, 0.35)' }
};

function getClientStyle(clientName) {
    if (!clientName) return { bg: 'rgba(255,255,255,0.08)', text: '#cbd5e1', border: 'rgba(255,255,255,0.15)' };
    const key = clientName.toLowerCase().trim();
    if (CLIENT_COLOR_PALETTE[key]) return CLIENT_COLOR_PALETTE[key];

    // Paleta determinista para cualquier nuevo cliente asignado a la agenda
    const dynamicPalettes = [
        { bg: 'rgba(56, 189, 248, 0.15)', text: '#38bdf8', border: 'rgba(56, 189, 248, 0.35)' }, // Sky
        { bg: 'rgba(168, 85, 247, 0.15)', text: '#c084fc', border: 'rgba(168, 85, 247, 0.35)' }, // Purple
        { bg: 'rgba(236, 72, 153, 0.15)', text: '#f472b6', border: 'rgba(236, 72, 153, 0.35)' }, // Pink
        { bg: 'rgba(34, 197, 94, 0.15)', text: '#4ade80', border: 'rgba(34, 197, 94, 0.35)' },   // Emerald
        { bg: 'rgba(234, 179, 8, 0.15)', text: '#facc15', border: 'rgba(234, 179, 8, 0.35)' },   // Yellow
        { bg: 'rgba(99, 102, 241, 0.15)', text: '#818cf8', border: 'rgba(99, 102, 241, 0.35)' }, // Indigo
        { bg: 'rgba(20, 184, 166, 0.15)', text: '#2dd4bf', border: 'rgba(20, 184, 166, 0.35)' }, // Teal
        { bg: 'rgba(244, 63, 94, 0.15)', text: '#fb7185', border: 'rgba(244, 63, 94, 0.35)' }    // Rose
    ];
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
        hash = key.charCodeAt(i) + ((hash << 5) - hash);
    }
    const idx = Math.abs(hash) % dynamicPalettes.length;
    return dynamicPalettes[idx];
}

// Inicialización del módulo
function initWorkflowModule() {
    setupWorkflowElements();
    updateWorkflowDates();
    loadWorkflowTasks();
}

function setupWorkflowElements() {
    if (workflowInitialized) return;
    workflowInitialized = true;

    // Navegación de semanas
    const btnPrevWeek = document.getElementById('btnPrevWeek');
    const btnNextWeek = document.getElementById('btnNextWeek');
    const btnCurrentWeek = document.getElementById('btnCurrentWeek');

    if (btnPrevWeek) {
        btnPrevWeek.addEventListener('click', () => {
            currentWeekOffset--;
            updateWorkflowDates();
            loadWorkflowTasks();
        });
    }

    if (btnNextWeek) {
        btnNextWeek.addEventListener('click', () => {
            currentWeekOffset++;
            updateWorkflowDates();
            loadWorkflowTasks();
        });
    }

    if (btnCurrentWeek) {
        btnCurrentWeek.addEventListener('click', () => {
            currentWeekOffset = 0;
            updateWorkflowDates();
            loadWorkflowTasks();
        });
    }

    // Filtro por cliente
    const wfClientFilter = document.getElementById('wfClientFilter');
    if (wfClientFilter) {
        wfClientFilter.addEventListener('change', (e) => {
            currentWfClientFilter = e.target.value;
            renderWorkflowBoard();
        });
    }

    // Botón de rollover masivo al próximo lunes
    const btnRolloverIncomplete = document.getElementById('btnRolloverIncomplete');
    if (btnRolloverIncomplete) {
        btnRolloverIncomplete.addEventListener('click', handleRolloverIncompleteTasks);
    }

    // Botón abrir modal nueva tarea
    const btnOpenNewTaskModal = document.getElementById('btnOpenNewTaskModal');
    if (btnOpenNewTaskModal) {
        btnOpenNewTaskModal.addEventListener('click', () => {
            openWorkflowTaskModal();
        });
    }

    // Modal Form & Botones
    const workflowTaskForm = document.getElementById('workflowTaskForm');
    const btnCancelTaskModal = document.getElementById('btnCancelTaskModal');
    const btnDeleteTask = document.getElementById('btnDeleteTask');
    const taskInputClient = document.getElementById('taskInputClient');
    const taskCustomClientGroup = document.getElementById('taskCustomClientGroup');

    if (taskInputClient) {
        taskInputClient.addEventListener('change', () => {
            if (taskInputClient.value === 'otro') {
                taskCustomClientGroup.classList.remove('hidden');
                document.getElementById('taskInputCustomClient').focus();
            } else {
                taskCustomClientGroup.classList.add('hidden');
            }
        });
    }

    const btnCloseTaskModalX = document.getElementById('btnCloseTaskModalX');
    if (btnCloseTaskModalX) {
        btnCloseTaskModalX.addEventListener('click', closeWorkflowTaskModal);
    }

    if (btnCancelTaskModal) {
        btnCancelTaskModal.addEventListener('click', closeWorkflowTaskModal);
    }

    const taskModalOverlay = document.getElementById('workflowTaskModal');
    if (taskModalOverlay) {
        taskModalOverlay.addEventListener('click', (e) => {
            if (e.target === taskModalOverlay) {
                closeWorkflowTaskModal();
            }
        });
    }

    // Botones de ajuste de media hora (+0.5h / -0.5h) en modal de tarea
    const btnMinusRevision = document.getElementById('btnMinusRevision');
    const btnAddRevision = document.getElementById('btnAddRevision');
    const taskInputHours = document.getElementById('taskInputHours');

    if (btnMinusRevision) {
        btnMinusRevision.addEventListener('click', () => adjustRevisionHours(-0.5));
    }
    if (btnAddRevision) {
        btnAddRevision.addEventListener('click', () => adjustRevisionHours(0.5));
    }
    if (taskInputHours) {
        taskInputHours.addEventListener('change', updateModalRevisionSummary);
    }

    // Botones de cambio de semana en modal de tarea
    const btnModalPrevWeek = document.getElementById('btnModalPrevWeek');
    const btnModalNextWeek = document.getElementById('btnModalNextWeek');
    const inputModalWeek = document.getElementById('taskInputWeekId');
    const lblModalWeek = document.getElementById('lblTaskModalWeek');

    if (btnModalPrevWeek) {
        btnModalPrevWeek.addEventListener('click', async () => {
            const taskId = document.getElementById('taskInputId')?.value;
            const cur = (inputModalWeek && inputModalWeek.value) ? inputModalWeek.value : currentWeekId;
            const prev = getPreviousIsoWeekId(cur);
            if (inputModalWeek) inputModalWeek.value = prev;
            if (lblModalWeek) lblModalWeek.textContent = formatIsoWeekLabel(prev);

            if (taskId) {
                await moveTaskToPrevMonday(taskId);
                closeWorkflowTaskModal();
            }
        });
    }

    if (btnModalNextWeek) {
        btnModalNextWeek.addEventListener('click', async () => {
            const taskId = document.getElementById('taskInputId')?.value;
            const cur = (inputModalWeek && inputModalWeek.value) ? inputModalWeek.value : currentWeekId;
            const next = getNextIsoWeekId(cur);
            if (inputModalWeek) inputModalWeek.value = next;
            if (lblModalWeek) lblModalWeek.textContent = formatIsoWeekLabel(next);

            if (taskId) {
                await moveTaskToNextMonday(taskId);
                closeWorkflowTaskModal();
            }
        });
    }

    // Modal de Reporte Mensual / Por Rango de Fechas
    const btnOpenMonthlyReport = document.getElementById('btnOpenMonthlyReport');
    const btnCloseMonthlyReport = document.getElementById('btnCloseMonthlyReport');
    const btnCloseMonthlyReportFooter = document.getElementById('btnCloseMonthlyReportFooter');
    const monthlyReportModal = document.getElementById('workflowMonthlyReportModal');
    const rptCutPreset = document.getElementById('rptCutPreset');
    const rptStartDate = document.getElementById('rptStartDate');
    const rptEndDate = document.getElementById('rptEndDate');
    const rptSelectClient = document.getElementById('rptSelectClient');
    const btnCopyMonthlyReport = document.getElementById('btnCopyMonthlyReport');

    if (btnOpenMonthlyReport) {
        btnOpenMonthlyReport.addEventListener('click', () => openMonthlyReportModal());
    }
    if (btnCloseMonthlyReport) {
        btnCloseMonthlyReport.addEventListener('click', closeMonthlyReportModal);
    }
    if (btnCloseMonthlyReportFooter) {
        btnCloseMonthlyReportFooter.addEventListener('click', closeMonthlyReportModal);
    }
    if (monthlyReportModal) {
        monthlyReportModal.addEventListener('click', (e) => {
            if (e.target === monthlyReportModal) closeMonthlyReportModal();
        });
    }

    // Manejador global de tecla Escape para cerrar cualquier modal abierto
    if (!window._modalEscapeBound) {
        window._modalEscapeBound = true;
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const openModals = [
                    { id: 'workflowActualTimeModal', close: closeWorkflowActualTimeModal },
                    { id: 'workflowTaskModal', close: closeWorkflowTaskModal },
                    { id: 'workflowMonthlyReportModal', close: closeMonthlyReportModal },
                    { id: 'clientModal', close: closeClientModal },
                    { id: 'sendAgencyEmailModal', close: closeSendAgencyEmailModal },
                    { id: 'emailHistoryModal', close: closeEmailHistoryModal }
                ];
                for (const m of openModals) {
                    const el = document.getElementById(m.id);
                    if (el && !el.classList.contains('hidden')) {
                        m.close();
                        break;
                    }
                }
            }
        });
    }
    if (rptCutPreset) {
        rptCutPreset.addEventListener('change', (e) => {
            const preset = e.target.value;
            if (preset !== 'custom') {
                const dates = computePresetDates(preset);
                if (rptStartDate) rptStartDate.value = dates.startDate;
                if (rptEndDate) rptEndDate.value = dates.endDate;
                loadAndRenderMonthlyReport();
            }
        });
    }
    if (rptStartDate) {
        rptStartDate.addEventListener('change', () => {
            if (rptCutPreset) rptCutPreset.value = 'custom';
            loadAndRenderMonthlyReport();
        });
    }
    if (rptEndDate) {
        rptEndDate.addEventListener('change', () => {
            if (rptCutPreset) rptCutPreset.value = 'custom';
            loadAndRenderMonthlyReport();
        });
    }
    if (rptSelectClient) {
        rptSelectClient.addEventListener('change', () => renderMonthlyReportView());
    }
    if (btnCopyMonthlyReport) {
        btnCopyMonthlyReport.addEventListener('click', copyMonthlyReportToClipboard);
    }

    if (btnDeleteTask) {
        btnDeleteTask.addEventListener('click', handleWorkflowTaskDelete);
    }

    if (workflowTaskForm) {
        workflowTaskForm.addEventListener('submit', handleWorkflowTaskSubmit);
    }

    // Listener para mostrar/ocultar sección de tiempo real en modal de edición
    const taskStatusSelect = document.getElementById('taskInputStatus');
    const taskActualSection = document.getElementById('taskActualTimeSection');
    const taskActualInput = document.getElementById('taskInputActualMinutes');
    const taskHoursSelect = document.getElementById('taskInputHours');

    if (taskStatusSelect && taskActualSection) {
        taskStatusSelect.addEventListener('change', () => {
            const st = taskStatusSelect.value;
            if (isLiberatedTaskStatus(st)) {
                taskActualSection.classList.remove('hidden');
                const baseH = parseFloat(taskHoursSelect ? taskHoursSelect.value : 1.0) || 1.0;
                const baseM = Math.round(baseH * 60);
                if (!taskActualInput.value) {
                    taskActualInput.value = baseM;
                }
                updateTaskFreedBadge(baseM, parseFloat(taskActualInput.value) || baseM);
            } else {
                taskActualSection.classList.add('hidden');
            }
        });
    }

    // Chips de tiempo rápido dentro de workflowTaskModal
    const modalChips = document.querySelectorAll('#modalTimeChipsGroup .btn-time-chip');
    modalChips.forEach(chip => {
        chip.addEventListener('click', () => {
            modalChips.forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            if (taskActualInput) {
                taskActualInput.value = chip.dataset.min;
                const baseH = parseFloat(taskHoursSelect ? taskHoursSelect.value : 1.0) || 1.0;
                updateTaskFreedBadge(Math.round(baseH * 60), parseFloat(chip.dataset.min));
            }
        });
    });

    if (taskActualInput) {
        taskActualInput.addEventListener('input', () => {
            modalChips.forEach(c => c.classList.toggle('active', c.dataset.min === taskActualInput.value));
            const baseH = parseFloat(taskHoursSelect ? taskHoursSelect.value : 1.0) || 1.0;
            updateTaskFreedBadge(Math.round(baseH * 60), parseFloat(taskActualInput.value) || 0);
        });
    }

    // Listeners del modal rápido workflowActualTimeModal
    const btnCloseActualTimeX = document.getElementById('btnCloseActualTimeModalX');
    const btnCancelActualTime = document.getElementById('btnCancelActualTime');
    const btnConfirmActualTime = document.getElementById('btnConfirmActualTime');
    const btnSkipActualTime = document.getElementById('btnSkipActualTime');
    const actualTimeModal = document.getElementById('workflowActualTimeModal');
    const quickActualInput = document.getElementById('quickActualTimeMinutes');
    const actualPresets = document.querySelectorAll('.time-presets-grid .btn-time-chip');

    if (btnCloseActualTimeX) btnCloseActualTimeX.addEventListener('click', closeWorkflowActualTimeModal);
    if (btnCancelActualTime) btnCancelActualTime.addEventListener('click', closeWorkflowActualTimeModal);
    if (btnConfirmActualTime) btnConfirmActualTime.addEventListener('click', confirmWorkflowActualTimeModal);
    if (btnSkipActualTime) btnSkipActualTime.addEventListener('click', skipWorkflowActualTimeModal);
    if (actualTimeModal) {
        actualTimeModal.addEventListener('click', (e) => {
            if (e.target === actualTimeModal) closeWorkflowActualTimeModal();
        });
    }

    actualPresets.forEach(chip => {
        chip.addEventListener('click', () => {
            actualPresets.forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            if (quickActualInput) {
                quickActualInput.value = chip.dataset.min;
                if (pendingActualTimeTaskId) {
                    const task = workflowTasks.find(t => String(t.id) === String(pendingActualTimeTaskId));
                    const baseM = Math.round((parseFloat(task?.estimated_hours) || 1.0) * 60);
                    updateActualTimeModalPreview(baseM, parseInt(chip.dataset.min));
                }
            }
        });
    });

    if (quickActualInput) {
        quickActualInput.addEventListener('input', () => {
            actualPresets.forEach(c => c.classList.toggle('active', c.dataset.min === quickActualInput.value));
            if (pendingActualTimeTaskId) {
                const task = workflowTasks.find(t => String(t.id) === String(pendingActualTimeTaskId));
                const baseM = Math.round((parseFloat(task?.estimated_hours) || 1.0) * 60);
                const val = parseFloat(quickActualInput.value) || 0;
                updateActualTimeModalPreview(baseM, val);
            }
        });
    }

    // Setup Drag and Drop en las columnas
    setupWorkflowDragAndDrop();
}

function updateWorkflowDates() {
    const today = new Date();
    // Ajustar por offset de semanas
    const targetDate = new Date(today);
    targetDate.setDate(today.getDate() + (currentWeekOffset * 7));

    // Obtener el Lunes de esa semana
    const dayOfWeek = targetDate.getDay(); // 0 es domingo
    const diffToMonday = targetDate.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
    currentWeekMonday = new Date(targetDate.setDate(diffToMonday));
    currentWeekMonday.setHours(0, 0, 0, 0);

    // Calcular viernes de esa semana
    const friday = new Date(currentWeekMonday);
    friday.setDate(currentWeekMonday.getDate() + 4);

    // Número de semana ISO
    const weekNumber = getIsoWeekNumber(currentWeekMonday);
    currentWeekId = `${currentWeekMonday.getFullYear()}-W${String(weekNumber).padStart(2, '0')}`;

    // Formatear etiquetas de la barra superior
    const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const startStr = `${currentWeekMonday.getDate()} ${monthNames[currentWeekMonday.getMonth()]}`;
    const endStr = `${friday.getDate()} ${monthNames[friday.getMonth()]}, ${friday.getFullYear()}`;
    
    const weekLabel = document.getElementById('workflowWeekLabel');
    if (weekLabel) {
        weekLabel.textContent = `Semana ${weekNumber} (${startStr} - ${endStr})`;
    }

    // Subtítulos de fecha de cada día
    const dayElements = [
        { id: 'dateMonday', offset: 0 },
        { id: 'dateTuesday', offset: 1 },
        { id: 'dateWednesday', offset: 2 },
        { id: 'dateThursday', offset: 3 },
        { id: 'dateFriday', offset: 4 }
    ];

    dayElements.forEach(item => {
        const d = new Date(currentWeekMonday);
        d.setDate(currentWeekMonday.getDate() + item.offset);
        const el = document.getElementById(item.id);
        if (el) {
            el.textContent = `${d.getDate()} ${monthNames[d.getMonth()]}`;
        }
    });
}

function getIsoWeekNumber(d) {
    const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    return Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
}

function getIsoMondayDate(year, week) {
    const jan4 = new Date(year, 0, 4);
    const day = jan4.getDay() || 7;
    const mon1 = new Date(year, 0, 4 - (day - 1));
    return new Date(mon1.getTime() + (week - 1) * 7 * 86400000);
}

function getPreviousIsoWeekId(weekId) {
    if (weekId && weekId.includes('-W')) {
        const parts = weekId.split('-W');
        const year = parseInt(parts[0], 10);
        const week = parseInt(parts[1], 10);
        const mon = getIsoMondayDate(year, week);
        mon.setDate(mon.getDate() - 7);
        const thu = new Date(mon.getTime() + 3 * 86400000);
        const isoYear = thu.getFullYear();
        const isoWeek = getIsoWeekNumber(mon);
        return `${isoYear}-W${String(isoWeek).padStart(2, '0')}`;
    }
    const d = new Date(currentWeekMonday || new Date());
    d.setDate(d.getDate() - 7);
    const thu = new Date(d.getTime() + 3 * 86400000);
    const isoYear = thu.getFullYear();
    const isoWeek = getIsoWeekNumber(d);
    return `${isoYear}-W${String(isoWeek).padStart(2, '0')}`;
}

function getNextIsoWeekId(weekId) {
    if (weekId && weekId.includes('-W')) {
        const parts = weekId.split('-W');
        const year = parseInt(parts[0], 10);
        const week = parseInt(parts[1], 10);
        const mon = getIsoMondayDate(year, week);
        mon.setDate(mon.getDate() + 7);
        const thu = new Date(mon.getTime() + 3 * 86400000);
        const isoYear = thu.getFullYear();
        const isoWeek = getIsoWeekNumber(mon);
        return `${isoYear}-W${String(isoWeek).padStart(2, '0')}`;
    }
    const d = new Date(currentWeekMonday || new Date());
    d.setDate(d.getDate() + 7);
    const thu = new Date(d.getTime() + 3 * 86400000);
    const isoYear = thu.getFullYear();
    const isoWeek = getIsoWeekNumber(d);
    return `${isoYear}-W${String(isoWeek).padStart(2, '0')}`;
}

function formatIsoWeekLabel(weekId) {
    if (!weekId) return 'Semana Actual';
    if (weekId === currentWeekId) return `🗓️ ${weekId} (Semana en vista)`;
    return `🗓️ ${weekId}`;
}

// Carga de tareas (Dual persistence: API + LocalStorage)
async function loadWorkflowTasks() {
    const storageKey = `hipha_wf_tasks_${currentWeekId}`;
    let loadedFromApi = false;

    try {
        const token = localStorage.getItem('dashboard_token');
        if (token) {
            const res = await fetch(`${API_BASE}/workflow/tasks?week=${encodeURIComponent(currentWeekId)}`, {
                headers: getAuthHeaders()
            });
            if (res.ok) {
                const apiData = await res.json();
                if (Array.isArray(apiData)) {
                    workflowTasks = apiData;
                    loadedFromApi = true;
                    localStorage.setItem(storageKey, JSON.stringify(workflowTasks));
                }
            }
        }
    } catch (err) {
        console.warn("No se pudo conectar a la API de workflow, usando almacenamiento local:", err);
    }

    if (!loadedFromApi) {
        const local = localStorage.getItem(storageKey);
        if (local) {
            try {
                workflowTasks = JSON.parse(local);
            } catch (e) {
                workflowTasks = [];
            }
        } else {
            workflowTasks = [];
        }
    }

    // Filtrar siempre cualquier tarea demo por ID (1001-1004) o por títulos de prueba
    const demoIds = [1001, 1002, 1003, 1004];
    const demoTitles = [
        'Diseño Carrusel Instagram (Promoción Semanal)',
        'Banner Web Principal & Adaptación Mobile',
        'Adaptación de Logotipo para Papelería',
        'Infografía Médica para Redes Sociales'
    ];
    workflowTasks = (workflowTasks || []).filter(t => !demoIds.includes(Number(t.id)) && !demoTitles.includes(t.title));
    localStorage.setItem(storageKey, JSON.stringify(workflowTasks));

    updateClientFilterOptions();
    renderWorkflowBoard();
}

function updateClientFilterOptions() {
    const filterSelect = document.getElementById('wfClientFilter');
    if (!filterSelect) return;

    const currentVal = filterSelect.value;
    const clientsSet = new Set();
    
    // Lista base
    ['Letrerama', 'Grupo Gari', 'AMDI', 'Jessica Mendoza', 'Chile Chillón', 'Valencia Servicios', 'White Clean', 'Uro-Oncology', 'Urología Avanzada', 'Botica Silvestre', 'Hipha', 'Epizentro'].forEach(c => clientsSet.add(c));
    
    // Clientes del directorio de la agencia
    if (Array.isArray(clientsDirectoryData)) {
        clientsDirectoryData.forEach(c => {
            if (c.name && c.status !== 'inactive') clientsSet.add(c.name.trim());
        });
    }

    // Clientes de las tareas existentes
    if (Array.isArray(workflowTasks)) {
        workflowTasks.forEach(t => {
            if (t.client_name) clientsSet.add(t.client_name.trim());
        });
    }

    filterSelect.innerHTML = '<option value="all">Todos los clientes</option>';
    Array.from(clientsSet).sort().forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        if (c === currentVal) opt.selected = true;
        filterSelect.appendChild(opt);
    });
}

function syncAllClientsDropdowns() {
    const clientsSet = new Set();
    // Clientes base
    ['Letrerama', 'Grupo Gari', 'AMDI', 'Jessica Mendoza', 'Chile Chillón', 'Valencia Servicios', 'White Clean', 'Uro-Oncology', 'Urología Avanzada', 'Botica Silvestre', 'Hipha', 'Epizentro'].forEach(c => clientsSet.add(c));

    // Clientes del directorio de la agencia
    if (Array.isArray(clientsDirectoryData)) {
        clientsDirectoryData.forEach(c => {
            if (c.name && c.status !== 'inactive') clientsSet.add(c.name.trim());
        });
    }

    // Clientes en tareas
    if (Array.isArray(workflowTasks)) {
        workflowTasks.forEach(t => {
            if (t.client_name) clientsSet.add(t.client_name.trim());
        });
    }

    const sortedClients = Array.from(clientsSet).sort();

    // 1. Selector en modal de nueva tarea (#taskInputClient) - Dinámico según clientes activos en agenda
    const taskClientSelect = document.getElementById('taskInputClient');
    if (taskClientSelect) {
        const curVal = taskClientSelect.value;
        taskClientSelect.innerHTML = '';
        const workflowClients = getActiveWorkflowClients();
        workflowClients.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c;
            opt.textContent = c;
            if (c === curVal) opt.selected = true;
            taskClientSelect.appendChild(opt);
        });
        if (!taskClientSelect.value && workflowClients.length > 0) {
            taskClientSelect.value = workflowClients[0];
        }
    }

    // 2. Filtro en barra de flujo semanal (#wfClientFilter)
    updateClientFilterOptions();

    // 3. Selector en modal de reporte mensual (#rptSelectClient)
    const rptClientSelect = document.getElementById('rptSelectClient');
    if (rptClientSelect) {
        const curRpt = rptClientSelect.value || 'all';
        rptClientSelect.innerHTML = '<option value="all">Todos los clientes</option>';
        sortedClients.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c;
            opt.textContent = c;
            if (c === curRpt) opt.selected = true;
            rptClientSelect.appendChild(opt);
        });
    }
}

function renderWorkflowBoard() {
    // Limpiar listas de tareas
    WORKFLOW_DAYS.forEach(day => {
        const listEl = document.getElementById(`taskList${capitalize(day)}`);
        if (listEl) listEl.innerHTML = '';
    });

    let totalWeekHours = 0;
    const dailyHours = { monday: 0, tuesday: 0, wednesday: 0, thursday: 0, friday: 0 };
    const dailyFreedHours = { monday: 0, tuesday: 0, wednesday: 0, thursday: 0, friday: 0 };

    // Filtrar tareas por cliente si aplica
    const filteredTasks = workflowTasks.filter(task => {
        if (currentWfClientFilter === 'all') return true;
        return (task.client_name || '').toLowerCase() === currentWfClientFilter.toLowerCase();
    });

    // Renderizar cada tarjeta
    filteredTasks.forEach(task => {
        let day = (task.day || 'monday').toLowerCase();
        if (day === 'backlog' || !dailyHours.hasOwnProperty(day)) {
            day = 'monday';
        }
        const listEl = document.getElementById(`taskList${capitalize(day)}`);
        const baseH = parseFloat(task.estimated_hours) || 0;
        const revH = parseFloat(task.revision_hours) || 0;

        // Liberación de tiempo: en revisión, diseño autorizado, producción o terminado se utiliza el tiempo real si fue capturado
        const isLiberatedStatus = isLiberatedTaskStatus(task.status);
        const hasActual = (task.actual_hours !== null && task.actual_hours !== undefined && !isNaN(parseFloat(task.actual_hours)));
        const effectiveBaseH = (isLiberatedStatus && hasActual) ? Math.max(0, parseFloat(task.actual_hours)) : baseH;
        const totalH = effectiveBaseH + revH;

        dailyHours[day] += totalH;
        totalWeekHours += totalH;

        if (isLiberatedStatus && hasActual && parseFloat(task.actual_hours) < baseH) {
            dailyFreedHours[day] += (baseH - parseFloat(task.actual_hours));
        }

        if (listEl) {
            const card = createWorkflowTaskCard(task);
            listEl.appendChild(card);
        }
    });

    // L-V Semáforo y Barras de Capacidad (9:00 AM a 1:00 PM = 4 horas diarias)
    ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'].forEach(day => {
        const hours = dailyHours[day];
        const freed = dailyFreedHours[day];
        const pillEl = document.getElementById(`hours${capitalize(day)}`);
        const barEl = document.getElementById(`bar${capitalize(day)}`);

        if (pillEl) {
            let freedText = '';
            if (freed >= 0.05) { // al menos ~3 minutos liberados
                const freedMins = Math.round(freed * 60);
                freedText = ` <span class="freed-time-pill" title="Tiempo liberado por entregas en revisión o terminadas antes de tiempo">(+${freedMins}m libres)</span>`;
            }
            pillEl.innerHTML = `${hours.toFixed(1)}h / 4h${freedText}`;
            pillEl.className = 'day-hours-pill';
            if (hours > 0 && hours < 3.0) {
                pillEl.classList.add('safe');
            } else if (hours >= 3.0 && hours <= WORKFLOW_DAILY_LIMIT) {
                pillEl.classList.add('warning');
            } else if (hours > WORKFLOW_DAILY_LIMIT) {
                pillEl.classList.add('danger');
            }
        }

        if (barEl) {
            const percent = Math.min(100, Math.round((hours / WORKFLOW_DAILY_LIMIT) * 100));
            barEl.style.width = `${percent}%`;
            barEl.className = 'day-progress-bar';
            if (hours > 0 && hours < 3.0) {
                barEl.classList.add('safe');
            } else if (hours >= 3.0 && hours <= WORKFLOW_DAILY_LIMIT) {
                barEl.classList.add('warning');
            } else if (hours > WORKFLOW_DAILY_LIMIT) {
                barEl.classList.add('danger');
            }
        }
    });

    // Indicador Global de Capacidad Semanal
    const wfTotalHours = document.getElementById('wfTotalHours');
    const wfGlobalProgressBar = document.getElementById('wfGlobalProgressBar');
    if (wfTotalHours) {
        wfTotalHours.textContent = `${totalWeekHours.toFixed(1)}h`;
    }
    if (wfGlobalProgressBar) {
        const globalPercent = Math.min(100, Math.round((totalWeekHours / WORKFLOW_WEEKLY_LIMIT) * 100));
        wfGlobalProgressBar.style.width = `${globalPercent}%`;
        if (totalWeekHours > WORKFLOW_WEEKLY_LIMIT) {
            wfGlobalProgressBar.style.background = '#ef4444';
        } else {
            wfGlobalProgressBar.style.background = 'linear-gradient(90deg, var(--accent-cyan), var(--accent-purple))';
        }
    }

    // Actualizar botón de rollover para entregas no completadas de la semana
    const incompleteTasks = (workflowTasks || []).filter(t => t.status !== 'completed');
    const btnRollover = document.getElementById('btnRolloverIncomplete');
    const badgeRollover = document.getElementById('incompleteTasksBadge');
    if (btnRollover && badgeRollover) {
        badgeRollover.textContent = String(incompleteTasks.length);
        if (incompleteTasks.length > 0) {
            btnRollover.style.display = 'inline-flex';
            btnRollover.title = `Mover ${incompleteTasks.length} entrega${incompleteTasks.length > 1 ? 's' : ''} no completada${incompleteTasks.length > 1 ? 's' : ''} al próximo lunes`;
        } else {
            btnRollover.style.display = 'none';
        }
    }
}

function createWorkflowTaskCard(task) {
    const card = document.createElement('div');
    card.className = 'workflow-card';
    card.draggable = true;
    card.dataset.id = String(task.id);

    const clientStyle = getClientStyle(task.client_name);
    const statusInfo = getStatusInfo(task.status);
    const baseHours = Math.max(0.0, parseFloat(task.estimated_hours) || 1.0);
    const revHours = Math.max(0.0, parseFloat(task.revision_hours) || 0.0);
    const isCompleted = task.status === 'completed';
    const isLiberated = isLiberatedTaskStatus(task.status);
    const hasActual = (task.actual_hours !== null && task.actual_hours !== undefined && !isNaN(parseFloat(task.actual_hours)));
    const effectiveBaseHours = ((isCompleted || isLiberated) && hasActual) ? Math.max(0.0, parseFloat(task.actual_hours)) : baseHours;
    const totalHours = effectiveBaseHours + revHours;

    let freedBadgeHtml = '';
    if (isLiberated && !isCompleted && hasActual && task.actual_hours < baseHours) {
        const savedMins = Math.round((baseHours - task.actual_hours) * 60);
        const actualMins = Math.round(task.actual_hours * 60);
        freedBadgeHtml = `<span class="freed-time-badge" title="Estimado: ${baseHours.toFixed(1)}h • Real: ${actualMins}m (Liberados: ${savedMins}m)">⏱️ ${actualMins}m (-${savedMins}m)</span>`;
    }

    if (isCompleted) {
        card.classList.add('is-completed');
        const tooltipHours = revHours > 0 
            ? `Total invertido: ${totalHours.toFixed(1)}h (${effectiveBaseHours.toFixed(1)}h base real + ${revHours.toFixed(1)}h cambios)`
            : `Total invertido: ${totalHours.toFixed(1)}h`;

        card.title = `${task.client_name || 'General'} - ${task.title || 'Sin título'} (${tooltipHours}) • Clic para editar`;
        card.innerHTML = `
            <div class="card-completed-row">
                <span class="status-chip completed" title="✅ Terminado / Entregado • Clic para reactivar">✓</span>
                <span class="client-badge" style="background:${clientStyle.bg}; color:${clientStyle.text}; border-color:${clientStyle.border}; flex-shrink: 0;">
                    ${escapeHtml(task.client_name || 'General')}
                </span>
                <span class="card-title-completed" title="${escapeHtml(task.title || 'Sin título')}">
                    ${escapeHtml(task.title || 'Sin título')}
                </span>
                <span class="completed-hours-pill" title="${tooltipHours}">
                    ⏱️ ${totalHours.toFixed(1)}h
                </span>
                <button class="card-actions-btn" type="button" title="Editar o eliminar entrega" aria-label="Editar entrega">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                </button>
            </div>
        `;
    } else {
        // Dimensionamiento proporcional estilo Google Calendar (Jornada 9:00 AM - 1:00 PM)
        const cardHeight = Math.round(60 + (totalHours - 0.5) * 80);
        card.style.minHeight = `${cardHeight}px`;
        card.style.borderLeft = `4px solid ${clientStyle.text || '#00e5ff'}`;
        card.style.background = `linear-gradient(90deg, ${clientStyle.bg} 0%, rgba(15, 23, 42, 0.88) 35%)`;

        if (totalHours <= 0.5) {
            card.classList.add('is-compact');
        } else if (totalHours >= 3.0) {
            card.classList.add('is-extended');
        }

        const revBadgeHtml = revHours > 0 
            ? `<span class="hours-revision-badge" title="Horas acumuladas por cambios">+${revHours.toFixed(1)}h cambios</span>`
            : '';

        const quickAddRevHtml = (task.status === 'review' || task.status === 'in_progress' || task.status === 'approved' || task.status === 'in_production')
            ? `<button type="button" class="btn-quick-revision" title="Sumar +30 min por cambios solicitados por el cliente">+0.5h cambio</button>`
            : '';

        const baseHoursChipHtml = (hasActual && isLiberated && !isCompleted && task.actual_hours < baseHours)
            ? `<span class="hours-chip" title="Estimado original: ${baseHours.toFixed(1)}h • Real invertido: ${effectiveBaseHours.toFixed(1)}h">⏱️ ${effectiveBaseHours.toFixed(1)}h</span>${freedBadgeHtml}`
            : `<span class="hours-chip">⏱️ ${baseHours.toFixed(1)}h</span>`;

        card.innerHTML = `
            <div class="card-top-row">
                <div class="card-meta-left">
                    <span class="client-badge" style="background:${clientStyle.bg}; color:${clientStyle.text}; border-color:${clientStyle.border};">
                        ${escapeHtml(task.client_name || 'General')}
                    </span>
                    ${baseHoursChipHtml}
                    ${revBadgeHtml}
                </div>
                <div style="display:flex; align-items:center; gap:0.35rem;">
                    <button class="card-actions-btn" type="button" title="Editar entrega o cambiar semana" aria-label="Editar entrega">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                    </button>
                </div>
            </div>
            <div class="card-main-content">
                <div class="card-title">${escapeHtml(task.title || 'Sin título')}</div>
                ${task.notes ? `<div class="card-notes" title="${escapeHtml(task.notes)}">📝 ${escapeHtml(task.notes)}</div>` : ''}
            </div>
            <div class="card-bottom-row">
                <div style="display:flex; align-items:center; gap:0.4rem;">
                    <span class="status-chip ${task.status || 'pending'}" title="Haz clic para avanzar estatus">
                        ${statusInfo.label}
                    </span>
                    ${quickAddRevHtml}
                </div>
                <span class="drag-handle-hint" title="Arrastra para mover a otro día">⋮⋮</span>
            </div>
        `;
    }

    // Click específico en botón editar
    const editBtn = card.querySelector('.card-actions-btn');
    if (editBtn) {
        editBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            editWorkflowTask(task.id);
        });
    }

    // Click específico en chip de estatus (avanza ciclo)
    const statusChip = card.querySelector('.status-chip');
    if (statusChip) {
        statusChip.addEventListener('click', (e) => {
            e.stopPropagation();
            cycleWorkflowTaskStatus(task.id);
        });
    }

    // Click específico en botón rápido de cambios (+0.5h)
    const quickRevBtn = card.querySelector('.btn-quick-revision');
    if (quickRevBtn) {
        quickRevBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            addTaskRevision(task.id, 0.5);
        });
    }

    // Click en cualquier otra área de la tarjeta abre el editor
    card.addEventListener('click', (e) => {
        if (e.target.closest('.status-chip') || e.target.closest('.card-actions-btn') || e.target.closest('.btn-quick-revision')) return;
        editWorkflowTask(task.id);
    });

    // Eventos Drag & Drop
    card.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', String(task.id));
        card.classList.add('dragging');
    });

    card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
    });

    return card;
}

function isLiberatedTaskStatus(status) {
    return status === 'review' || status === 'approved' || status === 'in_production' || status === 'completed';
}

function getStatusInfo(statusKey) {
    const map = {
        'pending': { label: '⏳ Por iniciar', next: 'in_progress' },
        'in_progress': { label: '🎨 En proceso', next: 'review' },
        'review': { label: '👀 Revisión', next: 'approved' },
        'approved': { label: '✨ Diseño autorizado', next: 'in_production' },
        'in_production': { label: '⚙️ En producción', next: 'completed' },
        'completed': { label: '✅ Terminado / Entregado', next: 'pending' }
    };
    return map[statusKey] || map['pending'];
}

function cycleWorkflowTaskStatus(taskId) {
    const task = workflowTasks.find(t => String(t.id) === String(taskId));
    if (!task) return;
    const current = getStatusInfo(task.status);
    const nextStatus = current.next;

    // Si el siguiente estatus es 'review' o 'completed', y aún no se ha capturado tiempo real,
    // abrir modal de tiempo real para liberar tiempo sobrante
    const hasActual = (task.actual_hours !== null && task.actual_hours !== undefined && !isNaN(parseFloat(task.actual_hours)));
    if ((nextStatus === 'review' || nextStatus === 'completed') && !hasActual) {
        openWorkflowActualTimeModal(task.id, nextStatus);
        return;
    }

    // Si vuelve a 'pending' o 'in_progress', se limpia actual_hours para reservar su jornada completa
    if (nextStatus === 'pending' || nextStatus === 'in_progress') {
        task.actual_hours = null;
    }

    task.status = nextStatus;
    saveWorkflowState();
    renderWorkflowBoard();

    // Intentar sync con backend
    syncTaskWithApi(task, 'PUT');
}

// Variables de estado para el modal rápido de tiempo real
let pendingActualTimeTaskId = null;
let pendingActualTimeTargetStatus = null;

function openWorkflowActualTimeModal(taskId, targetStatus) {
    const task = workflowTasks.find(t => String(t.id) === String(taskId));
    if (!task) return;

    pendingActualTimeTaskId = taskId;
    pendingActualTimeTargetStatus = targetStatus;

    const modal = document.getElementById('workflowActualTimeModal');
    const titleEl = document.getElementById('actualTimeModalTitle');
    const subEl = document.getElementById('actualTimeModalSubtitle');
    const clientBadge = document.getElementById('actualTimeTaskClientBadge');
    const taskTitleEl = document.getElementById('actualTimeTaskTitle');
    const estEl = document.getElementById('actualTimeEstimatedH');
    const inputMinutes = document.getElementById('quickActualTimeMinutes');

    if (!modal) return;

    const baseH = parseFloat(task.estimated_hours) || 1.0;
    const baseMinutes = Math.round(baseH * 60);
    const clientStyle = getClientStyle(task.client_name);

    if (targetStatus === 'review') {
        if (titleEl) titleEl.textContent = '👀 Pasar a Revisión con Cliente';
        if (subEl) subEl.textContent = 'Indica los minutos dedicados para liberar el tiempo restante de tu jornada diaria.';
    } else {
        if (titleEl) titleEl.textContent = '✅ Marcar como Terminado / Entregado';
        if (subEl) subEl.textContent = 'Indica los minutos dedicados para recalcular el tiempo libre de tu día.';
    }

    if (clientBadge) {
        clientBadge.textContent = task.client_name || 'General';
        clientBadge.style.background = clientStyle.bg;
        clientBadge.style.color = clientStyle.text;
        clientBadge.style.borderColor = clientStyle.border;
    }

    if (taskTitleEl) taskTitleEl.textContent = task.title || 'Sin título';
    if (estEl) estEl.textContent = `${baseH.toFixed(1)}h (${baseMinutes} min)`;

    let currentMin = baseMinutes;
    if (task.actual_hours !== null && task.actual_hours !== undefined && !isNaN(parseFloat(task.actual_hours))) {
        currentMin = Math.round(parseFloat(task.actual_hours) * 60);
    }
    if (inputMinutes) inputMinutes.value = currentMin;

    updateActualTimeModalPreview(baseMinutes, currentMin);

    // Resaltar chip activo si coincide
    const chips = modal.querySelectorAll('.time-presets-grid .btn-time-chip');
    chips.forEach(chip => {
        const m = parseInt(chip.dataset.min);
        chip.classList.toggle('active', m === currentMin);
    });

    modal.classList.remove('hidden');
    if (inputMinutes) inputMinutes.focus();
}

function updateActualTimeModalPreview(baseMinutes, selectedMinutes) {
    const freedPreview = document.getElementById('actualTimeFreedPreview');
    if (!freedPreview) return;

    if (selectedMinutes < baseMinutes) {
        const saved = baseMinutes - selectedMinutes;
        freedPreview.textContent = `🎉 Liberarás +${saved} min hoy`;
        freedPreview.style.color = '#10b981';
    } else if (selectedMinutes > baseMinutes) {
        const extra = selectedMinutes - baseMinutes;
        freedPreview.textContent = `⚠️ +${extra} min vs estimado`;
        freedPreview.style.color = '#f59e0b';
    } else {
        freedPreview.textContent = `Tiempo exacto estimado`;
        freedPreview.style.color = 'var(--text-muted)';
    }
}

function closeWorkflowActualTimeModal() {
    const modal = document.getElementById('workflowActualTimeModal');
    if (modal) modal.classList.add('hidden');
    pendingActualTimeTaskId = null;
    pendingActualTimeTargetStatus = null;
}

function confirmWorkflowActualTimeModal() {
    if (!pendingActualTimeTaskId) return;
    const task = workflowTasks.find(t => String(t.id) === String(pendingActualTimeTaskId));
    if (!task) {
        closeWorkflowActualTimeModal();
        return;
    }

    const inputMinutes = document.getElementById('quickActualTimeMinutes');
    const baseH = parseFloat(task.estimated_hours) || 1.0;
    const baseMinutes = Math.round(baseH * 60);
    let chosenMinutes = inputMinutes ? parseFloat(inputMinutes.value) : baseMinutes;
    if (isNaN(chosenMinutes) || chosenMinutes < 0) chosenMinutes = baseMinutes;

    task.status = pendingActualTimeTargetStatus || 'completed';
    task.actual_hours = Math.round((chosenMinutes / 60) * 100) / 100;

    saveWorkflowState();
    renderWorkflowBoard();
    syncTaskWithApi(task, 'PUT');
    closeWorkflowActualTimeModal();
}

function skipWorkflowActualTimeModal() {
    if (!pendingActualTimeTaskId) return;
    const task = workflowTasks.find(t => String(t.id) === String(pendingActualTimeTaskId));
    if (!task) {
        closeWorkflowActualTimeModal();
        return;
    }

    task.status = pendingActualTimeTargetStatus || 'completed';
    task.actual_hours = null;

    saveWorkflowState();
    renderWorkflowBoard();
    syncTaskWithApi(task, 'PUT');
    closeWorkflowActualTimeModal();
}

function updateTaskFreedBadge(baseMinutes, actualMinutes) {
    const badge = document.getElementById('taskFreedMinutesBadge');
    if (!badge) return;
    if (actualMinutes < baseMinutes) {
        badge.textContent = `Liberará ${baseMinutes - actualMinutes}m del día`;
        badge.style.display = 'inline-block';
    } else if (actualMinutes > baseMinutes) {
        badge.textContent = `+${actualMinutes - baseMinutes}m extra`;
        badge.style.display = 'inline-block';
    } else {
        badge.textContent = 'Mismo tiempo base';
        badge.style.display = 'inline-block';
    }
}

// Drag and drop setup en columnas
function setupWorkflowDragAndDrop() {
    WORKFLOW_DAYS.forEach(day => {
        const listEl = document.getElementById(`taskList${capitalize(day)}`);
        if (!listEl) return;

        listEl.addEventListener('dragover', (e) => {
            e.preventDefault();
            listEl.classList.add('drag-over');
        });

        listEl.addEventListener('dragleave', (e) => {
            if (e.relatedTarget && listEl.contains(e.relatedTarget)) return;
            listEl.classList.remove('drag-over');
        });

        listEl.addEventListener('drop', (e) => {
            e.preventDefault();
            listEl.classList.remove('drag-over');
            const taskIdStr = e.dataTransfer.getData('text/plain');
            if (!taskIdStr) return;

            const task = workflowTasks.find(t => String(t.id) === String(taskIdStr));
            if (task && task.day !== day) {
                task.day = day;
                saveWorkflowState();
                renderWorkflowBoard();

                // Notificar API
                syncTaskMoveWithApi(task.id, day);
            }
        });
    });
}

// Modal CRUD de Tarea
function openWorkflowTaskModal(day = 'monday') {
    if (day === 'backlog' || !day) day = 'monday';
    const modal = document.getElementById('workflowTaskModal');
    const heading = document.getElementById('modalTaskHeading');
    const btnDelete = document.getElementById('btnDeleteTask');
    const clientSelect = document.getElementById('taskInputClient');

    if (clientSelect) {
        clientSelect.innerHTML = '';
        const workflowClients = getActiveWorkflowClients();
        workflowClients.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c;
            opt.textContent = c;
            clientSelect.appendChild(opt);
        });
        clientSelect.value = workflowClients[0] || 'Tukipa Fitness';
    }

    document.getElementById('taskInputId').value = '';
    const inputWeek = document.getElementById('taskInputWeekId');
    if (inputWeek) inputWeek.value = currentWeekId;
    const lblWeek = document.getElementById('lblTaskModalWeek');
    if (lblWeek) lblWeek.textContent = formatIsoWeekLabel(currentWeekId);

    document.getElementById('taskCustomClientGroup').classList.add('hidden');
    document.getElementById('taskInputCustomClient').value = '';
    document.getElementById('taskInputTitle').value = '';
    document.getElementById('taskInputDay').value = day;
    document.getElementById('taskInputHours').value = '1.0';
    document.getElementById('taskInputRevisionHours').value = '0.0';
    document.getElementById('taskInputRevisionsCount').value = '0';
    document.getElementById('taskInputStatus').value = 'pending';
    document.getElementById('taskInputNotes').value = '';

    const actualSection = document.getElementById('taskActualTimeSection');
    const actualInput = document.getElementById('taskInputActualMinutes');
    const freedBadge = document.getElementById('taskFreedMinutesBadge');
    if (actualSection) actualSection.classList.add('hidden');
    if (actualInput) actualInput.value = '';
    if (freedBadge) freedBadge.textContent = '';

    updateModalRevisionSummary();

    heading.textContent = 'Nueva Entrega de Diseño';
    btnDelete.classList.add('hidden');
    modal.classList.remove('hidden');
    document.getElementById('taskInputTitle').focus();
}

function updateModalRevisionSummary() {
    const hoursSelect = document.getElementById('taskInputHours');
    const baseHours = parseFloat(hoursSelect ? hoursSelect.value : 1.0) || 1.0;
    const revInput = document.getElementById('taskInputRevisionHours');
    const revHours = parseFloat(revInput ? revInput.value : 0.0) || 0.0;
    const grandTotal = baseHours + revHours;

    const badgeRevision = document.getElementById('badgeRevisionHours');
    const lblBase = document.getElementById('lblBaseHours');
    const lblChanges = document.getElementById('lblChangesHours');
    const lblGrand = document.getElementById('lblGrandTotalHours');

    if (badgeRevision) badgeRevision.textContent = `+${revHours.toFixed(1)}h`;
    if (lblBase) lblBase.textContent = `${baseHours.toFixed(1)}h`;
    if (lblChanges) lblChanges.textContent = `+${revHours.toFixed(1)}h`;
    if (lblGrand) lblGrand.textContent = `${grandTotal.toFixed(1)}h`;
}

function adjustRevisionHours(delta) {
    const revInput = document.getElementById('taskInputRevisionHours');
    const countInput = document.getElementById('taskInputRevisionsCount');
    if (!revInput || !countInput) return;

    let currentRev = parseFloat(revInput.value) || 0.0;
    let currentCount = parseInt(countInput.value) || 0;

    currentRev = Math.max(0.0, currentRev + delta);
    if (delta > 0) {
        currentCount += 1;
    } else if (delta < 0 && currentCount > 0) {
        currentCount -= 1;
    }

    revInput.value = currentRev.toFixed(1);
    countInput.value = String(currentCount);
    updateModalRevisionSummary();
}

async function addTaskRevision(taskId, delta = 0.5) {
    const task = workflowTasks.find(t => String(t.id) === String(taskId));
    if (!task) return;

    task.revision_hours = Math.max(0.0, (parseFloat(task.revision_hours) || 0.0) + delta);
    if (delta > 0) {
        task.revisions_count = (task.revisions_count || 0) + 1;
    } else if (delta < 0 && task.revisions_count && task.revisions_count > 0) {
        task.revisions_count = Math.max(0, task.revisions_count - 1);
    }
    saveWorkflowState();
    renderWorkflowBoard();

    // Sincronizar con API
    try {
        const token = localStorage.getItem('dashboard_token');
        if (token) {
            await fetch(`${API_BASE}/workflow/tasks/${taskId}/add-revision`, {
                method: 'POST',
                headers: {
                    ...getAuthHeaders(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ delta_hours: delta })
            });
        }
    } catch (err) {
        console.warn("Error enviando adición de revisión a API:", err);
    }
}

function editWorkflowTask(taskId) {
    const task = workflowTasks.find(t => String(t.id) === String(taskId));
    if (!task) {
        console.warn("Tarea no encontrada para editar:", taskId);
        return;
    }

    const modal = document.getElementById('workflowTaskModal');
    const heading = document.getElementById('modalTaskHeading');
    const btnDelete = document.getElementById('btnDeleteTask');
    const clientSelect = document.getElementById('taskInputClient');
    const customGroup = document.getElementById('taskCustomClientGroup');
    const customInput = document.getElementById('taskInputCustomClient');

    document.getElementById('taskInputId').value = String(task.id);
    const taskWeek = task.week_id || currentWeekId;
    const inputWeek = document.getElementById('taskInputWeekId');
    if (inputWeek) inputWeek.value = taskWeek;
    const lblWeek = document.getElementById('lblTaskModalWeek');
    if (lblWeek) lblWeek.textContent = formatIsoWeekLabel(taskWeek);
    
    // Asegurar que el selector contenga los clientes activos en la agenda
    if (clientSelect) {
        clientSelect.innerHTML = '';
        const workflowClients = getActiveWorkflowClients();
        if (task.client_name && !workflowClients.some(c => c.toLowerCase() === task.client_name.toLowerCase())) {
            workflowClients.push(task.client_name);
        }
        workflowClients.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c;
            opt.textContent = c;
            clientSelect.appendChild(opt);
        });
    }

    // Verificar si el cliente existe en el select
    let found = false;
    for (let opt of clientSelect.options) {
        if (opt.value.toLowerCase() === (task.client_name || '').toLowerCase()) {
            clientSelect.value = opt.value;
            found = true;
            break;
        }
    }
    if (!found && task.client_name) {
        const opt = document.createElement('option');
        opt.value = task.client_name;
        opt.textContent = task.client_name;
        clientSelect.appendChild(opt);
        clientSelect.value = task.client_name;
    }
    customGroup.classList.add('hidden');
    customInput.value = '';

    document.getElementById('taskInputTitle').value = task.title || '';
    document.getElementById('taskInputDay').value = (task.day === 'backlog' ? 'monday' : (task.day || 'monday'));

    // Ajustar valor de horas base con 1 decimal
    const numHours = parseFloat(task.estimated_hours) || 1.0;
    const hoursStr = numHours.toFixed(1);
    const hoursSelect = document.getElementById('taskInputHours');
    let hoursFound = false;
    for (let opt of hoursSelect.options) {
        if (opt.value === hoursStr || parseFloat(opt.value) === numHours) {
            hoursSelect.value = opt.value;
            hoursFound = true;
            break;
        }
    }
    if (!hoursFound) {
        hoursSelect.value = '1.0';
    }

    const revH = parseFloat(task.revision_hours) || 0.0;
    const revC = parseInt(task.revisions_count) || 0;
    document.getElementById('taskInputRevisionHours').value = revH.toFixed(1);
    document.getElementById('taskInputRevisionsCount').value = String(revC);

    document.getElementById('taskInputStatus').value = task.status || 'pending';
    document.getElementById('taskInputNotes').value = task.notes || '';

    // Manejo de campo de tiempo real
    const actualSection = document.getElementById('taskActualTimeSection');
    const actualInput = document.getElementById('taskInputActualMinutes');
    const freedBadge = document.getElementById('taskFreedMinutesBadge');
    const statusVal = task.status || 'pending';
    const baseMinutes = Math.round(numHours * 60);

    if (isLiberatedTaskStatus(statusVal)) {
        if (actualSection) actualSection.classList.remove('hidden');
        const curActualMin = (task.actual_hours !== null && task.actual_hours !== undefined)
            ? Math.round(parseFloat(task.actual_hours) * 60)
            : baseMinutes;
        if (actualInput) actualInput.value = curActualMin;
        updateTaskFreedBadge(baseMinutes, curActualMin);
        const modalChips = document.querySelectorAll('#modalTimeChipsGroup .btn-time-chip');
        modalChips.forEach(c => c.classList.toggle('active', parseInt(c.dataset.min) === curActualMin));
    } else {
        if (actualSection) actualSection.classList.add('hidden');
        if (actualInput) actualInput.value = '';
        if (freedBadge) freedBadge.textContent = '';
    }

    updateModalRevisionSummary();

    heading.textContent = 'Editar Entrega de Diseño';
    btnDelete.classList.remove('hidden');
    modal.classList.remove('hidden');
}

function closeWorkflowTaskModal() {
    const modal = document.getElementById('workflowTaskModal');
    if (modal) modal.classList.add('hidden');
}

async function handleWorkflowTaskSubmit(e) {
    e.preventDefault();
    const idVal = document.getElementById('taskInputId').value;
    const clientSelectVal = document.getElementById('taskInputClient').value;
    const customClientVal = document.getElementById('taskInputCustomClient').value.trim();
    const finalClient = clientSelectVal === 'otro' ? (customClientVal || 'General') : clientSelectVal;

    const title = document.getElementById('taskInputTitle').value.trim();
    const day = document.getElementById('taskInputDay').value;
    const hours = parseFloat(document.getElementById('taskInputHours').value) || 1.0;
    const revHours = parseFloat(document.getElementById('taskInputRevisionHours').value) || 0.0;
    const revCount = parseInt(document.getElementById('taskInputRevisionsCount').value) || 0;
    const status = document.getElementById('taskInputStatus').value;
    const notes = document.getElementById('taskInputNotes').value.trim();

    if (!title) return;

    let actualHours = null;
    if (isLiberatedTaskStatus(status)) {
        const actualMinVal = document.getElementById('taskInputActualMinutes')?.value;
        if (actualMinVal !== '' && actualMinVal !== null && !isNaN(parseFloat(actualMinVal))) {
            const mins = parseFloat(actualMinVal);
            actualHours = Math.round((mins / 60) * 100) / 100;
        }
    }

    const targetWeekId = document.getElementById('taskInputWeekId')?.value || currentWeekId;

    if (idVal) {
        // Actualizar tarea existente
        const task = workflowTasks.find(t => String(t.id) === String(idVal));
        if (task) {
            const oldWeek = task.week_id;
            task.week_id = targetWeekId;
            task.client_name = finalClient;
            task.title = title;
            task.day = day;
            task.estimated_hours = hours;
            task.actual_hours = actualHours;
            task.revision_hours = revHours;
            task.revisions_count = revCount;
            task.status = status;
            task.notes = notes;
            task.task_date = getTaskExactDate(task);
            syncTaskWithApi(task, 'PUT');

            if (oldWeek && oldWeek !== targetWeekId) {
                const targetStorageKey = `hipha_wf_tasks_${targetWeekId}`;
                let targetList = [];
                try {
                    const ex = localStorage.getItem(targetStorageKey);
                    if (ex) targetList = JSON.parse(ex);
                } catch (e) {}
                targetList = targetList.filter(t => String(t.id) !== String(task.id));
                targetList.push(task);
                localStorage.setItem(targetStorageKey, JSON.stringify(targetList));

                if (targetWeekId !== currentWeekId) {
                    workflowTasks = workflowTasks.filter(t => String(t.id) !== String(task.id));
                }
            }
        }
    } else {
        // Crear nueva tarea
        const newTask = {
            id: Date.now(),
            week_id: targetWeekId,
            day: day,
            client_name: finalClient,
            title: title,
            estimated_hours: hours,
            actual_hours: actualHours,
            revision_hours: revHours,
            revisions_count: revCount,
            status: status,
            notes: notes,
            task_date: getTaskExactDate({ week_id: targetWeekId, day: day })
        };
        if (targetWeekId === currentWeekId) {
            workflowTasks.push(newTask);
        } else {
            const targetStorageKey = `hipha_wf_tasks_${targetWeekId}`;
            let targetList = [];
            try {
                const ex = localStorage.getItem(targetStorageKey);
                if (ex) targetList = JSON.parse(ex);
            } catch (e) {}
            targetList.push(newTask);
            localStorage.setItem(targetStorageKey, JSON.stringify(targetList));
        }
        syncTaskWithApi(newTask, 'POST');
    }

    saveWorkflowState();
    updateClientFilterOptions();
    renderWorkflowBoard();
    closeWorkflowTaskModal();
}

async function handleWorkflowTaskDelete() {
    const idVal = document.getElementById('taskInputId').value;
    if (!idVal) return;

    if (confirm('¿Eliminar esta entrega del tablero semanal?')) {
        workflowTasks = workflowTasks.filter(t => String(t.id) !== String(idVal));
        saveWorkflowState();
        updateClientFilterOptions();
        renderWorkflowBoard();
        closeWorkflowTaskModal();

        // Eliminar en API
        try {
            const token = localStorage.getItem('dashboard_token');
            if (token) {
                await fetch(`${API_BASE}/workflow/tasks/${idVal}`, {
                    method: 'DELETE',
                    headers: getAuthHeaders()
                });
            }
        } catch (err) {
            console.warn("Error al borrar tarea en API:", err);
        }
    }
}

function saveWorkflowState() {
    const storageKey = `hipha_wf_tasks_${currentWeekId}`;
    localStorage.setItem(storageKey, JSON.stringify(workflowTasks));
}

async function syncTaskWithApi(task, method = 'POST') {
    try {
        const token = localStorage.getItem('dashboard_token');
        if (!token) return;

        const url = method === 'POST' ? `${API_BASE}/workflow/tasks` : `${API_BASE}/workflow/tasks/${task.id}`;
        const payload = {
            week_id: task.week_id,
            day: task.day,
            client_name: task.client_name,
            title: task.title,
            estimated_hours: task.estimated_hours,
            actual_hours: (task.actual_hours !== undefined) ? task.actual_hours : null,
            revision_hours: task.revision_hours || 0.0,
            revisions_count: task.revisions_count || 0,
            status: task.status,
            notes: task.notes || ''
        };

        const res = await fetch(url, {
            method: method,
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (res.ok && method === 'POST') {
            const created = await res.json();
            // Actualizar el ID temporal local con el ID generado en BD
            if (created && created.id) {
                task.id = created.id;
                saveWorkflowState();
            }
        }
    } catch (err) {
        console.warn("Error sincronizando tarea con backend:", err);
    }
}

async function syncTaskMoveWithApi(taskId, targetDay) {
    try {
        const token = localStorage.getItem('dashboard_token');
        if (!token) return;

        await fetch(`${API_BASE}/workflow/tasks/${taskId}/move`, {
            method: 'PATCH',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                task_id: taskId,
                target_day: targetDay
            })
        });
    } catch (err) {
        console.warn("Error enviando movimiento a API:", err);
    }
}

async function handleRolloverIncompleteTasks() {
    const incompleteTasks = (workflowTasks || []).filter(t => t.status !== 'completed');
    if (incompleteTasks.length === 0) {
        alert('No hay entregas pendientes para mover en esta semana.');
        return;
    }

    const count = incompleteTasks.length;
    const confirmMsg = `¿Mover ${count} entrega${count > 1 ? 's' : ''} no completada${count > 1 ? 's' : ''} de esta semana al Lunes de la próxima semana?`;
    if (!confirm(confirmMsg)) return;

    const nextMonday = new Date(currentWeekMonday);
    nextMonday.setDate(currentWeekMonday.getDate() + 7);
    const nextWeekNum = getIsoWeekNumber(nextMonday);
    const nextWeekId = `${nextMonday.getFullYear()}-W${String(nextWeekNum).padStart(2, '0')}`;

    try {
        const token = localStorage.getItem('dashboard_token');
        if (token) {
            const res = await fetch(`${API_BASE}/workflow/tasks/rollover`, {
                method: 'POST',
                headers: {
                    ...getAuthHeaders(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from_week_id: currentWeekId,
                    target_week_id: nextWeekId
                })
            });
            if (res.ok) {
                await loadWorkflowTasks();
                return;
            }
        }
    } catch (err) {
        console.warn("Fallo al llamar endpoint de rollover en API, aplicando localmente:", err);
    }

    // Fallback local / offline
    incompleteTasks.forEach(t => {
        t.week_id = nextWeekId;
        t.day = 'monday';
        t.task_date = getTaskExactDate({ week_id: nextWeekId, day: 'monday' });
    });
    const nextStorageKey = `hipha_wf_tasks_${nextWeekId}`;
    let nextWeekTasks = [];
    try {
        const existingNext = localStorage.getItem(nextStorageKey);
        if (existingNext) nextWeekTasks = JSON.parse(existingNext);
    } catch (e) {}
    nextWeekTasks = [...nextWeekTasks, ...incompleteTasks];
    localStorage.setItem(nextStorageKey, JSON.stringify(nextWeekTasks));

    workflowTasks = workflowTasks.filter(t => t.status === 'completed');
    saveWorkflowState();
    renderWorkflowBoard();
}

async function moveTaskToNextMonday(taskId) {
    const task = (workflowTasks || []).find(t => String(t.id) === String(taskId));
    if (!task) return;

    const nextWeekId = getNextIsoWeekId(task.week_id || currentWeekId);

    try {
        const token = localStorage.getItem('dashboard_token');
        if (token) {
            const res = await fetch(`${API_BASE}/workflow/tasks/${taskId}/move-to-next-monday`, {
                method: 'PATCH',
                headers: getAuthHeaders()
            });
            if (res.ok) {
                workflowTasks = workflowTasks.filter(t => String(t.id) !== String(taskId));
                saveWorkflowState();
                renderWorkflowBoard();
                if (typeof showDashboardToast === 'function') {
                    showDashboardToast(`⏭️ Entrega adelantada al próximo lunes (${nextWeekId})`);
                }
                return;
            }
        }
    } catch (err) {
        console.warn("Fallo al mover tarea en API, aplicando localmente:", err);
    }

    // Fallback local
    task.week_id = nextWeekId;
    task.day = 'monday';
    task.task_date = getTaskExactDate({ week_id: nextWeekId, day: 'monday' });

    const nextStorageKey = `hipha_wf_tasks_${nextWeekId}`;
    let nextWeekTasks = [];
    try {
        const existingNext = localStorage.getItem(nextStorageKey);
        if (existingNext) nextWeekTasks = JSON.parse(existingNext);
    } catch (e) {}
    nextWeekTasks.push(task);
    localStorage.setItem(nextStorageKey, JSON.stringify(nextWeekTasks));

    workflowTasks = workflowTasks.filter(t => String(t.id) !== String(taskId));
    saveWorkflowState();
    renderWorkflowBoard();
    if (typeof showDashboardToast === 'function') {
        showDashboardToast(`⏭️ Entrega adelantada al próximo lunes (${nextWeekId})`);
    }
}

async function moveTaskToPrevMonday(taskId) {
    const task = (workflowTasks || []).find(t => String(t.id) === String(taskId));
    if (!task) return;

    const prevWeekId = getPreviousIsoWeekId(task.week_id || currentWeekId);

    try {
        const token = localStorage.getItem('dashboard_token');
        if (token) {
            const res = await fetch(`${API_BASE}/workflow/tasks/${taskId}/move-to-prev-monday`, {
                method: 'PATCH',
                headers: getAuthHeaders()
            });
            if (res.ok) {
                workflowTasks = workflowTasks.filter(t => String(t.id) !== String(taskId));
                saveWorkflowState();
                renderWorkflowBoard();
                if (typeof showDashboardToast === 'function') {
                    showDashboardToast(`⏮️ Entrega regresada a la semana anterior (${prevWeekId})`);
                }
                return;
            }
        }
    } catch (err) {
        console.warn("Fallo al mover tarea en API, aplicando localmente:", err);
    }

    // Fallback local
    task.week_id = prevWeekId;
    task.day = 'monday';
    task.task_date = getTaskExactDate({ week_id: prevWeekId, day: 'monday' });

    const prevStorageKey = `hipha_wf_tasks_${prevWeekId}`;
    let prevWeekTasks = [];
    try {
        const existingPrev = localStorage.getItem(prevStorageKey);
        if (existingPrev) prevWeekTasks = JSON.parse(existingPrev);
    } catch (e) {}
    prevWeekTasks.push(task);
    localStorage.setItem(prevStorageKey, JSON.stringify(prevWeekTasks));

    workflowTasks = workflowTasks.filter(t => String(t.id) !== String(taskId));
    saveWorkflowState();
    renderWorkflowBoard();
    if (typeof showDashboardToast === 'function') {
        showDashboardToast(`⏮️ Entrega regresada a la semana anterior (${prevWeekId})`);
    }
}

function capitalize(s) {
    if (!s) return '';
    return s.charAt(0).toUpperCase() + s.slice(1);
}

function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// ========================================================
// MÓDULO DE REPORTE MENSUAL / RANGO DE CORTE DE HORAS Y RETAINERS
// ========================================================

let monthlyReportTasks = [];

function deriveMonthIdFromWeek(weekId) {
    if (!weekId || !weekId.includes('-W')) {
        const now = new Date();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        return `${now.getFullYear()}-${m}`;
    }
    try {
        const [yearStr, weekStr] = weekId.split('-W');
        const year = parseInt(yearStr);
        const week = parseInt(weekStr);
        const simple = new Date(year, 0, 1 + (week - 1) * 7);
        const m = String(simple.getMonth() + 1).padStart(2, '0');
        return `${year}-${m}`;
    } catch (e) {
        const now = new Date();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        return `${now.getFullYear()}-${m}`;
    }
}

function getTaskExactDate(task) {
    if (task && task.task_date) return task.task_date;
    const dayMap = { monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5 };
    const dayKey = (task && task.day ? task.day : 'monday').toLowerCase();
    const dayNum = dayMap[dayKey] || 1;

    if (task && task.week_id && task.week_id.includes('-W')) {
        try {
            const parts = task.week_id.split('-W');
            const year = parseInt(parts[0], 10);
            const week = parseInt(parts[1], 10);
            
            // ISO week Monday calculation
            const simple = new Date(Date.UTC(year, 0, 1 + (week - 1) * 7));
            const dow = simple.getUTCDay();
            const ISOweekStart = new Date(simple);
            if (dow <= 4) {
                ISOweekStart.setUTCDate(simple.getUTCDate() - simple.getUTCDay() + 1);
            } else {
                ISOweekStart.setUTCDate(simple.getUTCDate() + 8 - simple.getUTCDay());
            }
            const target = new Date(ISOweekStart);
            target.setUTCDate(ISOweekStart.getUTCDate() + (dayNum - 1));
            return target.toISOString().slice(0, 10);
        } catch (e) {
            console.warn('Error derivando fecha de tarea:', e);
        }
    }
    if (task && task.created_at) {
        return String(task.created_at).slice(0, 10);
    }
    const today = new Date();
    return today.toISOString().slice(0, 10);
}

function computePresetDates(preset) {
    const today = new Date();
    const curYear = today.getFullYear();
    const curMonth = today.getMonth(); // 0-indexed
    const curDay = today.getDate();

    function formatYMD(d) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    if (preset === 'current_month') {
        const start = new Date(curYear, curMonth, 1);
        const end = new Date(curYear, curMonth + 1, 0);
        return { startDate: formatYMD(start), endDate: formatYMD(end) };
    }

    if (preset === 'last_month') {
        const start = new Date(curYear, curMonth - 1, 1);
        const end = new Date(curYear, curMonth, 0);
        return { startDate: formatYMD(start), endDate: formatYMD(end) };
    }

    if (preset === 'last_30') {
        const end = new Date(today);
        const start = new Date(today);
        start.setDate(today.getDate() - 30);
        return { startDate: formatYMD(start), endDate: formatYMD(end) };
    }

    // Cortes específicos por día de mes (ej. día 22, día 28, día 3)
    if (preset === 'cut_22' || preset === 'cut_28' || preset === 'cut_3') {
        const cutDay = preset === 'cut_22' ? 22 : (preset === 'cut_28' ? 28 : 3);
        let start, end;
        if (curDay > cutDay) {
            // El corte de este mes ya pasó. Período: desde día (cutDay + 1) al cutDay del mes siguiente
            start = new Date(curYear, curMonth, cutDay + 1);
            end = new Date(curYear, curMonth + 1, cutDay);
        } else {
            // Aún no llega el día de corte de este mes. Período: desde día (cutDay + 1) del mes anterior al cutDay de este mes
            start = new Date(curYear, curMonth - 1, cutDay + 1);
            end = new Date(curYear, curMonth, cutDay);
        }
        return { startDate: formatYMD(start), endDate: formatYMD(end) };
    }

    // Default: mes actual
    const start = new Date(curYear, curMonth, 1);
    const end = new Date(curYear, curMonth + 1, 0);
    return { startDate: formatYMD(start), endDate: formatYMD(end) };
}

function openMonthlyReportModal() {
    const modal = document.getElementById('workflowMonthlyReportModal');
    if (!modal) return;

    const selectPreset = document.getElementById('rptCutPreset');
    const inputStart = document.getElementById('rptStartDate');
    const inputEnd = document.getElementById('rptEndDate');
    const selectClient = document.getElementById('rptSelectClient');

    // Inicializar fechas si están vacías
    if (inputStart && inputEnd && (!inputStart.value || !inputEnd.value)) {
        if (selectPreset) selectPreset.value = 'current_month';
        const dates = computePresetDates('current_month');
        inputStart.value = dates.startDate;
        inputEnd.value = dates.endDate;
    }

    // Poblar clientes en el select si está vacío
    if (selectClient && selectClient.options.length <= 1) {
        selectClient.innerHTML = '<option value="all">Todos los clientes</option>';
        const clientsSet = new Set();
        ['Letrerama', 'Grupo Gari', 'AMDI', 'Jessica Mendoza', 'Chile Chillón', 'Valencia Servicios', 'White Clean', 'Uro-Oncology', 'Urología Avanzada', 'Botica Silvestre', 'Hipha', 'Epizentro'].forEach(c => clientsSet.add(c));
        
        workflowTasks.forEach(t => {
            if (t.client_name) clientsSet.add(t.client_name.trim());
        });

        Array.from(clientsSet).sort().forEach(c => {
            const opt = document.createElement('option');
            opt.value = c;
            opt.textContent = c;
            selectClient.appendChild(opt);
        });

        if (currentWfClientFilter && currentWfClientFilter !== 'all') {
            selectClient.value = currentWfClientFilter;
        }
    }

    modal.classList.remove('hidden');
    loadAndRenderMonthlyReport();
}

function closeMonthlyReportModal() {
    const modal = document.getElementById('workflowMonthlyReportModal');
    if (modal) modal.classList.add('hidden');
}

async function loadAndRenderMonthlyReport() {
    const inputStart = document.getElementById('rptStartDate');
    const inputEnd = document.getElementById('rptEndDate');
    const selectClient = document.getElementById('rptSelectClient');

    const startDate = inputStart ? inputStart.value : '';
    const endDate = inputEnd ? inputEnd.value : '';
    const selectedClient = selectClient ? selectClient.value : 'all';

    let loadedFromApi = false;
    monthlyReportTasks = [];

    try {
        const token = localStorage.getItem('dashboard_token');
        if (token && startDate && endDate) {
            const clientParam = selectedClient !== 'all' ? `&client=${encodeURIComponent(selectedClient)}` : '';
            const res = await fetch(`${API_BASE}/workflow/monthly-report?start_date=${startDate}&end_date=${endDate}${clientParam}`, {
                headers: getAuthHeaders()
            });
            if (res.ok) {
                const data = await res.json();
                if (data && Array.isArray(data.tasks)) {
                    monthlyReportTasks = data.tasks;
                    loadedFromApi = true;
                }
            }
        }
    } catch (err) {
        console.warn("No se pudo obtener reporte mensual de API, usando almacenamiento local:", err);
    }

    // Fallback: Si no viene de API o estamos offline, recopilar de localStorage dentro del rango
    if (!loadedFromApi) {
        const allTasksMap = new Map();

        // 1. Tareas de la semana activa actual
        workflowTasks.forEach(t => {
            const tDate = getTaskExactDate(t);
            if ((!startDate || tDate >= startDate) && (!endDate || tDate <= endDate)) {
                allTasksMap.set(String(t.id), { ...t, task_date: tDate });
            }
        });

        // 2. Tareas en todas las claves de localStorage
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('hipha_wf_tasks_')) {
                try {
                    const parsed = JSON.parse(localStorage.getItem(key));
                    if (Array.isArray(parsed)) {
                        parsed.forEach(t => {
                            const tDate = getTaskExactDate(t);
                            if ((!startDate || tDate >= startDate) && (!endDate || tDate <= endDate)) {
                                if (!allTasksMap.has(String(t.id))) {
                                    allTasksMap.set(String(t.id), { ...t, task_date: tDate });
                                }
                            }
                        });
                    }
                } catch (e) {}
            }
        }

        monthlyReportTasks = Array.from(allTasksMap.values());
    }

    renderMonthlyReportView();
}

function renderMonthlyReportView() {
    const selectClient = document.getElementById('rptSelectClient');
    const selectedClient = selectClient ? selectClient.value : 'all';

    const kpiTotal = document.getElementById('rptKpiTotalHours');
    const kpiBase = document.getElementById('rptKpiBaseHours');
    const kpiRev = document.getElementById('rptKpiRevisionHours');
    const kpiTasks = document.getElementById('rptKpiTotalTasks');
    const container = document.getElementById('rptTableContainer');

    // Filtrar tareas por cliente
    const tasks = monthlyReportTasks.filter(t => {
        if (selectedClient === 'all') return true;
        return (t.client_name || '').toLowerCase() === selectedClient.toLowerCase();
    });

    let totalBase = 0.0;
    let totalRev = 0.0;
    let completedCount = 0;

    tasks.forEach(t => {
        const isLiberated = isLiberatedTaskStatus(t.status);
        const hasActual = (t.actual_hours !== null && t.actual_hours !== undefined && !isNaN(parseFloat(t.actual_hours)));
        const b = (isLiberated && hasActual) ? parseFloat(t.actual_hours) : (parseFloat(t.estimated_hours) || 0.0);
        const r = parseFloat(t.revision_hours) || 0.0;
        totalBase += b;
        totalRev += r;
        if (t.status === 'completed') completedCount++;
    });

    const grandTotal = totalBase + totalRev;

    if (kpiTotal) kpiTotal.textContent = `${grandTotal.toFixed(1)}h`;
    if (kpiBase) kpiBase.textContent = `${totalBase.toFixed(1)}h`;
    if (kpiRev) kpiRev.textContent = `+${totalRev.toFixed(1)}h`;
    if (kpiTasks) kpiTasks.textContent = `${tasks.length} piezas`;

    if (!container) return;

    if (tasks.length === 0) {
        container.innerHTML = `
            <div style="padding: 2.5rem; text-align: center; color: var(--text-muted);">
                <p style="font-size: 1.1rem; margin-bottom: 0.3rem;">📭 No hay entregables registrados para este periodo o rango de fechas</p>
                <p style="font-size: 0.8rem;">Selecciona otro período de corte o ajusta las fechas de inicio y fin.</p>
            </div>
        `;
        return;
    }

    // Si seleccionó "Todos los clientes", mostrar tabla comparativa agrupada por cliente
    if (selectedClient === 'all') {
        const clientGroups = {};
        tasks.forEach(t => {
            const c = t.client_name || 'General';
            if (!clientGroups[c]) {
                clientGroups[c] = { base: 0, rev: 0, count: 0, completed: 0 };
            }
            const isLiberated = isLiberatedTaskStatus(t.status);
            const hasActual = (t.actual_hours !== null && task_actual_hours_val(t));
            const b = (isLiberated && hasActual) ? parseFloat(t.actual_hours) : (parseFloat(t.estimated_hours) || 0);
            clientGroups[c].base += b;
            clientGroups[c].rev += (parseFloat(t.revision_hours) || 0);
            clientGroups[c].count++;
            if (t.status === 'completed') clientGroups[c].completed++;
        });

        const rowsHtml = Object.entries(clientGroups)
            .sort((a, b) => (b[1].base + b[1].rev) - (a[1].base + a[1].rev))
            .map(([cName, stats]) => {
                const cStyle = getClientStyle(cName);
                const cTotal = stats.base + stats.rev;
                const percent = grandTotal > 0 ? Math.round((cTotal / grandTotal) * 100) : 0;

                return `
                    <tr class="monthly-row-client" data-client="${escapeHtml(cName)}" title="Haz clic para ver las piezas de ${escapeHtml(cName)}">
                        <td>
                            <span class="client-badge" style="background:${cStyle.bg}; color:${cStyle.text}; border-color:${cStyle.border};">
                                ${escapeHtml(cName)}
                            </span>
                        </td>
                        <td><strong>${stats.count}</strong> (${stats.completed} concluidas)</td>
                        <td>${stats.base.toFixed(1)}h</td>
                        <td style="color:var(--accent-purple)">+${stats.rev.toFixed(1)}h</td>
                        <td><strong style="color:var(--accent-cyan); font-size:0.95rem;">${cTotal.toFixed(1)}h</strong></td>
                        <td style="width: 140px;">
                            <div style="display:flex; align-items:center; gap:0.5rem;">
                                <div style="flex:1; height:6px; background:rgba(255,255,255,0.1); border-radius:3px; overflow:hidden;">
                                    <div style="width:${percent}%; height:100%; background:var(--accent-cyan);"></div>
                                </div>
                                <span style="font-size:0.75rem; color:var(--text-muted); min-width:28px;">${percent}%</span>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');

        container.innerHTML = `
            <table class="monthly-table">
                <thead>
                    <tr>
                        <th>Cliente / Cuenta</th>
                        <th>Entregables</th>
                        <th>Diseño Base</th>
                        <th>Cambios (+0.5h)</th>
                        <th>Total Horas</th>
                        <th>% Retainer</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>
        `;

        // Permitir clic en la fila del cliente para filtrar directamente
        container.querySelectorAll('.monthly-row-client').forEach(tr => {
            tr.addEventListener('click', () => {
                const clientName = tr.dataset.client;
                if (selectClient && clientName) {
                    selectClient.value = clientName;
                    renderMonthlyReportView();
                }
            });
        });
    } else {
        // Vista detallada de piezas de un cliente específico
        const rowsHtml = tasks.map(t => {
            const isLiberated = isLiberatedTaskStatus(t.status);
            const hasActual = (t.actual_hours !== null && task_actual_hours_val(t));
            const b = (isLiberated && hasActual) ? parseFloat(t.actual_hours) : (parseFloat(t.estimated_hours) || 0);
            const origB = parseFloat(t.estimated_hours) || 0;
            const r = parseFloat(t.revision_hours) || 0;
            const tot = b + r;
            const statusInfo = getStatusInfo(t.status);
            const dStr = t.task_date || getTaskExactDate(t);
            const baseColHint = (isLiberated && hasActual && b < origB)
                ? `<span title="Estimado original: ${origB.toFixed(1)}h">${b.toFixed(1)}h <small style="color:#10b981; font-weight:600;">(-${Math.round((origB - b) * 60)}m)</small></span>`
                : `${b.toFixed(1)}h`;

            return `
                <tr>
                    <td style="white-space:nowrap; font-size:0.8rem;">
                        <span style="color:var(--text-main); font-weight:600;">${dStr}</span>
                        <div style="font-size:0.72rem; color:var(--text-muted);">${escapeHtml(t.week_id || '')} • ${capitalize(t.day || 'lunes')}</div>
                    </td>
                    <td>
                        <strong style="color:var(--text-main); font-size:0.85rem;">${escapeHtml(t.title || 'Sin título')}</strong>
                        ${t.notes ? `<div style="font-size:0.72rem; color:var(--text-muted); margin-top:2px;">📝 ${escapeHtml(t.notes)}</div>` : ''}
                    </td>
                    <td>
                        <span class="status-chip ${t.status || 'pending'}">
                            ${statusInfo.label}
                        </span>
                    </td>
                    <td>${baseColHint}</td>
                    <td style="color:var(--accent-purple)">${r > 0 ? `+${r.toFixed(1)}h (${t.revisions_count || 1}r)` : '0.0h'}</td>
                    <td><strong style="color:var(--accent-cyan); font-size:0.95rem;">${tot.toFixed(1)}h</strong></td>
                </tr>
            `;
        }).join('');

        container.innerHTML = `
            <div style="padding:0.6rem 1rem; background:rgba(0,229,255,0.06); border-bottom:1px solid var(--border-color); display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:0.8rem; color:var(--text-muted);">
                    Mostrando piezas de <strong>${escapeHtml(selectedClient)}</strong>
                </span>
                <button type="button" id="btnBackToAllClients" style="background:transparent; border:none; color:var(--accent-cyan); font-size:0.75rem; cursor:pointer; text-decoration:underline;">
                    ← Ver todos los clientes
                </button>
            </div>
            <table class="monthly-table">
                <thead>
                    <tr>
                        <th>Fecha / Día</th>
                        <th>Entregable / Pieza</th>
                        <th>Estatus</th>
                        <th>Base</th>
                        <th>Cambios</th>
                        <th>Total</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>
        `;

        const btnBack = document.getElementById('btnBackToAllClients');
        if (btnBack && selectClient) {
            btnBack.addEventListener('click', () => {
                selectClient.value = 'all';
                renderMonthlyReportView();
            });
        }
    }
}

function task_actual_hours_val(t) {
    return t.actual_hours !== undefined && !isNaN(parseFloat(t.actual_hours));
}

async function copyMonthlyReportToClipboard() {
    const inputStart = document.getElementById('rptStartDate');
    const inputEnd = document.getElementById('rptEndDate');
    const selectClient = document.getElementById('rptSelectClient');

    const startDate = inputStart ? inputStart.value : '';
    const endDate = inputEnd ? inputEnd.value : '';
    const selectedClient = selectClient ? selectClient.value : 'all';

    const tasks = monthlyReportTasks.filter(t => {
        if (selectedClient === 'all') return true;
        return (t.client_name || '').toLowerCase() === selectedClient.toLowerCase();
    });

    let totalBase = 0.0;
    let totalRev = 0.0;
    let completedCount = 0;

    tasks.forEach(t => {
        const isLiberated = isLiberatedTaskStatus(t.status);
        const hasActual = (t.actual_hours !== null && task_actual_hours_val(t));
        const b = (isLiberated && hasActual) ? parseFloat(t.actual_hours) : (parseFloat(t.estimated_hours) || 0.0);
        totalBase += b;
        totalRev += (parseFloat(t.revision_hours) || 0);
        if (t.status === 'completed') completedCount++;
    });

    const grandTotal = totalBase + totalRev;

    let text = `📊 REPORTE DE HORAS Y ENTREGABLES • HIPHA MX\n`;
    text += `🗓️ Período de Corte: ${startDate} al ${endDate}\n`;
    text += `👤 Cuenta / Cliente: ${selectedClient === 'all' ? 'Consolidado General' : selectedClient}\n`;
    text += `--------------------------------------------------\n`;
    text += `⏱️ Total Horas Invertidas: ${grandTotal.toFixed(1)} horas\n`;
    text += `   • Diseño Base Presupuestado: ${totalBase.toFixed(1)}h\n`;
    text += `   • Rondas de Ajustes / Cambios: +${totalRev.toFixed(1)}h\n`;
    text += `📦 Piezas Trabajadas: ${tasks.length} (${completedCount} terminadas/entregadas)\n`;
    text += `--------------------------------------------------\n`;
    text += `DETALLE DE ENTREGABLES:\n`;

    tasks.forEach((t, idx) => {
        const isLiberated = isLiberatedTaskStatus(t.status);
        const hasActual = (t.actual_hours !== null && task_actual_hours_val(t));
        const bVal = (isLiberated && hasActual) ? parseFloat(t.actual_hours) : (parseFloat(t.estimated_hours) || 0);
        const b = bVal.toFixed(1);
        const r = (parseFloat(t.revision_hours) || 0).toFixed(1);
        const tot = (parseFloat(b) + parseFloat(r)).toFixed(1);
        const st = getStatusInfo(t.status).label;
        const c = selectedClient === 'all' ? `[${t.client_name}] ` : '';
        const d = t.task_date || getTaskExactDate(t);
        const freedTxt = (isLiberated && hasActual && bVal < (parseFloat(t.estimated_hours) || 0)) ? ` [Real: ${Math.round(bVal * 60)}m]` : '';
        text += `${idx + 1}. ${c}${t.title} (${d}) — ${tot}h (${b}h base + ${r}h cambios)${freedTxt} [${st}]\n`;
    });

    text += `\nGenerado automáticamente por HiphaMX Dashboard`;

    try {
        await navigator.clipboard.writeText(text);
        const btn = document.getElementById('btnCopyMonthlyReport');
        if (btn) {
            const originalHtml = btn.innerHTML;
            btn.innerHTML = `<span>✅ ¡Copiado al portapapeles!</span>`;
            setTimeout(() => {
                btn.innerHTML = originalHtml;
            }, 2500);
        }
    } catch (e) {
        alert("No se pudo copiar automáticamente. Por favor copia el texto manualmente.");
    }
}

// ==========================================================================
// MÓDULO: DIRECTORIO DE CLIENTES, RETAINERS Y CORREOS OFICIALES
// ==========================================================================

let clientsDirectoryData = [];
let clientSearchTerm = '';
let clientStatusFilter = 'active';
let clientServiceFilter = 'all';
let clientPeriodFilter = 'all';
let clientInvoiceFilter = 'all';
let currentEmailTargetClient = null;

function updateClientModalBillingLabels() {
    const selectPeriod = document.getElementById('clientInputBillingPeriod');
    const lblFee = document.getElementById('lblClientFee');
    const lblDay = document.getElementById('lblClientBillingDay');
    const period = selectPeriod ? selectPeriod.value : 'monthly';

    if (period === 'annual') {
        if (lblFee) lblFee.textContent = 'Inversión Anual Total (MXN) *';
        if (lblDay) lblDay.textContent = 'Día de Corte / Renovación (1-31) *';
    } else {
        if (lblFee) lblFee.textContent = 'Inversión Acordada (MXN) *';
        if (lblDay) lblDay.textContent = 'Día de Corte (1-31) *';
    }
}

function setClientInvoiceRequired(required) {
    const inputHidden = document.getElementById('clientInputRequiresInvoice');
    const btnNo = document.getElementById('btnInvoiceNo');
    const btnYes = document.getElementById('btnInvoiceYes');
    const taxOptions = document.getElementById('clientTaxOptionsContainer');

    if (inputHidden) inputHidden.value = required ? 'true' : 'false';

    if (btnNo && btnYes) {
        if (required) {
            btnYes.classList.add('active');
            btnNo.classList.remove('active');
            if (taxOptions) taxOptions.classList.remove('hidden');
        } else {
            btnNo.classList.add('active');
            btnYes.classList.remove('active');
            if (taxOptions) taxOptions.classList.add('hidden');
        }
    }

    updateClientTaxBreakdown();
}

function updateClientTaxBreakdown() {
    const inputFee = document.getElementById('clientInputMonthlyFee');
    const inputHidden = document.getElementById('clientInputRequiresInvoice');
    const chkRetention = document.getElementById('clientInputApplyTaxRetention');
    const inputRate = document.getElementById('clientInputTaxRetentionRate');

    const previewBase = document.getElementById('taxPreviewBase');
    const previewIva = document.getElementById('taxPreviewIva');
    const previewIsr = document.getElementById('taxPreviewIsr');
    const previewTotal = document.getElementById('taxPreviewTotal');

    const fee = parseFloat(inputFee ? inputFee.value : 0) || 0;
    const requiresInvoice = inputHidden ? inputHidden.value === 'true' : false;
    const applyRetention = chkRetention ? chkRetention.checked : false;
    const retentionRate = parseFloat(inputRate ? inputRate.value : 1.25) || 0;

    let iva = 0;
    let isrRetention = 0;
    let total = fee;

    if (requiresInvoice) {
        iva = Math.round(fee * 0.16 * 100) / 100;
        if (applyRetention) {
            isrRetention = Math.round(fee * (retentionRate / 100.0) * 100) / 100;
        }
        total = Math.round((fee + iva - isrRetention) * 100) / 100;
    }

    if (previewBase) previewBase.textContent = formatCurrencyMXN(fee);
    if (previewIva) previewIva.textContent = requiresInvoice ? `+${formatCurrencyMXN(iva)} (16%)` : '$0 MXN (0%)';
    if (previewIsr) previewIsr.textContent = (requiresInvoice && applyRetention) ? `-${formatCurrencyMXN(isrRetention)} (${retentionRate}%)` : '$0 MXN';
    if (previewTotal) previewTotal.textContent = formatCurrencyMXN(total);
}

function initClientsDirectoryModule() {
    const searchInput = document.getElementById('clientSearchInput');
    const statusSelect = document.getElementById('clientFilterStatus');
    const serviceSelect = document.getElementById('clientFilterService');
    const periodSelect = document.getElementById('clientFilterPeriod');
    const invoiceSelect = document.getElementById('clientFilterInvoice');
    const btnNewClient = document.getElementById('btnOpenNewClientModal');
    const btnSendEmailGlobal = document.getElementById('btnOpenSendEmailGlobal');
    
    // Botones del Modal de Cliente
    const btnCloseClientX = document.getElementById('btnCloseClientModalX');
    const btnCancelClient = document.getElementById('btnCancelClientModal');
    const clientForm = document.getElementById('clientForm');
    const btnDeleteClient = document.getElementById('btnDeleteClient');
    const selectBillingPeriod = document.getElementById('clientInputBillingPeriod');
    const inputFee = document.getElementById('clientInputMonthlyFee');
    const chkRetention = document.getElementById('clientInputApplyTaxRetention');
    const inputRate = document.getElementById('clientInputTaxRetentionRate');

    // Botones del Modal de Envío de Correo
    const btnCloseEmailX = document.getElementById('btnCloseSendEmailModalX');
    const btnCancelEmail = document.getElementById('btnCancelSendEmailModal');
    const sendEmailForm = document.getElementById('sendAgencyEmailForm');
    
    // Plantillas rápidas
    const btnTplBilling = document.getElementById('btnTplBillingReminder');
    const btnTplPaymentSuccess = document.getElementById('btnTplPaymentSuccess') || document.getElementById('btnTplPaymentThanks');
    const btnTplDelivery = document.getElementById('btnTplDelivery');
    const btnTplFeedback = document.getElementById('btnTplFeedback');

    if (searchInput && !searchInput.dataset.bound) {
        searchInput.dataset.bound = 'true';
        searchInput.addEventListener('input', (e) => {
            clientSearchTerm = (e.target.value || '').trim().toLowerCase();
            renderClientsDirectory();
        });
    }

    if (statusSelect && !statusSelect.dataset.bound) {
        statusSelect.dataset.bound = 'true';
        statusSelect.addEventListener('change', (e) => {
            clientStatusFilter = e.target.value;
            renderClientsDirectory();
        });
    }

    if (serviceSelect && !serviceSelect.dataset.bound) {
        serviceSelect.dataset.bound = 'true';
        serviceSelect.addEventListener('change', (e) => {
            clientServiceFilter = e.target.value;
            renderClientsDirectory();
        });
    }

    if (periodSelect && !periodSelect.dataset.bound) {
        periodSelect.dataset.bound = 'true';
        periodSelect.addEventListener('change', (e) => {
            clientPeriodFilter = e.target.value;
            renderClientsDirectory();
        });
    }

    if (invoiceSelect && !invoiceSelect.dataset.bound) {
        invoiceSelect.dataset.bound = 'true';
        invoiceSelect.addEventListener('change', (e) => {
            clientInvoiceFilter = e.target.value;
            renderClientsDirectory();
        });
    }

    if (btnNewClient && !btnNewClient.dataset.bound) {
        btnNewClient.dataset.bound = 'true';
        btnNewClient.addEventListener('click', () => openClientModal());
    }

    if (btnSendEmailGlobal && !btnSendEmailGlobal.dataset.bound) {
        btnSendEmailGlobal.dataset.bound = 'true';
        btnSendEmailGlobal.addEventListener('click', () => openSendAgencyEmailModal());
    }

    if (btnCloseClientX && !btnCloseClientX.dataset.bound) {
        btnCloseClientX.dataset.bound = 'true';
        btnCloseClientX.addEventListener('click', closeClientModal);
    }

    if (btnCancelClient && !btnCancelClient.dataset.bound) {
        btnCancelClient.dataset.bound = 'true';
        btnCancelClient.addEventListener('click', closeClientModal);
    }

    if (clientForm && !clientForm.dataset.bound) {
        clientForm.dataset.bound = 'true';
        clientForm.addEventListener('submit', handleSaveClient);
    }

    if (selectBillingPeriod && !selectBillingPeriod.dataset.bound) {
        selectBillingPeriod.dataset.bound = 'true';
        selectBillingPeriod.addEventListener('change', updateClientModalBillingLabels);
    }

    if (inputFee && !inputFee.dataset.taxBound) {
        inputFee.dataset.taxBound = 'true';
        inputFee.addEventListener('input', updateClientTaxBreakdown);
    }

    if (chkRetention && !chkRetention.dataset.taxBound) {
        chkRetention.dataset.taxBound = 'true';
        chkRetention.addEventListener('change', () => {
            const wrapper = document.getElementById('retentionRateWrapper');
            if (wrapper) {
                if (chkRetention.checked) wrapper.classList.remove('hidden');
                else wrapper.classList.add('hidden');
            }
            updateClientTaxBreakdown();
        });
    }

    if (inputRate && !inputRate.dataset.taxBound) {
        inputRate.dataset.taxBound = 'true';
        inputRate.addEventListener('input', updateClientTaxBreakdown);
    }

    // Cerrar modal de cliente haciendo clic en el backdrop
    const clientModalOverlay = document.getElementById('clientModal');
    if (clientModalOverlay && !clientModalOverlay.dataset.bound) {
        clientModalOverlay.dataset.bound = 'true';
        clientModalOverlay.addEventListener('click', (e) => {
            if (e.target === clientModalOverlay) closeClientModal();
        });
    }

    if (btnDeleteClient && !btnDeleteClient.dataset.bound) {
        btnDeleteClient.dataset.bound = 'true';
        btnDeleteClient.addEventListener('click', () => {
            const id = document.getElementById('clientInputId').value;
            if (id) handleDeleteClient(id);
        });
    }

    if (btnCloseEmailX && !btnCloseEmailX.dataset.bound) {
        btnCloseEmailX.dataset.bound = 'true';
        btnCloseEmailX.addEventListener('click', closeSendAgencyEmailModal);
    }

    if (btnCancelEmail && !btnCancelEmail.dataset.bound) {
        btnCancelEmail.dataset.bound = 'true';
        btnCancelEmail.addEventListener('click', closeSendAgencyEmailModal);
    }

    // Cerrar modal de correo haciendo clic en el backdrop
    const sendEmailOverlay = document.getElementById('sendAgencyEmailModal');
    if (sendEmailOverlay && !sendEmailOverlay.dataset.bound) {
        sendEmailOverlay.dataset.bound = 'true';
        sendEmailOverlay.addEventListener('click', (e) => {
            if (e.target === sendEmailOverlay) closeSendAgencyEmailModal();
        });
    }

    if (sendEmailForm && !sendEmailForm.dataset.bound) {
        sendEmailForm.dataset.bound = 'true';
        sendEmailForm.addEventListener('submit', handleSendAgencyEmail);
    }

    if (btnTplBilling && !btnTplBilling.dataset.bound) {
        btnTplBilling.dataset.bound = 'true';
        btnTplBilling.addEventListener('click', () => applyEmailTemplate('billing'));
    }

    if (btnTplPaymentSuccess && !btnTplPaymentSuccess.dataset.bound) {
        btnTplPaymentSuccess.dataset.bound = 'true';
        btnTplPaymentSuccess.addEventListener('click', () => applyEmailTemplate('payment_success'));
    }

    if (btnTplDelivery && !btnTplDelivery.dataset.bound) {
        btnTplDelivery.dataset.bound = 'true';
        btnTplDelivery.addEventListener('click', () => applyEmailTemplate('delivery'));
    }

    if (btnTplFeedback && !btnTplFeedback.dataset.bound) {
        btnTplFeedback.dataset.bound = 'true';
        btnTplFeedback.addEventListener('click', () => applyEmailTemplate('feedback'));
    }

    // Botones e Interacciones de Bitácora / Historial de Correos
    const btnOpenEmailHistoryGlobal = document.getElementById('btnOpenEmailHistoryGlobal');
    const btnOpenEmailHistoryFromModal = document.getElementById('btnOpenEmailHistoryFromModal');
    const btnCloseEmailHistoryX = document.getElementById('btnCloseEmailHistoryModalX');
    const btnCloseEmailHistoryBottom = document.getElementById('btnCloseEmailHistoryModalBottom');
    const btnRefreshEmailHistory = document.getElementById('btnRefreshEmailHistory');
    const emailHistorySearchInput = document.getElementById('emailHistorySearchInput');
    const emailHistoryClientFilter = document.getElementById('emailHistoryClientFilter');
    const emailHistoryOverlay = document.getElementById('emailHistoryModal');

    if (btnOpenEmailHistoryGlobal && !btnOpenEmailHistoryGlobal.dataset.bound) {
        btnOpenEmailHistoryGlobal.dataset.bound = 'true';
        btnOpenEmailHistoryGlobal.addEventListener('click', () => openEmailHistoryModal());
    }

    if (btnOpenEmailHistoryFromModal && !btnOpenEmailHistoryFromModal.dataset.bound) {
        btnOpenEmailHistoryFromModal.dataset.bound = 'true';
        btnOpenEmailHistoryFromModal.addEventListener('click', () => {
            const cid = currentEmailTargetClient ? currentEmailTargetClient.id : null;
            openEmailHistoryModal(cid);
        });
    }

    if (btnCloseEmailHistoryX && !btnCloseEmailHistoryX.dataset.bound) {
        btnCloseEmailHistoryX.dataset.bound = 'true';
        btnCloseEmailHistoryX.addEventListener('click', closeEmailHistoryModal);
    }

    if (btnCloseEmailHistoryBottom && !btnCloseEmailHistoryBottom.dataset.bound) {
        btnCloseEmailHistoryBottom.dataset.bound = 'true';
        btnCloseEmailHistoryBottom.addEventListener('click', closeEmailHistoryModal);
    }

    if (btnRefreshEmailHistory && !btnRefreshEmailHistory.dataset.bound) {
        btnRefreshEmailHistory.dataset.bound = 'true';
        btnRefreshEmailHistory.addEventListener('click', () => loadEmailHistory());
    }

    if (emailHistoryOverlay && !emailHistoryOverlay.dataset.bound) {
        emailHistoryOverlay.dataset.bound = 'true';
        emailHistoryOverlay.addEventListener('click', (e) => {
            if (e.target === emailHistoryOverlay) closeEmailHistoryModal();
        });
    }

    if (emailHistoryClientFilter && !emailHistoryClientFilter.dataset.bound) {
        emailHistoryClientFilter.dataset.bound = 'true';
        emailHistoryClientFilter.addEventListener('change', () => loadEmailHistory());
    }

    if (emailHistorySearchInput && !emailHistorySearchInput.dataset.bound) {
        emailHistorySearchInput.dataset.bound = 'true';
        let searchTimer = null;
        emailHistorySearchInput.addEventListener('input', () => {
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => {
                loadEmailHistory();
            }, 300);
        });
    }

    setupEmailAttachmentHandlers();
}

async function loadClientsDirectory() {
    try {
        const res = await fetch(`${API_BASE}/clients/directory`, {
            headers: getAuthHeaders()
        });
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) {
                clientsDirectoryData = data;
                localStorage.setItem('hipha_clients_directory_cache', JSON.stringify(clientsDirectoryData));
            }
        } else {
            console.warn("No se pudo cargar directorio de clientes desde API, recurriendo a cache local");
            const cached = localStorage.getItem('hipha_clients_directory_cache');
            if (cached) clientsDirectoryData = JSON.parse(cached);
        }
    } catch (err) {
        console.warn("Error de conexión al cargar directorio de clientes:", err);
        const cached = localStorage.getItem('hipha_clients_directory_cache');
        if (cached) {
            try { clientsDirectoryData = JSON.parse(cached); } catch(e) {}
        }
    }

    syncAllClientsDropdowns();
    renderClientsDirectory();
}

function getNextCutoffInfo(billingDay, billingPeriod = 'monthly', startDateStr = null) {
    const day = parseInt(billingDay);
    if (!day || day < 1 || day > 31) {
        return { label: 'Sin corte fijo', daysUntil: 999, class: 'cutoff-normal', subtext: '' };
    }
    const now = new Date();
    
    // Modalidad Anual: Cálculo basado en aniversario de renovación
    if (billingPeriod === 'annual') {
        let renewalDate;
        if (startDateStr && startDateStr.includes('-')) {
            const parts = startDateStr.split('-');
            const sMonth = parseInt(parts[1]) - 1;
            const sDay = parseInt(parts[2]) || day;
            const curYear = now.getFullYear();
            renewalDate = new Date(curYear, sMonth, sDay);
            if (renewalDate < now) {
                renewalDate = new Date(curYear + 1, sMonth, sDay);
            }
        } else {
            const curYear = now.getFullYear();
            renewalDate = new Date(curYear, now.getMonth(), day);
            if (renewalDate < now) {
                renewalDate = new Date(curYear + 1, now.getMonth(), day);
            }
        }
        
        const diffMs = renewalDate.getTime() - now.getTime();
        const daysUntil = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        const formattedRenewal = `${renewalDate.getDate()}/${renewalDate.getMonth() + 1}/${renewalDate.getFullYear()}`;
        
        if (daysUntil <= 7) {
            return {
                label: `🗓️ Renueva: ${formattedRenewal}`,
                daysUntil,
                class: 'cutoff-urgent',
                subtext: daysUntil === 0 ? '¡Corte Anual Hoy!' : `¡Renovación en ${daysUntil} días!`
            };
        } else if (daysUntil <= 30) {
            return {
                label: `🗓️ Renueva: ${formattedRenewal}`,
                daysUntil,
                class: 'cutoff-soon',
                subtext: `En ${daysUntil} días (Corte Anual)`
            };
        } else {
            return {
                label: `🗓️ Renueva: ${formattedRenewal}`,
                daysUntil,
                class: 'cutoff-normal',
                subtext: `En ~${Math.round(daysUntil / 30)} meses`
            };
        }
    }

    // Modalidad Mensual recurrente
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    const curDate = now.getDate();

    if (day === curDate) {
        return {
            label: `Día ${day}`,
            daysUntil: 0,
            class: 'cutoff-urgent',
            subtext: '¡Corte Hoy! (Cobro por adelantado)'
        };
    }

    let nextCutoff;
    if (day > curDate) {
        nextCutoff = new Date(curYear, curMonth, day);
    } else {
        nextCutoff = new Date(curYear, curMonth + 1, day);
    }

    const diffMs = nextCutoff.getTime() - now.getTime();
    const daysUntil = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (daysUntil <= 3) {
        return {
            label: `Día ${day}`,
            daysUntil,
            class: 'cutoff-urgent',
            subtext: `En ${daysUntil} ${daysUntil === 1 ? 'día' : 'días'} (¡Renovación!)`
        };
    } else if (daysUntil <= 7) {
        return {
            label: `Día ${day}`,
            daysUntil,
            class: 'cutoff-soon',
            subtext: `En ${daysUntil} días (Próximo)`
        };
    } else {
        return {
            label: `Día ${day}`,
            daysUntil,
            class: 'cutoff-normal',
            subtext: `Cada día ${day} del mes`
        };
    }
}

function getServiceTypeBadge(type) {
    switch (type) {
        case 'design_subscription':
        case 'design':
            return '<span class="badge-service design_subscription">🎨 Diseño / Suscripción</span>';
        case 'web_subscription':
        case 'web_ads':
        case 'web_design':
            return '<span class="badge-service web_subscription">🌐 Web / Suscripción</span>';
        case 'marketing_subscription':
        case 'consulting':
        case 'seo_ads':
            return '<span class="badge-service marketing_subscription">📈 Marketing / Suscripción</span>';
        case 'single_service':
        case 'integral':
        case 'one_time':
        case 'other':
            return '<span class="badge-service single_service">⚡ Otro / Servicio individual</span>';
        default:
            return `<span class="badge-service single_service">${escapeHtml(type || 'Servicio')}</span>`;
    }
}

function formatClientTenure(startDateStr) {
    if (!startDateStr) return '<span style="color:var(--text-muted)">--</span>';
    try {
        const parts = startDateStr.split('-');
        if (parts.length === 3) {
            const start = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
            const now = new Date();
            const monthsDiff = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
            const formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
            if (monthsDiff >= 12) {
                const years = Math.floor(monthsDiff / 12);
                const rem = monthsDiff % 12;
                const tenure = rem > 0 ? `${years}a ${rem}m` : `${years} ${years === 1 ? 'año' : 'años'}`;
                return `<span style="font-weight:600; color:var(--text-main);">${formattedDate}</span><div style="font-size:0.72rem; color:var(--text-muted);">${tenure} con Hipha</div>`;
            } else if (monthsDiff > 0) {
                return `<span style="font-weight:600; color:var(--text-main);">${formattedDate}</span><div style="font-size:0.72rem; color:var(--text-muted);">${monthsDiff} ${monthsDiff === 1 ? 'mes' : 'meses'} con Hipha</div>`;
            } else {
                return `<span style="font-weight:600; color:var(--text-main);">${formattedDate}</span><div style="font-size:0.72rem; color:#34d399;">Nuevo ingreso</div>`;
            }
        }
    } catch (e) {}
    return `<span>${escapeHtml(startDateStr)}</span>`;
}

function formatCurrencyMXN(amount) {
    const val = parseFloat(amount) || 0;
    const hasDecimals = (val % 1 !== 0);
    return `$${val.toLocaleString('es-MX', { minimumFractionDigits: hasDecimals ? 2 : 0, maximumFractionDigits: 2 })} MXN`;
}

function renderClientsDirectory() {
    const container = document.getElementById('clientsTableContainer');
    if (!container) return;

    // Calcular KPIs
    let activeCount = 0;
    let totalMrr = 0.0;
    let totalMonthlyIva = 0.0;
    let upcomingCutoffs = 0;

    clientsDirectoryData.forEach(c => {
        const isActive = (c.status || 'active') === 'active';
        if (isActive) {
            activeCount++;
            const fee = parseFloat(c.monthly_fee) || 0;
            // Prorrateo si es anual para MRR exacto
            const monthlyEquivalent = (c.billing_period === 'annual') ? (fee / 12.0) : fee;
            totalMrr += monthlyEquivalent;

            // Acumulado de IVA en facturas del mes
            if (c.requires_invoice) {
                totalMonthlyIva += (monthlyEquivalent * 0.16);
            }

            const cutInfo = getNextCutoffInfo(c.billing_day, c.billing_period, c.start_date);
            if (cutInfo.daysUntil <= 7) {
                upcomingCutoffs++;
            }
        }
    });

    // Actualizar tarjetas de KPI
    const elKpiActive = document.getElementById('kpiActiveClientsCount');
    const elKpiMrr = document.getElementById('kpiTotalMrr');
    const elKpiCutoffs = document.getElementById('kpiUpcomingCutoffsCount');
    const elKpiIvaBadge = document.getElementById('kpiTotalIvaBadge');
    const elKpiIvaSub = document.getElementById('kpiTotalIvaSub');
    const elKpiTotalWithIva = document.getElementById('kpiTotalWithIva');
    const elKpiDesign = document.getElementById('kpiDesignOnlyCount');

    if (elKpiActive) elKpiActive.textContent = activeCount;
    if (elKpiMrr) elKpiMrr.textContent = formatCurrencyMXN(totalMrr);
    if (elKpiIvaBadge) elKpiIvaBadge.textContent = `+${formatCurrencyMXN(totalMonthlyIva)} IVA`;
    if (elKpiIvaSub) elKpiIvaSub.textContent = `(+${formatCurrencyMXN(totalMonthlyIva)} IVA)`;
    if (elKpiTotalWithIva) elKpiTotalWithIva.textContent = `Facturado total estimado: ${formatCurrencyMXN(totalMrr + totalMonthlyIva)}`;
    if (elKpiCutoffs) elKpiCutoffs.textContent = upcomingCutoffs;
    if (elKpiDesign) elKpiDesign.textContent = 0;

    // Filtrar lista
    const filtered = clientsDirectoryData.filter(c => {
        // Filtro por estatus
        if (clientStatusFilter !== 'all' && (c.status || 'active') !== clientStatusFilter) {
            return false;
        }
        // Filtro por servicio con homologación
        if (clientServiceFilter !== 'all') {
            const rawType = c.service_type || 'design_subscription';
            let normType = rawType;
            if (rawType === 'design') normType = 'design_subscription';
            else if (rawType === 'web_ads' || rawType === 'web_design') normType = 'web_subscription';
            else if (rawType === 'consulting' || rawType === 'seo_ads') normType = 'marketing_subscription';
            else if (rawType === 'integral' || rawType === 'one_time') normType = 'single_service';
            
            if (normType !== clientServiceFilter) return false;
        }
        // Filtro por modalidad de pago (Mensual vs Anual)
        if (clientPeriodFilter !== 'all') {
            const period = c.billing_period || 'monthly';
            if (period !== clientPeriodFilter) return false;
        }
        // Filtro por facturación (Con Factura vs Sin Factura)
        if (clientInvoiceFilter !== 'all') {
            const hasInvoice = Boolean(c.requires_invoice);
            if (clientInvoiceFilter === 'invoice' && !hasInvoice) return false;
            if (clientInvoiceFilter === 'no_invoice' && hasInvoice) return false;
        }
        // Búsqueda en texto
        if (clientSearchTerm) {
            const matchName = (c.name || '').toLowerCase().includes(clientSearchTerm);
            const matchContact = (c.contact_name || '').toLowerCase().includes(clientSearchTerm);
            const matchEmail = (c.contact_email || '').toLowerCase().includes(clientSearchTerm);
            const matchPhone = (c.contact_phone || '').toLowerCase().includes(clientSearchTerm);
            if (!matchName && !matchContact && !matchEmail && !matchPhone) {
                return false;
            }
        }
        return true;
    });

    if (filtered.length === 0) {
        container.innerHTML = `
            <div style="padding: 3rem 1.5rem; text-align: center; color: var(--text-muted);">
                <div style="font-size: 2.2rem; margin-bottom: 0.75rem;">👥</div>
                <h3 style="color: var(--text-main); font-size: 1.15rem; margin-bottom: 0.5rem;">No se encontraron clientes</h3>
                <p style="font-size: 0.85rem; max-width: 420px; margin: 0 auto 1.25rem auto;">
                    ${clientSearchTerm || clientStatusFilter !== 'all' || clientServiceFilter !== 'all' || clientPeriodFilter !== 'all' || clientInvoiceFilter !== 'all'
                        ? 'No hay registros que coincidan con los filtros aplicados. Intenta modificar los criterios de búsqueda.' 
                        : 'Aún no tienes clientes registrados en este módulo. Da de alta tu primer cliente para comenzar a dar seguimiento a sus fechas de corte y entregas.'}
                </p>
                <button type="button" class="btn-sync" onclick="openClientModal()" style="margin: 0 auto; display: inline-flex;">
                    + Alta de Cliente
                </button>
            </div>
        `;
        return;
    }

    const rowsHtml = filtered.map(c => {
        const cutInfo = getNextCutoffInfo(c.billing_day, c.billing_period, c.start_date);
        const serviceBadge = getServiceTypeBadge(c.service_type);
        const feeVal = parseFloat(c.monthly_fee) || 0;
        const feeColor = (c.status || 'active') === 'active' ? '#34d399' : 'var(--text-muted)';
        const isAnnual = (c.billing_period === 'annual');

        const reqInvoice = Boolean(c.requires_invoice);
        const applyRet = Boolean(c.apply_tax_retention);
        const retRate = parseFloat(c.tax_retention_rate != null ? c.tax_retention_rate : 1.25) || 1.25;

        // Cálculos fiscales
        let ivaAmt = 0;
        let isrAmt = 0;
        let totalAmt = feeVal;
        if (reqInvoice) {
            ivaAmt = feeVal * 0.16;
            if (applyRet) {
                isrAmt = feeVal * (retRate / 100.0);
            }
            totalAmt = feeVal + ivaAmt - isrAmt;
        }

        let invoiceBadgeHtml = '';
        if (reqInvoice) {
            if (applyRet) {
                invoiceBadgeHtml = `<span class="badge-invoice invoice-pm" title="Factura con retención ISR (-${retRate}%) para Persona Moral">📄 Factura PM (-${retRate}%)</span>`;
            } else {
                invoiceBadgeHtml = `<span class="badge-invoice invoice-yes" title="Requiere factura fiscal (+16% IVA)">📄 Factura (+16% IVA)</span>`;
            }
        } else {
            invoiceBadgeHtml = `<span class="badge-invoice invoice-no" title="Sin requerimiento de factura fiscal">🚫 Sin factura</span>`;
        }

        let feeDisplayHtml = '';
        if (isAnnual) {
            const monthlyEquiv = Math.round(feeVal / 12);
            const totalDisplay = reqInvoice ? ` <span style="font-size:0.75rem; color:#34d399; font-weight:600;" title="Total a transferir con impuestos">(${formatCurrencyMXN(totalAmt)} total)</span>` : '';
            feeDisplayHtml = `
                <div>
                    <strong style="color:${feeColor}; font-size:0.95rem;">${formatCurrencyMXN(feeVal)}</strong>
                    <span style="font-size:0.75rem; color:var(--text-muted);">/ año</span>${totalDisplay}
                </div>
                <div style="display:flex; align-items:center; gap:0.35rem; margin-top:3px; flex-wrap:wrap;">
                    <span class="badge-period annual">🗓️ Anual</span>
                    <span style="font-size:0.7rem; color:var(--text-muted);">~$${monthlyEquiv.toLocaleString('es-MX')}/mes</span>
                    ${invoiceBadgeHtml}
                </div>
            `;
        } else {
            const totalDisplay = reqInvoice ? ` <span style="font-size:0.75rem; color:#34d399; font-weight:600;" title="Total mensual a transferir con impuestos">(${formatCurrencyMXN(totalAmt)} total)</span>` : '';
            feeDisplayHtml = `
                <div>
                    <strong style="color:${feeColor}; font-size:0.95rem;">${formatCurrencyMXN(feeVal)}</strong>
                    <span style="font-size:0.75rem; color:var(--text-muted);">/ mes</span>${totalDisplay}
                </div>
                <div style="display:flex; align-items:center; gap:0.35rem; margin-top:3px; flex-wrap:wrap;">
                    <span class="badge-period monthly">📅 Mensual</span>
                    ${invoiceBadgeHtml}
                </div>
            `;
        }

        let statusClass = 'active';
        let statusLabel = 'Activo';
        if (c.status === 'paused') {
            statusClass = 'paused';
            statusLabel = 'Pausado';
        } else if (c.status === 'inactive') {
            statusClass = 'inactive';
            statusLabel = 'Inactivo';
        }

        // Enlace WhatsApp si hay teléfono
        let phoneHtml = `<span style="color:var(--text-muted); font-size:0.75rem;">Sin teléfono</span>`;
        if (c.contact_phone) {
            const cleanPhone = c.contact_phone.replace(/\D/g, '');
            const waPhone = cleanPhone.startsWith('52') ? cleanPhone : (cleanPhone.length === 10 ? '52' + cleanPhone : cleanPhone);
            phoneHtml = `
                <a href="https://wa.me/${waPhone}" target="_blank" rel="noopener noreferrer" class="btn-action-icon action-whatsapp" title="Escribir por WhatsApp (${escapeHtml(c.contact_phone)})">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                </a>
            `;
        }

        // Correo
        let emailHtml = `<span style="color:var(--text-muted); font-size:0.75rem;">Sin correo</span>`;
        if (c.contact_email) {
            emailHtml = `
                <div style="display:inline-flex; align-items:center; gap:0.25rem;">
                    <button type="button" class="btn-action-icon action-email" onclick="openSendAgencyEmailModal('${escapeHtml(c.contact_email)}', '${escapeHtml(c.name)}')" title="Redactar correo a ${escapeHtml(c.contact_email)} desde hola@hipha.mx">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                    </button>
                    <button type="button" class="btn-action-icon action-history" onclick="openEmailHistoryModal(${c.id})" title="Ver bitácora de correos de ${escapeHtml(c.name)}" style="font-size:0.75rem; padding:0.2rem 0.35rem; display:inline-flex; align-items:center; justify-content:center; border:1px solid rgba(148, 163, 184, 0.2); border-radius:4px; background:rgba(255,255,255,0.04); cursor:pointer;">
                        📜
                    </button>
                </div>
            `;
        }

        // Web Link
        let webLink = '';
        if (c.website_url) {
            const href = c.website_url.startsWith('http') ? c.website_url : `https://${c.website_url}`;
            webLink = `
                <a href="${href}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-cyan); display:inline-flex; align-items:center; margin-left:4px;" title="Visitar sitio web">
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                </a>
            `;
        }

        const inWorkflow = Boolean(c.in_workflow);
        const designHours = parseFloat(c.monthly_design_hours) || 0;
        const agendaToggleHtml = `
            <div style="display:flex; flex-direction:column; align-items:center; gap:0.25rem;">
                <label class="switch-agenda-toggle" title="${inWorkflow ? 'Activo en Agenda (Clic para retirar)' : 'Inactivo en Agenda (Clic para activar)'}">
                    <input type="checkbox" ${inWorkflow ? 'checked' : ''} onchange="handleToggleClientWorkflow(${c.id}, this.checked, '${escapeHtml(c.name)}')">
                    <span class="slider-agenda-round"></span>
                </label>
                <span class="badge-agenda-status ${inWorkflow ? 'active' : 'inactive'}">
                    ${inWorkflow ? 'En Agenda' : 'No en Agenda'}
                </span>
                ${designHours > 0 ? `<span style="font-size:0.68rem; color:var(--accent-cyan); font-weight:600;" title="Bolsa mensual asignada">${designHours}h/mes</span>` : ''}
            </div>
        `;

        return `
            <tr>
                <td>
                    <div style="display:flex; align-items:center; gap:0.25rem;">
                        <strong style="color:var(--text-main); font-size:0.95rem;">${escapeHtml(c.name)}</strong>
                        ${webLink}
                    </div>
                    ${c.contact_name ? `<div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">👤 ${escapeHtml(c.contact_name)}</div>` : ''}
                    ${c.notes ? `<div style="font-size:0.72rem; color:var(--text-muted); margin-top:3px; max-width:260px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(c.notes)}">📝 ${escapeHtml(c.notes)}</div>` : ''}
                </td>
                <td>
                    ${serviceBadge}
                </td>
                <td>
                    <div class="badge-cutoff ${cutInfo.class}">
                        <span>${cutInfo.label}</span>
                        ${cutInfo.subtext ? `<span class="cutoff-subtext">${cutInfo.subtext}</span>` : ''}
                    </div>
                    <div style="font-size:0.68rem; color:var(--text-muted); margin-top:3px;">${isAnnual ? 'Renovación anual' : 'Mes por adelantado'}</div>
                </td>
                <td>
                    ${feeDisplayHtml}
                </td>
                <td style="text-align:center;">
                    ${agendaToggleHtml}
                </td>
                <td>
                    <span class="badge-client-status ${statusClass}">
                        ${statusLabel}
                    </span>
                </td>
                <td>
                    <div class="client-actions-cell">
                        ${emailHtml}
                        ${phoneHtml}
                        <button type="button" class="btn-action-icon" onclick="openClientModal(${c.id})" title="Editar datos del cliente">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                        </button>
                        <button type="button" class="btn-action-icon action-delete" onclick="handleDeleteClient(${c.id})" title="Eliminar cliente">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    container.innerHTML = `
        <table class="clients-table">
            <thead>
                <tr>
                    <th>Cliente / Marca</th>
                    <th>Servicio</th>
                    <th>Fecha de Corte / Renovación</th>
                    <th>Inversión & Modalidad</th>
                    <th style="text-align:center;">🗓️ En Agenda</th>
                    <th>Estatus</th>
                    <th style="text-align:center;">Acciones</th>
                </tr>
            </thead>
            <tbody>
                ${rowsHtml}
            </tbody>
        </table>
    `;
}

async function handleToggleClientWorkflow(clientId, isChecked, clientName = '') {
    const client = clientsDirectoryData.find(c => String(c.id) === String(clientId));
    if (client) {
        client.in_workflow = isChecked;
    }
    syncAllClientsDropdowns();
    renderClientsDirectory();

    try {
        const res = await fetch(`${API_BASE}/clients/directory/${clientId}/toggle-workflow`, {
            method: 'PATCH',
            headers: getAuthHeaders()
        });
        if (res.ok) {
            const updated = await res.json();
            if (client) {
                client.in_workflow = updated.in_workflow;
                client.monthly_design_hours = updated.monthly_design_hours;
            }
            localStorage.setItem('hipha_clients_directory_cache', JSON.stringify(clientsDirectoryData));
            syncAllClientsDropdowns();
            renderClientsDirectory();
            showDashboardToast(`🗓️ <strong>${escapeHtml(clientName || (client ? client.name : 'Cliente'))}</strong>: ${updated.in_workflow ? 'activado en la Agenda' : 'retirado de la Agenda'}`);
        } else {
            // Fallback con PUT
            const putRes = await fetch(`${API_BASE}/clients/directory/${clientId}`, {
                method: 'PUT',
                headers: {
                    ...getAuthHeaders(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ in_workflow: isChecked })
            });
            if (putRes.ok) {
                const updated = await putRes.json();
                if (client) client.in_workflow = updated.in_workflow;
                localStorage.setItem('hipha_clients_directory_cache', JSON.stringify(clientsDirectoryData));
                syncAllClientsDropdowns();
                renderClientsDirectory();
                showDashboardToast(`🗓️ <strong>${escapeHtml(clientName || (client ? client.name : 'Cliente'))}</strong>: ${updated.in_workflow ? 'activado en la Agenda' : 'retirado de la Agenda'}`);
            } else {
                throw new Error("Error en servidor");
            }
        }
    } catch (err) {
        console.error("Error al actualizar estatus de agenda del cliente:", err);
        if (client) {
            client.in_workflow = !isChecked;
        }
        syncAllClientsDropdowns();
        renderClientsDirectory();
        showDashboardToast(`❌ Error al actualizar ${escapeHtml(clientName)} en la Agenda`, 'error');
    }
}

function showDashboardToast(message, type = 'success') {
    let container = document.getElementById('dashboardToastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'dashboardToastContainer';
        container.style.cssText = 'position:fixed; bottom:24px; right:24px; z-index:99999; display:flex; flex-direction:column; gap:8px; pointer-events:none;';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    const isError = (type === 'error');
    toast.style.cssText = `
        background: ${isError ? 'rgba(239, 68, 68, 0.95)' : 'rgba(16, 24, 39, 0.95)'};
        color: #fff;
        border: 1px solid ${isError ? '#f87171' : 'rgba(6, 182, 212, 0.4)'};
        padding: 0.65rem 1.1rem;
        border-radius: 8px;
        font-size: 0.85rem;
        font-weight: 500;
        box-shadow: 0 10px 25px rgba(0,0,0,0.4);
        display: flex;
        align-items: center;
        gap: 0.5rem;
        transform: translateY(10px);
        opacity: 0;
        transition: all 0.25s ease;
        pointer-events: auto;
    `;
    toast.innerHTML = message;
    container.appendChild(toast);
    requestAnimationFrame(() => {
        toast.style.transform = 'translateY(0)';
        toast.style.opacity = '1';
    });
    setTimeout(() => {
        toast.style.transform = 'translateY(10px)';
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 250);
    }, 3200);
}

function openClientModal(clientId = null) {
    const modal = document.getElementById('clientModal');
    const heading = document.getElementById('modalClientHeading');
    const btnDelete = document.getElementById('btnDeleteClient');

    const inputId = document.getElementById('clientInputId');
    const inputName = document.getElementById('clientInputName');
    const inputContact = document.getElementById('clientInputContactName');
    const inputEmail = document.getElementById('clientInputContactEmail');
    const inputPhone = document.getElementById('clientInputContactPhone');
    const selectService = document.getElementById('clientInputServiceType');
    const selectPeriod = document.getElementById('clientInputBillingPeriod');
    const inputBilling = document.getElementById('clientInputBillingDay');
    const inputFee = document.getElementById('clientInputMonthlyFee');
    const inputStart = document.getElementById('clientInputStartDate');
    const selectStatus = document.getElementById('clientInputStatus');
    const inputWeb = document.getElementById('clientInputWebsite');
    const inputNotes = document.getElementById('clientInputNotes');

    if (clientId) {
        const client = clientsDirectoryData.find(c => String(c.id) === String(clientId));
        if (client) {
            heading.textContent = `Editar Cliente: ${client.name}`;
            inputId.value = String(client.id);
            inputName.value = client.name || '';
            inputContact.value = client.contact_name || '';
            inputEmail.value = client.contact_email || '';
            inputPhone.value = client.contact_phone || '';
            
            // Homologación de servicio
            let sType = client.service_type || 'design_subscription';
            if (sType === 'design') sType = 'design_subscription';
            else if (sType === 'web_ads' || sType === 'web_design') sType = 'web_subscription';
            else if (sType === 'consulting' || sType === 'seo_ads') sType = 'marketing_subscription';
            else if (sType === 'integral' || sType === 'one_time') sType = 'single_service';
            selectService.value = sType;

            if (selectPeriod) selectPeriod.value = client.billing_period || 'monthly';
            inputBilling.value = client.billing_day || 1;
            inputFee.value = client.monthly_fee || 0;
            inputStart.value = client.start_date || '';
            selectStatus.value = client.status || 'active';
            inputWeb.value = client.website_url || '';
            inputNotes.value = client.notes || '';

            // Configuración fiscal e ISR
            const reqInvoice = Boolean(client.requires_invoice);
            setClientInvoiceRequired(reqInvoice);
            const chkRetention = document.getElementById('clientInputApplyTaxRetention');
            const inputRate = document.getElementById('clientInputTaxRetentionRate');
            const wrapper = document.getElementById('retentionRateWrapper');
            if (chkRetention) chkRetention.checked = Boolean(client.apply_tax_retention);
            if (inputRate) inputRate.value = client.tax_retention_rate != null ? client.tax_retention_rate : 1.25;
            if (wrapper) {
                if (client.apply_tax_retention) wrapper.classList.remove('hidden');
                else wrapper.classList.add('hidden');
            }

            // Activación en Agenda de Proyectos y cupo de horas
            const chkInWorkflow = document.getElementById('clientInputInWorkflow');
            const inputDesignHours = document.getElementById('clientInputDesignHours');
            if (chkInWorkflow) chkInWorkflow.checked = Boolean(client.in_workflow);
            if (inputDesignHours) inputDesignHours.value = client.monthly_design_hours != null ? client.monthly_design_hours : 0;

            if (btnDelete) btnDelete.classList.remove('hidden');
        }
    } else {
        heading.textContent = "+ Alta de Cliente";
        inputId.value = '';
        inputName.value = '';
        inputContact.value = '';
        inputEmail.value = '';
        inputPhone.value = '';
        selectService.value = 'design_subscription';
        if (selectPeriod) selectPeriod.value = 'monthly';
        inputBilling.value = 1;
        inputFee.value = '';
        inputStart.value = new Date().toISOString().split('T')[0];
        selectStatus.value = 'active';
        inputWeb.value = '';
        inputNotes.value = '';

        // Reset Agenda
        const chkInWorkflow = document.getElementById('clientInputInWorkflow');
        const inputDesignHours = document.getElementById('clientInputDesignHours');
        if (chkInWorkflow) chkInWorkflow.checked = false;
        if (inputDesignHours) inputDesignHours.value = 0;

        // Reset fiscal
        setClientInvoiceRequired(false);
        const chkRetention = document.getElementById('clientInputApplyTaxRetention');
        const inputRate = document.getElementById('clientInputTaxRetentionRate');
        const wrapper = document.getElementById('retentionRateWrapper');
        if (chkRetention) chkRetention.checked = false;
        if (inputRate) inputRate.value = 1.25;
        if (wrapper) wrapper.classList.add('hidden');

        if (btnDelete) btnDelete.classList.add('hidden');
    }

    updateClientModalBillingLabels();
    updateClientTaxBreakdown();
    if (modal) modal.classList.remove('hidden');
}

function closeClientModal() {
    const modal = document.getElementById('clientModal');
    if (modal) modal.classList.add('hidden');
}

async function handleSaveClient(e) {
    e.preventDefault();
    const id = document.getElementById('clientInputId').value;
    const name = (document.getElementById('clientInputName').value || '').trim();
    const contact_name = (document.getElementById('clientInputContactName').value || '').trim();
    const contact_email = (document.getElementById('clientInputContactEmail').value || '').trim();
    const contact_phone = (document.getElementById('clientInputContactPhone').value || '').trim();
    const service_type = document.getElementById('clientInputServiceType').value || 'design_subscription';
    const billing_period = document.getElementById('clientInputBillingPeriod') ? document.getElementById('clientInputBillingPeriod').value : 'monthly';
    const billing_day = parseInt(document.getElementById('clientInputBillingDay').value) || 1;
    const monthly_fee = parseFloat(document.getElementById('clientInputMonthlyFee').value) || 0.0;
    const requires_invoice = document.getElementById('clientInputRequiresInvoice') ? document.getElementById('clientInputRequiresInvoice').value === 'true' : false;
    const apply_tax_retention = document.getElementById('clientInputApplyTaxRetention') ? document.getElementById('clientInputApplyTaxRetention').checked : false;
    const tax_retention_rate = parseFloat(document.getElementById('clientInputTaxRetentionRate') ? document.getElementById('clientInputTaxRetentionRate').value : 1.25) || 1.25;
    const start_date = document.getElementById('clientInputStartDate').value || null;
    const status = document.getElementById('clientInputStatus').value || 'active';
    const in_workflow = document.getElementById('clientInputInWorkflow') ? document.getElementById('clientInputInWorkflow').checked : false;
    const monthly_design_hours = parseFloat(document.getElementById('clientInputDesignHours') ? document.getElementById('clientInputDesignHours').value : 0) || 0.0;
    const website_url = (document.getElementById('clientInputWebsite').value || '').trim();
    const notes = (document.getElementById('clientInputNotes').value || '').trim();

    if (!name) {
        alert("Por favor ingresa el nombre de la empresa o cliente.");
        return;
    }

    const payload = {
        name,
        contact_name: contact_name || null,
        contact_email: contact_email || null,
        contact_phone: contact_phone || null,
        service_type,
        billing_period,
        billing_day,
        monthly_fee,
        requires_invoice,
        apply_tax_retention,
        tax_retention_rate,
        start_date: start_date || null,
        status,
        in_workflow,
        monthly_design_hours,
        website_url: website_url || null,
        notes: notes || null
    };

    const btnSubmit = document.getElementById('btnSaveClientSubmit');
    if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.textContent = "Guardando...";
    }

    try {
        let url = `${API_BASE}/clients/directory`;
        let method = 'POST';
        if (id) {
            url = `${API_BASE}/clients/directory/${id}`;
            method = 'PUT';
        }

        const response = await fetch(url, {
            method,
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            closeClientModal();
            await loadClientsDirectory();
        } else {
            const errData = await response.json().catch(() => ({}));
            alert(errData.detail || "Error al guardar el cliente.");
        }
    } catch (err) {
        console.error("Error al guardar cliente:", err);
        // Fallback local en caso de desconexión
        if (id) {
            const idx = clientsDirectoryData.findIndex(c => String(c.id) === String(id));
            if (idx !== -1) {
                clientsDirectoryData[idx] = { ...clientsDirectoryData[idx], ...payload, updated_at: new Date().toISOString() };
            }
        } else {
            const newClient = {
                id: Date.now(),
                ...payload,
                created_at: new Date().toISOString()
            };
            clientsDirectoryData.unshift(newClient);
        }
        localStorage.setItem('hipha_clients_directory_cache', JSON.stringify(clientsDirectoryData));
        syncAllClientsDropdowns();
        renderClientsDirectory();
        closeClientModal();
    } finally {
        if (btnSubmit) {
            btnSubmit.disabled = false;
            btnSubmit.textContent = "Guardar Cliente";
        }
    }
}

async function handleDeleteClient(clientId) {
    const client = clientsDirectoryData.find(c => String(c.id) === String(clientId));
    const clientName = client ? client.name : 'este cliente';
    if (!confirm(`¿Estás seguro de que deseas eliminar permanentemente a "${clientName}" del directorio de la agencia?`)) {
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/clients/directory/${clientId}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });
        if (response.ok) {
            closeClientModal();
            await loadClientsDirectory();
        } else {
            const errData = await response.json().catch(() => ({}));
            alert(errData.detail || "No se pudo eliminar el cliente.");
        }
    } catch (err) {
        console.error("Error eliminando cliente:", err);
        clientsDirectoryData = clientsDirectoryData.filter(c => String(c.id) !== String(clientId));
        localStorage.setItem('hipha_clients_directory_cache', JSON.stringify(clientsDirectoryData));
        syncAllClientsDropdowns();
        renderClientsDirectory();
        closeClientModal();
    }
}

function openSendAgencyEmailModal(clientEmail = '', clientName = '', templateType = null) {
    const modal = document.getElementById('sendAgencyEmailModal');
    const inputTo = document.getElementById('emailInputTo');
    const inputClient = document.getElementById('emailInputClientName');
    const inputSubject = document.getElementById('emailInputSubject');
    const inputBody = document.getElementById('emailInputBody');
    const feedback = document.getElementById('emailSendingFeedback');
    const cfdiAlert = document.getElementById('cfdiReminderAlert');

    if (feedback) feedback.classList.add('hidden');

    currentEmailAttachments = [];
    renderEmailAttachmentList();

    currentEmailTargetClient = clientsDirectoryData.find(c => 
        (clientEmail && (c.contact_email || '').toLowerCase() === clientEmail.toLowerCase()) ||
        (clientName && (c.name || '').toLowerCase() === clientName.toLowerCase())
    ) || null;

    if (inputTo) inputTo.value = clientEmail || (currentEmailTargetClient ? currentEmailTargetClient.contact_email || '' : '');
    if (inputClient) inputClient.value = clientName || (currentEmailTargetClient ? currentEmailTargetClient.name || '' : '');

    if (templateType) {
        applyEmailTemplate(templateType);
    } else {
        if (inputSubject) inputSubject.value = '';
        if (inputBody) inputBody.value = '';
        if (cfdiAlert) cfdiAlert.classList.add('hidden');
    }

    if (modal) modal.classList.remove('hidden');
}

function closeSendAgencyEmailModal() {
    const modal = document.getElementById('sendAgencyEmailModal');
    if (modal) modal.classList.add('hidden');
    currentEmailAttachments = [];
    renderEmailAttachmentList();
}

function getFormattedNextCutoffDate(client) {
    if (!client) return 'tu fecha de corte programada';
    const bDay = parseInt(client.billing_day) || 1;
    const isAnnual = client.billing_period === 'annual';
    const now = new Date();
    const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

    if (isAnnual && client.start_date) {
        try {
            const parts = client.start_date.split('-');
            const sMonth = parseInt(parts[1]) - 1;
            const sDay = parseInt(parts[2]);
            let renYear = now.getFullYear();
            let renDate = new Date(renYear, sMonth, sDay);
            if (renDate < now) renYear++;
            return `${sDay} de ${months[sMonth]} de ${renYear}`;
        } catch (e) {}
    }

    let targetMonth = now.getMonth();
    let targetYear = now.getFullYear();
    if (bDay < now.getDate()) {
        targetMonth++;
        if (targetMonth > 11) {
            targetMonth = 0;
            targetYear++;
        }
    }
    return `${bDay} de ${months[targetMonth]}`;
}

function getClientServiceDescription(client) {
    if (!client || !client.service_type) return 'servicio';
    const st = client.service_type;
    if (st.includes('design')) return 'suscripción de diseño';
    if (st.includes('web')) return client.billing_period === 'annual' ? 'renovación anual web' : 'suscripción web';
    if (st.includes('marketing') || st.includes('ads') || st.includes('seo')) return 'suscripción de marketing';
    return 'servicio contratado';
}

function applyEmailTemplate(type) {
    const inputTo = document.getElementById('emailInputTo');
    const inputClient = document.getElementById('emailInputClientName');
    const inputSubject = document.getElementById('emailInputSubject');
    const inputBody = document.getElementById('emailInputBody');
    const cfdiAlert = document.getElementById('cfdiReminderAlert');

    if (cfdiAlert) {
        if (type === 'payment_success' || type === 'payment_thanks') {
            cfdiAlert.classList.remove('hidden');
        } else {
            cfdiAlert.classList.add('hidden');
        }
    }

    const clientName = (inputClient && inputClient.value) ? inputClient.value.trim() : (currentEmailTargetClient ? currentEmailTargetClient.name : 'Cliente');
    const client = currentEmailTargetClient || clientsDirectoryData.find(c => (c.name || '').toLowerCase() === clientName.toLowerCase());
    const contactName = client ? (client.contact_name || client.name) : clientName;
    const feeStr = client && client.monthly_fee ? formatCurrencyMXN(client.monthly_fee) : '$6,500 MXN';

    if (type === 'billing') {
        const isAnnual = client && client.billing_period === 'annual';
        const reqInvoice = client && Boolean(client.requires_invoice);
        const applyRet = client && Boolean(client.apply_tax_retention);
        const retRate = (client && parseFloat(client.tax_retention_rate != null ? client.tax_retention_rate : 1.25)) || 1.25;
        const feeVal = (client && parseFloat(client.monthly_fee)) || 0;
        const cutoffDateStr = getFormattedNextCutoffDate(client);
        const serviceDesc = getClientServiceDescription(client);

        let fiscalText = '';
        let totalDisplay = feeStr;
        if (reqInvoice) {
            const ivaVal = Math.round(feeVal * 0.16 * 100) / 100;
            const isrVal = applyRet ? Math.round(feeVal * (retRate / 100.0) * 100) / 100 : 0;
            const totalVal = Math.round((feeVal + ivaVal - isrVal) * 100) / 100;
            totalDisplay = `${formatCurrencyMXN(totalVal)} MXN`;
            fiscalText = `\n\n• Desglose fiscal: Subtotal ${formatCurrencyMXN(feeVal)} + IVA (16%) ${formatCurrencyMXN(ivaVal)}${applyRet ? ` - Ret. ISR (${retRate}%) ${formatCurrencyMXN(isrVal)}` : ''} = Total: ${formatCurrencyMXN(totalVal)} MXN\n• Al confirmar tu transferencia, te compartiremos los archivos oficiales CFDI (XML y PDF).`;
        }

        if (inputSubject) inputSubject.value = `Aviso de renovación (${clientName}) • Hipha`;
        if (inputBody) {
            inputBody.value = 
`Hola ${contactName},

Esperamos que te encuentres muy bien. Te escribimos para recordarte que tu fecha de corte para ${clientName} es el ${cutoffDateStr}.
El monto correspondiente a tu ${serviceDesc} es de ${totalDisplay}.${fiscalText}`;
        }
    } else if (type === 'payment_success' || type === 'payment_thanks') {
        const isAnnual = client && client.billing_period === 'annual';
        const reqInvoice = client && Boolean(client.requires_invoice);

        let serviceTarget = `el web ${clientName}`;
        if (client && client.service_type) {
            const st = client.service_type;
            if (st.includes('design')) serviceTarget = `el diseño de ${clientName}`;
            else if (st.includes('marketing')) serviceTarget = `el marketing de ${clientName}`;
            else if (st.includes('web')) serviceTarget = `el web ${clientName}`;
            else serviceTarget = `los servicios de ${clientName}`;
        }

        const periodWord = isAnnual ? 'anual' : 'mensual';
        let invoiceAttachNote = '';
        if (reqInvoice) {
            invoiceAttachNote = `\n\nTe adjuntamos tus archivos fiscales oficiales (XML y PDF) correspondientes a este periodo.`;
        }

        if (inputSubject) inputSubject.value = `Pago recibido ${clientName} • Hipha`;
        if (inputBody) {
            inputBody.value = 
`Hola ${contactName},

Esperamos que te encuentres muy bien, te escribimos para confirmarte que recibimos el pago ${periodWord} para ${serviceTarget} correctamente.${invoiceAttachNote}

Gracias por formar parte de la red,
Equipo Hipha.`;
        }
    } else if (type === 'delivery') {
        if (inputSubject) inputSubject.value = `Entrega de piezas y avances de diseño (${clientName}) • Hipha`;
        if (inputBody) {
            inputBody.value = 
`Hola ${contactName},

¡Esperamos que estés teniendo un excelente día!

Te compartimos que hemos concluido la preparación de las piezas de diseño programadas en el flujo de trabajo de esta semana para ${clientName}.

📂 ENLACE DE REVISIÓN Y DESCARGA:
[Pega aquí el enlace de Google Drive, Figma o Cloud]

Por favor revisa el material y si consideras necesario algún ajuste o ronda de refinamiento, avísanos con toda confianza para incluirlo de inmediato en el flujo.

¡Quedamos atentos a tus comentarios!

Saludos cordiales,
Equipo Hipha MX
hola@hipha.mx`;
        }
    } else if (type === 'feedback') {
        if (inputSubject) inputSubject.value = `Piezas en revisión: Solicitud de retroalimentación (${clientName}) • Hipha`;
        if (inputBody) {
            inputBody.value = 
`Hola ${contactName},

Te escribimos para dar seguimiento a los entregables de diseño que tenemos en revisión para ${clientName}.

¿Pudiste revisar las propuestas que te compartimos? Nos gustaría conocer tus observaciones para continuar con la agenda semanal y asegurar los tiempos de entrega programados.

Quedamos al pendiente de tu respuesta para apoyarte con cualquier detalle.

¡Excelente jornada!

Saludos cordiales,
Equipo Hipha MX
hola@hipha.mx`;
        }
    }
}

async function handleSendAgencyEmail(e) {
    e.preventDefault();
    const btnSubmit = document.getElementById('btnSubmitSendEmail');
    const feedback = document.getElementById('emailSendingFeedback');
    const inputTo = document.getElementById('emailInputTo');
    const inputSubject = document.getElementById('emailInputSubject');
    const inputBody = document.getElementById('emailInputBody');
    const inputClient = document.getElementById('emailInputClientName');

    const to_email = (inputTo ? inputTo.value : '').trim();
    const subject = (inputSubject ? inputSubject.value : '').trim();
    const message_body = (inputBody ? inputBody.value : '').trim();
    const client_name = (inputClient ? inputClient.value : '').trim();

    if (!to_email || !subject || !message_body) {
        alert("Por favor completa el destinatario, asunto y mensaje.");
        return;
    }

    if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.innerHTML = `<span class="spinner" style="width:14px; height:14px; border-width:2px; display:inline-block; margin-right:6px;"></span> Enviando desde hola@hipha.mx...`;
    }

    try {
        const payload = {
            to_email,
            subject,
            message: message_body,
            message_body: message_body,
            client_name,
            client_id: currentEmailTargetClient ? currentEmailTargetClient.id : null,
            attachments: currentEmailAttachments.length > 0 ? currentEmailAttachments.map(a => ({
                filename: a.filename,
                content_base64: a.content_base64,
                content_type: a.content_type
            })) : null
        };

        const response = await fetch(`${API_BASE}/clients/send-email`, {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            currentEmailAttachments = [];
            renderEmailAttachmentList();
            if (feedback) {
                feedback.className = '';
                feedback.style.background = 'rgba(16, 185, 129, 0.15)';
                feedback.style.color = '#34d399';
                feedback.style.border = '1px solid rgba(16, 185, 129, 0.3)';
                feedback.innerHTML = `✅ <strong>¡Correo enviado con éxito!</strong> Entregado desde <strong>hola@hipha.mx</strong> a <strong>${escapeHtml(to_email)}</strong>.`;
                feedback.classList.remove('hidden');
            }
            setTimeout(() => {
                closeSendAgencyEmailModal();
                if (feedback) feedback.classList.add('hidden');
            }, 2500);

            // Refrescar historial si el modal está abierto
            const historyOverlay = document.getElementById('emailHistoryModal');
            if (historyOverlay && !historyOverlay.classList.contains('hidden')) {
                loadEmailHistory();
            }
        } else {
            const errData = await response.json().catch(() => ({}));
            let errMsg = "Error al enviar el correo. Por favor verifica los datos o la configuración SMTP.";
            if (typeof errData.detail === 'string') {
                errMsg = errData.detail;
            } else if (Array.isArray(errData.detail)) {
                errMsg = errData.detail.map(e => e.msg || (e.loc ? `${e.loc.join('.')}: ${e.msg}` : JSON.stringify(e))).join(' | ');
            } else if (errData.detail && typeof errData.detail === 'object') {
                errMsg = JSON.stringify(errData.detail);
            }
            if (feedback) {
                feedback.className = '';
                feedback.style.background = 'rgba(239, 68, 68, 0.15)';
                feedback.style.color = '#f87171';
                feedback.style.border = '1px solid rgba(239, 68, 68, 0.3)';
                feedback.innerHTML = `⚠️ <strong>Fallo en el envío:</strong> ${escapeHtml(errMsg)}`;
                feedback.classList.remove('hidden');
            }
        }
    } catch (err) {
        console.error("Error enviando correo:", err);
        if (feedback) {
            feedback.className = '';
            feedback.style.background = 'rgba(239, 68, 68, 0.15)';
            feedback.style.color = '#f87171';
            feedback.style.border = '1px solid rgba(239, 68, 68, 0.3)';
            feedback.innerHTML = `⚠️ Error de conexión con el servidor. Revisa tu red.`;
            feedback.classList.remove('hidden');
        }
    } finally {
        if (btnSubmit) {
            btnSubmit.disabled = false;
            btnSubmit.innerHTML = `
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                <span>Enviar Correo</span>
            `;
        }
    }
}

// ==========================================
// ADJUNTOS DE ARCHIVOS (PDF, XML, COMPROBANTES)
// ==========================================
let currentEmailAttachments = [];

function setupEmailAttachmentHandlers() {
    const fileInput = document.getElementById('emailFileInput');
    const btnTrigger = document.getElementById('btnTriggerEmailFile');

    if (btnTrigger && fileInput && !btnTrigger.dataset.bound) {
        btnTrigger.dataset.bound = 'true';
        btnTrigger.addEventListener('click', () => {
            fileInput.click();
        });
    }

    if (fileInput && !fileInput.dataset.bound) {
        fileInput.dataset.bound = 'true';
        fileInput.addEventListener('change', async (e) => {
            const files = Array.from(e.target.files || []);
            for (const file of files) {
                // Límite de 8 MB por archivo
                if (file.size > 8 * 1024 * 1024) {
                    alert(`El archivo "${file.name}" supera el límite de 8MB.`);
                    continue;
                }
                try {
                    const base64Content = await readFileAsBase64(file);
                    currentEmailAttachments.push({
                        filename: file.name,
                        content_base64: base64Content,
                        content_type: file.type || 'application/octet-stream',
                        size: file.size
                    });
                } catch (err) {
                    console.error("Error al leer archivo:", err);
                }
            }
            fileInput.value = '';
            renderEmailAttachmentList();
        });
    }
}

function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = reader.result;
            if (typeof result === 'string') {
                const commaIdx = result.indexOf(',');
                if (commaIdx !== -1) {
                    resolve(result.slice(commaIdx + 1));
                } else {
                    resolve(result);
                }
            } else {
                reject(new Error("Formato de lectura no compatible"));
            }
        };
        reader.onerror = error => reject(error);
        reader.readAsDataURL(file);
    });
}

function renderEmailAttachmentList() {
    const list = document.getElementById('emailAttachmentList');
    if (!list) return;

    if (currentEmailAttachments.length === 0) {
        list.innerHTML = `<span id="noAttachmentsHint" style="font-size:0.78rem; color:var(--text-muted); font-style:italic; padding:0.2rem 0.4rem;">Ningún archivo adjunto (Opcional)</span>`;
        return;
    }

    list.innerHTML = currentEmailAttachments.map((att, idx) => {
        const isPdf = att.filename.toLowerCase().endsWith('.pdf');
        const isXml = att.filename.toLowerCase().endsWith('.xml');
        const icon = isPdf ? '📄' : (isXml ? '📑' : '📎');
        const sizeKb = att.size ? `(${Math.round(att.size / 1024)} KB)` : '';
        return `
            <div style="display:inline-flex; align-items:center; gap:0.35rem; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.15); border-radius:6px; padding:0.25rem 0.6rem; font-size:0.78rem; color:var(--text-main);">
                <span>${icon}</span>
                <span style="font-weight:600; max-width:180px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(att.filename)}">${escapeHtml(att.filename)}</span>
                <span style="font-size:0.7rem; color:var(--text-muted);">${sizeKb}</span>
                <button type="button" onclick="removeEmailAttachment(${idx})" style="background:none; border:none; color:#f87171; font-weight:bold; cursor:pointer; padding:0 0.2rem; font-size:0.85rem;" title="Quitar archivo">&times;</button>
            </div>
        `;
    }).join('');
}

function removeEmailAttachment(idx) {
    if (idx >= 0 && idx < currentEmailAttachments.length) {
        currentEmailAttachments.splice(idx, 1);
        renderEmailAttachmentList();
    }
}

// ==========================================
// MÓDULO: BITÁCORA E HISTORIAL DE CORREOS ENVIADOS
// ==========================================
let emailHistoryData = [];
let activeEmailHistoryLogId = null;

async function openEmailHistoryModal(clientId = null) {
    const modal = document.getElementById('emailHistoryModal');
    if (!modal) return;

    // Poblar selector de clientes
    const clientSelect = document.getElementById('emailHistoryClientFilter');
    if (clientSelect) {
        clientSelect.innerHTML = `<option value="">Todos los Clientes (${clientsDirectoryData.length})</option>` +
            clientsDirectoryData.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
        if (clientId) {
            clientSelect.value = String(clientId);
        } else {
            clientSelect.value = '';
        }
    }

    const searchInput = document.getElementById('emailHistorySearchInput');
    if (searchInput) searchInput.value = '';

    modal.classList.remove('hidden');
    await loadEmailHistory();
}

function closeEmailHistoryModal() {
    const modal = document.getElementById('emailHistoryModal');
    if (modal) modal.classList.add('hidden');
    activeEmailHistoryLogId = null;
    resetEmailHistoryDetail();
}

function resetEmailHistoryDetail() {
    const emptyDetail = document.getElementById('emailHistoryEmptyDetail');
    const detailContent = document.getElementById('emailHistoryDetailContent');
    if (emptyDetail) emptyDetail.classList.remove('hidden');
    if (detailContent) detailContent.classList.add('hidden');
}

async function loadEmailHistory() {
    const container = document.getElementById('emailHistoryListContainer');
    const badge = document.getElementById('emailHistoryCountBadge');
    const clientSelect = document.getElementById('emailHistoryClientFilter');
    const searchInput = document.getElementById('emailHistorySearchInput');

    const clientId = clientSelect ? clientSelect.value : '';
    const search = searchInput ? searchInput.value.trim() : '';

    if (container) {
        container.innerHTML = `
            <div style="display:flex; justify-content:center; align-items:center; height:140px; color:var(--text-muted); font-size:0.85rem;">
                <span class="spinner" style="width:16px; height:16px; border-width:2px; display:inline-block; margin-right:8px;"></span>
                <span>Cargando bitácora de correos...</span>
            </div>
        `;
    }

    try {
        let url = `${API_BASE}/clients/email-history?limit=100`;
        if (clientId) url += `&client_id=${encodeURIComponent(clientId)}`;
        if (search) url += `&search=${encodeURIComponent(search)}`;

        const res = await fetch(url, {
            headers: getAuthHeaders()
        });

        if (res.ok) {
            emailHistoryData = await res.json();
            if (badge) badge.textContent = `${emailHistoryData.length}`;
            renderEmailHistoryList(emailHistoryData);
        } else {
            if (container) container.innerHTML = `<div style="text-align:center; padding:1.5rem; color:#f87171; font-size:0.85rem;">Error al cargar bitácora.</div>`;
        }
    } catch (err) {
        console.error("Error cargando historial de correos:", err);
        if (container) container.innerHTML = `<div style="text-align:center; padding:1.5rem; color:#f87171; font-size:0.85rem;">Fallo de conexión al cargar historial.</div>`;
    }
}

function renderEmailHistoryList(logs) {
    const container = document.getElementById('emailHistoryListContainer');
    if (!container) return;

    if (!logs || logs.length === 0) {
        container.innerHTML = `
            <div style="text-align:center; padding:2.5rem 1rem; color:var(--text-muted); font-size:0.83rem;">
                <span style="font-size:1.8rem; display:block; margin-bottom:0.5rem; opacity:0.5;">📭</span>
                <span>No se encontraron correos enviados con los filtros seleccionados.</span>
            </div>
        `;
        resetEmailHistoryDetail();
        return;
    }

    container.innerHTML = logs.map(log => {
        const isActive = activeEmailHistoryLogId === log.id;
        const isSent = log.status === 'sent';
        const statusBadge = isSent 
            ? `<span style="background:rgba(16,185,129,0.15); color:#34d399; padding:0.1rem 0.45rem; border-radius:4px; font-size:0.7rem; font-weight:600;">Enviado</span>`
            : `<span style="background:rgba(239,68,68,0.15); color:#f87171; padding:0.1rem 0.45rem; border-radius:4px; font-size:0.7rem; font-weight:600;">Fallido</span>`;

        let dateStr = '';
        if (log.created_at) {
            try {
                const d = new Date(log.created_at);
                dateStr = d.toLocaleDateString('es-MX', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
            } catch (e) {
                dateStr = (log.created_at || '').slice(0, 16);
            }
        }

        const attachmentsBadge = (log.attachments_count && log.attachments_count > 0)
            ? `<span style="display:inline-flex; align-items:center; gap:0.2rem; background:rgba(0,229,255,0.12); color:var(--accent-cyan); padding:0.1rem 0.4rem; border-radius:4px; font-size:0.68rem; font-weight:600;" title="${escapeHtml((log.attachment_names || []).join(', '))}">📎 ${log.attachments_count}</span>`
            : '';

        const clientLabel = log.client_name 
            ? `<span style="color:var(--text-main); font-weight:600;">${escapeHtml(log.client_name)}</span>` 
            : `<span style="color:var(--text-muted);">${escapeHtml(log.recipient_email)}</span>`;

        return `
            <div class="email-history-item ${isActive ? 'active' : ''}" onclick="selectEmailHistoryItem(${log.id})" id="emailHistoryItem-${log.id}">
                <div class="email-history-item-header">
                    <div style="display:flex; align-items:center; gap:0.35rem; overflow:hidden;">
                        ${clientLabel}
                        ${attachmentsBadge}
                    </div>
                    <div style="display:flex; align-items:center; gap:0.4rem; flex-shrink:0;">
                        <span style="font-size:0.72rem; color:var(--text-muted);">${dateStr}</span>
                        ${statusBadge}
                    </div>
                </div>
                <div class="email-history-item-subject" title="${escapeHtml(log.subject || '')}">${escapeHtml(log.subject || '(Sin Asunto)')}</div>
                <div class="email-history-item-snippet" title="${escapeHtml(log.body_snippet || '')}">${escapeHtml(log.body_snippet || '')}</div>
            </div>
        `;
    }).join('');

    // Si ya había uno activo y sigue en la lista, seleccionarlo; de lo contrario, el primero
    if (activeEmailHistoryLogId && logs.some(l => l.id === activeEmailHistoryLogId)) {
        selectEmailHistoryItem(activeEmailHistoryLogId, false);
    } else if (logs.length > 0) {
        selectEmailHistoryItem(logs[0].id, false);
    }
}

async function selectEmailHistoryItem(logId, triggerScroll = false) {
    activeEmailHistoryLogId = logId;

    document.querySelectorAll('.email-history-item').forEach(el => el.classList.remove('active'));
    const activeEl = document.getElementById(`emailHistoryItem-${logId}`);
    if (activeEl) {
        activeEl.classList.add('active');
        if (triggerScroll) activeEl.scrollIntoView({ block: 'nearest' });
    }

    const emptyDetail = document.getElementById('emailHistoryEmptyDetail');
    const detailContent = document.getElementById('emailHistoryDetailContent');
    const subjEl = document.getElementById('emailDetailSubject');
    const toEl = document.getElementById('emailDetailTo');
    const clientEl = document.getElementById('emailDetailClient');
    const dateEl = document.getElementById('emailDetailDate');
    const statusEl = document.getElementById('emailDetailStatusBadge');
    const bodyEl = document.getElementById('emailDetailBody');
    const attContainer = document.getElementById('emailDetailAttachmentsContainer');
    const attList = document.getElementById('emailDetailAttachmentsList');

    if (emptyDetail) emptyDetail.classList.add('hidden');
    if (detailContent) detailContent.classList.remove('hidden');

    try {
        const res = await fetch(`${API_BASE}/clients/email-history/${logId}`, {
            headers: getAuthHeaders()
        });
        if (res.ok) {
            const detail = await res.json();
            if (subjEl) subjEl.textContent = detail.subject || '(Sin Asunto)';
            if (toEl) toEl.textContent = detail.recipient_email || '';
            if (clientEl) clientEl.textContent = detail.client_name || 'Sin vincular';
            if (dateEl) {
                try {
                    const d = new Date(detail.created_at);
                    dateEl.textContent = d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
                } catch(e) {
                    dateEl.textContent = detail.created_at || '';
                }
            }
            if (statusEl) {
                const isSent = detail.status === 'sent';
                statusEl.style.background = isSent ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)';
                statusEl.style.color = isSent ? '#34d399' : '#f87171';
                statusEl.textContent = isSent ? 'Enviado exitosamente' : 'Error en entrega';
            }

            if (bodyEl) {
                bodyEl.textContent = detail.body_text || detail.body_snippet || '(Mensaje vacío)';
            }

            const attNames = detail.attachment_names || [];
            if (attNames.length > 0 && attContainer && attList) {
                attContainer.classList.remove('hidden');
                attList.innerHTML = attNames.map(name => {
                    const isPdf = name.toLowerCase().endsWith('.pdf');
                    const isXml = name.toLowerCase().endsWith('.xml');
                    const icon = isPdf ? '📄' : (isXml ? '📑' : '📎');
                    return `
                        <div class="email-attachment-chip">
                            <span>${icon}</span>
                            <span>${escapeHtml(name)}</span>
                        </div>
                    `;
                }).join('');
            } else if (attContainer) {
                attContainer.classList.add('hidden');
                if (attList) attList.innerHTML = '';
            }
        }
    } catch (err) {
        console.error("Error cargando detalle del correo:", err);
    }
}

// Exposición global para interacción directa y consola
window.openWorkflowTaskModal = openWorkflowTaskModal;
window.closeWorkflowTaskModal = closeWorkflowTaskModal;
window.editWorkflowTask = editWorkflowTask;
window.cycleWorkflowTaskStatus = cycleWorkflowTaskStatus;
window.openWorkflowActualTimeModal = openWorkflowActualTimeModal;
window.closeWorkflowActualTimeModal = closeWorkflowActualTimeModal;
window.confirmWorkflowActualTimeModal = confirmWorkflowActualTimeModal;
window.skipWorkflowActualTimeModal = skipWorkflowActualTimeModal;
window.openMonthlyReportModal = openMonthlyReportModal;
window.closeMonthlyReportModal = closeMonthlyReportModal;
window.moveTaskToPrevMonday = moveTaskToPrevMonday;
window.moveTaskToNextMonday = moveTaskToNextMonday;
window.addTaskRevision = addTaskRevision;
window.openClientModal = openClientModal;
window.closeClientModal = closeClientModal;
window.handleDeleteClient = handleDeleteClient;
window.openSendAgencyEmailModal = openSendAgencyEmailModal;
window.closeSendAgencyEmailModal = closeSendAgencyEmailModal;
window.applyEmailTemplate = applyEmailTemplate;
window.openEmailHistoryModal = openEmailHistoryModal;
window.closeEmailHistoryModal = closeEmailHistoryModal;
window.selectEmailHistoryItem = selectEmailHistoryItem;
window.removeEmailAttachment = removeEmailAttachment;

// ==========================================
// MÓDULO: OBSERVATORIO SOCIAL MEDIA (INSTAGRAM & FACEBOOK)
// ==========================================
let socialObservatoryData = {
    total_accounts: 0,
    total_audience: 0,
    total_monthly_growth: 0,
    instagram_accounts: 0,
    facebook_accounts: 0,
    accounts: []
};
let socialSparklineInstances = {};
let socialModuleInitialized = false;

function initSocialObservatoryModule() {
    if (socialModuleInitialized) return;
    socialModuleInitialized = true;

    const searchInput = document.getElementById('socialSearchInput');
    if (searchInput) {
        searchInput.addEventListener('input', () => filterAndRenderSocialGrid());
    }

    const platformFilter = document.getElementById('socialFilterPlatform');
    if (platformFilter) {
        platformFilter.addEventListener('change', () => filterAndRenderSocialGrid());
    }

    const btnScanAll = document.getElementById('btnScanAllSocial');
    if (btnScanAll) {
        btnScanAll.addEventListener('click', (e) => {
            e.preventDefault();
            scanAllSocialAccounts();
        });
    }

    const btnOpenAdd = document.getElementById('btnOpenAddSocialModal');
    if (btnOpenAdd) {
        btnOpenAdd.addEventListener('click', (e) => {
            e.preventDefault();
            openAddSocialModal();
        });
    }

    const btnCloseAddX = document.getElementById('btnCloseAddSocialModalX');
    if (btnCloseAddX) btnCloseAddX.addEventListener('click', () => closeAddSocialModal());

    const btnCancelAdd = document.getElementById('btnCancelAddSocial');
    if (btnCancelAdd) btnCancelAdd.addEventListener('click', () => closeAddSocialModal());

    const addForm = document.getElementById('addSocialForm');
    if (addForm) {
        addForm.addEventListener('submit', (e) => handleAddSocialSubmit(e));
    }

    const btnCloseManualX = document.getElementById('btnCloseManualSnapshotModalX');
    if (btnCloseManualX) btnCloseManualX.addEventListener('click', () => closeManualSnapshotModal());

    const btnCancelManual = document.getElementById('btnCancelManualSnapshot');
    if (btnCancelManual) btnCancelManual.addEventListener('click', () => closeManualSnapshotModal());

    const manualForm = document.getElementById('manualSnapshotForm');
    if (manualForm) {
        manualForm.addEventListener('submit', (e) => handleManualSnapshotSubmit(e));
    }
}

async function loadSocialObservatory() {
    const gridContainer = document.getElementById('socialGridContainer');
    if (!socialObservatoryData.accounts || socialObservatoryData.accounts.length === 0) {
        if (gridContainer) {
            gridContainer.innerHTML = `
                <div class="loading-state" style="grid-column: 1 / -1; text-align:center; padding: 3rem 1rem;">
                    <div class="spinner"></div>
                    <p style="margin-top:0.75rem; color:var(--text-muted);">Sincronizando observatorio social media...</p>
                </div>
            `;
        }
    }

    try {
        const res = await fetch(`${API_BASE}/social/overview`, {
            headers: getAuthHeaders()
        });

        if (res.ok) {
            const data = await res.json();
            socialObservatoryData = data;

            // Actualizar KPIs
            const kpiAccounts = document.getElementById('kpiSocialTotalAccounts');
            const kpiBreakdown = document.getElementById('kpiSocialPlatformBreakdown');
            const kpiAudience = document.getElementById('kpiSocialTotalAudience');
            const kpiGrowth = document.getElementById('kpiSocialMonthlyGrowth');

            if (kpiAccounts) kpiAccounts.textContent = data.total_accounts || 0;
            if (kpiBreakdown) {
                kpiBreakdown.textContent = `${data.instagram_accounts || 0} Instagram • ${data.facebook_accounts || 0} Facebook`;
            }
            if (kpiAudience) {
                kpiAudience.textContent = (data.total_audience || 0).toLocaleString('es-MX');
            }
            if (kpiGrowth) {
                const growthVal = data.total_monthly_growth || 0;
                kpiGrowth.textContent = (growthVal >= 0 ? '+' : '') + growthVal.toLocaleString('es-MX');
                kpiGrowth.style.color = growthVal > 0 ? '#10b981' : (growthVal < 0 ? '#ef4444' : 'var(--text-main)');
            }

            filterAndRenderSocialGrid();
        } else if (res.status === 401) {
            if (gridContainer) {
                gridContainer.innerHTML = `
                    <div class="empty-state" style="grid-column: 1 / -1; text-align:center; padding: 3rem 1rem;">
                        <p style="color:#ef4444;">Sesión expirada. Por favor vuelve a iniciar sesión.</p>
                    </div>
                `;
            }
        }
    } catch (err) {
        console.error("Error al cargar observatorio social:", err);
        if (gridContainer) {
            gridContainer.innerHTML = `
                <div class="empty-state" style="grid-column: 1 / -1; text-align:center; padding: 3rem 1rem;">
                    <p style="color:#ef4444;">Error al consultar el observatorio social media. Intenta recargar.</p>
                </div>
            `;
        }
    }
}

function filterAndRenderSocialGrid() {
    const gridContainer = document.getElementById('socialGridContainer');
    if (!gridContainer) return;

    // Destruir instancias previas de sparkline Chart.js para evitar fugas de memoria
    Object.keys(socialSparklineInstances).forEach(id => {
        if (socialSparklineInstances[id]) {
            try { socialSparklineInstances[id].destroy(); } catch(e) {}
        }
    });
    socialSparklineInstances = {};

    const searchInput = document.getElementById('socialSearchInput');
    const platformFilter = document.getElementById('socialFilterPlatform');

    const query = (searchInput ? searchInput.value : '').toLowerCase().trim();
    const platform = platformFilter ? platformFilter.value : 'all';

    const allAccounts = socialObservatoryData.accounts || [];
    const filtered = allAccounts.filter(acc => {
        if (platform !== 'all' && acc.platform !== platform) return false;
        if (!query) return true;
        const nameMatch = (acc.name || '').toLowerCase().includes(query);
        const handleMatch = (acc.handle || '').toLowerCase().includes(query);
        const clientMatch = (acc.client_name || '').toLowerCase().includes(query);
        const urlMatch = (acc.url || '').toLowerCase().includes(query);
        return nameMatch || handleMatch || clientMatch || urlMatch;
    });

    if (filtered.length === 0) {
        gridContainer.innerHTML = `
            <div class="social-empty-state" style="grid-column: 1 / -1; text-align:center; padding: 4rem 1.5rem; background:rgba(255,255,255,0.02); border:1px dashed var(--border-color); border-radius:14px;">
                <div style="font-size: 2.8rem; margin-bottom: 0.8rem;">📡</div>
                <h3 style="font-size:1.2rem; font-weight:600; color:var(--text-main); margin-bottom:0.4rem;">
                    ${query || platform !== 'all' ? 'No se encontraron cuentas con esos filtros' : 'Aún no hay redes sociales en monitoreo'}
                </h3>
                <p style="color:var(--text-muted); font-size:0.9rem; max-width:440px; margin:0 auto 1.5rem;">
                    ${query || platform !== 'all' ? 'Prueba con otros términos de búsqueda o selecciona todas las plataformas.' : 'Comienza agregando los enlaces públicos de Instagram o Facebook de la agencia o de tus clientes.'}
                </p>
                <button type="button" onclick="openAddSocialModal()" class="btn-create-task" style="display:inline-flex; align-items:center; gap:0.4rem; padding:0.65rem 1.2rem; margin:0 auto;">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    <span>+ Monitorear Primer Enlace</span>
                </button>
            </div>
        `;
        return;
    }

    gridContainer.innerHTML = filtered.map(acc => {
        const isInstagram = acc.platform === 'instagram';
        const platformName = isInstagram ? 'Instagram' : 'Facebook';
        const platformBadgeClass = isInstagram ? 'social-badge-ig' : 'social-badge-fb';
        const platformIcon = isInstagram ? `
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
        ` : `
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>
        `;

        const avatarHtml = acc.avatar_url ? `
            <img src="${escapeHtml(acc.avatar_url)}" alt="${escapeHtml(acc.name)}" class="social-avatar-img" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\\'social-avatar-fallback\\'>${escapeHtml(acc.name.charAt(0).toUpperCase())}</div>';">
        ` : `
            <div class="social-avatar-fallback">${escapeHtml(acc.name.charAt(0).toUpperCase())}</div>
        `;

        const clientHtml = acc.client_name ? `
            <span class="social-client-tag" title="Cliente vinculado">
                <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                ${escapeHtml(acc.client_name)}
            </span>
        ` : '';

        // Formato de crecimiento y línea base
        const growthVal = acc.growth_total || 0;
        let growthBadge = '';
        if (growthVal > 0) {
            if (acc.initial_followers > 0) {
                growthBadge = `<span class="social-growth-badge positive">+${growthVal.toLocaleString('es-MX')} (${acc.growth_percentage.toFixed(1)}%) ↗</span>`;
            } else {
                growthBadge = `<span class="social-growth-badge positive">+${growthVal.toLocaleString('es-MX')} (Cuenta nueva) ↗</span>`;
            }
        } else if (growthVal < 0) {
            growthBadge = `<span class="social-growth-badge negative">${growthVal.toLocaleString('es-MX')} ↘</span>`;
        } else {
            growthBadge = `<span class="social-growth-badge neutral">Base inicial •</span>`;
        }

        const baseDateText = formatInitialMonth(acc.initial_date);
        const baseInfo = `Base: ${(acc.initial_followers || 0).toLocaleString('es-MX')}${baseDateText ? ' (' + baseDateText + ')' : ''}`;
        const scanTimeText = formatRelativeTime(acc.last_scanned_at || acc.created_at);

        return `
            <div class="social-card glass-panel" id="socialCard_${acc.id}">
                <!-- Header de Tarjeta -->
                <div class="social-card-header">
                    <div class="social-card-profile">
                        <div class="social-avatar-wrap">
                            ${avatarHtml}
                        </div>
                        <div class="social-title-box">
                            <h4 class="social-profile-name" title="${escapeHtml(acc.name)}">${escapeHtml(acc.name)}</h4>
                            <a href="${escapeHtml(acc.url)}" target="_blank" rel="noopener" class="social-profile-handle" title="Abrir perfil en ${platformName}">
                                ${acc.handle ? (acc.handle.startsWith('@') ? '' : '@') + escapeHtml(acc.handle) : 'Ver red social'}
                                <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                            </a>
                        </div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:0.35rem;">
                        <span class="social-platform-badge ${platformBadgeClass}">
                            ${platformIcon}
                            <span>${platformName}</span>
                        </span>
                        ${clientHtml}
                    </div>
                </div>

                <!-- Métricas Principales -->
                <div class="social-card-body">
                    <div class="social-metrics-row">
                        <div>
                            <div class="social-metric-sub">Seguidores</div>
                            <div class="social-metric-main">
                                ${(acc.current_followers || 0).toLocaleString('es-MX')}
                            </div>
                        </div>
                        <div style="text-align:right;">
                            <div class="social-metric-sub">Crecimiento</div>
                            ${growthBadge}
                            <div style="font-size:0.72rem; color:var(--text-muted); margin-top:0.25rem;" title="Seguidores al arrancar a trabajar con nosotros">
                                ${baseInfo}
                            </div>
                        </div>
                    </div>

                    <!-- Mini Gráfico Sparkline de Historial -->
                    <div class="social-sparkline-wrapper">
                        <canvas id="socialSparkline_${acc.id}" height="42"></canvas>
                    </div>
                </div>

                <!-- Footer con fecha y acciones -->
                <div class="social-card-footer">
                    <span class="social-sync-time" title="Última lectura">
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                        <span>${scanTimeText}</span>
                    </span>

                    <div class="social-card-actions">
                        <button type="button" class="btn-card-action" onclick="scanSingleSocialAccount(${acc.id}, this)" title="Escanear y actualizar seguidores ahora">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
                            <span>Escanear</span>
                        </button>
                        <button type="button" class="btn-card-action" onclick="openManualSnapshotModal(${acc.id}, '${escapeHtml(acc.name)}', ${acc.current_followers}, ${acc.initial_followers || 0}, '${acc.initial_date || ''}')" title="Ajuste manual y línea base de arranque">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><polygon points="14 2 18 6 7 17 3 17 3 13 14 2"/><line x1="14" y1="2" x2="18" y2="6"/></svg>
                        </button>
                        <button type="button" class="btn-card-action danger" onclick="deleteSocialAccount(${acc.id}, '${escapeHtml(acc.name)}')" title="Eliminar de monitoreo">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    // Inicializar los mini gráficos con Chart.js
    filtered.forEach(acc => {
        initSocialSparkline(acc);
    });
}

function initSocialSparkline(account) {
    const canvas = document.getElementById(`socialSparkline_${account.id}`);
    if (!canvas || !window.Chart) return;

    let history = account.sparkline_history || [];
    if (history.length === 0) {
        history = [account.current_followers || 0];
    }
    if (history.length === 1) {
        history = [history[0], history[0]];
    }

    const labels = history.map((_, i) => `T${i + 1}`);
    const isInstagram = account.platform === 'instagram';
    const primaryColor = isInstagram ? '#e1306c' : '#1877f2';
    const bgGradient = isInstagram ? 'rgba(225, 48, 108, 0.12)' : 'rgba(24, 119, 242, 0.12)';

    try {
        const ctx = canvas.getContext('2d');
        socialSparklineInstances[account.id] = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    data: history,
                    borderColor: primaryColor,
                    backgroundColor: bgGradient,
                    borderWidth: 2,
                    fill: true,
                    tension: 0.35,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    pointHoverBackgroundColor: primaryColor,
                    pointHoverBorderColor: '#ffffff',
                    pointHoverBorderWidth: 1.5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        enabled: true,
                        displayColors: false,
                        backgroundColor: 'rgba(16, 23, 41, 0.95)',
                        borderColor: 'rgba(255,255,255,0.1)',
                        borderWidth: 1,
                        padding: 6,
                        callbacks: {
                            title: () => '',
                            label: (ctx) => `${Number(ctx.raw).toLocaleString('es-MX')} seguidores`
                        }
                    }
                },
                scales: {
                    x: { display: false },
                    y: {
                        display: false,
                        grace: '5%'
                    }
                }
            }
        });
    } catch (e) {
        console.warn(`No se pudo inicializar sparkline para la cuenta ${account.id}:`, e);
    }
}

function formatRelativeTime(dateString) {
    if (!dateString) return 'Sin fecha';
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return 'Reciente';
        const now = new Date();
        const diffSeconds = Math.floor((now - date) / 1000);

        if (diffSeconds < 60) return 'Hace un momento';
        if (diffSeconds < 3600) return `Hace ${Math.floor(diffSeconds / 60)} min`;
        if (diffSeconds < 86400) return `Hace ${Math.floor(diffSeconds / 3600)} h`;
        if (diffSeconds < 604800) return `Hace ${Math.floor(diffSeconds / 86400)} d`;

        return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
    } catch (e) {
        return 'Reciente';
    }
}

function formatInitialMonth(dateStr) {
    if (!dateStr) return '';
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return '';
        const m = d.toLocaleDateString('es-MX', { month: 'short', year: 'numeric', timeZone: 'UTC' });
        return m.charAt(0).toUpperCase() + m.slice(1);
    } catch (e) {
        return '';
    }
}

// Modal Agregar Cuenta
function openAddSocialModal() {
    const modal = document.getElementById('addSocialModal');
    const form = document.getElementById('addSocialForm');
    const alertBox = document.getElementById('addSocialAlert');
    const clientSelect = document.getElementById('socialInputClientSelect');

    if (form) form.reset();
    if (alertBox) {
        alertBox.classList.add('hidden');
        alertBox.innerHTML = '';
    }

    const initDateInput = document.getElementById('socialInputInitialDate');
    if (initDateInput) initDateInput.value = new Date().toISOString().split('T')[0];
    const initFollowersInput = document.getElementById('socialInputInitialFollowers');
    if (initFollowersInput) initFollowersInput.value = '0';

    if (clientSelect) {
        clientSelect.innerHTML = '<option value="">-- Cuenta Independiente (Sin vincular) --</option>';
        if (typeof clientsDirectoryData !== 'undefined' && Array.isArray(clientsDirectoryData)) {
            clientsDirectoryData.forEach(c => {
                clientSelect.innerHTML += `<option value="${c.id}">${escapeHtml(c.name)}</option>`;
            });
        }
    }

    if (modal) modal.classList.remove('hidden');
    const urlInput = document.getElementById('socialInputUrl');
    if (urlInput) urlInput.focus();
}

function closeAddSocialModal() {
    const modal = document.getElementById('addSocialModal');
    if (modal) modal.classList.add('hidden');
}

async function handleAddSocialSubmit(e) {
    e.preventDefault();
    const alertBox = document.getElementById('addSocialAlert');
    const btnSubmit = document.getElementById('btnSubmitAddSocial');
    const btnText = document.getElementById('btnSubmitAddSocialText');

    const url = (document.getElementById('socialInputUrl')?.value || '').trim();
    const clientIdVal = document.getElementById('socialInputClientSelect')?.value;
    const customName = (document.getElementById('socialInputCustomName')?.value || '').trim();
    const initFollowersVal = document.getElementById('socialInputInitialFollowers')?.value;
    const initialFollowers = initFollowersVal !== '' && !isNaN(parseInt(initFollowersVal, 10)) ? parseInt(initFollowersVal, 10) : 0;
    const initDateVal = document.getElementById('socialInputInitialDate')?.value || null;

    if (!url) {
        if (alertBox) {
            alertBox.className = '';
            alertBox.style.background = 'rgba(239, 68, 68, 0.15)';
            alertBox.style.color = '#f87171';
            alertBox.style.border = '1px solid rgba(239, 68, 68, 0.3)';
            alertBox.textContent = 'Por favor ingresa una URL válida de Instagram o Facebook.';
            alertBox.classList.remove('hidden');
        }
        return;
    }

    if (btnSubmit) btnSubmit.disabled = true;
    if (btnText) btnText.textContent = 'Analizando y extrayendo...';
    if (alertBox) alertBox.classList.add('hidden');

    try {
        const payload = {
            url: url,
            client_id: clientIdVal ? parseInt(clientIdVal, 10) : null,
            name: customName || null,
            initial_followers: initialFollowers,
            initial_date: initDateVal ? new Date(initDateVal).toISOString() : null
        };

        const res = await fetch(`${API_BASE}/social/accounts`, {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (res.ok) {
            closeAddSocialModal();
            loadSocialObservatory();
        } else {
            const errData = await res.json().catch(() => ({}));
            const detailMsg = errData.detail || 'No se pudo registrar la cuenta. Verifica que la URL sea pública.';
            if (alertBox) {
                alertBox.className = '';
                alertBox.style.background = 'rgba(239, 68, 68, 0.15)';
                alertBox.style.color = '#f87171';
                alertBox.style.border = '1px solid rgba(239, 68, 68, 0.3)';
                alertBox.textContent = `⚠️ ${detailMsg}`;
                alertBox.classList.remove('hidden');
            }
        }
    } catch (err) {
        console.error("Error al registrar cuenta social:", err);
        if (alertBox) {
            alertBox.className = '';
            alertBox.style.background = 'rgba(239, 68, 68, 0.15)';
            alertBox.style.color = '#f87171';
            alertBox.style.border = '1px solid rgba(239, 68, 68, 0.3)';
            alertBox.textContent = 'Error de conexión con el servidor. Intenta de nuevo.';
            alertBox.classList.remove('hidden');
        }
    } finally {
        if (btnSubmit) btnSubmit.disabled = false;
        if (btnText) btnText.textContent = 'Verificar y Guardar';
    }
}

// Modal Ajuste Manual y Línea Base
function openManualSnapshotModal(accountId, accountName, currentFollowers, initialFollowers, initialDate) {
    const modal = document.getElementById('manualSnapshotModal');
    const inputId = document.getElementById('manualSnapshotAccountId');
    const inputFollowers = document.getElementById('manualSnapshotFollowersInput');
    const inputInitFollowers = document.getElementById('manualSnapshotInitialFollowersInput');
    const inputInitDate = document.getElementById('manualSnapshotInitialDateInput');
    const labelName = document.getElementById('manualSnapshotAccountName');

    if (inputId) inputId.value = accountId;
    if (labelName) labelName.textContent = accountName || 'Cuenta';
    if (inputFollowers) {
        inputFollowers.value = currentFollowers || 0;
        inputFollowers.focus();
    }
    if (inputInitFollowers) {
        inputInitFollowers.value = initialFollowers !== undefined && initialFollowers !== null ? initialFollowers : 0;
    }
    if (inputInitDate) {
        inputInitDate.value = initialDate ? initialDate.split('T')[0] : '';
    }

    if (modal) modal.classList.remove('hidden');
}

function closeManualSnapshotModal() {
    const modal = document.getElementById('manualSnapshotModal');
    if (modal) modal.classList.add('hidden');
}

async function handleManualSnapshotSubmit(e) {
    e.preventDefault();
    const accountId = document.getElementById('manualSnapshotAccountId')?.value;
    const followers = parseInt(document.getElementById('manualSnapshotFollowersInput')?.value || '0', 10);
    const initFollowersVal = document.getElementById('manualSnapshotInitialFollowersInput')?.value;
    const initFollowers = initFollowersVal !== '' && !isNaN(parseInt(initFollowersVal, 10)) ? parseInt(initFollowersVal, 10) : null;
    const initDateVal = document.getElementById('manualSnapshotInitialDateInput')?.value || null;
    const btnSubmit = document.getElementById('btnSubmitManualSnapshot');

    if (!accountId) return;

    if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.textContent = 'Guardando...';
    }

    try {
        const payload = {
            followers: followers,
            initial_followers: initFollowers,
            initial_date: initDateVal ? new Date(initDateVal).toISOString() : null
        };

        const res = await fetch(`${API_BASE}/social/accounts/${accountId}/manual-snapshot`, {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (res.ok) {
            closeManualSnapshotModal();
            loadSocialObservatory();
        } else {
            const errData = await res.json().catch(() => ({}));
            alert(errData.detail || 'Error al guardar el ajuste de seguidores.');
        }
    } catch (err) {
        console.error("Error al guardar ajuste manual:", err);
        alert('Error de conexión al registrar ajuste manual.');
    } finally {
        if (btnSubmit) {
            btnSubmit.disabled = false;
            btnSubmit.textContent = 'Guardar Ajuste';
        }
    }
}

// Acciones de Escaneo y Eliminación
async function scanSingleSocialAccount(accountId, btnElement) {
    if (!accountId) return;
    const originalHtml = btnElement ? btnElement.innerHTML : '';
    if (btnElement) {
        btnElement.disabled = true;
        btnElement.innerHTML = `
            <div class="spinner" style="width:12px; height:12px; border-width:2px;"></div>
            <span>Escaneando...</span>
        `;
    }

    try {
        const res = await fetch(`${API_BASE}/social/accounts/${accountId}/scan`, {
            method: 'POST',
            headers: getAuthHeaders()
        });

        if (res.ok) {
            loadSocialObservatory();
        } else {
            const errData = await res.json().catch(() => ({}));
            alert(errData.detail || 'No se pudo actualizar el conteo. La red social no respondió metadatos.');
        }
    } catch (err) {
        console.error("Error al escanear cuenta:", err);
        alert('Error de conexión al escanear la cuenta.');
    } finally {
        if (btnElement) {
            btnElement.disabled = false;
            btnElement.innerHTML = originalHtml;
        }
    }
}

async function scanAllSocialAccounts() {
    const btnScanAll = document.getElementById('btnScanAllSocial');
    const originalHtml = btnScanAll ? btnScanAll.innerHTML : '';

    if (btnScanAll) {
        btnScanAll.disabled = true;
        btnScanAll.innerHTML = `
            <div class="spinner" style="width:13px; height:13px; border-width:2px;"></div>
            <span>Actualizando todas...</span>
        `;
    }

    try {
        const res = await fetch(`${API_BASE}/social/accounts/scan-all`, {
            method: 'POST',
            headers: getAuthHeaders()
        });

        if (res.ok) {
            loadSocialObservatory();
        } else {
            alert('Hubo un problema al sincronizar todas las cuentas.');
        }
    } catch (err) {
        console.error("Error al actualizar todas las cuentas:", err);
        alert('Error de comunicación con el servidor.');
    } finally {
        if (btnScanAll) {
            btnScanAll.disabled = false;
            btnScanAll.innerHTML = originalHtml;
        }
    }
}

async function deleteSocialAccount(accountId, accountName) {
    if (!confirm(`¿Estás seguro de que deseas eliminar la cuenta "${accountName}" del observatorio social? Se borrará su historial de mediciones.`)) {
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/social/accounts/${accountId}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });

        if (res.ok) {
            loadSocialObservatory();
        } else {
            const errData = await res.json().catch(() => ({}));
            alert(errData.detail || 'No se pudo eliminar la cuenta.');
        }
    } catch (err) {
        console.error("Error eliminando cuenta social:", err);
        alert('Error de conexión al eliminar la cuenta.');
    }
}

// Exposición global para interacción directa y botones inline
window.openAddSocialModal = openAddSocialModal;
window.closeAddSocialModal = closeAddSocialModal;
window.openManualSnapshotModal = openManualSnapshotModal;
window.closeManualSnapshotModal = closeManualSnapshotModal;
window.scanSingleSocialAccount = scanSingleSocialAccount;
window.scanAllSocialAccounts = scanAllSocialAccounts;
window.deleteSocialAccount = deleteSocialAccount;
window.loadSocialObservatory = loadSocialObservatory;

// =========================================================================
// MÓDULO: CONCILIACIÓN BANCARIA Y FISCAL (BBVA + CFDI)
// =========================================================================

const RECON_MONTH_NAMES = [
    { num: '01', name: 'Enero' },
    { num: '02', name: 'Febrero' },
    { num: '03', name: 'Marzo' },
    { num: '04', name: 'Abril' },
    { num: '05', name: 'Mayo' },
    { num: '06', name: 'Junio' },
    { num: '07', name: 'Julio' },
    { num: '08', name: 'Agosto' },
    { num: '09', name: 'Septiembre' },
    { num: '10', name: 'Octubre' },
    { num: '11', name: 'Noviembre' },
    { num: '12', name: 'Diciembre' }
];

const _reconNow = new Date();
let reconInitialized = false;
let currentReconEntity = "DEGF851127TK1"; // Default entity: HIPHA
let currentReconYear = String(_reconNow.getFullYear());
let currentReconMonthNum = String(_reconNow.getMonth() + 1).padStart(2, '0');
let currentReconMonth = `${currentReconYear}-${currentReconMonthNum}`;
let availableReconMonths = [];
let currentReconStatus = "ALL";
let currentReconTipo = "ALL";
let currentReconSearch = "";
let currentReconAmount = null;
let currentReconOnlyDuplicates = false;
let selectedReconFiles = [];
let pendingInvoicesCache = [];
let currentReconMailboxCount = 0;
let cachedMailboxInvoices = [];

function updateReconMonthDropdown() {
    const monthSelect = document.getElementById('reconMonthSelect');
    if (!monthSelect) return;

    monthSelect.innerHTML = '';
    RECON_MONTH_NAMES.forEach(m => {
        const periodKey = `${currentReconYear}-${m.num}`;
        const hasData = availableReconMonths.includes(periodKey);
        const opt = document.createElement('option');
        opt.value = m.num;
        opt.textContent = `${m.num} - ${m.name}${hasData ? ' •' : ''}`;
        if (m.num === currentReconMonthNum) {
            opt.selected = true;
        }
        monthSelect.appendChild(opt);
    });
}

function initReconciliationModule() {
    if (reconInitialized) return;
    reconInitialized = true;

    // Selector de Entidad Fiscal (HIPHA vs AMDI)
    const entityButtons = document.querySelectorAll('#reconEntitySwitcher .recon-entity-btn');
    entityButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const targetBtn = e.currentTarget;
            const rfc = targetBtn.dataset.rfc;
            if (!rfc || rfc === currentReconEntity) return;

            currentReconEntity = rfc;

            // Actualizar estilo visual de botones
            entityButtons.forEach(b => {
                if (b.dataset.rfc === currentReconEntity) {
                    b.classList.add('active');
                    b.style.background = 'var(--text-main)';
                    b.style.color = '#000';
                } else {
                    b.classList.remove('active');
                    b.style.background = 'transparent';
                    b.style.color = 'var(--text-muted)';
                }
            });

            // Actualizar badges
            const isAmdi = currentReconEntity === 'MEHA850118Q96';
            const entityName = isAmdi ? 'AMDI' : 'HIPHA';
            const entityColor = isAmdi ? '#a78bfa' : '#38bdf8';
            const entityBg = isAmdi ? 'rgba(167, 139, 250, 0.15)' : 'rgba(56, 189, 248, 0.15)';
            const entityBorder = isAmdi ? 'rgba(167, 139, 250, 0.3)' : 'rgba(56, 189, 248, 0.3)';

            const currentBadge = document.getElementById('reconCurrentEntityBadge');
            if (currentBadge) {
                currentBadge.textContent = entityName;
                currentBadge.style.color = entityColor;
                currentBadge.style.background = entityBg;
                currentBadge.style.borderColor = entityBorder;
            }

            const uploadBadge = document.getElementById('reconUploadTargetBadge');
            if (uploadBadge) {
                uploadBadge.textContent = `${entityName} (${currentReconEntity})`;
                uploadBadge.style.color = entityColor;
                uploadBadge.style.background = entityBg;
                uploadBadge.style.borderColor = entityBorder;
            }

            const backfillBadge = document.getElementById('reconBackfillTargetBadge');
            if (backfillBadge) {
                backfillBadge.textContent = `${entityName} (${currentReconEntity})`;
                backfillBadge.style.color = entityColor;
                backfillBadge.style.background = entityBg;
                backfillBadge.style.borderColor = entityBorder;
            }

            // Recargar datos para la entidad seleccionada manteniendo año y mes
            currentReconMonth = `${currentReconYear}-${currentReconMonthNum}`;
            loadReconciliationData(true);

            // Sincronización automática de buzón en segundo plano al cambiar de entidad
            autoSyncMailbox(currentReconEntity, true);
        });
    });

    const yearSelect = document.getElementById('reconYearSelect');
    if (yearSelect) {
        yearSelect.value = currentReconYear;
        yearSelect.addEventListener('change', (e) => {
            currentReconYear = e.target.value;
            currentReconMonth = `${currentReconYear}-${currentReconMonthNum}`;
            updateReconMonthDropdown();
            loadReconciliationData(false);
        });
    }

    const monthSelect = document.getElementById('reconMonthSelect');
    if (monthSelect) {
        monthSelect.value = currentReconMonthNum;
        monthSelect.addEventListener('change', (e) => {
            currentReconMonthNum = e.target.value;
            currentReconMonth = `${currentReconYear}-${currentReconMonthNum}`;
            loadReconciliationData(false);
        });
    }


    // Pestañas de Estatus
    const statusTabs = document.querySelectorAll('.recon-filter-pill');
    statusTabs.forEach(pill => {
        pill.addEventListener('click', () => {
            if (pill.dataset.duplicates === 'true') {
                currentReconOnlyDuplicates = !currentReconOnlyDuplicates;
                if (currentReconOnlyDuplicates) {
                    pill.classList.add('active');
                    pill.style.background = '#fbbf24';
                    pill.style.color = '#000';
                } else {
                    pill.classList.remove('active');
                    pill.style.background = 'rgba(245, 158, 11, 0.1)';
                    pill.style.color = '#fbbf24';
                }
                loadReconciliationTransactions();
                return;
            }

            statusTabs.forEach(p => {
                if (p.dataset.duplicates === 'true') return;
                p.classList.remove('active');
                p.style.background = p.dataset.status === 'CONCILIADO' ? 'rgba(16, 185, 129, 0.1)' :
                                     p.dataset.status === 'POR_REVISAR' ? 'rgba(234, 179, 8, 0.1)' :
                                     p.dataset.status === 'SIN_CFDI' ? 'rgba(239, 68, 68, 0.1)' : 'transparent';
                p.style.color = p.dataset.status === 'CONCILIADO' ? '#10b981' :
                                p.dataset.status === 'POR_REVISAR' ? '#eab308' :
                                p.dataset.status === 'SIN_CFDI' ? '#ef4444' : 'var(--text-main)';
            });
            pill.classList.add('active');
            pill.style.background = 'var(--text-main)';
            pill.style.color = '#000';
            currentReconStatus = pill.dataset.status;
            loadReconciliationTransactions();
        });
    });

    // Filtro por Cantidad Exacta $$
    const filterAmount = document.getElementById('reconFilterAmount');
    const btnClearAmount = document.getElementById('btnReconClearAmount');
    if (filterAmount) {
        let amtTimeout;
        filterAmount.addEventListener('input', (e) => {
            clearTimeout(amtTimeout);
            const val = e.target.value.trim();
            if (btnClearAmount) btnClearAmount.style.display = val ? 'inline-block' : 'none';
            amtTimeout = setTimeout(() => {
                currentReconAmount = val ? parseFloat(val) : null;
                loadReconciliationTransactions();
            }, 300);
        });
    }

    // Funciones globales para filtrar o limpiar por cantidad y duplicados
    window.clearReconAmountFilter = function() {
        const inp = document.getElementById('reconFilterAmount');
        if (inp) inp.value = '';
        const btn = document.getElementById('btnReconClearAmount');
        if (btn) btn.style.display = 'none';
        currentReconAmount = null;
        loadReconciliationTransactions();
    };

    window.filterByExactAmount = function(amt) {
        const inp = document.getElementById('reconFilterAmount');
        if (inp) inp.value = amt;
        const btn = document.getElementById('btnReconClearAmount');
        if (btn) btn.style.display = 'inline-block';
        currentReconAmount = Number(amt);
        loadReconciliationTransactions();
        const tableCard = document.getElementById('reconTableBody');
        if (tableCard) tableCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    window.toggleDuplicatesFilter = function(forceVal) {
        currentReconOnlyDuplicates = typeof forceVal === 'boolean' ? forceVal : !currentReconOnlyDuplicates;
        const pill = document.getElementById('reconFilterDuplicatesPill');
        if (pill) {
            if (currentReconOnlyDuplicates) {
                pill.classList.add('active');
                pill.style.background = '#fbbf24';
                pill.style.color = '#000';
            } else {
                pill.classList.remove('active');
                pill.style.background = 'rgba(245, 158, 11, 0.1)';
                pill.style.color = '#fbbf24';
            }
        }
        loadReconciliationTransactions();
    };

    // Filtro por Tipo de Flujo
    const filterTipo = document.getElementById('reconFilterTipo');
    if (filterTipo) {
        filterTipo.addEventListener('change', (e) => {
            currentReconTipo = e.target.value;
            loadReconciliationTransactions();
        });
    }

    // Buscador
    const searchInput = document.getElementById('reconSearchInput');
    if (searchInput) {
        if (currentReconSearch && !searchInput.value) {
            searchInput.value = currentReconSearch;
        } else {
            const urlParams = new URLSearchParams(window.location.search);
            const urlSearch = urlParams.get('search') || urlParams.get('uuid');
            if (urlSearch && !searchInput.value) {
                searchInput.value = urlSearch.trim();
                currentReconSearch = urlSearch.trim();
            }
        }
        let timeout;
        searchInput.addEventListener('input', (e) => {
            clearTimeout(timeout);
            timeout = setTimeout(() => {
                currentReconSearch = e.target.value.trim();
                loadReconciliationTransactions();
            }, 300);
        });
    }

    // Clic en badge de XMLs abre el modal de facturas del buzón
    const xmlMonthBadge = document.getElementById('reconXmlMonthBadge');
    if (xmlMonthBadge) {
        xmlMonthBadge.addEventListener('click', () => {
            const btnMailbox = document.getElementById('btnViewMailboxInvoices');
            if (btnMailbox) btnMailbox.click();
        });
    }

    // Clic en badge de estado de cuenta abre modal de carga de archivos
    const bankStatementBadgeEl = document.getElementById('reconBankStatementBadge');
    if (bankStatementBadgeEl) {
        bankStatementBadgeEl.addEventListener('click', () => {
            const btnUpload = document.getElementById('btnOpenUploadModal');
            if (btnUpload) btnUpload.click();
        });
        bankStatementBadgeEl.style.cursor = 'pointer';
    }

    // Botón de Auditar Mes con IA (Agente Auditor Fiscal)
    const btnRunFiscal = document.getElementById('btnRunFiscalAudit');
    if (btnRunFiscal) {
        btnRunFiscal.addEventListener('click', () => {
            loadFiscalAgentDiagnosis(currentReconMonth, currentReconEntity, true);
        });
    }

    // Botón de Sincronizar Correo IMAP manual
    const btnSyncMailbox = document.getElementById('btnSyncMailbox');
    if (btnSyncMailbox) {
        btnSyncMailbox.addEventListener('click', () => {
            autoSyncMailbox(currentReconEntity, false);
        });
    }

    // Sincronización automática al abrir el módulo
    autoSyncMailbox(currentReconEntity, true);

    // Auto-sincronización periódica cada 3 minutos en segundo plano si la vista está activa
    if (!window._reconAutoSyncInterval) {
        window._reconAutoSyncInterval = setInterval(() => {
            const reconSection = document.getElementById('view-reconciliation') || document.querySelector('.recon-container');
            if (reconSection && reconSection.style.display !== 'none') {
                autoSyncMailbox(currentReconEntity, true);
            }
        }, 180000);
    }

    // Botones de Exportación (específicos por RFC)
    const btnExportExcel = document.getElementById('btnExportExcel');
    if (btnExportExcel) {
        btnExportExcel.addEventListener('click', () => {
            const token = localStorage.getItem('dashboard_token');
            const url = `${API_BASE}/reconciliation/export/excel?month=${encodeURIComponent(currentReconMonth)}&account_rfc=${encodeURIComponent(currentReconEntity)}&token=${token}`;
            window.open(url, '_blank');
        });
    }

    const btnExportPdf = document.getElementById('btnExportPdfFaltantes');
    if (btnExportPdf) {
        btnExportPdf.addEventListener('click', () => {
            const token = localStorage.getItem('dashboard_token');
            const url = `${API_BASE}/reconciliation/export/pdf-faltantes?month=${encodeURIComponent(currentReconMonth)}&account_rfc=${encodeURIComponent(currentReconEntity)}&token=${token}`;
            window.open(url, '_blank');
        });
    }

    // Botón de Limpieza Automática de Duplicados
    const btnDeduplicate = document.getElementById('btnDeduplicateRecon');
    if (btnDeduplicate) {
        btnDeduplicate.addEventListener('click', async () => {
            const entityName = currentReconEntity === 'MEHA850118Q96' ? 'AMDI' : 'HIPHA';
            const confirmed = confirm(`¿Deseas buscar y eliminar automáticamente transacciones bancarias duplicadas para ${entityName} en el período actual (${currentReconMonth || 'Todos'})? Se conservará el registro principal y se eliminarán las copias idénticas.`);
            if (!confirmed) return;

            btnDeduplicate.disabled = true;
            const origHtml = btnDeduplicate.innerHTML;
            btnDeduplicate.innerHTML = `<span>⏳ Limpiando...</span>`;

            try {
                const res = await fetch(`${API_BASE}/reconciliation/deduplicate?account_rfc=${encodeURIComponent(currentReconEntity)}&month=${encodeURIComponent(currentReconMonth || '')}`, {
                    method: 'POST',
                    headers: getAuthHeaders()
                });

                const data = await res.json();
                if (data.success) {
                    alert(data.message);
                    loadReconciliationData(false);
                } else {
                    alert(`Aviso: ${data.detail || 'Error al depurar duplicados'}`);
                }
            } catch (err) {
                console.error("Error depurando duplicados:", err);
                alert(`Error al limpiar duplicados: ${err.message || 'Error de conexión'}`);
            } finally {
                btnDeduplicate.disabled = false;
                btnDeduplicate.innerHTML = origHtml;
            }
        });
    }

    const btnReprocess = document.getElementById('btnReprocessRecon');
    if (btnReprocess) {
        btnReprocess.addEventListener('click', async () => {
            const entityName = currentReconEntity === 'MEHA850118Q96' ? 'AMDI' : 'HIPHA';
            const confirmed = confirm(`¿Deseas reprocesar de forma integral todos los XMLs y transacciones bancarias para ${entityName}? Se re-analizarán Complementos de Pago (REPs), se reclasificarán nóminas como egresos y se conciliarán automáticamente pagos consolidados multi-factura.`);
            if (!confirmed) return;

            btnReprocess.disabled = true;
            const origHtml = btnReprocess.innerHTML;
            btnReprocess.innerHTML = `<span>⏳ Reprocesando...</span>`;

            try {
                const res = await fetch(`${API_BASE}/reconciliation/reprocess?account_rfc=${encodeURIComponent(currentReconEntity)}`, {
                    method: 'POST',
                    headers: getAuthHeaders()
                });

                const data = await res.json();
                if (data.success) {
                    alert(data.message);
                    loadReconciliationData(false);
                } else {
                    alert(`Aviso: ${data.detail || 'Error al reprocesar conciliación'}`);
                }
            } catch (err) {
                console.error("Error reprocesando conciliación:", err);
                alert(`Error al reprocesar: ${err.message || 'Error de conexión'}`);
            } finally {
                btnReprocess.disabled = false;
                btnReprocess.innerHTML = origHtml;
            }
        });
    }

    // Modal de Carga de Archivos
    initReconUploadModal();

    // Modal de Vinculación Manual
    initReconMatchModal();

    // Modal de Histórico Backfill
    initReconBackfillModal();

    // Modal de Facturas en Buzón
    initMailboxInvoicesModal();

    // Modales de Edición de Proyecto y Justificación (No Requiere CFDI)
    initProjectAndExemptionModals();

    // Modal de Resumen Mensual de Comprobación y Flujo
    initMonthlySummaryModal();
}


// Carga principal de datos y métricas
async function loadReconciliationData(refreshMonths = true) {
    try {
        const queryParams = new URLSearchParams();
        if (currentReconMonth) queryParams.append('month', currentReconMonth);
        queryParams.append('account_rfc', currentReconEntity);

        const res = await fetch(`${API_BASE}/reconciliation/overview?${queryParams.toString()}`, {
            headers: getAuthHeaders()
        });

        if (!res.ok) {
            throw new Error(`HTTP error ${res.status}`);
        }

        const data = await res.json();
        if (data.available_months) {
            availableReconMonths = data.available_months;
        }

        if (data.selected_month && data.selected_month.includes('-')) {
            currentReconMonth = data.selected_month;
            const parts = currentReconMonth.split('-');
            currentReconYear = parts[0];
            currentReconMonthNum = parts[1];
            const yearSelect = document.getElementById('reconYearSelect');
            if (yearSelect) yearSelect.value = currentReconYear;
        }

        // Actualizar selector cronológico de Enero a Diciembre
        updateReconMonthDropdown();

        // Actualizar KPIs (3 Tarjetas Claras: Ingresos Verde, Egresos Amarillo, Faltante Rojo)
        const k = data.kpis;
        const ingresosEl = document.getElementById('kpiReconIngresosBanco');
        if (ingresosEl) ingresosEl.textContent = `$${(k.total_ingresos_banco || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}`;

        const ingresosSubEl = document.getElementById('kpiReconIngresosSub');
        if (ingresosSubEl) {
            const countIng = k.count_ingresos_banco ?? 0;
            const concIng = k.count_ingresos_conciliados ?? countIng;
            let subTxt = `${countIng} abonos comerciales (${concIng} con CFDI amparado)`;
            if (k.count_traspasos_ingresos && k.count_traspasos_ingresos > 0) {
                subTxt += ` · ${k.count_traspasos_ingresos} traspaso(s) propio(s) ($${Number(k.total_traspasos_ingresos || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}) excluidos`;
            }
            ingresosSubEl.textContent = subTxt;
        }

        const egresosEl = document.getElementById('kpiReconEgresosBanco');
        if (egresosEl) egresosEl.textContent = `$${(k.total_egresos_banco || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}`;

        const egresosSubEl = document.getElementById('kpiReconEgresosSub');
        if (egresosSubEl) {
            const countEgr = k.count_egresos_banco ?? 0;
            const pct = k.pct_egresos_facturados ?? 0;
            let subEgrTxt = `${countEgr} cargos operativos (${pct}% amparado con CFDI)`;
            if (k.count_traspasos_egresos && k.count_traspasos_egresos > 0) {
                subEgrTxt += ` · ${k.count_traspasos_egresos} traspaso(s) propio(s) ($${Number(k.total_traspasos_egresos || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}) excluidos`;
            }
            egresosSubEl.textContent = subEgrTxt;
        }

        const sinCfdiEl = document.getElementById('kpiReconSinCFDI');
        if (sinCfdiEl) sinCfdiEl.textContent = `$${(k.monto_sin_cfdi || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}`;

        const sinCountEl = document.getElementById('kpiReconSinCFDICount');
        if (sinCountEl) {
            const noAplicaTxt = (k.count_no_aplica && k.count_no_aplica > 0) ? ` (${k.count_no_aplica} exentos/justificados)` : '';
            sinCountEl.textContent = `${k.count_sin_cfdi || 0} cargos por validar${noAplicaTxt}`;
        }

        // Actualizar KPIs Fila 2: Fiscales e IVA (IVA Ingresos, IVA Egresos Comprobados, Balance IVA)
        const ivaIngEl = document.getElementById('kpiReconIvaIngresos');
        if (ivaIngEl) ivaIngEl.textContent = `$${(k.iva_trasladado_ingresos || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}`;

        const ivaIngSubEl = document.getElementById('kpiReconIvaIngresosSub');
        if (ivaIngSubEl) {
            const subIng = (k.subtotal_ingresos_facturados || 0).toLocaleString('es-MX', {minimumFractionDigits: 2});
            const cntIng = k.count_ingresos_facturados || 0;
            ivaIngSubEl.textContent = `Subtotal cobrado: $${subIng} (${cntIng} facturas cobradas)`;
        }

        const ivaEgrEl = document.getElementById('kpiReconIvaEgresos');
        if (ivaEgrEl) ivaEgrEl.textContent = `$${(k.iva_acreditable_egresos || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}`;

        const ivaEgrSubEl = document.getElementById('kpiReconIvaEgresosSub');
        if (ivaEgrSubEl) {
            const subEgr = (k.subtotal_egresos_comprobados || 0).toLocaleString('es-MX', {minimumFractionDigits: 2});
            const cntEgr = k.count_egresos_comprobados || 0;
            ivaEgrSubEl.textContent = `Subtotal deducible: $${subEgr} (${cntEgr} facturas amparadas)`;
        }

        const balIvaEl = document.getElementById('kpiReconBalanceIva');
        const balIvaSubEl = document.getElementById('kpiReconBalanceIvaSub');
        const balIvaBadgeEl = document.getElementById('kpiReconBalanceIvaBadge');
        if (balIvaEl) {
            const bal = k.balance_iva_estimado || 0;
            const absBal = Math.abs(bal).toLocaleString('es-MX', {minimumFractionDigits: 2});
            if (bal > 0) {
                balIvaEl.textContent = `$${absBal}`;
                balIvaEl.style.color = '#e879f9';
                if (balIvaBadgeEl) {
                    balIvaBadgeEl.textContent = 'A Cargo';
                    balIvaBadgeEl.style.background = 'rgba(232, 121, 249, 0.15)';
                    balIvaBadgeEl.style.color = '#e879f9';
                }
                if (balIvaSubEl) balIvaSubEl.textContent = 'IVA neto preliminar a pagar estimado';
            } else if (bal < 0) {
                balIvaEl.textContent = `+$${absBal}`;
                balIvaEl.style.color = '#34d399';
                if (balIvaBadgeEl) {
                    balIvaBadgeEl.textContent = 'A Favor';
                    balIvaBadgeEl.style.background = 'rgba(16, 185, 129, 0.15)';
                    balIvaBadgeEl.style.color = '#34d399';
                }
                if (balIvaSubEl) balIvaSubEl.textContent = 'Saldo a favor preliminar de IVA';
            } else {
                balIvaEl.textContent = '$0.00';
                balIvaEl.style.color = 'var(--text-muted)';
                if (balIvaBadgeEl) {
                    balIvaBadgeEl.textContent = 'Equilibrado';
                    balIvaBadgeEl.style.background = 'rgba(148, 163, 184, 0.15)';
                    balIvaBadgeEl.style.color = 'var(--text-muted)';
                }
                if (balIvaSubEl) balIvaSubEl.textContent = 'Sin diferencia preliminar de IVA';
            }
        }

        // Actualizar badge del contador de posibles duplicados
        const dupBadge = document.getElementById('reconDuplicatesBadgeCount');
        const dupPill = document.getElementById('reconFilterDuplicatesPill');
        if (dupBadge) {
            const countDup = k.count_posibles_duplicados || 0;
            dupBadge.textContent = countDup;
            dupBadge.style.display = countDup > 0 ? 'inline-block' : 'none';
            if (dupPill) {
                dupPill.title = countDup > 0 
                    ? `Se detectaron ${countDup} movimientos con importes repetidos ($${Number(k.monto_posibles_duplicados || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}). Clic para filtrarlos.`
                    : 'No se detectaron importes duplicados en este período.';
            }
        }

        // Actualizar Badge de Salud / Check Mensual al 100%
        const monthStatusBadge = document.getElementById('reconMonthStatusBadge');
        if (monthStatusBadge) {
            const totalTx = k.total_transacciones || 0;
            const countSin = k.count_sin_cfdi || 0;
            const countNoAplica = k.count_no_aplica || 0;
            const mesCompleto = k.mes_completo || false;

            if (totalTx === 0) {
                monthStatusBadge.style.background = 'rgba(255, 255, 255, 0.04)';
                monthStatusBadge.style.borderColor = 'var(--border-color)';
                monthStatusBadge.style.color = 'var(--text-muted)';
                monthStatusBadge.style.boxShadow = 'none';
                monthStatusBadge.innerHTML = `<span>ℹ️ Sin movimientos en este mes</span>`;
                monthStatusBadge.title = 'No hay movimientos bancarios registrados en este período';
            } else if (mesCompleto) {
                monthStatusBadge.style.background = 'rgba(16, 185, 129, 0.16)';
                monthStatusBadge.style.borderColor = 'rgba(16, 185, 129, 0.45)';
                monthStatusBadge.style.color = '#34d399';
                monthStatusBadge.style.boxShadow = '0 0 12px rgba(16, 185, 129, 0.2)';
                const extraTxt = countNoAplica > 0 ? ` (${countNoAplica} justificados)` : '';
                monthStatusBadge.innerHTML = `<span>✅ MES CONCILIADO AL 100%${extraTxt}</span>`;
                monthStatusBadge.title = 'Todos los gastos de este mes cuentan con factura fiscal digital o están debidamente justificados';
            } else {
                monthStatusBadge.style.background = 'rgba(245, 158, 11, 0.12)';
                monthStatusBadge.style.borderColor = 'rgba(245, 158, 11, 0.35)';
                monthStatusBadge.style.color = '#fbbf24';
                monthStatusBadge.style.boxShadow = 'none';
                monthStatusBadge.innerHTML = `<span>⏳ EN PROCESO (${countSin} por validar)</span>`;
                monthStatusBadge.title = `${countSin} egresos pendientes por validar o vincular a comprobante fiscal`;
            }
        }

        // Actualizar contador del buzón
        currentReconMailboxCount = k.facturas_disponibles_count || 0;
        const mailboxBadge = document.getElementById('reconMailboxCountBadge');
        if (mailboxBadge) {
            mailboxBadge.textContent = currentReconMailboxCount;
        }

        // 1. Actualizar Indicador de XMLs cargados en el mes (Ingresos y Egresos)
        const xmlBadge = document.getElementById('reconXmlMonthBadge');
        const xmlTotalEl = document.getElementById('reconXmlTotalMonth');
        const xmlIngresosEl = document.getElementById('reconXmlIngresosMonth');
        const xmlEgresosEl = document.getElementById('reconXmlEgresosMonth');
        if (xmlBadge) {
            const totXml = k.total_xml_mes || 0;
            const ingXml = k.count_xml_ingresos || 0;
            const egrXml = k.count_xml_egresos || 0;
            if (xmlTotalEl) xmlTotalEl.textContent = totXml;
            if (xmlIngresosEl) xmlIngresosEl.textContent = `${ingXml} Ing`;
            if (xmlEgresosEl) xmlEgresosEl.textContent = `${egrXml} Egr`;
            xmlBadge.title = `Mes ${currentReconMonth || ''}: ${totXml} facturas CFDI (${ingXml} ingresos cobrados/emitidos · ${egrXml} egresos de proveedores). Clic para ver facturas del buzón.`;
        }

        // 2. Actualizar Indicador de Estado de Cuenta Adjunto (BBVA Fiscal)
        const bankStatementBadge = document.getElementById('reconBankStatementBadge');
        const bankStatementLabel = document.getElementById('reconBankStatementLabel');
        if (bankStatementBadge && bankStatementLabel) {
            const hasBank = Boolean(k.has_bank_statement);
            const countBank = k.count_bank_statement_txs || 0;
            const bankName = k.bank_statement_name || 'BBVA Fiscal';

            if (hasBank && countBank > 0) {
                bankStatementBadge.style.background = 'rgba(16, 185, 129, 0.08)';
                bankStatementBadge.style.borderColor = 'rgba(16, 185, 129, 0.3)';
                bankStatementBadge.style.color = '#34d399';
                bankStatementLabel.innerHTML = `🏦 ${bankName}: <strong style="color: #34d399;">✓ Adjunto (${countBank} movs)</strong>`;
                bankStatementBadge.title = `Estado de cuenta oficial ${bankName} cargado con ${countBank} transacciones para este período.`;
            } else {
                bankStatementBadge.style.background = 'rgba(245, 158, 11, 0.08)';
                bankStatementBadge.style.borderColor = 'rgba(245, 158, 11, 0.3)';
                bankStatementBadge.style.color = '#fbbf24';
                bankStatementLabel.innerHTML = `🏦 ${bankName}: <strong style="color: #fbbf24;">⚠️ Sin estado de cuenta</strong>`;
                bankStatementBadge.title = `Aún no se ha adjuntado el estado de cuenta bancario oficial (${bankName}) para este período. Haz clic para subir el archivo PDF/CSV.`;
            }
        }

        // Cargar lista de transacciones
        await loadReconciliationTransactions();

        // Cargar diagnóstico del Agente Auditor Fiscal de forma asíncrona
        loadFiscalAgentDiagnosis(currentReconMonth, currentReconEntity);

    } catch (err) {
        console.error("Error al cargar conciliación:", err);
    }
}

// ==========================================================================
// AGENTE AUDITOR FISCAL & CONTABLE
// ==========================================================================
let isFiscalAgentAuditing = false;

async function loadFiscalAgentDiagnosis(month, entityRfc, forceAi = false) {
    if (!month || !entityRfc) return;

    const summaryEl = document.getElementById('reconAgentSummary');
    const badgeEl = document.getElementById('reconAgentStatusBadge');
    const btnRun = document.getElementById('btnRunFiscalAudit');
    const btnText = document.getElementById('btnRunFiscalAuditText');

    if (forceAi) {
        if (isFiscalAgentAuditing) return;
        isFiscalAgentAuditing = true;
        if (btnRun) btnRun.disabled = true;
        if (btnText) btnText.textContent = 'Auditoría en proceso...';
    }

    if (summaryEl && forceAi) {
        summaryEl.innerHTML = `<span style="color: #38bdf8;">⚡ <strong>El Agente Auditor Fiscal está analizando el periodo con Inteligencia Artificial...</strong><br>Evaluando balances de IVA, proyectando deducciones, detectando compras sin CFDI y vigilando complementos de pago PPD.</span>`;
    }

    try {
        let data;
        if (forceAi) {
            const res = await fetch(`${API_BASE}/reconciliation/agent-audit`, {
                method: 'POST',
                headers: {
                    ...getAuthHeaders(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    month: month,
                    account_rfc: entityRfc,
                    use_ai: true
                })
            });
            if (!res.ok) throw new Error(`HTTP error ${res.status}`);
            data = await res.json();
        } else {
            const res = await fetch(`${API_BASE}/reconciliation/agent-diagnosis?month=${encodeURIComponent(month)}&account_rfc=${encodeURIComponent(entityRfc)}&use_ai=true`, {
                headers: getAuthHeaders()
            });
            if (!res.ok) throw new Error(`HTTP error ${res.status}`);
            data = await res.json();
        }

        // Renderizar estatus del mes
        if (badgeEl) {
            badgeEl.className = 'webhealth-badge';
            if (data.health_level === 'MES_COMPLETO') {
                badgeEl.classList.add('badge-healthy');
                badgeEl.textContent = 'MES COMPLETO (100%)';
            } else if (data.health_level === 'ALERTA_FISCAL') {
                badgeEl.classList.add('badge-critical');
                badgeEl.textContent = 'ALERTA FISCAL';
            } else {
                badgeEl.classList.add('badge-warning');
                badgeEl.textContent = `POR REVISAR (${data.completion_pct || 0}%)`;
            }
        }

        // Renderizar resumen ejecutivo
        if (summaryEl) {
            summaryEl.innerHTML = formatWebHealthMarkdown(data.agent_summary);
        }
    } catch (err) {
        console.error('Error al cargar diagnóstico del Agente Auditor Fiscal:', err);
        if (summaryEl && forceAi) {
            summaryEl.innerHTML = `<span style="color: #f87171;">⚠️ No se pudo completar la auditoría con IA. Reintenta en unos instantes.</span>`;
        }
    } finally {
        if (forceAi) {
            isFiscalAgentAuditing = false;
            if (btnRun) btnRun.disabled = false;
            if (btnText) btnText.textContent = 'Auditar Mes con IA';
        }
    }
}

// Cargar y renderizar tabla de transacciones
async function loadReconciliationTransactions() {
    const tbody = document.getElementById('reconTableBody');
    if (!tbody) return;

    // Limpiar selección por lote al refrescar datos
    clearReconBatchSelection(false);

    tbody.innerHTML = `
        <tr>
            <td colspan="9" style="padding: 2.5rem; text-align: center; color: var(--text-muted);">
                <div class="spinner" style="margin: 0 auto 0.5rem auto;"></div>
                Consultando transacciones...
            </td>
        </tr>
    `;

    try {
        const params = new URLSearchParams();
        params.append('account_rfc', currentReconEntity);
        if (currentReconMonth) params.append('month', currentReconMonth);
        if (currentReconStatus && currentReconStatus !== 'ALL') params.append('status', currentReconStatus);
        if (currentReconTipo && currentReconTipo !== 'ALL') params.append('tipo', currentReconTipo);
        if (currentReconSearch) params.append('search', currentReconSearch);
        if (currentReconAmount !== null && !isNaN(currentReconAmount)) params.append('amount', currentReconAmount);
        if (currentReconOnlyDuplicates) params.append('only_duplicates', 'true');

        const res = await fetch(`${API_BASE}/reconciliation/transactions?${params.toString()}`, {
            headers: getAuthHeaders()
        });

        if (!res.ok) throw new Error(`HTTP error ${res.status}`);

        const txs = await res.json();

        if (txs.length === 0) {
            const entityLabel = currentReconEntity === 'MEHA850118Q96' ? 'AMDI' : 'HIPHA';
            if (currentReconOnlyDuplicates) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="9" style="padding: 3rem 1.5rem; text-align: center; color: var(--text-muted);">
                            <div style="font-size: 2.2rem; margin-bottom: 0.5rem;">🎉</div>
                            <div style="font-size: 1.05rem; font-weight: 700; color: #34d399; margin-bottom: 0.35rem;">
                                No se encontraron importes duplicados
                            </div>
                            <div style="font-size: 0.84rem; color: var(--text-muted); margin-bottom: 1.1rem;">
                                No hay transacciones con montos repetidos para los filtros actuales en este período.
                            </div>
                            <button type="button" onclick="toggleDuplicatesFilter(false)" style="background: rgba(255,255,255,0.06); color: var(--text-main); border: 1px solid var(--border-color); padding: 0.45rem 1.1rem; border-radius: 8px; cursor: pointer; font-size: 0.82rem; font-weight: 600;">
                                Ver todos los movimientos
                            </button>
                        </td>
                    </tr>
                `;
                return;
            } else if (currentReconAmount !== null && !isNaN(currentReconAmount)) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="9" style="padding: 3rem 1.5rem; text-align: center; color: var(--text-muted);">
                            <div style="font-size: 2rem; margin-bottom: 0.5rem;">🔍</div>
                            <div style="font-size: 1rem; font-weight: 600; color: var(--text-main); margin-bottom: 0.35rem;">
                                No se encontraron movimientos con importe de $${Number(currentReconAmount).toLocaleString('es-MX', {minimumFractionDigits: 2})}
                            </div>
                            <div style="font-size: 0.84rem; color: var(--text-muted); margin-bottom: 1rem;">
                                Prueba con otra cantidad o limpia el filtro para ver todo el estado de cuenta.
                            </div>
                            <button type="button" onclick="clearReconAmountFilter()" style="background: rgba(56, 189, 248, 0.1); color: var(--accent-cyan); border: 1px solid rgba(56, 189, 248, 0.25); padding: 0.45rem 1rem; border-radius: 6px; cursor: pointer; font-size: 0.82rem; font-weight: 600;">
                                ✕ Limpiar filtro de cantidad
                            </button>
                        </td>
                    </tr>
                `;
                return;
            } else if (currentReconMailboxCount > 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="9" style="padding: 3.5rem 1.5rem; text-align: center;">
                            <div style="font-size: 2.6rem; margin-bottom: 0.75rem;">📥</div>
                            <div style="font-size: 1.15rem; font-weight: 700; color: var(--text-main); margin-bottom: 0.45rem;">
                                Hay ${currentReconMailboxCount} facturas CFDI recibidas en el buzón para ${entityLabel}
                            </div>
                            <div style="font-size: 0.86rem; color: var(--text-muted); max-width: 580px; margin: 0 auto 1.35rem auto; line-height: 1.55;">
                                Las facturas enviadas a tu correo ya están registradas y listas en el sistema. Para verlas conciliadas en esta tabla, sube tu <strong>estado de cuenta bancario BBVA (.CSV o .XLSX)</strong> usando el botón verde <strong>+ Cargar XMLs / CSV</strong>.
                            </div>
                            <button type="button" onclick="openMailboxInvoicesModal()" style="background: rgba(167, 139, 250, 0.2); color: #c4b5fd; border: 1px solid rgba(167, 139, 250, 0.4); padding: 0.65rem 1.35rem; border-radius: 8px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 0.5rem; font-size: 0.88rem; transition: all 0.2s;">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                                <span>Ver las ${currentReconMailboxCount} facturas recibidas en el buzón</span>
                            </button>
                        </td>
                    </tr>
                `;
            } else {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="9" style="padding: 3rem; text-align: center; color: var(--text-muted);">
                            <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.5" style="margin: 0 auto 0.5rem auto; display: block; opacity: 0.5;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                            No se encontraron movimientos bancarios para los filtros seleccionados.
                        </td>
                    </tr>
                `;
            }
            return;
        }

        let html = '';

        // Banner informativo si está activo el modo duplicados o filtro por importe
        if (currentReconOnlyDuplicates) {
            html += `
                <tr style="background: rgba(245, 158, 11, 0.08); border-bottom: 1px solid rgba(245, 158, 11, 0.25);">
                    <td colspan="9" style="padding: 0.75rem 1.1rem; font-size: 0.82rem; color: #fbbf24;">
                        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.6rem;">
                            <div style="display: flex; align-items: center; gap: 0.5rem;">
                                <span style="font-size: 1rem;">🔁</span>
                                <span><strong>Modo de detección activo:</strong> Mostrando únicamente movimientos con importes repetidos ($$) en este período (${txs.length} transacciones). Revisa las fechas y conceptos para identificar cargos duplicados o errores de captura.</span>
                            </div>
                            <button type="button" onclick="toggleDuplicatesFilter(false)" style="background: rgba(245, 158, 11, 0.15); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.35); border-radius: 6px; padding: 0.25rem 0.65rem; cursor: pointer; font-size: 0.75rem; font-weight: 600;">✕ Salir del modo duplicados</button>
                        </div>
                    </td>
                </tr>
            `;
        } else if (currentReconAmount !== null && !isNaN(currentReconAmount)) {
            html += `
                <tr style="background: rgba(56, 189, 248, 0.08); border-bottom: 1px solid rgba(56, 189, 248, 0.25);">
                    <td colspan="9" style="padding: 0.75rem 1.1rem; font-size: 0.82rem; color: var(--accent-cyan);">
                        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.6rem;">
                            <div style="display: flex; align-items: center; gap: 0.5rem;">
                                <span style="font-size: 1rem;">💲</span>
                                <span><strong>Filtrando por importe:</strong> Mostrando ${txs.length} movimiento(s) con cantidad de ~$${Number(currentReconAmount).toLocaleString('es-MX', {minimumFractionDigits: 2})}.</span>
                            </div>
                            <button type="button" onclick="clearReconAmountFilter()" style="background: rgba(56, 189, 248, 0.15); color: var(--accent-cyan); border: 1px solid rgba(56, 189, 248, 0.35); border-radius: 6px; padding: 0.25rem 0.65rem; cursor: pointer; font-size: 0.75rem; font-weight: 600;">✕ Quitar filtro de importe</button>
                        </div>
                    </td>
                </tr>
            `;
        }

        txs.forEach(t => {
            const isCargo = t.tipo === 'EGRESO';
            const tipoBadge = isCargo 
                ? `<span style="background: rgba(239, 68, 68, 0.12); color: #f87171; border: 1px solid rgba(239,68,68,0.25); padding: 0.15rem 0.45rem; border-radius: 4px; font-size: 0.7rem; font-weight: 700;">CARGO</span>`
                : `<span style="background: rgba(59, 130, 246, 0.12); color: #60a5fa; border: 1px solid rgba(59,130,246,0.25); padding: 0.15rem 0.45rem; border-radius: 4px; font-size: 0.7rem; font-weight: 700;">ABONO</span>`;

            const bancoBadge = (t.banco && t.banco !== 'BBVA')
                ? `<span style="background: rgba(168, 85, 247, 0.12); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.25); padding: 0.15rem 0.45rem; border-radius: 4px; font-size: 0.7rem; font-weight: 700;">💳 ${escapeHtml(t.banco)}</span>`
                : '';

            // Status Badge
            let statusBadge = '';
            if (t.status_conciliacion === 'CONCILIADO_DIRECTO') {
                statusBadge = `<span style="background: rgba(16, 185, 129, 0.16); color: #34d399; border: 1px solid rgba(16,185,129,0.4); padding: 0.25rem 0.65rem; border-radius: 12px; font-size: 0.75rem; font-weight: 700; display: inline-flex; align-items: center; gap: 0.3rem;">⚡ Conciliado Directo</span>`;
            } else if (t.status_conciliacion === 'CONCILIADO_POR_REGLA') {
                statusBadge = `<span style="background: rgba(56, 189, 248, 0.16); color: #38bdf8; border: 1px solid rgba(56,189,248,0.4); padding: 0.25rem 0.65rem; border-radius: 12px; font-size: 0.75rem; font-weight: 700; display: inline-flex; align-items: center; gap: 0.3rem;">📋 Conciliado x Regla</span>`;
            } else if (t.status_conciliacion === 'CONCILIADO') {
                statusBadge = `<span style="background: rgba(16, 185, 129, 0.12); color: #34d399; border: 1px solid rgba(16,185,129,0.3); padding: 0.25rem 0.65rem; border-radius: 12px; font-size: 0.75rem; font-weight: 700; display: inline-flex; align-items: center; gap: 0.3rem;">✓ Conciliado</span>`;
            } else if (t.status_conciliacion === 'POR_REVISAR') {
                statusBadge = `<span style="background: rgba(234, 179, 8, 0.12); color: #facc15; border: 1px solid rgba(234,179,8,0.3); padding: 0.25rem 0.65rem; border-radius: 12px; font-size: 0.75rem; font-weight: 700; display: inline-flex; align-items: center; gap: 0.3rem;">⏳ Por Revisar</span>`;
            } else if (t.status_conciliacion === 'NO_APLICA' || t.status_conciliacion === 'EXENTO') {
                statusBadge = `<span style="background: rgba(148, 163, 184, 0.12); color: #94a3b8; border: 1px solid rgba(148,163,184,0.3); padding: 0.25rem 0.65rem; border-radius: 12px; font-size: 0.75rem; font-weight: 700; display: inline-flex; align-items: center; gap: 0.3rem;">🚫 No requiere CFDI</span>`;
            } else {
                statusBadge = `<span style="background: rgba(239, 68, 68, 0.12); color: #f87171; border: 1px solid rgba(239,68,68,0.3); padding: 0.25rem 0.65rem; border-radius: 12px; font-size: 0.75rem; font-weight: 700; display: inline-flex; align-items: center; gap: 0.3rem;">Por validar</span>`;
            }

            // Comprobante Fiscal info
            let cfdiHtml = '';
            if (t.cfdi) {
                const contraparte = isCargo ? (t.cfdi.nombre_emisor || t.cfdi.rfc_emisor) : (t.cfdi.nombre_receptor || t.cfdi.rfc_receptor);
                const isRep = (t.metodo_pago === 'PAGO' || t.is_complemento_pago || (t.cfdi && t.cfdi.is_complemento_pago));
                const repBadge = isRep ? `<span style="background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16,185,129,0.4); padding: 1px 6px; border-radius: 4px; font-weight: 700; font-size: 0.68rem; margin-left: 4px;">📥 Pago Recibido (Ampara PPD)</span>` : '';
                cfdiHtml = `
                    <div style="font-size: 0.83rem;">
                        <div style="font-weight: 600; color: var(--text-main); line-height: 1.3;">${escapeHtml(contraparte || t.contraparte || 'Sin nombre')} ${repBadge}</div>
                        <div style="display: flex; gap: 0.4rem; align-items: center; margin-top: 3px; font-size: 0.72rem; color: var(--text-muted); font-family: monospace;">
                            <span style="color: var(--accent-cyan);">${escapeHtml(t.metodo_pago || 'PUE')}</span>
                            <span>•</span>
                            <span>UUID: ${t.cfdi.uuid.slice(0, 16)}...</span>
                        </div>
                    </div>
                `;
            } else if (t.uuid_cfdi) {
                cfdiHtml = `
                    <div style="font-size: 0.83rem;">
                        <div style="font-weight: 600; color: var(--text-main);">${escapeHtml(t.contraparte || 'Factura vinculada')}</div>
                        <div style="font-size: 0.72rem; color: var(--text-muted); font-family: monospace; margin-top: 2px;">UUID: ${t.uuid_cfdi.slice(0, 16)}...</div>
                    </div>
                `;
            } else if (t.status_conciliacion === 'NO_APLICA' || t.status_conciliacion === 'EXENTO') {
                cfdiHtml = `<div style="font-size: 0.78rem; color: #94a3b8; line-height: 1.35;"><span style="color: var(--accent-cyan);">Justificado:</span> ${escapeHtml(t.nota_revision || 'No sujeto a factura comercial')}</div>`;
            } else if (t.status_conciliacion === 'POR_REVISAR' && t.nota_revision) {
                cfdiHtml = `<div style="font-size: 0.78rem; color: #facc15; line-height: 1.3;">${escapeHtml(t.nota_revision)}</div>`;
            } else {
                cfdiHtml = `<div style="font-size: 0.78rem; color: var(--text-muted); line-height: 1.3;">${escapeHtml(t.nota_revision || 'Sin factura registrada')}</div>`;
            }

            // Desglose Fiscal (14 columnas maestro)
            let fiscalHtml = '';
            const subtotalVal = Number(t.subtotal || 0);
            const ivaVal = isCargo ? Number(t.iva_egresos || 0) : Number(t.iva_ingresos || 0);
            const retVal = Number(t.retencion_isr || 0);

            if (subtotalVal > 0 || ivaVal > 0 || retVal > 0) {
                fiscalHtml = `
                    <div style="font-size: 0.74rem; line-height: 1.35; text-align: right; font-family: monospace;">
                        <div style="color: var(--text-main);">Sub: $${subtotalVal.toLocaleString('es-MX', {minimumFractionDigits: 2})}</div>
                        <div style="color: ${ivaVal > 0 ? (isCargo ? '#f87171' : '#34d399') : 'var(--text-muted)'};">IVA: $${ivaVal.toLocaleString('es-MX', {minimumFractionDigits: 2})}</div>
                        ${retVal > 0 ? `<div style="color: #fbbf24;">Ret ISR: -$${retVal.toLocaleString('es-MX', {minimumFractionDigits: 2})}</div>` : ''}
                    </div>
                `;
            } else {
                fiscalHtml = `<div style="font-size: 0.74rem; color: var(--text-muted); text-align: right;">-</div>`;
            }

            // Acciones con botón de eliminar
            const deleteBtnHtml = `
                <button type="button" onclick="deleteTransaction(${t.id})" title="Eliminar este movimiento bancario" style="background: rgba(239, 68, 68, 0.08); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.25); border-radius: 6px; padding: 0.3rem 0.45rem; cursor: pointer; font-size: 0.75rem; display: inline-flex; align-items: center; justify-content: center; transition: all 0.15s;">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
            `;

            let actionsHtml = '';
            if (t.status_conciliacion === 'POR_REVISAR' && t.uuid_cfdi) {
                actionsHtml = `
                    <div style="display: flex; gap: 0.35rem; justify-content: center; align-items: center; flex-wrap: wrap;">
                        <button type="button" onclick="approveMatchSuggestion(${t.id}, '${t.uuid_cfdi}')" title="Aprobar coincidencia sugerida" style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16,185,129,0.3); border-radius: 6px; padding: 0.3rem 0.5rem; cursor: pointer; font-size: 0.75rem; font-weight: 600;">✓ Aprobar</button>
                        <button type="button" onclick="openMatchManualModal(${t.id}, '${escapeHtml(t.concepto)}', ${t.monto}, '${t.fecha}', '${t.tipo}')" title="Buscar otra factura" style="background: rgba(255, 255, 255, 0.05); color: var(--text-muted); border: 1px solid var(--border-color); border-radius: 6px; padding: 0.3rem 0.45rem; cursor: pointer; font-size: 0.75rem;">🔍</button>
                        ${deleteBtnHtml}
                    </div>
                `;
            } else if (t.status_conciliacion === 'SIN_CFDI' || t.status_conciliacion === 'POR_REVISAR') {
                actionsHtml = `
                    <div style="display: flex; gap: 0.35rem; justify-content: center; align-items: center; flex-wrap: wrap;">
                        <button type="button" onclick="openMatchManualModal(${t.id}, '${escapeHtml(t.concepto)}', ${t.monto}, '${t.fecha}', '${t.tipo}')" title="Vincular factura manualmente" style="background: rgba(56, 189, 248, 0.1); color: #38bdf8; border: 1px solid rgba(56,189,248,0.25); border-radius: 6px; padding: 0.3rem 0.6rem; cursor: pointer; font-size: 0.75rem; font-weight: 600;">+ Vincular</button>
                        <button type="button" onclick="openMarkNoAplicaModal(${t.id}, '${escapeHtml(t.concepto)}', ${t.monto}, '${t.fecha}')" title="Marcar como movimiento que no requiere factura (SAT, Tarjeta, Traspaso)" style="background: rgba(148, 163, 184, 0.1); color: #94a3b8; border: 1px solid rgba(148,163,184,0.25); border-radius: 6px; padding: 0.3rem 0.5rem; cursor: pointer; font-size: 0.72rem;">🚫 No CFDI</button>
                        ${deleteBtnHtml}
                    </div>
                `;
            } else if (t.status_conciliacion === 'NO_APLICA' || t.status_conciliacion === 'EXENTO') {
                actionsHtml = `
                    <div style="display: flex; gap: 0.35rem; justify-content: center; align-items: center; flex-wrap: wrap;">
                        <button type="button" onclick="revertTransactionSinCfdi(${t.id})" title="Desmarcar y volver a requerir factura" style="background: transparent; color: var(--text-muted); border: 1px solid var(--border-color); border-radius: 6px; padding: 0.3rem 0.55rem; cursor: pointer; font-size: 0.72rem;">Desmarcar</button>
                        ${deleteBtnHtml}
                    </div>
                `;
            } else if (['CONCILIADO', 'CONCILIADO_DIRECTO', 'CONCILIADO_POR_REGLA'].includes(t.status_conciliacion)) {
                actionsHtml = `
                    <div style="display: flex; gap: 0.35rem; justify-content: center; align-items: center; flex-wrap: wrap;">
                        <button type="button" onclick="unmatchTransaction(${t.id})" title="Desvincular factura" style="background: transparent; color: var(--text-muted); border: 1px solid var(--border-color); border-radius: 6px; padding: 0.3rem 0.55rem; cursor: pointer; font-size: 0.72rem;">Desvincular</button>
                        ${deleteBtnHtml}
                    </div>
                `;
            } else {
                actionsHtml = `
                    <div style="display: flex; justify-content: center; align-items: center;">
                        ${deleteBtnHtml}
                    </div>
                `;
            }

            // Detección de posibles duplicados por importe
            const isDuplicate = Boolean(t.is_possible_duplicate || (t.duplicate_count && t.duplicate_count > 1));
            const duplicateBadge = isDuplicate ? `
                <div style="margin-top: 3px;">
                    <button type="button" onclick="filterByExactAmount(${t.monto})" title="Hay ${t.duplicate_count} movimientos con este mismo importe ($${Number(t.monto).toLocaleString('es-MX', {minimumFractionDigits: 2})}) en esta misma fecha. Haz clic para filtrarlos y comparar posibles duplicados" style="background: rgba(245, 158, 11, 0.15); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.35); border-radius: 4px; padding: 0.12rem 0.45rem; font-size: 0.68rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 0.25rem; transition: all 0.15s;">
                        <span>⚠️ ${t.duplicate_count} con este $$</span>
                    </button>
                </div>
            ` : '';

            const rowBorderLeft = isDuplicate ? 'border-left: 3px solid rgba(245, 158, 11, 0.7);' : '';

            html += `
                <tr id="recon-row-${t.id}" style="${rowBorderLeft} border-bottom: 1px solid var(--border-color); transition: background 0.15s;" onmouseover="if(!this.classList.contains('selected-row')) this.style.background='rgba(255,255,255,0.02)'" onmouseout="if(!this.classList.contains('selected-row')) this.style.background='transparent'">
                    <td style="padding: 0.85rem 0.6rem 0.85rem 1.1rem; text-align: center;">
                        <input type="checkbox" class="recon-row-checkbox" value="${t.id}" data-id="${t.id}" onchange="updateReconBatchSelection()" style="accent-color: var(--accent-cyan); width: 16px; height: 16px; cursor: pointer;">
                    </td>
                    <td style="padding: 0.85rem 0.9rem; font-size: 0.82rem; color: var(--text-muted); font-family: monospace;">${formatDateDisplay(t.fecha)}</td>
                    <td style="padding: 0.85rem 0.9rem; font-size: 0.82rem; font-weight: 600; white-space: nowrap;">
                        <button type="button" onclick="openEditProjectModal(${t.id}, '${escapeHtml(t.area_proyecto || 'General')}', '${escapeHtml(t.concepto)}', ${t.monto}, '${t.fecha}')" title="Click para editar o asignar Proyecto / Área" style="background: rgba(56, 189, 248, 0.08); color: var(--accent-cyan); border: 1px solid rgba(56, 189, 248, 0.25); padding: 0.25rem 0.55rem; border-radius: 6px; font-size: 0.75rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 0.35rem; transition: all 0.15s;">
                            <span>${escapeHtml(t.area_proyecto || 'General')}</span>
                            <span style="opacity: 0.65; font-size: 0.7rem;">✏️</span>
                        </button>
                    </td>
                    <td style="padding: 0.85rem 0.9rem; font-weight: 500; color: var(--text-main); font-size: 0.84rem; max-width: 300px;">
                        <div style="line-height: 1.35; word-break: break-word;">${escapeHtml(t.concepto)}</div>
                        <div style="margin-top: 4px; display: flex; align-items: center; flex-wrap: wrap; gap: 0.3rem;">${tipoBadge}${bancoBadge}</div>
                    </td>
                    <td style="padding: 0.85rem 0.9rem; text-align: right; font-weight: 700; font-size: 0.92rem; color: ${isCargo ? '#f87171' : '#34d399'}; white-space: nowrap;">
                        <div>${isCargo ? '-' : '+'}$${Number(t.monto).toLocaleString('es-MX', {minimumFractionDigits: 2})}</div>
                        ${duplicateBadge}
                    </td>
                    <td style="padding: 0.85rem 0.9rem; text-align: center; white-space: nowrap;">${statusBadge}</td>
                    <td style="padding: 0.85rem 0.9rem;">${cfdiHtml}</td>
                    <td style="padding: 0.85rem 0.9rem; text-align: right;">${fiscalHtml}</td>
                    <td style="padding: 0.85rem 0.9rem; text-align: center;">${actionsHtml}</td>
                </tr>
            `;
        });

        tbody.innerHTML = html;

    } catch (err) {
        console.error("Error cargando transacciones:", err);
        tbody.innerHTML = `
            <tr>
                <td colspan="9" style="padding: 2.5rem; text-align: center; color: #ef4444;">
                    Error al consultar transacciones del servidor.
                </td>
            </tr>
        `;
    }
}

// Helper formato mes
function formatMonthLabel(m) {
    if (!m || !m.includes('-')) return m;
    const parts = m.split('-');
    const year = parts[0];
    const monthNum = parseInt(parts[1], 10);
    const months = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    return `${months[monthNum - 1] || m} ${year}`;
}

function formatDateDisplay(d) {
    if (!d) return '';
    const parts = d.split('-');
    if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return d;
}

// -------------------------------------------------------------
// MODAL DE CARGA DE ARCHIVOS (.XML, .ZIP, .CSV, .XLSX)
// -------------------------------------------------------------
function initReconUploadModal() {
    const btnOpen = document.getElementById('btnOpenUploadModal');
    const modal = document.getElementById('modalUploadReconciliation');
    const btnCloseX = document.getElementById('btnCloseUploadModalX');
    const btnCancel = document.getElementById('btnCancelUploadModal');
    const dropzone = document.getElementById('reconDropzone');
    const fileInput = document.getElementById('reconFileInput');
    const btnSubmit = document.getElementById('btnSubmitUploadFiles');
    const progress = document.getElementById('reconUploadProgress');
    const listEl = document.getElementById('reconSelectedFilesList');

    if (btnOpen) {
        btnOpen.addEventListener('click', () => {
            selectedReconFiles = [];
            renderSelectedFiles();
            if (progress) progress.classList.add('hidden');
            if (modal) modal.classList.remove('hidden');
        });
    }

    const closeModal = () => {
        if (modal) modal.classList.add('hidden');
    };

    if (btnCloseX) btnCloseX.addEventListener('click', closeModal);
    if (btnCancel) btnCancel.addEventListener('click', closeModal);

    // Dropzone logic
    if (dropzone && fileInput) {
        dropzone.addEventListener('click', () => fileInput.click());

        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone.style.borderColor = '#10b981';
            dropzone.style.background = 'rgba(16, 185, 129, 0.08)';
        });

        dropzone.addEventListener('dragleave', () => {
            dropzone.style.borderColor = 'rgba(56, 189, 248, 0.4)';
            dropzone.style.background = 'rgba(56, 189, 248, 0.03)';
        });

        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone.style.borderColor = 'rgba(56, 189, 248, 0.4)';
            dropzone.style.background = 'rgba(56, 189, 248, 0.03)';
            if (e.dataTransfer.files) {
                handleAddedFiles(e.dataTransfer.files);
            }
        });

        fileInput.addEventListener('change', () => {
            if (fileInput.files) {
                handleAddedFiles(fileInput.files);
            }
        });
    }

    function handleAddedFiles(files) {
        for (let i = 0; i < files.length; i++) {
            selectedReconFiles.push(files[i]);
        }
        renderSelectedFiles();
    }

    function renderSelectedFiles() {
        if (!listEl) return;
        if (selectedReconFiles.length === 0) {
            listEl.innerHTML = '';
            return;
        }

        let html = '';
        selectedReconFiles.forEach((f, idx) => {
            const isXml = f.name.toLowerCase().endsWith('.xml');
            const isZip = f.name.toLowerCase().endsWith('.zip');
            const isPdf = f.name.toLowerCase().endsWith('.pdf');
            const icon = isXml ? '🧾' : (isZip ? '📦' : (isPdf ? '📄' : '📊'));
            html += `
                <div style="display: flex; align-items: center; justify-content: space-between; background: rgba(255,255,255,0.03); border: 1px solid var(--border-color); border-radius: 8px; padding: 0.45rem 0.75rem; font-size: 0.82rem;">
                    <div style="display: flex; align-items: center; gap: 0.5rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                        <span>${icon}</span>
                        <span style="color: var(--text-main); font-weight: 500;">${escapeHtml(f.name)}</span>
                        <span style="color: var(--text-muted); font-size: 0.75rem;">(${(f.size / 1024).toFixed(1)} KB)</span>
                    </div>
                    <button type="button" onclick="removeReconFile(${idx})" style="background: none; border: none; color: #ef4444; cursor: pointer; font-size: 1rem; padding: 0 0.3rem;">&times;</button>
                </div>
            `;
        });
        listEl.innerHTML = html;
    }

    window.removeReconFile = (idx) => {
        selectedReconFiles.splice(idx, 1);
        renderSelectedFiles();
    };

    if (btnSubmit) {
        btnSubmit.addEventListener('click', async () => {
            if (selectedReconFiles.length === 0) {
                alert('Por favor selecciona al menos un archivo XML, ZIP, CSV, Excel o PDF para subir.');
                return;
            }

            btnSubmit.disabled = true;
            if (progress) progress.classList.remove('hidden');

            const formData = new FormData();
            selectedReconFiles.forEach(f => {
                formData.append('files', f);
            });
            formData.append('account_rfc', currentReconEntity);

            try {
                const res = await fetch(`${API_BASE}/reconciliation/upload-files`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${localStorage.getItem('dashboard_token')}`
                    },
                    body: formData
                });

                const data = await res.json();
                if (data.success) {
                    let summaryParts = ['¡Proceso completado con éxito!'];
                    if (data.new_xmls !== undefined) {
                        summaryParts.push(`• ${data.new_xmls} facturas XML nuevas registradas`);
                        if (data.skipped_xmls > 0) {
                            summaryParts.push(`• ${data.skipped_xmls} facturas XML ya existentes omitidas (sin duplicar)`);
                        }
                    } else if (data.processed_xmls > 0) {
                        summaryParts.push(`• ${data.processed_xmls} facturas XML registradas`);
                    }

                    if (data.new_statements !== undefined) {
                        summaryParts.push(`• ${data.new_statements} nuevas transacciones bancarias cargadas`);
                        if (data.skipped_statements > 0) {
                            summaryParts.push(`• ${data.skipped_statements} transacciones ya existentes omitidas (sin duplicar)`);
                        }
                    } else if (data.processed_statements > 0) {
                        summaryParts.push(`• ${data.processed_statements} transacciones bancarias cargadas`);
                    }

                    if (data.matches_creados > 0) {
                        summaryParts.push(`• ${data.matches_creados} coincidencias automáticas vinculadas`);
                    }

                    let alertMsg = summaryParts.join('\n');
                    if (data.errors && data.errors.length > 0) {
                        alertMsg += `\n\n⚠️ Errores / Avisos en archivos:\n${data.errors.join('\n')}`;
                    }
                    alert(alertMsg);

                    // Conmutar al mes detectado en los archivos si está disponible
                    if (data.detected_months && data.detected_months.length > 0) {
                        const targetMonth = data.detected_months[0];
                        const parts = targetMonth.split('-');
                        currentReconYear = parts[0];
                        currentReconMonthNum = parts[1];
                        currentReconMonth = targetMonth;
                        const yearSelect = document.getElementById('reconYearSelect');
                        if (yearSelect) yearSelect.value = currentReconYear;
                    }

                    closeModal();
                    loadReconciliationData(true);
                } else {
                    alert(`Error al procesar: ${data.detail || (data.errors && data.errors.join('\n')) || 'Falla del servidor'}`);
                }
            } catch (err) {
                console.error("Error subiendo archivos:", err);
                alert('Error de conexión al subir archivos.');
            } finally {
                btnSubmit.disabled = false;
                if (progress) progress.classList.add('hidden');
            }
        });
    }
}

// -------------------------------------------------------------
// MODAL DE VINCULACIÓN MANUAL
// -------------------------------------------------------------
// -------------------------------------------------------------
// MODAL DE VINCULACIÓN MANUAL
// -------------------------------------------------------------
function initReconMatchModal() {
    const modal = document.getElementById('modalMatchManual');
    const btnCloseX = document.getElementById('btnCloseMatchModalX');
    const btnCancel = document.getElementById('btnCancelMatchModal');
    const btnConfirm = document.getElementById('btnConfirmMatchManual');
    const searchInput = document.getElementById('matchInvoiceSearchInput');
    const monthSelect = document.getElementById('matchModalMonthFilter');
    const typeSelect = document.getElementById('matchModalTypeFilter');
    const incReconciledChk = document.getElementById('matchModalIncludeReconciled');

    const closeModal = () => {
        if (modal) modal.classList.add('hidden');
    };

    if (btnCloseX) btnCloseX.addEventListener('click', closeModal);
    if (btnCancel) btnCancel.addEventListener('click', closeModal);

    if (searchInput) {
        let timeout;
        searchInput.addEventListener('input', (e) => {
            clearTimeout(timeout);
            timeout = setTimeout(() => {
                renderMatchInvoicesList(e.target.value.trim());
            }, 200);
        });
    }

    if (monthSelect) {
        monthSelect.addEventListener('change', () => fetchPendingInvoicesForMatch());
    }
    if (typeSelect) {
        typeSelect.addEventListener('change', () => fetchPendingInvoicesForMatch());
    }
    if (incReconciledChk) {
        incReconciledChk.addEventListener('change', () => fetchPendingInvoicesForMatch());
    }

    if (btnConfirm) {
        btnConfirm.addEventListener('click', async () => {
            const txId = document.getElementById('matchTargetTxId').value;
            const uuid = document.getElementById('matchSelectedUUID').value;

            if (!uuid) {
                alert('Por favor selecciona una factura de la lista.');
                return;
            }

            btnConfirm.disabled = true;
            try {
                const form = new FormData();
                form.append('transaction_id', txId);
                form.append('uuid_cfdi', uuid);

                const res = await fetch(`${API_BASE}/reconciliation/match-manual`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${localStorage.getItem('dashboard_token')}`
                    },
                    body: form
                });

                if (res.ok) {
                    closeModal();
                    loadReconciliationData(false);
                } else {
                    const errData = await res.json().catch(() => ({}));
                    alert(errData.detail || 'No se pudo vincular la factura.');
                }
            } catch (err) {
                console.error("Error vinculando:", err);
                alert('Error de conexión.');
            } finally {
                btnConfirm.disabled = false;
            }
        });
    }
}

async function fetchPendingInvoicesForMatch() {
    const listEl = document.getElementById('matchInvoicesList');
    if (listEl) {
        listEl.innerHTML = '<div style="padding: 1.5rem; text-align: center; color: var(--text-muted);"><div class="spinner" style="margin: 0 auto 0.5rem auto;"></div>Cargando facturas disponibles...</div>';
    }

    const monthSelect = document.getElementById('matchModalMonthFilter');
    const typeSelect = document.getElementById('matchModalTypeFilter');
    const incReconciledChk = document.getElementById('matchModalIncludeReconciled');

    const monthVal = monthSelect ? monthSelect.value : '';
    const typeVal = typeSelect ? typeSelect.value : 'ALL';
    const incReconciled = incReconciledChk ? incReconciledChk.checked : false;

    const params = new URLSearchParams();
    params.append('account_rfc', currentReconEntity);
    if (typeVal && typeVal !== 'ALL') params.append('tipo', typeVal);
    if (monthVal) params.append('month', monthVal);
    if (incReconciled) params.append('include_reconciled', 'true');

    try {
        const res = await fetch(`${API_BASE}/reconciliation/pending-invoices?${params.toString()}`, {
            headers: getAuthHeaders()
        });
        if (res.ok) {
            pendingInvoicesCache = await res.json();
            const searchInput = document.getElementById('matchInvoiceSearchInput');
            renderMatchInvoicesList(searchInput ? searchInput.value.trim() : '');
        } else {
            if (listEl) listEl.innerHTML = '<div style="padding: 1.5rem; text-align: center; color: #ef4444;">Error al consultar facturas.</div>';
        }
    } catch (err) {
        console.error("Error al obtener facturas disponibles:", err);
        if (listEl) listEl.innerHTML = '<div style="padding: 1.5rem; text-align: center; color: #ef4444;">Error de conexión.</div>';
    }
}

async function openMatchManualModal(txId, concepto, monto, fecha, tipo) {
    const modal = document.getElementById('modalMatchManual');
    document.getElementById('matchTargetTxId').value = txId;
    document.getElementById('matchSelectedUUID').value = '';

    document.getElementById('matchTxMonto').textContent = `$${Number(monto).toLocaleString('es-MX', {minimumFractionDigits: 2})}`;
    document.getElementById('matchTxConcepto').textContent = concepto;
    document.getElementById('matchTxFechaTipo').textContent = `Fecha: ${formatDateDisplay(fecha)} • Flujo detectado en banco: ${tipo === 'EGRESO' ? 'Cargo (Gasto)' : 'Abono (Ingreso)'}`;

    const searchInput = document.getElementById('matchInvoiceSearchInput');
    if (searchInput) searchInput.value = '';

    // Poblar selector de meses en el modal con meses disponibles
    const monthSelect = document.getElementById('matchModalMonthFilter');
    if (monthSelect) {
        monthSelect.innerHTML = '<option value="">Todos los meses</option>';
        const monthsList = (availableReconMonths && availableReconMonths.length > 0) ? availableReconMonths : [currentReconMonth || new Date().toISOString().slice(0, 7)];
        monthsList.forEach(m => {
            const opt = document.createElement('option');
            opt.value = m;
            opt.textContent = `Mes: ${m}`;
            monthSelect.appendChild(opt);
        });
        // Preseleccionar mes actual del dashboard
        monthSelect.value = currentReconMonth || (monthsList[0] || '');
    }

    // Configurar selector de tipo: por defecto 'ALL' para no restringir la búsqueda
    const typeSelect = document.getElementById('matchModalTypeFilter');
    if (typeSelect) {
        typeSelect.value = 'ALL';
    }

    const incReconciledChk = document.getElementById('matchModalIncludeReconciled');
    if (incReconciledChk) {
        incReconciledChk.checked = false;
    }

    if (modal) modal.classList.remove('hidden');

    // Cargar facturas
    await fetchPendingInvoicesForMatch();
}

function renderMatchInvoicesList(filterText = '') {
    const listEl = document.getElementById('matchInvoicesList');
    if (!listEl) return;

    let filtered = (pendingInvoicesCache || []).filter(f => 
        !f.is_pagada_rep && 
        f.status_pago !== 'PAGADA_CON_REP' && 
        !f.complemento_pago_uuid && 
        !(f.motivo_comprobacion && f.motivo_comprobacion.includes('PAGADA_CON_REP'))
    );
    if (filterText) {
        const s = filterText.toLowerCase();
        filtered = filtered.filter(f => 
            (f.nombre_emisor && f.nombre_emisor.toLowerCase().includes(s)) ||
            (f.nombre_receptor && f.nombre_receptor.toLowerCase().includes(s)) ||
            (f.rfc_emisor && f.rfc_emisor.toLowerCase().includes(s)) ||
            (f.rfc_receptor && f.rfc_receptor.toLowerCase().includes(s)) ||
            (f.uuid && f.uuid.toLowerCase().includes(s)) ||
            (f.folio && f.folio.toLowerCase().includes(s)) ||
            (f.conceptos_resumen && f.conceptos_resumen.toLowerCase().includes(s)) ||
            (f.total && f.total.toString().includes(s))
        );
    }

    if (filtered.length === 0) {
        listEl.innerHTML = '<div style="padding: 1.5rem; text-align: center; color: var(--text-muted); font-size: 0.85rem;">No se encontraron facturas con los filtros seleccionados.<br><span style="font-size:0.75rem; color:#38bdf8;">Prueba cambiando el mes a "Todos los meses" o activando "Incluir facturas ya vinculadas".</span></div>';
        return;
    }

    let html = '';
    filtered.forEach(f => {
        const esIngreso = f.tipo === 'INGRESO';
        const contraparte = esIngreso ? f.nombre_receptor : f.nombre_emisor;
        const rfc = esIngreso ? f.rfc_receptor : f.rfc_emisor;
        const tipoBadge = esIngreso
            ? '<span style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3); font-size: 0.68rem; padding: 0.1rem 0.4rem; border-radius: 4px; font-weight: 700;">EMITIDA (Ingreso)</span>'
            : '<span style="background: rgba(244, 63, 94, 0.15); color: #f43f5e; border: 1px solid rgba(244, 63, 94, 0.3); font-size: 0.68rem; padding: 0.1rem 0.4rem; border-radius: 4px; font-weight: 700;">RECIBIDA (Gasto)</span>';

        const folioBadge = f.folio
            ? `<span style="background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.3); font-size: 0.68rem; padding: 0.1rem 0.4rem; border-radius: 4px; font-weight: 700; font-family: monospace;">Folio: ${escapeHtml(f.folio)}</span>`
            : '';

        const multiPagoBadge = (f.pagos_vinculados_count && f.pagos_vinculados_count > 0)
            ? `<div style="margin-top: 0.3rem; font-size: 0.72rem; color: #38bdf8; background: rgba(56, 189, 248, 0.08); border: 1px solid rgba(56, 189, 248, 0.2); padding: 0.25rem 0.5rem; border-radius: 5px; display: flex; justify-content: space-between;">
                <span>🔗 Pagos vinculados: <strong>${f.pagos_vinculados_count}</strong> ($${Number(f.monto_vinculado).toLocaleString('es-MX', {minimumFractionDigits: 2})})</span>
                <span>Saldo por amparar: <strong>$${Number(f.saldo_pendiente).toLocaleString('es-MX', {minimumFractionDigits: 2})}</strong></span>
               </div>`
            : '';

        const conceptoTxt = f.conceptos_resumen ? `<div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 0.2rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(f.conceptos_resumen)}</div>` : '';

        html += `
            <div class="match-invoice-item" data-uuid="${f.uuid}" onclick="selectInvoiceForMatch('${f.uuid}', this)" style="border: 1px solid var(--border-color); border-radius: 8px; padding: 0.7rem 0.85rem; cursor: pointer; transition: all 0.15s; background: rgba(255,255,255,0.02);">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                    <div style="display: flex; align-items: center; gap: 0.45rem;">
                        ${tipoBadge}
                        ${folioBadge}
                        ${formatFormaPagoBadge(f.forma_pago, f.metodo_pago)}
                        <strong style="color: var(--text-main); font-size: 0.88rem;">${escapeHtml(contraparte || 'Sin nombre')}</strong>
                    </div>
                    <strong style="color: #38bdf8; font-size: 0.95rem;">$${Number(f.total).toLocaleString('es-MX', {minimumFractionDigits: 2})}</strong>
                </div>
                ${conceptoTxt}
                <div style="display: flex; justify-content: space-between; font-size: 0.75rem; color: var(--text-muted); margin-top: 0.25rem;">
                    <span>RFC: ${rfc} • Fecha: ${f.fecha_emision}</span>
                    <span style="font-family: monospace;">UUID: ${f.uuid.slice(0, 16)}...</span>
                </div>
                ${multiPagoBadge}
            </div>
        `;
    });
    listEl.innerHTML = html;
}

window.selectInvoiceForMatch = (uuid, el) => {
    document.querySelectorAll('.match-invoice-item').forEach(item => {
        item.style.borderColor = 'var(--border-color)';
        item.style.background = 'rgba(255,255,255,0.02)';
    });
    if (el) {
        el.style.borderColor = 'var(--accent-cyan)';
        el.style.background = 'rgba(56, 189, 248, 0.1)';
    }
    document.getElementById('matchSelectedUUID').value = uuid;
};

// Acción directa: Aprobar sugerencia de Nivel 2
async function approveMatchSuggestion(txId, uuid) {
    try {
        const form = new FormData();
        form.append('transaction_id', txId);
        form.append('uuid_cfdi', uuid);

        const res = await fetch(`${API_BASE}/reconciliation/match-manual`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('dashboard_token')}`
            },
            body: form
        });

        if (res.ok) {
            loadReconciliationData(false);
        } else {
            const err = await res.json().catch(() => ({}));
            alert(err.detail || 'No se pudo aprobar la coincidencia.');
        }
    } catch (err) {
        console.error("Error al aprobar sugerencia:", err);
        alert('Error de conexión.');
    }
}

// Acción directa: Desvincular transacción
async function unmatchTransaction(txId) {
    if (!confirm('¿Deseas desvincular esta transacción? La factura quedará disponible para volver a conciliarse.')) {
        return;
    }

    try {
        const form = new FormData();
        form.append('transaction_id', txId);

        const res = await fetch(`${API_BASE}/reconciliation/unmatch`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('dashboard_token')}`
            },
            body: form
        });

        if (res.ok) {
            loadReconciliationData(false);
        } else {
            const err = await res.json().catch(() => ({}));
            alert(err.detail || 'No se pudo desvincular.');
        }
    } catch (err) {
        console.error("Error al desvincular:", err);
        alert('Error de conexión.');
    }
}

// -------------------------------------------------------------
// ELIMINAR TRANSACCIÓN BANCARIA INDIVIDUAL
// -------------------------------------------------------------
async function deleteTransaction(transactionId) {
    if (!confirm('¿Estás seguro de que deseas eliminar este movimiento bancario? Si tenía una factura vinculada, quedará libre para ser asignada a otro movimiento.')) {
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/reconciliation/transactions/${transactionId}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });

        if (res.ok) {
            loadReconciliationData(false);
        } else {
            const err = await res.json().catch(() => ({}));
            alert(err.detail || 'No se pudo eliminar el movimiento.');
        }
    } catch (err) {
        console.error("Error al eliminar movimiento:", err);
        alert('Error de conexión al eliminar.');
    }
}

// -------------------------------------------------------------
// SINCRONIZACIÓN AUTOMÁTICA Y PERIÓDICA DE BUZÓN IMAP
// -------------------------------------------------------------
let isSyncingMailbox = false;

async function autoSyncMailbox(entityRfc, silent = true) {
    if (isSyncingMailbox) return;
    isSyncingMailbox = true;

    const btnSyncMailbox = document.getElementById('btnSyncMailbox');
    const origHtml = btnSyncMailbox ? btnSyncMailbox.innerHTML : null;
    const entityLabel = entityRfc === 'MEHA850118Q96' ? 'AMDI' : 'HIPHA';

    if (btnSyncMailbox) {
        btnSyncMailbox.disabled = true;
        btnSyncMailbox.innerHTML = `<span class="spinner" style="width:13px; height:13px; display:inline-block; border-width:2px;"></span> <span>${silent ? 'Comprobando buzón...' : 'Sincronizando ' + entityLabel + '...'}</span>`;
    }

    try {
        const res = await fetch(`${API_BASE}/reconciliation/sync-mailbox?account_rfc=${encodeURIComponent(entityRfc)}&lookback_days=60`, {
            method: 'POST',
            headers: getAuthHeaders()
        });
        const data = await res.json();

        if (data.success) {
            if (data.processed_xmls > 0 || data.processed_statements > 0) {
                console.log(`[AutoSync] Se importaron ${data.processed_xmls} facturas nuevas para ${entityLabel}`);
                loadReconciliationData(false);
                if (!silent) {
                    alert(`¡Buzón sincronizado!\n${data.message}`);
                }
            } else if (!silent) {
                alert(data.message);
            }
        } else if (!silent) {
            alert(`Aviso de buzón: ${data.message || 'Error consultando IMAP'}`);
        }
    } catch (err) {
        console.error("Error en autoSyncMailbox:", err);
        if (!silent) {
            alert("Error de conexión al sincronizar con el buzón de correo.");
        }
    } finally {
        isSyncingMailbox = false;
        if (btnSyncMailbox && origHtml) {
            btnSyncMailbox.disabled = false;
            btnSyncMailbox.innerHTML = origHtml;
        }
    }
}

// -------------------------------------------------------------
// MODAL DE FACTURAS EN BUZÓN (CFDI)
// -------------------------------------------------------------
function formatFormaPagoBadge(formaPago, metodoPago) {
    const fp = String(formaPago || '').trim();
    const mp = String(metodoPago || '').trim().toUpperCase();

    if (fp === '01' || fp.toLowerCase().includes('efectivo')) {
        return `<span style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); font-size: 0.72rem; padding: 0.2rem 0.5rem; border-radius: 6px; font-weight: 600; white-space: nowrap; display: inline-flex; align-items: center; gap: 0.25rem;" title="Pagado en Efectivo (01)">💵 Efectivo (01)</span>`;
    }
    if (fp === '04' || fp.toLowerCase().includes('credito') || fp.toLowerCase().includes('crédito')) {
        return `<span style="background: rgba(245, 158, 11, 0.15); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.3); font-size: 0.72rem; padding: 0.2rem 0.5rem; border-radius: 6px; font-weight: 600; white-space: nowrap; display: inline-flex; align-items: center; gap: 0.25rem;" title="Tarjeta de Crédito (04)">💳 TC (04)</span>`;
    }
    if (fp === '28' || fp.toLowerCase().includes('debito') || fp.toLowerCase().includes('débito')) {
        return `<span style="background: rgba(245, 158, 11, 0.15); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.3); font-size: 0.72rem; padding: 0.2rem 0.5rem; border-radius: 6px; font-weight: 600; white-space: nowrap; display: inline-flex; align-items: center; gap: 0.25rem;" title="Tarjeta de Débito (28)">💳 T. Débito (28)</span>`;
    }
    if (fp === '03' || fp.toLowerCase().includes('transferencia')) {
        return `<span style="background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.3); font-size: 0.72rem; padding: 0.2rem 0.5rem; border-radius: 6px; font-weight: 600; white-space: nowrap; display: inline-flex; align-items: center; gap: 0.25rem;" title="Transferencia electrónica / Cuenta Fiscal (03)">🏛️ Cta Fiscal (03)</span>`;
    }
    if (fp === '02' || fp.toLowerCase().includes('cheque')) {
        return `<span style="background: rgba(148, 163, 184, 0.15); color: #cbd5e1; border: 1px solid rgba(148, 163, 184, 0.3); font-size: 0.72rem; padding: 0.2rem 0.5rem; border-radius: 6px; font-weight: 600; white-space: nowrap; display: inline-flex; align-items: center; gap: 0.25rem;" title="Cheque nominativo (02)">📝 Cheque (02)</span>`;
    }
    if (mp === 'PAGO') {
        return `<span style="background: rgba(167, 139, 250, 0.15); color: #c4b5fd; border: 1px solid rgba(167, 139, 250, 0.3); font-size: 0.72rem; padding: 0.2rem 0.5rem; border-radius: 6px; font-weight: 600; white-space: nowrap; display: inline-flex; align-items: center; gap: 0.25rem;" title="Complemento para Recepción de Pagos">📥 Pago REP</span>`;
    }
    if (fp === '99' || mp === 'PPD') {
        return `<span style="background: rgba(148, 163, 184, 0.15); color: #94a3b8; border: 1px solid rgba(148, 163, 184, 0.3); font-size: 0.72rem; padding: 0.2rem 0.5rem; border-radius: 6px; font-weight: 600; white-space: nowrap; display: inline-flex; align-items: center; gap: 0.25rem;" title="Por definir / PPD">⏳ PPD (99)</span>`;
    }
    if (fp) {
        return `<span style="background: rgba(255, 255, 255, 0.05); color: var(--text-muted); border: 1px solid var(--border-color); font-size: 0.72rem; padding: 0.2rem 0.5rem; border-radius: 6px; font-weight: 500; white-space: nowrap;">${escapeHtml(fp)}</span>`;
    }
    return `<span style="color: var(--text-muted); font-size: 0.75rem;">${escapeHtml(mp || '-')}</span>`;
}

let currentMailboxFilter = 'ALL';

async function openMailboxInvoicesModal() {
    const modal = document.getElementById('modalMailboxInvoices');
    if (!modal) return;

    const badge = document.getElementById('mailboxModalEntityBadge');
    const entityLabel = currentReconEntity === 'MEHA850118Q96' ? 'AMDI' : 'HIPHA';
    if (badge) badge.textContent = entityLabel;

    modal.classList.remove('hidden');

    const tbody = document.getElementById('mailboxModalTableBody');
    if (tbody) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="padding: 2.5rem; text-align: center; color: var(--text-muted);">
                    <div class="spinner" style="margin: 0 auto 0.5rem auto;"></div>
                    Consultando facturas del buzón para ${entityLabel}...
                </td>
            </tr>
        `;
    }

    try {
        const res = await fetch(`${API_BASE}/reconciliation/pending-invoices?account_rfc=${encodeURIComponent(currentReconEntity)}&include_comprobados=true&include_reconciled=true`, {
            headers: getAuthHeaders()
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        cachedMailboxInvoices = await res.json();
        filterAndRenderMailboxInvoices();
    } catch (err) {
        console.error("Error cargando facturas del buzón:", err);
        if (tbody) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" style="padding: 2rem; text-align: center; color: #ef4444;">
                        Error al consultar las facturas del buzón.
                    </td>
                </tr>
            `;
        }
    }
}

function filterAndRenderMailboxInvoices() {
    const searchInput = document.getElementById('mailboxModalSearchInput');
    const term = searchInput ? searchInput.value.trim().toLowerCase() : '';

    let filtered = cachedMailboxInvoices || [];
    if (currentMailboxFilter === 'PENDIENTE') {
        filtered = filtered.filter(inv => {
            const isReconciled = !!inv.conciliado || inv.status_pago === 'PAGADA' || (inv.monto_vinculado && inv.monto_vinculado >= (inv.total || 0) && (inv.total || 0) > 0);
            return !isReconciled &&
                !inv.comprobado && 
                !inv.is_pagada_rep && 
                inv.status_pago !== 'PAGADA_CON_REP' && 
                !inv.complemento_pago_uuid && 
                !(inv.motivo_comprobacion && inv.motivo_comprobacion.includes('PAGADA_CON_REP'));
        });
    } else if (currentMailboxFilter === 'COMPROBADO') {
        filtered = filtered.filter(inv => {
            const isReconciled = !!inv.conciliado || inv.status_pago === 'PAGADA' || (inv.monto_vinculado && inv.monto_vinculado > 0);
            return isReconciled ||
                !!inv.comprobado || 
                !!inv.is_pagada_rep || 
                inv.status_pago === 'PAGADA_CON_REP' || 
                !!inv.complemento_pago_uuid || 
                (inv.motivo_comprobacion && inv.motivo_comprobacion.includes('PAGADA_CON_REP'));
        });
    }

    if (term) {
        filtered = filtered.filter(inv => {
            const emisor = (inv.nombre_emisor || '').toLowerCase();
            const receptor = (inv.nombre_receptor || '').toLowerCase();
            const rfcE = (inv.rfc_emisor || '').toLowerCase();
            const rfcR = (inv.rfc_receptor || '').toLowerCase();
            const folio = (inv.folio || '').toLowerCase();
            const serie = (inv.serie || '').toLowerCase();
            const serieFolio = `${serie}-${folio}`.toLowerCase();
            const folioClean = `${serie}${folio}`.toLowerCase();
            const conceptos = (inv.conceptos_resumen || '').toLowerCase();
            const uuid = (inv.uuid || '').toLowerCase();
            const motivo = (inv.motivo_comprobacion || '').toLowerCase();
            const formaPago = (inv.forma_pago || '').toLowerCase();
            const metodoPago = (inv.metodo_pago || '').toLowerCase();
            return emisor.includes(term) || receptor.includes(term) || rfcE.includes(term) || rfcR.includes(term) || folio.includes(term) || serieFolio.includes(term) || folioClean.includes(term) || conceptos.includes(term) || uuid.includes(term) || motivo.includes(term) || formaPago.includes(term) || metodoPago.includes(term);
        });
    }

    renderMailboxInvoicesModal(filtered);
}

function renderMailboxInvoicesModal(invoices) {
    const tbody = document.getElementById('mailboxModalTableBody');
    const countEl = document.getElementById('mailboxModalTotalCount');
    if (countEl) countEl.textContent = `${invoices.length} facturas registradas`;
    if (!tbody) return;

    if (invoices.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="padding: 2.5rem; text-align: center; color: var(--text-muted);">
                    No hay facturas que coincidan con los filtros actuales.
                </td>
            </tr>
        `;
        return;
    }

    let html = '';
    invoices.forEach(inv => {
        const isIngreso = inv.tipo === 'INGRESO';
        const isComprobado = !!inv.comprobado;
        const motivo = inv.motivo_comprobacion || 'Sin banco';
        const isPagadaRep = !!(
            inv.is_pagada_rep || 
            (inv.motivo_comprobacion && inv.motivo_comprobacion.includes('PAGADA_CON_REP')) || 
            inv.status_pago === 'PAGADA_CON_REP' || 
            inv.complemento_pago_uuid
        );
        const isComplemento = (inv.metodo_pago === 'PAGO');
        const isCashEgreso = (inv.tipo === 'EGRESO' && (String(inv.forma_pago || '').trim() === '01' || String(inv.forma_pago || '').toLowerCase().includes('efectivo') || inv.motivo_comprobacion === 'Pago efectivo'));
        const isConciliadoBanco = !!inv.conciliado || inv.status_pago === 'PAGADA' || (inv.monto_vinculado && inv.monto_vinculado > 0);

        let estatusHtml = '';
        let accionHtml = '';

        if (isPagadaRep) {
            estatusHtml = `
                <span style="background: rgba(16, 185, 129, 0.18); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); padding: 0.25rem 0.65rem; border-radius: 6px; font-size: 0.72rem; font-weight: 700; display: inline-flex; align-items: center; gap: 0.3rem;" title="Factura PPD amparada y pagada mediante Complemento de Pago (REP). No duplica ingreso fiscal.">
                    ✓ Pagada (REP)
                </span>
            `;
            accionHtml = `
                <div style="font-size: 0.74rem; color: #38bdf8; font-weight: 600; text-align: center;">
                    Amparada por REP
                </div>
            `;
        } else if (isComplemento) {
            estatusHtml = `
                <span style="background: rgba(2, 132, 199, 0.2); color: #38bdf8; border: 1px solid rgba(2, 132, 199, 0.4); padding: 0.25rem 0.65rem; border-radius: 6px; font-size: 0.72rem; font-weight: 700; display: inline-flex; align-items: center; gap: 0.3rem;" title="Recibo Electrónico de Pago (Computado como movimiento de Ingreso)">
                    📥 Pago Recibido
                </span>
            `;
            accionHtml = `
                <div style="font-size: 0.74rem; color: var(--text-muted); text-align: center;">
                    Ampara facturas PPD
                </div>
            `;
        } else if (isCashEgreso || inv.motivo_comprobacion === 'Pago efectivo') {
            estatusHtml = `
                <span style="background: rgba(16, 185, 129, 0.18); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); padding: 0.25rem 0.65rem; border-radius: 6px; font-size: 0.72rem; font-weight: 700; display: inline-flex; align-items: center; gap: 0.3rem;" title="Factura de egreso pagada en efectivo. Conciliada automáticamente fuera de banco.">
                    ✓ Conciliado (Efectivo)
                </span>
            `;
            accionHtml = `
                <div style="font-size: 0.74rem; color: #10b981; font-weight: 600; text-align: center;">
                    ✓ Pagado en efectivo
                </div>
            `;
        } else if (isConciliadoBanco) {
            estatusHtml = `
                <span style="background: rgba(16, 185, 129, 0.18); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); padding: 0.25rem 0.65rem; border-radius: 6px; font-size: 0.72rem; font-weight: 700; display: inline-flex; align-items: center; gap: 0.3rem;" title="Factura conciliada con movimiento en cuenta fiscal bancaria">
                    ✓ Conciliado Banco
                </span>
            `;
            accionHtml = `
                <div style="font-size: 0.74rem; color: #10b981; font-weight: 600; text-align: center;">
                    ✓ Vinculada a banco
                </div>
            `;
        } else if (isComprobado) {
            estatusHtml = `
                <span style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); padding: 0.25rem 0.6rem; border-radius: 6px; font-size: 0.72rem; font-weight: 700; display: inline-flex; align-items: center; gap: 0.3rem;" title="Factura comprobada fuera de cuenta bancaria">
                    ✓ Comprobado: ${escapeHtml(motivo)}
                </span>
            `;
            accionHtml = `
                <div style="display: flex; gap: 0.35rem; justify-content: center; align-items: center;">
                    <button type="button" onclick="openComprobarInvoiceModal('${inv.uuid}')" title="Cambiar motivo de comprobación" style="background: rgba(255,255,255,0.06); color: var(--text-main); border: 1px solid var(--border-color); border-radius: 6px; padding: 0.3rem 0.55rem; cursor: pointer; font-size: 0.74rem; font-weight: 600;">
                        ✏️ Cambiar
                    </button>
                    <button type="button" onclick="revertComprobarInvoice('${inv.uuid}')" title="Desmarcar y regresar a Pendiente Banco" style="background: transparent; color: var(--text-muted); border: 1px solid var(--border-color); border-radius: 6px; padding: 0.3rem 0.5rem; cursor: pointer; font-size: 0.74rem;">
                        ↩️
                    </button>
                </div>
            `;
        } else {
            estatusHtml = `
                <span style="background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.25); padding: 0.25rem 0.6rem; border-radius: 6px; font-size: 0.72rem; font-weight: 600;">
                    Pendiente Banco
                </span>
            `;
            accionHtml = `
                <div style="display: flex; justify-content: center; align-items: center;">
                    <button type="button" onclick="openComprobarInvoiceModal('${inv.uuid}')" title="Amparar factura fuera de cuenta bancaria (Efectivo, Hipoteca, Rendimientos, Otra TC)" style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16,185,129,0.3); border-radius: 6px; padding: 0.32rem 0.75rem; cursor: pointer; font-size: 0.76rem; font-weight: 700; transition: all 0.15s; display: inline-flex; align-items: center; gap: 0.3rem;">
                        ✓ Comprobar
                    </button>
                </div>
            `;
        }

        const contraparteNombre = isIngreso ? (inv.nombre_receptor || 'Receptor Desconocido') : (inv.nombre_emisor || 'Emisor Desconocido');
        const contraparteRfc = isIngreso ? (inv.rfc_receptor || '-') : (inv.rfc_emisor || '-');
        const roleLabel = isIngreso ? 'Cliente' : 'Proveedor';
        const folioBadge = inv.folio ? `<span style="background: rgba(255,255,255,0.06); padding: 0.15rem 0.4rem; border-radius: 4px; font-weight: 700; color: #38bdf8; font-family: monospace; font-size: 0.76rem; margin-right: 0.35rem;">[${escapeHtml(inv.folio)}]</span>` : '';

        html += `
            <tr style="border-bottom: 1px solid var(--border-color);">
                <td style="padding: 0.75rem 0.9rem; font-size: 0.8rem; color: var(--text-muted); white-space: nowrap;">
                    ${inv.fecha_emision || '-'}
                </td>
                <td style="padding: 0.75rem 0.9rem;">
                    <div style="font-weight: 600; color: var(--text-main); font-size: 0.84rem; display: flex; align-items: center; gap: 0.2rem; flex-wrap: wrap;">
                        ${folioBadge}<span>${escapeHtml(contraparteNombre)}</span>
                    </div>
                    <div style="font-size: 0.72rem; color: var(--text-muted); font-family: monospace;">${roleLabel} • RFC: ${contraparteRfc} • UUID: ${(inv.uuid || '').slice(0, 8)}...</div>
                </td>
                <td style="padding: 0.75rem 0.9rem; font-size: 0.8rem; color: var(--text-muted); max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(inv.conceptos_resumen || '')}">
                    ${escapeHtml(inv.conceptos_resumen || '-')}
                </td>
                <td style="padding: 0.75rem 0.9rem; text-align: center;">
                    ${formatFormaPagoBadge(inv.forma_pago, inv.metodo_pago)}
                </td>
                <td style="padding: 0.75rem 0.9rem; text-align: right; font-weight: 700; color: ${isIngreso ? '#34d399' : '#fbbf24'}; white-space: nowrap;">
                    $${(inv.total || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}
                </td>
                <td style="padding: 0.75rem 0.9rem; text-align: center;">
                    ${estatusHtml}
                </td>
                <td style="padding: 0.75rem 0.9rem; text-align: center;">
                    ${accionHtml}
                </td>
            </tr>
        `;
    });

    tbody.innerHTML = html;
}

function initMailboxInvoicesModal() {
    const btnOpen = document.getElementById('btnViewMailboxInvoices');
    const modal = document.getElementById('modalMailboxInvoices');
    const btnCloseX = document.getElementById('btnCloseMailboxModalX');
    const btnClose = document.getElementById('btnCloseMailboxModal');
    const searchInput = document.getElementById('mailboxModalSearchInput');
    const btnModalSync = document.getElementById('btnModalSyncMailbox');

    if (btnOpen) {
        btnOpen.addEventListener('click', openMailboxInvoicesModal);
    }

    if (btnModalSync) {
        btnModalSync.addEventListener('click', async () => {
            const orig = btnModalSync.innerHTML;
            btnModalSync.disabled = true;
            btnModalSync.innerHTML = '<span class="spinner" style="width:12px;height:12px;display:inline-block;border-width:2px;"></span> Comprobando...';
            try {
                await autoSyncMailbox(currentReconEntity, false);
                await openMailboxInvoicesModal();
            } finally {
                btnModalSync.disabled = false;
                btnModalSync.innerHTML = orig;
            }
        });
    }

    const closeModal = () => {
        if (modal) modal.classList.add('hidden');
    };

    if (btnCloseX) btnCloseX.addEventListener('click', closeModal);
    if (btnClose) btnClose.addEventListener('click', closeModal);

    // Segmented filters (Todas / Pendientes Banco / Comprobadas)
    const filterBtns = document.querySelectorAll('.btn-mailbox-filter');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => {
                b.classList.remove('active');
                b.style.background = b.dataset.filter === 'PENDIENTE' ? 'rgba(56, 189, 248, 0.1)' :
                                     b.dataset.filter === 'COMPROBADO' ? 'rgba(16, 185, 129, 0.1)' : 'transparent';
                b.style.color = b.dataset.filter === 'PENDIENTE' ? '#38bdf8' :
                                b.dataset.filter === 'COMPROBADO' ? '#10b981' : 'var(--text-main)';
            });
            btn.classList.add('active');
            btn.style.background = 'var(--text-main)';
            btn.style.color = '#000';
            currentMailboxFilter = btn.dataset.filter || 'ALL';
            filterAndRenderMailboxInvoices();
        });
    });

    if (searchInput) {
        searchInput.addEventListener('input', () => {
            filterAndRenderMailboxInvoices();
        });
    }
}

// -------------------------------------------------------------
// MODAL: COMPROBAR FACTURA CFDI (Sin Banco)
// -------------------------------------------------------------
function openComprobarInvoiceModal(uuid) {
    const modal = document.getElementById('modalComprobarInvoice');
    if (!modal) return;

    const inv = cachedMailboxInvoices.find(i => (i.uuid || '').toLowerCase() === (uuid || '').toLowerCase());
    if (!inv) {
        alert("No se encontró la factura seleccionada.");
        return;
    }

    document.getElementById('comprobarInvoiceUuid').value = inv.uuid;
    document.getElementById('comprobarInvoiceEmisor').textContent = inv.nombre_emisor || inv.rfc_emisor || 'Emisor Desconocido';
    document.getElementById('comprobarInvoiceUuidDisp').textContent = `UUID: ${inv.uuid}`;
    document.getElementById('comprobarInvoiceTotal').textContent = `$${(inv.total || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}`;
    document.getElementById('comprobarInvoiceConcepto').textContent = inv.conceptos_resumen || 'Sin conceptos especificados';

    // Generar opciones de comprobación dinámicas según la entidad (AMDI vs Hipha)
    const isAmdi = (currentReconEntity === 'MEHA850118Q96') || (inv.account_rfc === 'MEHA850118Q96');
    const container = document.getElementById('comprobarReasonOptions');
    if (container) {
        let options = [];
        if (isAmdi) {
            options = [
                { value: 'TC Volaris', title: '💳 TC Volaris', desc: 'Pagado con Tarjeta Volaris INVEX' },
                { value: 'TC BBVA', title: '💳 TC BBVA', desc: 'Pagado con Tarjeta de Crédito BBVA' },
                { value: 'Pago efectivo', title: '💵 Pago efectivo', desc: 'Pagado en efectivo en caja' },
                { value: 'Hipoteca', title: '🏠 Hipoteca', desc: 'Pago desde otra cuenta hipotecaria' },
                { value: 'Rendimientos', title: '📈 Rendimientos', desc: 'Intereses o rendimientos de inversión' },
                { value: 'Otra TC', title: '💳 Otra TC', desc: 'Otra tarjeta de crédito externa' },
            ];
        } else {
            options = [
                { value: 'TC Mercado Pago', title: '💳 TC Mercado Pago', desc: 'TC Mercado Libre / Mercado Pago' },
                { value: 'TC Revolut', title: '💳 TC Revolut', desc: 'Pagado con Tarjeta Revolut' },
                { value: 'Pago efectivo', title: '💵 Pago efectivo', desc: 'Pagado en efectivo en caja' },
                { value: 'Hipoteca', title: '🏠 Hipoteca', desc: 'Pago desde otra cuenta hipotecaria' },
                { value: 'Rendimientos', title: '📈 Rendimientos', desc: 'Intereses o rendimientos de inversión' },
                { value: 'Otra TC', title: '💳 Otra TC', desc: 'Otra tarjeta de crédito externa' },
            ];
        }

        const currentMotivo = inv.motivo_comprobacion || (isAmdi ? 'TC Volaris' : 'TC Mercado Pago');
        const normalizedMotivo = (!isAmdi && (currentMotivo === 'TC Mercado Libre' || currentMotivo === 'TC Mercado Pago')) ? 'TC Mercado Pago' : currentMotivo;

        container.innerHTML = options.map((opt, idx) => {
            const isChecked = (opt.value === normalizedMotivo) || (idx === 0 && !options.some(o => o.value === normalizedMotivo));
            return `
                <label class="comprobar-card-opt" style="border: 1px solid var(--border-color); background: rgba(255,255,255,0.02); padding: 0.8rem 0.85rem; border-radius: 8px; cursor: pointer; display: flex; align-items: flex-start; gap: 0.55rem; transition: all 0.2s;">
                    <input type="radio" name="comprobarReason" value="${opt.value}" ${isChecked ? 'checked' : ''} style="margin-top: 3px;">
                    <div>
                        <div style="font-weight: 600; font-size: 0.84rem; color: var(--text-main);">${opt.title}</div>
                        <div style="font-size: 0.72rem; color: var(--text-muted); line-height: 1.25; margin-top: 2px;">${opt.desc}</div>
                    </div>
                </label>
            `;
        }).join('');
    }

    modal.classList.remove('hidden');
}

function closeComprobarInvoiceModal() {
    const modal = document.getElementById('modalComprobarInvoice');
    if (modal) modal.classList.add('hidden');
}

async function submitComprobarInvoice() {
    const uuid = document.getElementById('comprobarInvoiceUuid').value;
    const selectedRadio = document.querySelector('input[name="comprobarReason"]:checked');
    const defaultReason = (currentReconEntity === 'MEHA850118Q96') ? 'TC Volaris' : 'TC Mercado Pago';
    const motivo = selectedRadio ? selectedRadio.value : defaultReason;

    if (!uuid) return;

    const btn = document.getElementById('btnConfirmComprobarInvoice');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Guardando...';
    }

    try {
        const res = await fetch(`${API_BASE}/reconciliation/invoices/${encodeURIComponent(uuid)}/comprobar`, {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ motivo })
        });
        const data = await res.json();
        if (!res.ok) {
            let msg = 'Error al comprobar la factura';
            if (typeof data.detail === 'string') {
                msg = data.detail;
            } else if (Array.isArray(data.detail)) {
                msg = data.detail.map(d => d.msg || (typeof d === 'object' ? JSON.stringify(d) : String(d))).join('; ');
            } else if (data.detail && typeof data.detail === 'object') {
                msg = JSON.stringify(data.detail);
            } else if (data.message) {
                msg = data.message;
            }
            throw new Error(msg);
        }

        closeComprobarInvoiceModal();

        // Actualizar en caché local
        const idx = cachedMailboxInvoices.findIndex(i => (i.uuid || '').toLowerCase() === uuid.toLowerCase());
        if (idx !== -1) {
            cachedMailboxInvoices[idx].comprobado = true;
            cachedMailboxInvoices[idx].motivo_comprobacion = motivo;
        }

        filterAndRenderMailboxInvoices();
        // Recargar contador general del buzón
        if (typeof loadReconciliationData === 'function') {
            loadReconciliationData(false);
        }
    } catch (err) {
        console.error("Error comprobando factura:", err);
        alert(err.message || 'Error al guardar la comprobación de la factura.');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = '✓ Confirmar Comprobación';
        }
    }
}

async function revertComprobarInvoice(uuid) {
    if (!uuid) return;
    const ok = confirm("¿Deseas desmarcar esta factura comprobada y devolverla al estatus 'Pendiente Banco'?");
    if (!ok) return;

    try {
        const res = await fetch(`${API_BASE}/reconciliation/invoices/${encodeURIComponent(uuid)}/revert-comprobar`, {
            method: 'POST',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        if (!res.ok) {
            let msg = 'Error al desmarcar la factura';
            if (typeof data.detail === 'string') {
                msg = data.detail;
            } else if (Array.isArray(data.detail)) {
                msg = data.detail.map(d => d.msg || (typeof d === 'object' ? JSON.stringify(d) : String(d))).join('; ');
            } else if (data.detail && typeof data.detail === 'object') {
                msg = JSON.stringify(data.detail);
            } else if (data.message) {
                msg = data.message;
            }
            throw new Error(msg);
        }

        // Actualizar en caché local
        const idx = cachedMailboxInvoices.findIndex(i => (i.uuid || '').toLowerCase() === uuid.toLowerCase());
        if (idx !== -1) {
            cachedMailboxInvoices[idx].comprobado = false;
            cachedMailboxInvoices[idx].motivo_comprobacion = null;
        }

        filterAndRenderMailboxInvoices();
        // Recargar contador general del buzón
        if (typeof loadReconciliationData === 'function') {
            loadReconciliationData(false);
        }
    } catch (err) {
        console.error("Error desmarcando factura:", err);
        alert(err.message || 'Error al desmarcar la comprobación.');
    }
}

// -------------------------------------------------------------
// MODAL DE HISTÓRICO BACKFILL
// -------------------------------------------------------------
function initReconBackfillModal() {
    const btnOpen = document.getElementById('btnOpenBackfillModal');
    const modal = document.getElementById('modalBackfillHistorical');
    const btnCloseX = document.getElementById('btnCloseBackfillModalX');
    const btnCancel = document.getElementById('btnCancelBackfillModal');
    const btnSubmit = document.getElementById('btnSubmitBackfill');
    const fileInput = document.getElementById('backfillFileInput');
    const progress = document.getElementById('backfillProgress');

    if (btnOpen) {
        btnOpen.addEventListener('click', () => {
            if (fileInput) fileInput.value = '';
            if (progress) progress.classList.add('hidden');
            if (modal) modal.classList.remove('hidden');
        });
    }

    const closeModal = () => {
        if (modal) modal.classList.add('hidden');
    };

    if (btnCloseX) btnCloseX.addEventListener('click', closeModal);
    if (btnCancel) btnCancel.addEventListener('click', closeModal);

    if (btnSubmit) {
        btnSubmit.addEventListener('click', async () => {
            if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
                alert('Por favor selecciona un archivo Excel o CSV.');
                return;
            }

            btnSubmit.disabled = true;
            if (progress) progress.classList.remove('hidden');

            const form = new FormData();
            form.append('file', fileInput.files[0]);
            form.append('account_rfc', currentReconEntity);

            try {
                const res = await fetch(`${API_BASE}/reconciliation/backfill-excel`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${localStorage.getItem('dashboard_token')}`
                    },
                    body: form
                });

                if (!res.ok) {
                    const errorText = await res.text();
                    let errMsg = `Error del servidor (${res.status})`;
                    try {
                        const errJson = JSON.parse(errorText);
                        errMsg = errJson.detail || errJson.message || errMsg;
                    } catch (_) {
                        if (errorText && errorText.length < 200) errMsg = errorText;
                    }
                    alert(`Aviso de migración: ${errMsg}`);
                    return;
                }

                const data = await res.json();
                if (data.success) {
                    alert(`¡Migración completada exitosamente!\n• ${data.imported_transactions} transacciones importadas\n• ${data.imported_invoices} folios fiscales asegurados como conciliados.`);
                    if (data.meses_afectados && data.meses_afectados.length > 0) {
                        const targetMonth = data.meses_afectados[0];
                        const parts = targetMonth.split('-');
                        currentReconYear = parts[0];
                        currentReconMonthNum = parts[1];
                        currentReconMonth = targetMonth;
                        const yearSelect = document.getElementById('reconYearSelect');
                        if (yearSelect) yearSelect.value = currentReconYear;
                    }
                    closeModal();
                    loadReconciliationData(true);
                } else {
                    alert(`Aviso de migración: ${data.detail || 'Error en formato'}`);
                }
            } catch (err) {
                console.error("Error en migración:", err);
                alert(`Error durante la migración: ${err.message || 'Error de red'}`);
            } finally {
                btnSubmit.disabled = false;
                if (progress) progress.classList.add('hidden');
            }
        });
    }
}

// -------------------------------------------------------------
// MODAL: RESUMEN MENSUAL DE COMPROBACIÓN Y FLUJO
// -------------------------------------------------------------
let reconSummaryChartInstance = null;

function initMonthlySummaryModal() {
    const btnOpen = document.getElementById('btnOpenMonthlySummaryModal');
    const modal = document.getElementById('modalMonthlySummary');
    const btnCloseX = document.getElementById('btnCloseSummaryModalX');
    const btnClose = document.getElementById('btnCloseSummaryModal');
    const btnPrint = document.getElementById('btnPrintSummaryReport');

    if (btnOpen) {
        btnOpen.addEventListener('click', () => {
            openMonthlySummaryModal();
        });
    }

    const closeModal = () => {
        if (modal) modal.classList.add('hidden');
    };

    if (btnCloseX) btnCloseX.addEventListener('click', closeModal);
    if (btnClose) btnClose.addEventListener('click', closeModal);

    if (btnPrint) {
        btnPrint.addEventListener('click', () => {
            document.body.classList.add('is-printing-summary');
            let cleaned = false;
            const cleanUp = () => {
                if (cleaned) return;
                cleaned = true;
                document.body.classList.remove('is-printing-summary');
                window.removeEventListener('afterprint', cleanUp);
            };
            window.addEventListener('afterprint', cleanUp);
            window.print();
            setTimeout(cleanUp, 45000);
        });
    }
}

async function openMonthlySummaryModal() {
    const modal = document.getElementById('modalMonthlySummary');
    if (!modal) return;
    modal.classList.remove('hidden');

    const loading = document.getElementById('summaryModalLoading');
    const content = document.getElementById('summaryModalContent');
    const subtitle = document.getElementById('summaryModalSubtitle');
    const badge = document.getElementById('summaryModalEntityBadge');

    if (loading) loading.classList.remove('hidden');
    if (content) content.classList.add('hidden');

    const entityName = (currentReconEntity === 'MEHA850118Q96') ? 'AMDI' : 'HIPHA';
    if (badge) {
        badge.textContent = entityName;
        badge.style.background = (currentReconEntity === 'MEHA850118Q96') ? 'rgba(168, 85, 247, 0.15)' : 'rgba(56, 189, 248, 0.15)';
        badge.style.color = (currentReconEntity === 'MEHA850118Q96') ? '#c084fc' : '#38bdf8';
        badge.style.borderColor = (currentReconEntity === 'MEHA850118Q96') ? 'rgba(168, 85, 247, 0.35)' : 'rgba(56, 189, 248, 0.35)';
    }

    try {
        const targetMonth = currentReconMonth || `${currentReconYear}-${currentReconMonthNum}`;
        const res = await fetch(`/api/dashboard/reconciliation/monthly-flow-summary?account_rfc=${encodeURIComponent(currentReconEntity)}&month=${encodeURIComponent(targetMonth)}`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('dashboard_token')}`
            }
        });

        if (!res.ok) {
            throw new Error(`Error ${res.status}: ${res.statusText}`);
        }

        const data = await res.json();
        renderMonthlySummaryData(data);
    } catch (err) {
        console.error("Error al cargar resumen mensual:", err);
        if (loading) {
            loading.innerHTML = `
                <div style="color: #ef4444; font-size: 0.95rem; font-weight: 600;">⚠️ Error al obtener el resumen mensual</div>
                <div style="color: var(--text-muted); font-size: 0.8rem; margin-top: 0.35rem;">${err.message || 'Error de conexión'}</div>
            `;
        }
    }
}

function renderMonthlySummaryData(data) {
    const loading = document.getElementById('summaryModalLoading');
    const content = document.getElementById('summaryModalContent');
    const subtitle = document.getElementById('summaryModalSubtitle');

    if (loading) loading.classList.add('hidden');
    if (content) content.classList.remove('hidden');

    if (subtitle) {
        subtitle.textContent = `Período: ${data.month_label} • Entidad: ${data.entity.name} (${data.entity.rfc})`;
    }

    // KPIs Superiores
    const totalFacturas = data.total_facturas || {};
    const totalFacturasCount = totalFacturas.count || 0;
    const totalFacturasMonto = totalFacturas.monto || 0;
    const pctComprobado = totalFacturas.pct_comprobado || 0;

    const elTotalCount = document.getElementById('sumKpiTotalFacturas');
    if (elTotalCount) elTotalCount.innerHTML = `${totalFacturasCount} <span style="font-size: 0.85rem; font-weight: 500; color: var(--text-muted);">facturas (${totalFacturas.count_egresos || 0} Egr · ${totalFacturas.count_ingresos || 0} Ing)</span>`;

    const elTotalMonto = document.getElementById('sumKpiTotalFacturasMonto');
    if (elTotalMonto) elTotalMonto.textContent = `$${totalFacturasMonto.toLocaleString('es-MX', {minimumFractionDigits: 2})} MXN`;

    // Egresos comprobados
    const invex = data.pagadas_tc_invex || {};
    const efectivo = data.pagadas_efectivo || {};
    const fiscal = data.pagadas_cuenta_fiscal || {};
    const tcBbva = data.pagadas_tc_bbva || {};
    const cobradas = data.cobradas_cuenta_fiscal || {};
    const pendientes = data.pendientes_comprobacion || {};
    const bancoSinCfdi = data.banco_sin_cfdi || {};

    const totalComprobadoMonto = (invex.monto || 0) + (efectivo.monto || 0) + (fiscal.monto || 0) + (tcBbva.monto || 0);

    const elCompMonto = document.getElementById('sumKpiComprobadosMonto');
    if (elCompMonto) elCompMonto.textContent = `$${totalComprobadoMonto.toLocaleString('es-MX', {minimumFractionDigits: 2})}`;

    const elCompPct = document.getElementById('sumKpiComprobadosPct');
    if (elCompPct) elCompPct.textContent = `${pctComprobado}% de egresos cubiertos`;

    const elPendCount = document.getElementById('sumKpiPendientesCount');
    if (elPendCount) elPendCount.innerHTML = `${pendientes.count || 0} <span style="font-size: 0.85rem; font-weight: 500; color: var(--text-muted);">facturas</span>`;

    const elPendMonto = document.getElementById('sumKpiPendientesMonto');
    if (elPendMonto) elPendMonto.textContent = `$${(pendientes.monto || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})} MXN`;

    const elSinCfdiCount = document.getElementById('sumKpiSinCfdiCount');
    if (elSinCfdiCount) elSinCfdiCount.innerHTML = `${bancoSinCfdi.count || 0} <span style="font-size: 0.85rem; font-weight: 500; color: var(--text-muted);">cargos</span>`;

    const elSinCfdiMonto = document.getElementById('sumKpiSinCfdiMonto');
    if (elSinCfdiMonto) elSinCfdiMonto.textContent = `$${(bancoSinCfdi.monto || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})} MXN`;

    // Center Chart Overlay
    const chartCenterPct = document.getElementById('chartCenterPct');
    if (chartCenterPct) {
        chartCenterPct.textContent = `${pctComprobado}%`;
        chartCenterPct.style.color = (pctComprobado >= 99) ? '#10b981' : (pctComprobado >= 50 ? '#38bdf8' : '#eab308');
    }

    // Rows and Progress Bars (calculate % based on total egresos or total)
    const egresosTot = (totalFacturas.monto_egresos && totalFacturas.monto_egresos > 0) ? totalFacturas.monto_egresos : (totalFacturasMonto || 1);

    const updateRow = (montoId, badgeId, barId, count, monto) => {
        const elMonto = document.getElementById(montoId);
        const elBadge = document.getElementById(badgeId);
        const elBar = document.getElementById(barId);
        if (elMonto) elMonto.textContent = `$${(monto || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}`;
        if (elBadge) elBadge.textContent = `${count || 0} facturas`;
        if (elBar) {
            const pct = Math.min(100, Math.round(((monto || 0) / egresosTot) * 100));
            elBar.style.width = `${pct}%`;
        }
    };

    updateRow('sumRowInvexMonto', 'sumRowInvexBadge', 'sumRowInvexBar', invex.count, invex.monto);
    updateRow('sumRowEfectivoMonto', 'sumRowEfectivoBadge', 'sumRowEfectivoBar', efectivo.count, efectivo.monto);
    updateRow('sumRowFiscalMonto', 'sumRowFiscalBadge', 'sumRowFiscalBar', fiscal.count, fiscal.monto);
    updateRow('sumRowTcBbvaMonto', 'sumRowTcBbvaBadge', 'sumRowTcBbvaBar', tcBbva.count, tcBbva.monto);
    updateRow('sumRowCobradasMonto', 'sumRowCobradasBadge', 'sumRowCobradasBar', cobradas.count, cobradas.monto);
    updateRow('sumRowPendientesMonto', 'sumRowPendientesBadge', 'sumRowPendientesBar', pendientes.count, pendientes.monto);

    // Banco sin CFDI row
    const elSinMonto = document.getElementById('sumRowBancoSinCfdiMonto');
    const elSinBadge = document.getElementById('sumRowBancoSinCfdiBadge');
    if (elSinMonto) elSinMonto.textContent = `$${(bancoSinCfdi.monto || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}`;
    if (elSinBadge) elSinBadge.textContent = `${bancoSinCfdi.count || 0} cargos`;

    // Render lists inside accordion
    renderCategoryInvoiceList('listTcInvex', invex.invoices, 'No hay facturas pagadas con TC Invex en este mes.');
    renderCategoryInvoiceList('listEfectivo', efectivo.invoices, 'No hay facturas pagadas en efectivo.');
    renderCategoryInvoiceList('listCuentaFiscal', fiscal.invoices, 'No hay facturas pagadas desde la cuenta fiscal BBVA.');
    renderCategoryInvoiceList('listTcBbva', tcBbva.invoices, 'No hay facturas pagadas con TC BBVA.');
    renderCategoryInvoiceList('listCobradasFiscal', cobradas.invoices, 'No hay facturas de ingreso cobradas en este mes.');
    renderCategoryInvoiceList('listPendientes', pendientes.invoices, '¡Excelente! No hay facturas pendientes de comprobar.');
    renderCategoryTransactionsList('listBancoSinCfdi', bancoSinCfdi.transactions, 'No hay movimientos bancarios sin factura.');

    // Build Chart.js Donut Chart
    renderSummaryChart(data);
}

function renderCategoryInvoiceList(containerId, invoices, emptyMsg) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!invoices || invoices.length === 0) {
        el.innerHTML = `<div style="font-size: 0.78rem; color: var(--text-muted); font-style: italic; padding: 0.35rem 0;">${emptyMsg}</div>`;
        return;
    }

    el.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 0.45rem; max-height: 200px; overflow-y: auto;">
            ${invoices.map(inv => `
                <div class="summary-inv-row" style="display: flex; justify-content: space-between; align-items: center; background: rgba(0,0,0,0.2); border: 1px solid var(--border-color); border-radius: 6px; padding: 0.45rem 0.65rem; font-size: 0.78rem;">
                    <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 65%;">
                        <strong style="color: var(--text-main);">${escapeHtml(inv.emisor || '')}</strong>
                        <div style="color: var(--text-muted); font-size: 0.72rem; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(inv.conceptos || 'Sin concepto')}</div>
                        <div style="color: var(--text-muted); font-size: 0.7rem;">${inv.fecha} • FP: ${inv.forma_pago || 'N/A'} • UUID: ${inv.folio || ''}</div>
                    </div>
                    <div style="text-align: right; white-space: nowrap;">
                        <strong style="color: #ffffff; font-size: 0.85rem;">$${(inv.total || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}</strong>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

function renderCategoryTransactionsList(containerId, transactions, emptyMsg) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!transactions || transactions.length === 0) {
        el.innerHTML = `<div style="font-size: 0.78rem; color: var(--text-muted); font-style: italic; padding: 0.35rem 0;">${emptyMsg}</div>`;
        return;
    }

    el.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 0.45rem; max-height: 200px; overflow-y: auto;">
            ${transactions.map(tx => `
                <div class="summary-inv-row" style="display: flex; justify-content: space-between; align-items: center; background: rgba(0,0,0,0.2); border: 1px solid var(--border-color); border-radius: 6px; padding: 0.45rem 0.65rem; font-size: 0.78rem;">
                    <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 70%;">
                        <strong style="color: #f87171;">${escapeHtml(tx.concepto || '')}</strong>
                        <div style="color: var(--text-muted); font-size: 0.7rem;">${tx.fecha} • Banco: ${tx.banco || 'N/A'}</div>
                    </div>
                    <div style="text-align: right; white-space: nowrap;">
                        <strong style="color: #ef4444; font-size: 0.85rem;">$${(tx.monto || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}</strong>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

window.toggleSummaryCategoryList = function(listId) {
    const el = document.getElementById(listId);
    if (!el) return;
    el.classList.toggle('hidden');
};

function renderSummaryChart(data) {
    const canvas = document.getElementById('canvasReconMonthlyChart');
    if (!canvas) return;

    if (reconSummaryChartInstance) {
        reconSummaryChartInstance.destroy();
        reconSummaryChartInstance = null;
    }

    const invex = (data.pagadas_tc_invex && data.pagadas_tc_invex.monto) || 0;
    const efectivo = (data.pagadas_efectivo && data.pagadas_efectivo.monto) || 0;
    const fiscal = (data.pagadas_cuenta_fiscal && data.pagadas_cuenta_fiscal.monto) || 0;
    const tcBbva = (data.pagadas_tc_bbva && data.pagadas_tc_bbva.monto) || 0;
    const pendientes = (data.pendientes_comprobacion && data.pendientes_comprobacion.monto) || 0;

    const labels = [];
    const chartData = [];
    const colors = [];

    if (invex > 0) {
        labels.push('TC Invex');
        chartData.push(invex);
        colors.push('#a855f7');
    }
    if (efectivo > 0) {
        labels.push('Efectivo');
        chartData.push(efectivo);
        colors.push('#10b981');
    }
    if (fiscal > 0) {
        labels.push('Cuenta Fiscal (BBVA)');
        chartData.push(fiscal);
        colors.push('#0284c7');
    }
    if (tcBbva > 0) {
        labels.push('TC BBVA / Otras');
        chartData.push(tcBbva);
        colors.push('#3b82f6');
    }
    if (pendientes > 0) {
        labels.push('Pendientes de Comprobar');
        chartData.push(pendientes);
        colors.push('#eab308');
    }

    if (chartData.length === 0) {
        labels.push('Sin Facturas');
        chartData.push(1);
        colors.push('#334155');
    }

    reconSummaryChartInstance = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: chartData,
                backgroundColor: colors,
                borderWidth: 2,
                borderColor: '#0f172a',
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const val = context.raw || 0;
                            return ` $${val.toLocaleString('es-MX', {minimumFractionDigits: 2})}`;
                        }
                    }
                }
            }
        }
    });

    // Custom HTML legend
    const legendEl = document.getElementById('chartLegendCustom');
    if (legendEl) {
        legendEl.innerHTML = labels.map((lbl, idx) => {
            const val = chartData[idx];
            return `
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div style="display: flex; align-items: center; gap: 0.4rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                        <span style="display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: ${colors[idx]}; flex-shrink: 0;"></span>
                        <span style="color: var(--text-muted);">${lbl}</span>
                    </div>
                    <strong style="color: var(--text-main); font-size: 0.8rem;">$${val.toLocaleString('es-MX', {minimumFractionDigits: 2})}</strong>
                </div>
            `;
        }).join('');
    }
}

// -------------------------------------------------------------
// SELECCIÓN MÚLTIPLE Y ACCIONES POR LOTE (BATCH RECONCILIATION)
// -------------------------------------------------------------

window.selectedReconTxIds = new Set();
let isBatchMarkNoAplica = false;
let isBatchEditProject = false;

function updateReconBatchSelection() {
    const checkboxes = document.querySelectorAll('.recon-row-checkbox');
    const master = document.getElementById('reconSelectAllCheckbox');
    const bar = document.getElementById('reconBatchActionBar');
    const countEl = document.getElementById('reconBatchSelectedCount');

    window.selectedReconTxIds = new Set();
    let allChecked = checkboxes.length > 0;

    checkboxes.forEach(cb => {
        const id = parseInt(cb.value, 10);
        const tr = document.getElementById(`recon-row-${id}`);
        if (cb.checked) {
            window.selectedReconTxIds.add(id);
            if (tr) {
                tr.classList.add('selected-row');
                tr.style.background = 'rgba(56, 189, 248, 0.08)';
            }
        } else {
            allChecked = false;
            if (tr) {
                tr.classList.remove('selected-row');
                tr.style.background = 'transparent';
            }
        }
    });

    if (master) {
        master.checked = allChecked && checkboxes.length > 0;
        master.indeterminate = !allChecked && window.selectedReconTxIds.size > 0;
    }

    const count = window.selectedReconTxIds.size;
    if (countEl) countEl.textContent = count;

    if (bar) {
        if (count > 0) {
            bar.style.display = 'flex';
        } else {
            bar.style.display = 'none';
        }
    }
}

function toggleSelectAllRecon(master) {
    const isChecked = master ? master.checked : false;
    const checkboxes = document.querySelectorAll('.recon-row-checkbox');
    checkboxes.forEach(cb => {
        cb.checked = isChecked;
    });
    updateReconBatchSelection();
}

function clearReconBatchSelection(uncheckDom = true) {
    window.selectedReconTxIds = new Set();
    const master = document.getElementById('reconSelectAllCheckbox');
    if (master) {
        master.checked = false;
        master.indeterminate = false;
    }
    const bar = document.getElementById('reconBatchActionBar');
    if (bar) bar.style.display = 'none';
    const countEl = document.getElementById('reconBatchSelectedCount');
    if (countEl) countEl.textContent = '0';

    if (uncheckDom) {
        const checkboxes = document.querySelectorAll('.recon-row-checkbox');
        checkboxes.forEach(cb => {
            cb.checked = false;
            const tr = document.getElementById(`recon-row-${cb.value}`);
            if (tr) {
                tr.classList.remove('selected-row');
                tr.style.background = 'transparent';
            }
        });
    }
}

async function applyBatchPersonalExpense() {
    const count = window.selectedReconTxIds ? window.selectedReconTxIds.size : 0;
    if (count === 0) {
        alert('Por favor selecciona al menos un movimiento de la tabla.');
        return;
    }

    if (!confirm(`¿Deseas marcar ${count} movimiento(s) como "Gasto Personal / No Deducible" y asignarlos a "DELGADILLO MEDINA"?`)) {
        return;
    }

    const btn = document.getElementById('btnBatchPersonalExpense');
    const origHtml = btn ? btn.innerHTML : '';
    try {
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = `<span>⏳ Aplicando a ${count}...</span>`;
        }

        const res = await fetch(`${API_BASE}/reconciliation/transactions/batch-status`, {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                transaction_ids: Array.from(window.selectedReconTxIds),
                status_conciliacion: 'NO_APLICA',
                motivo: 'Gasto Personal / No Deducible (DELGADILLO MEDINA)',
                area_proyecto: 'DELGADILLO MEDINA'
            })
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Error al aplicar justificación por lote');
        }

        const data = await res.json();
        clearReconBatchSelection();
        await loadReconciliationData(false);
    } catch (err) {
        console.error("Error en batch personal expense:", err);
        alert(err.message || 'Error al actualizar movimientos en lote.');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    }
}

function openBatchMarkNoAplicaModal() {
    const count = window.selectedReconTxIds ? window.selectedReconTxIds.size : 0;
    if (count === 0) {
        alert('Por favor selecciona al menos un movimiento de la tabla.');
        return;
    }

    isBatchMarkNoAplica = true;
    const modal = document.getElementById('modalMarkNoAplica');
    if (!modal) return;

    document.getElementById('markNoAplicaTxId').value = 'BATCH';
    document.getElementById('markNoAplicaTxConcept').textContent = `📦 Selección múltiple: ${count} movimientos bancarios`;
    document.getElementById('markNoAplicaTxDate').textContent = `Total seleccionados: ${count}`;
    document.getElementById('markNoAplicaTxAmount').textContent = `Acción por Lote`;

    const reasonSelect = document.getElementById('markNoAplicaReasonSelect');
    const customGroup = document.getElementById('markNoAplicaCustomGroup');
    const customInput = document.getElementById('markNoAplicaCustomInput');

    if (reasonSelect) {
        reasonSelect.value = 'Gasto Personal / No Deducible (DELGADILLO MEDINA)';
    }
    if (customGroup) customGroup.classList.add('hidden');
    if (customInput) customInput.value = '';

    modal.classList.remove('hidden');
}

function openBatchEditProjectModal() {
    const count = window.selectedReconTxIds ? window.selectedReconTxIds.size : 0;
    if (count === 0) {
        alert('Por favor selecciona al menos un movimiento de la tabla.');
        return;
    }

    isBatchEditProject = true;
    const modal = document.getElementById('modalEditProject');
    if (!modal) return;

    document.getElementById('editProjectTxId').value = 'BATCH';
    document.getElementById('editProjectTxConcept').textContent = `📦 Selección múltiple: ${count} movimientos bancarios`;
    document.getElementById('editProjectTxDate').textContent = `Total seleccionados: ${count}`;
    document.getElementById('editProjectTxAmount').textContent = `Acción por Lote`;

    const input = document.getElementById('editProjectInput');
    if (input) {
        input.value = 'DELGADILLO MEDINA';
        setTimeout(() => input.focus(), 100);
    }

    modal.classList.remove('hidden');
}

// -------------------------------------------------------------
// MODAL: EDICIÓN DE PROYECTO / ÁREA
// -------------------------------------------------------------
function openEditProjectModal(txId, currentProject, concepto, monto, fecha) {
    isBatchEditProject = false;
    const modal = document.getElementById('modalEditProject');
    if (!modal) return;

    document.getElementById('editProjectTxId').value = txId;
    document.getElementById('editProjectTxConcept').textContent = concepto || '-';
    document.getElementById('editProjectTxDate').textContent = fecha ? `Fecha: ${fecha}` : '-';
    document.getElementById('editProjectTxAmount').textContent = monto ? `$${Number(monto).toLocaleString('es-MX', {minimumFractionDigits: 2})}` : '-';
    
    const input = document.getElementById('editProjectInput');
    if (input) {
        input.value = currentProject && currentProject !== 'General' ? currentProject : '';
    }

    modal.classList.remove('hidden');
    setTimeout(() => { if (input) input.focus(); }, 100);
}

function closeEditProjectModal() {
    isBatchEditProject = false;
    const modal = document.getElementById('modalEditProject');
    if (modal) modal.classList.add('hidden');
}

async function saveTransactionProject() {
    const input = document.getElementById('editProjectInput');
    const updateCfdiCheckbox = document.getElementById('editProjectUpdateCfdi');
    const btnSave = document.getElementById('btnSaveEditProject');

    const newProject = (input ? input.value : '').trim() || 'General';
    const updateCfdi = updateCfdiCheckbox ? updateCfdiCheckbox.checked : true;

    try {
        if (btnSave) {
            btnSave.disabled = true;
            btnSave.textContent = 'Guardando...';
        }

        if (isBatchEditProject) {
            const count = window.selectedReconTxIds ? window.selectedReconTxIds.size : 0;
            if (count === 0) throw new Error('No hay movimientos seleccionados.');

            const res = await fetch(`${API_BASE}/reconciliation/transactions/batch-project`, {
                method: 'POST',
                headers: {
                    ...getAuthHeaders(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    transaction_ids: Array.from(window.selectedReconTxIds),
                    area_proyecto: newProject,
                    update_cfdi: updateCfdi
                })
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || 'Error al actualizar proyectos en lote');
            }

            closeEditProjectModal();
            clearReconBatchSelection();
            await loadReconciliationTransactions();
        } else {
            const txId = document.getElementById('editProjectTxId').value;
            if (!txId) return;

            const res = await fetch(`${API_BASE}/reconciliation/transactions/${txId}/project`, {
                method: 'PATCH',
                headers: {
                    ...getAuthHeaders(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    area_proyecto: newProject,
                    update_cfdi: updateCfdi
                })
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || 'Error al actualizar proyecto');
            }

            closeEditProjectModal();
            await loadReconciliationTransactions();
        }
    } catch (err) {
        console.error("Error guardando proyecto:", err);
        alert(err.message || 'Error al guardar el proyecto.');
    } finally {
        if (btnSave) {
            btnSave.disabled = false;
            btnSave.textContent = 'Guardar Proyecto';
        }
    }
}

// -------------------------------------------------------------
// MODAL: JUSTIFICAR MOVIMIENTO (NO REQUIERE CFDI)
// -------------------------------------------------------------
function openMarkNoAplicaModal(txId, concepto, monto, fecha) {
    isBatchMarkNoAplica = false;
    const modal = document.getElementById('modalMarkNoAplica');
    if (!modal) return;

    document.getElementById('markNoAplicaTxId').value = txId;
    document.getElementById('markNoAplicaTxConcept').textContent = concepto || '-';
    document.getElementById('markNoAplicaTxDate').textContent = fecha ? `Fecha: ${fecha}` : '-';
    const upper = (concepto || '').toUpperCase();
    const isIncome = upper.includes('DEPOSITO') || upper.includes('ABONO') || upper.includes('SPEI RECIBIDO');
    const sign = isIncome ? '+' : '-';
    document.getElementById('markNoAplicaTxAmount').textContent = monto ? `${sign}$${Number(monto).toLocaleString('es-MX', {minimumFractionDigits: 2})}` : '-';

    const reasonSelect = document.getElementById('markNoAplicaReasonSelect');
    const customGroup = document.getElementById('markNoAplicaCustomGroup');
    const customInput = document.getElementById('markNoAplicaCustomInput');

    if (reasonSelect) {
        // Autoselección inteligente basada en concepto
        if (upper.includes('ENTRE CUENTAS') || upper.includes('CUENTAS PROPIAS') || upper.includes('CUENTA PROPIA') || upper.includes('TRASPASO') || upper.includes('TRANSFERENCIA PROPIA') || upper.includes('DELGADILLO') || upper.includes('ADRIANA MEDINA')) {
            reasonSelect.value = 'Traspaso entre Cuentas Propias';
        } else if (upper.includes('SAT') || upper.includes('IMPUESTO') || upper.includes('DECLARAC') || upper.includes('TESORERIA')) {
            reasonSelect.value = 'Impuestos SAT (Pago de declaraciones / provisionales)';
        } else if (upper.includes('TARJETA') || upper.includes('MERCADO PAGO') || upper.includes('MERCADOPAGO') || upper.includes('ML') || upper.includes('PAGO TC')) {
            reasonSelect.value = 'Pago / Liquidación de Tarjeta de Crédito (Traspaso a ML / Tarjeta)';
        } else if (upper.includes('COMISION') || upper.includes('INTERES')) {
            reasonSelect.value = 'Comisión / Interés Bancario Exento';
        } else {
            reasonSelect.value = 'Impuestos SAT (Pago de declaraciones / provisionales)';
        }
    }

    if (customGroup) customGroup.classList.add('hidden');
    if (customInput) customInput.value = '';

    modal.classList.remove('hidden');
}

function closeMarkNoAplicaModal() {
    isBatchMarkNoAplica = false;
    const modal = document.getElementById('modalMarkNoAplica');
    if (modal) modal.classList.add('hidden');
}

async function saveTransactionNoAplica() {
    const reasonSelect = document.getElementById('markNoAplicaReasonSelect');
    const customInput = document.getElementById('markNoAplicaCustomInput');
    const btnConfirm = document.getElementById('btnConfirmMarkNoAplica');

    let motivo = reasonSelect ? reasonSelect.value : 'No requiere comprobante fiscal';
    if (motivo === 'OTRO') {
        motivo = (customInput ? customInput.value : '').trim() || 'Movimiento no sujeto a CFDI';
    }

    try {
        if (btnConfirm) {
            btnConfirm.disabled = true;
            btnConfirm.textContent = 'Guardando...';
        }

        if (isBatchMarkNoAplica) {
            const count = window.selectedReconTxIds ? window.selectedReconTxIds.size : 0;
            if (count === 0) throw new Error('No hay movimientos seleccionados.');

            const res = await fetch(`${API_BASE}/reconciliation/transactions/batch-status`, {
                method: 'POST',
                headers: {
                    ...getAuthHeaders(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    transaction_ids: Array.from(window.selectedReconTxIds),
                    status_conciliacion: 'NO_APLICA',
                    motivo: motivo
                })
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || 'Error al justificar lote');
            }

            closeMarkNoAplicaModal();
            clearReconBatchSelection();
            await loadReconciliationData(false);
        } else {
            const txId = document.getElementById('markNoAplicaTxId').value;
            if (!txId) return;

            const res = await fetch(`${API_BASE}/reconciliation/transactions/${txId}/status`, {
                method: 'PATCH',
                headers: {
                    ...getAuthHeaders(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    status_conciliacion: 'NO_APLICA',
                    motivo: motivo
                })
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || 'Error al justificar movimiento');
            }

            closeMarkNoAplicaModal();
            // Recargar datos y overview para recalcular el Check de Mes Completo
            await loadReconciliationData(false);
        }
    } catch (err) {
        console.error("Error al marcar como no aplica:", err);
        alert(err.message || 'Error al justificar movimiento.');
    } finally {
        if (btnConfirm) {
            btnConfirm.disabled = false;
            btnConfirm.textContent = 'Confirmar y Justificar';
        }
    }
}

async function revertTransactionSinCfdi(txId) {
    if (!confirm('¿Deseas desmarcar este movimiento para que vuelva a requerir factura fiscal (CFDI)?')) {
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/reconciliation/transactions/${txId}/status`, {
            method: 'PATCH',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                status_conciliacion: 'SIN_CFDI'
            })
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Error al revertir estatus');
        }

        await loadReconciliationData(false);
    } catch (err) {
        console.error("Error al revertir estatus:", err);
        alert(err.message || 'Error al revertir estatus.');
    }
}

function initProjectAndExemptionModals() {
    // Modal Edit Project
    const btnCloseProjX = document.getElementById('btnCloseEditProjectX');
    const btnCancelProj = document.getElementById('btnCancelEditProject');
    const btnSaveProj = document.getElementById('btnSaveEditProject');
    const projChips = document.querySelectorAll('.btn-project-chip');

    if (btnCloseProjX) btnCloseProjX.addEventListener('click', closeEditProjectModal);
    if (btnCancelProj) btnCancelProj.addEventListener('click', closeEditProjectModal);
    if (btnSaveProj) btnSaveProj.addEventListener('click', saveTransactionProject);

    projChips.forEach(chip => {
        chip.addEventListener('click', () => {
            const projName = chip.dataset.proj || chip.textContent.trim();
            const input = document.getElementById('editProjectInput');
            if (input) input.value = projName;
        });
    });

    // Modal Mark No Aplica
    const btnCloseNoAplicaX = document.getElementById('btnCloseMarkNoAplicaX');
    const btnCancelNoAplica = document.getElementById('btnCancelMarkNoAplica');
    const btnConfirmNoAplica = document.getElementById('btnConfirmMarkNoAplica');
    const reasonSelect = document.getElementById('markNoAplicaReasonSelect');
    const customGroup = document.getElementById('markNoAplicaCustomGroup');

    if (btnCloseNoAplicaX) btnCloseNoAplicaX.addEventListener('click', closeMarkNoAplicaModal);
    if (btnCancelNoAplica) btnCancelNoAplica.addEventListener('click', closeMarkNoAplicaModal);
    if (btnConfirmNoAplica) btnConfirmNoAplica.addEventListener('click', saveTransactionNoAplica);

    if (reasonSelect) {
        reasonSelect.addEventListener('change', () => {
            if (reasonSelect.value === 'OTRO') {
                if (customGroup) customGroup.classList.remove('hidden');
                const customInput = document.getElementById('markNoAplicaCustomInput');
                if (customInput) customInput.focus();
            } else {
                if (customGroup) customGroup.classList.add('hidden');
            }
        });
    }
}

// Exposición global
window.initReconciliationModule = initReconciliationModule;
window.loadReconciliationData = loadReconciliationData;
window.loadReconciliationTransactions = loadReconciliationTransactions;
window.openMatchManualModal = openMatchManualModal;
window.approveMatchSuggestion = approveMatchSuggestion;
window.unmatchTransaction = unmatchTransaction;
window.deleteTransaction = deleteTransaction;
window.autoSyncMailbox = autoSyncMailbox;
window.openMailboxInvoicesModal = openMailboxInvoicesModal;
window.openEditProjectModal = openEditProjectModal;
window.closeEditProjectModal = closeEditProjectModal;
window.saveTransactionProject = saveTransactionProject;
window.openMarkNoAplicaModal = openMarkNoAplicaModal;
window.closeMarkNoAplicaModal = closeMarkNoAplicaModal;
window.saveTransactionNoAplica = saveTransactionNoAplica;
window.revertTransactionSinCfdi = revertTransactionSinCfdi;
window.toggleSelectAllRecon = toggleSelectAllRecon;
window.updateReconBatchSelection = updateReconBatchSelection;
window.clearReconBatchSelection = clearReconBatchSelection;
window.applyBatchPersonalExpense = applyBatchPersonalExpense;
window.openBatchMarkNoAplicaModal = openBatchMarkNoAplicaModal;
window.openBatchEditProjectModal = openBatchEditProjectModal;
window.openComprobarInvoiceModal = openComprobarInvoiceModal;
window.closeComprobarInvoiceModal = closeComprobarInvoiceModal;
window.submitComprobarInvoice = submitComprobarInvoice;
window.revertComprobarInvoice = revertComprobarInvoice;

// ==========================================================================
// MÓDULO: MONITOREO WEB & AGENTE GUARDIÁN (Fleet Health)
// ==========================================================================
let currentWebHealthData = null;
let currentWebHealthFilter = 'ALL';
let currentWebHealthSearch = '';
let isWebHealthAuditing = false;
let activeModalDomain = null;
let webHealthInitialized = false;

function formatWebHealthMarkdown(text) {
    if (!text) return '';
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code style="background: rgba(255,255,255,0.1); padding: 1px 4px; border-radius: 4px; font-family: monospace;">$1</code>')
        .replace(/\n/g, '<br>');
}

function formatWebHealthDate(isoString) {
    if (!isoString) return 'Sin auditorías registradas';
    try {
        const d = new Date(isoString);
        if (isNaN(d.getTime())) return isoString;
        return 'Última inspección: ' + d.toLocaleString('es-MX', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return 'Última inspección: ' + isoString;
    }
}

function initWebHealthModule() {
    if (webHealthInitialized) return;
    webHealthInitialized = true;

    // Buscador en tiempo real
    const searchInput = document.getElementById('webHealthSearchInput');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            currentWebHealthSearch = (e.target.value || '').toLowerCase().trim();
            renderWebHealthGrid();
        });
    }

    // Botones de filtro por estatus
    const filterBtns = document.querySelectorAll('.webhealth-filter-btn');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentWebHealthFilter = btn.dataset.filter || 'ALL';
            renderWebHealthGrid();
        });
    });

    // Botón de recarga de datos
    const btnRefresh = document.getElementById('btnRefreshWebHealth');
    if (btnRefresh) {
        btnRefresh.addEventListener('click', () => {
            loadWebHealthOverview(true);
        });
    }

    // Botón de auditar toda la flota
    const btnRunFleet = document.getElementById('btnRunFleetAudit');
    if (btnRunFleet) {
        btnRunFleet.addEventListener('click', () => {
            runFleetAudit();
        });
    }

    // Eventos del Modal
    const modal = document.getElementById('webHealthModal');
    const btnCloseX = document.getElementById('btnCloseWebHealthModalX');
    const btnClose = document.getElementById('btnCloseWebHealthModal');
    const btnReaudit = document.getElementById('btnModalReauditDomain');

    if (btnCloseX) btnCloseX.addEventListener('click', closeWebHealthModal);
    if (btnClose) btnClose.addEventListener('click', closeWebHealthModal);
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeWebHealthModal();
        });
    }

    if (btnReaudit) {
        btnReaudit.addEventListener('click', () => {
            if (activeModalDomain) {
                runSingleSiteAudit(activeModalDomain, btnReaudit);
            }
        });
    }

    // Escape para cerrar modal
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) {
            closeWebHealthModal();
        }
    });
}

async function loadWebHealthOverview(forceRefresh = false) {
    const grid = document.getElementById('webHealthGrid');
    if (grid) {
        grid.innerHTML = `
            <div style="grid-column: 1 / -1; padding: 3.5rem; text-align: center; color: var(--text-muted);">
                <div class="spinner" style="margin: 0 auto 0.85rem auto;"></div>
                Cargando métricas de infraestructura y diagnóstico del Guardián...
            </div>
        `;
    }

    try {
        const url = `${API_BASE}/web-health/overview?force_refresh=${forceRefresh ? 'true' : 'false'}`;
        const res = await fetch(url, {
            headers: getAuthHeaders()
        });

        if (!res.ok) {
            if (res.status === 401) {
                showLogin();
                return;
            }
            throw new Error(`Error en el servidor: HTTP ${res.status}`);
        }

        const data = await res.json();
        if (data && Array.isArray(data.sites)) {
            data.sites = data.sites.filter(site => {
                const dom = (site.domain || '').toLowerCase();
                const name = (site.client_name || '').toLowerCase();
                return !dom.includes('healthyice') && !name.includes('healthyice');
            });
            if (data.kpis) {
                data.kpis.total_sites = data.sites.length;
                data.kpis.healthy_sites = data.sites.filter(s => s.health_level === 'HEALTHY').length;
                data.kpis.warning_sites = data.sites.filter(s => s.health_level === 'WARNING').length;
                data.kpis.critical_sites = data.sites.filter(s => s.health_level === 'CRITICAL').length;
            }
        }
        currentWebHealthData = data;
        renderWebHealthKPIs(data.kpis, data.agent_summary, data.last_audit_iso);
        renderWebHealthGrid();
    } catch (err) {
        console.error('Error al cargar Monitoreo Web:', err);
        if (grid) {
            grid.innerHTML = `
                <div style="grid-column: 1 / -1; padding: 3rem; text-align: center; background: rgba(239,68,68,0.06); border: 1px solid rgba(239,68,68,0.25); border-radius: 12px;">
                    <p style="color: #f87171; font-weight: 600; margin-bottom: 0.75rem;">No se pudieron cargar los datos de monitoreo web.</p>
                    <button type="button" onclick="loadWebHealthOverview(true)" class="btn-primary-mini" style="background:#38bdf8; color:#0f172a; border:none; padding:0.5rem 1rem; border-radius:6px; font-weight:700; cursor:pointer;">
                        Reintentar
                    </button>
                </div>
            `;
        }
    }
}

function renderWebHealthKPIs(kpis, agentSummary, lastAuditIso) {
    if (!kpis) return;

    const elTotal = document.getElementById('kpiWebHealthTotal');
    const elRatio = document.getElementById('kpiWebHealthHealthyRatio');
    const elUptime = document.getElementById('kpiWebHealthUptime');
    const elCritical = document.getElementById('kpiWebHealthCriticalCount');
    const elLatency = document.getElementById('kpiWebHealthLatency');
    const elSslExp = document.getElementById('kpiWebHealthSslExpiring');
    const elSmtp = document.getElementById('kpiWebHealthSmtp');
    const elLlms = document.getElementById('kpiWebHealthLlms');
    const elAgent = document.getElementById('webHealthAgentSummary');
    const elTime = document.getElementById('webHealthLastAuditTime');

    if (elTotal) elTotal.textContent = kpis.total_sites || 0;
    if (elRatio) elRatio.textContent = `${kpis.healthy_sites || 0} saludables, ${kpis.warning_sites || 0} alertas`;

    if (elUptime) {
        const total = kpis.total_sites || 1;
        const upCount = total - (kpis.critical_sites || 0);
        const uptimePct = Math.round((upCount / total) * 100);
        elUptime.textContent = `${uptimePct}%`;
        elUptime.style.color = uptimePct === 100 ? '#34d399' : (uptimePct >= 90 ? '#fbbf24' : '#f87171');
    }
    if (elCritical) {
        const crit = kpis.critical_sites || 0;
        elCritical.textContent = crit === 0 ? '0 sitios caídos' : `${crit} sitio(s) con fallas críticas`;
        elCritical.style.color = crit === 0 ? '#10b981' : '#f87171';
    }

    if (elLatency) elLatency.textContent = `${Math.round(kpis.avg_response_time_ms || 0)} ms`;
    if (elSslExp) {
        elSslExp.textContent = kpis.ssl_expiring_soon_count || 0;
        elSslExp.style.color = (kpis.ssl_expiring_soon_count || 0) > 0 ? '#fbbf24' : '#34d399';
    }
    if (elSmtp) elSmtp.textContent = `${kpis.smtp_ok_count || 0} / ${kpis.total_sites || 0}`;
    if (elLlms) elLlms.textContent = `${kpis.llms_txt_count || 0} / ${kpis.total_sites || 0}`;

    if (elAgent) {
        elAgent.innerHTML = formatWebHealthMarkdown(agentSummary || 'Auditoría completada sin novedades.');
    }
    if (elTime) {
        elTime.textContent = formatWebHealthDate(lastAuditIso);
    }

    // Contadores de botones de filtro
    const countAll = document.getElementById('webHealthCountAll');
    const countHealthy = document.getElementById('webHealthCountHealthy');
    const countWarning = document.getElementById('webHealthCountWarning');
    const countCritical = document.getElementById('webHealthCountCritical');

    if (countAll) countAll.textContent = kpis.total_sites || 0;
    if (countHealthy) countHealthy.textContent = kpis.healthy_sites || 0;
    if (countWarning) countWarning.textContent = kpis.warning_sites || 0;
    if (countCritical) countCritical.textContent = kpis.critical_sites || 0;
}

function renderWebHealthGrid() {
    const grid = document.getElementById('webHealthGrid');
    if (!grid || !currentWebHealthData || !currentWebHealthData.sites) return;

    const search = (currentWebHealthSearch || '').toLowerCase().trim();
    const filteredSites = currentWebHealthData.sites.filter(site => {
        const dom = (site.domain || '').toLowerCase();
        const name = (site.client_name || '').toLowerCase();
        if (dom.includes('healthyice') || name.includes('healthyice')) return false;

        if (currentWebHealthFilter !== 'ALL' && site.health_level !== currentWebHealthFilter) {
            return false;
        }
        if (search) {
            const matchDomain = (site.domain || '').toLowerCase().includes(search);
            const matchClient = (site.client_name || '').toLowerCase().includes(search);
            const matchUrl = (site.url || '').toLowerCase().includes(search);
            if (!matchDomain && !matchClient && !matchUrl) return false;
        }
        return true;
    });

    if (filteredSites.length === 0) {
        grid.innerHTML = `
            <div style="grid-column: 1 / -1; padding: 3rem; text-align: center; color: var(--text-muted);">
                <p style="font-size: 1.1rem; margin-bottom: 0.35rem;">🔍 Sin resultados</p>
                <p style="font-size: 0.85rem;">No se encontraron sitios con el filtro o búsqueda actual.</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = filteredSites.map(site => {
        // Determinación de clases de badge y card
        let badgeClass = 'badge-healthy';
        let cardClass = 'status-healthy';
        let badgeText = 'Saludable';
        if (site.health_level === 'CRITICAL') {
            badgeClass = 'badge-critical';
            cardClass = 'status-critical';
            badgeText = 'Crítico';
        } else if (site.health_level === 'WARNING') {
            badgeClass = 'badge-warning';
            cardClass = 'status-warning';
            badgeText = 'Advertencia';
        }

        // Chip SSL
        let sslChipClass = site.ssl_valid ? 'chip-ok' : 'chip-err';
        let sslChipText = 'SSL Válido';
        if (!site.ssl_valid) {
            sslChipText = 'Sin SSL / Inválido';
        } else if (site.ssl_days_remaining != null) {
            sslChipText = `SSL ${site.ssl_days_remaining}d`;
            if (site.ssl_days_remaining < 30) {
                sslChipClass = 'chip-warn';
            }
        }

        // Chip SPF
        let spfChipClass = site.dns_spf_status === 'OK' ? 'chip-ok' : 'chip-warn';
        let spfChipText = `SPF ${site.dns_spf_status}`;

        // Chip Maps
        let mapsChipClass = 'chip-ok';
        let mapsChipText = `Maps: ${site.maps_status}`;
        if (site.maps_status === 'ERROR') mapsChipClass = 'chip-err';
        else if (site.maps_status === 'NO_MAPS') {
            mapsChipClass = '';
            mapsChipText = 'Sin Maps';
        }

        // Chip LLMs
        let llmsChipClass = site.has_llms_txt ? 'chip-ai' : 'chip-warn';
        let llmsChipText = site.has_llms_txt ? 'llms.txt OK' : 'Sin llms.txt';

        // Resumen de anomalías
        let issuesHtml = '';
        if (site.issues_summary && site.issues_summary.length > 0) {
            const displayIssues = site.issues_summary.slice(0, 2);
            const remaining = site.issues_summary.length - 2;
            issuesHtml = `
                <div style="display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.78rem; color: #fca5a5; background: rgba(239,68,68,0.06); padding: 0.5rem 0.65rem; border-radius: 6px; border: 1px solid rgba(239,68,68,0.2);">
                    ${displayIssues.map(iss => `<div style="display: flex; align-items: flex-start; gap: 0.35rem;"><span>⚠️</span><span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${iss}</span></div>`).join('')}
                    ${remaining > 0 ? `<span style="font-size: 0.72rem; color: #f87171; margin-left: 1.2rem;">+ ${remaining} observación(es) más</span>` : ''}
                </div>
            `;
        } else {
            issuesHtml = `
                <div style="font-size: 0.78rem; color: #34d399; display: flex; align-items: center; gap: 0.35rem;">
                    <span>✓</span><span>Operatividad óptima, sin alertas críticas</span>
                </div>
            `;
        }

        const scoreColor = site.overall_score >= 80 ? '#34d399' : (site.overall_score >= 50 ? '#fbbf24' : '#f87171');
        const latencyText = site.response_time_ms ? `${Math.round(site.response_time_ms)}ms` : 'N/D';

        return `
            <div class="webhealth-card ${cardClass}" id="siteCard_${site.domain.replace(/[^a-zA-Z0-9]/g, '_')}">
                <!-- Header de Tarjeta -->
                <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem;">
                    <div style="min-width: 0; flex: 1;">
                        <h3 style="font-size: 1.05rem; font-weight: 700; color: var(--text-main); margin: 0 0 0.2rem 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                            ${site.client_name || site.domain}
                        </h3>
                        <a href="${site.url || ('https://' + site.domain)}" target="_blank" rel="noopener noreferrer" style="color: #38bdf8; text-decoration: none; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 4px; font-family: monospace;">
                            <span>${site.domain}</span>
                            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                        </a>
                    </div>
                    <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 0.35rem;">
                        <span class="webhealth-badge ${badgeClass}">${badgeText}</span>
                        <span style="font-size: 0.75rem; font-weight: 700; color: ${scoreColor};">${site.overall_score}/100</span>
                    </div>
                </div>

                <!-- Métricas Clave -->
                <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.5rem; background: rgba(15,23,42,0.5); padding: 0.65rem; border-radius: 8px; border: 1px solid var(--border-color);">
                    <div>
                        <div style="font-size: 0.7rem; color: var(--text-muted); text-transform: uppercase;">HTTP & Latencia</div>
                        <div style="font-size: 0.85rem; font-weight: 600; color: ${site.is_up ? '#34d399' : '#f87171'};">
                            ${site.status_code || (site.is_up ? 200 : 'ERR')} • ${latencyText}
                        </div>
                    </div>
                    <div>
                        <div style="font-size: 0.7rem; color: var(--text-muted); text-transform: uppercase;">Certificado SSL</div>
                        <div style="font-size: 0.85rem; font-weight: 600; color: ${site.ssl_valid ? (site.ssl_days_remaining < 30 ? '#fbbf24' : '#34d399') : '#f87171'};">
                            ${site.ssl_valid ? (site.ssl_days_remaining != null ? `${site.ssl_days_remaining} días` : 'Válido') : 'Inválido'}
                        </div>
                    </div>
                </div>

                <!-- Chips Técnicos -->
                <div style="display: flex; flex-wrap: wrap; gap: 0.35rem;">
                    <span class="webhealth-chip ${site.is_up ? 'chip-ok' : 'chip-err'}">🌐 ${site.status_code || 200}</span>
                    <span class="webhealth-chip ${sslChipClass}">🔒 ${sslChipText}</span>
                    <span class="webhealth-chip ${spfChipClass}">✉️ ${spfChipText}</span>
                    <span class="webhealth-chip ${mapsChipClass}">🗺️ ${mapsChipText}</span>
                    <span class="webhealth-chip ${llmsChipClass}">🤖 ${llmsChipText}</span>
                </div>

                <!-- Resumen de Auditoría -->
                ${issuesHtml}

                <!-- Botones de Acción -->
                <div style="display: flex; gap: 0.5rem; margin-top: auto; padding-top: 0.6rem; border-top: 1px solid var(--border-color);">
                    <button type="button" onclick="openWebHealthDetailModal('${site.domain}')" class="btn-secondary-mini" style="flex: 1; background: rgba(255,255,255,0.05); color: var(--text-main); border: 1px solid var(--border-color); padding: 0.5rem; border-radius: 6px; font-size: 0.78rem; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.35rem; transition: all 0.2s;">
                        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                        <span>Diagnóstico</span>
                    </button>
                    <button type="button" onclick="runSingleSiteAudit('${site.domain}', this)" style="background: rgba(0,229,255,0.12); color: #00e5ff; border: 1px solid rgba(0,229,255,0.3); padding: 0.5rem 0.75rem; border-radius: 6px; font-size: 0.78rem; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.35rem; transition: all 0.2s;">
                        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                        <span>Auditar</span>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

async function runFleetAudit() {
    if (isWebHealthAuditing) return;
    isWebHealthAuditing = true;

    const btn = document.getElementById('btnRunFleetAudit');
    const btnText = document.getElementById('btnRunFleetAuditText');
    const agentSummary = document.getElementById('webHealthAgentSummary');

    if (btn) btn.disabled = true;
    if (btnText) btnText.textContent = 'Auditoría en proceso...';
    if (agentSummary) {
        agentSummary.innerHTML = `⚡ <strong>El Agente Guardián está inspeccionando toda la flota en paralelo...</strong><br>Verificando respuestas HTTP, certificados TLS/SSL, registros DNS SPF/DMARC, APIs de Google Maps e índices semánticos /llms.txt. Esto puede tomar unos segundos.`;
    }

    try {
        const res = await fetch(`${API_BASE}/web-health/run-audit`, {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ use_ai: true })
        });

        if (!res.ok) {
            throw new Error(`Error en auditoría: HTTP ${res.status}`);
        }

        const data = await res.json();
        currentWebHealthData = data;
        renderWebHealthKPIs(data.kpis, data.agent_summary, data.last_audit_iso);
        renderWebHealthGrid();
    } catch (err) {
        console.error('Error al ejecutar auditoría de la flota:', err);
        alert('Hubo un error al ejecutar la auditoría de la flota. Revisa la consola o reintenta.');
    } finally {
        isWebHealthAuditing = false;
        if (btn) btn.disabled = false;
        if (btnText) btnText.textContent = 'Auditar Toda la Flota Ahora';
    }
}

async function runSingleSiteAudit(domain, btnElement) {
    if (!domain) return;

    let originalHtml = '';
    if (btnElement) {
        originalHtml = btnElement.innerHTML;
        btnElement.disabled = true;
        btnElement.innerHTML = `<span>Auditando...</span>`;
    }

    try {
        const res = await fetch(`${API_BASE}/web-health/run-audit`, {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ domain: domain, use_ai: true })
        });

        if (!res.ok) {
            throw new Error(`Error en auditoría individual: HTTP ${res.status}`);
        }

        const data = await res.json();
        currentWebHealthData = data;
        renderWebHealthKPIs(data.kpis, data.agent_summary, data.last_audit_iso);
        renderWebHealthGrid();

        // Si el modal está abierto para este sitio, actualizar sus valores
        const modal = document.getElementById('webHealthModal');
        if (modal && !modal.classList.contains('hidden') && activeModalDomain === domain) {
            openWebHealthDetailModal(domain);
        }
    } catch (err) {
        console.error(`Error auditando ${domain}:`, err);
        alert(`Error al auditar ${domain}. Verifica la conexión e intenta de nuevo.`);
    } finally {
        if (btnElement) {
            btnElement.disabled = false;
            btnElement.innerHTML = originalHtml;
        }
    }
}

function openWebHealthDetailModal(domain) {
    if (!currentWebHealthData || !currentWebHealthData.sites) return;
    const site = currentWebHealthData.sites.find(s => s.domain === domain);
    if (!site) return;

    activeModalDomain = domain;
    const modal = document.getElementById('webHealthModal');
    if (!modal) return;

    // Encabezado
    const elDomain = document.getElementById('modalWebHealthDomain');
    const elClient = document.getElementById('modalWebHealthClientName');
    const elBadge = document.getElementById('modalWebHealthBadge');
    const elRec = document.getElementById('modalWebHealthRecommendation');
    const elVisit = document.getElementById('modalWebHealthVisitBtn');

    if (elDomain) elDomain.textContent = site.domain;
    if (elClient) elClient.textContent = site.client_name || site.domain;
    if (elVisit) elVisit.href = site.url || ('https://' + site.domain);

    if (elBadge) {
        elBadge.className = 'webhealth-badge';
        if (site.health_level === 'CRITICAL') {
            elBadge.classList.add('badge-critical');
            elBadge.textContent = 'CRÍTICO';
        } else if (site.health_level === 'WARNING') {
            elBadge.classList.add('badge-warning');
            elBadge.textContent = 'ADVERTENCIA';
        } else {
            elBadge.classList.add('badge-healthy');
            elBadge.textContent = 'SALUDABLE';
        }
    }

    if (elRec) {
        elRec.innerHTML = formatWebHealthMarkdown(site.agent_recommendation || 'Sin recomendaciones específicas para este dominio.');
    }

    // Métricas del Servidor
    const elStatus = document.getElementById('modalWebHealthStatusCode');
    const elTime = document.getElementById('modalWebHealthResponseTime');
    const elFinalUrl = document.getElementById('modalWebHealthFinalUrl');
    const elScore = document.getElementById('modalWebHealthScore');

    if (elStatus) elStatus.textContent = site.status_code ? `${site.status_code} ${site.status_code === 200 ? 'OK' : ''}` : (site.is_up ? '200 OK' : 'DOWN');
    if (elTime) elTime.textContent = site.response_time_ms ? `${Math.round(site.response_time_ms)} ms` : 'N/D';
    if (elFinalUrl) elFinalUrl.textContent = site.url || ('https://' + site.domain);
    if (elScore) {
        elScore.textContent = `${site.overall_score || 100} / 100`;
        elScore.style.color = site.overall_score >= 80 ? '#34d399' : (site.overall_score >= 50 ? '#fbbf24' : '#f87171');
    }

    // SSL
    const elSslVal = document.getElementById('modalWebHealthSslValid');
    const elSslDays = document.getElementById('modalWebHealthSslDays');
    const elSslIss = document.getElementById('modalWebHealthSslIssuer');

    if (elSslVal) {
        elSslVal.textContent = site.ssl_valid ? '✅ Válido y Operativo' : '❌ Certificado no válido o expirado';
        elSslVal.style.color = site.ssl_valid ? '#34d399' : '#f87171';
    }
    if (elSslDays) {
        elSslDays.textContent = site.ssl_days_remaining != null ? `${site.ssl_days_remaining} días restantes` : 'Desconocido';
    }
    if (elSslIss) elSslIss.textContent = site.ssl_issuer || 'No especificado';

    // DNS / SMTP
    const elSpfStatus = document.getElementById('modalWebHealthSpfStatus');
    const elSpfRec = document.getElementById('modalWebHealthSpfRecord');
    const elDmarcStatus = document.getElementById('modalWebHealthDmarcStatus');
    const elDmarcRec = document.getElementById('modalWebHealthDmarcRecord');
    const elSmtpStatus = document.getElementById('modalWebHealthSmtpStatus');

    if (elSpfStatus) {
        elSpfStatus.textContent = site.dns_spf_status || 'N/D';
        elSpfStatus.style.color = site.dns_spf_status === 'OK' ? '#34d399' : '#fbbf24';
    }
    if (elSpfRec) elSpfRec.textContent = site.dns_spf_record || 'Sin registro SPF detectado (v=spf1...)';

    if (elDmarcStatus) {
        elDmarcStatus.textContent = site.dns_dmarc_status || 'N/D';
        elDmarcStatus.style.color = site.dns_dmarc_status === 'OK' ? '#34d399' : '#fbbf24';
    }
    if (elDmarcRec) elDmarcRec.textContent = site.dns_dmarc_record || `Sin registro DMARC detectado (_dmarc.${site.domain})`;

    if (elSmtpStatus) {
        elSmtpStatus.textContent = site.smtp_status || 'OK';
        elSmtpStatus.style.color = site.smtp_status === 'OK' ? '#34d399' : '#fbbf24';
    }

    // Google Maps
    const elMapsStatus = document.getElementById('modalWebHealthMapsStatus');
    const elMapsDetails = document.getElementById('modalWebHealthMapsDetails');
    if (elMapsStatus) {
        elMapsStatus.textContent = site.maps_status || 'OK';
        elMapsStatus.style.color = site.maps_status === 'OK' ? '#34d399' : (site.maps_status === 'ERROR' ? '#f87171' : 'var(--text-muted)');
    }
    if (elMapsDetails) {
        const mapsData = (site.details_json && site.details_json.maps) || {};
        if (mapsData.has_google_maps) {
            elMapsDetails.textContent = `Script o iframe de Google Maps integrado. ${mapsData.maps_errors && mapsData.maps_errors.length ? 'Errores detectados: ' + mapsData.maps_errors.join(', ') : 'Carga de mapas correcta sin avisos de cuota.'}`;
        } else {
            elMapsDetails.textContent = 'Este sitio no utiliza mapas externos ni SDK de Google Maps.';
        }
    }

    // GEO / LLMs
    const elLlmsStatus = document.getElementById('modalWebHealthLlmsStatus');
    const elRobotsAi = document.getElementById('modalWebHealthRobotsAiStatus');
    const elSnippet = document.getElementById('modalWebHealthLlmsSnippet');

    if (elLlmsStatus) {
        elLlmsStatus.textContent = site.has_llms_txt ? '✅ Archivo /llms.txt presente' : '⚠️ Sin archivo /llms.txt en raíz';
        elLlmsStatus.style.color = site.has_llms_txt ? '#34d399' : '#fbbf24';
    }
    if (elRobotsAi) {
        elRobotsAi.textContent = site.robots_allows_ai ? '✅ Permite rastreadores IA (Google-Extended, GPTBot, etc.)' : '⚠️ Restricción detectada en robots.txt';
        elRobotsAi.style.color = site.robots_allows_ai ? '#34d399' : '#fbbf24';
    }
    if (elSnippet) {
        const sample = site.details_json && site.details_json.ai_readiness && site.details_json.ai_readiness.llms_txt_sample;
        elSnippet.textContent = sample || (site.has_llms_txt ? 'Archivo llms.txt presente en el servidor.' : 'Para optimizar el posicionamiento semántico ante Gemini, ChatGPT y Perplexity, se recomienda crear el archivo /llms.txt en Markdown indexando los servicios y especialidad del cliente.');
    }

    modal.classList.remove('hidden');
}

function closeWebHealthModal() {
    const modal = document.getElementById('webHealthModal');
    if (modal) modal.classList.add('hidden');
    activeModalDomain = null;
}

// Exposición global
window.initWebHealthModule = initWebHealthModule;
window.loadWebHealthOverview = loadWebHealthOverview;
window.runFleetAudit = runFleetAudit;
window.runSingleSiteAudit = runSingleSiteAudit;
window.openWebHealthDetailModal = openWebHealthDetailModal;
window.closeWebHealthModal = closeWebHealthModal;
window.loadFiscalAgentDiagnosis = loadFiscalAgentDiagnosis;

// ==========================================================================
// MÓDULO COTIZADOR Y GENERADOR DE PROPUESTAS PDF OFICIAL HIPHA
// ==========================================================================

const DEFAULT_OFFICIAL_CATALOG = [
    { id: "identidad-grafica", name: "Identidad Gráfica", category: "Servicio Adicional", description: "Logotipo / ADN de marca y Manual de uso de marca.", price: 3770.0, unit_label: "x proyecto", is_custom: false },
    { id: "diseno-grafico", name: "Diseño Gráfico", category: "Servicio Adicional", description: "Piezas para identidad y herramientas comerciales.", price: 770.0, unit_label: "base / hr", is_custom: false },
    { id: "product-shot", name: "Product Shot", category: "Servicio Adicional", description: "Fotografía profesional de producto en estudio con retoque digital.", price: 470.0, unit_label: "x pz", is_custom: false },
    { id: "registro-fotografico", name: "Registro Fotográfico", category: "Servicio Adicional", description: "Sesión en locación de espacios o producto en uso.", price: 2770.0, unit_label: "x sesión", is_custom: false },
    { id: "video-ia", name: "Video IA", category: "Servicio Adicional", description: "Generación y edición de video con inteligencia artificial (máx 60 seg).", price: 770.0, unit_label: "x video", is_custom: false },
    { id: "email-emprende", name: "E-mail Emprende", category: "Servicio Adicional", description: "5 cuentas de correo corporativo para clientes con sitio web.", price: 770.0, unit_label: "x paquete", is_custom: false },
    { id: "plan-web-mensual", name: "Plan Web (Mensual)", category: "Suscripción", description: "Desarrollo web corporativo, hosting, dominio y soporte técnico continuo (12 meses obligatorios).", price: 770.0, unit_label: "/ mes", is_custom: false },
    { id: "plan-web-anual", name: "Plan Web (Anual)", category: "Suscripción", description: "Desarrollo web corporativo completo, hosting de alta velocidad, dominio y mantenimiento anual.", price: 7760.0, unit_label: "/ año", is_custom: false },
    { id: "plan-design", name: "Plan Design", category: "Suscripción", description: "Solicitudes ilimitadas de diseño gráfico, artes publicitarios y branding continuo.", price: 2770.0, unit_label: "/ mes", is_custom: false },
    { id: "plan-mkt", name: "Plan MKT", category: "Suscripción", description: "Departamento de marketing externo integral: Web + Diseño ilimitado + Campañas y Correos.", price: 7760.0, unit_label: "/ mes", is_custom: false }
];

const DEFAULT_AGENCY_CLIENTS = [
    { name: "AMDI", contact_name: "Adriana Medina", contact_email: "adrianamedina@amdi.mx" },
    { name: "Letrerama", contact_name: "Alberto Letrerama", contact_email: "contacto@letrerama.com" },
    { name: "Grupo Gari", contact_name: "Dirección Grupo Gari", contact_email: "contacto@grupo-gari.com" },
    { name: "Jessica Mendoza", contact_name: "Jessica Mendoza", contact_email: "jessica@jessicamendozabienesraices.com" },
    { name: "El Chile Chillón", contact_name: "Contacto El Chile Chillón", contact_email: "contacto@chilechillon.com" },
    { name: "Valencia Servicios", contact_name: "Valencia Servicios", contact_email: "contacto@valenciaservicios.com" },
    { name: "White Clean", contact_name: "White Clean", contact_email: "contacto@whiteclean.mx" },
    { name: "Uro-Oncology", contact_name: "Dr. Jairo Domínguez", contact_email: "info@uro-oncology.com" },
    { name: "Centro de Urología Avanzada", contact_name: "Dr. Jairo Domínguez", contact_email: "drjairo@urologia-avanzada.com.mx" },
    { name: "Botica Silvestre", contact_name: "Botica Silvestre", contact_email: "contacto@boticasilvestre.com" },
    { name: "DAM Pisos", contact_name: "DAM Pisos", contact_email: "info@dampisos.com" },
    { name: "El Ofertón del Piso", contact_name: "El Ofertón del Piso", contact_email: "contacto@ofertondelpiso.com" },
    { name: "Oncología Robótica", contact_name: "Dra. Jacqueline H. Díaz Garza", contact_email: "citas@oncologiarobotica.com.mx" },
    { name: "Epizentro", contact_name: "Epizentro Red Hiperlocal", contact_email: "contacto@hipha.mx" }
];

let quotationsCatalog = [...DEFAULT_OFFICIAL_CATALOG];
let currentQuotationItems = [];
let editingQuotationId = null;
let quotationsClientsList = [...DEFAULT_AGENCY_CLIENTS];
let quotationsInitialized = false;

function ensureDownPaymentCheckboxExists() {
    let chk = document.getElementById('quoteRequireDownPayment');
    if (chk) return chk;

    const chkTax = document.getElementById('quoteApplyTax');
    if (chkTax) {
        const fiscalCard = chkTax.closest('div[style*="border-radius:10px"]') || chkTax.parentElement?.parentElement?.parentElement;
        if (fiscalCard && fiscalCard.children.length >= 2) {
            const secondRow = fiscalCard.children[1];
            secondRow.style.display = 'flex';
            secondRow.style.justifyContent = 'space-between';
            secondRow.style.alignItems = 'center';
            secondRow.innerHTML = `
                <label for="quoteRequireDownPayment" style="font-size:0.82rem; font-weight:600; color:var(--text-main); cursor:pointer; display:flex; align-items:center; gap:0.4rem;">
                    <input type="checkbox" id="quoteRequireDownPayment" checked style="cursor:pointer; accent-color:#d946ef; width:16px; height:16px;">
                    <span>Requerir Anticipo (50%)</span>
                </label>
                <span id="quoteDownPaymentBadge" style="font-size:0.72rem; color:#d946ef; background:rgba(217,70,239,0.1); padding:0.15rem 0.45rem; border-radius:4px;">50% inicio</span>
            `;
            const newChk = document.getElementById('quoteRequireDownPayment');
            if (newChk) {
                newChk.addEventListener('change', () => {
                    recalculateQuotationTotals();
                });
            }
            return newChk;
        }
    }
    return null;
}

function saveQuotationDraftToStorage() {
    try {
        const draft = {
            editingQuotationId: editingQuotationId,
            clientName: document.getElementById('quoteClientName')?.value || '',
            clientContact: document.getElementById('quoteClientContact')?.value || '',
            clientEmail: document.getElementById('quoteClientEmail')?.value || '',
            clientPhone: document.getElementById('quoteClientPhone')?.value || '',
            folio: document.getElementById('quoteFolio')?.value || '',
            validityDays: document.getElementById('quoteValidityDays')?.value || '30',
            notes: document.getElementById('quoteNotes')?.value || '',
            applyTax: document.getElementById('quoteApplyTax') ? document.getElementById('quoteApplyTax').checked : true,
            requireDownPayment: document.getElementById('quoteRequireDownPayment') ? document.getElementById('quoteRequireDownPayment').checked : true,
            items: currentQuotationItems || []
        };
        if (draft.clientName || draft.clientContact || (draft.items && draft.items.length > 0)) {
            localStorage.setItem('hipha_quotation_draft', JSON.stringify(draft));
        }
    } catch (e) {
        console.warn('No se pudo guardar borrador local de cotización:', e);
    }
}

function restoreQuotationDraftFromStorage() {
    try {
        const raw = localStorage.getItem('hipha_quotation_draft');
        if (!raw) return;
        const draft = JSON.parse(raw);
        if (!draft) return;

        const inputName = document.getElementById('quoteClientName');
        const inputContact = document.getElementById('quoteClientContact');
        const inputEmail = document.getElementById('quoteClientEmail');
        const inputPhone = document.getElementById('quoteClientPhone');
        const inputFolio = document.getElementById('quoteFolio');
        const selectValidity = document.getElementById('quoteValidityDays');
        const inputNotes = document.getElementById('quoteNotes');
        const chkTax = document.getElementById('quoteApplyTax');
        const chkDownPayment = document.getElementById('quoteRequireDownPayment');

        if (inputName && !inputName.value.trim() && draft.clientName) inputName.value = draft.clientName;
        if (inputContact && !inputContact.value.trim() && draft.clientContact) inputContact.value = draft.clientContact;
        if (inputEmail && !inputEmail.value.trim() && draft.clientEmail) inputEmail.value = draft.clientEmail;
        if (inputPhone && !inputPhone.value.trim() && draft.clientPhone) inputPhone.value = draft.clientPhone;
        if (inputFolio && !inputFolio.value.trim() && draft.folio) inputFolio.value = draft.folio;
        if (selectValidity && draft.validityDays) selectValidity.value = draft.validityDays;
        if (inputNotes && !inputNotes.value.trim() && draft.notes) inputNotes.value = draft.notes;
        if (chkTax && draft.applyTax !== undefined) chkTax.checked = Boolean(draft.applyTax);
        if (chkDownPayment && draft.requireDownPayment !== undefined) chkDownPayment.checked = Boolean(draft.requireDownPayment);

        if (Array.isArray(draft.items) && draft.items.length > 0 && currentQuotationItems.length === 0) {
            currentQuotationItems = draft.items;
        }

        if (draft.editingQuotationId) {
            editingQuotationId = draft.editingQuotationId;
            const banner = document.getElementById('quotationEditModeBanner');
            const bannerFolio = document.getElementById('quoteEditBannerFolio');
            const bannerClient = document.getElementById('quoteEditBannerClient');
            if (banner) banner.classList.remove('hidden');
            if (bannerFolio) bannerFolio.textContent = draft.folio || '';
            if (bannerClient) bannerClient.textContent = draft.clientName || '';
            const btnSave = document.getElementById('btnSaveQuotationHistory');
            if (btnSave) {
                btnSave.innerHTML = '<span>💾 Actualizar Cotización</span>';
                btnSave.style.background = '#d946ef';
                btnSave.style.color = '#ffffff';
            }
        }
    } catch (e) {
        console.warn('No se pudo restaurar borrador local de cotización:', e);
    }
}

function clearQuotationDraftFromStorage() {
    try {
        localStorage.removeItem('hipha_quotation_draft');
    } catch (e) {}
}

function initQuotationsModule() {
    ensureDownPaymentCheckboxExists();
    setupQuotationsSubtabs();
    loadQuotationsClients();
    loadQuotationsCatalog();
    setupQuotationFormEvents();
    refreshQuotationsHistoryCount();
    restoreQuotationDraftFromStorage();
    renderQuotationItems();
}

function setupQuotationsSubtabs() {
    const btnNew = document.getElementById('tabBtnNewQuotation');
    const btnHist = document.getElementById('tabBtnHistoryQuotations');
    const viewBuild = document.getElementById('quotationBuilderView');
    const viewHist = document.getElementById('quotationHistoryView');

    if (btnNew && btnHist) {
        btnNew.onclick = () => {
            btnNew.style.background = '#00e5ff';
            btnNew.style.color = '#0f172a';
            btnHist.style.background = 'rgba(255,255,255,0.05)';
            btnHist.style.color = 'var(--text-main)';
            if (viewBuild) viewBuild.classList.remove('hidden');
            if (viewHist) viewHist.classList.add('hidden');
        };

        btnHist.onclick = () => {
            btnHist.style.background = '#00e5ff';
            btnHist.style.color = '#0f172a';
            btnNew.style.background = 'rgba(255,255,255,0.05)';
            btnNew.style.color = 'var(--text-main)';
            if (viewBuild) viewBuild.classList.add('hidden');
            if (viewHist) viewHist.classList.remove('hidden');
            loadQuotationsHistory();
        };
    }
}

async function loadQuotationsClients() {
    const select = document.getElementById('quoteClientSelect');
    if (!select) return;

    const populateDropdown = (clients) => {
        const currentVal = select.value;
        select.innerHTML = '<option value="">-- O escribir prospecto nuevo manual --</option>';
        clients.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.name;
            opt.textContent = `${c.name} ${c.contact_name ? '(' + c.contact_name + ')' : ''}`;
            select.appendChild(opt);
        });
        if (currentVal) select.value = currentVal;
    };

    // Si aún no hay opciones cargadas, poblar de inmediato con clientes oficiales
    if (select.options.length <= 1) {
        populateDropdown(DEFAULT_AGENCY_CLIENTS);
        quotationsClientsList = DEFAULT_AGENCY_CLIENTS;
    }

    try {
        const token = localStorage.getItem('dashboard_token');
        const headers = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch('/api/dashboard/quotations/clients', { headers });
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && data.length > 0) {
                quotationsClientsList = data;
                populateDropdown(data);
            }
        }
    } catch (e) {
        console.warn('Uso de lista de clientes predeterminada:', e);
    }
}

async function loadQuotationsCatalog() {
    const chipsContainer = document.getElementById('catalogQuickChips');
    if (!chipsContainer) return;

    // Renderizar inmediatamente el catálogo oficial (cero tiempo de espera)
    if (quotationsCatalog && quotationsCatalog.length > 0) {
        renderCatalogChips();
    }

    try {
        const token = localStorage.getItem('dashboard_token');
        const headers = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch('/api/dashboard/quotations/catalog', { headers });

        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && data.length > 0) {
                quotationsCatalog = data;
                renderCatalogChips();
            }
        }
    } catch (e) {
        console.warn('Uso de catálogo oficial precargado:', e);
    }
}

function renderCatalogChips() {
    const chipsContainer = document.getElementById('catalogQuickChips');
    if (!chipsContainer) return;

    chipsContainer.innerHTML = '';
    quotationsCatalog.forEach(service => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'catalog-chip';
        btn.title = `${service.description} - Haz clic para agregar a la propuesta`;
        btn.innerHTML = `
            <span>➕ <strong>${service.name}</strong></span>
            <span class="chip-price">$${Number(service.price).toLocaleString('es-MX')} ${service.unit_label}</span>
        `;
        btn.onclick = () => {
            addQuotationItem({
                name: service.name,
                description: service.description,
                quantity: 1,
                unit_price: service.price
            });
        };
        chipsContainer.appendChild(btn);
    });
}

function setupQuotationFormEvents() {
    if (quotationsInitialized) return;
    quotationsInitialized = true;

    // Selector de cliente automático
    const select = document.getElementById('quoteClientSelect');
    if (select) {
        select.addEventListener('change', () => {
            const clientName = select.value;
            if (!clientName) return;

            const clientObj = quotationsClientsList.find(c => c.name === clientName);
            const inputName = document.getElementById('quoteClientName');
            const inputContact = document.getElementById('quoteClientContact');
            const inputEmail = document.getElementById('quoteClientEmail');
            const inputPhone = document.getElementById('quoteClientPhone');

            if (inputName) inputName.value = clientName;
            if (clientObj) {
                if (inputContact) inputContact.value = clientObj.contact_name || '';
                if (inputEmail) inputEmail.value = clientObj.contact_email || '';
                if (inputPhone) inputPhone.value = clientObj.contact_phone || '';
            }
        });
    }

    // Botón para agregar concepto personalizado libre
    const btnAddCustom = document.getElementById('btnAddCustomItem');
    if (btnAddCustom) {
        btnAddCustom.onclick = () => {
            addQuotationItem({
                name: 'Servicio Personalizado',
                description: 'Alcance, especificaciones técnicas y entregables acordados a convenir.',
                quantity: 1,
                unit_price: 1500.0
            });
        };
    }

    // Checkbox de IVA
    const chkTax = document.getElementById('quoteApplyTax');
    if (chkTax) {
        chkTax.addEventListener('change', () => {
            recalculateQuotationTotals();
        });
    }

    // Checkbox de Anticipo (con fallback automático para cachés locales de navegador)
    const chkDownPayment = ensureDownPaymentCheckboxExists() || document.getElementById('quoteRequireDownPayment');
    if (chkDownPayment) {
        chkDownPayment.addEventListener('change', () => {
            recalculateQuotationTotals();
        });
    }

    // Auto-guardado en tiempo real en localStorage para proteger la cotización
    ['quoteClientName', 'quoteClientContact', 'quoteClientEmail', 'quoteClientPhone', 'quoteFolio', 'quoteValidityDays', 'quoteNotes'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', saveQuotationDraftToStorage);
            el.addEventListener('change', saveQuotationDraftToStorage);
        }
    });

    // Botones de acción
    const btnDownload = document.getElementById('btnDownloadQuotationPdf');
    if (btnDownload) {
        btnDownload.onclick = () => handleDownloadOrPreviewQuotation(false);
    }

    const btnPreview = document.getElementById('btnPreviewQuotationPdf');
    if (btnPreview) {
        btnPreview.onclick = () => handleDownloadOrPreviewQuotation(true);
    }

    const btnSave = document.getElementById('btnSaveQuotationHistory');
    if (btnSave) {
        btnSave.onclick = handleSaveQuotationToHistory;
    }

    const btnClear = document.getElementById('btnClearQuotationForm');
    if (btnClear) {
        btnClear.onclick = handleClearQuotationForm;
    }

    const btnRefreshHist = document.getElementById('btnRefreshQuotationsHistory');
    if (btnRefreshHist) {
        btnRefreshHist.onclick = loadQuotationsHistory;
    }
}

function addQuotationItem(item) {
    const newItem = {
        id: 'item_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        name: item.name || 'Concepto',
        description: item.description || '',
        quantity: Number(item.quantity) || 1,
        unit_price: Number(item.unit_price) || 0
    };
    currentQuotationItems.push(newItem);
    renderQuotationItems();
}

function removeQuotationItem(itemId) {
    currentQuotationItems = currentQuotationItems.filter(it => it.id !== itemId);
    renderQuotationItems();
}

function renderQuotationItems() {
    const container = document.getElementById('quoteItemsListContainer');
    const emptyState = document.getElementById('quoteItemsEmptyState');
    const countBadge = document.getElementById('quoteItemsCount');

    if (!container) return;

    if (countBadge) {
        countBadge.textContent = currentQuotationItems.length;
    }

    if (currentQuotationItems.length === 0) {
        container.innerHTML = '';
        if (emptyState) emptyState.classList.remove('hidden');
        recalculateQuotationTotals();
        return;
    }

    if (emptyState) emptyState.classList.add('hidden');
    container.innerHTML = '';

    currentQuotationItems.forEach((it, idx) => {
        const itemCard = document.createElement('div');
        itemCard.className = 'quote-item-card';
        const subtotal = (it.quantity * it.unit_price);

        itemCard.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.75rem; margin-bottom:0.5rem;">
                <div style="display:flex; align-items:center; gap:0.5rem; flex:1;">
                    <span style="font-weight:700; font-size:0.8rem; color:#60a5fa; background:rgba(96,165,250,0.15); width:24px; height:24px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center;">${idx + 1}</span>
                    <input type="text" class="quote-item-name" data-id="${it.id}" value="${escapeHtmlQuotation(it.name)}" placeholder="Nombre del concepto o servicio" style="flex:1; background:rgba(0,0,0,0.4); border:1px solid var(--border-color); border-radius:6px; padding:0.4rem 0.6rem; color:var(--text-main); font-size:0.88rem; font-weight:600;">
                </div>
                <button type="button" class="btn-delete-quote-item" data-id="${it.id}" style="background:transparent; color:#ef4444; border:none; cursor:pointer; padding:0.3rem 0.5rem; font-size:0.9rem; border-radius:6px;" title="Eliminar concepto">&times; Quitar</button>
            </div>
            
            <div style="display:grid; grid-template-columns: 1fr 90px 140px 140px; gap:0.75rem; align-items:center;">
                <div>
                    <input type="text" class="quote-item-desc" data-id="${it.id}" value="${escapeHtmlQuotation(it.description)}" placeholder="Alcance / Entregables incluidos (opcional)" style="width:100%; background:rgba(0,0,0,0.25); border:1px solid var(--border-color); border-radius:6px; padding:0.4rem 0.6rem; color:var(--text-muted); font-size:0.8rem;">
                </div>
                <div>
                    <label style="font-size:0.68rem; color:var(--text-muted); display:block; margin-bottom:2px;">Cant.</label>
                    <input type="number" step="0.5" min="0.5" class="quote-item-qty" data-id="${it.id}" value="${it.quantity}" style="width:100%; text-align:center; background:rgba(0,0,0,0.4); border:1px solid var(--border-color); border-radius:6px; padding:0.4rem; color:var(--text-main); font-size:0.85rem; font-weight:600;">
                </div>
                <div>
                    <label style="font-size:0.68rem; color:var(--text-muted); display:block; margin-bottom:2px;">Precio Unitario ($)</label>
                    <input type="number" step="10" min="0" class="quote-item-unit" data-id="${it.id}" value="${it.unit_price}" style="width:100%; text-align:right; background:rgba(0,0,0,0.4); border:1px solid var(--border-color); border-radius:6px; padding:0.4rem 0.6rem; color:var(--text-main); font-size:0.85rem; font-weight:600;">
                </div>
                <div style="text-align:right;">
                    <label style="font-size:0.68rem; color:var(--text-muted); display:block; margin-bottom:2px;">Importe</label>
                    <div class="quote-item-subtotal-disp" style="font-size:0.95rem; font-weight:700; color:#00e5ff; padding:0.35rem 0;">
                        $${subtotal.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                </div>
            </div>
        `;

        // Eventos reactivos de edición en la tarjeta
        const inputName = itemCard.querySelector('.quote-item-name');
        const inputDesc = itemCard.querySelector('.quote-item-desc');
        const inputQty = itemCard.querySelector('.quote-item-qty');
        const inputUnit = itemCard.querySelector('.quote-item-unit');
        const btnDel = itemCard.querySelector('.btn-delete-quote-item');

        if (inputName) {
            inputName.oninput = (e) => { it.name = e.target.value; };
        }
        if (inputDesc) {
            inputDesc.oninput = (e) => { it.description = e.target.value; };
        }
        if (inputQty) {
            inputQty.oninput = (e) => {
                it.quantity = parseFloat(e.target.value) || 0;
                const newSub = it.quantity * it.unit_price;
                const disp = itemCard.querySelector('.quote-item-subtotal-disp');
                if (disp) disp.textContent = `$${newSub.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                recalculateQuotationTotals();
            };
        }
        if (inputUnit) {
            inputUnit.oninput = (e) => {
                it.unit_price = parseFloat(e.target.value) || 0;
                const newSub = it.quantity * it.unit_price;
                const disp = itemCard.querySelector('.quote-item-subtotal-disp');
                if (disp) disp.textContent = `$${newSub.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                recalculateQuotationTotals();
            };
        }
        if (btnDel) {
            btnDel.onclick = () => removeQuotationItem(it.id);
        }

        container.appendChild(itemCard);
    });

    recalculateQuotationTotals();
}

function recalculateQuotationTotals() {
    let subtotal = 0;
    currentQuotationItems.forEach(it => {
        subtotal += (it.quantity * it.unit_price);
    });

    const chkTax = document.getElementById('quoteApplyTax');
    const applyTax = chkTax ? chkTax.checked : true;
    const taxAmount = applyTax ? (subtotal * 0.16) : 0.0;
    const total = subtotal + taxAmount;

    const chkDownPayment = document.getElementById('quoteRequireDownPayment');
    const requireDownPayment = chkDownPayment ? chkDownPayment.checked : true;
    const downPayment = requireDownPayment ? (total * 0.50) : 0.0;

    const elSub = document.getElementById('quoteSummarySubtotal');
    const rowTax = document.getElementById('quoteSummaryTaxRow');
    const elTax = document.getElementById('quoteSummaryTax');
    const elTot = document.getElementById('quoteSummaryTotal');
    const rowDown = document.getElementById('quoteSummaryDownPaymentRow');
    const elDown = document.getElementById('quoteSummaryDownPayment');
    const badgeDown = document.getElementById('quoteDownPaymentBadge');

    if (elSub) elSub.textContent = `$${subtotal.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`;

    if (rowTax) {
        rowTax.style.display = applyTax ? 'flex' : 'none';
        if (elTax) {
            elTax.textContent = applyTax ? `$${taxAmount.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN` : '';
        }
    } else if (elTax) {
        elTax.textContent = applyTax ? `$${taxAmount.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN` : '';
    }

    if (elTot) elTot.textContent = `$${total.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`;

    if (rowDown) {
        if (requireDownPayment) {
            rowDown.style.display = 'flex';
            if (elDown) elDown.textContent = `$${downPayment.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`;
        } else {
            rowDown.style.display = 'none';
        }
    }

    if (badgeDown) {
        if (requireDownPayment) {
            badgeDown.textContent = '50% inicio';
            badgeDown.style.color = '#d946ef';
            badgeDown.style.background = 'rgba(217,70,239,0.1)';
        } else {
            badgeDown.textContent = 'Sin anticipo';
            badgeDown.style.color = 'var(--text-muted)';
            badgeDown.style.background = 'rgba(255,255,255,0.06)';
        }
    }

    saveQuotationDraftToStorage();
}

function buildQuotationPayload() {
    const inputName = document.getElementById('quoteClientName');
    const clientName = (inputName ? inputName.value : '').trim();

    if (!clientName) {
        alert('Por favor ingresa el nombre del cliente o empresa para generar la cotización.');
        if (inputName) inputName.focus();
        return null;
    }

    if (currentQuotationItems.length === 0) {
        alert('Por favor agrega al menos un concepto o servicio a la cotización.');
        return null;
    }

    const inputContact = document.getElementById('quoteClientContact');
    const inputEmail = document.getElementById('quoteClientEmail');
    const inputPhone = document.getElementById('quoteClientPhone');
    const inputFolio = document.getElementById('quoteFolio');
    const inputValidity = document.getElementById('quoteValidityDays');
    const inputNotes = document.getElementById('quoteNotes');
    const chkTax = document.getElementById('quoteApplyTax');
    const chkDownPayment = document.getElementById('quoteRequireDownPayment');
    const requireDownPayment = chkDownPayment ? chkDownPayment.checked : true;

    const items = currentQuotationItems.map(it => ({
        name: it.name.trim(),
        description: (it.description || '').trim(),
        quantity: Number(it.quantity) || 1.0,
        unit_price: Number(it.unit_price) || 0.0
    }));

    return {
        folio: inputFolio && inputFolio.value.trim() ? inputFolio.value.trim() : null,
        client_name: clientName,
        client_contact: inputContact ? inputContact.value.trim() : '',
        client_email: inputEmail ? inputEmail.value.trim() : '',
        client_phone: inputPhone ? inputPhone.value.trim() : '',
        validity_days: inputValidity ? parseInt(inputValidity.value, 10) : 30,
        currency: 'MXN',
        items: items,
        apply_tax: chkTax ? chkTax.checked : true,
        tax_rate: 0.16,
        require_down_payment: requireDownPayment,
        down_payment_rate: requireDownPayment ? 0.50 : 0.0,
        notes: inputNotes ? inputNotes.value.trim() : '',
        status: 'BORRADOR'
    };
}

async function handleDownloadOrPreviewQuotation(isPreview = false) {
    const payload = buildQuotationPayload();
    if (!payload) return;

    const btnDownload = document.getElementById('btnDownloadQuotationPdf');
    const btnPreview = document.getElementById('btnPreviewQuotationPdf');
    const targetBtn = isPreview ? btnPreview : btnDownload;
    const originalText = targetBtn ? targetBtn.innerHTML : '';

    if (targetBtn) {
        targetBtn.disabled = true;
        targetBtn.innerHTML = '<span>⏳ Generando PDF...</span>';
    }

    try {
        const token = localStorage.getItem('dashboard_token');
        const res = await fetch('/api/dashboard/quotations/generate-pdf', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        });

        if (!res.ok) {
            if (res.status === 401 || res.status === 403) {
                saveQuotationDraftToStorage();
                handleSessionExpired("Tu sesión ha expirado. Por favor ingresa nuevamente (tu cotización se conservará intacta).");
                return;
            }
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.detail || 'Error en el servidor al compilar la cotización.');
        }

        const blob = await res.blob();
        const fileUrl = URL.createObjectURL(blob);
        const effectiveFolio = res.headers.get('X-Quotation-Folio') || payload.folio || 'Hipha';

        // Auto-asignar el folio devuelto en el formulario si estaba vacío
        const inputFolio = document.getElementById('quoteFolio');
        if (inputFolio && !inputFolio.value.trim() && effectiveFolio) {
            inputFolio.value = effectiveFolio;
        }

        if (isPreview) {
            window.open(fileUrl, '_blank');
        } else {
            const a = document.createElement('a');
            a.href = fileUrl;
            a.download = `Cotizacion_${effectiveFolio}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(fileUrl), 2000);
        }
    } catch (err) {
        console.error('Error generando cotización PDF:', err);
        alert(err.message || 'No se pudo generar el documento PDF.');
    } finally {
        if (targetBtn) {
            targetBtn.disabled = false;
            targetBtn.innerHTML = originalText;
        }
    }
}

async function handleSaveQuotationToHistory() {
    const payload = buildQuotationPayload();
    if (!payload) return;

    const isEditing = Boolean(editingQuotationId);
    const btnSave = document.getElementById('btnSaveQuotationHistory');
    const originalText = btnSave ? btnSave.innerHTML : '';
    if (btnSave) {
        btnSave.disabled = true;
        btnSave.innerHTML = isEditing ? '<span>💾 Actualizando...</span>' : '<span>💾 Guardando...</span>';
    }

    try {
        const token = localStorage.getItem('dashboard_token');
        const url = isEditing ? `/api/dashboard/quotations/${editingQuotationId}` : '/api/dashboard/quotations/';
        const method = isEditing ? 'PUT' : 'POST';

        const res = await fetch(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        });

        if (!res.ok) {
            if (res.status === 401 || res.status === 403) {
                saveQuotationDraftToStorage();
                handleSessionExpired("Tu sesión ha expirado. Por favor ingresa nuevamente (tu cotización se conservará intacta).");
                return;
            }
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.detail || (isEditing ? 'Error al actualizar la cotización.' : 'Error al guardar la cotización.'));
        }

        const saved = await res.json();
        const inputFolio = document.getElementById('quoteFolio');
        if (inputFolio) inputFolio.value = saved.folio;

        clearQuotationDraftFromStorage();

        if (isEditing) {
            const downloadNow = confirm(`¡Cotización ${saved.folio} para ${saved.client_name} actualizada exitosamente!\n\n¿Deseas descargar el PDF actualizado ahora mismo?`);
            if (downloadNow) {
                downloadSavedQuotationPdf(saved.id, saved.folio);
            }
            cancelEditingQuotation(false);
        } else {
            alert(`¡Cotización ${saved.folio} para ${saved.client_name} guardada exitosamente en el historial!`);
        }
        loadQuotationsClients();
        refreshQuotationsHistoryCount();
        const histView = document.getElementById('quotationHistoryView');
        if (histView && !histView.classList.contains('hidden')) {
            loadQuotationsHistory();
        }
    } catch (err) {
        console.error('Error guardando cotización:', err);
        alert(err.message || 'Error al guardar la cotización en el historial.');
    } finally {
        if (btnSave) {
            btnSave.disabled = false;
            btnSave.innerHTML = originalText;
        }
    }
}

function handleClearQuotationForm(confirmFirst = true) {
    if (confirmFirst && !confirm('¿Deseas limpiar todos los campos del cotizador?')) {
        return;
    }
    clearQuotationDraftFromStorage();
    editingQuotationId = null;

    const banner = document.getElementById('quotationEditModeBanner');
    if (banner) banner.classList.add('hidden');

    const btnSave = document.getElementById('btnSaveQuotationHistory');
    if (btnSave) {
        btnSave.innerHTML = '<span>💾 Guardar</span>';
        btnSave.style.background = 'rgba(255,255,255,0.06)';
        btnSave.style.color = 'var(--text-main)';
    }

    currentQuotationItems = [];
    const inputName = document.getElementById('quoteClientName');
    const inputContact = document.getElementById('quoteClientContact');
    const inputEmail = document.getElementById('quoteClientEmail');
    const inputPhone = document.getElementById('quoteClientPhone');
    const inputFolio = document.getElementById('quoteFolio');
    const inputNotes = document.getElementById('quoteNotes');
    const select = document.getElementById('quoteClientSelect');

    if (inputName) inputName.value = '';
    if (inputContact) inputContact.value = '';
    if (inputEmail) inputEmail.value = '';
    if (inputPhone) inputPhone.value = '';
    if (inputFolio) inputFolio.value = '';
    if (inputNotes) inputNotes.value = '';
    if (select) select.value = '';

    const chkTax = document.getElementById('quoteApplyTax');
    const chkDownPayment = document.getElementById('quoteRequireDownPayment');
    if (chkTax) chkTax.checked = true;
    if (chkDownPayment) chkDownPayment.checked = true;

    renderQuotationItems();
    recalculateQuotationTotals();
}

function cancelEditingQuotation(resetForm = true) {
    editingQuotationId = null;
    const banner = document.getElementById('quotationEditModeBanner');
    if (banner) banner.classList.add('hidden');

    const btnSave = document.getElementById('btnSaveQuotationHistory');
    if (btnSave) {
        btnSave.innerHTML = '<span>💾 Guardar</span>';
        btnSave.style.background = 'rgba(255,255,255,0.06)';
        btnSave.style.color = 'var(--text-main)';
    }

    if (resetForm) {
        handleClearQuotationForm(false);
    }
}

async function editSavedQuotation(quotationId) {
    try {
        const token = localStorage.getItem('dashboard_token');
        const res = await fetch(`/api/dashboard/quotations/${quotationId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!res.ok) {
            if (res.status === 401 || res.status === 403) {
                handleSessionExpired("Tu sesión ha expirado. Por favor ingresa nuevamente.");
                return;
            }
            throw new Error('No se pudo cargar la cotización para edición.');
        }

        const q = await res.json();
        editingQuotationId = q.id;

        // Cambiar a la pestaña de edición
        const btnNew = document.getElementById('tabBtnNewQuotation');
        if (btnNew) btnNew.click();

        // Llenar campos
        const inputFolio = document.getElementById('quoteFolio');
        const inputName = document.getElementById('quoteClientName');
        const inputContact = document.getElementById('quoteClientContact');
        const inputEmail = document.getElementById('quoteClientEmail');
        const inputPhone = document.getElementById('quoteClientPhone');
        const inputDays = document.getElementById('quoteValidityDays');
        const inputNotes = document.getElementById('quoteNotes');
        const chkTax = document.getElementById('quoteApplyTax');
        const chkDown = document.getElementById('quoteRequireDownPayment');

        if (inputFolio) inputFolio.value = q.folio || '';
        if (inputName) inputName.value = q.client_name || '';
        if (inputContact) inputContact.value = q.client_contact || '';
        if (inputEmail) inputEmail.value = q.client_email || '';
        if (inputPhone) inputPhone.value = q.client_phone || '';
        if (inputDays) inputDays.value = q.validity_days || 30;
        if (inputNotes) inputNotes.value = q.notes || '';
        if (chkTax) chkTax.checked = q.apply_tax !== undefined ? Boolean(q.apply_tax) : true;
        if (chkDown) chkDown.checked = q.require_down_payment !== undefined ? Boolean(q.require_down_payment) : true;

        // Cargar items
        currentQuotationItems = (q.items || []).map((it, idx) => ({
            id: it.id || (Date.now() + idx),
            name: it.name || '',
            description: it.description || '',
            quantity: Number(it.quantity || 1),
            unit_price: Number(it.unit_price || 0),
            subtotal: Number(it.subtotal || 0)
        }));

        renderQuotationItems();
        recalculateQuotationTotals();

        // Mostrar Banner de Edición
        const banner = document.getElementById('quotationEditModeBanner');
        const bannerFolio = document.getElementById('quoteEditBannerFolio');
        const bannerClient = document.getElementById('quoteEditBannerClient');
        if (banner) banner.classList.remove('hidden');
        if (bannerFolio) bannerFolio.textContent = q.folio;
        if (bannerClient) bannerClient.textContent = q.client_name;

        // Actualizar botón de guardar
        const btnSave = document.getElementById('btnSaveQuotationHistory');
        if (btnSave) {
            btnSave.innerHTML = '<span>💾 Actualizar Cotización</span>';
            btnSave.style.background = '#d946ef';
            btnSave.style.color = '#ffffff';
        }

        // Scroll suave al inicio del cotizador
        document.getElementById('quotationsSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    } catch (err) {
        console.error('Error al abrir cotización para editar:', err);
        alert(err.message || 'Error al abrir la cotización.');
    }
}

async function refreshQuotationsHistoryCount() {
    const badge = document.getElementById('quotationsHistoryBadge');
    if (!badge) return;

    try {
        const token = localStorage.getItem('dashboard_token');
        const res = await fetch('/api/dashboard/quotations/', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
            const list = await res.json();
            badge.textContent = list.length;
        }
    } catch (e) {}
}

async function loadQuotationsHistory() {
    const container = document.getElementById('quotationsHistoryTableContainer');
    if (!container) return;

    container.innerHTML = `
        <div class="loading-state" style="padding:2rem; text-align:center;">
            <div class="spinner"></div>
            <p style="margin-top:0.5rem; color:var(--text-muted); font-size:0.85rem;">Cargando historial de cotizaciones...</p>
        </div>
    `;

    try {
        const token = localStorage.getItem('dashboard_token');
        const res = await fetch('/api/dashboard/quotations/', {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!res.ok) {
            if (res.status === 401 || res.status === 403) {
                handleSessionExpired("Tu sesión ha expirado. Por favor ingresa nuevamente.");
                return;
            }
            throw new Error('No se pudo consultar el historial.');
        }

        const list = await res.json();
        const badge = document.getElementById('quotationsHistoryBadge');
        if (badge) badge.textContent = list.length;

        if (list.length === 0) {
            container.innerHTML = `
                <div style="text-align:center; padding:3rem 1rem; border:1px dashed var(--border-color); border-radius:12px; background:rgba(0,0,0,0.15);">
                    <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.5" style="color:var(--text-muted); margin-bottom:0.6rem;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                    <h4 style="margin:0; color:var(--text-main); font-size:0.95rem;">Aún no hay cotizaciones guardadas</h4>
                    <p style="margin:0.3rem 0 0 0; color:var(--text-muted); font-size:0.8rem;">Crea una propuesta en la pestaña "➕ Nueva Cotización" y presiona "💾 Guardar".</p>
                </div>
            `;
            return;
        }

        let html = `
            <div style="overflow-x:auto;">
                <table style="width:100%; border-collapse:collapse; text-align:left; font-size:0.84rem;">
                    <thead>
                        <tr style="border-bottom:1px solid var(--border-color); color:var(--text-muted); font-size:0.75rem; text-transform:uppercase; letter-spacing:0.04em;">
                            <th style="padding:0.75rem 0.6rem;">Folio</th>
                            <th style="padding:0.75rem 0.6rem;">Cliente / Empresa</th>
                            <th style="padding:0.75rem 0.6rem;">Contacto</th>
                            <th style="padding:0.75rem 0.6rem;">Fecha</th>
                            <th style="padding:0.75rem 0.6rem; text-align:center;">Items</th>
                            <th style="padding:0.75rem 0.6rem; text-align:right;">Subtotal</th>
                            <th style="padding:0.75rem 0.6rem; text-align:right;">Total</th>
                            <th style="padding:0.75rem 0.6rem; text-align:right;">Anticipo</th>
                            <th style="padding:0.75rem 0.6rem; text-align:center;">Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        list.forEach(q => {
            const dateStr = q.date ? new Date(q.date).toLocaleDateString('es-MX', { year:'numeric', month:'short', day:'numeric' }) : '--';
            const itemsCount = q.items ? q.items.length : 0;
            const subtotalStr = `$${Number(q.subtotal || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
            const totalStr = `$${Number(q.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
            const hasDownPayment = Number(q.down_payment_amount || 0) > 0;
            const downStr = hasDownPayment 
                ? `$${Number(q.down_payment_amount).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : '<span style="color:var(--text-muted); font-size:0.75rem;">Sin anticipo</span>';

            html += `
                <tr style="border-bottom:1px solid rgba(255,255,255,0.05); transition:background 0.15s;" onmouseover="this.style.background='rgba(255,255,255,0.03)'" onmouseout="this.style.background='transparent'">
                    <td style="padding:0.75rem 0.6rem;">
                        <span style="font-family:monospace; font-weight:700; color:#38bdf8; background:rgba(56,189,248,0.12); padding:0.2rem 0.5rem; border-radius:6px;">${q.folio}</span>
                    </td>
                    <td style="padding:0.75rem 0.6rem; font-weight:600; color:var(--text-main);">${escapeHtmlQuotation(q.client_name)}</td>
                    <td style="padding:0.75rem 0.6rem; color:var(--text-muted);">${escapeHtmlQuotation(q.client_contact || '-')}</td>
                    <td style="padding:0.75rem 0.6rem; color:var(--text-muted);">${dateStr}</td>
                    <td style="padding:0.75rem 0.6rem; text-align:center;">
                        <span style="font-size:0.75rem; background:rgba(255,255,255,0.08); padding:0.15rem 0.45rem; border-radius:4px;">${itemsCount}</span>
                    </td>
                    <td style="padding:0.75rem 0.6rem; text-align:right; color:var(--text-muted);">${subtotalStr}</td>
                    <td style="padding:0.75rem 0.6rem; text-align:right; font-weight:700; color:#00e5ff;">${totalStr}</td>
                    <td style="padding:0.75rem 0.6rem; text-align:right; font-weight:600; color:#d946ef;">${downStr}</td>
                    <td style="padding:0.75rem 0.6rem; text-align:center; white-space:nowrap;">
                        <button type="button" onclick="editSavedQuotation(${q.id})" class="btn-secondary-mini" style="background:rgba(217,70,239,0.15); color:#f472b6; border:1px solid rgba(217,70,239,0.35); padding:0.35rem 0.65rem; border-radius:6px; cursor:pointer; font-weight:600; font-size:0.75rem; margin-right:0.3rem;" title="Editar cotización">
                            ✏️ Editar
                        </button>
                        <button type="button" onclick="downloadSavedQuotationPdf(${q.id}, '${q.folio}')" class="btn-primary-mini" style="background:#00e5ff; color:#0f172a; border:none; padding:0.35rem 0.75rem; border-radius:6px; cursor:pointer; font-weight:700; font-size:0.75rem; margin-right:0.3rem;">
                            📥 PDF
                        </button>
                        <button type="button" onclick="deleteSavedQuotation(${q.id}, '${q.folio}')" style="background:transparent; color:#ef4444; border:1px solid rgba(239,68,68,0.3); padding:0.35rem 0.6rem; border-radius:6px; cursor:pointer; font-size:0.75rem;" title="Eliminar cotización">
                            🗑️
                        </button>
                    </td>
                </tr>
            `;
        });

        html += `
                    </tbody>
                </table>
            </div>
        `;

        container.innerHTML = html;
    } catch (err) {
        console.error('Error cargando historial de cotizaciones:', err);
        container.innerHTML = `<div style="color:#ef4444; padding:1.5rem; text-align:center;">${err.message || 'Error al cargar el historial'}</div>`;
    }
}

async function downloadSavedQuotationPdf(quotationId, folio) {
    try {
        const token = localStorage.getItem('dashboard_token');
        const url = `/api/dashboard/quotations/direct-pdf/${quotationId}?token=${encodeURIComponent(token || '')}&_t=${Date.now()}`;
        const res = await fetch(url, {
            method: 'GET',
            headers: token ? { 'Authorization': `Bearer ${token}` } : {},
            cache: 'no-store'
        });

        if (!res.ok) {
            if (res.status === 401 || res.status === 403) {
                handleSessionExpired("Tu sesión ha expirado. Por favor ingresa nuevamente.");
                return;
            }
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.detail || 'Error en el servidor al generar el PDF.');
        }

        const blob = await res.blob();
        const fileUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = fileUrl;
        a.download = `Cotizacion_${folio}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(fileUrl), 2000);
    } catch (e) {
        console.error('Error descargando PDF guardado:', e);
        alert(e.message || 'No se pudo descargar el PDF.');
    }
}

async function deleteSavedQuotation(quotationId, folio) {
    if (!confirm(`¿Estás seguro de eliminar la cotización ${folio} del historial? Esta acción no se puede deshacer.`)) {
        return;
    }

    try {
        const token = localStorage.getItem('dashboard_token');
        const res = await fetch(`/api/dashboard/quotations/${quotationId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (res.ok) {
            loadQuotationsHistory();
        } else {
            if (res.status === 401 || res.status === 403) {
                handleSessionExpired("Tu sesión ha expirado. Por favor ingresa nuevamente.");
                return;
            }
            const data = await res.json().catch(() => ({}));
            alert(data.detail || 'No se pudo eliminar la cotización.');
        }
    } catch (e) {
        alert('Error de conexión al eliminar la cotización.');
    }
}

function escapeHtmlQuotation(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Exposición global del módulo de cotizaciones
window.initQuotationsModule = initQuotationsModule;
window.downloadSavedQuotationPdf = downloadSavedQuotationPdf;
window.deleteSavedQuotation = deleteSavedQuotation;
window.editSavedQuotation = editSavedQuotation;
window.cancelEditingQuotation = cancelEditingQuotation;






