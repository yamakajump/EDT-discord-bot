/**
 * Utilitaire pour la promotion automatique des "nouveaux guerrier" vers "guerrier"
 *
 * Ce module contient les fonctions pour vérifier et promouvoir automatiquement
 * les utilisateurs qui remplissent les critères :
 * - Au moins 300 messages envoyés
 * - Au moins 15 jours d'ancienneté depuis la création de leur profil
 */

const config = require("../config/config.json");

const nouveauGuerrierRole = config.nouveauGuerrierRole;
const guerrierRole = config.guerrierRole;

// Seuils pour la promotion
const SEUIL_MESSAGES = 300;
const SEUIL_JOURS = 15;

/**
 * Vérifie si un utilisateur remplit les critères de promotion
 *
 * @param {number} messageCount - Nombre de messages de l'utilisateur
 * @param {Date} dateCreation - Date de création du profil
 * @returns {boolean} True si les critères sont remplis
 */
function remplitCriteres(messageCount, dateCreation) {
  const now = new Date();
  const diffTime = Math.abs(now.getTime() - dateCreation.getTime());
  const diffJours = Math.ceil(diffTime / (1000 * 3600 * 24));

  return messageCount >= SEUIL_MESSAGES && diffJours >= SEUIL_JOURS;
}

/**
 * Tente de promouvoir un membre unique
 *
 * @param {GuildMember} member - Le membre Discord à vérifier
 * @param {number} messageCount - Nombre de messages du membre
 * @param {Date} dateCreation - Date de création du profil
 * @returns {Promise<boolean>} True si la promotion a été effectuée
 */
async function promouvoirMembre(member, messageCount, dateCreation) {
  try {
    // Vérification des critères
    if (!remplitCriteres(messageCount, dateCreation)) {
      return false;
    }

    // Vérification si le membre a le rôle "nouveaux guerrier"
    if (!member.roles.cache.has(nouveauGuerrierRole)) {
      return false;
    }

    // Vérification si le membre a déjà le rôle "guerrier"
    if (member.roles.cache.has(guerrierRole)) {
      // Le membre a déjà le rôle "guerrier", on retire juste "nouveaux guerrier"
      await member.roles.remove(nouveauGuerrierRole);
      console.log(
        `\x1b[38;5;2m✅  Rôle "nouveaux guerrier" retiré à ${member.displayName} (avait déjà le rôle guerrier)\x1b[0m`,
      );
      return true;
    }

    // Promotion : retrait du rôle "nouveaux guerrier" et ajout du rôle "guerrier"
    await member.roles.remove(nouveauGuerrierRole);
    await member.roles.add(guerrierRole);

    const now = new Date();
    const diffTime = Math.abs(now.getTime() - dateCreation.getTime());
    const diffJours = Math.ceil(diffTime / (1000 * 3600 * 24));

    console.log(
      `\x1b[38;5;2m🎉  Promotion automatique : ${member.displayName} → Guerrier (${messageCount} messages, ${diffJours} jours)\x1b[0m`,
    );
    return true;
  } catch (err) {
    console.error(
      `\x1b[38;5;1m⚠️  Erreur lors de la promotion de ${member.displayName} :`,
      err,
      "\x1b[0m",
    );
    return false;
  }
}

module.exports = {
  SEUIL_MESSAGES,
  SEUIL_JOURS,
  remplitCriteres,
  promouvoirMembre,
};
