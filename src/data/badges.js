// What a character can be proud of; each kind has its own set. Every badge is a fossil tooth, and every step up is an older one: bone, slate, amber, black, opal.
// The ids of the steps are stored in saves, so they never change; new steps and badges can be added freely.
import { REGIONS } from './regions.js';
import { SPECIES, KINDS } from './species.js';
import { LEGENDS } from './legends.js';
import { UPS } from './growth.js';
const count = o => Object.keys(o).length, grown = p => Object.values(p.size).filter(z => z >= 1.345).length, best = p => Math.max(0, ...Object.values(p.size).map(z => z - 1)), M = (p, k) => p.stats.missions[k] ?? 0, PLAY = Object.values(SPECIES).filter(s => s.play && !s.play.kind).length;
// Step: id, title, what to do, how many, experience, unit, and its own way of counting when it differs from the badge's.
const B = (id, n, icon, v, ...steps) => ({ id, n, icon, steps: steps.map(([sid, t, d, need, xp, unit, w]) => ({ id: sid, t, d, need, xp, unit, v: w ?? v })) });
const ranks = p => Object.values(p.up ?? {}).reduce((a, b) => a + b, 0), able = kind => LEGENDS.filter(l => !l.only || l.only.includes(kind)).length;
const MORE = kind => [B('legends', 'Sea legends', 'legend', p => count(p.legends ?? {}), ['leg1', 'So it is true', 'Meet a sea legend', 1, 200], ['leg3', 'Storyteller', 'Meet 3 sea legends', 3, 500], ['leg6', 'Keeper of tales', 'Meet 6 sea legends', 6, 900], ['legall', 'Nobody will believe you', 'Meet every sea legend', able(kind), 1800]),
  B('ups', 'Getting better', 'chevrons', ranks, ['up1', 'First step', 'Buy an upgrade', 1, 40], ['up6', 'Well rounded', 'Buy 6 ranks of upgrades', 6, 200], ['up18', 'Finished', 'Buy every upgrade', UPS[kind].length * 3, 1500])];
const DAILY = () => B('daily', 'Daily challenge', 'rings', p => p.daily.n, ['day1', 'First try', 'Finish a daily challenge', 1, 60], ['day7', 'Habit', 'Finish the challenge on 7 days', 7, 250], ['day30', 'Every tide', 'Finish the challenge on 30 days', 30, 700], ['day100', 'Like the moon', 'Finish the challenge on 100 days', 100, 1500]);
const SHARK = [
  B('hunter', 'Hunting', 'school', p => p.stats.kills, ['hunt1', 'First hunt', 'Catch your first meal', 1, 50], ['hunt100', 'Hunter', 'Catch 100 animals', 100, 200], ['hunt500', 'Relentless', 'Catch 500 animals', 500, 400], ['hunt2000', 'Terror of the shoals', 'Catch 2,000 animals', 2000, 800], ['hunt6000', 'Force of nature', 'Catch 6,000 animals', 6000, 1500]),
  B('big', 'Big game', 'whale', p => p.stats.big?.L ?? 0, ['big1', 'Mouthful', 'Kill an animal a metre long', 1, 60, 'm'], ['big2', 'Heavyweight', 'Kill an animal 2.5 m long', 2.5, 150, 'm'], ['big5', 'Giant killer', 'Kill an animal 5 m long', 5, 350, 'm'], ['big8', 'Whale fall', 'Kill an animal 8 m long', 8, 700, 'm']),
  B('gourmet', 'Appetite', 'lobster', p => count(p.stats.prey), ['eat10', 'Curious mouth', 'Eat 10 kinds of animal', 10, 80], ['eat30', 'Varied diet', 'Eat 30 kinds of animal', 30, 200], ['eat80', 'Gourmet', 'Eat 80 kinds of animal', 80, 450], ['eat160', 'Eats anything', 'Eat 160 kinds of animal', 160, 900]),
  B('leap', 'Leaping', 'leap', p => p.stats.leaps, ['air', 'Out of the blue', 'Leap clear of the water for a full second', 1, 100, 's', p => p.stats.air], ['leap25', 'Airborne', 'Leap 25 times', 25, 150], ['air2', 'Hang time', 'Stay in the air for 1.8 seconds', 1.8, 300, 's', p => p.stats.air], ['leap200', 'Flying shark', 'Leap 200 times', 200, 600]),
  B('people', 'Man-eater', 'swimmer', p => p.stats.people, ['man1', 'Incident', 'Attack a person', 1, 60], ['man10', 'Headline news', 'Attack 10 people', 10, 200], ['man40', 'Beaches closed', 'Attack 40 people', 40, 450], ['man150', 'Bigger boat needed', 'Attack 150 people', 150, 900]),
  B('snatch', 'Over the rail', 'snatch', p => p.stats.snatched, ['sna1', 'Man overboard', 'Snatch someone off a boat in mid-leap', 1, 150], ['sna10', 'Clean lift', 'Snatch 10 people off boats', 10, 400], ['sna40', 'Nobody by the rail', 'Snatch 40 people off boats', 40, 900]),
  B('hunters', 'Hunted', 'barrel', p => p.stats.hunters, ['hun1', 'Slipped the rope', 'Survive the shark hunters', 1, 150], ['hun5', 'The one that got away', 'Survive the shark hunters 5 times', 5, 350], ['wre3', 'Engine trouble', 'Leave 3 hunting boats adrift', 3, 450, '', p => p.stats.wrecked], ['wre12', 'Fleet breaker', 'Leave 12 hunting boats adrift', 12, 1000, '', p => p.stats.wrecked]),
  B('foes', 'Fighting back', 'duel', p => p.stats.foes, ['foe1', 'Not today', 'Beat off an attacker', 1, 100], ['foe10', 'Hard target', 'Beat off 10 attackers', 10, 300], ['foe40', 'Boss of the reef', 'Beat off 40 attackers', 40, 700]),
  B('slip', 'Slippery', 'eel', p => p.stats.shaken, ['slip1', 'Gone in the blue', 'Shake off an attacker', 1, 80], ['slip10', 'Slippery as an eel', 'Shake off 10 attackers', 10, 250], ['slip40', 'Never there', 'Shake off 40 attackers', 40, 600]),
  B('orca', 'Killer whales', 'orca', p => M(p, 'orca'), ['orca', 'Not on the menu', 'Escape a pod of orcas', 1, 200], ['orca5', 'Uneasy truce', 'Escape 5 pods of orcas', 5, 400], ['orca15', 'Orca-proof', 'Escape 15 pods of orcas', 15, 900]),
  B('scars', 'Scars', 'bite', p => count(p.stats.by), ['scar3', 'Thin skin', 'Be hurt by 3 kinds of animal', 3, 60], ['scar8', 'Thick skin', 'Be hurt by 8 kinds of animal', 8, 200], ['scar16', 'More scar than shark', 'Be hurt by 16 kinds of animal', 16, 500]),
  B('species', 'Species', 'nautilus', p => count(p.seen), ['sp10', 'Good eye', 'Log 10 species', 10, 75], ['sp50', 'Naturalist', 'Log 50 species', 50, 250], ['sp120', 'Field guide', 'Log 120 species', 120, 600], ['sp250', 'Marine biologist', 'Log 250 species', 250, 1200], ['sp400', 'Encyclopaedia', `Log 400 of the ${KINDS.length} species`, 400, 2500]),
  B('regions', 'Seas', 'globe', p => count(p.stats.regions), ['reg5', 'Drifter', 'Dive in 5 regions', 5, 100], ['reg15', 'Ocean-going', 'Dive in 15 regions', 15, 300], ['reg28', 'Every sea', `Dive in all ${REGIONS.length} regions`, REGIONS.length, 800]),
  B('depth', 'Depth', 'angler', p => p.stats.deep, ['deep200', 'Twilight', 'Swim below 200 m', 200, 75, 'm'], ['deep1000', 'Midnight', 'Swim below 1,000 m', 1000, 200, 'm'], ['deep2500', 'Black smoker', 'Swim below 2,500 m', 2500, 400, 'm'], ['deep4000', 'Abyss', 'Swim below 4,000 m', 4000, 800, 'm'], ['deep6000', 'Hadal', 'Swim below 6,000 m, into the trench', 6000, 1500, 'm']),
  B('distance', 'Distance', 'turtle', p => p.stats.dist / 1000, ['km25', 'Commuter', 'Swim 25 km', 25, 100, 'km'], ['km100', 'Long hauler', 'Swim 100 km', 100, 250, 'km'], ['km250', 'Migration', 'Swim 250 km', 250, 500, 'km'], ['km1000', 'Ocean crosser', 'Swim 1,000 km', 1000, 1500, 'km']),
  B('missions', 'Missions', 'anchor', p => p.done, ['mis5', 'Getting by', 'Complete 5 missions', 5, 100], ['mis20', 'Reliable', 'Complete 20 missions', 20, 250], ['mis50', 'Veteran', 'Complete 50 missions', 50, 500], ['mis150', 'Old hand', 'Complete 150 missions', 150, 1200]),
  B('storm', 'Weather', 'storm', p => M(p, 'storm'), ['storm', 'Heavy weather', 'Survive a storm', 1, 100], ['storm5', 'Storm rider', 'Survive 5 storms', 5, 300], ['storm20', 'Eye of the storm', 'Survive 20 storms', 20, 800]),
  B('kin', 'Many skins', 'hammer', p => count(p.stats.lived), ['kin3', 'Second skin', 'Live as 3 different sharks', 3, 80], ['kin', 'Many skins', 'Live as 8 different sharks', 8, 250], ['kin19', 'The whole family', `Live as all ${PLAY} sharks`, PLAY, 1000]),
  B('grown', 'Growth', 'growth', grown, ['grow15', 'Growth spurt', 'Grow one shark by 15%', 15, 150, '%', p => best(p) * 100], ['grown', 'Full grown', 'Grow one shark by 35%', 35, 400, '%', p => best(p) * 100], ['grown4', 'House of giants', 'Grow 4 sharks to full size', 4, 1000]),
  B('time', 'Time at sea', 'glass', p => p.played / 3600, ['hr1', 'Wet behind the gills', 'Spend an hour in the water', 1, 60, 'h'], ['hr5', 'Regular', 'Spend 5 hours in the water', 5, 200, 'h'], ['hr20', 'Resident', 'Spend 20 hours in the water', 20, 500, 'h'], ['hr60', 'Living fossil', 'Spend 60 hours in the water', 60, 1200, 'h']),
  DAILY(),
];
// The two whales share what every hunter of the open sea can do, told in their own words, and add what only they can.
const pick = (...ids) => ids.map(id => { const { steps, ...b } = SHARK.find(b => b.id === id); return { ...b, steps: steps.map(({ ...s }) => s) }; });
const whale = (name, leaper, most) => [
  ...pick('hunter', ...(name === 'Moby' ? [] : ['big']) /* every squid is big */, 'gourmet'),
  B('leap', 'Leaping', leaper, p => p.stats.leaps, ['air', 'Out of the blue', 'Leap clear of the water for a full second', 1, 100, 's', p => p.stats.air], ['leap25', 'Airborne', 'Leap 25 times', 25, 150], ['air2', 'Hang time', 'Stay in the air for 1.8 seconds', 1.8, 300, 's', p => p.stats.air], ['leap200', name, 'Leap 200 times', 200, 600]),
  B('people', 'People', 'swimmer', p => p.stats.people, ['man1', 'Incident', 'Attack a person', 1, 60], ['man10', 'Headline news', 'Attack 10 people', 10, 200], ['man40', 'Beaches closed', 'Attack 40 people', 40, 450]),
  B('hunters', 'Hunted', 'barrel', p => p.stats.hunters, ['hun1', 'Slipped the rope', 'Survive the poachers', 1, 150], ['hun5', 'The one that got away', 'Survive the poachers 5 times', 5, 350], ['wre3', 'Engine trouble', 'Leave 3 poaching boats adrift', 3, 450, '', p => p.stats.wrecked], ['wre12', 'Fleet breaker', 'Leave 12 poaching boats adrift', 12, 1000, '', p => p.stats.wrecked]),
  B('echo', 'Echoes', 'echo', p => p.stats.echo, ['echo30', 'First click', 'Find 30 animals by echo', 30, 60], ['echo300', 'Seeing with sound', 'Find 300 animals by echo', 300, 250], ['echo1500', 'Loud and clear', 'Find 1,500 animals by echo', 1500, 600], ['echo6000', 'The whole ocean answers', 'Find 6,000 animals by echo', 6000, 1300]),
  B('breath', 'Breath', 'blow', p => p.stats.breath / 60, ...most),
  ...pick('species', 'regions', 'distance', 'missions', 'storm'),
  B('grown', 'Growth', name === 'Moby' ? 'growS' : 'growO', p => best(p) * 100, ['grow5', 'Growth spurt', 'Grow by 5%', 5, 80, '%'], ['grow15', 'Broad shoulders', 'Grow by 15%', 15, 200, '%'], ['grown', 'Full grown', 'Grow by 35%', 35, 600, '%']),
  ...pick('time'), DAILY(),
];
const ORCA = [
  B('wash', 'Off the ice', 'floe', p => p.stats.washed, ['wash1', 'Making waves', 'Wash a seal off the ice', 1, 120], ['wash10', 'Slippery floor', 'Wash 10 seals off the ice', 10, 350], ['wash40', 'No safe ground', 'Wash 40 seals off the ice', 40, 900]),
  B('pod', 'The pod', 'pod', p => p.stats.pod, ['pod1', 'Family dinner', 'Finish an animal your pod wore down', 1, 100], ['pod10', 'Well rehearsed', 'Finish 10 animals with your pod', 10, 300], ['pod50', 'Wolves of the sea', 'Finish 50 animals with your pod', 50, 900]),
  ...whale('Acrobat', 'orcaleap', [['br2', 'Deep breath', 'Stay under for 2 minutes', 2, 80, 'min'], ['br3', 'Steady heart', 'Stay under for 3 minutes', 3, 200, 'min'], ['br4', 'Iron lungs', 'Stay under for 3 minutes 45', 3.75, 450, 'min']]),
  B('depth', 'Depth', 'angler', p => p.stats.deep, ['odeep100', 'Below the light', 'Swim below 100 m', 100, 75, 'm'], ['odeep300', 'Twilight', 'Swim below 300 m', 300, 250, 'm'], ['odeep700', 'As deep as orcas go', 'Swim below 700 m', 700, 800, 'm']),
];
const SPERM = [
  B('squid', 'Giant squid', 'squid', p => p.stats.squid, ['squid1', 'It is real', 'Kill a giant squid', 1, 200], ['squid5', 'Sucker scars', 'Kill 5 giant squid', 5, 450], ['squid20', 'Kraken slayer', 'Kill 20 giant squid', 20, 1200]),
  B('sound', 'Soundings', 'sound', p => p.stats.sound, ['snd1', 'There and back', 'Dive below 1,000 m and breathe again', 1, 150], ['snd10', 'Daily commute', 'Do it 10 times', 10, 450], ['snd40', 'Pressure proof', 'Do it 40 times', 40, 1200]),
  ...whale('Moby', 'whaleleap', [['br3', 'Deep breath', 'Stay under for 3 minutes', 3, 80, 'min'], ['br5', 'Steady heart', 'Stay under for 5 minutes', 5, 250, 'min'], ['br7', 'Iron lungs', 'Stay under for 7 minutes 30', 7.5, 600, 'min']]),
  B('depth', 'Depth', 'angler', p => p.stats.deep, ['deep200', 'Twilight', 'Swim below 200 m', 200, 75, 'm'], ['deep1000', 'Midnight', 'Swim below 1,000 m', 1000, 250, 'm'], ['sdeep1500', 'Where nobody looks', 'Swim below 1,500 m', 1500, 500, 'm'], ['sdeep2000', 'As deep as whales go', 'Swim below 2,000 m', 2000, 1200, 'm']),
];
const shot = (p, n) => Object.values(p.stats.shots).filter(s => s >= n).length, DIVER = [
  B('photo', 'Photographer', 'camera', p => shot(p, 1), ['pho1', 'Say cheese', 'Photograph an animal', 1, 50], ['pho15', 'Holiday album', 'Photograph 15 species', 15, 150], ['pho50', 'Field notes', 'Photograph 50 species', 50, 400], ['pho120', 'Contributor', 'Photograph 120 species', 120, 900], ['pho250', 'Living catalogue', 'Photograph 250 species', 250, 2000]),
  B('five', 'Five stars', 'stars', p => shot(p, 5), ['five1', 'Cover shot', 'Take a five-star picture', 1, 100], ['five10', 'Good light', 'Take five-star pictures of 10 species', 10, 300], ['five40', 'Exhibition', 'Take five-star pictures of 40 species', 40, 900]),
  B('cert', 'Certificates', 'card', p => p.stats.cert, ['cert1', 'Advanced', 'Pass the course for 30 m', 1, 100], ['cert2', 'Deep', 'Pass the course for 40 m', 2, 250], ['cert3', 'Technical', 'Pass the course for 60 m', 3, 500], ['cert4', 'Trimix', 'Pass the course for 100 m', 4, 1200]),
  B('clean', 'By the book', 'stop', p => p.stats.clean, ['cln1', 'Three minutes', 'Finish a dive with a safety stop and no harm done', 1, 60], ['cln10', 'Good habits', 'Finish 10 dives by the book', 10, 200], ['cln40', 'Instructor', 'Finish 40 dives by the book', 40, 500], ['cln120', 'Old and bold', 'Finish 120 dives by the book', 120, 1200]),
  B('freed', 'Rescue', 'net', p => p.stats.freed, ['fre1', 'Loose ends', 'Cut an animal out of a net', 1, 100], ['fre5', 'Sharp knife', 'Free 5 animals', 5, 250], ['fre20', 'Lifeguard', 'Free 20 animals', 20, 600], ['fre60', 'Guardian', 'Free 60 animals', 60, 1300]),
  B('tagged', 'Science', 'tag', p => p.stats.tagged, ['tag2', 'Field assistant', 'Tag 2 sharks', 2, 100], ['tag12', 'Researcher', 'Tag 12 sharks', 12, 350], ['tag40', 'Shark person', 'Tag 40 sharks', 40, 900]),
  B('caged', 'In the cage', 'cage', p => p.stats.caged, ['cag1', 'Behind bars', 'Photograph white sharks from the cage', 1, 120], ['cag5', 'Regular guest', 'Do it 5 times', 5, 350], ['cag15', 'On first-name terms', 'Do it 15 times', 15, 900]),
  B('wrecks', 'Wrecks', 'wreck', p => p.stats.wrecks, ['wrk1', 'Sunk', 'Survey a wreck', 1, 100], ['wrk5', 'Rust and coral', 'Survey 5 wrecks', 5, 300], ['wrk20', 'Marine archaeologist', 'Survey 20 wrecks', 20, 900]),
  B('night', 'Night dives', 'moon', p => p.stats.night, ['nig1', 'Lights on', 'Make a dive after dark', 1, 80], ['nig10', 'Night shift', 'Make 10 dives after dark', 10, 300], ['nig30', 'Nocturnal', 'Make 30 dives after dark', 30, 800]),
  B('foes', 'Cool head', 'duel', p => p.stats.foes + p.stats.shaken, ['cool1', 'Stared down', 'Make an attacker give up', 1, 100], ['cool10', 'Nerves of steel', 'Make 10 attackers give up', 10, 300], ['cool40', 'Not on the menu', 'Make 40 attackers give up', 40, 800]),
  B('ddepth', 'Depth', 'angler', p => p.stats.deep, ['ddeep17', 'Under pressure', 'Dive below 17 m', 17, 60, 'm'], ['ddeep28', 'No more red', 'Dive below 28 m', 28, 150, 'm'], ['ddeep38', 'Recreational limit', 'Dive below 38 m', 38, 300, 'm'], ['ddeep58', 'Long way up', 'Dive below 58 m', 58, 600, 'm'], ['ddeep95', 'Where few have been', 'Dive below 95 m', 95, 1500, 'm']),
  ...pick('species', 'regions'),
  B('distance', 'Distance', 'turtle', p => p.stats.dist / 1000, ['dkm3', 'Warm-up', 'Swim 3 km', 3, 80, 'km'], ['dkm15', 'Strong legs', 'Swim 15 km', 15, 250, 'km'], ['dkm50', 'Endless fins', 'Swim 50 km', 50, 700, 'km']),
  ...pick('missions'),
  B('time', 'Time at sea', 'glass', p => p.played / 3600, ['hr1', 'Wet hair', 'Spend an hour in the water', 1, 60, 'h'], ['hr5', 'Regular', 'Spend 5 hours in the water', 5, 200, 'h'], ['hr20', 'Salt in the blood', 'Spend 20 hours in the water', 20, 500, 'h'], ['hr60', 'More fish than human', 'Spend 60 hours in the water', 60, 1200, 'h']),
  DAILY(),
];
const OCTO = [
  ...pick('hunter', 'gourmet'),
  B('hidden', 'Nobody here', 'eyeslit', p => p.stats.hid / 60, ['hid2', 'Now you see me', 'Stay hidden for 2 minutes in all', 2, 60, 'min'], ['hid20', 'Now you don\'t', 'Stay hidden for 20 minutes in all', 20, 200, 'min'], ['hid90', 'Part of the reef', 'Stay hidden for 90 minutes in all', 90, 500, 'min'], ['hid300', 'Only a stone', 'Stay hidden for 5 hours in all', 300, 1200, 'min']),
  B('crossed', 'On tiptoe', 'tiptoe', p => p.stats.crossed, ['cro1', 'Eight quiet arms', 'Cross open ground past a shark on patrol', 1, 120], ['cro8', 'Sneak thief', 'Do it 8 times', 8, 350], ['cro25', 'Ghost of the sand', 'Do it 25 times', 25, 900]),
  B('inks', 'Ink', 'inkcloud', p => p.stats.inks, ['ink1', 'Smoke screen', 'Use your ink', 1, 40], ['ink25', 'Short story', 'Use your ink 25 times', 25, 200], ['ink100', 'Novelist', 'Use your ink 100 times', 100, 600]),
  B('pots', 'Break-in', 'trap', p => p.stats.pots, ['pot1', 'Inside job', 'Rob a crab trap', 1, 100], ['pot10', 'Repeat offender', 'Rob 10 crab traps', 10, 300], ['pot40', 'Bane of the harbour', 'Rob 40 crab traps', 40, 900]),
  B('homes', 'Home', 'scallop', p => p.stats.homes, ['hom1', 'Welcome mat', 'Furnish a den with shells', 1, 100], ['hom6', 'Interior design', 'Furnish 6 dens', 6, 300], ['hom20', 'Garden city', 'Furnish 20 dens', 20, 900]),
  B('dens', 'Dens', 'stones', p => p.stats.dens, ['den1', 'Room for one', 'Squeeze into a den', 1, 50], ['den15', 'House guest', 'Squeeze into 15 dens', 15, 200], ['den60', 'Knows every stone', 'Squeeze into 60 dens', 60, 600]),
  ...pick('slip', 'species', 'regions'),
  B('depth', 'Depth', 'angler', p => p.stats.deep, ['pdeep30', 'Down the slope', 'Go below 30 m', 30, 75, 'm'], ['pdeep80', 'Blue ground', 'Go below 80 m', 80, 250, 'm'], ['pdeep160', 'As deep as octopuses dare', 'Go below 160 m', 160, 700, 'm']),
  B('distance', 'Distance', 'turtle', p => p.stats.dist / 1000, ['pkm1', 'Stretching', 'Travel 1 km', 1, 80, 'km'], ['pkm8', 'Sixteen hundred suckers', 'Travel 8 km', 8, 250, 'km'], ['pkm30', 'Restless', 'Travel 30 km', 30, 700, 'km']),
  ...pick('missions'),
  B('kin', 'Three hearts', 'octos', p => count(p.stats.lived), ['oct2', 'Cousins', 'Live as 2 different octopuses', 2, 80], ['oct3', 'Three hearts', 'Live as all 3 octopuses', 3, 250]),
  B('grown', 'Growth', 'growP', p => best(p) * 100, ['grow5', 'Growth spurt', 'Grow by 5%', 5, 80, '%'], ['grow15', 'Broad shoulders', 'Grow by 15%', 15, 200, '%'], ['grown', 'Full grown', 'Grow by 35%', 35, 600, '%']),
  ...pick('time'), DAILY(),
];
const SETS = Object.fromEntries(Object.entries({ shark: SHARK, orca: ORCA, sperm: SPERM, octo: OCTO, diver: DIVER }).map(([k, l]) => [k, [...l.slice(0, -1), ...MORE(k), l.at(-1)]])); // the daily challenge stays last
const AGE = { 1: [3], 2: [2, 5], 3: [1, 3, 5], 4: [1, 3, 4, 5], 5: [1, 2, 3, 4, 5] };
export const AGES = [null, 'Bone', 'Slate', 'Amber', 'Black', 'Opal'];
const LISTS = Object.fromEntries(Object.entries(SETS).map(([k, l]) => [k, l.flatMap(b => b.steps.map((s, i) => Object.assign(s, { b, i, age: AGE[b.steps.length][i] })))]));
export const badgesOf = kind => SETS[kind] ?? SHARK;
/** Every step of every badge of one kind of character in one list, each knowing its badge, its place and its material. */
export const stepsOf = kind => LISTS[kind] ?? LISTS.shark;
/** All of them, for checking a save. */
export const STEPS = Object.values(LISTS).flat();
/** Where a profile stands with a badge: steps earned, the last one earned and the next one to reach. */
export function standing(b, p) { const got = b.steps.filter(s => p.got[s.id]), next = b.steps.find(s => !p.got[s.id]) ?? null, k = next ? Math.min(1, next.v(p) / next.need) : 1; return { n: got.length, top: got.at(-1) ?? null, next, k, at: Math.max(0, ...got.map(s => p.got[s.id])) }; }
