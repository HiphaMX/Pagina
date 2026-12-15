(() => {
  const IS_FILE_PROTOCOL = window.location.protocol === "file:";
  const API_BASE = "/api/projects/lina-y-piel";
  const WHATSAPP_NUMBER = "523312438443";

  const section = document.getElementById("agendar");
  const form = document.getElementById("treatmentBookingForm");
  if (!section || !form) return;

  const treatmentSlug = section.dataset.treatmentSlug || "";
  const treatmentName = section.dataset.treatmentName || "";
  const specificSelect = document.getElementById("bookingSpecificService");
  const dateInput = document.getElementById("bookingDate");
  const slotsContainer = document.getElementById("slotsContainer");
  const errorEl = document.getElementById("bookingError");
  const confirmEl = document.getElementById("bookingConfirmation");
  const submitBtn = document.getElementById("bookingSubmitBtn");
  const newBookingBtn = document.getElementById("newBookingBtn");

  let selectedSlot = null;

  function setMinDate() {
    if (!dateInput) return;
    let minStr = "";
    if (window.LinaYPielBookingRules && window.LinaYPielBookingRules.earliestISO) {
      minStr = window.LinaYPielBookingRules.earliestISO;
    } else {
      const d = new Date();
      d.setDate(d.getDate() + 2);
      if (d.getDay() === 0) d.setDate(d.getDate() + 1);
      minStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    dateInput.min = minStr;
    if (!dateInput.value || dateInput.value < minStr) {
      dateInput.value = minStr;
      dateInput.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  function showError(msg) {
    if (!errorEl) return;
    errorEl.textContent = msg;
    errorEl.classList.add("error");
  }

  function hideError() {
    if (!errorEl) return;
    errorEl.textContent = "";
    errorEl.classList.remove("error");
  }

  function renderSlots(slots) {
    slotsContainer.innerHTML = `<div class="slots-grid">${slots
      .map(
        (s) =>
          `<button type="button" class="slot-chip" data-start="${s.start_time}" data-end="${s.end_time}">${s.start_time}</button>`
      )
      .join("")}</div>`;

    slotsContainer.querySelectorAll(".slot-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        slotsContainer
          .querySelectorAll(".slot-chip")
          .forEach((c) => c.classList.remove("selected"));
        chip.classList.add("selected");
        selectedSlot = {
          start_time: chip.dataset.start,
          end_time: chip.dataset.end,
        };
        hideError();
      });
    });
  }

  async function loadAvailability() {
    if (!slotsContainer || !dateInput || !dateInput.value) return;
    selectedSlot = null;
    slotsContainer.innerHTML =
      '<div class="slots-empty">Consultando horarios disponibles...</div>';

    if (IS_FILE_PROTOCOL) {
      const sample = ["10:00", "11:00", "12:00", "13:00", "16:00", "17:00", "18:00"].map(
        (t) => ({ start_time: t, end_time: t })
      );
      renderSlots(sample);
      return;
    }

    try {
      const url = `${API_BASE}/availability?date=${encodeURIComponent(
        dateInput.value
      )}&treatment_slug=${encodeURIComponent(treatmentSlug)}&_t=${Date.now()}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error("Error consultando disponibilidad");
      const data = await res.json();

      if (!data.is_open) {
        slotsContainer.innerHTML = `<div class="slots-empty">${
          data.reason || "La cabina no tiene servicio este día."
        } Por favor selecciona otra fecha.</div>`;
        return;
      }

      const slots = data.slots || [];
      if (!slots.length) {
        slotsContainer.innerHTML =
          '<div class="slots-empty">No quedan espacios disponibles para esta fecha. Prueba seleccionando otro día o escríbenos por WhatsApp.</div>';
        return;
      }

      renderSlots(slots);
    } catch (err) {
      console.error(err);
      slotsContainer.innerHTML =
        '<div class="slots-empty">No fue posible consultar los horarios. Intenta nuevamente.</div>';
    }
  }

  // Botones "Agendar este protocolo" dentro de la misma página
  document.querySelectorAll("[data-select-proto]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const proto = btn.dataset.selectProto || "";
      if (specificSelect) {
        specificSelect.value = proto;
      }
      section.scrollIntoView({ behavior: "smooth" });
    });
  });

  if (dateInput) dateInput.addEventListener("change", loadAvailability);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideError();

    if (!selectedSlot) {
      showError("Por favor selecciona un horario disponible antes de confirmar tu cita.");
      return;
    }

    const payload = {
      treatment_slug: treatmentSlug,
      specific_service: specificSelect ? specificSelect.value : "",
      appointment_date: dateInput.value,
      start_time: selectedSlot.start_time,
      client_name: document.getElementById("clientName").value.trim(),
      client_phone: document.getElementById("clientPhone").value.trim(),
      client_email: "",
      client_age_group: "",
      notes: document.getElementById("clientNotes").value.trim(),
      honeypot: document.getElementById("hpField").value,
    };

    if (!payload.client_name || !payload.client_phone) {
      showError("Por favor ingresa tu nombre completo y tu número de WhatsApp.");
      return;
    }

    if (IS_FILE_PROTOCOL) {
      const label = payload.specific_service
        ? `${payload.specific_service} (${treatmentName})`
        : treatmentName;
      const waText = encodeURIComponent(
        `Hola Lina, quiero agendar una cita en Lina y Piel:\n• Tratamiento: ${label}\n• Fecha: ${payload.appointment_date} a las ${payload.start_time} hrs\n• Nombre: ${payload.client_name}`
      );
      window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${waText}`, "_blank");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Registrando cita...";

    try {
      const res = await fetch(`${API_BASE}/appointments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "No se pudo agendar tu cita.");

      const appt = data.appointment;
      form.style.display = "none";
      document.getElementById("confirmCode").textContent = appt.booking_code;
      document.getElementById("confirmSummary").innerHTML = `
        <strong>${appt.treatment_name}</strong><br>
        ${appt.appointment_date} · ${appt.start_time} – ${appt.end_time} hrs (${appt.duration_minutes} min)<br>
        Paciente: ${appt.client_name}
      `;
      const waText = encodeURIComponent(
        `Hola Lina, acabo de solicitar mi cita en Lina y Piel:\n• Folio: ${appt.booking_code}\n• Tratamiento: ${appt.treatment_name}\n• Fecha: ${appt.appointment_date} a las ${appt.start_time} hrs\n• Nombre: ${appt.client_name}`
      );
      document.getElementById(
        "confirmWaBtn"
      ).href = `https://wa.me/${WHATSAPP_NUMBER}?text=${waText}`;
      confirmEl.classList.add("visible");
    } catch (err) {
      showError(err.message);
      loadAvailability();
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Solicitar mi cita";
    }
  });

  if (newBookingBtn) {
    newBookingBtn.addEventListener("click", () => {
      form.reset();
      setMinDate();
      form.style.display = "block";
      confirmEl.classList.remove("visible");
      loadAvailability();
    });
  }

  setMinDate();
  loadAvailability();
})();
