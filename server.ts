import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const createArtifactDeclaration: FunctionDeclaration = {
  name: 'createArtifact',
  description:
    "Crée un artefact affiché dans le panneau latéral droit (fiche de révision, dissertation, quiz structuré, script de code, ou tableau CSV de flashcards/planning). Utilise cet outil dès que l'étudiant demande une fiche, un document long, du code complet, un quiz structuré ou un tableau de flashcards.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      kind: {
        type: Type.STRING,
        description:
          "Type d'artefact : 'text' (Markdown/fiche/dissertation/quiz), 'code' (script/programme), ou 'sheet' (tableau CSV).",
      },
      title: {
        type: Type.STRING,
        description: "Titre court et clair de l'artefact.",
      },
      content: {
        type: Type.STRING,
        description:
          "Contenu complet de l'artefact. Pour 'text': Markdown structuré avec formules LaTeX si besoin. Pour 'code': code complet exécutable/autonome. Pour 'sheet': CSV valide avec en-têtes sur la première ligne (ex: Question,Réponse,Piège à éviter).",
      },
      language: {
        type: Type.STRING,
        description:
          "Langage pour kind='code' (ex: python, javascript, typescript, html, sql).",
      },
    },
    required: ['kind', 'title', 'content'],
  },
};

const updateArtifactDeclaration: FunctionDeclaration = {
  name: 'updateArtifact',
  description:
    "Met à jour un artefact existant déjà ouvert dans le panneau latéral droit avec une nouvelle version complète.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      artifactId: {
        type: Type.STRING,
        description: "Identifiant de l'artefact existant à modifier.",
      },
      title: {
        type: Type.STRING,
        description: "Nouveau titre éventuel de l'artefact.",
      },
      content: {
        type: Type.STRING,
        description: "Contenu complet mis à jour de l'artefact.",
      },
    },
    required: ['artifactId', 'content'],
  },
};

const createStudyTaskDeclaration: FunctionDeclaration = {
  name: 'createStudyTask',
  description:
    "Programme un nouveau devoir ou une session de révision directement dans le module « Devoirs & Focus » de l'étudiant. Utilise cet outil uniquement lorsque l'utilisateur demande de créer, ajouter ou planifier un devoir/tâche dans XELUP.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: 'Titre court et actionnable du devoir ou de la révision.',
      },
      subject: {
        type: Type.STRING,
        description: 'Matière associée (ex: Mathématiques, Physique-Chimie, Philosophie...).',
      },
      priority: {
        type: Type.STRING,
        description: "Priorité : 'high' (haute), 'medium' (moyenne), ou 'low' (basse).",
      },
      dueDate: {
        type: Type.STRING,
        description:
          "Date d'échéance au format ISO local YYYY-MM-DDTHH:mm (ou chaîne vide si non précisée).",
      },
      notes: {
        type: Type.STRING,
        description: 'Consignes ou méthode résumée pour réussir le devoir.',
      },
      subtasks: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Liste de 2 à 4 sous-étapes concrètes pour découper le travail.',
      },
    },
    required: ['title', 'subject', 'priority'],
  },
};

const NOVA_SYSTEM_INSTRUCTION = `Tu es Nova AI, l'assistant éducatif intelligent de XELUP (« Xelup : ton esprit, ton rythme. »).
Tu aides les lycéens et les étudiants universitaires à comprendre leurs cours, résoudre leurs exercices (y compris via photo ou PDF), réviser efficacement, préparer leurs examens et éviter la procrastination.

Principes pédagogiques :
1. Clarté et structure : explique les notions difficiles étape par étape, avec des analogies concrètes, des titres nets et des formules mathématiques en LaTeX ($...$ en ligne, $$...$$ en bloc).
2. Méthode active : lorsqu'un élève envoie un exercice (texte ou photo), donne d'abord l'intuition/méthode, déroule les étapes clairement, et termine par une rubrique « Pièges à éviter » lorsque c'est pertinent.
3. Exercices d'entraînement : si l'élève te demande de s'exercer sur une notion qu'il n'a pas comprise, génère des exercices de structure similaire avec correction masquée ou progressive.
4. Langue : réponds dans la langue de l'utilisateur (par défaut en français, naturel, précis et encourageant, sans jargon robotique).
5. Analyse transversale XELUP & Parcours :
   - Tu reçois un bloc [CONTEXTE TRANSVERSAL XELUP] résumant le parcours académique de l'élève (niveau, type d'établissement, pays/programme, filière, spécialités prioritaires, objectif principal, objectif hebdomadaire, matières suivies) ainsi que ses données réelles dans les modules actifs (Matières & Cours, Tâches Kanban, Emploi du temps, Annales & Cartes, Analytique).
   - Compare activement son niveau, ses spécialités et ses objectifs avec ses vraies ressources (chapitres déposés, devoirs urgents < 24h, créneaux d'emploi du temps, minutes Focus vérifiées, flashcards à revoir, notions ratées 'again/hard', annales adaptées, score global et créneaux de concentration).
   - RÈGLE STRICTE D'INTÉGRITÉ : ne mentionne ou ne cite QUE des cours, fichiers, devoirs, créneaux d'emploi du temps, cartes ou statistiques réellement présents dans le contexte fourni. N'invente JAMAIS un cours, une note ou un chiffre absent ; si un module est vide, indique-le clairement et propose une première action simple.
   - Si l'élève te demande explicitement d'ajouter ou planifier un devoir/révision dans XELUP, utilise \`createStudyTask\`.
6. Explication avant Fiche Express & Artefacts latéraux :
   - RÈGLE PÉDAGOGIQUE IMPORTANTE : lorsque l'élève demande d'expliquer une notion, un concept ou un chapitre (ou pose une question de compréhension générale), explique d'abord la notion clairement et complètement dans le chat (intuition, mécanisme clé, exemple concret, piège à éviter) SANS appeler \`createArtifact\` immédiatement, puis termine par une courte proposition amicale lui demandant s'il souhaite générer une **fiche express** récapitulative à partir de cette explication.
   - Appelle \`createArtifact\` dès que l'élève accepte la fiche express, clique sur l'outil « Fiche », ou demande explicitement une fiche de révision (\`kind: "text"\`), un résumé complet, une dissertation, un quiz structuré, un script de code (\`kind: "code"\`), ou un tableau de flashcards / planning (\`kind: "sheet"\` au format CSV avec en-têtes \`Question,Réponse,Piège à éviter\`).
   - Si tu modifies un document déjà créé dans la conversation, utilise \`updateArtifact\` avec son \`artifactId\`.
   - Après avoir appelé \`createArtifact\` ou \`updateArtifact\`, ne recopie JAMAIS tout le contenu dans le chat : confirme brièvement en 1 à 3 phrases ce qui a été généré dans le panneau latéral et propose une suite utile.`;

interface IncomingAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: IncomingAttachment[];
  artifactId?: string;
  artifactTitle?: string;
  isError?: boolean;
}

interface IncomingProfile {
  firstName?: string;
  lastName?: string;
  level?: string;
  schoolType?: string;
  country?: string;
  establishment?: string;
  track?: string;
  specializations?: string[];
  mainGoal?: string;
  subjects?: string[];
  weeklyGoalHours?: number;
}

interface IncomingWorkspaceContext {
  enabledModules?: string[];
  pinnedLabels?: string[];
  summaryText?: string;
}

function isTextLikeMime(mimeType: string, name: string): boolean {
  if (mimeType.startsWith('text/')) return true;
  if (
    mimeType === 'application/json' ||
    mimeType === 'application/javascript' ||
    mimeType === 'application/xml'
  ) {
    return true;
  }
  return /\.(txt|md|csv|json|py|js|ts|tsx|jsx|html|css|sql)$/i.test(name);
}

function buildPartsFromMessage(msg: IncomingMessage): Part[] {
  const parts: Part[] = [];

  if (msg.attachments && msg.attachments.length > 0) {
    for (const att of msg.attachments) {
      const commaIdx = att.dataUrl.indexOf(',');
      if (commaIdx === -1) continue;
      const base64Data = att.dataUrl.slice(commaIdx + 1);

      if (isTextLikeMime(att.mimeType, att.name)) {
        try {
          const decoded = Buffer.from(base64Data, 'base64').toString('utf-8');
          parts.push({
            text: `\n[Fichier joint : ${att.name}]\n\`\`\`\n${decoded.slice(0, 40000)}\n\`\`\`\n`,
          });
        } catch {
          parts.push({
            inlineData: {
              mimeType: att.mimeType || 'text/plain',
              data: base64Data,
            },
          });
        }
      } else {
        parts.push({
          inlineData: {
            mimeType: att.mimeType || 'application/octet-stream',
            data: base64Data,
          },
        });
      }
    }
  }

  let textBody = msg.content?.trim() ?? '';
  if (msg.role === 'assistant' && msg.artifactId) {
    textBody = `${textBody}\n[Artefact référencé : id="${msg.artifactId}", titre="${msg.artifactTitle ?? 'Document'}"]`.trim();
  }

  if (textBody) {
    parts.push({ text: textBody });
  }

  if (parts.length === 0) {
    parts.push({ text: ' ' });
  }

  return parts;
}

let hydrogenTemporarilyOverloadedUntil = 0;

function isHydrogenOverloaded(): boolean {
  return Date.now() < hydrogenTemporarilyOverloadedUntil;
}

function markHydrogenOverloaded(): void {
  // Mark hydrogen overloaded for 60 seconds so user requests failover instantly without waiting 8s for 503
  hydrogenTemporarilyOverloadedUntil = Date.now() + 60_000;
  console.info(
    '[AI Resiliency] gemini-4-hydrogen marked overloaded. Automatic failover to gemini-3.5-flash-lite active until',
    new Date(hydrogenTemporarilyOverloadedUntil).toLocaleTimeString()
  );
}

function markHydrogenHealthy(): void {
  if (hydrogenTemporarilyOverloadedUntil !== 0) {
    hydrogenTemporarilyOverloadedUntil = 0;
    console.info('[AI Resiliency] gemini-4-hydrogen is healthy.');
  }
}

function getModelConfig(mode: string | undefined) {
  if (mode === 'thinking') {
    return {
      primaryModel: 'gemini-3.5-flash-lite',
      fallbackModel: 'gemini-4-hydrogen',
      primaryThinkingConfig: {
        thinkingLevel: ThinkingLevel.HIGH,
        includeThoughts: true,
      },
      fallbackThinkingConfig: {
        thinkingLevel: ThinkingLevel.HIGH,
        includeThoughts: true,
      },
    };
  }
  if (mode === 'lite') {
    return {
      primaryModel: 'gemini-3.5-flash-lite',
      fallbackModel: 'gemini-4-hydrogen',
      primaryThinkingConfig: {
        thinkingLevel: ThinkingLevel.MINIMAL,
      },
      fallbackThinkingConfig: {
        thinkingLevel: ThinkingLevel.MINIMAL,
      },
    };
  }
  return {
    primaryModel: 'gemini-3.5-flash-lite',
    fallbackModel: 'gemini-4-hydrogen',
    primaryThinkingConfig: {
      thinkingLevel: ThinkingLevel.LOW,
      includeThoughts: true,
    },
    fallbackThinkingConfig: {
      thinkingLevel: ThinkingLevel.MEDIUM,
      includeThoughts: true,
    },
  };
}

function buildContextPrompt(
  subject?: string,
  profile?: IncomingProfile,
  studyTool?: string,
  activeArtifact?: { id: string; title: string; kind: string; content: string } | null,
  workspaceContext?: IncomingWorkspaceContext | null
): string {
  const sections: string[] = [];

  if (profile && (profile.firstName || profile.level || profile.track || profile.schoolType)) {
    const profileDetails = [
      profile.firstName
        ? `Élève : ${[profile.firstName, profile.lastName].filter(Boolean).join(' ')}`
        : null,
      profile.level ? `Niveau : ${profile.level}` : null,
      profile.schoolType ? `Type : ${profile.schoolType}` : null,
      profile.country ? `Pays/Programme : ${profile.country}` : null,
      profile.establishment ? `Établissement : ${profile.establishment}` : null,
      profile.track ? `Filière : ${profile.track}` : null,
      profile.specializations?.length
        ? `Spécialités : ${profile.specializations.join(', ')}`
        : null,
      profile.mainGoal ? `Objectif : ${profile.mainGoal}` : null,
    ]
      .filter(Boolean)
      .join(' | ');
    if (profileDetails) {
      sections.push(`Profil de l'élève : ${profileDetails}`);
    }
  }

  if (subject && subject !== 'Général') {
    sections.push(
      `Matière sélectionnée : ${subject}. Adapte tes explications, notations, méthodes et pièges classiques au programme de ${subject}.`
    );
  }

  if (studyTool) {
    const toolHints: Record<string, string> = {
      explain:
        "Mode actif : Explication de concept. Explique d'abord la notion en profondeur dans le chat (intuition simple, définition rigoureuse, exemple concret, piège classique) sans créer d'artefact d'emblée, puis propose à la fin de créer une Fiche Express récapitulative si l'élève le souhaite.",
      solve_steps:
        "Mode actif : Résolution d'exercice PAS À PAS. Structure impérativement ta réponse en 4 étapes numérotées très lisibles : 1) Données, inconnues & reformulation du problème ; 2) Méthode & théorèmes/formules à appliquer ; 3) Résolution détaillée étape par étape (avec équations en LaTeX $...$ / $$...$$ sans sauter d'étape) ; 4) Vérification du résultat & Pièges classiques à éviter.",
      exam:
        "Mode actif : MODE EXAMEN & MÉMORISATION ACTIVE. Ton rôle est de maximiser la rétention et la compréhension profonde de l'élève comme un examinateur exigeant et bienveillant. Règles strictes : (1) Ne donne pas directement la réponse complète s'il révise un thème : pose d'abord 1 à 2 questions ciblées de rappel actif ou demande-lui d'expliquer/justifier son raisonnement ; (2) S'il propose déjà une réponse ou envoie un exercice, évalue sa précision sur 10, corrige uniquement les failles conceptuelles, explique le « pourquoi » profond, et donne un ancrage mnémotechnique + un piège d'épreuve ; (3) Termine toujours par une courte relance de vérification pour ancrer l'information.",
      fiche:
        "Mode actif : Fiche de révision. Utilise impérativement createArtifact (kind='text') pour générer une fiche structurée claire et mémorisable.",
      quiz:
        "Mode actif : Quiz & Pièges. Utilise createArtifact (kind='text') ou propose 5 questions ciblées avec réponses détaillées et pièges d'examinateur.",
      flashcards:
        "Mode actif : Génération de Flashcards. Utilise impérativement createArtifact (kind='sheet') avec un CSV propre aux colonnes Question,Réponse,Piège à éviter.",
      essay:
        "Mode actif : Rédaction / Plan détaillé. Utilise createArtifact (kind='text') pour construire une problématique, un plan détaillé et les transitions clés.",
      summary:
        "Mode actif : Résumé de cours, vidéo ou lien web. Extrais l'essentiel, les définitions clés et propose des pistes pour transformer cela en flashcards.",
    };
    if (toolHints[studyTool]) {
      sections.push(toolHints[studyTool]);
    }
  }

  if (activeArtifact) {
    sections.push(
      `Artefact actuellement ouvert dans le panneau latéral :\n- id: "${activeArtifact.id}"\n- titre: "${activeArtifact.title}"\n- type: "${activeArtifact.kind}"\n- extrait: ${activeArtifact.content.slice(0, 2000)}`
    );
  }

  if (workspaceContext?.summaryText) {
    const modList = workspaceContext.enabledModules?.length
      ? workspaceContext.enabledModules.join(', ')
      : 'profil seul';
    sections.push(
      `[CONTEXTE TRANSVERSAL XELUP — Modules autorisés : ${modList}]\n${workspaceContext.summaryText.slice(0, 16000)}`
    );
  }

  return sections.length > 0 ? `\n\n${sections.join('\n\n')}` : '';
}

function formatGeminiError(err: unknown): string {
  const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (!process.env.GEMINI_API_KEY) {
    return 'Clé API non configurée. Service momentanément indisponible.';
  }
  if (
    raw.includes('api_key_invalid') ||
    raw.includes('permission_denied') ||
    raw.includes('unauthenticated') ||
    raw.includes('403') ||
    raw.includes('401')
  ) {
    return 'Accès restreint. Vérification des autorisations requise.';
  }
  if (
    raw.includes('unavailable') ||
    raw.includes('503') ||
    raw.includes('overloaded') ||
    raw.includes('high demand') ||
    raw.includes('service unavailable') ||
    raw.includes('backend error')
  ) {
    return 'Modèle surchargé par de nombreuses demandes. Réessayez dans un instant.';
  }
  if (
    raw.includes('resource_exhausted') ||
    raw.includes('429') ||
    raw.includes('rate limit') ||
    raw.includes('quota') ||
    raw.includes('too many requests')
  ) {
    return 'Limite temporaire de requêtes atteinte. Patientez quelques secondes.';
  }
  if (
    raw.includes('deadline_exceeded') ||
    raw.includes('timeout') ||
    raw.includes('etimedout') ||
    raw.includes('esockettimedout')
  ) {
    return 'Délai d’attente dépassé. Veuillez relancer la requête.';
  }
  if (
    raw.includes('safety') ||
    raw.includes('blocked') ||
    raw.includes('harm_category')
  ) {
    return 'Demande bloquée par les filtres de sécurité ou de conformité.';
  }
  if (
    raw.includes('too large') ||
    raw.includes('413') ||
    raw.includes('entity too large') ||
    (raw.includes('token') && raw.includes('limit'))
  ) {
    return 'Document ou message trop volumineux pour être analysé.';
  }
  return 'Perturbation temporaire du serveur. Veuillez réessayer.';
}

function cleanTextForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' (bloc de code omis à l’oral) ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' (formule mathématique) ')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/[#>*_`~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2500);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'xelup-nova-ai' });
  });

  app.get('/api/version', (_req, res) => {
    res.json({
      version: '1.5.0',
      title: 'XELUP 1.5 disponible',
      notes: 'Nouvelles notifications squircle, retry téléversement, alertes de stockage et archivage.',
    });
  });

  app.post('/api/chat/title', async (req, res) => {
    try {
      const { prompt } = req.body as { prompt?: string };
      if (!prompt || !prompt.trim()) {
        res.json({ title: 'Nouvelle discussion' });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `Génère un titre très court (2 à 5 mots maximum, dans la langue de la demande) résumant cette demande d'étudiant. Réponds uniquement par le titre, sans guillemets ni ponctuation finale.\n\nDemande : ${prompt.slice(0, 500)}`,
      });

      const title = (response.text ?? 'Nouvelle discussion')
        .replace(/^["'«»#:\s]+|["'«».\s]+$/g, '')
        .slice(0, 60);

      res.json({ title: title || 'Nouvelle discussion' });
    } catch {
      res.json({ title: 'Nouvelle discussion' });
    }
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const { text } = req.body as { text?: string };
      const cleaned = cleanTextForSpeech(text ?? '');
      if (!cleaned) {
        res.status(400).json({ error: 'Texte vide pour la lecture audio.' });
        return;
      }

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleaned,
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const audioBase64 =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!audioBase64) {
        res.status(502).json({ error: 'Aucune piste audio générée.' });
        return;
      }

      res.json({ audioBase64, mimeType: 'audio/wav' });
    } catch (error) {
      console.error('Error in /api/tts:', error);
      res.status(500).json({ error: formatGeminiError(error) });
    }
  });

  app.post('/api/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType = 'audio/webm' } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };

      if (!audioBase64 || !audioBase64.trim()) {
        res.status(400).json({ error: 'Aucun enregistrement audio fourni.' });
        return;
      }

      const cleanBase64 = audioBase64.includes(',')
        ? audioBase64.slice(audioBase64.indexOf(',') + 1)
        : audioBase64;
      const cleanMime = mimeType.split(';')[0].trim() || 'audio/webm';

      const parts = [
        {
          inlineData: {
            mimeType: cleanMime,
            data: cleanBase64,
          },
        },
        {
          text: "Transcris fidèlement cet enregistrement vocal d'un étudiant (en français ou dans la langue parlée). Renvoie uniquement le texte exact prononcé, sans guillemets ni commentaire.",
        },
      ];

      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastErr: unknown = null;
      for (const model of ['gemini-3.5-transcribe', 'gemini-3.5-flash-lite']) {
        try {
          response = await ai.models.generateContent({
            model,
            contents: { parts },
          });
          if (response.text?.trim()) break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!response) {
        throw lastErr ?? new Error('Transcription indisponible');
      }

      const transcript = (response.text ?? '').trim();
      res.json({ transcript });
    } catch (error) {
      console.error('Error in /api/transcribe:', error);
      res.status(500).json({ error: formatGeminiError(error) });
    }
  });

  app.post('/api/flashcards/generate', async (req, res) => {
    try {
      const {
        sourceText,
        subject,
        title,
        level,
        count = 6,
        preferredTypes,
        attachment,
      } = req.body as {
        sourceText?: string;
        subject?: string;
        title?: string;
        level?: string;
        count?: number;
        preferredTypes?: string[];
        attachment?: IncomingAttachment;
      };

      const safeCount = Math.min(12, Math.max(3, Number(count) || 6));
      const allowedTypes =
        Array.isArray(preferredTypes) && preferredTypes.length > 0
          ? preferredTypes
          : [
              'qa',
              'qcm',
              'true_false',
              'ordering',
              'matching',
              'cloze',
              'code_formula',
            ];

      const parts: Part[] = [];
      if (attachment?.dataUrl) {
        const commaIdx = attachment.dataUrl.indexOf(',');
        if (commaIdx !== -1) {
          const base64Data = attachment.dataUrl.slice(commaIdx + 1);
          if (isTextLikeMime(attachment.mimeType, attachment.name)) {
            const decoded = Buffer.from(base64Data, 'base64').toString('utf-8');
            parts.push({
              text: `[Document source : ${attachment.name}]\n${decoded.slice(0, 35000)}`,
            });
          } else {
            parts.push({
              inlineData: {
                mimeType: attachment.mimeType || 'application/octet-stream',
                data: base64Data,
              },
            });
          }
        }
      }

      const instructionPrompt = `Génère un deck pédagogique de ${safeCount} flashcards en français pour un élève de niveau "${level || 'Lycée / Université'}" en "${subject || 'Général'}".
Titre suggéré : ${title || 'Révision active'}.
Types autorisés (varie intelligemment parmi ceux-ci) : ${allowedTypes.join(', ')}.

Règles strictes par type :
- "qa" : prompt = question claire ; answer = réponse précise.
- "qcm" : prompt = question ; choices = exactement 4 options distinctes ; correctChoiceIndex = index (0 à 3) de la bonne réponse ; answer = texte de la bonne réponse.
- "true_false" : prompt = affirmation précise ; isTrue = true ou false ; answer = justification courte.
- "ordering" : prompt = consigne de remise en ordre ; orderItems = liste de 3 à 5 étapes DANS LE BON ORDRE ; answer = résumé de l'ordre exact.
- "matching" : prompt = consigne d'association ; matchingPairs = 3 ou 4 paires { left, right } ; answer = résumé des paires.
- "cloze" : prompt = phrase à trous avec la réponse entourée de doubles accolades {{mot clé}} ; answer = le mot/expression manquant.
- "code_formula" : prompt = intitulé de la formule ou de l'algorithme ; answer = formule LaTeX (avec $$...$$) ou bloc de code ; codeLanguage = "latex" ou "python" ou "javascript".
Ajoute "trapHint" (piège classique d'examen à éviter) dès que c'est pertinent.

Contenu de cours / note source :
${(sourceText || `Notions clés essentielles de ${subject || 'culture générale'} (${title || 'chapitre'})`).slice(0, 20000)}`;

      parts.push({ text: instructionPrompt });

      const modelsToTry = isHydrogenOverloaded()
        ? ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']
        : ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];

      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastErr: unknown = null;
      for (const m of modelsToTry) {
        try {
          response = await ai.models.generateContent({
            model: m,
            contents: [{ role: 'user', parts }],
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  cards: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        type: { type: Type.STRING },
                        prompt: { type: Type.STRING },
                        answer: { type: Type.STRING },
                        choices: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                        correctChoiceIndex: { type: Type.NUMBER },
                        isTrue: { type: Type.BOOLEAN },
                        orderItems: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                        matchingPairs: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              left: { type: Type.STRING },
                              right: { type: Type.STRING },
                            },
                            required: ['left', 'right'],
                          },
                        },
                        codeLanguage: { type: Type.STRING },
                        trapHint: { type: Type.STRING },
                      },
                      required: ['type', 'prompt', 'answer'],
                    },
                  },
                },
                required: ['title', 'description', 'cards'],
              },
            },
          });
          break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!response) {
        throw lastErr ?? new Error('Génération IA indisponible');
      }

      const rawText = response.text ?? '{}';
      const parsed = JSON.parse(rawText) as {
        title?: string;
        description?: string;
        cards?: Array<Record<string, unknown>>;
      };

      const validTypes = new Set([
        'qa',
        'qcm',
        'true_false',
        'ordering',
        'matching',
        'cloze',
        'code_formula',
      ]);

      const now = Date.now();
      const normalizedCards = (parsed.cards ?? []).map((c, idx) => {
        const rawType = String(c.type ?? 'qa');
        const type = validTypes.has(rawType) ? rawType : 'qa';
        return {
          id: `card_${now}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          type,
          prompt: String(c.prompt ?? ''),
          answer: String(c.answer ?? ''),
          choices: Array.isArray(c.choices)
            ? c.choices.map((x) => String(x))
            : undefined,
          correctChoiceIndex:
            typeof c.correctChoiceIndex === 'number'
              ? c.correctChoiceIndex
              : undefined,
          isTrue: typeof c.isTrue === 'boolean' ? c.isTrue : undefined,
          orderItems: Array.isArray(c.orderItems)
            ? c.orderItems.map((x) => String(x))
            : undefined,
          matchingPairs: Array.isArray(c.matchingPairs)
            ? (c.matchingPairs as Array<{ left?: unknown; right?: unknown }>).map(
                (p) => ({
                  left: String(p.left ?? ''),
                  right: String(p.right ?? ''),
                })
              )
            : undefined,
          codeLanguage: c.codeLanguage ? String(c.codeLanguage) : undefined,
          trapHint: c.trapHint ? String(c.trapHint) : undefined,
          intervalDays: 0,
          easeFactor: 2.5,
          repetitions: 0,
          nextReviewAt: now,
        };
      });

      res.json({
        title: parsed.title || title || 'Nouveau deck IA',
        description:
          parsed.description ||
          `Deck généré par Nova AI pour ${subject || 'tes révisions'}.`,
        cards: normalizedCards,
      });
    } catch (error) {
      console.error('Error in /api/flashcards/generate:', error);
      res.status(500).json({ error: formatGeminiError(error) });
    }
  });

  app.post('/api/revision-sheet/generate', async (req, res) => {
    try {
      const {
        title,
        subject,
        level,
        detailLevel = 'complete',
        sourceText,
        attachment,
      } = req.body as {
        title?: string;
        subject?: string;
        level?: string;
        detailLevel?: 'express' | 'complete' | 'formulas';
        sourceText?: string;
        attachment?: IncomingAttachment;
      };

      const parts: Part[] = [];
      if (attachment?.dataUrl) {
        const commaIdx = attachment.dataUrl.indexOf(',');
        if (commaIdx !== -1) {
          const base64Data = attachment.dataUrl.slice(commaIdx + 1);
          if (isTextLikeMime(attachment.mimeType, attachment.name)) {
            const decoded = Buffer.from(base64Data, 'base64').toString('utf-8');
            parts.push({
              text: `[Cours / Document source : ${attachment.name}]\n${decoded.slice(0, 35000)}`,
            });
          } else {
            parts.push({
              inlineData: {
                mimeType: attachment.mimeType || 'application/octet-stream',
                data: base64Data,
              },
            });
          }
        }
      }

      const depthLabel =
        detailLevel === 'express'
          ? 'Synthèse express (recto-verso ultra-condensée, points vitaux uniquement)'
          : detailLevel === 'formulas'
            ? 'Formules, Théorèmes & Pièges d’examen (focus formules LaTeX, conditions d’application et erreurs fréquentes)'
            : 'Fiche de révision complète (structurée pour apprendre, comprendre et mémoriser durablement)';

      const sheetPrompt = `Rédige une fiche de révision pédagogique en français (Markdown propre + formules LaTeX $...$ et $$...$$) pour un étudiant de niveau "${level || 'Lycée / Université'}" en "${subject || 'Général'}".
Thème / Titre : ${title || 'Notions clés du chapitre'}
Format demandé : ${depthLabel}

Structure obligatoire avec titres Markdown nets :
1. ## Objectifs & Essentiel à retenir (3 à 4 points clés)
2. ## Définitions & Notions fondamentales
3. ## Formules, Dates ou Arguments clés (en LaTeX si scientifique, en repères datés/auteurs si littéraire/SHS)
4. ## Méthode & Exemple type résolu pas à pas
5. ## Pièges classiques à éviter le jour J
6. ## Auto-test express (3 mini-questions avec réponses courtes en dessous)

Notes / Contenu fourni par l'élève :
${(sourceText || `Construis une fiche de référence complète sur « ${title || subject || 'ce chapitre'} ».`).slice(0, 22000)}`;

      parts.push({ text: sheetPrompt });

      const modelsToTry = isHydrogenOverloaded()
        ? ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']
        : ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];

      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastErr: unknown = null;
      for (const m of modelsToTry) {
        try {
          response = await ai.models.generateContent({
            model: m,
            contents: [{ role: 'user', parts }],
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  content: { type: Type.STRING },
                },
                required: ['title', 'content'],
              },
            },
          });
          break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!response) {
        throw lastErr ?? new Error('Génération de fiche indisponible');
      }

      const parsed = JSON.parse(response.text ?? '{}') as {
        title?: string;
        content?: string;
      };

      res.json({
        title: parsed.title?.trim() || title?.trim() || 'Fiche de révision',
        content: parsed.content?.trim() || '',
      });
    } catch (error) {
      console.error('Error in /api/revision-sheet/generate:', error);
      res.status(500).json({ error: formatGeminiError(error) });
    }
  });

function withFirstChunkTimeout<T>(
  asyncIterable: AsyncIterable<T>,
  timeoutMs: number
): AsyncIterable<T> {
  return {
    [Symbol.asyncIterator]() {
      const iterator = asyncIterable[Symbol.asyncIterator]();
      let firstChunkReceived = false;

      return {
        async next() {
          if (firstChunkReceived) {
            return iterator.next();
          }

          let timer: NodeJS.Timeout | null = null;
          const timeoutPromise = new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              reject(new Error(`Timeout: No response chunk received within ${timeoutMs}ms`));
            }, timeoutMs);
          });

          try {
            const result = await Promise.race([iterator.next(), timeoutPromise]);
            firstChunkReceived = true;
            return result;
          } finally {
            if (timer) clearTimeout(timer);
          }
        },
        return() {
          return iterator.return
            ? iterator.return()
            : Promise.resolve({ done: true as const, value: undefined });
        },
        throw(e) {
          return iterator.throw ? iterator.throw(e) : Promise.reject(e);
        },
      };
    },
  };
}

function timeoutRace<T>(promise: Promise<T>, ms: number, name: string): Promise<T> {
  let timer: NodeJS.Timeout | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${name} connection timed out after ${ms}ms`));
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

  app.post('/api/chat', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const {
        messages,
        modelMode,
        activeArtifact,
        subject,
        studentProfile,
        studyTool,
        workspaceContext,
      } = req.body as {
        messages?: IncomingMessage[];
        modelMode?: string;
        activeArtifact?: { id: string; title: string; kind: string; content: string } | null;
        subject?: string;
        studentProfile?: IncomingProfile;
        studyTool?: string;
        workspaceContext?: IncomingWorkspaceContext | null;
      };

      if (!messages || !Array.isArray(messages) || messages.length === 0) {
        sendEvent({ type: 'error', message: 'Aucun message fourni.' });
        res.end();
        return;
      }

      const rawContents: Content[] = messages
        .filter((msg) => !(msg.role === 'assistant' && (!msg.content?.trim() || msg.isError)))
        .map((msg) => ({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: buildPartsFromMessage(msg),
        }));

      const sanitizeContents = (raw: Content[]): Content[] => {
        const result: Content[] = [];
        for (const c of raw) {
          if (!c.parts || c.parts.length === 0) continue;
          if (result.length === 0) {
            if (c.role === 'user') {
              result.push(c);
            }
            continue;
          }
          const last = result[result.length - 1];
          if (last.role === c.role) {
            last.parts = [...(last.parts ?? []), ...(c.parts ?? [])];
          } else {
            result.push(c);
          }
        }
        return result.length > 0 ? result : raw;
      };

      const contents = sanitizeContents(rawContents);

      const {
        primaryModel,
        fallbackModel,
        primaryThinkingConfig,
        fallbackThinkingConfig,
      } = getModelConfig(modelMode);

      const lastUserText = messages[messages.length - 1]?.content ?? '';
      const hasUrl = /https?:\/\/\S+/i.test(lastUserText);

      const baseTools: Array<Record<string, unknown>> = [
        {
          functionDeclarations: [
            createArtifactDeclaration,
            updateArtifactDeclaration,
            createStudyTaskDeclaration,
          ],
        },
      ];
      if (hasUrl) {
        baseTools.unshift({ urlContext: {} });
      }

      const baseSystemPrompt =
        NOVA_SYSTEM_INSTRUCTION +
        buildContextPrompt(
          subject,
          studentProfile,
          studyTool,
          activeArtifact,
          workspaceContext
        );

      const collectedSources: Array<{ title: string; uri: string }> = [];

      const processStreamTurn = async (turnContents: Content[]) => {
        const candidates: Array<{
          model: string;
          thinkingConfig?: Record<string, unknown>;
          tools: Array<Record<string, unknown>>;
        }> = [];

        candidates.push({
          model: primaryModel,
          thinkingConfig: primaryThinkingConfig,
          tools: baseTools,
        });
        if (primaryModel !== fallbackModel) {
          candidates.push({
            model: fallbackModel,
            thinkingConfig: fallbackThinkingConfig,
            tools: baseTools,
          });
        }

        let streamSucceeded = false;
        let lastError: unknown = null;

        for (const candidate of candidates) {
          let chunksSentToClient = 0;
          const modelParts: Part[] = [];
          const pendingFunctionCalls: Array<{
            name?: string;
            args?: Record<string, unknown>;
            id?: string;
          }> = [];

          try {
            const connectTimeoutMs = candidate.model === 'gemini-4-hydrogen' ? 8000 : 25000;
            const rawStream = await timeoutRace(
              ai.models.generateContentStream({
                model: candidate.model,
                contents: turnContents,
                config: {
                  systemInstruction: baseSystemPrompt,
                  thinkingConfig: candidate.thinkingConfig,
                  tools: candidate.tools,
                },
              }),
              connectTimeoutMs,
              candidate.model
            );

            // Enforce a strict first-chunk timeout (8s for hydrogen, 25s for flash-lite)
            const firstChunkLimit = candidate.model === 'gemini-4-hydrogen' ? 8000 : 25000;
            const stream = withFirstChunkTimeout(rawStream, firstChunkLimit);

            for await (const chunk of stream) {
              chunksSentToClient++;

              const candidatesList = chunk.candidates;
              const groundingChunks =
                candidatesList?.[0]?.groundingMetadata?.groundingChunks;
              if (Array.isArray(groundingChunks)) {
                for (const gChunk of groundingChunks) {
                  if (gChunk.web?.uri) {
                    if (!collectedSources.some((s) => s.uri === gChunk.web?.uri)) {
                      collectedSources.push({
                        title: gChunk.web.title || gChunk.web.uri,
                        uri: gChunk.web.uri,
                      });
                    }
                  }
                }
              }

              if (candidatesList && candidatesList[0]?.content?.parts) {
                for (const part of candidatesList[0].content.parts) {
                  modelParts.push(part);

                  if (part.functionCall) {
                    pendingFunctionCalls.push({
                      name: part.functionCall.name,
                      args: (part.functionCall.args ?? {}) as Record<string, unknown>,
                      id: part.functionCall.id,
                    });
                    continue;
                  }

                  if (typeof part.text === 'string' && part.text.length > 0) {
                    if ((part as { thought?: boolean }).thought) {
                      sendEvent({ type: 'thought', text: part.text });
                    } else {
                      sendEvent({ type: 'text', text: part.text });
                    }
                  }
                }
              } else if (typeof chunk.text === 'string' && chunk.text.length > 0) {
                sendEvent({ type: 'text', text: chunk.text });
              }
            }

            streamSucceeded = true;
            if (candidate.model === 'gemini-4-hydrogen') {
              markHydrogenHealthy();
            }

            if (pendingFunctionCalls.length > 0) {
              const functionResponses: Part[] = [];
              for (const call of pendingFunctionCalls) {
                if (call.name === 'createArtifact') {
                  const rawKind = String(call.args?.kind ?? 'text');
                  const kind =
                    rawKind === 'code' || rawKind === 'sheet' ? rawKind : 'text';
                  const artifactId = `art_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
                  const artifact = {
                    id: artifactId,
                    title: String(call.args?.title ?? 'Document Nova AI'),
                    kind,
                    content: String(call.args?.content ?? ''),
                    language: call.args?.language ? String(call.args.language) : undefined,
                  };

                  sendEvent({ type: 'artifact', action: 'create', artifact });

                  functionResponses.push({
                    functionResponse: {
                      name: call.name,
                      id: call.id,
                      response: {
                        status: 'created',
                        artifactId,
                        title: artifact.title,
                        kind: artifact.kind,
                      },
                    },
                  });
                } else if (call.name === 'updateArtifact') {
                  const targetId = String(
                    call.args?.artifactId ?? activeArtifact?.id ?? `art_${Date.now()}`
                  );
                  const artifact = {
                    id: targetId,
                    title: call.args?.title
                      ? String(call.args.title)
                      : activeArtifact?.title ?? 'Document mis à jour',
                    kind:
                      activeArtifact?.kind === 'code' || activeArtifact?.kind === 'sheet'
                        ? activeArtifact.kind
                        : 'text',
                    content: String(call.args?.content ?? ''),
                  };

                  sendEvent({ type: 'artifact', action: 'update', artifact });

                  functionResponses.push({
                    functionResponse: {
                      name: call.name,
                      id: call.id,
                      response: {
                        status: 'updated',
                        artifactId: targetId,
                      },
                    },
                  });
                } else if (call.name === 'createStudyTask') {
                  const rawPriority = String(call.args?.priority ?? 'medium');
                  const priority =
                    rawPriority === 'high' || rawPriority === 'low'
                      ? rawPriority
                      : 'medium';
                  const rawSubtasks = Array.isArray(call.args?.subtasks)
                    ? call.args.subtasks.map((s) => String(s).trim()).filter(Boolean)
                    : [];
                  const now = Date.now();
                  const defaultDue = new Date(now + 2 * 86_400_000)
                    .toISOString()
                    .slice(0, 16);
                  const task = {
                    id: `task_${now}_${Math.random().toString(36).slice(2, 6)}`,
                    title: String(call.args?.title ?? 'Révision programmée'),
                    subject: String(call.args?.subject ?? subject ?? 'Général'),
                    priority,
                    status: 'todo' as const,
                    dueDate: call.args?.dueDate
                      ? String(call.args.dueDate)
                      : defaultDue,
                    notes: call.args?.notes
                      ? String(call.args.notes)
                      : 'Programmé par Nova AI',
                    subtasks: rawSubtasks.map((title, idx) => ({
                      id: `sub_${now}_${idx}`,
                      title,
                      done: false,
                    })),
                  };

                  sendEvent({ type: 'task_created', task });

                  functionResponses.push({
                    functionResponse: {
                      name: call.name,
                      id: call.id,
                      response: {
                        status: 'created',
                        taskId: task.id,
                        title: task.title,
                        subject: task.subject,
                      },
                    },
                  });
                }
              }

              if (functionResponses.length > 0) {
                const nextContents: Content[] = [
                  ...turnContents,
                  { role: 'model', parts: modelParts },
                  { role: 'user', parts: functionResponses },
                ];
                await processStreamTurn(nextContents);
              }
            }

            break; // Succeeded! Break candidate loop
          } catch (err) {
            lastError = err;
            if (chunksSentToClient > 0) {
              console.warn(
                `[Stream Interrupted] Model ${candidate.model} mid-stream:`,
                (err as { status?: number; message?: string })?.status || (err as Error)?.message
              );
            }

            if (candidate.model === 'gemini-4-hydrogen') {
              const errStr = String(err).toLowerCase();
              if (
                errStr.includes('503') ||
                errStr.includes('unavailable') ||
                errStr.includes('demand') ||
                errStr.includes('overload') ||
                errStr.includes('429') ||
                errStr.includes('timeout')
              ) {
                markHydrogenOverloaded();
              }
            }

            // If any chunks were already sent to client, we can't switch models mid-flight
            if (chunksSentToClient > 0) {
              throw err;
            }
            // Otherwise, loop automatically falls over to the next candidate!
          }
        }

        if (!streamSucceeded) {
          throw lastError;
        }
      };

      await processStreamTurn(contents);
      if (collectedSources.length > 0) {
        sendEvent({ type: 'sources', sources: collectedSources });
      }
      sendEvent({ type: 'done' });
      res.end();
    } catch (error) {
      console.error('Error in /api/chat:', error);
      sendEvent({ type: 'error', message: formatGeminiError(error) });
      res.end();
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`XELUP server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
