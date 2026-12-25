// Who the player can be. The kind of character is chosen once and keeps its own progress; a shark can still change species, a whale is always itself.
import { SPECIES } from './species.js';
export const CAST = {
  shark: {
    id: 'shark', home: 'gbr', n: 'Shark', many: 'sharks', tab: 'Shark', face: 'whiteShark', pov: 'Shark eyes', men: 'Shark hunters', stages: ['Pup', 'Juvenile', 'Subadult', 'Adult', 'Apex'], sense: 'Electric sense',
    lead: 'Hunt alone. Everything smaller is food, and something bigger is always out there.',
    can: [['19 species', 'From the blacktip reef shark to the great white. Change whenever you like.'], ['Leap attacks', 'Take people off the edge of a boat in one jump.'], ['Electric sense', 'Feel the heartbeat of what hides in the dark.'], ['Hunted', 'Bigger sharks, orcas and men with harpoons come for you.']],
  },
  orca: {
    id: 'orca', home: 'antarctic', n: 'Orca', many: 'orcas', tab: 'Orca', face: 'orca', pov: 'Orca eyes', men: 'Poachers', stages: ['Calf', 'Juvenile', 'Subadult', 'Adult', 'Matriarch'], sense: 'Echolocation', view: 'follow',
    lead: 'You are never alone. Three of your family swim beside you, and nothing in the sea hunts you.',
    can: [['A pod', 'Call them and they wear down what you are looking at, whales and white sharks included.'], ['Seals on the ice', 'Charge a floe side by side and your wave washes them off.'], ['Echolocation', 'Your clicks light up everything for 160 m around.'], ['Breath', 'You breathe air. Four minutes, then you need the surface.']],
  },
  sperm: {
    id: 'sperm', home: 'azores', n: 'Sperm whale', many: 'sperm whales', tab: 'Sperm whale', face: 'spermWhale', pov: 'Whale eyes', men: 'Poachers', stages: ['Calf', 'Juvenile', 'Subadult', 'Adult', 'Old one'], sense: 'Echolocation', view: 'follow', offshore: 1250,
    lead: 'The deepest hunter there is. You live at the surface and eat where no light has ever been.',
    can: [['Deep dives', 'More than 1,000 m down on a single breath, and back up before it runs out.'], ['Giant squid', 'They live below 350 m, they are as long as a bus, and they fight.'], ['Echolocation', 'The loudest animal on Earth: your clicks reach 420 m.'], ['Open ocean', 'Your dives start far from the coast, over deep water.']],
  },
  octo: {
    id: 'octo', home: 'mediterranean', n: 'Octopus', many: 'octopuses', tab: 'Octopus', face: 'commonOctopus', pov: 'Octopus eyes', men: 'Poachers', stages: ['Hatchling', 'Juvenile', 'Subadult', 'Adult', 'Old one'], sense: 'Taste', view: 'follow',
    lead: 'No bones, no shell, no teeth worth naming. You live because nobody can find you.',
    can: [['Camouflage', 'Hold still and your skin becomes the ground under you. Hunters swim past.'], ['Ink', 'A dark cloud that hides your escape when hiding has failed.'], ['Dens', 'Squeeze under a stone where no jaw can follow, and heal there.'], ['Eight arms', 'Crawl up any wall, open traps, and jet away when you must.']],
  },
  diver: {
    id: 'diver', home: 'redsea', n: 'Diver', many: 'divers', tab: 'Diver', face: 'diver', pov: 'Through the mask', men: 'Poachers', stages: ['Beginner', 'Regular', 'Experienced', 'Expert', 'Legend'], sense: 'Torch',
    lead: 'You are a guest down here. You bring your own air, and the sea decides how long you may stay.',
    can: [['Camera', 'Nothing to hunt. You photograph what you meet, and good pictures fill your album.'], ['Limited air', 'One tank. The deeper you go, the faster it empties.'], ['Slow way up', 'Rise slowly and wait at 5 m, or your own blood will hurt you.'], ['Certificates', 'You start with 18 m. Pass courses and you may go down to 100 m.']],
  },
};
export const kindOf = key => SPECIES[key]?.play ? SPECIES[key].play.kind ?? 'shark' : null;
/** The species a kind of character can live as. */
export const bodies = kind => Object.values(SPECIES).filter(s => s.play && (s.play.kind ?? 'shark') === kind);
export const a = n => (/^(?!eu|uni)[aeiou]/i.test(n) ? 'an ' : 'a ') + n;
export const stageOf = (kind, n) => CAST[kind].stages[n < 3 ? 0 : n < 6 ? 1 : n < 10 ? 2 : n < 15 ? 3 : 4];
