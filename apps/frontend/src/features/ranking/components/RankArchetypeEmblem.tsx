import React from 'react';
import { clsx } from 'clsx';
import type { RankEmblemKey, RankTierCode } from '@pacelog/shared';

export interface RankArchetypeEmblemProps {
  emblemKey?: RankEmblemKey;
  tierCode: RankTierCode;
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
 * Emblemas vetoriais originais (SVG leve, zero imagens externas) combinando
 * estética de arquétipos de anime com linhas técnicas PRECISION TELEMETRY.
 */
export const RankArchetypeEmblem: React.FC<RankArchetypeEmblemProps> = ({
  emblemKey,
  tierCode,
  accentColor,
  size = 'md',
  locked = false,
  className,
}) => {
  const stroke = locked ? '#4B5563' : accentColor;
  const resolvedKey: RankEmblemKey =
    emblemKey ??
    ({
      F: 'figurante_f',
      E: 'recruta_e',
      D: 'aprendiz_d',
      C: 'torneio_c',
      B: 'capitao_b',
      A: 'comandante_a',
      S: 'lenda_s',
    }[tierCode] as RankEmblemKey);

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={clsx('shrink-0 select-none', SIZE_CLASSES[size], className)}
    >
      {/* Moldura técnica base de telemetria */}
      <circle
        cx="32"
        cy="32"
        r="29"
        stroke={stroke}
        strokeOpacity={locked ? 0.25 : 0.22}
        strokeWidth="1.2"
        strokeDasharray={resolvedKey === 'figurante_f' ? '4 4' : undefined}
      />
      <path
        d="M32 3V7M32 57V61M3 32H7M57 32H61"
        stroke={stroke}
        strokeOpacity={locked ? 0.3 : 0.5}
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* TIER F — Figurante de Fundo (Alvo de treino rachado / NPC LV.1) */}
      {resolvedKey === 'figurante_f' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="32" cy="32" r="18" strokeWidth="1.8" strokeOpacity="0.65" />
          <circle cx="32" cy="32" r="9" strokeWidth="1.5" strokeDasharray="3 3" />
          {/* Rachadura cômica de primeiro golpe */}
          <path
            d="M22 18L29 27L25 32L34 40L31 47"
            strokeWidth="2"
          />
          {/* Curativo em X de figurante nocauteado */}
          <path d="M39 20L45 26M45 20L39 26" strokeWidth="1.8" />
        </g>
      )}

      {/* TIER E — Recruta Desengonçado (Bandana hachimaki + faísca de esforço) */}
      {resolvedKey === 'recruta_e' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <polygon
            points="32,10 50,21 50,43 32,54 14,43 14,21"
            strokeWidth="1.5"
            strokeOpacity="0.4"
          />
          {/* Faixa hachimaki de novato */}
          <path d="M15 28C22 25 42 25 49 28" strokeWidth="2.4" />
          <path d="M15 34C22 31 42 31 49 34" strokeWidth="2.4" />
          {/* Nó lateral esvoaçante */}
          <circle cx="46" cy="31" r="2.6" fill={stroke} />
          <path d="M48 32L55 37M48 30L56 27" strokeWidth="2" />
          {/* Símbolo central de determinação */}
          <path d="M32 22L35 31L32 42L29 31Z" fill={stroke} fillOpacity="0.22" strokeWidth="1.6" />
        </g>
      )}

      {/* TIER D — Aprendiz de Dojo (Guarda Tsuba + Lâmina de Bambu Shinai) */}
      {resolvedKey === 'aprendiz_d' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <polygon
            points="32,8 52,20 52,44 32,56 12,44 12,20"
            strokeWidth="1.6"
            fill={stroke}
            fillOpacity="0.08"
          />
          {/* Lâmina vertical disciplinada */}
          <path d="M32 13L35.5 34H28.5L32 13Z" fill={stroke} fillOpacity="0.2" strokeWidth="1.8" />
          {/* Tsuba (guarda do dojo) */}
          <rect x="21" y="34" width="22" height="3.5" rx="1.5" fill={stroke} fillOpacity="0.3" strokeWidth="1.6" />
          {/* Punho trançado */}
          <path d="M30 37.5V49H34V37.5" strokeWidth="1.8" />
          <path d="M20 23L24 26M44 23L40 26" strokeWidth="1.6" />
        </g>
      )}

      {/* TIER C — Lutador de Torneio Local (Brasão de Arena + Duplo Chevron de Combate) */}
      {resolvedKey === 'torneio_c' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          {/* Escudo de arena */}
          <path
            d="M16 16H48V33C48 43 40.5 50 32 54C23.5 50 16 43 16 33V16Z"
            fill={stroke}
            fillOpacity="0.1"
            strokeWidth="1.9"
          />
          {/* Chevrons de ascensão nas preliminares */}
          <path d="M23 36L32 27L41 36" strokeWidth="2.4" />
          <path d="M23 28L32 19L41 28" strokeWidth="2.4" />
          {/* Faísca central de rivalidade */}
          <circle cx="32" cy="41" r="2.5" fill={stroke} />
        </g>
      )}

      {/* TIER B — Capitão de Esquadrão (Insígnia Alada da Vanguarda) */}
      {resolvedKey === 'capitao_b' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="32" cy="32" r="23" strokeWidth="1.4" strokeOpacity="0.45" />
          {/* Asas táticas do esquadrão */}
          <path
            d="M11 26L25 31L21 38L13 35Z"
            fill={stroke}
            fillOpacity="0.2"
            strokeWidth="1.8"
          />
          <path
            d="M53 26L39 31L43 38L51 35Z"
            fill={stroke}
            fillOpacity="0.2"
            strokeWidth="1.8"
          />
          {/* Núcleo losango de capitão */}
          <polygon
            points="32,13 41,32 32,51 23,32"
            fill={stroke}
            fillOpacity="0.24"
            strokeWidth="2"
          />
          <path d="M27 32H37M32 22V42" strokeWidth="1.8" />
        </g>
      )}

      {/* TIER A — Comandante de Elite / Caçador Classe S-Beta (Estrela Dupla + Aura Tática) */}
      {resolvedKey === 'comandante_a' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          <polygon
            points="32,7 54,19 54,45 32,57 10,45 10,19"
            strokeWidth="1.8"
            fill={stroke}
            fillOpacity="0.1"
          />
          {/* Estrela de 4 pontas afiadas estilo Hunter S-Beta */}
          <polygon
            points="32,11 37,27 53,32 37,37 32,53 27,37 11,32 27,27"
            fill={stroke}
            fillOpacity="0.26"
            strokeWidth="2"
          />
          {/* Anel de mira orbital */}
          <circle cx="32" cy="32" r="7" strokeWidth="1.8" fill="#0B1117" />
          <circle cx="32" cy="32" r="2.8" fill={stroke} />
        </g>
      )}

      {/* TIER S — Lenda Absoluta / Protagonista no Auge (Limitador Quebrado + Coroa Neon) */}
      {resolvedKey === 'lenda_s' && (
        <g stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
          {/* Anel externo estilhaçado (limitador rompido) */}
          <path d="M13 19A23 23 0 0 1 49 16" strokeWidth="2" />
          <path d="M53 25A23 23 0 0 1 44 52" strokeWidth="2" />
          <path d="M35 55A23 23 0 0 1 11 41" strokeWidth="2" />
          {/* Fragmentos de energia flutuantes */}
          <polygon points="32,5 35,12 29,12" fill={stroke} />
          <polygon points="57,19 51,23 52,17" fill={stroke} />
          <polygon points="8,24 14,22 12,28" fill={stroke} />
          {/* Coroa / Aura Singularidade */}
          <polygon
            points="32,13 38,25 51,23 42,34 47,47 32,40 17,47 22,34 13,23 26,25"
            fill={stroke}
            fillOpacity={locked ? 0.12 : 0.32}
            strokeWidth="2.1"
          />
          <circle cx="32" cy="32" r="4.2" fill={stroke} />
        </g>
      )}
    </svg>
  );
};
