import {
  Braces,
  Database,
  FileArchive,
  FileCode2,
  FileCog,
  FileImage,
  FileJson,
  FileQuestion,
  FileText,
  Folder,
  FolderOpen,
  Globe2,
  Palette,
  Settings2,
} from 'lucide-react';
import type { FileCategory } from '../lib/fileTypes';
import { fileCategory, isTextFile } from '../lib/fileTypes';
import { cn } from '../lib/utils';

const CATEGORY_ICONS: Record<FileCategory, typeof FileText> = {
  code: FileCode2,
  web: Globe2,
  markdown: FileText,
  style: Palette,
  config: Settings2,
  data: Database,
  image: FileImage,
  archive: FileArchive,
  text: FileText,
  other: FileQuestion,
};

interface FileIconProps {
  name: string;
  kind?: 'file' | 'dir';
  open?: boolean;
  isMount?: boolean;
  size?: number;
  className?: string;
}

export function FileIcon({ name, kind = 'file', open = false, isMount = false, size = 20, className }: FileIconProps) {
  if (kind === 'dir') {
    const FolderIcon = isMount ? Braces : open ? FolderOpen : Folder;
    return (
      <span className={cn('file-icon file-icon--folder', isMount && 'file-icon--mount', className)} aria-hidden="true">
        <FolderIcon size={size} strokeWidth={1.7} />
      </span>
    );
  }
  const category = fileCategory(name);
  const Icon = category === 'data' && name.toLowerCase().endsWith('.json') ? FileJson
    : category === 'config' && name.startsWith('.') ? FileCog
    : CATEGORY_ICONS[category];
  return (
    <span className={cn('file-icon', `file-icon--${category}`, !isTextFile(name) && category !== 'image' && 'file-icon--binary', className)} aria-hidden="true">
      <Icon size={size} strokeWidth={1.7} />
    </span>
  );
}
