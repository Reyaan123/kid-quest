import type { Passage } from './types'

/** Grades 4–5 reading passages, part B: six nonfiction, six stories. */
export const PASSAGES_3B: readonly Passage[] = [
  {
    id: 'r3-owl', title: 'Silent owls', kind: 'nonfiction',
    text: 'Most birds make a whooshing sound when they fly, but an owl glides almost silently. The edges of its wing feathers are soft and fringed like a comb, which breaks up the air into small swirls instead of one loud rush. This helps an owl creep up on mice and voles in the dark. An owl’s ears help too. On many owls, one ear sits a little higher on the head than the other. A sound reaches the two ears at slightly different times, and this tells the owl exactly where a rustle is coming from. An owl cannot move its eyes in their sockets, since they are shaped like tubes, so it turns its whole head instead. Some owls can turn their heads about 270 degrees.',
    questions: [
      { skill: 'read.fact', prompt: 'How far can some owls turn their heads?', answer: 'About 270 degrees', wrong: ['About 180 degrees', 'About 360 degrees', 'About 90 degrees'], explain: 'The last sentence says some owls can turn their heads about 270 degrees.' },
      { skill: 'read.infer', prompt: 'Why are quiet wings useful to an owl?', answer: 'Mice cannot hear it coming', wrong: ['It can fly faster than mice', 'It helps the owl hear rustles', 'Fringed feathers keep it warm'], explain: 'Soft wings let the owl creep up on mice and voles without being heard.' },
      { skill: 'read.main', prompt: 'What is the main idea of this passage?', answer: 'Owls have body parts for hunting at night', wrong: ['Owls can turn their heads far', 'All birds fly without any noise', 'Owls eat only mice and voles'], explain: 'The wings, ears and eyes all help the owl find and catch prey in the dark.' },
    ],
  },
  {
    id: 'r3-rain', title: 'Where rain comes from', kind: 'nonfiction',
    text: 'Rain starts as water on the ground. The sun warms oceans, lakes and puddles, and some of the water turns into an invisible gas called water vapour. This is called evaporation. The vapour rises, and high in the sky the air is much colder. There, the vapour cools and turns back into tiny drops of liquid water. This is called condensation. Millions of these drops gather around specks of dust and form a cloud. Inside the cloud, drops bump into each other and join together. When they get too heavy to float, they fall as rain. If the air near the ground is below freezing, the water falls as snow or sleet instead. Then the water runs into rivers and the sea, and the cycle begins again.',
    questions: [
      { skill: 'read.detail', prompt: 'What do the tiny drops in a cloud gather around?', answer: 'Specks of dust', wrong: ['Water vapour', 'Drifting seeds', 'Other clouds'], explain: 'The text says millions of drops gather around specks of dust.' },
      { skill: 'read.infer', prompt: 'What would happen to a puddle on a hot, sunny day?', answer: 'It would slowly turn into vapour', wrong: ['It would flow into the sea', 'It would turn into a cloud at once', 'It would freeze into ice'], explain: 'The sun warms puddles, and some of the water turns into water vapour.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “condensation” mean?', answer: 'Vapour cooling into liquid drops', wrong: ['Water warming into vapour', 'Drops falling as rain', 'Rivers running to the sea'], explain: 'The text says vapour cools and turns back into drops, called condensation.' },
    ],
  },
  {
    id: 'r3-moon', title: 'Shapes of the moon', kind: 'nonfiction',
    text: 'The moon does not make its own light. It shines because it reflects sunlight, and at any moment the sun lights up half of it. What changes through the month is how much of that bright half we can see from Earth. The moon takes about 29 days to go through all its shapes, from one new moon to the next. When it sits between Earth and the sun, its lit side faces away from us, and we see a new moon, which is almost invisible. A week later we see half of the lit side, called a first quarter. When Earth is between the moon and the sun, the whole bright face points toward us, and we see a full moon. Then the shape shrinks again. The moon itself never changes. Only our view of it does.',
    questions: [
      { skill: 'read.fact', prompt: 'About how long do the moon’s shapes take to repeat?', answer: 'About 29 days', wrong: ['About 7 days', 'About 365 days', 'About 12 days'], explain: 'The text says the moon takes about 29 days to go through all its shapes.' },
      { skill: 'read.infer', prompt: 'What can you tell about moonlight from the passage?', answer: 'It is sunlight bouncing off the moon', wrong: ['It is made by heat inside the moon', 'It comes from Earth’s oceans', 'It is a glow that grows each night'], explain: 'The first lines say the moon shines because it reflects sunlight.' },
      { skill: 'read.main', prompt: 'What is the main idea of the passage?', answer: 'The moon’s shapes come from our changing view', wrong: ['The moon really shrinks and grows each month', 'The moon makes light of its own', 'Earth’s shadow covers the moon each night'], explain: 'The last lines say the moon itself never changes, only our view of it.' },
    ],
  },
  {
    id: 'r3-gears', title: 'Bicycle gears', kind: 'nonfiction',
    text: 'A bicycle with gears lets a rider keep pedalling at a comfortable speed on both hills and flat roads. The pedals turn a large toothed wheel at the front, and a chain links it to a smaller toothed wheel at the back. When the chain sits on a small front wheel and a big back wheel, the rider is in a low gear. Each push of the pedals turns the back wheel only a little, but it takes less effort, so it is good for climbing. When the chain sits on a big front wheel and a small back wheel, the rider is in a high gear. Each pedal turn spins the back wheel many times, so the bike goes fast on flat ground, though it takes more effort.',
    questions: [
      { skill: 'read.detail', prompt: 'Which gear takes less effort on each push of the pedals?', answer: 'A low gear', wrong: ['A high gear', 'A loose chain', 'A wide chain'], explain: 'The text says a low gear takes less effort, so it is good for climbing.' },
      { skill: 'read.infer', prompt: 'Why might a rider switch to a higher gear on a flat road?', answer: 'To go faster with each pedal turn', wrong: ['To make climbing easier', 'To pedal with less effort', 'To turn the back wheel less'], explain: 'In a high gear each pedal turn spins the back wheel many times.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “effort” mean?', answer: 'The work you put into something', wrong: ['How fast something travels', 'The size of a toothed wheel', 'A short push on the pedal'], explain: 'Low gears take less effort, meaning less work from the rider’s legs.' },
    ],
  },
  {
    id: 'r3-heart', title: 'Your heart', kind: 'nonfiction',
    text: 'Your heart is a muscle about the size of your fist. It sits slightly to the left in the middle of your chest and works without a break. Each time it squeezes, it pushes blood through tubes called blood vessels. The blood carries oxygen from your lungs to every part of your body. When you press two fingers gently on your wrist, you can feel the squeeze as a small tap. That tap is your pulse. A resting adult’s heart beats about 60 to 100 times a minute. A child’s heart usually beats a little faster. During hard exercise, the muscles need more oxygen, so the heart beats faster to deliver it. Afterwards, your pulse slowly settles back to its resting rate.',
    questions: [
      { skill: 'read.fact', prompt: 'How often does a resting adult’s heart beat?', answer: 'About 60 to 100 times a minute', wrong: ['About 10 to 20 times a minute', 'About 200 to 300 times a minute', 'About 60 to 100 times an hour'], explain: 'The text says a resting adult’s heart beats about 60 to 100 times a minute.' },
      { skill: 'read.infer', prompt: 'Why does your pulse slow down after you stop running?', answer: 'Your muscles need less oxygen', wrong: ['The blood has run out of oxygen', 'The heart is about as big as a fist', 'Your wrist stops feeling taps'], explain: 'The heart sped up to deliver oxygen, so it settles when muscles need less.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “pulse” mean?', answer: 'The tap of your heart’s squeeze', wrong: ['The tube that carries blood', 'The air that fills your lungs', 'The muscle in your chest'], explain: 'The text says the small tap you feel on your wrist is your pulse.' },
    ],
  },
  {
    id: 'r3-deepsea', title: 'Layers of the sea', kind: 'nonfiction',
    text: 'Sunlight reaches only the top of the ocean. In the sunlit zone, which goes down about 200 metres, there is enough light for plants and tiny floating algae to grow. Most sea life lives here, including many fish, turtles and dolphins. Below this is the twilight zone, down to about 1,000 metres. Only a faint blue glow reaches it, and plants cannot grow. Below 1,000 metres, the water is completely dark and very cold, and the pressure is huge. Even so, animals live there. Some, such as certain jellyfish and anglerfish, produce light with their bodies. Scientists call this glow bioluminescence. Animals in the deep use it to find food, attract mates or confuse hunters.',
    questions: [
      { skill: 'read.fact', prompt: 'About how deep does the sunlit zone go?', answer: 'About 200 metres', wrong: ['About 1,000 metres', 'About 20 metres', 'About 2,000 metres'], explain: 'The text says the sunlit zone goes down about 200 metres.' },
      { skill: 'read.infer', prompt: 'Why do deep-sea animals make their own light?', answer: 'There is no sunlight down there', wrong: ['The water there is very warm', 'The pressure there is very high', 'Plants there need extra light'], explain: 'Below 1,000 metres the water is completely dark, so they make light.' },
      { skill: 'read.main', prompt: 'What is this passage mainly about?', answer: 'How light changes with ocean depth', wrong: ['How anglerfish find a mate', 'Why ocean pressure is so high', 'How plants grow in the ocean'], explain: 'It describes the sunlit, twilight and dark zones and the light in each.' },
    ],
  },
  {
    id: 'r3-trailmap', title: 'The trail fork', kind: 'story',
    text: 'Mateo and Nia were supposed to meet Mateo’s older cousin at the lake, but the trail forked and the sign had fallen over. Nia unfolded the park map. The key showed that the dotted line was the walking path and the thick brown line was a steep trail. “We started at the red dot,” she said, “and we passed the picnic tables. So we’re here.” She pointed at a spot just before the fork. The lake was to the right of it. Mateo checked the little arrow in the corner of the map. “North is that way, so right is east,” he said. “Lake’s east.” They took the right path, and ten minutes later the cousin waved at them from a bench by the water.',
    questions: [
      { skill: 'read.detail', prompt: 'What did the dotted line on the map show?', answer: 'The walking path', wrong: ['A steep trail', 'The picnic tables', 'The lake shore'], explain: 'The key showed that the dotted line was the walking path.' },
      { skill: 'read.infer', prompt: 'How did Nia work out where they were?', answer: 'She matched what they passed to the map', wrong: ['A sign told her the place’s name', 'Her cousin sent a message', 'She followed the brown line'], explain: 'She said they started at the red dot and passed the picnic tables.' },
      { skill: 'read.main', prompt: 'What is the story mostly about?', answer: 'Two friends using a map to choose a path', wrong: ['A cousin who got lost at a lake', 'Mateo and Nia setting up a picnic', 'A trail that was closed for repairs'], explain: 'Nia and Mateo read the map, find the lake’s direction and take the right path.' },
    ],
  },
  {
    id: 'r3-play', title: 'One line', kind: 'story',
    text: 'Omar had one line in the class play: “The river is rising.” He had said it perfectly at home forty times. But on stage, with the whole class watching, his mind went blank. The silence stretched. In the front row, Priya, who was holding the script, whispered the first word, “The…” and Omar’s memory snapped back. “The river is rising,” he said, a little too loudly. A few people laughed, but kindly. Afterwards, Omar sat next to Priya on the edge of the stage. “I knew it at home,” he said. “Everyone forgets sometimes,” Priya answered. “Next time, we can practise with the lights on and a few people in the room.”',
    questions: [
      { skill: 'read.detail', prompt: 'What was Omar’s one line in the play?', answer: 'The river is rising', wrong: ['The play is starting', 'The rain is falling', 'The water is rising'], explain: 'The first sentence gives his line: “The river is rising.”' },
      { skill: 'read.infer', prompt: 'Why did Priya whisper the first word?', answer: 'To help him remember his line', wrong: ['To tell him to speak louder', 'To read the next scene', 'To start the play again'], explain: 'Omar’s mind had gone blank, and her whisper made his memory snap back.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “blank” mean?', answer: 'Empty, with nothing in it', wrong: ['Full of loud noise', 'Very calm and sleepy', 'Covered in white paint'], explain: 'His mind went blank means he could not remember his line.' },
    ],
  },
  {
    id: 'r3-tent', title: 'The backyard tent', kind: 'story',
    text: 'Quinn and Rosa spent Saturday afternoon trying to put up an old tent in the backyard. Each time they pushed the poles up, one side sagged and the whole thing flopped over. “Maybe the pegs are the problem,” said Rosa. She noticed that the loose ground near the fence let the pegs wobble. The grass by the shed was firmer. They carried the tent there and hammered the pegs in at an angle, leaning away from the tent, and then pulled the ropes tight. This time the tent stood up straight. “Ropes pulling out, pegs leaning out,” Quinn said, nodding. Rosa crawled inside with a flashlight and a book. “It’s a bit lopsided,” she called, “but it’s ours.”',
    questions: [
      { skill: 'read.detail', prompt: 'Where did they put the tent the second time?', answer: 'On firmer grass near the shed', wrong: ['On loose ground by the fence', 'On the porch near the door', 'On firm grass under a tree'], explain: 'The text says the grass by the shed was firmer, so they carried the tent there.' },
      { skill: 'read.infer', prompt: 'Why did the tent stand up the second time?', answer: 'The pegs held firmly in the ground', wrong: ['The poles were made longer', 'Rosa held it up from inside', 'The ropes were taken off'], explain: 'On firmer ground and with angled pegs, the pegs no longer wobbled.' },
      { skill: 'read.main', prompt: 'What is this story mostly about?', answer: 'Two friends fixing a problem with a tent', wrong: ['Rosa reading a book in the dark', 'A tent that blew away in wind', 'Quinn and Rosa buying new poles'], explain: 'The friends work out why the tent flopped over and fix it.' },
    ],
  },
  {
    id: 'r3-raingauge', title: 'The rain gauge', kind: 'story',
    text: 'Sami and Tomas built a rain gauge for science class from a clear plastic bottle. Tomas cut the top off, flipped it upside down and set it in the bottle like a funnel. Sami stuck a ruler to the side with tape. They left it in the garden and checked it each afternoon for a week. On Monday there was three millimetres of rain. On Tuesday, nothing. By Thursday the bottle held twelve millimetres. “Hang on,” Sami said. “That’s more than last time. Did we empty it?” They had not. The numbers added up as the rain collected. Tomas wrote a note on their chart: “Empty the bottle after each reading.” The next day, they did it properly.',
    questions: [
      { skill: 'read.detail', prompt: 'What did Tomas use as a funnel?', answer: 'The top of the bottle', wrong: ['A plastic cup', 'A rolled sheet of paper', 'A taped ruler'], explain: 'Tomas cut the top off the bottle, flipped it and set it in like a funnel.' },
      { skill: 'read.infer', prompt: 'Why did the numbers keep getting bigger?', answer: 'Old rain was still in the bottle', wrong: ['It rained harder each afternoon', 'The ruler had slipped down', 'It was left out for a week'], explain: 'They had not emptied it, so the numbers added up as the rain collected.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “gauge” mean?', answer: 'A tool for measuring something', wrong: ['A funnel for pouring water', 'A kind of weather forecast', 'A chart of the garden'], explain: 'The rain gauge is a bottle with a ruler that measures how much rain falls.' },
    ],
  },
  {
    id: 'r3-kite', title: 'The red kite', kind: 'story',
    text: 'Vik’s kite would not leave the ground. He ran across the field, holding the string, but each time the kite rose a little and then dropped like a stone. Uma, watching from the fence, called out, “There’s no wind down there. Look at the flag!” She pointed at the flagpole by the school. Its flag hung limp. “Wait till it moves,” she said. They sat on the grass and ate oranges. After a while the flag began to flutter, and then stretch out straight. “Now,” said Uma. Vik held the kite up, felt a steady push of air, and let the string run out through his fingers. The kite climbed higher and higher until it was a red speck.',
    questions: [
      { skill: 'read.detail', prompt: 'How did Uma know there was no wind?', answer: 'The flag was hanging limp', wrong: ['The grass was not moving', 'Vik ran across the field', 'The flagpole was too tall'], explain: 'Uma pointed to the flag by the school, which hung limp.' },
      { skill: 'read.infer', prompt: 'Why did Uma tell Vik to wait?', answer: 'The kite needs wind to fly well', wrong: ['The kite needed a longer string', 'Vik had not finished his orange', 'The flag needed to be fixed'], explain: 'Running did not help, and the kite flew once the wind picked up.' },
      { skill: 'read.main', prompt: 'What is the story mostly about?', answer: 'Waiting for the right wind to fly a kite', wrong: ['Two friends who ate oranges at school', 'A flag that blew down in a storm', 'Vik building a bigger kite'], explain: 'The kite only flies after Vik and Uma wait for the wind to arrive.' },
    ],
  },
  {
    id: 'r3-glasses', title: 'The blue glasses', kind: 'story',
    text: 'Xavi kept squinting at the whiteboard. Wren, who sat beside him, noticed that he copied the date a bit wrong every day, and that he held his book very close to his face. At break she asked, “Can you see the board?” Xavi shrugged. “It’s fuzzy at the back, that’s all.” They moved to the front row, and he could read every word. After that, Wren suggested he tell his teacher. Xavi did, and a week later he arrived in a pair of round blue glasses. He looked around the classroom as if he had never seen it before. “The leaves on the trees,” he said, staring out of the window. “They’re all separate.”',
    questions: [
      { skill: 'read.detail', prompt: 'What did Xavi notice outside after he got glasses?', answer: 'Each leaf on the trees', wrong: ['A bird on a branch', 'The clouds moving fast', 'The whiteboard far away'], explain: 'He said the leaves on the trees were all separate.' },
      { skill: 'read.infer', prompt: 'Why did Xavi copy the date wrong?', answer: 'He could not see the board clearly', wrong: ['He forgot what day it was', 'Wren gave him the wrong date', 'He was sitting too near the front'], explain: 'Xavi said the board was fuzzy, and glasses later helped him see.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “squinting” mean?', answer: 'Narrowing the eyes to see better', wrong: ['Closing the eyes to sleep', 'Looking away from something', 'Opening the eyes very wide'], explain: 'Xavi squinted at the board because he found it hard to see.' },
    ],
  },
]
