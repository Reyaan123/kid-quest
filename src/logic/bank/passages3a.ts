import type { Passage } from './types'

/** Grades 4–5 reading passages, part A: six nonfiction, six stories. Topics never repeat a band 1 or 2 passage. */
export const PASSAGES_3A: readonly Passage[] = [
  {
    id: 'r3-tides', title: 'Twice a day', kind: 'nonfiction',
    text: 'Twice a day, the sea creeps up the beach and then slips away again. These rising and falling waters are called tides. They are caused mostly by the moon. The moon’s gravity pulls on Earth and its oceans, and the water bulges out toward the moon. A second bulge forms on the far side of Earth, away from the moon. As Earth spins, a beach passes through both bulges each day. That is why most places have two high tides and two low tides each day, about six hours apart. Sailors and fishers check tide tables before heading out, because a boat can get stuck on mud when the water is low. At low tide, people also explore tide pools, where crabs, snails and small fish wait for the sea to return.',
    questions: [
      { skill: 'read.detail', prompt: 'How far apart are a high tide and the next low tide?', answer: 'About six hours', wrong: ['Twice a day', 'About three hours', 'About six days'], explain: 'The text says high and low tides are about six hours apart.' },
      { skill: 'read.infer', prompt: 'Why might a boat get stuck on mud at low tide?', answer: 'There is not enough water to float on', wrong: ['The moon’s gravity pulls the boat down', 'Tide pools fill up around the boat', 'Sailors read the tide table wrongly'], explain: 'The text says a boat can get stuck on mud when the water is low.' },
      { skill: 'read.main', prompt: 'What is this passage mainly about?', answer: 'What tides are and what causes them', wrong: ['How sailors and fishers plan trips', 'How the moon moves around Earth', 'Why the sea tastes salty'], explain: 'Most of the passage explains tides and how the moon’s pull makes them.' },
    ],
  },
  {
    id: 'r3-lock', title: 'Inside a lock', kind: 'nonfiction',
    text: 'A common door lock hides a row of small metal pins inside a cylinder. Each pin is split into two pieces, and a spring pushes each pair down so that they block the cylinder from turning. When you push the right key into the lock, the ridges and dips along its edge lift each pair of pins to just the right height. The gaps between the pieces line up exactly with the edge of the cylinder, so the cylinder is free to turn. Turning the key moves a bolt that slides in or out of the door frame. A key with the wrong cuts lifts some pins too high or not high enough, so the cylinder stays stuck. That is why a key that looks almost the same still will not open your door.',
    questions: [
      { skill: 'read.detail', prompt: 'What keeps the pins pushed down before a key goes in?', answer: 'A spring pushes them down', wrong: ['The ridges on the key edge', 'A small magnet near the bolt', 'A spring and a small magnet'], explain: 'The text says a spring pushes each pair of pins down.' },
      { skill: 'read.infer', prompt: 'Why will a key with slightly wrong cuts not open the door?', answer: 'Some pins end up at the wrong height', wrong: ['The key is much too heavy for the spring', 'The bolt slides out of the frame', 'It turns the cylinder the wrong way'], explain: 'The text says wrong cuts lift some pins too high or too low.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “ridges” mean?', answer: 'Raised lines along an edge', wrong: ['Small holes in a door', 'Springs that push back', 'Low dips cut into metal'], explain: 'The ridges and dips along the key’s edge are its raised and lowered parts.' },
    ],
  },
  {
    id: 'r3-bats', title: 'Hunting with sound', kind: 'nonfiction',
    text: 'Many bats hunt at night, when it is too dark to see well. To find food, they use sound. A bat makes very high squeaks, often too high for people to hear. Each squeak travels out, hits a moth or a tree, and bounces back as an echo. By listening to the echoes, the bat can tell where things are, how big they are and which way they are moving. Finding things by listening to echoes is called echolocation. Bats are not blind, though. Most bats can see, and fruit bats find much of their food by sight and smell. Bats that eat insects help keep the number of moths and mosquitoes down, which is one reason farmers are glad to have them nearby.',
    questions: [
      { skill: 'read.detail', prompt: 'What does a bat listen to when it hunts?', answer: 'The echoes of its squeaks', wrong: ['The flap of moth wings', 'The smell of ripe fruit', 'Other bats calling'], explain: 'The text says the bat listens to the echoes that bounce back.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “echolocation” mean?', answer: 'Finding things by listening to echoes', wrong: ['Seeing things clearly in the dark night', 'Making very loud squeaks', 'Flying in a straight line'], explain: 'The text says finding things by listening to echoes is called echolocation.' },
      { skill: 'read.infer', prompt: 'Why do many bats hunt with sound instead of sight?', answer: 'It is too dark at night to see well', wrong: ['Bats are blind', 'Moths make loud noises', 'Sound travels much faster than bats can fly'], explain: 'They hunt at night, when it is too dark to see well. Bats are not blind.' },
    ],
  },
  {
    id: 'r3-float', title: 'A duck in the bath', kind: 'nonfiction',
    text: 'Drop a pebble into a bathtub and it sinks. Put in a rubber duck, and it floats. Whether something floats depends on how heavy it is for its size. When an object goes into water, it pushes some water out of the way, and the water pushes back up on the object. If the object is light for its size, like a duck full of air, that upward push is enough to hold it up. A pebble is heavy for its size, so the push is not enough, and it sinks. That is how a huge steel ship can float. Its hull is shaped like a giant bowl that holds mostly air, so the whole ship is light for its size. If water pours into the hull, the ship becomes heavy for its size and sinks.',
    questions: [
      { skill: 'read.detail', prompt: 'What does a ship’s hull hold mostly?', answer: 'Air', wrong: ['Water', 'Steel', 'Sand'], explain: 'The text says the hull is shaped like a giant bowl that holds mostly air.' },
      { skill: 'read.infer', prompt: 'What would most likely happen to a solid steel ball in water?', answer: 'It would sink', wrong: ['It would float like a ship', 'It would float halfway up', 'It would roll across the top'], explain: 'A solid steel ball has no air inside, so it is heavy for its size and sinks.' },
      { skill: 'read.main', prompt: 'What is this passage mainly about?', answer: 'Why some things float and others sink', wrong: ['How steel ships are built', 'Why rubber ducks are filled with air inside', 'How to fill a bathtub'], explain: 'The passage explains how being light or heavy for its size decides if a thing floats.' },
    ],
  },
  {
    id: 'r3-fridge', title: 'Cold food, warm kitchen', kind: 'nonfiction',
    text: 'A fridge does not make cold. It moves heat from the inside of the box to the outside. A special liquid called a refrigerant flows through thin tubes. Inside the fridge, the liquid turns into a gas and soaks up heat from your food, which cools the air in the box. A pump called a compressor then squeezes the gas, which makes it hot. The hot gas flows through the tubes on the back of the fridge, where it gives its heat off to the room. That is why the back can feel warm. Once the gas has lost its heat, it turns back into a liquid and goes around again. A small switch turns the compressor on only when the inside gets too warm, so the fridge hums on and off.',
    questions: [
      { skill: 'read.detail', prompt: 'What does the compressor do to the gas?', answer: 'It squeezes the gas', wrong: ['It soaks up heat from food', 'It turns the gas to ice', 'It squeezes the liquid'], explain: 'The text says the compressor squeezes the gas, which makes it hot.' },
      { skill: 'read.infer', prompt: 'Why can the back of a fridge feel warm?', answer: 'Heat from inside is let out there', wrong: ['The light inside is hot', 'The food inside is cooking', 'Warm food gives off heat there'], explain: 'The hot gas gives its heat off to the room through the tubes at the back.' },
      { skill: 'read.main', prompt: 'What is this passage mainly about?', answer: 'A fridge moves heat out of the box', wrong: ['A compressor squeezes a gas', 'A fridge makes cold from nothing', 'A fridge cools food using a special liquid'], explain: 'The first lines say a fridge moves heat rather than making cold.' },
    ],
  },
  {
    id: 'r3-roots', title: 'What roots do', kind: 'nonfiction',
    text: 'A plant’s roots do more than hold it in the ground. Tiny hairs along the roots take in water and minerals from the soil. The water travels up through narrow tubes in the stem to the leaves. In the leaves, the plant uses sunlight, water and a gas from the air called carbon dioxide to make its own food. This is called photosynthesis. Leaves have tiny openings, called stomata, that let carbon dioxide in and let water vapor and oxygen out. Plants release oxygen, the gas people and animals breathe. Roots also stop soil from washing away in heavy rain. Gardeners water the soil near the base of a plant, rather than the leaves, because that is where the roots take in water.',
    questions: [
      { skill: 'read.fact', prompt: 'What gas do leaves take in from the air?', answer: 'Carbon dioxide', wrong: ['Water vapor', 'Nitrogen gas', 'Carbon and oxygen'], explain: 'The text says stomata let carbon dioxide in.' },
      { skill: 'read.infer', prompt: 'What would most likely happen to a plant with damaged roots?', answer: 'It would struggle to get water', wrong: ['Its leaves would soak up more sunlight', 'Its leaves would make more oxygen', 'It would grow taller faster'], explain: 'Roots take in the water the plant needs, so damaged roots would limit it.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “stomata” mean?', answer: 'Tiny openings in the leaves', wrong: ['Narrow tubes in the stem', 'Small seeds in the soil', 'Tiny openings in the roots'], explain: 'The text says leaves have tiny openings called stomata.' },
    ],
  },
  {
    id: 'r3-overdue', title: 'Under the bed', kind: 'story',
    text: 'Ana found the library book under her bed on Sunday evening. It was due back on Saturday. She turned it over in her hands and tried to think of a way to avoid the librarian. She could slip it into the return slot before school and say nothing. Or she could tell the truth. Her brother Ben, who was brushing his teeth, poked his head around the door. “You look like you swallowed a sock,” he said. Ana explained. “It’s only two days late,” Ben said. “Just say sorry.” The next morning, Ana walked to the desk and put the book down. “I’m sorry, this is late,” she said. The librarian smiled, stamped the card and said the fine for two days was ten cents. Ana had exactly that in her pocket.',
    questions: [
      { skill: 'read.detail', prompt: 'How late was the library book?', answer: 'Two days', wrong: ['Ten cents', 'Five days', 'Two weeks'], explain: 'Ben says it is only two days late, and the fine was for two days.' },
      { skill: 'read.infer', prompt: 'Why did Ben say Ana looked like she swallowed a sock?', answer: 'She looked worried and uncomfortable', wrong: ['She looked sleepy after reading', 'She was brushing her teeth', 'She looked surprised to see her brother'], explain: 'Ana was worried about the late book, which Ben could see on her face.' },
      { skill: 'read.main', prompt: 'What is this story mostly about?', answer: 'Ana deciding to admit a late book', wrong: ['Ben brushing his teeth at night', 'A librarian who forgets due dates', 'Ana losing a book at school'], explain: 'Ana decides between hiding the book and telling the truth, then tells it.' },
    ],
  },
  {
    id: 'r3-chain', title: 'The slipping chain', kind: 'story',
    text: 'Chen’s bike chain kept slipping off whenever he pedaled uphill. He had pushed it back on three times already, and his hands were black with grease. Dara, riding beside him, stopped and looked at the back wheel. “Your wheel is too far forward,” she said. “The chain is loose.” She showed him the bolt that held the wheel in place. Chen loosened it, slid the wheel back until the chain was snug, and tightened the bolt again. He tried a short ride along the path. The chain stayed put, even on the steepest part. “How did you know that?” Chen asked. “My uncle fixes bikes,” said Dara. “He says a loose chain is usually a wheel problem, not a chain problem.”',
    questions: [
      { skill: 'read.detail', prompt: 'What did Chen do to fix the problem?', answer: 'Slid the wheel back and tightened the bolt', wrong: ['Bought a new chain from a shop', 'Pushed the chain back on again', 'Loosened the bolt and rode away down the hill'], explain: 'Chen loosened the bolt, slid the wheel back and tightened the bolt again.' },
      { skill: 'read.infer', prompt: 'Why did the chain stay on at the steepest part?', answer: 'The chain was no longer too loose', wrong: ['Chen pedaled more gently', 'Dara’s uncle fixed the bike for him', 'The bolt had been left loose'], explain: 'Moving the wheel back made the chain snug, so it stopped slipping.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “snug” mean?', answer: 'Fitting tightly', wrong: ['Covered in grease', 'Very crooked', 'Very noisy'], explain: 'Chen slid the wheel back until the chain fitted tightly, so it stopped slipping.' },
    ],
  },
  {
    id: 'r3-buspass', title: 'Pockets and a bench', kind: 'story',
    text: 'Eli patted every pocket twice. His bus pass was gone. The bus to the swimming pool was already pulling up, and his cousin Femi was waving from the third window. Eli took a deep breath and tried to think. He had passed the bakery, the bench, and the park gate on the way to the stop. Maybe it had slipped out when he tied his shoe at the bench. He ran back, and there it lay, face down on the path. By the time he returned, the bus doors were closing. The driver saw him jogging and waited. “Thanks,” Eli panted, sliding into the seat next to Femi. “Next time,” Femi said, grinning, “clip it to your bag.”',
    questions: [
      { skill: 'read.detail', prompt: 'Where did Eli find his bus pass?', answer: 'On the path by the bench', wrong: ['At the park gate', 'In his coat pocket', 'On top of the bench'], explain: 'He ran back to the bench, and the pass lay face down on the path.' },
      { skill: 'read.infer', prompt: 'Why did Femi say to clip the pass to his bag?', answer: 'So it would be harder to lose', wrong: ['So the driver could see it', 'So it would stay dry at the pool', 'So he could tie his shoe'], explain: 'Eli had just lost the pass, so Femi suggested a way to keep hold of it.' },
      { skill: 'read.main', prompt: 'What is this story mostly about?', answer: 'Eli losing and finding his bus pass', wrong: ['Eli and Femi racing each other to the pool', 'A driver who waits for passengers', 'Eli buying a new bus pass'], explain: 'Eli loses his pass, goes back for it, and finds it before the bus leaves.' },
    ],
  },
  {
    id: 'r3-bridge', title: 'Twenty minutes', kind: 'story',
    text: 'Gus and Hana had one sheet of paper and twenty minutes to build a bridge that could hold a jar of coins. Gus wanted to fold the paper flat like a ramp. Hana wanted to roll it into tubes. They argued until Gus slid his flat bridge across two stacks of books and set the jar on top. It sagged in the middle and the coins slid out. Hana rolled the paper into four tubes, laid them side by side, and rested the jar on top. This time the bridge held. “Rolling made it stiffer,” Hana said. Gus nodded and picked up the jar. “Okay,” he said. “Tubes win. Let’s see how many coins it can hold.”',
    questions: [
      { skill: 'read.detail', prompt: 'What did Hana do to the paper?', answer: 'Rolled it into four tubes', wrong: ['Folded it flat like a ramp', 'Cut it into thin strips', 'Rolled it into one big tube'], explain: 'Hana rolled the paper into four tubes and laid them side by side.' },
      { skill: 'read.infer', prompt: 'Why did the flat bridge fail?', answer: 'Flat paper was too bendy to hold it', wrong: ['They only had twenty minutes', 'The jar was far too heavy for the paper', 'The books moved apart'], explain: 'The flat paper sagged, and Hana said rolling made paper stiffer.' },
      { skill: 'read.main', prompt: 'What is this story mainly about?', answer: 'Two friends testing ways to build a bridge', wrong: ['Gus winning a long argument with his friend Hana', 'Gus building a ramp from paper', 'Hana building a bridge by herself'], explain: 'Gus and Hana try a flat bridge and a tube bridge to see which holds.' },
    ],
  },
  {
    id: 'r3-recorder', title: 'The squeaky recorder', kind: 'story',
    text: 'Jada’s recorder squeaked on the same note every time she played. The class concert was on Thursday, and it was already Tuesday. She tried blowing softer, then harder, but the squeak stayed. At lunch, Hugo, who played the clarinet, asked her to show him. He listened and pointed to her finger. “You’re not covering the hole all the way,” he said. “Your finger is just resting on the side.” Jada pressed her fingertip flat over the hole, so the pad covered it. She blew a soft note, and it came out clear and round. All week, she checked her fingers before every song. On Thursday, the only sound from the recorder was the tune.',
    questions: [
      { skill: 'read.detail', prompt: 'Why did the recorder squeak?', answer: 'A finger did not cover a hole', wrong: ['She blew much too hard', 'The recorder had a crack in it', 'A finger covered the wrong hole'], explain: 'Hugo said her finger was not covering the hole all the way.' },
      { skill: 'read.infer', prompt: 'What does the last sentence suggest about the concert?', answer: 'Jada’s playing had no squeaks', wrong: ['Jada did not play at all', 'The recorder was too quiet to hear', 'Hugo played instead of Jada'], explain: 'It says the only sound was the tune, so there were no squeaks.' },
      { skill: 'read.vocab', prompt: 'In the passage, what does “pad” mean?', answer: 'The soft part of a fingertip', wrong: ['A small notebook for songs', 'A cushion on a chair', 'The edge of the hole'], explain: 'She pressed her fingertip flat so the pad, its soft part, covered the hole.' },
    ],
  },
  {
    id: 'r3-sunflower', title: 'Kofi’s sunflower', kind: 'story',
    text: 'Kofi’s sunflower seedling had turned yellow at the edges, and he did not know why. He watered it every morning and every night, because he thought more water meant more growth. Lena, who sat next to him, peered into the pot. “The soil is soggy,” she said. “And look, there are no holes in the bottom.” Kofi frowned. The water had nowhere to go. Lena helped him carry the pot outside, tip the plant out, and move it to a new pot with holes. They added dry soil and gave it only a small drink. “Now we wait,” Lena said. A week later, the edges were still yellow, but a new green leaf had unfolded at the top.',
    questions: [
      { skill: 'read.detail', prompt: 'What did the first pot not have?', answer: 'Holes in the bottom', wrong: ['A saucer to catch water', 'Enough dry soil', 'Holes in the leaves'], explain: 'Lena said there were no holes in the bottom of the pot.' },
      { skill: 'read.infer', prompt: 'Why had the sunflower turned yellow at the edges?', answer: 'Too much water stayed in the soil', wrong: ['Kofi forgot to water it', 'It was moved outside too soon', 'It needed a much bigger pot'], explain: 'Kofi watered it often and the pot could not drain, so the soil was soggy.' },
      { skill: 'read.main', prompt: 'What is this story mainly about?', answer: 'Finding out why a plant looked unwell', wrong: ['Moving a plant to a bigger pot', 'Kofi and Lena planting sunflowers together', 'Which plants need the most water'], explain: 'Kofi and Lena work out why the seedling is yellow, then fix the cause.' },
    ],
  },
]
