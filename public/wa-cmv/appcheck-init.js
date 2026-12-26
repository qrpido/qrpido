(function () {
  var SITE_KEY = "6LdAZJItAAAAAARScdcSbAMVHuxp8JXuF6WRu-18";
  try {
    if (window.firebase && firebase.apps && firebase.apps.length && typeof firebase.appCheck === "function" && !window.__gkWaAppCheckActivo) {
      firebase.appCheck().activate(SITE_KEY, true);
      window.__gkWaAppCheckActivo = true;
    }
  } catch (err) {
    console.warn("[GEOKATU WA] App Check:", err && err.message ? err.message : err);
  }

  window.obtenerTokenAppCheckWa = async function (forzarRefresco) {
    try {
      if (!window.firebase || typeof firebase.appCheck !== "function") return "";
      var res = await firebase.appCheck().getToken(Boolean(forzarRefresco));
      return (res && res.token) ? String(res.token) : "";
    } catch (_) {
      return "";
    }
  };

  if (typeof window.fetch === "function" && !window.__gkWaFetchAppCheck) {
    var origFetch = window.fetch.bind(window);
    window.__gkWaFetchAppCheck = true;
    window.fetch = async function (input, init) {
      try {
        var rawUrl = typeof input === "string" ? input : (input && input.url) || "";
        var parsed = new URL(rawUrl, window.location.origin);
        if (parsed.origin === window.location.origin && parsed.pathname.startsWith("/api/wa/")) {
          var nextInit = init ? Object.assign({}, init) : {};
          var headers = new Headers(nextInit.headers || (typeof input !== "string" && input ? input.headers : undefined));
          if (!headers.has("X-Firebase-AppCheck")) {
            var acToken = await window.obtenerTokenAppCheckWa(false);
            if (acToken) headers.set("X-Firebase-AppCheck", acToken);
          }
          nextInit.headers = headers;
          return origFetch(input, nextInit);
        }
      } catch (_) {}
      return origFetch(input, init);
    };
  }
})();
