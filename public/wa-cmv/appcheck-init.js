(function () {
  var SITE_KEY = "6LdAZJItAAAAAARScdcSbAMVHuxp8JXuF6WRu-18";
  try {
    if (!window.firebase || !firebase.apps || !firebase.apps.length) return;
    if (typeof firebase.appCheck !== "function" || window.__gkWaAppCheckActivo) return;
    firebase.appCheck().activate(SITE_KEY, true);
    window.__gkWaAppCheckActivo = true;
  } catch (err) {
    console.warn("[GEOKATU WA] App Check:", err && err.message ? err.message : err);
  }
})();
