/* Serviço de fundo: abre o painel, lê o PEC de tempos em tempos (com o PEC aberto),
 * avisa por notificação as pendências novas e mostra o número de pendências altas no ícone. */
importScripts('comum.js', 'pec-api.js');

const URL_PAINEL = chrome.runtime.getURL('painel/painel.html');
const PADROES_PEC = ['https://esuss.saosebastiao.sp.gov.br/*', 'http://esuss.saosebastiao.sp.gov.br/*'];

async function abrirPainel(filtro) {
  if (filtro) await chrome.storage.local.set({ gp_abrir_em: filtro });
  try {
    const contextos = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
    const aberto = contextos.find((c) => (c.documentUrl || '').startsWith(URL_PAINEL));
    if (aberto && aberto.tabId >= 0) {
      await chrome.tabs.update(aberto.tabId, { active: true });
      if (aberto.windowId >= 0) await chrome.windows.update(aberto.windowId, { focused: true });
      return;
    }
  } catch (e) { /* ignora */ }
  await chrome.tabs.create({ url: URL_PAINEL });
}

chrome.action.onClicked.addListener(() => abrirPainel());

/* ---------------- leitura do PEC ---------------- */
let lendo = null;

async function lerPec(opcoes, silencioso) {
  if (lendo) return lendo;
  lendo = (async () => {
    const progresso = (feitos, total, dia) => chrome.storage.local.set({ gp_progresso: { feitos, total, dia, em: Date.now() } });
    try {
      await progresso(0, 0, '');
      const r = await GPPEC.atualizarAgendas(opcoes || {}, progresso);
      await avaliar();
      return r;
    } catch (e) {
      const resumo = { em: new Date().toISOString(), erro: e.message, codigo: e.codigo || '' };
      await chrome.storage.local.set({ [GP.CHAVE_ATUALIZACAO]: resumo });
      if (silencioso) return resumo;
      throw e;
    } finally {
      await chrome.storage.local.remove('gp_progresso');
      lendo = null;
    }
  })();
  return lendo;
}

async function leituraAutomatica() {
  const cfg = await GP.config();
  if (!cfg.autoMinutos) return;
  const ativas = Object.values(cfg.agendas || {}).filter((a) => a && a.ativa).length;
  if (!ativas) return;
  const abas = await chrome.tabs.query({ url: PADROES_PEC });
  if (!abas.length) return;
  const ult = await GP.lerChave(GP.CHAVE_ATUALIZACAO, {});
  if (ult.em && Date.now() - Date.parse(ult.em) < (cfg.autoMinutos - 2) * 60000) return;
  await lerPec({}, true);
}

/* ---------------- notificações e selo no ícone ---------------- */
async function avaliar() {
  const r = await GP.calcularTudo();
  const cfg = r.cfg;
  const nomes = new Map(r.lista.map((g) => [g.id, g.nome]));
  const altas = r.todas.filter((p) => p.gravidade === 3).length;
  await chrome.action.setBadgeBackgroundColor({ color: '#b42318' });
  await chrome.action.setBadgeText({ text: altas ? String(altas > 99 ? '99+' : altas) : '' });
  await chrome.action.setTitle({ title: 'Gestantes: ' + r.todas.length + ' pendências (' + altas + ' altas)' });

  const estado = await GP.lerChave(GP.CHAVE_NOTIF, { conhecidas: {}, ultimoResumo: '' });
  const primeiraVez = !estado.iniciado;
  const atuais = {};
  const novas = [];
  r.todas.forEach((p) => {
    const k = p.gestanteId + '|' + p.chave;
    atuais[k] = estado.conhecidas[k] || new Date().toISOString();
    if (!estado.conhecidas[k] && p.gravidade >= (Number(cfg.gravidadeMin) || 3)) novas.push(p);
  });

  if (cfg.notificar && !primeiraVez && novas.length) {
    const itens = novas.slice(0, 5).map((p) => ({ title: GP.primeiroNome(nomes.get(p.gestanteId)) + ' – ' + GP.TIPOS[p.tipo].nome, message: p.titulo }));
    chrome.notifications.create('gp-novas-' + Date.now(), {
      type: 'list', iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: novas.length === 1 ? '1 pendência nova nas gestantes' : novas.length + ' pendências novas nas gestantes',
      message: itens.map((i) => i.title + ': ' + i.message).join('\n'),
      items: itens, priority: 2
    });
  }

  // resumo do dia (uma vez por dia, a partir do horário escolhido)
  const agora = new Date();
  const hoje = GP.hojeISO(agora);
  const [hh, mm] = String(cfg.resumoHora || '08:00').split(':').map(Number);
  const passouHora = agora.getHours() > hh || (agora.getHours() === hh && agora.getMinutes() >= (mm || 0));
  let ultimoResumo = estado.ultimoResumo;
  if (cfg.notificar && passouHora && ultimoResumo !== hoje && r.todas.length) {
    const conta = (t) => r.todas.filter((p) => p.tipo === t).length;
    const partes = [
      ['falta', 'faltas sem reagendamento'], ['busca', 'buscas ativas abertas'], ['kit', 'kits'],
      ['retorno', 'retornos'], ['puerperio', 'puerpério'], ['pratica', 'boas práticas']
    ].map(([t, n]) => [conta(t), n]).filter(([c]) => c).map(([c, n]) => c + ' ' + n);
    chrome.notifications.create('gp-resumo-' + hoje, {
      type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: 'Gestantes hoje: ' + r.todas.length + ' pendências (' + altas + ' altas)',
      message: partes.join(' · ') || 'Abra o painel para ver.', priority: 1
    });
    ultimoResumo = hoje;
  }

  await chrome.storage.local.set({ [GP.CHAVE_NOTIF]: { iniciado: true, conhecidas: atuais, ultimoResumo } });
  return { total: r.todas.length, altas, novas: novas.length };
}

chrome.notifications.onClicked.addListener((id) => {
  chrome.notifications.clear(id);
  abrirPainel('pendencias');
});

let esperaAvaliar = null;
chrome.storage.onChanged.addListener((m, area) => {
  if (area !== 'local') return;
  if (m[GP.CHAVE] || m[GP.CHAVE_AGENDA] || m[GP.CHAVE_CONFIG]) {
    clearTimeout(esperaAvaliar);
    esperaAvaliar = setTimeout(() => { if (!lendo) avaliar().catch(() => {}); }, 3000);
  }
});

/* ---------------- atualização automática (GitHub) ---------------- */
const VERSAO_CARREGADA = chrome.runtime.getManifest().version;

function versaoMaior(a, b) {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0;
  }
  return false;
}

async function verificarAtualizacao() {
  try {
    const r = await fetch(chrome.runtime.getURL('manifest.json') + '?t=' + Date.now(), { cache: 'no-store' });
    const nova = (await r.json()).version;
    if (!nova || !versaoMaior(nova, VERSAO_CARREGADA)) return;
    const telas = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
    if (!telas.length && !lendo) { chrome.runtime.reload(); return; }
    await chrome.storage.local.set({ gp_nova_versao: nova });
  } catch (e) { /* manifest no meio da cópia: tenta de novo depois */ }
}

chrome.storage.local.get('gp_nova_versao').then((r) => {
  if (r.gp_nova_versao && !versaoMaior(r.gp_nova_versao, VERSAO_CARREGADA)) chrome.storage.local.remove('gp_nova_versao');
}).catch(() => {});

/* Depois de instalar/atualizar, liga a extensão nas abas do PEC já abertas (sem F5) */
chrome.runtime.onInstalled.addListener(async () => {
  try {
    const abas = await chrome.tabs.query({ url: PADROES_PEC });
    for (const aba of abas) {
      try {
        await chrome.scripting.executeScript({ target: { tabId: aba.id }, world: 'MAIN', files: ['pec/ponte.js'] });
        await chrome.scripting.executeScript({ target: { tabId: aba.id }, files: ['comum.js', 'pec/pec.js'] });
      } catch (e) { /* aba sem acesso */ }
    }
  } catch (e) { /* ignora */ }
});

/* ---------------- alarmes ---------------- */
async function garantirAlarmes() {
  if (!(await chrome.alarms.get('gp-leitura'))) await chrome.alarms.create('gp-leitura', { periodInMinutes: 10, delayInMinutes: 1 });
  if (!(await chrome.alarms.get('gp-avaliar'))) await chrome.alarms.create('gp-avaliar', { periodInMinutes: 30, delayInMinutes: 0.5 });
  if (!(await chrome.alarms.get('gp-atualizacao'))) await chrome.alarms.create('gp-atualizacao', { periodInMinutes: 5 });
}
chrome.runtime.onInstalled.addListener(garantirAlarmes);
chrome.runtime.onStartup.addListener(async () => {
  await garantirAlarmes();
  verificarAtualizacao();
  avaliar().catch(() => {});
});
garantirAlarmes();

chrome.alarms.onAlarm.addListener(async (a) => {
  try {
    if (a.name === 'gp-leitura') await leituraAutomatica();
    if (a.name === 'gp-avaliar') await avaliar();
    if (a.name === 'gp-atualizacao') await verificarAtualizacao();
  } catch (e) { /* tenta no próximo alarme */ }
});

/* Ao abrir o PEC, faz uma leitura logo (se a última for antiga) */
chrome.tabs.onUpdated.addListener((_id, info, aba) => {
  if (info.status === 'complete' && /esuss\.saosebastiao\.sp\.gov\.br/.test(aba.url || '')) {
    setTimeout(() => leituraAutomatica().catch(() => {}), 15000);
  }
});

/* ---------------- mensagens ---------------- */
const ACOES = {
  'abrir-painel': () => abrirPainel(),
  'ler-pec': (msg) => lerPec(msg.opcoes || {}, false),
  'avaliar': () => avaliar(),
  'testar-notificacao': () => chrome.notifications.create('gp-teste-' + Date.now(), {
    type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'),
    title: 'Teste das notificações', message: 'Se você está vendo isto, os avisos das gestantes vão aparecer aqui.', priority: 2
  }),
  'recarregar-extensao': () => { setTimeout(() => chrome.runtime.reload(), 200); return true; },
  'verificar-atualizacao': () => verificarAtualizacao()
};

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const acao = msg && ACOES[msg.tipo];
  if (!acao) return false;
  (async () => {
    try {
      sendResponse({ ok: true, resultado: await acao(msg) });
    } catch (e) {
      sendResponse({ ok: false, erro: e && e.message ? e.message : String(e) });
    }
  })();
  return true;
});
