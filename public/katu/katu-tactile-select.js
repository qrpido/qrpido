/* GEOKATU · Controlador Tactil de Selectores (compatibilidad total con .value y evento change) */
(function () {
  function montarSelectoresTactiles() {
    var grupos = document.querySelectorAll('.gk-tactile-select[data-for]');
    var desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

    for (var i = 0; i < grupos.length; i++) {
      (function (grupo) {
        if (grupo.dataset.gkBound === '1') return;
        grupo.dataset.gkBound = '1';

        var inputId = grupo.getAttribute('data-for');
        var hidden = inputId ? document.getElementById(inputId) : null;
        if (!hidden) return;

        var botones = Array.prototype.slice.call(grupo.querySelectorAll('.gk-tactile-opt[data-value]'));
        if (!botones.length) return;

        function pintar(val) {
          var v = String(val || '');
          for (var j = 0; j < botones.length; j++) {
            var activo = botones[j].getAttribute('data-value') === v;
            botones[j].classList.toggle('is-active', activo);
            botones[j].setAttribute('aria-pressed', activo ? 'true' : 'false');
          }
        }

        // Shim ligero de .options por compatibilidad con codigo legado
        if (!hidden.options) {
          try {
            Object.defineProperty(hidden, 'options', {
              configurable: true,
              get: function () {
                return botones.map(function (b) {
                  return { value: b.getAttribute('data-value') || '', text: (b.textContent || '').trim() };
                });
              }
            });
          } catch {}
        }

        // Interceptar asignaciones programaticas hidden.value = '...'
        if (desc && desc.get && desc.set) {
          try {
            Object.defineProperty(hidden, 'value', {
              configurable: true,
              get: function () { return desc.get.call(this); },
              set: function (nuevo) {
                desc.set.call(this, nuevo);
                pintar(nuevo);
              }
            });
          } catch {}
        }

        for (var k = 0; k < botones.length; k++) {
          botones[k].addEventListener('click', function () {
            var val = this.getAttribute('data-value') || '';
            if (desc && desc.set) desc.set.call(hidden, val);
            else hidden.value = val;
            pintar(val);
            hidden.dispatchEvent(new Event('input', { bubbles: true }));
            hidden.dispatchEvent(new Event('change', { bubbles: true }));
          });
        }

        pintar(hidden.value || botones[0].getAttribute('data-value'));
      })(grupos[i]);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montarSelectoresTactiles);
  } else {
    montarSelectoresTactiles();
  }
})();
