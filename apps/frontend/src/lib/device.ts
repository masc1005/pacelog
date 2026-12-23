export interface DynamicIslandDetectionInput {
  userAgent: string;
  isStandalone: boolean;
  safeAreaTopPx: number;
  screenWidth: number;
  screenHeight: number;
}

/**
 * Detecta iPhones com Dynamic Island rodando em modo PWA standalone (tela cheia),
 * onde a pílula de ranking pode se conectar fisicamente à Dynamic Island.
 *
 * Critérios:
 * - Dispositivo iPhone em modo standalone (`navigator.standalone` ou `display-mode: standalone`)
 * - `safe-area-inset-top >= 54px` (Dynamic Island reporta 59px/62px; notch antigo reporta 44–50px)
 *   OU viewport física dos modelos Dynamic Island (393x852, 402x874, 430x932, 440x956+)
 */
export function isDynamicIslandIphone(input: DynamicIslandDetectionInput): boolean {
  const { userAgent, isStandalone, safeAreaTopPx, screenWidth, screenHeight } = input;
  if (!isStandalone) return false;
  if (!/iPhone/i.test(userAgent)) return false;

  if (Number.isFinite(safeAreaTopPx) && safeAreaTopPx >= 54) {
    return true;
  }

  const minDim = Math.min(screenWidth, screenHeight);
  const maxDim = Math.max(screenWidth, screenHeight);
  // Modelos com notch (X/11/12/13/14) têm maxDim <= 844 (ou 428x926 no 12/13/14 Pro Max com safeArea 47px).
  // Só usamos fallback de tela quando safeAreaTopPx ainda não foi mensurado (0).
  if (safeAreaTopPx === 0 && minDim >= 393 && maxDim >= 852) {
    return true;
  }

  return false;
}

export function measureSafeAreaInsetTopPx(): number {
  if (typeof document === 'undefined' || typeof window === 'undefined' || !document.body) {
    return 0;
  }
  try {
    const probe = document.createElement('div');
    probe.style.position = 'fixed';
    probe.style.top = '0';
    probe.style.left = '0';
    probe.style.width = '0';
    probe.style.height = '0';
    probe.style.paddingTop = 'env(safe-area-inset-top, 0px)';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    document.body.appendChild(probe);
    const computed = window.getComputedStyle(probe).paddingTop;
    document.body.removeChild(probe);
    const parsed = Number.parseFloat(computed);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function detectDynamicIslandIphoneRuntime(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const nav = navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    nav.standalone === true ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches);

  return isDynamicIslandIphone({
    userAgent: navigator.userAgent || '',
    isStandalone,
    safeAreaTopPx: measureSafeAreaInsetTopPx(),
    screenWidth: window.screen?.width ?? window.innerWidth ?? 0,
    screenHeight: window.screen?.height ?? window.innerHeight ?? 0,
  });
}
