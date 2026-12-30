/**
 * ============================================================================
 * TUKIPA FITNESS · BACKEND GOOGLE SHEETS (APPS SCRIPT WEB APP)
 * ============================================================================
 * INSTRUCCIONES DE INSTALACIÓN (5 MINUTOS):
 * 1. Crea un Google Sheet nuevo en tu cuenta (ej. "Tukipa Fitness - Base Operativa").
 * 2. Ve al menú: Extensiones -> Apps Script.
 * 3. Borra todo lo que aparece y pega este archivo completo.
 * 4. Cambia API_TOKEN abajo si deseas tu propia clave secreta (o deja la generada).
 * 5. En el selector de función arriba, elige "setupSheets" y presiona ▶ Ejecutar
 *    (autoriza los permisos de tu cuenta Google; esto crea las 6 pestañas automáticamente).
 * 6. Haz clic en el botón azul "Implementar" -> "Nueva implementación":
 *    - Tipo: Aplicación web
 *    - Ejecutar como: Yo (tu correo)
 *    - Quién tiene acceso: Cualquier usuario
 * 7. Copia la "URL de la aplicación web" (termina en /exec) y compártela con Hipha
 *    para cargarla en Vercel (TUKIPA_SHEETS_WEBAPP_URL).
 *
 * SEGURIDAD DE INVENTARIO Y PERSONAL (OPCIÓN 1):
 * - Las pestañas "Inventario" y "Personal" SOLO las editan los dueños en Google Sheets.
 * - Recepción únicamente puede leer productos/personal autorizado y registrar ventas
 *   (register_sale), lo cual descuenta stock automáticamente y registra una fila en "Ventas".
 * ============================================================================
 */

const API_TOKEN = 'TUKIPA_SHEETS_2026_SECRET_K9X4';

const SHEET_NAMES = {
  ATHLETES: 'Socios',
  PROSPECTS: 'ClasesPrueba',
  ATTENDANCE: 'Asistencias',
  GEAR: 'Incidencias',
  INVENTORY: 'Inventario',
  STAFF: 'Personal',
  SALES: 'Ventas',
  META: '_Sistema'
};

/**
 * Ejecuta esta función UNA VEZ desde el editor de Apps Script
 * para crear todas las pestañas con sus encabezados y productos iniciales de ejemplo.
 */
function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  ensureSheet(ss, SHEET_NAMES.ATHLETES, [
    'ID', 'Codigo', 'Nombre', 'Telefono', 'Plan', 'Origen', 'FechaIngreso',
    'Inscripcion', 'InscripcionPagada', 'UltimoMesPagado', 'UltimoMonto',
    'FormaPago', 'FolioPago', 'NotasPago', 'JSON_RAW'
  ]);

  ensureSheet(ss, SHEET_NAMES.PROSPECTS, [
    'ID', 'Nombre', 'Telefono', 'Origen', 'Turno', 'Nivel', 'Estado', 'Fecha', 'JSON_RAW'
  ]);

  ensureSheet(ss, SHEET_NAMES.ATTENDANCE, [
    'Fecha', 'ClaseID', 'Horario', 'Codigo', 'Nombre', 'Plan', 'HoraEntrada', 'Tipo', 'JSON_RAW'
  ]);

  ensureSheet(ss, SHEET_NAMES.GEAR, [
    'ID', 'Equipo', 'Categoria', 'Estado', 'Notas', 'FechaReporte', 'JSON_RAW'
  ]);

  const invSheet = ensureSheet(ss, SHEET_NAMES.INVENTORY, [
    'SKU', 'Producto', 'Categoria', 'Precio', 'Stock', 'Activo'
  ]);

  // Cargar productos de ejemplo SOLO si la pestaña Inventario está vacía
  if (invSheet.getLastRow() <= 1) {
    const sampleInventory = [
      ['SUE-01', 'Electrolit 625 ml (Sabor varios)', 'Sueros', 32, 24, 'SI'],
      ['SUE-02', 'Agua Natural 1 L', 'Sueros', 20, 30, 'SI'],
      ['SUE-03', 'Bebida Isotónica / Powerade', 'Sueros', 30, 18, 'SI'],
      ['SNK-01', 'Barra de Proteína', 'Snacks', 45, 20, 'SI'],
      ['SNK-02', 'Scoop Proteína / Shake', 'Snacks', 55, 15, 'SI'],
      ['SNK-03', 'Pre-Entreno (Porción)', 'Snacks', 35, 20, 'SI'],
      ['MRC-01', 'Playera Oficial Tukipa Fitness', 'Merch', 350, 12, 'SI'],
      ['MRC-02', 'Termo / Shaker Tukipa', 'Merch', 220, 10, 'SI'],
      ['MRC-03', 'Muñequeras / Calleras Tukipa', 'Merch', 280, 8, 'SI']
    ];
    invSheet.getRange(2, 1, sampleInventory.length, 6).setValues(sampleInventory);
  }

  const staffSheet = ensureSheet(ss, SHEET_NAMES.STAFF, [
    'Nombre', 'Rol', 'Activo'
  ]);
  if (staffSheet.getLastRow() <= 1) {
    staffSheet.getRange(2, 1, 1, 3).setValues([
      ['Abel Medina Hernández', 'Dirección / Recepción', 'SI']
    ]);
  }

  ensureSheet(ss, SHEET_NAMES.SALES, [
    'Folio', 'FechaHora', 'Cliente', 'TipoCliente', 'DetalleProductos',
    'TotalMXN', 'MetodoPago', 'Notas', 'JSON_RAW'
  ]);

  const metaSheet = ensureSheet(ss, SHEET_NAMES.META, ['Clave', 'Valor']);
  metaSheet.hideSheet();

  SpreadsheetApp.flush();
}

function ensureSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#0f172a')
      .setFontColor('#00c49f');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function validateToken(token) {
  return token && String(token).trim() === API_TOKEN;
}

/**
 * GET: Retorna el estado completo del Box Manager + Inventario (solo lectura) + Ventas
 */
function doGet(e) {
  const token = (e && e.parameter && e.parameter.token) ? e.parameter.token : '';
  if (!validateToken(token)) {
    return jsonResponse({ ok: false, error: 'Unauthorized' });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  // Asegurar pestañas mínimas si aún no se ejecutó setupSheets
  if (!ss.getSheetByName(SHEET_NAMES.INVENTORY)) {
    setupSheets();
  }

  return jsonResponse({
    ok: true,
    syncedAt: new Date().toISOString(),
    athletes: readJsonRows(ss, SHEET_NAMES.ATHLETES, 15),
    prospects: readJsonRows(ss, SHEET_NAMES.PROSPECTS, 9),
    attendance: readMetaJson(ss, 'attendance_current', []),
    attendanceLogs: readMetaJson(ss, 'attendance_logs', []),
    gear: readJsonRows(ss, SHEET_NAMES.GEAR, 7),
    inventory: readInventory(ss),
    staff: readStaff(ss),
    sales: readSales(ss)
  });
}

/**
 * POST:
 *  - action: "sync_state"    -> Guarda Socios, ClasesPrueba, Asistencias, Incidencias (NO toca Inventario)
 *  - action: "register_sale" -> Valida stock, descuenta en Inventario y agrega fila en Ventas
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    if (!validateToken(body.token)) {
      return jsonResponse({ ok: false, error: 'Unauthorized' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss.getSheetByName(SHEET_NAMES.INVENTORY)) {
      setupSheets();
    }

    const action = body.action || 'sync_state';

    if (action === 'sync_state') {
      if (Array.isArray(body.athletes)) {
        writeAthletes(ss, body.athletes);
      }
      if (Array.isArray(body.prospects)) {
        writeProspects(ss, body.prospects);
      }
      if (Array.isArray(body.gear)) {
        writeGear(ss, body.gear);
      }
      if (Array.isArray(body.attendance)) {
        writeMetaJson(ss, 'attendance_current', body.attendance);
      }
      if (Array.isArray(body.attendanceLogs)) {
        writeMetaJson(ss, 'attendance_logs', body.attendanceLogs);
        writeAttendanceLogsSheet(ss, body.attendanceLogs);
      }
      SpreadsheetApp.flush();
      return jsonResponse({
        ok: true,
        action: 'sync_state',
        syncedAt: new Date().toISOString()
      });
    }

    if (action === 'register_sale') {
      return handleRegisterSale(ss, body.sale || {});
    }

    return jsonResponse({ ok: false, error: 'Acción no permitida' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function handleRegisterSale(ss, sale) {
  const items = Array.isArray(sale.items) ? sale.items : [];
  if (!items.length) {
    return jsonResponse({ ok: false, error: 'El carrito de venta está vacío.' });
  }

  const invSheet = ss.getSheetByName(SHEET_NAMES.INVENTORY);
  const lastRow = invSheet.getLastRow();
  if (lastRow <= 1) {
    return jsonResponse({ ok: false, error: 'No hay productos en Inventario.' });
  }

  const invValues = invSheet.getRange(2, 1, lastRow - 1, 6).getValues();
  const skuMap = {};
  for (let i = 0; i < invValues.length; i++) {
    const sku = String(invValues[i][0] || '').trim();
    if (sku) {
      skuMap[sku] = {
        rowIndex: i + 2,
        sku: sku,
        name: String(invValues[i][1] || ''),
        category: String(invValues[i][2] || 'General'),
        price: Number(invValues[i][3] || 0),
        stock: Number(invValues[i][4] || 0),
        active: String(invValues[i][5] || 'SI').toUpperCase() !== 'NO'
      };
    }
  }

  let computedTotal = 0;
  const resolvedItems = [];

  // 1. Validar existencias antes de descontar
  for (let j = 0; j < items.length; j++) {
    const reqSku = String(items[j].sku || '').trim();
    const reqQty = Math.max(1, parseInt(items[j].qty, 10) || 1);
    const prod = skuMap[reqSku];
    if (!prod || !prod.active) {
      return jsonResponse({ ok: false, error: 'Producto no disponible: ' + reqSku });
    }
    if (prod.stock < reqQty) {
      return jsonResponse({
        ok: false,
        error: 'Stock insuficiente para ' + prod.name + ' (disponible: ' + prod.stock + ').'
      });
    }
    const subtotal = prod.price * reqQty;
    computedTotal += subtotal;
    resolvedItems.push({
      sku: prod.sku,
      name: prod.name,
      category: prod.category,
      price: prod.price,
      qty: reqQty,
      subtotal: subtotal,
      rowIndex: prod.rowIndex,
      newStock: prod.stock - reqQty
    });
  }

  // 2. Descontar stock en la pestaña Inventario (solo columna Stock = col 5)
  for (let k = 0; k < resolvedItems.length; k++) {
    invSheet.getRange(resolvedItems[k].rowIndex, 5).setValue(resolvedItems[k].newStock);
  }

  // 3. Registrar venta en la pestaña Ventas
  const salesSheet = ss.getSheetByName(SHEET_NAMES.SALES);
  const nowIso = new Date().toISOString();
  const folio = sale.folio || ('POS-' + Utilities.formatDate(new Date(), 'America/Mexico_City', 'yyMMdd-HHmmss'));
  const buyerName = String(sale.buyerName || 'Público General').trim();
  const buyerType = String(sale.buyerType || 'publico').trim();
  const paymentMethod = String(sale.paymentMethod || 'Efectivo').trim();
  const notes = String(sale.notes || '').trim();
  const detailText = resolvedItems.map(function(it) {
    return it.qty + 'x ' + it.name + ' ($' + it.subtotal + ')';
  }).join(' · ');

  const saleRecord = {
    folio: folio,
    createdAt: nowIso,
    buyerName: buyerName,
    buyerType: buyerType,
    paymentMethod: paymentMethod,
    notes: notes,
    total: computedTotal,
    items: resolvedItems.map(function(it) {
      return { sku: it.sku, name: it.name, category: it.category, price: it.price, qty: it.qty, subtotal: it.subtotal };
    })
  };

  salesSheet.appendRow([
    folio,
    Utilities.formatDate(new Date(), 'America/Mexico_City', 'yyyy-MM-dd HH:mm:ss'),
    buyerName,
    buyerType === 'socio' ? 'Socio Activo' : 'Público General',
    detailText,
    computedTotal,
    paymentMethod,
    notes,
    JSON.stringify(saleRecord)
  ]);

  SpreadsheetApp.flush();

  return jsonResponse({
    ok: true,
    action: 'register_sale',
    sale: saleRecord,
    inventory: readInventory(ss),
    sales: readSales(ss)
  });
}

function readInventory(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.INVENTORY);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues();
  const result = [];
  for (let i = 0; i < rows.length; i++) {
    const sku = String(rows[i][0] || '').trim();
    const name = String(rows[i][1] || '').trim();
    const active = String(rows[i][5] || 'SI').trim().toUpperCase();
    if (!sku || !name || active === 'NO') continue;
    result.push({
      sku: sku,
      name: name,
      category: String(rows[i][2] || 'General').trim(),
      price: Number(rows[i][3] || 0),
      stock: Number(rows[i][4] || 0)
    });
  }
  return result;
}

function readStaff(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.STAFF);
  if (!sheet || sheet.getLastRow() <= 1) {
    return [{ name: 'Abel Medina Hernández', role: 'Dirección / Recepción' }];
  }
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();
  const list = [];
  for (let i = 0; i < rows.length; i++) {
    const name = String(rows[i][0] || '').trim();
    const role = String(rows[i][1] || 'Recepción').trim();
    const active = String(rows[i][2] || 'SI').trim().toUpperCase();
    if (!name || active === 'NO') continue;
    list.push({ name: name, role: role });
  }
  return list.length ? list : [{ name: 'Abel Medina Hernández', role: 'Dirección / Recepción' }];
}

function readSales(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.SALES);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 9).getValues();
  const list = [];
  for (let i = rows.length - 1; i >= 0 && list.length < 150; i--) {
    const raw = rows[i][8];
    if (raw) {
      try {
        list.push(JSON.parse(raw));
        continue;
      } catch (e) {}
    }
    if (rows[i][0]) {
      list.push({
        folio: String(rows[i][0]),
        createdAt: String(rows[i][1]),
        buyerName: String(rows[i][2] || 'Público General'),
        buyerType: String(rows[i][3] || 'publico'),
        detail: String(rows[i][4] || ''),
        total: Number(rows[i][5] || 0),
        paymentMethod: String(rows[i][6] || 'Efectivo'),
        notes: String(rows[i][7] || ''),
        items: []
      });
    }
  }
  return list;
}

function readJsonRows(ss, sheetName, jsonColIndex) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const vals = sheet.getRange(2, jsonColIndex, sheet.getLastRow() - 1, 1).getValues();
  const out = [];
  for (let i = 0; i < vals.length; i++) {
    if (vals[i][0]) {
      try {
        out.push(JSON.parse(vals[i][0]));
      } catch (e) {}
    }
  }
  return out;
}

function writeAthletes(ss, athletes) {
  const sheet = ss.getSheetByName(SHEET_NAMES.ATHLETES);
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 15).clearContent();
  }
  if (!athletes.length) return;
  const rows = athletes.map(function(a) {
    return [
      a.id || '', a.code || '', a.name || '', a.phone || '', a.plan || '',
      a.origin || '', a.joinDate || '', a.enrollmentFee !== undefined ? a.enrollmentFee : 400,
      a.enrollmentPaid ? 'SI' : 'NO', a.lastPaidMonth || '', a.lastAmountPaid || 0,
      a.paymentMethod || '', a.lastPaymentRef || '', a.lastPaymentNotes || '',
      JSON.stringify(a)
    ];
  });
  sheet.getRange(2, 1, rows.length, 15).setValues(rows);
}

function writeProspects(ss, prospects) {
  const sheet = ss.getSheetByName(SHEET_NAMES.PROSPECTS);
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 9).clearContent();
  }
  if (!prospects.length) return;
  const rows = prospects.map(function(p) {
    return [
      p.id || '', p.name || '', p.phone || '', p.origin || '', p.shift || '',
      p.exp || '', p.status || '', p.date || '', JSON.stringify(p)
    ];
  });
  sheet.getRange(2, 1, rows.length, 9).setValues(rows);
}

function writeGear(ss, gear) {
  const sheet = ss.getSheetByName(SHEET_NAMES.GEAR);
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).clearContent();
  }
  if (!gear.length) return;
  const rows = gear.map(function(g) {
    return [
      g.id || '', g.item || g.name || '', g.category || '', g.status || '',
      g.notes || '', g.date || '', JSON.stringify(g)
    ];
  });
  sheet.getRange(2, 1, rows.length, 7).setValues(rows);
}

function writeAttendanceLogsSheet(ss, logs) {
  const sheet = ss.getSheetByName(SHEET_NAMES.ATTENDANCE);
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 9).clearContent();
  }
  if (!logs.length) return;
  const recent = logs.slice(-500);
  const rows = recent.map(function(l) {
    return [
      l.date || '', l.classId || '', l.classLabel || '', l.code || '',
      l.name || '', l.plan || '', l.time || '', l.type || 'socio', JSON.stringify(l)
    ];
  });
  sheet.getRange(2, 1, rows.length, 9).setValues(rows);
}

function readMetaJson(ss, key, fallback) {
  const sheet = ss.getSheetByName(SHEET_NAMES.META);
  if (!sheet || sheet.getLastRow() <= 1) return fallback;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === key && rows[i][1]) {
      try { return JSON.parse(rows[i][1]); } catch (e) { return fallback; }
    }
  }
  return fallback;
}

function writeMetaJson(ss, key, value) {
  const sheet = ss.getSheetByName(SHEET_NAMES.META);
  const serialized = JSON.stringify(value);
  if (sheet.getLastRow() > 1) {
    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === key) {
        sheet.getRange(i + 2, 2).setValue(serialized);
        return;
      }
    }
  }
  sheet.appendRow([key, serialized]);
}
