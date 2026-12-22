/**
 * TC Bazoges – Portail championnat
 *
 * Page web (Apps Script) qui affiche les rencontres de championnat
 * et récolte les présences des joueurs. Toutes les données vivent
 * dans la Google Sheet à laquelle ce script est lié.
 */

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------

var NB_TERRAINS = 2;
// Au-delà de ce nombre de rencontres à domicile le même jour, la page affiche une alerte.
var MAX_DOMICILE_PAR_JOUR = 1;
// Seules ces équipes apparaissent sur la page (les autres lignes de la Sheet sont ignorées).
var EQUIPES = ['Hommes 1', 'Hommes 2'];
// Choix proposé à un joueur qui s'inscrit lui-même sur la page, et équipes qu'il rejoint.
// Avec un seul groupe, la page ne pose pas la question.
var GROUPES_INSCRIPTION = [
  { libelle: 'Hommes', equipes: ['Hommes 1', 'Hommes 2'] },
];

// Liste de départ des capitaines et administrateurs (en plus du propriétaire de la Sheet, toujours admin).
// Après le 1er changement fait par un admin dans la page (⚙️ → 🛡️ Accès), la liste vit dans les
// propriétés du script (clé « acces ») et ces deux listes ne servent plus.
var CAPITAINES = [
  'julian.jcorre@gmail.com',
  'florent.guery1@gmail.com',
  'jamin.matthieu85@gmail.com',
];
// Les administrateurs ont tous les droits des capitaines, et choisissent en plus qui est capitaine ou admin.
var ADMINS = [
  'julian.jcorre@gmail.com',
];
// Rôle « communication » : connexion par « 📣 Espace com » (bas de la page), consultation seule
// des matchs à venir, des résultats et du classement championnat. Pas de nom dans la liste des joueurs.
// Liste de départ, utilisée tant qu'aucun admin n'a changé les accès « communication » dans 🛡️ Accès.
var COMMUNICATION = [
  'guerymaeva@gmail.com',
];

var NOM_CLUB = 'TC Bazoges';

// Adresse de la page des joueurs hébergée sur GitHub Pages (vide = page Apps Script).
// Les liens de connexion des capitaines pointent vers cette adresse.
var URL_PAGE = 'https://tcbazogeais.github.io/';

// ---------------------------------------------------------------------------
// Structure de la Sheet (ne pas modifier sans adapter le reste du code)
// ---------------------------------------------------------------------------

var ONGLET_RENCONTRES = 'Rencontres';
var ONGLET_JOUEURS = 'Joueurs';
var ONGLET_REPONSES = 'Réponses';
var ONGLET_SELECTION = 'Sélection';
var ONGLET_RESULTATS = 'Résultats';
var ONGLET_POULES = 'Classement championnat';

var ENTETES_RENCONTRES = ['ID', 'Date', 'Heure', 'Équipe', 'Adversaire', 'Lieu', 'Statut', 'Infos', 'Terrains'];
var ENTETES_JOUEURS = ['Nom', 'Équipe(s)', 'Inscrit par la page le', 'Classement', 'Classement vérifié le', 'Licence'];
var ENTETES_REPONSES = ['ID rencontre', 'Nom', 'Réponse', 'Répondu le'];
var ENTETES_SELECTION = ['ID rencontre', 'Nom', 'Rôle', 'Modifié le'];
// Une ligne par partie. Plusieurs joueurs (double) : séparés par « / ». Score vu du TCB : « 6-3 4-6 7-6(5) ».
var ENTETES_RESULTATS = ['ID rencontre', 'Date', 'Équipe', 'Adversaire', 'Lieu', 'Partie', 'Joueur(s) TCB', 'Classement(s) TCB',
  'Adversaire(s)', 'Classement(s) adv.', 'Score', 'Résultat', 'Modifié le'];

var LIEUX = ['Domicile', 'Extérieur'];
var TERRAINS = ['1', '2'];
var STATUTS = ['Validée', 'En attente'];
var REPONSES = ['Présent', 'Absent'];
// Classements FFT, du plus faible au meilleur (ordre utilisé pour trier les joueurs).
var CLASSEMENTS = ['NC', '40', '30/5', '30/4', '30/3', '30/2', '30/1', '30', '15/5', '15/4', '15/3', '15/2', '15/1', '15',
  '5/6', '4/6', '3/6', '2/6', '1/6', '0', '-2/6', '-4/6', '-15', '-30'];
// Nombre de positions de jeu (n°1, n°2…) dans la sélection d'une équipe.
var NB_POSITIONS = 4;
// Parties d'une rencontre, dans l'ordre de la feuille de match.
var PARTIES = ['Simple 1', 'Simple 2', 'Simple 3', 'Simple 4', 'Double 1'];
var RESULTATS = ['Gagné', 'Perdu'];
// Classement de la poule de chaque équipe, recopié de Ten'Up par les capitaines (une ligne par club).
// Victoires / Défaites : rencontres gagnées / perdues (vide = pas encore jouée).
var ENTETES_POULES = ['Équipe', 'Poule', 'Rang', 'Club', 'Points', 'Mis à jour le', 'Victoires', 'Défaites'];

// ---------------------------------------------------------------------------
// Menu dans la Sheet
// ---------------------------------------------------------------------------

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🎾 ' + NOM_CLUB)
    .addItem('Installer les onglets', 'installerOnglets')
    .addItem('Ouvrir la page des joueurs', 'afficherLienPage')
    .addItem('🔑 Autoriser l\'envoi des mails', 'autoriserScript')
    .addSeparator()
    .addItem('Importer le calendrier 2026-2027', 'importerCalendrier')
    .addToUi();
}

/**
 * Crée les onglets manquants avec leurs en-têtes, leurs listes déroulantes
 * et quelques exemples. Ne touche pas aux onglets qui existent déjà.
 */
function installerOnglets() {
  verifierCapitaine_();
  var ss = SpreadsheetApp.getActive();
  var dansUneSemaine = new Date();
  dansUneSemaine.setDate(dansUneSemaine.getDate() + 7);

  var rencontres = ss.getSheetByName(ONGLET_RENCONTRES);
  if (!rencontres) {
    rencontres = ss.insertSheet(ONGLET_RENCONTRES);
    preparerEntetes_(rencontres, ENTETES_RENCONTRES);
    rencontres.getRange('B:B').setNumberFormat('dd/mm/yyyy');
    rencontres.getRange('C:C').setNumberFormat('@');
    rencontres.getRange(2, 1, 2, ENTETES_RENCONTRES.length).setValues([
      [nouvelId_(), dansUneSemaine, '09:00', 'Hommes 1', 'TC Exemple', 'Domicile', 'Validée', 'RDV 8h30 au club', '2'],
      [nouvelId_(), dansUneSemaine, '14:00', 'Hommes 2', 'AS Exemple', 'Domicile', 'En attente', '', ''],
    ]);
    ajouterListe_(rencontres, 'D2:D', EQUIPES);
    ajouterListe_(rencontres, 'F2:F', LIEUX);
    ajouterListe_(rencontres, 'G2:G', STATUTS);
    ajouterListe_(rencontres, 'I2:I', TERRAINS);
    rencontres.hideColumns(1);
  }

  var joueurs = ss.getSheetByName(ONGLET_JOUEURS);
  if (!joueurs) {
    joueurs = ss.insertSheet(ONGLET_JOUEURS);
    preparerEntetes_(joueurs, ENTETES_JOUEURS);
    joueurs.getRange(2, 1, 4, 2).setValues([
      ['Julien', 'Hommes 1'],
      ['Thomas G.', 'Hommes 1, Hommes 2'],
      ['Marc', 'Hommes 2'],
    ]);
  }

  var reponses = ss.getSheetByName(ONGLET_REPONSES);
  if (!reponses) {
    reponses = ss.insertSheet(ONGLET_REPONSES);
    preparerEntetes_(reponses, ENTETES_REPONSES);
    reponses.getRange('D:D').setNumberFormat('dd/mm/yyyy hh:mm');
    reponses.getRange(1, 1, 1, ENTETES_REPONSES.length)
      .setNote('Onglet rempli automatiquement par la page web. Ne pas modifier.');
  }

  SpreadsheetApp.getUi().alert(
    'Onglets prêts. Remplacez les exemples dans « ' + ONGLET_RENCONTRES + ' » et « ' + ONGLET_JOUEURS + ' ».\n\n' +
    'La colonne ID (cachée) se remplit toute seule : ne pas la modifier.'
  );
}

// Calendrier officiel saison 2026-2027 (PDF « Calendrier des rencontres »), équipes Hommes uniquement.
var CALENDRIER = [
  ['2026-10-18', 'Hommes 1', 'Extérieur', 'TC Les Achards 2'],
  ['2026-10-18', 'Hommes 2', 'Extérieur', 'St Etienne Palluau 1'],
  ['2026-11-01', 'Hommes 2', 'Domicile', 'TC Flavois'],
  ['2026-11-08', 'Hommes 1', 'Domicile', 'Ste Hermine TC 1'],
  ['2026-11-15', 'Hommes 2', 'Domicile', 'TC Rive de Lion 1'],
  ['2026-11-22', 'Hommes 1', 'Extérieur', 'TC Montaigu 5'],
  ['2026-12-06', 'Hommes 1', 'Domicile', 'TC Montaigu 4'],
  ['2026-12-06', 'Hommes 2', 'Extérieur', 'TC Bellevigny 2'],
  ['2027-01-17', 'Hommes 1', 'Extérieur', 'TC Talmont 2'],
  ['2027-01-17', 'Hommes 2', 'Domicile', 'TC Mouchampais 2'],
  ['2027-01-31', 'Hommes 1', 'Domicile', 'Atlantique TC 3'],
  ['2027-01-31', 'Hommes 2', 'Extérieur', 'TC Macheen 2'],
  ['2027-02-07', 'Hommes 2', 'Domicile', 'TC Loulaysien 3'],
  ['2027-02-14', 'Hommes 1', 'Domicile', 'TC des Clouzeaux 2'],
];

/**
 * Ajoute les rencontres à venir du CALENDRIER à l'onglet Rencontres.
 * Une rencontre déjà présente (même date, même équipe) garde son ID, son heure,
 * son statut, ses infos et ses réponses : seuls l'adversaire et le lieu sont mis à jour.
 * Propose ensuite de supprimer les rencontres à venir absentes du calendrier.
 */
function importerCalendrier() {
  verifierCapitaine_();
  var ui = SpreadsheetApp.getUi();
  var ss = SpreadsheetApp.getActive();
  var tz = ss.getSpreadsheetTimeZone();
  var sheet = ss.getSheetByName(ONGLET_RENCONTRES);
  var aujourdhui = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var cle = function (date, equipe) { return date + '|' + equipe; };

  var resultat = ajouterCalendrier_();
  var ajoutees = resultat.ajoutees, misesAJour = resultat.misesAJour, attendues = resultat.attendues;

  // Rencontres à venir qui ne figurent pas au calendrier (exemples, dates provisoires…).
  var enTrop = [];
  lireLignes_(ONGLET_RENCONTRES).forEach(function (l, i) {
    if (!(l[1] instanceof Date)) return;
    var date = Utilities.formatDate(l[1], tz, 'yyyy-MM-dd');
    if (date >= aujourdhui && !attendues[cle(date, String(l[3]).trim())]) {
      enTrop.push({ ligne: i + 2, texte: Utilities.formatDate(l[1], tz, 'dd/MM/yyyy') + ' ' + l[3] + (l[4] ? ' – ' + l[4] : '') });
    }
  });
  var supprimees = 0;
  if (enTrop.length) {
    var choix = ui.alert('Rencontres absentes du calendrier officiel',
      enTrop.map(function (x) { return '• ' + x.texte; }).join('\n') + '\n\nLes supprimer ?',
      ui.ButtonSet.YES_NO);
    if (choix === ui.Button.YES) {
      enTrop.sort(function (a, b) { return b.ligne - a.ligne; }).forEach(function (x) { sheet.deleteRow(x.ligne); });
      supprimees = enTrop.length;
    }
  }

  var derniere = sheet.getLastRow();
  if (derniere > 2) sheet.getRange(2, 1, derniere - 1, sheet.getLastColumn()).sort([{ column: 2 }, { column: 4 }]);

  ui.alert('Calendrier importé : ' + ajoutees + ' rencontre(s) ajoutée(s), ' + misesAJour + ' mise(s) à jour, ' +
    supprimees + ' supprimée(s).\n\nPassez le statut à « Validée » à réception des convocations.');
}

/**
 * Ajoute les rencontres à venir du CALENDRIER absentes de l'onglet Rencontres
 * (même date + même équipe) et met à jour adversaire et lieu des autres.
 * Ne touche ni à l'heure, ni au statut, ni aux infos, ni aux réponses.
 */
function ajouterCalendrier_() {
  var ss = SpreadsheetApp.getActive();
  var tz = ss.getSpreadsheetTimeZone();
  var sheet = ss.getSheetByName(ONGLET_RENCONTRES);
  var aujourdhui = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var cle = function (date, equipe) { return date + '|' + equipe; };

  var existantes = {};
  lireLignes_(ONGLET_RENCONTRES).forEach(function (l, i) {
    if (l[1] instanceof Date) existantes[cle(Utilities.formatDate(l[1], tz, 'yyyy-MM-dd'), String(l[3]).trim())] = i + 2;
  });

  var ajoutees = 0, misesAJour = 0, attendues = {};
  CALENDRIER.forEach(function (r) {
    var date = r[0], equipe = r[1], lieu = r[2], adversaire = r[3];
    attendues[cle(date, equipe)] = true;
    if (date < aujourdhui) return;
    var ligne = existantes[cle(date, equipe)];
    if (ligne) {
      sheet.getRange(ligne, 5, 1, 2).setValues([[adversaire, lieu]]);
      misesAJour++;
    } else {
      var p = date.split('-');
      sheet.appendRow([nouvelId_(), new Date(+p[0], +p[1] - 1, +p[2]), '', equipe, adversaire, lieu, 'En attente', '']);
      ajoutees++;
    }
  });
  return { ajoutees: ajoutees, misesAJour: misesAJour, attendues: attendues };
}

var EXEMPLES = ['TC Exemple', 'AS Exemple', 'US Exemple'];

/**
 * Au premier chargement de la page après sa mise en ligne : importe le
 * calendrier officiel et retire les rencontres d'exemple (avec leurs réponses).
 * Ne s'exécute qu'une fois (propriété du script).
 */
function importerCalendrierUneFois_() {
  var props = PropertiesService.getScriptProperties();
  var CLE = 'calendrier_2026_2027_importe';
  if (props.getProperty(CLE)) return;

  var verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    if (props.getProperty(CLE)) return;
    ajouterCalendrier_();

    var ss = SpreadsheetApp.getActive();
    var sheet = ss.getSheetByName(ONGLET_RENCONTRES);
    var idsExemples = [];
    lireLignes_(ONGLET_RENCONTRES)
      .map(function (l, i) {
        if (EXEMPLES.indexOf(String(l[4]).trim()) === -1) return 0;
        idsExemples.push(String(l[0]));
        return i + 2;
      })
      .filter(Boolean).reverse()
      .forEach(function (n) { sheet.deleteRow(n); });

    var reponses = ss.getSheetByName(ONGLET_REPONSES);
    lireLignes_(ONGLET_REPONSES)
      .map(function (l, i) { return idsExemples.indexOf(String(l[0])) !== -1 ? i + 2 : 0; })
      .filter(Boolean).reverse()
      .forEach(function (n) { reponses.deleteRow(n); });

    var derniere = sheet.getLastRow();
    if (derniere > 2) sheet.getRange(2, 1, derniere - 1, sheet.getLastColumn()).sort([{ column: 2 }, { column: 4 }]);
    SpreadsheetApp.flush();
    props.setProperty(CLE, new Date().toISOString());
  } finally {
    verrou.releaseLock();
  }
}

/**
 * Nettoyage ponctuel demandé par le club : ne garde que Julian C dans l'onglet
 * Joueurs et supprime les réponses des joueurs retirés. Ne s'exécute qu'une fois.
 */
function nettoyerJoueursUneFois_() {
  var props = PropertiesService.getScriptProperties();
  var CLE = 'joueurs_nettoyes_2026_10';
  if (props.getProperty(CLE)) return;

  var verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    if (props.getProperty(CLE)) return;
    var garder = [cleNom_('Julian C')];
    var ss = SpreadsheetApp.getActive();
    var joueurs = ss.getSheetByName(ONGLET_JOUEURS);
    var retires = [];
    lireLignes_(ONGLET_JOUEURS)
      .map(function (l, i) {
        var nom = String(l[0]).trim();
        if (garder.indexOf(cleNom_(nom)) !== -1) return 0;
        retires.push(nom);
        return i + 2;
      })
      .filter(Boolean).reverse()
      .forEach(function (n) { joueurs.deleteRow(n); });

    var reponses = ss.getSheetByName(ONGLET_REPONSES);
    lireLignes_(ONGLET_REPONSES)
      .map(function (l, i) { return retires.indexOf(String(l[1]).trim()) !== -1 ? i + 2 : 0; })
      .filter(Boolean).reverse()
      .forEach(function (n) { reponses.deleteRow(n); });

    SpreadsheetApp.flush();
    props.setProperty(CLE, new Date().toISOString());
  } finally {
    verrou.releaseLock();
  }
}

/**
 * À lancer une fois avec le compte du club : déclenche l'écran d'autorisation
 * Google (dont l'envoi des mails de connexion des capitaines).
 */
function autoriserScript() {
  var message = 'Autorisations OK. Mails de connexion encore possibles aujourd\'hui : ' + MailApp.getRemainingDailyQuota() + '.';
  // Message non bloquant : lancée depuis l'éditeur, une boîte de dialogue attendrait un clic dans la Sheet.
  console.log(message);
  SpreadsheetApp.getActive().toast(message, '🔑 Autorisations', 10);
}

function afficherLienPage() {
  var url = ScriptApp.getService().getUrl();
  var ui = SpreadsheetApp.getUi();
  if (!url) {
    ui.alert('La page n\'est pas encore déployée : Extensions → Apps Script → Déployer → Nouveau déploiement → Application Web.');
    return;
  }
  ui.alert('Lien à épingler dans les groupes WhatsApp :\n\n' + url);
}

function preparerEntetes_(sheet, entetes) {
  sheet.getRange(1, 1, 1, entetes.length).setValues([entetes]).setFontWeight('bold');
  sheet.setFrozenRows(1);
}

function ajouterListe_(sheet, a1, valeurs) {
  var regle = SpreadsheetApp.newDataValidation().requireValueInList(valeurs, true).build();
  sheet.getRange(a1).setDataValidation(regle);
}

function nouvelId_() {
  return Utilities.getUuid().slice(0, 8);
}

// ---------------------------------------------------------------------------
// Espace capitaines (dans la page web)
//
// Connexion par lien envoyé par mail : le capitaine tape son adresse, reçoit
// un lien contenant un jeton secret, et la page garde ce jeton. Les fonctions
// de gestion exigent ce jeton (ou, dans la Sheet, le compte Google connecté).
// ---------------------------------------------------------------------------

var DUREE_JETON_JOURS = 365;
var MAX_MAILS_PAR_JOUR = 10;

function enMinuscules_(liste) {
  return liste.map(function (e) { return String(e).trim().toLowerCase(); }).filter(String);
}

/**
 * { capitaines: [...], admins: [...], communication: [...] } : propriétés du script, sinon les listes en haut du fichier.
 * (Liste « communication » absente des propriétés, enregistrées avant ce rôle : liste COMMUNICATION.)
 */
function lireAcces_() {
  var brut = PropertiesService.getScriptProperties().getProperty('acces');
  var acces = brut ? JSON.parse(brut) : { capitaines: CAPITAINES, admins: ADMINS };
  var admins = enMinuscules_(acces.admins || []);
  var capitaines = enMinuscules_(acces.capitaines || []).filter(function (e) { return admins.indexOf(e) === -1; });
  return {
    admins: admins,
    capitaines: capitaines,
    communication: enMinuscules_(acces.communication || COMMUNICATION).filter(function (e) {
      return admins.indexOf(e) === -1 && capitaines.indexOf(e) === -1;
    }),
  };
}

function adresseProprietaire_() {
  var proprietaire = SpreadsheetApp.getActive().getOwner();
  return proprietaire ? String(proprietaire.getEmail()).toLowerCase() : '';
}

/** Adresses ayant accès à l'espace capitaines : capitaines, admins et propriétaire de la Sheet. */
function adressesCapitaines_() {
  var acces = lireAcces_(), proprietaire = adresseProprietaire_();
  return acces.capitaines.concat(acces.admins, proprietaire ? [proprietaire] : []);
}

/** Adresses qui peuvent se connecter : capitaines, admins, propriétaire et rôle communication. */
function adressesConnexion_() {
  return adressesCapitaines_().concat(lireAcces_().communication);
}

/** 'admin', 'capitaine', 'communication' ou '' (aucun accès). */
function roleDe_(email) {
  if (adressesAdmins_().indexOf(email) !== -1) return 'admin';
  if (adressesCapitaines_().indexOf(email) !== -1) return 'capitaine';
  if (lireAcces_().communication.indexOf(email) !== -1) return 'communication';
  return '';
}

function adressesAdmins_() {
  var proprietaire = adresseProprietaire_();
  return lireAcces_().admins.concat(proprietaire ? [proprietaire] : []);
}

/** Comme verifierCapitaine_, mais réservé aux administrateurs. */
function verifierAdmin_(jeton) {
  var email = verifierCapitaine_(jeton);
  if (adressesAdmins_().indexOf(email) === -1) throw new Error('Réservé aux administrateurs.');
  return email;
}

/** Liste des accès, pour l'écran 🛡️ Accès (admins seulement). */
function getAcces(jeton) {
  var moi = verifierAdmin_(jeton);
  var acces = lireAcces_(), proprietaire = adresseProprietaire_();
  var membres = [];
  if (proprietaire) membres.push({ email: proprietaire, role: 'admin', proprietaire: true });
  acces.admins.forEach(function (e) { if (e !== proprietaire) membres.push({ email: e, role: 'admin' }); });
  acces.capitaines.forEach(function (e) { if (e !== proprietaire) membres.push({ email: e, role: 'capitaine' }); });
  acces.communication.forEach(function (e) { if (e !== proprietaire) membres.push({ email: e, role: 'communication' }); });
  membres.forEach(function (m) { m.moi = m.email === moi; });
  return { membres: membres };
}

/**
 * Donne un rôle à une adresse : 'admin', 'capitaine', 'communication', ou '' pour lui retirer tout accès
 * (ses connexions en cours et son code capitaine sont effacés). Renvoie la nouvelle liste.
 */
function definirAcces(jeton, adresse, role) {
  var moi = verifierAdmin_(jeton);
  var email = String(adresse || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Adresse e-mail invalide.');
  if (['admin', 'capitaine', 'communication', ''].indexOf(role) === -1) throw new Error('Rôle inconnu.');
  if (email === adresseProprietaire_()) throw new Error('Le compte du club (propriétaire de la Sheet) reste toujours administrateur.');
  if (email === moi) throw new Error('Tu ne peux pas changer ton propre accès : demande à un autre administrateur.');
  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var acces = lireAcces_();
    var sans = function (liste) { return liste.filter(function (e) { return e !== email; }); };
    acces.admins = sans(acces.admins);
    acces.capitaines = sans(acces.capitaines);
    acces.communication = sans(acces.communication);
    if (role === 'admin') acces.admins.push(email);
    if (role === 'capitaine') acces.capitaines.push(email);
    if (role === 'communication') acces.communication.push(email);
    var props = PropertiesService.getScriptProperties();
    props.setProperty('acces', JSON.stringify(acces));
    if (!role) {
      // Plus d'accès : on efface ses connexions (jetons), son code capitaine et son code de mail en cours.
      props.deleteProperty('code_perso_' + email);
      props.deleteProperty('code_' + email);
      var toutes = props.getProperties();
      Object.keys(toutes).forEach(function (cle) {
        if (cle.indexOf('jeton_') !== 0) return;
        try { if (JSON.parse(toutes[cle]).email === email) props.deleteProperty(cle); } catch (e) {}
      });
    }
    console.log(moi + ' : ' + email + ' → ' + (role || 'aucun accès'));
  } finally {
    verrou.releaseLock();
  }
  return getAcces(jeton);
}

/**
 * Renvoie l'adresse du capitaine, ou lève une erreur.
 * avecCommunication : accepte aussi le rôle communication (connexion, code personnel) ;
 * sans lui, réservé aux capitaines et admins (toutes les fonctions de gestion).
 * Avec un jeton : connexion depuis la page. Sans jeton : compte Google
 * connecté (menus de la Sheet) ; vide pour un visiteur de la page publique.
 */
function verifierCapitaine_(jeton, avecCommunication) {
  var email = '';
  if (jeton) {
    var brut = PropertiesService.getScriptProperties().getProperty('jeton_' + jeton);
    var info = brut ? JSON.parse(brut) : null;
    if (info && info.expire > Date.now()) email = info.email;
  } else {
    email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  }
  if (!email || (avecCommunication ? adressesConnexion_() : adressesCapitaines_()).indexOf(email) === -1) {
    throw new Error(jeton ? 'Connexion capitaine expirée : redemande un lien.' : 'Réservé aux capitaines.');
  }
  return email;
}

/**
 * Envoie un lien de connexion si l'adresse est celle d'un capitaine.
 * Renvoie un message qui dit clairement ce qui s'est passé.
 */
function demanderLienCapitaine(adresse) {
  var email = String(adresse || '').trim().toLowerCase();
  if (!email) throw new Error('Tape ton adresse e-mail.');
  if (adressesConnexion_().indexOf(email) === -1) {
    throw new Error('L\'adresse ' + email + ' n\'est pas dans la liste des accès. Vérifie l\'orthographe.');
  }
  var com = roleDe_(email) === 'communication';
  var espace = com ? 'espace com' : 'espace capitaines';

  var props = PropertiesService.getScriptProperties();
  var maintenant = new Date();
  var cleCompteur = 'envois_' + email + '_' + Utilities.formatDate(maintenant, 'Europe/Paris', 'yyyyMMdd');
  var envoyes = Number(props.getProperty(cleCompteur) || 0);
  if (envoyes >= MAX_MAILS_PAR_JOUR) {
    throw new Error('Trop de demandes aujourd\'hui pour ' + email + '. Utilise le dernier mail reçu ou réessaie demain.');
  }

  var jeton = creerJeton_(email);
  var lien = (URL_PAGE || ScriptApp.getService().getUrl()) + '?capitaine=' + jeton;
  var heure = Utilities.formatDate(maintenant, 'Europe/Paris', 'dd/MM HH:mm');
  // Code à taper dans l'appli installée (valable 30 minutes).
  var code = String(Math.floor(100000 + Math.random() * 900000));
  props.setProperty('code_' + email, JSON.stringify({ code: code, jeton: jeton, expire: Date.now() + 30 * 60000, essais: 0 }));
  MailApp.sendEmail({
    to: email,
    // Heure dans l'objet : Gmail ne regroupe pas le mail avec les demandes précédentes.
    subject: NOM_CLUB + ' – Code de connexion ' + (com ? 'espace com' : 'capitaine') + ' (' + heure + ')',
    body: 'Bonjour,\n\nPour te connecter à l\'' + espace + ' du portail championnat :\n\n' +
      '• dans l\'appli installée sur ton téléphone, tape ce code : ' + code + ' (valable 30 minutes)\n\n' +
      '• ou ouvre ce lien dans ton navigateur :\n' + lien + '\n\n' +
      'Le téléphone s\'en souviendra ensuite. Ne transfère pas ce mail : il donne accès à ton ' + espace + '.\n',
    name: NOM_CLUB,
  });
  // Compté seulement une fois le mail réellement parti.
  props.setProperty(cleCompteur, String(envoyes + 1));
  console.log('Lien de connexion envoyé à ' + email);
  return 'Mail envoyé à ' + email + ' (objet « ' + NOM_CLUB + ' – Code de connexion ' + (com ? 'espace com' : 'capitaine') + ' (' + heure + ') »). ' +
    'Il arrive en 1 à 2 minutes ; regarde aussi Spam et Promotions. Tape le code du mail ci-dessous, ou ouvre son lien.';
}

function creerJeton_(email) {
  var jeton = Utilities.getUuid();
  PropertiesService.getScriptProperties()
    .setProperty('jeton_' + jeton, JSON.stringify({ email: email, expire: Date.now() + DUREE_JETON_JOURS * 86400000 }));
  return jeton;
}

/**
 * Connexion par code (appli installée sur l'écran d'accueil : les liens des mails
 * s'ouvrent dans le navigateur, pas dans l'appli). Renvoie { jeton }.
 */
function validerCodeCapitaine(adresse, code) {
  var email = String(adresse || '').trim().toLowerCase();
  var props = PropertiesService.getScriptProperties();
  var brut = props.getProperty('code_' + email);
  var info = brut ? JSON.parse(brut) : null;
  if (!info || info.expire < Date.now()) throw new Error('Code expiré : redemande un mail de connexion.');
  if (info.essais >= 5) throw new Error('Trop d\'essais : redemande un mail de connexion.');
  if (String(code || '').replace(/\D/g, '') !== info.code) {
    info.essais++;
    props.setProperty('code_' + email, JSON.stringify(info));
    throw new Error('Code incorrect. Vérifie le dernier mail reçu.');
  }
  props.deleteProperty('code_' + email);
  verifierCapitaine_(info.jeton, true);
  return { jeton: info.jeton };
}

// Code capitaine choisi par le capitaine (6 chiffres), après une 1re connexion par mail.
// Gardé brouillé (SHA-256 + sel) dans les propriétés du script, jamais en clair.
// 5 erreurs de suite : le code est effacé, il faut repasser par le mail.
var MAX_ESSAIS_CODE_PERSO = 5;

function brouillerCode_(sel, code) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sel + ':' + code, Utilities.Charset.UTF_8));
}

/** Enregistre (ou remplace) le code capitaine du capitaine connecté. */
function definirCodePerso(jeton, code) {
  var email = verifierCapitaine_(jeton, true);
  code = String(code || '');
  if (!/^\d{6}$/.test(code)) throw new Error('Le code doit faire 6 chiffres.');
  if (/^(\d)\1{5}$/.test(code) || code === '123456' || code === '654321') {
    throw new Error('Code trop facile à deviner : choisis-en un autre.');
  }
  var sel = Utilities.getUuid();
  PropertiesService.getScriptProperties()
    .setProperty('code_perso_' + email, JSON.stringify({ sel: sel, empreinte: brouillerCode_(sel, code), essais: 0 }));
  return 'Code capitaine enregistré.';
}

/** Connexion avec l'adresse et le code capitaine choisi. Renvoie { jeton }. */
function connexionCodePerso(adresse, code) {
  var email = String(adresse || '').trim().toLowerCase();
  if (!email) throw new Error('Tape ton adresse e-mail.');
  if (adressesConnexion_().indexOf(email) === -1) {
    throw new Error('L\'adresse ' + email + ' n\'est pas dans la liste des accès. Vérifie l\'orthographe.');
  }
  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var props = PropertiesService.getScriptProperties();
    var brut = props.getProperty('code_perso_' + email);
    if (!brut) throw new Error('PAS_DE_CODE: Pas encore de code personnel pour cette adresse : reçois d\'abord un code par mail.');
    var info = JSON.parse(brut);
    if (brouillerCode_(info.sel, String(code || '').replace(/\D/g, '')) !== info.empreinte) {
      info.essais++;
      if (info.essais >= MAX_ESSAIS_CODE_PERSO) {
        props.deleteProperty('code_perso_' + email);
        throw new Error('PAS_DE_CODE: Trop d\'erreurs : ton code personnel est effacé. Reçois un code par mail pour en choisir un nouveau.');
      }
      props.setProperty('code_perso_' + email, JSON.stringify(info));
      var reste = MAX_ESSAIS_CODE_PERSO - info.essais;
      throw new Error('Code incorrect. Encore ' + reste + ' essai' + (reste > 1 ? 's' : '') + ' avant de devoir repasser par le mail.');
    }
    if (info.essais) { info.essais = 0; props.setProperty('code_perso_' + email, JSON.stringify(info)); }
  } finally {
    verrou.releaseLock();
  }
  return { jeton: creerJeton_(email) };
}

/**
 * Classement d'une case de la Sheet. Une saisie à la main comme « 15/4 » a pu être
 * transformée en date (15 avril) par la Sheet : on la remet en « 15/4 ».
 */
function lireClassement_(valeur, tz) {
  var texte = valeur instanceof Date ? Utilities.formatDate(valeur, tz, 'd/M') : String(valeur === undefined ? '' : valeur).trim();
  return CLASSEMENTS.indexOf(texte) !== -1 ? texte : '';
}

/**
 * Onglet Joueurs avec ses colonnes Classement (en texte, sinon « 15/4 » devient une date),
 * Classement vérifié le et Licence, créées à la 1re utilisation.
 */
function colonnesClassement_() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(ONGLET_JOUEURS);
  if (sheet.getRange(1, 6).getValue() !== ENTETES_JOUEURS[5]) {
    sheet.getRange(1, 3, 1, 4).setValues([ENTETES_JOUEURS.slice(2)]).setFontWeight('bold');
    sheet.getRange('D:D').setNumberFormat('@');
    sheet.getRange('E:E').setNumberFormat('dd/mm/yyyy');
    sheet.getRange('F:F').setNumberFormat('@');
    ajouterListe_(sheet, 'D2:D', CLASSEMENTS);
  }
  return sheet;
}

/**
 * Import de la liste des licenciés (export FFT lu dans la page : seuls nom, licence et
 * classement arrivent ici). joueurs = [{ nom, ancien, licence, classement }] :
 * « ancien » = nom actuel dans la Sheet à renommer (garde ses réponses), sinon le joueur
 * est retrouvé par son nom, ou ajouté. supprimer = noms à retirer de la liste.
 */
function importerJoueurs(jeton, joueurs, supprimer) {
  verifierCapitaine_(jeton);
  if (!Array.isArray(joueurs) || joueurs.length > 300) throw new Error('Liste invalide.');
  var bilan = { ajoutes: [], renommes: [], classements: [], supprimes: [] };
  var verrou = LockService.getScriptLock();
  verrou.waitLock(30000);
  try {
    var sheet = colonnesClassement_();
    var maintenant = new Date();
    var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
    var equipes = GROUPES_INSCRIPTION[0].equipes.join(', ');
    joueurs.forEach(function (j) {
      var nom = nettoyerNom_(j.nom);
      if (nom.length < 2 || nom.length > 40 || !/^[\p{L} .'-]+$/u.test(nom)) throw new Error('Nom invalide : ' + j.nom);
      var classement = CLASSEMENTS.indexOf(String(j.classement || '')) !== -1 ? String(j.classement) : '';
      var licence = String(j.licence || '').toUpperCase().replace(/\s+/g, ' ').trim();
      if (licence && !/^\d{7} ?[A-Z]$/.test(licence)) throw new Error('Licence invalide pour ' + nom + ' : ' + j.licence);
      var lignes = lireLignes_(ONGLET_JOUEURS);
      var noms = lignes.map(function (l) { return String(l[0]).trim(); });
      var i = j.ancien ? noms.indexOf(j.ancien) : -1;
      if (j.ancien && i === -1) throw new Error('Joueur introuvable : ' + j.ancien + '. Rechargez la page.');
      if (i === -1) i = noms.map(cleNom_).indexOf(cleNom_(nom));
      if (i === -1) {
        sheet.appendRow([nom, equipes, maintenant, classement, classement ? maintenant : '', licence]);
        bilan.ajoutes.push(nom);
        return;
      }
      if (noms[i] !== nom) {
        renommerSansVerrou_(noms[i], nom);
        bilan.renommes.push({ avant: noms[i], apres: nom });
      }
      var avant = lireClassement_(lignes[i][3], tz);
      if (avant !== classement) bilan.classements.push({ nom: nom, avant: avant, apres: classement });
      sheet.getRange(i + 2, 4, 1, 3).setValues([[classement, classement ? maintenant : '', licence]]);
    });
    (Array.isArray(supprimer) ? supprimer : []).forEach(function (nom) {
      supprimerSansVerrou_(String(nom));
      bilan.supprimes.push(String(nom));
    });
    PropertiesService.getScriptProperties().setProperty('classements_maj_le', Utilities.formatDate(maintenant, 'Europe/Paris', 'yyyy-MM-dd'));
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
  return bilan;
}

// Joueurs à ajouter une fois à l'onglet Joueurs (nom « Prénom N », classement, licence ; rien d'autre).
// Ignoré si un joueur a déjà ce nom ou cette licence.
var JOUEURS_A_AJOUTER = [
  { nom: 'Quentin S', classement: 'NC', licence: '9125985 Y' },
  { nom: 'Anthonin M', classement: '40', licence: '0717900 A' },
];

function ajouterJoueursUneFois_() {
  var props = PropertiesService.getScriptProperties();
  var cle = function (j) { return 'joueur_ajoute_' + j.licence; };
  var restants = JOUEURS_A_AJOUTER.filter(function (j) { return !props.getProperty(cle(j)); });
  if (!restants.length) return;
  var verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    var sheet = colonnesClassement_();
    var maintenant = new Date();
    restants.forEach(function (j) {
      if (props.getProperty(cle(j))) return;
      var lignes = lireLignes_(ONGLET_JOUEURS);
      var licenceCle = j.licence.replace(/\s/g, '');
      var deja = lignes.some(function (l) {
        return cleNom_(l[0]) === cleNom_(j.nom) || String(l[5] || '').replace(/\s/g, '').toUpperCase() === licenceCle;
      });
      if (!deja) {
        sheet.appendRow([j.nom, GROUPES_INSCRIPTION[0].equipes.join(', '), maintenant, j.classement, maintenant, j.licence]);
      }
      props.setProperty(cle(j), maintenant.toISOString());
    });
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
}

// Licences et classements relevés une fois sur l'export FFT « Liste des adhérents » du 09/11/2026
// (hommes adultes du club ; mêmes règles que l'import 📥 Liste FFT : seuls nom, licence et classement
// sont repris ici, jamais adresse / téléphone / date de naissance). Ne met à jour que les joueurs déjà
// présents dans l'onglet Joueurs (retrouvés par leur nom) : n'ajoute personne de nouveau.
var LICENCES_A_IMPORTER = [
  { nom: 'Jacques B', licence: '9466127 T', classement: '40' },
  { nom: 'Cédric C', licence: '6177519 U', classement: 'NC' },
  { nom: 'Fabien C', licence: '7362942 X', classement: '30/3' },
  { nom: 'Julian C', licence: '0198457 N', classement: '30/1' },
  { nom: 'Pierre D', licence: '1355779 X', classement: '30/1' },
  { nom: 'Alexandre G', licence: '2866450 F', classement: 'NC' },
  { nom: 'Emmanuel G', licence: '1198167 E', classement: '30/3' },
  { nom: 'Adrien G', licence: '4138527 Y', classement: '30/3' },
  { nom: 'Florent G', licence: '3963761 K', classement: '30' },
  { nom: 'Alexis H', licence: '2596557 U', classement: '40' },
  { nom: 'Matthieu J', licence: '4030840 X', classement: '30/1' },
  { nom: 'Camille K', licence: '2912429 H', classement: 'NC' },
  { nom: 'Adem K', licence: '3598139 V', classement: '40' },
  { nom: 'Johann L', licence: '9269783 A', classement: '30' },
  { nom: 'Samy L', licence: '5911470 K', classement: '30/4' },
  { nom: 'Bruno M', licence: '9126011 B', classement: 'NC' },
  { nom: 'Sofiane M', licence: '1931054 W', classement: 'NC' },
  { nom: 'Julien M', licence: '1198169 G', classement: '30/3' },
  { nom: 'Sylvain P', licence: '7882502 L', classement: '30/2' },
  { nom: 'Nicolas P', licence: '2912430 J', classement: '30/4' },
  { nom: 'Thomas P', licence: '0467918 F', classement: '40' },
  { nom: 'Xavier P', licence: '5742413 C', classement: '30/5' },
  { nom: 'Anthony P', licence: '3266667 Z', classement: '30/1' },
  { nom: 'Pierre P', licence: '3598148 E', classement: 'NC' },
  { nom: 'Jonathan R', licence: '4331409 C', classement: 'NC' },
  { nom: 'Mathéo R', licence: '3711504 T', classement: 'NC' },
  { nom: 'Quentin S', licence: '9125985 Y', classement: 'NC' },
  { nom: 'Jacky Y', licence: '5631119 F', classement: '30/3' },
];

/** Met à jour licence (+ classement) des joueurs de LICENCES_A_IMPORTER déjà présents dans l'onglet Joueurs. */
function importerLicencesUneFois_() {
  var props = PropertiesService.getScriptProperties();
  var cle = function (j) { return 'licence_importee_2026_11_09_' + j.licence; };
  var restants = LICENCES_A_IMPORTER.filter(function (j) { return !props.getProperty(cle(j)); });
  if (!restants.length) return;
  var verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    var sheet = colonnesClassement_();
    var maintenant = new Date();
    restants.forEach(function (j) {
      if (props.getProperty(cle(j))) return;
      var lignes = lireLignes_(ONGLET_JOUEURS);
      var noms = lignes.map(function (l) { return String(l[0]).trim(); });
      var i = noms.map(cleNom_).indexOf(cleNom_(j.nom));
      if (i !== -1) {
        sheet.getRange(i + 2, 4, 1, 3).setValues([[j.classement, j.classement ? maintenant : '', j.licence]]);
      }
      props.setProperty(cle(j), maintenant.toISOString());
    });
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
}

// Classements (et licences manquantes) relevés sur l'export FFT « Liste des adhérents » du 01/12/2026
// (hommes du club ; seuls nom, licence et classement). Ne touche qu'aux joueurs déjà dans l'onglet
// Joueurs, retrouvés par leur licence, sinon par leur nom s'ils n'ont pas encore de licence (ou la même) :
// « Paul G », « Paul Guitton » ou « Paul Gu » (seulement si un seul joueur correspond). N'ajoute personne. Met le classement à jour et complète la licence si elle manque.
var MAJ_CLASSEMENTS_LE = '2026-12-01';
var CLASSEMENTS_A_METTRE_A_JOUR = [
  { nom: 'Jacques B', complet: 'Jacques Barotin', licence: '9466127 T', classement: '40' },
  { nom: 'Gabriel B', complet: 'Gabriel Bonneau', licence: '9148619 A', classement: 'NC' },
  { nom: 'Loris B', complet: 'Loris Boudaud', licence: '2596472 B', classement: 'NC' },
  { nom: 'Lenzo B', complet: 'Lenzo Boumard', licence: '2591720 L', classement: 'NC' },
  { nom: 'Baptiste B', complet: 'Baptiste Brochard', licence: '4331416 K', classement: 'NC' },
  { nom: 'Pierre C', complet: 'Pierre Chaigneau', licence: '1744628 J', classement: 'NC' },
  { nom: 'Cédric C', complet: 'Cédric Charbonneau', licence: '6177519 U', classement: 'NC' },
  { nom: 'Fabien C', complet: 'Fabien Chauvineau', licence: '7362942 X', classement: '30/3' },
  { nom: 'Julian C', complet: 'Julian Corre', licence: '0198457 N', classement: '30/1' },
  { nom: 'Pierre D', complet: 'Pierre De Forville', licence: '1355779 X', classement: '30/1' },
  { nom: 'Marceau G', complet: 'Marceau Gaborieau', licence: '4331405 Y', classement: 'NC' },
  { nom: 'Soan G', complet: 'Soan Gautron', licence: '2912424 C', classement: 'NC' },
  { nom: 'Théo G', complet: 'Théo Gilbert', licence: '9125927 K', classement: 'NC' },
  { nom: 'Alexandre G', complet: 'Alexandre Girardeau', licence: '2866450 F', classement: 'NC' },
  { nom: 'Louis G', complet: 'Louis Girardeau', licence: '4331408 B', classement: '40' },
  { nom: 'Emmanuel G', complet: 'Emmanuel Godet', licence: '1198167 E', classement: '30/3' },
  { nom: 'Adrien G', complet: 'Adrien Guery', licence: '4138527 Y', classement: '30/3' },
  { nom: 'Florent G', complet: 'Florent Guery', licence: '3963761 K', classement: '30/1' },
  { nom: 'Paul G', complet: 'Paul Guitton', licence: '9890874 Z', classement: '40' },
  { nom: 'Alexis H', complet: 'Alexis Hermouet', licence: '2596557 U', classement: '40' },
  { nom: 'Matthieu J', complet: 'Matthieu Jamin', licence: '4030840 X', classement: '30/1' },
  { nom: 'Camille K', complet: 'Camille Kita', licence: '2912429 H', classement: 'NC' },
  { nom: 'Adem K', complet: 'Adem Kutlu', licence: '3598139 V', classement: '40' },
  { nom: 'Malone L', complet: 'Malone Liaigre', licence: '9125930 N', classement: 'NC' },
  { nom: 'Manohe L', complet: 'Manohe Liaigre', licence: '9125935 U', classement: 'NC' },
  { nom: 'Johann L', complet: 'Johann Liard', licence: '9269783 A', classement: '30' },
  { nom: 'Samy L', complet: 'Samy Liege', licence: '5911470 K', classement: '30/4' },
  { nom: 'Bruno M', complet: 'Bruno Mariaz', licence: '9126011 B', classement: 'NC' },
  { nom: 'Sofiane M', complet: 'Sofiane Mébarka', licence: '1931054 W', classement: 'NC' },
  { nom: 'Julien M', complet: 'Julien Méchineau', licence: '1198169 G', classement: '30/3' },
  { nom: 'Eliott M', complet: 'Eliott Metaireau Kutlu', licence: '9125968 E', classement: 'NC' },
  { nom: 'Anthonin M', complet: 'Anthonin Mignet', licence: '0717900 A', classement: '40' },
  { nom: 'Simon P', complet: 'Simon Pacteau', licence: '3598142 Y', classement: '40' },
  { nom: 'Diego P', complet: 'Diego Parra', licence: '3598146 C', classement: 'NC' },
  { nom: 'Manoé P', complet: 'Manoé Pasquiet', licence: '2029985 E', classement: 'NC' },
  { nom: 'Sylvain P', complet: 'Sylvain Peault', licence: '7882502 L', classement: '30/2' },
  { nom: 'Nicolas P', complet: 'Nicolas Petiot', licence: '2912430 J', classement: '30/4' },
  { nom: 'Thomas P', complet: 'Thomas Pichodo', licence: '0467918 F', classement: '40' },
  { nom: 'Xavier P', complet: 'Xavier Pichodo', licence: '5742413 C', classement: '40' },
  { nom: 'Thibault P', complet: 'Thibault Pineau', licence: '2596438 P', classement: '40' },
  { nom: 'Anthony P', complet: 'Anthony Plassan', licence: '3266667 Z', classement: '30/1' },
  { nom: 'Pierre P', complet: 'Pierre Potier', licence: '3598148 E', classement: 'NC' },
  { nom: 'Mathew R', complet: 'Mathew Raveleau', licence: '0717901 B', classement: 'NC' },
  { nom: 'Nolan R', complet: 'Nolan Richard', licence: '2596445 X', classement: 'NC' },
  { nom: 'Jonathan R', complet: 'Jonathan Roger', licence: '4331409 C', classement: 'NC' },
  { nom: 'Mathéo R', complet: 'Mathéo Roirand', licence: '3711504 T', classement: 'NC' },
  { nom: 'Quentin S', complet: 'Quentin Simon', licence: '9125985 Y', classement: '40' },
  { nom: 'Alexandre Y', complet: 'Alexandre You', licence: '1198155 S', classement: '40' },
  { nom: 'Jacky Y', complet: 'Jacky Youx', licence: '5631119 F', classement: '30/2' },
];

/** Le nom d'une ligne de l'onglet Joueurs correspond-il à ce licencié ? (« Paul G », « Paul Guitton », « Paul Gu »…) */
function nomCorrespond_(nomAppli, j) {
  var cle = cleNom_(nomAppli), prenom = cleNom_(j.nom.split(' ')[0]), famille = cleNom_(j.complet).slice(prenom.length);
  if (cle === cleNom_(j.nom) || cle === cleNom_(j.complet)) return true;
  if (cle.indexOf(prenom) !== 0) return false;
  var reste = cle.slice(prenom.length);
  return reste.length > 0 && famille.indexOf(reste) === 0;
}

function mettreAJourClassementsUneFois_() {
  var props = PropertiesService.getScriptProperties();
  // 2e passage (« _b ») : recherche par nom plus souple, pour ceux qui n'avaient pas été retrouvés.
  var cleProp = 'classements_maj_' + MAJ_CLASSEMENTS_LE + '_b';
  if (props.getProperty(cleProp)) return;
  var verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    if (props.getProperty(cleProp)) return;
    var sheet = colonnesClassement_();
    var maintenant = new Date();
    var lignes = lireLignes_(ONGLET_JOUEURS);
    var licenceDe = function (l) { return String(l[5] || '').replace(/\s/g, '').toUpperCase(); };
    var pris = {};
    CLASSEMENTS_A_METTRE_A_JOUR.forEach(function (j) {
      var licenceCle = j.licence.replace(/\s/g, '');
      var i = lignes.map(licenceDe).indexOf(licenceCle);
      if (i === -1) {
        var candidats = [];
        lignes.forEach(function (l, k) {
          if (String(l[0]).trim() && nomCorrespond_(l[0], j) && (!licenceDe(l) || licenceDe(l) === licenceCle)) candidats.push(k);
        });
        if (candidats.length === 1) i = candidats[0]; // plusieurs possibles : on ne devine pas
      }
      if (i === -1 || pris[i] || !String(lignes[i][0]).trim()) return;
      pris[i] = true;
      var licence = String(lignes[i][5] || '').trim() || j.licence;
      sheet.getRange(i + 2, 4, 1, 3).setValues([[j.classement, maintenant, licence]]);
    });
    props.setProperty('classements_maj_le', MAJ_CLASSEMENTS_LE);
    props.setProperty(cleProp, maintenant.toISOString());
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
}

/**
 * Classement d'un joueur, saisi par un capitaine ('' pour l'effacer).
 * Remet aussi la date de vérification à aujourd'hui (même classement = « toujours bon »).
 */
function definirClassement(jeton, nom, classement) {
  verifierCapitaine_(jeton);
  classement = String(classement || '');
  if (classement && CLASSEMENTS.indexOf(classement) === -1) throw new Error('Classement inconnu : ' + classement);
  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var sheet = colonnesClassement_();
    var noms = lireLignes_(ONGLET_JOUEURS).map(function (l) { return String(l[0]).trim(); });
    var i = noms.indexOf(nom);
    if (i === -1) throw new Error('Joueur introuvable. Rechargez la page.');
    var maintenant = new Date();
    sheet.getRange(i + 2, 4).setNumberFormat('@');
    sheet.getRange(i + 2, 4, 1, 2).setValues([[classement, classement ? maintenant : '']]);
    SpreadsheetApp.flush();
    return { classement: classement, classementLe: classement ? Utilities.formatDate(maintenant, 'Europe/Paris', 'yyyy-MM-dd') : '' };
  } finally {
    verrou.releaseLock();
  }
}

/** Équipes d'une ligne de l'onglet Joueurs (colonne Équipe(s)). */
function equipesDe_(ligne) {
  return String(ligne[1]).split(',').map(function (e) { return e.trim(); }).filter(String);
}

/**
 * Figer un joueur dans une équipe (il ne peut plus donner de dispo pour l'autre),
 * ou '' pour le rendre libre (toutes les équipes). Écrit dans la colonne Équipe(s).
 */
function definirFige(jeton, nom, equipe) {
  verifierCapitaine_(jeton);
  equipe = String(equipe || '');
  if (equipe && EQUIPES.indexOf(equipe) === -1) throw new Error('Équipe inconnue : ' + equipe);
  var equipes = equipe ? [equipe] : EQUIPES.slice();
  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var i = lireLignes_(ONGLET_JOUEURS).map(function (l) { return String(l[0]).trim(); }).indexOf(nom);
    if (i === -1) throw new Error('Joueur introuvable. Rechargez la page.');
    SpreadsheetApp.getActive().getSheetByName(ONGLET_JOUEURS).getRange(i + 2, 2).setValue(equipes.join(', '));
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
  return { equipes: equipes };
}

/** 'N°1' … 'N°<NB_POSITIONS>' ou 'Remplaçant'. */
function roleValide_(role) {
  var m = /^N°(\d)$/.exec(role);
  return role === 'Remplaçant' || (m && +m[1] >= 1 && +m[1] <= NB_POSITIONS);
}

/**
 * Retenir un joueur pour une rencontre : role 'N°1'…'N°4', 'Remplaçant' ou '' pour le retirer.
 * Une position n'appartient qu'à un joueur : la donner à un autre la retire au précédent.
 */
function definirSelection(jeton, idRencontre, nom, role) {
  verifierCapitaine_(jeton);
  if (role && !roleValide_(role)) throw new Error('Position inconnue.');
  if (!ligneRencontre_(idRencontre)) throw new Error('Rencontre introuvable. Rechargez la page.');
  var noms = lireLignes_(ONGLET_JOUEURS).map(function (l) { return String(l[0]).trim(); });
  if (noms.indexOf(nom) === -1) throw new Error('Joueur inconnu : ' + nom);

  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var sheet = ongletSelection_();
    var lignes = lireLignes_(ONGLET_SELECTION);
    var index = -1;
    for (var i = 0; i < lignes.length; i++) {
      if (String(lignes[i][0]) === idRencontre && String(lignes[i][1]) === nom) { index = i; break; }
    }
    if (!role) {
      if (index !== -1) sheet.deleteRow(index + 2);
    } else if (index !== -1) {
      sheet.getRange(index + 2, 3, 1, 2).setValues([[role, new Date()]]);
    } else {
      sheet.appendRow([idRencontre, nom, role, new Date()]);
    }
    if (role && role !== 'Remplaçant') {
      supprimerLignesSelection_(function (l) {
        return String(l[0]) === idRencontre && String(l[1]) !== nom && String(l[2]) === role;
      });
    }
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
  return lireSelection_();
}

/** Adresse et rôle de la personne connectée avec ce jeton (erreur si le jeton n'est plus valable). */
function infoCapitaine(jeton) {
  var email = verifierCapitaine_(jeton, true);
  var role = roleDe_(email);
  return { email: email, admin: role === 'admin', role: role };
}

function deconnecterCapitaine(jeton) {
  if (/^[0-9a-f-]{36}$/.test(String(jeton))) PropertiesService.getScriptProperties().deleteProperty('jeton_' + jeton);
}

function getDonneesCapitaines(jeton) {
  verifierCapitaine_(jeton);
  var reponses = lireReponses_();
  return {
    equipes: EQUIPES,
    lieux: LIEUX,
    statuts: STATUTS,
    rencontres: lireRencontres_().map(function (r) {
      r.nbReponses = Object.keys(reponses[r.id] || {}).length;
      return r;
    }),
  };
}

/** Ajoute (sans id) ou modifie (avec id) une rencontre. */
function enregistrerRencontre(jeton, r) {
  verifierCapitaine_(jeton);
  var m = String(r.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) throw new Error('Date invalide.');
  if (EQUIPES.indexOf(r.equipe) === -1) throw new Error('Équipe inconnue.');
  if (r.lieu && LIEUX.indexOf(r.lieu) === -1) throw new Error('Lieu inconnu.');
  var terrains = String(r.terrains || '');
  if (terrains && TERRAINS.indexOf(terrains) === -1) throw new Error('Nombre de terrains invalide.');
  if (STATUTS.indexOf(r.statut) === -1) throw new Error('Statut inconnu.');
  var valeurs = [
    new Date(+m[1], +m[2] - 1, +m[3]),
    formaterHeure_(r.heure || ''),
    r.equipe,
    String(r.adversaire || '').trim(),
    r.lieu || '',
    r.statut,
    String(r.infos || '').trim(),
    terrains,
  ];

  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var sheet = SpreadsheetApp.getActive().getSheetByName(ONGLET_RENCONTRES);
    // Colonne Terrains ajoutée après coup : en-tête posé au premier enregistrement.
    if (!sheet.getRange(1, 9).getValue()) sheet.getRange(1, 9).setValue('Terrains').setFontWeight('bold');
    if (r.id) {
      var ligne = ligneRencontre_(r.id);
      if (!ligne) throw new Error('Rencontre introuvable. Rechargez le panneau.');
      sheet.getRange(ligne, 2, 1, valeurs.length).setValues([valeurs]);
    } else {
      sheet.appendRow([nouvelId_()].concat(valeurs));
    }
    var derniere = sheet.getLastRow();
    if (derniere > 2) sheet.getRange(2, 1, derniere - 1, sheet.getLastColumn()).sort([{ column: 2 }, { column: 4 }]);
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
  return getDonneesCapitaines(jeton);
}

/** Supprime une rencontre et les réponses des joueurs à cette rencontre. */
function supprimerRencontre(jeton, id) {
  verifierCapitaine_(jeton);
  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActive();
    var ligne = ligneRencontre_(id);
    if (!ligne) throw new Error('Rencontre introuvable. Rechargez le panneau.');
    ss.getSheetByName(ONGLET_RENCONTRES).deleteRow(ligne);

    supprimerLignesSelection_(function (l) { return String(l[0]) === id; });
    var reponses = ss.getSheetByName(ONGLET_REPONSES);
    lireLignes_(ONGLET_REPONSES)
      .map(function (l, i) { return String(l[0]) === id ? i + 2 : 0; })
      .filter(Boolean)
      .reverse()
      .forEach(function (n) { reponses.deleteRow(n); });
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
  return getDonneesCapitaines(jeton);
}

/** Renomme un joueur dans l'onglet Joueurs et dans ses réponses. */
function renommerJoueur(jeton, ancien, nouveauSaisi) {
  verifierCapitaine_(jeton);
  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    return { nom: renommerSansVerrou_(ancien, nouveauSaisi) };
  } finally {
    verrou.releaseLock();
  }
}

/** Renomme un joueur partout (Joueurs, Réponses, Sélection). À appeler sous verrou. */
function renommerSansVerrou_(ancien, nouveauSaisi) {
  var nouveau = nettoyerNom_(nouveauSaisi);
  if (nouveau.length < 2 || nouveau.length > 40 || !/^[\p{L} .'-]+$/u.test(nouveau)) throw new Error('Nom invalide : ' + nouveauSaisi);
  var ss = SpreadsheetApp.getActive();
  var noms = lireLignes_(ONGLET_JOUEURS).map(function (l) { return String(l[0]).trim(); });
  var i = noms.indexOf(ancien);
  if (i === -1) throw new Error('Joueur introuvable : ' + ancien + '. Rechargez la page.');
  var doublon = noms.filter(function (n, j) { return j !== i && cleNom_(n) === cleNom_(nouveau); })[0];
  if (doublon) throw new Error('« ' + doublon + ' » existe déjà : supprime plutôt le doublon.');
  ss.getSheetByName(ONGLET_JOUEURS).getRange(i + 2, 1).setValue(nouveau);
  if (ss.getSheetByName(ONGLET_SELECTION)) {
    var selection = ss.getSheetByName(ONGLET_SELECTION);
    lireLignes_(ONGLET_SELECTION).forEach(function (l, j) {
      if (String(l[1]).trim() === ancien) selection.getRange(j + 2, 2).setValue(nouveau);
    });
  }
  var reponses = ss.getSheetByName(ONGLET_REPONSES);
  lireLignes_(ONGLET_REPONSES).forEach(function (l, j) {
    if (String(l[1]).trim() === ancien) reponses.getRange(j + 2, 2).setValue(nouveau);
  });
  SpreadsheetApp.flush();
  return nouveau;
}

/** Supprime un joueur et ses réponses. */
function supprimerJoueur(jeton, nom) {
  verifierCapitaine_(jeton);
  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    supprimerSansVerrou_(nom);
  } finally {
    verrou.releaseLock();
  }
  return { nom: nom };
}

/** Supprime un joueur, ses réponses et sa sélection. À appeler sous verrou. */
function supprimerSansVerrou_(nom) {
  var ss = SpreadsheetApp.getActive();
  var i = lireLignes_(ONGLET_JOUEURS).map(function (l) { return String(l[0]).trim(); }).indexOf(nom);
  if (i === -1) throw new Error('Joueur introuvable : ' + nom + '. Rechargez la page.');
  ss.getSheetByName(ONGLET_JOUEURS).deleteRow(i + 2);
  supprimerLignesSelection_(function (l) { return String(l[1]).trim() === nom; });
  var reponses = ss.getSheetByName(ONGLET_REPONSES);
  lireLignes_(ONGLET_REPONSES)
    .map(function (l, j) { return String(l[1]).trim() === nom ? j + 2 : 0; })
    .filter(Boolean).reverse()
    .forEach(function (n) { reponses.deleteRow(n); });
  SpreadsheetApp.flush();
}

function supprimerLignesSelection_(condition) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(ONGLET_SELECTION);
  if (!sheet) return;
  lireLignes_(ONGLET_SELECTION)
    .map(function (l, i) { return condition(l) ? i + 2 : 0; })
    .filter(Boolean).reverse()
    .forEach(function (n) { sheet.deleteRow(n); });
}

function ligneRencontre_(id) {
  var ids = lireLignes_(ONGLET_RENCONTRES).map(function (l) { return String(l[0]); });
  var i = ids.indexOf(String(id));
  return i === -1 ? 0 : i + 2;
}

// ---------------------------------------------------------------------------
// Résultats des rencontres
// ---------------------------------------------------------------------------

/** Onglet Résultats, créé au premier besoin. */
function ongletResultats_() {
  var ss = SpreadsheetApp.getActive();
  var sheet = ss.getSheetByName(ONGLET_RESULTATS);
  if (!sheet) {
    sheet = ss.insertSheet(ONGLET_RESULTATS);
    preparerEntetes_(sheet, ENTETES_RESULTATS);
    sheet.getRange('B:B').setNumberFormat('dd/mm/yyyy');
    // Texte : sinon la Sheet transforme « 30/1 » ou « 6-3 » en date.
    sheet.getRange('H:H').setNumberFormat('@');
    sheet.getRange('J:K').setNumberFormat('@');
    sheet.getRange('M:M').setNumberFormat('dd/mm/yyyy hh:mm');
  }
  return sheet;
}

/** Texte d'une cellule « a / b » → ['a', 'b']. */
function listeDe_(valeur) {
  return String(valeur == null ? '' : valeur).split('/').map(function (x) { return x.trim(); }).filter(String);
}

/**
 * Résultats saisis, la rencontre la plus récente en premier :
 * [{ id, date, equipe, adversaire, lieu, parties: [{ partie, nous, cltNous, eux, cltEux, score, resultat }] }]
 */
function lireResultats_() {
  var ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName(ONGLET_RESULTATS)) return [];
  var tz = ss.getSpreadsheetTimeZone();
  var parId = {}, liste = [];
  lireLignes_(ONGLET_RESULTATS).forEach(function (l) {
    var id = String(l[0]).trim();
    if (!id) return;
    if (!parId[id]) {
      parId[id] = {
        id: id,
        date: l[1] instanceof Date ? Utilities.formatDate(l[1], tz, 'yyyy-MM-dd') : String(l[1]).trim(),
        equipe: String(l[2]).trim(),
        adversaire: String(l[3]).trim(),
        lieu: String(l[4]).trim(),
        parties: [],
      };
      liste.push(parId[id]);
    }
    // Classement : une seule valeur par joueur, le « / » de « 30/1 » ne sépare pas.
    var nous = listeDe_(l[6]), eux = listeDe_(l[8]);
    parId[id].parties.push({
      partie: String(l[5]).trim(),
      nous: nous,
      cltNous: classementsDe_(l[7], nous.length),
      eux: eux,
      cltEux: classementsDe_(l[9], eux.length),
      score: String(l[10]).trim(),
      resultat: RESULTATS.indexOf(String(l[11]).trim()) !== -1 ? String(l[11]).trim() : '',
    });
  });
  liste.forEach(function (r) {
    r.parties.sort(function (a, b) { return rangPartie_(a.partie) - rangPartie_(b.partie); });
  });
  return liste.sort(function (a, b) { return b.date.localeCompare(a.date) || a.equipe.localeCompare(b.equipe); });
}

function rangPartie_(partie) {
  var i = PARTIES.indexOf(partie);
  return i === -1 ? PARTIES.length : i;
}

/** « 30/1 » (1 joueur) ou « 13 ; 18 » (double) → liste de classements. */
function classementsDe_(valeur, nb) {
  var texte = String(valeur == null ? '' : valeur).trim();
  if (nb <= 1) return [texte];
  return texte.split(';').map(function (x) { return x.trim(); });
}

/**
 * Enregistre (remplace) le résultat d'une rencontre. parties : [{ partie, nous: [noms],
 * cltNous: [..], eux: [noms], cltEux: [..], score, resultat }]. Liste vide = effacer le résultat.
 */
function enregistrerResultat(jeton, idRencontre, parties) {
  verifierCapitaine_(jeton);
  var ligne = lireLignes_(ONGLET_RENCONTRES).filter(function (l) { return String(l[0]) === String(idRencontre); })[0];
  if (!ligne) throw new Error('Rencontre introuvable. Rechargez la page.');
  var texte = function (x, max) { return String(x == null ? '' : x).trim().slice(0, max); };
  var noms = function (x) { return [].concat(x || []).map(function (n) { return texte(n, 60).replace(/\//g, '-'); }).filter(String).slice(0, 2); };
  var vues = {};
  var lignes = [].concat(parties || []).map(function (p) {
    if (PARTIES.indexOf(p.partie) === -1) throw new Error('Partie inconnue : ' + p.partie);
    if (vues[p.partie]) throw new Error(p.partie + ' en double.');
    vues[p.partie] = true;
    var resultat = String(p.resultat || '');
    if (resultat && RESULTATS.indexOf(resultat) === -1) throw new Error('Résultat inconnu : ' + resultat);
    var nous = noms(p.nous), eux = noms(p.eux);
    var clt = function (liste, nb) { return [].concat(liste || []).slice(0, nb).map(function (c) { return texte(c, 10).replace(/;/g, ''); }).join(' ; '); };
    return [String(idRencontre), ligne[1], String(ligne[3]).trim(), String(ligne[4]).trim(), String(ligne[5]).trim(), p.partie,
      nous.join(' / '), clt(p.cltNous, Math.max(nous.length, 1)), eux.join(' / '), clt(p.cltEux, Math.max(eux.length, 1)),
      texte(p.score, 40), resultat, new Date()];
  });

  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var sheet = ongletResultats_();
    var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
    var cleRencontre = cleResultat_([idRencontre, ligne[1], ligne[3]], tz);
    // Remplace aussi un résultat de la même date et de la même équipe enregistré sous un autre ID.
    lireLignes_(ONGLET_RESULTATS)
      .map(function (l, i) { return String(l[0]) === String(idRencontre) || cleResultat_(l, tz) === cleRencontre ? i + 2 : 0; })
      .filter(Boolean).reverse()
      .forEach(function (n) { sheet.deleteRow(n); });
    if (lignes.length) sheet.getRange(sheet.getLastRow() + 1, 1, lignes.length, ENTETES_RESULTATS.length).setValues(lignes);
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
  return lireResultats_();
}

// Résultat déjà joué au moment de la mise en ligne de l'écran Résultats (feuille de match Ten'Up).
var RESULTATS_INITIAUX = [
  {
    date: '2026-10-18', equipe: 'Hommes 1', adversaire: 'TC Les Achards 2', lieu: 'Extérieur',
    parties: [
      ['Simple 1', 'Anthony P', '30/1', 'Grégory Supiot', '30', '5-7 6-7(4)', 'Perdu'],
      ['Simple 2', 'Julian C', '30/1', 'Nicolas Ferre', '30/2', '6-3 1-6 5-7', 'Perdu'],
      ['Simple 3', 'Julien M', '30/2', 'David Vaillant', '30/2', '6-2 6-7(3) 3-6', 'Perdu'],
      ['Simple 4', 'Alexandre Y', '40', 'Romain Joubert', '30/3', '7-6(5) 0-6 1-6', 'Perdu'],
      ['Double 1', 'Julian C / Alexandre Y', '13 ; 18', 'David Vaillant / Romain Joubert', '14 ; 15', '3-6 3-6', 'Perdu'],
    ],
  },
  {
    date: '2026-10-18', equipe: 'Hommes 2', adversaire: 'St Etienne Palluau 1', lieu: 'Extérieur',
    parties: [
      ['Simple 1', 'Adrien G', '30/3', 'Quentin Le Gouedec', '30/1', '0-6 0-6', 'Perdu'],
      ['Simple 2', 'Adem K', '40', 'Stéphane Arnoult', '30/3', '1-6 4-6', 'Perdu'],
      ['Simple 3', 'Jonathan R', 'NC', 'Alexis Musset', '30/5', '0-6 4-6', 'Perdu'],
      ['Simple 4', 'Sofiane M', 'NC', 'Olivier Beaudeau', '40', '4-6 0-6', 'Perdu'],
      ['Double 1', 'Jonathan R / Sofiane M', '19 ; 19', 'Quentin Le Gouedec / Stéphane Arnoult', '13 ; 15', '5-7 5-7', 'Perdu'],
    ],
  },
  {
    date: '2026-11-01', equipe: 'Hommes 2', adversaire: 'TC Flavois', lieu: 'Domicile',
    parties: [
      ['Simple 1', 'Matthieu J', '30/1', 'Jean-François Fournier', '30/2', '7-6(2) 6-2', 'Gagné'],
      ['Simple 2', 'Jacky Y', '30/3', 'Alexandre Bonnaud', '30/3', '6-4 6-0', 'Gagné'],
      ['Simple 3', 'Adrien G', '30/3', 'Stéphane Molinet', '30/3', '3-6 6-1 2-6', 'Perdu'],
      ['Simple 4', 'Nicolas P', '30/4', 'Anthony Delhumeau', '40', '6-0 2-6 6-1', 'Gagné'],
      ['Double 1', 'Matthieu J / Jacky Y', '13 ; 15', 'Jean-François Fournier / Alexandre Bonnaud', '14 ; 15', '6-2 6-7(5) 10-5', 'Gagné'],
    ],
  },
  {
    date: '2026-11-08', equipe: 'Hommes 1', adversaire: 'Ste Hermine TC 1', lieu: 'Domicile',
    parties: [
      ['Simple 1', 'Johann L', '30', 'Timeo Morteau', '15/4', '3-6 0-6', 'Perdu'],
      ['Simple 2', 'Anthony P', '30/1', 'Jean Christophe Martin', '15/5', '6-4 6-4', 'Gagné'],
      ['Simple 3', 'Pierre D', '30/1', 'David Maudet', '30', '7-6(5) 6-3', 'Gagné'],
      ['Simple 4', 'Julien M', '30/3', 'Gwenaël Simon', '30/1', '1-6 0-6', 'Perdu'],
      ['Double 1', 'Pierre D / Anthony P', '13 ; 13', 'Timeo Morteau / Jean Christophe Martin', '10 ; 11', '4-6 4-6', 'Perdu'],
    ],
  },
  {
    date: '2026-11-15', equipe: 'Hommes 2', adversaire: 'Tennis Rives de l\'Yon 1', lieu: 'Domicile',
    parties: [
      ['Simple 1', 'Jacky Y', '30/3', 'Emmanuel Rambaud', '30/1', '6-4 6-7(4) 7-5', 'Gagné'],
      ['Simple 2', 'Julien M', '30/3', 'Gwenael Rousseau', '30/1', '5-7 1-6', 'Perdu'],
      ['Simple 3', 'Adem K', '40', 'Nicolas Rousseau', '30/4', '0-6 0-6', 'Perdu'],
      ['Simple 4', 'Sofiane M', 'NC', 'Christophe Arnoux', '40', '3-6 0-6', 'Perdu'],
      ['Double 1', 'Jacky Y / Julien M', '15 ; 15', 'Gwenael Rousseau / Emmanuel Rambaud', '13 ; 13', '3-6 4-6', 'Perdu'],
    ],
  },
  {
    date: '2026-12-06', equipe: 'Hommes 1', adversaire: 'TC de Montaigu 4', lieu: 'Domicile',
    parties: [
      ['Simple 1', 'Johann L', '30', 'Alexandre Delorme', '30/1', '6-2 3-6 6-2', 'Gagné'],
      ['Simple 2', 'Anthony P', '30/1', 'Sébastien Vanhoenackere', '30/2', '6-1 6-4', 'Gagné'],
      ['Simple 3', 'Pierre D', '30/1', 'Mathieu Catala', '30/2', '6-2 6-1', 'Gagné'],
      ['Simple 4', 'Florent G', '30/1', 'Florent Lambert', '30/3', '7-5 6-1', 'Gagné'],
      ['Double 1', 'Johann L / Florent G', '12 ; 13', 'Sébastien Vanhoenackere / Mathieu Catala', '14 ; 14', '6-1 6-3', 'Gagné'],
    ],
  },
  {
    date: '2026-12-06', equipe: 'Hommes 2', adversaire: 'TC Bellevigny 2', lieu: 'Extérieur',
    parties: [
      ['Simple 1', 'Matthieu J', '30/1', 'Morgan Rotureau', '30/1', '6-4 1-6 6-2', 'Gagné'],
      ['Simple 2', 'Jacky Y', '30/2', 'Julien Delmer', '30/1', '6-0 6-2', 'Gagné'],
      ['Simple 3', 'Adrien G', '30/3', 'Romain Guiho', '30/2', '1-6 0-6', 'Perdu'],
      ['Simple 4', 'Quentin S', '40', 'Jeremy Caillaud', '30/2', '2-6 0-6', 'Perdu'],
      ['Double 1', 'Matthieu J / Jacky Y', '13 ; 14', 'Jeremy Caillaud / Romain Guiho', '14 ; 14', '6-1 6-2', 'Gagné'],
    ],
  },
  {
    date: '2026-12-20', equipe: 'Hommes 1', adversaire: 'TC de Montaigu 5', lieu: 'Extérieur',
    parties: [
      ['Simple 1', 'Johann L', '30', 'Aurélien Mathe', '30/2', '0-6 4-6', 'Perdu'],
      ['Simple 2', 'Anthony P', '30/1', 'Maxime Bourgeois', '30/3', '6-0 6-1', 'Gagné'],
      ['Simple 3', 'Florent G', '30/1', 'Frédéric Gouin', '30/4', '6-0 6-1', 'Gagné'],
      ['Simple 4', 'Julian C', '30/1', 'Matthieu Keraudran', '30/4', '6-4 6-1', 'Gagné'],
      ['Double 1', 'Johann L / Anthony P', '12 ; 13', 'Maxime Bourgeois / Frédéric Gouin', '15 ; 16', '6-4 6-1', 'Gagné'],
    ],
  },
];

/** « 2026-10-18|Hommes 1 » pour une ligne de l'onglet Résultats. */
function cleResultat_(l, tz) {
  return (l[1] instanceof Date ? Utilities.formatDate(l[1], tz, 'yyyy-MM-dd') : String(l[1]).trim()) + '|' + String(l[2]).trim();
}

/**
 * Supprime les résultats en double (même date, même équipe, ID différent) : garde le premier saisi.
 * Corrige le doublon créé par l'import des résultats initiaux. Ne s'exécute qu'une fois.
 */
function dedoublonnerResultatsUneFois_() {
  var props = PropertiesService.getScriptProperties();
  var CLE = 'resultats_dedoublonnes_2026_10';
  if (props.getProperty(CLE) || !SpreadsheetApp.getActive().getSheetByName(ONGLET_RESULTATS)) return;
  var verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    if (props.getProperty(CLE)) return;
    var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
    var sheet = ongletResultats_();
    var premierId = {};
    lireLignes_(ONGLET_RESULTATS)
      .map(function (l, i) {
        var cle = cleResultat_(l, tz), id = String(l[0]);
        if (!(cle in premierId)) premierId[cle] = id;
        return premierId[cle] !== id ? i + 2 : 0;
      })
      .filter(Boolean).reverse()
      .forEach(function (n) { sheet.deleteRow(n); });
    SpreadsheetApp.flush();
    props.setProperty(CLE, new Date().toISOString());
  } finally {
    verrou.releaseLock();
  }
}

/** Ajoute une fois chaque résultat de RESULTATS_INITIAUX (sauf si la rencontre a déjà un résultat). */
function importerResultatsUneFois_() {
  var props = PropertiesService.getScriptProperties();
  var cle = function (r) { return 'resultat_initial_' + r.date + '_' + r.equipe; };
  var aFaire = function () { return RESULTATS_INITIAUX.filter(function (r) { return !props.getProperty(cle(r)); }); };
  if (!aFaire().length) return;
  var verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    var restants = aFaire();
    if (!restants.length) return;
    var ss = SpreadsheetApp.getActive();
    var tz = ss.getSpreadsheetTimeZone();
    var sheet = ongletResultats_();
    // Déjà saisi = même date et même équipe (l'ID peut différer si la rencontre n'est pas dans l'onglet Rencontres).
    var dejaSaisis = {};
    lireLignes_(ONGLET_RESULTATS).forEach(function (l) { dejaSaisis[cleResultat_(l, tz)] = true; });
    var rencontres = lireLignes_(ONGLET_RENCONTRES);
    restants.forEach(function (r) {
      var trouvee = rencontres.filter(function (l) {
        return l[1] instanceof Date && Utilities.formatDate(l[1], tz, 'yyyy-MM-dd') === r.date && String(l[3]).trim() === r.equipe;
      })[0];
      var id = trouvee && String(trouvee[0]).trim() ? String(trouvee[0]).trim() : nouvelId_();
      if (dejaSaisis[r.date + '|' + r.equipe]) return;
      var p = r.date.split('-'), date = new Date(+p[0], +p[1] - 1, +p[2]);
      var lignes = r.parties.map(function (x) {
        return [id, date, r.equipe, r.adversaire, r.lieu].concat(x).concat([new Date()]);
      });
      sheet.getRange(sheet.getLastRow() + 1, 1, lignes.length, ENTETES_RESULTATS.length).setValues(lignes);
    });
    SpreadsheetApp.flush();
    restants.forEach(function (r) { props.setProperty(cle(r), new Date().toISOString()); });
  } finally {
    verrou.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Classement championnat (poules)
// ---------------------------------------------------------------------------

/** Onglet Classement championnat, créé au premier besoin (colonnes Victoires / Défaites ajoutées si absentes). */
function ongletPoules_() {
  var ss = SpreadsheetApp.getActive();
  var sheet = ss.getSheetByName(ONGLET_POULES);
  if (!sheet) {
    sheet = ss.insertSheet(ONGLET_POULES);
    preparerEntetes_(sheet, ENTETES_POULES);
    sheet.getRange('F:F').setNumberFormat('dd/mm/yyyy hh:mm');
  } else if (sheet.getLastColumn() < ENTETES_POULES.length) {
    preparerEntetes_(sheet, ENTETES_POULES);
  }
  return sheet;
}

/** Nombre de 0 à 99, ou '' si la case est vide. */
function nombreOuVide_(v) {
  if (v === '' || v === null || v === undefined) return '';
  var n = parseInt(v, 10);
  return n >= 0 && n <= 99 ? n : '';
}

/** { 'Hommes 1': { poule, majLe, lignes: [{ rang, club, points, v, d }] } } */
function lirePoules_() {
  var ss = SpreadsheetApp.getActive();
  var poules = {};
  if (!ss.getSheetByName(ONGLET_POULES)) return poules;
  var tz = ss.getSpreadsheetTimeZone();
  lireLignes_(ONGLET_POULES).forEach(function (l) {
    var equipe = String(l[0]).trim(), club = String(l[3]).trim();
    if (EQUIPES.indexOf(equipe) === -1 || !club) return;
    var p = poules[equipe] = poules[equipe] || { poule: '', majLe: '', lignes: [] };
    if (!p.poule) p.poule = String(l[1]).trim();
    var maj = l[5] instanceof Date ? Utilities.formatDate(l[5], tz, 'yyyy-MM-dd') : '';
    if (maj > p.majLe) p.majLe = maj;
    p.lignes.push({ rang: Number(l[2]) || 0, club: club, points: l[4] === '' ? '' : Number(l[4]) || 0,
      v: nombreOuVide_(l[6]), d: nombreOuVide_(l[7]) });
  });
  Object.keys(poules).forEach(function (e) {
    poules[e].lignes.sort(function (a, b) { return (a.rang || 99) - (b.rang || 99); });
  });
  return poules;
}

/** Remplace le classement d'une équipe. lignes : [{ rang, club, points, v, d }] (liste vide = effacer). */
function enregistrerPoule(jeton, equipe, poule, lignes) {
  verifierCapitaine_(jeton);
  if (EQUIPES.indexOf(equipe) === -1) throw new Error('Équipe inconnue.');
  var maintenant = new Date();
  var valeurs = [].concat(lignes || []).slice(0, 20).map(function (x) {
    var club = String(x.club || '').trim().slice(0, 60);
    if (!club) throw new Error('Nom de club manquant.');
    var rang = parseInt(x.rang, 10), points = parseInt(x.points, 10);
    if (!(rang >= 1 && rang <= 20)) throw new Error('Rang invalide pour ' + club + '.');
    return [equipe, String(poule || '').trim().slice(0, 60), rang, club, isNaN(points) ? 0 : points, maintenant,
      nombreOuVide_(x.v), nombreOuVide_(x.d)];
  });
  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var sheet = ongletPoules_();
    lireLignes_(ONGLET_POULES)
      .map(function (l, i) { return String(l[0]).trim() === equipe ? i + 2 : 0; })
      .filter(Boolean).reverse()
      .forEach(function (n) { sheet.deleteRow(n); });
    if (valeurs.length) sheet.getRange(sheet.getLastRow() + 1, 1, valeurs.length, ENTETES_POULES.length).setValues(valeurs);
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
  return lirePoules_();
}

// Classements relevés sur Ten'Up. Lignes : [rang, club, points, victoires, défaites] (victoire 3 pts, défaite 1 pt).
// Chaque entrée s'applique une seule fois. remplacer : écrase le classement déjà saisi pour l'équipe.
var POULES_INITIALES = [
  {
    equipe: 'Hommes 1', poule: 'Phase préliminaire – Poule C',
    lignes: [[1, 'TC Les Achards 2', 3], [2, 'Ste Hermine TC 1', 3], [3, 'Atlantique TC 85 3', 1], [4, 'TC Bazogeais 1', 1],
      [5, 'Talmont Tennis Club (TTC) 2', 0], [5, 'TC de Montaigu 4', 0], [5, 'TC de Montaigu 5', 0], [5, 'TC des Clouzeaux 2', 0]],
  },
  {
    equipe: 'Hommes 2', poule: 'Phase préliminaire – Poule B',
    lignes: [[1, 'St Etienne Palluau Tennis 1', 3], [2, 'TC Loulaysien 3', 3], [3, 'TC Bellevigny 2', 3], [4, 'Tennis Club Flavois 1', 1],
      [5, 'Tennis Rives de l\'Yon 1', 1], [6, 'TC Bazogeais 2', 1], [7, 'TC Macheen 2', 0], [7, 'TC Mouchampais 2', 0]],
  },
  // 02/11/2026 : victoires / défaites ajoutées ; Hommes 2 après la victoire 4-1 contre Flavois (match avancé).
  {
    cle: '2026-11-02', remplacer: true,
    equipe: 'Hommes 1', poule: 'Phase préliminaire – Poule C',
    lignes: [[1, 'TC Les Achards 2', 3, 1, 0], [2, 'Ste Hermine TC 1', 3, 1, 0], [3, 'Atlantique TC 85 3', 1, 0, 1],
      [4, 'TC Bazogeais 1', 1, 0, 1], [5, 'Talmont Tennis Club (TTC) 2', 0], [5, 'TC de Montaigu 4', 0],
      [5, 'TC de Montaigu 5', 0], [5, 'TC des Clouzeaux 2', 0]],
  },
  {
    cle: '2026-11-02', remplacer: true,
    equipe: 'Hommes 2', poule: 'Phase préliminaire – Poule B',
    lignes: [[1, 'TC Bazogeais 2', 4, 1, 1], [2, 'St Etienne Palluau Tennis 1', 3, 1, 0], [3, 'TC Loulaysien 3', 3, 1, 0],
      [4, 'TC Bellevigny 2', 3, 1, 0], [5, 'Tennis Club Flavois 1', 2, 0, 2], [6, 'Tennis Rives de l\'Yon 1', 1, 0, 1],
      [7, 'TC Macheen 2', 0], [7, 'TC Mouchampais 2', 0]],
  },
  // 08/11/2026 : classement après la défaite 2-3 contre Ste Hermine TC 1 (poule C complète, relevé Ten'Up).
  {
    cle: '2026-11-08', remplacer: true,
    equipe: 'Hommes 1', poule: 'Phase préliminaire – Poule C',
    lignes: [[1, 'Ste Hermine TC 1', 6, 2, 0], [2, 'TC Les Achards 2', 4, 1, 1], [3, 'TC des Clouzeaux 2', 3, 1, 0],
      [4, 'Talmont Tennis Club (TTC) 2', 3, 1, 0], [5, 'TC Bazogeais 1', 2, 0, 2], [6, 'TC de Montaigu 4', 1, 0, 1],
      [7, 'Atlantique TC 85 3', 1, 0, 1], [8, 'TC de Montaigu 5', 0]],
  },
  // 07/12/2026 : classements après les rencontres du 06/12 (H1 5-0 contre Montaigu 4, H2 3-2 à Bellevigny), relevé Ten'Up.
  {
    cle: '2026-12-07', remplacer: true,
    equipe: 'Hommes 1', poule: 'Phase préliminaire – Poule C',
    lignes: [[1, 'TC des Clouzeaux 2', 12, 4, 0], [2, 'Ste Hermine TC 1', 12, 4, 0], [3, 'TC Les Achards 2', 8, 2, 2],
      [4, 'Talmont Tennis Club (TTC) 2', 6, 2, 1], [5, 'TC Bazogeais 1', 5, 1, 2], [6, 'Atlantique TC 85 3', 4, 0, 4],
      [7, 'TC de Montaigu 4', 4, 0, 4], [8, 'TC de Montaigu 5', 4, 1, 1]],
  },
  {
    cle: '2026-12-07', remplacer: true,
    equipe: 'Hommes 2', poule: 'Phase préliminaire – Poule B',
    lignes: [[1, 'Tennis Rives de l\'Yon 1', 10, 3, 1], [2, 'TC Bellevigny 2', 10, 3, 1], [3, 'TC Macheen 2', 9, 3, 0],
      [4, 'TC Bazogeais 2', 8, 2, 2], [5, 'TC Loulaysien 3', 7, 2, 1], [6, 'St Etienne Palluau Tennis 1', 6, 1, 3],
      [7, 'TC Mouchampais 2', 6, 1, 3], [8, 'Tennis Club Flavois 1', 4, 0, 4]],
  },
  // 22/12/2026 : classement après la rencontre du 20/12 (H1 4-1 à Montaigu 5), relevé Ten'Up. Talmont : 9 points, pénalité de 1 point déduite.
  {
    cle: '2026-12-22', remplacer: true,
    equipe: 'Hommes 1', poule: 'Phase préliminaire – Poule C',
    lignes: [[1, 'TC des Clouzeaux 2', 12, 4, 0], [2, 'Ste Hermine TC 1', 12, 4, 0], [3, 'Talmont Tennis Club (TTC) 2', 9, 3, 1],
      [4, 'TC Bazogeais 1', 8, 2, 2], [5, 'TC Les Achards 2', 8, 2, 2], [6, 'TC de Montaigu 5', 6, 1, 3],
      [7, 'Atlantique TC 85 3', 4, 0, 4], [8, 'TC de Montaigu 4', 4, 0, 4]],
  },
];

/** Applique une fois chaque classement de POULES_INITIALES (sans remplacer : seulement si l'équipe n'a pas encore de classement). */
function importerPoulesUneFois_() {
  var props = PropertiesService.getScriptProperties();
  var cle = function (p) { return 'poule_initiale_' + p.equipe + '_' + p.poule + (p.cle ? '_' + p.cle : ''); };
  var restants = POULES_INITIALES.filter(function (p) { return !props.getProperty(cle(p)); });
  if (!restants.length) return;
  var verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    var sheet = ongletPoules_();
    restants.forEach(function (p) {
      if (props.getProperty(cle(p))) return;
      var existantes = lireLignes_(ONGLET_POULES)
        .map(function (l, i) { return String(l[0]).trim() === p.equipe ? i + 2 : 0; })
        .filter(Boolean);
      if (p.remplacer) existantes.reverse().forEach(function (n) { sheet.deleteRow(n); });
      if (p.remplacer || !existantes.length) {
        var maintenant = new Date();
        var lignes = p.lignes.map(function (x) {
          return [p.equipe, p.poule, x[0], x[1], x[2], maintenant, x.length > 3 ? x[3] : '', x.length > 4 ? x[4] : ''];
        });
        sheet.getRange(sheet.getLastRow() + 1, 1, lignes.length, ENTETES_POULES.length).setValues(lignes);
      }
      props.setProperty(cle(p), new Date().toISOString());
    });
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Page web
// ---------------------------------------------------------------------------

function doGet(e) {
  var page = HtmlService.createTemplateFromFile('Index');
  page.nomClub = NOM_CLUB;
  // Lien de connexion capitaine reçu par mail (format vérifié : il est réécrit dans la page).
  var jeton = String((e && e.parameter && e.parameter.capitaine) || '');
  page.jetonCapitaine = /^[0-9a-f-]{36}$/.test(jeton) ? jeton : '';
  return page.evaluate()
    .setTitle(NOM_CLUB + ' – Championnat')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Porte d'entrée pour la page hébergée hors de Google (GitHub Pages) :
 * corps JSON { fn, args }, réponse JSON { ok, result } ou { ok: false, error }.
 * Seules les fonctions listées ici sont appelables.
 */
function doPost(e) {
  var fonctions = {
    getDonnees: getDonnees,
    repondre: repondre,
    inscrire: inscrire,
    demanderLienCapitaine: demanderLienCapitaine,
    infoCapitaine: infoCapitaine,
    deconnecterCapitaine: deconnecterCapitaine,
    getDonneesCapitaines: getDonneesCapitaines,
    enregistrerRencontre: enregistrerRencontre,
    supprimerRencontre: supprimerRencontre,
    renommerJoueur: renommerJoueur,
    supprimerJoueur: supprimerJoueur,
    validerCodeCapitaine: validerCodeCapitaine,
    definirCodePerso: definirCodePerso,
    definirClassement: definirClassement,
    importerJoueurs: importerJoueurs,
    definirFige: definirFige,
    connexionCodePerso: connexionCodePerso,
    definirSelection: definirSelection,
    enregistrerResultat: enregistrerResultat,
    enregistrerPoule: enregistrerPoule,
    getAcces: getAcces,
    definirAcces: definirAcces,
  };
  var sortie;
  try {
    var demande = JSON.parse(e.postData.contents);
    var fonction = Object.prototype.hasOwnProperty.call(fonctions, demande.fn) ? fonctions[demande.fn] : null;
    if (!fonction) throw new Error('Fonction inconnue.');
    var resultat = fonction.apply(null, Array.isArray(demande.args) ? demande.args : []);
    sortie = { ok: true, result: resultat === undefined ? null : resultat };
  } catch (err) {
    sortie = { ok: false, error: err && err.message ? err.message : String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(sortie)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Données envoyées à la page : joueurs, rencontres à venir (à partir d'hier)
 * et réponses déjà données.
 */
function getDonnees() {
  importerCalendrierUneFois_();
  nettoyerJoueursUneFois_();
  ajouterJoueursUneFois_();
  importerLicencesUneFois_();
  mettreAJourClassementsUneFois_();
  dedoublonnerResultatsUneFois_();
  importerResultatsUneFois_();
  importerPoulesUneFois_();
  var ss = SpreadsheetApp.getActive();
  var tz = ss.getSpreadsheetTimeZone();

  var joueurs = lireLignes_(ONGLET_JOUEURS)
    .filter(function (l) { return String(l[0]).trim(); })
    .map(function (l) {
      return {
        nom: String(l[0]).trim(),
        equipes: String(l[1]).split(',').map(function (e) { return e.trim(); }).filter(String),
        classement: lireClassement_(l[3], tz),
        classementLe: l[4] instanceof Date ? Utilities.formatDate(l[4], tz, 'yyyy-MM-dd') : '',
        licence: String(l[5] || '').trim(),
      };
    })
    .sort(function (a, b) { return a.nom.localeCompare(b.nom, 'fr'); });

  var rencontres = lireRencontres_();

  return {
    equipes: EQUIPES,
    groupes: GROUPES_INSCRIPTION.map(function (g) { return g.libelle; }),
    nbTerrains: NB_TERRAINS,
    nbPositions: NB_POSITIONS,
    classements: CLASSEMENTS,
    maxDomicileParJour: MAX_DOMICILE_PAR_JOUR,
    joueurs: joueurs,
    rencontres: rencontres,
    reponses: lireReponses_(),
    selection: lireSelection_(),
    parties: PARTIES,
    // Toute la saison (matchs passés compris) : saisie des résultats par les capitaines.
    calendrier: lireRencontres_(true),
    resultats: lireResultats_(),
    poules: lirePoules_(),
    // Date de la dernière mise à jour de tous les classements (import FFT), 'aaaa-mm-jj'.
    classementsMajLe: PropertiesService.getScriptProperties().getProperty('classements_maj_le') || '',
  };
}

/**
 * Enregistre la réponse d'un joueur à une ou plusieurs rencontres
 * (un joueur de plusieurs équipes répond une fois pour toute la journée).
 * reponse : 'Présent', 'Absent', ou '' pour annuler.
 * Renvoie les réponses à jour de toutes les rencontres.
 */
function repondre(idsRencontres, nom, reponse) {
  var ids = [].concat(idsRencontres).map(String);
  if (!ids.length) throw new Error('Aucune rencontre indiquée.');
  if (reponse && REPONSES.indexOf(reponse) === -1) throw new Error('Réponse inconnue.');

  var ligneJoueur = lireLignes_(ONGLET_JOUEURS).filter(function (l) { return String(l[0]).trim() === nom; })[0];
  if (!ligneJoueur) throw new Error('Joueur inconnu : ' + nom);
  var sesEquipes = equipesDe_(ligneJoueur);

  var rencontres = lireLignes_(ONGLET_RENCONTRES);
  var idsConnus = rencontres.map(function (l) { return String(l[0]); });
  ids.forEach(function (id) {
    var i = idsConnus.indexOf(id);
    if (i === -1) throw new Error('Rencontre introuvable. Rechargez la page.');
    // Joueur figé dans une équipe : pas de dispo pour les matchs de l'autre (annuler reste possible).
    var equipe = String(rencontres[i][3]).trim();
    if (reponse && sesEquipes.length && sesEquipes.indexOf(equipe) === -1) {
      throw new Error(nom + ' est figé en ' + sesEquipes.join(', ') + ' : pas de dispo possible pour un match de ' + equipe + '.');
    }
  });

  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var sheet = SpreadsheetApp.getActive().getSheetByName(ONGLET_REPONSES);
    var lignes = lireLignes_(ONGLET_REPONSES);
    var maintenant = new Date();
    var aSupprimer = [];
    ids.forEach(function (id) {
      var index = -1;
      for (var i = 0; i < lignes.length; i++) {
        if (String(lignes[i][0]) === id && String(lignes[i][1]) === nom) { index = i; break; }
      }
      if (!reponse) {
        if (index !== -1) aSupprimer.push(index + 2);
      } else if (index !== -1) {
        sheet.getRange(index + 2, 3, 1, 2).setValues([[reponse, maintenant]]);
      } else {
        sheet.appendRow([id, nom, reponse, maintenant]);
      }
    });
    // Du bas vers le haut, pour ne pas décaler les lignes restant à supprimer.
    aSupprimer.sort(function (x, y) { return y - x; }).forEach(function (ligne) { sheet.deleteRow(ligne); });
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
  return lireReponses_();
}

/**
 * Inscription d'un joueur qui a tapé son nom sur la page.
 * Si le nom existe déjà (sans tenir compte des majuscules ni des accents),
 * renvoie le nom existant ; sinon l'ajoute à l'onglet Joueurs avec les
 * équipes du groupe choisi. Renvoie { nom, donnees }.
 */
function inscrire(nomSaisi, libelleGroupe) {
  var nom = nettoyerNom_(nomSaisi);
  if (nom.length < 2) throw new Error('Nom trop court.');
  if (nom.length > 40) throw new Error('Nom trop long.');
  if (!/^[\p{L} .'-]+$/u.test(nom)) throw new Error('Le nom ne doit contenir que des lettres.');

  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var existant = lireLignes_(ONGLET_JOUEURS)
      .map(function (l) { return String(l[0]).trim(); })
      .filter(function (n) { return n && cleNom_(n) === cleNom_(nom); })[0];
    if (existant) return { nom: existant, donnees: getDonnees() };

    var groupe = GROUPES_INSCRIPTION.length === 1
      ? GROUPES_INSCRIPTION[0]
      : GROUPES_INSCRIPTION.filter(function (g) { return g.libelle === libelleGroupe; })[0];
    if (!groupe) throw new Error('Choisis ton équipe.');

    var sheet = SpreadsheetApp.getActive().getSheetByName(ONGLET_JOUEURS);
    if (!sheet.getRange(1, 3).getValue()) sheet.getRange(1, 3).setValue(ENTETES_JOUEURS[2]).setFontWeight('bold');
    sheet.appendRow([nom, groupe.equipes.join(', '), new Date()]);
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
  return { nom: nom, donnees: getDonnees() };
}

/** « julien  c » → « Julien C ». */
function nettoyerNom_(texte) {
  return String(texte || '').trim().replace(/\s+/g, ' ').toLowerCase()
    .replace(/(^|[\s'-])(\p{L})/gu, function (m, sep, lettre) { return sep + lettre.toUpperCase(); });
}

/** Clé de comparaison : sans accents, majuscules, points ni espaces. */
function cleNom_(texte) {
  return String(texte).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
}

// ---------------------------------------------------------------------------
// Lecture de la Sheet
// ---------------------------------------------------------------------------

/** Rencontres à venir (à partir d'hier), ou toutes avec toutes = true, triées par date, heure et équipe. */
function lireRencontres_(toutes) {
  var ss = SpreadsheetApp.getActive();
  var tz = ss.getSpreadsheetTimeZone();
  var hier = new Date();
  hier.setDate(hier.getDate() - 1);
  var depuis = Utilities.formatDate(hier, tz, 'yyyy-MM-dd');

  var lignes = completerIds_();
  // L'heure est lue telle qu'affichée : les cellules au format heure sont
  // décalées de quelques minutes si on passe par un objet Date.
  var heures = lignes.length
    ? ss.getSheetByName(ONGLET_RENCONTRES).getRange(2, 3, lignes.length, 1).getDisplayValues()
    : [];

  return lignes
    .map(function (l, i) { return { ligne: l, heure: heures[i][0] }; })
    .filter(function (x) { return x.ligne[1] instanceof Date; })
    .map(function (x) {
      var l = x.ligne;
      return {
        id: String(l[0]),
        date: Utilities.formatDate(l[1], tz, 'yyyy-MM-dd'),
        heure: formaterHeure_(x.heure),
        equipe: String(l[3]).trim(),
        adversaire: String(l[4]).trim(),
        lieu: String(l[5]).trim(),
        statut: String(l[6]).trim() === 'Validée' ? 'Validée' : 'En attente',
        infos: String(l[7]).trim(),
        terrains: TERRAINS.indexOf(String(l[8] == null ? '' : l[8]).trim()) !== -1 ? String(l[8]).trim() : '',
      };
    })
    .filter(function (r) { return (toutes || r.date >= depuis) && EQUIPES.indexOf(r.equipe) !== -1; })
    .sort(function (a, b) {
      return (a.date + a.heure + a.equipe).localeCompare(b.date + b.heure + b.equipe);
    });
}

/** Lignes de données d'un onglet (sans l'en-tête). */
function lireLignes_(nomOnglet) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(nomOnglet);
  if (!sheet) throw new Error('Onglet « ' + nomOnglet + ' » introuvable. Menu 🎾 → Installer les onglets.');
  var derniere = sheet.getLastRow();
  if (derniere < 2) return [];
  return sheet.getRange(2, 1, derniere - 1, sheet.getLastColumn()).getValues();
}

/** Donne un ID aux rencontres saisies sans ID, puis renvoie toutes les lignes. */
function completerIds_() {
  var lignes = lireLignes_(ONGLET_RENCONTRES);
  var manquants = false;
  lignes.forEach(function (l) {
    if (!String(l[0]).trim() && l[1]) { l[0] = nouvelId_(); manquants = true; }
  });
  if (manquants) {
    var verrou = LockService.getScriptLock();
    verrou.waitLock(10000);
    try {
      var sheet = SpreadsheetApp.getActive().getSheetByName(ONGLET_RENCONTRES);
      // Relecture sous verrou pour ne pas écraser un ID posé entre-temps.
      var ids = sheet.getRange(2, 1, lignes.length, 1).getValues();
      ids.forEach(function (cellule, i) {
        if (String(cellule[0]).trim()) lignes[i][0] = cellule[0];
        else cellule[0] = lignes[i][0];
      });
      sheet.getRange(2, 1, ids.length, 1).setValues(ids);
    } finally {
      verrou.releaseLock();
    }
  }
  return lignes;
}

/** { idRencontre: { nom: 'Présent' | 'Absent' } } */
/** Onglet Sélection, créé au premier besoin. */
function ongletSelection_() {
  var ss = SpreadsheetApp.getActive();
  var sheet = ss.getSheetByName(ONGLET_SELECTION);
  if (!sheet) {
    sheet = ss.insertSheet(ONGLET_SELECTION);
    preparerEntetes_(sheet, ENTETES_SELECTION);
    sheet.getRange('D:D').setNumberFormat('dd/mm/yyyy hh:mm');
  }
  return sheet;
}

/** { idRencontre: { nom: 'N°1' … | 'Remplaçant' } } */
function lireSelection_() {
  var selection = {};
  if (!SpreadsheetApp.getActive().getSheetByName(ONGLET_SELECTION)) return selection;
  lireLignes_(ONGLET_SELECTION).forEach(function (l) {
    var id = String(l[0]);
    if (!id) return;
    selection[id] = selection[id] || {};
    selection[id][String(l[1])] = String(l[2]);
  });
  return selection;
}

function lireReponses_() {
  var reponses = {};
  lireLignes_(ONGLET_REPONSES).forEach(function (l) {
    var id = String(l[0]);
    if (!id) return;
    reponses[id] = reponses[id] || {};
    reponses[id][String(l[1])] = String(l[2]);
  });
  return reponses;
}

/** « 9h », « 9h30 », « 09:30:00 » → « 09:00 », « 09:30 ». Laisse le reste tel quel. */
function formaterHeure_(texte) {
  var m = String(texte).trim().match(/^(\d{1,2})\s*[h:]\s*(\d{2})?/i);
  if (!m) return String(texte).trim();
  return ('0' + m[1]).slice(-2) + ':' + (m[2] || '00');
}
