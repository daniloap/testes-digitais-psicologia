# Tarefas digitais de psicologia

Aplicativo Vue com a tarefa experimental de interferência entre cor e figura e o Teste do Palito do protótipo original.

## Tarefa de interferência entre cor e figura

A rota `#/stroop` implementa o protocolo de pesquisa em idosos, versão `2.0.0-pilot`. O modo **Aplicação por toque** usa código de participante, número de alocação, visita e código opcional do equipamento. O modo **Demonstração** aceita mouse ou teclado, atribui um código fictício e identifica os arquivos com `mode: "demo"`.

### Por que a versão com peças de roupa foi substituída

Nas versões 1.x a pessoa tocava a caixa da peça de roupa mostrada no centro. A cor nunca era resposta, e as cores das caixas eram sorteadas a cada tentativa, de modo que nenhuma cor ficava ligada a uma resposta. A tentativa "incongruente" era apenas uma caixa errada com a cor da peça. O paradigma de Stroop exige duas dimensões do mesmo estímulo que indiquem respostas diferentes do mesmo conjunto, com a pessoa respondendo a uma e contendo a outra (Stroop, 1935). A versão 2 cria essa disputa sem leitura:

- **Caixas bivalentes fixas.** Quatro caixas de resposta mantêm, durante toda a sessão, uma cor e uma figura próprias. O formato parte do Bivalent Shape Task (Esposito et al., 2013; Mueller & Esposito, 2014), ampliado para quatro caixas e para as duas regras.
- **Figuras sem sentido.** As roupas deram lugar a figuras de pixels sem nome, que servem de portador neutro da cor, como as formas abstratas das versões de Stroop para quem não lê (Prevor & Diamond, 2005).
- **Duas regras.** A pessoa responde ora à cor ("mesma cor"), ora à figura ("mesma figura"). Com formas sem sentido, a dimensão mais praticada é a que invade a outra (MacLeod & Dunbar, 1988), por isso a interferência é medida nos dois sentidos, com linha de base de cada dimensão.
- **Alternância.** Uma etapa final troca a regra dentro do bloco, a exemplo da parte de alternância do Teste dos Cinco Dígitos (Sedó, 2004).

### Estímulos

- **Cores das caixas:** dourado, azul, verde e vermelho, com luminosidade aproximadamente igual (CIELAB L* 57, D65). O cinza de mesma luminosidade é a cor neutra, que não pertence a nenhuma caixa.
- **Figuras:** cinco peças conexas de 12 pixels em grade 5 x 5, sem buracos e sem simetria. Quaisquer duas diferem em pelo menos 12 dos 25 pixels. As figuras `f1` a `f4` pertencem às caixas; `f0` é a figura neutra.
- **Estímulo central:** uma figura colorida. Na tentativa congruente, cor e figura pertencem à mesma caixa. Na incongruente, pertencem a caixas diferentes, e a caixa da dimensão ignorada é o distrator. Na neutra, a dimensão ignorada não pertence a nenhuma caixa (figura `f0` na regra da cor, cinza na regra da figura).

Luminosidade, forma das figuras e distância entre elas são conferidas por teste automatizado.

### Estrutura da sessão

A sessão inicial e o reteste têm a mesma estrutura. No reteste, use o mesmo código e o mesmo número de alocação: o aplicativo troca a lista A/B e mantém as caixas e a ordem das regras.

1. **Verificação das cores.** Oito comparações sem limite de tempo, cada cor duas vezes como amostra. Oito acertos liberam a tarefa. Com trocas, a tela informa os pares confundidos e o avaliador repete a verificação, continua ou encerra. A cor é dimensão de resposta nesta tarefa, portanto a verificação documenta um requisito da aplicação.
2. **Alvo simples.** 12 toques em um círculo, para a velocidade motora.
3. **Só as cores e só as figuras.** 16 tentativas cada. As caixas mostram apenas manchas de cor ou apenas figuras em cinza. São as linhas de base de cada dimensão.
4. **Regra da cor e regra da figura.** Para cada regra, treino de 8 tentativas com retorno de acerto e dois blocos de 30 tentativas: 12 congruentes, 12 incongruentes (cada par ordenado de alvo e distrator uma vez) e 6 neutras por bloco.
5. **Alternância.** Treino de 8 tentativas e bloco de 48, com a regra trocando a cada duas tentativas. O aviso da regra aparece acima do estímulo e já indica a regra seguinte durante o intervalo de 500 ms. Cada regra tem 12 tentativas congruentes e 12 incongruentes, divididas igualmente entre a primeira tentativa do par (troca) e a segunda (repetição).

Critérios de treino: sete acertos em oito nas regras simples e seis em oito na alternância, com uma repetição permitida. Sem o critério em uma regra, a sessão termina como `training-failed`. Sem o critério na alternância, só essa etapa é omitida, e a sessão termina como `completed` com o evento `switching-skipped`.

Em todos os blocos a caixa correta nunca se repete em tentativas seguidas, e a mesma condição não aparece três vezes seguidas nos blocos de uma regra.

### Contrabalanceamento

Aloque números sequenciais no estudo, conforme o protocolo. A cada 96 alocações, a lista inicial (A ou B) e a ordem das regras ficam igualmente distribuídas, cada figura e cada cor ocupam cada posição o mesmo número de vezes e cada figura divide a caixa com cada cor o mesmo número de vezes. O código, a alocação, a lista e a versão reproduzem as sequências. A mudança de versão altera as sequências.

### Aplicação

Use o tablet, o navegador, o brilho, a orientação e a distância definidos no protocolo. Durante a sessão o aplicativo pede ao navegador que mantenha a tela ligada. Janelas sem foco, mudanças de geometria e problemas detectáveis de quadro são sinalizados. Quando a sessão é pausada durante um estímulo, essa tentativa é registrada como inválida, e as próximas mantêm a ordem planejada.

A latência é estimada pelo relógio monotônico do navegador, com início agendado em um quadro de renderização e fim no primeiro contato aceito. O atraso entre quadros é salvo separadamente. A calibração física de ponta a ponta, a adequação da paleta, o limiar de quadro e a versão final devem ser verificados no tablet do estudo durante o piloto. O dimensionamento, a bateria comparadora (Victoria, Cinco Dígitos e medidas cognitivas) e a classificação clínica pertencem ao protocolo externo.

Pontos a examinar no piloto:

- **Assimetria entre as dimensões.** A comparação de cores tende a ser mais rápida que a de figuras. Quando a cor domina, a regra da figura é a condição análoga ao Stroop (responder à dimensão mais lenta e conter a mais rápida) e a regra da cor funciona como controle. As linhas de base mostram qual dimensão domina em cada pessoa, e o protocolo define o desfecho principal.
- **Precisão da interferência.** Cada regra tem 12 tentativas neutras, o que alarga o intervalo da interferência (incongruente frente a neutra). O piloto deve indicar se a proporção de neutras precisa aumentar.
- **Visão de cores.** Na visão típica, o par de cores mais próximo (dourado e vermelho) tem diferença CIEDE2000 de 26,8. Em simulação de deficiência completa (Machado et al., 2009), a diferença cai para 5,9 entre dourado e verde na protanopia, para 3,7 entre verde e vermelho na deuteranopia, e para 8,5 entre dourado e vermelho e 9,1 entre azul e verde na tritanopia. O critério de exclusão a partir da verificação das cores pertence ao protocolo.
- **Duração.** A sessão completa tem 236 tentativas, além da verificação das cores e das instruções. O tempo de aplicação em idosos ainda não foi medido.

## Registros e escore

A exportação JSON guarda a sessão completa (`schemaVersion` 3). A exportação CSV reúne eventos e tentativas em ordem cronológica (`row_type`, `sequence`). Filtre `row_type = trial` para analisar tentativas. As posições são 0 a 3, em ordem superior esquerda, superior direita, inferior esquerda e inferior direita. `color_by_position` e `figure_by_position` descrevem as caixas da sessão. Tempos de eventos, apresentação e resposta usam a mesma origem monotônica (`time_origin_utc_ms`) e são expressos em milissegundos.

Campos de cada tentativa:

- `trial_kind`: `simple`, `baseline`, `training`, `scored`, `switching-training` ou `switching`.
- `rule`: `color` ou `figure`, a dimensão que escolhe a caixa.
- `condition`: `simple`, `univalent`, `congruent`, `incongruent` ou `neutral`.
- `transition`: `start`, `switch` ou `repeat`, apenas na alternância.
- `sample_color` (cor da caixa ou `gray`) e `sample_figure` (`f0` a `f4`, ou `patch` para a mancha de cor).
- `target_position` e `distractor_position` (apenas nas incongruentes).
- `outcome`: `correct`, `distractor-error` (toque na caixa da dimensão ignorada), `other-error`, `omission`, `anticipation` ou `invalid`.

Apenas acertos tecnicamente válidos, com 150 a 8.000 ms, entram nas latências, e cada condição é resumida pela mediana. Os índices são diferenças entre as medianas do log da latência, expressas em porcentagem:

- **Interferência:** incongruente frente a neutra. É o custo de conter a dimensão ignorada e o índice mais próximo do efeito Stroop.
- **Facilitação:** neutra frente a congruente. Na tentativa congruente a amostra é idêntica à caixa correta, o que encurta a resposta.
- **Efeito total de congruência:** incongruente frente a congruente. Soma interferência e facilitação.
- **Linhas de base:** só cores frente ao alvo simples, e só figuras frente a só cores.
- **Custo de troca:** primeira tentativa de cada par na alternância (`switch`) frente à segunda (`repeat`), com as duas regras reunidas. A primeira tentativa do bloco (`start`) fica fora do cálculo.
- **Custo de mistura:** repetições da alternância frente às tentativas congruentes e incongruentes dos blocos de uma regra, que têm a mesma composição.

Cada índice exige um mínimo de acertos elegíveis: 16 nas condições congruente, incongruente, troca e repetição, 8 nas neutras e nas linhas de base, e 32 nos blocos de uma regra para o custo de mistura. Os erros pelo distrator são contados nas tentativas incongruentes, as únicas que mostram qual regra a pessoa aplicou.

### Relatório individual

Ao final da sessão, a tela apresenta o relatório, e o botão **Baixar relatório (PDF)** gera o arquivo no próprio aparelho. O relatório contém:

- identificação da sessão e condições de aplicação;
- qualidade do registro e avisos (tela pequena, sessão interrompida, trocas na verificação das cores, pausas, sinais técnicos e condição com menos de 80% de acertos);
- leitura descritiva dos resultados;
- índices de latência com intervalo de 95%;
- erros pelo distrator em tentativas incongruentes;
- gráficos da latência por condição e ao longo da sessão;
- resumo por condição e guia de leitura.

O intervalo de 95% vem de reamostragem das tentativas corretas de cada condição (bootstrap percentil, 5.000 reamostras). O gerador usa uma semente derivada da semente e do identificador da sessão, de modo que o mesmo registro produz sempre o mesmo intervalo. As tentativas de uma sessão não são independentes, portanto o intervalo é aproximado. Ele descreve a precisão da estimativa dentro da sessão e não equivale a uma norma.

O relatório é descritivo. A tarefa não tem normas nem estudos de precisão e de validade.

### Abrir uma sessão já exportada

Na tela inicial, **Abrir arquivo** lê um JSON ou CSV exportado por esta versão (`schemaVersion` 3), mostra o relatório e permite gerar o PDF. O arquivo é lido no aparelho, não é guardado e não é enviado a nenhum servidor.

Eventos além dos de bloco e de pausa: `color-check-started`, `color-check-response` (`reason` no formato `amostra>escolha`, `count` 1 para acerto), `color-check-completed`, `color-check-overridden`, `touch-outside-response-area` (toque no painel fora das caixas durante o estímulo), `training-passed`, `training-criterion-not-met`, `switching-skipped` e `session-ended` (com `reason: "page-unloaded"` nas sessões recuperadas).

### Proteção contra perda de dados

No modo de aplicação, a sessão é copiada para o armazenamento local do navegador (`localStorage`) a cada registro, fora do intervalo em que um estímulo está na tela. Ao recarregar ou fechar a página com registros não exportados, o navegador pede confirmação. Se a página for fechada mesmo assim, a tela inicial mostra a sessão anterior como interrompida, com exportação em JSON e CSV, e só libera nova aplicação depois da exportação ou do descarte. A cópia contém os mesmos dados pseudonimizados da exportação, fica apenas naquele navegador e é apagada no descarte ou no início da sessão seguinte. Sessões de demonstração não são copiadas.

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
