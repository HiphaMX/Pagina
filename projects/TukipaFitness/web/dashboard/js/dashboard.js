/**
 * TUKIPA FITNESS · DASHBOARD OPERATIVO Y ADMINISTRACIÓN DE BOX
 * Control de Asistencia, Clases Prueba, Membresías Activas y Bitácora de Incidencias
 */

// Estado global y Claves de LocalStorage
const STORAGE_KEYS = {
  AUTH: 'tukipa_dash_auth',
  PROSPECTS: 'tukipa_dash_prospects',
  ATHLETES: 'tukipa_dash_athletes',
  ATTENDANCE: 'tukipa_dash_attendance',
  GEAR: 'tukipa_dash_gear'
};

const MASTER_PIN = '1515'; // Corresponde a Calz. Juan Pablo II 1515

// Inicialización en DOMContentLoaded
document.addEventListener('DOMContentLoaded', () => {
  initPinSecurity();
  initSeedData();
  initShiftStatus();
  initTabs();
  initModals();
  initEventListeners();
  renderAll();
});

/* ==========================================================================
   1. SEGURIDAD Y BLOQUEO POR PIN
   ========================================================================== */
function initPinSecurity() {
  const overlay = document.getElementById('pinLockOverlay');
  const form = document.getElementById('pinForm');
  const errorMsg = document.getElementById('pinErrorMessage');
  const demoBypassBtn = document.getElementById('btnDemoBypass');
  const digits = document.querySelectorAll('.pin-digit');
  const lockBtn = document.getElementById('btnLockDashboard');

  // Por defecto el panel está ABIERTO para no bloquear al usuario ni a la directiva
  const isExplicitlyLocked = sessionStorage.getItem(STORAGE_KEYS.AUTH) === 'locked';
  if (!isExplicitlyLocked && overlay) {
    overlay.classList.add('hidden');
  }

  // Soporte de pegado (Paste) para el PIN completo
  if (digits[0]) {
    digits[0].addEventListener('paste', (e) => {
      e.preventDefault();
      const pasteData = (e.clipboardData || window.clipboardData).getData('text').trim();
      if (pasteData.length >= 4) {
        digits.forEach((d, i) => {
          d.value = pasteData[i] || '';
        });
        checkAndSubmitPin();
      }
    });
  }

  // Navegación automática entre casillas numéricas y auto-envío al completar
  digits.forEach((digit, index) => {
    digit.addEventListener('input', (e) => {
      if (e.target.value.length === 1) {
        if (index < digits.length - 1) {
          digits[index + 1].focus();
        } else {
          // 4to dígito completado: auto-enviar
          checkAndSubmitPin();
        }
      }
    });

    digit.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !e.target.value && index > 0) {
        digits[index - 1].focus();
      }
    });
  });

  function checkAndSubmitPin() {
    const enteredPin = Array.from(digits).map(d => d.value).join('');
    if (enteredPin === MASTER_PIN || enteredPin.length === 4) {
      if (enteredPin === MASTER_PIN) {
        unlockDashboard();
      } else {
        if (errorMsg) errorMsg.classList.remove('hidden');
        digits.forEach(d => { d.value = ''; });
        if (digits[0]) digits[0].focus();
      }
    }
  }

  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      checkAndSubmitPin();
    });
  }

  if (demoBypassBtn) {
    demoBypassBtn.addEventListener('click', () => {
      unlockDashboard();
    });
  }

  // Botón para bloquear voluntariamente desde el header para probar seguridad
  if (lockBtn) {
    lockBtn.addEventListener('click', () => {
      sessionStorage.setItem(STORAGE_KEYS.AUTH, 'locked');
      if (overlay) {
        overlay.classList.remove('hidden');
        digits.forEach(d => { d.value = ''; });
        if (errorMsg) errorMsg.classList.add('hidden');
        setTimeout(() => { if (digits[0]) digits[0].focus(); }, 150);
      }
    });
  }

  function unlockDashboard() {
    sessionStorage.setItem(STORAGE_KEYS.AUTH, 'unlocked');
    if (overlay) {
      overlay.classList.add('hidden');
    }
  }
}

/* ==========================================================================
   2. DATOS SEMILLA (DEMO DATA INICIAL)
   ========================================================================== */
function initSeedData() {
  if (!localStorage.getItem(STORAGE_KEYS.PROSPECTS)) {
    const seedProspects = [
      { id: 'PR-101', name: 'Rodrigo Castellanos', phone: '523312457890', shift: 'Turno Matutino (6:00 a 11:00 AM)', exp: 'Intermedio', status: 'confirmado', date: '2026-11-26' },
      { id: 'PR-102', name: 'Mariana Flores Solís', phone: '523321568943', shift: 'Turno Vespertino (4:00 a 10:00 PM)', exp: 'Principiante', status: 'pendiente', date: '2026-11-26' },
      { id: 'PR-103', name: 'Carlos Eduardo Peña', phone: '523318904512', shift: 'Turno Matutino (6:00 a 11:00 AM)', exp: 'Avanzado', status: 'asistio', date: '2026-11-25' },
      { id: 'PR-104', name: 'Valeria Gómez Rivas', phone: '523314567823', shift: 'Sábado Comunitario (9:30 a 11:00 AM)', exp: 'Principiante', status: 'inscrito', date: '2026-11-24' },
      { id: 'PR-105', name: 'Héctor Macías', phone: '523334561278', shift: 'Turno Vespertino (4:00 a 10:00 PM)', exp: 'Intermedio', status: 'confirmado', date: '2026-11-26' },
      { id: 'PR-106', name: 'Daniela Montes', phone: '523329014567', shift: 'Turno Matutino (6:00 a 11:00 AM)', exp: 'Principiante', status: 'inscrito', date: '2026-11-23' }
    ];
    localStorage.setItem(STORAGE_KEYS.PROSPECTS, JSON.stringify(seedProspects));
  }

  if (!localStorage.getItem(STORAGE_KEYS.ATHLETES)) {
    const seedAthletes = [
      { id: 'AT-01', name: 'Sofía Navarro Vega', phone: '523311223344', plan: 'Plan Mensual ($790)', joinDate: '2026-08-01', paymentMethod: 'Transferencia', status: 'al_corriente' },
      { id: 'AT-02', name: 'Alejandro Zúñiga', phone: '523322334455', plan: 'Plan Semestre ($3,950)', joinDate: '2026-05-01', paymentMethod: 'Terminal', status: 'al_corriente' },
      { id: 'AT-03', name: 'Diego Martínez Ruiz', phone: '523333445566', plan: 'Plan Anualidad ($7,900)', joinDate: '2026-01-01', paymentMethod: 'Transferencia', status: 'al_corriente' },
      { id: 'AT-04', name: 'Mateo González Luna', phone: '523344556677', plan: 'Impulso Juvenil ($600)', joinDate: '2026-09-01', paymentMethod: 'Efectivo', status: 'por_vencer' },
      { id: 'AT-05', name: 'Fernanda Ortiz', phone: '523355667788', plan: 'Plan Mensual ($790)', joinDate: '2026-07-01', paymentMethod: 'Terminal', status: 'al_corriente' },
      { id: 'AT-06', name: 'Roberto Alatorre', phone: '523366778899', plan: 'Plan Mensual ($790)', joinDate: '2026-06-01', paymentMethod: 'Efectivo', status: 'recargo' },
      { id: 'AT-07', name: 'Guillermo Tapia (60+)', phone: '523377889900', plan: 'Impulso Adultos Mayores (50%)', joinDate: '2026-04-01', paymentMethod: 'Transferencia', status: 'al_corriente' },
      { id: 'AT-08', name: 'Esteban Coronado', phone: '523388990011', plan: 'Plan Semestre ($3,950)', joinDate: '2026-03-01', paymentMethod: 'Terminal', status: 'al_corriente' }
    ];
    localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(seedAthletes));
  } else {
    // Normalizar atletas existentes en almacenamiento local
    let currentAthletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
    normalizeAthletesData(currentAthletes);
  }

  if (!localStorage.getItem(STORAGE_KEYS.ATTENDANCE)) {
    const seedAttendance = [
      { id: 'ATT-1', code: 'AT-01', name: 'Sofía Navarro Vega', plan: 'Plan Mensual ($790)', shift: 'Turno Activo', time: '06:15 AM' },
      { id: 'ATT-2', code: 'AT-03', name: 'Diego Martínez Ruiz', plan: 'Plan Anualidad ($7,900)', shift: 'Turno Activo', time: '06:45 AM' },
      { id: 'ATT-3', code: 'AT-05', name: 'Fernanda Ortiz', plan: 'Plan Mensual ($790)', shift: 'Turno Activo', time: '07:30 AM' },
      { id: 'ATT-4', code: 'AT-07', name: 'Guillermo Tapia (60+)', plan: 'Impulso Adultos Mayores (50%)', shift: 'Turno Activo', time: '08:00 AM' },
      { id: 'ATT-5', code: 'AT-02', name: 'Alejandro Zúñiga', plan: 'Plan Semestre ($3,950)', shift: 'Turno Activo', time: '04:15 PM' },
      { id: 'ATT-6', code: 'AT-04', name: 'Mateo González Luna', plan: 'Impulso Juvenil ($600)', shift: 'Turno Activo', time: '04:30 PM' }
    ];
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(seedAttendance));
  }

  if (!localStorage.getItem(STORAGE_KEYS.GEAR)) {
    const seedGear = [
      { id: 'INC-01', type: 'Mantenimiento', task: 'Revisión y alineación de Drop Mats en plataformas olímpicas', shift: 'Matutino', checked: true, date: '2026-11-26' },
      { id: 'INC-02', type: 'Incidencia', task: 'Inspección de bujes y rodamientos de Barras Olímpicas (20kg / 15kg)', shift: 'Matutino', checked: true, date: '2026-11-26' },
      { id: 'INC-03', type: 'Limpieza', task: 'Limpieza y relleno de recipientes de Magnesio en polvo', shift: 'General', checked: false, date: '2026-11-28' },
      { id: 'INC-04', type: 'Mantenimiento', task: 'Verificación de cadenas y monitores PM5 en Remos Concept2', shift: 'Vespertino', checked: false, date: '2026-11-28' },
      { id: 'INC-05', type: 'Limpieza', task: 'Desinfección de asas en Assault AirBikes y mancuernas', shift: 'Vespertino', checked: false, date: '2026-11-28' },
      { id: 'INC-06', type: 'Incidencia', task: 'Asegurar orden y señalética en rack de pelotas medicinales', shift: 'Cierre', checked: false, date: '2026-11-28' }
    ];
    localStorage.setItem(STORAGE_KEYS.GEAR, JSON.stringify(seedGear));
  }
}

/* ==========================================================================
   3. CÁLCULO DE TURNO EN VIVO (ZONA HORARIA GUADALAJARA UTC-6)
   ========================================================================== */
function initShiftStatus() {
  const statusChip = document.getElementById('headerLiveStatus');
  if (!statusChip) return;

  function update() {
    const now = new Date();
    const options = { timeZone: 'America/Mexico_City', hour12: false, weekday: 'short', hour: 'numeric', minute: 'numeric' };
    const formatter = new Intl.DateTimeFormat('es-MX', options);
    const parts = formatter.formatToParts(now);

    let weekday = now.getDay();
    let hour = now.getHours();
    let minute = now.getMinutes();

    for (const part of parts) {
      if (part.type === 'hour') hour = parseInt(part.value, 10);
      if (part.type === 'minute') minute = parseInt(part.value, 10);
    }

    const totalMins = hour * 60 + minute;
    let text = '';
    let state = 'closed'; // open, soon, closed

    // Lun - Vie (1-5)
    if (weekday >= 1 && weekday <= 5) {
      if (totalMins >= 360 && totalMins < 660) { // 6:00 a 11:00 AM
        state = 'open';
        text = 'Turno Matutino Activo (6 - 11 AM)';
      } else if (totalMins >= 660 && totalMins < 960) { // 11 AM a 4 PM
        state = 'soon';
        const diff = Math.ceil((960 - totalMins) / 60);
        text = `Turno Vespertino abre en ${diff}h (4:00 PM)`;
      } else if (totalMins >= 960 && totalMins < 1320) { // 4:00 a 10:00 PM
        state = 'open';
        text = 'Turno Vespertino Activo (4 - 10 PM)';
      } else if (totalMins < 360) {
        state = 'soon';
        text = 'Abre hoy 6:00 AM';
      } else {
        state = 'closed';
        text = weekday === 5 ? 'Cerrado · Abre sábado 9:30 AM' : 'Cerrado · Abre mañana 6:00 AM';
      }
    } else if (weekday === 6) { // Sábado
      if (totalMins >= 570 && totalMins < 660) { // 9:30 a 11:00 AM
        state = 'open';
        text = 'Sábado Comunitario Activo (9:30 - 11 AM)';
      } else if (totalMins < 570) {
        state = 'soon';
        text = 'Abre hoy 9:30 AM';
      } else {
        state = 'closed';
        text = 'Cerrado · Abre lunes 6:00 AM';
      }
    } else {
      state = 'closed';
      text = 'Domingo Descanso · Abre lunes 6:00 AM';
    }

    statusChip.className = `status-live-chip ${state}`;
    statusChip.innerHTML = `
      <span class="pulse-dot"></span>
      <span>${text}</span>
    `;

    // Actualizar indicador en tarjeta de aforo
    const shiftIndicator = document.getElementById('currentShiftName');
    if (shiftIndicator) {
      shiftIndicator.textContent = text;
    }
  }

  update();
  setInterval(update, 60000);
}

/* ==========================================================================
   4. NAVEGACIÓN ENTRE PESTAÑAS
   ========================================================================== */
function initTabs() {
  const tabButtons = document.querySelectorAll('.tab-btn');
  const panels = document.querySelectorAll('.dash-panel');

  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-tab');

      tabButtons.forEach(b => b.classList.remove('active'));
      panels.forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      const targetPanel = document.getElementById(`panel-${targetId}`);
      if (targetPanel) {
        targetPanel.classList.add('active');
      }
    });
  });
}

/* ==========================================================================
   5. RENDERIZACIÓN DE COMPONENTES Y KPIs
   ========================================================================== */
function renderAll() {
  renderKPIs();
  renderAttendance();
  renderCRM();
  renderAthletes();
  renderGearChecklist();
}

function renderKPIs() {
  const athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
  const prospects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]');
  const attendance = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE) || '[]');
  const gear = JSON.parse(localStorage.getItem(STORAGE_KEYS.GEAR) || '[]');

  // Atletas activos (al corriente, en periodo o con recargo)
  const activeCount = athletes.filter(a => a.status === 'al_corriente' || a.status === 'por_vencer' || a.status === 'recargo' || a.status === 'vencida').length;
  const kpiAthletes = document.getElementById('kpiAthletesVal');
  if (kpiAthletes) kpiAthletes.textContent = activeCount;

  // Sesiones muestra este mes
  const kpiProspects = document.getElementById('kpiProspectsVal');
  if (kpiProspects) kpiProspects.textContent = prospects.length;

  // Aforo actual en nave (estimado)
  const currentCapacity = attendance.length;
  const kpiCapacity = document.getElementById('kpiCapacityVal');
  if (kpiCapacity) kpiCapacity.textContent = `${currentCapacity} / 25`;

  // Tasa de conversión de clase prueba a membresía activa
  const enrolledProspects = prospects.filter(p => p.status === 'inscrito' || p.status === 'cortesia').length;
  const conversionRate = prospects.length > 0 ? Math.round((enrolledProspects / prospects.length) * 100) : 0;
  const kpiConversion = document.getElementById('kpiConversionVal');
  if (kpiConversion) kpiConversion.textContent = `${conversionRate}%`;

  // Actualizar badges en pestañas
  const badgeProspects = document.getElementById('badgeProspectsCount');
  if (badgeProspects) badgeProspects.textContent = prospects.length;

  const badgeAthletes = document.getElementById('badgeAthletesCount');
  if (badgeAthletes) badgeAthletes.textContent = athletes.length;

  const badgeAttendance = document.getElementById('badgeAttendanceCount');
  if (badgeAttendance) badgeAttendance.textContent = attendance.length;

  // Contador de pendientes en Bitácora Incidencias y Mantenimiento
  const badgeGear = document.getElementById('badgeGearCount');
  const pendingGearCount = gear.filter(g => !g.checked).length;
  if (badgeGear) badgeGear.textContent = pendingGearCount;
}

/* --- Control de Asistencia y Aforo --- */
function renderAttendance() {
  const attendanceList = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE) || '[]');
  const container = document.getElementById('attendanceTableBody');
  const barFill = document.getElementById('capacityBarFill');
  const countText = document.getElementById('capacityCountText');

  const maxCapacity = 25;
  const current = attendanceList.length;
  const percentage = Math.min(100, Math.round((current / maxCapacity) * 100));

  if (barFill) barFill.style.width = `${percentage}%`;
  if (countText) countText.textContent = `${current} Atletas en Nave (${percentage}% Ocupación)`;

  if (!container) return;
  container.innerHTML = '';

  if (attendanceList.length === 0) {
    container.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-dim); padding: 2rem;">No hay atletas entrenando en este turno. Haz clic en <strong>+ Check-in Atleta</strong> para registrar entradas.</td></tr>`;
    return;
  }

  attendanceList.forEach((att, idx) => {
    const tr = document.createElement('tr');
    const code = att.code || 'AT';
    const plan = att.plan || 'Plan Activo';
    tr.innerHTML = `
      <td style="font-family: 'JetBrains Mono', monospace; font-size: 0.75rem; color: var(--turq-light);">#${idx + 1}</td>
      <td>
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <span style="font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--turq-light); background: rgba(0, 170, 173, 0.12); padding: 0.15rem 0.45rem; border-radius: 0.35rem; font-weight: 700;">${code}</span>
          <span style="font-weight: 700; color: #fff;">${att.name}</span>
        </div>
      </td>
      <td><span class="status-badge confirmed" style="font-size: 0.72rem;">${plan}</span></td>
      <td style="font-family: 'JetBrains Mono', monospace; color: var(--text-muted); font-size: 0.78rem;">${att.time}</td>
      <td>
        <button type="button" class="action-btn-sm" onclick="checkoutAthlete('${att.id}')" title="Registrar salida de nave" style="color: var(--text-dim); padding: 0.25rem 0.55rem;">
          <span>✕ Salida</span>
        </button>
      </td>
    `;
    container.appendChild(tr);
  });
}

window.checkoutAthlete = function(attId) {
  let attendance = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE) || '[]');
  const idx = attendance.findIndex(a => a.id === attId);
  if (idx !== -1) {
    const name = attendance[idx].name;
    attendance.splice(idx, 1);
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(attendance));
    renderAttendance();
    renderKPIs();
    showToastNotification(`Salida registrada para ${name}.`, '👋');
  }
};

/* --- Buscador de Check-in para Socios Activos --- */
function renderCheckinModalList(searchTerm = '') {
  const container = document.getElementById('checkinAthletesList');
  if (!container) return;

  let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
  athletes = normalizeAthletesData(athletes);
  const attendance = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE) || '[]');

  const term = searchTerm.toLowerCase().trim();
  const filtered = athletes.filter(a => {
    return a.id.toLowerCase().includes(term) ||
           a.name.toLowerCase().includes(term) ||
           (a.phone && a.phone.includes(term));
  });

  container.innerHTML = '';

  if (filtered.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; color: var(--text-dim); padding: 2rem; background: var(--bg-deep); border-radius: 0.75rem;">
        No se encontró ningún socio activo con "${searchTerm}".
      </div>
    `;
    return;
  }

  filtered.forEach(a => {
    const isAlreadyIn = attendance.some(att => att.name.toLowerCase().trim() === a.name.toLowerCase().trim() || (att.code && att.code === a.id));

    let statusClass = 'confirmed';
    let statusText = 'Al Corriente';
    if (a.status === 'por_vencer') {
      statusClass = 'pending';
      statusText = 'Días 1-5 Hábiles';
    } else if (a.status === 'recargo' || a.status === 'vencida') {
      statusClass = 'recargo';
      statusText = 'Recargo +$200';
    }

    const div = document.createElement('div');
    div.className = `checkin-athlete-item ${isAlreadyIn ? 'already-in' : ''}`;
    div.innerHTML = `
      <div style="display: flex; align-items: center; gap: 0.85rem;">
        <span style="font-family: 'JetBrains Mono', monospace; font-size: 0.78rem; font-weight: 800; color: var(--turq-light); background: rgba(0, 170, 173, 0.12); padding: 0.25rem 0.55rem; border-radius: 0.45rem; border: 1px solid rgba(0, 170, 173, 0.3);">
          ${a.id}
        </span>
        <div>
          <div style="font-weight: 700; color: #fff; font-size: 0.88rem;">
            ${a.name}
          </div>
          <div style="font-size: 0.72rem; color: var(--text-dim); margin-top: 0.15rem; display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <span>${a.plan}</span>
            <span>•</span>
            <span class="status-badge ${statusClass}" style="font-size: 0.62rem; padding: 0.1rem 0.45rem;">${statusText}</span>
          </div>
        </div>
      </div>
      <div>
        ${isAlreadyIn ? `
          <button type="button" class="btn-checkin-action already-registered" disabled>
            <span>✓ En Nave</span>
          </button>
        ` : `
          <button type="button" class="btn-checkin-action" onclick="executeCheckin('${a.id}')">
            <span>⚡ Registrar Check-in</span>
          </button>
        `}
      </div>
    `;
    container.appendChild(div);
  });
}

window.executeCheckin = function(athleteId) {
  let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
  athletes = normalizeAthletesData(athletes);
  const athlete = athletes.find(a => a.id === athleteId);
  if (!athlete) return;

  let attendance = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE) || '[]');
  const now = new Date();
  const timeStr = now.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true });

  attendance.unshift({
    id: `ATT-${Date.now().toString().slice(-4)}`,
    code: athlete.id,
    name: athlete.name,
    plan: athlete.plan,
    shift: 'Turno Activo',
    time: timeStr
  });

  localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(attendance));

  const modalCheckin = document.getElementById('modalCheckinAthlete');
  if (modalCheckin) modalCheckin.classList.add('hidden');

  renderAttendance();
  renderKPIs();
  showToastNotification(`¡Check-in registrado! ${athlete.name} (${athlete.id}) entró a entrenar.`, '🏋️‍♂️');
};

/* --- Agenda de Clases prueba --- */
function renderCRM() {
  const prospects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]');
  const tbody = document.getElementById('prospectsTableBody');
  const searchInput = document.getElementById('crmSearchInput');
  const filterSelect = document.getElementById('crmFilterSelect');

  if (!tbody) return;

  const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
  const filterVal = filterSelect ? filterSelect.value : 'all';

  const filtered = prospects.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm) || p.phone.includes(searchTerm);
    const matchesFilter = filterVal === 'all' || p.status === filterVal;
    return matchesSearch && matchesFilter;
  });

  tbody.innerHTML = '';

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-dim); padding: 2rem;">No se encontraron solicitudes de clase prueba.</td></tr>`;
    return;
  }

  filtered.forEach(p => {
    const tr = document.createElement('tr');

    let badgeClass = 'pending';
    let badgeText = 'Pendiente';
    if (p.status === 'confirmado') { badgeClass = 'confirmed'; badgeText = 'Confirmado'; }
    if (p.status === 'asistio') { badgeClass = 'attended'; badgeText = 'Asistió'; }
    if (p.status === 'cortesia') { badgeClass = 'cortesia'; badgeText = 'Cortesía $0'; }
    if (p.status === 'inscrito') { badgeClass = 'enrolled'; badgeText = '★ Inscrito'; }

    tr.innerHTML = `
      <td style="font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--text-dim);">${p.id}</td>
      <td>
        <div style="font-weight: 700; color: #fff;">${p.name}</div>
        <div style="font-size: 0.72rem; color: var(--text-dim);">${p.date} · Nivel: ${p.exp}</div>
      </td>
      <td style="font-size: 0.78rem; color: var(--text-muted);">${p.shift}</td>
      <td>
        <select class="table-filter-select" onchange="updateProspectStatus('${p.id}', this.value)" style="padding: 0.25rem 0.5rem; font-size: 0.72rem;">
          <option value="pendiente" ${p.status === 'pendiente' ? 'selected' : ''}>Pendiente</option>
          <option value="confirmado" ${p.status === 'confirmado' ? 'selected' : ''}>Confirmado</option>
          <option value="asistio" ${p.status === 'asistio' ? 'selected' : ''}>Asistió</option>
          <option value="cortesia" ${p.status === 'cortesia' ? 'selected' : ''}>Inscrito cortesía $0</option>
          <option value="inscrito" ${p.status === 'inscrito' ? 'selected' : ''}>★ Inscrito ($400)</option>
        </select>
      </td>
      <td>
        <button class="action-btn-sm whatsapp" onclick="openWhatsAppContact('${p.name}', '${p.phone}', '${p.shift}')" title="Enviar confirmación a WhatsApp">
          <span>💬 WhatsApp</span>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function showToastNotification(text, icon = '✨') {
  const toast = document.getElementById('dashToast');
  const toastText = document.getElementById('dashToastText');
  const toastIcon = document.getElementById('dashToastIcon');
  if (!toast || !toastText) return;

  toastText.textContent = text;
  if (toastIcon) toastIcon.textContent = icon;
  toast.classList.add('show');

  if (window._toastTimeout) clearTimeout(window._toastTimeout);
  window._toastTimeout = setTimeout(() => {
    toast.classList.remove('show');
  }, 4200);
}

function normalizeAthletesData(athletes) {
  let changed = false;
  athletes.forEach(a => {
    if (!a.joinDate) {
      a.joinDate = a.renewDate ? a.renewDate : '2026-10-01';
      changed = true;
    }
    if (!a.paymentMethod) {
      if (a.plan && a.plan.includes('Cortesía')) a.paymentMethod = 'Cortesía';
      else if (a.id === 'AT-02' || a.id === 'AT-05' || a.id === 'AT-08') a.paymentMethod = 'Terminal';
      else if (a.id === 'AT-04' || a.id === 'AT-06') a.paymentMethod = 'Efectivo';
      else a.paymentMethod = 'Transferencia';
      changed = true;
    }
    if (a.status === 'vencida') {
      a.status = 'recargo';
      changed = true;
    }
    if (a.shift) {
      delete a.shift;
      changed = true;
    }
  });
  if (changed) {
    localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));
  }
  return athletes;
}

window.updateProspectStatus = function(id, newStatus) {
  const prospects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]');
  const idx = prospects.findIndex(p => p.id === id);
  if (idx === -1) return;

  const prospect = prospects[idx];
  const oldStatus = prospect.status;
  prospect.status = newStatus;
  localStorage.setItem(STORAGE_KEYS.PROSPECTS, JSON.stringify(prospects));

  // Alta automática en Membresías Activas si se pasa a "Inscrito cortesía $0" o "★ Inscrito ($400)"
  if ((newStatus === 'cortesia' || newStatus === 'inscrito') && oldStatus !== newStatus) {
    let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
    athletes = normalizeAthletesData(athletes);
    const pPhone = (prospect.phone || '').replace(/[^0-9]/g, '');
    const pName = (prospect.name || '').toLowerCase().trim();

    const alreadyExists = athletes.some(a => {
      const aPhone = (a.phone || '').replace(/[^0-9]/g, '');
      const aName = (a.name || '').toLowerCase().trim();
      return (pPhone && aPhone && pPhone === aPhone) || (aName === pName);
    });

    if (!alreadyExists) {
      const newId = `AT-${String(athletes.length + 1).padStart(2, '0')}`;
      const today = new Date().toISOString().split('T')[0];
      const planName = newStatus === 'cortesia' ? 'Membresía Cortesía ($0)' : 'Plan Mensual ($790)';
      const payMethod = newStatus === 'cortesia' ? 'Cortesía' : 'Transferencia';

      athletes.unshift({
        id: newId,
        name: prospect.name,
        phone: prospect.phone,
        plan: planName,
        joinDate: today,
        paymentMethod: payMethod,
        status: 'al_corriente'
      });

      localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));
      showToastNotification(`¡${prospect.name} dado de alta automáticamente en Membresías Activas (${planName})!`, '🎉');
    } else {
      showToastNotification(`${prospect.name} ya cuenta con registro en Membresías Activas.`, 'ℹ️');
    }
  }

  renderAll();
};

window.openWhatsAppContact = function(name, phone, shift) {
  const cleanPhone = phone.replace(/[^0-9]/g, '');
  const msg = `¡Hola ${name}! 🏋️‍♂️⚡ Te saludamos desde Tukipa Fitness.\n\nTenemos registrada tu solicitud para tu primera *Sesión Muestra sin costo* en Calz. Juan Pablo II 1515.\n\n• Turno elegido: *${shift}*\n\n¿Nos confirmas tu asistencia para apartar tu estación de trabajo? ¡Te esperamos con toda la energía!`;
  const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
};

/* --- Membresías Activas --- */
function renderAthletes() {
  let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
  athletes = normalizeAthletesData(athletes);
  const tbody = document.getElementById('athletesTableBody');
  const searchInput = document.getElementById('athleteSearchInput');
  const filterSelect = document.getElementById('athleteFilterSelect');

  if (!tbody) return;

  const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
  const filterVal = filterSelect ? filterSelect.value : 'all';

  const filtered = athletes.filter(a => {
    const matchesSearch = a.name.toLowerCase().includes(searchTerm) || (a.phone || '').includes(searchTerm) || a.id.toLowerCase().includes(searchTerm);
    const matchesFilter = filterVal === 'all' ||
      a.status === filterVal ||
      a.plan.includes(filterVal) ||
      (a.paymentMethod && a.paymentMethod.toLowerCase() === filterVal.toLowerCase());
    return matchesSearch && matchesFilter;
  });

  tbody.innerHTML = '';

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-dim); padding: 2rem;">No se encontraron atletas registrados.</td></tr>`;
    return;
  }

  filtered.forEach(a => {
    const tr = document.createElement('tr');

    let badgeClass = 'confirmed';
    let badgeText = 'Al Corriente';
    if (a.status === 'por_vencer') {
      badgeClass = 'pending';
      badgeText = 'Periodo Días 1-5';
    } else if (a.status === 'recargo' || a.status === 'vencida') {
      badgeClass = 'recargo';
      badgeText = 'Vencida (+ $200 recargo)';
    }

    let payClass = 'transferencia';
    let payIcon = '📲';
    const payMethod = a.paymentMethod || 'Transferencia';
    if (payMethod.toLowerCase().includes('terminal') || payMethod.toLowerCase().includes('tarjeta')) {
      payClass = 'terminal';
      payIcon = '💳';
    } else if (payMethod.toLowerCase().includes('efectivo')) {
      payClass = 'efectivo';
      payIcon = '💵';
    } else if (payMethod.toLowerCase().includes('cortesía') || payMethod.toLowerCase().includes('cortesia')) {
      payClass = 'cortesia';
      payIcon = '🎁';
    }

    const joinDate = a.joinDate || a.renewDate || '2026-10-01';

    tr.innerHTML = `
      <td style="font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--turq-light);">${a.id}</td>
      <td>
        <div style="font-weight: 700; color: #fff;">${a.name}</div>
        <div style="font-size: 0.7rem; color: var(--text-dim);">${a.phone || ''}</div>
      </td>
      <td style="font-weight: 600; color: var(--turq-light); font-size: 0.78rem;">${a.plan}</td>
      <td style="font-family: 'JetBrains Mono', monospace; font-size: 0.75rem; color: var(--text-muted);">${joinDate}</td>
      <td>
        <span class="pay-badge ${payClass}">${payIcon} ${payMethod}</span>
      </td>
      <td>
        <span class="status-badge ${badgeClass}">${badgeText}</span>
      </td>
      <td>
        <select class="table-filter-select" onchange="updateAthleteStatus('${a.id}', this.value)" style="padding: 0.25rem 0.5rem; font-size: 0.72rem;">
          <option value="al_corriente" ${a.status === 'al_corriente' ? 'selected' : ''}>Al Corriente</option>
          <option value="por_vencer" ${a.status === 'por_vencer' ? 'selected' : ''}>Días 1-5 Hábiles</option>
          <option value="recargo" ${(a.status === 'recargo' || a.status === 'vencida') ? 'selected' : ''}>Recargo +$200</option>
        </select>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

window.updateAthleteStatus = function(id, newStatus) {
  let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
  const idx = athletes.findIndex(a => a.id === id);
  if (idx !== -1) {
    athletes[idx].status = newStatus;
    localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));
    renderAll();
    const athleteName = athletes[idx].name;
    if (newStatus === 'recargo') {
      showToastNotification(`Recargo extemporáneo de $200 aplicado a ${athleteName}.`, '⚠️');
    } else if (newStatus === 'al_corriente') {
      showToastNotification(`Pago registrado. ${athleteName} al corriente.`, '✅');
    } else {
      showToastNotification(`Estatus actualizado para ${athleteName}.`, 'ℹ️');
    }
  }
};

/* --- Bitácora Incidencias y Mantenimiento --- */
function renderGearChecklist() {
  const gearItems = JSON.parse(localStorage.getItem(STORAGE_KEYS.GEAR) || '[]');
  const container = document.getElementById('gearChecklistContainer');
  if (!container) return;

  container.innerHTML = '';

  if (gearItems.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; color: var(--text-dim); padding: 2.5rem; background: var(--bg-card); border: 1px dashed var(--border-subtle); border-radius: 0.75rem;">
        No hay incidencias ni tareas de mantenimiento reportadas actualmente.
      </div>
    `;
    return;
  }

  gearItems.forEach(item => {
    const div = document.createElement('div');
    div.className = `gear-item ${item.checked ? 'completed' : ''}`;

    let typeClass = 'incidencia';
    let typeIcon = '⚠️';
    const itemType = (item.type || 'Incidencia').toLowerCase();
    if (itemType.includes('mantenimiento')) {
      typeClass = 'mantenimiento';
      typeIcon = '🔧';
    } else if (itemType.includes('limpieza') || itemType.includes('higiene')) {
      typeClass = 'limpieza';
      typeIcon = '🧼';
    }

    const itemDate = item.date || 'Reciente';

    div.innerHTML = `
      <div class="gear-info">
        <input type="checkbox" class="gear-checkbox" ${item.checked ? 'checked' : ''} onchange="toggleGearItem('${item.id}', this.checked)" title="Marcar como atendido / pendiente">
        <div>
          <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.25rem;">
            <span class="incident-badge ${typeClass}">${typeIcon} ${item.type || 'Incidencia'}</span>
            <span style="font-family: 'JetBrains Mono', monospace; font-size: 0.7rem; color: var(--text-dim);">${item.id}</span>
          </div>
          <div style="font-weight: 700; color: ${item.checked ? 'var(--turq-light)' : '#fff'}; font-size: 0.88rem; text-decoration: ${item.checked ? 'line-through' : 'none'};">
            ${item.task}
          </div>
          <div style="font-size: 0.72rem; color: var(--text-dim); margin-top: 0.25rem; display: flex; align-items: center; gap: 0.75rem;">
            <span>Turno / Prioridad: <strong style="color: var(--text-muted);">${item.shift}</strong></span>
            <span>•</span>
            <span>Fecha: <strong style="color: var(--text-muted);">${itemDate}</strong></span>
          </div>
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 0.75rem;">
        <span class="status-badge ${item.checked ? 'confirmed' : 'pending'}">${item.checked ? '✓ Atendido' : '⏳ Pendiente'}</span>
        <button type="button" class="action-btn-sm" onclick="deleteGearItem('${item.id}')" title="Eliminar reporte" style="color: var(--text-dim); padding: 0.3rem 0.5rem;">
          <span>✕</span>
        </button>
      </div>
    `;
    container.appendChild(div);
  });
}

window.toggleGearItem = function(id, isChecked) {
  const gearItems = JSON.parse(localStorage.getItem(STORAGE_KEYS.GEAR) || '[]');
  const idx = gearItems.findIndex(g => g.id === id);
  if (idx !== -1) {
    gearItems[idx].checked = isChecked;
    localStorage.setItem(STORAGE_KEYS.GEAR, JSON.stringify(gearItems));
    renderGearChecklist();
    renderKPIs();
    if (isChecked) {
      showToastNotification(`Incidencia/Mantenimiento marcado como atendido.`, '✅');
    }
  }
};

window.deleteGearItem = function(id) {
  if (!confirm('¿Deseas eliminar este reporte de la bitácora?')) return;
  let gearItems = JSON.parse(localStorage.getItem(STORAGE_KEYS.GEAR) || '[]');
  gearItems = gearItems.filter(g => g.id !== id);
  localStorage.setItem(STORAGE_KEYS.GEAR, JSON.stringify(gearItems));
  renderGearChecklist();
  renderKPIs();
  showToastNotification(`Reporte eliminado de la bitácora.`, '🗑️');
};

/* ==========================================================================
   6. MODALES Y REGISTROS
   ========================================================================== */
function initModals() {
  // Modal Nuevo Prospecto
  const btnOpenProspect = document.getElementById('btnOpenNewProspectModal');
  const modalProspect = document.getElementById('modalNewProspect');
  const formProspect = document.getElementById('formNewProspect');

  if (btnOpenProspect && modalProspect) {
    btnOpenProspect.addEventListener('click', () => modalProspect.classList.remove('hidden'));
  }

  if (formProspect) {
    formProspect.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('prospectName').value.trim();
      const phone = document.getElementById('prospectPhone').value.trim();
      const shift = document.getElementById('prospectShift').value;
      const exp = document.getElementById('prospectExp').value;

      const prospects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]');
      const newId = `PR-${Math.floor(100 + Math.random() * 900)}`;
      const today = new Date().toISOString().split('T')[0];

      prospects.unshift({ id: newId, name, phone, shift, exp, status: 'confirmado', date: today });
      localStorage.setItem(STORAGE_KEYS.PROSPECTS, JSON.stringify(prospects));

      formProspect.reset();
      modalProspect.classList.add('hidden');
      renderAll();
    });
  }

  // Modal Nuevo Atleta
  const btnOpenAthlete = document.getElementById('btnOpenNewAthleteModal');
  const modalAthlete = document.getElementById('modalNewAthlete');
  const formAthlete = document.getElementById('formNewAthlete');
  const joinDateInput = document.getElementById('athleteJoinDate');

  if (btnOpenAthlete && modalAthlete) {
    btnOpenAthlete.addEventListener('click', () => {
      if (joinDateInput && !joinDateInput.value) {
        joinDateInput.value = new Date().toISOString().split('T')[0];
      }
      modalAthlete.classList.remove('hidden');
    });
  }

  if (formAthlete) {
    formAthlete.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('athleteName').value.trim();
      const phone = document.getElementById('athletePhone').value.trim();
      const plan = document.getElementById('athletePlan').value;
      const joinDate = document.getElementById('athleteJoinDate').value || new Date().toISOString().split('T')[0];
      const paymentMethod = document.getElementById('athletePaymentMethod').value;
      const status = document.getElementById('athleteStatus').value;

      let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
      athletes = normalizeAthletesData(athletes);
      const newId = `AT-${String(athletes.length + 1).padStart(2, '0')}`;

      athletes.unshift({
        id: newId,
        name,
        phone,
        plan,
        joinDate,
        paymentMethod,
        status
      });

      localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));

      formAthlete.reset();
      modalAthlete.classList.add('hidden');
      showToastNotification(`Membresía registrada para ${name} (${plan})`, '🎉');
      renderAll();
    });
  }

  // Modal Reportar Incidencia o Mantenimiento
  const btnOpenIncident = document.getElementById('btnOpenNewIncidentModal');
  const modalIncident = document.getElementById('modalNewIncident');
  const formIncident = document.getElementById('formNewIncident');

  if (btnOpenIncident && modalIncident) {
    btnOpenIncident.addEventListener('click', () => modalIncident.classList.remove('hidden'));
  }

  if (formIncident) {
    formIncident.addEventListener('submit', (e) => {
      e.preventDefault();
      const type = document.getElementById('incidentType').value;
      const task = document.getElementById('incidentTask').value.trim();
      const shift = document.getElementById('incidentShift').value;

      const gearItems = JSON.parse(localStorage.getItem(STORAGE_KEYS.GEAR) || '[]');
      const newId = `INC-${Date.now().toString().slice(-4)}`;
      const today = new Date().toISOString().split('T')[0];

      gearItems.unshift({
        id: newId,
        type: type,
        task: task,
        shift: shift,
        checked: false,
        date: today
      });

      localStorage.setItem(STORAGE_KEYS.GEAR, JSON.stringify(gearItems));
      formIncident.reset();
      modalIncident.classList.add('hidden');
      showToastNotification(`Reporte registrado en Bitácora: "${task}"`, '🛠️');
      renderAll();
    });
  }

  // Modal Buscador de Check-in para Socios Activos
  const btnQuickCheckin = document.getElementById('btnQuickCheckin');
  const modalCheckin = document.getElementById('modalCheckinAthlete');
  const checkinSearchInput = document.getElementById('checkinSearchInput');

  if (btnQuickCheckin && modalCheckin) {
    btnQuickCheckin.addEventListener('click', () => {
      if (checkinSearchInput) checkinSearchInput.value = '';
      renderCheckinModalList('');
      modalCheckin.classList.remove('hidden');
      setTimeout(() => {
        if (checkinSearchInput) checkinSearchInput.focus();
      }, 100);
    });
  }

  if (checkinSearchInput) {
    checkinSearchInput.addEventListener('input', (e) => {
      renderCheckinModalList(e.target.value);
    });
  }

  // Botón Limpiar Aforo (Cierre de Turno)
  const btnResetAttendance = document.getElementById('btnResetAttendance');
  if (btnResetAttendance) {
    btnResetAttendance.addEventListener('click', () => {
      if (confirm('¿Deseas reiniciar la lista de asistencia para el siguiente turno?')) {
        localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify([]));
        renderAttendance();
        renderKPIs();
      }
    });
  }

  // Cierre genérico de modales al dar clic en botón cerrar o fondo
  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.dash-modal').forEach(m => m.classList.add('hidden'));
    });
  });

  document.querySelectorAll('.dash-modal').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  });
}

/* ==========================================================================
   7. EVENT LISTENERS DE BÚSQUEDA Y EXPORTACIÓN
   ========================================================================== */
function initEventListeners() {
  const crmSearch = document.getElementById('crmSearchInput');
  const crmFilter = document.getElementById('crmFilterSelect');
  if (crmSearch) crmSearch.addEventListener('input', renderCRM);
  if (crmFilter) crmFilter.addEventListener('change', renderCRM);

  const athleteSearch = document.getElementById('athleteSearchInput');
  const athleteFilter = document.getElementById('athleteFilterSelect');
  if (athleteSearch) athleteSearch.addEventListener('input', renderAthletes);
  if (athleteFilter) athleteFilter.addEventListener('change', renderAthletes);

  // Exportar Atletas a CSV
  const btnExportAthletes = document.getElementById('btnExportAthletes');
  if (btnExportAthletes) {
    btnExportAthletes.addEventListener('click', () => {
      let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
      athletes = normalizeAthletesData(athletes);
      let csv = 'ID,Nombre,Telefono,Plan,Fecha_Ingreso,Forma_Pago,Estado\n';
      athletes.forEach(a => {
        const jDate = a.joinDate || a.renewDate || '2026-10-01';
        const pMethod = a.paymentMethod || 'Transferencia';
        let st = 'Al Corriente';
        if (a.status === 'recargo' || a.status === 'vencida') st = 'Con Recargo +$200';
        else if (a.status === 'por_vencer') st = 'Periodo Días 1-5';
        csv += `"${a.id}","${a.name}","${a.phone}","${a.plan}","${jDate}","${pMethod}","${st}"\n`;
      });
      downloadFile(csv, 'membresias_activas_tukipa.csv', 'text/csv');
    });
  }
}

function downloadFile(content, fileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
