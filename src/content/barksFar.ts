// What people say of the far countries: on coming into one, about their days there, and to anyone going home (content/countries.ts)
import type { BarkSet } from '../types';

/** `enter.<country>` crossing into it, `enter.home` into the country they were born in, `leave` back on plain land; `land.<country>` idle there, in place of talk of the season. */
export const FAR_TALK: BarkSet = {
  'enter.rime': ['Gods, that wind has teeth.', 'We should have bought more food.', 'I can see my breath freeze.', 'Nobody lives out here for the weather.', 'Keep moving. If you stop here, you stay here.'],
  'enter.cinder': ['The ground is warm. Why is the ground warm?', 'Do not light anything. Please.', 'It smells like a forge.', 'My eyes are stinging already.', 'If the grass catches, run for bare rock.'],
  'enter.salt': ['There is no shade. Anywhere.', 'How much water have we got?', 'My lips are cracking already.', 'Let us wait for dark. I mean it.', 'That white hurts to look at.'],
  'enter.gloam': ['Shh. Keep your voice down.', 'Is it evening already? No... it is just the wood.', 'Do not kick the round ones.', 'Something is listening. I can feel it.', 'I have never seen a mushroom I could climb.'],
  'enter.home': ['Home! I would know that air anywhere.', 'I was born not far from here, you know.', 'This is my country. Let me do the talking.', 'Now you will see how sensible people live.'],
  leave: ['Good plain grass. I could kiss it.', 'Well, we are out the other side of that.', 'I will be telling that one for years.', 'Ordinary weather. How I missed you.'],
  'land.rime': ['Fire is banked, door is on the latch. That is all a person needs.', 'The herd is moving north. Meat will be dear.', 'You never bar a door out here. Somebody might be dying behind it.', 'Eat when you can. The cold does not wait for supper.', 'I heard wolves clear across the ice last night. Sound goes for ever here.'],
  'land.cinder': ['One spark. That is all it takes.', 'We ate the last good bread days ago.', 'Best steel in the world, and I would trade it for a turnip.', 'Heard the hogs rooting under the glass last night.', 'The ground ticks when it cools. You stop hearing it.'],
  'land.salt': ['Only fools and strangers walk at noon.', 'Count your water before you count your silver.', 'The jackals were close last night.', 'A good white cloth has saved more lives than any sword.', 'Spells come easy out here. Mind you, so does dying.'],
  'land.gloam': ['Softly, softly.', 'Soup again. There is always soup.', 'We do not cut the big ones. They hear it fall.', 'Leave the round ones be and they leave you be.', 'What is it like, a whole day of sun?'],
};
