# Tarefas digitais de psicologia

Aplicativo Vue com a tarefa experimental de controle de interferência e o Teste do Palito do protótipo original.

## Tarefa de interferência

A rota `#/stroop` implementa o protocolo de pesquisa em idosos, versão `1.1.0-pilot`. Toque na categoria da peça central e ignore a cor. O modo **Aplicação por toque** usa código de participante, número de alocação, visita e código opcional do equipamento. O modo **Demonstração** aceita mouse ou teclado, atribui um código fictício e identifica os arquivos com `mode: "demo"`.

- **Verificação das cores.** Toda sessão começa com dez comparações sem limite de tempo: cada uma das cinco cores aparece duas vezes como amostra, com as cinco cores como alternativas. Dez acertos liberam a tarefa. Com trocas, a tela informa os pares confundidos e o avaliador repete a verificação, continua ou encerra. Cada escolha, cada verificação e a decisão do avaliador ficam nos registros.
- **Sessão inicial.** 12 alvos simples, 16 tentativas acromáticas, treino de 8 tentativas e 60 tentativas por cenário. Cada cenário tem 24 congruentes, 24 incongruentes e 12 neutras, divididas em dois blocos. Os dois cenários têm a mesma matriz de estímulos, os mesmos lugares de resposta e ordens de apresentação balanceadas.
- **Reteste.** Use o mesmo código e número de alocação. O aplicativo troca a lista A/B, mantém as posições das categorias e reaplica a verificação das cores, os blocos basais, o treino e o guarda-roupa.
- **Treino.** Sete acertos em oito habilitam os blocos pontuados. É permitida uma repetição documentada. Feedback de acerto só aparece no treino.
- **Contrabalanceamento.** Aloque números sequenciais no estudo, conforme o protocolo. A sequência de alocações equilibra lista inicial, ordem dos cenários e permutações de categorias. O código, a alocação, a lista e a versão reproduzem a sequência. A mudança de versão altera as sequências, por isso dados de versões diferentes devem ser analisados com a versão registrada.
- **Aplicação.** Use o tablet, o navegador, o brilho, a orientação e a distância definidos no protocolo. Durante a sessão o aplicativo pede ao navegador que mantenha a tela ligada. Janelas sem foco, mudanças de geometria e problemas detectáveis de quadro são sinalizados. Quando a sessão é pausada durante um estímulo, essa tentativa é registrada como inválida. As próximas tentativas mantêm a ordem planejada.

A latência é estimada pelo relógio monotônico do navegador, com início agendado em um quadro de renderização e fim no primeiro contato aceito. O atraso entre quadros é salvo separadamente. A calibração física de ponta a ponta, a adequação da paleta, o limiar de quadro e a versão final devem ser verificados no tablet do estudo durante o piloto. O dimensionamento, a bateria comparadora (Victoria, Cinco Dígitos e medidas cognitivas) e a classificação clínica pertencem ao protocolo externo.

### Paleta

As cinco cores têm luminosidade aproximadamente igual (CIELAB L* 57, D65), conferida por teste automatizado, de modo que o matiz é a única pista. A consequência é que pessoas com deficiência de visão de cores perdem parte da manipulação. Na visão típica, o par mais próximo (azul e roxo) tem diferença CIEDE2000 de 24,1. Em simulação de deficiência completa (Machado et al., 2009), a diferença cai para 3,0 entre azul e roxo na protanopia, para 3,7 entre verde e vermelho e 4,2 entre azul e roxo na deuteranopia, e para 8,5 entre dourado e vermelho e 9,1 entre azul e verde na tritanopia. A verificação das cores documenta essa condição em cada sessão. O critério de exclusão ou de análise em separado pertence ao protocolo.

## Registros e escore

A exportação JSON guarda a sessão completa (`schemaVersion` 2). A exportação CSV reúne eventos e tentativas em ordem cronológica (`row_type`, `sequence`). Filtre `row_type = trial` para analisar tentativas. As posições são 0 a 3, em ordem superior esquerda, superior direita, inferior esquerda e inferior direita. Tempos de eventos, apresentação e resposta usam a mesma origem monotônica (`time_origin_utc_ms`) e são expressos em milissegundos. A sequência de cores e categorias segue a ordem das posições.

`outcome` distingue acertos, erros pelo distrator de cor, outros erros, omissões, antecipações e invalidações. Apenas acertos tecnicamente válidos, com 150 a 8.000 ms, entram nas latências primárias. Respostas posteriores são excluídas da janela de resposta. O custo principal do guarda-roupa é a diferença entre as medianas do log da latência nas condições incongruente e congruente, exigindo 16 acertos elegíveis em cada uma. A tela converte esse valor em aumento percentual relativo.

Campos acrescentados na versão 1.1.0-pilot:

- `colorCheck` no JSON e as colunas `color_check_passed`, `color_check_correct`, `color_check_total`, `color_check_attempts`, `color_check_overridden` e `color_check_confusions` no CSV, com o resultado da última verificação das cores.
- Eventos `color-check-started`, `color-check-response` (`reason` no formato `amostra>escolha`, `count` 1 para acerto), `color-check-completed` e `color-check-overridden`.
- Evento `touch-outside-response-area`, com o identificador da tentativa, quando um toque no painel não atinge nenhuma área de resposta durante o estímulo. A tentativa continua, e a análise pode localizar latências afetadas por toques perdidos.
- Evento `session-ended` com `reason: "page-unloaded"` nas sessões recuperadas da cópia de segurança.

A tela final traz um resumo por condição (tentativas válidas, acertos, erros, omissões, exclusões e mediana da latência), destinado à conferência da aplicação pelo avaliador.

### Proteção contra perda de dados

No modo de aplicação, a sessão é copiada para o armazenamento local do navegador (`localStorage`) a cada registro, fora do intervalo em que um estímulo está na tela. Ao recarregar ou fechar a página com registros não exportados, o navegador pede confirmação. Se a página for fechada mesmo assim, a tela inicial mostra a sessão anterior como interrompida, com exportação em JSON e CSV, e só libera nova aplicação depois da exportação ou do descarte. A cópia contém os mesmos dados pseudonimizados da exportação, fica apenas naquele navegador e é apagada no descarte ou no início da sessão seguinte. Sessões de demonstração não são copiadas.

Identificadores pessoais, normas clínicas e interpretação diagnóstica ficam fora dessa rota. Guarde as exportações no ambiente autorizado e preserve o JSON original.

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
