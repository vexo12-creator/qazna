import { motion, AnimatePresence } from 'framer-motion';
import { WINTER_ORNAMENT_NAMES } from '../../lib/catalog';

interface WinterTreeStageProps {
  correctCount: number;
  totalQuestions: number;
  lastAddedIndex?: number | null;
}

const ORNAMENT_POSITIONS: Array<{ x: number; y: number; color: string; shape: 'ball' | 'star' | 'bell' | 'gift' | 'flake' }> = [
  { x: 160, y: 122, color: '#E7B94D', shape: 'ball' },
  { x: 132, y: 158, color: '#E2E8F0', shape: 'ball' },
  { x: 188, y: 162, color: '#F59E0B', shape: 'bell' },
  { x: 108, y: 204, color: '#EF4444', shape: 'ball' },
  { x: 160, y: 196, color: '#BAE6FD', shape: 'flake' },
  { x: 212, y: 206, color: '#E7B94D', shape: 'gift' },
  { x: 86, y: 254, color: '#E2E8F0', shape: 'ball' },
  { x: 134, y: 248, color: '#FDE047', shape: 'star' },
  { x: 186, y: 252, color: '#38BDF8', shape: 'ball' },
  { x: 232, y: 258, color: '#E7B94D', shape: 'bell' },
  { x: 112, y: 282, color: '#10B981', shape: 'ball' },
  { x: 160, y: 274, color: '#F43F5E', shape: 'gift' },
  { x: 208, y: 284, color: '#FDE68A', shape: 'star' },
  { x: 146, y: 98, color: '#F1F5F9', shape: 'flake' },
  { x: 160, y: 56, color: '#FDE047', shape: 'star' },
];

const SNOWFLAKES = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  left: `${(i * 4.3 + 2) % 100}%`,
  size: 2 + (i % 4),
  duration: 6 + (i % 6) * 1.4,
  delay: -(i % 8) * 0.9,
}));

export function WinterTreeStage({ correctCount, totalQuestions, lastAddedIndex }: WinterTreeStageProps) {
  const clamped = Math.max(0, Math.min(correctCount, ORNAMENT_POSITIONS.length));
  const showTopStar = clamped >= Math.max(1, Math.min(totalQuestions, 3));

  return (
    <div className="relative w-full overflow-hidden rounded-3xl border border-[#244163]/80 bg-gradient-to-b from-[#071324] via-[#0F233C] to-[#081526] p-4 sm:p-6">
      {/* Subtle falling snow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        {SNOWFLAKES.map((f) => (
          <motion.span
            key={f.id}
            initial={{ y: -20, opacity: 0.7 }}
            animate={{ y: 380, opacity: [0.3, 0.85, 0.2] }}
            transition={{
              duration: f.duration,
              delay: f.delay,
              repeat: Infinity,
              ease: 'linear',
            }}
            style={{ left: f.left, width: f.size, height: f.size }}
            className="absolute top-0 rounded-full bg-white/80"
          />
        ))}
      </div>

      {/* Moon glow */}
      <div
        aria-hidden="true"
        className="absolute top-5 right-8 w-16 h-16 rounded-full bg-[#E2EEFF]/90 blur-[1px] shadow-[0_0_50px_rgba(186,230,253,0.45)]"
      />

      {/* Interactive 3D-shaded Tree SVG */}
      <div className="relative z-10 flex flex-col items-center">
        <svg viewBox="0 0 320 340" className="w-full max-w-[300px] h-auto drop-shadow-[0_18px_36px_rgba(0,0,0,0.45)]">
          <defs>
            <linearGradient id="pineTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#268761" />
              <stop offset="55%" stopColor="#165C43" />
              <stop offset="100%" stopColor="#0C3829" />
            </linearGradient>
            <linearGradient id="pineMid" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1F7554" />
              <stop offset="55%" stopColor="#124F39" />
              <stop offset="100%" stopColor="#092E22" />
            </linearGradient>
            <linearGradient id="pineBot" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1A6448" />
              <stop offset="60%" stopColor="#0E422F" />
              <stop offset="100%" stopColor="#06251B" />
            </linearGradient>
            <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#E7B94D" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="snowGround" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EFF6FF" />
              <stop offset="100%" stopColor="#94B3D1" />
            </linearGradient>
          </defs>

          {/* Snow drift base */}
          <ellipse cx="160" cy="316" rx="134" ry="22" fill="url(#snowGround)" opacity="0.92" />
          <ellipse cx="160" cy="308" rx="70" ry="9" fill="#0B1F36" opacity="0.32" />

          {/* Trunk */}
          <rect x="144" y="276" width="32" height="36" rx="5" fill="#5A371D" />
          <rect x="144" y="276" width="12" height="36" rx="3" fill="#734728" opacity="0.6" />

          {/* Bottom pine tier */}
          <path d="M160 164 L44 286 Q160 306 276 286 Z" fill="url(#pineBot)" />
          <path d="M72 264 Q160 282 248 264" stroke="#E2EEFF" strokeWidth="3.5" fill="none" strokeLinecap="round" opacity="0.35" />

          {/* Middle pine tier */}
          <path d="M160 112 L70 226 Q160 244 250 226 Z" fill="url(#pineMid)" />
          <path d="M92 204 Q160 220 228 204" stroke="#E7B94D" strokeWidth="2" fill="none" strokeDasharray="4 10" opacity="0.65" />

          {/* Top pine tier */}
          <path d="M160 56 L98 164 Q160 178 222 164 Z" fill="url(#pineTop)" />
          <path d="M116 144 Q160 156 204 144" stroke="#E7B94D" strokeWidth="1.8" fill="none" strokeDasharray="4 9" opacity="0.7" />

          {/* Subtle top snow highlights */}
          <path d="M160 56 L138 94 Q158 100 182 94 Z" fill="#F8FAFC" opacity="0.16" />

          {/* Crown star ambient halo */}
          {showTopStar && (
            <motion.circle
              cx="160"
              cy="52"
              r="28"
              fill="url(#starGlow)"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.45 }}
            />
          )}

          {/* Animated Ornaments (1 per correct answer) */}
          <AnimatePresence>
            {ORNAMENT_POSITIONS.slice(0, clamped).map((pos, idx) => (
              <motion.g
                key={idx}
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{
                  type: 'spring',
                  stiffness: 380,
                  damping: 16,
                  delay: lastAddedIndex === idx ? 0.05 : 0,
                }}
                style={{ transformOrigin: `${pos.x}px ${pos.y}px` }}
              >
                {pos.shape === 'ball' && (
                  <>
                    <circle cx={pos.x} cy={pos.y} r="9.5" fill={pos.color} />
                    <circle cx={pos.x - 3} cy={pos.y - 3} r="2.8" fill="#FFFFFF" opacity="0.65" />
                    <rect x={pos.x - 2.5} y={pos.y - 12} width="5" height="3.5" rx="1" fill="#E7B94D" />
                  </>
                )}
                {pos.shape === 'star' && (
                  <path
                    d={`M${pos.x} ${pos.y - 11} L${pos.x + 3.2} ${pos.y - 3.2} L${pos.x + 11} ${pos.y - 2.5} L${pos.x + 5} ${pos.y + 3} L${pos.x + 6.8} ${pos.y + 11} L${pos.x} ${pos.y + 6.5} L${pos.x - 6.8} ${pos.y + 11} L${pos.x - 5} ${pos.y + 3} L${pos.x - 11} ${pos.y - 2.5} L${pos.x - 3.2} ${pos.y - 3.2} Z`}
                    fill={pos.color}
                  />
                )}
                {pos.shape === 'bell' && (
                  <g>
                    <path
                      d={`M${pos.x} ${pos.y - 9} Q${pos.x + 8} ${pos.y - 6} ${pos.x + 8} ${pos.y + 6} L${pos.x - 8} ${pos.y + 6} Q${pos.x - 8} ${pos.y - 6} ${pos.x} ${pos.y - 9} Z`}
                      fill={pos.color}
                    />
                    <circle cx={pos.x} cy={pos.y + 8} r="2.6" fill="#FEF08A" />
                  </g>
                )}
                {pos.shape === 'gift' && (
                  <g>
                    <rect x={pos.x - 8} y={pos.y - 7} width="16" height="14" rx="2.5" fill={pos.color} />
                    <rect x={pos.x - 1.5} y={pos.y - 7} width="3" height="14" fill="#FEF08A" />
                    <rect x={pos.x - 8} y={pos.y - 1.5} width="16" height="3" fill="#FEF08A" />
                  </g>
                )}
                {pos.shape === 'flake' && (
                  <g stroke={pos.color} strokeWidth="2.2" strokeLinecap="round">
                    <line x1={pos.x} y1={pos.y - 9} x2={pos.x} y2={pos.y + 9} />
                    <line x1={pos.x - 8} y1={pos.y - 4.5} x2={pos.x + 8} y2={pos.y + 4.5} />
                    <line x1={pos.x + 8} y1={pos.y - 4.5} x2={pos.x - 8} y2={pos.y + 4.5} />
                  </g>
                )}
              </motion.g>
            ))}
          </AnimatePresence>
        </svg>

        <div className="mt-2 flex items-center justify-between w-full text-xs text-[#CBD5E1] px-1">
          <span>Qishki Archa bezaklari</span>
          <span className="font-mono tabular-nums font-semibold text-[#E7B94D]">
            {clamped} / {totalQuestions}
          </span>
        </div>

        {clamped > 0 && (
          <div className="mt-1 w-full text-[11px] text-[#93C5FD]/90 px-1 truncate">
            Oxirgi ochilgan: {WINTER_ORNAMENT_NAMES[(clamped - 1) % WINTER_ORNAMENT_NAMES.length]}
          </div>
        )}
      </div>
    </div>
  );
}
