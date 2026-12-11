const $ = id => document.getElementById(id);
const sb = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);
const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const br = date => date.split('-').reverse().join('/');
const hm = s => s.time.slice(0, 5);
const when = s => `${br(s.date)} às ${hm(s)}`;
const past = s => new Date(`${s.date}T${s.time}`) < new Date();
const label = { livre: 'Disponível', aguardando: 'Aguardando', confirmado: 'Confirmado', bloqueado: 'Indisponível' };

// Cada profissional tem a própria agenda (coluna "pro" no banco).
const PROS = {
  unha: { nome: 'Unhas', logo: 'logo.png', logoAlt: 'Caroline Ribeiro Nail Lounge', titulo: 'Unhas', precos: { 'Aplicação': 130, 'Manutenção': 90, 'Blindagem': 80,
    'Esmaltação em gel (mão)': 60, 'Esmaltação em gel (pé)': 60, 'Esmaltação em gel (pé e mão)': 90 } },
  cilios: { nome: 'Cílios', logo: 'logo-cilios.jpg', logoAlt: 'brito_.beauty', titulo: 'Extensão de cílios', precos: { 'Brasileiro': 80, 'Egípcio': 80, 'Mega brasileiro': 110, 'Mega egípcio': 110 } }
};
// No banco ficam só "Aplicação" e "Manutenção"; na tela aparece de qual serviço são.
const nomeServico = k => k === 'Aplicação' || k === 'Manutenção' ? `${k} do molde F1` : k;
const money = v => `R$ ${v.toFixed(2).replace('.', ',')}`;
let pro = 'unha';
let admin = false, month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let day = key(new Date()), slots = [], current;
let autoDay = true; // até a pessoa tocar num dia, abre no primeiro com horário livre
const closed = d => d.getDay() < 2; // domingo e segunda: só atende se a profissional abrir horário
// aceita "16", "16h", "16h30" e "16:30"; devolve "16:30" ou null
const parseTime = t => {
  const m = t.trim().match(/^([01]?\d|2[0-3])(?:\s*[h:]\s*([0-5]\d)?)?$/i);
  return m ? `${m[1].padStart(2, '0')}:${m[2] || '00'}` : null;
};

// textContent only: client names are untrusted input
function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(Boolean));
  return e;
}
let timer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  // an open modal dialog sits above everything else, so the toast has to live inside it
  (document.querySelector('dialog[open]') || document.body).append(t);
  clearTimeout(timer); timer = setTimeout(() => t.hidden = true, 4000);
}

async function load() {
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const wanted = month, wantedPro = pro;
  const { data, error } = await sb.from('slots')
    .select(admin ? '*, bookings(*)' : '*').eq('pro', pro)
    .gte('date', key(month)).lte('date', key(last)).order('date').order('time');
  if (wanted !== month || wantedPro !== pro) return;
  if (error) return toast('Não foi possível carregar a agenda. Verifique a internet.');
  slots = data;
  const first = autoDay && slots.find(s => s.status === 'livre' && !past(s));
  if (first) { day = first.date; autoDay = false; }
  else if (autoDay && key(month).slice(0, 7) === key(new Date()).slice(0, 7)) return move(1);
  render();
  if (admin) loadPending();
}

function render() {
  $('month').textContent = month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const cal = $('cal');
  cal.replaceChildren(...['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(d => el('span', { textContent: d })));
  for (let i = 0; i < month.getDay(); i++) cal.append(el('i'));
  const total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  for (let n = 1; n <= total; n++) {
    const k = key(new Date(month.getFullYear(), month.getMonth(), n));
    const free = slots.filter(s => s.date === k && s.status === 'livre' && !past(s)).length;
    const off = !admin && closed(new Date(`${k}T12:00`)) && !slots.some(s => s.date === k);
    cal.append(el('button', { className: k === day ? 'sel' : '', disabled: off, onclick: () => { day = k; autoDay = false; render(); } },
      String(n), el('small', { textContent: free ? `${free} livre${free > 1 ? 's' : ''}` : '' })));
  }
  $('dayTitle').textContent = br(day);
  const list = slots.filter(s => s.date === day);
  $('slots').replaceChildren(...(list.length ? list.map(card) : [el('p', { textContent: closed(new Date(`${day}T12:00`)) ? 'Não atendemos domingo e segunda.' : 'Nenhum horário aberto neste dia. Escolha um dia com horários livres no calendário.' })]));
}

function btn(text, onclick, cls = '') {
  return el('button', { className: `btn small ${cls}`, textContent: text, onclick });
}

function card(s, withDate) {
  const b = s.bookings;
  const status = s.status === 'livre' && past(s) ? 'bloqueado' : s.status;
  const head = el('div', { className: 'row' },
    el('b', { className: 'time', textContent: withDate === true ? when(s) : hm(s) }),
    el('span', { className: 'grow' }),
    el('span', { className: `badge ${status}`, textContent: label[status] }));
  const box = el('div', { className: 'slot' }, head);
  if (!admin) {
    if (status === 'livre') box.append(el('button', { className: 'btn primary full', textContent: 'Agendar', onclick: () => openBooking(s) }));
    return box;
  }
  if (b) box.append(...[
    el('div', { textContent: `${b.name} · ${nomeServico(b.kind)}` }),
    b.phone && el('a', { textContent: b.phone, href: `https://wa.me/55${b.phone.replace(/\D/g, '').replace(/^55(?=\d{10})/, '')}`, target: '_blank', rel: 'noopener' }),
    el('div', { textContent: b.notes || '' })].filter(Boolean));
  const actions = el('div', { className: 'row' });
  if (s.status === 'livre') actions.append(btn('+ Agendar cliente', () => openBooking(s), 'primary'));
  if (s.status === 'aguardando') actions.append(btn('✓ Confirmar', () => setStatus(s, 'confirmado'), 'wa'));
  if (s.status === 'livre') actions.append(btn('Bloquear', () => setStatus(s, 'bloqueado')));
  else actions.append(btn('Liberar', () => {
    if (!b || confirm(`Liberar o horário de ${b.name}? Os dados da cliente serão apagados.`)) setStatus(s, 'livre');
  }));
  actions.append(btn('Excluir', () => {
    if (confirm(`Excluir o horário ${when(s)}?${b ? ` O agendamento de ${b.name} será apagado.` : ''}`))
      run(sb.from('slots').delete().eq('id', s.id));
  }));
  box.append(actions);
  return box;
}

async function run(query) {
  const { error } = await query;
  if (error) toast('Não foi possível salvar: ' + error.message);
  await load();
}
const setStatus = (s, status) => run(sb.from('slots').update({ status }).eq('id', s.id));

async function loadPending() {
  const { data, error } = await sb.from('slots').select('*, bookings(*)')
    .eq('pro', pro).eq('status', 'aguardando').order('date').order('time');
  if (error) return;
  $('pending').replaceChildren(...(data.length ? data.map(s => card(s, true)) : [el('p', { textContent: 'Nenhum pedido pendente.' })]));
}

function openBooking(s) {
  current = s;
  $('bookWhen').textContent = when(s);
  // a profissional registra a cliente sem Pix; só nome e procedimento são obrigatórios
  if (admin) $('bookForm').reset();
  $('bookTitle').textContent = admin ? 'Agendar cliente' : `Agendar — ${PROS[pro].nome}`;
  $('phone').required = !admin;
  $('phoneLabel').textContent = admin ? 'WhatsApp da cliente (opcional)' : 'Seu WhatsApp (com DDD)';
  $('nameLabel').textContent = admin ? 'Nome da cliente' : 'Seu nome';
  $('bookWarn').hidden = admin;
  $('bookSubmit').textContent = admin ? 'Salvar agendamento' : 'Finalizar e pagar o sinal';
  $('bookDlg').showModal();
}

$('bookForm').onsubmit = async e => {
  e.preventDefault();
  const button = e.submitter, name = $('name').value.trim(), kind = $('kind').value, s = current, service = pro === 'cilios' ? `extensão de cílios ${kind}` : nomeServico(kind);
  const byStaff = admin;
  button.disabled = true;
  const { error } = await sb.rpc(byStaff ? 'admin_book' : 'book_slot', { p_slot: s.id, p_name: name, p_phone: $('phone').value, p_kind: kind, p_notes: $('notes').value.trim() });
  button.disabled = false;
  if (error) {
    // P0001 = message written for the client by book_slot
    toast(error.code === 'P0001' ? error.message : 'Não foi possível agendar. Confira os dados e tente de novo.');
    return load();
  }
  $('bookDlg').close();
  e.target.reset();
  if (byStaff) { toast('Cliente agendada.'); return load(); }
  const msg = `Olá! Sou ${name}. Marquei um agendamento para o dia ${br(s.date)} às ${hm(s)} (${service}).\nAqui está meu comprovante:`;
  $('send').href = `https://wa.me/${CONFIG.WHATSAPP}?text=${encodeURIComponent(msg)}`;
  $('pixDlg').showModal();
  load();
};

$('pixCode').value = CONFIG.PIX;
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('pixCode').value); toast('Código Pix copiado!'); }
  catch { $('pixCode').select(); toast('Toque e segure no código para copiar.'); }
};
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].forEach((d, i) =>
  $('gDays').append(el('label', {}, el('input', { type: 'checkbox', value: i, checked: i > 1 }), d)));
$('genForm').onsubmit = async e => {
  e.preventDefault();
  const times = $('gTimes').value.split(',').filter(t => t.trim()).map(parseTime);
  if (!times.length || times.includes(null)) return toast('Use horários como 09:00, 14h ou 16:30.');
  const single = $('gFrom').value === $('gTo').value; // um dia só: vale mesmo sem marcar o dia da semana
  const days = [...$('gDays').querySelectorAll('input:checked')].map(i => +i.value);
  const rows = [], end = new Date($('gTo').value + 'T12:00');
  for (let d = new Date($('gFrom').value + 'T12:00'); d <= end && rows.length <= 1000; d.setDate(d.getDate() + 1))
    if (single || days.includes(d.getDay())) times.forEach(time => rows.push({ date: key(d), time, pro }));
  if (!rows.length) return toast('Nenhum horário nesse período. Confira as datas e os dias.');
  if (rows.length > 1000) return toast('Período grande demais. Crie em partes.');
  const { error } = await sb.from('slots').upsert(rows, { onConflict: 'date,time,pro', ignoreDuplicates: true });
  if (error) return toast('Não foi possível criar: ' + error.message);
  toast('Horários criados!');
  day = rows[0].date; autoDay = false;
  month = new Date(`${day.slice(0, 7)}-01T12:00`);
  load();
};

async function setAdmin(session) {
  admin = false;
  if (session) {
    const { data } = await sb.rpc('my_pro');
    admin = !!PROS[data];
    if (admin) pro = data;
    if (!admin) { await sb.auth.signOut(); toast('Este usuário não tem acesso à área da profissional.'); }
  }
  $('admin').hidden = !admin;
  $('intro').hidden = admin;
  $('staffBtn').textContent = admin ? 'Sair' : 'Área da profissional';
  $('adminTitle').textContent = `Área da profissional — ${PROS[pro].nome}`;
  showPro(pro);
}
function showPro(p) {
  pro = p;
  const { titulo, precos, logo, logoAlt } = PROS[p];
  $('logo').src = logo;
  $('logo').alt = logoAlt;
  $('service').textContent = titulo;
  $('prices').replaceChildren(...Object.entries(precos).map(([k, v]) =>
    el('div', { className: 'price' }, el('span', { textContent: nomeServico(k) }), el('b', { textContent: money(v) }))));
  $('kindLabel').textContent = `Procedimento — ${titulo.toLowerCase()}`;
  $('kind').replaceChildren(...Object.entries(precos).map(([k, v]) => el('option', { value: k, textContent: `${nomeServico(k)} — ${money(v)}` })));
  document.querySelectorAll('[data-pro]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pro === p));
  slots = []; autoDay = true; $('pending').replaceChildren(); render(); load();
}
document.querySelectorAll('[data-pro]').forEach(b => b.onclick = () => showPro(b.dataset.pro));
$('staffBtn').onclick = async () => {
  if (!admin) return $('loginDlg').showModal();
  await sb.auth.signOut();
  setAdmin(null);
};
// O Supabase exige e-mail: o usuário vira um endereço interno, que nunca recebe mensagens.
const toEmail = u => u.includes('@') ? u.trim() : `${u.trim().toLowerCase()}@carolinelounge.pages.dev`;
$('loginForm').onsubmit = async e => {
  e.preventDefault();
  const { data, error } = await sb.auth.signInWithPassword({ email: toEmail($('user').value), password: $('pass').value });
  if (error) return toast('Usuário ou senha incorretos.');
  $('pass').value = '';
  $('loginDlg').close();
  setAdmin(data.session);
};

$('prev').onclick = () => move(-1);
$('next').onclick = () => move(1);
function move(n) {
  month = new Date(month.getFullYear(), month.getMonth() + n, 1);
  day = key(month); slots = []; autoDay = true; render(); load();
}

showPro(pro);
sb.auth.getSession().then(({ data }) => setAdmin(data.session));
setInterval(() => { if (!document.hidden) load(); }, 20000);
