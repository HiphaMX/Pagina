(() => {
  const API_BASE = "/api/projects/lina-y-piel";
  const TOKEN_KEY = "linaypiel_admin_token";

  const STATUS_LABELS = {
    pending: "Pendiente",
    confirmed: "Confirmada",
    completed: "Completada",
    cancelled: "Cancelada",
    no_show: "No asistió",
  };

  const loginView = document.getElementById("loginView");
  const adminShell = document.getElementById("adminShell");
  const loginForm = document.getElementById("loginForm");
  const loginError = document.getElementById("loginError");
  const logoutBtn = document.getElementById("logoutBtn");
  const toastBar = document.getElementById("toastBar");

  let toastTimer = null;

  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY) || "";
  }

  function setToken(token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  }

  function clearSession() {
    sessionStorage.removeItem(TOKEN_KEY);
  }

  function showToast(msg) {
    toastBar.textContent = msg;
    toastBar.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastBar.classList.remove("visible"), 3000);
  }

  async function apiFetch(path, options = {}) {
    const sep = path.includes("?") ? "&" : "?";
    const url = `${API_BASE}${path}${sep}_t=${Date.now()}`;
    const headers = Object.assign(
      { "X-Admin-Token": getToken() },
      options.headers || {}
    );
    const res = await fetch(url, {
      ...options,
      headers,
      cache: "no-store",
    });
    if (res.status === 401) {
      clearSession();
      showLogin();
      throw new Error("Tu sesión expiró. Vuelve a iniciar sesión.");
    }
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || "Ocurrió un error en el servidor.");
    }
    return data;
  }

  function showLogin() {
    loginView.style.display = "flex";
    adminShell.classList.remove("visible");
  }

  function showDashboard() {
    loginView.style.display = "none";
    adminShell.classList.add("visible");
    loadAllData();
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.classList.remove("error");
    const password = document.getElementById("adminPassword").value;
    try {
      const res = await fetch(`${API_BASE}/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Contraseña incorrecta");
      setToken(data.token);
      document.getElementById("adminPassword").value = "";
      showDashboard();
    } catch (err) {
      loginError.textContent = err.message;
      loginError.classList.add("error");
    }
  });

  logoutBtn.addEventListener("click", () => {
    clearSession();
    showLogin();
  });

  // Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });

  async function loadAllData() {
    await Promise.all([
      loadOverview(),
      loadAppointments(),
      loadSchedule(),
      loadBlocks(),
      loadTreatments(),
    ]);
  }

  async function loadOverview() {
    try {
      const data = await apiFetch("/admin/overview");
      document.getElementById("kpiToday").textContent = data.today;
      document.getElementById("kpiPending").textContent = data.pending;
      document.getElementById("kpiConfirmed").textContent = data.confirmed;
      document.getElementById("kpiUpcoming").textContent = data.upcoming;
    } catch (err) {
      console.error(err);
    }
  }

  async function loadAppointments() {
    const status = document.getElementById("filterStatus").value;
    const dateVal = document.getElementById("filterDate").value;
    const q = document.getElementById("filterSearch").value.trim();
    const params = new URLSearchParams();
    if (status && status !== "all") params.set("status", status);
    if (dateVal) params.set("date", dateVal);
    if (q) params.set("q", q);

    const listEl = document.getElementById("appointmentsList");
    try {
      const data = await apiFetch(`/admin/appointments?${params.toString()}`);
      const items = data.appointments || [];
      if (!items.length) {
        listEl.innerHTML =
          '<p style="color:var(--text-muted); margin:8px 0;">No hay citas con los filtros seleccionados.</p>';
        return;
      }

      listEl.innerHTML = items
        .map((a) => {
          const digits = (a.client_phone || "").replace(/\D/g, "").slice(-10);
          const waMsg = encodeURIComponent(
            `Hola ${a.client_name}, te escribe Lina Arroyo de Lina y Piel Cosmetology para confirmar tu cita de ${a.treatment_name} el ${a.appointment_date} a las ${a.start_time} hrs (Folio ${a.booking_code}). ¡Te esperamos en Solares, Zapopan!`
          );
          return `
            <div class="appt-item">
              <div>
                <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">
                  <span class="status-badge status-${a.status}">${STATUS_LABELS[a.status] || a.status}</span>
                  <strong style="font-family:monospace; color:var(--olive-dark);">${a.booking_code}</strong>
                  <span style="font-size:13px; color:var(--text-muted);">${a.appointment_date} · ${a.start_time}–${a.end_time} hrs</span>
                </div>
                <h3 style="margin:4px 0 4px; font-size:18px; color:var(--obsidian);">${a.client_name} — ${a.treatment_name}</h3>
                <p style="margin:0; font-size:13.5px; color:var(--text-muted);">
                  Tel: <strong>${a.client_phone}</strong> ${a.client_email ? `· ${a.client_email}` : ""} ${a.client_age_group ? `· ${a.client_age_group}` : ""}
                </p>
                ${a.notes ? `<p style="margin:8px 0 0; font-size:13px; background:#fff; padding:8px 12px; border-radius:8px; border:1px solid var(--border-subtle);"><strong>Nota paciente:</strong> ${a.notes}</p>` : ""}
                <div style="margin-top:10px; display:flex; gap:8px; align-items:center;">
                  <input type="text" class="form-control" style="padding:7px 10px; font-size:12.5px;" id="note-${a.id}" value="${(a.admin_notes || "").replace(/"/g, "&quot;")}" placeholder="Notas internas de cabina..." />
                  <button type="button" class="btn btn-outline btn-sm" data-save-note="${a.id}">Guardar nota</button>
                </div>
              </div>
              <div class="appt-actions">
                ${a.status !== "confirmed" ? `<button type="button" class="btn btn-olive btn-sm" data-status="${a.id}:confirmed">Confirmar</button>` : ""}
                ${a.status !== "completed" ? `<button type="button" class="btn btn-outline btn-sm" data-status="${a.id}:completed">Completada</button>` : ""}
                ${a.status !== "cancelled" ? `<button type="button" class="btn btn-outline btn-sm" style="border-color:#DC2626; color:#991B1B;" data-status="${a.id}:cancelled">Cancelar</button>` : ""}
                ${digits ? `<a href="https://wa.me/52${digits}?text=${waMsg}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">WhatsApp</a>` : ""}
              </div>
            </div>
          `;
        })
        .join("");

      listEl.querySelectorAll("[data-status]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const [id, newStatus] = btn.dataset.status.split(":");
          try {
            await apiFetch(`/admin/appointments/${id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: newStatus }),
            });
            showToast(`Cita actualizada a: ${STATUS_LABELS[newStatus]}`);
            await Promise.all([loadOverview(), loadAppointments()]);
          } catch (err) {
            showToast(err.message);
          }
        });
      });

      listEl.querySelectorAll("[data-save-note]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.saveNote;
          const noteVal = document.getElementById(`note-${id}`).value;
          try {
            await apiFetch(`/admin/appointments/${id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ admin_notes: noteVal }),
            });
            showToast("Nota interna guardada.");
          } catch (err) {
            showToast(err.message);
          }
        });
      });
    } catch (err) {
      listEl.innerHTML = `<p style="color:#991B1B;">${err.message}</p>`;
    }
  }

  async function loadSchedule() {
    const tbody = document.getElementById("scheduleTableBody");
    try {
      const data = await apiFetch("/admin/schedule");
      const rows = data.schedule || [];
      tbody.innerHTML = rows
        .map(
          (r) => `
          <tr data-day="${r.day_of_week}">
            <td><strong>${r.day_name}</strong></td>
            <td><input type="checkbox" class="sch-open" ${r.is_open ? "checked" : ""} /></td>
            <td><input type="time" class="sch-start" value="${r.open_time}" /></td>
            <td><input type="time" class="sch-end" value="${r.close_time}" /></td>
            <td>
              <input type="time" class="sch-bstart" value="${r.break_start || ""}" />
              –
              <input type="time" class="sch-bend" value="${r.break_end || ""}" />
            </td>
            <td>
              <select class="sch-interval">
                ${[15, 30, 45, 60]
                  .map(
                    (m) =>
                      `<option value="${m}" ${
                        Number(r.slot_interval_minutes) === m ? "selected" : ""
                      }>${m} min</option>`
                  )
                  .join("")}
              </select>
            </td>
          </tr>
        `
        )
        .join("");
    } catch (err) {
      console.error(err);
    }
  }

  document.getElementById("saveScheduleBtn").addEventListener("click", async () => {
    const rows = document.querySelectorAll("#scheduleTableBody tr");
    const rules = Array.from(rows).map((tr) => ({
      day_of_week: Number(tr.dataset.day),
      is_open: tr.querySelector(".sch-open").checked,
      open_time: tr.querySelector(".sch-start").value || "10:00",
      close_time: tr.querySelector(".sch-end").value || "19:00",
      break_start: tr.querySelector(".sch-bstart").value || "",
      break_end: tr.querySelector(".sch-bend").value || "",
      slot_interval_minutes: Number(tr.querySelector(".sch-interval").value || 30),
    }));
    try {
      await apiFetch("/admin/schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules }),
      });
      showToast("Horarios de cabina actualizados en vivo.");
    } catch (err) {
      showToast(err.message);
    }
  });

  async function loadBlocks() {
    const el = document.getElementById("blocksList");
    try {
      const data = await apiFetch("/admin/blocks");
      const items = data.blocks || [];
      if (!items.length) {
        el.innerHTML =
          '<p style="color:var(--text-muted); margin:0;">No hay días ni horarios bloqueados.</p>';
        return;
      }
      el.innerHTML = items
        .map(
          (b) => `
          <div class="appt-item" style="grid-template-columns:1fr auto; align-items:center;">
            <div>
              <strong>${b.block_date}</strong> ·
              ${b.start_time && b.end_time ? `${b.start_time} – ${b.end_time} hrs` : "Día completo"}
              <div style="font-size:13px; color:var(--text-muted);">${b.reason || "Bloqueo manual"}</div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-del-block="${b.id}">Quitar</button>
          </div>
        `
        )
        .join("");

      el.querySelectorAll("[data-del-block]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await apiFetch(`/admin/blocks/${btn.dataset.delBlock}`, { method: "DELETE" });
          showToast("Bloqueo eliminado.");
          loadBlocks();
        });
      });
    } catch (err) {
      console.error(err);
    }
  }

  document.getElementById("blockForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      block_date: document.getElementById("blockDate").value,
      start_time: document.getElementById("blockStart").value,
      end_time: document.getElementById("blockEnd").value,
      reason: document.getElementById("blockReason").value.trim() || "Horario bloqueado",
    };
    try {
      await apiFetch("/admin/blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      e.target.reset();
      showToast("Bloqueo agregado.");
      loadBlocks();
    } catch (err) {
      showToast(err.message);
    }
  });

  async function loadTreatments() {
    const el = document.getElementById("adminTreatmentsList");
    try {
      const data = await apiFetch("/admin/treatments");
      const items = data.treatments || [];
      el.innerHTML = items
        .map(
          (t) => `
          <div class="appt-item" style="grid-template-columns:1.5fr auto auto auto; align-items:center;">
            <div>
              <strong>${t.name}</strong>
              <div style="font-size:12.5px; color:var(--text-muted);">${t.category} · ${t.slug}</div>
            </div>
            <div style="display:flex; align-items:center; gap:6px;">
              <input type="number" min="15" max="240" step="15" class="form-control" style="width:88px; padding:7px 10px;" id="dur-${t.id}" value="${t.duration_minutes}" />
              <span style="font-size:12.5px;">min</span>
            </div>
            <label style="display:flex; align-items:center; gap:6px; font-size:13px;">
              <input type="checkbox" id="act-${t.id}" ${t.is_active ? "checked" : ""} /> Visible
            </label>
            <button type="button" class="btn btn-olive btn-sm" data-save-treat="${t.id}">Guardar</button>
          </div>
        `
        )
        .join("");

      el.querySelectorAll("[data-save-treat]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.saveTreat;
          const duration_minutes = Number(document.getElementById(`dur-${id}`).value);
          const is_active = document.getElementById(`act-${id}`).checked;
          try {
            await apiFetch(`/admin/treatments/${id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ duration_minutes, is_active }),
            });
            showToast("Tratamiento actualizado.");
          } catch (err) {
            showToast(err.message);
          }
        });
      });
    } catch (err) {
      console.error(err);
    }
  }

  document.getElementById("filterStatus").addEventListener("change", loadAppointments);
  document.getElementById("filterDate").addEventListener("change", loadAppointments);
  document.getElementById("filterSearch").addEventListener("input", () => {
    clearTimeout(window._lpSearchTimer);
    window._lpSearchTimer = setTimeout(loadAppointments, 250);
  });
  document.getElementById("refreshApptsBtn").addEventListener("click", () => {
    loadOverview();
    loadAppointments();
  });

  if (getToken()) {
    showDashboard();
  } else {
    showLogin();
  }
})();
