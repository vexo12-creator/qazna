import { motion, AnimatePresence } from 'framer-motion';
import { SUMMER_ELEMENT_NAMES } from '../../lib/catalog';

interface SummerIslandStageProps {
  correctCount: number;
  totalQuestions: number;
}

export function SummerIslandStage({ correctCount, totalQuestions }: SummerIslandStageProps) {
  const n = Math.max(0, Math.min(correctCount, 15));

  return (
    <div className="relative w-full overflow-hidden rounded-3xl border border-[#38BDF8]/40 bg-gradient-to-b from-[#0E8CC2] via-[#22B7CE] to-[#0A5E8A] p-4 sm:p-6">
      {/* Sun & rays */}
      <div
        aria-hidden="true"
        className="absolute -top-6 right-6 w-28 h-28 rounded-full bg-gradient-to-br from-[#FEF08A] to-[#F59E0B] opacity-90 shadow-[0_0_65px_rgba(253,224,71,0.65)]"
      />

      {/* Soft drifting clouds */}
      <motion.div
        aria-hidden="true"
        animate={{ x: [-12, 14, -12] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute top-6 left-8 w-20 h-6 rounded-full bg-white/35 blur-[1px]"
      />

      <div className="relative z-10 flex flex-col items-center">
        <svg viewBox="0 0 340 280" className="w-full max-w-[330px] h-auto drop-shadow-[0_14px_26px_rgba(4,48,74,0.35)]">
          {/* Gentle lagoon ripple rings */}
          <motion.ellipse
            cx="170"
            cy="214"
            rx="150"
            ry="44"
            fill="none"
            stroke="#E0F2FE"
            strokeWidth="2.5"
            opacity="0.45"
            animate={{ scaleX: [0.98, 1.03, 0.98], opacity: [0.35, 0.6, 0.35] }}
            transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '170px 214px' }}
          />
          <ellipse cx="170" cy="212" rx="134" ry="38" fill="#7DD3FC" opacity="0.48" />

          {/* Sand island base */}
          <ellipse cx="170" cy="202" rx="118" ry="36" fill="#F3D28A" />
          <ellipse cx="170" cy="196" rx="112" ry="30" fill="#FDE6A8" />
          {/* Lush green crown */}
          <ellipse cx="164" cy="184" rx="84" ry="22" fill="#2EA66B" />
          <ellipse cx="160" cy="180" rx="68" ry="16" fill="#4ADE80" opacity="0.38" />

          <AnimatePresence>
            {/* 1. Palm Tree */}
            {n >= 1 && (
              <motion.g
                key="palm"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 16 }}
                style={{ transformOrigin: '112px 176px' }}
              >
                <path d="M112 178 Q102 132 122 92" stroke="#854D27" strokeWidth="10" strokeLinecap="round" fill="none" />
                <g transform="translate(122,92)">
                  <ellipse cx="-26" cy="-4" rx="28" ry="7" fill="#15803D" transform="rotate(-18 -26 -4)" />
                  <ellipse cx="26" cy="-4" rx="28" ry="7" fill="#16A34A" transform="rotate(16 26 -4)" />
                  <ellipse cx="-14" cy="-16" rx="24" ry="6" fill="#22C55E" transform="rotate(-48 -14 -16)" />
                  <ellipse cx="16" cy="-16" rx="24" ry="6" fill="#22C55E" transform="rotate(42 16 -16)" />
                </g>
              </motion.g>
            )}

            {/* 2. Coconut Tree (smaller right side + coconuts) */}
            {n >= 2 && (
              <motion.g
                key="coconut"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 16 }}
                style={{ transformOrigin: '220px 176px' }}
              >
                <path d="M220 176 Q236 144 218 112" stroke="#9A5B32" strokeWidth="7" strokeLinecap="round" fill="none" />
                <g transform="translate(218,112)">
                  <ellipse cx="-18" cy="-2" rx="19" ry="5" fill="#16A34A" transform="rotate(-15 -18 -2)" />
                  <ellipse cx="18" cy="-2" rx="19" ry="5" fill="#15803D" transform="rotate(18 18 -2)" />
                  <ellipse cx="0" cy="-12" rx="18" ry="4.5" fill="#22C55E" />
                  <circle cx="-4" cy="4" r="3.8" fill="#5C3A21" />
                  <circle cx="4" cy="5" r="3.8" fill="#714424" />
                </g>
              </motion.g>
            )}

            {/* 3. Beach Umbrella */}
            {n >= 3 && (
              <motion.g
                key="umbrella"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 340, damping: 16 }}
                style={{ transformOrigin: '148px 196px' }}
              >
                <line x1="148" y1="196" x2="152" y2="152" stroke="#78350F" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M124 156 Q152 132 180 156 Z" fill="#F43F5E" />
                <path d="M140 156 Q152 136 164 156 Z" fill="#FFFBEB" />
              </motion.g>
            )}

            {/* 4. Starfish */}
            {n >= 4 && (
              <motion.path
                key="starfish"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                style={{ transformOrigin: '92px 212px' }}
                d="M92 203 L94.8 209 L101 209.6 L96.2 213.6 L97.6 219.8 L92 216.2 L86.4 219.8 L87.8 213.6 L83 209.6 L89.2 209 Z"
                fill="#FB7185"
              />
            )}

            {/* 5. Hammock */}
            {n >= 5 && (
              <motion.g
                key="hammock"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                style={{ transformOrigin: '132px 172px' }}
              >
                <line x1="158" y1="184" x2="158" y2="160" stroke="#78350F" strokeWidth="3" />
                <path d="M110 156 Q134 176 158 162" stroke="#FDE047" strokeWidth="5" fill="none" strokeLinecap="round" />
                <path d="M110 156 Q134 172 158 162" stroke="#F97316" strokeWidth="1.5" fill="none" strokeDasharray="3 4" />
              </motion.g>
            )}

            {/* 6. Beach Bungalow */}
            {n >= 6 && (
              <motion.g
                key="bungalow"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 16 }}
                style={{ transformOrigin: '188px 168px' }}
              >
                <rect x="166" y="148" width="44" height="30" rx="3" fill="#E7C28F" />
                <rect x="182" y="158" width="12" height="20" rx="2" fill="#78350F" />
                <polygon points="158,150 188,122 218,150" fill="#B45309" />
                <polygon points="164,150 188,127 212,150" fill="#D97706" />
              </motion.g>
            )}

            {/* 7. Tropical Flowers */}
            {n >= 7 && (
              <motion.g
                key="flowers"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                style={{ transformOrigin: '132px 190px' }}
              >
                <circle cx="126" cy="188" r="5" fill="#F472B6" />
                <circle cx="126" cy="188" r="2" fill="#FEF08A" />
                <circle cx="137" cy="193" r="4.5" fill="#FB923C" />
                <circle cx="137" cy="193" r="1.8" fill="#FEF08A" />
                <circle cx="212" cy="192" r="4.5" fill="#F43F5E" />
                <circle cx="212" cy="192" r="1.8" fill="#FFFFFF" />
              </motion.g>
            )}

            {/* 8. Sailboat bobbing in sea */}
            {n >= 8 && (
              <motion.g
                key="boat"
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0, y: [0, -4, 0] }}
                transition={{
                  opacity: { duration: 0.4 },
                  x: { duration: 0.5 },
                  y: { duration: 2.8, repeat: Infinity, ease: 'easeInOut' },
                }}
              >
                <path d="M254 226 L296 226 L288 238 L262 238 Z" fill="#92400E" />
                <line x1="274" y1="226" x2="274" y2="192" stroke="#FEF3C7" strokeWidth="2.5" />
                <polygon points="274,193 296,220 274,220" fill="#FFFFFF" />
                <polygon points="274,200 258,220 274,220" fill="#E0F2FE" />
              </motion.g>
            )}

            {/* 9. Tiki Lanterns */}
            {n >= 9 && (
              <motion.g
                key="lanterns"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                style={{ transformOrigin: '234px 190px' }}
              >
                <line x1="234" y1="196" x2="234" y2="168" stroke="#78350F" strokeWidth="2.5" />
                <circle cx="234" cy="166" r="5" fill="#FEF08A" />
                <circle cx="234" cy="166" r="9" fill="#FDE047" opacity="0.35" />
                <line x1="88" y1="194" x2="88" y2="168" stroke="#78350F" strokeWidth="2.5" />
                <circle cx="88" cy="166" r="4.5" fill="#FEF08A" />
                <circle cx="88" cy="166" r="8" fill="#FDE047" opacity="0.32" />
              </motion.g>
            )}

            {/* 10+ Special Decorations */}
            {n >= 10 && (
              <motion.g
                key="surfboard"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
              >
                <ellipse cx="242" cy="196" rx="5" ry="15" fill="#38BDF8" transform="rotate(14 242 196)" />
                <line x1="242" y1="183" x2="242" y2="209" stroke="#FFFFFF" strokeWidth="2" transform="rotate(14 242 196)" />
              </motion.g>
            )}
            {n >= 11 && (
              <motion.g key="treasure" initial={{ scale: 0 }} animate={{ scale: 1 }}>
                <rect x="196" y="202" width="18" height="12" rx="2" fill="#92400E" />
                <rect x="196" y="206" width="18" height="2.5" fill="#E7B94D" />
                <circle cx="205" cy="207" r="2.2" fill="#FEF08A" />
              </motion.g>
            )}
            {n >= 12 && (
              <motion.circle key="shell" cx="164" cy="218" r="5" fill="#FBCFE8" initial={{ scale: 0 }} animate={{ scale: 1 }} />
            )}
            {n >= 13 && (
              <motion.g key="birds" initial={{ opacity: 0 }} animate={{ opacity: 1 }} stroke="#FFFFFF" strokeWidth="2.2" fill="none" strokeLinecap="round">
                <path d="M90 66 Q98 58 106 66 Q114 58 122 66" />
                <path d="M132 52 Q138 46 144 52 Q150 46 156 52" />
              </motion.g>
            )}
            {n >= 14 && (
              <motion.path
                key="coralArch"
                d="M66 196 Q78 168 96 194"
                stroke="#FB7185"
                strokeWidth="4"
                fill="none"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
              />
            )}
            {n >= 15 && (
              <motion.g key="beacon" initial={{ scale: 0 }} animate={{ scale: 1 }}>
                <polygon points="62,190 68,148 76,148 82,190" fill="#FFFFFF" />
                <polygon points="65,168 79,168 78,158 66,158" fill="#EF4444" />
                <circle cx="72" cy="144" r="5" fill="#FDE047" />
              </motion.g>
            )}
          </AnimatePresence>
        </svg>

        <div className="mt-2 flex items-center justify-between w-full text-xs text-white/90 px-1">
          <span>Yozgi orol elementlari</span>
          <span className="font-mono tabular-nums font-semibold text-[#FEF08A]">
            {n} / {totalQuestions}
          </span>
        </div>

        {n > 0 && (
          <div className="mt-1 w-full text-[11px] text-[#E0F2FE] px-1 truncate">
            Oxirgi ochilgan: {SUMMER_ELEMENT_NAMES[(n - 1) % SUMMER_ELEMENT_NAMES.length]}
          </div>
        )}
      </div>
    </div>
  );
}
