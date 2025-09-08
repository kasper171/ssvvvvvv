const { Client, GatewayIntentBits } = require('discord.js');
const { fetch } = require('undici');
const sqlite3 = require('sqlite3').verbose();

// Lista de insígnias raras e seus respectivos IDs
const RARE_BADGES = {
    'EARLY_SUPPORTER': 512,
    'VERIFIED_DEVELOPER': 131072,
    'BUG_HUNTER_LEVEL_1': 4,
};

// **Substitua estes IDs pelos IDs reais do seu servidor e cargos**
const GUILD_ID = '1400875368529006752'; 
const ROLES = {
    'EARLY_SUPPORTER': '1412959799456301097', 
    'VERIFIED_DEVELOPER': '1412959955295797339', 
    'BUG_HUNTER_LEVEL_1': '1412960102956138626', 
};

// Conecte-se ao banco de dados SQLite
const db = new sqlite3.Database('./data/badges.db');

db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS verified_users (
        user_id TEXT PRIMARY KEY,
        early_supporter INTEGER DEFAULT 0,
        verified_developer INTEGER DEFAULT 0,
        bug_hunter_level_1 INTEGER DEFAULT 0
    )`);
});

/**
 * Verifica as insígnias de um usuário usando a API do Discord.
 * @param {string} userId O ID do usuário.
 * @returns {Promise<number>} O valor `public_flags` do usuário.
 */
async function getUserBadges(userId) {
    try {
        const response = await fetch(`https://discord.com/api/v10/users/${userId}`, {
            headers: {
                Authorization: `Bot ${process.env.BOT_TOKEN}`,
                'Content-Type': 'application/json',
            },
        });
        const data = await response.json();
        return data.public_flags || 0;
    } catch (error) {
        console.error(`❌ Erro ao buscar insígnias para o usuário ${userId}:`, error);
        return 0;
    }
}

/**
 * Atribui cargos a um membro do servidor com base em suas insígnias raras.
 * @param {object} member O objeto GuildMember.
 */
async function assignRolesToMember(member) {
    if (member.user.bot) return;

    const publicFlags = await getUserBadges(member.user.id);
    if (publicFlags === 0) return;

    let updatedRoles = false;
    const badgesFound = {};
    const dbUpdateValues = [member.user.id];

    for (const [badgeName, badgeValue] of Object.entries(RARE_BADGES)) {
        if ((publicFlags & badgeValue) === badgeValue) {
            const roleId = ROLES[badgeName];
            if (roleId && !member.roles.cache.has(roleId)) {
                try {
                    await member.roles.add(roleId);
                    console.log(`✅ Atribuído o cargo "${badgeName}" para ${member.user.tag}`);
                    updatedRoles = true;
                } catch (error) {
                    console.error(`❌ Erro ao atribuir o cargo ${roleId} para ${member.user.tag}:`, error);
                }
            }
            badgesFound[badgeName] = 1;
        } else {
            badgesFound[badgeName] = 0;
        }
    }

    // Salva o estado de verificação no banco de dados
    if (updatedRoles) {
        const dbUpdateQuery = 'INSERT OR REPLACE INTO verified_users (user_id, early_supporter, verified_developer, bug_hunter_level_1) VALUES (?, ?, ?, ?)';
        db.run(dbUpdateQuery, [member.user.id, badgesFound['EARLY_SUPPORTER'], badgesFound['VERIFIED_DEVELOPER'], badgesFound['BUG_HUNTER_LEVEL_1']], (err) => {
            if (err) {
                console.error('❌ Erro ao salvar dados no banco de dados:', err);
            } else {
                console.log(`💾 Dados de insígnias para ${member.user.tag} salvos no banco de dados.`);
            }
        });
    }
}

/**
 * Itera sobre todos os membros do servidor e atribui os cargos de insígnias raras.
 * @param {Client} client O cliente do bot.
 */
async function assignRolesToAllMembers(client) {
    console.log('🔄 Iniciando verificação de insígnias para todos os membros...');
    
    const guild = await client.guilds.fetch(GUILD_ID);
    if (!guild) {
        console.error(`❌ Servidor com ID ${GUILD_ID} não encontrado. Verifique se o ID está correto.`);
        return;
    }

    // Busca os membros da tabela do banco de dados para evitar reprocessamento
    const verifiedUsers = await new Promise((resolve, reject) => {
        db.all('SELECT user_id FROM verified_users', [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows.map(row => row.user_id));
        });
    });

    const members = await guild.members.fetch();
    let count = 0;
    
    for (const member of members.values()) {
        if (member.user.bot || verifiedUsers.includes(member.user.id)) {
            continue;
        }

        await assignRolesToMember(member);
        count++;

        // Pequeno delay para evitar o rate limit da API do Discord
        await new Promise(resolve => setTimeout(resolve, 500)); 
    }

    console.log(`✅ Verificação de insígnias concluída. ${count} membro(s) processado(s).`);
}

module.exports = {
    assignRolesToMember,
    assignRolesToAllMembers,
};