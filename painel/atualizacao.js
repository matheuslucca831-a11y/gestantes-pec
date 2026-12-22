/* Atualização automática pelo GitHub (mesmo esquema da Conferência de Laudos):
 * o atualizador do Windows (pasta "atualizador") baixa a versão nova a cada 15 minutos, escondido.
 * Sem o painel aberto a extensão recarrega sozinha; com o painel aberto, aparece o aviso abaixo. */
(function () {
  const $ = (s) => document.querySelector(s);
  const P = () => window.PAINEL;

  function cmpVersao(a, b) {
    const x = String(a).split('.').map(Number);
    const y = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] || 0) - (y[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  function avisoNovaVersao(versao) {
    const faixa = $('#faixa-atualizacao');
    if (!versao || cmpVersao(versao, chrome.runtime.getManifest().version) <= 0) {
      faixa.hidden = true;
      if (versao) chrome.storage.local.remove('gp_nova_versao').catch(() => {});
      return;
    }
    faixa.className = 'faixa info';
    $('#texto-atualizacao').textContent = 'Versão nova da extensão baixada (' + versao + '). Atualizar recarrega o painel; nada da lista se perde.';
    const b = $('#btn-faixa-atualizacao');
    b.textContent = 'Atualizar agora';
    b.onclick = () => chrome.runtime.sendMessage({ tipo: 'recarregar-extensao' }).then(() => setTimeout(() => location.reload(), 900));
    faixa.hidden = false;
  }

  function instrucoes() {
    const h = P().h;
    const d = $('#dlg2');
    d.onclose = null;
    d.replaceChildren(h('div', { class: 'dform' },
      h('h2', {}, 'Atualização automática'),
      h('p', {}, 'Versão instalada: ', h('b', {}, chrome.runtime.getManifest().version), '. Com a atualização automática ligada, o computador busca a versão nova no GitHub a cada 15 minutos, escondido, sem precisar de administrador.'),
      h('ol', { class: 'passos' },
        h('li', {}, h('span', { class: 'n' }, '1'), h('span', {}, 'Abra a pasta onde a extensão foi extraída e entre na pasta ', h('b', {}, 'atualizador'), '.')),
        h('li', {}, h('span', { class: 'n' }, '2'), h('span', {}, 'Dê dois cliques em ', h('b', {}, 'instalar-atualizacao.bat'), '. Se o Windows mostrar a tela azul, clique em ', h('b', {}, 'Mais informações → Executar assim mesmo'), '.')),
        h('li', {}, h('span', { class: 'n' }, '3'), h('span', {}, 'Espere a mensagem ', h('b', {}, 'Pronto'), ' e aperte uma tecla. Só precisa fazer isso uma vez por computador.'))),
      h('p', { class: 'sub' }, 'Quando chegar versão nova: com o painel fechado, a extensão se atualiza sozinha; com o painel aberto, aparece uma faixa azul "Atualizar agora". Para desligar: desinstalar-atualizacao.bat, na mesma pasta. Registro: %TEMP%\\gestantes-pec-atualizacao.log.'),
      h('div', { class: 'rodape-dlg' },
        h('button', { class: 'btn', type: 'button', onclick: async () => {
          await chrome.runtime.sendMessage({ tipo: 'verificar-atualizacao' });
          const v = (await GP.lerChave('gp_nova_versao', '')) || '';
          P().avisar(v ? 'Versão ' + v + ' disponível.' : 'Esta é a versão mais nova que está na pasta.');
        } }, 'Verificar agora'),
        h('button', { class: 'btn pri', type: 'button', onclick: () => d.close() }, 'Fechar'))));
    d.showModal();
  }

  $('#btn-atualizacao').addEventListener('click', () => { $('#menu-mais').removeAttribute('open'); instrucoes(); });
  chrome.storage.onChanged.addListener((m, area) => { if (area === 'local' && m.gp_nova_versao) avisoNovaVersao(m.gp_nova_versao.newValue); });
  GP.lerChave('gp_nova_versao', '').then(avisoNovaVersao).catch(() => {});
})();
