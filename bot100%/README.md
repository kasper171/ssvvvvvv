# WhatsApp Backup Viewer - Meow Bot

## 📋 Descrição

Este projeto integra um bot Discord com uma aplicação web para visualizar backups de mensagens das funções CL e CLALL em formato WhatsApp.

## 🚀 Funcionalidades

- ✅ Bot Discord com funções CL (Clear DM) e CLALL (Clear All DMs)
- ✅ Backup automático das mensagens no MongoDB
- ✅ Interface web estilo WhatsApp para visualizar backups
- ✅ Autenticação por token
- ✅ Design responsivo em tons rosa e azul
- ✅ Funcionalidade de deletar backups
- ✅ Compatível com Netlify

## 📦 Instalação

1. **Extrair o arquivo .zip**
   ```bash
   unzip projeto.zip
   cd bot100%
   ```

2. **Instalar dependências**
   ```bash
   npm install
   ```

3. **Configurar variáveis de ambiente**
   - Edite o arquivo `.env` com suas configurações
   - Configure especialmente o `MONGODB_URI` com sua string de conexão do MongoDB Atlas

4. **Iniciar o projeto**
   ```bash
   npm start
   ```

## ⚙️ Configuração

### MongoDB Atlas
1. Acesse https://cloud.mongodb.com
2. Crie um cluster gratuito
3. Obtenha a string de conexão
4. Substitua no arquivo `.env` na variável `MONGODB_URI`

### Bot Discord
1. Acesse https://discord.com/developers/applications
2. Crie uma nova aplicação
3. Obtenha o token do bot e o Client ID
4. Configure no arquivo `.env`

## 🌐 Acesso à Interface Web

Após iniciar com `npm start`, a interface web estará disponível em:
- Local: http://localhost:5000
- Use qualquer token não vazio para acessar (modo desenvolvimento)

## 📁 Estrutura do Projeto

```
bot100%/
├── desarme.js              # Bot principal
├── mongo.js                # Configuração MongoDB
├── utils/
│   └── selfbot-functions.js # Funções CL e CLALL com backup
├── backup-api/             # API Flask
│   ├── src/
│   │   ├── main.py         # Servidor da API
│   │   └── static/         # Interface web construída
│   └── venv/               # Ambiente virtual Python
├── whatsapp-backup-viewer/ # Código fonte React
├── package.json            # Dependências Node.js
└── .env                    # Configurações (EDITAR)
```

## 🔧 Como Funciona

1. **Backup Automático**: Quando as funções CL ou CLALL são executadas, os dados são automaticamente salvos no MongoDB
2. **Interface Web**: Acesse via navegador para visualizar os backups em formato de chat
3. **Autenticação**: Use o mesmo token configurado no painel do bot
4. **Gerenciamento**: Delete backups diretamente pela interface

## 📝 Notas Importantes

- Configure o MongoDB Atlas antes de usar em produção
- O modo desenvolvimento funciona sem MongoDB (dados de exemplo)
- Para deploy em produção, use um servidor WSGI para Flask
- A interface é compatível com Netlify para deploy estático

## 🆘 Suporte

Para dúvidas ou problemas:
1. Verifique se todas as variáveis do `.env` estão configuradas
2. Certifique-se de que o MongoDB Atlas está acessível
3. Verifique os logs do console para erros

---
**Desenvolvido para o projeto Meow Bot** 🐱
