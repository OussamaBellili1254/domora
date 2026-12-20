# DOMORA

Site immobilier React/Vite en français, avec Supabase pour les données, l'authentification et les photos.

## Installation

```sh
npm ci
cp .env.example .env.local
npm run dev
npm run build
npm test
```

Renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` avec l'URL et la clé publiable du projet Supabase. Ces valeurs sont publiques : ne jamais utiliser de clé `service_role` ou secrète dans le navigateur. Le projet Supabase `domora` est déjà initialisé avec les migrations de `supabase/migrations`. Pour un nouveau projet, exécuter les migrations dans l'ordre.

## Premier administrateur

1. Créer un utilisateur avec e-mail et mot de passe dans **Authentication > Users** du projet Supabase. Ne pas communiquer le mot de passe dans ce dépôt.
2. Dans l'éditeur SQL Supabase, autoriser cet utilisateur en utilisant son adresse exacte :

```sql
insert into public.admin_users (user_id)
select id from auth.users where email = 'ADRESSE_DE_L_ADMINISTRATEUR';
```

3. Vérifier qu'une ligne a été insérée, puis se connecter sur `/admin` (`/administration` reste une adresse compatible). Seuls les comptes explicitement présents dans `admin_users` peuvent gérer les données, indépendamment des inscriptions publiques. Il est recommandé de désactiver les inscriptions publiques dans les paramètres d'authentification et de configurer les modèles d'e-mail en français.
4. Les coordonnées officielles sont initialisées par la migration `20261220000002_official_contact.sql` et restent modifiables dans **Paramètres**. Créer les biens dans l'administration. Les messages du formulaire sont enregistrés dans **Messages**.

## Notifications du formulaire

Le formulaire enregistre d'abord les demandes dans Supabase. La fonction Vercel `/api/contact` envoie ensuite une notification à l'adresse `email` des paramètres de l'agence, avec l'adresse du visiteur en adresse de réponse. Le navigateur n'a jamais accès à la clé d'envoi. Si l'envoi échoue ou n'est pas configuré, le visiteur en est informé et le message reste consultable dans **Messages**.

Pour activer l'envoi automatique :

1. Configurer un compte [Resend](https://resend.com/) et vérifier un domaine d'expédition. L'adresse Gmail de réception n'est pas une adresse d'expédition vérifiée.
2. Dans le projet Vercel, ajouter les variables serveur `RESEND_API_KEY` (secrète) et `CONTACT_FROM_EMAIL` (par exemple `DOMORA <contact@votre-domaine-verifie.tn>`), puis redéployer. Ne pas utiliser le préfixe `VITE_` pour la clé Resend et ne jamais l'enregistrer dans Git. Les variables existantes `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` doivent aussi être disponibles pour la fonction.
3. Configurer une limitation de débit et une protection anti-pourriel pour `/api/contact` et l'insertion publique `contact_messages` avant l'ouverture au public. L'API valide les données et impose le destinataire configuré, mais ne dispose pas elle-même de limitation de débit distribuée.
4. Vérifier la réception d'un message réel et le traitement des échecs. Le serveur Vite seul ne fournit pas la fonction Vercel : les notifications se testent avec un environnement de fonctions Vercel ou après déploiement.

## Déploiement

Importer ce dépôt dans un projet Vercel, choisir Vite, renseigner les deux variables `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` pour les environnements souhaités, puis déployer. Les réécritures nécessaires aux routes sont dans `vercel.json`. Configurer l'URL du site et les URL de redirection dans Supabase Authentication. Le projet Vercel n'est pas créé automatiquement. La branche de travail doit être intégrée à `main` par le processus de revue habituel avant un déploiement de production depuis `main`.

## État et limites avant mise en production

- Les migrations appliquent des politiques RLS ; les photos originales et les photos filigranées sont dans des compartiments privés distincts. Les images publiques utilisent des URL signées temporaires. Le logo officiel intégré sert de filigrane aux nouvelles photos ; son application se fait côté navigateur. Les photos déjà téléversées conservent leur ancien filigrane. Il faut une transformation serveur de confiance pour garantir le filigrane indépendamment du client et prendre en charge le logo choisi.
- La gestion des photos permet l'ajout multiple, l'aperçu, la suppression, le choix de couverture et le réordonnancement par boutons, y compris entre nouvelles photos et photos enregistrées. Le glisser-déposer et la barre de progression en octets restent à développer. L'aperçu présente le dernier état enregistré. En cas d'échec, le formulaire conserve l'identifiant du bien et les photos déjà envoyées pour pouvoir réessayer ; le bien nouvellement créé reste en brouillon jusqu'à la fin de l'envoi. Un nettoyage des objets orphelins peut être nécessaire après un échec réseau.
- Les données des biens sont rechargées au retour sur la page et toutes les 60 secondes lorsque celle-ci est visible. Le catalogue filtre les données chargées côté client ; une pagination et des filtres côté serveur sont nécessaires pour un grand volume. Les URL de biens utilisent des identifiants. Les métadonnées sont rendues côté client ; un rendu serveur/prérendu, un sitemap dynamique et des données structurées restent à ajouter pour un référencement complet.
- Le formulaire conserve les messages même si la notification e-mail échoue. Configurer Resend et tester la réception réelle ; ajouter une limitation de débit et une protection anti-pourriel avant ouverture au public.
- Les tests de connexion avec un vrai compte administrateur, de téléversement par le navigateur, des différents navigateurs et du déploiement Vercel restent à effectuer avant de considérer l'application comme prête pour la production. Les tests automatisés de gestion des biens utilisent un service simulé ; les règles RLS ont également été vérifiées dans des transactions annulées sur le projet Supabase existant.
