# Nest — version 1.0

Application indépendante de Bloom, installable sur iPhone ou iPad depuis Safari.
Logo choisi : le petit oiseau dans son nid et sa pièce d'or. Aucun widget.

## 1. Déploiement

- Décompresser l'archive.
- Créer un **nouveau** projet de site statique (ou un nouveau dépôt GitHub Pages), distinct de Bloom. Ne jamais remplacer Bloom.
- Déposer à la racine `index.html`, `styles.css`, `app.mjs`, `core.mjs`, `sync.mjs`, `config.mjs`, `manifest.webmanifest`, `sw.js`, `icon192.png` et `icon512.png`.
- Ouvrir l'adresse HTTPS du nouveau site dans Safari, puis utiliser **Partager** → **Sur l'écran d'accueil** (ou **Ajouter à l'écran d'accueil**, selon la version iOS). Lancer Nest depuis son icône.
- La première ouverture en ligne permet de mettre les ressources en cache pour les ouvertures hors connexion. Le fichier HTML seul ouvert depuis Fichiers n'est pas une installation.

## 2. Première configuration

Dans les paramètres :
- Renseigner la date des soldes de départ. Ils correspondent à la situation avant toutes les opérations saisies à partir de cette date.
- Renseigner le solde de chaque compte (BMOI principal, BMOI Pierre, Revolut, BOA, MVola), même s'il est de 0. Aucune somme fictive n'est préremplie.
- Indiquer le taux de change Ar pour 1 € et, si souhaité, la réserve et l'objectif d'épargne. BOA est préconfiguré en euros ; sa devise peut être changée avant de saisir des opérations.
- Choisir les comptes d'épargne et personnaliser les catégories.

Une dépense fixe peut être programmée mensuellement, hebdomadairement, trimestriellement ou annuellement. Les dépenses variables et Revolut peuvent elles aussi être récurrentes ou uniques. Chaque échéance est validée individuellement. Les échéances en retard restent visibles. Modifier les montants de la série peut s'appliquer uniquement à l'échéance ou à celle-ci et aux suivantes. Pour changer sa fréquence, l'arrêter à la prochaine échéance et créer une nouvelle série.

## 3. Synchronisation facultative et privée

Nest fonctionne localement sans compte ni connexion après son chargement.
Pour synchroniser entre deux appareils, il reprend les coordonnées publiques du projet Supabase de Bloom, mais conserve ses données dans **une nouvelle table indépendante**, `nest_data`.

- Dans l'éditeur SQL du projet Supabase, exécuter une seule fois le contenu de `supabase-nest.sql`. Cette requête crée la table Nest, active la sécurité par utilisateur et interdit les accès non authentifiés. Elle ne modifie pas Bloom.
- Dans Nest → Paramètres → Synchronisation, se connecter avec le même e-mail et le même mot de passe que le compte Bloom.
- Sur un deuxième appareil, installer Nest à partir de la même URL et se connecter au même compte.
- Tester : créer une petite note sur le premier appareil, synchroniser, puis vérifier sur le deuxième. Réessayer en sens inverse. Vérifier le status « Synchronisé » dans les paramètres avant de confier à Nest les données réelles.
- Les modifications sont fusionnées par élément ; en cas de changement simultané du même élément, la modification la plus récente est conservée. Les suppressions sont conservées afin qu'une ancienne copie ne ressuscite pas des lignes supprimées.
- La connexion doit être faite par le propriétaire. Aucune donnée n'est envoyée tant qu'il n'a pas connecté son compte. Ne pas utiliser un même profil local pour plusieurs familles : l'appareil reste associé au premier compte utilisé.

Les données locales et les identifiants de session sont conservés dans le stockage de l'application sur l'appareil, pas dans le code public. Le code du site statique peut être public ; les données synchronisées sont protégées par l'authentification et les politiques de la table, sous réserve d'avoir correctement installé le SQL. Le déploiement et la sécurité sur le projet Supabase réel ne sont pas encore vérifiés.

## 4. Sauvegardes

Paramètres → Exporter sauvegarde JSON : comptes, réglages, opérations, notes et validations.
Le fichier JSON est privé : ne pas le publier avec le site. Le ranger dans un emplacement protégé.
Importer JSON fusionne la sauvegarde avec les données présentes.
Exporter le mois en CSV crée un fichier ouvrable dans Excel, avec les devises de chaque opération.

Les tests automatisés ont vérifié les calculs, la répétition des échéances, la conversion, les transferts, la fusion de données et les conflits de synchronisation (serveur simulé). L'affichage et la synchronisation réelle sur iPhone/iPad doivent être confirmés après déploiement. Tests techniques : `node --test tests/*.test.mjs` puis `node tests/ui-smoke.mjs`.
