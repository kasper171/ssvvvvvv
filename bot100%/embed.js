require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

// A ID do canal onde o embed será enviado
const CHANNEL_ID = '1414247354017775789';

client.once('ready', async () => {
  console.log(`Bot conectado como ${client.user.tag}`);

  try {
    const channel = client.channels.cache.get(CHANNEL_ID);

    if (!channel) {
      console.error('ID do canal inválida. Verifique a constante CHANNEL_ID.');
      client.destroy();
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle('<:bot2:1414254779336495318> Meow Bot - Nossas Funções')
      .setColor('#FAFAFA')
      .setImage('https://i.imgur.com/uwwkAnX.png') // AQUI: A URL da imagem do Imgur
      .setDescription('** **')
      .setTimestamp()
      .setFooter({ text: 'Meow - discord.gg/meowgg', iconURL: 'https://i.imgur.com/uwwkAnX.png' })
      .addFields(
        { name: '**<:998607318893723798:1412663035448918056> CL**', value: '-# Apaga as mensagens diretas com **um usuário específico**. Pode configurar delay, whitelist e ordem de exclusão para maior controle.' },
        { name: '', value: ' ' },
        { name: '**<:998607318893723798:1412663035448918056> CL ALL**', value: '-# Apaga **todas as DMs da conta** com todos os usuários. Recurso potente para limpeza geral, com suporte a delay e whitelist.' },
        { name: '', value: ' ' },
        { name: '**<:998607318893723798:1412663035448918056> Mov Call**', value: '-# Mantém sua conta conectada em uma call de voz, mesmo sem interação. Ideal para presença constante.' },
        { name: '', value: ' ' },
        { name: '**<:998607318893723798:1412663035448918056> Remover Amigos**', value: '-# Remove **todos os amigos** da conta em massa de forma rápida.' },
        { name: '', value: ' ' },
        { name: '**<:998607318893723798:1412663035448918056> Sair de Servidores**', value: '-# Remove sua conta de **todos os servidores** em que estiver.' },
        { name: '', value: ' ' },
        { name: '**<:998607318893723798:1412663035448918056> Abrir DMs**', value: '-# Abre todas as conversas diretas fechadas da conta.' },
        { name: '', value: ' ' },
        { name: '**<:998607318893723798:1412663035448918056> Fechar DMs**', value: '-# Fecha todas as DMs abertas da conta.' },
        { name: '', value: ' ' },
        { name: '**<:998607318893723798:1412663035448918056> Anti Corno/Tracker**', value: '-# Monitora a atividade de um usuário específico usando webhook. Acompanha mensagens, chamadas e entrada/saída de servidores.' },
                { name: '', value: ' ' },
        { name: '<:998607318893723798:1412663035448918056> Acesse seu painel digitando /painel, remova monitoramentos com /rm @usuario ou veja a lista de monitoramentos com /lm.', value: ' ' },

      );

    await channel.send({ embeds: [embed] }); // Removido o `files`
    console.log('Embed enviado com sucesso!');

  } catch (error) {
    console.error('Ocorreu um erro ao enviar o embed:', error);
  } finally {
    client.destroy();
    console.log('Cliente desconectado.');
  }
});

client.login(process.env.BOT_TOKEN);