/**
 * Planilha do estudo: recebe as sessões da Tarefa de interferência entre cor e figura.
 * Instalação e uso: veja LEIA-ME.md nesta pasta.
 *
 * Cada sessão chega em uma única requisição, com a chave do estudo. A planilha guarda
 * uma linha por sessão (aba "sessoes_e<esquema>") e uma linha por tentativa ou evento
 * (aba "tentativas_e<esquema>"). Uma sessão já recebida não é gravada de novo.
 */
const PROPRIEDADE_DA_CHAVE = 'CHAVE_DO_ESTUDO'

function doGet() {
  return resposta({ ok: true, service: 'tarefa-interferencia' })
}

function doPost(e) {
  const trava = LockService.getScriptLock()
  try {
    trava.waitLock(25000)
    const dados = JSON.parse(e.postData.contents)
    const chave = PropertiesService.getScriptProperties().getProperty(PROPRIEDADE_DA_CHAVE)
    if (!chave || dados.key !== chave) return resposta({ ok: false, error: 'key' })
    if (!dados.sessionId || !Array.isArray(dados.summaryHeader) || !Array.isArray(dados.summary) ||
        !Array.isArray(dados.trialsHeader) || !Array.isArray(dados.trials)) {
      return resposta({ ok: false, error: 'format' })
    }
    const planilha = SpreadsheetApp.getActiveSpreadsheet()
    const sufixo = '_e' + Number(dados.schema)
    const sessoes = aba(planilha, 'sessoes' + sufixo, dados.summaryHeader.concat(['received_at']))
    const coluna = dados.summaryHeader.indexOf('session_id') + 1
    const ultima = sessoes.getLastRow()
    if (coluna > 0 && ultima > 1) {
      const recebidas = sessoes.getRange(2, coluna, ultima - 1, 1).getValues()
      for (let linha = 0; linha < recebidas.length; linha++) {
        if (String(recebidas[linha][0]) === String(dados.sessionId)) return resposta({ ok: true, duplicate: true })
      }
    }
    // As tentativas entram antes da linha da sessão: se a gravação falhar no meio, a
    // sessão não consta como recebida e o aparelho envia de novo.
    const tentativas = aba(planilha, 'tentativas' + sufixo, dados.trialsHeader)
    if (dados.trials.length > 0) {
      tentativas
        .getRange(tentativas.getLastRow() + 1, 1, dados.trials.length, dados.trialsHeader.length)
        .setValues(dados.trials.map(comoTexto))
    }
    sessoes.appendRow(comoTexto(dados.summary).concat([new Date()]))
    return resposta({ ok: true, stored: dados.trials.length })
  } catch (erro) {
    return resposta({ ok: false, error: String(erro) })
  } finally {
    try { trava.releaseLock() } catch (ignorado) { /* a trava já foi liberada */ }
  }
}

/** Execute uma vez no editor: cria a chave do estudo e mostra o valor. */
function configurar() {
  const propriedades = PropertiesService.getScriptProperties()
  let chave = propriedades.getProperty(PROPRIEDADE_DA_CHAVE)
  if (!chave) {
    chave = Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase()
    propriedades.setProperty(PROPRIEDADE_DA_CHAVE, chave)
  }
  const mensagem = 'Chave do estudo: ' + chave + '\n\nDigite esta chave em cada aparelho, na tela inicial da tarefa.'
  Logger.log(mensagem)
  try { SpreadsheetApp.getUi().alert(mensagem) } catch (ignorado) { /* sem interface: o valor fica no registro de execução */ }
}

/** Troca a chave do estudo. Os aparelhos precisam receber a chave nova. */
function trocarChave() {
  PropertiesService.getScriptProperties().deleteProperty(PROPRIEDADE_DA_CHAVE)
  configurar()
}

function aba(planilha, nome, cabecalho) {
  let numero = 1
  for (;;) {
    const titulo = numero === 1 ? nome : nome + '_' + numero
    let folha = planilha.getSheetByName(titulo)
    if (!folha) {
      folha = planilha.insertSheet(titulo)
      folha.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]).setFontWeight('bold')
      folha.setFrozenRows(1)
      return folha
    }
    const atual = folha.getRange(1, 1, 1, Math.max(folha.getLastColumn(), 1)).getValues()[0].join(',')
    if (atual === cabecalho.join(',')) return folha
    // Colunas diferentes na mesma aba: usa a aba seguinte, sem misturar formatos.
    numero += 1
  }
}

// Textos que a planilha leria como fórmula, número ou data ficam como texto.
function comoTexto(linha) {
  return linha.map(function (valor) {
    return typeof valor === 'string' && /^[=+\-@\d]/.test(valor) ? "'" + valor : valor
  })
}

function resposta(conteudo) {
  return ContentService.createTextOutput(JSON.stringify(conteudo)).setMimeType(ContentService.MimeType.JSON)
}
