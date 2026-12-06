# Planilha do estudo (Google Apps Script)

Este script recebe as sessões da Tarefa de interferência entre cor e figura em uma planilha Google. O envio é opcional: sem ele, as sessões ficam guardadas em cada aparelho e saem pelas exportações.

Antes de usar com participantes, confirme que o protocolo de pesquisa aprovado permite guardar os registros pseudonimizados no Google Drive da conta escolhida.

## Instalação

1. Crie uma planilha Google na conta do estudo.
2. Na planilha, abra **Extensões > Apps Script**, apague o conteúdo do arquivo `Código.gs` e cole o conteúdo de `Codigo.gs` desta pasta. Salve.
3. No editor, escolha a função `configurar` e clique em **Executar**. O Google pede a autorização da conta na primeira vez. A execução cria a chave do estudo e mostra o valor (também fica em **Registro de execução**).
4. Clique em **Implantar > Nova implantação**, tipo **App da Web**, com **Executar como: eu** e **Quem pode acessar: qualquer pessoa**. Copie o endereço do app da Web (termina em `/exec`).
5. No repositório, coloque esse endereço em `src/config/research.ts` (`UPLOAD_ENDPOINT`), gere a compilação e publique.
6. Em cada aparelho, na tela inicial da tarefa, digite a chave do estudo em **Chave do estudo** e toque em **Guardar chave**.

Depois de mudar o script, publique uma nova versão em **Implantar > Gerenciar implantações**, sem criar outra implantação, para manter o mesmo endereço.

## O que a planilha recebe

- Aba `sessoes_e4`: uma linha por sessão, com identificação, qualidade do registro, medianas por condição, índices com intervalo de 95% e erros. A última coluna (`received_at`) traz a data do recebimento.
- Aba `tentativas_e4`: uma linha por tentativa ou evento, com as mesmas colunas do CSV exportado pela tarefa.

O número depois de `_e` é a versão dos registros. Uma sessão recebida duas vezes é gravada uma vez só.

## Segurança

- O endereço do app da Web fica público no código do site. Por isso o script só aceita sessões com a chave do estudo, que não está no site e é digitada em cada aparelho.
- A chave fica nas propriedades do script. A função `trocarChave` cria outra.
- Os registros levam o código do participante, sem nome nem dados pessoais. A correspondência entre códigos e pessoas deve ficar fora da planilha.
