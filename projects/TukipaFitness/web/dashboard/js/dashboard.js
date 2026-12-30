/**
 * TUKIPA FITNESS · DASHBOARD OPERATIVO Y ADMINISTRACIÓN DE BOX
 * Control de Asistencia, Clases Prueba, Membresías Activas y Bitácora de Incidencias
 */

// Estado global y Claves de LocalStorage
const STORAGE_KEYS = {
  AUTH: 'tukipa_dash_auth',
  USER_SESSION: 'tukipa_dash_user',
  PROSPECTS: 'tukipa_dash_prospects',
  ATHLETES: 'tukipa_dash_athletes',
  ATTENDANCE: 'tukipa_dash_attendance',
  ATTENDANCE_LOGS: 'tukipa_dash_attendance_logs',
  LAST_CLASS_ID: 'tukipa_dash_last_class_id',
  GEAR: 'tukipa_dash_gear',
  INVENTORY: 'tukipa_dash_inventory',
  STAFF: 'tukipa_dash_staff',
  SALES: 'tukipa_dash_sales'
};

const DASHBOARD_PASSWORD = 'Tuk1P4F1tN35S'; // Clave maestra Dirección / API Sync

// Control de Acceso en 2 Niveles (Nivel 1: Recepción sin eliminar socios | Nivel 2: Dirección acceso total)
const DASHBOARD_USERS = {
  johana: {
    id: 'johana',
    name: 'Johana',
    roleLabel: 'Recepción 1',
    level: 1,
    password: 'Tuk1P4F17n3ss'
  },
  pamela: {
    id: 'pamela',
    name: 'Pamela',
    roleLabel: 'Recepción 2',
    level: 1,
    password: 'tUKIp4Fitn355'
  },
  diego: {
    id: 'diego',
    name: 'Diego',
    roleLabel: 'Recepción 3',
    level: 1,
    password: 'tuk1pA7itN3ss'
  },
  direccion: {
    id: 'direccion',
    name: 'Abel Medina Hernández',
    roleLabel: 'Dirección',
    level: 2,
    password: DASHBOARD_PASSWORD
  }
};

function getCurrentDashboardUser() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.USER_SESSION);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.id && DASHBOARD_USERS[parsed.id]) {
        return DASHBOARD_USERS[parsed.id];
      }
    }
  } catch (e) {}
  return null;
}

function isDirectorRole() {
  const user = getCurrentDashboardUser();
  return Boolean(user && user.level === 2);
}

function updateActiveUserUI() {
  const chip = document.getElementById('activeUserChip');
  const user = getCurrentDashboardUser();
  if (chip) {
    if (user) {
      chip.classList.remove('hidden');
      chip.classList.toggle('is-director', user.level === 2);
      const icon = user.level === 2 ? '👑' : '👤';
      chip.innerHTML = `<span>${icon} ${escapeHtml(user.name)} · ${escapeHtml(user.roleLabel)}</span>`;
    } else {
      chip.classList.add('hidden');
    }
  }
  if (typeof renderPosStaffSelect === 'function') {
    renderPosStaffSelect();
  }
}

// Catálogo Oficial de Horarios de Clases de 1 Hora (Tukipa Box)
const CLASS_SCHEDULES = [
  // Bloque Matutino (4 clases de 1 hora: 6:00 a 10:00 AM)
  { id: 'c06', label: '06:00 AM - 07:00 AM', short: '6:00 AM', startHour: 6, startMin: 0, endHour: 7, endMin: 0, block: 'Matutino' },
  { id: 'c07', label: '07:00 AM - 08:00 AM', short: '7:00 AM', startHour: 7, startMin: 0, endHour: 8, endMin: 0, block: 'Matutino' },
  { id: 'c08', label: '08:00 AM - 09:00 AM', short: '8:00 AM', startHour: 8, startMin: 0, endHour: 9, endMin: 0, block: 'Matutino' },
  { id: 'c09', label: '09:00 AM - 10:00 AM', short: '9:00 AM', startHour: 9, startMin: 0, endHour: 10, endMin: 0, block: 'Matutino' },

  // Bloque Vespertino (6 clases de 1 hora: 4:00 a 10:00 PM)
  { id: 'c16', label: '04:00 PM - 05:00 PM', short: '4:00 PM', startHour: 16, startMin: 0, endHour: 17, endMin: 0, block: 'Vespertino' },
  { id: 'c17', label: '05:00 PM - 06:00 PM', short: '5:00 PM', startHour: 17, startMin: 0, endHour: 18, endMin: 0, block: 'Vespertino' },
  { id: 'c18', label: '06:00 PM - 07:00 PM', short: '6:00 PM', startHour: 18, startMin: 0, endHour: 19, endMin: 0, block: 'Vespertino' },
  { id: 'c19', label: '07:00 PM - 08:00 PM', short: '7:00 PM', startHour: 19, startMin: 0, endHour: 20, endMin: 0, block: 'Vespertino' },
  { id: 'c20', label: '08:00 PM - 09:00 PM', short: '8:00 PM', startHour: 20, startMin: 0, endHour: 21, endMin: 0, block: 'Vespertino' },
  { id: 'c21', label: '09:00 PM - 10:00 PM', short: '9:00 PM', startHour: 21, startMin: 0, endHour: 22, endMin: 0, block: 'Vespertino' },

  // Sábado Comunitario (Única sesión semanal de 9:30 AM a 11:00 AM)
  { id: 'c_sat', label: '09:30 AM - 11:00 AM', short: '9:30 AM', startHour: 9, startMin: 30, endHour: 11, endMin: 0, block: 'Sábado Comunitario' }
];

function getCurrentClassInfo(targetDate = null) {
  const now = targetDate || new Date();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Mexico_City',
    hour12: false,
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric'
  });
  const parts = formatter.formatToParts(now);

  let weekday = now.getDay();
  let hour = now.getHours();
  let minute = now.getMinutes();

  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  for (const part of parts) {
    if (part.type === 'hour') hour = parseInt(part.value, 10);
    if (part.type === 'minute') minute = parseInt(part.value, 10);
    if (part.type === 'weekday' && dayMap[part.value] !== undefined) {
      weekday = dayMap[part.value];
    }
  }

  const totalMins = hour * 60 + minute;

  let activeClass = null;
  let nextClass = null;
  let resetMins = null;
  let resetTimeLabel = '';
  let statusBadgeText = '';
  let scheduleInfoHtml = '';
  let countdownText = '';

  // =========================================================================
  // CASO ESPECIAL SÁBADO (weekday === 6)
  // Solo 1 clase comunitaria matutina (9:30 AM a 11:00 AM). NO HAY TURNO VESPERTINO.
  // =========================================================================
  if (weekday === 6) {
    const satClass = CLASS_SCHEDULES.find(c => c.id === 'c_sat') || {
      id: 'c_sat', label: '09:30 AM - 11:00 AM', short: '9:30 AM', startHour: 9, startMin: 30, endHour: 11, endMin: 0, block: 'Sábado Comunitario'
    };

    if (totalMins < 560) { // Sábado antes de las 9:20 AM
      activeClass = null;
      nextClass = satClass;
      resetMins = 560 - totalMins;
      const h = Math.floor(resetMins / 60);
      const m = resetMins % 60;
      const timeStr = h > 0 ? `${h}h ${m}m` : `${m} min`;
      resetTimeLabel = '09:20 AM (Abre 9:30 AM)';
      statusBadgeText = 'BOX EN PAUSA · Próxima: Sábado Comunitario 09:30 AM';
      scheduleInfoHtml = '<strong>Sábado Comunitario</strong> · Sesión única: 9:30 AM a 11:00 AM (Sin clases por la tarde)';
      countdownText = `⏱️ Próxima apertura de recepción: <strong>09:20 AM</strong> (en ${timeStr})`;
    } else if (totalMins >= 560 && totalMins < 660) { // Sábado 9:20 AM a 11:00 AM (Clase en curso)
      activeClass = satClass;
      nextClass = null;
      resetMins = 660 - totalMins;
      resetTimeLabel = '11:00 AM (Cierre Sábado)';
      statusBadgeText = 'CLASE ACTIVA: 09:30 AM - 11:00 AM (Sábado Comunitario)';
      scheduleInfoHtml = '<strong>Sábado Comunitario en curso</strong> · Cierre de instalaciones a las 11:00 AM';
      countdownText = `⏱️ Cierre de turno y del box a las <strong>11:00 AM</strong> (en ${resetMins} min)`;
    } else { // Sábado después de las 11:00 AM: NO HAY CLASES POR LA TARDE
      activeClass = null;
      nextClass = CLASS_SCHEDULES[0]; // Lunes 06:00 AM
      // Minutos hasta la apertura de recepción el lunes a las 05:50 AM (350 mins):
      const minsLeftSaturday = 1440 - totalMins;
      const minsSunday = 1440;
      const minsMondayOpening = 350;
      resetMins = minsLeftSaturday + minsSunday + minsMondayOpening;
      const h = Math.floor(resetMins / 60);
      const m = resetMins % 60;
      resetTimeLabel = 'Lunes 05:50 AM';
      statusBadgeText = 'BOX CERRADO · Próxima clase: Lunes 06:00 AM';
      scheduleInfoHtml = '<strong>Sábado tarde: Sin clases</strong> · Domingo descanso · Reanudamos lunes 6:00 AM';
      countdownText = `⏱️ Próxima apertura de recepción: <strong>Lunes 05:50 AM</strong> (en ${h}h ${m}m)`;
    }

    return {
      activeClass,
      nextClass,
      totalMins,
      resetMins,
      resetTimeLabel,
      statusBadgeText,
      scheduleInfoHtml,
      countdownText,
      isOperating: activeClass !== null
    };
  }

  // =========================================================================
  // CASO DOMINGO (weekday === 0): Instalaciones completamente cerradas
  // =========================================================================
  if (weekday === 0) {
    activeClass = null;
    nextClass = CLASS_SCHEDULES[0];
    const minsLeftSunday = 1440 - totalMins;
    const minsMondayOpening = 350;
    resetMins = minsLeftSunday + minsMondayOpening;
    const h = Math.floor(resetMins / 60);
    const m = resetMins % 60;
    resetTimeLabel = 'Lunes 05:50 AM';
    statusBadgeText = 'DOMINGO DESCANSO · Próxima: Lunes 06:00 AM';
    scheduleInfoHtml = '<strong>Domingo: Box cerrado</strong> · Reanudamos actividades lunes a las 6:00 AM';
    countdownText = `⏱️ Próxima apertura de recepción: <strong>Lunes 05:50 AM</strong> (en ${h}h ${m}m)`;

    return {
      activeClass,
      nextClass,
      totalMins,
      resetMins,
      resetTimeLabel,
      statusBadgeText,
      scheduleInfoHtml,
      countdownText,
      isOperating: false
    };
  }

  // =========================================================================
  // LUNES A VIERNES: 10 Clases de 1 Hora (4 matutinas: 6-10 AM, 6 vespertinas: 4-10 PM)
  // =========================================================================
  const isFriday = weekday === 5;
  const weekendNextLabel = isFriday ? 'Sábado 09:20 AM' : 'Mañana 05:50 AM';
  const weekendClassLabel = isFriday ? 'Sábado Comunitario 09:30 AM' : 'Mañana 06:00 AM';

  scheduleInfoHtml = '<strong>Clases de 1 hora</strong> · Matutino: 6 a 10 AM · Vespertino: 4 a 10 PM';

  if (totalMins < 350) { // Antes de las 5:50 AM
    nextClass = CLASS_SCHEDULES[0];
    resetMins = 350 - totalMins;
    const h = Math.floor(resetMins / 60);
    const m = resetMins % 60;
    const timeStr = h > 0 ? `${h}h ${m}m` : `${m} min`;
    resetTimeLabel = '05:50 AM (Abre 6:00 AM)';
    statusBadgeText = 'BOX EN PAUSA · Abre 06:00 AM';
    countdownText = `⏱️ Próxima apertura de recepción: <strong>05:50 AM</strong> (en ${timeStr})`;
  } else if (totalMins >= 350 && totalMins < 410) { // 5:50 a 6:50 AM -> Clase 06:00 AM
    activeClass = CLASS_SCHEDULES[0];
    nextClass = CLASS_SCHEDULES[1];
    resetMins = 410 - totalMins;
    resetTimeLabel = '06:50 AM';
    statusBadgeText = `CLASE ACTIVA: ${activeClass.label}`;
    countdownText = `⏱️ Auto-reinicio de aforo a las <strong>06:50 AM</strong> (en ${resetMins} min)`;
  } else if (totalMins >= 410 && totalMins < 470) { // 6:50 a 7:50 AM -> Clase 07:00 AM
    activeClass = CLASS_SCHEDULES[1];
    nextClass = CLASS_SCHEDULES[2];
    resetMins = 470 - totalMins;
    resetTimeLabel = '07:50 AM';
    statusBadgeText = `CLASE ACTIVA: ${activeClass.label}`;
    countdownText = `⏱️ Auto-reinicio de aforo a las <strong>07:50 AM</strong> (en ${resetMins} min)`;
  } else if (totalMins >= 470 && totalMins < 530) { // 7:50 a 8:50 AM -> Clase 08:00 AM
    activeClass = CLASS_SCHEDULES[2];
    nextClass = CLASS_SCHEDULES[3];
    resetMins = 530 - totalMins;
    resetTimeLabel = '08:50 AM';
    statusBadgeText = `CLASE ACTIVA: ${activeClass.label}`;
    countdownText = `⏱️ Auto-reinicio de aforo a las <strong>08:50 AM</strong> (en ${resetMins} min)`;
  } else if (totalMins >= 530 && totalMins < 600) { // 8:50 a 10:00 AM -> Clase 09:00 AM
    activeClass = CLASS_SCHEDULES[3];
    nextClass = CLASS_SCHEDULES[4];
    resetMins = 600 - totalMins;
    resetTimeLabel = '10:00 AM (Cierre Matutino)';
    statusBadgeText = `CLASE ACTIVA: ${activeClass.label}`;
    countdownText = `⏱️ Cierre de bloque matutino a las <strong>10:00 AM</strong> (en ${resetMins} min)`;
  } else if (totalMins >= 600 && totalMins < 950) { // 10:00 AM a 3:50 PM -> Pausa Intermedia
    nextClass = CLASS_SCHEDULES[4];
    resetMins = 950 - totalMins;
    const h = Math.floor(resetMins / 60);
    const m = resetMins % 60;
    const timeStr = h > 0 ? `${h}h ${m}m` : `${m} min`;
    resetTimeLabel = '03:50 PM (Abre 4:00 PM)';
    statusBadgeText = 'BOX EN PAUSA · Próxima: 04:00 PM - 05:00 PM';
    scheduleInfoHtml = '<strong>Pausa intermedia</strong> · Turno matutino finalizado · Turno vespertino inicia 4:00 PM';
    countdownText = `⏱️ Próxima apertura de recepción: <strong>03:50 PM</strong> (en ${timeStr})`;
  } else if (totalMins >= 950 && totalMins < 1010) { // 3:50 a 4:50 PM -> Clase 04:00 PM
    activeClass = CLASS_SCHEDULES[4];
    nextClass = CLASS_SCHEDULES[5];
    resetMins = 1010 - totalMins;
    resetTimeLabel = '04:50 PM';
    statusBadgeText = `CLASE ACTIVA: ${activeClass.label}`;
    countdownText = `⏱️ Auto-reinicio de aforo a las <strong>04:50 PM</strong> (en ${resetMins} min)`;
  } else if (totalMins >= 1010 && totalMins < 1070) { // 4:50 a 5:50 PM -> Clase 05:00 PM
    activeClass = CLASS_SCHEDULES[5];
    nextClass = CLASS_SCHEDULES[6];
    resetMins = 1070 - totalMins;
    resetTimeLabel = '05:50 PM';
    statusBadgeText = `CLASE ACTIVA: ${activeClass.label}`;
    countdownText = `⏱️ Auto-reinicio de aforo a las <strong>05:50 PM</strong> (en ${resetMins} min)`;
  } else if (totalMins >= 1070 && totalMins < 1130) { // 5:50 a 6:50 PM -> Clase 06:00 PM
    activeClass = CLASS_SCHEDULES[6];
    nextClass = CLASS_SCHEDULES[7];
    resetMins = 1130 - totalMins;
    resetTimeLabel = '06:50 PM';
    statusBadgeText = `CLASE ACTIVA: ${activeClass.label}`;
    countdownText = `⏱️ Auto-reinicio de aforo a las <strong>06:50 PM</strong> (en ${resetMins} min)`;
  } else if (totalMins >= 1130 && totalMins < 1190) { // 6:50 a 7:50 PM -> Clase 07:00 PM
    activeClass = CLASS_SCHEDULES[7];
    nextClass = CLASS_SCHEDULES[8];
    resetMins = 1190 - totalMins;
    resetTimeLabel = '07:50 PM';
    statusBadgeText = `CLASE ACTIVA: ${activeClass.label}`;
    countdownText = `⏱️ Auto-reinicio de aforo a las <strong>07:50 PM</strong> (en ${resetMins} min)`;
  } else if (totalMins >= 1190 && totalMins < 1250) { // 7:50 a 8:50 PM -> Clase 08:00 PM
    activeClass = CLASS_SCHEDULES[8];
    nextClass = CLASS_SCHEDULES[9];
    resetMins = 1250 - totalMins;
    resetTimeLabel = '08:50 PM';
    statusBadgeText = `CLASE ACTIVA: ${activeClass.label}`;
    countdownText = `⏱️ Auto-reinicio de aforo a las <strong>08:50 PM</strong> (en ${resetMins} min)`;
  } else if (totalMins >= 1250 && totalMins < 1320) { // 8:50 a 10:00 PM -> Clase 09:00 PM
    activeClass = CLASS_SCHEDULES[9];
    nextClass = null;
    resetMins = 1320 - totalMins;
    resetTimeLabel = '10:00 PM (Cierre Box)';
    statusBadgeText = `CLASE ACTIVA: ${activeClass.label}`;
    countdownText = `⏱️ Cierre de jornada del box a las <strong>10:00 PM</strong> (en ${resetMins} min)`;
  } else { // Pasadas las 10:00 PM (Cierre nocturno)
    if (isFriday) {
      resetMins = (1440 - totalMins) + 560;
      nextClass = CLASS_SCHEDULES.find(c => c.id === 'c_sat');
    } else {
      resetMins = (1440 - totalMins) + 350;
      nextClass = CLASS_SCHEDULES[0];
    }
    const h = Math.floor(resetMins / 60);
    const m = resetMins % 60;
    resetTimeLabel = weekendNextLabel;
    statusBadgeText = `BOX CERRADO · Próxima: ${weekendClassLabel}`;
    scheduleInfoHtml = isFriday
      ? '<strong>Cierre de jornada</strong> · Próxima sesión: Sábado Comunitario 9:30 AM'
      : '<strong>Cierre de jornada</strong> · Reanudamos mañana a las 6:00 AM';
    countdownText = `⏱️ Próxima apertura de recepción: <strong>${weekendNextLabel}</strong> (en ${h}h ${m}m)`;
  }

  return {
    activeClass,
    nextClass,
    totalMins,
    resetMins,
    resetTimeLabel,
    statusBadgeText,
    scheduleInfoHtml,
    countdownText,
    isOperating: activeClass !== null
  };
}

/* ==========================================================================
   MOTOR DE COBRO Y PERIODOS DE PAGO AUTOMATIZADOS (DÍAS 1-5 VS RECARGO +$200)
   ========================================================================== */

/**
 * Calcula si la fecha indicada cae dentro de los primeros 5 días hábiles del mes (lunes a viernes).
 */
function isWithinFirst5BusinessDays(targetDate = new Date()) {
  const year = targetDate.getFullYear();
  const month = targetDate.getMonth();
  const day = targetDate.getDate();
  let bizDays = 0;
  for (let i = 1; i <= day; i++) {
    const check = new Date(year, month, i);
    const dow = check.getDay();
    // Lunes (1) a Viernes (5) cuentan como días hábiles
    if (dow >= 1 && dow <= 5) {
      bizDays++;
    }
  }
  return bizDays <= 5;
}

/**
 * Retorna la clave del año-mes en formato YYYY-MM
 */
function getCurrentYearMonth(targetDate = new Date()) {
  const y = targetDate.getFullYear();
  const m = String(targetDate.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * Extrae el importe numérico de la cadena del plan
 */
function extractPlanPrice(planStr) {
  if (!planStr) return 790;
  if (planStr.includes('Cortesía') || planStr.includes('Cortesia')) return 0;
  const match = planStr.match(/\$([0-9,]+)/);
  if (match) {
    return parseInt(match[1].replace(/,/g, ''), 10) || 790;
  }
  if (planStr.includes('790')) return 790;
  if (planStr.includes('3,950') || planStr.includes('3950')) return 3950;
  if (planStr.includes('7,900') || planStr.includes('7900')) return 7900;
  if (planStr.includes('600')) return 600;
  if (planStr.includes('500')) return 500;
  if (planStr.includes('50%')) return 395;
  return 790;
}

/**
 * Extrae la periodicidad del plan en meses:
 * - Anualidad -> 12 meses
 * - Semestre -> 6 meses
 * - Mensual / Otros -> 1 mes
 */
function getPlanDurationMonths(plan = '') {
  const p = (plan || '').toLowerCase();
  if (p.includes('anual') || p.includes('año') || p.includes('year') || p.includes('7,900') || p.includes('7900')) return 12;
  if (p.includes('semest') || p.includes('6 mes') || p.includes('3,950') || p.includes('3950')) return 6;
  return 1;
}

/**
 * Calcula la vigencia y memoria de la suscripción (especialmente para planes Anuales y Semestrales)
 */
function getSubscriptionValidity(athlete, targetDate = new Date()) {
  const durationMonths = getPlanDurationMonths(athlete.plan);
  const isMultiMonth = durationMonths > 1;

  // Fecha base: último pago registrado o fecha de ingreso
  const baseDateStr = athlete.lastPaidDate || athlete.joinDate || '2026-10-01';
  let baseDate = new Date(baseDateStr + 'T00:00:00');
  if (isNaN(baseDate.getTime())) baseDate = new Date(targetDate);

  // Fecha en que se cumple el año o semestre
  const renewalDate = new Date(baseDate);
  renewalDate.setMonth(renewalDate.getMonth() + durationMonths);

  const isExpired = targetDate >= renewalDate;

  const monthNames = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const formattedRenewal = `${renewalDate.getDate().toString().padStart(2, '0')}/${monthNames[renewalDate.getMonth()]}/${renewalDate.getFullYear()}`;

  return {
    durationMonths,
    isMultiMonth,
    baseDate,
    renewalDate,
    isExpired,
    formattedRenewal
  };
}

/**
 * Regla Lógica Automatizada de Pago con Memoria de Suscripción:
 * - Membresías Anuales (12 meses) y Semestrales (6 meses):
 *   Permanecen estrictamente "Al Corriente" durante toda su vigencia. Solo se habilitará el cobro
 *   hasta que se cumpla el año o semestre de su registro/pago.
 * - Membresías Mensuales:
 *   - Día 1 al 5to día hábil (lunes a viernes) -> "periodo_activo" (Periodo de pago Activo)
 *   - Pasados los primeros 5 días hábiles -> "recargo" (Recargo + $200)
 *   - Si el atleta ya liquidó el mes en curso (lastPaidMonth === currentYM) -> Al Corriente
 */
function computeAthleteStatus(athlete, targetDate = new Date()) {
  const planLower = (athlete.plan || '').toLowerCase();

  // Caso especial: beca completa 100% de mensualidad
  if (planLower.includes('beca 100') || athlete.plan === 'Membresía Cortesía ($0)') {
    if (athlete.enrollmentPaid) return 'al_corriente';
  }

  // Socio nuevo pendiente de cobro inicial
  if (!athlete.lastPaidDate && !athlete.lastPaidMonth && athlete.status === 'periodo_activo') {
    return 'periodo_activo';
  }

  const validity = getSubscriptionValidity(athlete, targetDate);

  // LÓGICA DE MEMORIA PARA PLANES ANUALES Y SEMESTRALES
  if (validity.isMultiMonth) {
    // Si aún no se cumple el año o semestre (vigencia activa), está al corriente
    if (!validity.isExpired) {
      return 'al_corriente';
    }

    // Si ya se cumplió el año o semestre:
    const renewalYM = `${validity.renewalDate.getFullYear()}-${String(validity.renewalDate.getMonth() + 1).padStart(2, '0')}`;
    const targetYM = getCurrentYearMonth(targetDate);

    if (targetYM === renewalYM) {
      return isWithinFirst5BusinessDays(targetDate) ? 'periodo_activo' : 'recargo';
    } else {
      return 'recargo';
    }
  }

  // LÓGICA DE PLAN MENSUAL (RENOVACIÓN MES A MES)
  const currentYM = getCurrentYearMonth(targetDate);

  // Si ya tiene registrado el pago del mes actual
  if (athlete.lastPaidMonth === currentYM) {
    return 'al_corriente';
  }

  // Si fue registrado este mes y tiene status al_corriente
  if (athlete.status === 'al_corriente' && (!athlete.lastPaidMonth || athlete.lastPaidMonth === currentYM)) {
    return 'al_corriente';
  }

  // Evaluación de los primeros 5 días hábiles del mes para renovaciones
  if (isWithinFirst5BusinessDays(targetDate)) {
    return 'periodo_activo';
  } else {
    return 'recargo';
  }
}

// Inicialización en DOMContentLoaded
document.addEventListener('DOMContentLoaded', () => {
  initDashboardSecurity();
  initSeedData();
  initShiftStatus();
  initTabs();
  initModals();
  initEventListeners();
  initPosModule();
  renderAll();
  initGoogleSheetsSync();

  // Monitor continuo de horario y auto-reinicio cada 30 segundos
  setInterval(() => {
    checkAutoResetSchedule();
  }, 30000);
});

/* ==========================================================================
   1. SEGURIDAD Y AUTENTICACIÓN EN 2 NIVELES (RECEPCIÓN / DIRECCIÓN)
   ========================================================================== */
function initDashboardSecurity() {
  const overlay = document.getElementById('pinLockOverlay');
  const form = document.getElementById('pinForm');
  const userSelect = document.getElementById('dashboardUserSelect');
  const pwdInput = document.getElementById('dashboardPasswordInput');
  const toggleEye = document.getElementById('btnTogglePasswordVisibility');
  const errorMsg = document.getElementById('pinErrorMessage');
  const lockBtn = document.getElementById('btnLockDashboard');

  // Si no está desbloqueado con un usuario válido en la sesión actual, mostrar bloqueo
  const isUnlocked = sessionStorage.getItem(STORAGE_KEYS.AUTH) === 'unlocked' && Boolean(getCurrentDashboardUser());
  if (isUnlocked && overlay) {
    overlay.classList.add('hidden');
    updateActiveUserUI();
  } else if (overlay) {
    sessionStorage.removeItem(STORAGE_KEYS.AUTH);
    sessionStorage.removeItem(STORAGE_KEYS.USER_SESSION);
    overlay.classList.remove('hidden');
    if (pwdInput) {
      setTimeout(() => pwdInput.focus(), 150);
    }
  }

  // Alternar visibilidad de contraseña (Mostrar / Ocultar)
  if (toggleEye && pwdInput) {
    toggleEye.addEventListener('click', () => {
      const isPassword = pwdInput.type === 'password';
      pwdInput.type = isPassword ? 'text' : 'password';
      toggleEye.innerHTML = isPassword
        ? `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
        : `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
    });
  }

  // Validación de usuario + contraseña
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const selectedId = userSelect ? userSelect.value : 'direccion';
      const userObj = DASHBOARD_USERS[selectedId];
      const entered = pwdInput ? pwdInput.value.trim() : '';

      if (userObj && entered === userObj.password) {
        sessionStorage.setItem(STORAGE_KEYS.AUTH, 'unlocked');
        sessionStorage.setItem(STORAGE_KEYS.USER_SESSION, JSON.stringify({
          id: userObj.id,
          name: userObj.name,
          roleLabel: userObj.roleLabel,
          level: userObj.level
        }));
        if (overlay) overlay.classList.add('hidden');
        if (errorMsg) errorMsg.classList.add('hidden');
        if (pwdInput) pwdInput.value = '';
        updateActiveUserUI();
        if (typeof renderAll === 'function') renderAll();
        if (typeof showToastNotification === 'function') {
          showToastNotification(`Turno iniciado: ${userObj.name} (${userObj.roleLabel})`, userObj.level === 2 ? '👑' : '👤');
        }
      } else {
        if (errorMsg) {
          errorMsg.classList.remove('hidden');
          errorMsg.innerHTML = '<span>❌ Contraseña incorrecta para el usuario seleccionado. Verifica e intenta nuevamente.</span>';
        }
        if (pwdInput) {
          pwdInput.value = '';
          pwdInput.focus();
        }
      }
    });
  }

  // Botón para cambiar de turno / bloquear desde el header
  if (lockBtn) {
    lockBtn.addEventListener('click', () => {
      sessionStorage.setItem(STORAGE_KEYS.AUTH, 'locked');
      sessionStorage.removeItem(STORAGE_KEYS.USER_SESSION);
      updateActiveUserUI();
      if (overlay) {
        overlay.classList.remove('hidden');
        if (errorMsg) errorMsg.classList.add('hidden');
        if (pwdInput) {
          pwdInput.value = '';
          setTimeout(() => pwdInput.focus(), 150);
        }
      }
    });
  }
}

// Compatibilidad retroactiva
function initPinSecurity() {
  initDashboardSecurity();
}

/* ==========================================================================
   2. HELPER BADGE ORIGEN Y DATOS SEMILLA (DEMO DATA INICIAL)
   ========================================================================== */
function getOriginBadge(origin = 'Instagram') {
  let cls = 'instagram';
  let icon = '📸';
  const o = (origin || 'Instagram').toLowerCase();
  if (o.includes('google') || o.includes('maps')) {
    cls = 'google-maps';
    icon = '📍';
  } else if (o.includes('recomend') || o.includes('boca')) {
    cls = 'recomendacion';
    icon = '🤝';
  } else if (o.includes('publicidad') || o.includes('ad')) {
    cls = 'publicidad';
    icon = '📢';
  }
  return `<span class="origin-badge ${cls}">${icon} ${origin || 'Instagram'}</span>`;
}

function normalizeProspectsData(prospects) {
  let changed = false;
  const origins = ['Instagram', 'Google Maps', 'Recomendación', 'Publicidad'];
  prospects.forEach((p, idx) => {
    if (!p.origin) {
      p.origin = origins[idx % origins.length];
      changed = true;
    }
    // Normalizar estatus anteriores al nuevo flujo
    if (p.status === 'pendiente') {
      p.status = 'confirmado';
      changed = true;
    } else if (p.status === 'asistio') {
      p.status = 'por_definir';
      changed = true;
    }
  });
  if (changed) {
    localStorage.setItem(STORAGE_KEYS.PROSPECTS, JSON.stringify(prospects));
  }
  return prospects;
}

const RESET_VERSION = 'v2_clean_for_manual_tests';

const SEED_PROSPECTS = [
  { id: 'PR-101', name: 'Rodrigo Castellanos', phone: '523312457890', shift: 'Turno Matutino (6:00 a 10:00 AM)', exp: 'Intermedio', origin: 'Google Maps', status: 'confirmado', date: '2026-11-26' },
  { id: 'PR-102', name: 'Mariana Flores Solís', phone: '523321568943', shift: 'Turno Vespertino (4:00 a 10:00 PM)', exp: 'Principiante', origin: 'Instagram', status: 'por_definir', date: '2026-11-26' },
  { id: 'PR-103', name: 'Carlos Eduardo Peña', phone: '523318904512', shift: 'Turno Matutino (6:00 a 10:00 AM)', exp: 'Avanzado', origin: 'Recomendación', status: 'cortesia', date: '2026-11-25' },
  { id: 'PR-104', name: 'Valeria Gómez Rivas', phone: '523314567823', shift: 'Turno Matutino (6:00 a 10:00 AM)', exp: 'Principiante', origin: 'Publicidad', status: 'inscrito', date: '2026-11-24' },
  { id: 'PR-105', name: 'Héctor Macías', phone: '523334561278', shift: 'Turno Vespertino (4:00 a 10:00 PM)', exp: 'Intermedio', origin: 'Instagram', status: 'confirmado', date: '2026-11-26' },
  { id: 'PR-106', name: 'Daniela Montes', phone: '523329014567', shift: 'Turno Matutino (6:00 a 10:00 AM)', exp: 'Principiante', origin: 'Google Maps', status: 'no_inscribira', date: '2026-11-23' }
];

function getSeedAthletes() {
  const currentYM = getCurrentYearMonth();
  const prevYM = '2026-10';
  return [
    { id: 'AT-01', name: 'Sofía Navarro Vega', phone: '523311223344', plan: 'Plan Mensual ($790)', origin: 'Instagram', joinDate: '2026-08-01', enrollmentFee: 400, enrollmentPaid: true, paymentMethod: 'Transferencia', status: 'al_corriente', lastPaidMonth: currentYM, lastPaidDate: '2026-11-02', lastAmountPaid: 790 },
    { id: 'AT-02', name: 'Alejandro Zúñiga', phone: '523322334455', plan: 'Plan Semestre ($3,950)', origin: 'Google Maps', joinDate: '2026-05-01', enrollmentFee: 400, enrollmentPaid: true, paymentMethod: 'Terminal', status: 'al_corriente', lastPaidMonth: currentYM, lastPaidDate: '2026-11-01', paidUntil: '2027-05-01', lastAmountPaid: 3950 },
    { id: 'AT-03', name: 'Diego Martínez Ruiz', phone: '523333445566', plan: 'Plan Anualidad ($7,900)', origin: 'Recomendación', joinDate: '2026-01-01', enrollmentFee: 400, enrollmentPaid: true, paymentMethod: 'Transferencia', status: 'al_corriente', lastPaidMonth: currentYM, lastPaidDate: '2026-01-01', paidUntil: '2027-01-01', lastAmountPaid: 7900 },
    { id: 'AT-04', name: 'Mateo González Luna', phone: '523344556677', plan: 'Impulso Juvenil ($600)', origin: 'Publicidad', joinDate: '2026-09-01', enrollmentFee: 400, enrollmentPaid: true, paymentMethod: 'Efectivo', status: 'recargo', lastPaidMonth: prevYM, lastPaidDate: '2026-10-02' },
    { id: 'AT-05', name: 'Fernanda Ortiz', phone: '523355667788', plan: 'Plan Mensual ($790)', origin: 'Instagram', joinDate: '2026-07-01', enrollmentFee: 400, enrollmentPaid: true, paymentMethod: 'Terminal', status: 'al_corriente', lastPaidMonth: currentYM, lastPaidDate: '2026-11-01', lastAmountPaid: 790 },
    { id: 'AT-06', name: 'Roberto Alatorre', phone: '523366778899', plan: 'Plan Mensual ($790)', origin: 'Google Maps', joinDate: '2026-06-01', enrollmentFee: 400, enrollmentPaid: true, paymentMethod: 'Efectivo', status: 'recargo', lastPaidMonth: prevYM, lastPaidDate: '2026-10-01' },
    { id: 'AT-07', name: 'Guillermo Tapia (60+)', phone: '523377889900', plan: 'Impulso Adultos Mayores (50%)', origin: 'Recomendación', joinDate: '2026-04-01', enrollmentFee: 0, enrollmentPaid: true, paymentMethod: 'Transferencia', status: 'al_corriente', lastPaidMonth: currentYM, lastPaidDate: '2026-11-01', lastAmountPaid: 395 },
    { id: 'AT-08', name: 'Esteban Coronado', phone: '523388990011', plan: 'Plan Semestre ($3,950)', origin: 'Publicidad', joinDate: '2026-08-01', enrollmentFee: 400, enrollmentPaid: true, paymentMethod: 'Terminal', status: 'al_corriente', lastPaidMonth: currentYM, lastPaidDate: '2026-08-01', paidUntil: '2027-02-01', lastAmountPaid: 3950 }
  ];
}

const SEED_ATTENDANCE = [
  { id: 'ATT-1', code: 'AT-01', name: 'Sofía Navarro Vega', plan: 'Plan Mensual ($790)', shift: 'Turno Activo', time: '06:15 AM' },
  { id: 'ATT-2', code: 'AT-03', name: 'Diego Martínez Ruiz', plan: 'Plan Anualidad ($7,900)', shift: 'Turno Activo', time: '06:45 AM' },
  { id: 'ATT-3', code: 'AT-05', name: 'Fernanda Ortiz', plan: 'Plan Mensual ($790)', shift: 'Turno Activo', time: '07:30 AM' },
  { id: 'ATT-4', code: 'AT-07', name: 'Guillermo Tapia (60+)', plan: 'Impulso Adultos Mayores (50%)', shift: 'Turno Activo', time: '08:00 AM' },
  { id: 'ATT-5', code: 'AT-02', name: 'Alejandro Zúñiga', plan: 'Plan Semestre ($3,950)', shift: 'Turno Activo', time: '04:15 PM' },
  { id: 'ATT-6', code: 'AT-04', name: 'Mateo González Luna', plan: 'Impulso Juvenil ($600)', shift: 'Turno Activo', time: '04:30 PM' }
];

function getSeedAttendanceLogs() {
  const today = new Date().toISOString().split('T')[0];
  return [
    { id: 'LOG-01', date: today, classId: 'c06', classLabel: '06:00 AM - 07:00 AM', code: 'AT-01', name: 'Sofía Navarro Vega', plan: 'Plan Mensual ($790)', time: '06:12 AM', shift: 'Matutino', timestamp: Date.now() - 18000000 },
    { id: 'LOG-02', date: today, classId: 'c06', classLabel: '06:00 AM - 07:00 AM', code: 'AT-03', name: 'Diego Martínez Ruiz', plan: 'Plan Anualidad ($7,900)', time: '06:25 AM', shift: 'Matutino', timestamp: Date.now() - 17500000 },
    { id: 'LOG-03', date: today, classId: 'c07', classLabel: '07:00 AM - 08:00 AM', code: 'AT-05', name: 'Fernanda Ortiz', plan: 'Plan Mensual ($790)', time: '07:05 AM', shift: 'Matutino', timestamp: Date.now() - 14400000 },
    { id: 'LOG-04', date: today, classId: 'c08', classLabel: '08:00 AM - 09:00 AM', code: 'AT-07', name: 'Guillermo Tapia (60+)', plan: 'Impulso Adultos Mayores (50%)', time: '08:02 AM', shift: 'Matutino', timestamp: Date.now() - 10800000 },
    { id: 'LOG-05', date: today, classId: 'c16', classLabel: '04:00 PM - 05:00 PM', code: 'AT-02', name: 'Alejandro Zúñiga', plan: 'Plan Semestre ($3,950)', time: '04:08 PM', shift: 'Vespertino', timestamp: Date.now() - 7200000 },
    { id: 'LOG-06', date: today, classId: 'c16', classLabel: '04:00 PM - 05:00 PM', code: 'AT-04', name: 'Mateo González Luna', plan: 'Impulso Juvenil ($600)', time: '04:22 PM', shift: 'Vespertino', timestamp: Date.now() - 6500000 },
    { id: 'LOG-07', date: today, classId: 'c17', classLabel: '05:00 PM - 06:00 PM', code: 'AT-06', name: 'Roberto Alatorre', plan: 'Plan Mensual ($790)', time: '05:04 PM', shift: 'Vespertino', timestamp: Date.now() - 3600000 }
  ];
}

function initSeedData() {
  if (!localStorage.getItem(STORAGE_KEYS.PROSPECTS)) {
    localStorage.setItem(STORAGE_KEYS.PROSPECTS, JSON.stringify(SEED_PROSPECTS));
  } else {
    let currentProspects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]');
    normalizeProspectsData(currentProspects);
  }

  if (!localStorage.getItem(STORAGE_KEYS.ATHLETES)) {
    localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(getSeedAthletes()));
  } else {
    let currentAthletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
    normalizeAthletesData(currentAthletes);
  }

  if (!localStorage.getItem(STORAGE_KEYS.ATTENDANCE)) {
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(SEED_ATTENDANCE));
  }

  if (!localStorage.getItem(STORAGE_KEYS.ATTENDANCE_LOGS)) {
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE_LOGS, JSON.stringify(getSeedAttendanceLogs()));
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

// Vaciar base de datos para pruebas manuales
window.resetAllData = function() {
  if (confirm('¿Deseas vaciar los registros de Socios, Clases de Prueba y Asistencias para comenzar con la herramienta en blanco y realizar pruebas manuales?')) {
    localStorage.setItem(STORAGE_KEYS.ATHLETES, '[]');
    localStorage.setItem(STORAGE_KEYS.PROSPECTS, '[]');
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE, '[]');
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE_LOGS, '[]');
    localStorage.setItem('tukipa_dash_clean_mode', 'true');
    renderAll();
    showToastNotification('¡Registros eliminados! La herramienta está en blanco lista para pruebas manuales.', '🧹');
  }
};

// Restaurar registros demo de ejemplo
window.restoreDemoData = function() {
  if (confirm('¿Deseas restaurar los registros demo de ejemplo (8 socios y 6 clases de prueba)?')) {
    localStorage.setItem(STORAGE_KEYS.PROSPECTS, JSON.stringify(SEED_PROSPECTS));
    localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(getSeedAthletes()));
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(SEED_ATTENDANCE));
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE_LOGS, JSON.stringify(getSeedAttendanceLogs()));
    localStorage.removeItem('tukipa_dash_clean_mode');
    renderAll();
    showToastNotification('¡Datos demo de ejemplo restaurados exitosamente!', '📦');
  }
};

window.deleteAthlete = function(id) {
  if (!isDirectorRole()) {
    showToastNotification('Solo Dirección (Nivel 2) tiene permiso para eliminar socios del padrón.', '🔒');
    return;
  }
  let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
  const athlete = athletes.find(a => a.id === id);
  const name = athlete ? athlete.name : id;
  if (!confirm(`¿Deseas eliminar al socio ${name} (${id}) del padrón?`)) return;
  athletes = athletes.filter(a => a.id !== id);
  localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));
  renderAll();
  showToastNotification(`Socio ${name} eliminado del padrón.`, '🗑️');
};

window.deleteProspect = function(id) {
  let prospects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]');
  const prospect = prospects.find(p => p.id === id);
  const name = prospect ? prospect.name : id;
  if (!confirm(`¿Deseas eliminar la solicitud de clase prueba de ${name}?`)) return;
  prospects = prospects.filter(p => p.id !== id);
  localStorage.setItem(STORAGE_KEYS.PROSPECTS, JSON.stringify(prospects));
  renderAll();
  showToastNotification(`Solicitud de ${name} eliminada.`, '🗑️');
};

/* ==========================================================================
   3. CÁLCULO DE TURNO EN VIVO (ZONA HORARIA GUADALAJARA UTC-6)
   ========================================================================== */
function initShiftStatus() {
  const statusChip = document.getElementById('headerLiveStatus');
  if (!statusChip) return;

  function update() {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Mexico_City',
      hour12: false,
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric'
    });
    const parts = formatter.formatToParts(now);

    let weekday = now.getDay();
    let hour = now.getHours();
    let minute = now.getMinutes();

    const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    for (const part of parts) {
      if (part.type === 'hour') hour = parseInt(part.value, 10);
      if (part.type === 'minute') minute = parseInt(part.value, 10);
      if (part.type === 'weekday' && dayMap[part.value] !== undefined) {
        weekday = dayMap[part.value];
      }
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
  checkAutoResetSchedule();
  syncEnrolledProspectsToAthletes();
  renderKPIs();
  renderAttendance();
  renderDailyClassSlots();
  renderCRM();
  renderAthletes();
  renderGearChecklist();
}

/* ==========================================================================
   MOTOR DE HORARIOS DE CLASE (1 HORA) Y REINICIO AUTOMÁTICO (XX:50)
   ========================================================================== */
function checkAutoResetSchedule() {
  const info = getCurrentClassInfo();
  const storedClassId = localStorage.getItem(STORAGE_KEYS.LAST_CLASS_ID);

  if (info.activeClass) {
    if (storedClassId && storedClassId !== info.activeClass.id) {
      // Cambio de clase detectado (10 minutos antes del inicio de la nueva clase)
      // Se reinicia el conteo en automático de aforo en nave para recibir el nuevo grupo
      localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify([]));
      renderAttendance();
      renderKPIs();
      renderDailyClassSlots();
      showToastNotification(`🔄 Cambio de clase: Iniciando recepción para ${info.activeClass.label}. Conteo de aforo en nave reiniciado.`, '⏱️');
    }
    localStorage.setItem(STORAGE_KEYS.LAST_CLASS_ID, info.activeClass.id);
  }

  updateClassScheduleBanner(info);
}

function updateClassScheduleBanner(info) {
  const nameEl = document.getElementById('currentActiveClassName');
  const countEl = document.getElementById('classResetCountdown');
  const nextEl = document.getElementById('nextResetTime');
  const infoEl = document.getElementById('classScheduleInfo');
  const badgeWrap = document.querySelector('.class-active-badge');

  if (nameEl) {
    if (info.statusBadgeText) {
      nameEl.textContent = info.statusBadgeText;
    } else if (info.activeClass) {
      nameEl.textContent = `CLASE ACTIVA: ${info.activeClass.label}`;
    } else {
      nameEl.textContent = `BOX EN PAUSA · Próxima: ${info.nextClass ? info.nextClass.label : '06:00 AM'}`;
    }
  }

  if (badgeWrap) {
    if (info.isOperating) {
      badgeWrap.classList.remove('badge-closed');
      badgeWrap.classList.add('badge-active');
    } else {
      badgeWrap.classList.remove('badge-active');
      badgeWrap.classList.add('badge-closed');
    }
  }

  if (infoEl && info.scheduleInfoHtml) {
    infoEl.innerHTML = info.scheduleInfoHtml;
  }

  if (nextEl && info.resetTimeLabel) {
    nextEl.textContent = info.resetTimeLabel;
  }

  if (countEl) {
    if (info.countdownText) {
      countEl.innerHTML = `<span>${info.countdownText}</span>`;
    } else if (info.resetMins !== null) {
      countEl.innerHTML = `<span>⏱️ Auto-reinicio de aforo a las <strong>${info.resetTimeLabel}</strong> (en ${info.resetMins} min)</span>`;
    } else {
      countEl.innerHTML = `<span>⏱️ Próxima apertura de recepción: <strong>${info.resetTimeLabel}</strong></span>`;
    }
  }
}

function renderDailyClassSlots() {
  const container = document.getElementById('dailyClassSlotsGrid');
  if (!container) return;

  const logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE_LOGS) || '[]');
  const today = new Date().toISOString().split('T')[0];
  const todayLogs = logs.filter(l => l.date === today);

  const info = getCurrentClassInfo();
  container.innerHTML = '';

  const weekday = new Date().getDay();
  const isSaturday = weekday === 6;
  const isSunday = weekday === 0;

  const dailySlotsTitle = document.querySelector('.daily-slots-title span');
  const dailySlotsSubtext = document.querySelector('.daily-slots-subtext');
  if (isSunday) {
    if (dailySlotsTitle) dailySlotsTitle.textContent = '⚡ Horarios de Clase (Box Cerrado los Domingos)';
    if (dailySlotsSubtext) dailySlotsSubtext.textContent = 'Los domingos son de descanso general. Reanudamos actividades el lunes a partir de las 06:00 AM.';
  } else if (isSaturday) {
    if (dailySlotsTitle) dailySlotsTitle.textContent = '⚡ Asistencia Sábado Comunitario (Sesión Única)';
    if (dailySlotsSubtext) dailySlotsSubtext.textContent = 'Los sábados se realiza una sola clase comunitaria matutina (9:30 a 11:00 AM). No hay clases por la tarde ni los domingos.';
  } else {
    if (dailySlotsTitle) dailySlotsTitle.textContent = '⚡ Asistencia por Horarios de Clase (1 Hora)';
    if (dailySlotsSubtext) dailySlotsSubtext.textContent = 'Asistencias acumuladas hoy por clase. El aforo activo se renueva 10 min antes del siguiente horario.';
  }

  const targetSchedules = isSaturday
    ? CLASS_SCHEDULES.filter(cls => cls.id === 'c_sat')
    : CLASS_SCHEDULES.filter(cls => cls.id !== 'c_sat');

  targetSchedules.forEach(cls => {
    const classAttendees = todayLogs.filter(l => l.classId === cls.id);
    const count = classAttendees.length;
    const maxCapacity = 25;
    const pct = Math.min(100, Math.round((count / maxCapacity) * 100));
    const isActive = info.activeClass && info.activeClass.id === cls.id;

    const card = document.createElement('div');
    card.className = `class-slot-card ${isActive ? 'slot-active' : ''}`;
    card.innerHTML = `
      <div class="class-slot-header">
        <span>${cls.label}</span>
        <span class="class-slot-tag">${cls.block}</span>
      </div>
      <div class="class-slot-body">
        <span class="class-slot-count">${count} <span style="font-size: 0.72rem; font-weight: 500; color: var(--text-dim);">atletas</span></span>
        <span class="class-slot-capacity">${pct}% aforo</span>
      </div>
      <div class="class-slot-bar">
        <div class="class-slot-bar-fill" style="width: ${pct}%;"></div>
      </div>
    `;
    container.appendChild(card);
  });
}

function populateCheckinClassSelect() {
  const select = document.getElementById('checkinClassSelect');
  if (!select) return;

  const info = getCurrentClassInfo();
  select.innerHTML = '';

  const isSaturday = new Date().getDay() === 6;
  const targetSchedules = isSaturday
    ? CLASS_SCHEDULES.filter(cls => cls.id === 'c_sat')
    : CLASS_SCHEDULES.filter(cls => cls.id !== 'c_sat');

  targetSchedules.forEach(cls => {
    const opt = document.createElement('option');
    opt.value = cls.id;
    opt.textContent = `${cls.label} (${cls.block})`;
    if (info.activeClass && info.activeClass.id === cls.id) {
      opt.selected = true;
    }
    select.appendChild(opt);
  });

  if (!info.activeClass && info.nextClass) {
    if (select.querySelector(`option[value="${info.nextClass.id}"]`)) {
      select.value = info.nextClass.id;
    } else if (select.options.length > 0) {
      select.selectedIndex = 0;
    }
  }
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
    const classBadge = att.classLabel ? `<span style="font-size: 0.65rem; color: var(--turq-light); background: rgba(0,170,173,0.1); border: 1px solid rgba(0,170,173,0.25); padding: 0.1rem 0.4rem; border-radius: 0.3rem; margin-left: 0.4rem;">${att.classLabel}</span>` : '';
    tr.innerHTML = `
      <td style="font-family: 'JetBrains Mono', monospace; font-size: 0.75rem; color: var(--turq-light);">#${idx + 1}</td>
      <td>
        <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
          <span style="font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--turq-light); background: rgba(0, 170, 173, 0.12); padding: 0.15rem 0.45rem; border-radius: 0.35rem; font-weight: 700;">${code}</span>
          <span style="font-weight: 700; color: #fff;">${att.name}</span>
          ${classBadge}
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

  if (athletes.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; color: var(--text-dim); padding: 2rem; background: var(--bg-deep); border-radius: 0.75rem;">
        <div style="font-size: 1.6rem; margin-bottom: 0.5rem;">🏋️‍♂️</div>
        <div style="font-weight: 700; color: #fff; margin-bottom: 0.35rem;">No hay socios registrados en el padrón</div>
        <div style="font-size: 0.78rem; margin-bottom: 0.85rem;">Registra un socio para comenzar a registrar asistencias y aforo.</div>
        <button type="button" class="btn-primary" onclick="document.getElementById('modalCheckinAthlete').classList.add('hidden'); document.getElementById('btnOpenNewAthleteModal').click();" style="padding: 0.45rem 1rem; font-size: 0.78rem; border-radius: 6px;">
          <span>+ Registrar Primer Socio</span>
        </button>
      </div>
    `;
    return;
  }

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

window.executeCheckin = function(athleteId, customClassId = null) {
  let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
  athletes = normalizeAthletesData(athletes);
  const athlete = athletes.find(a => a.id === athleteId);
  if (!athlete) return;

  // Determinar la clase a la que ingresa
  const classSelect = document.getElementById('checkinClassSelect');
  let selectedClassId = customClassId || (classSelect ? classSelect.value : null);

  const info = getCurrentClassInfo();
  let assignedClass = CLASS_SCHEDULES.find(c => c.id === selectedClassId) || info.activeClass || CLASS_SCHEDULES[0];

  let attendance = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE) || '[]');
  const now = new Date();
  const timeStr = now.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true });
  const todayStr = now.toISOString().split('T')[0];

  const record = {
    id: `ATT-${Date.now().toString().slice(-4)}`,
    code: athlete.id,
    name: athlete.name,
    plan: athlete.plan,
    classId: assignedClass.id,
    classLabel: assignedClass.label,
    shift: assignedClass.block,
    time: timeStr
  };

  // 1. Registro activo en nave
  attendance.unshift(record);
  localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(attendance));

  // 2. Registro histórico persistente diario
  let logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE_LOGS) || '[]');
  logs.unshift({
    ...record,
    date: todayStr,
    timestamp: Date.now()
  });
  localStorage.setItem(STORAGE_KEYS.ATTENDANCE_LOGS, JSON.stringify(logs));

  const modalCheckin = document.getElementById('modalCheckinAthlete');
  if (modalCheckin) modalCheckin.classList.add('hidden');

  renderAttendance();
  renderKPIs();
  renderDailyClassSlots();
  showToastNotification(`¡Check-in registrado! ${athlete.name} (${athlete.id}) ingresó a clase ${assignedClass.short}.`, '🏋️‍♂️');
};

/* ==========================================================================
   MODAL DE REPORTE DIARIO DE ASISTENCIA Y EXPORTACIÓN CSV
   ========================================================================== */
function openAttendanceReportModal(targetDate = null) {
  const modal = document.getElementById('modalAttendanceReport');
  const dateInput = document.getElementById('reportDateInput');
  if (!modal) return;

  const todayStr = new Date().toISOString().split('T')[0];
  const dateStr = targetDate || (dateInput && dateInput.value ? dateInput.value : todayStr);
  if (dateInput) dateInput.value = dateStr;

  renderAttendanceReportData(dateStr);
  modal.classList.remove('hidden');
}

function renderAttendanceReportData(dateStr) {
  const logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE_LOGS) || '[]');
  const filtered = logs.filter(l => l.date === dateStr);

  // KPIs
  const totalEl = document.getElementById('reportKpiTotal');
  const peakEl = document.getElementById('reportKpiPeak');
  const avgEl = document.getElementById('reportKpiAvg');

  const total = filtered.length;
  if (totalEl) totalEl.textContent = total;

  let maxCount = 0;
  let peakClassLabel = 'Sin registros';
  let activeClassSlotsCount = 0;

  CLASS_SCHEDULES.forEach(cls => {
    const cCount = filtered.filter(l => l.classId === cls.id).length;
    if (cCount > 0) activeClassSlotsCount++;
    if (cCount > maxCount) {
      maxCount = cCount;
      peakClassLabel = `${cls.short} (${cCount} atletas)`;
    }
  });

  if (peakEl) peakEl.textContent = peakClassLabel;
  if (avgEl) {
    const avg = activeClassSlotsCount > 0 ? (total / activeClassSlotsCount).toFixed(1) : '0';
    avgEl.textContent = avg;
  }

  // Tabla de distribución por horarios
  const classesTbody = document.getElementById('reportClassesTableBody');
  if (classesTbody) {
    classesTbody.innerHTML = '';
    CLASS_SCHEDULES.forEach(cls => {
      const cCount = filtered.filter(l => l.classId === cls.id).length;
      const pct = Math.min(100, Math.round((cCount / 25) * 100));
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="font-weight: 700; color: #fff;">${cls.label}</td>
        <td><span class="status-badge ${cls.block === 'Matutino' ? 'confirmed' : 'pending'}" style="font-size: 0.65rem;">${cls.block}</span></td>
        <td style="font-family: 'JetBrains Mono', monospace; font-weight: 800; color: ${cCount > 0 ? 'var(--turq-light)' : 'var(--text-dim)'};">${cCount} atletas</td>
        <td>
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <div style="flex: 1; height: 4px; background: rgba(255,255,255,0.08); border-radius: 2px; overflow: hidden;">
              <div style="width: ${pct}%; height: 100%; background: var(--turq-main);"></div>
            </div>
            <span style="font-size: 0.7rem; font-family: 'JetBrains Mono', monospace; color: var(--text-dim);">${pct}%</span>
          </div>
        </td>
      `;
      classesTbody.appendChild(tr);
    });
  }

  // Tabla cronológica de registros
  const logsTbody = document.getElementById('reportLogsTableBody');
  if (logsTbody) {
    logsTbody.innerHTML = '';
    if (filtered.length === 0) {
      logsTbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-dim); padding: 1.5rem;">No se encontraron asistencias registradas en la fecha ${dateStr}.</td></tr>`;
    } else {
      filtered.forEach(log => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td style="font-family: 'JetBrains Mono', monospace; color: var(--turq-light); font-size: 0.75rem;">${log.time}</td>
          <td>
            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <span style="font-family: 'JetBrains Mono', monospace; font-size: 0.7rem; background: rgba(0, 170, 173, 0.12); color: var(--turq-light); padding: 0.1rem 0.35rem; border-radius: 0.3rem;">${log.code || 'AT'}</span>
              <span style="font-weight: 700; color: #fff;">${log.name}</span>
            </div>
          </td>
          <td><span class="status-badge confirmed" style="font-size: 0.68rem;">${log.plan || 'Plan Activo'}</span></td>
          <td style="font-size: 0.75rem; color: var(--text-muted); font-weight: 600;">${log.classLabel || log.classId}</td>
        `;
        logsTbody.appendChild(tr);
      });
    }
  }
}

function exportAttendanceReportCSV(targetDate = null) {
  const dateInput = document.getElementById('reportDateInput');
  const todayStr = new Date().toISOString().split('T')[0];
  const dateStr = targetDate || (dateInput && dateInput.value ? dateInput.value : todayStr);

  const logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE_LOGS) || '[]');
  const filtered = logs.filter(l => l.date === dateStr);

  let csv = 'Fecha,Hora_Checkin,Codigo_Socio,Nombre_Socio,Plan,Horario_Clase,Bloque\n';
  filtered.forEach(l => {
    csv += `"${l.date}","${l.time}","${l.code || ''}","${l.name}","${l.plan || ''}","${l.classLabel || ''}","${l.shift || ''}"\n`;
  });

  downloadFile(csv, `reporte_asistencia_tukipa_${dateStr}.csv`, 'text/csv');
  showToastNotification(`Reporte exportado exitosamente (${filtered.length} asistencias).`, '📊');
}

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
    const matchesSearch = p.name.toLowerCase().includes(searchTerm) ||
                          p.phone.includes(searchTerm) ||
                          (p.origin && p.origin.toLowerCase().includes(searchTerm));
    const matchesFilter = filterVal === 'all' ||
                          p.status === filterVal ||
                          (p.origin && p.origin.toLowerCase() === filterVal.toLowerCase());
    return matchesSearch && matchesFilter;
  });

  tbody.innerHTML = '';

  if (filtered.length === 0) {
    if (prospects.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align: center; padding: 2.8rem 1rem;">
            <div style="max-width: 440px; margin: 0 auto; display: flex; flex-direction: column; align-items: center; gap: 0.65rem;">
              <div style="font-size: 2.2rem;">📋</div>
              <div style="font-weight: 700; color: #fff; font-size: 1rem;">No hay clases de prueba agendadas</div>
              <div style="font-size: 0.8rem; color: var(--text-dim); line-height: 1.5;">La agenda de prospectos está en blanco. Registra una clase muestra para probar la confirmación, WhatsApp y conversión a socio.</div>
              <button type="button" class="btn-primary" onclick="document.getElementById('btnOpenNewProspectModal').click()" style="margin-top: 0.6rem; padding: 0.55rem 1.25rem; font-size: 0.82rem; border-radius: 6px;">
                <span>+ Agendar Primera Clase Prueba</span>
              </button>
            </div>
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-dim); padding: 2rem;">No se encontraron solicitudes con los filtros aplicados.</td></tr>`;
    }
    return;
  }

  const allAthletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
  filtered.forEach(p => {
    const tr = document.createElement('tr');

    const statusVal = p.status || 'confirmado';
    const isEnrolled = statusVal === 'cortesia' || statusVal === 'inscrito';
    const pName = (p.name || '').toLowerCase().trim();
    const linkedAthlete = allAthletes.find(a => 
      (a.prospectId && a.prospectId === p.id) || 
      (pName && a.name && a.name.toLowerCase().trim() === pName)
    );
    const hasPaid = linkedAthlete && Boolean(linkedAthlete.lastPaidDate);

    let quickActionHtml = '';
    if (hasPaid) {
      quickActionHtml = `
        <button type="button" class="action-btn-sm paid-crm" onclick="quickRegisterPaymentFromCRM('${p.id}')" title="Socio al corriente (${linkedAthlete.id}). Click para consultar recibo">
          <span>✓ Pagado (${linkedAthlete.id})</span>
        </button>
      `;
    } else if (isEnrolled) {
      quickActionHtml = `
        <button type="button" class="action-btn-sm pay-crm" onclick="quickRegisterPaymentFromCRM('${p.id}')" title="Registrar pago de membresía para ${p.name}">
          <span>💳 Registrar Pago</span>
        </button>
      `;
    } else {
      quickActionHtml = `
        <button type="button" class="action-btn-sm enroll-crm" onclick="quickEnrollFromCRM('${p.id}')" title="Dar de alta e inscribir como socio">
          <span>⚡ Inscribir</span>
        </button>
      `;
    }

    tr.innerHTML = `
      <td style="font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--text-dim);">${p.id}</td>
      <td>
        <div style="font-weight: 700; color: #fff;">${p.name}</div>
        <div style="font-size: 0.72rem; color: var(--text-dim);">${p.date} · Nivel: ${p.exp}</div>
      </td>
      <td>${getOriginBadge(p.origin || 'Instagram')}</td>
      <td style="font-size: 0.78rem; color: var(--text-muted);">${p.shift}</td>
      <td>
        <select class="select-status status-${statusVal}" onchange="updateProspectStatus('${p.id}', this.value)">
          <option value="confirmado" ${statusVal === 'confirmado' ? 'selected' : ''}>Confirmado</option>
          <option value="por_definir" ${statusVal === 'por_definir' || statusVal === 'asistio' ? 'selected' : ''}>Asistió a clase prueba (está por definir)</option>
          <option value="cortesia" ${statusVal === 'cortesia' ? 'selected' : ''}>Asistió a clase prueba y se inscribió con cortesía</option>
          <option value="inscrito" ${statusVal === 'inscrito' ? 'selected' : ''}>Asistió a clase prueba y se inscribió $400</option>
          <option value="no_inscribira" ${statusVal === 'no_inscribira' ? 'selected' : ''}>No se inscribirá</option>
        </select>
      </td>
      <td>
        <div style="display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
          ${quickActionHtml}
          <button class="action-btn-sm whatsapp" onclick="openWhatsAppContact('${p.name}', '${p.phone}', '${p.shift}')" title="Enviar confirmación a WhatsApp">
            <span>💬 WhatsApp</span>
          </button>
          <button type="button" class="action-btn-sm delete" onclick="deleteProspect('${p.id}')" title="Eliminar registro de prueba" style="background: rgba(239, 68, 68, 0.12); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.3); padding: 0.35rem 0.55rem; border-radius: 4px; cursor: pointer; font-size: 0.78rem;">
            <span>✕</span>
          </button>
        </div>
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
  const origins = ['Instagram', 'Google Maps', 'Recomendación', 'Publicidad'];
  const currentYM = getCurrentYearMonth();
  athletes.forEach((a, idx) => {
    if (!a.joinDate) {
      a.joinDate = a.renewDate ? a.renewDate : '2026-10-01';
      changed = true;
    }
    if (!a.origin) {
      a.origin = origins[idx % origins.length] || 'Instagram';
      changed = true;
    }

    // CORRECCIÓN Y SEPARACIÓN DE CORTESÍA DE INSCRIPCIÓN VS MENSUALIDAD:
    // Mariana Flores Solís u otros prospectos convertidos con cortesía de bienvenida
    // reciben su exención de inscripción ($0), pero deben pagar su Plan Mensual regular ($790).
    const isMariana = a.name && a.name.toLowerCase().includes('mariana flores');
    const isOldPlanCortesia = a.plan && (a.plan.includes('Cortesía') || a.plan.includes('Cortesia'));

    if (isMariana || (isOldPlanCortesia && (a.lastAmountPaid === 0 || a.lastAmountPaid === '0' || !a.lastPaidDate))) {
      a.plan = 'Plan Mensual ($790)';
      a.enrollmentFee = 0;
      a.enrollmentPaid = true; // Cortesía de bienvenida otorgada ($0)
      if (a.lastAmountPaid === 0 || a.lastAmountPaid === '0' || !a.lastPaidDate) {
        delete a.lastAmountPaid;
        a.lastPaidMonth = null;
        a.lastPaidDate = null;
        a.status = 'periodo_activo'; // Pendiente de pago de mensualidad inicial ($790)
      }
      changed = true;
    }

    // MEMORIA DE SUSCRIPCIONES (ANUAL Y SEMESTRAL):
    const durationMonths = getPlanDurationMonths(a.plan);
    if (durationMonths > 1) {
      if (!a.lastPaidDate && a.joinDate && a.status === 'al_corriente') {
        a.lastPaidDate = a.joinDate;
        changed = true;
      }
    }

    if (!a.paymentMethod) {
      if (a.id === 'AT-02' || a.id === 'AT-05' || a.id === 'AT-08') a.paymentMethod = 'Terminal';
      else if (a.id === 'AT-04' || a.id === 'AT-06') a.paymentMethod = 'Efectivo';
      else a.paymentMethod = 'Transferencia';
      changed = true;
    }
    if (a.status === 'vencida') {
      a.status = 'recargo';
      changed = true;
    }
    if (a.status === 'por_vencer') {
      a.status = 'periodo_activo';
      changed = true;
    }
    if (a.status === 'al_corriente' && !a.lastPaidMonth) {
      a.lastPaidMonth = currentYM;
      a.lastAmountPaid = extractPlanPrice(a.plan);
      changed = true;
    }
    if (a.enrollmentFee === undefined) {
      if (a.status === 'al_corriente') {
        a.enrollmentFee = 400;
        a.enrollmentPaid = true;
      } else {
        a.enrollmentFee = 400;
        a.enrollmentPaid = Boolean(a.lastPaidMonth);
      }
      changed = true;
    }
    if (a.enrollmentPaid === undefined) {
      a.enrollmentPaid = a.status === 'al_corriente' || Boolean(a.lastPaidMonth);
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

function getEnrollmentBadge(athlete) {
  const isPaid = (athlete.enrollmentPaid === true) && Boolean(athlete.lastPaidDate);
  const fee = athlete.enrollmentFee !== undefined ? athlete.enrollmentFee : 400;

  if (isPaid) {
    if (fee === 0) {
      return `<span class="enrollment-badge free" title="Inscripción de cortesía ($0)">🎁 $0 Cortesía</span>`;
    }
    return `<span class="enrollment-badge paid" title="Inscripción regular pagada ($${fee})">✓ $${fee} Pagada</span>`;
  } else {
    if (fee === 0) {
      return `<span class="enrollment-badge pending-free" title="Inscripción de cortesía pendiente de cobro inicial">⏳ $0 Cortesía</span>`;
    }
    return `<span class="enrollment-badge pending" title="Inscripción regular ($${fee}) pendiente de cobro inicial">⏳ $${fee} Pendiente</span>`;
  }
}

function ensureAthleteForEnrolledProspect(prospect, enrollmentStatus = null) {
  const statusToUse = enrollmentStatus || prospect.status;
  if (statusToUse !== 'cortesia' && statusToUse !== 'inscrito') return null;

  let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
  athletes = normalizeAthletesData(athletes);

  const pName = (prospect.name || '').toLowerCase().trim();
  let existingIdx = athletes.findIndex(a => {
    if (a.prospectId && a.prospectId === prospect.id) return true;
    if (pName && a.name && a.name.toLowerCase().trim() === pName) return true;
    return false;
  });

  const isCourtesy = statusToUse === 'cortesia';
  const planName = 'Plan Mensual ($790)';
  const fee = isCourtesy ? 0 : 400;
  const today = new Date().toISOString().split('T')[0];

  if (existingIdx === -1) {
    let maxIdNum = 0;
    athletes.forEach(a => {
      const m = a.id && a.id.match(/^AT-(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxIdNum) maxIdNum = n;
      }
    });
    const newId = `AT-${String(maxIdNum + 1).padStart(2, '0')}`;

    const newAthlete = {
      id: newId,
      prospectId: prospect.id,
      name: prospect.name,
      phone: prospect.phone || '',
      plan: planName,
      origin: prospect.origin || 'Instagram',
      joinDate: today,
      enrollmentFee: fee,
      enrollmentPaid: isCourtesy,
      paymentMethod: 'Transferencia',
      status: 'periodo_activo', // Aparece como membresía pendiente de pago
      lastPaidMonth: null,
      lastPaidDate: null
    };

    athletes.unshift(newAthlete);
    localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));
    return newAthlete;
  } else {
    athletes[existingIdx].prospectId = prospect.id;
    athletes[existingIdx].enrollmentFee = fee;
    if (isCourtesy) {
      athletes[existingIdx].enrollmentPaid = true;
    } else if (!athletes[existingIdx].lastPaidDate) {
      athletes[existingIdx].enrollmentPaid = false;
    }
    if (!athletes[existingIdx].lastPaidDate) {
      athletes[existingIdx].status = 'periodo_activo';
    }
    localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));
    return athletes[existingIdx];
  }
}

function syncEnrolledProspectsToAthletes() {
  const prospects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]');
  let changed = false;
  prospects.forEach(p => {
    if (p.status === 'cortesia' || p.status === 'inscrito') {
      let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
      const pName = (p.name || '').toLowerCase().trim();
      let existingAthlete = athletes.find(a => 
        (a.prospectId && a.prospectId === p.id) || 
        (pName && a.name && a.name.toLowerCase().trim() === pName)
      );
      if (!existingAthlete) {
        ensureAthleteForEnrolledProspect(p);
        changed = true;
      } else {
        // Corrección de prospectos inscritos existentes (ej. Damian):
        // Si el prospecto está en 'inscrito' ($400) y no ha liquidado aún su primera mensualidad:
        if (p.status === 'inscrito' && !existingAthlete.lastPaidDate) {
          if (existingAthlete.enrollmentFee !== 400 || existingAthlete.enrollmentPaid !== false) {
            existingAthlete.enrollmentFee = 400;
            existingAthlete.enrollmentPaid = false;
            existingAthlete.prospectId = p.id;
            localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));
            changed = true;
          }
        } else if (p.status === 'cortesia' && !existingAthlete.lastPaidDate) {
          if (existingAthlete.enrollmentFee !== 0) {
            existingAthlete.enrollmentFee = 0;
            existingAthlete.enrollmentPaid = true;
            existingAthlete.prospectId = p.id;
            localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));
            changed = true;
          }
        }
      }
    }
  });
  return changed;
}

window.quickEnrollFromCRM = function(prospectId) {
  const prospects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]');
  const p = prospects.find(item => item.id === prospectId);
  if (!p) return;
  const isCourtesy = confirm(`¿Deseas aplicar CORTESÍA de bienvenida para ${p.name}?\n\n• Aceptar: Inscripción de Cortesía ($0)\n• Cancelar: Inscripción Regular ($400)`);
  const newStatus = isCourtesy ? 'cortesia' : 'inscrito';
  updateProspectStatus(prospectId, newStatus);
  const athlete = ensureAthleteForEnrolledProspect(p, newStatus);
  if (athlete) {
    const tabBtn = document.querySelector('[data-tab="atletas"]');
    if (tabBtn) tabBtn.click();
    openPaymentModal(athlete.id);
  }
};

window.quickRegisterPaymentFromCRM = function(prospectId) {
  const prospects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]');
  const p = prospects.find(item => item.id === prospectId);
  if (!p) return;
  const athlete = ensureAthleteForEnrolledProspect(p);
  if (athlete) {
    const tabBtn = document.querySelector('[data-tab="atletas"]');
    if (tabBtn) tabBtn.click();
    openPaymentModal(athlete.id);
  }
};

window.updateProspectStatus = function(id, newStatus) {
  const prospects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]');
  const idx = prospects.findIndex(p => p.id === id);
  if (idx === -1) return;

  const prospect = prospects[idx];
  prospect.status = newStatus;
  localStorage.setItem(STORAGE_KEYS.PROSPECTS, JSON.stringify(prospects));

  if (newStatus === 'cortesia' || newStatus === 'inscrito') {
    const athlete = ensureAthleteForEnrolledProspect(prospect, newStatus);
    const feeText = newStatus === 'cortesia' ? 'Inscripción Cortesía $0' : 'Inscripción $400';
    showToastNotification(`¡${prospect.name} dado de alta como socio (${athlete ? athlete.id : 'OK'})! ${feeText}. Membresía lista para cobro.`, '🎉');
  } else if (newStatus === 'no_inscribira') {
    showToastNotification(`${prospect.name} marcado como "No se inscribirá".`, 'ℹ️');
  } else if (newStatus === 'por_definir') {
    showToastNotification(`${prospect.name}: Asistió a clase prueba (está por definir).`, '⏳');
  } else if (newStatus === 'confirmado') {
    showToastNotification(`${prospect.name}: Confirmado para clase prueba.`, '✅');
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

  // Sincronizar y evaluar el estatus calculado de cada socio en tiempo real
  athletes.forEach(a => {
    a.status = computeAthleteStatus(a);
  });

  const filtered = athletes.filter(a => {
    const matchesSearch = a.name.toLowerCase().includes(searchTerm) ||
                          (a.phone || '').includes(searchTerm) ||
                          a.id.toLowerCase().includes(searchTerm) ||
                          (a.origin && a.origin.toLowerCase().includes(searchTerm));
    const matchesFilter = filterVal === 'all' ||
      a.status === filterVal ||
      a.plan.includes(filterVal) ||
      (filterVal === 'ins_400' && a.enrollmentPaid && a.enrollmentFee === 400) ||
      (filterVal === 'ins_0' && a.enrollmentPaid && a.enrollmentFee === 0) ||
      (filterVal === 'ins_pendiente' && !a.enrollmentPaid) ||
      (a.paymentMethod && a.paymentMethod.toLowerCase() === filterVal.toLowerCase()) ||
      (a.origin && a.origin.toLowerCase() === filterVal.toLowerCase());
    return matchesSearch && matchesFilter;
  });

  tbody.innerHTML = '';

  if (filtered.length === 0) {
    if (athletes.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 2.8rem 1rem;">
            <div style="max-width: 440px; margin: 0 auto; display: flex; flex-direction: column; align-items: center; gap: 0.65rem;">
              <div style="font-size: 2.2rem;">🏋️‍♂️</div>
              <div style="font-weight: 700; color: #fff; font-size: 1rem;">No hay socios registrados en el padrón</div>
              <div style="font-size: 0.8rem; color: var(--text-dim); line-height: 1.5;">El padrón de atletas está en blanco. Puedes dar de alta un socio manualmente o convertir prospectos que asistieron a clase de prueba.</div>
              <button type="button" class="btn-primary" onclick="document.getElementById('btnOpenNewAthleteModal').click()" style="margin-top: 0.6rem; padding: 0.55rem 1.25rem; font-size: 0.82rem; border-radius: 6px;">
                <span>+ Registrar Primer Socio</span>
              </button>
            </div>
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-dim); padding: 2rem;">No se encontraron atletas con los filtros aplicados.</td></tr>`;
    }
    return;
  }

  filtered.forEach(a => {
    const tr = document.createElement('tr');

    let badgeClass = 'confirmed';
    let badgeText = 'Al Corriente';
    if (a.status === 'periodo_activo') {
      badgeClass = 'periodo_activo';
      badgeText = 'Periodo de pago Activo';
    } else if (a.status === 'recargo') {
      badgeClass = 'recargo';
      badgeText = 'Recargo (+ $200)';
    }

    const joinDate = a.joinDate || a.renewDate || '2026-10-01';

    // Botón Generar Pago con memoria de suscripciones
    const validity = getSubscriptionValidity(a);
    let paymentButtonHtml = '';

    if (a.status === 'al_corriente') {
      const amount = a.lastAmountPaid || extractPlanPrice(a.plan);

      if (validity.isMultiMonth) {
        const typeLabel = validity.durationMonths === 12 ? 'Anual' : 'Semestre';
        paymentButtonHtml = `
          <button type="button" class="btn-register-payment active-sub" onclick="openPaymentModal('${a.id}')" title="Suscripción ${typeLabel} vigente hasta ${validity.formattedRenewal}. Click para consultar recibo.">
            <span>✓ ${typeLabel} Vigente (${validity.formattedRenewal})</span>
          </button>
        `;
      } else {
        paymentButtonHtml = `
          <button type="button" class="btn-register-payment paid" onclick="openPaymentModal('${a.id}')" title="Pago del mes liquidado. Click para consultar recibo o actualizar.">
            <span>✓ Pagado ($${amount.toLocaleString('es-MX')})</span>
          </button>
        `;
      }
    } else {
      // Requiere cobro: Pendiente de pago inicial o vencimiento cumplido
      if (validity.isMultiMonth) {
        const typeLabel = validity.durationMonths === 12 ? 'Anualidad' : 'Semestre';
        const actionLabel = a.lastPaidDate ? `💳 Renovar ${typeLabel}` : `💳 Generar Pago ${typeLabel}`;
        paymentButtonHtml = `
          <button type="button" class="btn-register-payment" onclick="openPaymentModal('${a.id}')" title="Abrir validador de cobro para suscripción ${typeLabel}">
            <span>${actionLabel}</span>
          </button>
        `;
      } else {
        paymentButtonHtml = `
          <button type="button" class="btn-register-payment" onclick="openPaymentModal('${a.id}')" title="Abrir validador de cobro y generar pago">
            <span>💳 Generar Pago</span>
          </button>
        `;
      }
    }

    tr.innerHTML = `
      <td style="font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--turq-light);">${a.id}</td>
      <td>
        <div style="font-weight: 700; color: #fff;">${a.name}</div>
        <div style="font-size: 0.7rem; color: var(--text-dim);">${a.phone || ''}</div>
      </td>
      <td style="font-weight: 600; color: var(--turq-light); font-size: 0.78rem;">${a.plan}</td>
      <td>${getOriginBadge(a.origin || 'Instagram')}</td>
      <td style="font-family: 'JetBrains Mono', monospace; font-size: 0.75rem; color: var(--text-muted);">${joinDate}</td>
      <td>
        ${getEnrollmentBadge(a)}
      </td>
      <td>
        <span class="status-badge ${badgeClass}">${badgeText}</span>
      </td>
      <td>
        <div style="display: flex; align-items: center; gap: 0.4rem;">
          ${paymentButtonHtml}
          <button type="button" class="action-btn-sm" onclick="openAthleteQrModal('${a.id}')" title="Generar Credencial Digital QR (PNG / Link)" style="background: rgba(0, 170, 173, 0.14); color: #5eead4; border: 1px solid rgba(0, 196, 159, 0.35); padding: 0.45rem 0.65rem; border-radius: 6px; cursor: pointer; font-size: 0.76rem; font-weight: 700; line-height: 1; white-space: nowrap;">
            <span>🪪 QR</span>
          </button>
          ${isDirectorRole() ? `<button type="button" class="action-btn-sm delete" onclick="deleteAthlete('${a.id}')" title="Eliminar socio del padrón (Solo Dirección)" style="background: rgba(239, 68, 68, 0.12); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.3); padding: 0.45rem 0.65rem; border-radius: 6px; cursor: pointer; font-size: 0.8rem; line-height: 1;">
            <span>✕</span>
          </button>` : ''}
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// Modal Interactivo para Configurar y Registrar Pago de Membresía
window.openPaymentModal = function(athleteId) {
  let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
  athletes = normalizeAthletesData(athletes);
  const athlete = athletes.find(a => a.id === athleteId);
  if (!athlete) return;

  const modal = document.getElementById('modalRegisterPayment');
  if (!modal) return;

  const effectiveStatus = computeAthleteStatus(athlete);
  const validity = getSubscriptionValidity(athlete);
  const subNotice = document.getElementById('paySubscriptionNotice');
  const btnSubmit = document.getElementById('btnSubmitPayment');

  // Ficha informativa del atleta
  document.getElementById('payAthleteId').value = athlete.id;
  document.getElementById('paySummaryId').textContent = athlete.id;
  document.getElementById('paySummaryName').textContent = athlete.name;
  document.getElementById('paySummaryPlan').textContent = athlete.plan;

  // Badge de Estatus
  const badgeContainer = document.getElementById('paySummaryStatusBadge');
  if (badgeContainer) {
    if (effectiveStatus === 'recargo') {
      badgeContainer.innerHTML = `<span class="status-badge recargo">Recargo (+ $200)</span>`;
    } else if (effectiveStatus === 'periodo_activo') {
      badgeContainer.innerHTML = `<span class="status-badge periodo_activo">Periodo de Pago Activo</span>`;
    } else {
      badgeContainer.innerHTML = `<span class="status-badge confirmed">Al Corriente</span>`;
    }
  }

  // Aviso de suscripción activa y bloqueo preventivo de cobro doble
  if (subNotice) {
    if (validity.isMultiMonth && !validity.isExpired && athlete.status === 'al_corriente') {
      const typeLabel = validity.durationMonths === 12 ? 'Anual' : 'Semestral';
      subNotice.innerHTML = `
        <span style="font-size: 1.15rem;">🛡️</span>
        <div>
          <div><strong>Suscripción ${typeLabel} Activa (Al Corriente)</strong></div>
          <div style="font-size: 0.72rem; color: var(--turq-light); opacity: 0.95;">
            El atleta cuenta con suscripción vigente hasta el <strong>${validity.formattedRenewal}</strong> (plazo cumplido de registro). No requiere cobro hasta su vencimiento.
          </div>
        </div>
      `;
      subNotice.classList.remove('hidden');

      if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.style.opacity = '0.55';
        btnSubmit.style.cursor = 'not-allowed';
        btnSubmit.innerHTML = `<span>🔒 Suscripción ${typeLabel} Vigente</span>`;
      }
    } else {
      subNotice.innerHTML = '';
      subNotice.classList.add('hidden');
      if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.style.opacity = '1';
        btnSubmit.style.cursor = 'pointer';
        const isRenewal = validity.isMultiMonth && validity.isExpired;
        const submitText = isRenewal ? `✓ Validar y Renovar ${validity.durationMonths === 12 ? 'Anualidad' : 'Semestre'}` : '✓ Validar y Generar Pago';
        btnSubmit.innerHTML = `<span>${submitText}</span>`;
      }
    }
  }

  // Periodo / Mes a Liquidar
  const dateObj = new Date();
  const monthName = dateObj.toLocaleDateString('es-MX', { month: 'long' });
  const capitalizedMonth = monthName.charAt(0).toUpperCase() + monthName.slice(1);
  const cycleLabel = document.getElementById('paySummaryCycle');
  if (cycleLabel) {
    if (validity.isMultiMonth) {
      cycleLabel.textContent = `Vigencia: Hasta ${validity.formattedRenewal}`;
    } else {
      cycleLabel.textContent = `Periodo: ${capitalizedMonth} ${dateObj.getFullYear()}`;
    }
  }

  // Precios y Cálculo
  const basePrice = extractPlanPrice(athlete.plan);
  const baseInput = document.getElementById('payBaseAmount');
  const discountInput = document.getElementById('payDiscountAmount');
  const lateFeeCheckbox = document.getElementById('payApplyLateFee');
  const lateFeeBox = document.getElementById('payLateFeeBox');
  const enrollSelect = document.getElementById('payEnrollmentFee');

  baseInput.value = basePrice;
  discountInput.value = 0;

  // Pre-cargar cuota de inscripción según estatus del atleta
  if (enrollSelect) {
    const prospects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]');
    const pName = (athlete.name || '').toLowerCase().trim();
    const linkedProspect = prospects.find(p => 
      (athlete.prospectId && p.id === athlete.prospectId) || 
      (pName && p.name && p.name.toLowerCase().trim() === pName)
    );

    const isPendingFirstPayment = !athlete.lastPaidDate;
    const isProspectInscrito400 = (linkedProspect && linkedProspect.status === 'inscrito') || athlete.enrollmentFee === 400;
    const isProspectCortesia = (linkedProspect && linkedProspect.status === 'cortesia') || athlete.enrollmentFee === 0;

    if (isPendingFirstPayment && isProspectInscrito400) {
      // Nuevo socio por inscripción regular ($400, ej. Damian): precargar automáticamente $400
      enrollSelect.value = '400';
    } else if (isPendingFirstPayment && isProspectCortesia) {
      // Nuevo socio con cortesía de bienvenida ($0, ej. Mariana)
      enrollSelect.value = '0';
    } else if (athlete.lastPaidDate || athlete.enrollmentPaid) {
      // Socio recurrente con inscripción ya liquidada en meses previos
      enrollSelect.value = 'none';
    } else if (athlete.enrollmentFee === 0) {
      enrollSelect.value = '0';
    } else {
      enrollSelect.value = '400';
    }
  }

  // Pre-marcar recargo de $200 si el atleta se encuentra en estatus 'recargo' (pasados 5 días hábiles)
  if (effectiveStatus === 'recargo') {
    lateFeeCheckbox.checked = true;
    if (lateFeeBox) lateFeeBox.classList.add('active');
  } else {
    lateFeeCheckbox.checked = false;
    if (lateFeeBox) lateFeeBox.classList.remove('active');
  }

  // Método de pago y referencias previas
  const methodSelect = document.getElementById('payPaymentMethod');
  if (methodSelect) {
    methodSelect.value = athlete.paymentMethod || 'Transferencia';
  }
  const refInput = document.getElementById('payReference');
  if (refInput) {
    refInput.value = athlete.lastPaymentRef || '';
  }
  const notesInput = document.getElementById('payNotes');
  if (notesInput) {
    notesInput.value = athlete.lastPaymentNotes || '';
  }

  // Recalcular total dinámicamente incluyendo cuota del plan + inscripción + recargo - descuento
  function recalculateTotal() {
    const base = parseFloat(baseInput.value) || 0;
    const discount = parseFloat(discountInput.value) || 0;
    const hasLateFee = lateFeeCheckbox.checked;

    const enrollVal = enrollSelect ? enrollSelect.value : 'none';
    let enrollFee = 0;
    if (enrollVal === '400') enrollFee = 400;
    else if (enrollVal === '0') enrollFee = 0;

    if (lateFeeBox) {
      if (hasLateFee) lateFeeBox.classList.add('active');
      else lateFeeBox.classList.remove('active');
    }
    const total = Math.max(0, base + enrollFee + (hasLateFee ? 200 : 0) - discount);
    const totalEl = document.getElementById('payTotalAmount');
    if (totalEl) {
      totalEl.innerHTML = `$${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} <span class="currency">MXN</span>`;
    }
    return total;
  }

  baseInput.oninput = recalculateTotal;
  discountInput.oninput = recalculateTotal;
  lateFeeCheckbox.onchange = recalculateTotal;
  if (enrollSelect) enrollSelect.onchange = recalculateTotal;

  recalculateTotal();

  modal.classList.remove('hidden');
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
      const origin = document.getElementById('prospectOrigin') ? document.getElementById('prospectOrigin').value : 'Instagram';
      const shift = document.getElementById('prospectShift').value;
      const exp = document.getElementById('prospectExp').value;
      const statusEl = document.getElementById('prospectInitialStatus');
      const initialStatus = statusEl ? statusEl.value : 'confirmado';

      const prospects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]');
      const newId = `PR-${Math.floor(100 + Math.random() * 900)}`;
      const today = new Date().toISOString().split('T')[0];

      const newProspect = { id: newId, name, phone, origin, shift, exp, status: initialStatus, date: today };
      prospects.unshift(newProspect);
      localStorage.setItem(STORAGE_KEYS.PROSPECTS, JSON.stringify(prospects));

      if (initialStatus === 'cortesia' || initialStatus === 'inscrito') {
        ensureAthleteForEnrolledProspect(newProspect, initialStatus);
      }

      formProspect.reset();
      modalProspect.classList.add('hidden');
      const isEnrolled = initialStatus === 'cortesia' || initialStatus === 'inscrito';
      showToastNotification(
        isEnrolled 
          ? `¡${name} registrado e inscrito como socio! Membresía lista para cobro.`
          : `Solicitud registrada para ${name} (Origen: ${origin})`,
        isEnrolled ? '🎉' : '📋'
      );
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
      const origin = document.getElementById('athleteOrigin') ? document.getElementById('athleteOrigin').value : 'Instagram';
      const joinDate = document.getElementById('athleteJoinDate').value || new Date().toISOString().split('T')[0];
      const feeInput = document.getElementById('athleteEnrollmentFee');
      const enrollmentFee = feeInput ? parseInt(feeInput.value, 10) : 400;
      const status = document.getElementById('athleteStatus').value;
      const isPaid = status === 'al_corriente';

      let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
      let maxIdNum = 0;
      athletes.forEach(a => {
        const m = a.id && a.id.match(/^AT-(\d+)$/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxIdNum) maxIdNum = n;
        }
      });
      const newId = `AT-${String(maxIdNum + 1).padStart(2, '0')}`;

      athletes.unshift({
        id: newId,
        name,
        phone,
        plan,
        origin,
        joinDate,
        enrollmentFee,
        enrollmentPaid: isPaid,
        paymentMethod: 'Transferencia',
        status: status,
        lastPaidMonth: isPaid ? getCurrentYearMonth() : null,
        lastPaidDate: isPaid ? joinDate : null
      });

      localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));

      formAthlete.reset();
      modalAthlete.classList.add('hidden');
      showToastNotification(`Membresía registrada para ${name} (${plan} · Inscripción $${enrollmentFee} · Origen: ${origin})`, '🎉');
      renderAll();
    });
  }

  // Modal Registrar y Validar Pago de Membresía
  const formPayment = document.getElementById('formRegisterPayment');
  const modalPayment = document.getElementById('modalRegisterPayment');

  if (formPayment) {
    formPayment.addEventListener('submit', (e) => {
      e.preventDefault();
      const athleteId = document.getElementById('payAthleteId').value;
      const base = parseFloat(document.getElementById('payBaseAmount').value) || 0;
      const discount = parseFloat(document.getElementById('payDiscountAmount').value) || 0;
      const hasLateFee = document.getElementById('payApplyLateFee').checked;
      const enrollSelect = document.getElementById('payEnrollmentFee');
      const enrollVal = enrollSelect ? enrollSelect.value : 'none';
      let enrollFee = 0;
      if (enrollVal === '400') enrollFee = 400;
      else if (enrollVal === '0') enrollFee = 0;

      const total = Math.max(0, base + enrollFee + (hasLateFee ? 200 : 0) - discount);
      const method = document.getElementById('payPaymentMethod').value;
      const ref = document.getElementById('payReference').value.trim();
      const notes = document.getElementById('payNotes').value.trim();

      let athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
      athletes = normalizeAthletesData(athletes);
      const idx = athletes.findIndex(a => a.id === athleteId);
      if (idx !== -1) {
        const currentYM = getCurrentYearMonth();
        const todayStr = new Date().toISOString().split('T')[0];
        athletes[idx].lastPaidMonth = currentYM;
        athletes[idx].lastPaidDate = todayStr;
        athletes[idx].lastAmountPaid = total;
        if (enrollVal === '400') {
          athletes[idx].enrollmentFee = 400;
          athletes[idx].enrollmentPaid = true;
        } else if (enrollVal === '0') {
          athletes[idx].enrollmentFee = 0;
          athletes[idx].enrollmentPaid = true;
        } else {
          athletes[idx].enrollmentPaid = true;
        }
        athletes[idx].paymentMethod = method;
        athletes[idx].lastPaymentRef = ref;
        athletes[idx].lastPaymentNotes = notes;
        athletes[idx].status = 'al_corriente';

        // Guardar vigencia calculada para memoria de suscripción
        const duration = getPlanDurationMonths(athletes[idx].plan);
        const expDate = new Date();
        expDate.setMonth(expDate.getMonth() + duration);
        athletes[idx].paidUntil = expDate.toISOString().split('T')[0];

        localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));

        if (modalPayment) modalPayment.classList.add('hidden');
        showToastNotification(`¡Pago de $${total.toLocaleString('es-MX')} generado para ${athletes[idx].name}! Membresía al corriente.`, '✅');
        renderAll();
      }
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
      populateCheckinClassSelect();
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

  // Modal Reporte Diario de Asistencia
  const btnAttendanceReport = document.getElementById('btnAttendanceReport');
  if (btnAttendanceReport) {
    btnAttendanceReport.addEventListener('click', () => {
      openAttendanceReportModal();
    });
  }

  // Exportación CSV deshabilitada por seguridad de datos de socios (solo disponible en Google Sheets para dueños)

  const btnPrintReport = document.getElementById('btnPrintReport');
  if (btnPrintReport) {
    btnPrintReport.addEventListener('click', () => {
      window.print();
    });
  }

  const reportDateInput = document.getElementById('reportDateInput');
  if (reportDateInput) {
    reportDateInput.addEventListener('change', (e) => {
      renderAttendanceReportData(e.target.value);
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

  // Exportación CSV de socios deshabilitada por seguridad (solo dueños vía Google Sheets)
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

/* ==========================================================================
   GOOGLE SHEETS SYNC + PUNTO DE VENTA (POS CON INVENTARIO BLOQUEADO)
   ========================================================================== */
function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const DEFAULT_AUTHORIZED_STAFF = [
  { name: 'Johana', role: 'Recepción 1' },
  { name: 'Pamela', role: 'Recepción 2' },
  { name: 'Diego', role: 'Recepción 3' },
  { name: 'Abel Medina Hernández', role: 'Dirección' }
];

const DEFAULT_SAMPLE_INVENTORY = [
  { sku: 'SUE-01', name: 'Electrolit 625 ml (Sabor varios)', category: 'Sueros', price: 32, stock: 24 },
  { sku: 'SUE-02', name: 'Agua Natural 1 L', category: 'Sueros', price: 20, stock: 30 },
  { sku: 'SUE-03', name: 'Bebida Isotónica / Powerade', category: 'Sueros', price: 30, stock: 18 },
  { sku: 'SNK-01', name: 'Barra de Proteína', category: 'Snacks', price: 45, stock: 20 },
  { sku: 'SNK-02', name: 'Scoop Proteína / Shake', category: 'Snacks', price: 55, stock: 15 },
  { sku: 'SNK-03', name: 'Pre-Entreno (Porción)', category: 'Snacks', price: 35, stock: 20 },
  { sku: 'MRC-01', name: 'Playera Oficial Tukipa Fitness', category: 'Merch', price: 350, stock: 12 },
  { sku: 'MRC-02', name: 'Termo / Shaker Tukipa', category: 'Merch', price: 220, stock: 10 },
  { sku: 'MRC-03', name: 'Muñequeras / Calleras Tukipa', category: 'Merch', price: 280, stock: 8 }
];

const posState = {
  sheetsConfigured: false,
  syncTimer: null,
  isHydrating: false,
  category: 'all',
  search: '',
  cart: []
};

function setSheetsBadge(mode, text) {
  const badge = document.getElementById('sheetsSyncBadge');
  if (!badge) return;
  badge.className = `sync-chip sync-${mode}`;
  badge.innerHTML = `<span>${text}</span>`;
}

function getPosInventory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.INVENTORY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch (e) {}
  return DEFAULT_SAMPLE_INVENTORY.map(p => ({ ...p }));
}

function getPosAuthorizedStaff() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.STAFF);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch (e) {}
  return DEFAULT_AUTHORIZED_STAFF.map(s => ({ ...s }));
}

function renderPosStaffSelect() {
  const select = document.getElementById('posStaffName');
  if (!select) return;
  const activeUser = getCurrentDashboardUser();

  // Si está logueado un Recepcionista (Nivel 1), bloquear el campo a su cuenta logueada para trazabilidad exacta
  if (activeUser && activeUser.level === 1) {
    select.innerHTML = `<option value="${escapeHtml(activeUser.name)}">${escapeHtml(activeUser.name)} (${escapeHtml(activeUser.roleLabel)})</option>`;
    select.value = activeUser.name;
    select.disabled = true;
    localStorage.setItem('tukipa_pos_last_staff', activeUser.name);
    return;
  }

  // Nivel 2 (Dirección): preselecciona Dirección y permite elegir cualquier persona autorizada
  select.disabled = false;
  const staffList = getPosAuthorizedStaff();
  const names = staffList.map(s => s.name);
  if (activeUser && !names.includes(activeUser.name)) {
    staffList.unshift({ name: activeUser.name, role: activeUser.roleLabel });
  }
  const saved = (activeUser && activeUser.name) || localStorage.getItem('tukipa_pos_last_staff') || '';
  select.innerHTML = staffList
    .map(s => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)}</option>`)
    .join('');
  if (saved && staffList.some(s => s.name === saved)) {
    select.value = saved;
  } else if (staffList.length) {
    select.value = staffList[0].name;
    localStorage.setItem('tukipa_pos_last_staff', staffList[0].name);
  }
}

function getPosSales() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES) || '[]');
  } catch (e) {
    return [];
  }
}

async function initGoogleSheetsSync() {
  if (window.location.protocol === 'file:') {
    setSheetsBadge('local', '📋 Modo Local');
    renderPosAll();
    return;
  }

  // Interceptar renderAll para disparar sincronización con debounce cuando recepción hace cambios
  if (typeof renderAll === 'function' && !window.__tukipaSheetsWrapped) {
    window.__tukipaSheetsWrapped = true;
    const origRenderAll = renderAll;
    window.renderAll = function () {
      origRenderAll();
      renderPosAll();
      if (posState.sheetsConfigured && !posState.isHydrating) {
        scheduleSheetsSync();
      }
    };
  }

  await fetchStateFromGoogleSheets();
}

async function fetchStateFromGoogleSheets(silent = false) {
  if (window.location.protocol === 'file:') return;
  if (!silent) setSheetsBadge('saving', '⏳ Conectando Sheets...');
  try {
    const res = await fetch(`/api/tukipa/state?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'X-Tukipa-Auth': DASHBOARD_PASSWORD }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    if (!data.configured) {
      posState.sheetsConfigured = false;
      setSheetsBadge('local', '📋 Modo Local (pendiente URL Sheet)');
      renderPosAll();
      return;
    }

    posState.sheetsConfigured = true;
    posState.isHydrating = true;

    const sheetHasData =
      (Array.isArray(data.athletes) && data.athletes.length > 0) ||
      (Array.isArray(data.prospects) && data.prospects.length > 0) ||
      (Array.isArray(data.gear) && data.gear.length > 0);

    if (sheetHasData) {
      if (Array.isArray(data.athletes)) localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(data.athletes));
      if (Array.isArray(data.prospects)) localStorage.setItem(STORAGE_KEYS.PROSPECTS, JSON.stringify(data.prospects));
      if (Array.isArray(data.attendance)) localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(data.attendance));
      if (Array.isArray(data.attendanceLogs)) localStorage.setItem(STORAGE_KEYS.ATTENDANCE_LOGS, JSON.stringify(data.attendanceLogs));
      if (Array.isArray(data.gear)) localStorage.setItem(STORAGE_KEYS.GEAR, JSON.stringify(data.gear));
    }

    if (Array.isArray(data.inventory)) {
      localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(data.inventory));
    }
    if (Array.isArray(data.staff) && data.staff.length) {
      localStorage.setItem(STORAGE_KEYS.STAFF, JSON.stringify(data.staff));
    }
    if (Array.isArray(data.sales)) {
      localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify(data.sales));
    }

    if (typeof renderAll === 'function') renderAll();
    renderPosAll();
    posState.isHydrating = false;

    // Si el Sheet es nuevo y estaba vacío en Socios/ClasesPrueba, respaldar estado local una vez
    if (!sheetHasData) {
      await pushOperationalStateToSheets();
    }

    setSheetsBadge('online', '☁️ Google Sheets Conectado');
  } catch (err) {
    posState.isHydrating = false;
    setSheetsBadge('error', '⚠️ Sin conexión a Sheets');
    renderPosAll();
  }
}

function scheduleSheetsSync() {
  if (!posState.sheetsConfigured) return;
  if (posState.syncTimer) clearTimeout(posState.syncTimer);
  posState.syncTimer = setTimeout(() => {
    pushOperationalStateToSheets();
  }, 800);
}

async function pushOperationalStateToSheets() {
  if (!posState.sheetsConfigured || window.location.protocol === 'file:') return;
  setSheetsBadge('saving', '⏳ Guardando en Sheets...');
  try {
    const payload = {
      athletes: JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]'),
      prospects: JSON.parse(localStorage.getItem(STORAGE_KEYS.PROSPECTS) || '[]'),
      attendance: JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE) || '[]'),
      attendanceLogs: JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE_LOGS) || '[]'),
      gear: JSON.parse(localStorage.getItem(STORAGE_KEYS.GEAR) || '[]')
    };
    const res = await fetch('/api/tukipa/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Tukipa-Auth': DASHBOARD_PASSWORD
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    setSheetsBadge('online', '☁️ Google Sheets Sincronizado');
  } catch (err) {
    setSheetsBadge('error', '⚠️ Error al sincronizar');
  }
}

function initPosModule() {
  // Asegurar catálogo inicial en modo local si no existe
  if (!localStorage.getItem(STORAGE_KEYS.INVENTORY)) {
    localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(DEFAULT_SAMPLE_INVENTORY));
  }

  const catWrap = document.getElementById('posCategoryFilters');
  if (catWrap) {
    catWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.pos-cat-btn');
      if (!btn) return;
      catWrap.querySelectorAll('.pos-cat-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      posState.category = btn.getAttribute('data-pos-cat') || 'all';
      renderPosCatalog();
    });
  }

  const searchInput = document.getElementById('posSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      posState.search = (e.target.value || '').trim().toLowerCase();
      renderPosCatalog();
    });
  }

  const staffSelect = document.getElementById('posStaffName');
  if (staffSelect) {
    renderPosStaffSelect();
    staffSelect.addEventListener('change', () => {
      localStorage.setItem('tukipa_pos_last_staff', staffSelect.value);
    });
  }

  // Al cambiar de pestaña con el header congelado, regresar suave al inicio si está scrolleado
  document.querySelectorAll('.dash-nav-tabs .tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (window.scrollY > 120) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });

  const payMethod = document.getElementById('posPaymentMethod');
  const cashWrap = document.getElementById('posCashGivenWrap');
  if (payMethod && cashWrap) {
    payMethod.addEventListener('change', () => {
      if (payMethod.value === 'Efectivo') {
        cashWrap.classList.remove('hidden');
      } else {
        cashWrap.classList.add('hidden');
        const cashInput = document.getElementById('posCashGiven');
        if (cashInput) cashInput.value = '';
        updatePosChangeDisplay();
      }
    });
  }

  const cashInput = document.getElementById('posCashGiven');
  const cashPresets = document.getElementById('posCashPresets');
  if (cashInput) {
    cashInput.addEventListener('input', () => {
      if (cashPresets) {
        cashPresets.querySelectorAll('.pos-bill-btn').forEach(b => b.classList.remove('active'));
      }
      updatePosChangeDisplay();
    });
  }

  if (cashPresets && cashInput) {
    cashPresets.addEventListener('click', (e) => {
      const btn = e.target.closest('.pos-bill-btn');
      if (!btn) return;
      const val = btn.getAttribute('data-cash-val');
      const total = getPosCartTotal();
      if (val === 'exact') {
        cashInput.value = total > 0 ? String(total) : '';
      } else {
        cashInput.value = val;
      }
      cashPresets.querySelectorAll('.pos-bill-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      updatePosChangeDisplay();
    });
  }

  const btnClear = document.getElementById('btnClearPosCart');
  if (btnClear) {
    btnClear.addEventListener('click', () => {
      posState.cart = [];
      renderPosCart();
    });
  }

  const btnRefresh = document.getElementById('btnRefreshPosInventory');
  if (btnRefresh) {
    btnRefresh.addEventListener('click', async () => {
      await fetchStateFromGoogleSheets(false);
      if (typeof showToastNotification === 'function') showToastNotification('Inventario actualizado desde Google Sheets.', '🔄');
    });
  }

  const btnSubmit = document.getElementById('btnRegisterPosSale');
  if (btnSubmit) {
    btnSubmit.addEventListener('click', handleRegisterPosSale);
  }

  renderPosAll();
}

function populatePosAthletesSelect() {
  const select = document.getElementById('posAthleteSelect');
  if (!select) return;
  const athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
  if (!athletes.length) {
    select.innerHTML = '<option value="Socio">Sin socios registrados</option>';
    return;
  }
  select.innerHTML = athletes
    .map(a => `<option value="${escapeHtml(a.code ? `${a.code} · ${a.name}` : a.name)}">${escapeHtml(a.code ? `${a.code} · ${a.name}` : a.name)}</option>`)
    .join('');
}

function renderPosAll() {
  renderPosStaffSelect();
  renderPosCatalog();
  renderPosCart();
  renderPosSalesSummaryAndHistory();
}

function renderPosCatalog() {
  const grid = document.getElementById('posCatalogGrid');
  if (!grid) return;
  const inventory = getPosInventory();
  const filtered = inventory.filter(p => {
    const matchCat = posState.category === 'all' || (p.category || '').toLowerCase() === posState.category.toLowerCase();
    const q = posState.search;
    const matchSearch = !q || (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  if (!filtered.length) {
    grid.innerHTML = '<div class="pos-cart-empty" style="grid-column: 1 / -1;">No hay productos que coincidan con tu búsqueda.</div>';
    return;
  }

  grid.innerHTML = filtered.map(p => {
    const stock = Number(p.stock || 0);
    const inCart = posState.cart.find(c => c.sku === p.sku);
    const remaining = Math.max(0, stock - (inCart ? inCart.qty : 0));
    const stockClass = stock <= 0 ? 'empty' : stock <= 5 ? 'low' : '';
    const stockLabel = stock <= 0 ? 'Agotado' : `Stock: ${stock}`;
    return `
      <div class="pos-product-card ${stock <= 0 ? 'out-of-stock' : ''}">
        <div>
          <div class="pos-prod-top">
            <span class="pos-prod-cat">${escapeHtml(p.category || 'General')}</span>
            <span class="pos-stock-badge ${stockClass}">${stockLabel}</span>
          </div>
          <div class="pos-prod-name">${escapeHtml(p.name)}</div>
          <div class="pos-prod-sku">${escapeHtml(p.sku)}</div>
        </div>
        <div class="pos-prod-footer">
          <span class="pos-prod-price">$${Number(p.price || 0).toLocaleString('es-MX')}</span>
          <button type="button" class="pos-add-btn" data-add-sku="${escapeHtml(p.sku)}" ${remaining <= 0 ? 'disabled' : ''}>
            ${remaining <= 0 ? 'Sin stock' : '+ Agregar'}
          </button>
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('[data-add-sku]').forEach(btn => {
    btn.addEventListener('click', () => {
      addProductToPosCart(btn.getAttribute('data-add-sku'));
    });
  });
}

function addProductToPosCart(sku) {
  const inventory = getPosInventory();
  const prod = inventory.find(p => p.sku === sku);
  if (!prod || Number(prod.stock || 0) <= 0) return;

  const existing = posState.cart.find(c => c.sku === sku);
  if (existing) {
    if (existing.qty >= Number(prod.stock)) {
      if (typeof showToastNotification === 'function') showToastNotification(`Stock máximo disponible alcanzado para ${prod.name}.`, '⚠️');
      return;
    }
    existing.qty += 1;
  } else {
    posState.cart.push({
      sku: prod.sku,
      name: prod.name,
      category: prod.category,
      price: Number(prod.price || 0),
      qty: 1
    });
  }
  renderPosCatalog();
  renderPosCart();
}

function updatePosCartQty(sku, delta) {
  const inventory = getPosInventory();
  const prod = inventory.find(p => p.sku === sku);
  const idx = posState.cart.findIndex(c => c.sku === sku);
  if (idx === -1) return;

  const nextQty = posState.cart[idx].qty + delta;
  if (nextQty <= 0) {
    posState.cart.splice(idx, 1);
  } else if (prod && nextQty <= Number(prod.stock || 0)) {
    posState.cart[idx].qty = nextQty;
  }
  renderPosCatalog();
  renderPosCart();
}

function getPosCartTotal() {
  return posState.cart.reduce((sum, item) => sum + item.price * item.qty, 0);
}

function renderPosCart() {
  const wrap = document.getElementById('posCartItems');
  const totalEl = document.getElementById('posCartTotal');
  const submitBtn = document.getElementById('btnRegisterPosSale');
  if (!wrap || !totalEl || !submitBtn) return;

  const total = getPosCartTotal();
  totalEl.textContent = `$${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN`;
  submitBtn.disabled = posState.cart.length === 0;
  submitBtn.innerHTML = posState.cart.length
    ? `<span>✓ Registrar Venta ($${total.toLocaleString('es-MX')})</span>`
    : '<span>✓ Registrar Venta</span>';

  if (!posState.cart.length) {
    wrap.innerHTML = '<div class="pos-cart-empty">Selecciona productos del catálogo para armar la venta.</div>';
    updatePosChangeDisplay();
    return;
  }

  wrap.innerHTML = posState.cart.map(item => `
    <div class="pos-cart-row">
      <div class="pos-cart-row-info">
        <strong>${escapeHtml(item.name)}</strong>
        <span>$${item.price} c/u · Subtotal: $${(item.price * item.qty).toLocaleString('es-MX')}</span>
      </div>
      <div class="pos-qty-controls">
        <button type="button" class="pos-qty-btn" data-qty-sku="${escapeHtml(item.sku)}" data-delta="-1">−</button>
        <span class="pos-qty-val">${item.qty}</span>
        <button type="button" class="pos-qty-btn" data-qty-sku="${escapeHtml(item.sku)}" data-delta="1">+</button>
      </div>
    </div>
  `).join('');

  wrap.querySelectorAll('.pos-qty-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      updatePosCartQty(btn.getAttribute('data-qty-sku'), parseInt(btn.getAttribute('data-delta'), 10));
    });
  });

  updatePosChangeDisplay();
}

function updatePosChangeDisplay() {
  const cashInput = document.getElementById('posCashGiven');
  const row = document.getElementById('posChangeRow');
  const amtEl = document.getElementById('posChangeAmount');
  if (!cashInput || !row || !amtEl) return;

  const given = parseFloat(cashInput.value);
  const total = getPosCartTotal();
  if (!isNaN(given) && given > 0 && total > 0) {
    const diff = given - total;
    row.classList.remove('hidden');
    amtEl.textContent = diff >= 0
      ? `$${diff.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`
      : `Faltan $${Math.abs(diff).toLocaleString('es-MX', { minimumFractionDigits: 2 })}`;
  } else {
    row.classList.add('hidden');
  }
}

async function handleRegisterPosSale() {
  if (!posState.cart.length) return;
  const submitBtn = document.getElementById('btnRegisterPosSale');
  const staffInput = document.getElementById('posStaffName');
  const staffName = staffInput ? staffInput.value.trim() : '';
  if (!staffName) {
    if (typeof showToastNotification === 'function') {
      showToastNotification('Ingresa el nombre de la persona de recepción que realiza la venta.', '⚠️');
    } else {
      alert('Ingresa el nombre de la persona de recepción que realiza la venta.');
    }
    if (staffInput) staffInput.focus();
    return;
  }
  localStorage.setItem('tukipa_pos_last_staff', staffName);

  const buyerType = 'recepcion';
  const buyerName = staffName;
  const paymentMethod = document.getElementById('posPaymentMethod')?.value === 'Tarjeta' ? 'Tarjeta' : 'Efectivo';
  const notes = document.getElementById('posSaleNotes')?.value.trim() || '';

  const payload = {
    items: posState.cart.map(c => ({ sku: c.sku, qty: c.qty })),
    buyerType,
    buyerName,
    paymentMethod,
    notes
  };

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>⏳ Registrando venta...</span>';
  }

  try {
    if (posState.sheetsConfigured && window.location.protocol !== 'file:') {
      const res = await fetch('/api/tukipa/sales', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tukipa-Auth': DASHBOARD_PASSWORD
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.detail || data.error || 'No se pudo registrar la venta.');
      }
      if (Array.isArray(data.inventory)) {
        localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(data.inventory));
      }
      if (Array.isArray(data.sales)) {
        localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify(data.sales));
      }
    } else {
      // Modo local mientras se carga URL de Google Sheets en Vercel
      const inventory = getPosInventory();
      let total = 0;
      const soldItems = [];
      for (const reqItem of posState.cart) {
        const prod = inventory.find(p => p.sku === reqItem.sku);
        if (!prod || prod.stock < reqItem.qty) {
          throw new Error(`Stock insuficiente para ${reqItem.name}`);
        }
        prod.stock -= reqItem.qty;
        const subtotal = prod.price * reqItem.qty;
        total += subtotal;
        soldItems.push({ ...reqItem, subtotal });
      }
      const sales = getPosSales();
      const now = new Date();
      sales.unshift({
        folio: `POS-${String(now.getTime()).slice(-6)}`,
        createdAt: now.toISOString(),
        buyerName,
        buyerType,
        paymentMethod,
        notes,
        total,
        items: soldItems
      });
      localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(inventory));
      localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify(sales));
    }

    posState.cart = [];
    const cashInput = document.getElementById('posCashGiven');
    const notesInput = document.getElementById('posSaleNotes');
    if (cashInput) cashInput.value = '';
    if (notesInput) notesInput.value = '';
    document.querySelectorAll('#posCashPresets .pos-bill-btn').forEach(b => b.classList.remove('active'));

    renderPosAll();
    if (typeof showToastNotification === 'function') {
      showToastNotification('Venta registrada y stock descontado correctamente.', '🛒');
    }
  } catch (err) {
    alert(err.message || 'Error al registrar la venta.');
  } finally {
    renderPosCart();
  }
}

function renderPosSalesSummaryAndHistory() {
  const sales = getPosSales();
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });

  let todayTotal = 0;
  let todayCount = 0;
  let cashTotal = 0;
  let cardTotal = 0;
  let transferTotal = 0;

  sales.forEach(s => {
    const dt = s.createdAt ? new Date(s.createdAt) : null;
    const saleDay = dt && !isNaN(dt.getTime())
      ? dt.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' })
      : String(s.createdAt || '').slice(0, 10);
    if (saleDay === todayStr) {
      const amt = Number(s.total || 0);
      todayTotal += amt;
      todayCount += 1;
      const pm = (s.paymentMethod || '').toLowerCase();
      if (pm.includes('tarjeta')) cardTotal += amt;
      else cashTotal += amt;
    }
  });

  const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setTxt('badgePosSalesCount', String(todayCount));
  setTxt('posKpiTodayTotal', `$${todayTotal.toLocaleString('es-MX')}`);
  setTxt('posKpiTodayCount', `${todayCount} ticket${todayCount === 1 ? '' : 's'} registrados`);
  setTxt('posKpiCash', `$${cashTotal.toLocaleString('es-MX')}`);
  setTxt('posKpiCard', `$${cardTotal.toLocaleString('es-MX')}`);

  const tbody = document.getElementById('posSalesTableBody');
  if (!tbody) return;
  if (!sales.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: var(--text-dim); padding: 1.5rem;">Aún no hay ventas registradas en Punto de Venta.</td></tr>';
    return;
  }

  tbody.innerHTML = sales.slice(0, 30).map(s => {
    const dt = s.createdAt ? new Date(s.createdAt) : null;
    const timeLabel = dt && !isNaN(dt.getTime())
      ? dt.toLocaleString('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'short', timeStyle: 'short' })
      : escapeHtml(String(s.createdAt || ''));
    const detail = Array.isArray(s.items) && s.items.length
      ? s.items.map(it => `${it.qty}x ${it.name}`).join(' · ')
      : (s.detail || 'Venta POS');
    return `
      <tr>
        <td><strong style="font-family: 'JetBrains Mono', monospace; color: var(--turq-light);">${escapeHtml(s.folio || 'POS')}</strong></td>
        <td>${timeLabel}</td>
        <td>${escapeHtml(s.buyerName || 'Público General')}</td>
        <td>${escapeHtml(detail)}${s.notes ? `<div style="font-size:0.72rem; color: var(--text-dim);">Nota: ${escapeHtml(s.notes)}</div>` : ''}</td>
        <td><span class="status-badge status-confirmado">${escapeHtml(s.paymentMethod || 'Efectivo')}</span></td>
        <td><strong style="color:#5eead4;">$${Number(s.total || 0).toLocaleString('es-MX')}</strong></td>
      </tr>
    `;
  }).join('');
}

/* ==========================================================================
   CREDENCIAL DIGITAL QR POR SOCIO (LOGO + NOMBRE + CÓDIGO + QR · PNG + URL)
   ========================================================================== */
let activeQrCredentialData = null;

function generateAthleteQrToken(athleteId) {
  const cleanId = String(athleteId || 'AT00').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `TKP-${cleanId}-${suffix}`;
}

function ensureAthleteQrToken(athleteId) {
  const athletes = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATHLETES) || '[]');
  const idx = athletes.findIndex(a => a.id === athleteId);
  if (idx === -1) return null;
  if (!athletes[idx].qrToken) {
    athletes[idx].qrToken = generateAthleteQrToken(athletes[idx].id);
    localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));
    if (typeof scheduleSheetsSync === 'function') scheduleSheetsSync();
  }
  return athletes[idx];
}

function drawQrRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapQrCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text || '').trim().split(/\s+/);
  let line = '';
  const lines = [];
  for (let n = 0; n < words.length; n++) {
    const testLine = line ? `${line} ${words[n]}` : words[n];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lines.push(line);
      line = words[n];
    } else {
      line = testLine;
    }
  }
  if (line) lines.push(line);
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((l, i) => ctx.fillText(l, x, startY + i * lineHeight));
}

function renderAthleteQrCanvas(canvas, athlete) {
  if (!canvas || typeof window.qrcode !== 'function') return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#070b10');
  bg.addColorStop(0.5, '#0d1520');
  bg.addColorStop(1, '#071217');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, 160, 20, W / 2, 160, 420);
  glow.addColorStop(0, 'rgba(0, 196, 159, 0.22)');
  glow.addColorStop(1, 'rgba(0, 196, 159, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  drawQrRoundedRect(ctx, 28, 28, W - 56, H - 56, 44);
  ctx.strokeStyle = 'rgba(0, 196, 159, 0.38)';
  ctx.lineWidth = 4;
  ctx.stroke();

  const accentGrad = ctx.createLinearGradient(120, 0, W - 120, 0);
  accentGrad.addColorStop(0, 'rgba(0, 170, 173, 0)');
  accentGrad.addColorStop(0.5, '#00c49f');
  accentGrad.addColorStop(1, 'rgba(0, 170, 173, 0)');
  ctx.fillStyle = accentGrad;
  ctx.fillRect(120, 28, W - 240, 6);

  // Etiqueta superior
  drawQrRoundedRect(ctx, W / 2 - 190, 250, 380, 48, 24);
  ctx.fillStyle = 'rgba(0, 170, 173, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 196, 159, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#5eead4';
  ctx.font = '800 22px Montserrat, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CREDENCIAL DE ACCESO', W / 2, 274);

  // Contenedor blanco puro para QR de máxima legibilidad
  const qrBoxSize = 560;
  const qrBoxX = (W - qrBoxSize) / 2;
  const qrBoxY = 345;
  drawQrRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 36);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  const qr = window.qrcode(0, 'H');
  qr.addData(athlete.qrToken);
  qr.make();
  const count = qr.getModuleCount();
  const quietPad = 48;
  const cellSize = Math.floor((qrBoxSize - quietPad * 2) / count);
  const actualSize = cellSize * count;
  const offsetX = qrBoxX + Math.floor((qrBoxSize - actualSize) / 2);
  const offsetY = qrBoxY + Math.floor((qrBoxSize - actualSize) / 2);

  ctx.fillStyle = '#080b0f';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        ctx.fillRect(offsetX + c * cellSize, offsetY + r * cellSize, cellSize, cellSize);
      }
    }
  }

  // Nombre Completo (sin plan)
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px Montserrat, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  wrapQrCanvasText(ctx, (athlete.name || '').toUpperCase(), W / 2, 1020, W - 140, 56);

  // Código del Socio
  drawQrRoundedRect(ctx, W / 2 - 150, 1110, 300, 68, 18);
  ctx.fillStyle = 'rgba(0, 170, 173, 0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 196, 159, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#5eead4';
  ctx.font = '800 34px "JetBrains Mono", monospace';
  ctx.fillText(athlete.code || athlete.id, W / 2, 1145);

  // Pie legal discreto
  ctx.fillStyle = '#64748b';
  ctx.font = '600 20px Inter, sans-serif';
  ctx.fillText('PERSONAL E INTRANSFERIBLE · TUKIPAFITNESS.COM', W / 2, 1265);

  // Logotipo Tukipa Fitness
  const logo = new Image();
  logo.crossOrigin = 'anonymous';
  logo.onload = () => {
    const maxW = 340;
    const maxH = 115;
    const ratio = Math.min(maxW / logo.width, maxH / logo.height);
    const lw = logo.width * ratio;
    const lh = logo.height * ratio;
    ctx.drawImage(logo, (W - lw) / 2, 92 + (maxH - lh) / 2, lw, lh);
  };
  logo.onerror = () => {
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 48px Montserrat, sans-serif';
    ctx.fillText('TUKIPA FITNESS', W / 2, 150);
  };
  logo.src = '../assets/logo_tukipa_clean.png';
}

window.openAthleteQrModal = function (athleteId) {
  const athlete = ensureAthleteQrToken(athleteId);
  if (!athlete) return;
  activeQrCredentialData = athlete;

  const modal = document.getElementById('modalAthleteQrCard');
  const canvas = document.getElementById('qrCredentialCanvas');
  const subtitle = document.getElementById('qrModalSubtitle');
  if (!modal || !canvas) return;

  if (subtitle) {
    subtitle.textContent = `${athlete.code || athlete.id} · ${athlete.name}`;
  }

  renderAthleteQrCanvas(canvas, athlete);
  modal.classList.remove('hidden');

  const btnDownload = document.getElementById('btnDownloadQrPng');
  if (btnDownload && !btnDownload.dataset.bound) {
    btnDownload.dataset.bound = '1';
    btnDownload.addEventListener('click', () => {
      if (!activeQrCredentialData) return;
      const c = document.getElementById('qrCredentialCanvas');
      const link = document.createElement('a');
      const safeName = (activeQrCredentialData.name || 'socio').toLowerCase().replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '');
      const code = activeQrCredentialData.code || activeQrCredentialData.id;
      link.download = `credencial_tukipa_${code}_${safeName}.png`;
      link.href = c.toDataURL('image/png');
      link.click();
      if (typeof showToastNotification === 'function') {
        showToastNotification(`Credencial PNG descargada (${code}).`, '🪪');
      }
    });
  }

  const btnCopy = document.getElementById('btnCopyQrPassUrl');
  if (btnCopy && !btnCopy.dataset.bound) {
    btnCopy.dataset.bound = '1';
    btnCopy.addEventListener('click', async () => {
      if (!activeQrCredentialData) return;
      const code = activeQrCredentialData.code || activeQrCredentialData.id;
      const base = window.location.hostname.includes('tukipafitness.com')
        ? 'https://www.tukipafitness.com/pase/'
        : `${window.location.origin}${window.location.pathname.replace(/\/dashboard\/.*$/, '/pase/')}`;
      const url = `${base}?c=${encodeURIComponent(code)}&n=${encodeURIComponent(activeQrCredentialData.name)}&q=${encodeURIComponent(activeQrCredentialData.qrToken)}`;
      try {
        await navigator.clipboard.writeText(url);
      } catch (e) {
        const t = document.createElement('textarea');
        t.value = url;
        document.body.appendChild(t);
        t.select();
        document.execCommand('copy');
        document.body.removeChild(t);
      }
      if (typeof showToastNotification === 'function') {
        showToastNotification('Link del pase digital copiado al portapapeles.', '🔗');
      }
    });
  }
};
