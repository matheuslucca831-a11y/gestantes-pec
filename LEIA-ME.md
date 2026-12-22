# Gestantes – Pré-natal e-SUS PEC (v1.2.0)

Extensão para Chrome/Edge que mantém a lista das gestantes da unidade e mostra, num painel só, o que está
pendente: **faltas sem reagendamento, busca ativa, Kit Maternidade, retornos, boas práticas do pré-natal e
puerpério**. Ela lê as agendas do e-SUS PEC sozinha (com o login já aberto) e avisa por **notificação do Windows**.

## Instalar
1. Extraia o .zip numa pasta fixa do computador (não apague a pasta depois).
2. Abra `chrome://extensions` (ou `edge://extensions`) e ligue o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `gestantes-pec`.
4. Recarregue (F5) as abas do PEC que estiverem abertas.
5. Clique no ícone roxo **PN** para abrir o painel.

Pode ser instalada junto com a Fila da Psicologia: as duas não se atrapalham.

## Primeira configuração (uns 10 minutos)
1. **Mais → Configurações:** nome da unidade (vai nas mensagens e no termo do kit), nome da enfermeira que assina a
   declaração do kit (opcional) e horário do resumo do dia.
2. **Colocar as gestantes na lista** (qualquer um dos jeitos, dá para misturar):
   - **Mais → Importar lista:** colar do Excel (com a linha de títulos), abrir um .xlsx/.csv ou ler uma lista
     aprendida do PEC. Colunas reconhecidas: Nome, Nascimento, Telefone, CPF, CNS, DUM, DPP, DPP USG,
     IG (semanas), ACS, Microárea, Equipe, Risco, 1ª consulta, Observação. Quem já está na lista não duplica.
   - **No PEC:** abra a ficha da cidadã e clique no botão roxo **PN + Lista de gestantes** (canto inferior direito).
     Ele já traz nome, nascimento, telefone, CPF/CNS e, se a tela mostrar, DUM e DPP.
   - **No painel:** botão **+ Gestante**.
3. **Agendas do pré-natal:** no PEC, abra uma vez a **Agenda** de cada profissional que atende pré-natal
   (enfermeira, médico, e o dentista se quiser). Depois, no painel, **Conexão com o PEC** → marque
   **Acompanhar** nessas agendas e dê um nome (ou use **Buscar nome no PEC**).
4. Clique em **Ler o PEC** (topo). Na primeira vez, se quiser contar as consultas da gestação inteira, use
   **Conexão com o PEC → Ler histórico completo** (lê até 280 dias para trás; leva alguns minutos).

Depois disso, com o PEC aberto no navegador, a extensão lê as agendas sozinha (padrão: a cada 1 hora) e
avisa quando surgir pendência nova.

## O que vira pendência
| Tipo | Quando aparece |
|---|---|
| **Falta** | Agendamento passado como "Não compareceu", "Não aguardou" ou "Atendimento não realizado" sem consulta depois e sem novo agendamento. Se ficou como "Agendado"/"Presente na unidade" por mais de 2 dias, entra como **provável falta** (dá para desligar em Configurações). Some quando há novo agendamento, busca ativa aberta ou ao marcar "Resolvido". |
| **Retorno** | Sem 1ª consulta (alta depois de 12 semanas); sem retorno agendado; retorno atrasado; próximo retorno longe demais. Intervalo usado: mensal até 28 semanas, quinzenal até 36, semanal depois. |
| **Busca ativa** | Cada busca aberta aparece até ser concluída (alta depois de 7 dias). Resultados que fecham a busca: Reagendada, Compareceu, Mudou de território, Outro serviço, Recusou. "Outros" pede o motivo. |
| **Kit Maternidade** | Os 6 critérios do termo de entrega: início do pré-natal até 12 semanas, 7 consultas no PEC, 2 consultas odontológicas, dTpa, caderneta conferida e exames VDRL/HIV/hepatites B e C. A partir de 20 semanas mostra o que falta; com os 6 cumpridos avisa "liberado" e oferece **Imprimir termo** (termo de entrega + termo de uso de imagem, já preenchidos). Quem começou depois de 12 semanas recebe um aviso; exceção autorizada se marca na ficha. |
| **Boas práticas** | Do indicador C3 do Ministério (A a K): dTpa a partir de 20 semanas, testes do 1º e do 3º trimestre, saúde bucal, visitas do ACS. Marque "Feito" na própria pendência ou na ficha. |
| **Puerpério** | DPP passada/42 semanas sem desfecho; consulta puerperal e visita do ACS até 42 dias após o parto. |
| **Cadastro / Outras** | Sem DUM/DPP, sem telefone, e as pendências anotadas à mão na ficha (com prazo). |

Toda pendência pode ser **adiada** (3, 7, 15 ou 30 dias) e quase todas têm **Desfazer** logo depois do clique.
O botão **WhatsApp** abre o WhatsApp Web com a mensagem pronta (modelos em Configurações).

## Termos do Kit Maternidade
Botão **Imprimir termo** (na pendência, na aba Kits ou na ficha). Sai em A4: o **Termo de entrega Kit Maternidade**
(USF, nome, CPF, IG, critérios marcados com X, itens do kit, termo de entrega e de recebimento) e o **Termo de
autorização de uso de imagem**. Na barra de cima dá para desmarcar o termo de imagem, os X dos critérios ou
preencher a data de hoje. Depois de entregar, marque o kit como **Entregue**.

## Notificações
- Pendência nova (padrão: só as altas) → notificação do Windows. Clicar abre o painel.
- Resumo do dia a partir do horário escolhido.
- O ícone mostra o número de pendências altas.
- Se não aparecer nada: **Mais → Testar notificação** e confira em Windows → Configurações → Sistema →
  Notificações se o Chrome/Edge está liberado.

## Se o PEC mudar e parar de ler
Em **Conexão com o PEC**: **Testar leitura de hoje**; se falhar, **Esquecer o que aprendeu**, abra a Agenda no
PEC de novo e tente outra vez. Se ainda falhar, **Exportar diagnóstico** (o arquivo não leva nomes, documentos
nem telefones) e envie para quem dá suporte.

## Atualização automática (GitHub)
Mesmo esquema da Conferência de Laudos. O código fica no repositório público
`matheuslucca831-a11y/gestantes-pec` (não tem dado de paciente: a lista fica só no navegador de cada computador).

**Ligar em cada computador (uma vez):** na pasta da extensão, abra `atualizador` e dê dois cliques em
`instalar-atualizacao.bat`. Ele cria uma tarefa escondida no Windows ("Gestantes PEC - atualizar") que, a cada
15 minutos, compara a versão do `manifest.json` com a do GitHub e, se mudou, baixa e copia por cima (o
`manifest.json` por último). Não precisa de administrador nem de Git. Registro em `%TEMP%\gestantes-pec-atualizacao.log`.
Desligar: `desinstalar-atualizacao.bat`.

**Quando chega versão nova:** com o painel fechado, a extensão recarrega sozinha; com o painel aberto, aparece
a faixa azul **Atualizar agora**. A lista de gestantes não se perde.

**Publicar versão nova:** aumente `"version"` no `manifest.json` e envie para o ramo `main`.
Não remova o campo `"key"` do manifest: ele mantém o mesmo ID da extensão em todos os computadores
(`gkcfomomhkcfmapmjhjplfmcchojnoei`).

## Dados e segurança
- Tudo fica **só neste computador** (armazenamento da extensão). Nada é enviado para fora; no PEC ela **só lê**.
- São dados de saúde (sensíveis pela LGPD): use login próprio no Windows.
- **Backup** (Mais → Fazer backup) e **Exportar planilha** geram arquivos sem criptografia: guarde em local
  protegido e apague quando não precisar. Para levar a lista para outro computador: backup aqui → restaurar lá.
- Excel: biblioteca SheetJS (licença Apache 2.0, em `lib/`).
