// What each kind of event does to a place's record (sim/places): safety, purse, the party's standing, and how folk tell it
import type { PlaceEventDef } from '../types';

/** Notes come from raids, sky companies, errands, deaths and the party's deeds; a row's `told` is how the place's folk speak of it. */
export const PLACE_EVENTS: Record<string, PlaceEventDef> = {
  raided: { safety: -0.45, take: 0.3, told: 'Raiders fell on us {when}. We are still counting what they took.' },
  skyRaided: { safety: -0.4, take: 0.25, told: 'The {by} came down out of the sky {when} and robbed us blind.' },
  skyTrade: { coin: 30, safety: 0.05, told: 'Traders off the {by} came through {when}. Good silver changed hands.' },
  skyResupply: { coin: 12, told: 'The {by} put in {when} for food. They paid fair.' },
  killed: { safety: -0.15, told: 'We lost one of ours to {by} {when}.' },
  murdered: { safety: -0.2, standing: -0.6, wanted: true, told: '{by} killed one of ours {when}. Nobody here forgets that.' },
  slain: { safety: -0.2, told: 'One of ours was found dead {when}. Nobody saw who did it.' },
  thieved: { standing: -0.15, wanted: true, told: '{by} was caught stealing from us {when}.' },
  paid: { standing: 0.08, wanted: false, told: '{by} paid what they owed the watch {when}.' },
  heardKilled: { standing: -0.2, bounty: 120, told: 'Travellers say {by} killed a man in some other town.' },
  heardThieved: { standing: -0.06, bounty: 15, told: 'Word came down the road that {by} has light fingers.' },
  died: {},
  buried: { buries: true, told: 'We buried {by} by the {place} road {when}.' },
  burnt: { safety: -0.05, told: 'Fire took part of the town {when}. We are mending it as we can.' },
  mended: { safety: 0.04, told: 'The last of the fire damage was mended {when}.' },
  lost: { safety: -0.05, told: '{by} went out {when} and never came back.' },
  defended: { safety: 0.05, standing: 0.12, told: '{by} stood with us against the raiders {when}.' },
  repelled: { safety: 0.05, told: '{by} came at us {when}, but our folk drove them off.' },
  settled: { told: 'A new family moved into the empty house {when}.' },
  stocked: {},
  caravanTrade: { coin: 25, safety: 0.03, told: '{by} came in {when} with carts of goods.' },
  caravanLost: { safety: -0.08, told: '{by} never got here {when}. Raiders on the road, folk say.' },
  hungry: { safety: -0.05, told: 'The larder ran dry {when}. We are on short rations.' },
  show: { safety: 0.05, told: '{by} played the square {when}. Folk still hum the tunes.' },
  pilgrimsBack: { told: '{by} came back from their pilgrimage {when}, all of them. They say the road out there is quiet now.' },
  caravanTaken: { safety: -0.05, told: '{by} fell on a caravan out on the road {when}. Nobody is safe out there.' },
  bandBroken: { safety: 0.08, told: '{by} broke up a raider band out past the fields {when}.' },
  helped: { standing: 0.25, told: '{by} did us a good turn {when}.' },
};
