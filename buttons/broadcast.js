/**
 * Module de gestion des boutons de broadcast.
 *
 * Gère trois actions :
 *   - test : Envoie le message en DM à l'admin pour vérifier l'aperçu.
 *   - confirm : Peuple les destinataires en BDD et lance le broadcastManager.
 *   - cancel : Annule le broadcast.
 */

const { EmbedBuilder, MessageFlags } = require("discord.js");

const style = require("../config/style.json");
const { getEmoji } = require("../utils/emoji");
const broadcastDAO = require("../dao/broadcastDAO");
const broadcastManager = require("../utils/broadcastManager");

const infoEmoji = getEmoji("info");

module.exports = {
  async execute(interaction, params) {
    const [action, broadcastId] = params;
    const id = parseInt(broadcastId, 10);

    // Récupérer le broadcast en BDD
    const broadcast = await broadcastDAO.getById(id);
    if (!broadcast) {
      return interaction.reply({
        content: "Broadcast introuvable.",
        flags: MessageFlags.Ephemeral,
      });
    }

    // Vérifier que c'est bien l'admin qui a créé le broadcast
    if (interaction.user.id !== broadcast.admin_id) {
      return interaction.reply({
        content: "Ce broadcast ne t'est pas destiné.",
        flags: MessageFlags.Ephemeral,
      });
    }

    // --- TEST : envoyer le DM à l'admin ---
    if (action === "test") {
      try {
        await interaction.user.send(broadcast.message);
        return interaction.reply({
          content: "Message de test envoyé dans tes DMs.",
          flags: MessageFlags.Ephemeral,
        });
      } catch (error) {
        return interaction.reply({
          content:
            "Impossible de t'envoyer un DM. Vérifie que tes DMs sont ouverts.",
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // Vérifier que le broadcast est toujours en attente
    if (broadcast.status !== "pending") {
      return interaction.reply({
        content: `Ce broadcast n'est plus en attente (statut: ${broadcast.status}).`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // --- CANCEL ---
    if (action === "cancel") {
      await broadcastDAO.updateStatus(id, "cancelled");

      const cancelEmbed = new EmbedBuilder()
        .setColor(style.colorEmbedError)
        .setTitle(`${infoEmoji} Broadcast annulé`)
        .setDescription("Le broadcast a été annulé.");

      return interaction.update({ embeds: [cancelEmbed], components: [] });
    }

    // --- CONFIRM ---
    await interaction.deferUpdate();

    // Récupérer les membres ciblés
    const members = await interaction.guild.members.fetch();
    let targets = members.filter((m) => !m.user.bot);
    if (broadcast.exclude_role_id) {
      targets = targets.filter(
        (m) => !m.roles.cache.has(broadcast.exclude_role_id),
      );
    }

    // Construire la liste des destinataires
    const recipients = targets.map((m) => ({
      userId: m.user.id,
      username: m.user.username,
    }));

    // Mettre à jour le total (peut avoir changé depuis la commande)
    await broadcastDAO.updateTotalTargets(id, recipients.length);

    // Insérer tous les destinataires en BDD
    await broadcastDAO.insertRecipients(id, recipients);

    // Confirmer le lancement
    const startedEmbed = new EmbedBuilder()
      .setColor(style.colorEmbed)
      .setTitle(`${infoEmoji} Broadcast lancé`)
      .setDescription(
        `Envoi en cours à **${recipients.length}** membres.\n\n` +
          `Utilise \`/admin broadcast-status\` pour suivre la progression.`,
      )
      .setThumbnail(style.thumbnailEmbed);

    await interaction.editReply({ embeds: [startedEmbed], components: [] });

    // Lancer l'envoi en arrière-plan (fire-and-forget)
    broadcastManager.start(interaction.client, id);
  },
};
