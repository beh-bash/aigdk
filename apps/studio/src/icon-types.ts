import type { ComponentType, SVGProps } from 'react';

export type StudioIconProps = Pick<SVGProps<SVGSVGElement>, 'aria-hidden' | 'className'> & { size?: string | number };
export type StudioIcon = ComponentType<StudioIconProps>;
export type IconSet = Record<'Sun' | 'Moon' | 'Monitor' | 'Check' | 'ChevronUp' | 'Save' | 'Pencil' | 'TriangleAlert' | 'MousePointer' | 'Scan' | 'RotateCcw' | 'Trash2' | 'Copy' | 'LoaderCircle' | 'Link2' | 'ArrowDown' | 'ArrowUp' | 'BookOpen' | 'Box' | 'ChevronDown' | 'ChevronRight' | 'ExternalLink' | 'FileAudio' | 'FileImage' | 'Folder' | 'FolderOpen' | 'GitFork' | 'Globe' | 'History' | 'Image' | 'LayoutPanelLeft' | 'LocateFixed' | 'Maximize' | 'MediaLibrary' | 'MessageSquare' | 'Mic' | 'MicOff' | 'Minimize' | 'Minus' | 'Palette' | 'PanelLeft' | 'PanelRight' | 'Play' | 'Plus' | 'RefreshCw' | 'Search' | 'Settings' | 'SlidersHorizontal' | 'Sparkles' | 'Square' | 'Upload' | 'X', StudioIcon>;
