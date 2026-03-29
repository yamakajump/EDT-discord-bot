// utils/broadcastManager.js

/**
 * Moteur d'envoi de broadcast DM.
 *
 * Totalement décorrélé des interactions Discord.
 * Reçoit un client Discord et un ID de broadcast, puis envoie les DMs
 * en arrière-plan avec gestion des délais et persistance en BDD.
 *
 * Supporte la reprise après crash : seuls les destinataires 'pending'
 * sont traités, les autres ont déjà été envoyés.
 */

const broadcastDAO = require("../dao/broadcastDAO");

const DELAY_MS = 1500;
const BATCH_SIZE = 10;
const BATCH_DELAY_MS = 5000;

let activeBroadcastId = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = {
  /**
   * Vérifie si un broadcast est en cours d'envoi.
   *
   * @returns {boolean}
   */
  isRunning: () => activeBroadcastId !== null,

  /**
   * Retourne l'ID du broadcast actif.
   *
   * @returns {number|null}
   */
  getActiveBroadcastId: () => activeBroadcastId,

  /**
   * Lance ou reprend l'envoi d'un broadcast.
   * Cette fonction tourne en arrière-plan (fire-and-forget).
   *
   * @param {Client} client - Le client Discord.js.
   * @param {number} broadcastId - L'ID du broadcast en BDD.
   */
  start: async (client, broadcastId) => {
    if (activeBroadcastId !== null) {
      console.error(
        `\x1b[38;5;1mBroadcast ${broadcastId} bloqué : broadcast ${activeBroadcastId} déjà en cours.\x1b[0m`,
      );
      return;
    }

    activeBroadcastId = broadcastId;

    try {
      const broadcast = await broadcastDAO.getById(broadcastId);
      if (!broadcast) {
        console.error(
          `\x1b[38;5;1mBroadcast ${broadcastId} introuvable en BDD.\x1b[0m`,
        );
        activeBroadcastId = null;
        return;
      }

      if (broadcast.status === "pending") {
        await broadcastDAO.updateStatus(broadcastId, "in_progress");
      }

      const guild = client.guilds.cache.get(broadcast.guild_id);
      if (!guild) {
        console.error(
          `\x1b[38;5;1mGuild ${broadcast.guild_id} introuvable pour le broadcast ${broadcastId}.\x1b[0m`,
        );
        await broadcastDAO.updateStatus(broadcastId, "completed");
        activeBroadcastId = null;
        return;
      }

      console.log(
        `\x1b[38;5;3m📡  Broadcast ${broadcastId} démarré...\x1b[0m`,
      );

      let count = 0;
      let recipient = await broadcastDAO.getNextPendingRecipient(broadcastId);

      while (recipient) {
        try {
          const member = await guild.members
            .fetch(recipient.user_id)
            .catch(() => null);

          if (member) {
            await member.send(broadcast.message);
            await broadcastDAO.updateRecipientStatus(recipient.id, "sent");
            await broadcastDAO.incrementCount(broadcastId, "sent");
          } else {
            // Le membre a quitté le serveur
            await broadcastDAO.updateRecipientStatus(recipient.id, "failed");
            await broadcastDAO.incrementCount(broadcastId, "failed");
          }
        } catch (error) {
          if (error.code === 50007) {
            // DMs fermés
            await broadcastDAO.updateRecipientStatus(recipient.id, "blocked");
            await broadcastDAO.incrementCount(broadcastId, "blocked");
          } else {
            await broadcastDAO.updateRecipientStatus(recipient.id, "failed");
            await broadcastDAO.incrementCount(broadcastId, "failed");
            console.error(
              `\x1b[38;5;1mBroadcast DM échoué pour ${recipient.username}:\x1b[0m`,
              error.message,
            );
          }
        }

        count++;

        if (count % BATCH_SIZE === 0) {
          await sleep(BATCH_DELAY_MS);
        } else {
          await sleep(DELAY_MS);
        }

        recipient = await broadcastDAO.getNextPendingRecipient(broadcastId);
      }

      await broadcastDAO.updateStatus(broadcastId, "completed");
      console.log(
        `\x1b[38;5;2m📡  Broadcast ${broadcastId} terminé. ${count} membres traités.\x1b[0m`,
      );
    } catch (error) {
      // Erreur fatale : on ne marque PAS completed pour permettre la reprise
      console.error(
        `\x1b[38;5;1mBroadcast ${broadcastId} erreur fatale:\x1b[0m`,
        error,
      );
    } finally {
      activeBroadcastId = null;
    }
  },
};
