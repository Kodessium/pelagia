# Pelagia

Be a shark, an orca, a sperm whale, an octopus or a scuba diver in the real oceans of Earth. A 3D open-world game that runs in the browser: choose who you are, pick a sea on the globe, dive in, hunt, survive and complete missions among the animals that really live there.

**Play: https://kodessium.github.io/pelagia/**

Use a current version of Chrome or Edge with hardware acceleration on. It runs on WebGPU and falls back to WebGL 2, so Firefox and Safari should work, but they have not been tested. The first visit downloads about 40 MB, and a little more as you zoom in on the globe. If it runs slowly, choose a lower quality in the settings.

## Controls

| Action | Key |
| --- | --- |
| Steer | Mouse |
| Swim, brake | W, S |
| Lean and turn | A, D |
| Rise, sink | Space, Ctrl |
| Burst | Shift |
| Bite | Click or E |
| Electric sense (shark), echolocation (whales) | F |
| Send your pod after what you look at (orca) | Q |
| Hang upright (whales) | Look straight up near the surface and hold S |
| Next camera, pick camera | V, 1 to 4 |
| Sonar range | R |
| Hide instruments | H |
| Save a checkpoint | K |
| Pause | Esc or P |

The diver uses the keyboard differently:

| Action | Key |
| --- | --- |
| Look | Mouse |
| Swim, back up, sideways | W, S, A, D |
| Up, down | Space, C |
| Hurry (dangerous on the way up) | Shift |
| Look through the camera | Right mouse button |
| Take a picture | Click |
| Torch | F |
| Use your hands: cut a net, change tanks, attach a tag | Hold E |
| Look at the dive computer | Hold R |

The octopus crawls instead of swimming:

| Action | Key |
| --- | --- |
| Look | Mouse |
| Crawl, over sand and up any wall | W, S, A, D |
| Jet through the water | Shift |
| Let go and rise, sink | Space, C |
| Creep, so that the skin keeps its disguise | Right mouse button |
| Grab | Click |
| Ink | Q |
| Use your arms: open a trap, pick up a shell, squeeze into a den | Hold E |
| Taste the ground for what hides there | F |

Gamepads and touch screens work too, but have had little testing.

## Who you can be

| | What is different |
| --- | --- |
| Shark | 19 species. Electric sense, territory, cleaning stations, and you can change species between dives. |
| Orca | Breathes air. Hunts with a family of three, washes seals off the ice with its wave, herds fish, finds prey by echo. |
| Sperm whale | Holds its breath for minutes, dives past 1,000 m by the light of its own clicks, and fights giant squid. |
| Octopus | 3 species. No teeth to speak of: it lives by not being seen. The skin takes on the colour and the roughness of the ground when it holds still, ink covers an escape, and a den under a stone heals. Crosses open sand under a patrolling shark, robs crab traps and furnishes its home with shells. |
| Diver | Sees through a mask, with hands, torch and dive computer. Breathes from a tank that empties faster the deeper you go, has to come up slowly and stop on the way, and photographs instead of hunting. Certificates open the water from 18 m down to 100 m. |

You can keep two characters, each with its own level, badges, missions and checkpoints.

## What is in it

- 28 dive regions and any other sea on the globe, with the real sea floor, water temperature and currents.
- Four kinds of animal that begin as pups or hatchlings and grow with every level, a diver who earns certificates, and sea life limited to the species found in each region and depth.
- You can bite anything, and leap at people who stand at the edge of a boat.
- A species catalogue: 441 animals in 3D with their real size, weight, depth, lifespan, food, range and conservation status, where to meet them, and which ones you have met.
- A profile page with your whole life in numbers, a map of the seas you have visited, and badges of its own for each kind of character: 85 steps for the shark, 77 for the orca, 74 for the sperm whale, 69 for the octopus, 70 for the diver.
- A point to spend with every level, on upgrades that differ for each kind of character. Bad wounds leave scars on the skin, with a note of who left them and where.
- Nine sea legends: single animals with a name and a story, each in its own sea and at its own hours. A rumour tells you where to look.
- Your best leaps film themselves. The twelve highest of each character hang on the profile page as a picture and a short clip, to save or to share.
- Diving by the real rules: nitrogen in the body follows the Bühlmann ZH-L16C model, six times faster than life. Missions to photograph species, survey wrecks, free animals from nets, tag sharks and watch white sharks from a cage. The best picture of every species is kept in an album.
- Automatic and manual checkpoints, and saves you can download and load on another computer.
- A daily challenge: a ring race, a feast, a census of species, time in the air, seals to wash off the ice, animals to find by echo, a photo contest, a crossing under the eyes of a shark, or a deep dive. It changes at 00:00 UTC, and everyone gets the same place, the same animals and an animal of the same size.
- A leaderboard with each player's country: experience, time in the water, victims, badges, missions, species met and the daily challenge, this week or since joining, for the whole world, for one country, or for one kind of character.
- Working boats and ships with crew, guests and divers who react to you.
- Bigger sharks, orcas and other rivals that attack you, and shark hunters or whale poachers with harpoons to escape from.
- Weather, day and night, sonar, electric sense and missions.

## Your data

Everything you do is saved in your own browser, and so are the clips of your leaps. Nothing about you is sent anywhere until you choose to join the leaderboard. From then on everybody can see the name you chose, your country (worked out from your connection) and your scores. No e-mail and no password are needed. "Leave the leaderboard" erases all of it from the server at once.

## Run it yourself

```
npm install
npm run dev
```

`npm run build` writes the finished game to `dist`. Every push to `main` builds and publishes it through `.github/workflows/pages.yml`.

The leaderboard is a small Cloudflare Worker in [server](server/README.md). For a local one, run `npm install` and `npm run migrate` in `server` once, then `npm run board` next to `npm run dev`. Without it the game runs as usual and only says that the leaderboard cannot be reached.

Useful address options: `?r=<region>` starts in a region (add `&s=orca` or `&s=spermWhale` when you have no character yet), `?tier=ultra|high|medium|low` sets the quality, `?webgl` forces WebGL 2. [PROGRESS.md](PROGRESS.md) has the design decisions and what has been tested.

## Sources and credits

| What | Source | Terms |
| --- | --- | --- |
| Sea floor and land relief | NOAA NCEI ETOPO1 and coastal relief models | Public domain |
| Water temperature | NOAA PSL, OISST v2 climatology | Public domain |
| Currents | NOAA PSL, GODAS climatology | Public domain |
| The globe: land and sea floor, city lights | NASA Earth Observatory, [Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) (July 2004, R. Stöckli) and Black Marble 2016 | Public domain |
| The globe: clouds | NASA GIBS, VIIRS on Suomi NPP, 23 and 24 September 2022 | Public domain |
| Sea floor textures | [Poly Haven](https://polyhaven.com) | CC0 |
| People | [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) | MIT, see `public/people/LICENSE.txt` |
| Species measurements | [FishBase](https://www.fishbase.org) and [SeaLifeBase](https://www.sealifebase.org), v25.04 | CC BY-NC |
| Lifespans of mammals, birds and turtles | [AnAge](https://genomics.senescence.info/species/), build 15 | CC BY |
| Scientific names and families | [WoRMS](https://www.marinespecies.org) | CC BY |
| Conservation status | IUCN Red List, through [Wikidata](https://www.wikidata.org) and FishBase, checked in December 2026 | Wikidata CC0 |
| Flags | [country-flag-icons](https://gitlab.com/catamphetamine/country-flag-icons) 1.6.20 | MIT, see `public/flags/LICENSE.txt` |
| 3D engine | [three.js](https://threejs.org) | MIT |
| Typefaces | [B612](https://github.com/polarsys/b612), [Sofia Sans Extra Condensed](https://github.com/lettersoup/Sofia-Sans) | SIL Open Font License |

The sharks, fish, corals, boats and ships are generated by the code in `src`. The descriptions in the species catalogue were written for the game.
