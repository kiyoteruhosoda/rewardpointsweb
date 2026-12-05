/**
 * Who comes, and what they bring, in each "someone is coming" look (task #1153, ADR-0066).
 *
 * Every rider faces right with its origin at the bottom centre: the scene moves and scales that
 * origin along the path, so a sleigh sits on the ground at the end and a bird or a carp hovers
 * above it. Every gift is drawn around the door of the house (x ≈ 300, y 112–138).
 */
import type { ReactElement, ReactNode } from 'react'

import type { JourneyLook } from '../services/rewardEvents'

interface RiderProps {
  /** Has reached the house (the stickers are full). */
  arrived: boolean
}

export interface JourneyCast {
  Rider: (props: RiderProps) => ReactElement
  Gift: () => ReactElement
  /** Drawn on the house front (a wreath at Christmas, and so on). */
  doorDecoration: ReactNode
  weather: 'snow' | 'petals' | 'none'
  snowyRoof: boolean
}

/** Points of a five-pointed star of radius *size* centred at (x, y). */
export function trailStar(x: number, y: number, size: number): string {
  const points: string[] = []
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? size : size * 0.45
    const angle = (Math.PI * i) / 5 - Math.PI / 2
    points.push(
      `${(x + radius * Math.cos(angle)).toFixed(1)},${(y + radius * Math.sin(angle)).toFixed(1)}`,
    )
  }
  return points.join(' ')
}

/** Five round petals around a centre: a plum blossom. */
function Blossom({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g className="uguisu-blossom">
      {[0, 72, 144, 216, 288].map((angle) => {
        const rad = (angle * Math.PI) / 180
        return (
          <circle
            key={angle}
            cx={(x + r * Math.sin(rad)).toFixed(1)}
            cy={(y - r * Math.cos(rad)).toFixed(1)}
            r={r * 0.75}
          />
        )
      })}
      <circle cx={x} cy={y} r={r * 0.45} className="uguisu-blossom-heart" />
    </g>
  )
}

// --- Christmas: Santa in his sleigh brings a present ---------------------------------

function SantaRider({ arrived }: RiderProps) {
  return (
    <g>
      {/* Reindeer */}
      <path d="M18 -18 L40 -20" className="santa-rein" />
      <ellipse cx="50" cy="-22" rx="13" ry="7" className="santa-deer" />
      <path
        d="M41 -17 l-3 11 M46 -16 l-1 11 M55 -16 l2 11 M59 -17 l4 10"
        className="santa-deer-leg"
      />
      <path d="M60 -26 q4 -6 8 -10" className="santa-deer-neck" />
      <ellipse cx="70" cy="-38" rx="6" ry="4.5" className="santa-deer" />
      <path d="M66 -42 l-3 -8 m3 8 l-7 -4 M70 -42 l1 -9 m-1 9 l5 -5" className="santa-antler" />
      <circle cx="76" cy="-37" r="2.4" className="santa-nose" />
      <circle cx="70" cy="-39.5" r="1" className="journey-eye" />
      {/* Present sack behind Santa */}
      <path d="M-30 -18 q-6 -20 6 -30 q5 -3 9 0 q10 12 2 30 z" className="santa-sack" />
      <path d="M-24 -46 q3 3 7 0" className="santa-sack-tie" />
      {/* Santa */}
      <circle cx="-2" cy="-30" r="11" className="santa-suit" />
      <circle cx="-1" cy="-46" r="7.5" className="journey-face" />
      <path d="M-8.5 -45 q7.5 16 15 0 q-1 4 -7.5 4 q-6.5 0 -7.5 -4 z" className="santa-beard" />
      <circle cx="1.5" cy="-48" r="1" className="journey-eye" />
      <path d="M-9 -50 q8 -16 17 -4 q-8 -5 -17 4 z" className="santa-hat" />
      <path d="M-9.5 -50.5 q8.5 -3 18 3" className="santa-hat-trim" />
      <circle cx="9.5" cy="-55" r="2.6" className="santa-hat-trim-fill" />
      {/* Waving arm once he has arrived */}
      {arrived ? (
        <path d="M6 -34 q8 -6 10 -16" className="santa-arm journey-wave" />
      ) : (
        <path d="M6 -32 q8 2 14 -6" className="santa-arm" />
      )}
      {/* Sleigh */}
      <path
        d="M-34 -22 h44 q14 0 12 -10 l6 0 q2 22 -18 22 h-38 q-8 0 -6 -12 z"
        className="santa-sleigh"
      />
      <path d="M-38 0 h58 q8 0 10 -6" className="santa-runner" />
    </g>
  )
}

function SantaPresent() {
  return (
    <g>
      <rect x="290" y="122" width="20" height="16" rx="2" className="santa-present-box" />
      <rect x="287" y="117" width="26" height="6" rx="1.5" className="santa-present-box" />
      <path d="M300 117 v21" className="santa-present-ribbon" />
      <path
        d="M300 117 q-9 -9 -10 -1 q2 3 10 1 q8 2 10 -1 q-1 -8 -10 1"
        className="santa-present-ribbon"
      />
    </g>
  )
}

// --- New Year: the treasure ship sails in on a cloud with a New Year's gift ----------

function TreasureShip({ arrived }: RiderProps) {
  return (
    // A little smaller than drawn: with the mast it is the tallest visitor
    <g transform="scale(0.85)">
      {/* Cloud it sails on */}
      <g className="takarabune-cloud">
        <circle cx="-30" cy="-9" r="8" />
        <circle cx="-14" cy="-8" r="10" />
        <circle cx="4" cy="-9" r="9" />
        <circle cx="22" cy="-8" r="10" />
        <circle cx="40" cy="-10" r="8" />
      </g>
      {/* Mast, sail and pennant */}
      <path d="M2 -26 V-72" className="takarabune-mast" />
      <path d="M-20 -66 Q2 -61 24 -66 L26 -32 Q2 -28 -22 -32 Z" className="takarabune-sail" />
      <text x="2" y="-42" textAnchor="middle" className="takarabune-mark">
        宝
      </text>
      <path
        d="M2 -72 l16 4 l-16 4 z"
        className={arrived ? 'takarabune-pennant journey-wave' : 'takarabune-pennant'}
      />
      {/* Treasure on deck */}
      <circle cx="-30" cy="-31" r="3.5" className="takarabune-gold" />
      <circle cx="-24" cy="-32" r="3" className="takarabune-gold" />
      <circle cx="30" cy="-31" r="3.5" className="takarabune-gold" />
      {/* Hull with a curled prow */}
      <path
        d="M-42 -28 L44 -28 Q56 -30 58 -44 Q66 -40 60 -30 Q54 -16 38 -14 L-30 -14 Q-42 -16 -42 -28 Z"
        className="takarabune-hull"
      />
      <path d="M-40 -23 H50" className="takarabune-trim" />
    </g>
  )
}

function Otoshidama() {
  return (
    <g>
      <rect x="284" y="118" width="15" height="20" rx="2" className="takarabune-envelope" />
      <rect x="301" y="114" width="15" height="24" rx="2" className="takarabune-envelope" />
      <path d="M284 126 h15 M301 123 h15" className="takarabune-band" />
      <circle cx="291.5" cy="126" r="2.4" className="takarabune-gold" />
      <circle cx="308.5" cy="123" r="2.4" className="takarabune-gold" />
    </g>
  )
}

// --- Spring: the bush warbler flies in with a sprig of plum blossom ------------------

function Uguisu({ arrived }: RiderProps) {
  return (
    <g>
      <path d="M-14 -34 l-16 -3 l3 8 z" className="uguisu-body" />
      <ellipse cx="0" cy="-32" rx="16" ry="11" className="uguisu-body" />
      <ellipse cx="2" cy="-28" rx="10" ry="6" className="uguisu-belly" />
      <circle cx="14" cy="-41" r="8" className="uguisu-body" />
      <path d="M21 -43 l8 2 l-8 3 z" className="uguisu-beak" />
      <path d="M9 -45 q5 -3 10 0" className="uguisu-brow" />
      <circle cx="16" cy="-42" r="1.4" className="journey-eye" />
      <path d="M-10 -33 q10 -12 22 -4 q-12 6 -22 4 z" className="uguisu-wing journey-flap" />
      {/* The sprig it carries until it hands it over */}
      {!arrived && (
        <g>
          <path d="M27 -40 q8 4 14 14" className="uguisu-branch" />
          <Blossom x={36} y={-33} r={3} />
          <Blossom x={42} y={-25} r={2.6} />
        </g>
      )}
    </g>
  )
}

function PlumSprig() {
  return (
    <g>
      <path
        d="M296 138 q2 -14 -4 -26 M294 124 q8 -4 12 -14 M293 118 q-6 -6 -6 -12"
        className="uguisu-branch"
      />
      <Blossom x={292} y={110} r={3.4} />
      <Blossom x={306} y={108} r={3.4} />
      <Blossom x={287} y={104} r={3} />
      <Blossom x={300} y={122} r={3} />
    </g>
  )
}

// --- Children's Day: a carp streamer swims in with a samurai helmet ------------------

function Koinobori({ arrived }: RiderProps) {
  return (
    <g className={arrived ? 'koinobori-fish journey-swim-fast' : 'koinobori-fish journey-swim'}>
      <path
        d="M32 -40 Q20 -54 -16 -48 L-36 -58 L-30 -40 L-36 -22 L-16 -32 Q20 -26 32 -40 Z"
        className="koinobori-body"
      />
      <path d="M-4 -48 q6 8 0 16 M6 -49 q6 9 0 18 M16 -48 q5 8 0 14" className="koinobori-scale" />
      <path d="M-14 -47 q4 7 0 14" className="koinobori-scale" />
      <circle cx="22" cy="-42" r="4.5" className="koinobori-eye-white" />
      <circle cx="23" cy="-42" r="2.2" className="journey-eye" />
      <circle cx="31" cy="-40" r="3" className="koinobori-mouth" />
    </g>
  )
}

function Kabuto() {
  return (
    <g>
      <path d="M300 116 L288 98 M300 116 L312 98" className="koinobori-horn" />
      <path d="M287 134 Q287 115 300 113 Q313 115 313 134 Z" className="koinobori-helmet" />
      <path d="M282 134 h36 l-5 5 h-26 z" className="koinobori-helmet" />
      <circle cx="300" cy="120" r="3" className="koinobori-crest" />
    </g>
  )
}

export const JOURNEY_CASTS: Record<JourneyLook, JourneyCast> = {
  santa: {
    Rider: SantaRider,
    Gift: SantaPresent,
    doorDecoration: <circle cx="324" cy="100" r="6" className="santa-wreath" />,
    weather: 'snow',
    snowyRoof: true,
  },
  takarabune: {
    Rider: TreasureShip,
    Gift: Otoshidama,
    // A pine and bamboo New Year decoration by the door
    doorDecoration: (
      <g>
        <path d="M340 134 V112 M344 134 V108 M348 134 V114" className="takarabune-bamboo" />
        <circle cx="344" cy="124" r="6" className="takarabune-pine" />
      </g>
    ),
    weather: 'none',
    snowyRoof: true,
  },
  uguisu: {
    Rider: Uguisu,
    Gift: PlumSprig,
    doorDecoration: null,
    weather: 'petals',
    snowyRoof: false,
  },
  koinobori: {
    Rider: Koinobori,
    Gift: Kabuto,
    // The pole by the house the carp swims up to
    doorDecoration: (
      <g>
        <path d="M352 134 V60" className="koinobori-pole" />
        <circle cx="352" cy="58" r="3" className="takarabune-gold" />
      </g>
    ),
    weather: 'none',
    snowyRoof: false,
  },
}
