import React from 'react';
import { clsx } from 'clsx';
import type { RankUniverse } from '@pacelog/shared';

export interface RankArchetypeEmblemProps {
  universe: RankUniverse;
  level: number;
  accentColor: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  locked?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<RankArchetypeEmblemProps['size']>, string> = {
  xs: 'w-4 h-4',
  sm: 'w-7 h-7',
  md: 'w-10 h-10',
  lg: 'w-14 h-14',
  xl: 'w-20 h-20',
};

/**
 * Emblemas vetoriais SVG originais para todos os 18 universos do catálogo Multiverso
 * e 5 Eras de poder (Nv. 1 → 50) + Ascensão Infinita (Nv. 51+ / ★1+).
 */
export const RankArchetypeEmblem: React.FC<RankArchetypeEmblemProps> = ({
  universe,
  level,
  accentColor,
  size = 'md',
  locked = false,
  className,
}) => {
  const stroke = locked ? '#4B5563' : accentColor;
  const isEra2Hex = level >= 11 && level <= 20;
  const isEra3Orbit = level >= 21 && level <= 30;
  const isGoldPlus = !locked && level >= 31;
  const isDivinePlus = !locked && level >= 41;
  const isUltraOrAscension = !locked && level >= 50;
  const isAscension = !locked && level > 50;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={clsx('shrink-0 select-none', SIZE_CLASSES[size], className)}
    >
      {/* ==========================================
          1. MOLDURA DE PODER & TELEMETRIA (5 ERAS + ASCENSÃO)
      ========================================== */}
      <circle
        cx="32"
        cy="32"
        r="29"
        stroke={stroke}
        strokeOpacity={locked ? 0.24 : isDivinePlus ? 0.58 : 0.28}
        strokeWidth={isDivinePlus ? '1.6' : '1.2'}
        strokeDasharray={level <= 5 ? '4 4' : undefined}
      />

      {/* Ticks cardeais de precisão */}
      <path
        d="M32 2.5V6.5M32 57.5V61.5M2.5 32H6.5M57.5 32H61.5"
        stroke={stroke}
        strokeOpacity={locked ? 0.28 : 0.55}
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Era 2 (Nv. 11–20): Escudo hexagonal tático */}
      {isEra2Hex && (
        <polygon
          points="32,8 52,19.5 52,44.5 32,56 12,44.5 12,19.5"
          stroke={stroke}
          strokeOpacity={locked ? 0.2 : 0.34}
          strokeWidth="1.2"
        />
      )}

      {/* Era 3 (Nv. 21–30): Anel orbital duplo de alta energia */}
      {isEra3Orbit && (
        <circle
          cx="32"
          cy="32"
          r="24.5"
          stroke={stroke}
          strokeOpacity={locked ? 0.2 : 0.36}
          strokeWidth="1.2"
          strokeDasharray="8 4"
        />
      )}

      {/* Era 4+ (Nv. 31+): Halo radiante */}
      {isGoldPlus && (
        <g stroke={stroke} strokeLinecap="round">
          <path
            d="M12 12L15.5 15.5M52 12L48.5 15.5M12 52L15.5 48.5M52 52L48.5 48.5"
            strokeWidth="1.6"
            strokeOpacity="0.65"
          />
          <polygon
            points="32,7 49.5,14.5 57,32 49.5,49.5 32,57 14.5,49.5 7,32 14.5,14.5"
            strokeWidth="1.2"
            strokeOpacity="0.32"
          />
        </g>
      )}

      {/* Era 5+ (Nv. 41+): Aura Divina */}
      {isDivinePlus && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M8 27C4 21 7 13 14 11M56 27C60 21 57 13 50 11"
            strokeWidth="1.7"
            strokeOpacity="0.75"
          />
          <circle cx="32" cy="32" r="26" strokeWidth="1" strokeOpacity="0.4" strokeDasharray="3 3" />
        </g>
      )}

      {/* Nv. 50+ (Instinto Superior & Ascensão Infinita): Coroa Orbital Cósmica */}
      {isUltraOrAscension && (
        <g stroke={stroke}>
          <ellipse
            cx="32"
            cy="32"
            rx="27"
            ry="11"
            transform="rotate(-28 32 32)"
            strokeWidth="1.3"
            strokeOpacity="0.58"
          />
          <ellipse
            cx="32"
            cy="32"
            rx="27"
            ry="11"
            transform="rotate(28 32 32)"
            strokeWidth="1.3"
            strokeOpacity="0.58"
          />
          <circle cx="32" cy="5.5" r={isAscension ? '2.6' : '2'} fill={stroke} />
          {isAscension && (
            <>
              <circle cx="9" cy="18" r="1.7" fill={stroke} />
              <circle cx="55" cy="18" r="1.7" fill={stroke} />
            </>
          )}
        </g>
      )}

      {/* ==========================================
          2. NÚCLEO ICÔNICO POR UNIVERSO (18 UNIVERSOS)
      ========================================== */}

      {/* BASE — Retícula Scouter & Pulso Biométrico */}
      {universe === 'base' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <rect
            x="16"
            y="20"
            width="32"
            height="24"
            rx="5"
            strokeWidth="1.7"
            fill={stroke}
            fillOpacity={locked ? 0.04 : 0.09}
          />
          <path d="M20 33H26L29 26L33 38L36.5 30L39 33H44" strokeWidth="2" />
          <circle cx="22" cy="25" r="1.3" fill={stroke} />
        </g>
      )}

      {/* ATTACK ON TITAN — Escudo das Muralhas & Lâminas ODM */}
      {universe === 'aot' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M20 16H44V31C44 40.5 32 48.5 32 48.5C32 48.5 20 40.5 20 31V16Z"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.12}
            strokeWidth="1.7"
          />
          <path d="M16 45L46 15M48 45L18 15" strokeWidth="2.1" />
          {level >= 19 ? (
            <path d="M32 18L28 29H35L30 43" strokeWidth="2.2" />
          ) : (
            <path d="M25 27L32 22L39 27M26 32L32 28L38 32" strokeWidth="1.6" />
          )}
        </g>
      )}

      {/* NARUTO — Kunai Shinobi, Espiral de Chakra & Gudoudamas */}
      {universe === 'naruto' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M32 12L41 28L32 44L23 28L32 12Z"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.14}
            strokeWidth="1.8"
          />
          <path
            d="M32 28C32 25.8 34.2 24.5 36 26C38 27.8 37.2 31.5 34 32.8C29.8 34.4 25.8 31 26.5 26.2C27.2 21.5 32.5 19.2 37.5 21.2"
            strokeWidth="1.8"
          />
          <circle cx="32" cy="48" r="2.6" strokeWidth="1.7" />
          {level >= 32 && !locked && (
            <>
              <circle cx="17" cy="24" r="2" fill={stroke} />
              <circle cx="47" cy="24" r="2" fill={stroke} />
              <circle cx="32" cy="10" r="1.8" fill={stroke} />
            </>
          )}
        </g>
      )}

      {/* CAVALEIROS DO ZODÍACO — Constelação do Cosmo */}
      {universe === 'saint_seiya' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M32 13L35.8 26.2L49 30L35.8 33.8L32 47L28.2 33.8L15 30L28.2 26.2L32 13Z"
            fill={stroke}
            fillOpacity={locked ? 0.06 : 0.18}
            strokeWidth="1.7"
          />
          <path
            d="M19 19L32 13L45 19L41 42L23 42L19 19Z"
            strokeWidth="1.2"
            strokeOpacity={locked ? 0.3 : 0.6}
          />
          <circle cx="19" cy="19" r="1.8" fill={stroke} />
          <circle cx="45" cy="19" r="1.8" fill={stroke} />
          <circle cx="23" cy="42" r="1.8" fill={stroke} />
          <circle cx="41" cy="42" r="1.8" fill={stroke} />
          <circle cx="32" cy="30" r="2.5" fill={stroke} />
        </g>
      )}

      {/* DRAGON BALL — Aura de Ki Ascendente & Esfera Estelar */}
      {universe === 'dragon_ball' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M32 10L39 23L48 18L44 33C44 41 38.8 47 32 49C25.2 47 20 41 20 33L16 18L25 23L32 10Z"
            fill={stroke}
            fillOpacity={locked ? 0.06 : isUltraOrAscension ? 0.26 : 0.16}
            strokeWidth="1.8"
          />
          <circle
            cx="32"
            cy="34"
            r="8.5"
            fill={stroke}
            fillOpacity={locked ? 0.08 : 0.22}
            strokeWidth="1.6"
          />
          <path
            d="M32 28.8L33.4 32.3L37.2 32.6L34.3 35L35.2 38.6L32 36.7L28.8 38.6L29.7 35L26.8 32.6L30.6 32.3L32 28.8Z"
            fill={stroke}
            stroke="none"
          />
          {level >= 40 && !locked && (
            <path d="M13 30L17 26L15 22M51 30L47 26L49 22" strokeWidth="1.7" />
          )}
        </g>
      )}

      {/* AVATAR — Seta Elemental & Lótus dos 4 Elementos */}
      {universe === 'avatar' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <circle
            cx="32"
            cy="32"
            r="15"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.13}
            strokeWidth="1.7"
          />
          <path d="M32 15V37M24 29L32 38L40 29" strokeWidth="2.1" />
          <circle cx="32" cy="44" r="2" fill={stroke} />
          <circle cx="20" cy="24" r="1.5" fill={stroke} />
          <circle cx="44" cy="24" r="1.5" fill={stroke} />
        </g>
      )}

      {/* BAKI — Silhueta Demon Back / Garra de Arena */}
      {universe === 'baki' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M19 18L32 13L45 18L42 44L32 50L22 44L19 18Z"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.14}
            strokeWidth="1.8"
          />
          <path d="M24 25L29 29M40 25L35 29" strokeWidth="2" />
          <path d="M25 38C28 34 36 34 39 38" strokeWidth="2" />
          <path d="M32 17V25" strokeWidth="1.6" />
        </g>
      )}

      {/* HAJIME NO IPPO — Luva de Boxe & Arco Dempsey Roll */}
      {universe === 'ippo' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M16 25C22 15 42 15 48 25"
            strokeWidth="1.7"
            strokeDasharray="3 2"
          />
          <rect
            x="21"
            y="22"
            width="22"
            height="19"
            rx="7"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.15}
            strokeWidth="1.8"
          />
          <path d="M24 41H40V47H24V41Z" strokeWidth="1.7" />
          <path d="M21 31H34" strokeWidth="1.7" />
        </g>
      )}

      {/* SOLO LEVELING — Adaga Dupla do Monarca & Portal Sombrio */}
      {universe === 'solo_leveling' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <polygon
            points="32,12 45,32 32,52 19,32"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.15}
            strokeWidth="1.7"
          />
          <path d="M32 16V48M25 27L32 21L39 27M27 40H37" strokeWidth="1.9" />
        </g>
      )}

      {/* ONE-PUNCH MAN — Punho de Impacto & Ondas de Choque */}
      {universe === 'opm' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <circle
            cx="32"
            cy="32"
            r="12"
            fill={stroke}
            fillOpacity={locked ? 0.06 : 0.16}
            strokeWidth="1.9"
          />
          <path d="M26 29H38M26 34H38M29 29V38M35 29V38" strokeWidth="1.7" />
          <path d="M16 20L20 23M48 20L44 23M16 44L20 41M48 44L44 41" strokeWidth="1.8" />
        </g>
      )}

      {/* DEMON SLAYER — Guarda Tsuba Nichirin & Arco Solar/Respiração */}
      {universe === 'demon_slayer' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <circle
            cx="32"
            cy="32"
            r="14"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.14}
            strokeWidth="1.8"
          />
          <path d="M32 14V50M18 32H46M22 22L42 42M42 22L22 42" strokeWidth="1.6" />
          <circle cx="32" cy="32" r="4.5" fill="#070B11" stroke={stroke} strokeWidth="1.7" />
        </g>
      )}

      {/* ONE PIECE — Bússola Log Pose & Coroa do Novo Mundo */}
      {universe === 'one_piece' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <circle
            cx="32"
            cy="33"
            r="13.5"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.14}
            strokeWidth="1.8"
          />
          <path d="M20 26H44" strokeWidth="1.9" />
          <path d="M32 16V49M17 33H47" strokeWidth="1.5" />
          <circle cx="32" cy="33" r="3" fill={stroke} />
        </g>
      )}

      {/* JUJUTSU KAISEN — Selo de Expansão de Domínio & Fulgor Negro */}
      {universe === 'jjk' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <circle
            cx="32"
            cy="32"
            r="14"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.14}
            strokeWidth="1.7"
          />
          <path d="M32 15L36 28L49 32L36 36L32 49L28 36L15 32L28 28L32 15Z" strokeWidth="1.7" />
          <circle cx="32" cy="32" r="3.5" strokeWidth="1.7" />
        </g>
      )}

      {/* HUNTER X HUNTER — Emblema Duplo Hunter / Aura de Nen */}
      {universe === 'hxh' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <polygon
            points="32,14 47,32 32,50 17,32"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.14}
            strokeWidth="1.8"
          />
          <circle cx="32" cy="32" r="6" strokeWidth="1.8" />
          <path d="M17 32H26M38 32H47" strokeWidth="1.7" />
        </g>
      )}

      {/* BLEACH — Lâmina Zanpakutou Cruzada & Crescente Espiritual */}
      {universe === 'bleach' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M38 15C27 18 23 31 29 42C33 48 41 49 46 46C38 46 32 39 33 30C34 23 38 18 44 17"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.16}
            strokeWidth="1.8"
          />
          <path d="M18 46L45 19M40 18L46 24" strokeWidth="2" />
        </g>
      )}

      {/* VIKINGS — Machado Nórdico & Escudo Redondo */}
      {universe === 'vikings' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <circle
            cx="32"
            cy="32"
            r="14.5"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.13}
            strokeWidth="1.8"
          />
          <path d="M32 15V49" strokeWidth="2.1" />
          <path d="M32 21C40 19 44 24 44 29C44 34 40 37 32 34" strokeWidth="1.8" />
          <circle cx="32" cy="32" r="3" fill={stroke} />
        </g>
      )}

      {/* GAME OF THRONES — Coroa de Ferro & Espada Longa */}
      {universe === 'got' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M19 40L22 25L28 31L32 21L36 31L42 25L45 40H19Z"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.15}
            strokeWidth="1.8"
          />
          <path d="M19 44H45M32 14V48" strokeWidth="1.7" />
        </g>
      )}

      {/* HARRY POTTER — Relíquias / Raio & Varinha Tática */}
      {universe === 'harry_potter' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <polygon
            points="32,14 48,44 16,44"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.13}
            strokeWidth="1.8"
          />
          <circle cx="32" cy="34.5" r="8.5" strokeWidth="1.7" />
          <path d="M32 14V44" strokeWidth="1.8" />
        </g>
      )}
    </svg>
  );
};
