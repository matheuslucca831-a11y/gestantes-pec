/* Painel das gestantes: resumo, abas e ações rápidas em cada pendência. */
(function () {
  const $ = (s) => document.querySelector(s);
  let dados = null;        // resultado de GP.calcularTudo()
  let aba = 'pendencias';
  let filtroCartao = '';   // filtro vindo dos cartões do resumo

  /* ---------------- utilidades de tela ---------------- */
  function h(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else if (k === 'checked') e.checked = !!v;
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    filhos.flat(Infinity).forEach((f) => { if (f != null && f !== false) e.append(f instanceof Node ? f : String(f)); });
    return e;
  }

  let tempoToast = null;
  function avisar(texto, botao) {
    const t = $('#toast');
    t.replaceChildren(h('span', {}, texto));
    if (botao) t.append(h('button', { type: 'button', onclick: () => { t.classList.remove('visivel'); botao.acao(); } }, botao.texto));
    t.classList.add('visivel');
    clearTimeout(tempoToast);
    tempoToast = setTimeout(() => t.classList.remove('visivel'), botao ? 9000 : 4500);
  }

  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

  function confirmar(titulo, texto, botao) {
    return new Promise((resolve) => {
      const d = $('#dlg2');
      const fim = (v) => { d.close(); resolve(v); };
      d.replaceChildren(h('div', { class: 'dform' },
        h('h2', {}, titulo), h('p', {}, texto),
        h('div', { class: 'rodape-dlg' },
          h('button', { class: 'btn', type: 'button', onclick: () => fim(false) }, 'Cancelar'),
          h('button', { class: 'btn pri', type: 'button', onclick: () => fim(true) }, botao || 'Confirmar'))));
      d.onclose = () => resolve(false);
      d.showModal();
    });
  }

  function baixar(nome, conteudo, tipo) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    const a = h('a', { href: url, download: nome });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  const br = (iso) => GP.isoParaBR(iso) || '—';
  const g = (id) => dados && dados.lista.find((x) => x.id === id);

  /* ---------------- dados derivados por gestante ---------------- */
  function info(gest) {
    const i = GP.ig(gest, dados.hoje);
    const consultas = GP.consultasDe(gest, dados.idx, dados.hoje, dados.cfg);
    const r = GP.resumoConsultas(gest, consultas, dados.hoje);
    const fase = GP.fase(gest, dados.hoje);
    const c3feitas = GP.C3.filter((b) => c3Feita(gest, b.id, r)).length;
    return { i, consultas, r, fase, pend: dados.porGestante.get(gest.id) || [], c3feitas };
  }

  /* Boa prática cumprida (marcada à mão ou contada pela agenda/contadores) */
  function c3Feita(gest, id, r) {
    const c3 = gest.c3 || {};
    if (c3[id]) return true;
    const cont = gest.contagens || {};
    if (id === 'A') {
      const dum = GP.dumEfetiva(gest);
      return !!(r && r.primeira && dum && GP.diasEntre(dum, r.primeira) <= 84);
    }
    if (id === 'B') return Math.max(Number(cont.B) || 0, r ? r.realizadas.length : 0) >= 7;
    if (id === 'C' || id === 'D') return (Number(cont[id]) || 0) >= 7;
    if (id === 'E') return (Number(cont.E) || 0) >= 3;
    if (id === 'K') return GP.consultasOdonto(gest) >= 1;
    return false;
  }

  function textoBusca(gest) {
    return GP.norm([gest.nome, gest.telefone, gest.cpf, gest.cns, gest.acs, gest.microarea, gest.equipe, gest.obs].join(' '));
  }

  function passaFiltros(gest, inf, pends) {
    const q = GP.norm($('#f-busca').value);
    if (q) {
      const alvo = textoBusca(gest) + ' ' + GP.norm((pends || []).map((p) => p.titulo).join(' '));
      if (!q.split(' ').every((w) => alvo.includes(w))) return false;
    }
    const acs = $('#f-acs').value;
    if (acs && (gest.acs || '(sem ACS)') !== acs) return false;
    const risco = $('#f-risco').value;
    if (risco && (gest.risco || 'Habitual') !== risco) return false;
    return true;
  }

  function filtrarPends(pends) {
    const tipo = $('#f-tipo').value || (filtroCartao.startsWith('tipo:') ? filtroCartao.slice(5) : '');
    const grav = Number($('#f-gravidade').value) || (filtroCartao === 'altas' ? 3 : 0);
    return pends.filter((p) => (!tipo || p.tipo === tipo) && (!grav || p.gravidade >= grav));
  }

  /* ---------------- ações ---------------- */
  async function acao(nome, p, gest) {
    const id = gest.id;
    const hoje = GP.hojeISO();
    switch (nome) {
      case 'tratada':
        await GP.alterar(id, (x) => { x.tratadas = x.tratadas || {}; x.tratadas[p.chave] = { em: hoje }; }, 'Marcado como resolvido: ' + p.titulo);
        avisar('Marcado como resolvido.', { texto: 'Desfazer', acao: () => GP.alterar(id, (x) => { delete x.tratadas[p.chave]; }) });
        break;
      case 'kit-pedido':
      case 'kit-nao':
      case 'kit-chegou':
      case 'kit-entregue': {
        const status = { 'kit-pedido': 'pedido', 'kit-nao': 'nao_se_aplica', 'kit-chegou': 'chegou', 'kit-entregue': 'entregue' }[nome];
        const kit = dados.cfg.kits.find((k) => k.id === p.kitId);
        const antes = (gest.kits || {})[p.kitId];
        await GP.alterar(id, (x) => { x.kits = x.kits || {}; x.kits[p.kitId] = { status, data: hoje }; },
          (kit ? kit.nome : 'Kit') + ': ' + GP.STATUS_KIT[status]);
        avisar((kit ? kit.nome : 'Kit') + ': ' + GP.STATUS_KIT[status].toLowerCase() + ' hoje.', {
          texto: 'Desfazer', acao: () => GP.alterar(id, (x) => { if (antes) x.kits[p.kitId] = antes; else delete x.kits[p.kitId]; })
        });
        break;
      }
      case 'c3':
        await GP.alterar(id, (x) => { x.c3 = x.c3 || {}; x.c3[p.c3] = hoje; }, 'Boa prática ' + p.c3 + ' marcada: ' + (GP.C3.find((c) => c.id === p.c3) || {}).texto);
        avisar('Marcado como feito em ' + br(hoje) + '.', { texto: 'Desfazer', acao: () => GP.alterar(id, (x) => { delete x.c3[p.c3]; }) });
        break;
      case 'odonto':
        await GP.alterar(id, (x) => { x.contagens = x.contagens || {}; x.contagens.K = GP.consultasOdonto(x) + 1; }, 'Consulta odontológica somada');
        avisar('Consulta odontológica somada (' + (GP.consultasOdonto(gest) + 1) + ').', { texto: 'Desfazer', acao: () => GP.alterar(id, (x) => { x.contagens.K = Math.max(0, (Number(x.contagens.K) || 1) - 1); }) });
        break;
      case 'termo-kit':
        imprimirTermo(gest);
        break;
      case 'visita':
        await GP.alterar(id, (x) => { x.contagens = x.contagens || {}; x.contagens.E = (Number(x.contagens.E) || 0) + 1; }, 'Visita do ACS registrada');
        avisar('Visita do ACS somada.');
        break;
      case 'manual-feita':
        await GP.alterar(id, (x) => { const m = (x.manuais || []).find((y) => y.id === p.manualId); if (m) m.feita = hoje; }, 'Pendência anotada concluída: ' + p.titulo);
        avisar('Pendência concluída.');
        break;
      case 'whats':
        abrirWhats(gest, p);
        break;
      case 'busca':
        DLG.novaBusca(gest, p);
        break;
      case 'tentativa':
        DLG.tentativa(gest, (gest.buscas || []).find((b) => b.id === p.buscaId));
        break;
      case 'ficha':
        DLG.ficha(gest);
        break;
      case 'desfecho':
        DLG.ficha(gest, 'desfecho');
        break;
      default:
        break;
    }
  }

  function imprimirTermo(gest) {
    window.open(chrome.runtime.getURL('painel/termo.html?id=' + encodeURIComponent(gest.id)), '_blank');
  }

  async function adiar(p, gest, dias) {
    const ate = GP.somarDias(GP.hojeISO(), dias);
    await GP.alterar(gest.id, (x) => { x.adiadas = x.adiadas || {}; x.adiadas[p.chave] = ate; }, 'Adiado até ' + br(ate) + ': ' + p.titulo);
    avisar('Adiado até ' + br(ate) + '.', { texto: 'Desfazer', acao: () => GP.alterar(gest.id, (x) => { delete x.adiadas[p.chave]; }) });
  }

  function abrirWhats(gest, p) {
    const cfg = dados.cfg;
    const modelo = p && p.tipo === 'falta' ? cfg.msgFalta : cfg.msgGeral;
    const texto = GP.preencherModelo(modelo, {
      nome: GP.primeiroNome(gest.nome), unidade: cfg.unidade || 'Unidade de Saúde',
      data: p && p.data ? br(p.data) : '', assunto: p ? p.titulo.toLowerCase() : 'acompanhamento'
    });
    const link = GP.linkWhats(gest.telefone, texto);
    if (!link) { avisar('Sem telefone válido no cadastro desta gestante.'); return; }
    window.open(link, '_blank');
    GP.alterar(gest.id, () => {}, 'Mensagem de WhatsApp aberta' + (p ? ' (' + p.titulo + ')' : ''));
    const aberta = (gest.buscas || []).find((b) => b.status === 'aberta');
    if (aberta) avisar('WhatsApp aberto.', { texto: 'Registrar tentativa', acao: () => DLG.tentativa(gest, aberta, 'WhatsApp') });
  }

  const ROTULO_ACAO = {
    busca: 'Busca ativa', whats: 'WhatsApp', tratada: 'Resolvido', 'kit-pedido': 'Pedido hoje', 'kit-nao': 'Não se aplica',
    'kit-chegou': 'Chegou', 'kit-entregue': 'Entregue', c3: 'Feito', visita: '+1 visita', 'manual-feita': 'Concluída',
    ficha: 'Abrir ficha', desfecho: 'Registrar desfecho', tentativa: 'Registrar tentativa', odonto: '+1 consulta odonto', 'termo-kit': 'Imprimir termo'
  };

  function botaoAdiar(p, gest) {
    const caixa = h('span', { class: 'adiar' });
    const op = h('div', { class: 'op', hidden: true },
      [3, 7, 15, 30].map((d) => h('button', { type: 'button', onclick: () => adiar(p, gest, d) }, 'Por ' + d + ' dias')));
    caixa.append(h('button', {
      class: 'b', type: 'button', title: 'Esconder por alguns dias', onclick: (e) => {
        e.stopPropagation();
        document.querySelectorAll('.adiar .op').forEach((x) => { if (x !== op) x.hidden = true; });
        op.hidden = !op.hidden;
      }
    }, 'Adiar'), op);
    return caixa;
  }

  function linhaPend(p, gest) {
    const gr = GP.GRAVIDADE[p.gravidade];
    const tp = GP.TIPOS[p.tipo];
    return h('div', { class: 'pend', style: { borderLeftColor: gr.cor } },
      h('div', {},
        h('div', { class: 'tit' },
          h('span', { class: 'tipo', style: { background: tp.cor } }, tp.nome),
          h('span', { class: 'grav', style: { color: gr.cor } }, gr.nome.toUpperCase()), p.titulo),
        h('div', { class: 'det' }, p.detalhe)),
      h('div', { class: 'acoes-pend' },
        (p.acoes || []).map((a) => h('button', {
          class: 'b' + (a === 'whats' ? ' whats' : ['busca', 'kit-pedido', 'c3', 'termo-kit', 'odonto'].includes(a) ? ' pri' : ''),
          type: 'button', onclick: () => acao(a, p, gest)
        }, ROTULO_ACAO[a] || a)),
        botaoAdiar(p, gest)));
  }

  function seloIG(gest, inf) {
    if (inf.fase === 'puerperio') {
      const dias = GP.diasEntre(gest.desfecho.data, dados.hoje);
      return h('div', { class: 'selo puerp' }, h('b', {}, dias + 'd'), h('span', {}, 'pós-parto'));
    }
    if (!inf.i) return h('div', { class: 'selo sem' }, h('b', {}, '?'), h('span', {}, 'sem DUM'));
    return h('div', { class: 'selo' }, h('b', {}, inf.i.semanas + 's'), h('span', {}, inf.i.trimestre + 'º tri'));
  }

  function etiquetaRisco(gest) {
    if (gest.risco === 'Alto risco') return h('span', { class: 'etq alto' }, 'ALTO RISCO');
    if (gest.risco === 'Intermediário') return h('span', { class: 'etq inter' }, 'RISCO INTERMEDIÁRIO');
    return null;
  }

  function linhaInfo(gest, inf) {
    const idade = GP.idade(gest.nasc);
    const partes = [];
    if (idade != null) partes.push(idade + ' anos');
    partes.push(gest.telefone ? '☎ ' + gest.telefone : 'sem telefone');
    if (gest.acs || gest.microarea) partes.push('ACS ' + (gest.acs || '—') + (gest.microarea ? ' (MA ' + gest.microarea + ')' : ''));
    const l2 = [];
    if (GP.dppEfetiva(gest)) l2.push(['DPP ', br(GP.dppEfetiva(gest))]);
    l2.push(['Última consulta ', inf.r.ultima ? br(inf.r.ultima) : '—']);
    l2.push(['Próxima ', inf.r.proxima ? br(inf.r.proxima.dia) + ' ' + GP.horaBR(inf.r.proxima.inicio) : '—']);
    if (inf.r.faltas.length) l2.push(['Faltas ', String(inf.r.faltas.length)]);
    return [
      h('div', { class: 'linha' }, partes.join(' · ')),
      h('div', { class: 'linha' }, l2.map(([a, b], i) => [i ? ' · ' : '', a, h('b', {}, b)]))
    ];
  }

  function cartaoGestante(gest, inf, pends) {
    const pior = pends.reduce((m, p) => Math.max(m, p.gravidade), 0);
    return h('article', { class: 'item', style: { borderLeftColor: pior ? GP.GRAVIDADE[pior].cor : '#e4e7ec' } },
      seloIG(gest, inf),
      h('div', {},
        h('div', { class: 'nome', onclick: () => DLG.ficha(gest) }, gest.nome, etiquetaRisco(gest)),
        linhaInfo(gest, inf),
        pends.length ? h('div', { class: 'pends' }, pends.map((p) => linhaPend(p, gest))) : null),
      h('div', { class: 'lado' },
        h('button', { class: 'b whats', type: 'button', onclick: () => abrirWhats(gest, pends.find((p) => p.tipo === 'falta') || pends[0]) }, 'WhatsApp'),
        h('button', { class: 'b', type: 'button', onclick: () => DLG.novaBusca(gest, pends[0]) }, 'Busca ativa'),
        h('button', { class: 'b', type: 'button', onclick: () => DLG.ficha(gest) }, 'Ficha')));
  }

  /* ---------------- telas ---------------- */
  function vazio(texto, botao) {
    return h('div', { class: 'vazio' }, texto, botao ? h('div', {}, h('button', { class: 'btn', type: 'button', onclick: botao.acao }, botao.texto)) : null);
  }

  function telaPendencias() {
    const itens = [];
    dados.lista.forEach((gest) => {
      const pends = filtrarPends(dados.porGestante.get(gest.id) || []);
      if (!pends.length) return;
      const inf = info(gest);
      if (!passaFiltros(gest, inf, pends)) return;
      itens.push({ gest, inf, pends, peso: pends.reduce((s, p) => s + Math.pow(10, p.gravidade), 0) });
    });
    itens.sort((a, b) => b.peso - a.peso || a.gest.nome.localeCompare(b.gest.nome));
    if (!dados.lista.length) {
      return [vazio(h('span', {}, h('b', {}, 'Nenhuma gestante na lista ainda. '),
        'Importe a planilha das gestantes da unidade, coloque pela tela do PEC (botão roxo "PN" na ficha da cidadã) ou cadastre aqui.'),
      { texto: 'Importar lista', acao: () => DLG.importar() })];
    }
    if (!itens.length) return [vazio('Nenhuma pendência com esses filtros. 🎉')];
    return itens.map((x) => cartaoGestante(x.gest, x.inf, x.pends));
  }

  /* "Kit exames 2º trimestre" → "2º tri"; "Kit enxoval / bebê" → "Enxoval" */
  function siglaKit(k) {
    const m = k.nome.match(/(\d)\s*[ºo°]\s*tri/i);
    if (m) return m[1] + 'º tri';
    const p = k.nome.replace(/^kit\s*(de\s*)?/i, '').split(/[\s/(]/)[0];
    return p.charAt(0).toUpperCase() + p.slice(1, 8);
  }

  function bolinhasC3(gest, inf) {
    return h('span', { class: 'c3barra', title: inf.c3feitas + ' de 11 boas práticas' },
      GP.C3.map((b) => h('i', { class: c3Feita(gest, b.id, inf.r) ? 'ok' : '', title: b.id + ' – ' + b.texto })));
  }

  function telaGestantes() {
    const lista = dados.lista.filter((x) => ['gestante', 'verificar'].includes(GP.fase(x, dados.hoje)));
    const sug = GP.possiveisGestantes(dados.lista, dados.idx, dados.hoje);
    const saida = [];
    if (sug.length) {
      saida.push(h('div', { class: 'sugestoes' },
        h('h3', {}, 'Na agenda com “pré-natal” e fora da lista (' + sug.length + ')'),
        sug.slice(0, 15).map((s) => h('div', { class: 's' },
          h('span', {}, h('b', {}, s.nome), ' · ', s.nasc || 'sem nascimento', ' · ', br(s.dia), ' · ', s.agendaNome, s.obs ? ' · “' + s.obs.slice(0, 60) + '”' : ''),
          h('button', { class: 'b pri', type: 'button', onclick: () => DLG.ficha(null, null, { nome: s.nome, nasc: s.nasc, telefone: s.telefone, cpf: s.cpf, cns: s.cns, pecId: s.cidadaoId }) }, 'Colocar na lista')))));
    }
    const linhas = lista.map((gest) => ({ gest, inf: info(gest) })).filter((x) => passaFiltros(x.gest, x.inf, x.inf.pend));
    const ordem = { 3: 0, 2: 1, 1: 2 };
    linhas.sort((a, b) => ((a.inf.i ? -a.inf.i.dias : 0) - (b.inf.i ? -b.inf.i.dias : 0)) || a.gest.nome.localeCompare(b.gest.nome));
    if (!linhas.length) { saida.push(vazio('Nenhuma gestante com esses filtros.')); return saida; }
    const kits = dados.cfg.kits.filter((k) => k.ativo !== false);
    saida.push(h('div', { class: 'tabela-caixa' }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, ['Gestante', 'IG', 'DPP', 'Risco', 'ACS / MA', 'Última', 'Próxima', 'Faltas', 'Kits', 'Boas práticas', 'Pendências'].map((t) => h('th', {}, t)))),
      h('tbody', {}, linhas.map(({ gest, inf }) => {
        const altas = inf.pend.filter((p) => p.gravidade === 3).length;
        return h('tr', {},
          h('td', {}, h('span', { class: 'clicavel', onclick: () => DLG.ficha(gest) }, gest.nome), h('span', { class: 'mini' }, (GP.idade(gest.nasc) != null ? GP.idade(gest.nasc) + ' anos · ' : '') + (gest.telefone || 'sem telefone'))),
          h('td', {}, inf.i ? inf.i.texto : '—', inf.fase === 'verificar' ? h('span', { class: 'mini kit-pend' }, 'verificar parto') : null),
          h('td', {}, br(GP.dppEfetiva(gest))),
          h('td', {}, gest.risco || 'Habitual'),
          h('td', {}, (gest.acs || '—') + (gest.microarea ? ' / ' + gest.microarea : '')),
          h('td', {}, inf.r.ultima ? br(inf.r.ultima) : '—'),
          h('td', {}, inf.r.proxima ? br(inf.r.proxima.dia) : h('span', { class: 'kit-pend' }, 'sem')),
          h('td', { class: 'num' }, inf.r.faltas.length || ''),
          h('td', {}, kits.map((k) => {
            const st = ((gest.kits || {})[k.id] || {}).status || '';
            if (k.regra === 'criterios') {
              const ok = GP.criteriosKit(gest, inf.r).filter((c) => c.ok).length;
              return h('span', { class: st === 'entregue' ? 'kit-ok' : ok === 6 ? 'kit-pend' : 'mini', title: k.nome + ': ' + GP.STATUS_KIT[st] + ' · ' + ok + ' de 6 critérios', style: { marginRight: '6px', display: 'inline' } },
                (st === 'entregue' ? 'Kit ✔' : st === 'nao_se_aplica' ? 'Kit –' : 'Kit ' + ok + '/6' + (ok === 6 ? ' entregar' : '')));
            }
            const devido = inf.i && inf.i.semanas >= (Number(k.aPartir) || 0) && (!k.ate || inf.i.semanas <= k.ate);
            return h('span', { class: st ? 'kit-ok' : devido ? 'kit-pend' : 'mini', title: k.nome + ': ' + GP.STATUS_KIT[st], style: { marginRight: '6px', display: 'inline' } },
              siglaKit(k) + (st === 'entregue' || st === 'chegou' ? '✔' : st === 'pedido' ? '…' : st === 'nao_se_aplica' ? '–' : devido ? '!' : ''));
          })),
          h('td', {}, bolinhasC3(gest, inf), h('span', { class: 'mini' }, inf.c3feitas + '/11')),
          h('td', { class: 'num' }, inf.pend.length ? h('span', { class: 'pill', style: { background: altas ? '#fde8e6' : '#eef1f4', color: altas ? '#b42318' : '#344054' } }, inf.pend.length) : '✔'));
      })))));
    void ordem;
    return saida;
  }

  function telaBusca() {
    const abertas = [];
    const concluidas = [];
    dados.lista.forEach((gest) => (gest.buscas || []).forEach((b) => {
      if (!passaFiltros(gest, null, [])) return;
      (b.status === 'aberta' ? abertas : concluidas).push({ gest, b });
    }));
    abertas.sort((a, b) => a.b.criadaEm.localeCompare(b.b.criadaEm));
    concluidas.sort((a, b) => (b.b.concluidaEm || '').localeCompare(a.b.concluidaEm || ''));
    const cartao = ({ gest, b }) => {
      const dias = GP.diasEntre(b.criadaEm.slice(0, 10), dados.hoje);
      return h('article', { class: 'item', style: { borderLeftColor: b.status === 'aberta' ? (dias >= 7 ? '#b42318' : '#6b2d8c') : '#cfd4dc' } },
        h('div', { class: 'selo' + (b.status === 'aberta' ? '' : ' sem') }, h('b', {}, dias + 'd'), h('span', {}, b.status === 'aberta' ? 'aberta' : 'fechada')),
        h('div', {},
          h('div', { class: 'nome', onclick: () => DLG.ficha(gest) }, gest.nome, etiquetaRisco(gest)),
          h('div', { class: 'linha' }, h('b', {}, 'Motivo: '), b.motivo),
          h('div', { class: 'linha' }, 'Aberta em ' + br(b.criadaEm) + (gest.telefone ? ' · ☎ ' + gest.telefone : ' · sem telefone') + (gest.acs ? ' · ACS ' + gest.acs : '')),
          b.status !== 'aberta' ? h('div', { class: 'linha' }, h('b', {}, 'Resultado: '), b.resultado + (b.resultadoMotivo ? ' – ' + b.resultadoMotivo : '') + ' (' + br(b.concluidaEm) + ')') : null,
          (b.tentativas || []).length ? h('div', { class: 'pends' }, b.tentativas.map((t) => h('div', { class: 'pend' },
            h('div', {}, h('div', { class: 'tit' }, br(t.em) + ' · ' + t.meio + ' · ' + t.resultado), t.obs ? h('div', { class: 'det' }, t.obs) : null), h('span')))) : h('div', { class: 'linha' }, 'Nenhuma tentativa registrada ainda.')),
        h('div', { class: 'lado' },
          b.status === 'aberta' ? [
            h('button', { class: 'b pri', type: 'button', onclick: () => DLG.tentativa(gest, b) }, 'Registrar tentativa'),
            h('button', { class: 'b whats', type: 'button', onclick: () => abrirWhats(gest, { tipo: b.origem && b.origem.startsWith('falta') ? 'falta' : 'outra', titulo: b.motivo, data: b.origem && b.origem.split('|')[1] }) }, 'WhatsApp')
          ] : h('button', {
            class: 'b', type: 'button', onclick: () => GP.alterar(gest.id, (x) => { const y = x.buscas.find((z) => z.id === b.id); y.status = 'aberta'; delete y.concluidaEm; }, 'Busca ativa reaberta')
          }, 'Reabrir'),
          h('button', { class: 'b', type: 'button', onclick: () => DLG.ficha(gest) }, 'Ficha')));
    };
    const saida = [];
    saida.push(abertas.length ? abertas.map(cartao) : vazio('Nenhuma busca ativa aberta. Ela é aberta pelo botão "Busca ativa" de uma pendência (ex.: falta).'));
    const recentes = concluidas.filter((x) => GP.diasEntre((x.b.concluidaEm || x.b.criadaEm).slice(0, 10), dados.hoje) <= 90);
    if (recentes.length) {
      saida.push(h('h3', { style: { margin: '14px 0 0', color: '#667085', fontSize: '14px' } }, 'Concluídas nos últimos 90 dias (' + recentes.length + ')'));
      saida.push(recentes.map(cartao));
    }
    return saida;
  }

  function selStatusKit(gest, k, st) {
    const sel = h('select', {
      onchange: async (e) => {
        const v = e.target.value;
        await GP.alterar(gest.id, (x) => { x.kits = x.kits || {}; if (v) x.kits[k.id] = { status: v, data: GP.hojeISO() }; else delete x.kits[k.id]; }, k.nome + ': ' + GP.STATUS_KIT[v]);
      }
    }, Object.entries(GP.STATUS_KIT).map(([v, t]) => h('option', { value: v }, t)));
    sel.value = st.status || '';
    return sel;
  }

  /* Kit Maternidade: situação + os 6 critérios em bolinhas + imprimir termo */
  function celulaKitCriterios(gest, inf, k, st) {
    const crit = GP.criteriosKit(gest, inf.r);
    const ok = crit.filter((c) => c.ok).length;
    const nomes = { inicio12: 'Início ≤12s', consultas7: '7 consultas', odonto2: '2 odonto', dtpa: 'dTpa', caderneta: 'Caderneta', exames: 'Exames' };
    return h('td', {}, selStatusKit(gest, k, st),
      h('span', { class: 'mini ' + (ok === 6 && st.status !== 'entregue' ? 'kit-pend' : '') },
        st.status === 'entregue' ? 'entregue em ' + br(st.data) : ok + ' de 6 critérios' + (ok === 6 ? ' · pode entregar' : '')),
      st.status === 'entregue' ? null : h('span', { class: 'mini' }, crit.map((c, i) => [i ? ' · ' : '', h('span', { style: { color: c.ok ? '#175cd3' : '#b42318', fontWeight: c.ok ? 400 : 700 } }, (c.ok ? '✔ ' : '✘ ') + nomes[c.id])])),
      h('button', { class: 'b', type: 'button', style: { marginTop: '4px' }, onclick: () => imprimirTermo(gest) }, 'Imprimir termo'));
  }

  function telaKits() {
    const kits = dados.cfg.kits.filter((k) => k.ativo !== false);
    const lista = dados.lista.filter((x) => GP.fase(x, dados.hoje) === 'gestante').map((gest) => ({ gest, inf: info(gest) }))
      .filter((x) => passaFiltros(x.gest, x.inf, []));
    if (!kits.length) return [vazio('Nenhum kit configurado. Cadastre os kits em Mais → Configurações.')];
    if (!lista.length) return [vazio('Nenhuma gestante em acompanhamento com esses filtros.')];
    const so = $('#f-tipo').value === 'kit' || filtroCartao === 'tipo:kit';
    lista.sort((a, b) => (b.inf.i ? b.inf.i.dias : -1) - (a.inf.i ? a.inf.i.dias : -1));
    const linhas = lista.filter(({ gest, inf }) => !so || inf.pend.some((p) => p.tipo === 'kit'));
    return [h('div', { class: 'tabela-caixa' }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Gestante'), h('th', {}, 'IG'), kits.map((k) => h('th', {}, k.nome, h('span', { class: 'mini' }, k.regra === 'criterios' ? '6 critérios do termo' : (k.aPartir || 0) + (k.ate ? ' a ' + k.ate : '+') + ' semanas'))))),
      h('tbody', {}, linhas.map(({ gest, inf }) => h('tr', {},
        h('td', {}, h('span', { class: 'clicavel', onclick: () => DLG.ficha(gest) }, gest.nome), h('span', { class: 'mini' }, gest.acs ? 'ACS ' + gest.acs : '')),
        h('td', {}, inf.i ? inf.i.texto : '—'),
        kits.map((k) => {
          const st = (gest.kits || {})[k.id] || {};
          if (k.regra === 'criterios') return celulaKitCriterios(gest, inf, k, st);
          const devido = inf.i && inf.i.semanas >= (Number(k.aPartir) || 0) && (!k.ate || inf.i.semanas <= k.ate);
          const atrasoRetorno = st.status === 'pedido' && GP.diasEntre(st.data, dados.hoje) > (Number(k.prazoDias) || 20);
          const sel = h('select', {
            onchange: async (e) => {
              const v = e.target.value;
              await GP.alterar(gest.id, (x) => { x.kits = x.kits || {}; if (v) x.kits[k.id] = { status: v, data: GP.hojeISO() }; else delete x.kits[k.id]; }, k.nome + ': ' + GP.STATUS_KIT[v]);
            }
          }, Object.entries(GP.STATUS_KIT).map(([v, t]) => h('option', { value: v }, t)));
          sel.value = st.status || '';
          return h('td', {}, sel,
            h('span', { class: 'mini ' + ((!st.status && devido) || atrasoRetorno ? 'kit-pend' : '') },
              st.status ? br(st.data) + (atrasoRetorno ? ' · cobrar' : '') : devido ? 'pedir' : 'ainda não'));
        })))))) ];
  }

  function telaPuerperas() {
    const lista = dados.lista.filter((x) => ['puerperio', 'verificar'].includes(GP.fase(x, dados.hoje)))
      .map((gest) => ({ gest, inf: info(gest) })).filter((x) => passaFiltros(x.gest, x.inf, x.inf.pend));
    if (!lista.length) return [vazio('Nenhuma puérpera (até 42 dias após o parto) nem gestação passando de 42 semanas.')];
    return lista.map(({ gest, inf }) => cartaoGestante(gest, inf, filtrarPends(inf.pend)));
  }

  function telaEncerradas() {
    const lista = dados.lista.filter((x) => GP.fase(x, dados.hoje) === 'encerrada').filter((x) => passaFiltros(x, null, []));
    if (!lista.length) return [vazio('Nenhuma gestação encerrada.')];
    lista.sort((a, b) => ((b.desfecho && b.desfecho.data) || '').localeCompare((a.desfecho && a.desfecho.data) || ''));
    return [h('div', { class: 'tabela-caixa' }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, ['Nome', 'Desfecho', 'Data', 'Observação', ''].map((t) => h('th', {}, t)))),
      h('tbody', {}, lista.map((gest) => {
        const d = gest.desfecho || {};
        const tipo = (GP.DESFECHOS.find((x) => x.id === d.tipo) || {}).nome || 'Parto (puerpério encerrado)';
        return h('tr', {},
          h('td', {}, h('span', { class: 'clicavel', onclick: () => DLG.ficha(gest) }, gest.nome)),
          h('td', {}, tipo), h('td', {}, br(d.data)), h('td', {}, d.motivo || d.local || ''),
          h('td', {}, h('button', { class: 'b perigo', type: 'button', onclick: () => excluir(gest) }, 'Excluir')));
      }))))];
  }

  async function excluir(gest) {
    const ok = await confirmar('Excluir ' + gest.nome + '?', 'A gestante e todo o histórico dela saem da lista deste computador. Isso não mexe no PEC.', 'Excluir');
    if (!ok) return;
    await GP.remover(gest.id);
    avisar('Excluída da lista.');
  }

  /* ---------------- resumo e abas ---------------- */
  function desenharResumo() {
    const ativas = dados.lista.filter((x) => ['gestante', 'verificar'].includes(GP.fase(x, dados.hoje)));
    const conta = (fn) => dados.todas.filter(fn).length;
    const dpp30 = ativas.filter((x) => { const d = GP.dppEfetiva(x); const n = d ? GP.diasEntre(dados.hoje, d) : null; return n != null && n >= 0 && n <= 30; }).length;
    const cartoes = [
      ['', ativas.length, 'gestantes em acompanhamento', false, 'gestantes'],
      ['altas', conta((p) => p.gravidade === 3), 'pendências altas', true, 'pendencias'],
      ['tipo:falta', conta((p) => p.tipo === 'falta'), 'faltas sem reagendamento', true, 'pendencias'],
      ['tipo:busca', conta((p) => p.tipo === 'busca'), 'buscas ativas abertas', false, 'busca'],
      ['tipo:kit', conta((p) => p.tipo === 'kit'), 'Kit Maternidade a resolver', false, 'pendencias'],
      ['tipo:retorno', conta((p) => p.tipo === 'retorno'), 'retornos a agendar', false, 'pendencias'],
      ['', dpp30, 'com DPP nos próximos 30 dias', false, 'gestantes']
    ];
    $('#resumo').replaceChildren(...cartoes.map(([f, n, t, alerta, destino]) => h('button', {
      type: 'button', class: 'cartao' + (alerta && n ? ' alerta' : '') + (f && filtroCartao === f ? ' ativo' : ''),
      onclick: () => {
        filtroCartao = filtroCartao === f ? '' : f;
        $('#f-tipo').value = '';
        $('#f-gravidade').value = '';
        mudarAba(destino);
      }
    }, h('div', { class: 'n' }, n), h('div', { class: 't' }, t))));
    $('#n-pendencias').textContent = dados.todas.length;
    $('#n-gestantes').textContent = ativas.length;
    $('#n-busca').textContent = dados.lista.reduce((s, x) => s + (x.buscas || []).filter((b) => b.status === 'aberta').length, 0);
    $('#n-kits').textContent = conta((p) => p.tipo === 'kit');
    $('#n-puerperas').textContent = dados.lista.filter((x) => ['puerperio', 'verificar'].includes(GP.fase(x, dados.hoje))).length;
    $('#n-encerradas').textContent = dados.lista.filter((x) => GP.fase(x, dados.hoje) === 'encerrada').length;
  }

  function preencherFiltros() {
    const manter = (sel, opcoes, primeiro) => {
      const atual = sel.value;
      sel.replaceChildren(h('option', { value: '' }, primeiro), ...opcoes.map(([v, t]) => h('option', { value: v }, t)));
      sel.value = opcoes.some(([v]) => v === atual) ? atual : '';
    };
    manter($('#f-tipo'), Object.entries(GP.TIPOS).map(([k, t]) => [k, t.nome]), 'Todos os tipos');
    const acs = Array.from(new Set(dados.lista.map((x) => x.acs || '(sem ACS)'))).sort();
    manter($('#f-acs'), acs.map((a) => [a, a === '(sem ACS)' ? 'Sem ACS informado' : 'ACS ' + a]), 'Todos os ACS');
    manter($('#f-risco'), GP.RISCOS.map((r) => [r, r]), 'Todos os riscos');
  }

  function mudarAba(nova) {
    aba = nova;
    document.querySelectorAll('#abas button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === aba));
    desenhar();
  }

  function desenhar() {
    if (!dados) return;
    desenharResumo();
    const telas = { pendencias: telaPendencias, gestantes: telaGestantes, busca: telaBusca, kits: telaKits, puerperas: telaPuerperas, encerradas: telaEncerradas };
    $('#f-tipo').hidden = !['pendencias', 'puerperas'].includes(aba);
    $('#f-gravidade').hidden = !['pendencias', 'puerperas'].includes(aba);
    $('#conteudo').replaceChildren(...[].concat(telas[aba]()).flat());
  }

  async function recarregar() {
    dados = await GP.calcularTudo();
    $('#nome-unidade').textContent = dados.cfg.unidade || 'Faltas, busca ativa, kits e pendências';
    preencherFiltros();
    desenhar();
    desenharLeitura();
  }

  /* ---------------- leitura do PEC (chip do topo e faixas) ---------------- */
  async function desenharLeitura() {
    const ult = await GP.lerChave(GP.CHAVE_ATUALIZACAO, {});
    const cfg = dados.cfg;
    const ativas = Object.values(cfg.agendas || {}).filter((a) => a && a.ativa).length;
    const bola = $('#bola-leitura');
    const txt = $('#texto-leitura');
    if (!ativas) { bola.className = 'bola'; txt.textContent = 'Ler o PEC'; }
    else if (ult.erro) { bola.className = 'bola vermelha'; txt.textContent = 'Leitura com erro'; }
    else if (ult.em) {
      const min = Math.round((Date.now() - Date.parse(ult.em)) / 60000);
      bola.className = 'bola ' + (min > 240 ? 'amarela' : 'azul');
      txt.textContent = 'Lido ' + (GP.hojeISO(new Date(ult.em)) === GP.hojeISO() ? 'às ' + GP.horaBR(Date.parse(ult.em)) : 'em ' + GP.isoParaBR(ult.em));
    } else { bola.className = 'bola amarela'; txt.textContent = 'Ler o PEC'; }
    $('#btn-ler').title = ult.erro ? 'Última leitura: ' + ult.erro : 'Ler as agendas do pré-natal no PEC agora';

    // faixa de orientação
    const faixa = $('#faixa-aviso');
    const btn = $('#btn-faixa-aviso');
    faixa.className = 'faixa roxa';
    if (!ativas && dados.lista.length) {
      $('#texto-aviso').textContent = 'Para achar faltas e retornos sozinha, a extensão precisa ler as agendas do pré-natal no PEC (enfermeira, médico, dentista).';
      btn.textContent = 'Configurar agendas';
      btn.onclick = () => DLG.pec();
      faixa.hidden = false;
    } else if (ult.erro && ativas) {
      faixa.className = 'faixa';
      $('#texto-aviso').textContent = 'A última leitura do PEC não terminou: ' + ult.erro;
      btn.textContent = 'Tentar de novo';
      btn.onclick = () => lerPec();
      faixa.hidden = false;
    } else faixa.hidden = true;
  }

  async function lerPec(opcoes) {
    $('#btn-ler').disabled = true;
    try {
      const r = await chrome.runtime.sendMessage({ tipo: 'ler-pec', opcoes: opcoes || {} });
      if (!r || !r.ok) throw new Error(r ? r.erro : 'A extensão não respondeu.');
      const x = r.resultado || {};
      avisar(x.dias ? 'PEC lido: ' + plural(x.dias, 'agenda-dia atualizada', 'agendas-dia atualizadas') + '.' : 'Agendas já estavam em dia.');
    } catch (e) {
      avisar(e.message, /agenda/i.test(e.message) ? { texto: 'Conexão com o PEC', acao: () => DLG.pec() } : null);
    } finally {
      $('#btn-ler').disabled = false;
      recarregar();
    }
  }

  function mostrarProgresso(p) {
    const f = $('#faixa-progresso');
    if (!p) { f.hidden = true; return; }
    f.hidden = false;
    $('#texto-progresso').textContent = p.total ? 'Lendo as agendas do PEC… ' + p.feitos + ' de ' + p.total + (p.dia ? ' (' + GP.isoParaBR(p.dia) + ')' : '') : 'Conectando ao PEC…';
    $('#barra-progresso').style.width = (p.total ? Math.round((p.feitos / p.total) * 100) : 3) + '%';
  }

  /* ---------------- exportar / imprimir ---------------- */
  function exportar() {
    const linhasP = [];
    const linhasG = [];
    const linhasB = [];
    const kits = dados.cfg.kits.filter((k) => k.ativo !== false);
    dados.lista.forEach((gest) => {
      const inf = info(gest);
      inf.pend.forEach((p) => linhasP.push({
        Gestante: gest.nome, Nascimento: gest.nasc, Telefone: gest.telefone, ACS: gest.acs, 'Microárea': gest.microarea,
        IG: inf.i ? inf.i.texto : '', DPP: GP.isoParaBR(GP.dppEfetiva(gest)), Tipo: GP.TIPOS[p.tipo].nome,
        Gravidade: GP.GRAVIDADE[p.gravidade].nome, 'Pendência': p.titulo, Detalhe: p.detalhe
      }));
      const linha = {
        Nome: gest.nome, Nascimento: gest.nasc, Idade: GP.idade(gest.nasc), Telefone: gest.telefone, CPF: gest.cpf, CNS: gest.cns,
        Equipe: gest.equipe, 'Microárea': gest.microarea, ACS: gest.acs, Fase: { gestante: 'Gestante', verificar: 'Verificar parto', puerperio: 'Puérpera', encerrada: 'Encerrada' }[inf.fase],
        DUM: GP.isoParaBR(gest.dum), DPP: GP.isoParaBR(GP.dppEfetiva(gest)), IG: inf.i ? inf.i.texto : '', Trimestre: inf.i ? inf.i.trimestre : '',
        Risco: gest.risco, '1ª consulta': GP.isoParaBR(inf.r.primeira), 'Última consulta': GP.isoParaBR(inf.r.ultima),
        'Próxima consulta': inf.r.proxima ? GP.isoParaBR(inf.r.proxima.dia) : '', Faltas: inf.r.faltas.length,
        'Boas práticas (de 11)': inf.c3feitas, 'Pendências': inf.pend.length
      };
      kits.forEach((k) => {
        const st = (gest.kits || {})[k.id] || {};
        linha[k.nome] = GP.STATUS_KIT[st.status || ''] + (st.data ? ' ' + GP.isoParaBR(st.data) : '');
        if (k.regra === 'criterios') {
          const crit = GP.criteriosKit(gest, inf.r);
          linha[k.nome + ' – critérios'] = crit.filter((c) => c.ok).length + ' de 6';
          linha[k.nome + ' – falta'] = crit.filter((c) => !c.ok).map((c) => c.texto.replace(/\.$/, '')).join('; ');
        }
      });
      linhasG.push(linha);
      (gest.buscas || []).forEach((b) => linhasB.push({
        Gestante: gest.nome, Telefone: gest.telefone, ACS: gest.acs, Motivo: b.motivo, Aberta: GP.isoParaBR(b.criadaEm),
        'Situação': b.status === 'aberta' ? 'Aberta' : 'Concluída', Resultado: (b.resultado || '') + (b.resultadoMotivo ? ' – ' + b.resultadoMotivo : ''),
        'Concluída em': GP.isoParaBR(b.concluidaEm), Tentativas: (b.tentativas || []).map((t) => GP.isoParaBR(t.em) + ' ' + t.meio + ': ' + t.resultado).join(' | ')
      }));
    });
    const wb = XLSX.utils.book_new();
    const folha = (linhas, nome) => {
      const ws = XLSX.utils.json_to_sheet(linhas.length ? linhas : [{ '(vazio)': '' }]);
      if (linhas.length) {
        ws['!autofilter'] = { ref: ws['!ref'] };
        ws['!cols'] = Object.keys(linhas[0]).map((k) => ({ wch: Math.min(48, Math.max(k.length, ...linhas.slice(0, 200).map((l) => String(l[k] == null ? '' : l[k]).length)) + 2) }));
      }
      XLSX.utils.book_append_sheet(wb, ws, nome);
    };
    folha(linhasP, 'Pendências');
    folha(linhasG, 'Gestantes');
    folha(linhasB, 'Busca ativa');
    const bin = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
    baixar('gestantes-' + GP.hojeISO() + '.xlsx', bin, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    avisar('Planilha salva em Downloads (tem dados pessoais: guarde em local protegido).');
  }

  /* ---------------- montagem ---------------- */
  function montar() {
    $('#versao-ext').textContent = 'versão ' + chrome.runtime.getManifest().version;
    document.querySelectorAll('#abas button').forEach((b) => b.addEventListener('click', () => { filtroCartao = ''; mudarAba(b.dataset.aba); }));
    ['#f-busca', '#f-tipo', '#f-gravidade', '#f-acs', '#f-risco'].forEach((s) => $(s).addEventListener('input', () => { if (s !== '#f-busca') filtroCartao = ''; desenhar(); }));
    $('#btn-nova').addEventListener('click', () => DLG.ficha(null));
    $('#btn-ler').addEventListener('click', () => lerPec());
    $('#btn-pec').addEventListener('click', () => DLG.pec());
    const fecharMenu = () => $('#menu-mais').removeAttribute('open');
    $('#btn-importar').addEventListener('click', () => { fecharMenu(); DLG.importar(); });
    $('#btn-exportar').addEventListener('click', () => { fecharMenu(); exportar(); });
    $('#btn-imprimir').addEventListener('click', () => { fecharMenu(); setTimeout(() => window.print(), 100); });
    $('#btn-config').addEventListener('click', () => { fecharMenu(); DLG.config(); });
    $('#btn-teste-notif').addEventListener('click', async () => {
      fecharMenu();
      await chrome.runtime.sendMessage({ tipo: 'testar-notificacao' });
      avisar('Notificação enviada. Se não apareceu, confira se o Windows permite notificações do Chrome/Edge (Configurações → Sistema → Notificações).');
    });
    $('#btn-backup').addEventListener('click', () => { fecharMenu(); DLG.backup(); });
    $('#btn-restaurar').addEventListener('click', () => { fecharMenu(); $('#arquivo-backup').click(); });
    $('#arquivo-backup').addEventListener('change', (e) => { if (e.target.files[0]) DLG.restaurar(e.target.files[0]); e.target.value = ''; });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.adiar')) document.querySelectorAll('.adiar .op').forEach((x) => (x.hidden = true));
      if (!e.target.closest('#menu-mais')) fecharMenu();
    });

    let espera = null;
    chrome.storage.onChanged.addListener((m, area) => {
      if (area !== 'local') return;
      if (m.gp_progresso) mostrarProgresso(m.gp_progresso.newValue);
      if (m[GP.CHAVE] || m[GP.CHAVE_AGENDA] || m[GP.CHAVE_CONFIG] || m[GP.CHAVE_ATUALIZACAO]) {
        clearTimeout(espera);
        espera = setTimeout(recarregar, 250);
      }
    });
    GP.lerChave('gp_progresso', null).then(mostrarProgresso);
    GP.lerChave('gp_abrir_em', '').then((a) => { if (a) { chrome.storage.local.remove('gp_abrir_em'); mudarAba(a); } });
    setInterval(() => { if (!document.querySelector('dialog[open]')) recarregar(); }, 5 * 60000);
    recarregar();
  }

  window.PAINEL = { h, avisar, confirmar, baixar, plural, info, c3Feita, recarregar, lerPec, abrirWhats, excluir, imprimirTermo, get dados() { return dados; } };
  montar();
})();
