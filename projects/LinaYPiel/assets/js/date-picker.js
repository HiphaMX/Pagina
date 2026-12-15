(() => {
  const IS_FILE_PROTOCOL = window.location.protocol === "file:";
  const API_BASE = "/api/projects/lina-y-piel";

  const MONTHS = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
  ];
  const WEEKDAYS_SHORT = ["L", "M", "M", "J", "V", "S", "D"];
  const WEEKDAYS_FULL = [
    "Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado",
  ];

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function toISO(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function parseISO(str) {
    if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return new Date();
    const [y, m, d] = str.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function formatDisplay(iso) {
    const d = parseISO(iso);
    const wd = WEEKDAYS_FULL[d.getDay()];
    const mon = MONTHS[d.getMonth()].toLowerCase();
    return `${wd}, ${d.getDate()} de ${mon} de ${d.getFullYear()}`;
  }

  // Convierte JS getDay() (0=Dom..6=Sab) a Python weekday (0=Lun..6=Dom)
  function jsDayToPyWeekday(jsDay) {
    return (jsDay + 6) % 7;
  }

  function computeLocalEarliest(closedPyWeekdays) {
    const closedSet = new Set(closedPyWeekdays);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const cursor = new Date(today);
    cursor.setDate(cursor.getDate() + 1);
    let skippedBusinessDays = 0;

    for (let i = 0; i < 90; i++) {
      const pyWd = jsDayToPyWeekday(cursor.getDay());
      if (!closedSet.has(pyWd)) {
        if (skippedBusinessDays < 1) {
          skippedBusinessDays += 1;
        } else {
          return toISO(cursor);
        }
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    const fallback = new Date(today);
    fallback.setDate(fallback.getDate() + 2);
    return toISO(fallback);
  }

  // Estado dinámico sincronizado con el horario real del backend
  const scheduleState = {
    closedPyWeekdays: [6], // Default: Domingo cerrado (6 en Python)
    earliestISO: computeLocalEarliest([6]),
  };

  window.LinaYPielBookingRules = scheduleState;

  async function fetchScheduleRules() {
    if (IS_FILE_PROTOCOL) return scheduleState;
    try {
      const res = await fetch(`${API_BASE}/schedule?_t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) return scheduleState;
      const data = await res.json();
      if (Array.isArray(data.closed_weekdays)) {
        scheduleState.closedPyWeekdays = data.closed_weekdays;
      }
      if (data.earliest_bookable_date) {
        scheduleState.earliestISO = data.earliest_bookable_date;
      } else {
        scheduleState.earliestISO = computeLocalEarliest(scheduleState.closedPyWeekdays);
      }
    } catch (err) {
      console.warn("Usando reglas locales de horario:", err);
    }
    return scheduleState;
  }

  function enhanceDateInput(input) {
    if (!input || input.dataset.lpPickerInit) return;
    input.dataset.lpPickerInit = "1";

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayISO = toISO(today);

    function applyMinAndDefault(triggerDispatch) {
      const minISO = scheduleState.earliestISO;
      input.min = minISO;
      if (!input.value || input.value < minISO) {
        input.value = minISO;
        if (triggerDispatch) {
          input.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
      const lbl = wrapper.querySelector(".lp-date-label");
      if (lbl) lbl.textContent = formatDisplay(input.value);
    }

    const wrapper = document.createElement("div");
    wrapper.className = "lp-datepicker";
    input.parentNode.insertBefore(wrapper, input);
    wrapper.appendChild(input);
    input.classList.add("lp-date-native-hidden");
    input.setAttribute("tabindex", "-1");

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "lp-date-trigger";
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-expanded", "false");
    trigger.innerHTML = `
      <span class="lp-date-label"></span>
      <svg class="lp-date-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
        <path d="M16 2.5v4M8 2.5v4M3 10h18" />
      </svg>
    `;
    wrapper.appendChild(trigger);

    const popover = document.createElement("div");
    popover.className = "lp-calendar-popover";
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-label", "Selector de fecha");
    wrapper.appendChild(popover);

    applyMinAndDefault(false);

    let viewDate = parseISO(input.value);
    viewDate.setDate(1);

    function renderCalendar() {
      const year = viewDate.getFullYear();
      const month = viewDate.getMonth();
      const selectedISO = input.value;
      const minISO = scheduleState.earliestISO;
      const closedSet = new Set(scheduleState.closedPyWeekdays);

      const firstDay = new Date(year, month, 1);
      const startOffset = (firstDay.getDay() + 6) % 7;
      const daysInMonth = new Date(year, month + 1, 0).getDate();

      let cellsHtml = "";
      for (let i = 0; i < startOffset; i++) {
        cellsHtml += '<span class="lp-cal-empty"></span>';
      }

      for (let day = 1; day <= daysInMonth; day++) {
        const cellDate = new Date(year, month, day);
        const iso = toISO(cellDate);
        const pyWd = jsDayToPyWeekday(cellDate.getDay());
        const isClosedDay = closedSet.has(pyWd);
        const isTooSoon = iso < minISO;
        const isSelected = iso === selectedISO;
        const isToday = iso === todayISO;
        const disabled = isTooSoon || isClosedDay;

        const classes = ["lp-cal-day"];
        if (isSelected) classes.push("selected");
        if (isToday) classes.push("today");

        cellsHtml += `<button type="button" class="${classes.join(" ")}" data-iso="${iso}" ${
          disabled ? "disabled" : ""
        }>${day}</button>`;
      }

      const minDateObj = parseISO(minISO);
      const prevDisabled =
        year < minDateObj.getFullYear() ||
        (year === minDateObj.getFullYear() && month <= minDateObj.getMonth());

      popover.innerHTML = `
        <div class="lp-cal-header">
          <button type="button" class="lp-cal-nav" data-dir="-1" aria-label="Mes anterior" ${
            prevDisabled ? "disabled" : ""
          }>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
          <span class="lp-cal-month">${MONTHS[month]} ${year}</span>
          <button type="button" class="lp-cal-nav" data-dir="1" aria-label="Mes siguiente">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
          </button>
        </div>
        <div class="lp-cal-weekdays">
          ${WEEKDAYS_SHORT.map((w) => `<span>${w}</span>`).join("")}
        </div>
        <div class="lp-cal-grid">
          ${cellsHtml}
        </div>
        <div class="lp-cal-footer">
          <span class="lp-cal-hint">Mín. 2 días hábiles de anticipación</span>
          <button type="button" class="lp-cal-today-btn">Próxima fecha</button>
        </div>
      `;

      popover.querySelectorAll(".lp-cal-nav").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          viewDate.setMonth(viewDate.getMonth() + Number(btn.dataset.dir));
          renderCalendar();
        });
      });

      popover.querySelectorAll(".lp-cal-day:not([disabled])").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          input.value = btn.dataset.iso;
          trigger.querySelector(".lp-date-label").textContent = formatDisplay(input.value);
          closePopover();
          input.dispatchEvent(new Event("change", { bubbles: true }));
        });
      });

      const nextAvailBtn = popover.querySelector(".lp-cal-today-btn");
      if (nextAvailBtn) {
        nextAvailBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          input.value = scheduleState.earliestISO;
          const d = parseISO(input.value);
          viewDate = new Date(d.getFullYear(), d.getMonth(), 1);
          trigger.querySelector(".lp-date-label").textContent = formatDisplay(input.value);
          closePopover();
          input.dispatchEvent(new Event("change", { bubbles: true }));
        });
      }
    }

    function openPopover() {
      viewDate = parseISO(input.value);
      viewDate.setDate(1);
      renderCalendar();
      popover.classList.add("open");
      trigger.setAttribute("aria-expanded", "true");
    }

    function closePopover() {
      popover.classList.remove("open");
      trigger.setAttribute("aria-expanded", "false");
    }

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      if (popover.classList.contains("open")) {
        closePopover();
      } else {
        openPopover();
      }
    });

    document.addEventListener("click", (e) => {
      if (!wrapper.contains(e.target)) closePopover();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closePopover();
    });

    input.addEventListener("change", () => {
      if (input.value && input.value < scheduleState.earliestISO) {
        input.value = scheduleState.earliestISO;
      }
      trigger.querySelector(".lp-date-label").textContent = formatDisplay(input.value);
    });

    // Actualizar en cuanto lleguen las reglas reales de horario desde la DB
    fetchScheduleRules().then(() => {
      applyMinAndDefault(true);
      if (popover.classList.contains("open")) renderCalendar();
    });
  }

  function initAll() {
    document.querySelectorAll('input[type="date"]#bookingDate').forEach(enhanceDateInput);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
