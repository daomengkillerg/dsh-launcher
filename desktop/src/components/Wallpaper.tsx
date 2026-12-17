import type { ReactElement } from 'react';
import type { WallpaperId } from '../types';
import { cn } from '../lib/utils';

function Aurora() {
  const stars = [
    [120, 110, 1.4], [270, 190, 1], [420, 80, 1.5], [560, 160, 1], [700, 70, 1.2], [880, 150, 1.6], [1020, 90, 1],
    [1180, 200, 1.3], [1340, 100, 1.1], [1480, 190, 1.5], [210, 330, 0.9], [480, 290, 1.1], [790, 310, 0.9],
    [1110, 300, 1.1], [1400, 350, 0.9], [630, 240, 1.1], [960, 240, 0.9], [80, 250, 0.9], [1520, 280, 1],
  ];
  return (
    <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" role="presentation">
      <defs>
        <linearGradient id="au-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#050a18" />
          <stop offset="0.55" stopColor="#0a1832" />
          <stop offset="1" stopColor="#101c32" />
        </linearGradient>
        <radialGradient id="au-glow" cx="55%" cy="20%" r="65%">
          <stop offset="0" stopColor="#2a5c9e" stopOpacity="0.42" />
          <stop offset="0.55" stopColor="#152753" stopOpacity="0.16" />
          <stop offset="1" stopColor="#050a18" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="au-ribbon1" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#58f0cd" stopOpacity="0" />
          <stop offset="0.22" stopColor="#58f0cd" stopOpacity="0.82" />
          <stop offset="0.52" stopColor="#6ca4ff" stopOpacity="0.72" />
          <stop offset="0.8" stopColor="#a583ff" stopOpacity="0.64" />
          <stop offset="1" stopColor="#ff95d8" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="au-ribbon2" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3fd4ff" stopOpacity="0" />
          <stop offset="0.35" stopColor="#4fe6c6" stopOpacity="0.45" />
          <stop offset="0.7" stopColor="#8680ff" stopOpacity="0.42" />
          <stop offset="1" stopColor="#8680ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="au-mountain1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#112443" />
          <stop offset="1" stopColor="#070f1e" />
        </linearGradient>
        <linearGradient id="au-mountain2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a1528" />
          <stop offset="1" stopColor="#040812" />
        </linearGradient>
        <filter id="au-blur-lg" x="-30%" y="-50%" width="160%" height="200%">
          <feGaussianBlur stdDeviation="42" />
        </filter>
        <filter id="au-blur-sm" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="15" />
        </filter>
      </defs>
      <rect width="1600" height="1000" fill="url(#au-sky)" />
      <rect width="1600" height="1000" fill="url(#au-glow)" />
      <g fill="#ffffff">
        {stars.map(([cx, cy, r], index) => (
          <circle key={index} cx={cx} cy={cy} r={r} opacity={0.34 + ((index * 17) % 5) * 0.11} />
        ))}
      </g>
      <g className="wallpaper__aurora">
        <path d="M-180 390C120 150 350 560 640 300S1120 170 1510 410" fill="none" stroke="url(#au-ribbon1)" strokeWidth="156" opacity="0.82" filter="url(#au-blur-lg)" />
        <path d="M-160 610C150 420 430 690 750 470S1210 400 1780 580" fill="none" stroke="url(#au-ribbon2)" strokeWidth="80" opacity="0.62" filter="url(#au-blur-lg)" />
        <path d="M120 560C380 360 630 590 870 400S1330 350 1650 480" fill="none" stroke="url(#au-ribbon1)" strokeWidth="24" opacity="0.36" filter="url(#au-blur-sm)" />
      </g>
      <path d="M0 790L180 690L330 748L520 600L690 728L860 630L1040 742L1210 654L1400 760L1600 660V1000H0Z" fill="url(#au-mountain1)" opacity="0.92" />
      <path d="M0 872L170 806L370 862L550 772L760 874L940 800L1140 872L1320 804L1510 884L1600 840V1000H0Z" fill="url(#au-mountain2)" />
      <path d="M0 946C320 904 520 956 820 930S1350 910 1600 942V1000H0Z" fill="#03060d" />
    </svg>
  );
}

function Dune() {
  return (
    <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" role="presentation">
      <defs>
        <linearGradient id="du-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#131b46" />
          <stop offset="0.42" stopColor="#633b63" />
          <stop offset="0.72" stopColor="#e07a64" />
          <stop offset="1" stopColor="#f6bd74" />
        </linearGradient>
        <radialGradient id="du-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff4d6" />
          <stop offset="0.45" stopColor="#ffd58c" />
          <stop offset="1" stopColor="#ff9e6b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="du-dune1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c97054" />
          <stop offset="1" stopColor="#6e334f" />
        </linearGradient>
        <linearGradient id="du-dune2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9a4d4d" />
          <stop offset="1" stopColor="#3b2045" />
        </linearGradient>
        <linearGradient id="du-dune3" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#552a48" />
          <stop offset="1" stopColor="#1d1531" />
        </linearGradient>
      </defs>
      <rect width="1600" height="1000" fill="url(#du-sky)" />
      <g opacity="0.5" fill="#ffe2c4">
        <circle cx="220" cy="170" r="1.4" /><circle cx="400" cy="90" r="1.1" /><circle cx="610" cy="160" r="1" /><circle cx="920" cy="80" r="1.2" />
        <circle cx="1180" cy="180" r="1.3" /><circle cx="1420" cy="100" r="1" /><circle cx="780" cy="230" r="0.9" />
      </g>
      <circle cx="1050" cy="540" r="250" fill="url(#du-sun)" opacity="0.95" />
      <circle cx="1050" cy="540" r="96" fill="#ffe8b8" opacity="0.95" />
      <path d="M0 650C280 600 520 680 820 610S1320 580 1600 650V1000H0Z" fill="url(#du-dune1)" />
      <path d="M0 742C240 650 450 760 730 700S1220 690 1600 752V1000H0Z" fill="url(#du-dune2)" />
      <path d="M0 842C330 760 550 862 880 800S1330 800 1600 862V1000H0Z" fill="url(#du-dune3)" />
      <path d="M0 936C400 880 700 950 1000 920S1420 920 1600 944V1000H0Z" fill="#140f25" />
    </svg>
  );
}

function Ocean() {
  return (
    <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" role="presentation">
      <defs>
        <linearGradient id="oc-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#06152e" />
          <stop offset="0.55" stopColor="#0c3354" />
          <stop offset="1" stopColor="#12607c" />
        </linearGradient>
        <radialGradient id="oc-glow" cx="50%" cy="62%" r="52%">
          <stop offset="0" stopColor="#5be4ea" stopOpacity="0.45" />
          <stop offset="0.55" stopColor="#1f8fbd" stopOpacity="0.18" />
          <stop offset="1" stopColor="#06152e" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="oc-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0c5574" />
          <stop offset="1" stopColor="#041221" />
        </linearGradient>
        <linearGradient id="oc-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9cf7ff" stopOpacity="0.34" />
          <stop offset="1" stopColor="#9cf7ff" stopOpacity="0" />
        </linearGradient>
        <filter id="oc-blur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="24" />
        </filter>
      </defs>
      <rect width="1600" height="1000" fill="url(#oc-sky)" />
      <rect width="1600" height="1000" fill="url(#oc-glow)" />
      <ellipse cx="800" cy="610" rx="520" ry="110" fill="#7aeeff" opacity="0.25" filter="url(#oc-blur)" className="wallpaper__pulse" />
      <g opacity="0.22" fill="url(#oc-beam)">
        <path d="M680 610L380 1000H580L760 610Z" />
        <path d="M760 610L760 1000H920L850 610Z" />
        <path d="M830 610L1080 1000H1260L900 610Z" />
      </g>
      <path d="M0 638C250 600 470 660 760 630S1280 612 1600 640V1000H0Z" fill="url(#oc-water)" />
      <g fill="none" stroke="#7de8f4" opacity="0.2">
        <path d="M0 700C240 660 480 728 760 694S1280 674 1600 704" strokeWidth="2" />
        <path d="M0 766C300 720 560 796 870 760S1370 742 1600 772" strokeWidth="2" />
        <path d="M0 842C360 794 610 870 980 832S1430 824 1600 842" strokeWidth="2" />
        <path d="M0 924C360 880 700 948 1100 916S1460 914 1600 930" strokeWidth="2" />
      </g>
      <g stroke="#b6fbff" fill="none" strokeLinecap="round" opacity="0.36">
        <path d="M220 690Q330 664 440 690" strokeWidth="3" />
        <path d="M1000 700Q1140 670 1280 702" strokeWidth="3" />
        <path d="M590 790Q700 762 820 792" strokeWidth="2.5" />
        <path d="M1120 822Q1210 800 1300 824" strokeWidth="2.5" />
      </g>
      <g fill="#c7fdff" opacity="0.5">
        <circle cx="240" cy="150" r="1.3" /><circle cx="470" cy="100" r="1" /><circle cx="860" cy="90" r="1.2" /><circle cx="1230" cy="140" r="1.4" /><circle cx="1430" cy="90" r="1" />
      </g>
    </svg>
  );
}

function Graphite() {
  return (
    <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" role="presentation">
      <defs>
        <linearGradient id="gr-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#090c13" />
          <stop offset="1" stopColor="#161b27" />
        </linearGradient>
        <radialGradient id="gr-glow1" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#7a8cff" stopOpacity="0.44" />
          <stop offset="0.5" stopColor="#4c5fd6" stopOpacity="0.12" />
          <stop offset="1" stopColor="#4c5fd6" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="gr-glow2" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#5fe2d0" stopOpacity="0.3" />
          <stop offset="1" stopColor="#5fe2d0" stopOpacity="0" />
        </radialGradient>
        <pattern id="gr-grid" width="64" height="64" patternUnits="userSpaceOnUse">
          <path d="M64 0H0V64" fill="none" stroke="#ffffff" strokeOpacity="0.045" strokeWidth="1" />
        </pattern>
        <filter id="gr-blur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="36" />
        </filter>
      </defs>
      <rect width="1600" height="1000" fill="url(#gr-bg)" />
      <rect width="1600" height="1000" fill="url(#gr-grid)" />
      <ellipse cx="1220" cy="270" rx="380" ry="320" fill="url(#gr-glow1)" className="wallpaper__float" />
      <ellipse cx="340" cy="760" rx="340" ry="260" fill="url(#gr-glow2)" />
      <g fill="none" stroke="#aab7ff" strokeOpacity="0.24">
        <circle cx="1220" cy="270" r="160" strokeWidth="1.4" />
        <circle cx="1220" cy="270" r="242" strokeWidth="1" strokeDasharray="4 12" />
        <circle cx="1220" cy="270" r="330" strokeWidth="1" strokeOpacity="0.12" />
      </g>
      <g transform="translate(1220 270)">
        <rect x="-74" y="-74" width="148" height="148" rx="44" transform="rotate(18)" fill="none" stroke="#a9b8ff" strokeOpacity="0.6" strokeWidth="1.5" />
        <rect x="-46" y="-46" width="92" height="92" rx="28" transform="rotate(45)" fill="#7d8dff" fillOpacity="0.12" stroke="#7d8dff" strokeOpacity="0.55" strokeWidth="1.5" />
        <circle r="12" fill="#9aaaff" />
      </g>
      <g fill="#cbd4ff" fillOpacity="0.5">
        <circle cx="180" cy="180" r="2" /><circle cx="420" cy="280" r="1.5" /><circle cx="680" cy="140" r="1.4" /><circle cx="860" cy="400" r="1.8" /><circle cx="1450" cy="620" r="1.6" /><circle cx="150" cy="540" r="1.4" />
      </g>
      <path d="M0 880L240 780L430 850L700 720L930 846L1180 760L1430 860L1600 800V1000H0Z" fill="#070a11" opacity="0.86" />
    </svg>
  );
}

function Dawn() {
  return (
    <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" role="presentation">
      <defs>
        <linearGradient id="da-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bfd7ff" />
          <stop offset="0.45" stopColor="#e5d5f7" />
          <stop offset="0.78" stopColor="#ffe0d0" />
          <stop offset="1" stopColor="#fff2d9" />
        </linearGradient>
        <radialGradient id="da-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor="#fff4cf" />
          <stop offset="1" stopColor="#ffd8b2" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="da-hill1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c3b5e8" />
          <stop offset="1" stopColor="#9a92d2" />
        </linearGradient>
        <linearGradient id="da-hill2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9e9bd8" />
          <stop offset="1" stopColor="#6f75bd" />
        </linearGradient>
        <linearGradient id="da-hill3" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#737cc0" />
          <stop offset="1" stopColor="#4e5a9c" />
        </linearGradient>
        <filter id="da-cloud" x="-30%" y="-50%" width="160%" height="200%">
          <feGaussianBlur stdDeviation="18" />
        </filter>
      </defs>
      <rect width="1600" height="1000" fill="url(#da-sky)" />
      <circle cx="1120" cy="480" r="310" fill="url(#da-sun)" opacity="0.9" />
      <circle cx="1120" cy="480" r="86" fill="#fffaf0" opacity="0.9" />
      <g fill="#ffffff" opacity="0.62" filter="url(#da-cloud)">
        <ellipse cx="330" cy="250" rx="220" ry="54" />
        <ellipse cx="510" cy="300" rx="160" ry="42" opacity="0.8" />
        <ellipse cx="1280" cy="220" rx="190" ry="44" opacity="0.72" />
        <ellipse cx="820" cy="380" rx="140" ry="34" opacity="0.6" />
      </g>
      <path d="M0 760C280 650 540 760 830 680S1310 660 1600 760V1000H0Z" fill="url(#da-hill1)" opacity="0.9" />
      <path d="M0 842C260 750 530 860 810 786S1310 770 1600 850V1000H0Z" fill="url(#da-hill2)" />
      <path d="M0 916C330 834 590 936 930 878S1370 876 1600 926V1000H0Z" fill="url(#da-hill3)" />
    </svg>
  );
}

const WALLPAPER_RENDERERS: Record<WallpaperId, () => ReactElement> = {
  aurora: Aurora,
  dune: Dune,
  ocean: Ocean,
  graphite: Graphite,
  dawn: Dawn,
};

export const WALLPAPERS: Array<{ id: WallpaperId; name: string; subtitle: string }> = [
  { id: 'aurora', name: '极光', subtitle: 'Aurora' },
  { id: 'dune', name: '暮色沙丘', subtitle: 'Dune' },
  { id: 'ocean', name: '深海微光', subtitle: 'Ocean' },
  { id: 'graphite', name: '石墨星环', subtitle: 'Graphite' },
  { id: 'dawn', name: '晨雾山丘', subtitle: 'Dawn' },
];

interface WallpaperProps {
  id: WallpaperId;
  animate?: boolean;
  className?: string;
}

export function Wallpaper({ id, animate = true, className }: WallpaperProps) {
  const Renderer = WALLPAPER_RENDERERS[id] || Aurora;
  return (
    <div className={cn('wallpaper', `wallpaper--${id}`, !animate && 'is-static', className)} aria-hidden="true">
      <Renderer />
    </div>
  );
}
