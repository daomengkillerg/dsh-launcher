import {
  Calculator,
  Code2,
  Compass,
  FolderOpen,
  Image as ImageIcon,
  Rocket,
  SlidersHorizontal,
  Sparkles,
  SquareTerminal,
  type LucideIcon,
} from 'lucide-react';
import type { AppId } from '../types';
import { cn } from '../lib/utils';

const APP_ICONS: Record<AppId, LucideIcon> = {
  welcome: Sparkles,
  files: FolderOpen,
  browser: Compass,
  editor: Code2,
  terminal: SquareTerminal,
  settings: SlidersHorizontal,
  dsh: Rocket,
  calculator: Calculator,
  image: ImageIcon,
};

interface AppIconProps {
  appId: AppId;
  size?: number;
  className?: string;
}

export function AppIcon({ appId, size = 44, className }: AppIconProps) {
  const Icon = APP_ICONS[appId];
  return (
    <span
      className={cn('app-icon', `app-icon--${appId}`, className)}
      style={{ width: size, height: size, borderRadius: Math.max(8, Math.round(size * 0.27)) }}
      aria-hidden="true"
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={1.85} />
      <span className="app-icon__shine" />
    </span>
  );
}
