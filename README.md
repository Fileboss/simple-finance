# simple-finance

A simple, lightweight, self-hostable finance tracking app with GUI.

Petit dashboard self-hosted pour suivre la valorisation de ses comptes (épargne, placements) mois par mois. Il remplace un Google Sheet tenu à la main.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/tableau-de-bord-sombre.png">
  <img src="docs/screenshots/tableau-de-bord.png" alt="Tableau de bord : valeur totale, variations, plus-value et graphique de la valorisation par compte, mois par mois">
</picture>

<details>
<summary>Autres captures (tableau mensuel, saisie)</summary>

![Valorisation par mois : une ligne par compte, le total et ses variations, colonne des comptes figée](docs/screenshots/valorisation-par-mois.png)

![Saisie du mois : valeur de chaque compte et versements nets](docs/screenshots/saisie.png)

</details>

Captures faites sur des données inventées.

## Ce que fait l'app

On saisit chaque mois **le solde de chaque compte** et ses versements nets, pas les opérations une par une. Pour chaque compte et pour le total, l'app affiche :

- la valeur en fin de mois, la variation vs le mois précédent et depuis janvier, en € et en % ;
- la part **gagnée** séparée de la part **versée** : un dépôt de 500 € n'apparaît pas comme un gain ;
- la plus-value totale et la performance par année de chaque compte ;
- des graphiques de la valorisation, mois par mois.

L'historique du Sheet s'importe en CSV, avec un contrôle au centime près. Chaque utilisateur a son compte et ne voit que ses données.

Un seul conteneur léger (Bun, SQLite, Chart.js servi en local), sans base externe ni requête vers l'extérieur, pensé pour un homelab accessible seulement sur le tailnet.

Formules, modèle de données, choix techniques : voir [docs/conception.md](docs/conception.md).

## Utilisation

Développement (Bun installé localement, ou via `docker run --rm -v "$PWD":/app -w /app oven/bun:1-alpine …`) :

```sh
bun install
bun run dev        # http://localhost:3000, base dans data/finance.sqlite
bun test
bun run typecheck
```

Comptes utilisateurs, en ligne de commande uniquement :

```sh
bun run user add <nom>               # crée un compte, affiche un mot de passe temporaire
bun run user reset <nom>             # nouveau mot de passe temporaire, sessions révoquées
bun run user rename <nom> <nouveau>  # change l'identifiant
bun run user list
```

Le mot de passe temporaire doit être changé à la première connexion.

Reprise de l'historique : page **Import** (aperçu et contrôle avant d'importer), ou `bun run import <utilisateur> export.csv`.

Déploiement : la CI publie l'image `ghcr.io/fileboss/simple-finance:vX.Y.Z` à chaque tag `vX.Y.Z`. Le `compose.yaml` de ce dépôt ne sert qu'au dev local.

Les données personnelles restent hors du dépôt (public) : `data/` est ignoré par git.
