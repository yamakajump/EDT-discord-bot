/**
 * Module de statut de broadcast.
 *
 * Affiche la progression du broadcast en cours ou l'historique du dernier broadcast.
 * Toutes les données proviennent de la base de données.
 */

const { EmbedBuilder, MessageFlags } = require("discord.js");

const style = require("../../config/style.json");
const { getEmoji } = require("../../utils/emoji");
const broadcastDAO = require("../../dao/broadcastDAO");

const infoEmoji = getEmoji("info");

const statusLabels = {
  pending: "En attente de confirmation",
  in_progress: "En cours",
  completed: "Terminé",
  cancelled: "Annulé",
};

module.exports = {
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // Chercher d'abord un broadcast en cours, sinon le dernier
    let broadcast = await broadcastDAO.getInProgress();
    if (!broadcast) {
      broadcast = await broadcastDAO.getLatest();
    }

    if (!broadcast) {
      return interaction.editReply({ content: "Aucun broadcast trouvé." });
    }

    const processed =
      broadcast.sent_count + broadcast.blocked_count + broadcast.failed_count;
    const remaining = broadcast.total_targets - processed;

    // Aperçu du message (tronqué à 200 caractères)
    const preview =
      broadcast.message.length > 200
        ? broadcast.message.substring(0, 200) + "..."
        : broadcast.message;

    // Temps restant estimé
    let footerText = `Broadcast ID: ${broadcast.id}`;
    if (broadcast.status === "in_progress" && remaining > 0) {
      const estimatedSeconds = remaining * 1.5 + Math.floor(remaining / 10) * 5;
      const estimatedMinutes = Math.ceil(estimatedSeconds / 60);
      footerText += ` | Temps restant estimé : ~${estimatedMinutes} min`;
    }

    const embed = new EmbedBuilder()
      .setColor(
        broadcast.status === "cancelled"
          ? style.colorEmbedError
          : style.colorEmbed,
      )
      .setTitle(
        `${infoEmoji} Broadcast — ${statusLabels[broadcast.status] || broadcast.status}`,
      )
      .setDescription(
        `**Aperçu du message :**\n${preview}\n\n` +
          `**Progression :** ${processed} / ${broadcast.total_targets}\n` +
          `✅ **${broadcast.sent_count}** envoyés\n` +
          `❌ **${broadcast.blocked_count}** DMs fermés\n` +
          `⚠️ **${broadcast.failed_count}** erreurs` +
          (broadcast.exclude_role_id
            ? `\n\n**Rôle exclu :** <@&${broadcast.exclude_role_id}>`
            : ""),
      )
      .setThumbnail(style.thumbnailEmbed)
      .setFooter({ text: footerText });

    if (broadcast.created_at) {
      embed.setTimestamp(new Date(broadcast.created_at));
    }

    await interaction.editReply({ embeds: [embed] });
  },
};
