/* Janelas do painel: ficha da gestante, busca ativa, configurações, conexão com o PEC, importação e backup. */
var DLG = (function () {
  const $ = (s) => document.querySelector(s);
  const P = () => window.PAINEL;
  const h = (...a) => P().h(...a);
  const br = (iso) => GP.isoParaBR(iso) || '—';

  function abrirDlg(conteudo, pequeno) {
    const d = pequeno ? $('#dlg2') : $('#dlg');
    d.onclose = null;
    d.replaceChildren(conteudo);
    if (!d.open) d.showModal();
    return d;
  }

  /* Põe filhos num elemento ignorando vazios e achatando listas */
  const encher = (el, ...itens) => el.replaceChildren(...itens.flat(Infinity).filter((x) => x != null && x !== false));
  const campo = (rotulo, input, classe) => h('label', { class: classe || '' }, rotulo, input);
  const valor = (form, nome) => { const c = form.querySelector('[name="' + nome + '"]'); return c ? String(c.value || '').trim() : ''; };

  /* Campo de digitação com sugestões (o texto digitado nunca é apagado) */
  function comSugestoes(nome, valorAtual, opcoes, id) {
    return [
      h('input', { name: nome, value: valorAtual || '', list: id, autocomplete: 'off' }),
      h('datalist', { id }, Array.from(new Set(opcoes.filter(Boolean))).sort().map((o) => h('option', { value: o })))
    ];
  }

  function selecao(nome, opcoes, atual) {
    const s = h('select', { name: nome }, opcoes.map(([v, t]) => h('option', { value: v }, t)));
    s.value = atual == null ? '' : atual;
    return s;
  }

  /* ============================== FICHA ============================== */
  function ficha(gest, secao, prefill) {
    const dados = P().dados;
    const nova = !gest;
    const base = gest || Object.assign({ risco: 'Habitual', kits: {}, c3: {}, contagens: {}, manuais: [], buscas: [] }, prefill || {});
    const lista = dados.lista;
    const kits = dados.cfg.kits.filter((k) => k.ativo !== false);
    const inf = gest ? P().info(gest) : null;
    let manuais = JSON.parse(JSON.stringify(base.manuais || []));

    const form = h('form', { method: 'dialog' });
    const calc = h('div', { class: 'calc largo' });

    function recalcular() {
      const tmp = { dum: valor(form, 'dum'), dpp: valor(form, 'dpp'), dppUsg: valor(form, 'dppUsg') };
      const i = GP.ig(tmp);
      calc.textContent = i ? 'Idade gestacional hoje: ' + i.semanas + ' semanas e ' + i.resto + ' dias (' + i.trimestre + 'º trimestre) · DPP ' + br(GP.dppEfetiva(tmp)) +
        (tmp.dppUsg ? ' (pela USG)' : '') : 'Informe a DUM ou a DPP para calcular a idade gestacional.';
    }

    /* --- identificação --- */
    const ident = h('div', { class: 'grade' },
      campo('Nome', h('input', { name: 'nome', value: base.nome || '', required: true }), 'duplo'),
      campo('Nascimento', h('input', { name: 'nasc', value: base.nasc || '', placeholder: 'dd/mm/aaaa' })),
      campo('Telefone', h('input', { name: 'telefone', value: base.telefone || '' })),
      campo('CPF', h('input', { name: 'cpf', value: base.cpf || '' })),
      campo('CNS', h('input', { name: 'cns', value: base.cns || '' })),
      campo('Equipe', comSugestoes('equipe', base.equipe, lista.map((x) => x.equipe), 'dl-equipe')),
      campo('Microárea', comSugestoes('microarea', base.microarea, lista.map((x) => x.microarea), 'dl-ma')),
      campo('ACS', comSugestoes('acs', base.acs, lista.map((x) => x.acs), 'dl-acs'), 'duplo'));

    /* --- gestação --- */
    const gestacao = h('div', { class: 'grade' },
      campo('DUM', h('input', { type: 'date', name: 'dum', value: base.dum || '', oninput: recalcular })),
      campo('DPP (pela DUM)', h('input', { type: 'date', name: 'dpp', value: base.dpp || '', oninput: recalcular })),
      campo('DPP pela USG', h('input', { type: 'date', name: 'dppUsg', value: base.dppUsg || '', oninput: recalcular })),
      campo('Risco', selecao('risco', GP.RISCOS.map((r) => [r, r]), base.risco || 'Habitual')),
      campo('1ª consulta do pré-natal', h('input', { type: 'date', name: 'primeiraConsulta', value: base.primeiraConsulta || '' })),
      campo('Última consulta (se não está na agenda lida)', h('input', { type: 'date', name: 'ultimaConsultaManual', value: base.ultimaConsultaManual || '' })),
      campo('Onde faz o pré-natal', comSugestoes('local', base.local, ['Na unidade', 'Unidade + pré-natal de alto risco', 'Unidade + particular/convênio'].concat(lista.map((x) => x.local)), 'dl-local'), 'duplo'),
      calc);

    /* --- kits --- */
    const kitsGrade = h('div', { class: 'grade' }, kits.map((k) => {
      const st = (base.kits || {})[k.id] || {};
      if (k.regra === 'criterios') return blocoKitCriterios(k, st);
      return h('div', { class: 'rotulo duplo' }, k.nome + ' (' + (k.aPartir || 0) + (k.ate ? ' a ' + k.ate : '+') + ' semanas)',
        h('div', { class: 'linha-form', style: { gridTemplateColumns: '1fr 150px' } },
          selecao('kit_' + k.id, Object.entries(GP.STATUS_KIT), st.status || ''),
          h('input', { type: 'date', name: 'kitdata_' + k.id, value: st.data || '' })));
    }));

    /* --- Kit Maternidade: os 6 critérios do termo --- */
    function blocoKitCriterios(k, st) {
      const r = inf ? inf.r : null;
      const crit = GP.criteriosKit(base, r);
      const kc = base.kitCriterios || {};
      const ondePreencher = {
        consultas7: 'contadas na agenda do PEC ou no campo B das boas práticas',
        dtpa: 'marque F nas boas práticas', exames: 'marque G nas boas práticas'
      };
      return h('div', { class: 'largo' },
        h('div', { class: 'grade' },
          h('div', { class: 'rotulo duplo' }, k.nome,
            h('div', { class: 'linha-form', style: { gridTemplateColumns: '1fr 150px' } },
              selecao('kit_' + k.id, Object.entries(GP.STATUS_KIT), st.status || ''),
              h('input', { type: 'date', name: 'kitdata_' + k.id, value: st.data || '' }))),
          campo('Consultas odontológicas na gestação', h('input', { type: 'number', min: 0, max: 30, name: 'cont_K', value: GP.consultasOdonto(base) || '' })),
          h('label', { style: { flexDirection: 'row', alignItems: 'center', gap: '8px', paddingTop: '18px' } },
            h('input', { type: 'checkbox', name: 'caderneta', checked: !!base.caderneta, style: { width: '18px' } }), 'Caderneta conferida')),
        h('div', { class: 'c3lista', style: { marginTop: '8px' } }, crit.map((c) => h('div', { class: 'c3item', style: { gridTemplateColumns: '22px 1fr' } },
          h('b', { style: { color: c.ok ? '#175cd3' : '#b42318' } }, c.ok ? '✔' : '✘'),
          h('span', {}, c.texto, h('span', { class: 'auto' }, c.detalhe + (!c.ok && ondePreencher[c.id] ? ' · ' + ondePreencher[c.id] : '')),
            c.id === 'inicio12' && !c.ok ? h('label', { class: 'auto', style: { display: 'flex', gap: '6px', alignItems: 'center', marginTop: '3px' } },
              h('input', { type: 'checkbox', name: 'kc_inicio12', checked: !!kc.inicio12 }), 'Exceção autorizada / início comprovado em outro serviço') : null)))),
        gest ? h('button', { class: 'b', type: 'button', style: { marginTop: '8px' }, onclick: () => P().imprimirTermo(gest) }, 'Imprimir termo de entrega e de uso de imagem') : null);
    }

    /* --- boas práticas C3 --- */
    const c3 = base.c3 || {};
    const cont = base.contagens || {};
    const autoTexto = (id) => {
      if (!inf) return '';
      if (id === 'A') return inf.r.primeira ? '1ª consulta: ' + br(inf.r.primeira) + (inf.i ? '' : '') : '';
      if (id === 'B') return 'Agenda: ' + inf.r.realizadas.length + ' consulta(s) realizada(s) lida(s)';
      return '';
    };
    const c3Lista = h('div', { class: 'c3lista' }, GP.C3.map((b) => {
      const auto = autoTexto(b.id);
      return h('label', { class: 'c3item' },
        h('input', { type: 'checkbox', name: 'c3_' + b.id, checked: !!c3[b.id] }),
        h('span', {}, h('b', {}, b.id + ' '), b.texto, auto ? h('span', { class: 'auto' }, auto) : null,
          c3[b.id] ? h('span', { class: 'auto' }, 'marcado em ' + br(c3[b.id])) : null),
        b.meta ? h('input', { type: 'number', min: 0, max: 99, name: 'cont_' + b.id, value: cont[b.id] || '', title: 'Quantidade registrada', placeholder: '0/' + b.meta }) : h('span'));
    }));

    /* --- consultas lidas da agenda --- */
    const consultas = inf && inf.consultas.length ? h('div', { class: 'tabela-caixa', style: { maxHeight: '200px' } }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, ['Data', 'Hora', 'Agenda', 'Situação no PEC', 'Para a extensão'].map((t) => h('th', {}, t)))),
      h('tbody', {}, inf.consultas.slice().reverse().map((c) => h('tr', {},
        h('td', {}, br(c.dia)), h('td', {}, GP.horaBR(c.inicio)), h('td', {}, c.agendaNome), h('td', {}, c.situacao || '—'),
        h('td', {}, { realizado: 'Consulta realizada', falta: 'Falta', cancelado: 'Cancelado', futuro: 'Agendada', hoje: 'Hoje', 'sem-registro': 'Sem registro ainda' }[c.classe])))))) :
      h('p', { class: 'sub', style: { margin: 0 } }, Object.values(dados.cfg.agendas || {}).some((a) => a.ativa) ? 'Nenhuma consulta desta gestante nas agendas lidas.' : 'Nenhuma agenda do PEC configurada ainda (Conexão com o PEC).');

    /* --- pendências anotadas --- */
    const caixaManuais = h('div', {});
    function desenharManuais() {
      encher(caixaManuais,
        manuais.length ? h('div', { class: 'pends' }, manuais.map((m, idx) => h('div', { class: 'pend' },
          h('div', {}, h('div', { class: 'tit', style: m.feita ? { textDecoration: 'line-through', color: '#667085' } : {} }, m.texto),
            h('div', { class: 'det' }, (m.prazo ? 'Prazo ' + br(m.prazo) : 'Sem prazo') + (m.feita ? ' · concluída em ' + br(m.feita) : ''))),
          h('div', { class: 'acoes-pend' },
            m.feita ? null : h('button', { class: 'b', type: 'button', onclick: () => { m.feita = GP.hojeISO(); desenharManuais(); } }, 'Concluída'),
            h('button', { class: 'b perigo', type: 'button', onclick: () => { manuais.splice(idx, 1); desenharManuais(); } }, 'Remover'))))) : null,
        h('div', { class: 'linha-form', style: { gridTemplateColumns: '1fr 150px auto', marginTop: '6px' } },
          h('input', { id: 'nova-manual', placeholder: 'Ex.: pegar resultado do ultrassom, levar cartão da gestante, pedir visita…' }),
          h('input', { id: 'nova-manual-prazo', type: 'date' }),
          h('button', {
            class: 'b pri', type: 'button', onclick: () => {
              const t = $('#nova-manual').value.trim();
              if (!t) return;
              manuais.push({ id: GP.novoId(), texto: t, prazo: $('#nova-manual-prazo').value, criadaEm: GP.hojeISO() });
              desenharManuais();
            }
          }, 'Adicionar')));
    }
    desenharManuais();

    /* --- desfecho --- */
    const d = base.desfecho || {};
    const rotuloExtra = h('span', {}, 'Local do parto / observação');
    const extra = h('input', { name: 'desfechoExtra', value: d.local || d.motivo || '' });
    const selDesf = selecao('desfecho', [['', 'Gestação em andamento']].concat(GP.DESFECHOS.map((x) => [x.id, x.nome])), d.tipo || '');
    const ajustaDesf = () => { rotuloExtra.textContent = selDesf.value === 'outros' ? 'Motivo (obrigatório em "Outros")' : selDesf.value === 'parto' ? 'Local do parto / observação' : 'Observação'; };
    selDesf.addEventListener('change', ajustaDesf);
    ajustaDesf();
    const desfecho = h('div', { class: 'grade', id: 'secao-desfecho' },
      campo('Desfecho', selDesf, 'duplo'),
      campo('Data', h('input', { type: 'date', name: 'desfechoData', value: d.data || '' })),
      h('label', {}, rotuloExtra, extra));

    const historico = gest ? h('details', {}, h('summary', { style: { cursor: 'pointer', color: '#667085', margin: '10px 0' } }, 'Histórico (' + (gest.historico || []).length + ')'),
      h('div', { class: 'historico' }, (gest.historico || []).slice().reverse().map((x) => h('div', {}, br(x.em) + ' ' + GP.horaBR(Date.parse(x.em)) + ' – ' + x.acao)))) : null;

    encher(form,
      h('h2', {}, nova ? 'Nova gestante' : base.nome),
      gest && inf && inf.pend.length ? h('p', { class: 'sub' }, inf.pend.length + ' pendência(s) agora: ' + inf.pend.slice(0, 4).map((p) => p.titulo).join(' · ') + (inf.pend.length > 4 ? '…' : '')) : null,
      h('h3', {}, 'Identificação'), ident,
      h('h3', {}, 'Gestação'), gestacao,
      kits.length ? [h('h3', {}, kits.length === 1 ? kits[0].nome : 'Kits'), kitsGrade] : null,
      h('h3', {}, 'Boas práticas do pré-natal (indicador C3)'), c3Lista,
      gest ? [h('h3', {}, 'Consultas lidas da agenda do PEC'), consultas] : null,
      h('h3', {}, 'Outras pendências (anotadas)'), caixaManuais,
      h('h3', {}, 'Desfecho'), desfecho,
      h('h3', {}, 'Observações'), h('div', { class: 'grade' }, h('label', { class: 'largo' }, h('textarea', { name: 'obs' }, base.obs || ''))),
      historico,
      h('div', { class: 'rodape-dlg' },
        gest ? h('button', { class: 'btn perigo', type: 'button', onclick: () => { $('#dlg').close(); P().excluir(gest); } }, 'Excluir') : null,
        h('button', { class: 'btn', type: 'button', onclick: () => $('#dlg').close() }, 'Cancelar'),
        h('button', { class: 'btn pri', type: 'submit' }, nova ? 'Colocar na lista' : 'Salvar')));
    form.querySelector('[name="obs"]').value = base.obs || '';

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const nome = valor(form, 'nome');
      if (!nome) { form.querySelector('[name="nome"]').focus(); return; }
      const tipoDesf = selDesf.value;
      if (tipoDesf === 'outros' && !valor(form, 'desfechoExtra')) { P().avisar('Escreva o motivo do desfecho "Outros".'); extra.focus(); return; }
      if (tipoDesf && !valor(form, 'desfechoData')) { P().avisar('Informe a data do desfecho.'); form.querySelector('[name="desfechoData"]').focus(); return; }
      let nascTxt = valor(form, 'nasc');
      if (/^\d{4}-\d{2}-\d{2}$/.test(nascTxt)) nascTxt = GP.isoParaBR(nascTxt);
      const campos = {
        nome, nasc: nascTxt, telefone: valor(form, 'telefone'), cpf: valor(form, 'cpf'), cns: valor(form, 'cns'),
        equipe: valor(form, 'equipe'), microarea: valor(form, 'microarea'), acs: valor(form, 'acs'),
        dum: valor(form, 'dum'), dpp: valor(form, 'dpp'), dppUsg: valor(form, 'dppUsg'), risco: valor(form, 'risco'),
        primeiraConsulta: valor(form, 'primeiraConsulta'), ultimaConsultaManual: valor(form, 'ultimaConsultaManual'),
        local: valor(form, 'local'), obs: form.querySelector('[name="obs"]').value.trim()
      };
      const kitsNovos = {};
      kits.forEach((k) => {
        const st = valor(form, 'kit_' + k.id);
        if (st) kitsNovos[k.id] = { status: st, data: valor(form, 'kitdata_' + k.id) || GP.hojeISO() };
      });
      const c3Novo = {};
      const contNova = {};
      GP.C3.forEach((b) => {
        if (form.querySelector('[name="c3_' + b.id + '"]').checked) c3Novo[b.id] = c3[b.id] || GP.hojeISO();
        if (b.meta) { const n = Number(valor(form, 'cont_' + b.id)); if (n) contNova[b.id] = n; }
      });
      if (form.querySelector('[name="cont_K"]')) { const n = Number(valor(form, 'cont_K')); if (n) contNova.K = n; }
      else if ((base.contagens || {}).K) contNova.K = base.contagens.K;
      const caderneta = form.querySelector('[name="caderneta"]') ? form.querySelector('[name="caderneta"]').checked : !!base.caderneta;
      const kitCriterios = Object.assign({}, base.kitCriterios || {});
      const exc = form.querySelector('[name="kc_inicio12"]');
      if (exc) kitCriterios.inicio12 = exc.checked;
      const desf = tipoDesf ? { tipo: tipoDesf, data: valor(form, 'desfechoData'), [tipoDesf === 'parto' ? 'local' : 'motivo']: valor(form, 'desfechoExtra') } : null;
      try {
        if (nova) {
          const existe = GP.acharGestante(lista, nome, nascTxt, base.pecId);
          if (existe) {
            const ok = await P().confirmar('Ela já está na lista', existe.nome + ' (' + (existe.nasc || 'sem nascimento') + ') já está cadastrada. Abrir a ficha dela em vez de criar outra?', 'Abrir a ficha');
            if (ok) { ficha(existe); return; }
          }
          const item = await GP.adicionar(Object.assign({}, campos, { pecId: base.pecId || '' }), 'Cadastrada no painel');
          await GP.alterar(item.id, (x) => { x.kits = kitsNovos; x.c3 = c3Novo; x.contagens = contNova; x.manuais = manuais; x.desfecho = desf; x.caderneta = caderneta; x.kitCriterios = kitCriterios; });
          P().avisar('Gestante colocada na lista.');
        } else {
          const mudou = [];
          if ((gest.desfecho && gest.desfecho.tipo) !== (desf && desf.tipo)) mudou.push('desfecho: ' + (desf ? (GP.DESFECHOS.find((x) => x.id === desf.tipo) || {}).nome : 'em andamento'));
          await GP.alterar(gest.id, (x) => {
            Object.assign(x, campos);
            x.kits = kitsNovos; x.c3 = c3Novo; x.contagens = contNova; x.manuais = manuais; x.desfecho = desf;
            x.caderneta = caderneta; x.kitCriterios = kitCriterios;
          }, 'Ficha editada' + (mudou.length ? ' (' + mudou.join(', ') + ')' : ''));
          P().avisar('Ficha salva.');
        }
        $('#dlg').close();
      } catch (e) {
        P().avisar('Não foi possível salvar: ' + e.message);
      }
    });

    abrirDlg(form);
    recalcular();
    if (secao === 'desfecho') setTimeout(() => $('#secao-desfecho').scrollIntoView({ block: 'center' }), 50);
    else form.querySelector(nova && !base.nome ? '[name="nome"]' : '[name="dum"]').focus();
  }

  /* ============================== BUSCA ATIVA ============================== */
  function camposTentativa(meioPadrao, opcional) {
    const meio = selecao('meio', (opcional ? [['', 'Ainda não tentei']] : []).concat(GP.MEIOS_BUSCA.map((m) => [m, m])), meioPadrao || (opcional ? '' : 'WhatsApp'));
    const resultado = selecao('resultado', GP.RESULTADOS_BUSCA.map((r) => [r.nome, r.nome + (r.conclui ? ' (fecha a busca)' : '')]), 'Não atendeu / sem resposta');
    const outrosMeio = h('label', { hidden: true }, 'Qual meio?', h('input', { name: 'meioOutros' }));
    const outros = h('label', { class: 'duplo', hidden: true }, 'Motivo (obrigatório em "Outros")', h('input', { name: 'outros' }));
    const encerrar = h('label', { class: 'largo', hidden: true, style: { flexDirection: 'row', alignItems: 'center', gap: '8px' } },
      h('input', { type: 'checkbox', name: 'encerrar' }), 'Encerrar o acompanhamento desta gestante (registra o desfecho)');
    const ajustar = () => {
      outrosMeio.hidden = meio.value !== 'Outros';
      outros.hidden = resultado.value !== 'Outros';
      const enc = /Mudou de território|outro serviço/.test(resultado.value);
      encerrar.hidden = !enc;
      encerrar.querySelector('input').checked = enc;
      resultado.disabled = opcional && !meio.value;
    };
    meio.addEventListener('change', ajustar);
    resultado.addEventListener('change', ajustar);
    setTimeout(ajustar);
    return h('div', { class: 'grade g2' }, campo('Como tentou', meio), outrosMeio, campo('Resultado', resultado), outros, encerrar,
      h('label', { class: 'largo' }, 'Observação', h('textarea', { name: 'obsT', placeholder: 'Ex.: remarcada para 10/01 com a enfermeira; mãe atendeu e vai avisar…' })));
  }

  function lerTentativa(form) {
    const meio = valor(form, 'meio');
    if (!meio) return null;
    const res = valor(form, 'resultado');
    const t = { em: new Date().toISOString(), meio: meio === 'Outros' ? 'Outros: ' + valor(form, 'meioOutros') : meio, resultado: res, obs: valor(form, 'obsT') };
    if (res === 'Outros') {
      const m = valor(form, 'outros');
      if (!m) throw new Error('Escreva o motivo do resultado "Outros".');
      t.resultado = 'Outros: ' + m;
    }
    const def = GP.RESULTADOS_BUSCA.find((r) => r.nome === res);
    t.conclui = !!(def && def.conclui);
    t.encerrar = !!(form.querySelector('[name="encerrar"]') || {}).checked;
    t.resultadoBase = res;
    return t;
  }

  function aplicarTentativa(x, b, t) {
    b.tentativas = (b.tentativas || []).concat({ em: t.em, meio: t.meio, resultado: t.resultado, obs: t.obs });
    if (t.conclui) {
      b.status = 'concluida';
      b.resultado = t.resultado;
      b.concluidaEm = t.em;
      if (b.origem) { x.tratadas = x.tratadas || {}; x.tratadas[b.origem] = { em: GP.hojeISO(), como: 'Busca ativa: ' + t.resultado }; }
    }
    if (t.encerrar && !(x.desfecho && x.desfecho.tipo)) {
      x.desfecho = { tipo: /Mudou/.test(t.resultadoBase) ? 'mudou' : 'outro_servico', data: GP.hojeISO(), motivo: 'Busca ativa: ' + t.resultado };
    }
  }

  function novaBusca(gest, p) {
    const aberta = (gest.buscas || []).find((b) => b.status === 'aberta');
    if (aberta) { tentativa(gest, aberta); return; }
    const form = h('form', { class: 'dform' },
      h('h2', {}, 'Busca ativa – ' + gest.nome),
      h('p', { class: 'sub' }, (gest.telefone ? '☎ ' + gest.telefone : 'Sem telefone no cadastro') + (gest.acs ? ' · ACS ' + gest.acs : '') + (gest.microarea ? ' · MA ' + gest.microarea : '')),
      h('div', { class: 'grade g2' }, h('label', { class: 'largo' }, 'Motivo', h('textarea', { name: 'motivo' }, p ? p.titulo : ''))),
      h('h3', {}, 'Primeira tentativa (opcional)'),
      camposTentativa('', true),
      h('div', { class: 'rodape-dlg' },
        GP.telefoneWhats(gest.telefone) ? h('button', { class: 'btn', type: 'button', onclick: () => P().abrirWhats(gest, p) }, 'Abrir WhatsApp') : null,
        h('button', { class: 'btn', type: 'button', onclick: () => $('#dlg2').close() }, 'Cancelar'),
        h('button', { class: 'btn pri', type: 'submit' }, 'Abrir busca ativa')));
    form.querySelector('[name="motivo"]').value = p ? p.titulo : '';
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const motivo = valor(form, 'motivo') || 'Busca ativa';
        const t = lerTentativa(form);
        await GP.alterar(gest.id, (x) => {
          const b = { id: GP.novoId(), criadaEm: new Date().toISOString(), motivo, origem: p ? p.chave : '', status: 'aberta', tentativas: [] };
          if (t) aplicarTentativa(x, b, t);
          x.buscas = (x.buscas || []).concat(b);
        }, 'Busca ativa aberta: ' + motivo + (t ? ' · ' + t.meio + ': ' + t.resultado : ''));
        $('#dlg2').close();
        P().avisar(t && t.conclui ? 'Busca ativa registrada e concluída.' : 'Busca ativa aberta.');
      } catch (e) { P().avisar(e.message); }
    });
    abrirDlg(form, true);
  }

  function tentativa(gest, b, meioPadrao) {
    if (!b) return;
    const form = h('form', { class: 'dform' },
      h('h2', {}, 'Tentativa de contato – ' + gest.nome),
      h('p', { class: 'sub' }, 'Busca aberta em ' + br(b.criadaEm) + ': ' + b.motivo + ' · ' + (b.tentativas || []).length + ' tentativa(s) antes'),
      camposTentativa(meioPadrao || 'WhatsApp', false),
      h('div', { class: 'rodape-dlg' },
        h('button', { class: 'btn', type: 'button', onclick: () => $('#dlg2').close() }, 'Cancelar'),
        h('button', { class: 'btn pri', type: 'submit' }, 'Registrar')));
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const t = lerTentativa(form);
        await GP.alterar(gest.id, (x) => { const y = x.buscas.find((z) => z.id === b.id); aplicarTentativa(x, y, t); },
          'Busca ativa: ' + t.meio + ' – ' + t.resultado);
        $('#dlg2').close();
        P().avisar(t.conclui ? 'Tentativa registrada. Busca ativa concluída.' : 'Tentativa registrada. A busca continua aberta.');
      } catch (e) { P().avisar(e.message); }
    });
    abrirDlg(form, true);
  }

  /* ============================== CONFIGURAÇÕES ============================== */
  async function config() {
    const cfg = await GP.config();
    let kits = JSON.parse(JSON.stringify(cfg.kits));
    const form = h('form', { method: 'dialog' });
    const caixaKits = h('div', {});
    function desenharKits() {
      encher(caixaKits,
        h('div', { class: 'linha-form', style: { gridTemplateColumns: '1fr 150px 90px 90px 110px 50px 90px', fontSize: '12px', color: '#475467' } },
          h('span', {}, 'Nome do kit'), h('span', {}, 'Regra'), h('span', {}, 'Avisar a partir de (semana)'), h('span', {}, 'Até (semana)'), h('span', {}, 'Cobrar pedido após (dias)'), h('span', {}, 'Ativo'), h('span')),
        kits.map((k, i) => h('div', { class: 'linha-form', style: { gridTemplateColumns: '1fr 150px 90px 90px 110px 50px 90px' } },
          h('input', { value: k.nome, oninput: (e) => (k.nome = e.target.value) }),
          (() => { const s = h('select', { onchange: (e) => (k.regra = e.target.value) }, h('option', { value: '' }, 'Por semanas'), h('option', { value: 'criterios' }, '6 critérios do termo')); s.value = k.regra || ''; return s; })(),
          h('input', { type: 'number', min: 0, max: 42, value: k.aPartir || 0, oninput: (e) => (k.aPartir = Number(e.target.value) || 0) }),
          h('input', { type: 'number', min: 0, max: 42, value: k.ate || '', placeholder: 'sem limite', oninput: (e) => (k.ate = Number(e.target.value) || 0) }),
          h('input', { type: 'number', min: 1, max: 120, value: k.prazoDias || 20, oninput: (e) => (k.prazoDias = Number(e.target.value) || 20) }),
          h('input', { type: 'checkbox', checked: k.ativo !== false, onchange: (e) => (k.ativo = e.target.checked), style: { width: '18px' } }),
          h('button', { class: 'b perigo', type: 'button', onclick: () => { kits.splice(i, 1); desenharKits(); } }, 'Remover'))),
        h('button', { class: 'b pri', type: 'button', onclick: () => { kits.push({ id: 'k' + GP.novoId(), nome: '', aPartir: 0, ate: 0, prazoDias: 20, ativo: true }); desenharKits(); } }, '+ Kit'));
    }
    desenharKits();

    encher(form,
      h('h2', {}, 'Configurações'),
      h('h3', {}, 'Unidade'),
      h('div', { class: 'grade g2' },
        campo('Nome da unidade (vai nas mensagens e no termo do kit)', comSugestoes('unidade', cfg.unidade, GP.UNIDADES, 'dl-unidades')),
        campo('Enfermeira que assina a declaração do kit (opcional)', h('input', { name: 'enfermeira', value: cfg.enfermeira || '', placeholder: 'Em branco = preencher à mão' }))),
      h('h3', {}, 'Leitura das agendas do PEC'),
      h('div', { class: 'grade' },
        campo('Ler quantos dias para trás', h('input', { type: 'number', name: 'diasPassados', min: 7, max: 300, value: cfg.diasPassados })),
        campo('Ler quantos dias para frente', h('input', { type: 'number', name: 'diasFuturos', min: 7, max: 180, value: cfg.diasFuturos })),
        campo('Ler sozinha (com o PEC aberto)', selecao('autoMinutos', [['0', 'Não, só quando eu clicar'], ['30', 'A cada 30 minutos'], ['60', 'A cada 1 hora'], ['120', 'A cada 2 horas'], ['240', 'A cada 4 horas']], String(cfg.autoMinutos)), 'duplo'),
        h('label', { class: 'largo', style: { flexDirection: 'row', alignItems: 'center', gap: '8px' } },
          h('input', { type: 'checkbox', name: 'faltaSemRegistro', checked: cfg.faltaSemRegistro }),
          'Agendamento que ficou "Agendado" ou "Presente na unidade" depois de 2 dias conta como falta provável')),
      h('h3', {}, 'Notificações'),
      h('div', { class: 'grade' },
        h('label', { class: 'duplo', style: { flexDirection: 'row', alignItems: 'center', gap: '8px' } }, h('input', { type: 'checkbox', name: 'notificar', checked: cfg.notificar }), 'Mostrar notificações do Windows'),
        campo('Avisar pendência nova', selecao('gravidadeMin', [['3', 'Só as altas'], ['2', 'Altas e médias'], ['1', 'Todas']], String(cfg.gravidadeMin))),
        campo('Resumo do dia a partir de', h('input', { type: 'time', name: 'resumoHora', value: cfg.resumoHora }))),
      h('h3', {}, 'Kits'),
      h('p', { class: 'sub', style: { marginTop: 0 } }, 'Kit Maternidade ("6 critérios do termo"): a partir da semana indicada mostra o que falta; com os 6 critérios cumpridos, avisa que pode entregar. Kits "por semanas" viram "Pedir" entre as semanas indicadas e "cobrar" se ficarem pedidos além do prazo.'),
      caixaKits,
      h('h3', {}, 'Mensagens de WhatsApp'),
      h('p', { class: 'sub', style: { marginTop: 0 } }, 'Use {nome}, {unidade}, {data} (da falta) e {assunto} (a pendência).'),
      h('div', { class: 'grade g2' },
        campo('Falta', h('textarea', { name: 'msgFalta' }, cfg.msgFalta), 'largo'),
        campo('Outras pendências / busca ativa', h('textarea', { name: 'msgGeral' }, cfg.msgGeral), 'largo')),
      h('div', { class: 'rodape-dlg' },
        h('button', { class: 'btn', type: 'button', onclick: () => $('#dlg').close() }, 'Cancelar'),
        h('button', { class: 'btn pri', type: 'submit' }, 'Salvar')));
    form.querySelector('[name="msgFalta"]').value = cfg.msgFalta;
    form.querySelector('[name="msgGeral"]').value = cfg.msgGeral;
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const kitsOk = kits.filter((k) => k.nome.trim()).map((k) => Object.assign(k, { nome: k.nome.trim() }));
      await GP.gravarConfig({
        unidade: valor(form, 'unidade'),
        enfermeira: valor(form, 'enfermeira'),
        diasPassados: Math.min(300, Math.max(7, Number(valor(form, 'diasPassados')) || 45)),
        diasFuturos: Math.min(180, Math.max(7, Number(valor(form, 'diasFuturos')) || 60)),
        autoMinutos: Number(valor(form, 'autoMinutos')) || 0,
        faltaSemRegistro: form.querySelector('[name="faltaSemRegistro"]').checked,
        notificar: form.querySelector('[name="notificar"]').checked,
        gravidadeMin: Number(valor(form, 'gravidadeMin')) || 3,
        resumoHora: valor(form, 'resumoHora') || '08:00',
        kits: kitsOk,
        msgFalta: form.querySelector('[name="msgFalta"]').value,
        msgGeral: form.querySelector('[name="msgGeral"]').value
      });
      $('#dlg').close();
      P().avisar('Configurações salvas.');
    });
    abrirDlg(form);
  }

  /* ============================== CONEXÃO COM O PEC ============================== */
  async function pec() {
    const caixa = h('div', { class: 'dform' }, h('h2', {}, 'Conexão com o PEC'), h('p', {}, 'Verificando…'));
    abrirDlg(caixa);
    await desenharPec(caixa);
  }

  async function desenharPec(caixa) {
    const sit = await GPPEC.situacao();
    const cfg = await GP.config();
    const lots = await GP.lerChave(GP.CHAVE_LOTACOES, {});
    const escolha = await GP.lerChave(GP.CHAVE_ESCOLHA, {});
    const ids = Array.from(new Set(Object.keys(cfg.agendas || {}).concat(Object.keys(lots))));
    const msg = h('p', { class: 'resultado', hidden: true });
    const mostrar = (t, tipo) => { msg.textContent = t; msg.className = 'resultado ' + (tipo || ''); msg.hidden = !t; };
    const linha = (ok, texto) => h('div', { class: 'pec-linha' + (ok ? ' ok' : '') }, h('span', { class: 'marca' }, ok ? '✔' : '!'), h('span', {}, texto));
    const ativas = ids.filter((id) => cfg.agendas[id] && cfg.agendas[id].ativa);

    async function gravarAgenda(id, mud) {
      const c = await GP.config();
      const ag = Object.assign({}, c.agendas);
      ag[id] = Object.assign({ nome: '', ativa: false }, ag[id], mud);
      await GP.gravarConfig({ agendas: ag });
    }

    const tabela = ids.length ? h('div', { class: 'tabela-caixa' }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, ['Acompanhar', 'Nome da agenda (profissional)', 'Vista no PEC', ''].map((t) => h('th', {}, t)))),
      h('tbody', {}, ids.map((id) => {
        const a = cfg.agendas[id] || {};
        const l = lots[id] || {};
        const nome = h('input', { value: a.nome || l.tela || '', placeholder: 'Ex.: Enf. Ana (pré-natal)', style: { width: '100%' }, onchange: (e) => gravarAgenda(id, { nome: e.target.value.trim() }) });
        return h('tr', {},
          h('td', { class: 'num' }, h('input', { type: 'checkbox', checked: !!a.ativa, onchange: (e) => gravarAgenda(id, { ativa: e.target.checked, nome: nome.value.trim() }) })),
          h('td', {}, nome, h('span', { class: 'mini' }, 'código ' + id)),
          h('td', {}, l.vistoEm ? br(l.vistoEm) : '—'),
          h('td', {}, h('button', {
            class: 'b', type: 'button', onclick: async () => {
              mostrar('Buscando o nome no PEC…');
              const n = await GPPEC.nomeDaLotacao(id);
              if (n) { nome.value = n; await gravarAgenda(id, { nome: n }); mostrar('Nome encontrado.', 'ok'); } else mostrar('O PEC não devolveu o nome. Escreva à mão (ex.: "Enf. Ana").', 'erro');
            }
          }, 'Buscar nome no PEC')));
      })))) : h('p', { class: 'sub' }, 'Nenhuma agenda vista ainda. Abra no PEC a Agenda de cada profissional que faz pré-natal (com esta extensão ligada) e volte aqui.');

    const selAgenda = selecao('opAgenda', [['', 'Automático' + (sit.agenda && !escolha.agenda ? ' (' + (sit.agenda.operationName || sit.agenda.chave) + ')' : '')]].concat(
      sit.ops.filter((o) => o.tipo === 'query').map((o) => [o.chave, (o.operationName || o.chave) + ' · ' + br(o.capturadoEm)])), escolha.agenda || '');
    selAgenda.addEventListener('change', async () => {
      const e = await GP.lerChave(GP.CHAVE_ESCOLHA, {});
      if (selAgenda.value) e.agenda = selAgenda.value; else delete e.agenda;
      await chrome.storage.local.set({ [GP.CHAVE_ESCOLHA]: e });
      mostrar('Escolha salva.', 'ok');
    });

    encher(caixa,
      h('h2', {}, 'Conexão com o PEC'),
      h('p', { class: 'sub' }, 'A extensão usa a mesma API interna que as telas do PEC usam, com o login que já está aberto neste navegador. Ela só lê: não grava nada no PEC.'),
      linha(sit.aba, sit.aba ? 'PEC aberto e conectado.' : sit.abaMsg),
      linha(!!sit.agenda, sit.agenda ? 'Leitura da agenda aprendida (' + (sit.agenda.operationName || sit.agenda.chave) + ').' : 'Abra a Agenda de um profissional no PEC uma vez para a extensão aprender a ler.'),
      linha(ativas.length > 0, ativas.length ? ativas.length + ' agenda(s) marcada(s) para acompanhar.' : 'Marque abaixo as agendas do pré-natal (enfermeira, médico e, se quiser, dentista).'),
      linha(sit.listas.length > 0, sit.listas.length ? 'Lista de gestantes do PEC aprendida (' + sit.listas.map((o) => o.operationName || o.chave).join(', ') + '): dá para importar em "Importar lista".' :
        'Opcional: abra no PEC um relatório/lista de gestantes para a extensão aprender a importar a lista de lá.'),
      h('h3', {}, 'Agendas vistas no PEC'), tabela,
      h('h3', {}, 'Leitura'),
      h('div', { class: 'grade g2' }, campo('Chamada usada para ler a agenda', selAgenda, 'largo')),
      h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' } },
        h('button', {
          class: 'b pri', type: 'button', onclick: async () => {
            const lot = ativas[0] || ids[0];
            mostrar('Lendo a agenda de hoje…');
            try {
              const itens = await GPPEC.lerDia(GP.hojeISO(), lot);
              mostrar(itens.length ? itens.length + ' agendamento(s) hoje em "' + ((cfg.agendas[lot] || {}).nome || lot) + '". Primeiros: ' + itens.slice(0, 3).map((a) => GP.horaBR(a.inicio) + ' ' + a.nome + (a.situacao ? ' (' + a.situacao + ')' : '')).join(' · ')
                : 'A leitura funcionou, mas não há agendamentos hoje nessa agenda.', 'ok');
            } catch (e) { mostrar(e.message, 'erro'); }
          }
        }, 'Testar leitura de hoje'),
        h('button', { class: 'b', type: 'button', onclick: () => { $('#dlg').close(); P().lerPec(); } }, 'Ler as agendas agora'),
        h('button', {
          class: 'b', type: 'button', title: 'Lê até 280 dias para trás (pode levar alguns minutos)', onclick: async () => {
            const ok = await P().confirmar('Ler o histórico da gestação', 'Vai ler as agendas marcadas desde 280 dias atrás, para contar as consultas e faltas da gestação inteira. Pode levar alguns minutos; deixe o PEC aberto.', 'Ler histórico');
            if (ok) { $('#dlg').close(); P().lerPec({ diasPassados: 280 }); }
          }
        }, 'Ler histórico completo'),
        h('button', {
          class: 'b', type: 'button', onclick: async () => {
            mostrar('Gerando o diagnóstico…');
            try {
              const d = await GPPEC.diagnostico();
              P().baixar('diagnostico-gestantes-pec-' + GP.hojeISO() + '.json', JSON.stringify(d, null, 2), 'application/json');
              mostrar('Arquivo salvo em Downloads (sem nomes, documentos nem telefones).', 'ok');
            } catch (e) { mostrar(e.message, 'erro'); }
          }
        }, 'Exportar diagnóstico'),
        h('button', {
          class: 'b perigo', type: 'button', onclick: async () => {
            const ok = await P().confirmar('Esquecer o que aprendeu do PEC', 'A extensão vai precisar ver de novo a agenda no PEC. A lista de gestantes e as agendas já lidas não são apagadas.', 'Esquecer');
            if (!ok) return;
            await chrome.storage.local.remove([GP.CHAVE_OPS, GP.CHAVE_ESCOLHA]);
            pec();
          }
        }, 'Esquecer o que aprendeu')),
      msg,
      h('div', { class: 'rodape-dlg' }, h('button', { class: 'btn pri', type: 'button', onclick: () => $('#dlg').close() }, 'Fechar')));
  }

  /* ============================== IMPORTAR ============================== */
  const MAPA = [
    ['nome', /^(nome|nome do cidadao|nome da gestante|nome da cidada|gestante|paciente|cidadao|cidada|nome completo|usuaria)$/],
    ['nome', /^nome/],
    ['cpfcns', /cpf.*cns|cns.*cpf/],
    ['nasc', /nasc/],
    ['cpf', /^cpf/],
    ['cns', /cns|cartao/],
    ['telefone', /telefone|celular|fone|contato|whats/],
    ['dppUsg', /dpp.*(usg|ultra)/],
    ['dum', /\bdum\b|ultima menstru/],
    ['dpp', /\bdpp\b|provavel do parto/],
    ['ig', /idade gestacional|^ig\b/],
    ['microarea', /micro/],
    ['equipe', /equipe|\bine\b/],
    ['acs', /\bacs\b|agente/],
    ['risco', /risco/],
    ['primeiraConsulta', /1.? consulta|primeira consulta/],
    ['ultimaConsultaManual', /ultima consulta|ultimo atendimento/],
    ['obs', /^obs/]
  ];

  function mapearCabecalho(linha) {
    const mapa = {};
    linha.forEach((c, i) => {
      const n = GP.norm(c).replace(/[.:]/g, '');
      if (!n) return;
      const achado = MAPA.find(([campo, re]) => re.test(n) && !Object.values(mapa).includes(campo));
      if (achado) mapa[i] = achado[0];
    });
    return mapa;
  }

  function linhasParaPessoas(linhas) {
    let ini = -1;
    let mapa = null;
    for (let i = 0; i < Math.min(linhas.length, 20); i++) {
      const m = mapearCabecalho(linhas[i] || []);
      if (Object.values(m).includes('nome')) { ini = i; mapa = m; break; }
    }
    if (ini < 0) throw new Error('Não achei o cabeçalho com a coluna "Nome". A primeira linha copiada precisa ter os títulos (Nome, Nascimento, Telefone, DUM…).');
    const pessoas = [];
    linhas.slice(ini + 1).forEach((l) => {
      const p = {};
      Object.entries(mapa).forEach(([i, campo]) => { const v = l[i]; if (v != null && String(v).trim() !== '') p[campo] = v; });
      if (!p.nome || String(p.nome).trim().length < 3) return;
      p.nome = String(p.nome).replace(/\s+/g, ' ').trim();
      if (p.nasc) p.nasc = GP.isoParaBR(GP.qualquerParaISO(p.nasc)) || String(p.nasc);
      ['dum', 'dpp', 'dppUsg', 'primeiraConsulta', 'ultimaConsultaManual'].forEach((k) => { if (p[k]) p[k] = GP.qualquerParaISO(p[k]); });
      if (p.cpfcns) { const d = GP.soDigitos(p.cpfcns); if (d.length === 11) p.cpf = d; else if (d.length === 15) p.cns = d; delete p.cpfcns; }
      if (p.ig && !p.dum && !p.dpp) {
        const m = String(p.ig).match(/(\d{1,2})\s*(?:s|sem|semanas)?\s*(?:e\s*)?(\d)?/i);
        if (m) p.dum = GP.somarDias(GP.hojeISO(), -(Number(m[1]) * 7 + (Number(m[2]) || 0)));
      }
      delete p.ig;
      if (p.risco) p.risco = /alto/i.test(p.risco) ? 'Alto risco' : /inter/i.test(p.risco) ? 'Intermediário' : 'Habitual';
      ['telefone', 'cpf', 'cns', 'microarea', 'equipe', 'acs', 'obs'].forEach((k) => { if (p[k] != null) p[k] = String(p[k]).trim(); });
      pessoas.push(p);
    });
    return pessoas;
  }

  function importar() {
    const dados = P().dados;
    let pessoas = [];
    const area = h('div', {});
    const preview = h('div', {});
    const msg = h('p', { class: 'resultado', hidden: true });
    const mostrar = (t, tipo) => { msg.textContent = t; msg.className = 'resultado ' + (tipo || ''); msg.hidden = !t; };
    const btnImportar = h('button', { class: 'btn pri', type: 'button', disabled: true }, 'Importar');

    function mostrarPreview() {
      if (!pessoas.length) { preview.replaceChildren(); btnImportar.disabled = true; return; }
      const linhas = pessoas.map((p) => {
        const existe = GP.acharGestante(dados.lista, p.nome, p.nasc, p.pecId);
        p._existe = existe ? existe.id : '';
        if (p._marcada == null) p._marcada = true;
        return p;
      });
      const novas = linhas.filter((p) => !p._existe).length;
      const cols = ['nome', 'nasc', 'telefone', 'dum', 'dpp', 'acs', 'microarea'].filter((c) => linhas.some((p) => p[c]));
      preview.replaceChildren(
        h('p', { class: 'resultado ok' }, linhas.length + ' pessoa(s) lida(s): ' + novas + ' nova(s) e ' + (linhas.length - novas) + ' já na lista (só os campos vazios delas serão completados). Desmarque quem não é gestante.'),
        h('div', { class: 'preview' }, h('table', { class: 't' },
          h('thead', {}, h('tr', {}, h('th', {}, ''), cols.map((c) => h('th', {}, { nome: 'Nome', nasc: 'Nascimento', telefone: 'Telefone', dum: 'DUM', dpp: 'DPP', acs: 'ACS', microarea: 'MA' }[c])), h('th', {}, ''))),
          h('tbody', {}, linhas.map((p) => h('tr', {},
            h('td', {}, h('input', { type: 'checkbox', checked: p._marcada, onchange: (e) => (p._marcada = e.target.checked) })),
            cols.map((c) => h('td', {}, /dum|dpp/.test(c) ? br(p[c]) : p[c] || '')),
            h('td', {}, p._existe ? h('span', { class: 'mini' }, 'já na lista') : h('span', { class: 'mini', style: { color: '#6b2d8c', fontWeight: 700 } }, 'nova'))))))));
      btnImportar.disabled = false;
    }

    function lerTabela(linhas) {
      try {
        pessoas = linhasParaPessoas(linhas);
        if (!pessoas.length) throw new Error('Achei o cabeçalho, mas nenhuma linha com nome.');
        mostrar('');
        mostrarPreview();
      } catch (e) { pessoas = []; mostrarPreview(); mostrar(e.message, 'erro'); }
    }

    const abas = {
      colar: () => {
        const ta = h('textarea', { style: { width: '100%', minHeight: '150px', fontFamily: 'Consolas, monospace', fontSize: '12px', padding: '8px', border: '1px solid #cfd4dc', borderRadius: '8px' }, placeholder: 'Copie do Excel as linhas com o cabeçalho (Nome, Nascimento, Telefone, DUM, DPP, ACS, Microárea…) e cole aqui.' });
        ta.addEventListener('input', () => {
          const linhas = ta.value.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(l.includes('\t') ? '\t' : ';'));
          if (linhas.length) lerTabela(linhas); else { pessoas = []; mostrarPreview(); }
        });
        return [ta];
      },
      arquivo: () => {
        const inp = h('input', { type: 'file', accept: '.xlsx,.xls,.csv,.txt' });
        inp.addEventListener('change', async () => {
          const f = inp.files[0];
          if (!f) return;
          try {
            const buf = await f.arrayBuffer();
            let wb;
            if (/\.(csv|txt)$/i.test(f.name)) {
              let txt = new TextDecoder('utf-8').decode(buf);
              if (txt.includes('\ufffd')) txt = new TextDecoder('windows-1252').decode(buf);
              wb = XLSX.read(txt, { type: 'string', raw: true, FS: txt.split('\n')[0].includes(';') ? ';' : undefined });
            } else wb = XLSX.read(buf, { type: 'array', cellDates: true });
            const ws = wb.Sheets[wb.SheetNames[0]];
            lerTabela(XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' }));
          } catch (e) { mostrar('Não consegui ler o arquivo: ' + e.message, 'erro'); }
        });
        return [h('p', { class: 'sub', style: { marginTop: 0 } }, 'Planilha da unidade ou CSV baixado do PEC (ex.: Acompanhamento de condições de saúde, relatório de gestantes). A 1ª aba é lida.'), inp];
      },
      pec: () => {
        const caixa = h('div', {}, h('p', {}, 'Verificando…'));
        GPPEC.escolhidas().then(({ listas }) => {
          if (!listas.length) {
            caixa.replaceChildren(h('p', { class: 'sub', style: { marginTop: 0 } },
              'Ainda não aprendi nenhuma lista de gestantes do PEC. Abra no PEC, com a extensão ligada, um relatório/lista de gestantes (ex.: relatório operacional de gestantes ou acompanhamento com filtro de gestantes) e volte aqui. Enquanto isso, use as outras abas.'));
            return;
          }
          const sel = selecao('lista', listas.map((o) => [o.chave, (o.operationName || o.chave) + ' · visto em ' + br(o.capturadoEm)]), listas[0].chave);
          caixa.replaceChildren(h('div', { class: 'grade g2' }, campo('Lista aprendida', sel, 'largo')),
            h('button', {
              class: 'b pri', type: 'button', style: { marginTop: '8px' }, onclick: async () => {
                mostrar('Lendo a lista no PEC…');
                try {
                  pessoas = await GPPEC.lerLista(sel.value);
                  mostrar(pessoas.length ? '' : 'A chamada funcionou, mas não reconheci pessoas na resposta. Use "Exportar diagnóstico" em Conexão com o PEC e mande para quem dá suporte.', pessoas.length ? '' : 'erro');
                  mostrarPreview();
                } catch (e) { mostrar(e.message, 'erro'); }
              }
            }, 'Ler a lista do PEC'));
        });
        return [caixa];
      }
    };
    const botoesAbas = h('div', { class: 'abas-dlg' });
    const trocar = (nome) => {
      botoesAbas.querySelectorAll('button').forEach((b) => b.classList.toggle('ativa', b.dataset.a === nome));
      area.replaceChildren(...abas[nome]());
    };
    [['colar', 'Colar do Excel'], ['arquivo', 'Arquivo (.xlsx / .csv)'], ['pec', 'Lista do PEC']].forEach(([a, t]) =>
      botoesAbas.append(h('button', { type: 'button', 'data-a': a, onclick: () => trocar(a) }, t)));

    btnImportar.addEventListener('click', async () => {
      const marcadas = pessoas.filter((p) => p._marcada);
      if (!marcadas.length) return;
      btnImportar.disabled = true;
      const lista = await GP.listar();
      let novas = 0;
      let atualizadas = 0;
      const agora = new Date().toISOString();
      marcadas.forEach((p) => {
        const limpo = Object.fromEntries(Object.entries(p).filter(([k, v]) => !k.startsWith('_') && v != null && v !== ''));
        const existe = GP.acharGestante(lista, limpo.nome, limpo.nasc, limpo.pecId);
        if (existe) {
          let mudou = false;
          Object.entries(limpo).forEach(([k, v]) => { if (!existe[k]) { existe[k] = v; mudou = true; } });
          if (mudou) { existe.atualizadoEm = agora; existe.historico = (existe.historico || []).concat({ em: agora, acao: 'Dados completados pela importação' }); atualizadas++; }
        } else {
          lista.push(Object.assign({
            id: GP.novoId(), nome: '', nasc: '', cpf: '', cns: '', telefone: '', pecId: '', equipe: '', microarea: '', acs: '', dum: '', dpp: '', dppUsg: '',
            primeiraConsulta: '', ultimaConsultaManual: '', risco: 'Habitual', local: '', obs: '', kits: {}, c3: {}, contagens: {}, buscas: [], manuais: [],
            tratadas: {}, adiadas: {}, desfecho: null, criadoEm: agora, atualizadoEm: agora, historico: [{ em: agora, acao: 'Entrou na lista pela importação' }]
          }, limpo));
          novas++;
        }
      });
      await GP.salvarTudo(lista);
      $('#dlg').close();
      P().avisar('Importação concluída: ' + novas + ' nova(s), ' + atualizadas + ' completada(s).');
    });

    abrirDlg(h('div', { class: 'dform' },
      h('h2', {}, 'Importar lista de gestantes'),
      h('p', { class: 'sub' }, 'Colunas reconhecidas: Nome, Nascimento, Telefone, CPF, CNS, DUM, DPP, DPP USG, IG (semanas), ACS, Microárea, Equipe, Risco, 1ª consulta, Observação. Quem já está na lista não é duplicada.'),
      botoesAbas, area, msg, preview,
      h('div', { class: 'rodape-dlg' }, h('button', { class: 'btn', type: 'button', onclick: () => $('#dlg').close() }, 'Cancelar'), btnImportar)));
    trocar('colar');
  }

  /* ============================== BACKUP ============================== */
  async function backup() {
    const [lista, cfg] = await Promise.all([GP.listar(), GP.lerChave(GP.CHAVE_CONFIG, {})]);
    const conteudo = { app: 'gestantes-pec', versao: chrome.runtime.getManifest().version, em: new Date().toISOString(), gestantes: lista, config: cfg };
    P().baixar('backup-gestantes-' + GP.hojeISO() + '.json', JSON.stringify(conteudo), 'application/json');
    P().avisar('Backup salvo em Downloads. Ele tem dados de saúde sem criptografia: guarde em local protegido.');
  }

  async function restaurar(arquivo) {
    let b;
    try { b = JSON.parse(await arquivo.text()); } catch (e) { P().avisar('Arquivo inválido.'); return; }
    if (!b || b.app !== 'gestantes-pec' || !Array.isArray(b.gestantes)) { P().avisar('Este arquivo não é um backup das Gestantes.'); return; }
    const ok = await P().confirmar('Restaurar backup', 'Backup de ' + br(b.em) + ' com ' + b.gestantes.length + ' gestante(s). Ele será juntado com a lista atual (fica a versão mais nova de cada uma) e as configurações do backup serão usadas.', 'Restaurar');
    if (!ok) return;
    const atual = await GP.listar();
    const porId = new Map(atual.map((x) => [x.id, x]));
    b.gestantes.forEach((x) => {
      const y = porId.get(x.id);
      if (!y || String(x.atualizadoEm) > String(y.atualizadoEm)) porId.set(x.id, x);
    });
    await GP.salvarTudo(Array.from(porId.values()));
    if (b.config && typeof b.config === 'object') await chrome.storage.local.set({ [GP.CHAVE_CONFIG]: b.config });
    P().avisar('Backup restaurado.');
  }

  return { ficha, novaBusca, tentativa, config, pec, importar, backup, restaurar };
})();
