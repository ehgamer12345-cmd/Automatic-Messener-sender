# Automatic Messenger Inviter

Aplicativo desktop em Electron, React e TypeScript para gerenciar localmente uma agenda de **Contatos** (com etiquetas, busca por nome ou telefone e normalização de números brasileiros), modelos de **Mensagens** (com prévia ao vivo de `{nome}`) e **Configurações** de intervalo e limite diário de envios.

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

## Armazenamento local

Os dados são salvos localmente na pasta de dados do aplicativo (`userData` do Electron), no arquivo `data.json`.
