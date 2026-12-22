/* Funções compartilhadas (painel, botão no PEC e serviço de fundo).
 * Tudo fica em chrome.storage.local, neste computador. Nada vai para fora do navegador. */
var GP = (function () {
  const CHAVE = 'gp_gestantes';
  const CHAVE_CONFIG = 'gp_config';
  const CHAVE_OPS = 'gp_pec_ops';
  const CHAVE_ESCOLHA = 'gp_pec_escolha';
  const CHAVE_AGENDA = 'gp_agenda_cache';
  const CHAVE_LOTACOES = 'gp_lotacoes';
  const CHAVE_ATUALIZACAO = 'gp_ultima_leitura';
  const CHAVE_NOTIF = 'gp_notificacoes';
  const DIA = 86400000;

  /* ---------------- tabelas fixas ---------------- */
  // Cores escolhidas para não depender de distinguir verde e laranja
  const GRAVIDADE = {
    3: { nome: 'Alta', cor: '#b42318', fundo: '#fde8e6' },
    2: { nome: 'Média', cor: '#7a5c00', fundo: '#fbf1c4' },
    1: { nome: 'Baixa', cor: '#175cd3', fundo: '#e0ecfd' }
  };

  const TIPOS = {
    falta: { nome: 'Falta', cor: '#b42318' },
    retorno: { nome: 'Retorno', cor: '#175cd3' },
    busca: { nome: 'Busca ativa', cor: '#6b2d8c' },
    kit: { nome: 'Kit', cor: '#0e7490' },
    pratica: { nome: 'Boas práticas', cor: '#475467' },
    puerperio: { nome: 'Puerpério', cor: '#c11574' },
    cadastro: { nome: 'Cadastro', cor: '#344054' },
    outra: { nome: 'Outras', cor: '#7a5c00' }
  };

  /* Boas práticas do indicador C3 – Cuidado na gestação e puerpério (Ministério da Saúde) */
  const C3 = [
    { id: 'A', texto: '1ª consulta (médico/enfermeiro) até 12 semanas' },
    { id: 'B', texto: '7 ou mais consultas no pré-natal', meta: 7 },
    { id: 'C', texto: '7 ou mais aferições de pressão arterial', meta: 7 },
    { id: 'D', texto: '7 ou mais registros de peso e altura juntos', meta: 7 },
    { id: 'E', texto: '3 ou mais visitas do ACS/TACS após a 1ª consulta', meta: 3 },
    { id: 'F', texto: 'Vacina dTpa a partir da 20ª semana' },
    { id: 'G', texto: 'Testes de sífilis, HIV, hepatite B e C no 1º trimestre' },
    { id: 'H', texto: 'Testes de sífilis e HIV no 3º trimestre' },
    { id: 'I', texto: '1 consulta no puerpério (até 42 dias)' },
    { id: 'J', texto: '1 visita do ACS/TACS no puerpério' },
    { id: 'K', texto: 'Atendimento de saúde bucal na gestação' }
  ];

  /* Critérios do "Termo de entrega Kit Maternidade" (FSPSS – Diretoria de Atenção Básica) */
  const CRITERIOS_KIT = [
    { id: 'inicio12', texto: 'Início do pré-natal até a 12ª semana gestacional.' },
    { id: 'consultas7', texto: 'No mínimo 07 consultas de pré-natal registradas via PEC', meta: 7 },
    { id: 'odonto2', texto: 'No mínimo 02 consultas odontológicas realizadas durante o período gestacional.', meta: 2 },
    { id: 'dtpa', texto: 'Comprovação da vacina dTpa (aplicada a partir da 20ª semana).' },
    { id: 'caderneta', texto: 'Caderneta da gestante devidamente preenchida e atualizada' },
    { id: 'exames', texto: 'Registro de exames de VDRL, HIV, Hepatites B e C (ou testes rápidos equivalentes).' }
  ];

  const ITENS_KIT = ['Banheira', 'Enxoval para bebê P', 'Cobertor infantil', 'Fralda tamanho P', 'Fronha para travesseiro',
    'Conjunto de escova e pente', 'Calça infantil', 'Caixa de cotonete com 250 unidades', 'Body manga curta', 'Toalha umedecida',
    '3 pares de meia', 'Talco cremoso', 'Jogo de lençol', 'Sabonete líquido', 'Macacão infantil P', 'Creme para assadura',
    'Toalha de banho com capuz', 'Termômetro digital', 'Travesseiro', 'Bolsa personalizada'];

  const UNIDADES = ['USF Boraceia', 'USF Barra do Una', 'USF Juquehy I', 'USF Juquehy II', 'USF Barra do Sahy', 'USF Camburi I', 'USF Camburi II',
    'USF Boiçucanga I', 'USF Boiçucanga II', 'USF Maresias I', 'USF Maresias II', 'USF Maresias III', 'USF Paúba', 'USF Barequeçaba',
    'USF Varadouro', 'USF Olaria', 'USF Itatinga I', 'USF Itatinga II', 'USF Centro', 'USF Pontal da Cruz', 'USF Morro do Abrigo',
    'USF São Francisco', 'USF Enseada I', 'USF Enseada II', 'USF Canto do Mar', 'USF Jaraguá'];

  const RISCOS = ['Habitual', 'Intermediário', 'Alto risco'];

  const DESFECHOS = [
    { id: 'parto', nome: 'Parto', puerperio: true },
    { id: 'aborto', nome: 'Aborto / perda gestacional' },
    { id: 'mudou', nome: 'Mudou de território' },
    { id: 'outro_servico', nome: 'Faz pré-natal em outro serviço' },
    { id: 'outros', nome: 'Outros' }
  ];

  const RESULTADOS_BUSCA = [
    { nome: 'Reagendada', conclui: true },
    { nome: 'Compareceu à unidade', conclui: true },
    { nome: 'Não atendeu / sem resposta', conclui: false },
    { nome: 'Telefone errado ou inexistente', conclui: false },
    { nome: 'Pedido de visita ao ACS', conclui: false },
    { nome: 'Mudou de território', conclui: true },
    { nome: 'Faz pré-natal em outro serviço', conclui: true },
    { nome: 'Recusou', conclui: true },
    { nome: 'Outros', conclui: false }
  ];

  const MEIOS_BUSCA = ['WhatsApp', 'Ligação', 'Visita do ACS', 'Visita da equipe', 'Outros'];

  const STATUS_KIT = {
    '': 'Não pedido',
    pedido: 'Pedido',
    chegou: 'Chegou / realizado',
    entregue: 'Entregue',
    nao_se_aplica: 'Não se aplica'
  };

  const CONFIG_PADRAO = {
    unidade: '',
    agendas: {},            // { lotacaoId: { nome, ativa } }
    diasPassados: 45,
    diasFuturos: 60,
    autoMinutos: 60,        // lê o PEC sozinho (com o PEC aberto); 0 = desligado
    kits: [
      { id: 'km', nome: 'Kit Maternidade', regra: 'criterios', aPartir: 20, ate: 0, prazoDias: 30, ativo: true }
    ],
    enfermeira: '',         // nome que sai na declaração do termo do kit (opcional)
    notificar: true,
    gravidadeMin: 3,        // notifica pendência nova a partir desta gravidade
    resumoHora: '08:00',
    faltaSemRegistro: true, // agendamento de dia passado que ficou "Agendado" conta como falta provável
    msgFalta: 'Olá, {nome}! Aqui é da {unidade}. Sentimos sua falta na consulta de pré-natal do dia {data}. Por favor, responda esta mensagem ou venha à unidade para remarcar: o acompanhamento é muito importante para você e para o bebê.',
    msgGeral: 'Olá, {nome}! Aqui é da {unidade}. Precisamos falar com você sobre o seu pré-natal ({assunto}). Por favor, responda esta mensagem ou procure a unidade.'
  };

  /* ---------------- utilidades ---------------- */
  const p2 = (n) => String(n).padStart(2, '0');

  function norm(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function hojeISO(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }

  function isoParaData(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }

  function brParaData(br) {
    const m = String(br || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
  }

  function isoParaBR(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }

  function brParaISO(br) {
    const m = String(br || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (!m) return '';
    const ano = m[3].length === 2 ? '20' + m[3] : m[3];
    return ano + '-' + p2(m[2]) + '-' + p2(m[1]);
  }

  /* Aceita dd/mm/aaaa, aaaa-mm-dd, número de série do Excel ou Date */
  function qualquerParaISO(v) {
    if (v == null || v === '') return '';
    if (v instanceof Date && !isNaN(v)) return hojeISO(v);
    if (typeof v === 'number' && v > 20000 && v < 80000) return hojeISO(new Date(Math.round((v - 25569) * DIA) + new Date().getTimezoneOffset() * 60000));
    const s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    return brParaISO(s.split(' ')[0]);
  }

  function somarDias(iso, n) {
    const d = isoParaData(iso);
    if (!d) return '';
    d.setDate(d.getDate() + n);
    return hojeISO(d);
  }

  function diasEntre(isoA, isoB) {
    const a = isoParaData(isoA);
    const b = isoParaData(isoB);
    if (!a || !b) return null;
    return Math.round((b - a) / DIA);
  }

  function idade(nascBR) {
    const d = brParaData(nascBR);
    if (!d) return null;
    const hoje = new Date();
    let anos = hoje.getFullYear() - d.getFullYear();
    if (hoje.getMonth() < d.getMonth() || (hoje.getMonth() === d.getMonth() && hoje.getDate() < d.getDate())) anos--;
    return anos >= 0 && anos < 130 ? anos : null;
  }

  function horaBR(ms) {
    const d = new Date(ms);
    return p2(d.getHours()) + ':' + p2(d.getMinutes());
  }

  function novoId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /* Mesmo paciente: nome igual e nascimento igual com tolerância de 1 dia
   * (o PEC às vezes mostra a data com 1 dia a mais ou a menos). */
  function mesmoPaciente(nomeA, nascA, nomeB, nascB) {
    if (!nomeA || norm(nomeA) !== norm(nomeB)) return false;
    const a = brParaData(nascA);
    const b = brParaData(nascB);
    if (!a || !b) return true;
    return Math.abs(a - b) <= DIA * 1.5;
  }

  function soDigitos(s) {
    return String(s || '').replace(/\D/g, '');
  }

  /* Telefone para o link do WhatsApp (55 + DDD + número). DDD 12 quando faltar. */
  function telefoneWhats(tel) {
    let d = soDigitos(tel);
    if (!d) return '';
    if (d.startsWith('55') && d.length >= 12) return d;
    d = d.replace(/^0+/, '');
    if (d.length === 8 || d.length === 9) d = '12' + d;
    return d.length >= 10 ? '55' + d : '';
  }

  function linkWhats(tel, texto) {
    const n = telefoneWhats(tel);
    return n ? 'https://web.whatsapp.com/send?phone=' + n + '&text=' + encodeURIComponent(texto || '') : '';
  }

  function preencherModelo(modelo, dados) {
    return String(modelo || '').replace(/\{(\w+)\}/g, (_m, k) => (dados[k] != null ? dados[k] : ''));
  }

  function primeiroNome(nome) {
    const p = String(nome || '').trim().split(/\s+/)[0] || '';
    return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
  }

  /* ---------------- armazenamento ---------------- */
  async function lerChave(chave, padrao) {
    const r = await chrome.storage.local.get(chave);
    return r[chave] == null ? padrao : r[chave];
  }

  async function config() {
    const c = await lerChave(CHAVE_CONFIG, {});
    let kits = Array.isArray(c.kits) ? c.kits : CONFIG_PADRAO.kits;
    // v1.0 vinha com kits de exemplo (k1–k4): sem o Kit Maternidade, ele entra no lugar deles
    if (!kits.some((k) => k.regra === 'criterios')) {
      const exemplo = /^Kit (exames [123]º trimestre|enxoval \/ bebê)/;
      kits = CONFIG_PADRAO.kits.concat(kits.filter((k) => !(/^k[1-4]$/.test(k.id) && exemplo.test(k.nome))));
    }
    return Object.assign({}, CONFIG_PADRAO, c, { kits, agendas: c.agendas || {} });
  }

  async function gravarConfig(mudancas) {
    const atual = await lerChave(CHAVE_CONFIG, {});
    await chrome.storage.local.set({ [CHAVE_CONFIG]: Object.assign({}, atual, mudancas) });
  }

  async function listar() {
    const r = await chrome.storage.local.get(CHAVE);
    return Array.isArray(r[CHAVE]) ? r[CHAVE] : [];
  }

  async function salvarTudo(lista) {
    await chrome.storage.local.set({ [CHAVE]: lista });
  }

  function registro(acao) {
    return { em: new Date().toISOString(), acao };
  }

  function limparDados(d) {
    const o = {};
    ['nome', 'nasc', 'cpf', 'cns', 'telefone', 'pecId', 'equipe', 'microarea', 'acs', 'dum', 'dpp', 'dppUsg', 'primeiraConsulta',
      'ultimaConsultaManual', 'risco', 'local', 'obs', 'mae', 'endereco'].forEach((k) => {
      if (d[k] != null) o[k] = typeof d[k] === 'string' ? d[k].trim() : d[k];
    });
    if (o.pecId) o.pecId = String(o.pecId);
    return o;
  }

  async function adicionar(dados, acao) {
    const lista = await listar();
    const agora = new Date().toISOString();
    const item = Object.assign({
      id: novoId(), nome: '', nasc: '', cpf: '', cns: '', telefone: '', pecId: '', equipe: '', microarea: '', acs: '',
      dum: '', dpp: '', dppUsg: '', primeiraConsulta: '', ultimaConsultaManual: '', risco: 'Habitual', local: '', obs: '',
      kits: {}, c3: {}, contagens: {}, buscas: [], manuais: [], tratadas: {}, adiadas: {},
      desfecho: null, criadoEm: agora, atualizadoEm: agora,
      historico: [registro(acao || 'Entrou na lista')]
    }, limparDados(dados));
    lista.push(item);
    await salvarTudo(lista);
    return item;
  }

  async function atualizar(id, mudancas, acao) {
    const lista = await listar();
    const i = lista.findIndex((x) => x.id === id);
    if (i < 0) return null;
    lista[i] = Object.assign({}, lista[i], mudancas, { atualizadoEm: new Date().toISOString() });
    if (acao) lista[i].historico = (lista[i].historico || []).concat(registro(acao)).slice(-200);
    await salvarTudo(lista);
    return lista[i];
  }

  /* Altera com uma função (lê, muda e grava de uma vez) */
  async function alterar(id, fn, acao) {
    const lista = await listar();
    const i = lista.findIndex((x) => x.id === id);
    if (i < 0) return null;
    const copia = JSON.parse(JSON.stringify(lista[i]));
    fn(copia);
    copia.atualizadoEm = new Date().toISOString();
    if (acao) copia.historico = (copia.historico || []).concat(registro(acao)).slice(-200);
    lista[i] = copia;
    await salvarTudo(lista);
    return copia;
  }

  async function remover(id) {
    const lista = await listar();
    await salvarTudo(lista.filter((x) => x.id !== id));
  }

  function acharGestante(lista, nome, nasc, pecId) {
    if (pecId) {
      const porId = lista.find((g) => g.pecId && String(g.pecId) === String(pecId));
      if (porId) return porId;
    }
    return lista.find((g) => mesmoPaciente(g.nome, g.nasc, nome, nasc)) || null;
  }

  /* ---------------- idade gestacional e fase ---------------- */
  function dumEfetiva(g) {
    if (g.dum) return g.dum;
    if (g.dppUsg) return somarDias(g.dppUsg, -280);
    if (g.dpp) return somarDias(g.dpp, -280);
    return '';
  }

  function dppEfetiva(g) {
    if (g.dppUsg) return g.dppUsg;
    if (g.dpp) return g.dpp;
    if (g.dum) return somarDias(g.dum, 280);
    return '';
  }

  function ig(g, hoje) {
    const dum = dumEfetiva(g);
    if (!dum) return null;
    const dias = diasEntre(dum, hoje || hojeISO());
    if (dias == null || dias < 0 || dias > 400) return null;
    const semanas = Math.floor(dias / 7);
    const resto = dias % 7;
    return {
      dias, semanas, resto,
      texto: semanas + 's' + (resto ? resto + 'd' : ''),
      trimestre: semanas < 14 ? 1 : semanas < 28 ? 2 : 3
    };
  }

  /* gestante | verificar (passou de 42 semanas sem desfecho) | puerperio | encerrada */
  function fase(g, hoje) {
    hoje = hoje || hojeISO();
    const d = g.desfecho;
    if (d && d.tipo) {
      if (d.tipo === 'parto') {
        const pos = d.data ? diasEntre(d.data, hoje) : null;
        return pos != null && pos <= 42 ? 'puerperio' : 'encerrada';
      }
      return 'encerrada';
    }
    const i = ig(g, hoje);
    if (i && i.dias >= 294) return 'verificar';
    return 'gestante';
  }

  /* Intervalo recomendado entre consultas: mensal até 28s, quinzenal até 36s, semanal depois */
  function intervaloRetorno(semanas) {
    if (semanas == null) return 30;
    if (semanas < 28) return 30;
    if (semanas < 36) return 15;
    return 7;
  }

  /* ---------------- consultas lidas da agenda do PEC ---------------- */
  /* Classifica a situação do agendamento como o PEC mostra */
  function classificar(situacao, inicioMs, hojeIso, faltaSemRegistro) {
    const s = norm(situacao);
    const dia = hojeISO(new Date(inicioMs));
    if (/cancel|exclu|remarcad/.test(s)) return 'cancelado';
    if (/nao compareceu|faltou|falta|nao aguardou|nao realizad|ausen/.test(s)) return 'falta';
    if (/realizad|atendid|finaliz|conclu/.test(s)) return 'realizado';
    if (dia > hojeIso) return 'futuro';
    if (dia === hojeIso) return 'hoje';
    // dia passado que ficou como "Agendado" ou "Presente na unidade"
    const passou = diasEntre(dia, hojeIso);
    if (faltaSemRegistro && passou >= 2) return 'falta';
    return 'sem-registro';
  }

  /* Índice da agenda lida (só das agendas marcadas para acompanhar) */
  function indexarAgenda(cache, cfg) {
    const porId = new Map();
    const porNome = new Map();
    const todos = [];
    const ativas = Object.entries(cfg.agendas || {}).filter(([, a]) => a && a.ativa).map(([id]) => id);
    let diasLidos = 0;
    ativas.forEach((lot) => {
      const dias = (cache && cache[lot]) || {};
      Object.entries(dias).forEach(([iso, dia]) => {
        diasLidos++;
        (dia.itens || []).forEach((it) => {
          const item = Object.assign({}, it, { lotacao: lot, agendaNome: (cfg.agendas[lot] && cfg.agendas[lot].nome) || 'Agenda ' + lot, dia: iso });
          todos.push(item);
          if (item.cidadaoId) {
            if (!porId.has(item.cidadaoId)) porId.set(item.cidadaoId, []);
            porId.get(item.cidadaoId).push(item);
          }
          const n = norm(item.nome);
          if (n) {
            if (!porNome.has(n)) porNome.set(n, []);
            porNome.get(n).push(item);
          }
        });
      });
    });
    return { porId, porNome, todos, ativas, diasLidos };
  }

  function consultasDe(g, idx, hojeIso, cfg) {
    if (!idx) return [];
    const achados = new Map();
    const juntar = (it) => achados.set(it.lotacao + '|' + (it.id || it.inicio), it);
    if (g.pecId && idx.porId.has(String(g.pecId))) idx.porId.get(String(g.pecId)).forEach(juntar);
    (idx.porNome.get(norm(g.nome)) || []).forEach((it) => {
      if (mesmoPaciente(g.nome, g.nasc, it.nome, it.nasc)) juntar(it);
    });
    return Array.from(achados.values())
      .map((it) => Object.assign({}, it, { classe: classificar(it.situacao, it.inicio, hojeIso, cfg.faltaSemRegistro) }))
      .sort((a, b) => a.inicio - b.inicio);
  }

  /* Resumo das consultas: última realizada, próxima, faltas */
  function resumoConsultas(g, consultas, hojeIso) {
    const dumIso = dumEfetiva(g);
    const daGestacao = consultas.filter((c) => !dumIso || c.dia >= dumIso);
    const realizadas = daGestacao.filter((c) => c.classe === 'realizado');
    const futuras = consultas.filter((c) => c.classe === 'futuro' || c.classe === 'hoje');
    const faltas = daGestacao.filter((c) => c.classe === 'falta');
    let primeira = g.primeiraConsulta || (realizadas.length ? realizadas[0].dia : '');
    if (realizadas.length && g.primeiraConsulta && realizadas[0].dia < g.primeiraConsulta) primeira = realizadas[0].dia;
    let ultima = realizadas.length ? realizadas[realizadas.length - 1].dia : '';
    if (g.ultimaConsultaManual && g.ultimaConsultaManual > ultima) ultima = g.ultimaConsultaManual;
    if (primeira && primeira > ultima) ultima = primeira;
    return {
      realizadas, futuras, faltas,
      ultima, primeira,
      proxima: futuras.length ? futuras[0] : null,
      ultimaFalta: faltas.length ? faltas[faltas.length - 1] : null
    };
  }

  /* ---------------- critérios do Kit Maternidade ---------------- */
  function consultasOdonto(g) {
    return Math.max(Number((g.contagens || {}).K) || 0, (g.c3 || {}).K ? 1 : 0);
  }

  /* Devolve cada critério com ok (true/false) e o porquê. "impossivel" = não tem mais como cumprir. */
  function criteriosKit(g, r) {
    const c3 = g.c3 || {};
    const cont = g.contagens || {};
    const dum = dumEfetiva(g);
    const igPrimeira = r && r.primeira && dum ? Math.floor(diasEntre(dum, r.primeira) / 7) : null;
    const consultas = Math.max(Number(cont.B) || 0, r ? r.realizadas.length : 0);
    const odonto = consultasOdonto(g);
    const k = g.kitCriterios || {}; // confirmações manuais da enfermeira
    return CRITERIOS_KIT.map((c) => {
      let ok = false;
      let detalhe = '';
      let impossivel = false;
      if (c.id === 'inicio12') {
        ok = !!k.inicio12 || (igPrimeira != null && igPrimeira < 13);
        detalhe = igPrimeira != null ? '1ª consulta com ' + igPrimeira + ' semanas (' + isoParaBR(r.primeira) + ')' : 'sem data da 1ª consulta';
        impossivel = !ok && igPrimeira != null;
        if (!ok && igPrimeira == null) { const i = ig(g); impossivel = !!(i && i.semanas >= 13); if (impossivel) detalhe = 'sem 1ª consulta registrada e já com ' + i.semanas + ' semanas'; }
      } else if (c.id === 'consultas7') {
        ok = !!k.consultas7 || consultas >= 7;
        detalhe = consultas + ' de 7';
      } else if (c.id === 'odonto2') {
        ok = !!k.odonto2 || odonto >= 2;
        detalhe = odonto + ' de 2';
      } else if (c.id === 'dtpa') {
        ok = !!c3.F || !!k.dtpa;
        detalhe = c3.F ? 'marcada em ' + isoParaBR(c3.F) : 'não marcada';
      } else if (c.id === 'caderneta') {
        ok = !!g.caderneta || !!k.caderneta;
        detalhe = ok ? 'conferida' : 'não conferida';
      } else if (c.id === 'exames') {
        ok = !!c3.G || !!k.exames;
        detalhe = ok ? 'registrados' : 'não marcados';
      }
      return Object.assign({}, c, { ok, detalhe, impossivel });
    });
  }

  /* ---------------- regras de pendência ---------------- */
  function pendenciasDe(g, ctx) {
    /* Kit com critérios (Kit Maternidade): avisa o que falta a partir da semana do kit e libera a entrega */
    function pendKitCriterios(k, st) {
      if (st.status === 'entregue' || st.status === 'nao_se_aplica') return;
      const crit = criteriosKit(g, r);
      const faltam = crit.filter((c) => !c.ok);
      const semAgora = i ? i.semanas : null;
      const inicio = crit.find((c) => c.id === 'inicio12');
      if (inicio && inicio.impossivel) {
        add({
          chave: 'kit|' + k.id + '|inicio', tipo: 'kit', gravidade: 1,
          titulo: k.nome + ': não cumpre o início do pré-natal até 12 semanas',
          detalhe: inicio.detalhe + '. Se houver exceção autorizada, confirme o critério na ficha.',
          acoes: ['kit-nao', 'ficha'], kitId: k.id
        });
        return;
      }
      if (!faltam.length) {
        add({
          chave: 'kit|' + k.id + '|liberado', tipo: 'kit', gravidade: semAgora != null && semAgora >= 36 || f === 'puerperio' ? 3 : 2,
          titulo: k.nome + ' liberado: todos os 6 critérios cumpridos',
          detalhe: 'Imprima o termo de entrega e marque como entregue.' + (st.status === 'pedido' ? ' (pedido em ' + isoParaBR(st.data) + ')' : ''),
          acoes: ['termo-kit', 'kit-entregue'], kitId: k.id
        });
        return;
      }
      if (f === 'gestante' && semAgora != null && semAgora >= (Number(k.aPartir) || 0)) {
        add({
          chave: 'kit|' + k.id + '|faltam|' + faltam.map((c) => c.id).join(','), tipo: 'kit', gravidade: semAgora >= 32 ? 2 : 1,
          titulo: k.nome + ': ' + (6 - faltam.length) + ' de 6 critérios',
          detalhe: 'Falta: ' + faltam.map((c) => ({ inicio12: 'início até 12 semanas', consultas7: '7 consultas (' + c.detalhe + ')', odonto2: '2 consultas odontológicas (' + c.detalhe + ')', dtpa: 'dTpa', caderneta: 'caderneta conferida', exames: 'exames VDRL/HIV/hepatites' }[c.id])).join(' · ') + '.',
          acoes: ['ficha'], kitId: k.id
        });
      }
    }

    const hoje = ctx.hoje;
    const cfg = ctx.cfg;
    const f = fase(g, hoje);
    const lista = [];
    if (f === 'encerrada') return lista;
    const i = ig(g, hoje);
    const sem = i ? i.semanas : null;
    const consultas = consultasDe(g, ctx.idx, hoje, cfg);
    const r = resumoConsultas(g, consultas, hoje);
    const temAgenda = ctx.idx && ctx.idx.diasLidos > 0;
    const add = (p) => lista.push(Object.assign({ gestanteId: g.id }, p));
    const buscaAberta = (g.buscas || []).find((b) => b.status === 'aberta');

    /* --- busca ativa aberta --- */
    (g.buscas || []).filter((b) => b.status === 'aberta').forEach((b) => {
      const dias = diasEntre(b.criadaEm.slice(0, 10), hoje) || 0;
      const ult = (b.tentativas || [])[b.tentativas.length - 1];
      add({
        chave: 'busca|' + b.id, tipo: 'busca', gravidade: dias >= 7 ? 3 : 2,
        titulo: 'Busca ativa aberta há ' + dias + (dias === 1 ? ' dia' : ' dias'),
        detalhe: b.motivo + (ult ? ' · última tentativa: ' + ult.meio + ' – ' + ult.resultado + ' (' + isoParaBR(ult.em) + ')' : ' · nenhuma tentativa registrada'),
        acoes: ['tentativa', 'whats'], buscaId: b.id
      });
    });

    if (f === 'gestante' || f === 'verificar') {
      /* --- cadastro --- */
      if (!i) {
        add({ chave: 'dum', tipo: 'cadastro', gravidade: 2, titulo: 'Sem DUM/DPP', detalhe: 'Informe a DUM ou a DPP para calcular a idade gestacional, os kits e os retornos.', acoes: ['ficha'] });
      }
      if (!telefoneWhats(g.telefone)) {
        add({ chave: 'tel', tipo: 'cadastro', gravidade: 1, titulo: 'Sem telefone válido', detalhe: 'Sem telefone para busca ativa. Atualize o cadastro (ou peça ao ACS).', acoes: ['ficha'] });
      }

      /* --- falta sem reagendamento --- */
      const uf = r.ultimaFalta;
      if (uf) {
        const depois = consultas.some((c) => c.inicio > uf.inicio && (c.classe === 'realizado' || c.classe === 'futuro' || c.classe === 'hoje'));
        const manualDepois = g.ultimaConsultaManual && g.ultimaConsultaManual > uf.dia;
        // busca ativa aberta depois da falta já cuida dela (aparece como "Busca ativa aberta")
        const cobertaPorBusca = buscaAberta && buscaAberta.criadaEm.slice(0, 10) >= uf.dia;
        if (!depois && !manualDepois && !cobertaPorBusca) {
          const provavel = !/compareceu|faltou|falta|aguardou|nao realizad|ausen/.test(norm(uf.situacao));
          add({
            chave: 'falta|' + uf.dia, tipo: 'falta', gravidade: 3,
            titulo: (provavel ? 'Provável falta em ' + isoParaBR(uf.dia) + ' (ficou "' + (uf.situacao || 'sem registro') + '" no PEC)' : 'Faltou em ' + isoParaBR(uf.dia)) + ' e não tem novo agendamento',
            detalhe: uf.agendaNome + ' · ' + (uf.situacao || 'sem registro') + (buscaAberta ? ' · busca ativa já aberta' : ''),
            acoes: buscaAberta ? ['whats', 'tratada'] : ['busca', 'whats', 'tratada'], data: uf.dia
          });
        }
      }

      /* --- 1ª consulta / captação --- */
      if (!r.primeira && i) {
        if (r.proxima) {
          if (sem >= 12) add({ chave: 'captacao|ag', tipo: 'retorno', gravidade: 1, titulo: '1ª consulta só em ' + isoParaBR(r.proxima.dia), detalhe: 'Já passou de 12 semanas (IG ' + i.texto + '). Se der, antecipe.', acoes: ['tratada'] });
        } else {
          add({
            chave: 'captacao', tipo: 'retorno', gravidade: sem >= 12 ? 3 : 2,
            titulo: sem >= 12 ? '1ª consulta não registrada (IG ' + i.texto + ')' : 'Agendar a 1ª consulta (ideal até 12 semanas)',
            detalhe: 'Não achei consulta realizada' + (temAgenda ? ' nas agendas lidas' : '') + '. Se já fez, preencha a data da 1ª consulta na ficha.',
            acoes: ['busca', 'whats', 'ficha']
          });
        }
      }

      /* --- retorno (periodicidade) --- */
      if (r.primeira && f === 'gestante') {
        const intervalo = intervaloRetorno(sem);
        const limite = r.ultima ? somarDias(r.ultima, intervalo) : '';
        const temFaltaPend = lista.some((p) => p.tipo === 'falta');
        if (!r.proxima && !temFaltaPend) {
          const atrasada = limite && limite < somarDias(hoje, -7);
          add({
            chave: 'retorno|' + (r.ultima || 'sem'), tipo: 'retorno', gravidade: atrasada ? 3 : 2,
            titulo: atrasada ? 'Retorno atrasado: última consulta há ' + diasEntre(r.ultima, hoje) + ' dias' : 'Sem retorno agendado',
            detalhe: (r.ultima ? 'Última consulta: ' + isoParaBR(r.ultima) + '. ' : '') + 'Com ' + (sem != null ? sem + ' semanas' : 'IG desconhecida') + ', retorno a cada ' + intervalo + ' dias' + (limite ? ' (até ' + isoParaBR(limite) + ').' : '.'),
            acoes: atrasada ? ['busca', 'whats', 'tratada'] : ['whats', 'tratada']
          });
        } else if (r.proxima && limite && r.proxima.dia > somarDias(limite, 7)) {
          const atrasada = limite < somarDias(hoje, -7);
          add({
            chave: 'retorno-longe|' + r.proxima.dia, tipo: 'retorno', gravidade: atrasada ? 2 : 1,
            titulo: atrasada ? 'Última consulta há ' + diasEntre(r.ultima, hoje) + ' dias e o próximo retorno só em ' + isoParaBR(r.proxima.dia) : 'Próximo retorno só em ' + isoParaBR(r.proxima.dia),
            detalhe: 'Com ' + sem + ' semanas o retorno é a cada ' + intervalo + ' dias (ideal até ' + isoParaBR(atrasada ? hoje : limite) + '). Veja se dá para antecipar.',
            acoes: ['whats', 'tratada']
          });
        }
      }

      /* --- DPP --- */
      if (i && i.dias >= 280) {
        const passou42 = i.dias >= 294;
        add({
          chave: 'dpp|' + (passou42 ? 42 : 40), tipo: 'puerperio', gravidade: passou42 ? 3 : 2,
          titulo: passou42 ? 'Passou de 42 semanas: registrar o desfecho' : 'DPP já passou (' + isoParaBR(dppEfetiva(g)) + ')',
          detalhe: 'Confirme se houve parto (data, local) e registre o desfecho para iniciar o acompanhamento do puerpério.',
          acoes: ['desfecho']
        });
      }

      /* --- kits --- */
      if (i && f === 'gestante') {
        (cfg.kits || []).filter((k) => k.ativo !== false).forEach((k) => {
          const st = (g.kits || {})[k.id] || {};
          if (k.regra === 'criterios') { pendKitCriterios(k, st); return; }
          const de = Number(k.aPartir) || 0;
          const ate = Number(k.ate) || 0;
          if (!st.status && sem >= de && (!ate || sem <= ate)) {
            // atraso contado a partir da semana do kit (ou da 1ª consulta, nos kits "desde o início")
            const refSem = de > 0 ? de : r.primeira ? Math.floor(Math.max(0, diasEntre(dumEfetiva(g), r.primeira)) / 7) : sem;
            const atraso = sem - refSem;
            add({
              chave: 'kit|' + k.id + '|pedir', tipo: 'kit', gravidade: atraso >= 4 ? 3 : 2,
              titulo: 'Pedir ' + k.nome, detalhe: 'Período: ' + de + (ate ? ' a ' + ate : '+') + ' semanas · IG atual ' + i.texto + '.',
              acoes: ['kit-pedido', 'kit-nao'], kitId: k.id
            });
          } else if (st.status === 'pedido' && st.data) {
            const dias = diasEntre(st.data, hoje);
            if (dias != null && dias > (Number(k.prazoDias) || 20)) {
              add({
                chave: 'kit|' + k.id + '|retorno|' + st.data, tipo: 'kit', gravidade: 2,
                titulo: k.nome + ' pedido há ' + dias + ' dias, sem retorno',
                detalhe: 'Pedido em ' + isoParaBR(st.data) + '. Confira se chegou ou se precisa cobrar.',
                acoes: ['kit-chegou', 'kit-entregue'], kitId: k.id
              });
            }
          }
        });
      }

      /* --- boas práticas C3 --- */
      if (i && f === 'gestante') {
        const c3 = g.c3 || {};
        const cont = g.contagens || {};
        if (sem >= 20 && !c3.F) add({ chave: 'c3|F', tipo: 'pratica', gravidade: 2, titulo: 'Vacina dTpa (a partir de 20 semanas)', detalhe: 'Ainda não marcada como feita.', acoes: ['c3'], c3: 'F' });
        if (!c3.G) add({ chave: 'c3|G', tipo: 'pratica', gravidade: sem <= 13 ? 2 : 1, titulo: 'Testes do 1º trimestre (sífilis, HIV, hepatites B e C)', detalhe: sem <= 13 ? 'Fazer ainda no 1º trimestre (até 13 semanas).' : 'Não marcado. O prazo do 1º trimestre já passou, mas confira se foi feito.', acoes: ['c3'], c3: 'G' });
        if (sem >= 28 && !c3.H) add({ chave: 'c3|H', tipo: 'pratica', gravidade: 2, titulo: 'Testes do 3º trimestre (sífilis e HIV)', detalhe: 'Gestante no 3º trimestre e testes ainda não marcados.', acoes: ['c3'], c3: 'H' });
        if (consultasOdonto(g) < 1) add({ chave: 'c3|K', tipo: 'pratica', gravidade: sem >= 20 ? 2 : 1, titulo: 'Atendimento de saúde bucal', detalhe: 'Encaminhar para o dentista (o Kit Maternidade pede 2 consultas odontológicas).', acoes: ['odonto'], c3: 'K' });
        if (sem >= 20 && (Number(cont.E) || 0) < 3 && !c3.E) add({ chave: 'c3|E', tipo: 'pratica', gravidade: 1, titulo: 'Visitas do ACS: ' + (Number(cont.E) || 0) + ' de 3', detalhe: 'Pedir visita domiciliar do ACS/TACS.', acoes: ['visita'], c3: 'E' });
      }
    }

    /* --- puerpério --- */
    if (f === 'puerperio') {
      (cfg.kits || []).filter((k) => k.ativo !== false && k.regra === 'criterios').forEach((k) => pendKitCriterios(k, (g.kits || {})[k.id] || {}));
      const d = g.desfecho || {};
      const pos = diasEntre(d.data, hoje);
      const c3 = g.c3 || {};
      const consultaPos = consultas.some((c) => c.classe === 'realizado' && c.dia >= d.data);
      if (!c3.I && !consultaPos) {
        add({ chave: 'c3|I', tipo: 'puerperio', gravidade: pos >= 7 ? 3 : 2, titulo: 'Consulta puerperal (' + pos + ' dias após o parto)', detalhe: 'Fazer até 42 dias (' + isoParaBR(somarDias(d.data, 42)) + '), de preferência na 1ª semana.', acoes: ['c3', 'whats'], c3: 'I' });
      }
      if (!c3.J) add({ chave: 'c3|J', tipo: 'puerperio', gravidade: 2, titulo: 'Visita do ACS no puerpério', detalhe: 'Até ' + isoParaBR(somarDias(d.data, 42)) + '.', acoes: ['c3'], c3: 'J' });
    }

    /* --- pendências escritas à mão --- */
    (g.manuais || []).filter((m) => !m.feita).forEach((m) => {
      const vence = m.prazo || '';
      const atrasada = vence && vence < hoje;
      add({
        chave: 'man|' + m.id, tipo: 'outra', gravidade: atrasada ? 3 : vence && vence <= somarDias(hoje, 3) ? 2 : 1,
        titulo: m.texto, detalhe: vence ? (atrasada ? 'Venceu em ' : 'Prazo: ') + isoParaBR(vence) : 'Sem prazo',
        acoes: ['manual-feita'], manualId: m.id
      });
    });

    /* tira as tratadas e as adiadas */
    return lista.filter((p) => {
      if ((g.tratadas || {})[p.chave]) return false;
      const ate = (g.adiadas || {})[p.chave];
      return !(ate && ate > hoje);
    }).sort((a, b) => b.gravidade - a.gravidade);
  }

  /* Monta o contexto e calcula tudo de uma vez */
  async function calcularTudo() {
    const [lista, cfg, cache] = await Promise.all([listar(), config(), lerChave(CHAVE_AGENDA, {})]);
    const hoje = hojeISO();
    const idx = indexarAgenda(cache, cfg);
    const ctx = { hoje, cfg, idx };
    const porGestante = new Map();
    const todas = [];
    lista.forEach((g) => {
      const p = pendenciasDe(g, ctx);
      porGestante.set(g.id, p);
      p.forEach((x) => todas.push(x));
    });
    return { lista, cfg, idx, ctx, porGestante, todas, hoje };
  }

  /* Agendamentos de pré-natal na agenda de quem ainda não está na lista */
  function possiveisGestantes(lista, idx, hoje) {
    if (!idx) return [];
    const re = /pr[eé][\s-]?natal|gestan|gravid|\bPN\b|puerp|\bDUM\b/i;
    const vistos = new Map();
    idx.todos.forEach((it) => {
      if (!re.test((it.obs || '') + ' ' + (it.tipo || ''))) return;
      if (diasEntre(it.dia, hoje) > 60) return;
      if (acharGestante(lista, it.nome, it.nasc, it.cidadaoId)) return;
      const k = norm(it.nome) + '|' + it.nasc;
      if (!vistos.has(k)) vistos.set(k, it);
    });
    return Array.from(vistos.values());
  }

  return {
    CHAVE, CHAVE_CONFIG, CHAVE_OPS, CHAVE_ESCOLHA, CHAVE_AGENDA, CHAVE_LOTACOES, CHAVE_ATUALIZACAO, CHAVE_NOTIF, DIA,
    GRAVIDADE, TIPOS, C3, RISCOS, DESFECHOS, RESULTADOS_BUSCA, MEIOS_BUSCA, STATUS_KIT, CONFIG_PADRAO,
    norm, hojeISO, isoParaData, brParaData, isoParaBR, brParaISO, qualquerParaISO, somarDias, diasEntre, idade, horaBR, novoId,
    mesmoPaciente, soDigitos, telefoneWhats, linkWhats, preencherModelo, primeiroNome,
    lerChave, config, gravarConfig, listar, salvarTudo, adicionar, atualizar, alterar, remover, acharGestante,
    dumEfetiva, dppEfetiva, ig, fase, intervaloRetorno, classificar, indexarAgenda, consultasDe, resumoConsultas,
    pendenciasDe, calcularTudo, possiveisGestantes, criteriosKit, consultasOdonto, CRITERIOS_KIT, ITENS_KIT, UNIDADES
  };
})();
