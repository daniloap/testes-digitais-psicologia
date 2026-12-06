# Planilha do estudo (Google Apps Script)

Este script recebe as sessões da Tarefa de interferência entre cor e figura em uma planilha Google. O envio é opcional: sem ele, as sessões ficam guardadas em cada aparelho e saem pelas exportações.

Antes de usar com participantes, confirme que o protocolo de pesquisa aprovado permite guardar os registros pseudonimizados no Google Drive da conta escolhida.

## Instalação

1. Crie uma planilha Google na conta do estudo.
2. Na planilha, abra **Extensões > Apps Script**, apague o conteúdo do arquivo `Código.gs` e cole o conteúdo de `Codigo.gs` desta pasta. Salve.
3. No editor, escolha a função `configurar` e clique em **Executar**. O Google pede a autorização da conta na primeira vez. O script pede acesso apenas à planilha em que está instalado. A execução cria a chave do estudo, sem mostrar o valor no registro de execução.
4. Execute a função `testarInstalacao`. Ela grava uma sessão de teste em abas próprias, repete o envio, confere os valores lidos e apaga as abas de teste. O registro deve terminar com "Gravação conferida".
5. Clique em **Implantar > Nova implantação**, tipo **App da Web**, com **Executar como: eu** e **Quem pode acessar: qualquer pessoa**. Copie o endereço do app da Web (termina em `/exec`).
6. No repositório, coloque esse endereço em `src/config/research.ts` (`UPLOAD_ENDPOINT`), gere a compilação e publique.
7. Recarregue a planilha e abra o menu **Estudo > Mostrar chave do estudo**. Em cada aparelho, na tela inicial da tarefa, digite a chave em **Chave do estudo** e toque em **Guardar chave**. O aparelho confere a chave com a planilha antes de guardá-la.

Depois de mudar o script, publique uma nova versão em **Implantar > Gerenciar implantações**, sem criar outra implantação, para manter o mesmo endereço.

## O que a planilha recebe

- Aba `sessoes_e4`: uma linha por sessão, com identificação, qualidade do registro, medianas por condição, índices com intervalo de 95% e erros. A última coluna (`received_at`) traz a data e a hora do recebimento, no fuso horário da planilha.
- Aba `tentativas_e4`: uma linha por tentativa ou evento, com as mesmas colunas do CSV exportado pela tarefa.

O número depois de `_e` é a versão dos registros. Uma sessão recebida duas vezes é gravada uma vez só. Se um envio para no meio, o aparelho envia de novo e as linhas que sobraram daquela sessão saem antes da nova gravação.

Todo texto entra como texto: um código de participante parecido com data ou número não é convertido pela planilha.

Não edite as abas que o script preenche e não acrescente colunas a elas. Se o cabeçalho de uma aba muda, o script passa a gravar em uma aba nova (`sessoes_e4_2`, por exemplo). Use outra aba para anotações.

## Capacidade

O Google aceita até 10 milhões de células por planilha. Uma sessão completa ocupa cerca de 18,5 mil células, o que dá perto de 500 sessões. Perto do limite o script recusa novos envios, os aparelhos informam que a planilha está cheia e as sessões continuam guardadas neles. Nesse caso, instale o script em outra planilha e troque o endereço no site.

## Segurança

- O endereço do app da Web fica público no código do site. Por isso o script só aceita sessões com a chave do estudo, que não está no site e é digitada em cada aparelho.
- A chave fica nas propriedades do script. O valor aparece só no menu **Estudo > Mostrar chave do estudo**, para quem pode editar a planilha, e não vai para o registro de execução.
- A chave tem doze caracteres em três grupos, sem 0, O, 1 e I. Hifens, espaços e maiúsculas não fazem diferença na digitação.
- A função `trocarChave` cria outra chave. Depois dela, os aparelhos precisam receber a chave nova.
- Os registros levam o código do participante, sem nome nem dados pessoais. A correspondência entre códigos e pessoas deve ficar fora da planilha.

## Teste do script

`npm run test:unit` executa o script contra uma planilha em memória, com as sessões como o site as envia (`src/utils/stroopAppsScript.spec.ts`).
