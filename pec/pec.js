/* Dentro do e-SUS PEC:
 * 1) aprende as chamadas da agenda e das listas de gestantes (para o painel ler depois);
 * 2) mostra um botão na tela do cidadão: "+ Gestantes" ou a situação dela na lista.
 * Nada é enviado para fora do navegador. */
(function () {
  if (window.top !== window) return;
  const antigo = document.getElementById('gp-host');
  if (antigo) antigo.remove();

  let vivo = true;
  let lista = [];
  let pendPorId = new Map();
  let ultimoCidadaoId = null;

  /* ---------------- aprendizado da API do PEC ---------------- */
  const CABECALHOS_IGNORADOS = /^(content-length|cookie|host|origin|referer|accept-encoding|connection)$/i;
  const INTERESSA = /agend|gestan|gestac|pre.?natal|puerp|lotacao\s*\(\s*id:/i;

  function procurarChave(obj, re, prof) {
    if (!obj || typeof obj !== 'object' || prof > 4) return undefined;
    for (const [k, v] of Object.entries(obj)) {
      if (re.test(k) && (typeof v === 'string' || typeof v === 'number')) return v;
    }
    for (const v of Object.values(obj)) {
      const r = procurarChave(v, re, (prof || 0) + 1);
      if (r !== undefined) return r;
    }
    return undefined;
  }

  function chaveOp(op) {
    if (op.operationName) return op.operationName;
    let h = 0;
    for (const c of op.query || '') h = (h * 31 + c.charCodeAt(0)) | 0;
    return 'op_' + (h >>> 0).toString(36);
  }

  let filaGravacao = Promise.resolve();
  function guardar(op, url, cabecalhos) {
    filaGravacao = filaGravacao.then(async () => {
      try {
        const ops = await GP.lerChave(GP.CHAVE_OPS, {});
        const chave = chaveOp(op);
        const cab = {};
        Object.entries(cabecalhos || {}).forEach(([k, v]) => { if (!CABECALHOS_IGNORADOS.test(k)) cab[k] = v; });
        ops[chave] = {
          chave, tipo: /^\s*mutation\b/.test(op.query) ? 'mutation' : 'query', operationName: op.operationName || '',
          query: op.query, variables: op.variables || {}, url, cabecalhos: cab,
          capturadoEm: new Date().toISOString(), vezes: ((ops[chave] && ops[chave].vezes) || 0) + 1
        };
        const nomes = Object.keys(ops);
        if (nomes.length > 60) {
          nomes.sort((a, b) => String(ops[a].capturadoEm).localeCompare(String(ops[b].capturadoEm)));
          nomes.slice(0, nomes.length - 60).forEach((n) => delete ops[n]);
        }
        const mudar = { [GP.CHAVE_OPS]: ops };
        // agenda de um profissional: guarda a lotação para o painel oferecer "acompanhar esta agenda"
        const nome = op.operationName || '';
        const lot = procurarChave(op.variables, /^lotacaoId$/i, 0);
        if (lot != null && /agenda/i.test(nome + ' ' + op.query.slice(0, 200)) && !/cidadaoId/i.test(JSON.stringify(op.variables || {}))) {
          const lots = await GP.lerChave(GP.CHAVE_LOTACOES, {});
          lots[String(lot)] = Object.assign({}, lots[String(lot)], { vistoEm: new Date().toISOString(), tela: rotuloDaAgendaNaTela() });
          mudar[GP.CHAVE_LOTACOES] = lots;
        }
        await chrome.storage.local.set(mudar);
      } catch (e) {
        vivo = false;
      }
    });
  }

  /* Nome do profissional que aparece selecionado na tela da agenda (ajuda a nomear a agenda) */
  function rotuloDaAgendaNaTela() {
    try {
      const campo = document.querySelector('input[name*="lotacao" i], input[placeholder*="profissional" i]');
      if (campo && campo.value) return campo.value.trim().slice(0, 80);
    } catch (e) { /* ignora */ }
    return '';
  }

  const ultimaGravacao = {};
  document.addEventListener('gp-ponte-captura', (ev) => {
    let d;
    try { d = JSON.parse(ev.detail); } catch (e) { return; }
    let corpo;
    try { corpo = JSON.parse(d.corpo); } catch (e) { return; }
    (Array.isArray(corpo) ? corpo : [corpo]).forEach((op) => {
      if (!op || typeof op.query !== 'string') return;
      const cid = procurarChave(op.variables, /^cidadaoId$/i, 0);
      if (cid != null) {
        const id = identificar();
        ultimoCidadaoId = { id: String(cid), nomeTela: id ? id.nome : '', em: Date.now() };
      }
      if (/^\s*mutation\b/.test(op.query)) return; // só leitura
      if (!INTERESSA.test((op.operationName || '') + ' ' + op.query.slice(0, 800))) return;
      const chave = chaveOp(op);
      if (ultimaGravacao[chave] && Date.now() - ultimaGravacao[chave] < 8000) return;
      ultimaGravacao[chave] = Date.now();
      guardar(op, d.url, d.cabecalhos);
    });
  });

  function executarNoPec(pedido) {
    return new Promise((resolve) => {
      const id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2);
      const tempo = setTimeout(() => {
        document.removeEventListener('gp-ponte-resposta', ouvir);
        resolve({ ok: false, status: 0, erro: 'O PEC demorou demais para responder.' });
      }, 45000);
      function ouvir(ev) {
        let r;
        try { r = JSON.parse(ev.detail); } catch (e) { return; }
        if (r.id !== id) return;
        clearTimeout(tempo);
        document.removeEventListener('gp-ponte-resposta', ouvir);
        resolve(r);
      }
      document.addEventListener('gp-ponte-resposta', ouvir);
      document.dispatchEvent(new CustomEvent('gp-ponte-exec', { detail: JSON.stringify(Object.assign({ id }, pedido)) }));
    });
  }

  function pecIdDaTela(nomeTela) {
    const m = location.pathname.match(/\/cidadao\/(\d+)/i) || location.href.match(/[?&]cidadaoId=(\d+)/i);
    if (m) return m[1];
    if (ultimoCidadaoId && nomeTela && GP.norm(ultimoCidadaoId.nomeTela) === GP.norm(nomeTela) && Date.now() - ultimoCidadaoId.em < 10 * 60000) {
      return ultimoCidadaoId.id;
    }
    return '';
  }

  try {
    chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
      if (!msg || window.top !== window) return false;
      if (msg.tipo === 'gp-status') {
        sendResponse({ ok: true, url: location.href });
        return false;
      }
      if (msg.tipo === 'gp-gql') {
        executarNoPec({
          url: msg.url || new URL('/api/graphql', location.origin).href,
          operationName: msg.operationName, query: msg.query, variables: msg.variables, cabecalhos: msg.cabecalhos
        }).then(sendResponse);
        return true;
      }
      return false;
    });
  } catch (e) {
    vivo = false;
  }

  /* ---------------- leitura da tela do PEC ---------------- */
  function valorPorRotulo(rotulo) {
    const alvo = rotulo.toLowerCase();
    for (const el of document.querySelectorAll('div, span, p, label')) {
      if (el.children.length === 0 && el.textContent.trim().toLowerCase() === alvo) {
        const valor = el.parentElement && el.parentElement.lastElementChild;
        if (valor && valor !== el) {
          const txt = valor.textContent.trim();
          if (txt && txt !== '-' && txt !== '—') return txt;
        }
      }
    }
    return '';
  }

  function textoPrincipal() {
    const raiz = document.querySelector('main') || document.body;
    return raiz ? (raiz.innerText || '').replace(/\u00a0/g, ' ') : '';
  }

  function identificar() {
    const nomeEl =
      document.querySelector('[data-cy="CidadaoCabecalho.nome"]') ||
      document.querySelector('[data-cy$="Cabecalho.nome"]') ||
      document.querySelector('[data-cy*="idadao"][data-cy$=".nome"]');
    if (!nomeEl) return null;
    const copia = nomeEl.cloneNode(true);
    const sexoEl = copia.querySelector('[data-cy$=".sexo"]');
    const textoSexo = (sexoEl ? sexoEl.textContent : nomeEl.textContent) || '';
    if (sexoEl) sexoEl.remove();
    const nome = copia.textContent.split('|')[0].replace(/\s+/g, ' ').trim();
    if (!nome) return null;
    let sexo = '';
    if (/feminino/i.test(textoSexo)) sexo = 'Feminino';
    else if (/masculino/i.test(textoSexo)) sexo = 'Masculino';
    let nasc = '';
    let caixa = nomeEl;
    for (let i = 0; i < 8 && caixa && caixa.parentElement; i++) {
      caixa = caixa.parentElement;
      const m = (caixa.textContent || '').match(/Nasceu em\s*(\d{2}\/\d{2}\/\d{4})/i);
      if (m) { nasc = m[1]; break; }
    }
    return { nome, sexo, nasc, caixa };
  }

  function lerCidadaoCompleto() {
    const base = identificar();
    if (!base) return null;
    const txt = textoPrincipal();
    const cab = (base.caixa && base.caixa.textContent) || '';
    let nasc = base.nasc || valorPorRotulo('Data de nascimento');
    nasc = (String(nasc).match(/\d{2}\/\d{2}\/\d{4}/) || [''])[0];
    let cpf = valorPorRotulo('CPF');
    if (!cpf) { const m = (cab + '\n' + txt).match(/\bCPF[:\s]*\n?\s*(\d{3}\.\d{3}\.\d{3}-\d{2}|\d{11})\b/); if (m) cpf = m[1]; }
    let cns = valorPorRotulo('CNS');
    if (!cns) { const m = (cab + '\n' + txt).match(/\bCNS[:\s]*\n?\s*(\d{3}\s?\d{4}\s?\d{4}\s?\d{4})\b/); if (m) cns = m[1]; }
    let telefone = valorPorRotulo('Telefone celular') || valorPorRotulo('Telefone de contato') || valorPorRotulo('Telefone') || valorPorRotulo('Telefone residencial');
    if (!telefone) { const m = (cab + '\n' + txt).match(/Telefone[^\d\n]{0,25}\n?\s*(\(?\d{2}\)?\s*9?\d{4}[-\s]?\d{4})/i); if (m) telefone = m[1]; }
    // dados da gestação, quando a tela mostra (folha de rosto / pré-natal)
    const achaData = (re) => { const m = txt.match(re); return m ? GP.brParaISO(m[1]) : ''; };
    const dum = achaData(/\bDUM\b[^\d\n]{0,30}(\d{2}\/\d{2}\/\d{4})/i);
    const dppUsg = achaData(/DPP[^\n\d]{0,12}(?:USG|ultrass)[^\d\n]{0,20}(\d{2}\/\d{2}\/\d{4})/i);
    const dpp = achaData(/\bDPP\b(?![^\n\d]{0,12}(?:USG|ultrass))[^\d\n]{0,30}(\d{2}\/\d{2}\/\d{4})/i);
    let microarea = valorPorRotulo('Microárea');
    if (!/^\d{1,3}$/.test(microarea)) microarea = '';
    return { nome: base.nome, nasc, sexo: base.sexo, cpf, cns, telefone, dum, dpp, dppUsg, microarea, pecId: pecIdDaTela(base.nome) };
  }

  /* ---------------- interface (Shadow DOM) ---------------- */
  const host = document.createElement('div');
  host.id = 'gp-host';
  host.style.cssText = 'position:fixed;right:20px;bottom:72px;z-index:2147483000;';
  const sombra = host.attachShadow({ mode: 'open' });
  sombra.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; font-family: "Segoe UI", system-ui, Arial, sans-serif; }
      .botao { display: none; align-items: center; gap: 8px; border: 0; cursor: pointer; background: #6b2d8c; color: #fff;
        font-size: 13px; font-weight: 600; padding: 10px 14px; border-radius: 999px; box-shadow: 0 4px 14px rgba(0,0,0,.25); }
      .botao.visivel { display: inline-flex; }
      .botao:hover { background: #57226f; }
      .botao.na-lista { background: #fff; color: #6b2d8c; border: 2px solid #6b2d8c; }
      .botao .n { background: #b42318; color: #fff; border-radius: 999px; padding: 1px 7px; font-size: 12px; }
      .pn { font-weight: 800; letter-spacing: .02em; }
      .fundo { display: none; position: fixed; inset: 0; background: rgba(15,23,42,.45); align-items: center; justify-content: center; }
      .fundo.aberto { display: flex; }
      .caixa { width: min(600px, 94vw); max-height: 92vh; overflow: auto; background: #fff; color: #1d2939; border-radius: 14px; box-shadow: 0 20px 50px rgba(0,0,0,.35); }
      .topo { background: #6b2d8c; color: #fff; padding: 14px 18px; border-radius: 14px 14px 0 0; display: flex; justify-content: space-between; align-items: center; }
      .topo h2 { margin: 0; font-size: 16px; }
      .fechar { background: transparent; border: 0; color: #fff; font-size: 22px; cursor: pointer; line-height: 1; }
      .corpo { padding: 16px 18px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px 12px; }
      .campo { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #475467; }
      .largo { grid-column: 1 / -1; }
      input, select, textarea { font-size: 14px; padding: 8px 10px; border: 1px solid #cfd4dc; border-radius: 8px; color: #1d2939; width: 100%; background: #fff; }
      textarea { min-height: 54px; resize: vertical; }
      input:focus, select:focus, textarea:focus { outline: 2px solid #6b2d8c; outline-offset: 1px; }
      .info { grid-column: 1 / -1; background: #f4eef8; color: #3b1650; border-radius: 8px; padding: 8px 10px; font-size: 13px; }
      .pend { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 6px; }
      .p { border-left: 5px solid #cfd4dc; background: #f8f9fb; border-radius: 8px; padding: 7px 10px; font-size: 13px; }
      .p small { display: block; color: #667085; margin-top: 2px; }
      .rodape { padding: 12px 18px 16px; display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
      .acao { border: 0; border-radius: 8px; padding: 9px 16px; font-size: 14px; font-weight: 600; cursor: pointer; }
      .acao.sec { background: #eef1f4; color: #344054; }
      .acao.pri { background: #6b2d8c; color: #fff; }
      .toast { display: none; position: fixed; right: 20px; bottom: 128px; background: #1d2939; color: #fff; padding: 10px 14px; border-radius: 10px; font-size: 13px; box-shadow: 0 6px 18px rgba(0,0,0,.3); }
      .toast.visivel { display: block; }
    </style>
    <button class="botao" type="button"><span class="pn">PN</span><span class="rotulo">Gestantes</span></button>
    <div class="toast"></div>
    <div class="fundo"><div class="caixa" role="dialog" aria-label="Gestantes">
      <div class="topo"><h2 class="titulo">Gestantes</h2><button class="fechar" type="button" aria-label="Fechar">&times;</button></div>
      <div class="corpo"></div>
      <div class="rodape"></div>
    </div></div>`;
  document.documentElement.appendChild(host);

  const $ = (s) => sombra.querySelector(s);
  const botao = $('.botao');
  const rotulo = $('.rotulo');
  const fundo = $('.fundo');
  const corpo = $('.corpo');
  const rodape = $('.rodape');
  const toast = $('.toast');

  function el(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === 'onclick') e.addEventListener('click', v);
      else if (k === 'value') e.value = v;
      else e.setAttribute(k, v === true ? '' : v);
    });
    filhos.flat().forEach((f) => { if (f != null && f !== false) e.append(f instanceof Node ? f : String(f)); });
    return e;
  }

  function mostrarToast(texto) {
    toast.textContent = texto;
    toast.classList.add('visivel');
    setTimeout(() => toast.classList.remove('visivel'), 5000);
  }

  async function abrirPainel() {
    try { await chrome.runtime.sendMessage({ tipo: 'abrir-painel' }); } catch (e) { mostrarToast('Recarregue a página do PEC (F5) para usar a extensão.'); }
  }

  const campo = (rot, nome, valor, extra) => el('label', Object.assign({ class: 'campo' + (extra && extra.largo ? ' largo' : '') }, {}), rot,
    el('input', Object.assign({ name: nome, value: valor || '' }, extra && extra.attrs)));

  function abrir(titulo) {
    $('.titulo').textContent = titulo;
    fundo.classList.add('aberto');
  }
  function fechar() { fundo.classList.remove('aberto'); }

  function formularioNova(d) {
    corpo.replaceChildren(
      el('div', { class: 'info' }, 'Confira os dados lidos da tela do PEC. A DUM ou a DPP é o que permite calcular kits, retornos e boas práticas.'),
      campo('Nome', 'nome', d.nome, { largo: true }),
      campo('Data de nascimento', 'nasc', d.nasc, { attrs: { placeholder: 'dd/mm/aaaa' } }),
      campo('Telefone', 'telefone', d.telefone),
      campo('DUM', 'dum', d.dum, { attrs: { type: 'date' } }),
      campo('DPP (pela DUM)', 'dpp', d.dpp, { attrs: { type: 'date' } }),
      campo('DPP pela USG (se tiver)', 'dppUsg', d.dppUsg, { attrs: { type: 'date' } }),
      el('label', { class: 'campo' }, 'Risco', el('select', { name: 'risco' }, GP.RISCOS.map((r) => el('option', { value: r }, r)))),
      campo('ACS', 'acs', '', { attrs: { list: 'gp-acs' } }),
      campo('Microárea', 'microarea', d.microarea),
      el('datalist', { id: 'gp-acs' }, Array.from(new Set(lista.map((g) => g.acs).filter(Boolean))).map((a) => el('option', { value: a }))),
      el('label', { class: 'campo largo' }, 'Observação', el('textarea', { name: 'obs' }))
    );
    rodape.replaceChildren(
      el('button', { class: 'acao sec', type: 'button', onclick: fechar }, 'Cancelar'),
      el('button', { class: 'acao pri', type: 'button', onclick: () => salvarNova(d) }, 'Colocar na lista')
    );
    abrir('Colocar na lista de gestantes');
    sombra.querySelector('[name="dum"]').focus();
  }

  const valorCampo = (n) => { const c = sombra.querySelector('[name="' + n + '"]'); return c ? c.value.trim() : ''; };

  async function salvarNova(d) {
    const nome = valorCampo('nome');
    if (!nome) return;
    try {
      await GP.adicionar({
        nome, nasc: valorCampo('nasc'), telefone: valorCampo('telefone'), cpf: d.cpf, cns: d.cns, pecId: d.pecId,
        dum: valorCampo('dum'), dpp: valorCampo('dpp'), dppUsg: valorCampo('dppUsg'), risco: valorCampo('risco'),
        acs: valorCampo('acs'), microarea: valorCampo('microarea'), obs: valorCampo('obs')
      }, 'Entrou na lista pela tela do PEC');
      fechar();
      mostrarToast('Gestante colocada na lista.');
    } catch (e) {
      mostrarToast('Não foi possível salvar. Recarregue o PEC (F5) e tente de novo.');
    }
  }

  function resumoDaGestante(g, d) {
    const i = GP.ig(g);
    const pend = pendPorId.get(g.id) || [];
    const mudancas = [];
    if (d.dum && d.dum !== g.dum) mudancas.push(['dum', d.dum, 'DUM ' + GP.isoParaBR(d.dum)]);
    if (d.dpp && d.dpp !== g.dpp) mudancas.push(['dpp', d.dpp, 'DPP ' + GP.isoParaBR(d.dpp)]);
    if (d.dppUsg && d.dppUsg !== g.dppUsg) mudancas.push(['dppUsg', d.dppUsg, 'DPP USG ' + GP.isoParaBR(d.dppUsg)]);
    if (d.telefone && GP.soDigitos(d.telefone) !== GP.soDigitos(g.telefone)) mudancas.push(['telefone', d.telefone, 'telefone ' + d.telefone]);
    if (d.pecId && d.pecId !== g.pecId) mudancas.push(['pecId', d.pecId, 'código do PEC']);
    corpo.replaceChildren(
      el('div', { class: 'info' },
        el('b', {}, g.nome), ' · ', i ? 'IG ' + i.texto + ' (' + i.trimestre + 'º tri)' : 'sem DUM/DPP',
        GP.dppEfetiva(g) ? ' · DPP ' + GP.isoParaBR(GP.dppEfetiva(g)) : '', ' · risco ' + (g.risco || '—')),
      el('div', { class: 'pend' },
        pend.length ? pend.map((p) => el('div', { class: 'p', style: 'border-left-color:' + GP.GRAVIDADE[p.gravidade].cor },
          el('b', {}, GP.TIPOS[p.tipo].nome + ': '), p.titulo, el('small', {}, p.detalhe)))
          : el('div', { class: 'p' }, 'Nenhuma pendência no momento.')),
      mudancas.length ? el('div', { class: 'info largo' }, 'Esta tela mostra dados novos: ' + mudancas.map((m) => m[2]).join(', ') + '.') : null
    );
    rodape.replaceChildren(
      el('button', { class: 'acao sec', type: 'button', onclick: fechar }, 'Fechar'),
      mudancas.length ? el('button', {
        class: 'acao sec', type: 'button', onclick: async () => {
          const m = {};
          mudancas.forEach(([k, v]) => (m[k] = v));
          await GP.atualizar(g.id, m, 'Atualizado pela tela do PEC: ' + mudancas.map((x) => x[2]).join(', '));
          fechar();
          mostrarToast('Dados atualizados.');
        }
      }, 'Atualizar com esta tela') : null,
      el('button', { class: 'acao pri', type: 'button', onclick: () => { fechar(); abrirPainel(); } }, 'Abrir o painel')
    );
    abrir('Gestante na lista');
  }

  botao.addEventListener('click', () => {
    const d = lerCidadaoCompleto();
    if (!d) { mostrarToast('Não encontrei um cidadão aberto nesta tela.'); return; }
    const g = GP.acharGestante(lista, d.nome, d.nasc, d.pecId);
    if (g) resumoDaGestante(g, d); else formularioNova(d);
  });
  $('.fechar').addEventListener('click', fechar);
  fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
  ['keydown', 'keyup', 'keypress'].forEach((t) => fundo.addEventListener(t, (e) => {
    e.stopPropagation();
    if (t === 'keydown' && e.key === 'Escape') fechar();
  }));

  /* ---------------- acompanha a navegação do PEC ---------------- */
  function atualizarBotao() {
    const id = identificar();
    if (!id) { botao.classList.remove('visivel'); return; }
    const g = GP.acharGestante(lista, id.nome, id.nasc, pecIdDaTela(id.nome));
    if (!g) {
      const idade = GP.idade(id.nasc);
      const podeSer = id.sexo !== 'Masculino' && (idade == null || (idade >= 9 && idade <= 55));
      botao.classList.toggle('visivel', podeSer);
      botao.classList.remove('na-lista');
      rotulo.textContent = '+ Lista de gestantes';
      return;
    }
    if (!g.pecId) {
      const pecId = pecIdDaTela(id.nome);
      if (pecId) { g.pecId = pecId; GP.atualizar(g.id, { pecId }).catch(() => {}); }
    }
    const i = GP.ig(g);
    const pend = (pendPorId.get(g.id) || []).length;
    botao.classList.add('visivel', 'na-lista');
    rotulo.replaceChildren(document.createTextNode('Gestante' + (i ? ' · ' + i.texto : '') + ' '));
    if (pend) rotulo.append(el('span', { class: 'n' }, String(pend)));
  }

  async function recalcular() {
    try {
      const r = await GP.calcularTudo();
      lista = r.lista;
      pendPorId = r.porGestante;
    } catch (e) {
      vivo = false;
    }
    atualizarBotao();
  }

  let espera = null;
  try {
    chrome.storage.onChanged.addListener((m, area) => {
      if (area !== 'local') return;
      if (m[GP.CHAVE] || m[GP.CHAVE_AGENDA] || m[GP.CHAVE_CONFIG]) {
        clearTimeout(espera);
        espera = setTimeout(recalcular, 400);
      }
    });
  } catch (e) {
    vivo = false;
  }

  recalcular();
  const relogio = setInterval(() => {
    if (!vivo) { clearInterval(relogio); host.remove(); return; }
    if (!fundo.classList.contains('aberto')) atualizarBotao();
  }, 1200);
})();
