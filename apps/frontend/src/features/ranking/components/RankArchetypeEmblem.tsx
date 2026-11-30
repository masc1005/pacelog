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
 * Emblemas vetoriais SVG originais por universo ('base' | 'aot' | 'naruto' | 'saint_seiya' | 'dragon_ball')
 * e faixa de poder (níveis 1 a 25), combinando estética PRECISION TELEMETRY com evolução crescente
 * nos patamares superiores (Ouro, Divino e Instinto Superior).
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
  const isGoldPlus = !locked && level >= 18;
  const isDivinePlus = !locked && level >= 22;
  const isUltraInstinct = !locked && level >= 25;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={clsx('shrink-0 select-none', SIZE_CLASSES[size], className)}
    >
      {/* ==========================================
          1. MOLDURA DE PODER & TELEMETRIA (NV 1 -> 25)
      ========================================== */}
      <circle
        cx="32"
        cy="32"
        r="29"
        stroke={stroke}
        strokeOpacity={locked ? 0.24 : isDivinePlus ? 0.55 : 0.26}
        strokeWidth={isDivinePlus ? '1.6' : '1.2'}
        strokeDasharray={level <= 3 ? '4 4' : undefined}
      />

      {/* Ticks cardeais de precisão */}
      <path
        d="M32 2.5V6.5M32 57.5V61.5M2.5 32H6.5M57.5 32H61.5"
        stroke={stroke}
        strokeOpacity={locked ? 0.28 : 0.55}
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Nv. 6–12: Escudo hexagonal tático */}
      {level >= 6 && level <= 12 && (
        <polygon
          points="32,8 52,19.5 52,44.5 32,56 12,44.5 12,19.5"
          stroke={stroke}
          strokeOpacity={locked ? 0.2 : 0.32}
          strokeWidth="1.2"
        />
      )}

      {/* Nv. 13–17: Anel orbital duplo de alta energia */}
      {level >= 13 && level <= 17 && (
        <circle
          cx="32"
          cy="32"
          r="24.5"
          stroke={stroke}
          strokeOpacity={locked ? 0.2 : 0.35}
          strokeWidth="1.2"
          strokeDasharray="8 4"
        />
      )}

      {/* Nv. 18+: Halo radiante (Ouro, Arayashiki, Super Saiyajin) */}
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

      {/* Nv. 22+: Aura Divina (Armadura Divina, SSJ Blue, Deus do Olimpo) */}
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

      {/* Nv. 25: Coroa Orbital do Instinto Superior */}
      {isUltraInstinct && (
        <g stroke={stroke}>
          <ellipse
            cx="32"
            cy="32"
            rx="27"
            ry="11"
            transform="rotate(-28 32 32)"
            strokeWidth="1.3"
            strokeOpacity="0.55"
          />
          <ellipse
            cx="32"
            cy="32"
            rx="27"
            ry="11"
            transform="rotate(28 32 32)"
            strokeWidth="1.3"
            strokeOpacity="0.55"
          />
          <circle cx="32" cy="5.5" r="2" fill={stroke} />
        </g>
      )}

      {/* ==========================================
          2. NÚCLEO ICÔNICO POR UNIVERSO
      ========================================== */}

      {/* BASE — Retícula Scouter & Pulso Biométrico ("Poder de Luta 5") */}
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
          <path
            d="M20 33H26L29 26L33 38L36.5 30L39 33H44"
            strokeWidth="2"
          />
          <circle cx="22" cy="25" r="1.3" fill={stroke} />
        </g>
      )}

      {/* ATTACK ON TITAN — Lâminas Duplas de Aço Ultra-Duro & Escudo das Muralhas/Tropa */}
      {universe === 'aot' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          {/* Escudo da guarnição / Tropa de Exploração */}
          <path
            d="M20 16H44V31C44 40.5 32 48.5 32 48.5C32 48.5 20 40.5 20 31V16Z"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.12}
            strokeWidth="1.7"
          />
          {/* Lâminas ODM cruzadas */}
          <path d="M16 45L46 15M48 45L18 15" strokeWidth="2.1" />
          {/* Asas estilizadas / Raio Titã nos níveis Ackerman e Titã de Ataque */}
          {level >= 8 ? (
            <path
              d="M32 18L28 29H35L30 43"
              strokeWidth="2.2"
            />
          ) : (
            <path d="M25 27L32 22L39 27M26 32L32 28L38 32" strokeWidth="1.6" />
          )}
        </g>
      )}

      {/* NARUTO — Espiral Shinobi & Geometria Kunai / Esferas Rikudou */}
      {universe === 'naruto' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          {/* Placa protetora / Kunai vertical */}
          <path
            d="M32 12L41 28L32 44L23 28L32 12Z"
            fill={stroke}
            fillOpacity={locked ? 0.05 : 0.14}
            strokeWidth="1.8"
          />
          {/* Espiral central de chakra */}
          <path
            d="M32 28C32 25.8 34.2 24.5 36 26C38 27.8 37.2 31.5 34 32.8C29.8 34.4 25.8 31 26.5 26.2C27.2 21.5 32.5 19.2 37.5 21.2"
            strokeWidth="1.8"
          />
          <circle cx="32" cy="48" r="2.6" strokeWidth="1.7" />
          {/* Gudoudamas (Esferas da Busca da Verdade) para Modo Sábio / Rikudou */}
          {level >= 15 && !locked && (
            <>
              <circle cx="17" cy="24" r="2" fill={stroke} />
              <circle cx="47" cy="24" r="2" fill={stroke} />
              <circle cx="32" cy="10" r="1.8" fill={stroke} />
            </>
          )}
        </g>
      )}

      {/* CAVALEIROS DO ZODÍACO — Constelação do Cosmo & Pilar/Elmo do Santuário */}
      {universe === 'saint_seiya' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          {/* Estrela de Cosmo central */}
          <path
            d="M32 13L35.8 26.2L49 30L35.8 33.8L32 47L28.2 33.8L15 30L28.2 26.2L32 13Z"
            fill={stroke}
            fillOpacity={locked ? 0.06 : 0.18}
            strokeWidth="1.7"
          />
          {/* Linhas de constelação conectadas */}
          <path
            d="M19 19L32 13L45 19L41 42L23 42L19 19Z"
            strokeWidth="1.2"
            strokeOpacity={locked ? 0.3 : 0.6}
          />
          {/* Nós estelares */}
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
          {/* Coroa de Ki Saiyajin */}
          <path
            d="M32 10L39 23L48 18L44 33C44 41 38.8 47 32 49C25.2 47 20 41 20 33L16 18L25 23L32 10Z"
            fill={stroke}
            fillOpacity={locked ? 0.06 : isUltraInstinct ? 0.26 : 0.16}
            strokeWidth="1.8"
          />
          {/* Núcleo esférico com estrela */}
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
          {/* Faíscas bioelétricas Super Saiyajin+ */}
          {level >= 19 && !locked && (
            <path
              d="M13 30L17 26L15 22M51 30L47 26L49 22"
              strokeWidth="1.7"
            />
          )}
        </g>
      )}
    </svg>
  );
};
