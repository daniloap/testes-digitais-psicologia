/**
 * Planilha do estudo: recebe as sessões da Tarefa de interferência entre cor e figura.
 * Instalação e uso: veja LEIA-ME.md nesta pasta.
 *
 * Cada sessão chega em uma única requisição, com a chave do estudo. A planilha guarda
 * uma linha por sessão (aba "sessoes_e<esquema>") e uma linha por tentativa ou evento
 * (aba "tentativas_e<esquema>"). Uma sessão já recebida não é gravada de novo.
 *
 * A marca abaixo limita o acesso do script à planilha em que ele está instalado.
 *
 * @OnlyCurrentDoc
 */
const PROPRIEDADE_DA_CHAVE = 'CHAVE_DO_ESTUDO'
// O Google aceita até 10 milhões de células por planilha. Uma sessão completa ocupa
// cerca de 18,5 mil, o que dá perto de 500 sessões por planilha.
const LIMITE_DE_CELULAS = 9900000
const ONDE_VER_A_CHAVE = 'Para ver a chave, abra a planilha e use o menu Estudo > Mostrar chave do estudo.'

function doGet() {
  return resposta({ ok: true, service: 'tarefa-interferencia' })
}

function doPost(e) {
  let dados
  try {
    dados = JSON.parse(e.postData.contents)
  } catch (erro) {
    return resposta({ ok: false, error: 'format' })
  }
  const chave = PropertiesService.getScriptProperties().getProperty(PROPRIEDADE_DA_CHAVE)
  if (!chave || !dados || semSeparadores(dados.key) !== semSeparadores(chave)) return resposta({ ok: false, error: 'key' })
  // O aparelho confere a chave ao guardá-la, sem enviar sessão.
  if (dados.action === 'check') return resposta({ ok: true, checked: true })
  if (!envioValido(dados)) return resposta({ ok: false, error: 'format' })
  const trava = LockService.getScriptLock()
  try {
    trava.waitLock(25000)
    return resposta(gravar(SpreadsheetApp.getActiveSpreadsheet(), dados, '_e' + dados.schema))
  } catch (erro) {
    return resposta({ ok: false, error: String(erro) })
  } finally {
    try { trava.releaseLock() } catch (ignorado) { /* a trava já foi liberada */ }
  }
}

/** Menu da planilha, para quem administra o estudo. */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Estudo')
    .addItem('Mostrar chave do estudo', 'mostrarChave')
    .addItem('Testar a gravação', 'testarPeloMenu')
    .addToUi()
}

/** Execute uma vez no editor: cria a chave do estudo. O valor não vai para o registro de execução. */
function configurar() {
  const propriedades = PropertiesService.getScriptProperties()
  const existia = Boolean(propriedades.getProperty(PROPRIEDADE_DA_CHAVE))
  if (!existia) propriedades.setProperty(PROPRIEDADE_DA_CHAVE, novaChave())
  Logger.log((existia ? 'A chave do estudo já existia. ' : 'Chave do estudo criada. ') + ONDE_VER_A_CHAVE)
}

/** Troca a chave do estudo. Os aparelhos precisam receber a chave nova. */
function trocarChave() {
  PropertiesService.getScriptProperties().setProperty(PROPRIEDADE_DA_CHAVE, novaChave())
  Logger.log('Chave do estudo trocada. Os aparelhos precisam receber a chave nova. ' + ONDE_VER_A_CHAVE)
}

/** Menu Estudo > Mostrar chave do estudo. */
function mostrarChave() {
  const chave = PropertiesService.getScriptProperties().getProperty(PROPRIEDADE_DA_CHAVE)
  SpreadsheetApp.getUi().alert(chave
    ? 'Chave do estudo: ' + chave + '\n\nDigite esta chave em cada aparelho, na tela inicial da tarefa, no campo "Chave do estudo".'
    : 'A chave ainda não foi criada. No editor do Apps Script, execute a função configurar.')
}

/**
 * Confere a gravação nesta planilha: grava uma sessão de teste em abas próprias, repete o
 * envio, lê os valores de volta e apaga as abas de teste. Não usa a chave do estudo.
 */
function testarInstalacao() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet()
  const sufixo = '_teste'
  const sessao = 'teste-da-instalacao'
  const cabecalho = ['session_id', 'sequence']
  while (cabecalho.length < 30) cabecalho.push('coluna_' + (cabecalho.length + 1))
  // Valores que uma planilha costuma converter: zeros à esquerda, data, fórmula e código parecido com data.
  const linha = function (numero) {
    const valores = [sessao, numero, 12.5, true, '', '007', 'MAR-12', '=1+1', '2026-12-06T10:00:00.000Z']
    while (valores.length < cabecalho.length) valores.push('v' + valores.length)
    return valores
  }
  const dados = {
    sessionId: sessao,
    summaryHeader: ['session_id', 'participant_code', 'latency_ms'],
    summary: [sessao, 'MAR-12', 12.5],
    trialsHeader: cabecalho,
    trials: [linha(1), linha(2), linha(3)],
  }
  apagarAbasDeTeste(planilha, sufixo)
  try {
    // Sobra de um envio interrompido: tentativas gravadas sem a linha da sessão.
    const sobra = aba(planilha, 'tentativas' + sufixo, cabecalho)
    sobra.insertRowsAfter(sobra.getMaxRows(), 1)
    sobra.getRange(2, 1, 2, cabecalho.length).setValues([linha(8), linha(9)].map(comoTexto))
    const primeiro = gravar(planilha, dados, sufixo)
    const repetido = gravar(planilha, dados, sufixo)
    const tentativas = planilha.getSheetByName('tentativas' + sufixo)
    const sessoes = planilha.getSheetByName('sessoes' + sufixo)
    const lidas = tentativas.getRange(2, 1, tentativas.getLastRow() - 1, cabecalho.length).getValues()
    const resumo = sessoes.getRange(2, 1, 1, 3).getValues()[0]
    const certo = primeiro.ok === true && primeiro.stored === 3 && repetido.duplicate === true &&
      JSON.stringify(lidas) === JSON.stringify(dados.trials) &&
      JSON.stringify(resumo) === JSON.stringify(dados.summary) && sessoes.getLastRow() === 2
    if (!certo) {
      throw new Error('A planilha não devolveu os valores gravados: ' +
        JSON.stringify({ primeiro: primeiro, repetido: repetido, linhas: lidas.length, primeiraLinha: lidas[0], resumo: resumo }))
    }
  } finally {
    apagarAbasDeTeste(planilha, sufixo)
  }
  const mensagem = 'Gravação conferida: a planilha recebeu a sessão de teste, reconheceu o envio repetido e devolveu os mesmos valores. As abas de teste foram apagadas.'
  Logger.log(mensagem)
  return mensagem
}

/** Menu Estudo > Testar a gravação. */
function testarPeloMenu() {
  let mensagem
  try {
    mensagem = testarInstalacao()
  } catch (erro) {
    mensagem = 'O teste da gravação falhou. ' + String(erro)
  }
  SpreadsheetApp.getUi().alert(mensagem)
}

function gravar(planilha, dados, sufixo) {
  const necessarias = dados.trials.length * dados.trialsHeader.length + dados.summaryHeader.length + 1
  if (celulas(planilha) + necessarias > LIMITE_DE_CELULAS) return { ok: false, error: 'full' }
  if (sessoesRecebidas(planilha, 'sessoes' + sufixo)[dados.sessionId]) return { ok: true, duplicate: true }
  // As tentativas entram antes da linha da sessão. Se a gravação parar no meio, a sessão
  // não consta como recebida e o aparelho envia de novo: as linhas que sobraram do envio
  // interrompido saem antes da nova gravação.
  const tentativas = aba(planilha, 'tentativas' + sufixo, dados.trialsHeader)
  retirarSobras(tentativas, dados.trialsHeader.indexOf('session_id') + 1, dados.sessionId)
  if (dados.trials.length > 0) {
    const primeira = tentativas.getLastRow() + 1
    const ultima = primeira + dados.trials.length - 1
    if (tentativas.getMaxRows() < ultima) tentativas.insertRowsAfter(tentativas.getMaxRows(), ultima - tentativas.getMaxRows())
    tentativas.getRange(primeira, 1, dados.trials.length, dados.trialsHeader.length).setValues(dados.trials.map(comoTexto))
  }
  aba(planilha, 'sessoes' + sufixo, dados.summaryHeader.concat(['received_at']))
    .appendRow(comoTexto(dados.summary).concat([new Date()]))
  return { ok: true, stored: dados.trials.length }
}

function envioValido(dados) {
  const texto = function (valor) { return typeof valor === 'string' && valor !== '' }
  const celula = function (valor) { return typeof valor === 'string' || typeof valor === 'number' || typeof valor === 'boolean' }
  const linha = function (valores, tamanho) { return Array.isArray(valores) && valores.length === tamanho && valores.every(celula) }
  return Number.isInteger(dados.schema) && dados.schema > 0 && texto(dados.sessionId) &&
    Array.isArray(dados.summaryHeader) && dados.summaryHeader.length > 0 && dados.summaryHeader.every(texto) &&
    Array.isArray(dados.trialsHeader) && dados.trialsHeader.length > 0 && dados.trialsHeader.every(texto) &&
    linha(dados.summary, dados.summaryHeader.length) &&
    Array.isArray(dados.trials) && dados.trials.every(function (valores) { return linha(valores, dados.trialsHeader.length) })
}

// Sessões que já têm linha em alguma aba de sessões deste esquema.
function sessoesRecebidas(planilha, base) {
  const recebidas = Object.create(null)
  planilha.getSheets().forEach(function (folha) {
    const nome = folha.getName()
    if (nome !== base && !(nome.indexOf(base) === 0 && /^_\d+$/.test(nome.slice(base.length)))) return
    const ultima = folha.getLastRow()
    if (ultima < 2) return
    const coluna = folha.getRange(1, 1, 1, folha.getLastColumn()).getValues()[0].indexOf('session_id') + 1
    if (coluna < 1) return
    folha.getRange(2, coluna, ultima - 1, 1).getValues().forEach(function (linha) { recebidas[String(linha[0])] = true })
  })
  return recebidas
}

// Tira da aba de tentativas as linhas desta sessão que sobraram de um envio interrompido.
function retirarSobras(folha, coluna, sessao) {
  const ultima = folha.getLastRow()
  if (coluna < 1 || ultima < 2) return
  const valores = folha.getRange(2, coluna, ultima - 1, 1).getValues()
  let fim = valores.length - 1
  while (fim >= 0) {
    if (String(valores[fim][0]) !== sessao) { fim -= 1; continue }
    let inicio = fim
    while (inicio > 0 && String(valores[inicio - 1][0]) === sessao) inicio -= 1
    const quantas = fim - inicio + 1
    // No fim da aba as linhas são esvaziadas; no meio, removidas. Assim a aba nunca fica sem linha livre.
    if (fim + 2 === ultima) folha.getRange(inicio + 2, 1, quantas, folha.getMaxColumns()).clearContent()
    else folha.deleteRows(inicio + 2, quantas)
    fim = inicio - 1
  }
}

function aba(planilha, nome, cabecalho) {
  for (let numero = 1; ; numero += 1) {
    const titulo = numero === 1 ? nome : nome + '_' + numero
    let folha = planilha.getSheetByName(titulo)
    if (!folha) {
      folha = planilha.insertSheet(titulo, planilha.getNumSheets())
      const colunas = folha.getMaxColumns()
      if (colunas < cabecalho.length) folha.insertColumnsAfter(colunas, cabecalho.length - colunas)
      if (colunas > cabecalho.length) folha.deleteColumns(cabecalho.length + 1, colunas - cabecalho.length)
      // A aba começa com o cabeçalho e uma linha livre. As demais entram a cada envio.
      if (folha.getMaxRows() > 2) folha.deleteRows(3, folha.getMaxRows() - 2)
      folha.getRange(1, 1, 1, cabecalho.length).setValues([comoTexto(cabecalho)]).setFontWeight('bold')
      folha.setFrozenRows(1)
      return folha
    }
    const atual = folha.getRange(1, 1, 1, Math.max(folha.getLastColumn(), 1)).getValues()[0]
    if (JSON.stringify(atual) === JSON.stringify(cabecalho)) return folha
    // Colunas diferentes na mesma aba: usa a aba seguinte, sem misturar formatos.
  }
}

function apagarAbasDeTeste(planilha, sufixo) {
  planilha.getSheets().forEach(function (folha) {
    const nome = folha.getName()
    if (nome.indexOf('sessoes' + sufixo) === 0 || nome.indexOf('tentativas' + sufixo) === 0) planilha.deleteSheet(folha)
  })
}

function celulas(planilha) {
  return planilha.getSheets().reduce(function (total, folha) {
    return total + folha.getMaxRows() * folha.getMaxColumns()
  }, 0)
}

// Todo texto entra como texto: a planilha não o converte em número, data ou fórmula.
function comoTexto(linha) {
  return linha.map(function (valor) {
    return typeof valor === 'string' && valor !== '' ? "'" + valor : valor
  })
}

// Doze caracteres sem 0, O, 1 e I, em três grupos, para a digitação em tablet.
function novaChave() {
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const sorteio = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '')
  let chave = ''
  // Os doze últimos dígitos de cada identificador são aleatórios.
  for (let indice = 0; indice < 12; indice += 1) {
    const posicao = (indice < 6 ? 20 : 52) + 2 * (indice % 6)
    chave += alfabeto.charAt(parseInt(sorteio.substr(posicao, 2), 16) % alfabeto.length)
  }
  return chave.slice(0, 4) + '-' + chave.slice(4, 8) + '-' + chave.slice(8)
}

// A chave é comparada sem hifens, espaços e diferença entre maiúsculas e minúsculas.
function semSeparadores(valor) {
  return String(valor === undefined || valor === null ? '' : valor).toUpperCase().replace(/[^A-Z0-9]/g, '')
}

function resposta(conteudo) {
  return ContentService.createTextOutput(JSON.stringify(conteudo)).setMimeType(ContentService.MimeType.JSON)
}
