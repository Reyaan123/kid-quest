/**
 * Compatibility shim for the retired Kid Quest art (DESIGN.md 8: no illustrations).
 * `icon(name)` maps the old names onto lucide; critters and scenery render nothing.
 * New code: import from './icons' and './ui'.
 * @deprecated
 */
import {
  BookOpen,
  Calculator,
  Check,
  ChevronLeft,
  Clock,
  Hexagon,
  House,
  icon as lucideIcon,
  LayoutGrid,
  Lock,
  Play,
  Plus,
  School,
  Shapes,
  Share,
  SpellCheck,
  Star,
  Trash2,
  LockOpen,
  Users,
  X,
  type IconNode,
} from './icons'

export type Critter = 'fox' | 'owl' | 'bear' | 'frog' | 'bunny' | 'croc'

/** @deprecated Mascots are retired; renders nothing. */
export function critter(_kind: Critter, _size = 64): string {
  return ''
}

export type IconName =
  | 'home' | 'book' | 'play' | 'game' | 'star' | 'clock' | 'lock' | 'unlock' | 'users' | 'back' | 'close'
  | 'trash' | 'plus' | 'share' | 'spark' | 'check' | 'calc' | 'abc' | 'puzzle' | 'school' | 'cards' | 'bubble'

const MAP: Record<IconName, IconNode> = {
  home: House,
  book: BookOpen,
  play: Play,
  game: LayoutGrid,
  star: Star,
  clock: Clock,
  lock: Lock,
  unlock: LockOpen,
  users: Users,
  back: ChevronLeft,
  close: X,
  trash: Trash2,
  plus: Plus,
  share: Share,
  spark: Star,
  check: Check,
  calc: Calculator,
  abc: SpellCheck,
  puzzle: Shapes,
  school: School,
  cards: LayoutGrid,
  bubble: Hexagon,
}

/** @deprecated Use `icon(Node)` from './icons'. */
export function icon(name: IconName, size = 22): string {
  return lucideIcon(MAP[name], { size })
}

/** @deprecated Decorative scenery is retired; renders nothing. */
export function scenery(): string {
  return ''
}
