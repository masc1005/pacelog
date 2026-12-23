const READINESS_AUTO_OPEN_PREFIX = 'pacelog:readiness-auto-opened:';
export const READINESS_AUTO_OPEN_START_HOUR = 6;
export const READINESS_AUTO_OPEN_END_HOUR = 22; // exclusivo -> janela 06:00 até 21:59

export function getLocalDateKey(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getReadinessAutoPromptStorageKey(userId: string, dateKey: string): string {
  return `${READINESS_AUTO_OPEN_PREFIX}${userId}:${dateKey}`;
}

export function hasAutoOpenedDailyReadinessToday(
  userId: string,
  now: Date = new Date()
): boolean {
  try {
    if (!userId || typeof localStorage === 'undefined') return false;
    const key = getReadinessAutoPromptStorageKey(userId, getLocalDateKey(now));
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function markDailyReadinessAutoOpened(userId: string, now: Date = new Date()): void {
  try {
    if (!userId || typeof localStorage === 'undefined') return;
    const todayKey = getReadinessAutoPromptStorageKey(userId, getLocalDateKey(now));
    const userPrefix = `${READINESS_AUTO_OPEN_PREFIX}${userId}:`;

    // Remove chaves antigas de dias anteriores para evitar acúmulo no localStorage
    if (typeof localStorage.length === 'number' && typeof localStorage.key === 'function') {
      const staleKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(userPrefix) && k !== todayKey) {
          staleKeys.push(k);
        }
      }
      for (const k of staleKeys) {
        localStorage.removeItem(k);
      }
    }

    localStorage.setItem(todayKey, '1');
  } catch {
    // Ignora falha de storage
  }
}

/**
 * Decide se o modal de Check-in de Prontidão deve abrir automaticamente:
 * - Usuário autenticado
 * - Ainda não preencheu a prontidão de hoje
 * - Horário local dentro da janela 06:00–21:59
 * - Primeira vez no dia (ainda não abriu automaticamente hoje para este usuário)
 * - Não interrompe treino ativo ou revisão pós-treino
 */
export function shouldAutoOpenDailyReadiness(params: {
  userId: string | null | undefined;
  hasTodayReadiness: boolean;
  pathname?: string;
  now?: Date;
}): boolean {
  const { userId, hasTodayReadiness, pathname = '/', now = new Date() } = params;
  if (!userId) return false;
  if (hasTodayReadiness) return false;

  const hour = now.getHours();
  if (hour < READINESS_AUTO_OPEN_START_HOUR || hour >= READINESS_AUTO_OPEN_END_HOUR) {
    return false;
  }

  if (
    pathname.startsWith('/strength/active') ||
    pathname.startsWith('/strength/review')
  ) {
    return false;
  }

  if (hasAutoOpenedDailyReadinessToday(userId, now)) {
    return false;
  }

  return true;
}
