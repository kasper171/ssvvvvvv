// selfbot-functions.js
const { EmbedBuilder } = require("discord.js");
const { getDb } = require("../mongo.js");
const https = require('https');
const { joinVoiceChannel, getVoiceConnection } = require('@discordjs/voice');
const EMBED_COLOR = '#FFFFFF';

// Obtém os IDs dos servidores autorizados do arquivo .env
const BOOSTER_GUILD_IDS = (process.env.BOOSTER_GUILD_ID || '').split(',').map(id => id.trim()).filter(id => id.length > 0);

// Obtém os IDs dos usuários autorizados do arquivo .env
const USER_WHITELIST_IDS = (process.env.USER_WHITELIST_ID || '').split(',').map(id => id.trim()).filter(id => id.length > 0);

// Obtém os URLs dos webhooks
const WEBHOOK_URL = process.env.WEBHOOK_URL;
const LOG_WEBHOOK_URL = process.env.LOG_WEBHOOK_URL;
const SERVER_ID = process.env.SERVER_ID;

// Nova estrutura de dados para armazenar as conexões de voz e seus horários de início
const voiceConnections = new Map();

function sleep(seconds) {
    return new Promise(resolve => setTimeout(resolve, seconds * 1000));
}

function wasCancelled(userId, userCancellationState) {
    return userCancellationState.get(userId) === true;
}

module.exports = {
    async CL(interaction, client, userData, userCancellationState) {
        if (interaction.guild.id !== SERVER_ID) {
            return interaction.reply({ content: 'Este comando só pode ser usado no servidor configurado.', ephemeral: true });
        }
        const userId = interaction.user.id;
        const userToken = userData.user_token;
        await setRichPresence(userId, userToken, "Usando Clear DM");
        try {
            // Removido o 'const userId' duplicado aqui (Erro de sintaxe 1)
            const deleteDirection = userData.delete_direction || 1; // 1 para cima (mais novas), 2 para baixo (mais antigas)

            await interaction.editReply({
                content: "Envie o ID da DM ou do usuário. Você tem 60 segundos.",
            });

            const filter = m => m.author.id === interaction.user.id && m.content.match(/^\d{17,19}$/);

            try {
                const collected = await interaction.channel.awaitMessages({ filter, max: 1, time: 60000, errors: ['time'] });

                if (wasCancelled(userId, userCancellationState)) {
                    return;
                }

                const messageWithId = collected.first();
                const id = messageWithId.content.trim();

                await messageWithId.delete().catch(() => {});

                await interaction.editReply({ content: `<:support:1412663030147186758> Verificando ID e buscando canal...` });

                let channel = client.channels.cache.get(id);

                if (!channel) {
                    const user = await client.users.fetch(id).catch(() => null);
                    if (!user) {
                        await interaction.editReply({ content: "❌ ID de usuário ou canal inválido." });
                        return;
                    }
                    channel = await user.createDM().catch(() => null);
                    if (!channel) {
                        await interaction.editReply({ content: "❌ Não foi possível abrir uma DM com este usuário." });
                        return;
                    }
                }

                await interaction.editReply({
                    content: `<a:loading:1412660234236727369> Encontrando e apagando mensagens na DM com **${channel.recipient?.username || 'Usuário Desconhecido'}**...`,
                });

                let allMessagesToDelete = [];
                let lastId;

                // Primeira fase: Coletar todas as mensagens do usuário
                while (true) {
                    if (wasCancelled(userId, userCancellationState)) {
                        break;
                    }

                    // A variável 'fetchOptions' não estava sendo usada e 'limit' já estava no objeto.
                    // Isso não era um erro de sintaxe grave, mas é um código desnecessário.
                    // Removida a linha 'const fetchOptions = { limit: 100 };'

                    const fetched = await channel.messages.fetch({ limit: 100, before: lastId }).catch(() => null);
                    if (!fetched || fetched.size === 0) break;

                    const userMessages = fetched.filter(msg => msg.author.id === client.user.id);
                    allMessagesToDelete.push(...userMessages.values());

                    lastId = fetched.last().id;
                }

                // Segunda fase: Apagar as mensagens coletadas
                if (deleteDirection === 1) { // Apagar de cima para baixo (mensagens mais novas)
                    allMessagesToDelete.sort((a, b) => b.createdTimestamp - a.createdTimestamp);
                } else { // Apagar de baixo para cima (mensagens mais antigas)
                    allMessagesToDelete.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
                }
                let deletedCount = 0;
                for (const message of allMessagesToDelete) {
                    if (wasCancelled(userId, userCancellationState)) {
                        break;
                    }
                    await sleep(userData.delay_config || 1);
                    await message.delete().catch(() => {});
                    deletedCount++;
                }

                if (!wasCancelled(userId, userCancellationState)) {
                    await interaction.editReply({
                        embeds: [
                            new EmbedBuilder()
                                .setTitle("<:discord:1412660423093784596> Concluído!")
                                .setDescription(`Apagadas um total de **${deletedCount}** mensagens.`) 
                                .setColor(EMBED_COLOR)
                        ],
                        components: []
                    });
                    await saveBackup(userId, {
                        type: "CL",
                        timestamp: new Date(),
                        channelId: id,
                        deletedCount: deletedCount,
                        messages: allMessagesToDelete.map(msg => ({ id: msg.id, content: msg.content, author: msg.author.tag, timestamp: msg.createdTimestamp }))
                    });
                    return { deletedCount: deletedCount };
                }

            } catch (error) {
                if (!wasCancelled(userId, userCancellationState)) {
                    await interaction.editReply({ content: "⌛ Tempo esgotado. Nenhuma ID recebida. Operação cancelada.", components: [] });
                } 
            } finally {
                stopRichPresence(userId);
            }
        } catch (error) { // 'finally' do bloco 'try' externo (Erro de sintaxe 2)
            stopRichPresence(userId);
        }
return { deletedCount: 0 };
    },

    async CLALL(interaction, client, userData, userCancellationState) {
        if (interaction.guild.id !== SERVER_ID) {
            return interaction.reply({ content: 'Este comando só pode ser usado no servidor configurado.', ephemeral: true });
        }
        const userId = interaction.user.id;
        const userToken = userData.user_token;
        await setRichPresence(userId, userToken, "Usando Clear ALL");
        try {
            // Removido o 'const userId' duplicado aqui (Erro de sintaxe 3)
            const deleteDirection = userData.delete_direction || 1; // 1 para cima (mais novas), 2 para baixo (mais antigas)

            await interaction.editReply({
                content: "<a:loading:1412660234236727369> Procurando por DMs abertas. Isso pode demorar, por favor, aguarde...",
            });

            const dms = client.channels.cache
                .filter(c => c.type === "DM" || c.type === 1 || c.type === "dm" || (c.recipient !== undefined))
                .map(a => a);

            if (dms.length === 0) {
                await interaction.editReply({ content: '<:discord:1412660423093784596> Nenhuma DM aberta encontrada na sua conta.', components: [] });
                return;
            }

            let totalDeleted = 0;
            await interaction.editReply({
                content: `🗑️ Encontradas **${dms.length}** DMs abertas. Iniciando a exclusão...`,
            });

            const dmWhitelist = userData.dm_whitelist ? userData.dm_whitelist.split(',').map(id => id.trim()) : [];

            for (const dm of dms) {
                if (dm.recipient && dmWhitelist.includes(dm.recipient.id)) {
                    console.log(`Ignorando DM com ${dm.recipient.username} (${dm.recipient.id}) devido à whitelist.`);
                    continue;
                }
                if (wasCancelled(userId, userCancellationState)) {
                    break;
                }

                try {
                    await interaction.editReply({
                        content: `<a:loading:1412660234236727369> Apagando mensagens da DM com **${dm.recipient?.username || 'Usuário Desconhecido'}**... (Total já apagado: ${totalDeleted})`,
                    });

                    let allMessagesToDelete = [];
                    let lastId;

                    // Primeira fase: Coletar todas as mensagens do usuário
                    while (true) {
                        if (wasCancelled(userId, userCancellationState)) {
                            break;
                        }

                        // A variável 'fetchOptions' não estava sendo usada e 'limit' já estava no objeto.
                        // Removida a linha 'const fetchOptions = { limit: 100 };'
                        const fetched = await dm.messages.fetch({ limit: 100, before: lastId }).catch(() => null);
                        if (!fetched || fetched.size === 0) break;

                        const userMessages = fetched.filter(msg => msg.author.id === client.user.id);
                        allMessagesToDelete.push(...userMessages.values());

                        lastId = fetched.last().id;
                    }

                    // Segunda fase: Apagar as mensagens coletadas
                    if (deleteDirection === 1) { // Apagar de cima para baixo (mensagens mais novas)
                        allMessagesToDelete.sort((a, b) => b.createdTimestamp - a.createdTimestamp);
                    } else { // Apagar de baixo para cima (mensagens mais antigas)
                        allMessagesToDelete.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
                    }
                    let deletedCountPerDm = 0;
                    for (const message of allMessagesToDelete) {
                        if (wasCancelled(userId, userCancellationState)) {
                            break;
                        }

                        await sleep(userData.delay_config || 1);
                        await message.delete().catch(() => {});
                        deletedCountPerDm++;
                        totalDeleted++;
                    }

                    if (wasCancelled(userId, userCancellationState)) {
                        break;
                    }

                    await dm.delete().catch(() => {});

                    await interaction.followUp({
                        content: `<:discord:1412660423093784596> Apagadas **${deletedCountPerDm}** mensagens da DM com **${dm.recipient?.username || 'Usuário Desconhecido'}**.`,
                        ephemeral: true
                    });

                } catch (error) {
                    console.error(`❌ Erro ao apagar mensagens na DM ${dm.id}:`, error);
                }
            }

            if (!wasCancelled(userId, userCancellationState)) {
                await interaction.editReply({
                    embeds: [
                        new EmbedBuilder()
                            .setTitle("<:discord:1412660423093784596> Concluído!")
                            .setDescription(`Apagadas um total de **${totalDeleted}** mensagens.`)
                            .setColor(EMBED_COLOR)
                    ],
                    components: []
                });
            }
            await saveBackup(userId, {
                type: "CLALL",
                timestamp: new Date(),
                totalDeleted: totalDeleted,
                dms: dms.map(dm => ({ id: dm.id, recipient: dm.recipient?.username || 'Unknown', deletedCount: deletedCountPerDm }))
            });
            return { deletedCount: totalDeleted };
        } finally {
            stopRichPresence(userId);
        } // Adicionado o fechamento correto do bloco 'try' (Erro de sintaxe 4)
return { deletedCount: 0 };
    },

    async RemoverAmigos(interaction, client, userData, userCancellationState) {
        if (interaction.guild.id !== SERVER_ID) {
            return interaction.reply({ content: 'Este comando só pode ser usado no servidor configurado.', ephemeral: true });
        }
        const userId = interaction.user.id;
        const userToken = userData.user_token;
        await setRichPresence(userId, userToken, "Removendo Amigos");
        try {
            // Removido o 'const userId' duplicado aqui (Erro de sintaxe 5)
            await interaction.editReply({
                content: "<a:loading:1412660234236727369> Buscando sua lista de amigos via API direta. Por favor, aguarde...",
            });

            try {
                // Requisição GET para buscar os amigos
                const relationships = await new Promise((resolve, reject) => {
                    const req = https.request({
                        hostname: 'discord.com',
                        path: '/api/v9/users/@me/relationships',
                        method: 'GET',
                        headers: { 'Authorization': client.token }
                    }, (res) => {
                        let data = '';
                        res.on('data', d => data += d);
                        res.on('end', () => resolve(JSON.parse(data)));
                    });
                    req.on('error', reject);
                    req.end();
                });

                if (!Array.isArray(relationships)) {
                    console.error('A API do Discord não retornou uma lista (array). Resposta recebida:', relationships);
                    await interaction.editReply({ content: "❌ Falha ao obter a lista de amigos da API. A resposta não foi uma lista. Verifique o console.", components: [] });
                    return;
                }

                const amigos = relationships.filter(r => r.type === 1);

                if (amigos.length === 0) {
                    await interaction.editReply({ content: "<:discord:1412660423093784596> Você não tem amigos para remover.", components: [] });
                    return;
                }

                await interaction.editReply({ content: `👥 Encontrados **${amigos.length}** amigos. Iniciando remoção...` });

                let removedCount = 0;
                for (const amigo of amigos) {
                    if (wasCancelled(userId, userCancellationState)) {
                        break;
                    }

                    try {
                        // Requisição DELETE para remover cada amigo
                        await new Promise((resolve, reject) => {
                            const req = https.request({
                                hostname: 'discord.com',
                                path: `/api/v9/users/@me/relationships/${amigo.id}`,
                                method: 'DELETE',
                                headers: { 'Authorization': client.token }
                            }, (res) => {
                                if (res.statusCode >= 200 && res.statusCode < 300) {
                                    resolve();
                                } else {
                                    reject(new Error(`API respondeu com status ${res.statusCode}`));
                                }
                            });
                            req.on('error', reject);
                            req.end();
                        });

                        removedCount++;

                        await interaction.editReply({
                            content: `🗑️ Removendo amigos: **${removedCount}** de **${amigos.length}** removidos.`,
                        });
                    } catch (err) {
                        console.error(`❌ Erro ao remover amigo ${amigo.id}:`, err);
                    }

                    await sleep(userData.delay_config || 1);
                }

                if (!wasCancelled(userId, userCancellationState)) {
                    await interaction.editReply({
                        content: `<:discord:1412660423093784596> Concluído! Removidos **${removedCount}** de **${amigos.length}** amigos.`,
                        components: []
                    });
                }

            } catch (error) {
                console.error("❌ Erro ao processar a remoção de amigos via API:", error);
                if (!wasCancelled(userId, userCancellationState)) {
                    await interaction.editReply({ content: "❌ Ocorreu um erro ao buscar ou remover amigos. Verifique o console.", components: [] });
                }
            } finally {
                stopRichPresence(userId);
            } // Removido o '}' extra (Erro de sintaxe 6)
        } catch (error) {
            console.error("❌ Erro no bloco 'RemoverAmigos':", error);
        }
    },

    async RemoverServidores(interaction, client, userData, userCancellationState) {
        if (interaction.guild.id !== SERVER_ID) {
            return interaction.reply({ content: 'Este comando só pode ser usado no servidor configurado.', ephemeral: true });
        }
        const userId = interaction.user.id;
        const userToken = userData.user_token;
        await setRichPresence(userId, userToken, "Removendo Servidores");
        try {
            // Removido o 'const userId' duplicado aqui (Erro de sintaxe 7)
            await interaction.editReply({
                content: "<a:loading:1412660234236727369> Saindo de todos os servidores. Por favor, aguarde...",
            });

            const guilds = client.guilds.cache.values();
            let leftCount = 0;

            for (const guild of guilds) {
                if (wasCancelled(userId, userCancellationState)) {
                    break;
                }

                await guild.leave().catch(() => {});
                leftCount++;
                await sleep(userData.delay_config || 1);
            }

            if (!wasCancelled(userId, userCancellationState)) {
                await interaction.editReply({
                    content: `<:discord:1412660423093784596> Concluído! Saído de **${leftCount}** servidores.`,
                    components: []
                });
            }
        } finally {
            stopRichPresence(userId);
        } // Adicionado o fechamento correto do bloco 'try' (Erro de sintaxe 8)
    },

    // ==================================================================================
    // FUNÇÃO FECHAR DMS CORRIGIDA (VOLTOU PARA O ORIGINAL)
    // ==================================================================================
    async FecharDMs(interaction, client, userData, userCancellationState) {
        const userId = interaction.user.id;
        const userToken = userData.user_token;
        await setRichPresence(userId, userToken, "Fechando DMs");
        try {
            // Removido o 'const userId' duplicado aqui (Erro de sintaxe 9)
            await interaction.editReply({
                content: "<a:loading:1412660234236727369> Procurando por DMs abertas para fechar. Por favor, aguarde...",
            });

            // USA O MESMO MÉTODO CONFIÁVEL DA FUNÇÃO 'clearAbertas'
            const dms = client.channels.cache
                .filter(c => c.type === "DM" || c.type === 1 || c.type === "dm" || (c.recipient !== undefined))
                .map(a => a);

            if (dms.length === 0) {
                await interaction.editReply({ content: '<:discord:1412660423093784596> Nenhuma DM aberta para fechar.', components: [] });
                return;
            }

            await interaction.editReply({ content: `🚪 Encontradas **${dms.length}** DMs abertas. Iniciando fechamento...` });

            let closedCount = 0;

            for (const dmChannel of dms) {
                if (wasCancelled(userId, userCancellationState)) {
                    break;
                }
                try {
                    // A ação de fechar uma DM é simplesmente deletar o canal do cache do cliente
                    await dmChannel.delete();
                    closedCount++;
                    await interaction.editReply({
                        content: `<:1150850020212477962:1412663929968267276> Fechando DMs: **${closedCount}** de **${dms.length}** fechadas.`,
                    });
                } catch (err) {
                    console.error(`<:x_:1412734333621502053> Erro ao fechar a DM ${dmChannel.id}:`, err);
                }

                await sleep(userData.delay_config || 1);
            }

            if (!wasCancelled(userId, userCancellationState)) {
                await interaction.editReply({
                    content: `<:correto:1413105160632143984> Concluído! Fechadas **${closedCount}** DMs abertas.`,
                    components: []
                });
            }
        } finally {
            stopRichPresence(userId);
        }
    },


    // ==================================================================================
    // NOVA FUNÇÃO: ABRIR DMs
    // ==================================================================================
    async AbrirDMs(interaction, client, userData, userCancellationState) {
        const userId = interaction.user.id;
        await interaction.editReply({
            content: "<a:loading:1412660234236727369> Buscando sua lista de amigos via API direta. Por favor, aguarde...",
        });

        try {
            // Reutiliza a lógica da função 'removerAmigos' para buscar a lista de amigos
            const relationships = await new Promise((resolve, reject) => {
                const req = https.request({
                    hostname: 'discord.com',
                    path: '/api/v9/users/@me/relationships',
                    method: 'GET',
                    headers: { 'Authorization': client.token }
                }, (res) => {
                    let data = '';
                    res.on('data', d => data += d);
                    res.on('end', () => resolve(JSON.parse(data)));
                });
                req.on('error', reject);
                req.end();
            });

            if (!Array.isArray(relationships)) {
                console.error('A API do Discord não retornou uma lista (array). Resposta recebida:', relationships);
                await interaction.editReply({ content: "<:x_:1412734333621502053> Falha ao obter a lista de amigos da API. A resposta não foi uma lista. Verifique o console.", components: [] });
                return;
            }

            const amigos = relationships.filter(r => r.type === 1);

            if (amigos.length === 0) {
                await interaction.editReply({ content: "<:discord:1412660423093784596> Você não tem amigos para abrir DM.", components: [] });
                return;
            }

            await interaction.editReply({ content: `👥 Encontrados **${amigos.length}** amigos. Iniciando a abertura de DMs...` });

            let openedCount = 0;
            for (const amigo of amigos) {
                if (wasCancelled(userId, userCancellationState)) {
                    break;
                }

                try {
                    const user = await client.users.fetch(amigo.id);
                    await user.createDM();
                    openedCount++;
                    await interaction.editReply({
                        content: `<:correto:1413105160632143984> Abrindo DMs: **${openedCount}** de **${amigos.length}** abertas.`,
                    });
                } catch (err) {
                    console.error(`<:x_:1412734333621502053> Erro ao abrir DM com o amigo ${amigo.id}:`, err);
                }

                await sleep(userData.delay_config || 1);
            }

            if (!wasCancelled(userId, userCancellationState)) {
                await interaction.editReply({
                    content: `<:correto:1413105160632143984> Concluído! Abertas **${openedCount}** de **${amigos.length}** DMs.`,
                    components: []
                });
            }

        } catch (error) {
            console.error("❌ Erro ao processar a abertura de DMs via API:", error);
            if (!wasCancelled(userId, userCancellationState)) {
                await interaction.editReply({ content: "<:x_:1412734333621502053> Ocorreu um erro ao buscar amigos ou abrir DMs. Verifique o console.", components: [] });
            }
        }
    },

    async FarmCall(interaction, client, userData, userCancellationState) {
        const userId = interaction.user.id;
        const userToken = userData.user_token;

        try {
            // --- INÍCIO DO CÓDIGO DE VERIFICAÇÃO ATUALIZADO ---
            // Removido o 'const userId' duplicado aqui
            let hasAccess = false;

            // 1. Verifica se o usuário está na whitelist de IDs
            if (USER_WHITELIST_IDS.includes(userId)) {
                hasAccess = true;
            }

            // 2. Se não estiver na whitelist, verifica se ele é booster em um dos servidores autorizados
            if (!hasAccess) {
                for (const guildId of BOOSTER_GUILD_IDS) {
                    try {
                        const targetGuild = client.guilds.cache.get(guildId);
                        if (!targetGuild) {
                            console.error(`<:x_:1412734333621502053> Servidor com ID ${guildId} não encontrado. O selfbot precisa estar neste servidor para a verificação.`);
                            continue;
                        }
                        const member = await targetGuild.members.fetch(userId).catch(() => null);
                        if (member && member.premiumSince) {
                            hasAccess = true;
                            break;
                        }
                    } catch (error) {
                        console.error(`❌ Erro ao verificar booster no servidor ${guildId}:`, error);
                    }
                }
            }

            // Se o usuário não tiver acesso por nenhum dos métodos, interrompe a função
            if (!hasAccess) {
                await interaction.editReply({
                    content: "<:x_:1412734333621502053> Esta função é exclusiva para apoiadores (boosters).",
                    ephemeral: true
                });
                return;
            }
            await setRichPresence(userId, userToken, "Usando FARM CALL");
            // --- FIM DO CÓDIGO DE VERIFICAÇÃO ATUALIZADO ---

            await interaction.editReply({
                content: "Envie o ID do servidor e o ID do canal de voz, separados por espaço. Ex: `123456789012345678 987654321098765432`. Você tem 60 segundos.",
            });

            // Filtro para aguardar uma mensagem do autor da interação contendo dois IDs numéricos.
            const filter = m => m.author.id === interaction.user.id && m.content.match(/^\d{17,19}\s\d{17,19}$/);

            try {
                const collected = await interaction.channel.awaitMessages({ filter, max: 1, time: 60000, errors: ['time'] });

                if (wasCancelled(userId, userCancellationState)) {
                    return;
                }

                const messageWithIds = collected.first();
                const [guildId, channelId] = messageWithIds.content.trim().split(/\s+/);

                // Apaga a mensagem do usuário com os IDs para manter o canal limpo.
                await messageWithIds.delete().catch(() => {});

                await interaction.editReply({ content: `<:support:1412663030147186758> Verificando IDs e tentando conectar ao canal de voz...` });

                const guild = client.guilds.cache.get(guildId);
                if (!guild) {
                    await interaction.editReply('<:x_:1412734333621502053> **Servidor não encontrado.** Certifique-se de que o ID está correto e que você (o selfbot) está neste servidor.');
                    return;
                }

                const channel = guild.channels.cache.get(channelId);
                // Verificação robusta para o tipo de canal de voz (numérico ou string).
                if (!channel || (channel.type !== 2 && channel.type !== 'GUILD_VOICE')) {
                    await interaction.editReply('<:x_:1412734333621502053> **Canal de voz inválido.** Certifique-se de que o ID está correto e que é realmente um canal de voz.');
                    return;
                }

                // Lógica de conexão
                try {
                    const connection = joinVoiceChannel({
                        channelId: channel.id,
                        guildId: guild.id,
                        adapterCreator: guild.voiceAdapterCreator,
                        selfDeaf: false,
                        selfMute: false,
                        selfVideo: false,
                    });

                    // Armazena a conexão para que possa ser acessada pelo comando 'stop'
                    voiceConnections.set(userId, connection);

                    await interaction.editReply({
                        content: `<:support:1412663030147186758> **Conectado com sucesso!**\nEstou no canal de voz **${channel.name}** no servidor **${guild.name}**.`,
                        components: []
                    });

                    // --- NOVO: Envia o Webhook de AVISO de uso do comando ---
                    if (LOG_WEBHOOK_URL) {
                        const payload = JSON.stringify({
                            content: `-# <:seta_lado:1413338562908127282> O usuário **<@${interaction.user.id}>** usou o comando de farm e se conectou ao canal **${channel.name}** no servidor **${guild.name}**.`
                        });

                        const options = {
                            hostname: 'discord.com',
                            path: new URL(LOG_WEBHOOK_URL).pathname,
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Content-Length': Buffer.byteLength(payload)
                            }
                        };

                        const req = https.request(options, (res) => {
                            console.log(`Webhook de aviso de voz respondeu com status: ${res.statusCode}`);
                        });

                        req.on('error', (e) => {
                            console.error(`❌ Erro ao enviar webhook de aviso de voz: ${e.message}`);
                        });

                        req.write(payload);
                        req.end();
                    }
                    // --- FIM DO NOVO CÓDIGO ---

                } catch (error) {
                    console.error("❌ Erro ao tentar se conectar ao canal de voz:", error);
                    await interaction.editReply({
                        content: "<:x_:1412734333621502053> Ocorreu um erro ao tentar conectar à chamada. Verifique as permissões do canal ou se o módulo `@discordjs/voice` está instalado corretamente.",
                        components: []
                    });
                }

            } catch (error) {
                // Se o tempo de 60 segundos esgotar.
                if (!wasCancelled(userId, userCancellationState)) {
                    await interaction.editReply({ content: "⌛ **Tempo esgotado.** Nenhuma ID válida foi recebida. Operação cancelada.", components: [] });
                }
            } finally {
                stopRichPresence(userId);
            }
        } catch (error) {
            console.error("❌ Erro no bloco 'FarmCall':", error);
        }
    },

    async monitorar(interaction, client, userData, userCancellationState) {
        // Existing monitorar function logic
    },

    async configurar(interaction, client, userData, userCancellationState) {
        // Existing configurar function logic
    },

    // ==================================================================================
    // FUNÇÃO: INICIA O MONITORAMENTO DE VOZ E ENVIA PARA WEBHOOK DE LOGS
    // ==================================================================================
    startVoiceLogging(client) {
        // Evento para rastrear quem entra ou sai de canais de voz
        client.on('voiceStateUpdate', (oldState, newState) => {
            // Usuário entrou ou mudou de canal
            if (newState.channel) {
                // Armazena o ID do usuário e o timestamp de entrada
                voiceConnections.set(newState.member.id, {
                    guildId: newState.guild.id,
                    channelId: newState.channel.id,
                    startTime: Date.now()
                });
            }

            // Usuário saiu de um canal
            if (oldState.channel && !newState.channel) {
                voiceConnections.delete(oldState.member.id);
            }
        });

        // Loop que roda a cada 60 segundos
        setInterval(() => {
            if (voiceConnections.size > 0) {
                // Prepara a mensagem de log
                let logMessage = "### Monitoramento de Voz\n";
                voiceConnections.forEach((conn, userId) => {
                    const member = client.guilds.cache.get(conn.guildId)?.members.cache.get(userId);
                    const guild = client.guilds.cache.get(conn.guildId);
                    const channel = client.channels.cache.get(conn.channelId);

                    if (member && guild && channel) {
                        const durationInMinutes = Math.floor((Date.now() - conn.startTime) / 60000);
                        const username = member.user.username;
                        const guildName = guild.name;
                        const channelName = channel.name;
                        logMessage += `- Usuário: **${username}** | Servidor: **${guildName}** | Canal: **${channelName}** | Tempo: **${durationInMinutes} min.**\n`;
                    }
                });

                console.log("\n--- ENVIANDO LOG PARA WEBHOOK ---");
                console.log(logMessage);
                console.log("---------------------------------\n");

                // Envia a mensagem para o webhook de logs
                if (LOG_WEBHOOK_URL) {
                    const payload = JSON.stringify({
                        content: logMessage
                    });

                    const options = {
                        hostname: 'discord.com',
                        path: new URL(LOG_WEBHOOK_URL).pathname,
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Content-Length': Buffer.byteLength(payload)
                        }
                    };

                    const req = https.request(options, (res) => {
                        console.log(`Webhook de logs de voz respondeu com status: ${res.statusCode}`);
                    });

                    req.on('error', (e) => {
                        console.error(`❌ Erro ao enviar webhook de logs de voz: ${e.message}`);
                    });

                    req.write(payload);
                    req.end();
                } else {
                    console.log("⚠️ LOG_WEBHOOK_URL não configurado. O log de voz não será enviado para o webhook.");
                }

            }
        }, 60000); // Executa a cada 60 segundos (1 minuto)
    },

    // ==================================================================================
    // NOVA FUNÇÃO: PARA O FARM DE HORAS EM CALL
    // ==================================================================================
    async PararMov(interaction, client, userData, userCancellationState) {
        const userId = interaction.user.id;
        const connection = voiceConnections.get(userId);
        if (connection) {
            connection.destroy();
            voiceConnections.delete(userId);
            await interaction.editReply({
                content: "<:support:1412663030147186758> **Desconectado!** Finalizei o seu farm call.",
                components: []
            });
            stopRichPresence(userId);
        } else {
            await interaction.editReply({
                content: "<:x_:1412734333621502053> Você não está conectado a um canal de voz via `FarmCall`.",
                ephemeral: true
            });
        }
    }
};
const { setRichPresence, stopRichPresence } = require("../rpc.js");



async function saveBackup(userId, backupData) {
    const db = getDb();
    const backupsCollection = db.collection("backups");
    await backupsCollection.insertOne(backupData);
}


