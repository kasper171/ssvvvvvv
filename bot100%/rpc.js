const { Client, RichPresence } = require("discord.js-selfbot-v13");
const crypto = require("crypto");

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY?.trim(); // Deve ser de 32 bytes (256 bits) para AES-256
const IV_LENGTH = 16; // Para AES

function encrypt(text) {
    if (!ENCRYPTION_KEY) {
        throw new Error("ENCRYPTION_KEY não configurada. Não é possível criptografar.");
    }
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv("aes-256-cbc", Buffer.from(ENCRYPTION_KEY, "hex"), iv);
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
    const decipher = crypto.createDecipheriv("aes-256-cbc", Buffer.from(ENCRYPTION_KEY, "hex"), iv);
    let decrypted = decipher.update(encryptedText);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted.toString();
}

const rpcClients = new Map();

async function setRichPresence(userId, userToken, activityDetails) {
    if (rpcClients.has(userId)) {
        const client = rpcClients.get(userId);
        if (client.readyAt) {
            // A função updatePresence agora é assíncrona, então usamos await
            await updatePresence(client, activityDetails);
        }
        return;
    }

    const client = new Client();

    client.on("ready", async () => { // Marcamos o evento "ready" como async
        console.log(`Cliente RPC para ${client.user.username} está pronto!`);
        rpcClients.set(userId, client);
        // Usamos await aqui também
        await updatePresence(client, activityDetails);
    });

    client.on("error", (error) => {
        console.error(`Erro no cliente RPC para o usuário ${userId}:`, error);
        stopRichPresence(userId);
    });

    client.on("disconnect", () => {
        console.log(`Cliente RPC para o usuário ${userId} foi desconectado.`);
        stopRichPresence(userId);
    });

    try {
        const decryptedToken = decrypt(userToken);
        await client.login(decryptedToken);
    } catch (error) {
        console.error(`Falha ao fazer login no cliente RPC para o usuário ${userId}. Verifique o token.`, error);
        rpcClients.delete(userId);
    }
}

/**
 * Função interna para definir os detalhes do Rich Presence.
 * A função agora é "async" para poder usar "await".
 * @param {Client} client - A instância do cliente self-bot.
 * @param {string} activityDetails - O texto dos detalhes da atividade.
 */
async function updatePresence(client, activityDetails) {
    try {
        // --- CORREÇÃO APLICADA AQUI ---
        // 1. Primeiro, obtemos a URL externa formatada para o Discord.
        const externalAsset = await RichPresence.getExternal(
            client,
            "1392674585098457128", // O ID da sua aplicação
            "https://i.imgur.com/uwwkAnX.png" // A URL da imagem que você quer usar
          );

        // 2. Agora, criamos o Rich Presence usando a URL processada.
        const presence = new RichPresence(client)
            .setApplicationId("1392674585098457128")
            .setType("PLAYING")
            .setName("meow cl")
            .setDetails(activityDetails)
            // Usamos o caminho retornado pela função getExternal
            .setAssetsLargeImage(externalAsset[0].external_asset_path)
            .setAssetsLargeText("meow cl")
            .setStartTimestamp(Date.now())
            // ✅ Adicionando botão de convite
            .addButton("Join our Discord", "https://discord.gg/kYTdHxaDmv" );

        client.user.setPresence({ activities: [presence] });
        console.log(`Rich Presence atualizado para ${client.user.username}: ${activityDetails}`);

    } catch (error) {
        console.error("Falha ao atualizar o Rich Presence:", error);
        // Se houver erro ao buscar a imagem, por exemplo, podemos tentar de novo ou apenas logar.
    }
}

function stopRichPresence(userId) {
    const client = rpcClients.get(userId);
    if (client) {
        client.destroy();
        rpcClients.delete(userId);
        console.log(`Cliente RPC para o usuário ${userId}, Finalizou e foi Removido.`);
    }
}

module.exports = { setRichPresence, stopRichPresence };
