/**
 * Hipha MX — Rastreador unificado de 3 eventos clave en GA4 / GTM:
 *   1. generate_lead   (envío exitoso de formulario de contacto / cotización / cita)
 *   2. whatsapp_click  (clic en enlaces wa.me / api.whatsapp.com / whatsapp.com/send)
 *   3. phone_click     (clic en enlaces tel:)
 *
 * Compatible con gtag.js (GA4 directo) y Google Tag Manager (dataLayer).
 * Incluye protección anti-duplicado si el sitio ya dispara generate_lead manualmente.
 */
(function () {
  if (window.__hiphaGa4EventsLoaded) return;
  window.__hiphaGa4EventsLoaded = true;

  var lastLeadFiredAt = 0;

  function emitGa4Event(eventName, params) {
    var payload = Object.assign(
      {
        page_path: window.location.pathname || "/",
        page_host: window.location.hostname || ""
      },
      params || {}
    );

    if (eventName === "generate_lead") {
      lastLeadFiredAt = Date.now();
    }

    try {
      if (typeof window.gtag === "function") {
        window.gtag("event", eventName, payload);
      } else if (Array.isArray(window.dataLayer)) {
        window.dataLayer.push(Object.assign({ event: eventName }, payload));
      }
    } catch (_) {
      // Silencioso para nunca interrumpir la experiencia del usuario
    }
  }

  // Envolver gtag para detectar si el propio sitio ya disparó generate_lead
  if (typeof window.gtag === "function" && !window.gtag.__hiphaWrapped) {
    var originalGtag = window.gtag;
    var wrappedGtag = function () {
      try {
        if (arguments[0] === "event" && arguments[1] === "generate_lead") {
          lastLeadFiredAt = Date.now();
        }
      } catch (_) {}
      return originalGtag.apply(this, arguments);
    };
    wrappedGtag.__hiphaWrapped = true;
    window.gtag = wrappedGtag;
  }

  window.hiphaTrackEvent = emitGa4Event;

  // 1 & 2. Delegación global de clics para whatsapp_click y phone_click
  document.addEventListener(
    "click",
    function (e) {
      var anchor = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!anchor) return;

      var href = (anchor.getAttribute("href") || "").trim();
      if (!href) return;
      var lower = href.toLowerCase();

      if (
        lower.indexOf("wa.me/") !== -1 ||
        lower.indexOf("api.whatsapp.com") !== -1 ||
        lower.indexOf("whatsapp.com/send") !== -1
      ) {
        var waLabel = (anchor.textContent || anchor.getAttribute("aria-label") || "WhatsApp")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 80);
        emitGa4Event("whatsapp_click", {
          event_category: "conversion",
          event_label: waLabel || "WhatsApp",
          link_url: href
        });
        return;
      }

      if (lower.indexOf("tel:") === 0) {
        var phoneNum = href.slice(4).trim();
        emitGa4Event("phone_click", {
          event_category: "conversion",
          event_label: phoneNum,
          phone_number: phoneNum
        });
      }
    },
    true
  );

  // 3. Interceptación segura de fetch() para generate_lead en formularios de contacto
  if (typeof window.fetch === "function" && !window.fetch.__hiphaWrapped) {
    var nativeFetch = window.fetch;
    var LEAD_ENDPOINT_RE =
      /\/api\/(contact\/(?!reviews\/|newsletter)|oncologia-robotica|jairo-dominguez|letrerama|lina-y-piel\/appointments)/i;

    var wrappedFetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var method = ((init && init.method) || (input && input.method) || "GET").toUpperCase();
      var isLeadPost = method === "POST" && LEAD_ENDPOINT_RE.test(url);

      var promise = nativeFetch.apply(this, arguments);
      if (isLeadPost && promise && typeof promise.then === "function") {
        promise.then(
          function (res) {
            if (res && res.ok) {
              setTimeout(function () {
                if (Date.now() - lastLeadFiredAt > 2500) {
                  var cleanPath = url.replace(/^https?:\/\/[^/]+/i, "").split("?")[0];
                  emitGa4Event("generate_lead", {
                    event_category: "conversion",
                    event_label: cleanPath,
                    form_endpoint: cleanPath
                  });
                }
              }, 200);
            }
          },
          function () {}
        );
      }
      return promise;
    };
    wrappedFetch.__hiphaWrapped = true;
    window.fetch = wrappedFetch;
  }
})();
