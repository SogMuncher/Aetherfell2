// Name styles: lists of name parts and patterns that join them; generic code fills one pattern per name (types/defs/sites.ts NameStyle).
import type { NameStyle } from '../types';

/** Every first part also reads alone ("The Thorn Stones", "Crow Watch"). */
const PLACE_FIRST: readonly string[] = [
  'Ash', 'Bram', 'Cor', 'Dun', 'El', 'Fen', 'Gar', 'Hal', 'Ire', 'Kel', 'Lor', 'Mor', 'Nor', 'Os', 'Pell', 'Rav', 'Sel', 'Thorn', 'Ul', 'Wyn',
  'Alder', 'Black', 'Brack', 'Cald', 'Crow', 'Dray', 'Eld', 'Glen', 'Grey', 'Hart', 'Hawk', 'Holl', 'Lang', 'Mill', 'Oak', 'Pen', 'Red',
  'Rook', 'Stan', 'Stock', 'Tarn', 'Wil', 'Wolf', 'Yar', 'Bry', 'Ced', 'Ock', 'Wend',
];

const PLACE_LAST: readonly string[] = [
  'brook', 'ford', 'mere', 'wick', 'stead', 'holt', 'hollow', 'gate', 'barrow', 'moor', 'field', 'crest', 'well', 'dell', 'haven', 'reach',
  'ton', 'by', 'ley', 'thorpe', 'worth', 'ham', 'combe', 'den', 'shaw', 'side', 'bury', 'low', 'ridge', 'wood', 'cliff', 'burn',
];

// Shuffled so neighbours rarely share a first letter; a length coprime with 3 keeps each town's names apart.
const GIVEN: readonly string[] = [
  'Cuthbert', 'Arn', 'Yarrow', 'Saffi', 'Prudence', 'Rosamund', 'Alwin', 'Una', 'Wilmot', 'Brenna', 'Annis',
  'Aldric', 'Kit', 'Odo', 'Ardith', 'Hale', 'Bede', 'Fulk', 'Peregrine', 'Quenna', 'Godwin', 'Cedric', 'Hester',
  'Ebba', 'Osric', 'Greer', 'Kestrel', 'Colm', 'Rook', 'Verity', 'Mabel', 'Moll', 'Farrow', 'Joan', 'Thea', 'Wren',
  'Margery', 'Tobin', 'Jago', 'Bryony', 'Agnes', 'Swithin', 'Della', 'Kenric', 'Clemence', 'Nell', 'Leofric',
  'Dagny', 'Ivo', 'Sigrid', 'Garth', 'Lark', 'Jessamy', 'Ansel', 'Ulric', 'Emmet', 'Dunstan', 'Merrick', 'Nesta',
  'Radulf', 'Freya', 'Hilda', 'Dorcas', 'Elspeth', 'Oswin', 'Tamsin', 'Ruth', 'Eadric', 'Sabine', 'Fenwick', 'Orrin',
  'Wat', 'Winifred', 'Perrin', 'Tilda', 'Bram', 'Piety', 'Nyle', 'Thurstan', 'Idony', 'Mott', 'Selwyn', 'Cade',
  'Isolde', 'Huw', 'Ingrid', 'Linnet', 'Edda', 'Bertram', 'Lorna', 'Hobb', 'Orla', 'Gisela', 'Marrow', 'Mildred',
  'Jory', 'Gwen', 'Rowan', 'Harald', 'Wendel', 'Esme',
];

/** Families: a town's couples and their children share one. */
const FAMILY: readonly string[] = [
  'Barrow', 'Thatcher', 'Hollis', 'Pike', 'Marsh', 'Quill', 'Underhill', 'Croft', 'Weaver', 'Sallow', 'Penrose', 'Fletcher', 'Ashby', 'Goodwin',
  'Tanner', 'Rusk', 'Lockwood', 'Byrd', 'Hearne', 'Osgood', 'Vance', 'Mallow', 'Cooper', 'Strand', 'Eastling', 'Nettle', 'Grieve', 'Wainwright',
  'Dunmore', 'Yates', 'Fairlie', 'Hobson', 'Brackett', 'Tallis', 'Reeve', 'Copse', 'Larkin', 'Stoddard', 'Merrow', 'Finch', 'Islip', 'Drover',
  'Kemble', 'Sexton', 'Whitlow', 'Appleby', 'Redfern', 'Gorse', 'Millward', 'Chandler', 'Oakes', 'Varley', 'Tiller',
];

/**
 * 'place' makes the {base} of a place name ("Ashford"); a site's own `name` patterns wrap it and may use its parts ({a}).
 * 'folk' names villagers; a site can name its folk by another style (`SiteDef.folk`).
 */
export const NAME_STYLES: Readonly<Record<string, NameStyle>> = {
  place: { parts: { a: PLACE_FIRST, b: PLACE_LAST }, patterns: ['{a}{b}'] },
  folk: { parts: { given: GIVEN, family: FAMILY }, patterns: ['{given} {family}'] },
  placeRime: { parts: { a: ['Hvit', 'Skar', 'Ulf', 'Is', 'Rim', 'Nord', 'Hrafn', 'Vetr', 'Bjarn', 'Sno', 'Fjal', 'Grim', 'Skeld', 'Jok', 'Varg', 'Hale'], b: ['heim', 'vik', 'fell', 'gard', 'stad', 'holm', 'nes', 'dal', 'skog', 'hall'] }, patterns: ['{a}{b}'] },
  folkRime: { parts: { given: ['Aud', 'Brand', 'Dagrun', 'Eirik', 'Frode', 'Gudrun', 'Halvar', 'Inga', 'Ketil', 'Liv', 'Orm', 'Ragna', 'Signe', 'Tove', 'Ulfhild', 'Vigdis', 'Yrsa', 'Asmund', 'Bodil', 'Einar', 'Solveig', 'Torsten', 'Runa', 'Skadi', 'Hakon', 'Embla'], family: ['Snowblind', 'Longwinter', 'Sealbone', 'Whitehand', 'Icewright', 'Frostmark', 'Paleaxe', 'Northwake', 'Wolfkin', 'Emberkeep', 'Deepdrift', 'Coldhearth'] }, patterns: ['{given} {family}'] },
  placeCinder: { parts: { a: ['Slag', 'Cinder', 'Coal', 'Forge', 'Kiln', 'Smelt', 'Soot', 'Anvil', 'Brand', 'Scoria', 'Flue', 'Tong', 'Bellow', 'Clinker'], b: ['pit', 'mouth', 'hold', 'gate', 'works', 'deep', 'stack', 'rise', 'cut', 'hearth'] }, patterns: ['{a}{b}'] },
  folkCinder: { parts: { given: ['Brann', 'Cole', 'Dross', 'Ferra', 'Galena', 'Hodge', 'Iron', 'Jasper', 'Kerr', 'Lode', 'Magna', 'Nickel', 'Onyx', 'Pyra', 'Quench', 'Rhod', 'Sela', 'Tarn', 'Umber', 'Vulka', 'Wrought', 'Zinna', 'Basil', 'Tempra'], family: ['Hammerfall', 'Blackhand', 'Ashwright', 'Quencher', 'Bellows', 'Slagborn', 'Hotfoot', 'Tongs', 'Ironmonger', 'Redhearth', 'Sootson', 'Strikefire'] }, patterns: ['{given} {family}'] },
  placeSalt: { parts: { a: ['Azar', 'Bel', 'Cas', 'Dham', 'Esh', 'Fara', 'Has', 'Ishk', 'Jal', 'Kash', 'Mir', 'Naz', 'Qas', 'Sab', 'Tam', 'Zar'], b: ['ir', 'una', 'ett', 'ara', 'abad', 'in', 'ora', 'ul', 'esh', 'amar'] }, patterns: ['{a}{b}'] },
  folkSalt: { parts: { given: ['Amira', 'Basim', 'Cemre', 'Dalia', 'Esra', 'Farid', 'Ghada', 'Hamza', 'Idris', 'Jamila', 'Karim', 'Leyla', 'Murad', 'Nadia', 'Omar', 'Parisa', 'Qadir', 'Rania', 'Samir', 'Tariq', 'Yasmin', 'Zahra', 'Yusuf', 'Soraya'], family: ['of the Well', 'Moonwalker', 'Whitemantle', 'Saltborn', 'Nightcaller', 'of Nine Cups', 'Shadeseeker', 'Starreader', 'Drywater', 'Longshadow', 'of the Pans', 'Lampless'] }, patterns: ['{given} {family}'] },
  placeGloam: { parts: { a: ['Hush', 'Murk', 'Dim', 'Moss', 'Rot', 'Spore', 'Damp', 'Loam', 'Fold', 'Gill', 'Veil', 'Under', 'Mould', 'Still'], b: ['cap', 'root', 'shade', 'hollow', 'stem', 'nook', 'sigh', 'bed', 'mere', 'eave'] }, patterns: ['{a}{b}'] },
  folkGloam: { parts: { given: ['Ash', 'Bryn', 'Cicely', 'Dew', 'Elva', 'Fenn', 'Gossamer', 'Hazel', 'Ivy', 'Juniper', 'Lichen', 'Maeve', 'Nettle', 'Oona', 'Puck', 'Quill', 'Rue', 'Sorrel', 'Tansy', 'Umbra', 'Vesper', 'Willow', 'Yew', 'Moth'], family: ['Softstep', 'Lowvoice', 'Gillwright', 'Capper', 'Lanternless', 'Mosswife', 'Listener', 'Rootkin', 'Undershade', 'Palehand', 'Sporrow', 'Dampcloak'] }, patterns: ['{given} {family}'] },
  given: { parts: { given: GIVEN }, patterns: ['{given}'] },
};
