/* Termo de entrega Kit Maternidade + termo de autorização de uso de imagem, preenchidos com a gestante.
 * Modelos da FSPSS – Diretoria de Atenção Básica. */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let ctx = null;

  function cpfFormatado(cpf) {
    const d = GP.soDigitos(cpf);
    return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : String(cpf || '');
  }

  const valor = (v) => (v ? '<span class="preenchido">' + esc(v) + '</span>' : '<span class="lacuna"></span>');
  const valorCurto = (v) => (v ? '<span class="preenchido">' + esc(v) + '</span>' : '<span class="lacuna curta"></span>');

  function dataAss(preencher) {
    if (!preencher) return '_______/________/________';
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    return '<b>' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear() + '</b>';
  }

  function cabecalho(classe) {
    return '<div class="cab ' + (classe || '') + '">' +
      '<img src="img/logo-fspss.jpg" alt="FSPSS">' +
      '<div class="txt"><b>FUNDAÇÃO DE SAÚDE PÚBLICA DE SÃO SEBASTIÃO</b><small>Lei Complementar nº 168/2013 e alterações</small>' +
      (classe === 'img' ? '<span class="dir">DIRETORIA DE ATENÇÃO BÁSICA</span>' : '<b>DIRETORIA DE ATENÇÃO BÁSICA</b>') + '</div>' +
      '<img src="img/logo-sao-sebastiao.png" alt="Prefeitura de São Sebastião"></div>';
  }

  function assinatura(preencher) {
    return '<div class="ass"><div class="data">' + dataAss(preencher) + '</div><div><div class="linha"></div><div class="rot">Assinatura</div></div></div>';
  }

  function termoEntrega(g, op) {
    const crit = GP.criteriosKit(g, ctx.r);
    const marca = (id) => (op.criterios && (crit.find((c) => c.id === id) || {}).ok ? 'X' : '');
    const i = GP.ig(g);
    const igTxt = i ? i.semanas + ' semanas' + (i.resto ? ' e ' + i.resto + (i.resto === 1 ? ' dia' : ' dias') : '') : '';
    const metade = Math.ceil(GP.ITENS_KIT.length / 2);
    // a planilha original lista os itens em duas colunas, alternando
    const col1 = GP.ITENS_KIT.filter((_x, idx) => idx % 2 === 0);
    const col2 = GP.ITENS_KIT.filter((_x, idx) => idx % 2 === 1);
    void metade;
    return '<section class="folha"><div class="termo">' +
      cabecalho('') +
      '<div class="faixa">TERMO DE ENTREGA KIT MATERNIDADE</div>' +
      '<div class="linha-campo"><span class="rot">USF:</span><span class="val">' + esc(ctx.cfg.unidade) + '</span></div>' +
      '<div class="linha-campo"><span class="rot">Nome:</span><span class="val">' + esc(g.nome) + '</span></div>' +
      '<div class="dupla"><div class="linha-campo"><span class="rot">CPF:</span><span class="val">' + esc(cpfFormatado(g.cpf)) + '</span></div>' +
      '<div class="linha-campo"><span class="rot">I.G.:</span><span class="val">' + esc(igTxt) + '</span></div></div>' +
      '</div>' +

      '<div class="bloco"><div class="faixa">Critérios para entrega do kit</div><table class="crit">' +
      '<tr><td class="x">' + marca('inicio12') + '</td><td>Início do pré-natal até a 12ª semana gestacional.</td><td class="x">' + marca('dtpa') + '</td><td>Comprovação da vacina dTpa (aplicada a partir da 20ª semana).</td></tr>' +
      '<tr><td class="x">' + marca('consultas7') + '</td><td>No mínimo 07 consultas de pré-natal registradas via PEC</td><td class="x">' + marca('caderneta') + '</td><td>Caderneta da gestante devidamente preenchida e atualizada</td></tr>' +
      '<tr><td class="x">' + marca('odonto2') + '</td><td>No mínimo 02 consultas odontológicas realizadas durante o período gestacional.</td><td class="x">' + marca('exames') + '</td><td>Registro de exames de VDRL, HIV, Hepatites B e C (ou testes rápidos equivalentes).</td></tr>' +
      '</table></div>' +

      '<div class="bloco"><div class="faixa">Declaração de cumprimento de critérios</div><div class="texto">' +
      '<p>Eu, ' + valor(ctx.cfg.enfermeira) + ', enfermeira, declaro, para os devidos fins, que a gestante descrita neste termo atendeu a todos os critérios estabelecidos para o recebimento do kit, conforme normas vigentes.</p>' +
      '<p>Declaro, ainda, que os itens entregues encontram-se em perfeitas condições de uso.</p>' +
      assinatura(op.data) + '</div></div>' +

      '<div class="bloco"><div class="faixa">Itens que compõe o kit</div><div class="itens">' +
      '<div class="col">' + col1.map((x) => '<div>' + esc(x) + '</div>').join('') + '</div>' +
      '<div class="col">' + col2.map((x) => '<div>' + esc(x) + '</div>').join('') + '</div></div></div>' +

      '<div class="bloco"><div class="faixa">Termo de entrega</div><div class="texto">' +
      '<p>Eu, <span class="lacuna"></span>, <span class="lacuna curta"></span> (cargo), declaro, para os devidos fins, que realizei a entrega do kit à gestante descrita neste termo, o qual foi recebido em perfeitas condições de uso, conforme itens especificados.</p>' +
      assinatura(op.data) + '</div></div>' +

      '<div class="bloco"><div class="faixa">Termo de recebimento</div><div class="texto"><div class="esq">' +
      '<p>Eu, ' + valor(g.nome) + ', portador(a) do CPF nº ' + valorCurto(cpfFormatado(g.cpf)) + ', declaro, para os devidos fins, que recebi nesta data o kit composto pelos itens descritos neste termo, estando ciente de seu conteúdo e em perfeitas condições de uso.</p>' +
      '<p>Declaro, ainda, que estou de acordo com as condições de recebimento e me responsabilizo pela guarda e utilização adequada dos itens recebidos.</p>' +
      '<p>Por ser verdade, firmo o presente termo de entrega.</p></div>' +
      assinatura(op.data) + '</div></div>' +
      '</section>';
  }

  function termoImagem(g, op) {
    const local = 'São Sebastião, ' + (op.data ? dataAss(true).replace(/<\/?b>/g, '') : '_____/_____/________');
    return '<section class="folha"><div class="imagem">' +
      cabecalho('img') +
      '<h1>TERMO DE AUTORIZAÇÃO DE USO DE IMAGEM</h1>' +
      '<div class="corpo"><p>Eu, ' + valor(g.nome) + ', CPF nº ' + valorCurto(cpfFormatado(g.cpf)) +
      ', autorizo o uso da minha imagem e/ou do(a) meu(minha) filho(a), registrada durante a entrega do Kit Maternidade.</p>' +
      '<p>Autorizo a divulgação em redes sociais, site e materiais institucionais, de forma gratuita.</p></div>' +
      '<div class="campo-final"><div class="linha">' + esc(local) + '</div>Local e data:</div>' +
      '<div class="campo-final"><div class="linha"></div>Assinatura:</div>' +
      '<div class="rodape">Avenida Doutor Altino Arantes, 284 – Centro – São Sebastião/SP<br>Tel. 12-3892-1084 – 3892-1178<br>“Fiscalize o seu município” – www.portaldocidadao.tce.sp.gov.br</div>' +
      '</div></section>';
  }

  function desenhar() {
    const g = ctx.g;
    const op = { criterios: $('#op-criterios').checked, imagem: $('#op-imagem').checked, data: $('#op-data').checked };
    $('#folhas').innerHTML = termoEntrega(g, op) + (op.imagem ? termoImagem(g, op) : '');
    const crit = GP.criteriosKit(g, ctx.r);
    const faltam = crit.filter((c) => !c.ok);
    const avisos = [];
    if (faltam.length) avisos.push('Atenção: ' + faltam.length + ' critério(s) não cumprido(s) na extensão');
    if (!ctx.cfg.unidade) avisos.push('sem nome da unidade (Configurações)');
    if (!g.cpf) avisos.push('sem CPF na ficha');
    $('#aviso').textContent = avisos.join(' · ');
  }

  async function iniciar() {
    const id = new URLSearchParams(location.search).get('id');
    const r = await GP.calcularTudo();
    const g = r.lista.find((x) => x.id === id);
    if (!g) { document.body.textContent = 'Gestante não encontrada.'; return; }
    const consultas = GP.consultasDe(g, r.idx, r.hoje, r.cfg);
    ctx = { g, cfg: r.cfg, r: GP.resumoConsultas(g, consultas, r.hoje) };
    document.title = 'Termo Kit Maternidade – ' + g.nome;
    $('#titulo-gestante').textContent = 'Termo do Kit Maternidade – ' + g.nome;
    ['#op-criterios', '#op-imagem', '#op-data'].forEach((s) => $(s).addEventListener('change', desenhar));
    $('#btn-imprimir').addEventListener('click', async () => {
      window.print();
      try { await GP.alterar(g.id, () => {}, 'Termo do Kit Maternidade impresso'); } catch (e) { /* ignora */ }
    });
    desenhar();
  }

  iniciar();
})();
