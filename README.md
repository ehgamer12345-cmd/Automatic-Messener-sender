# Automatic Messenger Sender

Aplicativo desktop em Electron, React e TypeScript para gerenciar localmente uma agenda de **Contatos** (com etiquetas, busca por nome ou telefone e normalização de números brasileiros), modelos de **Mensagens** (com prévia ao vivo de `{nome}`), **Conexão** com o WhatsApp, fila de **Disparo** e **Configurações** de intervalo e limite diário de envios. Ao alternar entre as abas (**Conexão**, **Contatos**, **Mensagens**, **Disparo**, **Configurações**), o aplicativo preserva formulários abertos, textos digitados, filtros, seleções e a posição de rolagem de cada tela.

## Requisitos

- Node.js 22 (ex.: via `nvm`: `source ~/.nvm/nvm.sh`)

## Instalação e execução

A partir de um clone limpo:

```bash
npm install
npm run dev
```

Caso o binário do Electron não seja baixado automaticamente após `npm install`, execute:

```bash
npx install-electron
```

## Verificações

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Importação de planilha

Na aba **Contatos**, clique em **Importar planilha** para carregar contatos em lote a partir de arquivos `.csv` (UTF-8 com ou sem BOM, delimitador `,` ou `;` detectado automaticamente) ou Excel `.xlsx` (primeira aba).

- **Colunas:** `nome`, `telefone` e `etiquetas` (opcional; múltiplas etiquetas separadas por vírgula dentro da célula). Os nomes das colunas não diferenciam maiúsculas de minúsculas.
- **Prévia e validação:** antes de salvar, o aplicativo exibe os contatos prontos para importar, os telefones duplicados (já existentes na agenda ou repetidos no arquivo, ignorados automaticamente) e as linhas inválidas com o número da linha e o motivo.

## Conexão e disparo

- **Conexão:** o pareamento é feito por QR Code exibido na tela **Conexão**. As credenciais da sessão ficam salvas localmente em `<userData>/whatsapp-session/` e são reaproveitadas ao reabrir o aplicativo até que o usuário clique em **Desconectar**.
- **Disparo:** na tela **Disparo**, selecione os contatos (por busca, etiqueta ou individualmente) e defina para cada um o modo **Aleatória** (sorteio entre as mensagens marcadas evitando repetir a última mensagem enviada ao contato quando houver alternativa) ou **Específica**.
- **Proteção e controle:** cada envio verifica se o número possui WhatsApp antes de transmitir, respeita um intervalo aleatório configurado em segundos (mínimo `5 s`, padrão `20 s` a `60 s`) e interrompe a fila ao atingir o limite diário. É possível pausar, retomar ou cancelar um disparo em andamento; quedas de conexão pausam a fila automaticamente.

## Gerar instalador para Windows (`.exe`)

Em uma máquina Windows x64 com Node.js 22:

```bash
npm install
npm run dist:win
```

O comando gera o instalador NSIS (`.exe` em português do Brasil) na pasta `dist/`. Para instalar e executar no Windows, abra o `.exe` gerado em `dist/`, escolha a pasta de instalação e conclua o assistente; o instalador cria atalhos na Área de Trabalho e no Menu Iniciar.

## Armazenamento local

Os dados da agenda, mensagens, configurações e contagem diária são salvos localmente na pasta de dados do aplicativo (`userData` do Electron), no arquivo `data.json`, e a sessão do WhatsApp fica em `whatsapp-session/`. No Windows, esses caminhos ficam em `%APPDATA%\Automatic Messenger Inviter\data.json` e `%APPDATA%\Automatic Messenger Inviter\whatsapp-session\`.
