'use client';

import type { FacilityKey } from '@/lib/engine/managementEngine';

interface FacilityIsometricThumbProps {
  facilityKey: Exclude<FacilityKey, 'stadium'>;
  level: number;
  primaryColor: string;
  secondaryColor: string;
  underConstruction?: boolean;
}

/**
 * 2.5D Semi-Isometric Architectural Mini-Campus SVG for Training Ground,
 * Youth Academy, and Commercial Megastore.
 * Visually evolves across 5 architectural tiers (Lv.1-4 -> Lv.5-8 -> Lv.9-12 -> Lv.13-16 -> Lv.17-20)
 * using the club's primary & secondary colors, with live under-construction scaffolding overlay.
 */
export function FacilityIsometricThumb({
  facilityKey,
  level,
  primaryColor,
  secondaryColor,
  underConstruction = false,
}: FacilityIsometricThumbProps) {
  // Map Lv.1..20 -> visual stage 1..5
  const stage = Math.max(1, Math.min(5, Math.ceil(level / 4)));
  const primary = primaryColor || '#059669';
  const secondary = secondaryColor || '#F8FAFC';
  const patId = `fac-constr-${facilityKey}`;

  return (
    <div className="w-full bg-slate-100/80 dark:bg-[#0B0E12] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
      <svg viewBox="0 0 260 130" className="w-full h-28 select-none" role="img" aria-label={facilityKey}>
        <defs>
          <pattern
            id={patId}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="8" height="8" fill="#F59E0B" />
            <rect width="4" height="8" fill="#1E293B" />
          </pattern>
        </defs>

        {/* Isometric Base Campus Ground Pad */}
        <polygon
          points="130,18 242,72 130,122 18,72"
          className="fill-slate-200 dark:fill-zinc-900"
          stroke="#64748B"
          strokeOpacity="0.35"
          strokeWidth="1"
        />

        {facilityKey === 'training' && (
          <g>
            {/* Primary Training Pitch */}
            <polygon
              points="134,50 198,80 144,106 80,76"
              fill="#16A34A"
              stroke="#DCFCE7"
              strokeWidth="1"
            />
            <line x1="107" y1="63" x2="171" y2="93" stroke="#DCFCE7" strokeWidth="0.8" />

            {/* Stage 2+: Second Practice Pitch */}
            {stage >= 2 && (
              <polygon
                points="162,38 220,66 198,77 140,49"
                fill="#15803D"
                stroke="#DCFCE7"
                strokeWidth="0.9"
              />
            )}

            {/* Main Gym / Tactical HQ Building (scales taller with stage) */}
            <IsoPrism
              x={84}
              y={58}
              w={34}
              d={22}
              h={10 + stage * 5}
              topFill={underConstruction ? `url(#${patId})` : stage >= 4 ? '#E2E8F0' : primary}
              leftFill={primary}
              rightFill="#334155"
              accentColor={secondary}
              hasGlass={stage >= 3}
            />

            {/* Stage 3+: Medical & Sports Science Wing */}
            {stage >= 3 && (
              <IsoPrism
                x={118}
                y={42}
                w={24}
                d={18}
                h={12 + stage * 3}
                topFill="#F8FAFC"
                leftFill="#475569"
                rightFill="#1E293B"
                accentColor="#38BDF8"
                hasGlass
              />
            )}

            {/* Stage 4+: Indoor Dome Pavilion */}
            {stage >= 4 && (
              <g>
                <ellipse
                  cx="62"
                  cy="74"
                  rx="22"
                  ry="12"
                  fill="#E2E8F0"
                  stroke="#475569"
                  strokeWidth="1"
                />
                <path
                  d="M 40,74 Q 62,48 84,74"
                  fill="#CBD5E1"
                  stroke={primary}
                  strokeWidth="1.4"
                />
              </g>
            )}

            {/* Stage 5: Floodlights & Elite Badge */}
            {stage >= 5 && (
              <g>
                <line x1="202" y1="78" x2="202" y2="54" stroke="#475569" strokeWidth="1.6" />
                <rect x="197" y="51" width="10" height="4" fill="#FEF08A" />
                <line x1="142" y1="106" x2="142" y2="82" stroke="#475569" strokeWidth="1.6" />
                <rect x="137" y="79" width="10" height="4" fill="#FEF08A" />
              </g>
            )}
          </g>
        )}

        {facilityKey === 'academy' && (
          <g>
            {/* Youth Pitch */}
            <polygon
              points="132,48 196,78 144,104 80,74"
              fill="#15803D"
              stroke="#DCFCE7"
              strokeWidth="1"
            />
            <ellipse cx="138" cy="76" rx="10" ry="5" fill="none" stroke="#DCFCE7" strokeWidth="0.8" />

            {/* Academy Dormitory & Classrooms */}
            <IsoPrism
              x={88}
              y={54}
              w={32}
              d={20}
              h={10 + stage * 5}
              topFill={underConstruction ? `url(#${patId})` : primary}
              leftFill={primary}
              rightFill="#1E293B"
              accentColor={secondary}
              hasGlass={stage >= 2}
            />

            {/* Stage 2+: Boarding Wing */}
            {stage >= 2 && (
              <IsoPrism
                x={124}
                y={38}
                w={26}
                d={16}
                h={12 + stage * 3}
                topFill="#E2E8F0"
                leftFill="#475569"
                rightFill="#334155"
                accentColor={primary}
                hasGlass
              />
            )}

            {/* Stage 3+: Youth Mini-Stadium Stand along pitch */}
            {stage >= 3 && (
              <polygon
                points="154,48 206,72 214,66 162,42"
                fill={primary}
                stroke={secondary}
                strokeWidth="1.1"
              />
            )}

            {/* Stage 4+: Second Youth Pitch & Innovation Hall */}
            {stage >= 4 && (
              <IsoPrism
                x={58}
                y={72}
                w={24}
                d={16}
                h={16 + stage * 2}
                topFill="#F8FAFC"
                leftFill={primary}
                rightFill="#0F172A"
                accentColor="#38BDF8"
                hasGlass
              />
            )}

            {/* Stage 5: Youth Arena Floodlights */}
            {stage >= 5 && (
              <g>
                <line x1="208" y1="68" x2="208" y2="44" stroke="#475569" strokeWidth="1.6" />
                <rect x="203" y="41" width="10" height="4" fill="#FEF08A" />
                <line x1="146" y1="104" x2="146" y2="80" stroke="#475569" strokeWidth="1.6" />
                <rect x="141" y="77" width="10" height="4" fill="#FEF08A" />
              </g>
            )}
          </g>
        )}

        {facilityKey === 'commercial' && (
          <g>
            {/* Fan Plaza Pavement */}
            <polygon
              points="130,36 212,74 130,112 48,74"
              className="fill-slate-300/70 dark:fill-zinc-800/80"
              stroke="#94A3B8"
              strokeOpacity="0.4"
              strokeWidth="0.9"
            />

            {/* Main Club Megastore / Flagship Tower */}
            <IsoPrism
              x={116}
              y={64}
              w={38 + stage * 3}
              d={24 + stage * 2}
              h={12 + stage * 6}
              topFill={underConstruction ? `url(#${patId})` : stage >= 4 ? '#E2E8F0' : primary}
              leftFill={primary}
              rightFill="#1E293B"
              accentColor={secondary}
              hasGlass={stage >= 2}
            />

            {/* Stage 2+: Jersey Display Annex */}
            {stage >= 2 && (
              <IsoPrism
                x={74}
                y={74}
                w={24}
                d={16}
                h={10 + stage * 2}
                topFill={secondary}
                leftFill="#334155"
                rightFill="#0F172A"
                accentColor={primary}
                hasGlass={stage >= 3}
              />
            )}

            {/* Stage 3+: Club Museum & Media Studio Wing */}
            {stage >= 3 && (
              <IsoPrism
                x={160}
                y={72}
                w={26}
                d={18}
                h={12 + stage * 3}
                topFill="#F8FAFC"
                leftFill={primary}
                rightFill="#334155"
                accentColor="#38BDF8"
                hasGlass
              />
            )}

            {/* Stage 5: Iconic Digital Media Billboard / Spire */}
            {stage >= 5 && (
              <g>
                <line x1="116" y1="22" x2="116" y2="8" stroke="#38BDF8" strokeWidth="2" />
                <circle cx="116" cy="8" r="3" fill="#38BDF8" />
              </g>
            )}
          </g>
        )}

        {/* Stage & Under-Construction Pill */}
        <g transform="translate(8, 8)">
          <rect
            x="0"
            y="0"
            width={underConstruction ? '84' : '54'}
            height="16"
            rx="2"
            fill={underConstruction ? '#D97706' : '#0F172A'}
            fillOpacity="0.88"
          />
          <text
            x={underConstruction ? '42' : '27'}
            y="11"
            textAnchor="middle"
            fontSize="8.5"
            fontFamily="monospace"
            fontWeight="bold"
            fill="#FFFFFF"
          >
            {underConstruction ? 'BUILDING 🚧' : `STAGE ${stage}/5`}
          </text>
        </g>
      </svg>
    </div>
  );
}

interface IsoPrismProps {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  topFill: string;
  leftFill: string;
  rightFill: string;
  accentColor: string;
  hasGlass?: boolean;
}

function IsoPrism({
  x,
  y,
  w,
  d,
  h,
  topFill,
  leftFill,
  rightFill,
  accentColor,
  hasGlass,
}: IsoPrismProps) {
  const hw = w / 2;
  const hd = d / 2;
  // Base diamond
  const pTop: [number, number] = [x, y - hd];
  const pRight: [number, number] = [x + hw, y];
  const pBot: [number, number] = [x, y + hd];
  const pLeft: [number, number] = [x - hw, y];

  // Elevated top diamond
  const tTop: [number, number] = [pTop[0], pTop[1] - h];
  const tRight: [number, number] = [pRight[0], pRight[1] - h];
  const tBot: [number, number] = [pBot[0], pBot[1] - h];
  const tLeft: [number, number] = [pLeft[0], pLeft[1] - h];

  const toStr = (arr: [number, number][]) => arr.map((p) => `${p[0]},${p[1]}`).join(' ');

  return (
    <g>
      {/* Left face */}
      <polygon points={toStr([pLeft, pBot, tBot, tLeft])} fill={leftFill} stroke="#0F172A" strokeWidth="0.8" />
      {/* Right face */}
      <polygon points={toStr([pBot, pRight, tRight, tBot])} fill={rightFill} stroke="#0F172A" strokeWidth="0.8" />
      {/* Top roof */}
      <polygon points={toStr([tTop, tRight, tBot, tLeft])} fill={topFill} stroke="#0F172A" strokeWidth="0.8" />
      {/* Club Accent Band */}
      <line
        x1={tLeft[0]}
        y1={tLeft[1] + 3}
        x2={tBot[0]}
        y2={tBot[1] + 3}
        stroke={accentColor}
        strokeWidth="2"
      />
      {/* Glass window strip */}
      {hasGlass && h >= 18 && (
        <polygon
          points={toStr([
            [pLeft[0] + 3, pLeft[1] - h * 0.55],
            [pBot[0] - 2, pBot[1] - h * 0.55],
            [pBot[0] - 2, pBot[1] - h * 0.25],
            [pLeft[0] + 3, pLeft[1] - h * 0.25],
          ])}
          fill="#7DD3FC"
          fillOpacity="0.65"
        />
      )}
    </g>
  );
}
