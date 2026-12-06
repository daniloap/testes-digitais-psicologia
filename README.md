# Tarefas digitais de psicologia

Aplicativo Vue com a tarefa experimental de interferência entre cor e figura e o Teste do Palito do protótipo original.

## Tarefa de interferência entre cor e figura

A rota `#/stroop` implementa o protocolo de pesquisa em idosos, versão `3.0.0-pilot`. O modo **Aplicação por toque** usa código de participante, número de alocação, visita e código opcional do equipamento. O modo **Demonstração** aceita mouse ou teclado, atribui um código fictício e identifica os arquivos com `mode: "demo"`.

### O que mudou da versão 2.0 para a 3.0

- **Cor de fundo na amostra.** A figura do centro pode aparecer sobre um fundo com a cor de uma das caixas. O fundo é sempre um atributo a ignorar.
- **Banco de 20 figuras.** As figuras ficaram mais simples (8 pixels em vez de 12). Cada sessão usa quatro nas caixas e as outras dezesseis nas tentativas neutras, e o reteste recebe outro conjunto.
- **24 tentativas neutras por regra**, em vez de 12, para estreitar o intervalo da interferência.
- **Aviso da regra em uma faixa larga** acima das caixas.
- **Sessões guardadas no aparelho**, com exportação conjunta, e envio opcional para uma planilha Google.

Os dados da versão 3.0 não são comparáveis com os da 2.0. Os arquivos da 2.0 ainda podem ser abertos para refazer o relatório.

### Por que a tarefa tem este formato

Nas versões 1.x a pessoa tocava a caixa da peça de roupa mostrada no centro. A cor nunca era resposta, e nenhuma cor ficava ligada a uma caixa. O paradigma de Stroop exige atributos do mesmo estímulo que indiquem respostas diferentes do mesmo conjunto, com a pessoa respondendo a um e contendo os outros (Stroop, 1935). A tarefa cria essa disputa sem leitura:

- **Caixas fixas com dois atributos.** Quatro caixas de resposta mantêm, durante toda a sessão, uma cor e uma figura próprias. O formato parte do Bivalent Shape Task (Esposito et al., 2013; Mueller & Esposito, 2014), ampliado para quatro caixas e para as duas regras.
- **Figuras sem sentido.** Figuras de pixels sem nome servem de portador neutro da cor, como as formas abstratas das versões de Stroop para quem não lê (Prevor & Diamond, 2005).
- **Duas regras.** A pessoa responde ora à cor da figura, ora ao desenho da figura. A dimensão mais praticada é a que invade a outra (MacLeod & Dunbar, 1988), por isso a interferência é medida nos dois sentidos, com linha de base de cada dimensão.
- **Cor de fundo.** Na primeira sessão piloto da versão 2.0, a figura sozinha não produziu interferência mensurável na regra da cor. O fundo colorido dá às duas regras um distrator de cor e mantém o mesmo tipo de estímulo nas duas, de modo que a amostra não denuncia a regra durante a alternância.
- **Alternância.** Uma etapa final troca a regra dentro do bloco, a exemplo da parte de alternância do Teste dos Cinco Dígitos (Sedó, 2004).

### Estímulos

- **Cores das caixas:** dourado, azul, verde e vermelho, com luminosidade aproximadamente igual (CIELAB L* 57, D65). O cinza de mesma luminosidade é a cor neutra, que não pertence a nenhuma caixa.
- **Figuras:** banco de 20 peças conexas de 8 pixels em grade 5 x 5, sem buracos, sem simetria e sem barra reta de 5 pixels. Nenhuma é rotação ou reflexo de outra. O banco tem cinco conjuntos de quatro (`f01` a `f04`, `f05` a `f08`, e assim por diante). Dentro de um conjunto, duas figuras têm no máximo 4 dos seus 8 pixels na mesma posição da grade.
- **Caixas:** fundo branco, com uma figura do conjunto da sessão em uma das quatro cores.
- **Amostra:** uma figura colorida, sobre fundo branco ou sobre fundo com a cor de uma caixa. Sobre fundo colorido a figura recebe um contorno branco, porque as cores têm a mesma luminosidade.

Cada tentativa de duas dimensões tem uma caixa correta (o alvo) e três atributos na amostra: o desenho, a cor da figura e a cor do fundo.

- **Congruente:** os três atributos pertencem ao alvo.
- **Neutra:** o que deve ser ignorado não pertence a nenhuma caixa, e o fundo é branco. Na regra da cor a figura vem das dezesseis fora das caixas. Na regra da figura a figura é cinza.
- **Incongruente:** os três atributos pertencem a três caixas diferentes. A outra dimensão da figura indica a caixa do distrator, e a cor do fundo indica uma terceira caixa.

Luminosidade, forma das figuras e distância entre elas são conferidas por teste automatizado.

### Estrutura da sessão

A sessão inicial e o reteste têm a mesma estrutura, com 260 tentativas.

1. **Verificação das cores.** Oito comparações sem limite de tempo, cada cor duas vezes como amostra. Oito acertos liberam a tarefa. Com trocas, a tela informa os pares confundidos e o avaliador repete a verificação, continua ou encerra.
2. **Alvo simples.** 12 toques em um círculo, para a velocidade do toque.
3. **Só as cores e só as figuras.** 16 tentativas cada. As caixas mostram apenas manchas de cor ou apenas figuras em cinza. São as linhas de base de cada dimensão.
4. **Regra da cor e regra da figura.** Para cada regra, treino de 8 tentativas com retorno de acerto (4 incongruentes, 2 congruentes e 2 neutras) e dois blocos de 36 tentativas, com 12 congruentes, 12 neutras e 12 incongruentes em cada bloco. Nos dois blocos somados, cada combinação de alvo, distrator e fundo aparece uma vez.
5. **Alternância.** Treino de 8 tentativas e bloco de 48, com a regra trocando a cada duas tentativas. A faixa acima das caixas mostra a regra e já indica a regra seguinte durante o intervalo de 500 ms. Cada regra tem 12 tentativas congruentes e 12 incongruentes, divididas igualmente entre a primeira tentativa do par (troca) e a segunda (repetição). Para cada alvo, cada uma das outras caixas é uma vez o distrator e uma vez o fundo.

Critérios de treino: sete acertos em oito nas regras simples e seis em oito na alternância, com uma repetição permitida. Sem o critério em uma regra, a sessão termina como `training-failed`. Sem o critério na alternância, só essa etapa é omitida, e a sessão termina como `completed` com o evento `switching-skipped`.

Em todos os blocos a caixa correta nunca se repete em tentativas seguidas, e a mesma condição não aparece três vezes seguidas nos blocos de uma regra.

### Contrabalanceamento

Aloque números sequenciais no estudo, conforme o protocolo. A cada 480 alocações ficam cruzados a lista inicial (A ou B), a ordem das regras, o conjunto de figuras e o arranjo das caixas: cada figura e cada cor ocupam cada posição o mesmo número de vezes, e cada figura divide a caixa com cada cor o mesmo número de vezes. No reteste, use o mesmo código e o mesmo número de alocação: o aplicativo troca a lista, usa o conjunto de figuras seguinte e mantém as cores das caixas e a ordem das regras. O código, a alocação, a lista e a versão reproduzem as sequências.

### Aplicação

Use o tablet, o navegador, o brilho, a orientação e a distância definidos no protocolo. Durante a sessão o aplicativo pede ao navegador que mantenha a tela ligada. Janelas sem foco, mudanças de geometria e problemas detectáveis de quadro são sinalizados. Quando a sessão é pausada durante um estímulo, essa tentativa é registrada como inválida, e as próximas mantêm a ordem planejada.

A latência é estimada pelo relógio monotônico do navegador, com início agendado em um quadro de renderização e fim no primeiro contato aceito. O atraso entre quadros é salvo separadamente. A calibração física de ponta a ponta, a adequação da paleta, o limiar de quadro e a versão final devem ser verificados no tablet do estudo durante o piloto. O dimensionamento, a bateria comparadora (Victoria, Cinco Dígitos e medidas cognitivas) e a classificação clínica pertencem ao protocolo externo.

Pontos a examinar no piloto:

- **Assimetria entre as dimensões.** A comparação de cores tende a ser mais rápida que a de figuras. As linhas de base mostram qual dimensão domina em cada pessoa, e o protocolo define qual interferência é o desfecho principal.
- **Cor de fundo.** Falta verificar em pessoas se o fundo produz interferência na regra da cor e se os idosos separam com facilidade a cor da figura da cor do fundo. Os erros pelo fundo são contados à parte para essa verificação.
- **Formato visual das condições.** Nas tentativas neutras o fundo é branco e a figura não tem contorno. Nas congruentes e nas incongruentes o fundo é colorido e a figura é vista pelo contorno branco. A interferência (incongruente frente a neutra) e a facilitação (neutra frente a congruente) incluem, portanto, o efeito da presença do fundo, além do conflito entre as caixas. O efeito total de congruência compara duas condições com fundo colorido. Na regra da figura, latência maior nas congruentes do que nas neutras indica custo do formato. A alternativa é dar às tentativas neutras um fundo cinza com contorno.
- **Figuras novas.** O banco foi escolhido por regras de forma e de distância, sem estudo de nomeabilidade ou de discriminação em pessoas.
- **Visão de cores.** Na visão típica, o par de cores mais próximo (dourado e vermelho) tem diferença CIEDE2000 de 26,8. Em simulação de deficiência completa (Machado et al., 2009), a diferença cai para 5,9 entre dourado e verde na protanopia, para 3,7 entre verde e vermelho na deuteranopia, e para 8,5 entre dourado e vermelho e 9,1 entre azul e verde na tritanopia. O critério de exclusão a partir da verificação das cores pertence ao protocolo. Com fundo colorido, figura e fundo de mesma luminosidade se distinguem só pelo matiz, e o contorno branco preserva a forma.
- **Duração.** A sessão completa tem 260 tentativas, além da verificação das cores e das instruções. O tempo de aplicação em idosos ainda não foi medido.

## Registros e escore

A exportação JSON guarda a sessão completa (`schemaVersion` 4). A exportação CSV reúne eventos e tentativas em ordem cronológica (`row_type`, `sequence`). Filtre `row_type = trial` para analisar tentativas. As posições são 0 a 3, em ordem superior esquerda, superior direita, inferior esquerda e inferior direita. `color_by_position` e `figure_by_position` descrevem as caixas da sessão. Tempos de eventos, apresentação e resposta usam a mesma origem monotônica (`time_origin_utc_ms`) e são expressos em milissegundos.

Campos de cada tentativa:

- `trial_kind`: `simple`, `baseline`, `training`, `scored`, `switching-training` ou `switching`.
- `rule`: `color` ou `figure`, a dimensão que escolhe a caixa.
- `condition`: `simple`, `univalent`, `congruent`, `incongruent` ou `neutral`.
- `transition`: `start`, `switch` ou `repeat`, apenas na alternância.
- `sample_color` (cor da caixa ou `gray`), `sample_figure` (`f01` a `f20`, ou `patch` para a mancha de cor) e `sample_background` (`white` ou a cor de uma caixa).
- `target_position`, `distractor_position` (caixa da outra dimensão da figura) e `background_position` (caixa da cor do fundo). As duas últimas só existem nas incongruentes.
- `outcome`: `correct`, `distractor-error`, `background-error`, `other-error`, `omission`, `anticipation` ou `invalid`.

A sessão registra também `figure_set` (1 a 5), o conjunto de figuras das caixas.

Apenas acertos tecnicamente válidos, com 150 a 8.000 ms, entram nas latências, e cada condição é resumida pela mediana. Os índices são diferenças entre as medianas do log da latência, expressas em porcentagem:

- **Interferência:** incongruente frente a neutra. É o custo de conter a dimensão ignorada e o índice mais próximo do efeito Stroop.
- **Facilitação:** neutra frente a congruente. Na tentativa congruente a amostra é idêntica à caixa correta, o que encurta a resposta.
- **Efeito total de congruência:** incongruente frente a congruente. Soma interferência e facilitação.
- **Linhas de base:** só cores frente ao alvo simples, e só figuras frente a só cores.
- **Custo de troca:** primeira tentativa de cada par na alternância (`switch`) frente à segunda (`repeat`), com as duas regras reunidas. A primeira tentativa do bloco (`start`) fica fora do cálculo.
- **Custo de mistura:** repetições da alternância frente às tentativas congruentes e incongruentes dos blocos de uma regra, que têm a mesma composição.

Cada índice exige um mínimo de acertos elegíveis: 16 nas condições congruente, incongruente, troca e repetição, 8 nas neutras e nas linhas de base, e 32 nos blocos de uma regra para o custo de mistura. Os erros são contados nas tentativas incongruentes, as únicas que mostram o que guiou a resposta: a outra dimensão da figura (`distractor-error`) ou a cor do fundo (`background-error`).

Eventos além dos de bloco e de pausa: `color-check-started`, `color-check-response` (`reason` no formato `amostra>escolha`, `count` 1 para acerto), `color-check-completed`, `color-check-overridden`, `touch-outside-response-area` (toque no painel fora das caixas durante o estímulo), `training-passed`, `training-criterion-not-met`, `switching-skipped` e `session-ended` (com `reason: "page-unloaded"` nas sessões recuperadas).

### Relatório individual

Ao final da sessão, a tela apresenta o relatório, e o botão **Baixar relatório (PDF)** gera o arquivo no próprio aparelho. O relatório contém:

- identificação da sessão e condições de aplicação;
- qualidade do registro e avisos (tela pequena, sessão interrompida, trocas na verificação das cores, pausas, sinais técnicos e condição com menos de 80% de acertos);
- leitura descritiva dos resultados;
- índices de latência com intervalo de 95%;
- erros em tentativas incongruentes, pela outra dimensão da figura e pela cor do fundo;
- gráficos da latência por condição e ao longo da sessão;
- resumo por condição e guia de leitura.

O intervalo de 95% vem de reamostragem das tentativas corretas de cada condição (bootstrap percentil, 5.000 reamostras). O gerador usa uma semente derivada da semente e do identificador da sessão, de modo que o mesmo registro produz sempre o mesmo intervalo. As tentativas de uma sessão não são independentes, portanto o intervalo é aproximado. Ele descreve a precisão da estimativa dentro da sessão e não equivale a uma norma.

O relatório é descritivo. A tarefa não tem normas nem estudos de precisão e de validade.

### Banco de dados de vários participantes

**No aparelho.** Cada sessão de aplicação concluída ou interrompida fica guardada no banco local do navegador (IndexedDB) e aparece na tela inicial, em **Sessões guardadas neste aparelho**. Dali saem dois arquivos com todas as sessões:

- **Tentativas (CSV):** uma linha por tentativa ou evento, com as mesmas colunas da exportação individual.
- **Resumo (CSV):** uma linha por sessão, com identificação, qualidade do registro, medianas por condição (`<condição>_median_ms`), índices com intervalo de 95% (`<índice>_pct`, `_ci_low_pct`, `_ci_high_pct`) e erros em tentativas incongruentes (`errors_<etapa>_other_dimension` e `errors_<etapa>_background`).

A lista também abre o relatório de cada sessão e permite apagar sessões. O navegador pode apagar o banco local (janela anônima, limpeza de dados do site ou longo período sem uso), portanto ele serve para reunir as sessões entre exportações e não substitui o arquivo do estudo. Sessões de demonstração não são guardadas.

**Planilha Google.** O site publicado envia as sessões para a planilha do estudo, por um script do Google Apps Script. A pasta `apps-script/` traz o script, a instalação, a capacidade e os cuidados de segurança. Um aparelho só envia depois que a chave do estudo é digitada na tela inicial, em **Chave do estudo**, e a chave é conferida com a planilha ao ser guardada. A sessão segue ao terminar. As sessões interrompidas ou feitas sem conexão ficam pendentes na lista e seguem pelo botão **Enviar pendentes**. A planilha recebe uma aba de sessões e uma de tentativas, e grava cada sessão uma vez só. O endereço do script fica em `src/config/research.ts`; com ele vazio, nada é enviado. Antes de usar com participantes, confirme que o protocolo aprovado permite guardar os registros pseudonimizados nesse serviço.

### Abrir uma sessão já exportada

Na tela inicial, **Abrir arquivo** lê um JSON ou CSV exportado pela tarefa (`schemaVersion` 4, ou 3 da versão 2.0), mostra o relatório e permite gerar o PDF. O arquivo é lido no aparelho, não é guardado e não é enviado a nenhum servidor.

### Proteção contra perda de dados

No modo de aplicação, a sessão em andamento é copiada para o armazenamento local do navegador (`localStorage`) a cada registro, fora do intervalo em que um estímulo está na tela. Ao recarregar ou fechar a página durante a sessão, o navegador pede confirmação. Se a página for fechada mesmo assim, a sessão é recuperada como interrompida e entra na lista de sessões guardadas na abertura seguinte. Quando o navegador não oferece o banco local, a tela inicial mostra a sessão interrompida com exportação em JSON e CSV e só libera nova aplicação depois da exportação ou do descarte.

Identificadores pessoais, normas clínicas e interpretação diagnóstica ficam fora dessa rota. Guarde as exportações no ambiente autorizado e preserve o JSON original.

## Referências

- Esposito, A. G., Baker-Ward, L., & Mueller, S. T. (2013). Interference suppression vs. response inhibition: An explanation for the absence of a bilingual advantage in preschoolers' Stroop task performance. *Cognitive Development, 28*(4), 354-363. https://doi.org/10.1016/j.cogdev.2013.09.002
- MacLeod, C. M., & Dunbar, K. (1988). Training and Stroop-like interference: Evidence for a continuum of automaticity. *Journal of Experimental Psychology: Learning, Memory, and Cognition, 14*(1), 126-135. https://doi.org/10.1037//0278-7393.14.1.126
- Machado, G. M., Oliveira, M. M., & Fernandes, L. A. F. (2009). A physiologically-based model for simulation of color vision deficiency. *IEEE Transactions on Visualization and Computer Graphics, 15*(6), 1291-1298. https://doi.org/10.1109/TVCG.2009.113
- Mueller, S. T., & Esposito, A. G. (2014). Computerized testing software for assessing interference suppression in children and adults: The Bivalent Shape Task (BST). *Journal of Open Research Software, 2*(1), e3. https://doi.org/10.5334/jors.ak
- Prevor, M. B., & Diamond, A. (2005). Color-object interference in young children: A Stroop effect in children 3½-6½ years old. *Cognitive Development, 20*(2), 256-278. https://doi.org/10.1016/j.cogdev.2005.04.001
- Sedó, M. A. (2004). Test de las cinco cifras: una alternativa multilingüe y no lectora al test de Stroop. *Revista de Neurología, 38*(9), 824-828. PMID 15152349.
- Stroop, J. R. (1935). Studies of interference in serial verbal reactions. *Journal of Experimental Psychology, 18*(6), 643-662. https://doi.org/10.1037/h0054651

## Desenvolvimento e implantação

Use Node.js 20.19 ou mais recente em uma versão compatível com o projeto.

```sh
npm ci
npm run dev
npm run test:unit -- --run
npm run build
npm run preview
```

Para atualizar o GitHub Pages do repositório com acesso de escrita, gere a compilação e use `npm run deploy`, que envia a pasta `dist` para o ramo `gh-pages`. A base pública configurada é `/testes-digitais-psicologia/`.
