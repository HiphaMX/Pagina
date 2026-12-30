/**
 * Tukipa Fitness · Lógica Interactiva y Dinámica
 * Gestión de Horarios en Vivo, Mapa Interactivo y Registro de Sesión Muestra
 */

document.addEventListener('DOMContentLoaded', () => {
  initScheduleStatus();
  initBookingModal();
  initCopyAddress();
  initLeafletMap();
  initMobileMenu();
  initShiftSelector();
  initLightroomGallery();
  initPanelBoxLinks();
  initAnalyticsEvents();
});

function trackGA4Event(eventName, params = {}) {
  if (typeof window.gtag === 'function') {
    window.gtag('event', eventName, params);
  }
}

function initAnalyticsEvents() {
  // Eventos clave estándar de Hipha: whatsapp_click y phone_click (+ generate_lead en el formulario)
  document.addEventListener('click', (e) => {
    const link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!link) return;
    const href = (link.getAttribute('href') || '').trim();
    if (/wa\.me|whatsapp\.com/i.test(href)) {
      trackGA4Event('whatsapp_click', {
        event_category: 'engagement',
        event_label: href
      });
    } else if (/^tel:/i.test(href)) {
      trackGA4Event('phone_click', {
        event_category: 'engagement',
        event_label: href
      });
    }
  });
}

function initPanelBoxLinks() {
  document.querySelectorAll('[data-panel-box]').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      if (window.location.protocol === 'file:') {
        window.location.href = 'dashboard/index.html';
      } else if (window.location.pathname.startsWith('/tukipa')) {
        window.location.href = '/tukipa/dashboard/';
      } else {
        window.location.href = '/dashboard/';
      }
    });
  });
}

/* ==========================================================================
   1. Cálculo de Estado de Horario en Tiempo Real (Zona Horaria Guadalajara UTC-6)
   ========================================================================== */
function initScheduleStatus() {
  const statusBadges = document.querySelectorAll('.live-box-status');
  const shiftCards = document.querySelectorAll('.shift-card');
  if (!statusBadges.length) return;

  function updateStatus() {
    const now = new Date();
    // Obtener hora local de Guadalajara
    const options = { timeZone: 'America/Mexico_City', hour12: false, weekday: 'short', hour: 'numeric', minute: 'numeric' };
    const formatter = new Intl.DateTimeFormat('es-MX', options);
    const parts = formatter.formatToParts(now);
    
    let weekday = now.getDay(); // 0: Dom, 1: Lun, ..., 6: Sab
    let hour = now.getHours();
    let minute = now.getMinutes();

    // Intentar extraer hora exacta de Intl
    for (const part of parts) {
      if (part.type === 'hour') hour = parseInt(part.value, 10);
      if (part.type === 'minute') minute = parseInt(part.value, 10);
    }

    const currentMinutes = hour * 60 + minute;
    let isOpen = false;
    let isSoon = false;
    let statusText = '';
    let activeShift = null;

    // Lunes a Viernes (1-5)
    if (weekday >= 1 && weekday <= 5) {
      const morningStart = 6 * 60;      // 06:00
      const morningEnd = 11 * 60;       // 11:00
      const eveningStart = 16 * 60;     // 16:00
      const eveningEnd = 22 * 60;       // 22:00

      if (currentMinutes >= morningStart && currentMinutes < morningEnd) {
        isOpen = true;
        statusText = 'Abierto · Turno 6-11 AM';
        activeShift = 'morning';
      } else if (currentMinutes >= morningEnd && currentMinutes < eveningStart) {
        isSoon = true;
        const diffHours = Math.ceil((eveningStart - currentMinutes) / 60);
        statusText = `Abre hoy 4:00 PM (${diffHours}h)`;
        activeShift = 'evening';
      } else if (currentMinutes >= eveningStart && currentMinutes < eveningEnd) {
        isOpen = true;
        statusText = 'Abierto · Turno 4-10 PM';
        activeShift = 'evening';
      } else if (currentMinutes < morningStart) {
        isSoon = true;
        statusText = 'Abre hoy 6:00 AM';
        activeShift = 'morning';
      } else {
        // Después de las 22:00
        statusText = weekday === 5 ? 'Abre sábado 9:30 AM' : 'Cerrado · Abre mañana 6:00 AM';
        activeShift = null;
      }
    } else if (weekday === 6) {
      // Sábado
      const satStart = 9 * 60 + 30; // 09:30
      const satEnd = 11 * 60;       // 11:00

      if (currentMinutes >= satStart && currentMinutes < satEnd) {
        isOpen = true;
        statusText = 'Abierto · Sesión 9:30-11 AM';
        activeShift = 'saturday';
      } else if (currentMinutes < satStart) {
        isSoon = true;
        statusText = 'Abre hoy 9:30 AM';
        activeShift = 'saturday';
      } else {
        statusText = 'Cerrado · Abre lunes 6:00 AM';
        activeShift = null;
      }
    } else {
      // Domingo
      statusText = 'Descanso · Abre lunes 6:00 AM';
      activeShift = null;
    }

    // Actualizar badges
    statusBadges.forEach(badge => {
      badge.className = `status-pill ${isOpen ? 'open' : isSoon ? 'soon' : 'closed'} live-box-status`;
      badge.innerHTML = `
        <span class="pulse-dot ${isOpen ? 'open' : isSoon ? 'soon' : 'closed'}"></span>
        <span>${statusText}</span>
      `;
    });

    // Resaltar tarjeta de turno activo
    shiftCards.forEach(card => {
      const shiftType = card.getAttribute('data-shift');
      if (shiftType === activeShift) {
        card.classList.add('glow-border', 'border-turq');
        const badge = card.querySelector('.shift-active-tag');
        if (badge) badge.classList.remove('hidden');
      } else {
        card.classList.remove('glow-border');
        const badge = card.querySelector('.shift-active-tag');
        if (badge) badge.classList.add('hidden');
      }
    });
  }

  updateStatus();
  setInterval(updateStatus, 60000); // Revisar cada minuto
}

/* ==========================================================================
   2. Modal de Reserva y Envío de Lead por Correo (API Hipha)
   ========================================================================== */
function initBookingModal() {
  const modal = document.getElementById('booking-modal');
  const openButtons = document.querySelectorAll('[data-open-booking]');
  const closeButtons = document.querySelectorAll('[data-close-booking]');
  const form = document.getElementById('booking-form');
  const feedback = document.getElementById('booking-feedback');
  const submitBtn = document.getElementById('booking-submit-btn');

  if (!modal) return;

  function resetFeedback() {
    if (!feedback) return;
    feedback.className = 'hidden rounded-xl px-3.5 py-2.5 text-xs font-medium';
    feedback.textContent = '';
  }

  function showFeedback(message, isError = false) {
    if (!feedback) return;
    feedback.className = isError
      ? 'rounded-xl px-3.5 py-2.5 text-xs font-medium bg-rose-500/15 border border-rose-500/40 text-rose-200'
      : 'rounded-xl px-3.5 py-2.5 text-xs font-medium bg-emerald-500/15 border border-emerald-500/40 text-emerald-200';
    feedback.textContent = message;
  }

  function openModal(defaultShift) {
    resetFeedback();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.body.style.overflow = 'hidden';

    if (defaultShift) {
      const select = document.getElementById('booking-shift');
      if (select) select.value = defaultShift;
    }
    const nameInput = document.getElementById('booking-name');
    if (nameInput) setTimeout(() => nameInput.focus(), 100);
  }

  function closeModal() {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    document.body.style.overflow = '';
  }

  openButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const shift = btn.getAttribute('data-shift-preset');
      openModal(shift);
    });
  });

  closeButtons.forEach(btn => {
    btn.addEventListener('click', closeModal);
  });

  // Cerrar al dar click fuera del modal
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // Cerrar con Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
      closeModal();
    }
  });

  // Envío del formulario al backend de notificaciones vía Hipha
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      resetFeedback();

      const nombre = document.getElementById('booking-name')?.value.trim() || '';
      const telefono = document.getElementById('booking-phone')?.value.trim() || '';
      const email = document.getElementById('booking-email')?.value.trim() || '';
      const turno_plan = document.getElementById('booking-shift')?.value || 'Turno por definir';
      const nivel = document.getElementById('booking-exp')?.value || 'Principiante';
      const honeypot = document.getElementById('booking-honeypot')?.value || '';

      if (!nombre || !telefono) {
        showFeedback('Por favor ingresa tu nombre y teléfono.', true);
        return;
      }

      const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span>Enviando solicitud...</span>';
      }

      try {
        const res = await fetch('/api/contact/tukipa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nombre, telefono, email, turno_plan, nivel, honeypot })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.detail || 'No pudimos enviar tu solicitud. Intenta de nuevo.');
        }

        showFeedback(data.message || '¡Solicitud recibida! El equipo de Tukipa Fitness se pondrá en contacto contigo.');
        trackGA4Event('generate_lead', {
          event_category: 'conversion',
          event_label: turno_plan,
          value: 1
        });
        form.reset();
        setTimeout(() => {
          closeModal();
        }, 2400);
      } catch (err) {
        showFeedback(err.message || 'Ocurrió un error al enviar tu solicitud. Intenta de nuevo.', true);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnHtml;
        }
      }
    });
  }
}

/* ==========================================================================
   3. Copiado de Dirección al Portapapeles con Toast
   ========================================================================== */
function initCopyAddress() {
  const copyBtns = document.querySelectorAll('[data-copy-address]');
  const toast = document.getElementById('copy-toast');
  const addressText = 'Calz Juan Pablo II 1515, Federalismo, 44350 Guadalajara, Jal.';

  copyBtns.forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        await navigator.clipboard.writeText(addressText);
        showToast('¡Dirección copiada al portapapeles!');
      } catch (err) {
        // Fallback
        const temp = document.createElement('textarea');
        temp.value = addressText;
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
        showToast('¡Dirección copiada!');
      }
    });
  });

  function showToast(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.remove('opacity-0', 'pointer-events-none', 'translate-y-4');
    toast.classList.add('opacity-100', 'translate-y-0');

    setTimeout(() => {
      toast.classList.add('opacity-0', 'pointer-events-none', 'translate-y-4');
      toast.classList.remove('opacity-100', 'translate-y-0');
    }, 2800);
  }
}

/* ==========================================================================
   4. Mapa Interactivo Leaflet con Estilo Dark Brutalist
   ========================================================================== */
function initLeafletMap() {
  const mapElement = document.getElementById('tukipa-map');
  if (!mapElement || typeof L === 'undefined') return;

  const lat = 20.6975;
  const lng = -103.3210;

  const map = L.map('tukipa-map', {
    center: [lat, lng],
    zoom: 16,
    scrollWheelZoom: false,
    zoomControl: true
  });

  // Tiles de OpenStreetMap con filtro dark vía CSS
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(map);

  // Icono Personalizado Turquesa para Tukipa
  const customIcon = L.divIcon({
    className: 'custom-map-marker',
    html: `
      <div style="position: relative; width: 42px; height: 42px;">
        <div style="position: absolute; inset: 0; background: #00aaad; border-radius: 50%; opacity: 0.35; animation: pulseDot 2s infinite ease-in-out;"></div>
        <div style="position: absolute; inset: 6px; background: #0a0d12; border: 2px solid #00aaad; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 15px rgba(0, 170, 173, 0.6);">
          <span style="color: #00c49f; font-weight: 900; font-size: 14px; font-family: sans-serif;">K&lt;</span>
        </div>
      </div>
    `,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
    popupAnchor: [0, -24]
  });

  const popupContent = `
    <div style="color: #ffffff; padding: 6px; font-family: system-ui, sans-serif; min-width: 200px;">
      <div style="font-weight: 800; font-size: 14px; color: #00c49f; letter-spacing: 0.05em; text-transform: uppercase; margin-bottom: 4px;">
        Tukipa Fitness
      </div>
      <div style="font-size: 12px; color: #cbd5e1; line-height: 1.4; margin-bottom: 8px;">
        Calz. Juan Pablo II 1515, Federalismo<br>Guadalajara, Jal.
      </div>
      <div style="display: flex; gap: 4px; font-size: 11px; font-weight: 700; color: #fbbf24; margin-bottom: 10px;">
        ★★★★★ 5.0 en Google
      </div>
      <a href="https://maps.google.com/?q=20.6975,-103.3210" target="_blank" rel="noopener" style="display: block; text-align: center; background: #00aaad; color: #ffffff; font-size: 11px; font-weight: 700; padding: 6px 12px; border-radius: 6px; text-decoration: none; text-transform: uppercase;">
        Abrir en Google Maps
      </a>
    </div>
  `;

  L.marker([lat, lng], { icon: customIcon })
    .addTo(map)
    .bindPopup(popupContent, {
      className: 'dark-popup'
    });
}

/* ==========================================================================
   5. Menú Móvil
   ========================================================================== */
function initMobileMenu() {
  const toggleBtn = document.getElementById('mobile-menu-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  const menuLinks = document.querySelectorAll('.mobile-nav-link');

  if (!toggleBtn || !mobileMenu) return;

  toggleBtn.addEventListener('click', () => {
    mobileMenu.classList.toggle('hidden');
  });

  menuLinks.forEach(link => {
    link.addEventListener('click', () => {
      mobileMenu.classList.add('hidden');
    });
  });
}

/* ==========================================================================
   6. Selector de Turnos Rápido en Sección de Horarios
   ========================================================================== */
function initShiftSelector() {
  const shiftPills = document.querySelectorAll('[data-shift-toggle]');
  const shiftCards = document.querySelectorAll('.shift-card');

  shiftPills.forEach(pill => {
    pill.addEventListener('click', () => {
      const targetShift = pill.getAttribute('data-shift-toggle');

      shiftPills.forEach(p => p.classList.remove('bg-white/10', 'text-white', 'border-turq'));
      pill.classList.add('bg-white/10', 'text-white', 'border-turq');

      shiftCards.forEach(card => {
        if (targetShift === 'all' || card.getAttribute('data-shift') === targetShift) {
          card.style.display = 'block';
        } else {
          card.style.display = 'none';
        }
      });
    });
  });
}

/* ==========================================================================
   7. Galería Estudio Lightroom & Lightbox Sincronizado (12 Fotografías Reales)
   ========================================================================== */
function initLightroomGallery() {
  const container = document.getElementById('lightroom-gallery-container');
  const thumbs = document.querySelectorAll('.lightroom-thumb');
  const mainImg = document.getElementById('lightroom-main-img');
  const tagEl = document.getElementById('lightroom-tag');
  const counterEl = document.getElementById('lightroom-counter');
  const titleEl = document.getElementById('lightroom-title');
  const descEl = document.getElementById('lightroom-desc');
  const prevBtn = document.getElementById('lightroom-prev-btn');
  const nextBtn = document.getElementById('lightroom-next-btn');
  const expandBtn = document.getElementById('lightroom-expand-btn');
  const mainFrame = document.getElementById('lightroom-main-frame');
  const filmstrip = document.getElementById('lightroom-filmstrip');
  const scrollLeftBtn = document.getElementById('filmstrip-scroll-left');
  const scrollRightBtn = document.getElementById('filmstrip-scroll-right');

  // Lightbox Modal Elements
  const lightbox = document.getElementById('gallery-lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxTag = document.getElementById('lightbox-tag');
  const lightboxCaption = document.getElementById('lightbox-caption');
  const lightboxCounter = document.getElementById('lightbox-counter');
  const lightboxClose = document.getElementById('lightbox-close');
  const lightboxPrev = document.getElementById('lightbox-prev');
  const lightboxNext = document.getElementById('lightbox-next');

  if (!container || !thumbs.length || !mainImg) return;

  const photos = Array.from(thumbs).map((thumb, idx) => ({
    index: idx,
    src: thumb.getAttribute('data-img') || '',
    tag: thumb.getAttribute('data-tag') || '',
    title: thumb.getAttribute('data-title') || '',
    desc: thumb.getAttribute('data-desc') || ''
  }));

  let currentIndex = 0;

  function selectPhoto(index, scrollThumb = true) {
    if (index < 0 || index >= photos.length) return;
    currentIndex = index;
    const photo = photos[currentIndex];

    // Transición suave en imagen principal
    mainImg.style.opacity = '0.35';
    setTimeout(() => {
      mainImg.src = photo.src;
      mainImg.alt = photo.title;
      mainImg.style.opacity = '1';
    }, 120);

    // Actualizar HUD de información
    if (tagEl) tagEl.textContent = photo.tag;
    if (counterEl) {
      const currentFormatted = String(currentIndex + 1).padStart(2, '0');
      const totalFormatted = String(photos.length).padStart(2, '0');
      counterEl.textContent = `${currentFormatted} / ${totalFormatted}`;
    }
    if (titleEl) titleEl.textContent = photo.title;
    if (descEl) descEl.textContent = photo.desc;

    // Actualizar estado visual de miniaturas en el carrete
    thumbs.forEach((thumb, i) => {
      if (i === currentIndex) {
        thumb.classList.remove('opacity-55', 'border-white/10');
        thumb.classList.add('border-tukipa-turq', 'shadow-[0_0_15px_rgba(0,170,173,0.5)]', 'opacity-100', 'scale-105');
        
        if (scrollThumb && filmstrip) {
          thumb.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
            inline: 'center'
          });
        }
      } else {
        thumb.classList.remove('border-tukipa-turq', 'shadow-[0_0_15px_rgba(0,170,173,0.5)]', 'opacity-100', 'scale-105');
        thumb.classList.add('opacity-55', 'border-white/10');
      }
    });

    // Si el lightbox de pantalla completa está abierto, actualizarlo también
    if (lightbox && !lightbox.classList.contains('hidden')) {
      updateLightboxContent();
    }
  }

  function nextPhoto() {
    selectPhoto((currentIndex + 1) % photos.length);
  }

  function prevPhoto() {
    selectPhoto((currentIndex - 1 + photos.length) % photos.length);
  }

  // Clicks en miniaturas del carrete
  thumbs.forEach(thumb => {
    thumb.addEventListener('click', () => {
      const idx = parseInt(thumb.getAttribute('data-thumb-index'), 10) || 0;
      selectPhoto(idx);
    });
  });

  // Flechas en la foto principal
  if (prevBtn) {
    prevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      prevPhoto();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      nextPhoto();
    });
  }

  // Desplazamiento horizontal del carrete
  if (scrollLeftBtn && filmstrip) {
    scrollLeftBtn.addEventListener('click', () => {
      filmstrip.scrollBy({ left: -260, behavior: 'smooth' });
    });
  }

  if (scrollRightBtn && filmstrip) {
    scrollRightBtn.addEventListener('click', () => {
      filmstrip.scrollBy({ left: 260, behavior: 'smooth' });
    });
  }

  // --- Funcionalidad del Modal Lightbox en Pantalla Completa ---
  function updateLightboxContent() {
    if (!lightboxImg) return;
    const photo = photos[currentIndex];
    lightboxImg.src = photo.src;
    lightboxImg.alt = photo.title;
    if (lightboxTag) lightboxTag.textContent = photo.tag;
    if (lightboxCaption) lightboxCaption.textContent = photo.title;
    if (lightboxCounter) {
      lightboxCounter.textContent = `${currentIndex + 1} de ${photos.length}`;
    }
  }

  function openLightbox(index = currentIndex) {
    if (!lightbox) return;
    currentIndex = index;
    updateLightboxContent();
    lightbox.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.add('hidden');
    document.body.style.overflow = '';
    // Sincronizar carrete con la última foto vista en el lightbox
    selectPhoto(currentIndex);
  }

  if (expandBtn) {
    expandBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openLightbox();
    });
  }

  if (mainFrame) {
    mainFrame.addEventListener('click', (e) => {
      // Si el click no fue en las flechas de navegación ni en el botón expand
      if (!e.target.closest('button')) {
        openLightbox();
      }
    });
  }

  if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
  if (lightboxNext) lightboxNext.addEventListener('click', () => { nextPhoto(); });
  if (lightboxPrev) lightboxPrev.addEventListener('click', () => { prevPhoto(); });

  if (lightbox) {
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) closeLightbox();
    });
  }

  // Soporte de navegación con flechas de teclado (← y →)
  document.addEventListener('keydown', (e) => {
    // Si el modal de reserva está abierto, ignorar
    const bookingModal = document.getElementById('booking-modal');
    if (bookingModal && !bookingModal.classList.contains('hidden')) return;

    if (lightbox && !lightbox.classList.contains('hidden')) {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowRight') nextPhoto();
      if (e.key === 'ArrowLeft') prevPhoto();
      return;
    }

    // Si la galería está en pantalla o fue interactuada, permitir flechas
    const rect = container.getBoundingClientRect();
    const inViewport = rect.top < window.innerHeight && rect.bottom > 0;
    if (inViewport) {
      if (e.key === 'ArrowRight') nextPhoto();
      if (e.key === 'ArrowLeft') prevPhoto();
    }
  });

  // Gestos táctiles de deslizamiento (Swipe) en la foto principal para móviles
  let touchStartX = 0;
  let touchEndX = 0;

  if (mainFrame) {
    mainFrame.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0].screenX;
    }, { passive: true });

    mainFrame.addEventListener('touchend', (e) => {
      touchEndX = e.changedTouches[0].screenX;
      handleSwipe();
    }, { passive: true });
  }

  function handleSwipe() {
    const diff = touchEndX - touchStartX;
    if (Math.abs(diff) > 45) {
      if (diff < 0) {
        nextPhoto(); // Swipe a la izquierda -> siguiente
      } else {
        prevPhoto(); // Swipe a la derecha -> anterior
      }
    }
  }
}

