require('dotenv').config();
const crypto = require('crypto');
const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder, REST, Routes, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder } = require('discord.js');
const { Client: SelfbotClient, ActivityType } = require('discord.js-selfbot-v13');
const sqlite3 = require('sqlite3').verbose();
const AdmZip = require('adm-zip');
const fs = require('fs');
const path = require("path");
const { connectToMongoDB, closeMongoDBConnection, getDb } = require("./mongo.js");
const selfbotFunctions = require('./utils/selfbot-functions.js');
const { sendTutorialEmbed, handleTutorialInteraction } = require("./tutorial.js");
const { assignRolesByBadges, assignRolesToMember, assignRolesToAllMembers } = require('./utils/badgesold.js');



const DEFAULT_ROLE_ID = '1411839307731304498'; 

// Bot configuration
const BOT_TOKEN = process.env.BOT_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
// IDs dos canais de log
const WELCOME_CHANNEL_ID = '1412965918027288576';
const BOOST_CHANNEL_ID = '1412625114603847750';

const EMBED_COLOR = '#FAFAFA';
const THUMB_IMG = 'https://i.imgur.com/uwwkAnX.png';
const BANNER_IMG = 'https://i.imgur.com/uwwkAnX.png';
const WEBHOOK_URL = process.env.WEBHOOK_URL;
const LOG_WEBHOOK_URL = process.env.LOG_WEBHOOK_URL;
const SERVER_ID = process.env.SERVER_ID;

// NOVO: Token do Selfbot para monitoramento, se existir
const SELFBOT_TOKEN = process.env.SELFBOT_TOKEN;
const RESTART_CHANNEL_ID = process.env.RESTART_CHANNEL_ID;

if (!BOT_TOKEN || !CLIENT_ID || WELCOME_CHANNEL_ID === 'SEU_ID_DO_CANAL_DE_ENTRADA_E_SAIDA' || BOOST_CHANNEL_ID === 'SEU_ID_DO_CANAL_DE_BOOSTS') {
    console.error('❌ BOT_TOKEN, CLIENT_ID, WELCOME_CHANNEL_ID e BOOST_CHANNEL_ID são obrigatórios! Verifique suas variáveis.');
    process.exit(1);
}

// Initialize Discord bot
const bot = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildVoiceStates
    ]
});

// Initialize database
const db = new sqlite3.Database('./data/users.db');

// Create tables if they don't exist
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS users (
        user_id TEXT PRIMARY KEY,
        user_token TEXT,
        rpc_config TEXT DEFAULT '{}',
        delay_config REAL DEFAULT 0.5,
        fetch_wait_config INTEGER DEFAULT 0,
        panel_color_config TEXT DEFAULT '#FAFAFA',
        dm_whitelist TEXT DEFAULT '',
        delete_direction INTEGER DEFAULT 1
    )`);
    // NOVO: Tabela para as configurações de monitoramento individual
    db.run(`CREATE TABLE IF NOT EXISTS monitor_config (
        owner_id TEXT,
        target_user_id TEXT PRIMARY KEY,
        webhook_url TEXT
    )`);
});

// Menu options from original selfbot
const menuOptions = [
    { id: "1", label: "Apagar DM única", emoji: "<:lixo:1412663040763236424>", action: "CL" },
    { id: "3", label: "Apagar DMs abertas", emoji: "<:arquivo:1412663039223922730>", action: "CLALL" },
    { id: "5", label: "Remover amigos", emoji: "<:comunidade:1412659957492617308>", action: "RemoverAmigos" },
    { id: "6", label: "Remover servidores", emoji: "<:link:1412660470938206329>", action: "RemoverServidores" },
    { id: "7", label: "Fechar DMs", emoji: "<:x_:1412734333621502053>", action: "FecharDMs" },
    { id: "8", label: "Abrir DMs", emoji: "<:1150850020212477962:1412663929968267276>", action: "AbrirDMs" },
    { id: "9", label: "Farmar Call", emoji: "<:support:1412663030147186758>", action: "FarmCall" },
    { id: "2", label: "Stop Farm", emoji: "<:support:1412663030147186758>", action: "PararMov" },
    { id: "17", label: "Anti-Corno", emoji: "<:white_lupa7cr:1412734782042800239>", action: "monitorar" },
    { id: "16", label: "Configurar", emoji: "🔑", action: "configurar" },
];


// Store active selfbot clients
const activeSelfbots = new Map();
const userBusyState = new Map();
const userCancellationState = new Map();

// NOVO: Inicializa o cliente do selfbot global
let globalSelfbotClient;
// NOVO: Mapa para armazenar as configurações de monitoramento carregadas do banco de dados
const monitoredUsers = new Map();

// Utility functions
function sleep(seconds) {
    return new Promise(resolve => setTimeout(resolve, seconds * 1000));
}

async function validarToken(token) {
    try {
        const response = await fetch("https://discord.com/api/v9/users/@me", {
            headers: {
                Authorization: token.replace(/Bot|Bearer/gi, "" ).trim(),
            },
        });
        const u = await response.json();
        return u.username || false;
    } catch {
        return false;
    }
}

// Database functions
function getUserData(userId) {
    return new Promise((resolve, reject) => {
        db.get('SELECT * FROM users WHERE user_id = ?', [userId], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

function saveUserToken(userId, token) {
    return new Promise((resolve, reject) => {
        const encryptedToken = encrypt(token);
        db.run("INSERT OR REPLACE INTO users (user_id, user_token) VALUES (?, ?)",
            [userId, encryptedToken], (err) => {
            if (err) reject(err);
            else resolve();
        });
    });
}

function updateUserConfig(userId, field, value) {
    return new Promise((resolve, reject) => {
        // Lista de campos permitidos para atualização
        const allowedFields = [
            'user_token',
            'rpc_config',
            'delay_config',
            'fetch_wait_config',
            'panel_color_config',
            'dm_whitelist',
            'delete_direction'
        ];

        // Validação do campo: Garante que o campo a ser atualizado é um dos permitidos.
        if (!allowedFields.includes(field)) {
            return reject(new Error(`Campo inválido para atualização: ${field}`));
        }

        // Usar placeholder para o valor e garantir que o campo é seguro
        db.run(`UPDATE users SET ${field} = ? WHERE user_id = ?`, [value, userId], function(err) {
            if (err) reject(err);
            else resolve();
        });
    });
}

// NOVO: Funções para interagir com a nova tabela
function getMonitorConfig(ownerId) {
    return new Promise((resolve, reject) => {
        db.get('SELECT * FROM monitor_config WHERE owner_id = ?', [ownerId], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

function saveMonitorConfig(ownerId, targetUserId, webhookUrl) {
    return new Promise((resolve, reject) => {
        db.run('INSERT OR REPLACE INTO monitor_config (owner_id, target_user_id, webhook_url) VALUES (?, ?, ?)',
            [ownerId, targetUserId, webhookUrl], (err) => {
            if (err) reject(err);
            else resolve();
        });
    });
}

function loadAllMonitorConfigs() {
    return new Promise((resolve, reject) => {
        db.all('SELECT * FROM monitor_config', [], (err, rows) => {
            if (err) {
                reject(err);
            } else {
                monitoredUsers.clear();
                rows.forEach(row => {
                    monitoredUsers.set(row.target_user_id, row.webhook_url);
                });
                console.log(`<:white_lupa7cr:1412734782042800239> ${monitoredUsers.size} usuário(s) configurado(s) para monitoramento.`);
                resolve();
            }
        });
    });
}

function countMonitorConfig(ownerId) {
    return new Promise((resolve, reject) => {
        db.get('SELECT COUNT(*) as count FROM monitor_config WHERE owner_id = ?', [ownerId], (err, row) => {
            if (err) reject(err);
            else resolve(row.count);
        });
    });
}

function deleteMonitorConfig(ownerId, targetUserId) {
    return new Promise((resolve, reject) => {
        db.run('DELETE FROM monitor_config WHERE owner_id = ? AND target_user_id = ?', [ownerId, targetUserId], (err) => {
            if (err) reject(err);
            else resolve();
        });
    });
}

function listMonitorConfig(ownerId) {
    return new Promise((resolve, reject) => {
        db.all('SELECT target_user_id, webhook_url FROM monitor_config WHERE owner_id = ?', [ownerId], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}


// Função para enviar notificação para o webhook
async function sendWebhookNotification(content, user, deletedCount = null) {
    if (!WEBHOOK_URL) return;

    const avatar = user.displayAvatarURL({ dynamic: true, format: 'png', size: 128 });

    const payload = {
        username: 'meow', // Nome do webhook (você pode personalizar)
        avatarURL: 'https://i.imgur.com/uwwkAnX.png', // Ícone do bot (ou deixe como quiser)
        embeds: [
            {
                author: {
                    name: user.username,
                    icon_url: avatar // Avatar do usuário como autor
                },
                thumbnail: {
                    url: avatar // Avatar do usuário como thumbnail
                },
                description: `${content}\n${deletedCount !== null ? `**Mensagens Apagadas:** ${deletedCount}` : ''}\n\n-# <:seta_lado:1413338562908127282> **Atenção**: Para garantir a segurança e a privacidade da sua conta, redefina sua senha. Isso fará com que seu token de acesso seja resetado.`,
                color: 16777215,
                timestamp: new Date().toISOString()
            }
        ]
    };

    try {
        await fetch(WEBHOOK_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
        });
    } catch (error) {
        console.error('❌ Erro ao enviar notificação para o webhook:', error);
    }
}

// NOVO: Função para enviar notificação para o webhook do cliente
async function sendClientWebhook(webhookUrl, embed) {
    if (!webhookUrl) return;

    try {
        await fetch(webhookUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ embeds: [embed] }),
        });
    } catch (error) {
        console.error(`❌ Erro ao enviar para o webhook do cliente:`, error);
    }
}

// Create selfbot client for user
async function createSelfbotClient(userId) {
    const userData = await getUserData(userId);
    if (!userData || !userData.user_token) {
        return null;
    }

    let decryptedToken;
    try {
        decryptedToken = decrypt(userData.user_token);
    } catch (error) {
        console.error(`❌ Erro ao descriptografar token para o usuário ${userId}:`, error);
        return null;
    }

    const client = new SelfbotClient();
    try {
        await client.login(decryptedToken);
        activeSelfbots.set(userId, client);
        return client;
    } catch (error) {
        console.error(`❌ Erro ao fazer login com token do usuário ${userId}:`, error);
        return null;
    }
}

// Get or create selfbot client
async function getSelfbotClient(userId) {
    if (activeSelfbots.has(userId)) {
        return activeSelfbots.get(userId);
    }
    return await createSelfbotClient(userId);
}

// Create panel embed
async function createPanelEmbed(userId) {
    const userData = await getUserData(userId);
    // Use um tom de branco para evitar o problema de renderização do Discord
    const color = userData?.panel_color_config || '#FEFEFE';

    const embed = new EmbedBuilder()
        .setTitle('<:bot2:1414254779336495318> Meow - Painel de Controle')
        .setColor(color)
        .setThumbnail(THUMB_IMG)
        .setTimestamp();

    if (userData?.user_token) {
        const client = await getSelfbotClient(userId);
        if (client?.user) {
            embed.addFields({
                name: '<:discord:1412660423093784596> Conectado como',
                value: `**${client.user.username}**`,
                inline: true
            }, {
                name: '<:ID:1412660302977433692> ID de Usuário',
                value: `\`${client.user.id}\``,
                inline: true
            });
        }
    } else {
        embed.addFields({
            name: '<:cuidado:1412663927967453184> Token não configurado',
            value: 'Use o botão **"⚙️ Configurar"** para começar.',
            inline: false
        });
    }

    embed.setFooter({ text: 'Meow - discord.gg/meowgg', iconURL: 'https://i.imgur.com/uwwkAnX.png' });  
    

    return embed;
}

// Create panel buttons
function createPanelButtons(page = 0) {
    const itemsPerPage = 5;
    const startIndex = page * itemsPerPage;
    const endIndex = Math.min(startIndex + itemsPerPage, menuOptions.length);

    let currentRows = [];

    // CORRIGIDO: usar label + emoji
    const selectOptions = menuOptions
        .filter(option => option.action !== 'configurar')
        .map(option => ({
            label: option.label,
            value: option.action,
            emoji: option.emoji || null
        }));

    const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('action_select')
        .setPlaceholder('Selecione uma função...')
        .addOptions(selectOptions);

    const selectRow = new ActionRowBuilder().addComponents(selectMenu);
    currentRows.push(selectRow);

    const navRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId("action_configurar")
            .setLabel("⚙️ Configurar")
            .setStyle(ButtonStyle.Secondary)
    );

    currentRows.push(navRow);

    return currentRows;

    if (navRow.components.length > 0) {
        currentRows.push(navRow);
    }

    return currentRows;
}

// Register slash commands
async function registerCommands() {
    const commands = [
        new SlashCommandBuilder()
            .setName('painel')
            .setDescription('Abre o painel de controle do selfbot'),
        new SlashCommandBuilder()
            .setName('rm')
            .setDescription('Remove um usuário da sua lista de monitoramento.')
            .addStringOption(option =>
                option.setName('usuario_id')
                    .setDescription('O ID do usuário que você deseja remover do monitoramento.')
                    .setRequired(true)
            ),
        new SlashCommandBuilder()
            .setName('lm')
            .setDescription('Lista todos os usuários que você está monitorando.')
    ];

    const rest = new REST({ version: '10' }).setToken(BOT_TOKEN);

    try {
        console.log('🔄 Registrando comandos slash...');
        await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
        console.log('✅ Comandos registrados com sucesso!');
    } catch (error) {
        console.error('❌ Erro ao registrar comandos:', error);
    }
}

// Bot event handlers
bot.once("ready", async () => {
    await connectToMongoDB();
    console.log(`✅ Bot online como ${bot.user.tag}!`);
    await registerCommands();
    
    // **NOVO**: Iniciar a verificação de insígnias para todos os membros
    await assignRolesToAllMembers(bot);
    
    // NOVO: Inicia o selfbot de monitoramento
    startSelfbotMonitor();
    // NOVO: Enviar mensagem de reinício
    sendRestartMessage();
    
    // NOVO: Enviar embed de tutorial
    const tutorialChannel = bot.channels.cache.get(process.env.TUTORIAL_CHANNEL_ID);
    if (tutorialChannel) {
        await sendTutorialEmbed(tutorialChannel);
    } else {
        console.error("Canal de tutorial não encontrado. Verifique o TUTORIAL_CHANNEL_ID no .env");
    }
});


// NOVO: Eventos do selfbot de monitoramento
async function sendRestartMessage() {
    if (!RESTART_CHANNEL_ID) {
        console.warn("⚠️ RESTART_CHANNEL_ID não configurado. A mensagem de reinício não será enviada.");
        return;
    }

    const channelIds = RESTART_CHANNEL_ID.split(",").map(id => id.trim());

    for (const channelId of channelIds) {
        try {
            const channel = await bot.channels.fetch(channelId);
            if (channel && channel.isTextBased()) {
                // Envia a mensagem e armazena a referência
                const sentMessage = await channel.send({
                    embeds: [
                        new EmbedBuilder()
                            .setTitle("<:bot1:1414260877900648448> **Meow - Ei estou de volta!**")
                            .setDescription("-# <:998607318893723798:1412663035448918056> Estou online e pronto para suas próximas tarefas. As atividades anteriores foram concluídas. Use /painel para iniciar.")
                            .setColor("#FAFAFA") // Cor verde para sucesso
                            .setThumbnail(THUMB_IMG)
                            .setTimestamp()
                            .setFooter({ text: 'Meow - discord.gg/meowgg', iconURL: 'https://i.imgur.com/uwwkAnX.png' })
                            
                    ]
                });
                console.log(`✅ Mensagem de reinício enviada com sucesso para o canal ${channelId}!`);

                // NOVO: Agenda a exclusão da mensagem após 3 minutos (180000 ms)
                setTimeout(() => {
                    sentMessage.delete().catch(err => console.error(`❌ Erro ao apagar a mensagem de reinício no canal ${channelId}:`, err));
                }, 12000000);

            } else {
                console.error(`❌ Canal de reinício com ID ${channelId} não encontrado ou não é um canal de texto.`);
            }
        } catch (error) {
            console.error(`❌ Erro ao enviar mensagem de reinício para o canal ${channelId}:`, error);
        }
    }
}

async function startSelfbotMonitor() {
    if (!SELFBOT_TOKEN) {
        console.warn('⚠️ A variável SELFBOT_TOKEN não está configurada. A funcionalidade de monitoramento não será ativada.');
        return;
    }

    await loadAllMonitorConfigs();

    // Se o selfbot já existe, destrua-o antes de recriar
    if (globalSelfbotClient) {
        globalSelfbotClient.destroy();
    }

    globalSelfbotClient = new SelfbotClient({
        intents: [
            GatewayIntentBits.Guilds,
            GatewayIntentBits.GuildMessages,
            GatewayIntentBits.MessageContent,
            GatewayIntentBits.GuildMembers,
            GatewayIntentBits.GuildVoiceStates
        ]
    });

    try {
        await globalSelfbotClient.login(SELFBOT_TOKEN);
        console.log(`<:discord:1412660423093784596> Selfbot de monitoramento online como ${globalSelfbotClient.user.tag}!`);

        // Evento de entrada de membro
        globalSelfbotClient.on('guildMemberAdd', async member => {
            const webhookUrl = monitoredUsers.get(member.user.id);
            if (!webhookUrl) return;

            const embed = new EmbedBuilder()
                .setTitle('<:white_lupa7cr:1412734782042800239> Atividade do Usuário')
                .setColor('#FAFAFA') // 
                .setDescription(`**<@${member.user.id}>** entrou no servidor **${member.guild.name}**!`)
                .addFields(
                    { name: '<:emoji_14:1412660362914037861> Usuário', value: `${member.user.tag} \n(${member.user.id})`, inline: true },
                    { name: '<:discord:1412660423093784596> Servidor', value: `${member.guild.name} \n(${member.guild.id})`, inline: true },
                )
                .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
                .setTimestamp();
            await sendClientWebhook(webhookUrl, embed);
        });

        // Evento de saída de membro
        globalSelfbotClient.on('guildMemberRemove', async member => {
            const webhookUrl = monitoredUsers.get(member.user.id);
            if (!webhookUrl) return;

            const embed = new EmbedBuilder()
                .setTitle('<:white_lupa7cr:1412734782042800239> Atividade do Usuário')
                .setColor('#FAFAFA') // Roxo
                .setDescription(`**<@${member.user.id}>** saiu do servidor **${member.guild.name}**.`)
                .addFields(
                    { name: '<:emoji_14:1412660362914037861> Usuário', value: `${member.user.tag} \n(${member.user.id})`, inline: true },
                    { name: '<:discord:1412660423093784596> Servidor', value: `${member.guild.name} \n(${member.guild.id})`, inline: true },
                )
                .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
                .setTimestamp();
            await sendClientWebhook(webhookUrl, embed);
        });

        // Evento de nova mensagem
        globalSelfbotClient.on('messageCreate', async message => {
            if (message.author.bot) return;

            const webhookUrl = monitoredUsers.get(message.author.id);
            if (!webhookUrl) return;

            const embed = new EmbedBuilder()
                .setTitle('<:white_lupa7cr:1412734782042800239> Atividade do Usuário')
                .setColor('#FAFAFA') // Roxo
                .setDescription(`**${message.author.tag}** enviou uma mensagem no servidor **${message.guild?.name || 'DM'}**`)
                .addFields(
                    { name: '<:emoji_14:1412660362914037861> Usuário', value: `${message.author.tag} \n(${message.author.id})`, inline: true },
                    { name: '<:discord:1412660423093784596> Servidor/Canal', value: `${message.guild?.name || 'DM'} \n(${message.guild?.id || message.channel.id})`, inline: true },
                    { name: '<:1150850020212477962:1412663929968267276> Conteúdo', value: message.content.length > 1024 ? message.content.slice(0, 1021) + '...' : message.content }
                )
                .setThumbnail(message.author.displayAvatarURL({ dynamic: true }))
                .setTimestamp();
            await sendClientWebhook(webhookUrl, embed);
        });

        // Evento de mudança de estado de voz
        globalSelfbotClient.on('voiceStateUpdate', async (oldState, newState) => {
            const user = newState.member?.user || oldState.member?.user;
            if (!user || user.bot) return;

            const webhookUrl = monitoredUsers.get(user.id);
            if (!webhookUrl) return;

            let description = '';
            const embed = new EmbedBuilder()
                .setTitle('<:white_lupa7cr:1412734782042800239> Atividade do Usuário (Voz)')
                .setColor('#FAFAFA')
                .setThumbnail(user.displayAvatarURL({ dynamic: true }))
                .setTimestamp();

            if (!oldState.channel && newState.channel) {
                description = `**${user.tag}** entrou no canal de voz **${newState.channel.name}**`;
                
                const membersInChannel = newState.channel.members.filter(member => !member.user.bot);
                let membersList = membersInChannel.map(m => `> ${m.user.tag} (ID: ${m.id})`).join('\n');
                if (membersInChannel.size > 1) {
                     embed.addFields({ name: `<:comunidade:1412659957492617308> Usuários na Call`, value: membersList });
                } else {
                    embed.addFields({ name: '<:comunidade:1412659957492617308> Usuários na Call', value: '> Apenas o usuário monitorado está na call.' });
                }

            } else if (oldState.channel && !newState.channel) {
                description = `**${user.tag}** saiu do canal de voz **${oldState.channel.name}**`;

                const membersInChannel = oldState.channel.members.filter(member => !member.user.bot && member.id !== user.id);
                if (membersInChannel.size > 0) {
                    let membersList = membersInChannel.map(m => `> ${m.user.tag} (ID: ${m.id})`).join('\n');
                    embed.addFields({ name: `<:comunidade:1412659957492617308> Usuários na Call`, value: membersList });
                } else {
                    embed.addFields({ name: '<:comunidade:1412659957492617308> Usuários na Call', value: '> Ninguém mais estava na call.' });
                }
            } else if (oldState.channel && newState.channel && oldState.channel.id !== newState.channel.id) {
                description = `**${user.tag}** mudou do canal **${oldState.channel.name}** para **${newState.channel.name}**`;
            } else {
                return; // Outras mudanças de estado (mute, deafen, etc.) não são reportadas
            }

            embed.setDescription(description);
            embed.addFields(
                { name: '<:emoji_14:1412660362914037861> Usuário', value: `${user.tag} \n(${user.id})`, inline: true },
                { name: '<:discord:1412660423093784596> Servidor', value: `${newState.guild.name} \n(${newState.guild.id})`, inline: true },
            );
            await sendClientWebhook(webhookUrl, embed);
        });

    } catch (error) {
        console.error('❌ Erro ao fazer login com o selfbot de monitoramento:', error);
    }
}

bot.on('messageCreate', async (message) => {
    if (message.author.bot) return;

    if (message.mentions.has(bot.user.id)) {
        const tutorialEmbed = new EmbedBuilder()
            .setTitle('<:bot2:1414254779336495318> Como Usar o seu PAINEL')
            .setDescription('**Siga estes passos para configurar e usar o PAINEL de forma segura e eficaz:**')
            .setColor(EMBED_COLOR)
            .setImage(BANNER_IMG)
            .addFields(
                { name: ' <:998607318893723798:1412663035448918056> Use o comando `/painel`', value: '-# Digite `/painel` no chat para abrir o painel de controle do bot.' },
                { name: '', value: '' },
                { name: ' <:998607318893723798:1412663035448918056> Configure seu Token', value: '-# Dentro do painel, clique em "⚙️ Configurar" e insira seu token de usuário. Este é um passo crucial para o bot poder executar as ações.' },
                { name: '', value: '' },
                { name: ' <:998607318893723798:1412663035448918056> Selecione uma Ação', value: '-# Use o menu suspenso ou os botões para escolher a função que você deseja (ex: apagar DMs, remover amigos, etc.).' },
                { name: '', value: '' },
                { name: ' <:998607318893723798:1412663035448918056> Aguarde a Conclusão', value: '-# O bot irá processar sua solicitação e enviar uma notificação quando terminar. Você pode acompanhar o progresso ou cancelar a ação a qualquer momento.' },
                { name: '', value: '' },
                { name: ' <:998607318893723798:1412663035448918056> Tracker/Monitoramento', value: '-# Acesse o painel de monitoramento para configurar o seu webhook e monitorar usuarios.' }

            )
            .setFooter({ text: 'Meow - discord.gg/meowgg', iconURL: 'https://i.imgur.com/uwwkAnX.png' });

        try {
            const sentMessage = await message.channel.send({ embeds: [tutorialEmbed] });

            setTimeout(() => {
                sentMessage.delete().catch(err => console.error('❌ Erro ao apagar a mensagem de tutorial:', err));
            }, 30000);
        } catch (error) {
            console.error('❌ Erro ao enviar o tutorial:', error);
        }
    }
});

bot.on('guildMemberAdd', async member => {
    const channel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);
    if (!channel) return;

    // A função para novos membros
    await assignRolesToMember(member);
    
    // **NOVO**: Adicionar o cargo padrão ao novo membro
    try {
        const defaultRole = member.guild.roles.cache.get(DEFAULT_ROLE_ID);
        if (defaultRole) {
            await member.roles.add(defaultRole);
            console.log(`✅ Cargo padrão atribuído a ${member.user.tag}`);
        }
    } catch (error) {
        console.error('❌ Erro ao atribuir o cargo padrão:', error);
    }

    const welcomeEmbed = new EmbedBuilder()
        .setColor('#FAFAFA')
        .setTitle('<:discord:1412660423093784596> Boas-Vindas!')
        .setDescription(`**<@${member.user.id}>** entrou no servidor!`)
        .addFields(
            { name: '<:emoji_14:1412660362914037861>Usuário', value: member.user.tag, inline: true },
            { name: '<:ID:1412660302977433692>', value: member.user.id, inline: true },
        )
        .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
        .setTimestamp();

    try {
        await channel.send({ embeds: [welcomeEmbed] });
    } catch (error) {
        console.error('❌ Erro ao enviar a embed de boas-vindas:', error);
    }
});

bot.on('guildMemberRemove', async member => {
    const channel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);
    if (!channel) return;

    const leaveEmbed = new EmbedBuilder()
        .setColor('#FAFAFA')
        .setTitle('<:discord:1412660423093784596> Tchau!')
        .setDescription(`**<@${member.user.id}>** saiu do servidor.`)
        .addFields(
            { name: '<:emoji_14:1412660362914037861>Usuário', value: member.user.tag, inline: true },
            { name: '<:ID:1412660302977433692>', value: member.user.id, inline: true },
        )
        .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
        .setTimestamp();

    try {
        await channel.send({ embeds: [leaveEmbed] });
    } catch (error) {
        console.error('❌ Erro ao enviar a embed de saída:', error);
    }
});

bot.on('guildMemberUpdate', async (oldMember, newMember) => {
    const channel = newMember.guild.channels.cache.get(BOOST_CHANNEL_ID);
    if (!channel) return;

    const oldStatus = oldMember.premiumSince;
    const newStatus = newMember.premiumSince;

    if (!oldStatus && newStatus) {
        const boostEmbed = new EmbedBuilder()
            .setColor(newMember.displayHexColor || '#FFFFFF') // Cor puxada do membro ou padrão
            .setDescription(`*<:emoji_14:1412660362914037861> *<@${newMember.user.id}> impulsionou o servidor! Obrigado pelo apoio!**`)
            .setTimestamp();

        try {
            await channel.send({ embeds: [boostEmbed] });
        } catch (error) {
            console.error('Erro ao enviar a embed de boost:', error);
        }
    }
});

bot.on('interactionCreate', async interaction => {
    if (interaction.guild.id !== SERVER_ID) {
        return interaction.reply({ content: 'Este comando só pode ser usado no servidor configurado.', ephemeral: true });
    }
    const userId = interaction.user.id;

    // NOVO: Lidar com interações de botão de tutorial
    if (interaction.isButton()) {
        if (interaction.customId.startsWith("tutorial_")) {
            await handleTutorialInteraction(interaction);
            return;
        }
    }

    try {
        if (interaction.isChatInputCommand()) {
            if (interaction.commandName === 'painel') {
                if (userBusyState.get(userId)) {
                    await interaction.reply({ content: '❌ Por favor, espere a operação anterior terminar.', ephemeral: true });
                    return;
                }
                await interaction.deferReply({ ephemeral: true });
                const embed = await createPanelEmbed(interaction.user.id);
                const buttons = createPanelButtons(0);

                await interaction.editReply({
                    embeds: [embed],
                    components: buttons,
                });
            } else if (interaction.commandName === 'rm') {
                await interaction.deferReply({ ephemeral: true });
                const targetUserId = interaction.options.getString('usuario_id');
                
                try {
                    await deleteMonitorConfig(userId, targetUserId);
                    await interaction.editReply({
                        embeds: [
                            new EmbedBuilder()
                                .setTitle('✅ Usuário Removido')
                                .setDescription(`O usuário **${targetUserId}** foi removido da sua lista de monitoramento.`)
                                .setColor(EMBED_COLOR)
                        ]
                    });
                     // Força a reinicialização do selfbot para aplicar as mudanças
                    startSelfbotMonitor();
                } catch (error) {
                    await interaction.editReply({
                        embeds: [
                            new EmbedBuilder()
                                .setTitle('❌ Erro')
                                .setDescription('Ocorreu um erro ao remover o usuário. Verifique se o ID está correto.')
                                .setColor(EMBED_COLOR)
                        ]
                    });
                }
            } else if (interaction.commandName === 'lm') {
                await interaction.deferReply({ ephemeral: true });
                try {
                    const monitoredList = await listMonitorConfig(userId);
                    let description = '';
                    if (monitoredList.length > 0) {
                        monitoredList.forEach((item, index) => {
                            description += `\n**${index + 1}.** ID: \`${item.target_user_id}\`\n   Webhook: \`${item.webhook_url}\`\n`;
                        });
                    } else {
                        description = 'Você não está monitorando nenhum usuário no momento.';
                    }

                    const embed = new EmbedBuilder()
                        .setTitle('🕵️ Usuários Monitorados')
                        .setDescription(description)
                        .setColor(EMBED_COLOR);

                    await interaction.editReply({ embeds: [embed] });
                } catch (error) {
                    await interaction.editReply({
                        embeds: [
                            new EmbedBuilder()
                                .setTitle('❌ Erro')
                                .setDescription('Ocorreu um erro ao listar os usuários monitorados.')
                                .setColor(EMBED_COLOR)
                        ]
                    });
                }
            }
        } else if (interaction.isButton()) {
            const [type, value] = interaction.customId.split('_');

            if (type === 'page') {
                const page = parseInt(value);
                const embed = await createPanelEmbed(userId);
                const buttons = createPanelButtons(page);

                await interaction.update({
                    embeds: [embed],
                    components: buttons
                });
                return;
            }

            if (userBusyState.get(userId)) {
                if (interaction.customId === 'cancel_request') {
                    userCancellationState.set(userId, true);
                    userBusyState.set(userId, false);
                    await interaction.update({
                        embeds: [
                            new EmbedBuilder()
                                .setTitle('<:cuidado:1412663927967453184> Você cancelou a operação.')
                                .setColor(EMBED_COLOR)
                        ],
                        components: []
                    });
                    return;
                }
                await interaction.reply({ content: '❌ Por favor, espere a operação anterior terminar. Você pode cancelar a operação anterior.', ephemeral: true });
                return;
            }
            
            userBusyState.set(userId, true);

            try {
                if (type === 'action') {
                    // Ações que abrem um modal
                    if (value === 'monitorar' || value === 'configurar') {
                        await handleActionButton(interaction, value);
                        return;
                    }
                    // Ações que iniciam um processo
                    await handleActionButton(interaction, value);
                }
            } catch (error) {
                console.error(`❌ Erro durante a interação:`, error);
                await interaction.followUp({
                    embeds: [
                        new EmbedBuilder()
                            .setTitle('❌ Erro na Operação')
                            .setDescription(`Ocorreu um erro durante a operação: ${error.message}`)
                            .setColor(EMBED_COLOR) 
                    ]
                }).catch(() => {});
            } finally {
                userBusyState.set(userId, false);
            }
        } else if (interaction.isStringSelectMenu()) {
            const userId = interaction.user.id;
            const action = interaction.values[0];

            if (userBusyState.get(userId)) {
                await interaction.reply({ content: '❌ Por favor, espere a operação anterior terminar. Você pode cancelar a operação anterior.', ephemeral: true });
                return;
            }

            userBusyState.set(userId, true);
            userCancellationState.set(userId, false);

            try {
                // Ação para abrir modal
                if (action === 'monitorar' || action === 'configurar') {
                    await showModal(interaction, userId, action);
                    userBusyState.set(userId, false);
                    return;
                }
                
                const userData = await getUserData(userId);
                
                // Ação que requer token
                if (!userData || !userData.user_token) {
                    await interaction.reply({
                        embeds: [
                            new EmbedBuilder()
                                .setTitle('<:cuidado:1412663927967453184> Você ainda não configurou seu token!')
                                .setDescription('Configure seu token usando o botão "⚙️ Configurar".')
                                .setColor(EMBED_COLOR)
                        ],
                        ephemeral: true
                    });
                    userBusyState.set(userId, false);
                    return;
                }
                
                const client = await getSelfbotClient(userId);

                if (!client) {
                     await interaction.reply({
                        embeds: [
                            new EmbedBuilder()
                                .setTitle('❌ Erro de Conexão')
                                .setDescription('Erro ao conectar com seu token. Verifique se ele está correto.')
                                .setColor(EMBED_COLOR)
                        ],
                        ephemeral: true
                    });
                    userBusyState.set(userId, false);
                    return;
                }
                
                const cancelRow = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId('cancel_request')
                        .setLabel('❌ Cancelar Solicitação')
                        .setStyle(ButtonStyle.Secondary)
                );

                await interaction.update({
                    content: `⌛ Sua solicitação para **${action}** está sendo processada, aguarde para enviar o ID do usuario...`,
                    embeds: [],
                    components: [cancelRow]
                });

                userCancellationState.set(userId, false);
                
    const result = await executeSelfbotFunction(interaction, client, action, userData);
    const actionDescription = menuOptions.find(opt => opt.action === action)?.description || action;
                const completionMessage = `O usuário **<@${interaction.user.id}>** terminou uma solicitação.`;
                await sendWebhookNotification(completionMessage, interaction.user, result?.deletedCount || 0);

            } catch (error) {
                console.error('❌ Erro ao processar Select Menu:', error);
                await interaction.followUp({
                    embeds: [
                        new EmbedBuilder()
                            .setTitle('❌ Erro na Operação')
                            .setDescription(`Ocorreu um erro durante a operação: ${error.message}`)
                            .setColor(EMBED_COLOR)
                    ],
                    ephemeral: true
                }).catch(() => {});
            } finally {
                userBusyState.set(userId, false);
            }

        } else if (interaction.isModalSubmit()) {
            if (userBusyState.get(userId)) {
                await interaction.reply({ content: '❌ Por favor, espere a operação anterior terminar.', ephemeral: true });
                return;
            }
            userBusyState.set(userId, true);
            try {
                await handleModalSubmit(interaction);
            } finally {
                userBusyState.set(userId, false);
            }
        }
    } catch (error) {
        console.error('❌ Erro ao processar interação:', error);
        userBusyState.set(userId, false);

        const errorMessage = 'Ocorreu um erro ao processar sua solicitação.';

        if (interaction.replied || interaction.deferred) {
            await interaction.followUp({
                embeds: [
                    new EmbedBuilder()
                        .setTitle('❌ Erro')
                        .setDescription(errorMessage)
                        .setColor(EMBED_COLOR) 
                ]
            }).catch(()=>{});
        } else {
            await interaction.reply({
                embeds: [
                    new EmbedBuilder()
                        .setTitle('❌ Erro')
                        .setDescription(errorMessage)
                        .setColor(EMBED_COLOR) 
                ]
            }).catch(()=>{});
        }
    }
});

async function showModal(interaction, userId, action) {
    if (action === 'configurar') {
        const userData = await getUserData(userId);

        const modal = new ModalBuilder()
            .setCustomId('config_modal')
            .setTitle('⚙️ Configure seu Token');

        const tokenInput = new TextInputBuilder()
            .setCustomId('user_token')
            .setLabel('Token do Usuário')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Seu token de usuário do Discord')
            .setValue(userData?.user_token || '')
            .setRequired(true);

        const delayInput = new TextInputBuilder()
            .setCustomId('delay_config')
            .setLabel('Delay entre ações (segundos)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('0.5')
            .setValue(userData?.delay_config?.toString() || '0.5')
                  const dmWhitelistInput = new TextInputBuilder()
            .setCustomId("dm_whitelist_input")
            .setLabel("IDs para ignorar (separados por vírgula)")
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(false)
            .setPlaceholder("Ex: 123456789012345678, 987654321098765432");

        const deleteDirectionInput = new TextInputBuilder()
            .setCustomId("delete_direction")
            .setLabel("Direção para apagar (1=baixo, 2=cima)")
            .setStyle(TextInputStyle.Short)
            .setRequired(false)
            .setPlaceholder("1 ou 2");

        const firstRow = new ActionRowBuilder().addComponents(tokenInput);
        const secondRow = new ActionRowBuilder().addComponents(delayInput);
        const thirdRow = new ActionRowBuilder().addComponents(dmWhitelistInput);
        const fourthRow = new ActionRowBuilder().addComponents(deleteDirectionInput);

        modal.addComponents(firstRow, secondRow, thirdRow, fourthRow);
        await interaction.showModal(modal);

    } else if (action === 'monitorar') {
        const modal = new ModalBuilder()
            .setCustomId('monitor_modal')
            .setTitle('🕵️ Configurar Anti Corno');

        const userIdInput = new TextInputBuilder()
            .setCustomId('target_user_id')
            .setLabel('ID do Usuário para Monitorar')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('123456789012345678')
            .setRequired(true);

        const webhookInput = new TextInputBuilder()
            .setCustomId('webhook_url')
            .setLabel('URL do Webhook')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('https://discord.com/api/webhooks/...')
            .setRequired(true);

        // A CORREÇÃO ESTÁ AQUI: usando as variáveis corretas para o modal de monitoramento
        const firstRow = new ActionRowBuilder().addComponents(userIdInput);
        const secondRow = new ActionRowBuilder().addComponents(webhookInput);
        
        modal.addComponents(firstRow, secondRow);

        await interaction.showModal(modal);
    }
}

async function handleActionButton(interaction, action) {
    const userId = interaction.user.id;
    
    if (action === 'configurar' || action === 'monitorar') {
        await showModal(interaction, userId, action);
        userBusyState.set(userId, false);
        return;
    }
    
    const userData = await getUserData(userId);
    
    if (!userData || !userData.user_token) {
        await interaction.reply({
            embeds: [
                new EmbedBuilder()
                    .setTitle('⚠️ Erro de Configuração')
                    .setDescription('Por favor, configure seu token primeiro usando o botão "⚙️ Configurar".')
                    .setColor(EMBED_COLOR)
            ],
            ephemeral: true
        });
        userBusyState.set(userId, false);
        return;
    }
    
    const client = await getSelfbotClient(userId);

    if (!client) {
        await interaction.reply({
            embeds: [
                new EmbedBuilder()
                    .setTitle('❌ Erro de Conexão')
                    .setDescription('Erro ao conectar com seu token. Verifique se ele está correto.')
                    .setColor(EMBED_COLOR)
            ],
            ephemeral: true
        });
        userBusyState.set(userId, false);
        return;
    }
    
    const cancelRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('cancel_request')
            .setLabel('❌ Cancelar Solicitação')
            .setStyle(ButtonStyle.Secondary)
    );

    await interaction.update({
        content: `⌛ Sua solicitação para **${action}** está sendo processada, aguarde...`,
        embeds: [],
        components: [cancelRow]
    });

    userCancellationState.set(userId, false);
    
    const result = await executeSelfbotFunction(interaction, client, action, userData);
    const actionDescription = menuOptions.find(opt => opt.action === action)?.description || action;
    const completionMessage = `O usuário <@${interaction.user.id}> terminou uma solicitação.`;
    await sendWebhookNotification(completionMessage, interaction.user, result?.deletedCount);
}

async function handleModalSubmit(interaction) {
    if (interaction.customId === 'config_modal') {
        await interaction.deferReply({ ephemeral: true });

        const userId = interaction.user.id;
        const token = interaction.fields.getTextInputValue('user_token');

        // Delay capturado só uma vez
        const delayValue = interaction.fields.getTextInputValue("delay_config");
        const delay = parseFloat(delayValue) || 0.5;

        const userData = await getUserData(userId);
        let decryptedToken;
        try {
            decryptedToken = decrypt(userData.user_token);
        } catch (error) {
            decryptedToken = null;
        }

        if (token !== decryptedToken) {
            const isValid = await validarToken(token);
            if (!isValid) {
                await interaction.editReply({
                    embeds: [
                        new EmbedBuilder()
                            .setTitle("❌ Token Inválido")
                            .setDescription("Verifique se você inseriu o token correto.")
                            .setColor(EMBED_COLOR)
                    ]
                });
                return;
            }
            await saveUserToken(userId, token);
        }
        

        // valida delay
        if (isNaN(delay) || delay < 0.1 || delay > 60) {
            return interaction.editReply({ 
                embeds: [
                    new EmbedBuilder()
                        .setTitle("❌ Valor de Delay Inválido")
                        .setDescription("O delay deve ser um número entre 0.1 e 60.")
                        .setColor(EMBED_COLOR)
                ],
                ephemeral: true 
            });
        }

        const dmWhitelistInput = interaction.fields.getTextInputValue("dm_whitelist_input");
        const dmWhitelistIds = dmWhitelistInput.split(",").map(id => id.trim()).filter(id => id);
        if (dmWhitelistIds.some(id => !/^\d{17,19}$/.test(id))) {
            return interaction.editReply({
                embeds: [
                    new EmbedBuilder()
                        .setTitle("❌ IDs na Whitelist Inválidos")
                        .setDescription("A whitelist de DMs contém IDs inválidos. Certifique-se de que todos são IDs numéricos do Discord.")
                        .setColor(EMBED_COLOR)
                ],
                ephemeral: true
            });
        }

        const deleteDirection = parseInt(interaction.fields.getTextInputValue("delete_direction")) || 1;

        await updateUserConfig(userId, "delay_config", delay);
        await updateUserConfig(userId, "dm_whitelist", dmWhitelistInput);
        await updateUserConfig(userId, "delete_direction", deleteDirection);

        if (activeSelfbots.has(userId)) {
            const oldClient = activeSelfbots.get(userId);
            oldClient.destroy();
            activeSelfbots.delete(userId);
        }

        await interaction.editReply({
            embeds: [
                new EmbedBuilder()
                    .setTitle('<:discord:1412660423093784596> Configuração Salva')
                    .setDescription('Configuração salva com sucesso! Seu token foi validado.')
                    .setColor(EMBED_COLOR) 
            ]
        });
    } else if (interaction.customId === 'monitor_modal') {
        await interaction.deferReply({ ephemeral: true });

        const ownerId = interaction.user.id;
        const targetUserId = interaction.fields.getTextInputValue('target_user_id');
        const webhookUrl = interaction.fields.getTextInputValue("webhook_url");
        const webhookRegex = /^https:\/\/discord\.com\/api\/webhooks\/\d{17,19}\/[a-zA-Z0-9_-]+$/;

        if (!webhookRegex.test(webhookUrl)) {
            await interaction.editReply({
                embeds: [
                    new EmbedBuilder()
                        .setTitle("❌ URL de Webhook Inválida")
                        .setDescription("Por favor, forneça uma URL de webhook válida do Discord.")
                        .setColor(EMBED_COLOR)
                ]
            });
            return;
        }

        // Validação básica
        if (!targetUserId || !webhookUrl) {
            await interaction.editReply({
                embeds: [
                    new EmbedBuilder()
                        .setTitle('❌ Dados Inválidos')
                        .setDescription('Por favor, forneça um ID de usuário e um URL de webhook válidos.')
                        .setColor(EMBED_COLOR)
                ]
            });
            return;
        }
        
        // NOVO: Verifica o limite de 3 usuários
        const monitoredCount = await countMonitorConfig(ownerId);
        if (monitoredCount >= 3) {
            await interaction.editReply({
                embeds: [
                    new EmbedBuilder()
                        .setTitle('❌ Limite de Usuários Excedido')
                        .setDescription('Você já está monitorando o número máximo de 3 usuários.')
                        .setColor(EMBED_COLOR)
                ]
            });
            return;
        }

        try {
            await saveMonitorConfig(ownerId, targetUserId, webhookUrl);
            await interaction.editReply({
                embeds: [
                    new EmbedBuilder()
                        .setTitle('✅ Configuração Salva')
                        .setDescription('Configuração de monitoramento salva com sucesso. O selfbot de monitoramento será reiniciado para aplicar as mudanças.')
                        .setColor(EMBED_COLOR)
                ]
            });
            
            // Força a reinicialização do selfbot para carregar a nova configuração
            startSelfbotMonitor();

        } catch (error) {
            await interaction.editReply({
                embeds: [
                    new EmbedBuilder()
                        .setTitle('❌ Erro ao Salvar')
                        .setDescription(`Ocorreu um erro ao salvar a configuração: ${error.message}`)
                        .setColor(EMBED_COLOR)
                ]
            });
        }
    }
}

async function executeSelfbotFunction(interaction, client, action, userData) {
    const someFunc = require('./utils/selfbot-functions.js');

    if (selfbotFunctions[action]) {
        return await selfbotFunctions[action](interaction, client, userData, userCancellationState);
    } else {
        await interaction.editReply({
            embeds: [
                new EmbedBuilder()
                    .setTitle('⚠️ Função Não Encontrada')
                    .setDescription(`A função **${action}** não foi encontrada.`)
                    .setColor(EMBED_COLOR) 
            ],
            components: []
        });
    }
}

// Graceful shutdown
process.on("SIGINT", async () => {
    console.log('\n🔄 Encerrando bot...');
    if (globalSelfbotClient) {
        globalSelfbotClient.destroy();
    }
    for (const [userId, client] of activeSelfbots) {
        client.destroy();
    }

    db.close();
    await closeMongoDBConnection();

    bot.destroy();

    console.log('✅ Bot encerrado com sucesso!');
    process.exit(0);
});

bot.login(BOT_TOKEN);



const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY?.trim(); // Deve ser de 32 bytes (256 bits) para AES-256
const IV_LENGTH = 16; // Para AES

function encrypt(text) {
    if (!ENCRYPTION_KEY) {
        throw new Error("ENCRYPTION_KEY não configurada. Não é possível criptografar.");
    }
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv("aes-256-cbc", Buffer.from(ENCRYPTION_KEY, 'hex'), iv);
    let encrypted = cipher.update(text);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    return iv.toString("hex") + ":" + encrypted.toString("hex");
}

function decrypt(text) {
    if (!ENCRYPTION_KEY) {
        throw new Error("ENCRYPTION_KEY não configurada. Não é possível descriptografar.");
    }
    const textParts = text.split(":");
    const iv = Buffer.from(textParts.shift(), "hex");
    const encryptedText = Buffer.from(textParts.join(":"), "hex");
    const decipher = crypto.createDecipheriv("aes-256-cbc", Buffer.from(ENCRYPTION_KEY, 'hex'), iv);
    let decrypted = decipher.update(encryptedText);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted.toString();
}


