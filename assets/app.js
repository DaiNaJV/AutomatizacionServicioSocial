/* Servicio Social en Línea · TecNM Campus Matehuala
   Prototipo académico (práctica "Automatiza tu Tec", SCC-1007).

   Idea central: el proceso corre solo. El sistema genera los documentos, revisa requisitos,
   calcula fechas, manda recordatorios, confirma horas por silencio de la dependencia y libera
   con constancia verificable. La Oficina de Servicio Social solo atiende EXCEPCIONES.

   Datos: Supabase (tabla app_state) si assets/config.js tiene llaves; si no, localStorage. */
(function(){
'use strict';

/* ================= Reglas del proceso (valores ajustables) ================= */
const RULES = {
  hours: 500,            // horas de servicio social
  minCredits: 70,        // % de créditos para iniciar
  minMonths: 6,          // periodo mínimo
  quizPass: 4,           // aciertos mínimos de 5 en la inducción
  planDays: 15,          // días para entregar el plan después de ser aceptado
  remindAccept: 2,       // días sin respuesta de la dependencia → recordatorio
  escalateAccept: 5,     // días sin respuesta → excepción para la oficina
  tacitDays: 5,          // días sin respuesta a un reporte normal → confirmación tácita
  escalateReport: 10,    // días sin respuesta a un reporte atípico → excepción
  escalateEval: 7,       // días sin evaluación final → excepción
  abandonDays: 30,       // días de atraso en un reporte → posible abandono
  reportOpenBefore: 10,  // el reporte n se abre 10 días antes de cumplir el bimestre
  reportGrace: 7,        // y vence 7 días después
  maxBimester: 250,      // horas máximas creíbles por bimestre
  weeksPerBimester: 8.7,
  tolerance: 1.25        // margen sobre lo planeado antes de marcarlo atípico
};

const DB_KEY = 'nexotec_ss_db_v4';
const SESSION_KEY = 'nexotec_ss_session';
const CAREERS = ['Ingeniería en Sistemas Computacionales','Ingeniería Industrial','Ingeniería en Gestión Empresarial','Ingeniería Electromecánica','Ingeniería Civil'];
const ROLE = { student:'Estudiante', receptor:'Dependencia', office:'Oficina de Servicio Social' };
const CAMPUS = 'Tecnológico Nacional de México, Campus Matehuala';

const STEPS = [
  {k:'registro',   t:'Registro',              d:'Validación de créditos'},
  {k:'induccion',  t:'Inducción',             d:'Curso en línea'},
  {k:'programa',   t:'Programa',              d:'Eliges dónde'},
  {k:'solicitud',  t:'Solicitud',             d:'Firma en línea'},
  {k:'aceptacion', t:'Aceptación',            d:'Responde la dependencia'},
  {k:'plan',       t:'Plan de trabajo',       d:'Horario y actividades'},
  {k:'servicio',   t:'Servicio y reportes',   d:`${RULES.hours} horas`},
  {k:'cierre',     t:'Cierre',                d:'Reporte final y evaluación'},
  {k:'liberado',   t:'Liberación',            d:'Constancia'}
];
const STEP_INDEX = Object.fromEntries(STEPS.map((s,i) => [s.k, i]));

const REPORT_STATUS = {
  por_confirmar:'Por confirmar', confirmado:'Confirmado', tacito:'Confirmado sin respuesta',
  corregido:'Confirmado con ajuste', rechazado:'Rechazado'
};
const COUNTED = ['confirmado','tacito','corregido'];

const EXC = {
  creditos:   'Créditos por verificar',
  aceptacion: 'Dependencia sin responder',
  reporte:    'Horas fuera de lo normal sin confirmar',
  evaluacion: 'Evaluación final sin respuesta',
  eval_baja:  'Evaluación no satisfactoria',
  abandono:   'Posible abandono',
  sin_cupo:   'Sin programa disponible'
};

const CRITERIA = ['Puntualidad y asistencia','Calidad del trabajo','Iniciativa','Trabajo en equipo','Responsabilidad'];
const SCALE = {4:'Excelente', 3:'Notable', 2:'Suficiente', 1:'Insuficiente'};

const QUIZ = [
  {q:'¿Cuántas horas debes cubrir en tu servicio social?', o:['480 horas','500 horas','600 horas'], a:1},
  {q:'¿Cuál es el periodo mínimo para prestar el servicio?', o:['3 meses','6 meses','12 meses'], a:1},
  {q:'¿Qué porcentaje de créditos necesitas para iniciar?', o:['50 %','70 %','100 %'], a:1},
  {q:'¿Cada cuánto se entrega un reporte de horas?', o:['Cada mes','Cada dos meses','Solo al final'], a:1},
  {q:'Si dejas de asistir sin avisar, ¿qué pasa?', o:['Nada, puedes regresar cuando quieras','Tu servicio puede cancelarse y las horas no contar','Se pausa automáticamente'], a:1}
];

/* ================= Utilidades ================= */
const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => Array.from(el.querySelectorAll(s));
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = (n, w=3) => String(n).padStart(w, '0');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const firstName = n => String(n || '').replace(/^(Lic|Ing|Arq|C\.P|Mtro|Mtra|Dr|Dra)\.?\s+/i, '').split(' ')[0];
const words = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;

/* Fecha del sistema: la real más un desplazamiento (para presentar el proceso completo en minutos) */
const realToday = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,10); };
const offsetDays = () => (typeof db !== 'undefined' && db && db.clockOffset) || 0;
const today = () => addDays(realToday(), offsetDays());
/* Marca de tiempo en hora local (evita que después de las 18:00 en México cuente como el día siguiente) */
const nowISO = () => { const d = new Date(); return addDays(realToday(), offsetDays()) + 'T' + [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':'); };
function addDays(d, n){ const x = new Date(String(d).slice(0,10) + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0,10); }
function addMonths(d, n){ const x = new Date(String(d).slice(0,10) + 'T12:00:00'); x.setMonth(x.getMonth() + n); return x.toISOString().slice(0,10); }
const dayOf = v => String(v || '').slice(0,10);
const daysBetween = (a, b) => Math.round((new Date(dayOf(b) + 'T12:00:00') - new Date(dayOf(a) + 'T12:00:00')) / 86400000);
const daysSince = d => d ? daysBetween(d, today()) : 0;
const daysUntil = d => d ? daysBetween(today(), d) : 0;
function fmtDate(v, long){
  if(!v) return '—';
  const d = new Date(dayOf(v) + 'T12:00:00');
  return d.toLocaleDateString('es-MX', long ? {day:'numeric', month:'long', year:'numeric'} : {day:'numeric', month:'short', year:'numeric'});
}
function fmtWhen(v){
  if(!v) return '—';
  const n = daysSince(v);
  if(n === 0) return 'hoy'; if(n === 1) return 'ayer'; if(n > 1 && n < 7) return `hace ${n} días`;
  return fmtDate(v);
}
function relDays(d){
  const n = daysUntil(d);
  if(n === 0) return 'hoy'; if(n === 1) return 'mañana'; if(n > 1) return `en ${n} días`;
  if(n === -1) return 'ayer'; return `hace ${-n} días`;
}

async function sha256(text){
  const buf = new TextEncoder().encode(text);
  if(window.crypto && crypto.subtle){
    const h = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2,'0')).join('');
  }
  let h = 0; for(const b of buf) h = (h * 31 + b) | 0; return 'x' + (h >>> 0).toString(16);
}
const hashPw = async pw => 'sha256:' + await sha256('nexotec:' + pw);

/* ================= Nube (Supabase) ================= */
const CFG = window.NEXOTEC_CONFIG || {};
const CLOUD = !!(CFG.supabaseUrl && CFG.supabaseKey);
const POLL_MS = 3000;
const Cloud = {
  url:String(CFG.supabaseUrl || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, ''),
  key:String(CFG.supabaseKey || '').trim(),
  version:0, status:'ok',
  headers(extra){ const h = Object.assign({apikey:this.key}, extra || {}); if(/^eyJ/.test(this.key)) h.Authorization = 'Bearer ' + this.key; return h; },
  async req(path, opts={}){
    const r = await fetch(this.url + path, Object.assign({}, opts, {headers:this.headers(opts.headers), cache:'no-store'}));
    if(!r.ok){ const t = await r.text().catch(() => ''); const e = new Error(`Supabase respondió ${r.status}: ${t.slice(0,300)}`); e.status = r.status; throw e; }
    return r;
  },
  async pull(){ const rows = await (await this.req('/rest/v1/app_state?id=eq.1&select=version,data')).json(); return rows[0] || null; },
  async head(){ const rows = await (await this.req('/rest/v1/app_state?id=eq.1&select=version')).json(); return rows[0] ? rows[0].version : 0; },
  async insert(data){
    const rows = await (await this.req('/rest/v1/app_state', {method:'POST', headers:{'Content-Type':'application/json', Prefer:'resolution=ignore-duplicates,return=representation'}, body:JSON.stringify({id:1, version:1, data})})).json();
    return rows.length ? 1 : 0;
  },
  async push(data, expected){
    const rows = await (await this.req(`/rest/v1/app_state?id=eq.1&version=eq.${expected}`, {method:'PATCH', headers:{'Content-Type':'application/json', Prefer:'return=representation'}, body:JSON.stringify({version:expected + 1, data, updated_at:new Date().toISOString()})})).json();
    return rows.length ? expected + 1 : 0;
  }
};
function setSync(st){
  Cloud.status = st;
  const el = $('#sync'); if(!el) return;
  el.className = 'sync ' + st; el.textContent = SYNC_LABEL[st];
}
const SYNC_LABEL = {ok:'En línea', saving:'Guardando…', off:'Sin conexión'};

let db = null;
let dirty = false, pushing = Promise.resolve(), busy = 0, pendingRender = false;
const keepLocal = () => { try{ localStorage.setItem(DB_KEY, JSON.stringify(db)); }catch(e){} };
function save(){ keepLocal(); if(CLOUD){ dirty = true; pushing = pushing.then(flush); } }
async function flush(){
  if(!dirty) return;
  dirty = false; setSync('saving');
  try{
    const v = await Cloud.push(db, Cloud.version);
    if(v){ Cloud.version = v; setSync('ok'); return; }
    const row = await Cloud.pull();
    if(row){ db = row.data; Cloud.version = row.version; keepLocal(); }
    setSync('ok'); render();
    toast('Otra persona guardó al mismo tiempo. Ya ves lo más reciente; si tu cambio no aparece, repítelo.', 'warn');
  }catch(e){
    console.error(e); dirty = true; setSync('off');
    toast('No se pudo guardar en la nube. Se reintentará en unos segundos.', 'error');
  }
}
async function syncPull(){
  if(!CLOUD) return false;
  await pushing;
  if(dirty) await (pushing = pushing.then(flush));
  const v = await Cloud.head();
  if(v > Cloud.version){ const row = await Cloud.pull(); if(row){ db = row.data; Cloud.version = row.version; keepLocal(); return true; } }
  return false;
}
function userIsEditing(){
  const a = document.activeElement;
  if(a && a.closest && a.closest('form') && ['INPUT','TEXTAREA','SELECT'].includes(a.tagName)) return true;
  return $$('form[data-action] textarea, form[data-action] input[type=text], form[data-action] input[type=number]').some(i => i.value && i.value !== i.defaultValue);
}
async function poll(){
  if(busy || document.hidden) return;
  try{
    if(dirty){ await (pushing = pushing.then(flush)); return; }
    const v = await Cloud.head();
    if(Cloud.status === 'off') setSync('ok');
    if(v > Cloud.version && !busy){
      const row = await Cloud.pull();
      if(row && !busy){ db = row.data; Cloud.version = row.version; keepLocal(); pendingRender = true; }
    }
    if(pendingRender && !userIsEditing()){ pendingRender = false; render(); }
  }catch(e){ setSync('off'); }
}

/* ================= Consultas ================= */
const nextId = t => (db.seq[t] = (db.seq[t] || 0) + 1);
const byId = (t, id) => db[t].find(r => r.id === Number(id));
const userById = id => byId('users', id);
const studentOfUser = uid => db.students.find(s => s.userId === uid);
const expOfStudent = sid => db.exps.filter(e => e.studentId === sid).sort((a,b) => b.id - a.id)[0];
const studentOfExp = e => byId('students', e.studentId);
const userOfExp = e => { const s = studentOfExp(e); return s && userById(s.userId); };
const nameOfExp = e => (userOfExp(e) || {}).name || 'Estudiante';
const programOf = e => e && e.programId ? byId('programs', e.programId) : null;
const reportsOf = e => db.reports.filter(r => r.expId === e.id).sort((a,b) => a.period - b.period || a.id - b.id);
const hoursOf = e => reportsOf(e).filter(r => COUNTED.includes(r.status)).reduce((s, r) => s + r.hours, 0);
const officeIds = () => db.users.filter(u => u.role === 'office' && u.active).map(u => u.id);
const openExceptions = () => db.exceptions.filter(x => !x.closed);
const openExcOf = (e, kind) => db.exceptions.find(x => x.expId === e.id && x.kind === kind && !x.closed);
const activeExps = () => db.exps.filter(e => !['liberado','baja'].includes(e.status));
const seatsUsed = p => db.exps.filter(e => e.programId === p.id && !['liberado','baja'].includes(e.status)).length;
const kardexOf = control => (db.kardex || []).find(k => k.control === String(control || '').trim().toUpperCase());
const studentByControl = control => db.students.find(s => s.control === String(control || '').trim().toUpperCase());
/* Periodo de solicitudes (lo abre y cierra la oficina) */
const requestWindow = () => db.requestWindow || {from:null, to:null};
const requestsOpen = () => { const w = requestWindow(); return !!(w.from && w.to && today() >= w.from && today() <= w.to); };
function logRequest(control, result, name=''){ (db.requests = db.requests || []).push({id:nextId('requests'), control, name, result, at:nowISO()}); }
const REQ_RESULT = {aprobada:'Aprobada y cuenta creada', no_cumple:'No cumple créditos', no_encontrado:'No está en el kárdex', ya_tiene:'Ya tenía cuenta', cerrado:'Periodo cerrado'};
const programsFor = st => db.programs.filter(p => p.active !== false && (!p.careers.length || p.careers.includes(st.career)));

function me(){ const id = Number(sessionStorage.getItem(SESSION_KEY)); const u = id ? userById(id) : null; return u && u.active ? u : null; }
const can = (...roles) => { const u = me(); return !!u && roles.includes(u.role); };
function myExp(){ const u = me(); const st = u && studentOfUser(u.id); return st && expOfStudent(st.id); }

/* Bitácora: auto=true cuando lo decidió el sistema, false cuando fue una persona */
function logEvent(desc, expId=null, auto=true, kind='sistema'){
  const u = auto ? null : me();
  db.events.push({id:nextId('events'), expId, userId:u ? u.id : null, role:u ? u.role : null, kind, desc, at:nowISO(), auto});
}
function notify(userIds, key, msg, link=''){
  [].concat(userIds).forEach(uid => {
    if(!uid) return;
    const k = key + '@' + uid;
    if(db.notifications.some(n => n.key === k)) return;
    db.notifications.push({id:nextId('notifications'), userId:uid, key:k, msg, link, at:nowISO(), read:false});
  });
}
const folio = (prefix) => `${prefix}-${today().slice(0,4)}-${pad(nextId('folio_' + prefix), 4)}`;

/* ================= Motor de reglas ================= */
function stageOf(e){
  if(e.status === 'baja') return 'baja';
  if(e.status === 'liberado') return 'liberado';
  const st = studentOfExp(e);
  if(!st || st.credits < RULES.minCredits) return 'registro';
  if(!e.induction) return 'induccion';
  if(!e.programId) return 'programa';
  if(!e.signedAt) return 'solicitud';
  if(!e.acceptedAt) return 'aceptacion';
  if(!e.plan) return 'plan';
  if(hoursOf(e) < RULES.hours || today() < e.end) return 'servicio';
  return 'cierre';
}
const evalAvg = ev => ev ? ev.scores.reduce((a,b) => a + b, 0) / ev.scores.length : 0;
const reportWindow = (e, n) => ({open:addDays(addMonths(e.start, 2*n), -RULES.reportOpenBefore), due:addDays(addMonths(e.start, 2*n), RULES.reportGrace)});
const reportLabel = n => n <= 3 ? `Reporte ${n}` : `Reporte complementario ${n - 3}`;
function reportLimit(e){ return Math.min(RULES.maxBimester, Math.round((e.plan ? e.plan.weeklyHours : 20) * RULES.weeksPerBimester * RULES.tolerance)); }

/* Siguiente reporte que le toca al estudiante (o null si ya no necesita más) */
function nextReport(e){
  if(stageOf(e) !== 'servicio') return null;
  const reps = reportsOf(e);
  const pendingHours = reps.filter(r => r.status === 'por_confirmar').reduce((s, r) => s + r.hours, 0);
  if(hoursOf(e) + pendingHours >= RULES.hours) return null;
  for(let n = 1; n < 40; n++){
    if(!reps.some(r => r.period === n && r.status !== 'rechazado')){
      const w = reportWindow(e, n);
      return {n, open:w.open, due:w.due, isOpen:today() >= w.open, redo:reps.find(r => r.period === n && r.status === 'rechazado')};
    }
  }
  return null;
}

function ensureExc(e, kind, detail, extra={}){
  const open = openExcOf(e, kind);
  if(open){ if(open.detail !== detail){ open.detail = detail; return 1; } return 0; }
  db.exceptions.push(Object.assign({id:nextId('exceptions'), expId:e.id, kind, detail, at:nowISO(), closed:null, resolution:'', resolvedBy:null}, extra));
  logEvent(`${nameOfExp(e)}: se envió a la oficina "${EXC[kind]}". ${detail}`, e.id, true, 'excepcion');
  notify(officeIds(), `exc-${kind}-${e.id}-${db.exceptions.length}`, `Nueva excepción: ${EXC[kind]} (${nameOfExp(e)}).`, 'excepciones');
  return 1;
}
function closeExc(e, kind, resolution, byPerson){
  const x = openExcOf(e, kind); if(!x) return 0;
  x.closed = nowISO(); x.resolution = resolution; x.resolvedBy = byPerson ? me().id : null;
  logEvent(`${nameOfExp(e)}: excepción "${EXC[kind]}" ${byPerson ? 'resuelta por la oficina' : 'se resolvió sola'}. ${resolution}`, e.id, !byPerson, 'excepcion');
  return 1;
}

function release(e){
  const u = userOfExp(e); const p = programOf(e);
  e.status = 'liberado'; e.releaseFolio = folio('CL'); e.releasedAt = nowISO(); e.hoursFinal = hoursOf(e);
  logEvent(`Servicio de ${nameOfExp(e)} liberado automáticamente con ${e.hoursFinal} horas. Constancia ${e.releaseFolio}.`, e.id, true, 'liberacion');
  notify(u && u.id, `lib-${e.id}`, `Tu servicio social quedó liberado. Descarga tu constancia ${e.releaseFolio}.`, 'inicio');
  if(p) notify(p.responsibleId, `lib-r-${e.id}`, `${nameOfExp(e)} concluyó su servicio social. Gracias por tu participación.`, 'estudiantes');
}

/* Se ejecuta al abrir la página, después de cada acción y al cambiar la fecha. Es idempotente. */
function runEngine(){
  let ch = 0;
  db.exps.forEach(e => {
    if(e.status !== 'activo') return;
    const st = studentOfExp(e); const u = st && userById(st.userId); const p = programOf(e); const name = nameOfExp(e);
    const stage0 = stageOf(e);

    // Créditos
    if(stage0 === 'registro'){
      ch += ensureExc(e, 'creditos', `Declaró ${st.credits} % de créditos y se requiere ${RULES.minCredits} %. Verifica su kárdex y corrige el dato si es necesario.`);
      notify(u && u.id, `cred-${e.id}`, `Tu expediente está en espera: se requiere ${RULES.minCredits} % de créditos y registraste ${st.credits} %. La oficina lo verificará con tu kárdex.`, 'inicio');
      e.stage = stage0; return;
    }
    ch += closeExc(e, 'creditos', `Créditos registrados: ${st.credits} %.`);

    // Sin programas disponibles para su carrera
    if(stage0 === 'programa'){
      const free = programsFor(st).filter(x => seatsUsed(x) < x.cupo && !(e.rejectedBy || []).includes(x.id));
      if(!free.length) ch += ensureExc(e, 'sin_cupo', `No hay programas con lugares para ${st.career}. Abre lugares o registra un programa nuevo.`);
      else ch += closeExc(e, 'sin_cupo', 'Ya hay programas con lugares disponibles.');
    } else ch += closeExc(e, 'sin_cupo', 'El estudiante ya tiene programa.');

    // Aceptación de la dependencia
    if(stage0 === 'aceptacion' && p){
      const d = daysSince(e.requestedAt);
      if(d >= RULES.remindAccept) notify(p.responsibleId, `acc-remind-${e.id}-${e.requestedAt}`, `Recordatorio: ${name} espera tu respuesta desde hace ${plural(d,'día','días')}.`, 'pendientes');
      if(d >= RULES.escalateAccept) ch += ensureExc(e, 'aceptacion', `${p.receiver} no ha respondido en ${d} días. Acepta en su nombre o cambia al estudiante de programa.`);
    } else ch += closeExc(e, 'aceptacion', stage0 === 'programa' ? 'El estudiante eligió otro programa.' : 'La dependencia respondió.');

    // Plan de trabajo
    if(stage0 === 'plan' && e.planDue){
      const d = daysUntil(e.planDue);
      if(d <= 3 && d >= 0) notify(u && u.id, `plan-soon-${e.id}`, `Tu plan de trabajo vence ${relDays(e.planDue)}.`, 'inicio');
      if(d < 0) notify(u && u.id, `plan-late-${e.id}`, `Tu plan de trabajo venció el ${fmtDate(e.planDue)}. Entrégalo para poder registrar horas.`, 'inicio');
    }

    // Reportes: confirmación tácita y escalamiento
    reportsOf(e).filter(r => r.status === 'por_confirmar').forEach(r => {
      const d = daysSince(r.at);
      if(!r.atypical && d >= RULES.tacitDays){
        r.status = 'tacito'; r.decidedAt = nowISO(); ch++;
        logEvent(`${reportLabel(r.period)} de ${name} (${r.hours} h) confirmado automáticamente: la dependencia no respondió en ${RULES.tacitDays} días.`, e.id, true, 'reporte');
        notify(u && u.id, `rep-ok-${r.id}`, `Tu ${reportLabel(r.period).toLowerCase()} quedó confirmado: se sumaron ${r.hours} horas.`, 'inicio');
      }
      if(r.atypical && d >= RULES.escalateReport) ch += ensureExc(e, 'reporte', `${reportLabel(r.period)}: ${r.hours} h (su plan permite hasta ${reportLimit(e)}). ${p ? p.receiver : 'La dependencia'} no lo ha confirmado en ${d} días.`, {reportId:r.id});
    });
    if(!reportsOf(e).some(r => r.status === 'por_confirmar' && r.atypical)) ch += closeExc(e, 'reporte', 'El reporte ya fue confirmado o corregido.');

    // Recordatorios de reportes y posible abandono
    const nr = nextReport(e);
    if(nr){
      if(nr.isOpen) notify(u && u.id, `rep-open-${e.id}-${nr.n}`, `Ya puedes enviar tu ${reportLabel(nr.n).toLowerCase()}. Vence el ${fmtDate(nr.due)}.`, 'inicio');
      if(today() > nr.due) notify(u && u.id, `rep-late-${e.id}-${nr.n}`, `Tu ${reportLabel(nr.n).toLowerCase()} venció el ${fmtDate(nr.due)}. Envíalo hoy.`, 'inicio');
      const late = daysSince(nr.due);
      const graced = e.graceUntil && today() <= e.graceUntil;
      if(late >= RULES.abandonDays && !graced) ch += ensureExc(e, 'abandono', `Tiene ${late} días de atraso en su ${reportLabel(nr.n).toLowerCase()} y no ha enviado nada.`);
      else if(late < RULES.abandonDays) ch += closeExc(e, 'abandono', 'El estudiante volvió a enviar reportes.');
    } else ch += closeExc(e, 'abandono', 'El estudiante ya no tiene reportes pendientes.');

    // Meta de horas
    if(hoursOf(e) >= RULES.hours) notify(u && u.id, `h500-${e.id}`, `Completaste ${RULES.hours} horas. ${today() < e.end ? `El cierre se abre el ${fmtDate(e.end)}, al cumplir ${RULES.minMonths} meses.` : 'Ya puedes cerrar tu servicio.'}`, 'inicio');

    // Cierre
    const stage = stageOf(e);
    if(stage === 'cierre'){
      if(!e.closingAt){
        e.closingAt = today(); ch++;
        logEvent(`${name} cumplió ${RULES.hours} horas y ${RULES.minMonths} meses: se abrió su cierre.`, e.id, true, 'etapa');
      }
      notify(u && u.id, `close-${e.id}`, 'Se abrió tu cierre: escribe tu reporte final para liberar tu servicio.', 'inicio');
      if(p) notify(p.responsibleId, `close-r-${e.id}`, `Evalúa a ${name}: concluyó sus horas en ${p.name}.`, 'pendientes');
      if(!e.evaluation && daysSince(e.closingAt) >= RULES.escalateEval) ch += ensureExc(e, 'evaluacion', `${p ? p.receiver : 'La dependencia'} no ha evaluado al estudiante en ${daysSince(e.closingAt)} días.`);
      if(e.evaluation) ch += closeExc(e, 'evaluacion', 'La evaluación ya fue registrada.');
      if(e.evaluation && evalAvg(e.evaluation) < 2 && !e.evalApproved) ch += ensureExc(e, 'eval_baja', `Promedio ${evalAvg(e.evaluation).toFixed(1)} de 4. Comentario: "${e.evaluation.comment || 'sin comentario'}".`);
      if(e.finalReport && e.evaluation && (evalAvg(e.evaluation) >= 2 || e.evalApproved)){ ch += closeExc(e, 'eval_baja', 'Se autorizó la liberación.'); release(e); ch++; }
    }
    if(e.stage !== stageOf(e)){ e.stage = stageOf(e); ch++; }
  });
  return ch;
}

/* ================= Datos de demostración ================= */
async function seed(){
  const pass = await hashPw('password');
  const t = realToday();
  const at = (days, h=10) => `${addDays(t, -days)}T${String(h).padStart(2, '0')}:20:00`;
  db = {version:4, seq:{}, clockOffset:0, kardex:[], users:[], students:[], programs:[], exps:[], reports:[], exceptions:[], events:[], notifications:[]};
  const addUser = (name, email, role) => { const id = nextId('users'); db.users.push({id, name, email, pass, role, active:true, created:at(200)}); return id; };

  addUser('Oficina de Servicio Social', 'oficina@demo.local', 'office');
  const rInea = addUser('Lic. Rosa Elena Vázquez', 'inea@demo.local', 'receptor');
  const rAyto = addUser('C.P. Marco Antonio Ruiz', 'ayuntamiento@demo.local', 'receptor');
  const rSis  = addUser('Ing. Laura Pineda Solís', 'sistemas@demo.local', 'receptor');
  const rDif  = addUser('Arq. Tomás Ibarra Leija', 'dif@demo.local', 'receptor');
  const prog = (name, receiver, responsibleId, cupo, careers, description, schedule) => { const id = nextId('programs'); db.programs.push({id, name, receiver, responsibleId, cupo, careers, description, schedule, active:true}); return id; };
  const pInea = prog('Alfabetización y apoyo educativo', 'INEA, plaza comunitaria Matehuala', rInea, 12, [], 'Asesorar a personas adultas que estudian primaria y secundaria.', 'Lunes a viernes, tardes');
  const pAyto = prog('Apoyo administrativo municipal', 'H. Ayuntamiento de Matehuala', rAyto, 8, [CAREERS[2], CAREERS[1], CAREERS[0]], 'Captura y control de trámites, inventarios y reportes de las direcciones municipales.', 'Lunes a viernes, mañanas');
  const pSis  = prog('Soporte técnico en laboratorios', 'Depto. de Sistemas y Computación, TecNM Matehuala', rSis, 4, [CAREERS[0]], 'Mantenimiento de equipos, redes y software en los laboratorios del campus.', 'Horario flexible');
  const pDif  = prog('Mantenimiento de espacios comunitarios', 'DIF Municipal Matehuala', rDif, 6, [CAREERS[3], CAREERS[4], CAREERS[1]], 'Diagnóstico y mantenimiento eléctrico y de obra menor en centros comunitarios.', 'Sábados y tardes');

  const student = (name, email, control, career, semester, credits, createdDays) => {
    db.kardex.push({control, name, career, semester, credits, email});
    const uid = addUser(name, email, 'student'); const sid = nextId('students');
    db.students.push({id:sid, userId:uid, control, career, semester, credits, created:at(createdDays)});
    const eid = nextId('exps');
    db.exps.push({id:eid, studentId:sid, programId:null, status:'activo', created:at(createdDays), induction:null, signedAt:null, signName:'', requestedAt:null,
      acceptedAt:null, start:null, end:null, planDue:null, plan:null, closingAt:null, finalReport:null, evaluation:null, evalApproved:false,
      releaseFolio:null, releasedAt:null, folios:{}, rejectedBy:[], graceUntil:null});
    return byId('exps', eid);
  };
  const through = (e, programId, startDaysAgo, weekly, opts={}) => {
    e.induction = {score:5, at:at(startDaysAgo + 12)};
    e.programId = programId; e.signedAt = at(startDaysAgo + 8); e.signName = nameOfExp(e);
    e.folios.solicitud = folio('SS'); e.folios.compromiso = folio('CC');
    e.requestedAt = at(startDaysAgo + 8);
    if(opts.pendingAccept) return e;
    e.acceptedAt = at(startDaysAgo); e.start = addDays(t, -startDaysAgo); e.end = addMonths(e.start, RULES.minMonths); e.planDue = addDays(e.start, RULES.planDays);
    e.folios.aceptacion = folio('CA');
    e.plan = {objective:'Apoyar en las actividades del programa con responsabilidad y aplicar lo aprendido en mi carrera.', activities:'Captura de información, atención a usuarios, elaboración de reportes y apoyo en jornadas del programa.', weeklyHours:weekly, schedule:opts.schedule || 'Lunes a viernes de 8:00 a 12:00', at:at(startDaysAgo - 6), folio:folio('PT')};
    return e;
  };
  const report = (e, period, hours, daysAgo, status, extra={}) => {
    const r = Object.assign({id:nextId('reports'), expId:e.id, period, hours, activities:'Captura de expedientes, atención a usuarios en ventanilla y elaboración del reporte semanal de avance para el área.', at:at(daysAgo), status, atypical:false, decidedAt:status === 'por_confirmar' ? null : at(Math.max(0, daysAgo - 2)), note:'', folio:folio('RB')}, extra);
    db.reports.push(r); return r;
  };

  // Mariana: liberada (constancia verificable)
  const mar = through(student('Mariana Torres Vega', 'mariana@demo.local', '21010112', CAREERS[2], 9, 91, 300), pInea, 230, 20);
  report(mar, 1, 170, 170, 'confirmado'); report(mar, 2, 170, 110, 'tacito'); report(mar, 3, 165, 50, 'confirmado');
  mar.closingAt = addDays(t, -48); mar.finalReport = {summary:'Asesoré a 14 personas adultas; 9 presentaron su examen de primaria y 6 lo acreditaron.', achievements:'Organicé un círculo de estudio los sábados y materiales de matemáticas básicas.', at:at(46)};
  mar.evaluation = {scores:[4,4,3,4,4], comment:'Muy comprometida con las personas que asesoró.', at:at(45), by:rInea}; mar.folios.terminacion = folio('CT');
  mar.status = 'liberado'; mar.releaseFolio = folio('CL'); mar.releasedAt = at(45); mar.hoursFinal = 505;

  // Jorge: horas y periodo cumplidos, reporte final entregado; falta que la dependencia lo evalúe
  const jor = through(student('Jorge Castillo Méndez', 'jorge@demo.local', '21010087', CAREERS[1], 9, 88, 230), pAyto, 192, 20);
  report(jor, 1, 170, 130, 'confirmado'); report(jor, 2, 165, 70, 'tacito'); report(jor, 3, 165, 12, 'confirmado');
  jor.closingAt = addDays(t, -3); jor.finalReport = {summary:'Digitalicé el archivo de licencias de funcionamiento 2019 a 2024 y apoyé en la ventanilla única.', achievements:'Reduje el tiempo de búsqueda de expedientes con un índice en hoja de cálculo.', at:at(2)};

  // Ana: a la mitad; su reporte 2 ya se puede enviar
  const ana = through(student('Ana Lucía Rodríguez', 'alumno@demo.local', '22010001', CAREERS[0], 8, 78, 160), pAyto, 116, 20);
  report(ana, 1, 165, 52, 'tacito');

  // Carlos: reporte 1 recién enviado, la dependencia puede confirmarlo con un clic
  const car = through(student('Carlos Medina Ortiz', 'carlos@demo.local', '22010033', CAREERS[2], 8, 81, 90), pAyto, 54, 18);
  report(car, 1, 150, 2, 'por_confirmar');

  // Fernanda: reporte con más horas de las planeadas; la dependencia debe confirmarlo
  const fer = through(student('Fernanda Ruiz Saldaña', 'fernanda@demo.local', '22010058', CAREERS[1], 7, 85, 90), pInea, 53, 12, {schedule:'Lunes, miércoles y viernes de 16:00 a 20:00'});
  report(fer, 1, 230, 3, 'por_confirmar', {atypical:true});

  // Valeria: dejó de enviar reportes (posible abandono)
  const val = through(student('Valeria Cruz Nava', 'valeria@demo.local', '21010140', CAREERS[2], 9, 90, 280), pInea, 240, 15);
  report(val, 1, 140, 175, 'confirmado'); report(val, 2, 135, 115, 'tacito');

  // Diego: firmó su solicitud ayer; el Ayuntamiento debe aceptarlo
  through(student('Diego Hernández Ruiz', 'diego@demo.local', '22010045', CAREERS[1], 7, 72, 20), pAyto, -7, 0, {pendingAccept:true});
  // Luis: el DIF no ha respondido en 6 días (excepción)
  through(student('Luis Ángel Pérez Soto', 'luis@demo.local', '22010071', CAREERS[3], 7, 79, 25), pDif, -2, 0, {pendingAccept:true});

  // Pedro: acaba de crear su cuenta
  student('Pedro Salinas Gómez', 'pedro@demo.local', '23010102', CAREERS[0], 7, 83, 0);
  // Kárdex simulado (en un sistema real vendría del SII): estudiantes que todavía no tienen cuenta
  [['23010150','Sofía Méndez Ibarra',0,6,64], ['23010177','Ricardo Leal Montoya',1,7,58.5], ['23010199','Karla Ibáñez Torres',1,7,69.5],
   ['22010210','Daniela Fuentes Arriaga',2,8,82], ['22010233','Emilio Zapata Guerra',3,8,77], ['22010245','Paulina Reyes Castro',4,8,74], ['23010188','Andrés Silva Ponce',0,7,71]
  ].forEach(([control, name, c, semester, credits]) => db.kardex.push({control, name, career:CAREERS[c], semester, credits, email:`l${control}@matehuala.tecnm.mx`}));
  db.requestWindow = {from:addDays(t, -10), to:addDays(t, 20)};
  db.requests = [{id:nextId('requests'), control:'23010102', name:'Pedro Salinas Gómez', result:'aprobada', at:at(0, 9)}, {id:nextId('requests'), control:'23010150', name:'Sofía Méndez Ibarra', result:'no_cumple', at:at(1, 12)}];

  db.events.push({id:nextId('events'), expId:mar.id, userId:null, kind:'liberacion', desc:`Servicio de Mariana Torres Vega liberado automáticamente con 505 horas. Constancia ${mar.releaseFolio}.`, at:at(45), auto:true});
  [[jor, 'Reporte 3 de Jorge Castillo Méndez confirmado por la dependencia.', 12, false, rAyto],
   [ana, 'Reporte 1 de Ana Lucía Rodríguez (165 h) confirmado automáticamente: la dependencia no respondió en 5 días.', 47, true],
   [val, 'Reporte 2 de Valeria Cruz Nava (135 h) confirmado automáticamente.', 110, true],
   [car, 'Plan de trabajo de Carlos Medina Ortiz validado automáticamente.', 48, true],
   [fer, 'Plan de trabajo de Fernanda Ruiz Saldaña validado automáticamente.', 47, true]
  ].forEach(([e, desc, d, auto, uid]) => db.events.push({id:nextId('events'), expId:e.id, userId:uid || null, role:uid ? 'receptor' : null, kind:'reporte', desc, at:at(d), auto}));
  runEngine();
  db.events.sort((a,b) => a.at.localeCompare(b.at));
}

function migrate(){
  if(!db.requests) db.requests = [];
  if(!db.requestWindow) db.requestWindow = {from:addDays(realToday(), -10), to:addDays(realToday(), 20)};
}
async function loadDb(){
  if(CLOUD){
    const row = await Cloud.pull();
    if(row && row.data && row.data.version === 4){ db = row.data; Cloud.version = row.version; }
    else if(!row){
      await seed();
      if(await Cloud.insert(db)) Cloud.version = 1;
      else { const r = await Cloud.pull(); db = r.data; Cloud.version = r.version; }
    } else { Cloud.version = row.version; await seed(); save(); }
    migrate(); keepLocal(); return;
  }
  try{ db = JSON.parse(localStorage.getItem(DB_KEY)); }catch(e){ db = null; }
  if(!db || db.version !== 4){ await seed(); save(); }
  migrate();
}

/* ================= Documentos PDF generados por el sistema ================= */
function pdfText(s){
  return String(s ?? '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\xFF]/g, '');
}
function wrap(s, max){
  const out = []; let line = '';
  pdfText(s).split(/\s+/).forEach(w => { if((line + ' ' + w).trim().length > max){ if(line) out.push(line); line = w; } else line = (line + ' ' + w).trim(); });
  if(line) out.push(line); return out;
}
function buildPdf({title, rows=[], blocks=[], signer, signNote, stamp, footer}){
  const S = s => '(' + pdfText(s).replace(/[\\()]/g, m => '\\' + m) + ')';
  const ops = [];
  const text = (x, y, size, bold, s, rgb='0.08 0.13 0.24') => ops.push(`BT ${rgb} rg /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td ${S(s)} Tj ET`);
  ops.push('0.106 0.224 0.416 rg 0 742 612 50 re f');
  text(54, 770, 10, true, CAMPUS, '1 1 1'); text(54, 755, 9, false, 'Departamento de Gestión Tecnológica y Vinculación, Servicio Social', '0.85 0.89 0.95');
  text(54, 700, 19, true, title);
  let y = 668;
  rows.forEach(([k, v]) => {
    text(54, y, 9, false, k, '0.36 0.41 0.5');
    const lines = wrap(v, 58); lines.forEach((l, i) => text(200, y - i*13, 10.5, true, l));
    y -= Math.max(1, lines.length) * 13 + 9;
    ops.push(`0.86 0.89 0.93 RG 0.5 w 54 ${y + 14} m 558 ${y + 14} l S`);
  });
  y -= 10;
  blocks.forEach(b => {
    if(y < 190) return;
    if(b.h){ text(54, y, 11, true, b.h); y -= 16; }
    (b.p ? [].concat(b.p) : []).forEach(par => { wrap(par, 92).forEach(l => { if(y > 180){ text(54, y, 10, false, l); y -= 13.5; } }); y -= 5; });
    (b.list || []).forEach(item => { wrap(item, 86).forEach((l, i) => { if(y > 180){ text(i ? 70 : 58, y, 10, false, (i ? '' : '- ') + l); y -= 13.5; } }); });
    y -= 8;
  });
  if(stamp){
    const w = pdfText(stamp).length * 9.5 + 30;
    ops.push(`q 0.99 -0.12 0.12 0.99 380 150 cm 0.12 0.48 0.31 RG 2.5 w 0 0 ${w} 38 re S BT 0.12 0.48 0.31 rg /F2 15 Tf 15 13 Td ${S(stamp.toUpperCase())} Tj ET Q`);
  }
  if(signer){
    ops.push('0.08 0.13 0.24 RG 0.7 w 54 142 m 300 142 l S');
    text(54, 128, 10, true, signer); if(signNote) wrap(signNote, 60).forEach((l, i) => text(54, 115 - i*11, 8, false, l, '0.36 0.41 0.5'));
  }
  ops.push('0.86 0.89 0.93 RG 0.5 w 54 66 m 558 66 l S');
  wrap(footer || 'Documento generado automáticamente por el prototipo académico Servicio Social en Línea. Datos ficticios, sin validez oficial.', 110).forEach((l, i) => text(54, 54 - i*10, 7.5, false, l, '0.45 0.5 0.58'));
  const stream = ops.join('\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i+1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => pad(o, 10) + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const bytes = new Uint8Array(out.length);
  for(let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xFF;
  return new Blob([bytes], {type:'application/pdf'});
}
const signCode = async (...parts) => (await sha256(parts.join('|'))).slice(0, 12).toUpperCase();
const verifyUrl = f => `${location.origin}${location.pathname}#/verificar/${f}`;

/* Documentos disponibles de un expediente (se generan al momento, no se guardan archivos) */
function docsOf(e){
  const out = [];
  if(e.signedAt){ out.push({k:'solicitud', name:'Solicitud de servicio social', folio:e.folios.solicitud, at:e.signedAt}); out.push({k:'compromiso', name:'Carta compromiso', folio:e.folios.compromiso, at:e.signedAt}); }
  if(e.acceptedAt) out.push({k:'aceptacion', name:'Carta de aceptación', folio:e.folios.aceptacion, at:e.acceptedAt});
  if(e.plan) out.push({k:'plan', name:'Plan de trabajo', folio:e.plan.folio, at:e.plan.at});
  reportsOf(e).filter(r => r.status !== 'rechazado').forEach(r => out.push({k:'reporte', id:r.id, name:`${reportLabel(r.period)} (${r.hours} h)`, folio:r.folio, at:r.at}));
  if(e.evaluation && e.folios.terminacion) out.push({k:'terminacion', name:'Carta de terminación y evaluación', folio:e.folios.terminacion, at:e.evaluation.at});
  if(e.releaseFolio) out.push({k:'constancia', name:'Constancia de liberación', folio:e.releaseFolio, at:e.releasedAt});
  return out;
}

async function pdfFor(e, k, id){
  const st = studentOfExp(e); const u = userOfExp(e); const p = programOf(e) || {}; const resp = p.responsibleId ? userById(p.responsibleId) : null;
  const base = [['Estudiante', u.name], ['Número de control', st.control], ['Carrera', st.career]];
  const progRows = [['Programa', p.name || '—'], ['Dependencia', p.receiver || '—']];
  if(k === 'solicitud') return buildPdf({title:'Solicitud de servicio social',
    rows:[['Folio', e.folios.solicitud], ...base, ['Semestre', String(st.semester)], ['Créditos aprobados', `${st.credits} %`], ...progRows, ['Fecha', fmtDate(e.signedAt, true)]],
    blocks:[{p:`Solicito mi inscripción al servicio social en el programa indicado. Declaro que cubro al menos el ${RULES.minCredits} % de créditos de mi plan de estudios y que aprobé la inducción en línea con ${e.induction.score} de ${QUIZ.length} aciertos.`}],
    signer:u.name, signNote:`Firmado electrónicamente el ${fmtDate(e.signedAt, true)}. Código ${await signCode(e.folios.solicitud, u.name, e.signedAt)}`});
  if(k === 'compromiso') return buildPdf({title:'Carta compromiso',
    rows:[['Folio', e.folios.compromiso], ...base, ...progRows],
    blocks:[{p:'Me comprometo a:'}, {list:[`Cumplir ${RULES.hours} horas en un periodo no menor de ${RULES.minMonths} meses.`, 'Asistir puntualmente en el horario acordado con la dependencia.', 'Enviar un reporte de horas cada dos meses en el sistema.', 'Avisar con anticipación si no puedo asistir o si deseo darme de baja.', 'Tratar con respeto a las personas y cuidar los bienes de la dependencia.']}],
    signer:u.name, signNote:`Firmado electrónicamente el ${fmtDate(e.signedAt, true)}. Código ${await signCode(e.folios.compromiso, u.name, e.signedAt)}`});
  if(k === 'aceptacion') return buildPdf({title:'Carta de aceptación',
    rows:[['Folio', e.folios.aceptacion], ...base, ...progRows, ['Inicio', fmtDate(e.start, true)], ['Término mínimo', fmtDate(e.end, true)]],
    blocks:[{p:`${p.receiver || 'La dependencia'} acepta a ${u.name} para prestar su servicio social en el programa "${p.name}" a partir del ${fmtDate(e.start, true)}.`}],
    signer:e.acceptedBy && userById(e.acceptedBy) ? userById(e.acceptedBy).name : (resp ? resp.name : 'Dependencia'), signNote:`${e.acceptedOnBehalf ? 'Aceptado por la Oficina de Servicio Social en nombre de la dependencia. ' : ''}Firmado electrónicamente. Código ${await signCode(e.folios.aceptacion, e.acceptedAt)}`});
  if(k === 'plan') return buildPdf({title:'Plan de trabajo',
    rows:[['Folio', e.plan.folio], ...base, ...progRows, ['Horas por semana', String(e.plan.weeklyHours)], ['Horario', e.plan.schedule], ['Periodo', `${fmtDate(e.start)} al ${fmtDate(e.end)}`]],
    blocks:[{h:'Objetivo', p:e.plan.objective}, {h:'Actividades', p:e.plan.activities}],
    signer:u.name, signNote:`Validado automáticamente el ${fmtDate(e.plan.at, true)}.`});
  if(k === 'reporte'){
    const r = byId('reports', id);
    const who = r.status === 'tacito' ? `Confirmado automáticamente el ${fmtDate(r.decidedAt, true)}: la dependencia no respondió en ${RULES.tacitDays} días.` : r.status === 'por_confirmar' ? 'Pendiente de confirmación de la dependencia.' : r.status === 'rechazado' ? 'Rechazado por la dependencia.' : `${r.status === 'corregido' ? 'Confirmado con ajuste' : 'Confirmado'} por ${r.decidedBy && userById(r.decidedBy) ? userById(r.decidedBy).name : 'la dependencia'} el ${fmtDate(r.decidedAt, true)}.`;
    return buildPdf({title:`${reportLabel(r.period)} de servicio social`,
      rows:[['Folio', r.folio], ...base, ...progRows, ['Horas del periodo', `${r.hours} horas${r.originalHours ? ` (reportó ${r.originalHours})` : ''}`], ['Enviado', fmtDate(r.at, true)], ['Estado', REPORT_STATUS[r.status]]],
      blocks:[{h:'Actividades realizadas', p:r.activities}].concat(r.note ? [{h:'Observación de la dependencia', p:r.note}] : []),
      signer:u.name, signNote:who, stamp:COUNTED.includes(r.status) ? 'Confirmado' : null});
  }
  if(k === 'terminacion'){
    const ev = e.evaluation;
    return buildPdf({title:'Carta de terminación y evaluación',
      rows:[['Folio', e.folios.terminacion], ...base, ...progRows, ['Periodo', `${fmtDate(e.start)} al ${fmtDate(e.closingAt)}`], ['Horas', `${hoursOf(e)} horas`], ['Promedio', `${evalAvg(ev).toFixed(1)} de 4 (${SCALE[Math.round(evalAvg(ev))]})`]],
      blocks:[{h:'Evaluación', list:CRITERIA.map((c, i) => `${c}: ${SCALE[ev.scores[i]]}`)}].concat(ev.comment ? [{h:'Comentarios', p:ev.comment}] : []),
      signer:userById(ev.by) ? userById(ev.by).name : 'Dependencia', signNote:`${ev.onBehalf ? 'Registrado por la Oficina de Servicio Social. ' : ''}Firmado electrónicamente el ${fmtDate(ev.at, true)}.`});
  }
  if(k === 'constancia') return buildPdf({title:'Constancia de liberación de servicio social',
    rows:[['Folio', e.releaseFolio], ...base, ...progRows, ['Periodo', `${fmtDate(e.start)} al ${fmtDate(e.releasedAt)}`], ['Horas acreditadas', `${e.hoursFinal || hoursOf(e)} horas`]],
    blocks:[{p:`Se hace constar que ${u.name} concluyó su servicio social cumpliendo con las horas, los reportes, el periodo mínimo de ${RULES.minMonths} meses y la evaluación satisfactoria de la dependencia.`},
      {h:'Verificación', p:`Cualquier persona puede comprobar esta constancia con el folio ${e.releaseFolio} en ${verifyUrl(e.releaseFolio)}`}],
    signer:'Oficina de Servicio Social', signNote:`Emitida automáticamente el ${fmtDate(e.releasedAt, true)}. Código ${await signCode(e.releaseFolio, st.control, e.releasedAt)}`, stamp:'Liberado'});
}
function downloadBlob(blob, name){
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

/* ================= Interfaz ================= */
const ui = {q:'', stage:'', log:'todos'};
function toast(msg, type='ok'){
  const box = $('#toasts'); if(!box) return;
  const t = document.createElement('div'); t.className = 'toast ' + type; t.setAttribute('role', type === 'error' ? 'alert' : 'status');
  t.textContent = msg; box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, type === 'error' ? 7000 : 4500);
}
const parseRoute = () => { const [name, ...rest] = (location.hash.replace(/^#\/?/, '') || '').split('/'); return {name, arg:decodeURIComponent(rest.join('/'))}; };
const go = r => { if(location.hash === '#/' + r) render(); else location.hash = '#/' + r; };

function receptorQueue(u){
  const mine = db.programs.filter(p => p.responsibleId === u.id).map(p => p.id);
  const exps = db.exps.filter(e => e.status === 'activo' && mine.includes(e.programId));
  return {
    accept:exps.filter(e => stageOf(e) === 'aceptacion'),
    reports:db.reports.filter(r => r.status === 'por_confirmar' && exps.some(e => e.id === r.expId)),
    evals:exps.filter(e => stageOf(e) === 'cierre' && !e.evaluation),
    exps:db.exps.filter(e => mine.includes(e.programId))
  };
}
const queueCount = q => q.accept.length + q.reports.length + q.evals.length;

const ROUTES = {
  inicio:       {label:'Mi servicio',  roles:['student'],  view:viewStudent},
  pendientes:   {label:'Pendientes',   roles:['receptor'], view:viewReceptorQueue, badge:u => queueCount(receptorQueue(u))},
  estudiantes:  {label:'Mis estudiantes', roles:['receptor'], view:viewReceptorStudents},
  panel:        {label:'Panel',        roles:['office'],   view:viewPanel},
  altas:        {label:'Solicitudes', roles:['office'], view:viewAltas},
  excepciones:  {label:'Excepciones',  roles:['office'],   view:viewExceptions, badge:() => openExceptions().length},
  expedientes:  {label:'Expedientes',  roles:['office'],   view:viewFiles},
  expediente:   {label:'Expediente',   roles:['office'],   view:viewFile, hidden:true},
  programas:    {label:'Programas',    roles:['office'],   view:viewPrograms},
  usuarios:     {label:'Usuarios',     roles:['office'],   view:viewUsers},
  bitacora:     {label:'Bitácora',     roles:['office'],   view:viewLog},
  presentacion: {label:'Presentación', roles:['office'],   view:viewDemo},
  avisos:       {label:'Avisos',       roles:['student','receptor','office'], view:viewNotices, hidden:true},
  cuenta:       {label:'Mi cuenta',    roles:['student','receptor','office'], view:viewAccount, hidden:true}
};
const HOME = {student:'inicio', receptor:'pendientes', office:'panel'};

function render(){
  const app = $('#app'); if(!app || !db) return;
  const {name, arg} = parseRoute();
  if(name === 'verificar'){ app.innerHTML = viewVerify(arg); document.title = 'Verificar constancia · Servicio Social'; return; }
  if(name === 'solicitar' && !me()){ app.innerHTML = viewRequest(); document.title = 'Solicitar servicio social'; $('#req-control')?.focus(); return; }
  const u = me();
  if(!u){ app.innerHTML = viewLogin(); document.title = 'Servicio Social en Línea · TecNM Matehuala'; $('#email')?.focus(); return; }
  let r = ROUTES[name];
  if(!r || !r.roles.includes(u.role)){ history.replaceState(null, '', '#/' + HOME[u.role]); r = ROUTES[HOME[u.role]]; }
  const routeName = Object.keys(ROUTES).find(k => ROUTES[k] === r);
  const unread = db.notifications.filter(n => n.userId === u.id && !n.read).length;
  const tabs = Object.entries(ROUTES).filter(([k, x]) => !x.hidden && x.roles.includes(u.role)).map(([k, x]) => {
    const b = x.badge ? x.badge(u) : 0;
    const cur = k === routeName || (routeName === 'expediente' && k === 'expedientes');
    return `<a href="#/${k}" class="tab${cur ? ' on' : ''}"${cur ? ' aria-current="page"' : ''}>${x.label}${b ? `<span class="count">${b}</span>` : ''}</a>`;
  }).join('');
  const off = offsetDays();
  app.innerHTML = `
  <header class="bar">
    <div class="bar-in">
      <a class="brand" href="#/${HOME[u.role]}" aria-label="Inicio"><span class="seal" aria-hidden="true">SS</span><span class="brand-t"><b>Servicio Social</b><small>TecNM Matehuala</small></span></a>
      <nav class="tabs" aria-label="Secciones">${tabs}</nav>
      <div class="bar-end">
        ${off ? `<a class="clock" href="#/presentacion" title="La fecha está adelantada para la presentación">Fecha simulada: ${fmtDate(today())}</a>` : ''}
        ${CLOUD ? `<span id="sync" class="sync ${Cloud.status}" title="Los datos se comparten en la nube">${SYNC_LABEL[Cloud.status]}</span>` : ''}
        <a class="bell${routeName === 'avisos' ? ' on' : ''}" href="#/avisos" aria-label="Avisos${unread ? `: ${unread} sin leer` : ''}">${ICON.bell}${unread ? `<span class="dot">${unread}</span>` : ''}</a>
        <details class="who"><summary><span class="avatar" aria-hidden="true">${esc(initials(u.name))}</span><span class="who-t"><b>${esc(firstName(u.name))}</b><small>${ROLE[u.role]}</small></span></summary>
          <div class="menu"><a href="#/cuenta">Mi cuenta</a><button type="button" data-click="logout">Cerrar sesión</button></div></details>
      </div>
    </div>
  </header>
  <main class="page" id="main">${r.view(u, arg)}</main>
  <footer class="foot">Prototipo académico · Automatiza tu Tec (SCC-1007) · Datos ficticios</footer>`;
  document.title = `${r.label} · Servicio Social`;
  const cur = $('.rail li.cur'); if(cur && cur.parentElement.scrollWidth > cur.parentElement.clientWidth) cur.parentElement.scrollLeft = cur.offsetLeft - 24;
}
const initials = n => String(n || '').replace(/^(Lic|Ing|Arq|C\.P|Mtro|Mtra|Dr|Dra)\.?\s+/i, '').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
const ICON = {
  bell:'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v3.6L4.3 15.4A1 1 0 0 0 5.2 17h13.6a1 1 0 0 0 .9-1.6L18 12.6V9a6 6 0 0 0-6-6Zm0 19a2.5 2.5 0 0 0 2.4-2h-4.8a2.5 2.5 0 0 0 2.4 2Z" fill="currentColor"/></svg>',
  check:'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  doc:'<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 2h7l4 4v12H5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 2v4h4M8 10h5M8 13h5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
};

/* ---------- Acceso ---------- */
function viewLogin(){
  const demo = [
    ['Estudiantes', [['alumno@demo.local','Ana, a la mitad de su servicio'],['pedro@demo.local','Pedro, recién registrado'],['jorge@demo.local','Jorge, a punto de liberar'],['mariana@demo.local','Mariana, ya liberada']]],
    ['Dependencia', [['ayuntamiento@demo.local','H. Ayuntamiento de Matehuala'],['inea@demo.local','INEA, plaza comunitaria']]],
    ['Oficina', [['oficina@demo.local','Oficina de Servicio Social']]]
  ];
  return `
  <div class="gate">
    <section class="gate-side">
      <div class="brand big"><span class="seal" aria-hidden="true">SS</span><span class="brand-t"><b>Servicio Social en Línea</b><small>${CAMPUS}</small></span></div>
      <div class="gate-copy">
        <h1>Tu servicio social, de la inscripción a la constancia, sin filas ni papeles.</h1>
        <ol class="gate-steps">
          <li><span><b>El estudiante</b> solicita su servicio con su número de control; el sistema revisa su kárdex y le crea su cuenta al instante.</span></li>
          <li><span>Después sigue una ruta de 9 pasos y siempre sabe qué le toca.</span></li>
          <li><span><b>La dependencia</b> acepta, confirma horas y evalúa con un clic.</span></li>
          <li><span><b>El sistema</b> genera los documentos, recuerda fechas y libera solo. La oficina solo abre el periodo de solicitudes y atiende casos especiales.</span></li>
        </ol>
      </div>
      <a class="gate-verify" href="#/verificar">Verificar una constancia de liberación</a>
    </section>
    <section class="gate-main">
      <div class="gate-card">
        <h2>Iniciar sesión</h2>
        <form class="form" data-action="login" novalidate>
          <label class="field"><span>Correo electrónico</span><input type="email" id="email" name="email" autocomplete="username" required></label>
          <label class="field"><span>Contraseña</span><input type="password" id="password" name="password" autocomplete="current-password" required></label>
          <button class="btn primary wide">Entrar</button>
        </form>
        <div class="cta-req"><p><b>¿Vas a iniciar tu servicio social?</b> Solicítalo con tu número de control; revisamos tus créditos al instante.</p><a class="btn wide" href="#/solicitar">Solicitar mi servicio social</a></div>
        <div class="demo">
          <h3>Cuentas de demostración</h3>
          <p class="muted">Contraseña de todas: <b>password</b>. Toca una para llenar el formulario.</p>
          ${demo.map(([g, list]) => `<div class="demo-g"><h4>${g}</h4>${list.map(([m, d]) => `<button type="button" class="demo-b" data-click="fill" data-email="${m}"><b>${esc(d)}</b><small>${m}</small></button>`).join('')}</div>`).join('')}
        </div>
      </div>
    </section>
  </div>`;
}
function viewRequest(){
  const w = requestWindow(); const r = ui.req || {}; const k = r.control ? kardexOf(r.control) : null;
  let result = '';
  if(!requestsOpen()) result = `<div class="verdict bad"><p class="v-head">El periodo de solicitudes está cerrado</p><p>${w.from && today() < w.from ? `Abre el ${fmtDate(w.from, true)}.` : 'La Oficina de Servicio Social anunciará el siguiente periodo.'}</p></div>`;
  else if(r.result === 'no_encontrado') result = `<div class="verdict bad"><p class="v-head">No encontramos el número de control ${esc(r.control)}</p><p>Revisa que esté bien escrito. Solo pueden solicitar estudiantes inscritos.</p></div>`;
  else if(r.result === 'ya_tiene') result = `<div class="verdict"><p class="v-head">Ya tienes cuenta</p><p>Entra con tu correo institucional ${esc(k.email)}. Si olvidaste tu contraseña, escribe a la Oficina de Servicio Social.</p><a class="btn primary" href="#/login">Iniciar sesión</a></div>`;
  else if(r.result === 'no_cumple') result = `<div class="verdict bad"><p class="v-head">Todavía no puedes iniciar</p><p>${esc(firstName(k.name))}, tu kárdex registra <b>${k.credits} %</b> de créditos y se requiere <b>${RULES.minCredits} %</b>. Te faltan ${(RULES.minCredits - k.credits).toFixed(1).replace('.0', '')} %. Podrás solicitarlo cuando los completes.</p></div>`;
  else if(r.result === 'cumple') result = `<div class="verdict ok"><p class="v-head">${ICON.check} Cumples los requisitos</p>
    <dl class="facts-dl"><dt>Nombre</dt><dd>${esc(k.name)}</dd><dt>Carrera</dt><dd>${esc(k.career)}</dd><dt>Semestre</dt><dd>${k.semester}°</dd><dt>Créditos</dt><dd>${k.credits} %</dd><dt>Correo institucional</dt><dd>${esc(k.email)}</dd></dl>
    <form class="form" data-action="requestConfirm"><input type="hidden" name="control" value="${esc(k.control)}">
      <label class="opt"><input type="checkbox" required> Soy ${esc(k.name)} y quiero iniciar mi servicio social.</label>
      <button class="btn primary">Confirmar y crear mi cuenta</button></form></div>`;
  return `
  <div class="verify">
    <a class="brand" href="#/login"><span class="seal" aria-hidden="true">SS</span><span class="brand-t"><b>Servicio Social en Línea</b><small>${CAMPUS}</small></span></a>
    <div><h1>Solicitar mi servicio social</h1><p class="muted" style="margin-top:8px">Escribe tu número de control. Revisamos tu kárdex al instante: si tienes ${RULES.minCredits} % de créditos o más, se crea tu cuenta y empiezas con la inducción en línea.${w.from && w.to ? ` Periodo de solicitudes: ${fmtDate(w.from)} al ${fmtDate(w.to)}.` : ''}</p></div>
    ${requestsOpen() ? `<form class="form inline" data-action="requestCheck"><label class="field grow"><span>Número de control</span><input id="req-control" name="control" required inputmode="numeric" autocomplete="off" maxlength="10" value="${esc(r.control || '')}"></label><button class="btn primary">Revisar</button></form>` : ''}
    ${result}
    <p class="muted fine">Para probar la demostración: 22010210 cumple; 23010199 no cumple.</p>
    <a class="link" href="#/login">Ya tengo cuenta: iniciar sesión</a>
  </div>`;
}
function viewVerify(arg){
  const f = String(arg || '').trim().toUpperCase();
  const e = f ? db.exps.find(x => x.releaseFolio === f) : null;
  const st = e && studentOfExp(e); const u = e && userOfExp(e); const p = e && programOf(e);
  return `
  <div class="verify">
    <a class="brand" href="#/login"><span class="seal" aria-hidden="true">SS</span><span class="brand-t"><b>Servicio Social en Línea</b><small>${CAMPUS}</small></span></a>
    <h1>Verificar constancia de liberación</h1>
    <form class="form inline" data-action="verify"><label class="field grow"><span>Folio de la constancia</span><input name="folio" value="${esc(f)}" placeholder="CL-2026-0001" required></label><button class="btn primary">Verificar</button></form>
    ${!f ? '<p class="muted">Escribe el folio que aparece en la constancia.</p>' : e ? `
      <div class="verified ok"><p class="v-head">${ICON.check} Constancia válida</p>
        <dl class="facts-dl"><dt>Folio</dt><dd>${esc(e.releaseFolio)}</dd><dt>Estudiante</dt><dd>${esc(u.name)}</dd><dt>Número de control</dt><dd>${esc(st.control)}</dd><dt>Carrera</dt><dd>${esc(st.career)}</dd>
        <dt>Programa</dt><dd>${esc(p ? p.name : '—')}</dd><dt>Horas</dt><dd>${e.hoursFinal || hoursOf(e)}</dd><dt>Fecha de liberación</dt><dd>${fmtDate(e.releasedAt, true)}</dd></dl></div>` :
      `<div class="verified bad"><p class="v-head">No existe una constancia con el folio ${esc(f)}</p><p>Revisa que esté escrito igual que en el documento. Si el problema sigue, la constancia no fue emitida por este sistema.</p></div>`}
    <a class="link" href="#/login">Ir al inicio de sesión</a>
  </div>`;
}

/* ---------- Componentes ---------- */
function routeRail(e, compact){
  const cur = stageOf(e); const ci = cur === 'baja' ? -1 : STEP_INDEX[cur];
  return `<ol class="rail${compact ? ' compact' : ''}" aria-label="Pasos del servicio social">${STEPS.map((s, i) => {
    const state = cur === 'liberado' || i < ci ? 'done' : i === ci ? 'cur' : 'next';
    return `<li class="${state}"${state === 'cur' ? ' aria-current="step"' : ''}><span class="dot" aria-hidden="true">${state === 'done' ? ICON.check : i + 1}</span><span class="rail-t"><b>${s.t}</b>${compact ? '' : `<small>${state === 'cur' && cur !== 'liberado' ? 'Ahora' : s.d}</small>`}</span></li>`;
  }).join('')}</ol>`;
}
function meter(e){
  const h = hoursOf(e); const pend = reportsOf(e).filter(r => r.status === 'por_confirmar').reduce((s, r) => s + r.hours, 0);
  const pct = x => Math.min(100, x / RULES.hours * 100);
  return `<div class="meter" role="img" aria-label="${h} de ${RULES.hours} horas confirmadas${pend ? `, ${pend} por confirmar` : ''}">
    <div class="meter-n"><b>${h}</b><span>de ${RULES.hours} horas</span></div>
    <div class="meter-bar"><i style="width:${pct(h)}%"></i>${pend ? `<i class="pend" style="left:${pct(h)}%;width:${Math.max(0, pct(h + pend) - pct(h))}%"></i>` : ''}${[100,200,300,400].map(x => `<s style="left:${x / RULES.hours * 100}%"></s>`).join('')}</div>
    ${pend ? `<p class="meter-note">${pend} horas por confirmar</p>` : ''}</div>`;
}
function docList(e){
  const ds = docsOf(e);
  if(!ds.length) return '<p class="muted">Tus documentos aparecerán aquí conforme avances. El sistema los genera y firma por ti.</p>';
  return `<ul class="docs">${ds.map(d => `<li><span class="doc-i">${ICON.doc}</span><span class="doc-t"><b>${esc(d.name)}</b><small>${esc(d.folio || '')} · ${fmtDate(d.at)}</small></span><button type="button" class="btn small" data-click="pdf" data-exp="${e.id}" data-k="${d.k}" data-id="${d.id || ''}">Descargar PDF</button></li>`).join('')}</ul>`;
}
function reportTable(e, opts={}){
  const reps = reportsOf(e);
  if(!reps.length) return '<p class="muted">Todavía no hay reportes.</p>';
  return `<div class="table"><table><thead><tr><th>Reporte</th><th>Enviado</th><th class="num">Horas</th><th>Estado</th></tr></thead><tbody>${reps.map(r => `<tr>
    <td><b>${reportLabel(r.period)}</b>${opts.detail ? `<small class="cell-note">${esc(r.activities)}</small>` : ''}</td><td>${fmtDate(r.at)}</td><td class="num">${r.hours}${r.originalHours ? `<small class="cell-note">reportó ${r.originalHours}</small>` : ''}</td>
    <td>${pill(r.status)}${r.status === 'por_confirmar' && !r.atypical ? `<small class="cell-note">Se confirma solo el ${fmtDate(addDays(dayOf(r.at), RULES.tacitDays))}</small>` : ''}${r.note ? `<small class="cell-note">${esc(r.note)}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
function pill(status){
  const tone = {por_confirmar:'wait', confirmado:'ok', tacito:'ok', corregido:'ok', rechazado:'bad'}[status] || 'neutral';
  return `<span class="pill ${tone}">${REPORT_STATUS[status] || status}</span>`;
}
const stagePill = e => { const s = stageOf(e); const t = s === 'liberado' ? 'ok' : s === 'baja' ? 'bad' : openExceptions().some(x => x.expId === e.id) ? 'warn' : 'neutral';
  return `<span class="pill ${t}">${s === 'baja' ? 'Baja' : STEPS[STEP_INDEX[s]].t}</span>`; };

/* ---------- Estudiante ---------- */
function viewStudent(u){
  const e = myExp(); if(!e) return '<p>No encontramos tu expediente. Escribe a la Oficina de Servicio Social.</p>';
  const st = studentOfExp(e); const p = programOf(e); const stage = stageOf(e);
  const showFacts = e.start;
  return `
  <div class="student">
    <aside class="side">
      <p class="hello">Hola, ${esc(firstName(u.name))}</p>
      ${routeRail(e)}
    </aside>
    <div class="work">
      <section class="now" aria-labelledby="now-h">${studentAction(e, st, p, stage)}</section>
      ${showFacts ? `<section class="block"><h2>Tu avance</h2>
        <div class="progress">${meter(e)}
          <dl class="facts-dl"><dt>Programa</dt><dd>${esc(p ? p.name : '—')}<small>${esc(p ? p.receiver : '')}</small></dd>
          <dt>Inicio</dt><dd>${fmtDate(e.start)}</dd><dt>Término mínimo</dt><dd>${fmtDate(e.end)}</dd>
          ${e.plan ? `<dt>Horario</dt><dd>${esc(e.plan.schedule)} (${e.plan.weeklyHours} h por semana)</dd>` : ''}</dl></div></section>` : ''}
      ${reportsOf(e).length ? `<section class="block"><h2>Reportes</h2>${reportTable(e)}</section>` : ''}
      <section class="block"><h2>Documentos</h2>${docList(e)}</section>
      ${['aceptacion','plan','servicio'].includes(stage) ? `<details class="danger-zone"><summary>Darme de baja del servicio social</summary>
        <form class="form" data-action="dropOut"><p>Se liberará tu lugar en el programa y tu expediente se cerrará. Tus horas no contarán para un nuevo registro.</p>
        <label class="field"><span>Motivo</span><input name="reason" required minlength="5"></label><button class="btn danger">Darme de baja</button></form></details>` : ''}
    </div>
  </div>`;
}

function studentAction(e, st, p, stage){
  const H = (t, sub) => `<p class="now-k">${stage === 'liberado' ? 'Terminaste' : stage === 'baja' ? 'Expediente cerrado' : `Paso ${STEP_INDEX[stage] + 1} de ${STEPS.length}`}</p><h1 id="now-h">${t}</h1>${sub ? `<p class="now-p">${sub}</p>` : ''}`;
  if(stage === 'baja') return H('Te diste de baja', `Fecha: ${fmtDate(e.droppedAt)}. Si quieres volver a empezar, comunícate con la Oficina de Servicio Social.`);
  if(stage === 'registro') return H('Estamos verificando tus créditos', `Registraste ${st.credits} % y se requiere ${RULES.minCredits} %. La oficina lo revisará con tu kárdex y te avisaremos aquí. No necesitas ir a ningún lado.`);
  if(stage === 'induccion') return H('Toma la inducción en línea', 'Lee las reglas y responde las 5 preguntas. Necesitas 4 aciertos; puedes intentarlo las veces que necesites.') + `
    <ul class="rules">
      <li>Debes cubrir <b>${RULES.hours} horas</b> en un periodo de <b>${RULES.minMonths} meses</b> como mínimo.</li>
      <li>Puedes empezar si tienes al menos <b>${RULES.minCredits} %</b> de tus créditos aprobados.</li>
      <li>Cada <b>dos meses</b> envías aquí un reporte de horas; la dependencia lo confirma.</li>
      <li>Si dejas de asistir sin avisar, tu servicio puede cancelarse y las horas no contar.</li>
      <li>Todos tus documentos se generan y firman en esta página; no imprimes nada.</li>
    </ul>
    <form class="form quiz" data-action="quiz">${QUIZ.map((x, i) => `<fieldset><legend>${i + 1}. ${x.q}</legend>${x.o.map((o, j) => `<label class="opt"><input type="radio" name="q${i}" value="${j}" required> ${o}</label>`).join('')}</fieldset>`).join('')}
    ${e.quizTries ? `<p class="note warn">Último intento: ${e.lastScore} de ${QUIZ.length}. Repasa las reglas e inténtalo otra vez.</p>` : ''}
    <button class="btn primary">Enviar respuestas</button></form>`;
  if(stage === 'programa'){
    const list = programsFor(st).filter(x => !(e.rejectedBy || []).includes(x.id));
    const free = list.filter(x => seatsUsed(x) < x.cupo);
    return H('Elige dónde harás tu servicio', `Estos son los programas para ${st.career} con lugares disponibles.${(e.rejectedBy || []).length ? ' La dependencia anterior no pudo recibirte; elige otra opción.' : ''}`) +
      (free.length ? `<form class="form" data-action="choose"><div class="choices">${free.map(x => `<label class="choice"><input type="radio" name="program" value="${x.id}" required>
        <span class="choice-b"><b>${esc(x.name)}</b><span>${esc(x.receiver)}</span><small>${esc(x.description || '')}</small><small>${esc(x.schedule || '')} · ${plural(x.cupo - seatsUsed(x), 'lugar libre', 'lugares libres')}</small></span></label>`).join('')}</div>
        <button class="btn primary">Elegir programa</button></form>` : '<p class="note warn">Por ahora no hay lugares para tu carrera. La oficina ya fue avisada y abrirá lugares; te notificaremos aquí.</p>');
  }
  if(stage === 'solicitud') return H('Revisa y firma tu solicitud', 'El sistema llenó tu solicitud y tu carta compromiso con tus datos. Revísalas y firma escribiendo tu nombre.') + `
    <dl class="facts-dl boxed"><dt>Nombre</dt><dd>${esc(nameOfExp(e))}</dd><dt>Control</dt><dd>${esc(st.control)}</dd><dt>Carrera</dt><dd>${esc(st.career)}, ${st.semester}° semestre</dd><dt>Créditos</dt><dd>${st.credits} %</dd><dt>Programa</dt><dd>${esc(p.name)}<small>${esc(p.receiver)}</small></dd></dl>
    <form class="form" data-action="sign">
      <fieldset><legend>Me comprometo a</legend>
        <label class="opt"><input type="checkbox" required> Cumplir ${RULES.hours} horas en al menos ${RULES.minMonths} meses, en el horario acordado.</label>
        <label class="opt"><input type="checkbox" required> Enviar mi reporte de horas cada dos meses.</label>
        <label class="opt"><input type="checkbox" required> Avisar si no puedo asistir o si quiero darme de baja.</label></fieldset>
      <label class="field"><span>Escribe tu nombre completo para firmar</span><input name="signature" required autocomplete="off" placeholder="${esc(nameOfExp(e))}"></label>
      <div class="actions"><button class="btn primary">Firmar y enviar a la dependencia</button><button type="button" class="btn ghost" data-click="changeProgram">Elegir otro programa</button></div>
    </form>`;
  if(stage === 'aceptacion'){
    const d = daysSince(e.requestedAt);
    return H(`Esperando a ${p.receiver}`, `Enviamos tu solicitud ${fmtWhen(e.requestedAt)}. La dependencia solo tiene que aceptarte con un clic.`) + `
      <ul class="timeline"><li class="done">Solicitud firmada y enviada <small>${fmtDate(e.requestedAt)}</small></li>
      <li class="${d >= RULES.remindAccept ? 'done' : ''}">Recordatorio automático a la dependencia <small>${fmtDate(addDays(dayOf(e.requestedAt), RULES.remindAccept))}</small></li>
      <li>Si no responde, la oficina interviene <small>${fmtDate(addDays(dayOf(e.requestedAt), RULES.escalateAccept))}</small></li></ul>
      <button type="button" class="btn ghost" data-click="changeProgram">Cancelar y elegir otro programa</button>`;
  }
  if(stage === 'plan') return H('Registra tu plan de trabajo', `¡${p.receiver} te aceptó! Acuerda tu horario con tu responsable y regístralo antes del ${fmtDate(e.planDue)}.`) + `
    <form class="form" data-action="plan">
      <label class="field"><span>Objetivo de tu servicio</span><textarea name="objective" rows="2" required minlength="40" maxlength="400" placeholder="¿Qué vas a lograr en la dependencia?"></textarea></label>
      <label class="field"><span>Actividades principales</span><textarea name="activities" rows="3" required minlength="40" maxlength="600" placeholder="Por ejemplo: captura de expedientes, atención a usuarios…"></textarea></label>
      <div class="row2"><label class="field"><span>Horas por semana</span><input type="number" name="weekly" min="4" max="40" value="20" required data-live="weekly"></label>
      <label class="field"><span>Horario</span><input name="schedule" required minlength="6" placeholder="Lunes a viernes de 8:00 a 12:00"></label></div>
      <p class="note" id="weekly-hint">${weeklyHint(20)}</p>
      <button class="btn primary">Guardar plan</button></form>`;
  if(stage === 'servicio'){
    const nr = nextReport(e); const h = hoursOf(e); const pend = reportsOf(e).filter(r => r.status === 'por_confirmar');
    if(nr && nr.isOpen) return H(`Envía tu ${reportLabel(nr.n).toLowerCase()}`, `${nr.redo ? `La dependencia rechazó tu reporte anterior: "${esc(nr.redo.note)}". ` : ''}Vence el ${fmtDate(nr.due)} (${relDays(nr.due)}). Cuenta las horas que hiciste en este bimestre.`) + `
      <form class="form" data-action="report"><input type="hidden" name="period" value="${nr.n}">
        <label class="field"><span>Horas de este periodo</span><input type="number" name="hours" min="1" max="${RULES.maxBimester}" required><small class="hint">Según tu plan esperamos hasta ${reportLimit(e)} horas. Si reportas más, la dependencia tendrá que confirmarlas una por una.</small></label>
        <label class="field"><span>¿Qué hiciste?</span><textarea name="activities" rows="4" required minlength="60" maxlength="800" placeholder="Describe tus actividades principales del periodo."></textarea></label>
        <button class="btn primary">Enviar reporte</button></form>`;
    if(pend.length) return H('Tu reporte está con la dependencia', pend.map(r => `${reportLabel(r.period)} (${r.hours} h): ${r.atypical ? 'como tiene más horas de las planeadas, la dependencia debe confirmarlo.' : `si no responde, se confirma solo el ${fmtDate(addDays(dayOf(r.at), RULES.tacitDays))}.`}`).join(' '));
    if(h >= RULES.hours) return H(`¡Completaste ${RULES.hours} horas!`, `Tu cierre se abre el ${fmtDate(e.end)}, cuando cumplas ${RULES.minMonths} meses. Te avisaremos ese día.`);
    if(nr) return H('Sigue con tus horas', `Tu ${reportLabel(nr.n).toLowerCase()} se abre el ${fmtDate(nr.open)} (${relDays(nr.open)}) y vence el ${fmtDate(nr.due)}. Te avisaremos cuando puedas enviarlo.`);
  }
  if(stage === 'cierre'){
    if(!e.finalReport) return H('Escribe tu reporte final', 'Es lo último que te falta. Cuando la dependencia registre tu evaluación, tu servicio se libera solo.') + `
      <form class="form" data-action="final">
        <label class="field"><span>Resumen de tu servicio</span><textarea name="summary" rows="4" required minlength="120" maxlength="1200" placeholder="¿Qué hiciste y a quién ayudaste?"></textarea></label>
        <label class="field"><span>Logros y aprendizajes</span><textarea name="achievements" rows="3" required minlength="40" maxlength="800"></textarea></label>
        <button class="btn primary">Enviar reporte final</button></form>`;
    return H('Falta la evaluación de la dependencia', `Entregaste tu reporte final. ${p.receiver} ya fue avisada. En cuanto registre tu evaluación, tu constancia se genera sola.`);
  }
  if(stage === 'liberado') return H('Tu servicio social está liberado', `Constancia ${e.releaseFolio}, emitida el ${fmtDate(e.releasedAt, true)} con ${e.hoursFinal || hoursOf(e)} horas.`) + `
    <div class="actions"><button type="button" class="btn primary" data-click="pdf" data-exp="${e.id}" data-k="constancia">Descargar constancia</button><a class="btn ghost" href="#/verificar/${e.releaseFolio}">Ver página de verificación</a></div>`;
  return H('Sin pasos pendientes', '');
}
function weeklyHint(w){
  w = Number(w) || 0; if(w <= 0) return '';
  const weeks = Math.ceil(RULES.hours / w); const months = Math.max(RULES.minMonths, Math.ceil(weeks / 4.33));
  return `Con ${w} horas por semana completas ${RULES.hours} horas en unas ${weeks} semanas: terminarías en ${months} meses aproximadamente.`;
}

/* ---------- Dependencia ---------- */
function rubric(prefix=''){
  return `<div class="rubric" role="group" aria-label="Evaluación">${CRITERIA.map((c, i) => `<fieldset class="rub-row"><legend>${c}</legend>${[4,3,2,1].map(v => `<label class="rub-opt"><input type="radio" name="${prefix}s${i}" value="${v}" required${v === 3 ? '' : ''}><span>${SCALE[v]}</span></label>`).join('')}</fieldset>`).join('')}</div>`;
}
function studentCard(e){
  const st = studentOfExp(e);
  return `<p class="task-who"><b>${esc(nameOfExp(e))}</b><span>${esc(st.career)} · ${st.semester}° semestre · control ${esc(st.control)}</span></p>`;
}
function viewReceptorQueue(u){
  const q = receptorQueue(u); const n = queueCount(q);
  const progs = db.programs.filter(p => p.responsibleId === u.id);
  return `
  <div class="head"><div><h1>${n ? plural(n, 'pendiente', 'pendientes') : 'Sin pendientes'}</h1>
    <p>${progs.map(p => esc(p.name)).join(', ') || 'No tienes programas asignados'}. Todo se resuelve aquí con un clic; no necesitas firmar ni enviar papeles.</p></div></div>
  ${!n ? `<div class="empty"><h2>Estás al día</h2><p>Te avisaremos cuando un estudiante solicite entrar, envíe un reporte o termine sus horas.</p></div>` : ''}
  ${q.accept.length ? `<section class="block"><h2>Solicitudes para entrar</h2><div class="tasks">${q.accept.map(e => { const st = studentOfExp(e); const p = programOf(e); return `
    <article class="task">${studentCard(e)}
      <p class="task-p">Quiere hacer su servicio en <b>${esc(p.name)}</b>. Créditos: ${st.credits} %. Inducción: ${e.induction.score} de ${QUIZ.length}. Solicitó ${fmtWhen(e.requestedAt)}.</p>
      <div class="actions"><form data-action="accept" data-id="${e.id}"><button class="btn primary">Aceptar a ${esc(firstName(nameOfExp(e)))}</button></form>
      <details class="more"><summary>No puedo recibirlo</summary><form class="form" data-action="decline" data-id="${e.id}"><label class="field"><span>Motivo (se le muestra al estudiante)</span><input name="reason" required minlength="5" placeholder="Por ejemplo: ya no tenemos lugares este periodo"></label><button class="btn danger">Rechazar solicitud</button></form></details></div>
    </article>`; }).join('')}</div></section>` : ''}
  ${q.reports.length ? `<section class="block"><h2>Reportes de horas por confirmar</h2><div class="tasks">${q.reports.map(r => { const e = byId('exps', r.expId); return `
    <article class="task${r.atypical ? ' flag' : ''}">${studentCard(e)}
      <p class="task-p"><b>${reportLabel(r.period)}: ${r.hours} horas.</b> ${esc(r.activities)}</p>
      ${r.atypical ? `<p class="note warn">Son más horas de las que permite su plan (${e.plan.weeklyHours} h por semana, hasta ${reportLimit(e)} por bimestre). Confírmalas o ajústalas.</p>` : `<p class="note">Si no respondes, se confirma solo el ${fmtDate(addDays(dayOf(r.at), RULES.tacitDays))}.</p>`}
      <div class="actions"><form data-action="confirmReport" data-id="${r.id}"><button class="btn primary">Confirmar ${r.hours} horas</button></form>
        <details class="more"><summary>Ajustar horas</summary><form class="form inline" data-action="adjustReport" data-id="${r.id}"><label class="field"><span>Horas reales</span><input type="number" name="hours" min="0" max="${RULES.maxBimester}" value="${Math.min(r.hours, reportLimit(e))}" required></label><label class="field grow"><span>Comentario</span><input name="note" placeholder="Opcional"></label><button class="btn">Confirmar con ajuste</button></form></details>
        <details class="more"><summary>Rechazar</summary><form class="form inline" data-action="rejectReport" data-id="${r.id}"><label class="field grow"><span>¿Qué debe corregir?</span><input name="note" required minlength="5"></label><button class="btn danger">Rechazar reporte</button></form></details></div>
    </article>`; }).join('')}</div></section>` : ''}
  ${q.evals.length ? `<section class="block"><h2>Evaluaciones finales</h2><div class="tasks">${q.evals.map(e => `
    <article class="task">${studentCard(e)}
      <p class="task-p">Completó ${hoursOf(e)} horas entre el ${fmtDate(e.start)} y el ${fmtDate(e.end)}. ${e.finalReport ? `Su reporte final: "${esc(e.finalReport.summary)}"` : 'Todavía no envía su reporte final.'}</p>
      <form class="form" data-action="evaluate" data-id="${e.id}">${rubric()}<label class="field"><span>Comentario (opcional)</span><input name="comment" maxlength="300"></label>
        <button class="btn primary">Registrar evaluación</button></form>
    </article>`).join('')}</div></section>` : ''}`;
}
function viewReceptorStudents(u){
  const q = receptorQueue(u);
  return `<div class="head"><div><h1>Mis estudiantes</h1><p>Quienes hacen o hicieron su servicio en tus programas.</p></div></div>
  ${q.exps.length ? expTable(q.exps, false) : '<div class="empty"><p>Todavía no tienes estudiantes.</p></div>'}`;
}
function expTable(exps, link){
  return `<div class="table"><table><thead><tr><th>Estudiante</th><th>Programa</th><th>Paso</th><th>Horas</th><th>Siguiente fecha</th></tr></thead><tbody>${exps.map(e => {
    const p = programOf(e); const h = hoursOf(e); const nxt = nextDate(e);
    return `<tr${link ? ` class="clickable" data-href="#/expediente/${e.id}"` : ''}><td>${link ? `<a href="#/expediente/${e.id}"><b>${esc(nameOfExp(e))}</b></a>` : `<b>${esc(nameOfExp(e))}</b>`}<small class="cell-note">${esc(studentOfExp(e).control)} · ${esc(studentOfExp(e).career)}</small></td>
      <td>${esc(p ? p.name : '—')}</td><td>${stagePill(e)}</td>
      <td><span class="mini" aria-label="${h} de ${RULES.hours} horas"><i style="width:${Math.min(100, h / RULES.hours * 100)}%"></i></span><small class="cell-note">${h} h</small></td>
      <td>${nxt ? `${esc(nxt.what)}<small class="cell-note">${fmtDate(nxt.date)}</small>` : '—'}</td></tr>`; }).join('')}</tbody></table></div>`;
}
function nextDate(e){
  const s = stageOf(e);
  if(s === 'aceptacion') return {what:'Respuesta de la dependencia', date:addDays(dayOf(e.requestedAt), RULES.escalateAccept)};
  if(s === 'plan') return {what:'Plan de trabajo', date:e.planDue};
  if(s === 'servicio'){ const nr = nextReport(e); if(nr) return {what:reportLabel(nr.n), date:nr.due}; return {what:'Se abre el cierre', date:e.end}; }
  if(s === 'cierre') return {what:e.finalReport ? 'Evaluación final' : 'Reporte final', date:addDays(e.closingAt, RULES.escalateEval)};
  if(s === 'liberado') return {what:'Liberado', date:e.releasedAt};
  return null;
}

/* ---------- Oficina ---------- */
function automationStats(){
  const decisions = db.events.filter(x => x.auto || x.role === 'office');
  const auto = decisions.filter(x => x.auto).length; const manual = decisions.length - auto;
  return {auto, manual, pct:decisions.length ? Math.round(auto / decisions.length * 100) : 100};
}
function viewPanel(){
  const act = activeExps(); const exc = openExceptions(); const s = automationStats();
  const released = db.exps.filter(e => e.status === 'liberado').length;
  const hours = db.reports.filter(r => COUNTED.includes(r.status)).reduce((a, r) => a + r.hours, 0);
  const byStage = STEPS.map(x => ({...x, n:x.k === 'liberado' ? released : act.filter(e => stageOf(e) === x.k).length}));
  const max = Math.max(1, ...byStage.map(x => x.n));
  const recent = db.events.filter(x => x.auto).slice(-7).reverse();
  return `
  <div class="head"><div><h1>Panel</h1><p>${fmtDate(today(), true)}${offsetDays() ? ' (fecha simulada)' : ''}</p></div></div>
  <section class="lead-stat ${exc.length ? 'warn' : 'ok'}">
    <p class="lead-n">${exc.length}</p>
    <div><h2>${exc.length === 1 ? 'caso necesita' : 'casos necesitan'} a la oficina</h2><p>Todo lo demás lo está resolviendo el sistema: ${s.pct} % de las decisiones del proceso se tomaron sin intervención de la oficina.</p>
    ${exc.length ? '<a class="btn primary" href="#/excepciones">Atender excepciones</a>' : ''}</div>
  </section>
  <section class="kpis">
    <div><b>${act.length}</b><span>expedientes activos</span></div>
    <div><b>${released}</b><span>liberados</span></div>
    <div><b>${hours.toLocaleString('es-MX')}</b><span>horas confirmadas</span></div>
    <div><b>${s.auto}</b><span>decisiones automáticas</span></div>
    <div><b>${s.manual}</b><span>decisiones de la oficina</span></div>
  </section>
  <div class="cols">
    <section class="block"><h2>¿En qué paso va cada estudiante?</h2>
      <ul class="funnel">${byStage.map(x => `<li><span class="f-l">${x.t}</span><span class="f-b"><i style="width:${x.n / max * 100}%"></i></span><b class="f-n">${x.n}</b></li>`).join('')}</ul></section>
    <section class="block"><h2>Lo último que hizo el sistema</h2>
      <ul class="feed">${recent.map(x => `<li><small>${fmtWhen(x.at)}</small>${esc(x.desc)}</li>`).join('')}</ul><a class="link" href="#/bitacora">Ver bitácora completa</a></section>
  </div>
  <section class="block"><h2>Ocupación de programas</h2>
    <ul class="funnel seats">${db.programs.filter(p => p.active !== false).map(p => { const u = seatsUsed(p); return `<li><span class="f-l">${esc(p.name)}<small>${esc(p.receiver)}</small></span><span class="f-b"><i style="width:${Math.min(100, u / p.cupo * 100)}%"></i></span><b class="f-n">${u}/${p.cupo}</b></li>`; }).join('')}</ul></section>`;
}

function excForm(x){
  const e = byId('exps', x.expId); const st = studentOfExp(e); const p = programOf(e);
  if(x.kind === 'creditos') return `<form class="form inline" data-action="setCredits" data-id="${e.id}"><label class="field"><span>Créditos según kárdex (%)</span><input type="number" name="credits" min="0" max="100" step="0.1" value="${st.credits}" required></label><button class="btn primary">Guardar créditos</button></form>`;
  if(x.kind === 'sin_cupo') return `<a class="btn primary" href="#/programas">Abrir lugares en programas</a>`;
  if(x.kind === 'aceptacion'){
    const alt = programsFor(st).filter(o => o.id !== e.programId && seatsUsed(o) < o.cupo);
    return `<div class="actions"><form data-action="acceptOnBehalf" data-id="${e.id}"><button class="btn primary">Aceptar en nombre de la dependencia</button></form>
      ${alt.length ? `<form class="form inline" data-action="reassign" data-id="${e.id}"><label class="field"><span>Cambiar a</span><select name="program">${alt.map(o => `<option value="${o.id}">${esc(o.name)} (${o.cupo - seatsUsed(o)} libres)</option>`).join('')}</select></label><button class="btn">Cambiar de programa</button></form>` : ''}</div>`;
  }
  if(x.kind === 'reporte'){ const r = byId('reports', x.reportId); return r ? `<p class="task-p">"${esc(r.activities)}"</p><form class="form inline" data-action="officeReport" data-id="${r.id}"><label class="field"><span>Horas a reconocer</span><input type="number" name="hours" min="0" max="${RULES.maxBimester}" value="${r.hours}" required></label>
      <button class="btn primary" name="decision" value="confirm">Confirmar horas</button><button class="btn danger" name="decision" value="reject">Rechazar reporte</button></form>` : ''; }
  if(x.kind === 'evaluacion') return `<form class="form" data-action="evaluate" data-id="${e.id}"><p class="muted">Llama a ${esc(p.receiver)} y registra su evaluación aquí.</p>${rubric()}<label class="field"><span>Comentario</span><input name="comment" maxlength="300"></label><button class="btn primary">Registrar evaluación</button></form>`;
  if(x.kind === 'eval_baja') return `<div class="actions"><form data-action="approveRelease" data-id="${e.id}"><button class="btn primary">Autorizar liberación</button></form><form data-action="officeDrop" data-id="${e.id}" data-reason="Evaluación no satisfactoria"><button class="btn danger">No acreditar (dar de baja)</button></form></div>`;
  if(x.kind === 'abandono') return `<div class="actions"><form data-action="grace" data-id="${e.id}"><button class="btn primary">Dar 15 días más</button></form><form data-action="officeDrop" data-id="${e.id}" data-reason="Abandono del servicio"><button class="btn danger">Dar de baja</button></form></div>`;
  return '';
}
/* Alta de estudiantes: la oficina escribe el número de control y el sistema consulta el kárdex (simulado) */
function lookupHtml(raw){
  const c = String(raw || '').trim().toUpperCase();
  if(c.length < 8) return '<p class="muted">Escribe los 8 dígitos del número de control.</p>';
  const k = kardexOf(c);
  if(!k) return `<div class="verdict bad"><p class="v-head">No se encontró ${esc(c)} en el kárdex</p><p>Revisa el número. Solo se pueden dar de alta estudiantes inscritos.</p></div>`;
  const st = studentByControl(c);
  if(st){ const e = expOfStudent(st.id); return `<div class="verdict"><p class="v-head">${esc(k.name)} ya tiene cuenta</p><p>${esc(userById(st.userId).email)} · paso: ${e ? STEPS[STEP_INDEX[stageOf(e)]] ? STEPS[STEP_INDEX[stageOf(e)]].t : 'Baja' : '—'}</p>${e ? `<a class="link" href="#/expediente/${e.id}">Ver expediente</a>` : ''}</div>`; }
  const ok = k.credits >= RULES.minCredits;
  return `<div class="verdict ${ok ? 'ok' : 'bad'}">
    <p class="v-head">${ok ? ICON.check + ' Cumple: puede iniciar su servicio social' : `No cumple: le faltan ${(RULES.minCredits - k.credits).toFixed(1).replace('.0', '')} % de créditos`}</p>
    <dl class="facts-dl"><dt>Nombre</dt><dd>${esc(k.name)}</dd><dt>Carrera</dt><dd>${esc(k.career)}</dd><dt>Semestre</dt><dd>${k.semester}°</dd>
    <dt>Créditos aprobados</dt><dd>${k.credits} %<span class="credit-bar" aria-hidden="true"><i style="width:${k.credits}%"></i><s style="left:${RULES.minCredits}%"></s></span></dd><dt>Correo</dt><dd>${esc(k.email)}</dd></dl>
    ${ok ? `<form data-action="registerStudent" data-control="${esc(k.control)}"><button class="btn primary">Dar de alta a ${esc(firstName(k.name))}</button></form>` : '<p class="muted">No se puede dar de alta hasta que alcance el mínimo. Vuelve a consultarlo el próximo semestre.</p>'}
  </div>`;
}
function viewAltas(){
  const w = requestWindow(); const open = requestsOpen();
  const reqs = (db.requests || []).slice().sort((a,b) => b.at.localeCompare(a.at)).slice(0, 12);
  const pending = (db.kardex || []).filter(k => !studentByControl(k.control));
  const approved = (db.requests || []).filter(r => r.result === 'aprobada').length;
  return `
  <div class="head"><div><h1>Solicitudes de servicio social</h1><p>Los estudiantes solicitan su servicio con su número de control. El sistema revisa el kárdex y crea la cuenta solo si cumplen el ${RULES.minCredits} % de créditos. Aquí solo decides cuándo se reciben solicitudes.</p></div></div>
  <section class="clockbox period ${open ? 'is-open' : 'is-closed'}">
    <p class="muted">Periodo de solicitudes</p>
    <p class="clock-d">${open ? 'Abierto' : 'Cerrado'}</p>
    <p class="muted">${w.from && w.to ? `Del ${fmtDate(w.from, true)} al ${fmtDate(w.to, true)}` : 'Sin fechas'}${open ? ` · cierra ${relDays(w.to)}` : ''}</p>
    <form class="form inline" data-action="setWindow" style="margin-top:16px">
      <label class="field"><span>Abre</span><input type="date" name="from" value="${w.from || today()}" required></label>
      <label class="field"><span>Cierra</span><input type="date" name="to" value="${w.to || addDays(today(), 30)}" required></label>
      <button class="btn primary">Guardar fechas</button>
      ${open ? '<button class="btn danger" name="close" value="1">Cerrar ahora</button>' : ''}</form>
  </section>
  <section class="block"><div class="block-h"><h2>Solicitudes recientes</h2><span class="muted">${plural(approved, 'cuenta creada', 'cuentas creadas')} automáticamente</span></div>
    ${reqs.length ? `<div class="table"><table><thead><tr><th>Fecha</th><th>Número de control</th><th>Estudiante</th><th>Resultado</th></tr></thead><tbody>${reqs.map(r => `<tr>
      <td>${fmtWhen(r.at)}</td><td>${esc(r.control)}</td><td>${esc(r.name || '—')}</td><td><span class="pill ${r.result === 'aprobada' ? 'ok' : r.result === 'ya_tiene' ? 'neutral' : 'bad'}">${REQ_RESULT[r.result]}</span></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Todavía no hay solicitudes.</p>'}</section>
  <details class="danger-zone"><summary>Alta manual (casos especiales)</summary>
    <div class="block lookup">
      <p class="muted">Solo si un estudiante no puede hacer su solicitud en línea. El sistema aplica la misma revisión de créditos.</p>
      <form class="form inline" data-action="lookup" role="search" style="margin-top:12px"><label class="field grow"><span>Número de control</span><input name="control" id="control" inputmode="numeric" autocomplete="off" maxlength="10" data-live="control" value="${esc(ui.lookup || '')}"></label><button class="btn">Consultar</button></form>
      <div id="lookup-result" aria-live="polite">${lookupHtml(ui.lookup)}</div>
      <p class="muted fine">${plural(pending.length, 'estudiante', 'estudiantes')} del kárdex sin cuenta. Kárdex simulado para la demostración; en el sistema real la consulta se haría al SII.</p>
    </div></details>`;
}
function viewExceptions(){
  const open = openExceptions().sort((a,b) => a.at.localeCompare(b.at));
  const closed = db.exceptions.filter(x => x.closed).sort((a,b) => b.closed.localeCompare(a.closed)).slice(0, 8);
  return `
  <div class="head"><div><h1>Excepciones</h1><p>Solo llegan aquí los casos que las reglas no pueden decidir solas. Muchas se cierran sin ti cuando la situación cambia.</p></div></div>
  ${open.length ? `<div class="tasks">${open.map(x => { const e = byId('exps', x.expId); return `
    <article class="task exc"><div class="task-top"><span class="pill warn">${EXC[x.kind]}</span><small>${fmtWhen(x.at)}</small></div>
      <p class="task-who"><a href="#/expediente/${e.id}"><b>${esc(nameOfExp(e))}</b></a><span>${esc(studentOfExp(e).career)} · ${esc(programOf(e) ? programOf(e).name : 'sin programa')}</span></p>
      <p class="task-p">${esc(x.detail)}</p>${excForm(x)}</article>`; }).join('')}</div>` : '<div class="empty"><h2>No hay excepciones</h2><p>El proceso está corriendo solo.</p></div>'}
  ${closed.length ? `<section class="block"><h2>Cerradas recientemente</h2><ul class="feed">${closed.map(x => `<li><small>${fmtWhen(x.closed)} · ${x.resolvedBy ? 'por la oficina' : 'se cerró sola'}</small><b>${EXC[x.kind]}</b>, ${esc(nameOfExp(byId('exps', x.expId)))}. ${esc(x.resolution)}</li>`).join('')}</ul></section>` : ''}`;
}
function viewFiles(){
  const q = ui.q.trim().toLowerCase();
  const list = db.exps.filter(e => (!ui.stage || stageOf(e) === ui.stage) && (!q || [nameOfExp(e), studentOfExp(e).control, (programOf(e) || {}).name].join(' ').toLowerCase().includes(q)))
    .sort((a,b) => STEP_INDEX[stageOf(a)] - STEP_INDEX[stageOf(b)] || nameOfExp(a).localeCompare(nameOfExp(b)));
  return `
  <div class="head"><div><h1>Expedientes</h1><p>${plural(db.exps.length, 'expediente', 'expedientes')}. Abre uno para ver su historial completo.</p></div></div>
  <form class="filters" data-action="filterFiles" role="search">
    <label class="field grow"><span>Buscar</span><input type="search" name="q" value="${esc(ui.q)}" placeholder="Nombre, número de control o programa"></label>
    <label class="field"><span>Paso</span><select name="stage"><option value="">Todos</option>${STEPS.map(s => `<option value="${s.k}"${ui.stage === s.k ? ' selected' : ''}>${s.t}</option>`).join('')}<option value="baja"${ui.stage === 'baja' ? ' selected' : ''}>Baja</option></select></label>
    <button class="btn">Filtrar</button></form>
  ${list.length ? expTable(list, true) : '<div class="empty"><p>Ningún expediente coincide con el filtro.</p></div>'}`;
}
function viewFile(u, arg){
  const e = byId('exps', arg); if(!e) return '<div class="empty"><p>No existe ese expediente.</p><a class="link" href="#/expedientes">Volver a expedientes</a></div>';
  const st = studentOfExp(e); const usr = userOfExp(e); const p = programOf(e);
  const ev = db.events.filter(x => x.expId === e.id).slice().reverse();
  const exc = openExceptions().filter(x => x.expId === e.id);
  return `
  <a class="back" href="#/expedientes">Expedientes</a>
  <div class="head"><div><h1>${esc(usr.name)}</h1><p>${esc(st.control)} · ${esc(st.career)} · ${st.semester}° semestre · ${st.credits} % de créditos · ${esc(usr.email)}</p></div>${stagePill(e)}</div>
  ${routeRail(e, true)}
  ${exc.length ? `<div class="tasks">${exc.map(x => `<article class="task exc"><div class="task-top"><span class="pill warn">${EXC[x.kind]}</span><small>${fmtWhen(x.at)}</small></div><p class="task-p">${esc(x.detail)}</p>${excForm(x)}</article>`).join('')}</div>` : ''}
  <div class="cols">
    <section class="block"><h2>Servicio</h2>${e.start ? meter(e) : ''}
      <dl class="facts-dl"><dt>Programa</dt><dd>${esc(p ? p.name : 'Sin elegir')}<small>${esc(p ? p.receiver : '')}</small></dd>
      <dt>Inducción</dt><dd>${e.induction ? `${e.induction.score} de ${QUIZ.length}, ${fmtDate(e.induction.at)}` : 'Pendiente'}</dd>
      <dt>Solicitud firmada</dt><dd>${fmtDate(e.signedAt)}</dd><dt>Aceptación</dt><dd>${fmtDate(e.acceptedAt)}${e.acceptedOnBehalf ? '<small>por la oficina</small>' : ''}</dd>
      <dt>Periodo</dt><dd>${e.start ? `${fmtDate(e.start)} al ${fmtDate(e.end)}` : '—'}</dd>
      ${e.evaluation ? `<dt>Evaluación</dt><dd>${evalAvg(e.evaluation).toFixed(1)} de 4</dd>` : ''}${e.releaseFolio ? `<dt>Constancia</dt><dd>${e.releaseFolio}</dd>` : ''}</dl></section>
    <section class="block"><h2>Documentos</h2>${docList(e)}</section>
  </div>
  <section class="block"><h2>Reportes</h2>${reportTable(e, {detail:true})}</section>
  <section class="block"><h2>Historial</h2><ul class="feed">${ev.map(x => logLine(x)).join('') || '<li>Sin movimientos.</li>'}</ul></section>
  ${e.status === 'activo' ? `<details class="danger-zone"><summary>Acciones de la oficina</summary><div class="actions">
    <form class="form inline" data-action="setCredits" data-id="${e.id}"><label class="field"><span>Créditos (%)</span><input type="number" name="credits" min="0" max="100" step="0.1" value="${st.credits}"></label><button class="btn">Corregir créditos</button></form>
    <form class="form inline" data-action="officeDrop" data-id="${e.id}" data-reason="Baja registrada por la oficina"><button class="btn danger">Dar de baja</button></form></div></details>` : ''}`;
}
const logLine = x => `<li class="${x.auto ? 'auto' : 'human'}"><small>${fmtDate(x.at)} · ${x.auto ? 'Sistema' : esc((userById(x.userId) || {}).name || ROLE[x.role] || 'Persona')}</small>${esc(x.desc)}</li>`;

function viewPrograms(){
  const receptors = db.users.filter(u => u.role === 'receptor');
  return `
  <div class="head"><div><h1>Programas</h1><p>Los estudiantes solo ven los programas activos de su carrera con lugares libres.</p></div></div>
  <div class="table"><table><thead><tr><th>Programa</th><th>Responsable</th><th>Carreras</th><th>Lugares</th><th></th></tr></thead><tbody>${db.programs.map(p => { const r = userById(p.responsibleId); return `<tr class="${p.active === false ? 'off' : ''}">
    <td><b>${esc(p.name)}</b><small class="cell-note">${esc(p.receiver)}</small></td><td>${esc(r ? r.name : '—')}<small class="cell-note">${esc(r ? r.email : '')}</small></td>
    <td>${p.careers.length ? p.careers.map(c => esc(c.replace('Ingeniería en ', 'Ing. en ').replace('Ingeniería ', 'Ing. '))).join('<br>') : 'Todas'}</td>
    <td><form class="form inline tight" data-action="setCupo" data-id="${p.id}"><input type="number" name="cupo" min="0" max="200" value="${p.cupo}" aria-label="Lugares de ${esc(p.name)}"><button class="btn small">Guardar</button></form><small class="cell-note">${seatsUsed(p)} ocupados</small></td>
    <td><button type="button" class="btn small ghost" data-click="toggleProgram" data-id="${p.id}">${p.active === false ? 'Activar' : 'Pausar'}</button></td></tr>`; }).join('')}</tbody></table></div>
  <section class="block"><h2>Registrar programa</h2>
    <form class="form grid" data-action="createProgram">
      <label class="field"><span>Nombre del programa</span><input name="name" required minlength="5"></label>
      <label class="field"><span>Dependencia</span><input name="receiver" required minlength="3"></label>
      <label class="field"><span>Responsable</span><select name="resp"><option value="new">Nueva persona…</option>${receptors.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></label>
      <label class="field"><span>Nombre del responsable (si es nueva)</span><input name="respName"></label>
      <label class="field"><span>Correo del responsable (si es nueva)</span><input type="email" name="respEmail"></label>
      <label class="field"><span>Lugares</span><input type="number" name="cupo" min="1" max="200" value="5" required></label>
      <label class="field"><span>Horario</span><input name="schedule" placeholder="Lunes a viernes, mañanas"></label>
      <label class="field"><span>Descripción</span><input name="description" maxlength="200"></label>
      <fieldset class="field full"><legend>Carreras (sin marcar = todas)</legend><div class="checks">${CAREERS.map(c => `<label class="opt"><input type="checkbox" name="careers" value="${c}"> ${c}</label>`).join('')}</div></fieldset>
      <div class="full"><button class="btn primary">Registrar programa</button><p class="muted">Si el responsable es nuevo, se le crea su cuenta con la contraseña temporal <b>cambiar123</b>.</p></div>
    </form></section>`;
}
function viewUsers(u){
  const list = db.users.slice().sort((a,b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
  return `
  <div class="head"><div><h1>Usuarios</h1><p>Los estudiantes se dan de alta en Altas, con su número de control. Aquí das de alta a la oficina y a las dependencias, desactivas cuentas y restableces contraseñas.</p></div></div>
  <div class="table"><table><thead><tr><th>Nombre</th><th>Perfil</th><th>Estado</th><th>Contraseña</th><th></th></tr></thead><tbody>${list.map(x => `<tr class="${x.active ? '' : 'off'}">
    <td><b>${esc(x.name)}</b><small class="cell-note">${esc(x.email)}</small></td><td>${ROLE[x.role]}</td><td>${x.active ? '<span class="pill ok">Activa</span>' : '<span class="pill bad">Desactivada</span>'}</td>
    <td><form class="form inline tight" data-action="resetPassword" data-id="${x.id}"><input name="password" minlength="6" required placeholder="Nueva contraseña" aria-label="Nueva contraseña de ${esc(x.name)}"><button class="btn small">Cambiar</button></form></td>
    <td>${x.id === u.id ? '<small>Tu cuenta</small>' : `<button type="button" class="btn small ghost" data-click="toggleUser" data-id="${x.id}">${x.active ? 'Desactivar' : 'Activar'}</button>`}</td></tr>`).join('')}</tbody></table></div>
  <section class="block"><h2>Dar de alta</h2>
    <form class="form grid" data-action="createUser">
      <label class="field"><span>Nombre completo</span><input name="name" required minlength="5"></label>
      <label class="field"><span>Correo</span><input type="email" name="email" required></label>
      <label class="field"><span>Perfil</span><select name="role"><option value="receptor">Dependencia</option><option value="office">Oficina de Servicio Social</option></select></label>
      <label class="field"><span>Contraseña temporal</span><input name="password" value="cambiar123" minlength="6" required></label>
      <div class="full"><button class="btn primary">Dar de alta</button></div></form></section>`;
}
function viewLog(){
  const f = ui.log;
  const list = db.events.filter(x => f === 'todos' || (f === 'sistema' ? x.auto : !x.auto)).slice().reverse().slice(0, 150);
  const s = automationStats();
  return `
  <div class="head"><div><h1>Bitácora</h1><p>Cada decisión queda registrada con quién la tomó. Sistema: ${s.auto}. Oficina: ${s.manual}.</p></div></div>
  <div class="seg" role="group" aria-label="Filtrar">${[['todos','Todo'],['sistema','Del sistema'],['personas','De personas']].map(([k, l]) => `<button type="button" class="${f === k ? 'on' : ''}" aria-pressed="${f === k}" data-click="logFilter" data-f="${k}">${l}</button>`).join('')}</div>
  <ul class="feed big">${list.map(x => logLine(x).replace('<li class="', `<li class="`)).join('')}</ul>`;
}
function upcoming(){
  const out = [];
  activeExps().forEach(e => {
    const s = stageOf(e); const n = nameOfExp(e);
    if(s === 'aceptacion'){
      const r = addDays(dayOf(e.requestedAt), RULES.remindAccept), x = addDays(dayOf(e.requestedAt), RULES.escalateAccept);
      if(r > today()) out.push({date:r, what:`Recordatorio automático a la dependencia de ${n}`});
      if(x > today()) out.push({date:x, what:`Si la dependencia no responde, ${n} pasa a la oficina`});
    }
    reportsOf(e).filter(r => r.status === 'por_confirmar').forEach(r => out.push(r.atypical
      ? {date:addDays(dayOf(r.at), RULES.escalateReport), what:`${reportLabel(r.period)} atípico de ${n} pasa a la oficina si nadie lo confirma`}
      : {date:addDays(dayOf(r.at), RULES.tacitDays), what:`${reportLabel(r.period)} de ${n} (${r.hours} h) se confirma solo`}));
    if(s === 'servicio'){
      const nr = nextReport(e);
      if(nr){ if(nr.open > today()) out.push({date:nr.open, what:`Se abre el ${reportLabel(nr.n).toLowerCase()} de ${n} y se le avisa`});
        const ab = addDays(nr.due, RULES.abandonDays); if(ab > today()) out.push({date:ab, what:`Si ${n} no envía su ${reportLabel(nr.n).toLowerCase()}, se marca posible abandono`}); }
      else if(hoursOf(e) >= RULES.hours) out.push({date:e.end, what:`Se abre el cierre de ${n}`});
    }
    if(s === 'cierre' && !e.evaluation) out.push({date:addDays(e.closingAt, RULES.escalateEval), what:`Si no llega la evaluación de ${n}, pasa a la oficina`});
  });
  return out.filter(x => x.date >= today()).sort((a,b) => a.date.localeCompare(b.date)).slice(0, 12);
}
function viewDemo(){
  const up = upcoming();
  return `
  <div class="head"><div><h1>Modo presentación</h1><p>El servicio social dura meses. Adelanta la fecha para mostrar en vivo cómo el sistema confirma reportes, manda recordatorios, escala casos y libera estudiantes sin que nadie intervenga.</p></div></div>
  <section class="clockbox"><p class="muted">Fecha del sistema</p><p class="clock-d">${fmtDate(today(), true)}</p>${offsetDays() ? `<p class="muted">${plural(offsetDays(), 'día', 'días')} adelante de la fecha real</p>` : '<p class="muted">Es la fecha real</p>'}
    <div class="actions">${[[1,'+1 día'],[5,'+5 días'],[7,'+1 semana'],[30,'+1 mes'],[61,'+2 meses']].map(([d, l]) => `<button type="button" class="btn" data-click="advance" data-days="${d}">${l}</button>`).join('')}
    ${offsetDays() ? '<button type="button" class="btn ghost" data-click="advance" data-days="reset">Volver a hoy</button>' : ''}</div></section>
  <section class="block"><h2>Lo que el sistema hará solo</h2>${up.length ? `<ul class="agenda">${up.map(x => `<li><b>${fmtDate(x.date)}</b><small>${relDays(x.date)}</small><span>${esc(x.what)}</span></li>`).join('')}</ul>` : '<p class="muted">No hay acciones automáticas programadas.</p>'}</section>
  <section class="block"><h2>Guion sugerido</h2><ol class="script">
    <li>Entra como <b>pedro@demo.local</b>: toma la inducción, elige programa y firma. La solicitud llega al Ayuntamiento.</li>
    <li>Entra como <b>ayuntamiento@demo.local</b>: acepta a Pedro y a Diego, confirma el reporte de Carlos y evalúa a Jorge. Jorge queda liberado al instante.</li>
    <li>Entra como <b>mariana@demo.local</b> o abre <a href="#/verificar/${(db.exps.find(e => e.releaseFolio) || {}).releaseFolio || ''}">la verificación</a> para mostrar la constancia con folio.</li>
    <li>Regresa aquí y adelanta 1 semana: los reportes se confirman solos y aparecen nuevas excepciones en el panel.</li></ol></section>
  <section class="block"><h2>Restablecer</h2><p class="muted">Borra todos los cambios ${CLOUD ? 'de todos los usuarios en la nube ' : ''}y vuelve a cargar los datos de demostración.</p><button type="button" class="btn danger" data-click="reset">Restablecer datos de demostración</button></section>`;
}

/* ---------- Comunes ---------- */
function viewNotices(u){
  const list = db.notifications.filter(n => n.userId === u.id).slice().reverse();
  const html = `<div class="head"><div><h1>Avisos</h1><p>El sistema te avisa aquí de cada cambio y de cada fecha.</p></div></div>
  ${list.length ? `<ul class="notices">${list.map(n => `<li class="${n.read ? '' : 'new'}"><small>${fmtWhen(n.at)}</small><span>${esc(n.msg)}</span>${n.link ? `<a class="link" href="#/${n.link}">Ir</a>` : ''}</li>`).join('')}</ul>` : '<div class="empty"><p>No tienes avisos.</p></div>'}`;
  if(list.some(n => !n.read)){ list.forEach(n => n.read = true); save(); }
  return html;
}
function viewAccount(u){
  const st = u.role === 'student' ? studentOfUser(u.id) : null;
  return `<div class="head"><div><h1>Mi cuenta</h1><p>${esc(u.name)} · ${esc(u.email)} · ${ROLE[u.role]}${st ? ` · control ${esc(st.control)}` : ''}</p></div></div>
  <section class="block narrow"><h2>Cambiar contraseña</h2>
    <form class="form" data-action="changePassword">
      <label class="field"><span>Contraseña actual</span><input type="password" name="current" required autocomplete="current-password"></label>
      <label class="field"><span>Nueva contraseña</span><input type="password" name="password" required minlength="6" autocomplete="new-password"></label>
      <label class="field"><span>Repite la nueva contraseña</span><input type="password" name="password2" required minlength="6" autocomplete="new-password"></label>
      <button class="btn primary">Cambiar contraseña</button></form></section>`;
}

/* ================= Acciones ================= */
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const fail = msg => { toast(msg, 'error'); return false; };
function done(msg, type='ok'){ runEngine(); save(); render(); if(msg) toast(msg, type); }
const expFor = id => byId('exps', id);
function ownsExp(e){ const u = me(); if(!u || !e) return false; if(u.role === 'office') return true; const p = programOf(e); return u.role === 'receptor' && p && p.responsibleId === u.id; }
const scoresFrom = (fd, prefix='') => CRITERIA.map((_, i) => Number(fd.get(prefix + 's' + i)));
function startService(e, byOffice){
  e.acceptedAt = nowISO(); e.acceptedBy = me().id; e.acceptedOnBehalf = !!byOffice;
  e.start = today(); e.end = addMonths(e.start, RULES.minMonths); e.planDue = addDays(e.start, RULES.planDays); e.folios.aceptacion = folio('CA');
  const p = programOf(e);
  logEvent(`${p.receiver} aceptó a ${nameOfExp(e)} en ${p.name}${byOffice ? ' por la oficina en nombre de la dependencia' : ''}. Inicio ${fmtDate(e.start)}, término mínimo ${fmtDate(e.end)}.`, e.id, false, 'aceptacion');
  notify(userOfExp(e).id, `acc-${e.id}-${e.acceptedAt}`, `${p.receiver} te aceptó. Registra tu plan de trabajo antes del ${fmtDate(e.planDue)}.`, 'inicio');
}
function dropExp(e, reason){
  e.status = 'baja'; e.droppedAt = nowISO(); e.dropReason = reason;
  db.exceptions.filter(x => x.expId === e.id && !x.closed).forEach(x => { x.closed = nowISO(); x.resolution = 'Expediente dado de baja.'; x.resolvedBy = me().id; });
  logEvent(`Baja de ${nameOfExp(e)}. Motivo: ${reason}`, e.id, false, 'baja');
  const p = programOf(e); if(p) notify(p.responsibleId, `baja-${e.id}`, `${nameOfExp(e)} se dio de baja de ${p.name}.`, 'estudiantes');
}

/* Alta desde el kárdex: solo si cumple el mínimo de créditos */
async function createStudentFromKardex(control, bySelf){
  const k = kardexOf(control);
  if(!k) return fail('Ese número de control no está en el kárdex.');
  if(studentByControl(k.control)) return fail(`${k.name} ya tiene cuenta.`);
  if(k.credits < RULES.minCredits) return fail(`${k.name} tiene ${k.credits} % de créditos; se requiere ${RULES.minCredits} %.`);
  if(db.users.some(u => norm(u.email) === norm(k.email))) return fail(`Ya existe una cuenta con ${k.email}.`);
  const uid = nextId('users');
  db.users.push({id:uid, name:k.name, email:k.email, pass:await hashPw(k.control), role:'student', active:true, created:nowISO()});
  const sid = nextId('students');
  db.students.push({id:sid, userId:uid, control:k.control, career:k.career, semester:k.semester, credits:k.credits, created:nowISO()});
  const eid = nextId('exps');
  db.exps.push({id:eid, studentId:sid, programId:null, status:'activo', created:nowISO(), induction:null, signedAt:null, signName:'', requestedAt:null, acceptedAt:null,
    start:null, end:null, planDue:null, plan:null, closingAt:null, finalReport:null, evaluation:null, evalApproved:false, releaseFolio:null, releasedAt:null, folios:{}, rejectedBy:[], graceUntil:null});
  logEvent(bySelf ? `${k.name} (${k.control}) solicitó su servicio social; el kárdex confirma ${k.credits} % de créditos y se creó su cuenta automáticamente.` : `Alta manual de ${k.name} (${k.control}): el kárdex confirma ${k.credits} % de créditos.`, eid, !!bySelf, 'registro');
  logRequest(k.control, 'aprobada', k.name);
  notify(uid, `welcome-${uid}`, 'Bienvenida/o al servicio social. Tu primer paso es la inducción en línea.', 'inicio');
  return k;
}

const actions = {
  async login(fd){
    const email = norm(fd.get('email')); const pw = String(fd.get('password') || '');
    const u = db.users.find(x => norm(x.email) === email);
    if(!u || u.pass !== await hashPw(pw)) return fail('El correo o la contraseña no coinciden.');
    if(!u.active) return fail('Tu cuenta está desactivada. Escribe a la Oficina de Servicio Social.');
    sessionStorage.setItem(SESSION_KEY, u.id);
    runEngine(); save();
    const n = db.notifications.filter(x => x.userId === u.id && !x.read).length;
    go(HOME[u.role]); toast(`Hola, ${firstName(u.name)}.${n ? ` Tienes ${plural(n, 'aviso nuevo', 'avisos nuevos')}.` : ''}`);
  },
  requestCheck(fd){
    const c = String(fd.get('control') || '').trim().toUpperCase(); const k = kardexOf(c);
    if(!requestsOpen()){ ui.req = {}; return render(); }
    const result = !k ? 'no_encontrado' : studentByControl(c) ? 'ya_tiene' : k.credits < RULES.minCredits ? 'no_cumple' : 'cumple';
    ui.req = {control:c, result};
    if(result !== 'cumple'){ logRequest(c, result, k ? k.name : ''); save(); }
    render();
  },
  async requestConfirm(fd){
    const c = String(fd.get('control') || '').trim().toUpperCase();
    if(!requestsOpen()) return fail('El periodo de solicitudes se cerró.') || render();
    const k = await createStudentFromKardex(c, true); if(!k) return;
    const u = db.users.find(x => norm(x.email) === norm(k.email));
    sessionStorage.setItem(SESSION_KEY, u.id); ui.req = {};
    go('inicio'); done(`Tu cuenta está lista. Usuario: ${k.email} · Contraseña inicial: tu número de control. En el sistema real te llegaría a tu correo institucional.`);
  },
  setWindow(fd){
    if(!can('office')) return;
    const w = db.requestWindow = db.requestWindow || {};
    if(fd.get('close')){ w.to = addDays(today(), -1); if(w.from > w.to) w.from = w.to; logEvent('La oficina cerró el periodo de solicitudes.', null, false, 'periodo'); return done('Periodo de solicitudes cerrado.', 'warn'); }
    const from = String(fd.get('from')), to = String(fd.get('to'));
    if(!from || !to || to < from) return fail('La fecha de cierre debe ser posterior a la de apertura.');
    w.from = from; w.to = to;
    logEvent(`Periodo de solicitudes: ${fmtDate(from)} al ${fmtDate(to)}.`, null, false, 'periodo');
    done(`Periodo guardado: del ${fmtDate(from)} al ${fmtDate(to)}.`);
  },
  lookup(fd){ ui.lookup = String(fd.get('control') || '').trim().toUpperCase(); render(); },
  async registerStudent(fd, form){ if(!can('office')) return; const r = await createStudentFromKardex(form.dataset.control); if(r){ ui.lookup = ''; done(`Alta de ${r.name}. Usuario: ${r.email} · Contraseña inicial: ${r.control}`); } },
  async registerAll(){
    if(!can('office')) return;
    const list = (db.kardex || []).filter(k => !studentByControl(k.control) && k.credits >= RULES.minCredits);
    if(!list.length) return;
    if(!confirm(`¿Dar de alta a ${plural(list.length, 'estudiante', 'estudiantes')}? Cada uno recibe su acceso con su correo institucional y su número de control como contraseña inicial.`)) return;
    for(const k of list) await createStudentFromKardex(k.control);
    done(`${plural(list.length, 'estudiante dado', 'estudiantes dados')} de alta. Su ruta de servicio social ya empezó.`);
  },
  verify(fd){ go('verificar/' + encodeURIComponent(String(fd.get('folio')).trim().toUpperCase())); },

  /* Estudiante */
  quiz(fd){
    const e = myExp(); if(!e || stageOf(e) !== 'induccion') return;
    const score = QUIZ.filter((x, i) => Number(fd.get('q' + i)) === x.a).length;
    e.quizTries = (e.quizTries || 0) + 1; e.lastScore = score;
    if(score < RULES.quizPass){ logEvent(`${nameOfExp(e)} no aprobó la inducción (${score} de ${QUIZ.length}).`, e.id, true, 'induccion'); return done(`Obtuviste ${score} de ${QUIZ.length}. Necesitas ${RULES.quizPass}. Vuelve a leer las reglas e inténtalo de nuevo.`, 'warn'); }
    e.induction = {score, at:nowISO()};
    logEvent(`${nameOfExp(e)} aprobó la inducción en línea con ${score} de ${QUIZ.length}.`, e.id, true, 'induccion');
    done(`Aprobaste la inducción con ${score} de ${QUIZ.length}. Ahora elige tu programa.`);
  },
  choose(fd){
    const e = myExp(); const st = e && studentOfExp(e); if(!e || stageOf(e) !== 'programa') return;
    const p = byId('programs', fd.get('program'));
    if(!p || !programsFor(st).includes(p) || seatsUsed(p) >= p.cupo) return fail('Ese programa ya no tiene lugares. Elige otro.') || render();
    e.programId = p.id;
    logEvent(`${nameOfExp(e)} eligió ${p.name}. El sistema generó su solicitud y carta compromiso.`, e.id, true, 'programa');
    done(`Elegiste ${p.name}. Revisa y firma tu solicitud.`);
  },
  sign(fd){
    const e = myExp(); if(!e || stageOf(e) !== 'solicitud') return;
    if(norm(fd.get('signature')) !== norm(nameOfExp(e))) return fail('La firma debe ser tu nombre completo tal como aparece arriba.');
    e.signedAt = nowISO(); e.signName = String(fd.get('signature')).trim(); e.requestedAt = nowISO();
    e.folios.solicitud = folio('SS'); e.folios.compromiso = folio('CC');
    const p = programOf(e);
    logEvent(`${nameOfExp(e)} firmó su solicitud (${e.folios.solicitud}); se envió a ${p.receiver}.`, e.id, true, 'solicitud');
    notify(p.responsibleId, `req-${e.id}-${e.requestedAt}`, `${nameOfExp(e)} solicita hacer su servicio en ${p.name}. Acéptalo con un clic.`, 'pendientes');
    done(`Solicitud firmada y enviada a ${p.receiver}.`);
  },
  plan(fd){
    const e = myExp(); if(!e || stageOf(e) !== 'plan') return;
    const objective = String(fd.get('objective')).trim(), activities = String(fd.get('activities')).trim(), weekly = Number(fd.get('weekly')), schedule = String(fd.get('schedule')).trim();
    if(words(objective) < 8 || words(activities) < 8) return fail('Describe tu objetivo y tus actividades con al menos 8 palabras cada uno.');
    if(!(weekly >= 4 && weekly <= 40)) return fail('Las horas por semana deben estar entre 4 y 40.');
    e.plan = {objective, activities, weeklyHours:weekly, schedule, at:nowISO(), folio:folio('PT')};
    logEvent(`Plan de trabajo de ${nameOfExp(e)} validado automáticamente (${weekly} h por semana).`, e.id, true, 'plan');
    const nr = nextReport(e);
    done(`Plan guardado. Tu primer reporte se abre el ${fmtDate(nr ? nr.open : e.end)}.`);
  },
  report(fd){
    const e = myExp(); if(!e) return; const nr = nextReport(e);
    if(!nr || !nr.isOpen || Number(fd.get('period')) !== nr.n) return fail('Ese reporte no está abierto en este momento.') || render();
    const hours = Math.round(Number(fd.get('hours'))); const activities = String(fd.get('activities')).trim();
    if(!(hours >= 1 && hours <= RULES.maxBimester)) return fail(`Las horas deben estar entre 1 y ${RULES.maxBimester}.`);
    if(words(activities) < 10) return fail('Describe tus actividades con al menos 10 palabras.');
    const atypical = hours > reportLimit(e);
    const r = {id:nextId('reports'), expId:e.id, period:nr.n, hours, activities, at:nowISO(), status:'por_confirmar', atypical, decidedAt:null, note:'', folio:folio('RB')};
    db.reports.push(r);
    const p = programOf(e);
    logEvent(`${nameOfExp(e)} envió su ${reportLabel(nr.n).toLowerCase()} (${hours} h)${atypical ? '; el sistema lo marcó como atípico y pidió confirmación expresa' : ''}.`, e.id, true, 'reporte');
    notify(p.responsibleId, `rep-${r.id}`, atypical ? `${nameOfExp(e)} reportó ${hours} h, más de lo planeado. Confírmalas o ajústalas.` : `${nameOfExp(e)} reportó ${hours} h. Se confirman solas el ${fmtDate(addDays(today(), RULES.tacitDays))} si no respondes.`, 'pendientes');
    done(atypical ? 'Reporte enviado. Como tiene más horas de las planeadas, la dependencia debe confirmarlo.' : `Reporte enviado. Se confirma solo el ${fmtDate(addDays(today(), RULES.tacitDays))} si la dependencia no responde antes.`, atypical ? 'warn' : 'ok');
  },
  final(fd){
    const e = myExp(); if(!e || stageOf(e) !== 'cierre' || e.finalReport) return;
    const summary = String(fd.get('summary')).trim(), achievements = String(fd.get('achievements')).trim();
    if(words(summary) < 20) return fail('Tu resumen necesita al menos 20 palabras.');
    e.finalReport = {summary, achievements, at:nowISO()};
    logEvent(`${nameOfExp(e)} entregó su reporte final.`, e.id, true, 'cierre');
    const p = programOf(e); notify(p.responsibleId, `final-${e.id}`, `${nameOfExp(e)} entregó su reporte final. Solo falta tu evaluación.`, 'pendientes');
    done(e.evaluation ? '' : 'Reporte final enviado. Falta la evaluación de la dependencia.');
    if(e.status === 'liberado') toast(`¡Listo! Tu servicio quedó liberado. Constancia ${e.releaseFolio}.`);
  },
  dropOut(fd){
    const e = myExp(); if(!e || e.status !== 'activo') return;
    if(!confirm('¿Seguro que quieres darte de baja? Esta acción no se puede deshacer.')) return;
    dropExp(e, String(fd.get('reason')).trim()); done('Te diste de baja.', 'warn');
  },

  /* Dependencia */
  accept(fd, form){
    const e = expFor(form.dataset.id); if(!ownsExp(e) || stageOf(e) !== 'aceptacion') return fail('Esta solicitud ya fue atendida.') || render();
    startService(e, false); done(`Aceptaste a ${nameOfExp(e)}. El sistema generó su carta de aceptación y le avisó.`);
  },
  decline(fd, form){
    const e = expFor(form.dataset.id); if(!ownsExp(e) || stageOf(e) !== 'aceptacion') return;
    const p = programOf(e); const reason = String(fd.get('reason')).trim();
    e.rejectedBy = (e.rejectedBy || []).concat(p.id); e.programId = null; e.signedAt = null; e.requestedAt = null; delete e.folios.solicitud; delete e.folios.compromiso;
    logEvent(`${p.receiver} no pudo recibir a ${nameOfExp(e)}: ${reason}. El estudiante elegirá otro programa.`, e.id, false, 'aceptacion');
    notify(userOfExp(e).id, `dec-${e.id}-${p.id}`, `${p.receiver} no pudo recibirte (${reason}). Elige otro programa.`, 'inicio');
    done('Solicitud rechazada. El estudiante ya puede elegir otro programa.');
  },
  confirmReport(fd, form){
    const r = byId('reports', form.dataset.id); const e = r && expFor(r.expId);
    if(!ownsExp(e) || r.status !== 'por_confirmar') return fail('Este reporte ya fue atendido.') || render();
    r.status = 'confirmado'; r.decidedAt = nowISO(); r.decidedBy = me().id;
    logEvent(`${reportLabel(r.period)} de ${nameOfExp(e)} (${r.hours} h) confirmado por la dependencia.`, e.id, false, 'reporte');
    notify(userOfExp(e).id, `rep-ok-${r.id}`, `Tu ${reportLabel(r.period).toLowerCase()} fue confirmado: se sumaron ${r.hours} horas.`, 'inicio');
    done(`Confirmaste ${r.hours} horas de ${nameOfExp(e)}.`);
  },
  adjustReport(fd, form){
    const r = byId('reports', form.dataset.id); const e = r && expFor(r.expId);
    if(!ownsExp(e) || r.status !== 'por_confirmar') return;
    const h = Math.round(Number(fd.get('hours'))); if(!(h >= 0 && h <= RULES.maxBimester)) return fail('Horas no válidas.');
    r.originalHours = r.hours; r.hours = h; r.status = 'corregido'; r.note = String(fd.get('note') || '').trim(); r.decidedAt = nowISO(); r.decidedBy = me().id;
    logEvent(`${reportLabel(r.period)} de ${nameOfExp(e)} confirmado con ajuste: ${r.originalHours} → ${h} h.`, e.id, false, 'reporte');
    notify(userOfExp(e).id, `rep-ok-${r.id}`, `Tu ${reportLabel(r.period).toLowerCase()} se confirmó con ${h} horas (reportaste ${r.originalHours}).${r.note ? ' ' + r.note : ''}`, 'inicio');
    done(`Reporte confirmado con ${h} horas.`);
  },
  rejectReport(fd, form){
    const r = byId('reports', form.dataset.id); const e = r && expFor(r.expId);
    if(!ownsExp(e) || r.status !== 'por_confirmar') return;
    r.status = 'rechazado'; r.note = String(fd.get('note')).trim(); r.decidedAt = nowISO(); r.decidedBy = me().id;
    logEvent(`${reportLabel(r.period)} de ${nameOfExp(e)} rechazado por la dependencia: ${r.note}`, e.id, false, 'reporte');
    notify(userOfExp(e).id, `rep-no-${r.id}`, `Tu ${reportLabel(r.period).toLowerCase()} fue rechazado: ${r.note}. Envíalo de nuevo.`, 'inicio');
    done('Reporte rechazado. El estudiante puede enviarlo de nuevo.', 'warn');
  },
  evaluate(fd, form){
    const e = expFor(form.dataset.id); if(!ownsExp(e) || stageOf(e) !== 'cierre' || e.evaluation) return fail('Esta evaluación ya fue registrada.') || render();
    const scores = scoresFrom(fd); if(scores.some(s => !(s >= 1 && s <= 4))) return fail('Califica los cinco criterios.');
    const office = me().role === 'office';
    e.evaluation = {scores, comment:String(fd.get('comment') || '').trim(), at:nowISO(), by:office ? (programOf(e).responsibleId) : me().id, onBehalf:office};
    e.folios.terminacion = folio('CT');
    logEvent(`Evaluación final de ${nameOfExp(e)} registrada${office ? ' por la oficina' : ' por la dependencia'}: promedio ${evalAvg(e.evaluation).toFixed(1)} de 4. Se generó la carta de terminación.`, e.id, false, 'evaluacion');
    runEngine(); save(); render();
    toast(e.status === 'liberado' ? `El servicio de ${nameOfExp(e)} quedó liberado. Su constancia ${e.releaseFolio} se generó sola.` : evalAvg(e.evaluation) < 2 ? 'Evaluación registrada. Como no es satisfactoria, la oficina decidirá.' : 'Evaluación registrada. Se liberará en cuanto entregue su reporte final.');
  },

  /* Oficina */
  setCredits(fd, form){
    if(!can('office')) return; const e = expFor(form.dataset.id); const st = studentOfExp(e); const v = Number(fd.get('credits'));
    if(!(v >= 0 && v <= 100)) return fail('Créditos no válidos.');
    const before = st.credits; st.credits = v;
    logEvent(`Créditos de ${nameOfExp(e)} verificados con kárdex: ${before} % → ${v} %.`, e.id, false, 'creditos');
    if(v >= RULES.minCredits) notify(userOfExp(e).id, `cred-ok-${e.id}`, 'La oficina verificó tus créditos. Ya puedes tomar la inducción en línea.', 'inicio');
    done(v >= RULES.minCredits ? 'Créditos guardados. El expediente continuó solo.' : 'Créditos guardados; sigue sin cumplir el mínimo.', v >= RULES.minCredits ? 'ok' : 'warn');
  },
  acceptOnBehalf(fd, form){
    if(!can('office')) return; const e = expFor(form.dataset.id); if(stageOf(e) !== 'aceptacion') return render();
    startService(e, true); done(`Aceptaste a ${nameOfExp(e)} en nombre de la dependencia.`);
  },
  reassign(fd, form){
    if(!can('office')) return; const e = expFor(form.dataset.id); const p = byId('programs', fd.get('program'));
    if(!p || seatsUsed(p) >= p.cupo) return fail('Ese programa ya no tiene lugares.');
    const old = programOf(e); e.rejectedBy = (e.rejectedBy || []).concat(old.id); e.programId = p.id; e.requestedAt = nowISO();
    logEvent(`La solicitud de ${nameOfExp(e)} pasó de ${old.name} a ${p.name} por falta de respuesta.`, e.id, false, 'aceptacion');
    notify(userOfExp(e).id, `reas-${e.id}-${p.id}`, `Como ${old.receiver} no respondió, tu solicitud se envió a ${p.receiver}.`, 'inicio');
    notify(p.responsibleId, `req-${e.id}-${e.requestedAt}`, `${nameOfExp(e)} solicita hacer su servicio en ${p.name}. Acéptalo con un clic.`, 'pendientes');
    done(`Solicitud enviada a ${p.receiver}.`);
  },
  officeReport(fd, form){
    if(!can('office')) return; const r = byId('reports', form.dataset.id); const e = expFor(r.expId);
    if(r.status !== 'por_confirmar') return render();
    if(fd.get('decision') === 'reject'){ r.status = 'rechazado'; r.note = 'Rechazado por la oficina: no se pudo confirmar con la dependencia.'; }
    else { const h = Math.round(Number(fd.get('hours'))); if(h !== r.hours){ r.originalHours = r.hours; r.hours = h; r.status = 'corregido'; } else r.status = 'confirmado'; }
    r.decidedAt = nowISO(); r.decidedBy = me().id;
    logEvent(`${reportLabel(r.period)} de ${nameOfExp(e)} ${r.status === 'rechazado' ? 'rechazado' : `confirmado con ${r.hours} h`} por la oficina.`, e.id, false, 'reporte');
    notify(userOfExp(e).id, `rep-off-${r.id}`, r.status === 'rechazado' ? `Tu ${reportLabel(r.period).toLowerCase()} fue rechazado. Envíalo de nuevo.` : `Tu ${reportLabel(r.period).toLowerCase()} se confirmó con ${r.hours} horas.`, 'inicio');
    done('Reporte resuelto.');
  },
  approveRelease(fd, form){ if(!can('office')) return; const e = expFor(form.dataset.id); e.evalApproved = true; logEvent(`La oficina autorizó la liberación de ${nameOfExp(e)} pese a la evaluación.`, e.id, false, 'evaluacion'); done('Liberación autorizada.'); },
  officeDrop(fd, form){ if(!can('office')) return; const e = expFor(form.dataset.id); if(!confirm(`¿Dar de baja a ${nameOfExp(e)}?`)) return; dropExp(e, form.dataset.reason); notify(userOfExp(e).id, `baja-st-${e.id}`, `Tu servicio social fue dado de baja: ${form.dataset.reason}.`, 'inicio'); done('Expediente dado de baja.', 'warn'); },
  grace(fd, form){
    if(!can('office')) return; const e = expFor(form.dataset.id); e.graceUntil = addDays(today(), 15);
    closeExc(e, 'abandono', `Se dio plazo hasta el ${fmtDate(e.graceUntil)}.`, true);
    notify(userOfExp(e).id, `grace-${e.id}-${e.graceUntil}`, `Tienes hasta el ${fmtDate(e.graceUntil)} para enviar tu reporte pendiente.`, 'inicio');
    done('Se dieron 15 días más.');
  },
  filterFiles(fd){ ui.q = String(fd.get('q') || ''); ui.stage = String(fd.get('stage') || ''); render(); },
  setCupo(fd, form){ if(!can('office')) return; const p = byId('programs', form.dataset.id); p.cupo = Math.max(0, Number(fd.get('cupo')) || 0); logEvent(`Lugares de ${p.name}: ${p.cupo}.`, null, false, 'programa'); done('Lugares actualizados.'); },
  async createProgram(fd){
    if(!can('office')) return;
    let respId = Number(fd.get('resp')) || null;
    if(!respId){
      const name = String(fd.get('respName') || '').trim(), email = norm(fd.get('respEmail'));
      if(name.length < 5 || !email.includes('@')) return fail('Escribe el nombre y correo del responsable.');
      if(db.users.some(u => norm(u.email) === email)) return fail('Ya existe una cuenta con ese correo; elígela en la lista.');
      respId = nextId('users'); db.users.push({id:respId, name, email, pass:await hashPw('cambiar123'), role:'receptor', active:true, created:nowISO()});
    }
    const p = {id:nextId('programs'), name:String(fd.get('name')).trim(), receiver:String(fd.get('receiver')).trim(), responsibleId:respId, cupo:Number(fd.get('cupo')), careers:fd.getAll('careers'), description:String(fd.get('description') || '').trim(), schedule:String(fd.get('schedule') || '').trim(), active:true};
    db.programs.push(p);
    logEvent(`Programa registrado: ${p.name} (${p.receiver}), ${p.cupo} lugares.`, null, false, 'programa');
    done(`Programa registrado. ${userById(respId).name} ya puede entrar con ${userById(respId).email}.`);
  },
  async createUser(fd){
    if(!can('office')) return; const email = norm(fd.get('email'));
    if(db.users.some(u => norm(u.email) === email)) return fail('Ya existe una cuenta con ese correo.');
    const role = fd.get('role') === 'office' ? 'office' : 'receptor';
    db.users.push({id:nextId('users'), name:String(fd.get('name')).trim(), email, pass:await hashPw(String(fd.get('password'))), role, active:true, created:nowISO()});
    logEvent(`Alta de ${fd.get('name')} (${ROLE[role]}).`, null, false, 'usuario');
    done(`${fd.get('name')} ya puede entrar con ${email}.`);
  },
  async resetPassword(fd, form){ if(!can('office')) return; const x = userById(form.dataset.id); x.pass = await hashPw(String(fd.get('password'))); logEvent(`Se restableció la contraseña de ${x.name}.`, null, false, 'usuario'); done(`Contraseña de ${x.name} actualizada.`); },
  async changePassword(fd){
    const u = me(); if(u.pass !== await hashPw(String(fd.get('current')))) return fail('Tu contraseña actual no es correcta.');
    if(fd.get('password') !== fd.get('password2')) return fail('Las contraseñas nuevas no coinciden.');
    u.pass = await hashPw(String(fd.get('password'))); done('Contraseña actualizada.');
  }
};

const clicks = {
  logout(){ sessionStorage.removeItem(SESSION_KEY); location.hash = '#/login'; render(); },
  fill(b){ $('#email').value = b.dataset.email; $('#password').value = 'password'; $('form[data-action=login] button').focus(); },
  logFilter(b){ ui.log = b.dataset.f; render(); },
  async pdf(b){
    const e = expFor(b.dataset.exp); const u = me();
    if(!e || !(ownsExp(e) || (u.role === 'student' && myExp() === e))) return;
    const d = docsOf(e).find(x => x.k === b.dataset.k && String(x.id || '') === String(b.dataset.id || ''));
    if(!d) return fail('Ese documento ya no está disponible.');
    downloadBlob(await pdfFor(e, d.k, d.id), `${d.folio || d.k}.pdf`);
  },
  changeProgram(){
    const e = myExp(); if(!e || !['solicitud','aceptacion'].includes(stageOf(e))) return;
    const p = programOf(e);
    if(stageOf(e) === 'aceptacion' && !confirm(`¿Cancelar tu solicitud a ${p.receiver}?`)) return;
    e.programId = null; e.signedAt = null; e.requestedAt = null; delete e.folios.solicitud; delete e.folios.compromiso;
    logEvent(`${nameOfExp(e)} canceló su solicitud a ${p.name} para elegir otro programa.`, e.id, true, 'programa');
    done('Elige otro programa.');
  },
  toggleProgram(b){ if(!can('office')) return; const p = byId('programs', b.dataset.id); p.active = p.active === false; logEvent(`Programa ${p.name} ${p.active ? 'activado' : 'pausado'}.`, null, false, 'programa'); done(`Programa ${p.active ? 'activado' : 'pausado'}.`); },
  toggleUser(b){ if(!can('office')) return; const x = userById(b.dataset.id); if(x.id === me().id) return; x.active = !x.active; logEvent(`Cuenta de ${x.name} ${x.active ? 'activada' : 'desactivada'}.`, null, false, 'usuario'); done(`Cuenta ${x.active ? 'activada' : 'desactivada'}.`); },
  advance(b){
    if(!can('office')) return;
    const before = db.events.filter(x => x.auto).length;
    db.clockOffset = b.dataset.days === 'reset' ? 0 : (db.clockOffset || 0) + Number(b.dataset.days);
    runEngine(); save(); render();
    const n = db.events.filter(x => x.auto).length - before;
    toast(`Fecha: ${fmtDate(today(), true)}. ${n ? `El sistema tomó ${plural(n, 'decisión', 'decisiones')} por su cuenta.` : 'No hubo acciones automáticas.'}`);
  },
  async reset(){
    if(!can('office')) return;
    if(!confirm(CLOUD ? 'Se borrarán los cambios de TODOS los usuarios en la nube y volverán los datos de demostración. ¿Continuar?' : 'Se borrarán tus cambios y volverán los datos de demostración. ¿Continuar?')) return;
    const uid = me().id; await seed(); save(); await pushing;
    if(!userById(uid) || userById(uid).role !== 'office') sessionStorage.removeItem(SESSION_KEY);
    go('panel'); toast('Datos de demostración restablecidos.');
  }
};

/* ================= Eventos y arranque ================= */
document.addEventListener('submit', async ev => {
  const form = ev.target.closest('form[data-action]'); if(!form) return;
  ev.preventDefault();
  const fn = actions[form.dataset.action]; if(!fn) return;
  const fd = new FormData(form);
  if(ev.submitter && ev.submitter.name) fd.set(ev.submitter.name, ev.submitter.value);
  const btns = $$('button', form); btns.forEach(b => b.disabled = true);
  busy++;
  try{ await syncPull(); await fn(fd, form); }
  catch(e){ console.error(e); toast(CLOUD ? 'No se pudo conectar con la base de datos. Revisa tu conexión e intenta de nuevo.' : 'Algo falló. Recarga la página e intenta de nuevo.', 'error'); }
  finally{ busy--; btns.forEach(b => { if(document.body.contains(b)) b.disabled = false; }); }
});
document.addEventListener('click', async ev => {
  const row = ev.target.closest('tr.clickable');
  if(row && !ev.target.closest('a, button, input, select, form')){ location.hash = row.dataset.href; return; }
  const el = ev.target.closest('[data-click]'); if(!el) return;
  ev.preventDefault();
  const fn = clicks[el.dataset.click]; if(!fn) return;
  busy++;
  try{ if(!['fill','logFilter','logout'].includes(el.dataset.click)) await syncPull(); await fn(el); }
  catch(e){ console.error(e); toast('No se pudo completar la acción. Revisa tu conexión.', 'error'); }
  finally{ busy--; }
  if(el.closest('details.who')) el.closest('details.who').open = false;
});
document.addEventListener('input', ev => {
  if(ev.target.matches('[data-live=weekly]')){ const h = $('#weekly-hint'); if(h) h.textContent = weeklyHint(ev.target.value); }
  if(ev.target.matches('[data-live=control]')){ ui.lookup = ev.target.value.trim().toUpperCase(); const r = $('#lookup-result'); if(r) r.innerHTML = lookupHtml(ui.lookup); }
});
document.addEventListener('click', ev => { $$('details.who[open]').forEach(d => { if(!d.contains(ev.target)) d.open = false; }); });
window.addEventListener('hashchange', () => { render(); const m = $('#main'); if(m) window.scrollTo(0, 0); });
if(!CLOUD) window.addEventListener('storage', e => { if(e.key === DB_KEY){ try{ db = JSON.parse(e.newValue); render(); }catch(x){} } });

function startupError(e){
  console.error(e);
  $('#app').innerHTML = `<div class="verify"><h1>No se pudo conectar con la base de datos</h1>
    <p>Revisa tu conexión a internet y vuelve a intentar. Si el problema sigue, revisa <code>assets/config.js</code> y que se haya ejecutado <code>supabase/setup.sql</code>.</p>
    <p class="muted">${esc(e && e.message || e)}</p><button class="btn primary" onclick="location.reload()">Reintentar</button></div>`;
}
const BUILD = ($('meta[name=build]') || {}).content || '';
async function checkUpdate(){
  if(!BUILD || location.protocol === 'file:' || busy || userIsEditing()) return;
  try{
    const r = await fetch('version.txt?nocache=' + Date.now(), {cache:'no-store'}); if(!r.ok) return;
    const v = (await r.text()).trim();
    if(v && v !== BUILD && sessionStorage.getItem('nexotec_reload') !== v){ sessionStorage.setItem('nexotec_reload', v); await pushing; location.replace(location.pathname + '?v=' + v + location.hash); }
  }catch(e){}
}
loadDb().then(() => {
  if(runEngine()) save();
  render();
  checkUpdate(); setInterval(checkUpdate, 60000);
  document.addEventListener('visibilitychange', () => { if(!document.hidden){ checkUpdate(); if(CLOUD) poll(); } });
  if(CLOUD){
    setInterval(poll, POLL_MS);
    document.addEventListener('focusout', () => setTimeout(() => { if(pendingRender && !userIsEditing() && !busy){ pendingRender = false; render(); } }, 250));
  }
}).catch(startupError);

})();
