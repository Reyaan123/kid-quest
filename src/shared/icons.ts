/**
 * lucide wrapper (DESIGN.md 7; v2: line icons read as SF Symbols, 1.75-2 px strokes). Import icon nodes from here (spec names) and render with `icon()`.
 * Only the nodes re-exported below end up in the bundle (lucide is side-effect free ESM).
 *
 *   import { icon, Clock } from '../shared/icons'
 *   icon(Clock)                         // 20 px, aria-hidden
 *   icon(Clock, { size: 16 })
 *   icon(Lock, { size: 32, label: 'Locked' })   // role="img" + <title>
 */
import type { IconNode } from 'lucide'
import { esc } from './dom'

export type { IconNode }

export {
  AppWindow,
  BookOpen,
  Calculator,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  CirclePlay,
  Clapperboard,
  Clock,
  Copy,
  Delete,
  Eye,
  EyeOff,
  Grid3x3,
  Hand,
  Hexagon,
  House,
  Info,
  LayoutGrid,
  Leaf,
  Lightbulb,
  Link,
  List,
  ListChecks,
  Lock,
  LockOpen,
  Minus,
  Moon,
  NotebookPen,
  Pause,
  Play,
  Plus,
  RotateCw,
  School,
  Search,
  Settings,
  Shapes,
  Share,
  SlidersHorizontal,
  SpellCheck,
  Square,
  SquarePlus,
  Star,
  Sun,
  TabletSmartphone,
  Triangle,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  // lucide 1.x renamed these; keep the DESIGN.md names.
  Trash as Trash2,
  TriangleExclamationPoint as TriangleAlert,
} from 'lucide'

export interface IconOptions {
  /** Pixel size: 16 chips, 20 UI default, 24 tab bar / parent rows, 28 child subject squares, 32 states. */
  size?: number
  /** Accessible name. Without it the icon is decorative (aria-hidden). */
  label?: string
  /** Extra class names on the <svg>. */
  className?: string
}

const ATTR_NAME = /^[a-zA-Z][\w:-]*$/

function renderNode(node: IconNode): string {
  return node
    .map(([tag, attrs]) => {
      const pairs = Object.entries(attrs ?? {})
        .filter(([k]) => ATTR_NAME.test(k))
        .map(([k, v]) => `${k}="${esc(String(v))}"`)
        .join(' ')
      return `<${tag} ${pairs}/>`
    })
    .join('')
}

/**
 * SF Symbols-like weight: 2 px up to 24 px, 1.75 at 28 px and up, so large glyphs keep the same
 * visual weight as the text beside them.
 */
export function strokeFor(size: number): number {
  return size >= 28 ? 1.75 : 2
}

export function icon(node: IconNode, options: IconOptions = {}): string {
  const size = options.size ?? 20
  const cls = ['icon', options.className].filter(Boolean).join(' ')
  const a11y = options.label ? `role="img" aria-label="${esc(options.label)}"` : 'aria-hidden="true" focusable="false"'
  const title = options.label ? `<title>${esc(options.label)}</title>` : ''
  return (
    `<svg class="${esc(cls)}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" ` +
    `fill="none" stroke="currentColor" stroke-width="${strokeFor(size)}" stroke-linecap="round" stroke-linejoin="round" ${a11y}>` +
    `${title}${renderNode(node)}</svg>`
  )
}
