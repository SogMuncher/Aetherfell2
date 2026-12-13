// Words that made-up place names are built from: a first part ({a}) and an ending ({base} = first + ending).
import type { PlaceWords } from '../types';

/** Every first part also reads alone ("The Thorn Stones", "Crow Watch"). */
export const PLACE_WORDS: PlaceWords = {
  first: [
    'Ash', 'Bram', 'Cor', 'Dun', 'El', 'Fen', 'Gar', 'Hal', 'Ire', 'Kel', 'Lor', 'Mor', 'Nor', 'Os', 'Pell', 'Rav', 'Sel', 'Thorn', 'Ul', 'Wyn',
    'Alder', 'Black', 'Brack', 'Cald', 'Crow', 'Dray', 'Eld', 'Glen', 'Grey', 'Hart', 'Hawk', 'Holl', 'Lang', 'Mill', 'Oak', 'Pen', 'Red',
    'Rook', 'Stan', 'Stock', 'Tarn', 'Wil', 'Wolf', 'Yar', 'Bry', 'Ced', 'Ock', 'Wend',
  ],
  last: [
    'brook', 'ford', 'mere', 'wick', 'stead', 'holt', 'hollow', 'gate', 'barrow', 'moor', 'field', 'crest', 'well', 'dell', 'haven', 'reach',
    'ton', 'by', 'ley', 'thorpe', 'worth', 'ham', 'combe', 'den', 'shaw', 'side', 'bury', 'low', 'ridge', 'wood', 'cliff', 'burn',
  ],
};
