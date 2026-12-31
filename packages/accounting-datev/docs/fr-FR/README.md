# Des fichiers pour DATEV, chez votre cabinet comptable

En Allemagne, votre cabinet tient vos comptes dans DATEV. Une fois par mois, ce que vos
applications ont vendu devient des fichiers que DATEV sait lire. Vous les téléchargez
et vous les transmettez.

**Le programme de contrôle de DATEV n'a rien trouvé à redire ; aucun cabinet n'a encore
importé un de ces fichiers.** Ce programme regarde la forme d'un fichier, pas si vos comptes
et vos taxes sont justes. Donnez d'abord un seul mois au vôtre, et demandez-lui de le
regarder avant de continuer.

**Ce qui peut partir dépend de l'application.** Point of Sale (0.3.12 ou plus récent) et
Online Ordering (0.3.15 ou plus récent) transmettent leurs recettes quotidiennes. Les autres
applications suivront avec leurs mises à jour ; d'ici là, transmettez leurs recettes comme
maintenant. Les fichiers contiennent aussi les factures d'une application qui les tient avec
le module Invoices & Receipts, avec leurs avoirs et leurs paiements. Toutes les applications
qui utilisent ce module ne le font pas encore.

Tout se trouve dans le menu, sous **DATEV**. Ce guide existe aussi
[en anglais](../README.md) et [en allemand](../de-DE/README.md).

## Demandez d'abord à votre cabinet

Appuyez sur **Copier les questions**. C'est un court message, en allemand. Vous demandez :

- le **Numéro du cabinet** et le **Numéro de client** ;
- le **Nombre de chiffres d'un compte**, le plus souvent 4 ;
- la liste des comptes (*Kontenrahmen*), SKR03 ou SKR04 ;
- le mois où commence votre exercice ;
- si les deux comptes par lesquels tout passe leur conviennent. L'un est pour la recette
  d'une journée, l'autre pour tous les clients ensemble.

Saisissez les réponses et appuyez sur **Enregistrer**. Retapez ensuite les deux numéros,
pour dire que ce sont les bons livres, et choisissez le jour de départ.

## Les comptes

Sous **Correspondances**, il y a une ligne pour chaque sorte de vente, chaque taux de taxe
et chaque moyen de paiement.

1. Appuyez sur **Remplir les comptes habituels**. Ce n'est qu'un début, tiré de la liste
   que vous avez choisie. Certaines lignes n'ont pas de compte habituel et restent ouvertes.
2. Copiez la liste et envoyez-la à votre cabinet. Changez ce qu'il vous dit.
3. Cochez **Mon cabinet a vérifié ces comptes**. Aucun fichier n'est créé avant. Si un
   compte change plus tard, il faut cocher de nouveau.

Beaucoup de comptes calculent la taxe eux-mêmes. D'autres ont besoin d'une clé de taxe. La
page dit ce qui vaut, et refuse un compte qui ne va pas avec la ligne.

## Un seul taux de taxe pour tout

Certaines applications gardent une seule somme de taxe pour toute une commande. Avant que la
recette quotidienne d'une telle application puisse partir, la page **Autorisations** demande :
tout ce que vous y vendez a-t-il le même taux de taxe ? **Si vous vendez à deux taux, répondez
non.** Ses journées ne peuvent alors pas aller dans les fichiers : la taxe serait fausse, et
personne ne le verrait. Transmettez la recette comme vous le faites aujourd'hui. Vos factures
peuvent quand même partir : chacune de leurs lignes connaît son taux.

Point of Sale (0.3.12 ou plus récent) et Online Ordering (0.3.15 ou plus récent) ne posent pas
cette question. Point of Sale transmet chaque taux séparément : un café avec 7 % sur les plats et
19 % sur les boissons peut envoyer ses journées. Online Ordering a un seul taux pour toute la
commande et le transmet.

Ces fichiers ne font pas d'une caisse une caisse certifiée. **Point of Sale n'a pas de
dispositif technique de sécurité (TSE)**, que le droit allemand exige des caisses
électroniques. Parlez-en à votre cabinet avant de vous en servir comme caisse en Allemagne.

## Chaque mois

1. Sous **Fichiers**, ouvrez le mois et appuyez sur *Créer les fichiers*. Il y en a
   jusqu'à trois : recettes, factures, paiements.
2. Téléchargez-les et transmettez-les. Votre cabinet les importe comme un lot.
3. Quand il les a, appuyez sur *Mon cabinet les a reçus*. À partir de là, les fichiers ne
   changent plus. Ce qui change ensuite va dans un nouveau fichier.

**Ce qui n'est pas dans les fichiers** est listé en dessous, avec son numéro et la raison.
Saisissez-le à la main ou donnez-le à votre cabinet :

- les factures où le client paie la taxe,
- tout ce qui n'est pas en euros,
- un montant dont la taxe ne va pas avec son compte.

## Acomptes, cartes cadeaux, pourboires et remboursements

- **Payé d'avance** : va sur un compte d'acomptes, et le quitte le jour de la vente. Sous
  *Autorisations*, vous dites si la taxe compte dès que l'argent arrive.
- **Cartes cadeaux** : une carte vendue est de l'argent que vous devez. Elle devient une
  vente quand elle est utilisée. Ce qui est vendu, rechargé, corrigé ou clos sur la page
  Offres elle-même a sa propre autorisation. Il faut Adminium 0.4.24 et Offres 1.0.69
  ou une version plus récente. Si vous ne la voyez pas, ces cartes ne sont **pas dans les fichiers** :
  donnez-les à votre cabinet à la main. Les cartes vendues dans une application viendront
  avec les recettes de cette application.
- **Paiements jamais saisis** : certaines applications demandent si vous saisissez chaque
  paiement. Si vous dites non, une vente n'est dans les fichiers qu'à hauteur de ses
  paiements saisis. Le reste est sous *Comparer*.
- **Pourboires** : ont un compte à eux, sans taxe. Demandez lequel : cela dépend s'ils
  sont pour vous ou pour votre personnel.
- **Argent rendu** : va dans l'autre sens, le jour où il a été rendu.
- **Une vente annulée** après l'envoi de sa journée : part comme une différence, le jour
  où elle est remarquée.

## Quelques centimes d'écart

**DATEV recalcule la taxe**, à partir de la somme de chaque jour. Vos applications
l'additionnent commande par commande. L'écart peut être de quelques centimes, dus à
l'arrondi. Ce qui a été payé est identique des deux côtés.

## Ce que les fichiers disent de vos clients

Rien. Aucun nom, aucune adresse, aucun e-mail ni numéro fiscal n'est écrit. Une facture y est
avec son numéro, son jour, son échéance et ses montants.

**Le numéro est repris tel quel.** Si vos numéros de facture contiennent le nom d'un client,
comme `RE-Miller-12`, ce nom est aussi dans le fichier.

## À régler avec votre cabinet

- La recette peut-elle venir en une somme par jour, et toutes les factures sur un seul compte ?
- Quels comptes pour les acomptes, les cartes cadeaux et les pourboires ? Et pour une
  carte cadeau close ou corrigée ?
- Ces fichiers ne sont jamais verrouillés. Votre cabinet le fait après l'importation.
- Combien de temps garder les fichiers, et quoi garder avec eux.
