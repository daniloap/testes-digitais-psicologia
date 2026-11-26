# Tarefas digitais de psicologia

Aplicativo Vue com a tarefa experimental de controle de interferência e o Teste do Palito do protótipo original.

## Tarefa de interferência

A rota `#/stroop` implementa o protocolo de pesquisa em idosos. Toque na categoria da peça central e ignore a cor. O modo **Aplicação por toque** usa código de participante, número de alocação, visita e código opcional do equipamento. O modo **Demonstração** aceita mouse ou teclado, atribui um código fictício e identifica os arquivos com `mode: "demo"`.

- **Sessão inicial.** 12 alvos simples, 16 tentativas acromáticas, treino de 8 tentativas e 60 tentativas por cenário. Cada cenário tem 24 congruentes, 24 incongruentes e 12 neutras, divididas em dois blocos. Os dois cenários têm a mesma matriz de estímulos, os mesmos lugares de resposta e ordens de apresentação balanceadas.
- **Reteste.** Use o mesmo código e número de alocação. O aplicativo troca a lista A/B, mantém as posições das categorias e reaplica os blocos basais, o treino e o guarda-roupa.
- **Treino.** Sete acertos em oito habilitam os blocos pontuados. É permitida uma repetição documentada. Feedback de acerto só aparece no treino.
- **Contrabalanceamento.** Aloque números sequenciais no estudo, conforme o protocolo. A sequência de alocações equilibra lista inicial, ordem dos cenários e permutações de categorias. O código, a alocação, a lista e a versão reproduzem a sequência.
- **Aplicação.** Use o tablet, o navegador, o brilho, a orientação e a distância definidos no protocolo. Verifique a discriminação das cinco cores. Janelas sem foco, mudanças de geometria e problemas detectáveis de quadro são sinalizados. Quando a sessão é pausada durante um estímulo, essa tentativa é registrada como inválida. As próximas tentativas mantêm a ordem planejada.

A latência é estimada pelo relógio monotônico do navegador, com início agendado em um quadro de renderização e fim no primeiro contato aceito. O atraso entre quadros é salvo separadamente. A calibração física de ponta a ponta, a adequação da paleta, o limiar de quadro e a versão final devem ser verificados no tablet do estudo durante o piloto. O dimensionamento, a bateria comparadora (Victoria, Cinco Dígitos e medidas cognitivas) e a classificação clínica pertencem ao protocolo externo.

## Registros e escore

A exportação JSON mantém a estrutura original. A exportação CSV reúne eventos e tentativas em ordem cronológica (`row_type`, `sequence`). Filtre `row_type = trial` para analisar tentativas. As posições são 0 a 3, em ordem superior esquerda, superior direita, inferior esquerda e inferior direita. Tempos de eventos, apresentação e resposta usam a mesma origem monotônica (`time_origin_utc_ms`) e são expressos em milissegundos. A sequência de cores e categorias segue a ordem das posições.

`outcome` distingue acertos, erros pelo distrator de cor, outros erros, omissões, antecipações e invalidações. Apenas acertos tecnicamente válidos, com 150 a 8.000 ms, entram nas latências primárias. Respostas posteriores são excluídas da janela de resposta. O custo principal do guarda-roupa é a diferença entre as medianas do log da latência nas condições incongruente e congruente, exigindo 16 acertos elegíveis em cada uma. A tela converte esse valor em aumento percentual relativo.

A tarefa mantém registros em memória até a exportação manual, inclusive de sessões interrompidas. Identificadores pessoais, normas clínicas e interpretação diagnóstica ficam fora dessa rota. Guarde as exportações no ambiente autorizado e preserve o JSON original.

## Desenvolvimento e implantação

Use Node.js 20.19 ou mais recente em uma versão compatível com o projeto.

```sh
npm ci
npm run dev
npm run test:unit -- --run
npm run build
npm run preview
```

Para atualizar o GitHub Pages do repositório com acesso de escrita, gere a compilação e use `npm run deploy`. A base pública configurada é `/testes-digitais-psicologia/`.
