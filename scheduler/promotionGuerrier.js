/**
 * Module de planification pour la promotion automatique des "nouveaux guerrier" vers "guerrier"
 *
 * Ce module vérifie toutes les heures les utilisateurs qui remplissent les critères suivants :
 * - Au moins 300 messages envoyés
 * - Au moins 15 jours d'ancienneté depuis la création de leur profil
 *
 * Si ces critères sont remplis, le bot :
 * - Retire le rôle "nouveaux guerrier"
 * - Ajoute le rôle "guerrier"
 *
 * Note : La vérification est également effectuée à chaque message dans messageCreate.js
 */

const schedule = require("node-schedule");
const guerrierDAO = require("../dao/guerrierDAO");
const { promouvoirMembre, SEUIL_MESSAGES, SEUIL_JOURS } = require("../utils/promotionGuerrier");
const config = require("../config/config.json");

const nouveauGuerrierRole = config.nouveauGuerrierRole;

function scheduleMessages(client) {
  // Planification toutes les heures (à la minute 0)
  const rule = new schedule.RecurrenceRule();
  rule.minute = 0;

  schedule.scheduleJob(rule, async function () {
    console.log(
      "\x1b[38;5;6m🔄  Vérification des promotions nouveaux guerrier -> guerrier...\x1b[0m",
    );

    try {
      // Récupération de tous les guerriers de la base de données
      const guerriers = await guerrierDAO.getAll();

      if (!guerriers || guerriers.length === 0) {
        console.log(
          "\x1b[38;5;3m⚠️  Aucun guerrier trouvé dans la base de données.\x1b[0m",
        );
        return;
      }

      let promotionsEffectuees = 0;
      let erreursRencontrees = 0;

      // Récupération du serveur Discord
      const guild = client.guilds.cache.first();
      if (!guild) {
        console.error(
          "\x1b[38;5;1m⚠️  Impossible de récupérer le serveur Discord.\x1b[0m",
        );
        return;
      }

      for (const guerrier of guerriers) {
        try {
          const messageCount = guerrier.count || 0;
          const dateCreation = new Date(guerrier.date_creation);

          // Récupération du membre sur le serveur
          const member = await guild.members.fetch(guerrier.id).catch(() => null);
          if (!member) {
            // L'utilisateur n'est plus sur le serveur
            continue;
          }

          // Vérification si le membre a le rôle "nouveaux guerrier"
          if (!member.roles.cache.has(nouveauGuerrierRole)) {
            // Le membre n'a pas le rôle "nouveaux guerrier", on passe au suivant
            continue;
          }

          // Tentative de promotion
          const promu = await promouvoirMembre(member, messageCount, dateCreation);
          if (promu) {
            promotionsEffectuees++;
          }
        } catch (err) {
          console.error(
            `\x1b[38;5;1m⚠️  Erreur lors de la vérification de l'utilisateur ${guerrier.id} :`,
            err,
            "\x1b[0m",
          );
          erreursRencontrees++;
        }
      }

      // Résumé de l'exécution
      console.log(
        `\x1b[38;5;6m📊  Résumé : ${promotionsEffectuees} promotion(s) effectuée(s), ${erreursRencontrees} erreur(s)\x1b[0m`,
      );
    } catch (err) {
      console.error(
        "\x1b[38;5;1m⚠️  Erreur lors de la vérification des promotions :",
        err,
        "\x1b[0m",
      );
    }
  });

  console.log(
    "\x1b[38;5;6m📅  Scheduler de promotion guerrier activé (exécution toutes les heures)\x1b[0m",
  );
}

module.exports = { scheduleMessages };
