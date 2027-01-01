import { PROJECT_PROFILES, getProfileConfig, saveProjectProfile } from './perfiles-proyecto.mjs?v=m1';
import { readProjectIndex, addCrossLink, removeCrossLink, replaceCrossLinks, evaluateCrossTicketLinks, buildGlobalInbox } from './proyectos-grafo.mjs?v=m2';

export function openProfileModal({ el, openModal, toast, lang = 'es', project, currentProfile, uid, storage, onSaveServer, onChanged }) {
  let close = () => {};
  const cards = Object.keys(PROJECT_PROFILES).map(pid => {
    const cfg = getProfileConfig(pid, lang);
    const active = pid === currentProfile;
    return el('button', {
      cls: 'ev-item gk-prof-opt' + (active ? ' is-active' : ''), type: 'button',
      on: { click: async () => {
        saveProjectProfile(storage, uid, project.id, pid);
        if (project) project.profile = pid;
        let synced = false;
        if (onSaveServer) synced = Boolean(await onSaveServer(pid));
        toast((lang === 'en' ? 'Profile set: ' : 'Perfil aplicado: ') + cfg.labelText + (synced ? ' · ☁' : ''));
        close();
        if (onChanged) onChanged(pid);
      } }
    },
      el('div', { cls: 'row-between' },
        el('strong', {}, `${cfg.icon} ${cfg.labelText}`),
        active ? el('span', { cls: 'pill', 'data-s': 'aprobado' }, lang === 'en' ? 'Active' : 'Activo') : false
      ),
      el('small', { cls: 'muted' }, cfg.descText)
    );
  });
  close = openModal(lang === 'en' ? 'Project Profile' : 'Perfil del proyecto', el('div', { cls: 'stack' },
    el('small', { cls: 'muted' }, lang === 'en' ? 'Syncs across devices and adapts UI without losing any data.' : 'Se sincroniza en tu cuenta y adapta la interfaz sin perder funciones.'),
    ...cards
  ));
}

export function openCrossLinksModal({ el, openModal, toast, lang = 'es', project, ticket, uid, storage, onAddServer, onRemoveServer, onJump, onUpdated }) {
  const body = el('div', { cls: 'stack' });
  let close = () => {};

  const paint = () => {
    const index = readProjectIndex(storage, uid);
    const others = Object.values(index).filter(p => p.projectId !== project.id && (p.tickets || []).length);
    const ev = evaluateCrossTicketLinks(storage, uid, project.id, ticket.id);
    const kindLbl = k => ({ depende_de: lang === 'en' ? 'Depends on' : 'Depende de', entrega_a: lang === 'en' ? 'Delivers to' : 'Entrega a', relacionado: lang === 'en' ? 'Related to' : 'Relacionado con' }[k] || k);

    const outNodes = ev.outgoing.map(l => el('div', { cls: 'ev-item' },
      el('div', { cls: 'row-between' },
        el('strong', {}, `${kindLbl(l.kind)} · ${l.target.projectName}`),
        el('span', { cls: 'pill', 'data-s': l.target.approved ? 'aprobado' : 'pendiente' }, l.target.state)
      ),
      el('small', {}, `${l.toTicketId}${l.target.ticket ? ' · ' + l.target.ticket.title : ''}`),
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { close(); onJump(l.toProjectId, l.toTicketId); } } }, lang === 'en' ? 'Open target' : 'Ir al proyecto'),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
          const srv = onRemoveServer ? await onRemoveServer(l.id) : null;
          if (srv?.ok && Array.isArray(srv.links)) replaceCrossLinks(storage, uid, srv.links);
          else removeCrossLink(storage, uid, l.id);
          paint(); if (onUpdated) onUpdated();
        } } }, lang === 'en' ? 'Unlink' : 'Quitar')
      )
    ));

    const inNodes = ev.incoming.map(l => el('div', { cls: 'ev-item' },
      el('strong', {}, `${l.source.projectName} · ${l.fromTicketId}`),
      el('small', { cls: 'muted' }, `${kindLbl(l.kind)} ${lang === 'en' ? 'this task' : 'esta tarea'}`),
      el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { close(); onJump(l.fromProjectId, l.fromTicketId); } } }, lang === 'en' ? 'Open source' : 'Abrir origen')
    ));

    let formNode = el('small', { cls: 'muted' }, lang === 'en' ? 'Open another project once so it appears here for linking.' : 'Abre otro proyecto una vez para que aparezca disponible para enlazar.');
    if (others.length) {
      const selProj = el('select', { cls: 'gk-mod-select', style: 'max-width:100%;width:100%' },
        ...others.map(p => el('option', { value: p.projectId }, `${p.name} (${p.tickets.length})`))
      );
      const selTick = el('select', { cls: 'gk-mod-select', style: 'max-width:100%;width:100%' });
      const selKind = el('select', { cls: 'gk-mod-select', style: 'max-width:100%;width:100%' },
        el('option', { value: 'depende_de' }, kindLbl('depende_de')),
        el('option', { value: 'entrega_a' }, kindLbl('entrega_a')),
        el('option', { value: 'relacionado' }, kindLbl('relacionado'))
      );
      const fillTicks = () => {
        const p = others.find(x => x.projectId === selProj.value) || others[0];
        selTick.replaceChildren(...(p?.tickets || []).map(t => el('option', { value: t.id }, `${t.id} · ${t.title.slice(0, 60)}`)));
      };
      selProj.addEventListener('change', fillTicks);
      fillTicks();
      formNode = el('div', { cls: 'ev-item stack' },
        el('strong', {}, lang === 'en' ? 'Link to another project' : 'Conectar con otro proyecto'),
        selProj, selTick, selKind,
        el('button', {
          cls: 'btn primary sm', type: 'button',
          on: { click: async () => {
            const payload = { fromProjectId: project.id, fromTicketId: ticket.id, toProjectId: selProj.value, toTicketId: selTick.value, kind: selKind.value };
            const srv = onAddServer ? await onAddServer(payload) : null;
            if (srv?.ok && Array.isArray(srv.links)) {
              replaceCrossLinks(storage, uid, srv.links);
              toast(lang === 'en' ? 'Cross-project link synced ☁' : 'Enlace guardado en servidor ☁');
            } else {
              const r = addCrossLink(storage, uid, payload);
              if (!r.ok) return toast(r.error);
              toast(lang === 'en' ? 'Saved locally (offline)' : 'Enlace guardado en local');
            }
            paint(); if (onUpdated) onUpdated();
          } }
        }, lang === 'en' ? 'Add connection' : 'Guardar conexión')
      );
    }

    body.replaceChildren(
      formNode,
      el('h3', {}, `${lang === 'en' ? 'Outgoing links' : 'Conexiones de esta tarea'} (${outNodes.length})`),
      ...(outNodes.length ? outNodes : [el('small', { cls: 'muted' }, lang === 'en' ? 'No outgoing links yet.' : 'Sin conexiones salientes.')]),
      inNodes.length ? el('h3', {}, `${lang === 'en' ? 'Referenced by' : 'Otros proyectos apuntan aquí'} (${inNodes.length})`) : false,
      ...inNodes
    );
  };
  paint();
  close = openModal((lang === 'en' ? 'Cross-project links · ' : 'Conexiones · ') + ticket.id, body);
}

export function renderGlobalInboxCard({ el, lang = 'es', uid, storage, onJump }) {
  const inbox = buildGlobalInbox(storage, uid, { maxItems: 6 });
  if (!inbox.totalProjects || !inbox.items.length) return false;
  return el('div', { cls: 'card stack gk-global-inbox' },
    el('div', { cls: 'row-between' },
      el('strong', {}, lang === 'en' ? 'Ready today (across projects)' : 'Disponibles hoy (todos tus proyectos)'),
      el('span', { cls: 'pill', 'data-s': 'aprobado' }, `${inbox.totalAvailable}`)
    ),
    ...inbox.items.map(it => el('button', {
      cls: 'gk-inbox-row', type: 'button',
      on: { click: () => onJump(it.projectId, it.ticketId) }
    },
      el('span', { cls: 'gk-inbox-title' }, it.title),
      el('small', { cls: 'muted' }, `${it.projectName} · ${it.ticketId}${it.crossLinksCount ? ' · 🔗' + it.crossLinksCount : ''}`)
    ))
  );
}
