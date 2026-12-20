# DOMORA

Site immobilier React/Vite en français, avec Supabase pour les données, l'authentification et les photos.

## Installation

```sh
npm ci
cp .env.example .env.local
npm run dev
npm run build
```

Renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` avec l'URL et la clé publiable du projet Supabase. Ces valeurs sont publiques : ne jamais utiliser de clé `service_role` ou secrète dans le navigateur. Le projet Supabase `domora` est déjà initialisé avec les migrations de `supabase/migrations`. Pour un nouveau projet, exécuter les migrations dans l'ordre.

## Premier administrateur

1. Créer un utilisateur avec e-mail et mot de passe dans **Authentication > Users** du projet Supabase. Ne pas communiquer le mot de passe dans ce dépôt.
2. Dans l'éditeur SQL Supabase, autoriser cet utilisateur en utilisant son adresse exacte :

```sql
insert into public.admin_users (user_id)
select id from auth.users where email = 'ADRESSE_DE_L_ADMINISTRATEUR';
```

3. Vérifier qu'une ligne a été insérée, puis se connecter sur `/administration`. Seuls les comptes explicitement présents dans `admin_users` peuvent gérer les données, indépendamment des inscriptions publiques. Il est recommandé de désactiver les inscriptions publiques dans les paramètres d'authentification et de configurer les modèles d'e-mail en français.
4. Renseigner les coordonnées réelles et le logo dans **Paramètres**, puis créer les biens. Les messages du formulaire sont enregistrés dans **Messages** ; aucune notification par e-mail n'est configurée.

## Déploiement

Importer ce dépôt dans un projet Vercel, choisir Vite, renseigner les deux variables `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` pour les environnements souhaités, puis déployer. Les réécritures nécessaires aux routes sont dans `vercel.json`. Configurer l'URL du site et les URL de redirection dans Supabase Authentication. Le projet Vercel n'est pas créé automatiquement. La branche de travail doit être intégrée à `main` par le processus de revue habituel avant un déploiement de production depuis `main`.

## État et limites avant mise en production

- Les migrations appliquent des politiques RLS ; les photos originales et les photos filigranées sont dans des compartiments privés distincts. Les images publiques utilisent des URL signées temporaires. Le logo officiel intégré sert de filigrane aux nouvelles photos ; son application se fait côté navigateur. Les photos déjà téléversées conservent leur ancien filigrane. Il faut une transformation serveur de confiance pour garantir le filigrane indépendamment du client et prendre en charge le logo choisi.
- La gestion des photos permet l'ajout multiple, l'aperçu, la suppression et le réordonnancement par boutons. Le glisser-déposer, la barre de progression en octets et le placement d'une nouvelle photo avant une photo déjà enregistrée restent à développer. L'aperçu présente le dernier état enregistré, pas les modifications non enregistrées. Si un envoi échoue après création du bien, retrouver le bien dans la liste avant de réessayer. Un nettoyage des objets orphelins peut être nécessaire après un échec.
- Le catalogue filtre les données chargées côté client ; une pagination et des filtres côté serveur sont nécessaires pour un grand volume. Les URL de biens utilisent des identifiants. Les métadonnées sont rendues côté client ; un rendu serveur/prérendu, un sitemap dynamique et des données structurées restent à ajouter pour un référencement complet.
- Le formulaire stocke les messages mais ne comporte pas de limitation de débit ou de protection anti-pourriel. Ajouter ces protections avant ouverture au public.
- Les tests d'intégration avec un vrai compte administrateur, les téléversements, les règles RLS en conditions réelles, les différents navigateurs et le déploiement Vercel restent à effectuer avant de considérer l'application comme prête pour la production.
