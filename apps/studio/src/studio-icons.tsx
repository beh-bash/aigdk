import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Save as LuSave, Pencil as LuPencil, TriangleAlert as LuTriangleAlert, MousePointer as LuMousePointer, Scan as LuScan, RotateCcw as LuRotateCcw, Trash2 as LuTrash2, Copy as LuCopy, LoaderCircle as LuLoaderCircle, Link2 as LuLink2, Sun as LuSun, Moon as LuMoon, Monitor as LuMonitor, Check as LuCheck, ChevronUp as LuChevronUp, ArrowDown as LuArrowDown, ArrowUp as LuArrowUp, BookOpen as LuBookOpen, Box as LuBox, ChevronDown as LuChevronDown, ChevronRight as LuChevronRight, ExternalLink as LuExternalLink, FileAudio as LuFileAudio, FileImage as LuFileImage, Folder as LuFolder, FolderOpen as LuFolderOpen, GitFork as LuGitFork, GalleryHorizontalEnd as LuGalleryHorizontalEnd, Globe as LuGlobe, History as LuHistory, Image as LuImage, LayoutPanelLeft as LuLayoutPanelLeft, LocateFixed as LuLocateFixed, Maximize as LuMaximize, MessageSquare as LuMessageSquare, Mic as LuMic, MicOff as LuMicOff, Minimize as LuMinimize, Minus as LuMinus, Palette as LuPalette, PanelLeft as LuPanelLeft, PanelRight as LuPanelRight, Play as LuPlay, Plus as LuPlus, RefreshCw as LuRefreshCw, Settings as LuSettings, SlidersHorizontal as LuSlidersHorizontal, Sparkles as LuSparkles, Square as LuSquare, Upload as LuUpload, X as LuX } from 'lucide-react';
import type { IconSet, StudioIconProps } from './icon-types.ts';
import { useAppearance } from './appearance-store.ts';
import { Search as LuSearch } from 'lucide-react';

const IconContext = createContext<IconSet | undefined>(undefined);

export function StudioIconProvider({ children }: { children: ReactNode }) {
  const library = useAppearance(({ appearance, preview }) => preview?.iconLibrary ?? appearance.iconLibrary);
  const [alternates, setAlternates] = useState<typeof import('./alternate-icons.tsx')['iconSets']>();

  useEffect(() => {
    if (library !== 'lucide' && !alternates) {
      void import('./alternate-icons.tsx').then(({ iconSets }) => setAlternates(iconSets)).catch(() => undefined);
    }
  }, [library, alternates]);

  return <IconContext.Provider value={library === 'lucide' ? undefined : alternates?.[library]}>{children}</IconContext.Provider>;
}

function studioIcon(name: keyof IconSet, fallback: IconSet[keyof IconSet]) {
  return function Icon(props: StudioIconProps) {
    const Component = useContext(IconContext)?.[name] ?? fallback;
    return <Component {...props} />;
  };
}

export const ArrowDown = studioIcon('ArrowDown', LuArrowDown);
export const ArrowUp = studioIcon('ArrowUp', LuArrowUp);
export const BookOpen = studioIcon('BookOpen', LuBookOpen);
export const Box = studioIcon('Box', LuBox);
export const ChevronDown = studioIcon('ChevronDown', LuChevronDown);
export const ChevronRight = studioIcon('ChevronRight', LuChevronRight);
export const ExternalLink = studioIcon('ExternalLink', LuExternalLink);
export const FileAudio = studioIcon('FileAudio', LuFileAudio);
export const FileImage = studioIcon('FileImage', LuFileImage);
export const Folder = studioIcon('Folder', LuFolder);
export const FolderOpen = studioIcon('FolderOpen', LuFolderOpen);
export const GitFork = studioIcon('GitFork', LuGitFork);
export const Globe = studioIcon('Globe', LuGlobe);
export const History = studioIcon('History', LuHistory);
export const MediaLibrary = studioIcon('MediaLibrary', LuGalleryHorizontalEnd);
export const Image = studioIcon('Image', LuImage);
export const LayoutPanelLeft = studioIcon('LayoutPanelLeft', LuLayoutPanelLeft);
export const LocateFixed = studioIcon('LocateFixed', LuLocateFixed);
export const Maximize = studioIcon('Maximize', LuMaximize);
export const MessageSquare = studioIcon('MessageSquare', LuMessageSquare);
export const Mic = studioIcon('Mic', LuMic);
export const MicOff = studioIcon('MicOff', LuMicOff);
export const Minimize = studioIcon('Minimize', LuMinimize);
export const Minus = studioIcon('Minus', LuMinus);
export const Palette = studioIcon('Palette', LuPalette);
export const PanelLeft = studioIcon('PanelLeft', LuPanelLeft);
export const PanelRight = studioIcon('PanelRight', LuPanelRight);
export const Play = studioIcon('Play', LuPlay);
export const Plus = studioIcon('Plus', LuPlus);
export const RefreshCw = studioIcon('RefreshCw', LuRefreshCw);
export const Search = studioIcon('Search', LuSearch);
export const Settings = studioIcon('Settings', LuSettings);
export const SlidersHorizontal = studioIcon('SlidersHorizontal', LuSlidersHorizontal);
export const Sparkles = studioIcon('Sparkles', LuSparkles);
export const Square = studioIcon('Square', LuSquare);
export const Upload = studioIcon('Upload', LuUpload);
export const X = studioIcon('X', LuX);

export const Sun = studioIcon('Sun', LuSun);
export const Moon = studioIcon('Moon', LuMoon);
export const Monitor = studioIcon('Monitor', LuMonitor);
export const Check = studioIcon('Check', LuCheck);
export const ChevronUp = studioIcon('ChevronUp', LuChevronUp);

export const Save = studioIcon('Save', LuSave);
export const Pencil = studioIcon('Pencil', LuPencil);
export const TriangleAlert = studioIcon('TriangleAlert', LuTriangleAlert);
export const MousePointer = studioIcon('MousePointer', LuMousePointer);
export const Scan = studioIcon('Scan', LuScan);
export const RotateCcw = studioIcon('RotateCcw', LuRotateCcw);
export const Trash2 = studioIcon('Trash2', LuTrash2);
export const Copy = studioIcon('Copy', LuCopy);
export const LoaderCircle = studioIcon('LoaderCircle', LuLoaderCircle);
export const Link2 = studioIcon('Link2', LuLink2);
