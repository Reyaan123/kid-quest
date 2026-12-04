import type { Passage } from './types'

/** Grades 4–5 reading passages, part B: six nonfiction, six stories. Topics never repeat a band 1 or 2 passage. */
export const PASSAGES_3B: readonly Passage[] = [
  {
    id: 'r3-owl', title: 'Silent owls', kind: 'nonfiction',
    text: 'Most birds make a whooshing sound when they fly, but an owl glides almost silently. The edges of its wing feathers are soft and fringed like a comb, which breaks up the air into small swirls instead of one loud rush. This helps an owl creep up on mice and voles in the dark. An owl’s ears help too. On many owls, one ear sits a little higher on the head than the other. A sound reaches the two ears at slightly different times, and this tells the owl exactly where a rustle is coming from. An owl cannot move its eyes in their sockets, since they are shaped like tubes, so it turns its whole head instead. Some owls can turn their heads about 270 degrees.',
    questions: [
      { skill: 'read.fact', prompt: 'How far can some owls turn their heads?', answer: 'About 270 degrees', wrong: ['About 180 degrees', 'About 360 degrees', 'About 90 degrees'], explain: 'The last sentence says some owls can turn their heads about 270 degrees.' },
      { skill: 'read.infer', prompt: 'Why are quiet wings useful to an owl?', answer: 'Mice cannot hear it coming', wrong: ['It can fly faster than mice', 'It helps the owl hear rustles', 'Fringed feathers keep it warm'], explain: 'Soft wings let the owl creep up on mice and voles without being heard.' },
      { skill: 'read.main', prompt: 'What is the main idea of this passage?', answer: 'Owls have body parts for hunting at night', wrong: ['Owls can turn their heads far', 'All birds can fly without making any noise', 'Owls eat only mice and voles'], explain: 'The wings, ears and eyes all help the owl find and catch prey in the dark.' },
    ],
  },
  {
    id: 'r3-skyblue', title: 'Why the sky is blue', kind: 'nonfiction',
    text: 'Sunlight looks white, but it is really a mix of all the colors of the rainbow. Each color travels as a wave, and blue light has shorter waves than red light. On its way to the ground, sunlight passes through air, which is made of tiny bits of gas far too small to see. These tiny bits bounce blue light around in every direction much more than they bounce red light. This bouncing is called scattering. Because blue light is scattered all across the sky, blue reaches your eyes from wherever you look. At sunrise and sunset, sunlight takes a much longer path through the air. Most of the blue is scattered away before it reaches you, so more of the reds and oranges are left.',
    questions: [
      { skill: 'read.detail', prompt: 'Which color of light has shorter waves?', answer: 'Blue light', wrong: ['Red light', 'White light', 'Orange light'], explain: 'The text says blue light has shorter waves than red light.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “scattering” mean?', answer: 'Light bouncing off in many directions', wrong: ['Light turning into heat', 'Light passing straight through the air', 'Light mixing into white'], explain: 'The text says the bouncing of light in every direction is called scattering.' },
      { skill: 'read.infer', prompt: 'Why can the sky look orange at sunset?', answer: 'Most blue light is scattered away first', wrong: ['The sun changes its color', 'Clouds paint the light orange', 'Orange light has much shorter waves than blue'], explain: 'Sunset light takes a longer path, so the blue is scattered away and reds and oranges are left.' },
    ],
  },
  {
    id: 'r3-seeds', title: 'On the move', kind: 'nonfiction',
    text: 'A plant cannot walk, but its seeds can still travel far from it. This matters, because a seed that lands right under its parent has to share light and water with it. Some seeds travel on the wind. A dandelion seed has a fluffy top that works like a tiny parachute, and a maple seed has a wing that makes it spin as it falls. Other seeds travel inside animals. A bird eats a berry, flies away, and drops the seed somewhere else in its droppings. Some seeds have tiny hooks that catch on fur or socks and get carried away. A coconut can float, so it may drift across the sea and sprout on another beach. A few plants have pods that dry out and burst open, flinging their seeds away.',
    questions: [
      { skill: 'read.detail', prompt: 'What helps a maple seed spin as it falls?', answer: 'A wing', wrong: ['A fluffy top', 'Tiny hooks', 'A hard shell'], explain: 'The text says a maple seed has a wing that makes it spin as it falls.' },
      { skill: 'read.infer', prompt: 'Why is it good for a seed to land far from its parent plant?', answer: 'It will not have to share light and water', wrong: ['It will grow into a bigger tree', 'Birds will not be able to find it so easily', 'The wind will keep it dry'], explain: 'A seed right under its parent has to share light and water, so far away is better.' },
      { skill: 'read.main', prompt: 'What is this passage mainly about?', answer: 'Ways that seeds get carried to new places', wrong: ['How dandelions make fluffy seeds', 'Why birds like to eat berries', 'How a coconut tree grows on a sandy beach'], explain: 'The passage lists wind, animals, water and bursting pods as ways seeds travel.' },
    ],
  },
  {
    id: 'r3-gears', title: 'Bicycle gears', kind: 'nonfiction',
    text: 'A bicycle with gears lets a rider keep pedaling at a comfortable speed on both hills and flat roads. The pedals turn a large toothed wheel at the front, and a chain links it to a smaller toothed wheel at the back. When the chain sits on a small front wheel and a big back wheel, the rider is in a low gear. Each push of the pedals turns the back wheel only a little, but it takes less effort, so it is good for climbing. When the chain sits on a big front wheel and a small back wheel, the rider is in a high gear. Each pedal turn spins the back wheel several times, so the bike goes fast on flat ground, though it takes more effort.',
    questions: [
      { skill: 'read.detail', prompt: 'Which gear takes less effort on each push of the pedals?', answer: 'A low gear', wrong: ['A high gear', 'A loose chain', 'A wide chain'], explain: 'The text says a low gear takes less effort, so it is good for climbing.' },
      { skill: 'read.infer', prompt: 'Why might a rider switch to a higher gear on a flat road?', answer: 'To go faster with each pedal turn', wrong: ['To make climbing easier', 'To pedal with less effort', 'To turn the back wheel fewer times'], explain: 'In a high gear each pedal turn spins the back wheel several times.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “effort” mean?', answer: 'The work you put into something', wrong: ['How fast something travels', 'The size of a toothed wheel', 'A short push on the pedal'], explain: 'Low gears take less effort, meaning less work from the rider’s legs.' },
    ],
  },
  {
    id: 'r3-bones', title: 'Your bones', kind: 'nonfiction',
    text: 'Your skeleton holds you up, protects the soft parts inside you, and works with your muscles so you can move. A grown-up has 206 bones. A newborn baby has more, around 300, but many of them join together as the child grows. The longest bone is the thighbone, in the upper leg. The smallest is deep inside the ear and is about the size of a grain of rice. Bones are alive. They are made of living cells, and blood flows through them. That is why a broken bone can mend. A doctor holds the pieces in place with a cast, and new bone slowly grows across the break. Calcium, found in foods such as milk, yogurt and leafy greens, helps keep bones strong.',
    questions: [
      { skill: 'read.detail', prompt: 'How many bones does a grown-up have?', answer: '206', wrong: ['300', '106', '260'], explain: 'The text says a grown-up has 206 bones. A newborn has around 300.' },
      { skill: 'read.infer', prompt: 'Why can a broken bone mend?', answer: 'Bones are made of living cells', wrong: ['A cast makes the new bone grow back', 'Babies have extra bones', 'Calcium glues the pieces'], explain: 'The text says bones are alive and made of living cells, so new bone can grow.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “mend” mean?', answer: 'Heal and become whole again', wrong: ['Break into more pieces', 'Grow much longer', 'Stay inside a cast'], explain: 'A broken bone mends when new bone grows across the break.' },
    ],
  },
  {
    id: 'r3-deepsea', title: 'Going down', kind: 'nonfiction',
    text: 'Sunlight reaches only the top of the ocean. In the sunlit zone, which goes down about 200 meters, there is enough light for plants and tiny floating algae to grow. Most sea life lives here, including many fish, turtles and dolphins. Below this is the twilight zone, down to about 1,000 meters. Only a faint blue glow reaches it, and plants cannot grow. Below 1,000 meters, the water is completely dark and very cold, and the pressure is huge. Even so, animals live there. Some, such as certain jellyfish and anglerfish, produce light with their bodies. Scientists call this glow bioluminescence. Animals in the deep use it to find food, attract mates or confuse hunters.',
    questions: [
      { skill: 'read.fact', prompt: 'About how deep does the sunlit zone go?', answer: 'About 200 meters', wrong: ['About 1,000 meters', 'About 20 meters', 'About 2,000 meters'], explain: 'The text says the sunlit zone goes down about 200 meters.' },
      { skill: 'read.infer', prompt: 'Why do deep-sea animals make their own light?', answer: 'There is no sunlight down there', wrong: ['The water there is very warm', 'The pressure there is very high', 'Plants there need extra light'], explain: 'Below 1,000 meters the water is completely dark, so they make light.' },
      { skill: 'read.main', prompt: 'What is this passage mainly about?', answer: 'How light changes with ocean depth', wrong: ['How anglerfish find a mate', 'Why the ocean pressure gets so high', 'How plants grow in the ocean'], explain: 'It describes the sunlit, twilight and dark zones and the light in each.' },
    ],
  },
  {
    id: 'r3-trailmap', title: 'The trail fork', kind: 'story',
    text: 'Mateo and Nia were supposed to meet Mateo’s older cousin at the lake, but the trail forked and the sign had fallen over. Nia unfolded the park map. The key showed that the dotted line was the walking path and the thick brown line was a steep trail. “We started at the red dot,” she said, “and we passed the picnic tables. So we’re here.” She pointed at a spot just before the fork. The lake was to the right of it. Mateo checked the little arrow in the corner of the map. “North is that way, so right is east,” he said. “Lake’s east.” They took the right path, and ten minutes later the cousin waved at them from a bench by the water.',
    questions: [
      { skill: 'read.detail', prompt: 'What did the dotted line on the map show?', answer: 'The walking path', wrong: ['A steep trail', 'The picnic tables', 'The lake shore'], explain: 'The key showed that the dotted line was the walking path.' },
      { skill: 'read.infer', prompt: 'How did Nia work out where they were?', answer: 'She matched what they passed to the map', wrong: ['A sign at the fork told her the name of the place', 'Her cousin sent a message', 'She followed the brown line'], explain: 'She said they started at the red dot and passed the picnic tables.' },
      { skill: 'read.main', prompt: 'What is the story mostly about?', answer: 'Two friends using a map to choose a path', wrong: ['A cousin who got lost at a lake', 'Mateo and Nia setting up a picnic', 'A trail that was closed for repairs last week'], explain: 'Nia and Mateo read the map, find the lake’s direction and take the right path.' },
    ],
  },
  {
    id: 'r3-play', title: 'One line', kind: 'story',
    text: 'Omar had one line in the class play: “The river is rising.” He had said it perfectly at home forty times. But on stage, with the whole class watching, his mind went blank. The silence stretched. In the front row, Priya, who was holding the script, whispered the first word, “The…” and Omar’s memory snapped back. “The river is rising,” he said, a little too loudly. A few people laughed, but kindly. Afterward, Omar sat next to Priya on the edge of the stage. “I knew it at home,” he said. “Everyone forgets sometimes,” Priya answered. “Next time, we can practice with the lights on and a few people in the room.”',
    questions: [
      { skill: 'read.detail', prompt: 'What was Omar’s one line in the play?', answer: 'The river is rising', wrong: ['The play is starting', 'The rain is falling', 'The water is rising'], explain: 'The first sentence gives his line: “The river is rising.”' },
      { skill: 'read.infer', prompt: 'Why did Priya whisper the first word?', answer: 'To help him remember his line', wrong: ['To tell him to speak louder', 'To read the next scene', 'To start the play again'], explain: 'Omar’s mind had gone blank, and her whisper made his memory snap back.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “blank” mean?', answer: 'Empty, with nothing in it', wrong: ['Full of loud noise', 'Very calm and sleepy', 'Covered in white paint'], explain: 'His mind went blank means he could not remember his line.' },
    ],
  },
  {
    id: 'r3-tent', title: 'The backyard tent', kind: 'story',
    text: 'Quinn and Rosa spent Saturday afternoon trying to put up an old tent in the backyard. Each time they pushed the poles up, one side sagged and the whole thing flopped over. “Maybe the stakes are the problem,” said Rosa. She noticed that the loose ground near the fence let the stakes wobble. The grass by the shed was firmer. They carried the tent there and hammered the stakes in at an angle, leaning away from the tent, and then pulled the ropes tight. This time the tent stood up straight. “Ropes pulling out, stakes leaning out,” Quinn said, nodding. Rosa crawled inside with a flashlight and a book. “It’s a bit lopsided,” she called, “but it’s ours.”',
    questions: [
      { skill: 'read.detail', prompt: 'Where did they put the tent the second time?', answer: 'On firmer grass near the shed', wrong: ['On loose ground by the fence', 'On the porch near the door', 'On firm grass under a tree'], explain: 'The text says the grass by the shed was firmer, so they carried the tent there.' },
      { skill: 'read.infer', prompt: 'Why did the tent stand up the second time?', answer: 'The stakes held firmly in the ground', wrong: ['The poles were made longer', 'Rosa held the poles up from the inside', 'The ropes were taken off'], explain: 'On firmer ground and with angled stakes, the stakes no longer wobbled.' },
      { skill: 'read.main', prompt: 'What is this story mostly about?', answer: 'Two friends fixing a problem with a tent', wrong: ['Rosa reading a book in the dark', 'A tent that blew away in wind', 'Quinn and Rosa buying new poles'], explain: 'The friends work out why the tent flopped over and fix it.' },
    ],
  },
  {
    id: 'r3-raingauge', title: 'The rain gauge', kind: 'story',
    text: 'Sami and Tomas built a rain gauge for science class from a clear plastic bottle. Tomas cut the top off, flipped it upside down and set it in the bottle like a funnel. Sami stuck a ruler to the side with tape. They left it in the garden and checked it each afternoon for a week. On Monday there were three millimeters of rain. On Tuesday, nothing. By Thursday the bottle held twelve millimeters. “Hang on,” Sami said. “That’s more than last time. Did we empty it?” They had not. The numbers added up as the rain collected. Tomas wrote a note on their chart: “Empty the bottle after each reading.” The next day, they did it properly.',
    questions: [
      { skill: 'read.detail', prompt: 'What did Tomas use as a funnel?', answer: 'The top of the bottle', wrong: ['A plastic cup', 'A rolled sheet of paper', 'A taped ruler'], explain: 'Tomas cut the top off the bottle, flipped it and set it in like a funnel.' },
      { skill: 'read.infer', prompt: 'Why did the numbers keep getting bigger?', answer: 'Old rain was still in the bottle', wrong: ['It rained harder each and every afternoon', 'The ruler had slipped down', 'It was left out for a week'], explain: 'They had not emptied it, so the numbers added up as the rain collected.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “gauge” mean?', answer: 'A tool for measuring something', wrong: ['A funnel for pouring water', 'A kind of weather forecast', 'A chart of the garden'], explain: 'The rain gauge is a bottle with a ruler that measures how much rain falls.' },
    ],
  },
  {
    id: 'r3-kite', title: 'The red kite', kind: 'story',
    text: 'Vik’s kite would not leave the ground. He ran across the field, holding the string, but each time the kite rose a little and then dropped like a stone. Uma, watching from the fence, called out, “There’s no wind down there. Look at the flag!” She pointed at the flagpole by the school. Its flag hung limp. “Wait till it moves,” she said. They sat on the grass and ate oranges. After a while the flag began to flutter, and then stretch out straight. “Now,” said Uma. Vik held the kite up, felt a steady push of air, and let the string run out through his fingers. The kite climbed higher and higher until it was a red speck.',
    questions: [
      { skill: 'read.detail', prompt: 'How did Uma know there was no wind?', answer: 'The flag was hanging limp', wrong: ['The grass was not moving', 'Vik ran across the field', 'The flagpole was too tall'], explain: 'Uma pointed to the flag by the school, which hung limp.' },
      { skill: 'read.infer', prompt: 'Why did Uma tell Vik to wait?', answer: 'The kite needs wind to fly well', wrong: ['The kite needed a longer string', 'Vik had not finished his orange', 'The flag needed to be fixed'], explain: 'Running did not help, and the kite flew once the wind picked up.' },
      { skill: 'read.main', prompt: 'What is the story mostly about?', answer: 'Waiting for the right wind to fly a kite', wrong: ['Two friends who ate oranges at school every day', 'A flag that blew down in a storm', 'Vik building a bigger kite'], explain: 'The kite only flies after Vik and Uma wait for the wind to arrive.' },
    ],
  },
  {
    id: 'r3-feeder', title: 'The bird feeder', kind: 'story',
    text: 'Xavi and Wren hung a bird feeder from the fence and filled it with seeds. By the next morning, it was empty. There were no birds in sight, but a squirrel sat on the fence post with its cheeks bulging. “It jumps from the fence,” Wren said. They watched it leap from the post to the feeder in one bounce. Xavi measured the jump with a tape measure. It was about as long as his arm span. They moved the feeder to a branch in the middle of the yard, far from the fence and the tree trunk, and hung it on a long string. The squirrel ran along the fence, stopped, and twitched its tail. It could not reach. That afternoon, two sparrows and a cardinal took turns at the feeder, and Wren wrote their names in a notebook.',
    questions: [
      { skill: 'read.detail', prompt: 'Where did they move the feeder?', answer: 'To a branch in the middle of the yard', wrong: ['To the top of the fence post', 'Next to the tree trunk', 'Inside by the window'], explain: 'The story says they moved it to a branch in the middle of the yard.' },
      { skill: 'read.infer', prompt: 'Why was the feeder empty the first morning?', answer: 'The squirrel had eaten the seeds', wrong: ['The birds had eaten the seeds', 'The wind blew the seeds out', 'Xavi forgot to fill it'], explain: 'No birds were there, and the squirrel sat nearby with bulging cheeks.' },
      { skill: 'read.main', prompt: 'What is this story mostly about?', answer: 'Two friends keeping a squirrel away from a feeder', wrong: ['Wren writing the names of birds in a notebook at home', 'Xavi measuring his arm span', 'A squirrel that lives in a tree'], explain: 'Xavi and Wren work out how the squirrel reaches the feeder and move it.' },
    ],
  },
]
