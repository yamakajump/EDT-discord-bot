/**
 * Module de broadcast en DM avec persistance BDD.
 *
 * Crée un enregistrement broadcast en base, affiche une confirmation
 * avec le nombre de membres ciblés et un bouton pour tester l'envoi
 * sur soi-même avant de lancer le broadcast complet.
 */

const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");

const style = require("../../config/style.json");
const { getEmoji } = require("../../utils/emoji");
const broadcastDAO = require("../../dao/broadcastDAO");
const broadcastManager = require("../../utils/broadcastManager");

const infoEmoji = getEmoji("info");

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

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const message = interaction.options.getString("message");
    const excludeRole = interaction.options.getRole("exclure_role");
    const excludeRoleId = excludeRole ? excludeRole.id : null;

    // Récupérer tous les membres non-bots
    const members = await interaction.guild.members.fetch();
    let targets = members.filter((m) => !m.user.bot);
    if (excludeRoleId) {
      targets = targets.filter((m) => !m.roles.cache.has(excludeRoleId));
    }

    // Créer le broadcast en BDD
    const broadcastId = await broadcastDAO.create(
      interaction.user.id,
      interaction.guild.id,
      message,
      excludeRoleId,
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
          (excludeRole ? `**Rôle exclu :** ${excludeRole}\n\n` : "") +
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
