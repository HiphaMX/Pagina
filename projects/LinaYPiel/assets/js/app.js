(() => {
  const IS_FILE_PROTOCOL = window.location.protocol === "file:";
  const API_BASE = "/api/projects/lina-y-piel";
  const WHATSAPP_NUMBER = "523312438443";

  const CATEGORY_LABELS = {
    facial: "Facial",
    corporal: "Corporal",
    laser: "Depilación Láser",
  };

  const UNIVERSE_NOTES = {
    facial:
      "<strong>Menú de Tratamientos Faciales:</strong> Tratamientos especializados para el cuidado, hidratación, renovación y rejuvenecimiento de tu piel. Haz clic en cualquier protocolo para agendarlo directamente.",
    corporal:
      "<strong>Tratamientos Corporales:</strong> Protocolos especializados para moldear, reafirmar, hidratar y mejorar la apariencia de tu piel. Cada tratamiento se personaliza según tus necesidades y objetivos.",
    laser:
      "<strong>Depilación Láser Diodo:</strong> Protocolos personalizados por zona con enfriamiento integrado para una experiencia segura, progresiva y confortable.",
    todos:
      "<strong>Menú Completo Lina y Piel:</strong> Cada piel y cuerpo son diferentes. Explora nuestras líneas faciales, corporales y de depilación láser y selecciona el protocolo que te interesa agendar.",
  };

  const FALLBACK_TREATMENTS = [
    {
      slug: "limpiezas-faciales",
      name: "Limpiezas Faciales",
      category: "facial",
      short_description: "Higiene cutánea profesional personalizada según las necesidades de tu piel: oxigenante, hidratante, acné, antimanchas o reafirmante.",
      full_description: "Cada piel es diferente. Iniciamos con diagnóstico de tu biotipo para elegir la limpieza facial ideal, desobstruyendo poros sin trauma, equilibrando el sebo y devolviendo luminosidad real con dermocosmética clínica.",
      benefits: [
        "Limpieza facial",
        "Limpieza facial oxigenante",
        "Limpieza facial hidratante",
        "Limpieza facial para piel con acné",
        "Limpieza facial antimanchas",
        "Limpieza facial reafirmante",
      ],
      ideal_for: "Todo tipo de piel · Mantenimiento mensual · Primera visita",
      technology: "Higiene enzimática, extracción sin trauma, alta frecuencia y activos clínicos",
      duration_minutes: 60,
      sessions_recommended: "1 sesión cada 28 a 35 días",
      image_url: "assets/img/tratamientos/limpiezas-faciales.jpg",
    },
    {
      slug: "hidratacion-cuidado-especializado",
      name: "Hidratación y Cuidado",
      category: "facial",
      short_description: "Protocolos intensivos de hidratación, oxigenoterapia facial Beoxy y contorno de ojos para revitalizar y descansar tu rostro.",
      full_description: "Tratamientos diseñados para restaurar la barrera hidrolipídica, infundir oxígeno puro y descongestionar el contorno ocular, logrando una piel luminosa, elástica y con efecto buena cara inmediato.",
      benefits: [
        "Hidratación facial",
        "Hidratación intensiva PLUS",
        "Oxigenoterapia facial",
        "Tratamiento de contorno de ojos: hidratación y bolsas",
      ],
      ideal_for: "Piel deshidratada, apagada, estresada o previa a eventos",
      technology: "Sistema Beoxy de Oxigenoterapia Pura, fototerapia LED y activos hidratantes",
      duration_minutes: 60,
      sessions_recommended: "Sesión única para glow inmediato o plan mensual",
      image_url: "assets/img/tratamientos/hidratacion-cuidado-especializado.jpg",
    },
    {
      slug: "rejuvenecimiento-reafirmacion",
      name: "Rejuvenecimiento y Reafirmación",
      category: "facial",
      short_description: "Aparatología de vanguardia (HIFU, Lifting facial, Hollywood Peel, IPL y Radiofrecuencia Fraccionada) para firmeza, tono y luminosidad.",
      full_description: "Soluciones no invasivas de alto desempeño para estimular colágeno profundo, tensar el óvalo facial, unificar el tono y rejuvenecer rostro, cuello y escote sin tiempos largos de recuperación.",
      benefits: [
        "HIFU facial",
        "Lifting facial",
        "Hollywood Peel",
        "Reafirmación con IPL y radiofrecuencia fraccionada",
        "Fotorejuvenecimiento con IPL",
        "Rejuvenecimiento de cuello y escote",
      ],
      ideal_for: "Anti-edad, firmeza, luminosidad y preparación para eventos",
      technology: "HIFU facial, IPL, Radiofrecuencia Fraccionada y Láser Carbón Activado",
      duration_minutes: 60,
      sessions_recommended: "Según protocolo elegido y valoración en cabina",
      image_url: "assets/img/tratamientos/rejuvenecimiento-reafirmacion.jpg",
    },
    {
      slug: "microneedling-bioestimulacion",
      name: "Microneedling y Bioestimulación",
      category: "facial",
      short_description: "Inducción de colágeno con activos de última generación: PDRN de salmón, exosomas, péptidos de cobre, hidratantes y despigmentantes.",
      full_description: "Bioestimulación cutánea controlada que potencia la autorreparación celular e infunde cócteles biotecnológicos estériles para transformar densidad, poros, manchas, cicatrices y firmeza.",
      benefits: [
        "Microneedling hidratante",
        "Microneedling antimanchas",
        "Microneedling reafirmante",
        "Microneedling con PDRN de salmón",
        "Microneedling con exosomas",
        "Microneedling con péptidos de cobre",
      ],
      ideal_for: "Regeneración profunda, marcas de acné, manchas y prevención anti-edad",
      technology: "Dermapen de precisión con PDRN de salmón, Exosomas y Péptidos de cobre",
      duration_minutes: 60,
      sessions_recommended: "Plan de 3 a 6 sesiones cada 3 a 4 semanas",
      image_url: "assets/img/tratamientos/microneedling-bioestimulacion.jpg",
    },
    {
      slug: "peelings-renovacion-cutanea",
      name: "Peelings y Renovación Cutánea",
      category: "facial",
      short_description: "Renovación celular inteligente con BioRePeel y peeling antimanchas para una piel más uniforme, lisa y luminosa.",
      full_description: "Exfoliación química bioestimulante controlada que renueva las capas superficiales de la piel, mejora manchas, textura irregular y luminosidad con protocolos seguros y cuidadosos.",
      benefits: ["BioRePeel", "Peeling antimanchas"],
      ideal_for: "Manchas, textura opaca, poros dilatados y renovación celular",
      technology: "BioRePeel bifásico y ácidos dermocosméticos despigmentantes",
      duration_minutes: 45,
      sessions_recommended: "Serie de 3 a 4 sesiones según valoración",
      image_url: "assets/img/tratamientos/peelings-renovacion-cutanea.jpg",
    },
    {
      slug: "necesidades-especificas-faciales",
      name: "Tratamientos para Necesidades Específicas",
      category: "facial",
      short_description: "Protocolos enfocados en acné y sus secuelas, manchas, textura, poros dilatados y terapia LED facial.",
      full_description: "Abordaje empático y clínico para condiciones puntuales de la piel en adolescentes y adultos, combinando activos específicos, aparatología calmante y acompañamiento continuo.",
      benefits: [
        "Tratamientos para acné y sus secuelas",
        "Tratamientos faciales antimanchas",
        "Tratamiento de textura y poros",
        "Terapia LED facial",
      ],
      ideal_for: "Pieles con acné, manchas, poros dilatados o textura irregular",
      technology: "Activos seboreguladores/despigmentantes y Terapia LED profesional",
      duration_minutes: 60,
      sessions_recommended: "Plan personalizado cada 15 a 21 días",
      image_url: "assets/img/tratamientos/necesidades-especificas-faciales.jpg",
    },
    {
      slug: "tratamientos-especializados-faciales",
      name: "Tratamientos Especializados",
      category: "facial",
      short_description: "Eliminación progresiva de tatuaje en cejas con láser cuatridiodo y tratamientos capilares especializados.",
      full_description: "Procedimientos técnicos de alta precisión para corregir o borrar pigmentos en cejas respetando el vello natural, así como protocolos capilares para fortalecer y revitalizar el cuero cabelludo.",
      benefits: ["Eliminación de tatuaje de cejas", "Tratamientos capilares"],
      ideal_for: "Remoción de micropigmentación en ceja y fortalecimiento capilar",
      technology: "Láser Cuatridiodo de precisión y bioestimulación capilar",
      duration_minutes: 45,
      sessions_recommended: "Variable según valoración individual",
      image_url: "assets/img/tratamientos/tratamientos-especializados-faciales.jpg",
    },
    {
      slug: "depilacion-laser-diodo",
      name: "Depilación Láser Diodo",
      category: "laser",
      short_description: "Protocolos personalizados de depilación definitiva con láser diodo: seguros, confortables y calibrados a tu fototipo.",
      full_description: "Depilación progresiva de alta eficacia con sistema de enfriamiento integrado para reducir el vello de forma duradera y eliminar irritación o foliculitis en rostro y cuerpo.",
      benefits: [
        "Depilación láser rostro y bozo",
        "Depilación láser axilas y brazos",
        "Depilación láser piernas completas o medias",
        "Depilación láser bikini / área íntima",
        "Depilación láser espalda y pecho",
      ],
      ideal_for: "Protocolos personalizados por zona para piel suave y libre de irritación",
      technology: "Láser Diodo con enfriamiento de contacto",
      duration_minutes: 45,
      sessions_recommended: "Protocolo de 8 a 10 sesiones según zona",
      image_url: "assets/img/tratamientos/depilacion-laser-diodo.jpg",
    },
    {
      slug: "modelado-reduccion-corporal",
      name: "Modelado y Reducción Corporal",
      category: "corporal",
      short_description: "Protocolos reductivos, modeladores y remodelación corporal Express diseñados para estilizar tu silueta antes de eventos o como plan integral.",
      full_description: "Tratamientos corporales personalizados que combinan aparatología y técnicas manuales para trabajar medidas, definir contorno y potenciar la firmeza de forma segura y progresiva.",
      benefits: [
        "Tratamiento reductivo",
        "Tratamiento modelador",
        "Tratamiento reductivo y reafirmante",
        "Remodelación corporal Express para eventos especiales",
      ],
      ideal_for: "Reducción de medidas, moldeamiento y preparación para eventos",
      technology: "Aparatología reductiva, técnicas moldeadoras y activos lipolíticos",
      duration_minutes: 60,
      sessions_recommended: "Plan de 6 a 10 sesiones o sesión Express previa a evento",
      image_url: "assets/img/tratamientos/modelado-reduccion-corporal.jpg",
    },
    {
      slug: "reafirmacion-tonificacion-corporal",
      name: "Reafirmación y Tonificación",
      category: "corporal",
      short_description: "Tratamiento reafirmante, HIFU corporal para firmeza y elevación y modelado de glúteos.",
      full_description: "Protocolos enfocados en mejorar la densidad, elasticidad y tono de la piel corporal, utilizando tecnología tensora profunda como HIFU corporal y técnicas específicas de elevación glútea.",
      benefits: [
        "Tratamiento reafirmante corporal",
        "HIFU corporal para firmeza",
        "Elevación y modelado de glúteos",
      ],
      ideal_for: "Flacidez corporal, tonificación y realce de glúteos",
      technology: "HIFU corporal y aparatología reafirmante de grado estético",
      duration_minutes: 60,
      sessions_recommended: "Según zona y valoración personalizada",
      image_url: "assets/img/tratamientos/reafirmacion-tonificacion-corporal.jpg",
    },
    {
      slug: "tratamientos-anticelulitis",
      name: "Tratamientos Anticelulitis",
      category: "corporal",
      short_description: "Maderoterapia, presoterapia y protocolos combinados para alisar la piel de naranja, activar la circulación y drenar líquidos.",
      full_description: "Combinamos terapias de drenaje linfático mecánico, modelado con maderoterapia y activos circulatorios para mejorar visiblemente la textura, ligereza y firmeza de piernas y glúteos.",
      benefits: [
        "Tratamiento anticelulitis",
        "Maderoterapia",
        "Presoterapia",
        "Protocolos combinados para mejorar la apariencia de la piel de naranja",
      ],
      ideal_for: "Piel de naranja, retención de líquidos y piernas cansadas",
      technology: "Presoterapia secuencial, maderoterapia anatómica y protocolos combinados",
      duration_minutes: 60,
      sessions_recommended: "Plan progresivo de 6 a 10 sesiones",
      image_url: "assets/img/tratamientos/modelado-reduccion-corporal.jpg",
    },
    {
      slug: "cuidado-renovacion-corporal",
      name: "Cuidado y Renovación Corporal",
      category: "corporal",
      short_description: "Despigmentación delicada de axilas, zona íntima externa, rodillas y cuello, hidratación profunda de glúteos y antiestrías con microneedling.",
      full_description: "Cuidado dermatológico-estético para zonas específicas del cuerpo que requieren unificación de tono, hidratación intensa o regeneración de estrías mediante microneedling.",
      benefits: [
        "Tratamiento despigmentante de axilas",
        "Tratamiento despigmentante de zona íntima externa",
        "Tratamiento despigmentante de rodillas",
        "Tratamiento despigmentante de cuello",
        "Hidratación profunda de glúteos",
        "Tratamiento antiestrías con microneedling",
      ],
      ideal_for: "Unificación de tono corporal, suavidad y atenuación de estrías",
      technology: "Activos despigmentantes seguros y Microneedling corporal",
      duration_minutes: 45,
      sessions_recommended: "Plan personalizado de 4 a 6 sesiones",
      image_url: "assets/img/tratamiento-skincare.jpg",
    },
    {
      slug: "tratamientos-espalda",
      name: "Tratamientos de Espalda",
      category: "corporal",
      short_description: "Limpieza profunda de espalda, exfoliación y extracción de impurezas para una piel limpia, uniforme y libre de brotes.",
      full_description: "Higiene cutánea completa en zona dorsal ideal para piel grasa, brotes en espalda o antes de lucir vestidos y escotes en eventos especiales.",
      benefits: [
        "Limpieza profunda de espalda",
        "Exfoliación y extracción de impurezas",
      ],
      ideal_for: "Espalda con brotes, poros obstruidos o preparación para eventos",
      technology: "Exfoliación clínica, extracción cuidadosa y mascarilla purificante",
      duration_minutes: 60,
      sessions_recommended: "1 sesión mensual o previa a eventos",
      image_url: "assets/img/tratamientos/bienestar-recuperacion-muscular.jpg",
    },
    {
      slug: "bienestar-recuperacion-muscular",
      name: "Bienestar y Recuperación Muscular",
      category: "corporal",
      short_description: "Electroestimulación muscular, tratamiento descontracturante y terapias complementarias para relajación y recuperación física.",
      full_description: "Sesiones enfocadas en liberar tensión acumulada, estimular el tono muscular y devolverte sensación de ligereza y bienestar integral en un entorno de cabina tranquilo y privado.",
      benefits: [
        "Electroestimulación muscular",
        "Tratamiento descontracturante",
        "Terapias complementarias para relajación muscular y bienestar corporal",
      ],
      ideal_for: "Tensión muscular, tonificación asistida y descanso profundo",
      technology: "Electroestimulación muscular y terapias manuales descontracturantes",
      duration_minutes: 60,
      sessions_recommended: "Sesiones individuales o plan semanal de bienestar",
      image_url: "assets/img/tratamientos/bienestar-recuperacion-muscular.jpg",
    },
  ];

  function resolveAssetUrl(url) {
    if (!url) return "assets/img/tratamiento-skincare.jpg";
    if (url.startsWith("/projects/LinaYPiel/")) {
      return url.replace("/projects/LinaYPiel/", "");
    }
    return url;
  }

  let allTreatments = [];
  let activeCategory = "facial";
  let selectedSlot = null;

  const gridEl = document.getElementById("treatmentsGrid");
  const universeNoteEl = document.getElementById("menuUniverseNote");
  const filterBtns = document.querySelectorAll("[data-filter]");
  const treatmentSelect = document.getElementById("bookingTreatment");
  const specificSelect = document.getElementById("bookingSpecificService");
  const dateInput = document.getElementById("bookingDate");
  const slotsContainer = document.getElementById("slotsContainer");
  const scheduleListEl = document.getElementById("publicScheduleList");
  const bookingForm = document.getElementById("bookingForm");
  const bookingErrorEl = document.getElementById("bookingError");
  const bookingConfirmationEl = document.getElementById("bookingConfirmation");
  const submitBtn = document.getElementById("bookingSubmitBtn");

  // Mobile nav & dropdowns
  const navToggle = document.getElementById("navToggle");
  const navLinks = document.getElementById("navLinks");
  if (navToggle && navLinks) {
    navToggle.addEventListener("click", () => {
      navLinks.classList.toggle("mobile-open");
    });
    navLinks.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => navLinks.classList.remove("mobile-open"));
    });
  }
  document.querySelectorAll(".nav-dropdown-trigger").forEach((trigger) => {
    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      const parent = trigger.closest(".nav-dropdown");
      const isOpen = parent.classList.contains("open");
      document.querySelectorAll(".nav-dropdown").forEach((d) => d.classList.remove("open"));
      if (!isOpen) parent.classList.add("open");
    });
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".nav-dropdown")) {
      document.querySelectorAll(".nav-dropdown").forEach((d) => d.classList.remove("open"));
    }
  });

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

  async function fetchTreatments() {
    if (IS_FILE_PROTOCOL) {
      allTreatments = FALLBACK_TREATMENTS;
      renderTreatments();
      populateTreatmentSelect();
      if (dateInput && dateInput.value) loadAvailability();
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/treatments?_t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("No se pudieron cargar los tratamientos");
      const data = await res.json();
      allTreatments = (data.treatments || []).map((t) => ({
        ...t,
        image_url: resolveAssetUrl(t.image_url),
      }));
      if (!allTreatments.length) allTreatments = FALLBACK_TREATMENTS;
    } catch (err) {
      console.warn("Usando catálogo local de respaldo:", err);
      allTreatments = FALLBACK_TREATMENTS;
    }
    renderTreatments();
    populateTreatmentSelect();
    if (dateInput && dateInput.value) {
      loadAvailability();
    }
  }

  async function fetchPublicSchedule() {
    if (!scheduleListEl || IS_FILE_PROTOCOL) return;
    try {
      const res = await fetch(`${API_BASE}/schedule?_t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const rows = data.schedule || [];
      scheduleListEl.innerHTML = rows
        .map(
          (r) => `
          <li>
            <span>${r.day_name}</span>
            <strong>${r.is_open ? `${r.open_time} – ${r.close_time} hrs` : "Cerrado"}</strong>
          </li>
        `
        )
        .join("");
    } catch (err) {
      console.error("Error cargando horarios:", err);
    }
  }

  function renderTreatments() {
    if (!gridEl) return;
    if (universeNoteEl && UNIVERSE_NOTES[activeCategory]) {
      universeNoteEl.innerHTML = UNIVERSE_NOTES[activeCategory];
    }

    const list =
      activeCategory === "todos"
        ? allTreatments
        : allTreatments.filter((t) => t.category === activeCategory);

    if (!list.length) {
      gridEl.innerHTML =
        '<p style="color:#5F645D;">No hay tratamientos disponibles en esta categoría por ahora.</p>';
      return;
    }

    gridEl.innerHTML = list
      .map(
        (t) => `
        <article class="treatment-card">
          <a href="tratamientos/${t.slug}.html" class="treatment-thumb">
            <img src="${resolveAssetUrl(t.image_url)}" alt="${t.name}" loading="lazy" />
            <span class="treatment-cat-badge">${CATEGORY_LABELS[t.category] || t.category}</span>
            <span class="treatment-duration-badge">${t.duration_minutes} min</span>
          </a>
          <div class="treatment-body">
            <h3><a href="tratamientos/${t.slug}.html">${t.name}</a></h3>
            <p>${t.short_description}</p>
            <ul class="protocol-list">
              ${(t.benefits || [])
                .map(
                  (proto) =>
                    `<li><button type="button" class="protocol-link" data-book-slug="${t.slug}" data-book-proto="${proto.replace(/"/g, "&quot;")}">${proto}</button></li>`
                )
                .join("")}
            </ul>
            <div class="treatment-actions">
              <a href="tratamientos/${t.slug}.html" class="btn btn-outline">Ver información</a>
              <button type="button" class="btn btn-primary" data-book="${t.slug}">Agendar</button>
            </div>
          </div>
        </article>
      `
      )
      .join("");

    gridEl.querySelectorAll("[data-book]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToBooking(btn.dataset.book, ""));
    });
    gridEl.querySelectorAll("[data-book-slug]").forEach((btn) => {
      btn.addEventListener("click", () =>
        jumpToBooking(btn.dataset.bookSlug, btn.dataset.bookProto)
      );
    });
  }

  function populateTreatmentSelect() {
    if (!treatmentSelect) return;
    const groups = [
      { key: "facial", label: "Tratamientos Faciales" },
      { key: "laser", label: "Depilación Láser" },
      { key: "corporal", label: "Tratamientos Corporales" },
    ];
    treatmentSelect.innerHTML = groups
      .map((g) => {
        const items = allTreatments.filter((t) => t.category === g.key);
        if (!items.length) return "";
        return `<optgroup label="${g.label}">${items
          .map(
            (t) =>
              `<option value="${t.slug}">${t.name} (${t.duration_minutes} min)</option>`
          )
          .join("")}</optgroup>`;
      })
      .join("");
    populateSpecificSelect("");
    applyUrlBookingParams();
  }

  function applyUrlBookingParams() {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get("tratamiento");
    const proto = params.get("protocolo") || "";
    if (slug && treatmentSelect) {
      const exists = Array.from(treatmentSelect.options).some((o) => o.value === slug);
      if (exists) {
        treatmentSelect.value = slug;
        populateSpecificSelect(proto);
      }
    }
  }

  function populateSpecificSelect(preselectedProto) {
    if (!specificSelect || !treatmentSelect) return;
    const t = allTreatments.find((item) => item.slug === treatmentSelect.value);
    const protos = (t && t.benefits) || [];
    const options = [
      `<option value="">Valoración en cabina (ideal si es tu primera vez)</option>`,
      ...protos.map(
        (p) => `<option value="${p.replace(/"/g, "&quot;")}">${p}</option>`
      ),
    ];
    specificSelect.innerHTML = options.join("");
    if (preselectedProto && protos.includes(preselectedProto)) {
      specificSelect.value = preselectedProto;
    }
  }

  function jumpToBooking(slug, specificProto) {
    if (treatmentSelect && slug) {
      treatmentSelect.value = slug;
      populateSpecificSelect(specificProto || "");
      loadAvailability();
    }
    const target = document.getElementById("agendar");
    if (target) {
      target.scrollIntoView({ behavior: "smooth" });
    }
  }

  async function loadAvailability() {
    if (!slotsContainer || !dateInput || !dateInput.value) return;
    selectedSlot = null;
    slotsContainer.innerHTML =
      '<div class="slots-empty">Consultando horarios disponibles...</div>';

    if (IS_FILE_PROTOCOL) {
      const sampleSlots = ["10:00", "11:00", "12:00", "13:00", "16:00", "17:00", "18:00"].map(
        (t) => ({ start_time: t, end_time: t })
      );
      slotsContainer.innerHTML = `<div class="slots-grid">${sampleSlots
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
          selectedSlot = { start_time: chip.dataset.start, end_time: chip.dataset.end };
          hideError();
        });
      });
      return;
    }

    const slug = treatmentSelect ? treatmentSelect.value : "";
    try {
      const url = `${API_BASE}/availability?date=${encodeURIComponent(
        dateInput.value
      )}&treatment_slug=${encodeURIComponent(slug)}&_t=${Date.now()}`;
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
          '<div class="slots-empty">No quedan espacios disponibles para esta fecha y duración. Prueba seleccionando otro día o escríbenos por WhatsApp.</div>';
        return;
      }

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
    } catch (err) {
      console.error(err);
      slotsContainer.innerHTML =
        '<div class="slots-empty">No fue posible consultar los horarios. Intenta nuevamente.</div>';
    }
  }

  function showError(msg) {
    if (!bookingErrorEl) return;
    bookingErrorEl.textContent = msg;
    bookingErrorEl.classList.add("error");
  }

  function hideError() {
    if (!bookingErrorEl) return;
    bookingErrorEl.textContent = "";
    bookingErrorEl.classList.remove("error");
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeCategory = btn.dataset.filter;
      renderTreatments();
    });
  });

  if (treatmentSelect) {
    treatmentSelect.addEventListener("change", () => {
      populateSpecificSelect("");
      loadAvailability();
    });
  }
  if (dateInput) dateInput.addEventListener("change", loadAvailability);

  if (bookingForm) {
    bookingForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideError();

      if (!selectedSlot) {
        showError("Por favor selecciona un horario disponible antes de confirmar tu cita.");
        return;
      }

      const payload = {
        treatment_slug: treatmentSelect.value,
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
        const waText = encodeURIComponent(
          `Hola Lina, quiero agendar una cita en Lina y Piel:\n• Tratamiento: ${payload.specific_service || payload.treatment_slug}\n• Fecha: ${payload.appointment_date} a las ${payload.start_time} hrs\n• Nombre: ${payload.client_name}`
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
        if (!res.ok) {
          throw new Error(data.detail || "No se pudo agendar tu cita.");
        }

        const appt = data.appointment;
        bookingForm.style.display = "none";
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
        bookingConfirmationEl.classList.add("visible");
      } catch (err) {
        showError(err.message);
        loadAvailability();
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Solicitar mi cita";
      }
    });
  }

  const newBookingBtn = document.getElementById("newBookingBtn");
  if (newBookingBtn) {
    newBookingBtn.addEventListener("click", () => {
      bookingForm.reset();
      setMinDate();
      populateSpecificSelect("");
      bookingForm.style.display = "block";
      bookingConfirmationEl.classList.remove("visible");
      loadAvailability();
    });
  }

  setMinDate();
  fetchTreatments();
  fetchPublicSchedule();

  // ==================== HERO SLIDER ====================
  const heroSlider = document.getElementById("heroSlider");
  if (heroSlider) {
    const slides = Array.from(heroSlider.querySelectorAll(".hero-slide"));
    const dots = Array.from(heroSlider.querySelectorAll(".hero-dot"));
    const prevBtn = document.getElementById("heroPrev");
    const nextBtn = document.getElementById("heroNext");
    let currentIndex = 0;
    let autoplayTimer = null;

    function goToSlide(index) {
      currentIndex = (index + slides.length) % slides.length;
      slides.forEach((s, i) => s.classList.toggle("active", i === currentIndex));
      dots.forEach((d, i) => d.classList.toggle("active", i === currentIndex));
    }

    function startAutoplay() {
      stopAutoplay();
      autoplayTimer = setInterval(() => goToSlide(currentIndex + 1), 4500);
    }

    function stopAutoplay() {
      if (autoplayTimer) {
        clearInterval(autoplayTimer);
        autoplayTimer = null;
      }
    }

    dots.forEach((dot) => {
      dot.addEventListener("click", () => {
        goToSlide(Number(dot.dataset.goto));
        startAutoplay();
      });
    });

    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        goToSlide(currentIndex - 1);
        startAutoplay();
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        goToSlide(currentIndex + 1);
        startAutoplay();
      });
    }

    // Swipe en móvil
    let touchStartX = 0;
    heroSlider.addEventListener("touchstart", (e) => {
      touchStartX = e.changedTouches[0].screenX;
    }, { passive: true });
    heroSlider.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].screenX - touchStartX;
      if (Math.abs(dx) > 45) {
        goToSlide(dx < 0 ? currentIndex + 1 : currentIndex - 1);
        startAutoplay();
      }
    }, { passive: true });

    // Botones "Agendar" dentro de cada slide
    heroSlider.querySelectorAll("[data-hero-book]").forEach((btn) => {
      btn.addEventListener("click", () => {
        jumpToBooking(btn.dataset.heroBook, btn.dataset.heroProto || "");
      });
    });

    startAutoplay();
  }
})();
