import type { FlashcardDeck, StudyDocItem } from '../types/xelup';

export const STUDY_DOCS_CATALOG: StudyDocItem[] = [
  {
    id: 'doc_maths_bac_2025',
    title: 'Suites numériques, récurrence et logarithme népérien',
    subject: 'Mathématiques',
    level: 'Lycée · Baccalauréat',
    year: 2025,
    institution: 'Académie de Paris',
    difficulty: 'Intermédiaire',
    durationMinutes: 90,
    summary:
      'Sujet type Baccalauréat portant sur la convergence d’une suite homographique, l’étude d’une fonction auxiliaire avec $\\ln$ et le calcul d’intégrale par parties.',
    examSubjectContent: `### Énoncé — Exercice d'analyse (10 points)

On considère la suite $(u_n)$ définie par $u_0 = 2$ et, pour tout entier naturel $n$ :
$$u_{n+1} = \\frac{3u_n + 2}{u_n + 2}$$

**Partie A — Étude de la suite**
1. Calculer $u_1$ et $u_2$ sous forme de fractions irréductibles.
2. Démontrer par récurrence que, pour tout $n \\in \\mathbb{N}$, $1 \\le u_n \\le 2$.
3. Étudier les variations de la suite $(u_n)$ puis en déduire qu'elle converge vers une limite $\\ell$ à déterminer.

**Partie B — Fonction et logarithme**
Soit $f$ la fonction définie sur $]0; +\\infty[$ par :
$$f(x) = x - 1 - 2\\ln(x)$$
1. Déterminer les limites de $f$ en $0^+$ et en $+\\infty$.
2. Étudier les variations de $f$ et montrer que $f(x) = 0$ admet une unique solution $\\alpha$ sur $[2; 4]$.`,
    videoDemoContent: `### Démonstration guidée — Plan du cours vidéo

**00:00 — Lecture stratégique du sujet**
Repérer immédiatement la forme homographique $u_{n+1} = g(u_n)$ avec $g(x) = \\frac{3x+2}{x+2}$. Calculer $g'(x) = \\frac{4}{(x+2)^2} > 0$ pour montrer facilement l'hérédité de la récurrence par stricte croissance.

**04:45 — Démonstration de la limite par le théorème du point fixe**
Puisque $g$ est continue sur $[1; 2]$ et que $(u_n)$ converge vers $\\ell \\in [1; 2]$, $\\ell$ vérifie $\\ell = \\frac{3\\ell+2}{\\ell+2}$, soit $\\ell^2 - \\ell - 2 = 0$, dont l'unique racine dans $[1; 2]$ est $\\ell = 2$.

**09:20 — Théorème des valeurs intermédiaires (TVI) appliqué à $f$**
Vérifier systématiquement les 3 hypothèses avant de conclure : continuité, stricte monotonie sur l'intervalle considéré et changement de signe aux bornes.`,
    videoDurationLabel: '14 min · 3 séquences',
    solvedExercisesContent: `### Corrigé complexe détaillé & Méthode

#### Partie A — Rédaction modèle
1. $u_1 = \\frac{3(2)+2}{2+2} = 2$... Attention : si $u_0 = 2$, la suite est constante égale à $2$ ! Prenons la variante classique d'annale $u_0 = 1{,}5$ pour travailler la récurrence non triviale :
   - **Initialisation ($n=0$)** : $1 \\le u_0 \\le 2$ est vraie.
   - **Hérédité** : Sur $[1; 2]$, $g'(x) = \\frac{4}{(x+2)^2} > 0$, donc $g$ est strictement croissante. Ainsi $g(1) \\le g(u_n) \\le g(2)$, soit $\\frac{5}{3} \\le u_{n+1} \\le 2$, d'où $1 \\le u_{n+1} \\le 2$.

2. **Variations** :
$$u_{n+1} - u_n = \\frac{3u_n + 2 - u_n^2 - 2u_n}{u_n + 2} = \\frac{-u_n^2 + u_n + 2}{u_n + 2} = \\frac{(2 - u_n)(u_n + 1)}{u_n + 2}$$
Pour $u_n \\in [1; 2]$, tous les facteurs sont positifs ou nuls, donc $(u_n)$ est croissante. Majorée par $2$, elle converge vers $\\ell = 2$.

#### Partie B — Encadrement de $\\alpha$
$f'(x) = 1 - \\frac{2}{x} = \\frac{x-2}{x}$. Sur $[2; 4]$, $f$ est continue et strictement croissante avec $f(2) = 1 - 2\\ln(2) < 0$ et $f(4) = 3 - 2\\ln(4) > 0$. D'après le corollaire du TVI, $\\alpha \\in ]2; 4[$ est unique.`,
    examinerTraps: [
      'Oublier de justifier la continuité de g avant d’appliquer le théorème du point fixe (l = g(l)).',
      'Diviser par (u_n + 2) ou multiplier une inégalité sans vérifier que le dénominateur est strictement positif.',
      'Pour le TVI, confondre "f(a) et f(b) de signes contraires" sur un intervalle où f n’est pas monotone.',
      'Ne pas écarter explicitement la racine négative l = -1 de l’équation l² - l - 2 = 0.',
    ],
  },
  {
    id: 'doc_maths_prepa_2024',
    title: 'Réduction d’endomorphismes et séries entières',
    subject: 'Mathématiques',
    level: 'Prépa / Concours',
    year: 2024,
    institution: 'CentraleSupélec',
    difficulty: 'Élite',
    durationMinutes: 120,
    summary:
      'Problème de concours portant sur la diagonalisation d’une matrice paramétrée, le calcul de $A^n$ via polynôme annulateur et le rayon de convergence.',
    examSubjectContent: `### Énoncé — Algèbre linéaire & Séries (Extrait Concours)

Soit $E$ un $\\mathbb{R}$-espace vectoriel de dimension $3$ et $A \\in \\mathcal{M}_3(\\mathbb{R})$ définie par :
$$A = \\begin{pmatrix} 2 & 1 & 1 \\\\ 1 & 2 & 1 \\\\ 1 & 1 & 2 \\end{pmatrix}$$

1. Sans calculer le polynôme caractéristique, déterminer une matrice de rang $1$ liée à $A$ et en déduire un polynôme annulateur de degré $2$.
2. En déduire que $A$ est diagonalisable et donner ses valeurs propres avec leurs multiplicités.
3. Exprimer $A^n$ pour tout $n \\in \\mathbb{N}$ en fonction de $I_3$ et $J$ (matrice remplie de $1$).
4. Déterminer le rayon de convergence $R$ de la série entière $\\sum_{n \\ge 0} \\operatorname{Tr}(A^n) x^n$ et calculer sa somme sur $]-R; R[$.`,
    videoDemoContent: `### Démonstration guidée — Réflexes de concours

**00:00 — Repérer la matrice de rang 1 ($J$)**
Observer immédiatement que $A = I_3 + J$ où $J$ est la matrice dont tous les coefficients valent $1$. Comme $\\operatorname{rg}(J) = 1$, $0$ est valeur propre de $J$ de multiplicité au moins $2$, et $J^2 = 3J$.

**06:15 — Division euclidienne par le polynôme annulateur**
On écrit $X^n = Q_n(X)(X-1)(X-4) + a_n X + b_n$. Évaluer en $X=1$ et $X=4$ donne immédiatement le système $a_n + b_n = 1$ et $4a_n + b_n = 4^n$ sans jamais calculer la matrice de passage $P^{-1}$ !

**11:40 — Passage à la trace et série entière**
La linéarité de la trace transforme $\\operatorname{Tr}(A^n)$ en $2 \\cdot 1^n + 4^n$, ce qui ramène la série entière à deux séries géométriques élémentaires.`,
    videoDurationLabel: '16 min · Méthode rapide',
    solvedExercisesContent: `### Corrigé intégral

1. $A = I_3 + J$. Or $J^2 = 3J$, soit $(A - I_3)^2 = 3(A - I_3)$, donc :
$$A^2 - 5A + 4I_3 = 0$$
Le polynôme $P(X) = (X - 1)(X - 4)$ est annulateur de $A$.

2. $P$ est scindé à racines simples sur $\\mathbb{R}$, donc $A$ est diagonalisable et $\\operatorname{Sp}(A) \\subset \\{1, 4\\}$.
Comme $\\operatorname{rg}(A - I_3) = \\operatorname{rg}(J) = 1$, $\\dim \\ker(A - I_3) = 3 - 1 = 2$. Ainsi $1$ est valeur propre de multiplicité $2$, et $4$ est valeur propre simple (vérifié par $\\operatorname{Tr}(A) = 6 = 1 + 1 + 4$).

3. Par évaluation en $1$ et $4$ dans $X^n = Q_n(X)P(X) + a_n X + b_n$ :
$$a_n = \\frac{4^n - 1}{3}, \\quad b_n = \\frac{4 - 4^n}{3}$$
Comme $A = I_3 + J$, on obtient :
$$A^n = I_3 + \\frac{4^n - 1}{3} J$$

4. $\\operatorname{Tr}(A^n) = 2 + 4^n$. Par d'Alembert ou décomposition directe, le rayon de convergence est $R = \\frac{1}{4}$ et, pour tout $x \\in ]-1/4; 1/4[$ :
$$\\sum_{n=0}^{+\\infty} \\operatorname{Tr}(A^n)x^n = \\frac{2}{1-x} + \\frac{1}{1-4x}$$`,
    examinerTraps: [
      'Se lancer dans le calcul brut du polynôme caractéristique det(X I - A) alors que A = I + J donne la réponse en 2 lignes.',
      'Confondre polynôme annulateur scindé à racines simples (qui implique la diagonalisabilité) avec le polynôme minimal.',
      'Oublier de vérifier les deux valeurs propres effectives quand on montre seulement Sp(A) ⊂ {1, 4}.',
      'Dans la série entière, prendre R = 1 au lieu de R = min(1, 1/4) = 1/4.',
    ],
  },
  {
    id: 'doc_physique_bac_2025',
    title: 'Cinétique chimique, titrage pH-métrique et ondes',
    subject: 'Physique-Chimie',
    level: 'Lycée · Baccalauréat',
    year: 2025,
    institution: 'Académie de Lyon',
    difficulty: 'Fondamental',
    durationMinutes: 75,
    summary:
      'Annale complète pour maîtriser la détermination du temps de demi-réaction, l’équivalence d’un titrage acide faible / base forte et la diffraction.',
    examSubjectContent: `### Énoncé — Chimie & Physique (Extrait Bac)

**Exercice 1 — Cinétique et suivi par spectrophotométrie**
On étudie la réaction lente et totale entre les ions peroxodisulfate $S_2O_8^{2-}$ et les ions iodure $I^-$ :
$$S_2O_8^{2-}(aq) + 2I^-(aq) \\longrightarrow 2SO_4^{2-}(aq) + I_2(aq)$$
1. Définir le temps de demi-réaction $t_{1/2}$ et expliquer comment le lire graphiquement sur la courbe $[I_2](t)$.
2. Expliquer l'évolution de la vitesse volumique de formation de $I_2$ au cours du temps.

**Exercice 2 — Titrage de l'acide éthanoïque**
On titre $V_a = 20{,}0\\text{ mL}$ d'une solution d'acide éthanoïque ($pK_a = 4{,}8$) par une solution d'hydroxyde de sodium de concentration $C_b = 0{,}10\\text{ mol}\\cdot\\text{L}^{-1}$. L'équivalence est repérée à $V_E = 14{,}2\\text{ mL}$.
1. Écrire l'équation support du titrage et justifier que le $pH$ à l'équivalence est supérieur à $7$.
2. Calculer la concentration $C_a$ avec le bon nombre de chiffres significatifs.`,
    videoDemoContent: `### Démonstration guidée — Réussir les questions expérimentales

**00:00 — Lecture graphique du temps de demi-réaction**
Ne jamais diviser la valeur finale uniquement si la courbe n’a pas encore atteint son asymptote ! Vérifier d'abord la valeur de $[I_2]_{\\max} = x_{\\max} / V_{\\text{total}}$.

**05:10 — Justification du pH à l'équivalence**
À l'équivalence, les deux réactifs titré et titrant ont été introduits en proportions stœchiométriques : ils sont totalement consommés. Il ne reste en solution que la base conjuguée $CH_3COO^-$, d'où $pH_E > 7$.`,
    videoDurationLabel: '11 min · Expérimental + calculs',
    solvedExercisesContent: `### Correction & Rédaction type

#### Exercice 1
1. $t_{1/2}$ est la durée au bout de laquelle l'avancement atteint la moitié de sa valeur finale ($x(t_{1/2}) = \\frac{x_f}{2}$). La réaction étant totale et la concentration en $I_2$ proportionnelle à $x$, on repère l'asymptote $[I_2]_f$, puis l'abscisse correspondant à $[I_2]_f / 2$.
2. La vitesse volumique $v(t) = \\frac{d[I_2]}{dt}$ correspond au coefficient directeur de la tangente à la courbe. Elle est maximale à $t=0$ et diminue progressivement car la concentration des réactifs diminue (facteur cinétique).

#### Exercice 2
1. Équation : $CH_3COOH(aq) + HO^-(aq) \\longrightarrow CH_3COO^-(aq) + H_2O(\\ell)$. À l'équivalence, l'espèce majoritaire formée est la base faible $CH_3COO^-$, donc le milieu est basique ($pH_E > 7$).
2. À l'équivalence, $C_a V_a = C_b V_E$, donc :
$$C_a = \\frac{0{,}10 \\times 14{,}2}{20{,}0} = 7{,}1 \\times 10^{-2}\\text{ mol}\\cdot\\text{L}^{-1}$$
*(2 chiffres significatifs imposés par $C_b = 0{,}10$).*`,
    examinerTraps: [
      'Oublier les chiffres significatifs sur le résultat final (0,10 impose 2 CS, pas 0,0710).',
      'Écrire H₃O⁺ à la place de HO⁻ dans l’équation de titrage par la soude.',
      'Confondre vitesse de réaction globale et vitesse volumique (diviser par le volume total du mélange).',
    ],
  },
  {
    id: 'doc_nsi_bac_2024',
    title: 'Arbres binaires de recherche, récursivité et graphes',
    subject: 'Informatique / NSI',
    level: 'Lycée · Baccalauréat',
    year: 2024,
    institution: 'Académie de Versailles',
    difficulty: 'Intermédiaire',
    durationMinutes: 60,
    summary:
      'Sujet pratique Python sur la hauteur d’un arbre binaire, le parcours infixe d’un ABR et la détection de cycle dans un graphe orienté.',
    examSubjectContent: `### Énoncé — Structures de données & Python

On modélise un Arbre Binaire de Recherche (ABR) par une classe \`Noeud\` possédant les attributs \`valeur\`, \`gauche\` et \`droit\` (valant \`None\` si le sous-arbre est vide).

1. Écrire une fonction récursive \`hauteur(arbre)\` renvoyant la hauteur de l'arbre (avec la convention : \`hauteur(None) = 0\` et une feuille a une hauteur de \`1\`).
2. Écrire une fonction \`parcours_infixe(arbre, resultat)\` qui remplit la liste \`resultat\` avec les valeurs triées par ordre croissant.
3. Écrire une fonction \`contient(arbre, cible)\` tirant parti de la propriété d'ABR en complexité optimale.`,
    videoDemoContent: `### Démonstration guidée — Penser récursif sans erreur d’indice

**00:00 — Identifier le cas de base avant la récurrence**
Toujours vérifier la convention imposée par l'énoncé : ici \`hauteur(None) == 0\` donne directement \`1 + max(hauteur(g), hauteur(d))\`.

**04:30 — Parcours infixe (Gauche → Racine → Droite)**
Visualiser la pile d'appels : on descend tout à gauche avant d'ajouter \`arbre.valeur\`, puis on explore à droite.`,
    videoDurationLabel: '9 min · Live coding Python',
    solvedExercisesContent: `### Corrigé Python commenté

\`\`\`python
def hauteur(arbre):
    if arbre is None:
        return 0
    return 1 + max(hauteur(arbre.gauche), hauteur(arbre.droit))

def parcours_infixe(arbre, resultat):
    if arbre is None:
        return
    parcours_infixe(arbre.gauche, resultat)
    resultat.append(arbre.valeur)
    parcours_infixe(arbre.droit, resultat)

def contient(arbre, cible):
    if arbre is None:
        return False
    if cible == arbre.valeur:
        return True
    if cible < arbre.valeur:
        return contient(arbre.gauche, cible)
    return contient(arbre.droit, cible)
\`\`\`

**Analyse de complexité** : Dans un ABR équilibré de taille $n$, \`contient\` a une complexité temporelle en $O(\\log n)$ (contre $O(n)$ dans le pire cas si l'arbre est filiforme).`,
    examinerTraps: [
      'Ne pas respecter la convention de hauteur donnée dans l’énoncé (arbre vide = 0 vs -1).',
      'Parcourir les deux sous-arbres dans contient() alors qu’un ABR permet de n’en visiter qu’un seul.',
      'Oublier le return devant les appels récursifs de contient(), ce qui renvoie None au lieu d’un booléen.',
    ],
  },
  {
    id: 'doc_philo_bac_2025',
    title: 'La conscience de soi dépend-elle de la reconnaissance d’autrui ?',
    subject: 'Philosophie',
    level: 'Lycée · Baccalauréat',
    year: 2025,
    institution: 'Académie de Bordeaux',
    difficulty: 'Avancé',
    durationMinutes: 120,
    summary:
      'Sujet de dissertation complet avec problématisation dialectique, mobilisation rigoureuse de Descartes, Hegel et Sartre, et pièges du hors-sujet.',
    examSubjectContent: `### Sujet de dissertation

**« La conscience de soi dépend-elle de la reconnaissance d'autrui ? »**

Consignes attendues :
1. Analyser précisément les termes du sujet (*conscience de soi*, *dépendre*, *reconnaissance*, *autrui*).
2. Formuler un problème philosophique réel montrant la tension entre l'évidence intérieure du sujet et la médiation relationnelle.
3. Construire un plan progressif en 3 parties avec exemples concrets et références maîtrisées.`,
    videoDemoContent: `### Démonstration guidée — Problématiser sans réciter

**00:00 — Éviter le plan catalogue "Oui / Non / Peut-être"**
La bonne démarche consiste à montrer que si la conscience semble d'abord immédiate dans le doute solitaire, elle risque le solipsisme et exige la confrontation avec un autre sujet libre pour s'objectiver.

**07:15 — Articulation Descartes → Hegel → Sartre**
Passer du Cogito (certitude solitaire d'exister) à la dialectique du maître et de l'esclave (Hegel : la conscience veut être reconnue) puis au regard d'autrui chez Sartre (*L'Être et le Néant*).`,
    videoDurationLabel: '13 min · Méthode dissertation',
    solvedExercisesContent: `### Plan détaillé corrigé

**Problématique** : Si la conscience de soi se donne d'abord comme une présence intime et immédiate à soi-même, n'a-t-elle pas besoin du détour par la reconnaissance d'autrui pour sortir de l'illusion subjective et se connaître véritablement ?

- **I. L'illusion ou la force de l'intériorité : la conscience semble se suffire à elle-même**
  - Le *Cogito* cartésien (*Méditations métaphysiques*) : par le doute hyperbolique, je peux supposer qu'autrui n'existe pas, mais la certitude que « je pense, je suis » demeure indestructible.
  - Limite : cette certitude formelle d'exister ne me dit pas *qui* je suis concrètement ni quelle est la valeur de mes actes.

- **II. La médiation nécessaire d'autrui pour s'objectiver et se reconnaître**
  - Hegel (*Phénoménologie de l'esprit*) : la conscience de soi n'est satisfaite que par une autre conscience de soi ; la reconnaissance transforme un sentiment subjectif en vérité partagée.
  - Sartre : « Autrui est le médiateur indispensable entre moi et moi-même » (exemple de la honte qui révèle ce que je suis aux yeux d'un autre sujet).

- **III. Dépasser l'aliénation : une conscience de soi critique face au regard d'autrui**
  - Dépendre intégralement de la reconnaissance sociale menace l'autonomie (vanité, conformisme chez Rousseau).
  - La conscience de soi authentique intègre le regard d'autrui comme miroir critique sans s'y soumettre aveuglément.`,
    examinerTraps: [
      'Confondre "connaissance d’autrui" (connaître les autres) avec "reconnaissance par autrui" (être reconnu comme sujet par l’autre).',
      'Faire une partie entière sur la conscience morale (le bien et le mal) alors que le sujet porte sur la conscience de soi.',
      'Citer "L’enfer, c’est les autres" hors contexte sans expliquer le mécanisme du regard objectivant.',
    ],
  },
  {
    id: 'doc_eco_licence_2024',
    title: 'Équilibre macroéconomique IS-LM et politique monétaire',
    subject: 'Économie / SES',
    level: 'Université · Licence',
    year: 2024,
    institution: 'Sorbonne Université',
    difficulty: 'Avancé',
    durationMinutes: 90,
    summary:
      'Annale de Licence 2 en macroéconomie : dérivation des courbes IS et LM, calcul du multiplicateur budgétaire et analyse de l’effet d’éviction.',
    examSubjectContent: `### Énoncé — Macroéconomie L2

Dans une économie fermée à prix fixes, on donne :
- Consommation : $C = 100 + 0{,}8 Y_d$ avec $Y_d = Y - T$ et $T = 100$
- Investissement : $I = 200 - 1000 r$
- Dépenses publiques : $G = 180$
- Demande de monnaie : $M^d = 0{,}5 Y - 2000 r$ et offre réelle $M^s = 400$

1. Établir l'équation de la courbe $IS$ ($Y$ en fonction de $r$).
2. Établir l'équation de la courbe $LM$ et déterminer l'équilibre $(Y^*, r^*)$.
3. Calculer l'impact d'une hausse de $\\Delta G = 50$ et mesurer l'effet d'éviction sur l'investissement.`,
    videoDemoContent: `### Démonstration guidée — Éviter les erreurs de signe dans IS-LM

**00:00 — Toujours isoler $Y_d = Y - T$ avant de substituer**
Une erreur fréquente consiste à appliquer la propension marginale à consommer $c = 0{,}8$ sur $Y$ sans retirer $T$.

**06:00 — Visualiser l'effet d'éviction**
Quand $G$ augmente, $IS$ se déplace vers la droite, ce qui fait monter $Y$ puis la demande de monnaie de transaction, donc le taux d'intérêt $r$ augmente et réduit partiellement l'investissement privé $I$.`,
    videoDurationLabel: '12 min · Calculs pas à pas',
    solvedExercisesContent: `### Corrigé détaillé

1. **Courbe IS** : $Y = C + I + G = 100 + 0{,}8(Y - 100) + 200 - 1000r + 180 = 400 + 0{,}8Y - 1000r$.
D'où $0{,}2 Y = 400 - 1000r$, soit :
$$Y = 2000 - 5000 r$$

2. **Courbe LM & Équilibre** : $400 = 0{,}5Y - 2000r \\implies Y = 800 + 4000 r$.
À l'équilibre : $2000 - 5000r = 800 + 4000r \\implies 9000r = 1200 \\implies r^* = \\frac{1200}{9000} \\approx 13{,}33\\%$ et $Y^* = 1333{,}33$.

3. **Hausse des dépenses publiques ($\\Delta G = 50$)** :
Le déplacement horizontal de IS vaut $k \\Delta G = 5 \\times 50 = 250$.
Nouvelle IS : $Y = 2250 - 5000r$.
Nouvel équilibre : $9000 r' = 1450 \\implies r' \\approx 16{,}11\\%$ et $Y' \\approx 1444{,}44$.
Sans hausse du taux d'intérêt, le revenu aurait augmenté de $250$ ; il n'augmente que de $111{,}11$ : l'effet d'éviction prive donc l'économie de $138{,}89$ unités de PIB.`,
    examinerTraps: [
      'Exprimer le taux d’intérêt en pourcentage (13,3) dans la formule au lieu de la forme décimale (0,1333).',
      'Oublier que le multiplicateur budgétaire réel en IS-LM est toujours inférieur au multiplicateur keynésien simple 1/(1-c).',
    ],
  },
];

const NOW = Date.now();

export const COMMUNITY_STARTER_DECKS: FlashcardDeck[] = [
  {
    id: 'deck_community_maths_analyse',
    title: 'Suites, limites & réflexes d’analyse',
    subject: 'Mathématiques',
    description:
      'Deck communautaire complet mêlant les 7 formats de cartes pour maîtriser les suites et théorèmes d’analyse.',
    source: 'community',
    authorLabel: 'Communauté XELUP · Lycée & Prépa',
    createdAt: NOW - 86_400_000 * 3,
    updatedAt: NOW - 86_400_000 * 3,
    cards: [
      {
        id: 'card_m1',
        type: 'qa',
        prompt:
          'Quelles sont les 3 hypothèses obligatoires pour appliquer le corollaire du Théorème des Valeurs Intermédiaires (unicité) sur $[a; b]$ ?',
        answer:
          '1) $f$ est continue sur $[a; b]$ ; 2) $f$ est strictement monotone sur $[a; b]$ ; 3) $0$ est compris entre $f(a)$ et $f(b)$ (signes contraires).',
        trapHint: 'Oublier la stricte monotonie ne prouve que l’existence, pas l’unicité.',
        intervalDays: 0,
        easeFactor: 2.5,
        repetitions: 0,
        nextReviewAt: NOW,
      },
      {
        id: 'card_m2',
        type: 'qcm',
        prompt:
          'Si $(u_n)$ est une suite croissante et majorée par $5$, que peut-on affirmer avec certitude ?',
        answer: 'Elle converge vers une limite $\\ell \\le 5$.',
        choices: [
          'Elle converge nécessairement vers 5',
          'Elle converge vers une limite ℓ ≤ 5',
          'Elle diverge vers +∞',
          'On ne peut rien conclure sans connaître u₀',
        ],
        correctChoiceIndex: 1,
        trapHint: 'Le majorant 5 n’est pas forcément la limite : la suite peut converger vers 3 !',
        intervalDays: 0,
        easeFactor: 2.5,
        repetitions: 0,
        nextReviewAt: NOW,
      },
      {
        id: 'card_m3',
        type: 'true_false',
        prompt:
          'Affirmation : Si une suite vérifie $\\lim_{n\\to +\\infty} (u_{n+1} - u_n) = 0$, alors la suite $(u_n)$ converge.',
        answer: 'Faux : contre-exemple célèbre $u_n = \\ln(n)$ ou la série harmonique $H_n$.',
        isTrue: false,
        trapHint: 'La condition est nécessaire pour converger, mais jamais suffisante.',
        intervalDays: 0,
        easeFactor: 2.5,
        repetitions: 0,
        nextReviewAt: NOW,
      },
      {
        id: 'card_m4',
        type: 'ordering',
        prompt:
          'Remets dans l’ordre les 4 étapes d’une démonstration par récurrence rigoureuse :',
        answer: 'Énoncé de P(n) → Initialisation → Hérédité → Conclusion',
        orderItems: [
          'Définir précisément la propriété P(n) à démontrer',
          'Initialisation : vérifier P(n₀) au premier rang',
          'Hérédité : supposer P(k) vraie et démontrer P(k+1)',
          'Conclusion : par récurrence, P(n) est vraie pour tout n ≥ n₀',
        ],
        intervalDays: 0,
        easeFactor: 2.5,
        repetitions: 0,
        nextReviewAt: NOW,
      },
      {
        id: 'card_m5',
        type: 'matching',
        prompt: 'Associe chaque fonction à sa dérivée exacte :',
        answer: 'ln(u)→u’/u ; e^u→u’e^u ; √u→u’/(2√u)',
        matchingPairs: [
          { left: 'ln(u)', right: "u' / u" },
          { left: 'exp(u)', right: "u' · exp(u)" },
          { left: '√u', right: "u' / (2√u)" },
          { left: '1 / u', right: "-u' / u²" },
        ],
        intervalDays: 0,
        easeFactor: 2.5,
        repetitions: 0,
        nextReviewAt: NOW,
      },
      {
        id: 'card_m6',
        type: 'cloze',
        prompt:
          'Par croissances comparées, pour tout entier $n \\ge 1$, $\\lim_{x \\to +\\infty} \\frac{e^x}{x^n} = {{+\\infty}}$ et $\\lim_{x \\to +\\infty} \\frac{\\ln(x)}{x^n} = {{0}}$.',
        answer: '+∞ ; 0',
        trapHint: 'L’exponentielle l’emporte toujours sur les puissances, qui l’emportent sur ln(x).',
        intervalDays: 0,
        easeFactor: 2.5,
        repetitions: 0,
        nextReviewAt: NOW,
      },
      {
        id: 'card_m7',
        type: 'code_formula',
        prompt: 'Formule de l’intégration par parties sur $[a; b]$',
        answer:
          '$$\\int_a^b u\'(t)v(t)\\,dt = \\Big[u(t)v(t)\\Big]_a^b - \\int_a^b u(t)v\'(t)\\,dt$$',
        codeLanguage: 'latex',
        trapHint: 'Penser à l’acronyme ALPES pour choisir v(t) à dériver en priorité.',
        intervalDays: 0,
        easeFactor: 2.5,
        repetitions: 0,
        nextReviewAt: NOW,
      },
    ],
  },
  {
    id: 'deck_community_nsi_python',
    title: 'Complexité, arbres & algorithmes Python',
    subject: 'Informatique / NSI',
    description:
      'Cartes Code, QCM et Association pour réviser les structures de données fondamentales.',
    source: 'community',
    authorLabel: 'Communauté XELUP · NSI & Prépa Info',
    createdAt: NOW - 86_400_000 * 2,
    updatedAt: NOW - 86_400_000 * 2,
    cards: [
      {
        id: 'card_n1',
        type: 'code_formula',
        prompt: 'Recherche dichotomique dans un tableau trié en Python',
        answer: `def dichotomie(tab, cible):
    gauche, droite = 0, len(tab) - 1
    while gauche <= droite:
        milieu = (gauche + droite) // 2
        if tab[milieu] == cible:
            return milieu
        elif tab[milieu] < cible:
            gauche = milieu + 1
        else:
            droite = milieu - 1
    return -1`,
        codeLanguage: 'python',
        trapHint: 'Attention à la condition <= (et non <) sinon un tableau à 1 élément est ignoré.',
        intervalDays: 0,
        easeFactor: 2.5,
        repetitions: 0,
        nextReviewAt: NOW,
      },
      {
        id: 'card_n2',
        type: 'matching',
        prompt: 'Associe chaque algorithme à sa complexité temporelle moyenne :',
        answer: 'Dichotomie O(log n) ; Tri fusion O(n log n) ; Tri insertion O(n²)',
        matchingPairs: [
          { left: 'Recherche dichotomique', right: 'O(log n)' },
          { left: 'Tri fusion (Merge Sort)', right: 'O(n log n)' },
          { left: 'Tri par insertion (pire cas)', right: 'O(n²)' },
          { left: 'Accès dans un dictionnaire (table de hachage)', right: 'O(1)' },
        ],
        intervalDays: 0,
        easeFactor: 2.5,
        repetitions: 0,
        nextReviewAt: NOW,
      },
      {
        id: 'card_n3',
        type: 'true_false',
        prompt:
          'Un parcours en largeur (BFS) d’un graphe utilise naturellement une pile (LIFO).',
        answer: 'Faux : le BFS utilise une file (FIFO). C’est le parcours en profondeur (DFS) qui utilise une pile.',
        isTrue: false,
        intervalDays: 0,
        easeFactor: 2.5,
        repetitions: 0,
        nextReviewAt: NOW,
      },
    ],
  },
];
