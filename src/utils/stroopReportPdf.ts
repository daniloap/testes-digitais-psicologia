import {
  READING_LABELS,
  formatDecimal,
  formatInterval,
  formatMs,
  formatSigned,
  type ReportFact,
  type Scene,
  type SessionReport,
} from './stroopReport'

// A4 report built with vector text and shapes, so it stays sharp in print. All sizes
// are in millimetres; fonts are the standard Helvetica of the PDF format.

const PAGE_WIDTH = 210
const PAGE_HEIGHT = 297
const MARGIN = 16
const CONTENT = PAGE_WIDTH - 2 * MARGIN
const BOTTOM = PAGE_HEIGHT - 20
const POINT = 0.3528
const INK = '#191919'
const MUTED = '#666666'
const RULE = '#c2c2c2'
const HAIRLINE = '#e7e7e7'

interface Column {
  title: string
  width: number
  align?: 'right'
}

type Row = string[] | { group: string }

// The standard fonts cover Latin-1 only.
function clean(content: string): string {
  return content.replace(/[   ]/g, ' ').replace(/[−–—]/g, '-')
}

function signedMs(value: number | null): string {
  if (value === null) return ''
  const rounded = Math.round(value)
  return `${rounded > 0 ? '+' : rounded < 0 ? '-' : ''}${formatMs(Math.abs(rounded))} ms`
}

function blend(hex: string, opacity: number): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16)
  const channel = (shift: number) => Math.round(255 + (((value >> shift) & 255) - 255) * opacity)
  return [channel(16), channel(8), channel(0)]
}

export async function createReportPdf(report: SessionReport, generatedAt = new Date()): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  let y = MARGIN

  const font = (size: number, bold = false, color = INK) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.setTextColor(color)
  }
  const leading = (size: number) => size * POINT * 1.34
  const wrap = (content: string, width: number) => doc.splitTextToSize(clean(content), width) as string[]
  const rule = (color: string, width: number) => {
    doc.setDrawColor(color)
    doc.setLineWidth(width)
    doc.line(MARGIN, y, MARGIN + CONTENT, y)
  }
  const ensure = (height: number) => {
    if (y + height <= BOTTOM) return false
    doc.addPage()
    y = MARGIN
    return true
  }

  const paragraph = (content: string, size = 9.3, bold = false, color = INK, gapAfter = 2) => {
    font(size, bold, color)
    for (const line of wrap(content, CONTENT)) {
      ensure(leading(size))
      y += leading(size)
      doc.text(line, MARGIN, y)
    }
    y += gapAfter
  }

  const heading = (content: string, keepWith = 12) => {
    ensure(12 + keepWith)
    y += 4.5
    font(11.5, true)
    y += leading(11.5)
    doc.text(clean(content), MARGIN, y)
    y += 1.8
    rule(RULE, 0.25)
    y += 1.6
  }

  const factGrid = (facts: ReportFact[], columns: number, valueSize: number, valueBold = false, labelFirst = false) => {
    const width = CONTENT / columns
    for (let start = 0; start < facts.length; start += columns) {
      const row = facts.slice(start, start + columns)
      font(7.4, false, MUTED)
      const labels = row.map((fact) => wrap(fact.label, width - 3))
      font(valueSize, valueBold)
      const values = row.map((fact) => wrap(fact.value, width - 3))
      const valueLines = Math.max(...values.map((lines) => lines.length))
      const labelLines = Math.max(...labels.map((lines) => lines.length))
      const height = valueLines * leading(valueSize) + labelLines * leading(7.4) + 2.6
      ensure(height)
      row.forEach((_, index) => {
        const x = MARGIN + index * width
        const labelTop = labelFirst ? y : y + valueLines * leading(valueSize)
        const valueTop = labelFirst ? y + labelLines * leading(7.4) : y
        font(valueSize, valueBold)
        values[index]!.forEach((line, lineIndex) => doc.text(line, x, valueTop + (lineIndex + 1) * leading(valueSize)))
        font(7.4, false, MUTED)
        labels[index]!.forEach((line, lineIndex) => doc.text(line, x, labelTop + (lineIndex + 1) * leading(7.4)))
      })
      y += height
    }
  }

  const table = (columns: Column[], rows: Row[], size = 8.4) => {
    const pad = 1.2
    const place = (lines: string[], column: Column, x: number, top: number, lineSize: number) => {
      lines.forEach((line, index) =>
        doc.text(
          line,
          column.align === 'right' ? x + column.width - pad : x + pad,
          top + (index + 1) * leading(lineSize),
          { align: column.align ?? 'left' },
        ),
      )
    }
    const header = () => {
      const headerSize = size - 0.8
      font(headerSize, true, MUTED)
      const titles = columns.map((column) => wrap(column.title, column.width - 2 * pad))
      const lines = Math.max(...titles.map((title) => title.length))
      let x = MARGIN
      columns.forEach((column, index) => {
        place(titles[index]!, column, x, y + (lines - titles[index]!.length) * leading(headerSize), headerSize)
        x += column.width
      })
      y += lines * leading(headerSize) + 1.6
      rule(RULE, 0.25)
    }
    ensure(18)
    header()
    for (const row of rows) {
      if (!Array.isArray(row)) {
        if (ensure(leading(size) + 10)) header()
        y += 1.6
        font(size, true)
        y += leading(size)
        doc.text(clean(row.group), MARGIN + pad, y)
        y += 1.4
        rule(HAIRLINE, 0.15)
        continue
      }
      font(size)
      const cells = row.map((cell, index) => wrap(cell, columns[index]!.width - 2 * pad))
      const height = Math.max(...cells.map((cell) => cell.length)) * leading(size) + 1.5
      if (ensure(height)) header()
      font(size)
      let x = MARGIN
      columns.forEach((column, index) => {
        place(cells[index]!, column, x, y, size)
        x += column.width
      })
      y += height
      rule(HAIRLINE, 0.15)
    }
    y += 2.5
  }

  const drawScene = (scene: Scene) => {
    const scale = CONTENT / scene.width
    const height = scene.height * scale
    ensure(height + 2)
    const px = (value: number) => MARGIN + value * scale
    const py = (value: number) => y + value * scale
    for (const shape of scene.shapes) {
      if (shape.kind === 'line') {
        doc.setDrawColor(shape.color)
        doc.setLineWidth(Math.max(shape.width * scale, 0.1))
        doc.line(px(shape.x1), py(shape.y1), px(shape.x2), py(shape.y2))
      } else if (shape.kind === 'rect') {
        doc.setFillColor(...blend(shape.color, shape.opacity))
        doc.rect(px(shape.x), py(shape.y), shape.w * scale, shape.h * scale, 'F')
      } else if (shape.kind === 'circle') {
        doc.setFillColor(...blend(shape.color, shape.opacity))
        doc.circle(px(shape.x), py(shape.y), shape.r * scale, 'F')
      } else if (shape.kind === 'cross') {
        const radius = shape.r * scale
        doc.setDrawColor(shape.color)
        doc.setLineWidth(shape.width * scale)
        doc.line(px(shape.x) - radius, py(shape.y) - radius, px(shape.x) + radius, py(shape.y) + radius)
        doc.line(px(shape.x) - radius, py(shape.y) + radius, px(shape.x) + radius, py(shape.y) - radius)
      } else {
        font((shape.size * scale) / POINT, shape.bold, shape.color)
        doc.text(clean(shape.text), px(shape.x), py(shape.y), {
          align: shape.anchor === 'middle' ? 'center' : shape.anchor === 'end' ? 'right' : 'left',
        })
      }
    }
    y += height + 2
  }

  font(15, true)
  y += leading(15)
  doc.text('Tarefa de interferência entre cor e figura', MARGIN, y)
  y += 1
  font(9.5, false, MUTED)
  y += leading(9.5)
  doc.text(clean(`Relatório individual da sessão. Protocolo ${report.version}.`), MARGIN, y)
  y += 4
  factGrid(report.facts, 2, 9.5, false, true)

  heading('Qualidade do registro')
  factGrid(report.qualityFacts, 5, 10.5, true)
  for (const warning of report.warnings) paragraph(`Atenção. ${warning}`, 9, false, INK, 1.2)

  heading('Leitura descritiva')
  for (const text of report.narrative) paragraph(text)

  heading('Índices de latência', 30)
  const contrastRows: Row[] = []
  let group = ''
  for (const contrast of report.contrasts) {
    if (contrast.group !== group) {
      group = contrast.group
      contrastRows.push({ group })
    }
    contrastRows.push([
      contrast.title,
      contrast.comparison,
      `${formatMs(contrast.laterMedianMs)} / ${formatMs(contrast.earlierMedianMs)}`,
      contrast.percent === null ? '' : `${signedMs(contrast.differenceMs)} (${formatSigned(contrast.percent, '%')})`,
      formatInterval(contrast),
      READING_LABELS[contrast.reading],
    ])
  }
  table(
    [
      { title: 'Índice', width: 38 },
      { title: 'Comparação', width: 38 },
      { title: 'Medianas (ms)', width: 24, align: 'right' },
      { title: 'Diferença', width: 29, align: 'right' },
      { title: 'IC 95% (%)', width: 27, align: 'right' },
      { title: 'Intervalo', width: 22 },
    ],
    contrastRows,
  )
  paragraph(
    'Medianas na ordem da comparação. A diferença em porcentagem vem das medianas do logaritmo da latência. O intervalo de 95% vem de reamostragem das tentativas corretas desta sessão.',
    8,
    false,
    MUTED,
  )

  if (report.errors.length > 0) {
    heading('Erros em tentativas incongruentes', 24)
    const share = (count: number, rate: number | null) => rate === null ? '' : `${count} (${formatDecimal(rate)}%)`
    // Files of protocol 2.0 had no background colour: the column is left out.
    table(
      [
        { title: 'Etapa', width: report.hasBackground ? 70 : 110 },
        { title: 'Tentativas incongruentes', width: 28, align: 'right' },
        { title: 'Erros pela outra dimensão', width: 40, align: 'right' },
        ...(report.hasBackground ? [{ title: 'Erros pelo fundo', width: 40, align: 'right' as const }] : []),
      ],
      report.errors.map((row) => [
        row.label,
        String(row.incongruent),
        share(row.distractorErrors, row.rate),
        ...(report.hasBackground ? [share(row.backgroundErrors, row.backgroundRate)] : []),
      ]),
    )
  }

  if (report.distribution) {
    heading('Latência por condição', (report.distribution.height * CONTENT) / report.distribution.width)
    drawScene(report.distribution)
  }
  if (report.sequence) {
    heading('Latência ao longo da sessão', (report.sequence.height * CONTENT) / report.sequence.width)
    drawScene(report.sequence)
  }

  heading('Resumo por condição', 30)
  table(
    [
      { title: 'Condição', width: report.hasBackground ? 46 : 58 },
      { title: 'Válidas', width: 12, align: 'right' },
      { title: 'Acertos', width: 12, align: 'right' },
      { title: 'Erros: outra dimensão', width: 16, align: 'right' },
      ...(report.hasBackground ? [{ title: 'Erros: fundo', width: 12, align: 'right' as const }] : []),
      { title: 'Outros erros', width: 12, align: 'right' },
      { title: 'Omissões', width: 15, align: 'right' },
      { title: 'Excluídas', width: 15, align: 'right' },
      { title: 'Mediana (ms)', width: 14, align: 'right' },
      { title: 'Quartis (ms)', width: 24, align: 'right' },
    ],
    report.cells.map((cell) => [
      cell.label,
      String(cell.eligible),
      String(cell.correct),
      String(cell.distractorErrors),
      ...(report.hasBackground ? [String(cell.backgroundErrors)] : []),
      String(cell.otherErrors),
      String(cell.omissions),
      String(cell.excluded),
      formatMs(cell.medianMs),
      cell.q1Ms === null ? '' : `${formatMs(cell.q1Ms)} a ${formatMs(cell.q3Ms)}`,
    ]),
    7.8,
  )

  heading('Como ler este relatório', 20)
  for (const item of report.guide) {
    ensure(12)
    paragraph(item.label, 9, true, INK, 0.2)
    paragraph(item.value, 9, false, INK, 1.8)
  }
  y += 1
  paragraph(report.caution, 9, true)

  const stamp = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(generatedAt)
  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    doc.setDrawColor(HAIRLINE)
    doc.setLineWidth(0.2)
    doc.line(MARGIN, PAGE_HEIGHT - 14, MARGIN + CONTENT, PAGE_HEIGHT - 14)
    font(7.4, false, MUTED)
    doc.text(clean(`Protocolo ${report.version}. Sessão ${report.sessionId}. Gerado em ${stamp}.`), MARGIN, PAGE_HEIGHT - 9.5)
    doc.text(`Página ${page} de ${pages}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 9.5, { align: 'right' })
  }
  return doc.output('blob')
}
