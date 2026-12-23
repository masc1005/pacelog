import { describe, expect, it } from 'vitest';
import { isDynamicIslandIphone } from './device';

describe('isDynamicIslandIphone — detecção de iPhone com Dynamic Island em PWA', () => {
  const iphoneUA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';

  it('retorna true para iPhone com Dynamic Island (safe-area >= 54px) em modo standalone', () => {
    expect(
      isDynamicIslandIphone({
        userAgent: iphoneUA,
        isStandalone: true,
        safeAreaTopPx: 59,
        screenWidth: 393,
        screenHeight: 852,
      })
    ).toBe(true);

    expect(
      isDynamicIslandIphone({
        userAgent: iphoneUA,
        isStandalone: true,
        safeAreaTopPx: 62,
        screenWidth: 440,
        screenHeight: 956,
      })
    ).toBe(true);
  });

  it('retorna false para iPhone com notch antigo (safe-area 47px), Safari browser, Android e Desktop', () => {
    // iPhone 13/14 notch (47px)
    expect(
      isDynamicIslandIphone({
        userAgent: iphoneUA,
        isStandalone: true,
        safeAreaTopPx: 47,
        screenWidth: 390,
        screenHeight: 844,
      })
    ).toBe(false);

    // iPhone 15 Pro no Safari browser (não standalone)
    expect(
      isDynamicIslandIphone({
        userAgent: iphoneUA,
        isStandalone: false,
        safeAreaTopPx: 59,
        screenWidth: 393,
        screenHeight: 852,
      })
    ).toBe(false);

    // Android
    expect(
      isDynamicIslandIphone({
        userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36',
        isStandalone: true,
        safeAreaTopPx: 60,
        screenWidth: 412,
        screenHeight: 915,
      })
    ).toBe(false);

    // Desktop
    expect(
      isDynamicIslandIphone({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36',
        isStandalone: false,
        safeAreaTopPx: 0,
        screenWidth: 1440,
        screenHeight: 900,
      })
    ).toBe(false);
  });
});
