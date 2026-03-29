/**
 * Handler pour la soumission du modal de broadcast.
 *
 * Récupère le message saisi dans le modal, crée le broadcast en BDD,
 * et affiche un embed de confirmation avec les boutons tester/confirmer/annuler.
 */

const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");

const style = require("../config/style.json");
const { getEmoji } = require("../utils/emoji");
const broadcastDAO = require("../dao/broadcastDAO");

const infoEmoji = getEmoji("info");

module.exports = {
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const message = interaction.fields.getTextInputValue("message");

    // Récupérer tous les membres non-bots
    const members = await interaction.guild.members.fetch();
    const targets = members.filter((m) => !m.user.bot);

    // Créer le broadcast en BDD
    const broadcastId = await broadcastDAO.create(
      interaction.user.id,
      interaction.guild.id,
      message,
      null,
    );
    await broadcastDAO.updateTotalTargets(broadcastId, targets.size);

    // Estimer la durée
    const estimatedSeconds =
      targets.size * 1.5 + Math.floor(targets.size / 10) * 5;
    const estimatedMinutes = Math.ceil(estimatedSeconds / 60);

    const confirmEmbed = new EmbedBuilder()
      .setColor(style.colorEmbed)
      .setTitle(`${infoEmoji} Broadcast`)
      .setDescription(
        `Tu es sur le point d'envoyer un DM à **${targets.size}** membres.\n\n` +
          `**Aperçu du message :**\n${message}`,
      )
      .setThumbnail(style.thumbnailEmbed)
      .setFooter({
        text: `Durée estimée : ~${estimatedMinutes} min | ID: ${broadcastId}`,
      });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`broadcast:test:${broadcastId}`)
        .setLabel("Tester sur moi")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`broadcast:confirm:${broadcastId}`)
        .setLabel("Confirmer l'envoi")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`broadcast:cancel:${broadcastId}`)
        .setLabel("Annuler")
        .setStyle(ButtonStyle.Danger),
    );

    await interaction.editReply({ embeds: [confirmEmbed], components: [row] });
  },
};
