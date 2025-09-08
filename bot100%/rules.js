require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

const CHANNEL_ID = '1414247288490033313'; // substitua pelo ID do canal que deseja enviar
const DISCORD_GUIDELINES_URL = 'https://discord.com/guidelines';

client.once('ready', () => {
  console.log(`Logado como ${client.user.tag}`);

  const channel = client.channels.cache.get(CHANNEL_ID);
  if (!channel) {
    console.error('Canal não encontrado. Verifique o ID.');
    return;
  }

  const embed = new EmbedBuilder()
    .setTitle('<:bot1:1414260877900648448> **Regras e Segurança do Servidor**')
    .setDescription(
      `-# <:numb1:1414257886338744351> Siga sempre as [diretrizes do Discord](${DISCORD_GUIDELINES_URL}).\n` +
      `-# <:numb2:1414257887685120140> Evite spam ou mensagens repetitivas.\n` +
      `-# <:numb3:1414257889220100157> Respeito mútuo é essencial para todos.\n` +
      `-# <:numb4:1414257890851553300> Não poste conteúdo ofensivo ou impróprio.\n` +
      `-# <:numb5:1414257892634263702> Não faça promoção de outros servidores sem autorização.\n` +
      `-# <:numb6:1414257894500864090> Mantenha uma postura civilizada em todas as interações.\n\n` +
      `-# Nosso bot é **100% gratuito**, desenvolvido com **foco total no desempenho e segurança dos usuários**.\n` +
      `-# Nenhum token é armazenado em texto puro; todos são guardados com **criptografia completa**, garantindo a proteção das suas informações.\n\n` +
      `-# Sua confiança e segurança são nossa prioridade!`
    )
    .setColor('#FFFFFF')
    .setFooter({ text: 'Meow - discord.gg/meowgg', iconURL: 'https://i.imgur.com/uwwkAnX.png' })
    .setThumbnail('https://i.imgur.com/uwwkAnX.png');

  const button = new ButtonBuilder()
    .setLabel('Diretrizes do Discord')
    .setStyle(ButtonStyle.Link)
    .setURL(DISCORD_GUIDELINES_URL);

  const row = new ActionRowBuilder().addComponents(button);

  channel.send({ embeds: [embed], components: [row] })
    .then(() => console.log('Embed com botão enviado com sucesso!'))
    .catch(console.error);
});

client.login(process.env.BOT_TOKEN);
