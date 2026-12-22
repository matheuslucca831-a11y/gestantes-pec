/* Conversa com a API do e-SUS PEC (usada pelo painel e pelo serviço de fundo).
 * O PEC não tem API oficial: usamos as mesmas chamadas que as telas do PEC fazem,
 * aprendidas pela ponte (pec/ponte.js) enquanto a equipe usa o PEC normalmente.
 * Base: a mesma técnica da extensão "Fila da Psicologia". */
var GPPEC = (function () {
  const PADROES_PEC = ['https://esuss.saosebastiao.sp.gov.br/*', 'http://esuss.saosebastiao.sp.gov.br/*'];
  const DIA = 86400000;

  function erro(msg, codigo) {
    const e = new Error(msg);
    e.codigo = codigo || '';
    return e;
  }

  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------------- aba do PEC ---------------- */
  async function abaDoPec() {
    const abas = await chrome.tabs.query({ url: PADROES_PEC });
    if (!abas.length) throw erro('Abra o e-SUS PEC em uma aba deste navegador e entre com o seu login.', 'sem-aba');
    abas.sort((a, b) => (b.active - a.active) || ((b.lastAccessed || 0) - (a.lastAccessed || 0)));
    for (const aba of abas) {
      try {
        const r = await chrome.tabs.sendMessage(aba.id, { tipo: 'gp-status' });
        if (r && r.ok) return aba;
      } catch (e) { /* aba sem a extensão carregada */ }
    }
    throw erro('A aba do PEC está aberta, mas precisa ser recarregada (F5) para a extensão funcionar nela.', 'recarregar');
  }

  async function chamar(op, variables) {
    const aba = await abaDoPec();
    const r = await chrome.tabs.sendMessage(aba.id, {
      tipo: 'gp-gql', url: op.url, operationName: op.operationName || null,
      query: op.query, variables, cabecalhos: op.cabecalhos || {}
    });
    if (!r) throw erro('A aba do PEC não respondeu. Recarregue o PEC (F5).');
    if (r.status === 401 || r.status === 403) throw erro('O login do PEC expirou. Entre de novo no PEC.', 'login');
    if (!r.ok && !r.json) throw erro('O PEC respondeu com erro ' + r.status + (r.erro ? ' (' + r.erro + ')' : '') + '.');
    const j = r.json || {};
    if (j.errors && j.errors.length) {
      const msg = j.errors.map((e) => e.message).filter(Boolean).join(' · ');
      throw erro('O PEC recusou: ' + (msg || 'erro sem descrição'), 'recusado');
    }
    return j.data || {};
  }

  /* ---------------- operações aprendidas ---------------- */
  async function listarOps() {
    const ops = await GP.lerChave(GP.CHAVE_OPS, {});
    return Object.values(ops).sort((a, b) => String(b.capturadoEm).localeCompare(String(a.capturadoEm)));
  }

  function temData(v) {
    return /\d{4}-\d{2}-\d{2}|\b1[5-9]\d{11}\b|\d{2}\/\d{2}\/\d{4}/.test(JSON.stringify(v || {}));
  }

  function pontosAgenda(op) {
    if (op.tipo !== 'query') return -1;
    const nome = op.operationName || '';
    const txt = nome + ' ' + op.query.slice(0, 400);
    let p = 0;
    if (/agenda/i.test(nome)) p += 4;
    if (/agendamentos|agendad/i.test(txt)) p += 3;
    if (/lotacao/i.test(JSON.stringify(op.variables))) p += 2;
    if (temData(op.variables)) p += 3; else p -= 5;
    if (/cidadaoId/i.test(JSON.stringify(op.variables))) p -= 4; // agenda de um paciente só
    if (/horario|disponib|config|feriado|fechamento|mesAgenda/i.test(nome)) p -= 3;
    return p;
  }

  function ehLista(op) {
    return op.tipo === 'query' && /gestan|gestac|pre.?natal|puerp/i.test((op.operationName || '') + ' ' + op.query.slice(0, 800));
  }

  async function escolhidas() {
    const ops = await listarOps();
    const escolha = await GP.lerChave(GP.CHAVE_ESCOLHA, {});
    let agenda = null;
    if (escolha.agenda) agenda = ops.find((x) => x.chave === escolha.agenda) || null;
    if (!agenda) {
      const cand = ops.map((o) => [pontosAgenda(o), o]).filter(([p]) => p > 0).sort((a, b) => b[0] - a[0]);
      agenda = cand.length ? cand[0][1] : null;
    }
    return {
      ops, agenda,
      lotacao: ops.find((o) => o.tipo === 'query' && /lotacao\s*\(\s*id:/.test(o.query)) || null,
      listas: ops.filter(ehLista)
    };
  }

  /* ---------------- datas dentro das variáveis ---------------- */
  const RE_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
  const RE_DATAHORA = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;
  const RE_BR = /^(\d{2})\/(\d{2})\/(\d{4})$/;
  const RE_HORA = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;
  const ehEpoch = (v) => typeof v === 'number' && v > 1.2e12 && v < 4.2e12;
  const ehEpochTexto = (v) => typeof v === 'string' && /^\d{13}$/.test(v) && ehEpoch(Number(v));
  const p2 = (n) => String(n).padStart(2, '0');

  function percorrer(obj, fn, caminho) {
    caminho = caminho || [];
    if (Array.isArray(obj)) return obj.map((v, i) => percorrer(v, fn, caminho.concat(i)));
    if (obj && typeof obj === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(obj)) out[k] = percorrer(v, fn, caminho.concat(k));
      return out;
    }
    return fn(obj, caminho);
  }

  function dataLocal(iso) {
    const m = String(iso).match(RE_DATA);
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }

  function isoLocal(d) {
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }

  function formatarComoOriginal(original, ms) {
    const d = new Date(ms);
    const m = original.match(RE_DATAHORA);
    if (m[7] === 'Z') return d.toISOString().replace(/\.\d{3}Z$/, m[0].includes('.') ? '.000Z' : 'Z');
    let s = isoLocal(d) + original.charAt(10) + p2(d.getHours()) + ':' + p2(d.getMinutes());
    if (m[6] !== undefined) s += ':' + p2(d.getSeconds());
    if (m[7]) {
      const off = -d.getTimezoneOffset();
      const sinal = off >= 0 ? '+' : '-';
      s += sinal + p2(Math.floor(Math.abs(off) / 60)) + (m[7].includes(':') ? ':' : '') + p2(Math.abs(off) % 60);
    }
    return s;
  }

  function dataReferencia(vars) {
    let menor = null;
    percorrer(vars, (v, caminho) => {
      if (/nasc/i.test(String(caminho[caminho.length - 1] || ''))) return v;
      let d = null;
      if (typeof v === 'string' && RE_DATA.test(v)) d = dataLocal(v);
      else if (typeof v === 'string' && RE_DATAHORA.test(v)) d = new Date(Date.parse(v));
      else if (typeof v === 'string' && RE_BR.test(v)) { const m = v.match(RE_BR); d = new Date(+m[3], +m[2] - 1, +m[1]); }
      else if (ehEpoch(v) || ehEpochTexto(v)) d = new Date(Number(v));
      if (d && !isNaN(d)) {
        d.setHours(0, 0, 0, 0);
        if (!menor || d < menor) menor = d;
      }
      return v;
    });
    return menor;
  }

  function deslocarDias(vars, dias) {
    const ms = dias * DIA;
    return percorrer(vars, (v, caminho) => {
      if (/nasc/i.test(String(caminho[caminho.length - 1] || ''))) return v;
      if (typeof v === 'string' && RE_DATA.test(v)) { const d = dataLocal(v); d.setDate(d.getDate() + dias); return isoLocal(d); }
      if (typeof v === 'string' && RE_DATAHORA.test(v)) return formatarComoOriginal(v, Date.parse(v) + ms);
      if (typeof v === 'string' && RE_BR.test(v)) {
        const m = v.match(RE_BR); const d = new Date(+m[3], +m[2] - 1, +m[1]); d.setDate(d.getDate() + dias);
        return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear();
      }
      if (ehEpoch(v)) return v + ms;
      if (ehEpochTexto(v)) return String(Number(v) + ms);
      return v;
    });
  }

  function ampliarPaginacao(vars, tamanho) {
    tamanho = tamanho || 300;
    return percorrer(vars, (v, caminho) => {
      const k = String(caminho[caminho.length - 1] || '');
      if (typeof v === 'number' && /^(size|pageSize|limit|tamanho|first|quantidade)$/i.test(k) && v < tamanho) return tamanho;
      if (typeof v === 'number' && /^(page|pagina|offset)$/i.test(k)) return 0;
      return v;
    });
  }

  function comLotacao(vars, lotacaoId, chaveId) {
    if (lotacaoId == null || lotacaoId === '') return vars;
    return percorrer(vars, (v, caminho) => {
      const k = String(caminho[caminho.length - 1] || '');
      if (/^lotacaoId$/i.test(k) || /^lotacao$/i.test(k) || (chaveId && k === chaveId && caminho.length === 1)) {
        return typeof v === 'number' ? Number(lotacaoId) : String(lotacaoId);
      }
      return v;
    });
  }

  function acharValor(obj, re) {
    let achado;
    percorrer(obj, (v, caminho) => {
      if (achado === undefined && re.test(String(caminho[caminho.length - 1] || '')) && (typeof v === 'string' || typeof v === 'number')) achado = v;
      return v;
    });
    return achado;
  }

  /* ---------------- leitura dos agendamentos na resposta ---------------- */
  const RE_NAO_CIDADAO = /profissional|lotacao|equipe|unidade|usuario|ubs|cbo|criador|responsavel|municipio|local/i;

  function paraMs(v) {
    if (ehEpoch(v) || ehEpochTexto(v)) return Number(v);
    if (typeof v === 'string' && RE_DATAHORA.test(v)) return Date.parse(v);
    return null;
  }

  function nascBR(v) {
    if (v == null) return '';
    if (typeof v === 'string' && RE_BR.test(v)) return v;
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return GP.isoParaBR(v);
    const ms = paraMs(v);
    if (ms) { const d = new Date(ms); return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear(); }
    return '';
  }

  function dataISO(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'string' && RE_DATA.test(v)) return v;
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
    if (typeof v === 'string' && RE_BR.test(v)) return GP.brParaISO(v);
    const ms = paraMs(v);
    return ms ? isoLocal(new Date(ms)) : '';
  }

  function textoSituacao(v) {
    if (!v) return '';
    if (typeof v === 'object') v = v.descricao || v.nome || v.situacao || v.status || '';
    v = String(v);
    if (/^[A-Z0-9_]+$/.test(v)) {
      v = v.toLowerCase().replace(/_/g, ' ').replace(/\bnao\b/g, 'não').replace(/\bcidadao\b/g, 'cidadão').replace(/\bexcluido\b/g, 'excluído');
    }
    return v.charAt(0).toUpperCase() + v.slice(1);
  }

  function telefoneDe(c) {
    const fontes = [c, c.contato || {}];
    for (const f of fontes) {
      const t = f.telefoneCelular || f.telefoneContato || f.telefone || f.celular || f.telefoneResidencial;
      if (t) return String(t);
    }
    return '';
  }

  function acharCidadao(o) {
    let melhor = null;
    for (const [k, v] of Object.entries(o)) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      if (typeof v.nome !== 'string' && typeof v.nomeSocial !== 'string') continue;
      if (RE_NAO_CIDADAO.test(k)) continue;
      const pontos = (/cidadao|paciente|pessoa/i.test(k) ? 2 : 0) + (Object.keys(v).some((x) => /nasc|cpf|cns/i.test(x)) ? 2 : 0);
      if (!melhor || pontos > melhor.pontos) melhor = { k, v, pontos };
    }
    return melhor ? melhor.v : null;
  }

  function inicioDoObjeto(o) {
    let ms = null;
    let data = '';
    let hora = '';
    for (const [k, v] of Object.entries(o)) {
      if (!/horario|hora|inicio|data|quando|dia/i.test(k) || /nasc|criac|cadastro|atualiz|fim|final|termino/i.test(k)) continue;
      const x = paraMs(v);
      if (x && ms == null) ms = x;
      if (typeof v === 'string' && RE_DATA.test(v)) data = v;
      if (typeof v === 'string' && RE_HORA.test(v)) hora = v;
    }
    if (ms == null && data) {
      const d = dataLocal(data);
      if (hora) { const m = hora.match(RE_HORA); d.setHours(+m[1], +m[2], 0, 0); }
      ms = d.getTime();
    }
    return ms;
  }

  function textoCurto(v) {
    if (v == null) return '';
    if (typeof v === 'object') v = v.descricao || v.nome || '';
    return String(v).slice(0, 300);
  }

  function extrairAgendamentos(dados) {
    const achados = new Map();
    (function andar(no) {
      if (Array.isArray(no)) { no.forEach(andar); return; }
      if (!no || typeof no !== 'object') return;
      const cid = acharCidadao(no);
      const inicio = cid ? inicioDoObjeto(no) : null;
      if (cid && inicio) {
        const situacao = Object.entries(no).find(([k]) => /situacao|status/i.test(k));
        const obs = Object.entries(no).find(([k]) => /observa/i.test(k));
        const tipo = Object.entries(no).find(([k]) => /^tipo|motivo|servico/i.test(k));
        const item = {
          id: no.id != null ? String(no.id) : '',
          inicio,
          nome: (cid.nomeSocial || cid.nome || '').trim(),
          nasc: nascBR(cid.dataNascimento || cid.nascimento || cid.dtNascimento),
          cpf: cid.cpf || '',
          cns: cid.cns || '',
          telefone: telefoneDe(cid),
          cidadaoId: cid.id != null ? String(cid.id) : '',
          situacao: situacao ? textoSituacao(situacao[1]) : '',
          obs: obs ? textoCurto(obs[1]) : '',
          tipo: tipo ? textoCurto(tipo[1]) : ''
        };
        achados.set(item.id || item.cidadaoId + '|' + inicio, item);
        return;
      }
      Object.values(no).forEach(andar);
    })(dados);
    return Array.from(achados.values()).sort((a, b) => a.inicio - b.inicio);
  }

  /* Pessoas numa lista do PEC (relatório de gestantes, acompanhamento etc.) */
  function extrairPessoas(dados) {
    const achados = new Map();
    const valorPorChave = (o, re) => {
      for (const [k, v] of Object.entries(o)) if (re.test(k) && v != null && typeof v !== 'object') return v;
      return undefined;
    };
    (function andar(no, pai) {
      if (Array.isArray(no)) { no.forEach((x) => andar(x, pai)); return; }
      if (!no || typeof no !== 'object') return;
      const nome = typeof no.nome === 'string' ? no.nome : typeof no.nomeSocial === 'string' ? no.nomeSocial : null;
      const temDoc = Object.keys(no).some((k) => /nasc|cpf|cns/i.test(k));
      if (nome && temDoc) {
        const ctx = Object.assign({}, pai || {}, no);
        const p = {
          nome: (no.nomeSocial || no.nome).trim(),
          nasc: nascBR(no.dataNascimento || no.nascimento || no.dtNascimento),
          cpf: no.cpf || '', cns: no.cns || '',
          telefone: telefoneDe(no),
          pecId: no.id != null ? String(no.id) : '',
          dum: dataISO(valorPorChave(ctx, /^(dum|dataUltimaMenstruacao|dtUltimaMenstruacao)$/i)),
          dpp: dataISO(valorPorChave(ctx, /^(dpp|dataProvavelParto)$/i)),
          microarea: String(valorPorChave(ctx, /microarea/i) || ''),
          equipe: textoCurto(ctx.equipe || valorPorChave(ctx, /nomeEquipe|^ine$/i) || '')
        };
        if (!p.dum && !p.dpp) {
          const ig = valorPorChave(ctx, /idadeGestacional|^ig$/i);
          if (typeof ig === 'number' && ig > 0 && ig < 45) p.dum = GP.somarDias(GP.hojeISO(), -Math.round(ig * 7));
        }
        achados.set(p.pecId || GP.norm(p.nome) + '|' + p.nasc, p);
        return;
      }
      Object.values(no).forEach((v) => andar(v, no));
    })(dados, null);
    return Array.from(achados.values());
  }

  /* ---------------- leitura da agenda ---------------- */
  async function lerDia(dia, lotacaoId, opAgenda) {
    const agenda = opAgenda || (await escolhidas()).agenda;
    if (!agenda) throw erro('Abra uma Agenda no PEC uma vez, com a extensão ligada, para ela aprender como a agenda é lida.', 'sem-modelo');
    const base = comLotacao(agenda.variables, lotacaoId);
    const ref = dataReferencia(base);
    if (!ref) throw erro('O modelo de agenda aprendido não tem data. Escolha outro em "Conexão com o PEC".', 'modelo-ruim');
    const vars = ampliarPaginacao(deslocarDias(base, Math.round((dataLocal(dia) - ref) / DIA)));
    const dados = await chamar(agenda, vars);
    return extrairAgendamentos(dados).filter((a) => isoLocal(new Date(a.inicio)) === dia);
  }

  async function nomeDaLotacao(lotacaoId) {
    const { lotacao } = await escolhidas();
    if (!lotacao || lotacaoId == null) return '';
    try {
      const dados = await chamar(lotacao, comLotacao(lotacao.variables, lotacaoId, 'id'));
      const l = dados.lotacao || {};
      const nome = l.profissional ? l.profissional.nomeSocial || l.profissional.nome : '';
      const cbo = l.cbo ? l.cbo.nome : '';
      return [nome, cbo].filter(Boolean).join(' · ');
    } catch (e) {
      return '';
    }
  }

  /* Lê as agendas marcadas para acompanhar, na janela configurada.
   * Dias antigos já lidos não são lidos de novo (só os 3 últimos dias e o futuro). */
  async function atualizarAgendas(opcoes, aoProgredir) {
    opcoes = opcoes || {};
    const cfg = await GP.config();
    const ativas = Object.entries(cfg.agendas || {}).filter(([, a]) => a && a.ativa).map(([id]) => id);
    if (!ativas.length) throw erro('Nenhuma agenda marcada para acompanhar. Em "Conexão com o PEC", marque as agendas do pré-natal.', 'sem-agendas');
    const { agenda } = await escolhidas();
    if (!agenda) throw erro('Abra uma Agenda no PEC uma vez, com a extensão ligada, para ela aprender como a agenda é lida.', 'sem-modelo');
    await abaDoPec();
    const passados = opcoes.diasPassados != null ? opcoes.diasPassados : cfg.diasPassados;
    const futuros = cfg.diasFuturos;
    const cache = await GP.lerChave(GP.CHAVE_AGENDA, {});
    const hoje = GP.hojeISO();
    const recente = GP.somarDias(hoje, -3);
    const tarefas = [];
    for (let n = -passados; n <= futuros; n++) {
      const dia = GP.somarDias(hoje, n);
      const sem = GP.isoParaData(dia).getDay();
      if (sem === 0 || sem === 6) continue;
      ativas.forEach((lot) => {
        const jaLido = cache[lot] && cache[lot][dia];
        if (jaLido && dia < recente && !opcoes.forcar) return;
        // dia passado lido depois de terminado não muda mais
        if (jaLido && dia < hoje && jaLido.lidoEm.slice(0, 10) > GP.somarDias(dia, 2) && !opcoes.forcar) return;
        tarefas.push([lot, dia]);
      });
    }
    let feitos = 0;
    let erros = 0;
    let ultimoErro = '';
    for (const [lot, dia] of tarefas) {
      if (aoProgredir) aoProgredir(feitos, tarefas.length, dia);
      try {
        const itens = await lerDia(dia, lot, agenda);
        if (!cache[lot]) cache[lot] = {};
        cache[lot][dia] = { lidoEm: new Date().toISOString(), itens };
      } catch (e) {
        erros++;
        ultimoErro = e.message;
        if (e.codigo === 'login' || e.codigo === 'sem-aba' || e.codigo === 'recarregar' || erros >= 8) {
          await chrome.storage.local.set({ [GP.CHAVE_AGENDA]: cache });
          throw e;
        }
      }
      feitos++;
      if (feitos % 15 === 0) await chrome.storage.local.set({ [GP.CHAVE_AGENDA]: cache });
      await esperar(120);
    }
    // guarda até 320 dias para trás (cobre a gestação inteira)
    const limite = GP.somarDias(hoje, -320);
    Object.keys(cache).forEach((lot) => {
      Object.keys(cache[lot]).forEach((d) => { if (d < limite) delete cache[lot][d]; });
    });
    await chrome.storage.local.set({ [GP.CHAVE_AGENDA]: cache });
    const resumo = { em: new Date().toISOString(), dias: feitos, erros, erro: ultimoErro };
    await chrome.storage.local.set({ [GP.CHAVE_ATUALIZACAO]: resumo });
    return resumo;
  }

  /* Roda uma lista aprendida (relatório de gestantes etc.) e devolve as pessoas */
  async function lerLista(chave) {
    const { listas } = await escolhidas();
    const op = listas.find((o) => o.chave === chave) || listas[0];
    if (!op) throw erro('Abra no PEC uma lista/relatório de gestantes uma vez, com a extensão ligada.', 'sem-modelo');
    const dados = await chamar(op, ampliarPaginacao(op.variables, 1000));
    return extrairPessoas(dados);
  }

  async function situacao() {
    const r = { aba: false, abaMsg: '' };
    const esc = await escolhidas();
    Object.assign(r, esc);
    try {
      await abaDoPec();
      r.aba = true;
    } catch (e) {
      r.abaMsg = e.message;
      r.abaCodigo = e.codigo;
    }
    return r;
  }

  /* ---------------- diagnóstico (sem dados pessoais) ---------------- */
  function mascarar(v) {
    return percorrer(v, (x, caminho) => {
      const k = String(caminho[caminho.length - 1] || '');
      if (typeof x === 'string') {
        if (RE_DATA.test(x) || RE_DATAHORA.test(x) || RE_HORA.test(x) || ehEpochTexto(x)) return x;
        if (/^[A-Z][A-Z0-9_]{1,40}$/.test(x)) return x;
        if (/^\d+$/.test(x) && /id$/i.test(k)) return '<id>';
        return '<texto ' + x.length + '>';
      }
      if (typeof x === 'number' && /cpf|cns|telefone/i.test(k)) return '<número>';
      return x;
    });
  }

  async function diagnostico() {
    const { ops, agenda, listas } = await escolhidas();
    const saida = {
      app: 'gestantes-pec', versao: chrome.runtime.getManifest().version, geradoEm: new Date().toISOString(),
      agendaEscolhida: agenda && agenda.chave, listas: listas.map((o) => o.chave),
      lotacoes: Object.keys(await GP.lerChave(GP.CHAVE_LOTACOES, {})).length,
      operacoes: ops.map((o) => ({
        chave: o.chave, tipo: o.tipo, operationName: o.operationName, url: o.url, vezes: o.vezes,
        capturadoEm: o.capturadoEm, cabecalhos: Object.keys(o.cabecalhos || {}),
        query: o.query, variables: mascarar(o.variables), pontosAgenda: pontosAgenda(o)
      }))
    };
    if (agenda) {
      try {
        const lot = acharValor(agenda.variables, /^lotacaoId$/i);
        const ref = dataReferencia(agenda.variables);
        const vars = ref ? deslocarDias(agenda.variables, Math.round((new Date().setHours(0, 0, 0, 0) - ref) / DIA)) : agenda.variables;
        const dados = await chamar(agenda, ampliarPaginacao(comLotacao(vars, lot)));
        saida.respostaAgendaHoje = mascarar(dados);
        saida.agendamentosReconhecidos = extrairAgendamentos(dados).length;
      } catch (e) {
        saida.respostaAgendaHoje = { erro: e.message };
      }
    }
    return saida;
  }

  return {
    abaDoPec, chamar, listarOps, escolhidas, pontosAgenda, ehLista, situacao,
    lerDia, atualizarAgendas, nomeDaLotacao, lerLista, extrairAgendamentos, extrairPessoas,
    diagnostico, mascarar, acharValor
  };
})();
