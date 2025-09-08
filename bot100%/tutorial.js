const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const path = require('path');

const TUTORIAL_CHANNEL_ID = process.env.TUTORIAL_CHANNEL_ID;

// Caminho do vídeo que você quer enviar
const tutorialVideoPath = path.join(__dirname, 'tutorial.mp4');
// OBS: Substitua esta URL pelo link do seu vídeo hospedado em um serviço externo (YouTube, Google Drive, etc.)
const tutorialVideoUrl = 'https://drive.google.com/file/d/SUA_URL_AQUI/view?usp=sharing'; 

const tutorialContent = {
    'pegar_token': {
        title: '<:bot1:1414260877900648448> **Tutorial: Como pegar seu token**',
        description: `-# <:numb1:1414257886338744351> Abra o navegador e acesse https://discord.gg/login. Faça login na sua conta.\n
-# <:numb2:1414257887685120140> Copie o comando JavaScript:** No canal **#about**, encontre e copie o comando fornecido.\n
-# <:numb3:1414257889220100157> Cole o comando na barra de pesquisa do navegador.\n
-# <:numb4:1414257890851553300> Remova os três \`\`\` do início e do fim do código.\n
-# <:numb5:1414257892634263702> No início, escreva \`javascript:\` e pressione **Enter** ou clique no link que aparecer.\n
-# <:numb6:1414257894500864090> Você será redirecionado para copiar seu token com segurança.\n
-# <:998607318893723798:1412663035448918056> Dúvidas? Veja o vídeo abaixo para acompanhamento.
-# <:998607318893723798:1412663035448918056> Nunca compartilhe seu token com ninguém.`
    },
    'tracker': {
        title: '<:bot1:1414260877900648448> **Tutorial: Tracker/Anti Corno**',
        description: `-# <:numb1:1414257886338744351> Crie um servidor privado para o bot.\n
-# <:numb2:1414257887685120140> Vá nas configurações do canal de texto.\n
-# <:numb3:1414257889220100157> Selecione a aba **'Integrações'** e clique em **'Criar Webhook'**.\n
-# <:numb4:1414257890851553300> Copie o link do webhook gerado.\n
-# <:numb5:1414257892634263702> Agora, configure o bot usando o link copiado para ativar o **Tracker**.\n
-# <:998607318893723798:1412663035448918056> Dúvidas? Veja o vídeo abaixo para acompanhamento.
-# <:998607318893723798:1412663035448918056> Nunca compartilhe seu token com ninguém.`
    },
    'uso_bot': {
        title: '<:bot1:1414260877900648448> **Tutorial: Como usar o bot**',
        description: `-# <:numb1:1414257886338744351> Após pegar seu token, digite o comando \`/painel\`.\n
-# <:numb2:1414257887685120140> Na primeira opção, configure seu token.\n
-# <:numb3:1414257889220100157> Em **'DELAY'**, o valor padrão é **1**. Configure a seu gosto.\n
-# <:numb4:1414257890851553300> Na opção **'WHITELIST'**, você pode adicionar IDs de usuários separados por vírgula para ignorá-los.\n
-# <:numb5:1414257892634263702> Escolha se quer apagar as mensagens **de cima para baixo** ou **de baixo para cima**.\n
-# <:numb6:1414257894500864090> Para trocar o token, basta apagar o anterior no formulário e colar um novo.\n
-# <:998607318893723798:1412663035448918056> Dúvidas? Veja o vídeo abaixo para acompanhamento.
-# <:998607318893723798:1412663035448918056> Nunca compartilhe seu token com ninguém.`
    }
};

async function sendTutorialEmbed(channel) {
    const embed = new EmbedBuilder()
        .setColor("#FFFFFF")
        .setTitle('<:bot2:1414254779336495318> Meow Tutorial Basico')
        .setThumbnail('https://i.imgur.com/uwwkAnX.png')
        .setDescription("**<:998607318893723798:1412663035448918056> Selecione um dos tutoriais abaixo para aprender a usar o bot.**\n\n-# <:seta_lado:1413338562908127282> Atenção: Para garantir a segurança e a privacidade da sua conta, redefina sua senha para resetar seu token.")
        .setTimestamp()
        .setFooter({ text: 'Meow - discord.gg/meowgg', iconURL: 'https://i.imgur.com/uwwkAnX.png' });

    const row = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId('tutorial_pegar_token')
                .setLabel('Token')
                .setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId('tutorial_tracker')
                .setLabel('Tracker')
                .setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId('tutorial_uso_bot')
                .setLabel('Uso do Bot')
                .setStyle(ButtonStyle.Secondary)
        );

    // Envia a mensagem com o embed e os botões
    await channel.send({ embeds: [embed], components: [row] });
}

async function handleTutorialInteraction(interaction) {
    const customId = interaction.customId;
    const tutorialKey = customId.replace('tutorial_', '');
    const content = tutorialContent[tutorialKey];

    if (content) {
        const tutorialEmbed = new EmbedBuilder()
            .setColor("#FFFFFF")
            .setTitle(content.title)
            .setDescription(content.description)
            .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
            .setTimestamp()
            .setFooter({ text: 'Meow - discord.gg/meowgg', iconURL: 'https://i.imgur.com/uwwkAnX.png' });

        // Envia o embed com o vídeo na primeira mensagem efêmera
        if (tutorialKey === 'pegar_token') {
            await interaction.reply({ embeds: [tutorialEmbed], files: [tutorialVideoPath], ephemeral: true });
            
            // Envia o código em uma segunda mensagem efêmera, para que possa ser copiado facilmente.
            await interaction.followUp({
                content: `\`\`\`javascript:(()=>{try{const mod=webpackChunkdiscord_app.push([[Symbol()],{},e=>e]).c["213919"];const token=mod?.exports?.getToken?.();if(!token||typeof token!=="string")return alert("❌ Token não encontrado.");const html=\`<html><body><p style='font-size:20px;font-weight:bold;'>Seu token está abaixo:</p><div style='padding:10px;background:#f0f0f0;border:1px solid #666;border-radius:5px;'>Token: <span style='color:red;font-weight:bold;font-size:18px;'>\${token}</span></div></body></html>\`;const popup=window.open("","_blank");popup.document.write(html);popup.document.close();}catch(e){alert("Erro ao capturar o token.");}})();
\`\`\`
`,
                ephemeral: true
            });
        } else {
            // Envia a mensagem do tutorial para os outros botões
            await interaction.reply({ embeds: [tutorialEmbed], ephemeral: true });
        }
    } else {
        await interaction.reply({ content: 'Tutorial não encontrado.', ephemeral: true });
    }
}

module.exports = {
    sendTutorialEmbed,
    handleTutorialInteraction,
    TUTORIAL_CHANNEL_ID
};
