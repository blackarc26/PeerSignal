import { useTheme } from '../context/ThemeContext';

/**
 * Neo-brutalist PeerSignal mark: a chunky cyan block with a thick black border,
 * a hard offset shadow, and bold black "signal bars".
 */
export function LogoMark({ size = 40 }: { size?: number }) {
  const { theme } = useTheme();
  const shadow = theme === 'dark' ? '#FF007F' : '#0B0F19';
  const off = Math.max(3, Math.round(size * 0.12));
  return (
    <div
      className="flex items-center justify-center shrink-0"
      style={{
        width: size,
        height: size,
        background: '#00E5FF',
        border: '3px solid #0B0F19',
        borderRadius: Math.round(size * 0.16),
        boxShadow: `${off}px ${off}px 0 0 ${shadow}`,
      }}
      aria-label="PeerSignal"
    >
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="#0B0F19">
        <rect x="1.5" y="14" width="3.5" height="8" />
        <rect x="7" y="9.5" width="3.5" height="12.5" />
        <rect x="12.5" y="5" width="3.5" height="17" />
        <rect x="18" y="1.5" width="3.5" height="20.5" />
      </svg>
    </div>
  );
}

export function Brand({ size = 40, tagline = false }: { size?: number; tagline?: boolean }) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  return (
    <div className="flex items-center gap-3">
      <LogoMark size={size} />
      <div className="leading-none">
        <div
          className={`font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-[#111827]'}`}
          style={{ fontSize: Math.round(size * 0.46) }}
        >
          Peer<span style={{ color: isDark ? '#00E5FF' : '#0891B2' }}>Signal</span>
        </div>
        {tagline && (
          <div
            className={`mt-1 font-semibold uppercase ${isDark ? 'text-[#6B7280]' : 'text-[#9CA3AF]'}`}
            style={{ fontSize: Math.max(9, Math.round(size * 0.2)), letterSpacing: '0.04em' }}
          >
            Discover what people really think
          </div>
        )}
      </div>
    </div>
  );
}
