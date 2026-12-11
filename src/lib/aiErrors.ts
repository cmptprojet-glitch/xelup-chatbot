export type AiInterruptionType =
  | 'overload'
  | 'rate_limit'
  | 'network'
  | 'timeout'
  | 'safety'
  | 'payload'
  | 'auth'
  | 'server';

export interface AiInterruptionDetails {
  title: string;
  badge: string;
  reason: string;
  type: AiInterruptionType;
  isOverloaded?: boolean;
}

/**
 * Transforms any raw error or API exception into an ultra-concise,
 * situation-adapted indication (short sentence, clear badge).
 */
export function parseAiInterruption(raw: unknown): AiInterruptionDetails {
  const str =
    typeof raw === 'string'
      ? raw
      : raw instanceof Error
        ? raw.message
        : raw && typeof raw === 'object' && 'message' in raw
          ? String((raw as { message?: unknown }).message ?? '')
          : String(raw ?? '');

  const lower = str.toLowerCase();

  // 1. Modèle surchargé / Haute affluence
  if (
    lower.includes('unavailable') ||
    lower.includes('surchargé') ||
    lower.includes('503') ||
    lower.includes('overload') ||
    lower.includes('high demand') ||
    lower.includes('service unavailable') ||
    lower.includes('backend error')
  ) {
    return {
      title: 'Réponse interrompue',
      badge: 'Modèle surchargé',
      reason: 'Forte affluence de requêtes. Réessayez dans un instant.',
      type: 'overload',
      isOverloaded: true,
    };
  }

  // 2. Limite de requêtes / Quota temporaire
  if (
    lower.includes('resource_exhausted') ||
    lower.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('quota') ||
    lower.includes('too many requests') ||
    lower.includes('saturé')
  ) {
    return {
      title: 'Réponse interrompue',
      badge: 'Limite atteinte',
      reason: 'Trop de requêtes récentes. Patientez quelques secondes.',
      type: 'rate_limit',
      isOverloaded: true,
    };
  }

  // 3. Réseau / Connexion perdue / Déconnexion
  if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('econnreset') ||
    lower.includes('connection closed') ||
    lower.includes('err_connection') ||
    lower.includes('hors ligne') ||
    lower.includes('coupure')
  ) {
    return {
      title: 'Réponse interrompue',
      badge: 'Connexion perdue',
      reason: 'Liaison interrompue en cours de route. Vérifiez votre réseau.',
      type: 'network',
    };
  }

  // 4. Délai dépassé / Timeout
  if (
    lower.includes('timeout') ||
    lower.includes('deadline_exceeded') ||
    lower.includes('etimedout') ||
    lower.includes('esockettimedout') ||
    lower.includes('délai') ||
    lower.includes('expiré')
  ) {
    return {
      title: 'Réponse interrompue',
      badge: 'Délai dépassé',
      reason: 'La génération a pris trop de temps. Essayez de relancer.',
      type: 'timeout',
    };
  }

  // 5. Filtre de sécurité / Modération déontologique
  if (
    lower.includes('safety') ||
    lower.includes('blocked') ||
    lower.includes('harm_category') ||
    lower.includes('modération') ||
    lower.includes('déontologie') ||
    lower.includes('filtre')
  ) {
    return {
      title: 'Réponse interrompue',
      badge: 'Contenu restreint',
      reason: 'Demande bloquée par les filtres de sécurité ou de conformité.',
      type: 'safety',
    };
  }

  // 6. Fichier ou prompt trop volumineux
  if (
    lower.includes('too large') ||
    lower.includes('413') ||
    lower.includes('entity too large') ||
    lower.includes('context length') ||
    lower.includes('max tokens') ||
    lower.includes('volumineux') ||
    lower.includes('trop long')
  ) {
    return {
      title: 'Réponse interrompue',
      badge: 'Contenu trop lourd',
      reason: 'Le document ou le message dépasse la capacité maximale.',
      type: 'payload',
    };
  }

  // 7. Accès / Clé / Session expirée
  if (
    lower.includes('api_key') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated') ||
    lower.includes('403') ||
    lower.includes('401')
  ) {
    return {
      title: 'Réponse interrompue',
      badge: 'Accès restreint',
      reason: 'Autorisation non reconnue ou service momentanément restreint.',
      type: 'auth',
    };
  }

  // 8. Message propre et concis déjà formaté (moins de 100 caractères)
  if (
    str.length > 5 &&
    str.length <= 100 &&
    !str.toLowerCase().startsWith('error') &&
    !str.includes('{') &&
    !str.includes('[')
  ) {
    return {
      title: 'Réponse interrompue',
      badge: 'Information',
      reason: str,
      type: 'server',
    };
  }

  // 9. Perturbation serveur par défaut
  return {
    title: 'Réponse interrompue',
    badge: 'Erreur technique',
    reason: 'Perturbation temporaire du serveur. Veuillez réessayer.',
    type: 'server',
  };
}
