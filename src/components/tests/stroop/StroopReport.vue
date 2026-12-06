<script setup lang="ts">
import { computed } from 'vue'
import ReportScene from './ReportScene.vue'
import {
  READING_LABELS,
  formatDecimal,
  formatInterval,
  formatMs,
  formatSigned,
  type ReportContrast,
  type SessionReport,
} from '@/utils/stroopReport'

const props = defineProps<{ report: SessionReport }>()

const contrastGroups = computed(() => {
  const groups: Array<{ name: string; rows: ReportContrast[] }> = []
  for (const contrast of props.report.contrasts) {
    const last = groups[groups.length - 1]
    if (last?.name === contrast.group) last.rows.push(contrast)
    else groups.push({ name: contrast.group, rows: [contrast] })
  }
  return groups
})
</script>

<template>
  <div class="report">
    <dl class="facts">
      <div v-for="fact in report.facts" :key="fact.label">
        <dt>{{ fact.label }}</dt>
        <dd>{{ fact.value }}</dd>
      </div>
    </dl>

    <h2>Qualidade do registro</h2>
    <dl class="counts">
      <div v-for="fact in report.qualityFacts" :key="fact.label">
        <dd>{{ fact.value }}</dd>
        <dt>{{ fact.label }}</dt>
      </div>
    </dl>
    <ul v-if="report.warnings.length" class="warnings">
      <li v-for="warning in report.warnings" :key="warning">{{ warning }}</li>
    </ul>

    <h2>Leitura descritiva</h2>
    <p v-for="paragraph in report.narrative" :key="paragraph" class="reading">{{ paragraph }}</p>

    <template v-if="contrastGroups.length">
      <h2>Índices de latência</h2>
      <div class="scroll">
        <table class="contrasts">
          <thead>
            <tr>
              <th scope="col">Índice</th>
              <th scope="col" class="wide-only">Medianas (ms)</th>
              <th scope="col">Diferença</th>
              <th scope="col">IC 95% (%)</th>
              <th scope="col" class="wide-only">Intervalo</th>
            </tr>
          </thead>
          <tbody v-for="group in contrastGroups" :key="group.name">
            <tr class="group"><th scope="colgroup" colspan="5">{{ group.name }}</th></tr>
            <tr v-for="contrast in group.rows" :key="contrast.id" :data-contrast="contrast.id">
              <th scope="row">{{ contrast.title }}<small>{{ contrast.comparison }}</small></th>
              <td class="wide-only">{{ formatMs(contrast.laterMedianMs) }} / {{ formatMs(contrast.earlierMedianMs) }}</td>
              <td>{{ formatSigned(contrast.percent, '%') }}</td>
              <td>{{ contrast.reading === 'insufficient' ? READING_LABELS.insufficient : formatInterval(contrast) }}</td>
              <td class="wide-only">{{ READING_LABELS[contrast.reading] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="note">Medianas na ordem da comparação. A diferença em porcentagem vem das medianas do logaritmo da latência. O intervalo de 95% vem de reamostragem das tentativas corretas desta sessão.</p>
    </template>

    <template v-if="report.errors.length">
      <h2>Erros em tentativas incongruentes</h2>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Etapa</th>
              <th scope="col">Tentativas</th>
              <th scope="col">Pela outra dimensão</th>
              <th v-if="report.hasBackground" scope="col">Pelo fundo</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in report.errors" :key="row.key" :data-errors="row.key">
              <th scope="row">{{ row.label }}</th>
              <td>{{ row.incongruent }}</td>
              <td>{{ row.distractorErrors }} ({{ formatDecimal(row.rate) }}%)</td>
              <td v-if="report.hasBackground">{{ row.backgroundErrors }} ({{ formatDecimal(row.backgroundRate) }}%)</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <template v-if="report.distribution">
      <h2>Latência por condição</h2>
      <div class="scroll figure"><ReportScene :scene="report.distribution" /></div>
    </template>
    <template v-if="report.sequence">
      <h2>Latência ao longo da sessão</h2>
      <div class="scroll figure"><ReportScene :scene="report.sequence" /></div>
    </template>

    <details v-if="report.cells.length">
      <summary>Resumo por condição</summary>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Condição</th>
              <th scope="col">Válidas</th>
              <th scope="col">Acertos</th>
              <th scope="col">Erros pela outra dimensão</th>
              <th v-if="report.hasBackground" scope="col">Erros pelo fundo</th>
              <th scope="col">Outros erros</th>
              <th scope="col">Omissões</th>
              <th scope="col">Excluídas</th>
              <th scope="col">Mediana (ms)</th>
              <th scope="col">Quartis (ms)</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="cell in report.cells" :key="cell.key" :data-cell="cell.key">
              <th scope="row">{{ cell.label }}</th>
              <td>{{ cell.eligible }}</td>
              <td>{{ cell.correct }}</td>
              <td>{{ cell.distractorErrors }}</td>
              <td v-if="report.hasBackground">{{ cell.backgroundErrors }}</td>
              <td>{{ cell.otherErrors }}</td>
              <td>{{ cell.omissions }}</td>
              <td>{{ cell.excluded }}</td>
              <td>{{ formatMs(cell.medianMs) }}</td>
              <td>{{ cell.q1Ms === null ? '' : `${formatMs(cell.q1Ms)} a ${formatMs(cell.q3Ms)}` }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>

    <details>
      <summary>Como ler este relatório</summary>
      <dl class="guide">
        <template v-for="item in report.guide" :key="item.label">
          <dt>{{ item.label }}</dt>
          <dd>{{ item.value }}</dd>
        </template>
      </dl>
    </details>

    <p class="caution">{{ report.caution }}</p>
  </div>
</template>

<style scoped>
.report { margin-top: 24px; color: var(--text); }
h2 { color: var(--text); font-size: 1.06rem; letter-spacing: -.01em; margin: 30px 0 12px; text-align: left; }
dl, dd { margin: 0; }
.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px 24px; }
.facts dt, .counts dt { color: var(--muted); font-size: .8rem; line-height: 1.35; }
.facts dd { font-weight: 600; line-height: 1.4; margin-top: 2px; overflow-wrap: anywhere; }
.counts { display: grid; grid-template-columns: repeat(auto-fit, minmax(128px, 1fr)); gap: 14px 18px; }
.counts dd { font-size: 1.12rem; font-weight: 700; line-height: 1.25; }
.warnings {
  margin: 18px 0 0;
  padding: 12px 16px 12px 32px;
  border: 1px solid #d5b678;
  border-radius: 10px;
  background: #fdf8ec;
  font-size: .92rem;
  line-height: 1.5;
}
.warnings li + li { margin-top: 6px; }
.reading { line-height: 1.6; margin: 0 0 10px; }
.scroll { overflow-x: auto; }
.figure { border: 1px solid var(--stroke); border-radius: 12px; background: #fff; padding: 8px; }
table { width: 100%; border-collapse: collapse; font-size: .88rem; font-variant-numeric: tabular-nums; }
th, td { padding: 7px 8px; border-bottom: 1px solid var(--stroke); text-align: right; vertical-align: top; white-space: nowrap; }
th:first-child { text-align: left; padding-left: 0; white-space: normal; min-width: 150px; }
td:last-child, th:last-child { padding-right: 0; }
thead th { color: var(--muted); font-size: .78rem; font-weight: 700; line-height: 1.25; vertical-align: bottom; white-space: normal; }
tbody th { font-weight: 600; }
.group th { padding-top: 16px; font-weight: 750; }
th small { display: block; color: var(--muted); font-size: .8rem; font-weight: 400; }
.note { color: var(--muted); font-size: .85rem; line-height: 1.5; margin: 10px 0 0; }
details { margin-top: 20px; }
summary { cursor: pointer; font-weight: 650; }
details .scroll { margin-top: 10px; }
.guide dt { font-weight: 650; margin-top: 14px; }
.guide dd { line-height: 1.55; margin-top: 3px; }
.caution { font-weight: 600; line-height: 1.5; margin: 24px 0 0; }

@media (max-width: 560px) {
  .wide-only { display: none; }
  table { font-size: .84rem; }
  th, td { padding: 6px 5px; }
  th:first-child { min-width: 104px; }
}
</style>
