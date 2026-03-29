/**
 * Module de broadcast en DM avec persistance BDD.
 *
 * Ouvre un modal pour saisir le message (multi-lignes avec formatage).
 * La suite du flow se fait dans le modal handler (broadcastModal.js).
 */

const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require("discord.js");

const broadcastDAO = require("../../dao/broadcastDAO");
const broadcastManager = require("../../utils/broadcastManager");

module.exports = {
  async execute(interaction) {
    // Vérifier qu'aucun broadcast n'est en cours
    if (broadcastManager.isRunning()) {
      return interaction.reply({
        content:
          "Un broadcast est déjà en cours. Utilise `/admin broadcast-status` pour voir la progression.",
        flags: MessageFlags.Ephemeral,
      });
    }

    const inProgress = await broadcastDAO.getInProgress();
    if (inProgress) {
      return interaction.reply({
        content: `Un broadcast est déjà en cours (ID: ${inProgress.id}). Utilise \`/admin broadcast-status\` pour voir la progression.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // Ouvrir le modal pour saisir le message
    const modal = new ModalBuilder()
      .setCustomId("broadcastModal")
      .setTitle("Broadcast DM");

    const messageInput = new TextInputBuilder()
      .setCustomId("message")
      .setLabel("Message à envoyer")
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(2000);

    const actionRow = new ActionRowBuilder().addComponents(messageInput);
    modal.addComponents(actionRow);

    await interaction.showModal(modal);
  },
};
