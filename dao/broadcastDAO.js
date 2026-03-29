// dao/broadcastDAO.js

/**
 * Ce module gère les opérations CRUD pour les tables "broadcast" et "broadcast_recipient".
 * Utilisé par le système de broadcast DM pour persister l'état des envois.
 */

const { promisePool } = require("../utils/dbInit");

module.exports = {
  /**
   * Crée un nouveau broadcast avec le statut 'pending'.
   *
   * @param {string} adminId - L'ID Discord de l'admin qui lance le broadcast.
   * @param {string} guildId - L'ID du serveur Discord.
   * @param {string} message - Le message à envoyer.
   * @param {string|null} excludeRoleId - L'ID du rôle à exclure (optionnel).
   * @returns {Promise<number>} L'ID du broadcast créé.
   */
  create: async (adminId, guildId, message, excludeRoleId = null) => {
    const [result] = await promisePool.query(
      `INSERT INTO broadcast (admin_id, guild_id, message, exclude_role_id) VALUES (?, ?, ?, ?)`,
      [adminId, guildId, message, excludeRoleId],
    );
    return result.insertId;
  },

  /**
   * Récupère un broadcast par son ID.
   *
   * @param {number} id - L'ID du broadcast.
   * @returns {Promise<Object|undefined>}
   */
  getById: async (id) => {
    const [rows] = await promisePool.query(
      `SELECT * FROM broadcast WHERE id = ?`,
      [id],
    );
    return rows[0];
  },

  /**
   * Récupère le broadcast actuellement en cours d'envoi.
   *
   * @returns {Promise<Object|undefined>}
   */
  getInProgress: async () => {
    const [rows] = await promisePool.query(
      `SELECT * FROM broadcast WHERE status = 'in_progress' LIMIT 1`,
    );
    return rows[0];
  },

  /**
   * Récupère le broadcast le plus récent.
   *
   * @returns {Promise<Object|undefined>}
   */
  getLatest: async () => {
    const [rows] = await promisePool.query(
      `SELECT * FROM broadcast ORDER BY created_at DESC LIMIT 1`,
    );
    return rows[0];
  },

  /**
   * Met à jour le statut d'un broadcast.
   * Gère automatiquement les timestamps started_at et completed_at.
   *
   * @param {number} id - L'ID du broadcast.
   * @param {string} status - Le nouveau statut.
   */
  updateStatus: async (id, status) => {
    if (status === "in_progress") {
      await promisePool.query(
        `UPDATE broadcast SET status = ?, started_at = NOW() WHERE id = ?`,
        [status, id],
      );
    } else if (status === "completed") {
      await promisePool.query(
        `UPDATE broadcast SET status = ?, completed_at = NOW() WHERE id = ?`,
        [status, id],
      );
    } else {
      await promisePool.query(
        `UPDATE broadcast SET status = ? WHERE id = ?`,
        [status, id],
      );
    }
  },

  /**
   * Met à jour le nombre total de cibles d'un broadcast.
   *
   * @param {number} id - L'ID du broadcast.
   * @param {number} totalTargets - Le nombre total de membres ciblés.
   */
  updateTotalTargets: async (id, totalTargets) => {
    await promisePool.query(
      `UPDATE broadcast SET total_targets = ? WHERE id = ?`,
      [totalTargets, id],
    );
  },

  /**
   * Incrémente un compteur du broadcast (sent_count, blocked_count ou failed_count).
   *
   * @param {number} id - L'ID du broadcast.
   * @param {'sent'|'blocked'|'failed'} type - Le type de compteur à incrémenter.
   */
  incrementCount: async (id, type) => {
    const column = `${type}_count`;
    await promisePool.query(
      `UPDATE broadcast SET ${column} = ${column} + 1 WHERE id = ?`,
      [id],
    );
  },

  /**
   * Insère en masse les destinataires d'un broadcast.
   * Traite par chunks de 500 pour éviter les limites MySQL.
   *
   * @param {number} broadcastId - L'ID du broadcast.
   * @param {Array<{userId: string, username: string}>} recipients - Les destinataires.
   */
  insertRecipients: async (broadcastId, recipients) => {
    const chunkSize = 500;
    for (let i = 0; i < recipients.length; i += chunkSize) {
      const chunk = recipients.slice(i, i + chunkSize);
      const placeholders = chunk.map(() => "(?, ?, ?)").join(", ");
      const values = chunk.flatMap((r) => [broadcastId, r.userId, r.username]);
      await promisePool.query(
        `INSERT INTO broadcast_recipient (broadcast_id, user_id, username) VALUES ${placeholders}`,
        values,
      );
    }
  },

  /**
   * Récupère le prochain destinataire en attente d'envoi.
   * Ordonné par ID pour garantir un ordre déterministe (reprise après crash).
   *
   * @param {number} broadcastId - L'ID du broadcast.
   * @returns {Promise<Object|undefined>} { id, user_id, username }
   */
  getNextPendingRecipient: async (broadcastId) => {
    const [rows] = await promisePool.query(
      `SELECT id, user_id, username FROM broadcast_recipient WHERE broadcast_id = ? AND status = 'pending' ORDER BY id ASC LIMIT 1`,
      [broadcastId],
    );
    return rows[0];
  },

  /**
   * Met à jour le statut d'un destinataire après tentative d'envoi.
   *
   * @param {number} recipientId - L'ID de l'enregistrement destinataire.
   * @param {'sent'|'blocked'|'failed'} status - Le résultat de l'envoi.
   */
  updateRecipientStatus: async (recipientId, status) => {
    await promisePool.query(
      `UPDATE broadcast_recipient SET status = ?, sent_at = NOW() WHERE id = ?`,
      [status, recipientId],
    );
  },

  /**
   * Compte le nombre de destinataires en attente pour un broadcast.
   *
   * @param {number} broadcastId - L'ID du broadcast.
   * @returns {Promise<number>}
   */
  countPendingRecipients: async (broadcastId) => {
    const [rows] = await promisePool.query(
      `SELECT COUNT(*) as count FROM broadcast_recipient WHERE broadcast_id = ? AND status = 'pending'`,
      [broadcastId],
    );
    return rows[0].count;
  },
};
