// Shapes for gathering, recipes and hauling: what broken stuff yields, a recipe row, a hitch, and their world-wide numbers
import type { SkillId } from '../player';
import type { ItemId, LootId, ThingId } from './ids';
import type { ItemCategory } from './items';

/** What breaking a kind of stuff drops (a material's or a tile's own): a loot table rolled where it gave way. */
export interface YieldDef {
  loot: LootId;
  /** The tool kind (an item's `tool`) that gathers it well: blows land harder and the whole yield drops. */
  tool: string;
  /** Grows by gathering it. */
  skill: SkillId;
  /** Share of each stack still dropped without the right tool (default `rules.gather.without`; 0 = nothing). */
  without?: number;
}

/** One input of a recipe: an item, or anything carrying a tag ("any hide"). */
export interface RecipeTake {
  item?: ItemId;
  tag?: string;
  count: number;
}

/** A recipe: stuff in the bag turned into new stuff over real seconds, with a tool and a skill. */
export interface RecipeDef {
  name: string;
  takes: readonly RecipeTake[];
  /** An item into the bag, or a thing set down in front of you. */
  makes: {
    item?: ItemId;
    thing?: ThingId;
    count?: number;
    /** A cell of the 3D layer laid where you look (`shape`, default cube, turned to face you; `tall` cells stacked up), or with `ground` the ground tile paved. */
    tile?: string;
    shape?: string;
    tall?: number;
    ground?: boolean;
    /** A building (a `structures` recipe) raised in front of you, its door toward you: a kit. */
    structure?: string;
  };
  /** A tool kind that must be in the hands or the bag. */
  tool?: string;
  skill: SkillId;
  /** Least level of `skill` it needs (default 1). */
  level?: number;
  seconds: number;
  /** Needs a fire close by (a lit spot or a thing that burns what touches it). */
  heat?: boolean;
  /** A workplace kind (a thing's `workplace`) that must stand close by: 'bench', 'forge', 'anvil'... */
  at?: string;
  /** A piece of gear: made fine or masterwork by Craft above `level`, crude at the edge of it, each one shaped its own way. */
  grade?: boolean;
  /** Mends the worn piece in your hands with one of its material's `worked` item, at that workplace (no other inputs). */
  mend?: boolean;
  /** Binds a rune stone from the bag into the held piece: every shard (tag 'shard') you carry, up to the strongest, adds strength; may misfire. */
  enchant?: boolean;
  /** Learned by having touched every input (default true). */
  discover?: boolean;
}

/** Pulled behind a body on wheels (a cart): it follows `gap` m back, and drags by its load and the ground. */
export interface HitchDef {
  gap: number;
  /** Slowing per kg of cart and load (times the ground material's `roll`). */
  drag: number;
  /** Farther than this from the puller (stuck at stairs, a wall, deep water) and it comes loose. */
  loose: number;
}

export interface GatherRules {
  /** Blows with the yield's tool hit its stuff this much harder. */
  toolStrike: number;
  /** Wear a tool takes striking its own stuff, as a share of a plain blow's. */
  toolWear: number;
  without: number;
  /** Chance per skill level above 1 of one more of each stack. */
  perLevel: number;
  /** Skill experience per yield. */
  xp: number;
}

export interface CarryRules {
  /** Load (kg) before you slow: base + might and Labour levels. */
  base: number;
  perMight: number;
  perLabour: number;
  /** Labour experience per second walking while loaded past half the limit or pulling. */
  xp: number;
}

export interface CraftRules {
  /** Metres from where you began before the work pauses. */
  reach: number;
  /** Skill experience per second of work. */
  xp: number;
  /** Each level above the recipe's makes it this share quicker (at most half). */
  faster: number;
  /** Metres around you a fire or a workplace counts for `heat` and `at` recipes. */
  heatReach: number;
  /** Seconds spent watching a crafter at their workplace that teach you one of their recipes. */
  watch: number;
  /** Metres your gaze reaches when laying a cell; metres ahead a kit's door stands. */
  placeReach: number;
  kitDistance: number;
  /** Ticks of work between one stroke and the next (the tap, saw or hammer you hear and the dust you see). */
  stroke: number;
  /** Holding the button down lays the held piece again every `lay` ticks where it can go (the first repeat waits twice as long). */
  lay: number;
  /** A kit's frame rises `cells` cells a stroke for each pair of hands standing within `reach` m of its ground. */
  raise: { cells: number; reach: number };
  /** Graded gear: chance of crude at the needed level, and levels above it for fine and masterwork. */
  grade: { crude: number; fine: number; master: number };
  /** Enchanting misfires (the rune bursts) by this chance, plus per strength, less per level of skill above the recipe's. */
  misfire: { base: number; perStrength: number; perLevel: number; radius: number };
}

/** What a recipe makes, as the making window groups it. */
export type CraftMakes = 'item' | 'thing' | 'tile' | 'ground' | 'structure';

/**
 * A dropdown heading in the making window. A recipe sits under the first group whose every given rule it meets
 * (inside one list, any entry will do); a group with no rules takes whatever is left.
 */
export interface CraftGroupDef {
  name: string;
  makes?: readonly CraftMakes[];
  /** The made item's category. */
  category?: readonly ItemCategory[];
  /** A trait on the made item or thing ('light', 'workplace', 'armour'...). */
  has?: readonly string[];
  /** A recipe flag. */
  work?: readonly ('mend' | 'enchant' | 'grade')[];
}
