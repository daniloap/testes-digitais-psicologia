// Test helper: runs apps-script/Codigo.gs outside Google, against a spreadsheet kept in
// memory. The fake is strict where the real service is: ranges outside the grid fail, a
// sheet cannot lose all its free rows, and values are read the way a cell reads typed text.

export type FakeCell = string | number | boolean | Date | { formula: string }

export interface FakeOptions {
  /** A spreadsheet that would keep the apostrophe as part of the text. */
  literalApostrophe?: boolean
}

// What a cell does with typed text: an apostrophe keeps it as text, an equals sign starts
// a formula, and text that looks like a number or a date is converted.
function entered(value: unknown, options: FakeOptions): FakeCell {
  if (typeof value !== 'string') return value as FakeCell
  if (value.startsWith("'") && !options.literalApostrophe) return value.slice(1)
  if (value.startsWith('=')) return { formula: value }
  if (value !== '' && !Number.isNaN(Number(value))) return Number(value)
  if (/^\d{4}-\d{2}-\d{2}/.test(value) || /^[A-Za-z]{3}-\d{1,2}$/.test(value)) return new Date(0)
  return value
}

export class FakeSheet {
  rows: FakeCell[][]
  frozen = 0
  /** Number of calls of appendRow that must fail before the next one works. */
  failingAppends = 0

  constructor(
    public name: string,
    private options: FakeOptions = {},
    maxRows = 1000,
    maxColumns = 26,
  ) {
    this.rows = Array.from({ length: maxRows }, () => Array<FakeCell>(maxColumns).fill(''))
  }

  getName() { return this.name }
  getMaxRows() { return this.rows.length }
  getMaxColumns() { return this.rows[0]!.length }

  getLastRow() {
    for (let row = this.rows.length - 1; row >= 0; row -= 1) {
      if (this.rows[row]!.some((value) => value !== '')) return row + 1
    }
    return 0
  }

  getLastColumn() {
    let last = 0
    for (const row of this.rows) {
      for (let column = row.length - 1; column >= last; column -= 1) {
        if (row[column] !== '') { last = column + 1; break }
      }
    }
    return last
  }

  insertRowsAfter(after: number, count: number) {
    if (after < 1 || after > this.rows.length || count < 1) throw new Error('insertRowsAfter: fora da grade')
    const width = this.getMaxColumns()
    this.rows.splice(after, 0, ...Array.from({ length: count }, () => Array<FakeCell>(width).fill('')))
  }

  insertColumnsAfter(after: number, count: number) {
    if (after < 1 || after > this.getMaxColumns() || count < 1) throw new Error('insertColumnsAfter: fora da grade')
    for (const row of this.rows) row.splice(after, 0, ...Array<FakeCell>(count).fill(''))
  }

  deleteColumns(start: number, count: number) {
    if (start < 1 || count < 1 || start + count - 1 > this.getMaxColumns()) throw new Error('deleteColumns: fora da grade')
    if (count >= this.getMaxColumns()) throw new Error('deleteColumns: a aba não pode ficar sem colunas')
    for (const row of this.rows) row.splice(start - 1, count)
  }

  deleteRows(start: number, count: number) {
    if (start < 1 || count < 1 || start + count - 1 > this.rows.length) throw new Error('deleteRows: fora da grade')
    if (start <= this.frozen) throw new Error('deleteRows: linha congelada')
    if (count >= this.rows.length - this.frozen) throw new Error('deleteRows: não é possível apagar todas as linhas não congeladas')
    this.rows.splice(start - 1, count)
  }

  setFrozenRows(count: number) {
    if (count >= this.rows.length) throw new Error('setFrozenRows: não é possível congelar todas as linhas')
    this.frozen = count
  }

  appendRow(values: unknown[]) {
    if (this.failingAppends > 0) {
      this.failingAppends -= 1
      throw new Error('Exception: Service Spreadsheets failed while accessing document')
    }
    if (values.length > this.getMaxColumns()) throw new Error('appendRow: mais valores que colunas')
    const row = this.getLastRow()
    if (row === this.rows.length) this.insertRowsAfter(row, 1)
    values.forEach((value, column) => { this.rows[row]![column] = entered(value, this.options) })
  }

  getRange(row: number, column: number, numRows = 1, numColumns = 1) {
    if (
      !Number.isInteger(row) || !Number.isInteger(column) || !Number.isInteger(numRows) || !Number.isInteger(numColumns) ||
      row < 1 || column < 1 || numRows < 1 || numColumns < 1 ||
      row + numRows - 1 > this.rows.length || column + numColumns - 1 > this.getMaxColumns()
    ) {
      throw new Error(`getRange(${row}, ${column}, ${numRows}, ${numColumns}): fora da grade de ${this.rows.length} x ${this.getMaxColumns()}`)
    }
    const cells = () => this.rows.slice(row - 1, row - 1 + numRows).map((line) => line.slice(column - 1, column - 1 + numColumns))
    const range = {
      getValues: cells,
      getValue: () => cells()[0]![0]!,
      setValues: (values: unknown[][]) => {
        if (values.length !== numRows || values.some((line) => line.length !== numColumns)) {
          throw new Error('setValues: o número de linhas ou de colunas não corresponde ao intervalo')
        }
        values.forEach((line, i) => line.forEach((value, j) => { this.rows[row - 1 + i]![column - 1 + j] = entered(value, this.options) }))
        return range
      },
      clearContent: () => {
        for (let i = 0; i < numRows; i += 1) for (let j = 0; j < numColumns; j += 1) this.rows[row - 1 + i]![column - 1 + j] = ''
        return range
      },
      setFontWeight: () => range,
    }
    return range
  }

  /** Rows with content, without the header. */
  data(): FakeCell[][] {
    return this.rows.slice(1, this.getLastRow())
  }
}

export class FakeSpreadsheet {
  sheets: FakeSheet[]

  constructor(private options: FakeOptions = {}) {
    this.sheets = [new FakeSheet('leia-me', options)]
  }

  getSheets() { return [...this.sheets] }
  getNumSheets() { return this.sheets.length }
  getSheetByName(name: string) { return this.sheets.find((sheet) => sheet.name === name) ?? null }
  names() { return this.sheets.map((sheet) => sheet.name) }

  insertSheet(name: string, index: number = this.sheets.length) {
    if (this.getSheetByName(name)) throw new Error(`insertSheet: já existe a aba ${name}`)
    const sheet = new FakeSheet(name, this.options)
    this.sheets.splice(index, 0, sheet)
    return sheet
  }

  deleteSheet(sheet: FakeSheet) {
    if (this.sheets.length === 1) throw new Error('deleteSheet: a planilha não pode ficar sem abas')
    this.sheets = this.sheets.filter((entry) => entry !== sheet)
  }
}

export interface ScriptAnswer {
  ok: boolean
  error?: string
  duplicate?: boolean
  checked?: boolean
  stored?: number
  service?: string
}

export interface InstalledScript {
  spreadsheet: FakeSpreadsheet
  logs: string[]
  alerts: string[]
  menu: Array<[label: string, handler: string]>
  /** The key kept in the properties of the script. */
  key(): string | null
  get(): ScriptAnswer
  /** One request to the web app: the body travels as text, as it does over the network. */
  post(body: unknown): ScriptAnswer
  run(name: 'onOpen' | 'configurar' | 'trocarChave' | 'mostrarChave' | 'testarInstalacao' | 'testarPeloMenu'): unknown
}

function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16))
}

/** Loads the script with the services it uses replaced by the fakes above. */
export function installScript(source: string, options: FakeOptions = {}): InstalledScript {
  const spreadsheet = new FakeSpreadsheet(options)
  const properties = new Map<string, string>()
  const logs: string[] = []
  const alerts: string[] = []
  const menu: Array<[string, string]> = []
  let locked = false
  const services = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => spreadsheet,
      getUi: () => ({
        alert: (message: string) => { alerts.push(String(message)) },
        createMenu: () => {
          const builder = {
            addItem: (label: string, handler: string) => { menu.push([label, handler]); return builder },
            addToUi: () => undefined,
          }
          return builder
        },
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (name: string) => properties.get(name) ?? null,
        setProperty: (name: string, value: string) => { properties.set(name, value) },
        deleteProperty: (name: string) => { properties.delete(name) },
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {
          if (locked) throw new Error('trava ocupada')
          locked = true
        },
        releaseLock: () => { locked = false },
      }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text: string) => {
        const output = { text, setMimeType: () => output }
        return output
      },
    },
    Utilities: { getUuid: uuid },
    Logger: { log: (message: unknown) => { logs.push(String(message)) } },
  }
  const names = ['doGet', 'doPost', 'onOpen', 'configurar', 'trocarChave', 'mostrarChave', 'testarInstalacao', 'testarPeloMenu']
  // The script is plain JavaScript written for the Apps Script runtime, with its services
  // as globals: here they come in as parameters.
  const load = new Function(...Object.keys(services), `${source}\nreturn { ${names.join(', ')} }`)
  const script = load(...Object.values(services)) as Record<string, (argument?: unknown) => unknown>
  const answer = (output: unknown) => JSON.parse((output as { text: string }).text) as ScriptAnswer
  return {
    spreadsheet,
    logs,
    alerts,
    menu,
    key: () => properties.get('CHAVE_DO_ESTUDO') ?? null,
    get: () => answer(script.doGet!()),
    post: (body) => {
      const result = answer(script.doPost!({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }))
      if (locked) throw new Error('o script terminou sem liberar a trava')
      return result
    },
    run: (name) => script[name]!(),
  }
}
