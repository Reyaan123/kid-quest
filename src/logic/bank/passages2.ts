import type { Passage } from './types'

/** 24 passages for grades 2 and 3. Three questions each; twelve are nonfiction. */
export const PASSAGES_2: readonly Passage[] = [
  {
    id: 'r2-octopus', title: 'The octopus', kind: 'nonfiction',
    text: 'An octopus has eight arms and no bones. That lets it squeeze through any gap that is as wide as its beak, which is the only hard part of its body. An octopus also has three hearts. Two send blood past the gills, where it picks up oxygen. The third sends blood around the rest of the body. Most octopuses live alone in a den among the rocks.',
    questions: [
      { skill: 'read.detail', prompt: 'How many hearts does an octopus have?', answer: 'Three', wrong: ['Eight', 'Two', 'Four'], explain: 'The text says an octopus has three hearts.' },
      { skill: 'read.fact', prompt: 'Why can an octopus fit through small gaps?', answer: 'It has no bones', wrong: ['It has eight arms', 'Its beak is soft', 'It can shrink itself'], explain: 'The text says it has no bones, only a hard beak.' },
      { skill: 'read.main', prompt: 'What is this passage mostly about?', answer: 'Some facts about octopuses', wrong: ['How octopuses hunt for food', 'How an octopus’s hearts work', 'Where octopuses live'], explain: 'Every sentence gives a fact about the octopus’s body or home.' },
    ],
  },
  {
    id: 'r2-lemonade', title: 'The lemonade stand', kind: 'story',
    text: 'Wren and her brother Zane set up a lemonade stand by the park gate. The wind blew their sign over twice, so Zane taped it to the table. By noon they had sold only three cups. Then a group of cyclists stopped, and each one bought two. Wren counted the coins twice and wrote the total on her hand.',
    questions: [
      { skill: 'read.detail', prompt: 'How many cups had they sold by noon?', answer: 'Three', wrong: ['Two', 'Eight', 'Twelve'], explain: 'The story says they had sold only three cups by noon.' },
      { skill: 'read.sequence', prompt: 'What happened right after the sign blew over twice?', answer: 'Zane taped it to the table', wrong: ['Wren counted the coins', 'A group of cyclists stopped', 'They made a new sign'], explain: 'The wind blew the sign over twice, so Zane taped it down.' },
      { skill: 'read.infer', prompt: 'What can you tell about the morning?', answer: 'Sales were slow at first', wrong: ['Sales were busy all morning', 'The wind never blew', 'Zane sold all the lemonade'], explain: 'They sold only three cups by noon, so it was slow.' },
    ],
  },
  {
    id: 'r2-rain-cycle', title: 'Where rain comes from', kind: 'nonfiction',
    text: 'Rain begins as water in oceans, lakes and puddles. The sun warms the water, and some of it rises into the air as vapor, a gas you cannot see. High up, the air is cold, so the vapor cools and turns into tiny drops. Billions of drops join to make a cloud. When the drops in a cloud grow heavy enough, they fall as rain.',
    questions: [
      { skill: 'read.detail', prompt: 'What does the sun do to the water?', answer: 'It warms it', wrong: ['It cools it', 'It freezes it', 'It pours it out'], explain: 'The text says the sun warms the water.' },
      { skill: 'read.fact', prompt: 'What happens when vapor cools?', answer: 'It turns into tiny drops', wrong: ['It becomes a puddle', 'It rises into space', 'It falls as rain'], explain: 'The text says the vapor cools and turns into tiny drops.' },
      { skill: 'read.vocab', prompt: 'What is vapor?', answer: 'A gas you cannot see', wrong: ['A drop of rain', 'A kind of cloud', 'Water in a lake'], explain: 'The text calls vapor a gas you cannot see.' },
    ],
  },
  {
    id: 'r2-library', title: 'The library card', kind: 'story',
    text: 'Bilal held his new library card with both hands. The librarian showed him the animal shelf, and he chose a book about owls and one about sharks. At the desk, she scanned the card and the machine gave a soft beep. “Two weeks,” she said. “Then bring them back.” Bilal slid the books into his bag and walked home slowly, grinning.',
    questions: [
      { skill: 'read.detail', prompt: 'How long can Bilal keep the books?', answer: 'Two weeks', wrong: ['One week', 'A month', 'Three days'], explain: 'The librarian said, “Two weeks.”' },
      { skill: 'read.feel', prompt: 'How did Bilal feel on the walk home?', answer: 'Pleased', wrong: ['Bored', 'Worried', 'Angry'], explain: 'Bilal was grinning, so he felt pleased.' },
      { skill: 'read.main', prompt: 'What is this story mostly about?', answer: 'Bilal borrowing two library books', wrong: ['Bilal learning about owls', 'Bilal losing his library card', 'Bilal walking home slowly'], explain: 'He gets a card, chooses two books and takes them home.' },
    ],
  },
  {
    id: 'r2-moon', title: 'Phases of the moon', kind: 'nonfiction',
    text: 'The moon does not make its own light. It shines because sunlight bounces off its surface. The moon travels around Earth once in about a month. As it moves, we see more or less of the sunlit half, so its shape seems to change from a thin curve to a full circle and back again. The moon itself stays the same shape all the time.',
    questions: [
      { skill: 'read.detail', prompt: 'How long does the moon take to circle Earth?', answer: 'About a month', wrong: ['About a year', 'About a week', 'A full circle'], explain: 'The moon travels around Earth once in about a month.' },
      { skill: 'read.fact', prompt: 'Why does the moon shine?', answer: 'Sunlight bounces off it', wrong: ['It makes its own light', 'Sunlight warms it up', 'It is covered in ice'], explain: 'The text says sunlight bounces off its surface.' },
      { skill: 'read.infer', prompt: 'Why does the moon’s shape seem to change?', answer: 'We see different amounts of its lit side', wrong: ['The moon itself gets smaller and bigger', 'It moves closer to the sun', 'Clouds cover part of it'], explain: 'We see more or less of the sunlit half as it moves.' },
    ],
  },
  {
    id: 'r2-ferry', title: 'The morning ferry', kind: 'story',
    text: 'Esme and her dad take the ferry across the bay to school. The deck smells of salt and diesel, and she always stands at the rail to count the gulls that follow the boat. Today there were eleven. When the ferry bumped the dock, she grabbed her bag, waved to the captain, and ran up the ramp.',
    questions: [
      { skill: 'read.detail', prompt: 'What does Esme count from the rail?', answer: 'Gulls', wrong: ['Boats', 'Waves', 'Ramps'], explain: 'The story says she counts the gulls that follow the boat.' },
      { skill: 'read.sequence', prompt: 'What did Esme do last?', answer: 'Ran up the ramp', wrong: ['Waved to the captain', 'Grabbed her bag', 'Counted the gulls'], explain: 'She grabbed her bag, waved, and then ran up the ramp.' },
      { skill: 'read.infer', prompt: 'What can you tell about Esme’s trip?', answer: 'She takes it often', wrong: ['She takes it once a year', 'It is her first ride', 'She takes it on weekends'], explain: 'She “always” stands at the rail, so she rides often.' },
    ],
  },
  {
    id: 'r2-maps', title: 'Maps', kind: 'nonfiction',
    text: 'A map is a drawing of a place as seen from above. Most maps have a key, which explains what each symbol means. A small tree might stand for a park, and a blue line might stand for a river. Many maps also show a compass rose, a small drawing that points to north. With the key and the compass rose, you can work out what is where and which way to go.',
    questions: [
      { skill: 'read.detail', prompt: 'What might a blue line stand for?', answer: 'A river', wrong: ['A park', 'A road', 'A path'], explain: 'The text says a blue line might stand for a river.' },
      { skill: 'read.fact', prompt: 'What does the key on a map do?', answer: 'Explains what symbols mean', wrong: ['Shows which way is north', 'Tells how far places are', 'Shows pictures of a place'], explain: 'The text says a key explains what each symbol means.' },
      { skill: 'read.main', prompt: 'What is the best title for this passage?', answer: 'How to read a map', wrong: ['Finding a river', 'How maps are printed', 'What a compass rose is'], explain: 'The passage explains the parts of a map and how to use them.' },
    ],
  },
  {
    id: 'r2-ice-day', title: 'Ice day', kind: 'story',
    text: 'Hugo woke to a quiet street. Ice covered the cars, the fence and every branch of the maple tree. His mom said school was closed because of the ice, so Hugo made hot chocolate while she shoveled the steps. When she came in, her cheeks were red and her gloves were stiff. They sat by the window and watched a neighbor slide down the hill on a plastic tray.',
    questions: [
      { skill: 'read.detail', prompt: 'Why was school closed?', answer: 'Because of ice', wrong: ['Because of snow', 'Because of wind', 'Because of a flood'], explain: 'His mom said school was closed because of the ice.' },
      { skill: 'read.sequence', prompt: 'What did Hugo do while his mom shoveled?', answer: 'Made hot chocolate', wrong: ['Slid down the hill', 'Watched from the window', 'Shoveled the steps'], explain: 'Hugo made hot chocolate while she shoveled the steps.' },
      { skill: 'read.infer', prompt: 'What was the weather like outside?', answer: 'Freezing cold', wrong: ['Warm and wet', 'Hot and dry', 'Mild and sunny'], explain: 'Ice covered everything and her cheeks were red and gloves stiff.' },
    ],
  },
  {
    id: 'r2-heart', title: 'Your heart', kind: 'nonfiction',
    text: 'Your heart is a muscle about the size of your fist. Each time it beats, it pushes blood through tubes that run all around your body. Blood carries oxygen from your lungs to every part of you. When you run, your muscles need more oxygen, so your heart beats faster. You can feel your pulse by pressing two fingers on your wrist or neck.',
    questions: [
      { skill: 'read.detail', prompt: 'How big is your heart?', answer: 'About as big as your fist', wrong: ['About as big as your head', 'About as big as a grape', 'Two fingers wide'], explain: 'The text says it is about the size of your fist.' },
      { skill: 'read.fact', prompt: 'What does blood carry from your lungs?', answer: 'Oxygen', wrong: ['Air bubbles', 'Your pulse', 'Food'], explain: 'The text says blood carries oxygen from your lungs to every part of you.' },
      { skill: 'read.infer', prompt: 'Why does your heart beat faster when you run?', answer: 'Your muscles need more oxygen', wrong: ['Your lungs get smaller', 'Your pulse moves to your wrist', 'Your heart needs to rest'], explain: 'When you run, your muscles need more oxygen.' },
    ],
  },
  {
    id: 'r2-glasses', title: 'New glasses', kind: 'story',
    text: 'Kira had been squinting at the board all fall. At the eye doctor, she read the tiny letters on the wall and got most of them wrong. Two weeks later she picked up her new glasses. When she put them on, she gasped. The leaves on the trees outside each had separate edges. On the way home she read every sign out loud, even the one for the dentist.',
    questions: [
      { skill: 'read.detail', prompt: 'What did Kira read on the way home?', answer: 'Every sign', wrong: ['Her new book', 'The wall chart', 'The bus times'], explain: 'The story says she read every sign out loud.' },
      { skill: 'read.sequence', prompt: 'What happened two weeks after the eye doctor?', answer: 'She got her new glasses', wrong: ['She squinted at the board', 'She read the tiny letters', 'She went to the dentist'], explain: 'Two weeks later she picked up her new glasses.' },
      { skill: 'read.infer', prompt: 'Why did Kira gasp?', answer: 'She could see much better', wrong: ['She dropped her glasses', 'The doctor surprised her', 'The glasses hurt her eyes'], explain: 'She saw the edges of the leaves, so she could see better.' },
    ],
  },
  {
    id: 'r2-honeybee', title: 'How honey is made', kind: 'nonfiction',
    text: 'A honeybee flies from flower to flower to collect nectar, a sweet liquid. It carries the nectar home in a special stomach. At the hive, other bees turn the nectar into honey and store it in wax cells. A bee also picks up pollen on its legs, and the hive uses pollen to feed young bees. In its whole life, one bee makes only about one twelfth of a teaspoon of honey.',
    questions: [
      { skill: 'read.detail', prompt: 'Where do bees store honey?', answer: 'In wax cells', wrong: ['In the flowers', 'In their legs', 'In a stomach'], explain: 'The text says bees store honey in wax cells.' },
      { skill: 'read.fact', prompt: 'What happens to nectar once a bee brings it home?', answer: 'Other bees turn it into honey', wrong: ['The bee picks up pollen', 'The bee eats it all', 'Young bees carry it away'], explain: 'At the hive, other bees turn the nectar into honey.' },
      { skill: 'read.vocab', prompt: 'What is nectar?', answer: 'A sweet liquid', wrong: ['A kind of pollen', 'A bee’s stomach', 'A type of wax'], explain: 'The text calls nectar a sweet liquid.' },
    ],
  },
  {
    id: 'r2-bench', title: 'On the bench', kind: 'story',
    text: 'Sami sat on the bench, jiggling his knee. The score was tied with five minutes left. Then the coach pointed at him. Sami ran onto the field, took a deep breath, and a pass rolled right to his feet. He kicked it across to Nia, who sent it into the net. Sami’s cheeks were hot, but he was smiling.',
    questions: [
      { skill: 'read.detail', prompt: 'How many minutes were left in the game?', answer: 'Five minutes', wrong: ['Ten minutes', 'Two minutes', 'One minute'], explain: 'The story says the score was tied with five minutes left.' },
      { skill: 'read.feel', prompt: 'How did Sami feel as he ran onto the field?', answer: 'Nervous', wrong: ['Bored', 'Sleepy', 'Angry'], explain: 'He jiggled his knee and took a deep breath, so he was nervous.' },
      { skill: 'read.main', prompt: 'What is this story mostly about?', answer: 'Sami getting a chance to play', wrong: ['Nia scoring a goal', 'Sami’s team losing a game', 'Sami hurting his leg'], explain: 'The coach sends Sami in, and he helps his team score.' },
    ],
  },
  {
    id: 'r2-lightning', title: 'Lightning and thunder', kind: 'nonfiction',
    text: 'Lightning is a giant spark of electricity in the sky. It heats the air around it so fast that the air spreads out with a loud boom, which we call thunder. Light travels much faster than sound, so you see the flash first and hear the thunder afterward. If you count the seconds between the flash and the boom, you can tell roughly how far away the storm is. More seconds means it is farther away.',
    questions: [
      { skill: 'read.detail', prompt: 'What is thunder?', answer: 'A loud boom', wrong: ['A bright flash', 'A strong wind', 'A kind of rain'], explain: 'The text calls the loud boom thunder.' },
      { skill: 'read.fact', prompt: 'Why do you see lightning before you hear thunder?', answer: 'Light travels faster than sound', wrong: ['Sound travels faster than light', 'Lightning is closer than thunder', 'The air takes time to cool down'], explain: 'The text says light travels much faster than sound.' },
      { skill: 'read.infer', prompt: 'What does a long wait for thunder tell you?', answer: 'The storm is far away', wrong: ['The storm is very close', 'The storm is getting weaker', 'It will rain soon'], explain: 'More seconds between flash and boom means it is farther away.' },
    ],
  },
  {
    id: 'r2-carrot', title: 'Carrot or weed', kind: 'story',
    text: 'Jada and her grandma spent Saturday morning weeding the vegetable garden. Grandma showed her how to tell a carrot top from a weed: a carrot top is feathery and smells sweet when you rub it. Jada pulled out two handfuls of weeds, then pulled up a tiny carrot by mistake. She pushed it back into the soil and patted it down. “It might still grow,” said Grandma.',
    questions: [
      { skill: 'read.detail', prompt: 'What does a carrot top smell like when rubbed?', answer: 'Sweet', wrong: ['Sour', 'Minty', 'Smoky'], explain: 'The story says it smells sweet when you rub it.' },
      { skill: 'read.sequence', prompt: 'What did Jada do right after pulling up the carrot?', answer: 'She pushed it back into the soil', wrong: ['She showed it to Grandma', 'She threw it away with the weeds', 'She pulled out two handfuls of weeds'], explain: 'She pushed it back into the soil and patted it down.' },
      { skill: 'read.infer', prompt: 'How did Grandma feel about the mistake?', answer: 'She was not upset', wrong: ['She was very angry', 'She was proud of it', 'She was too tired'], explain: 'Grandma said, “It might still grow,” so she was not upset.' },
    ],
  },
  {
    id: 'r2-penguins', title: 'Penguins', kind: 'nonfiction',
    text: 'Penguins are birds, but they cannot fly. Their wings are short and stiff, and they use them like flippers to swim fast. Most penguins live in the Southern Hemisphere, and only some of them live on ice. A thick layer of fat and tightly packed feathers keeps them warm and dry in cold water.',
    questions: [
      { skill: 'read.detail', prompt: 'How do penguins swim fast?', answer: 'With their wings', wrong: ['With their feet', 'With thick fat', 'With their tails'], explain: 'They use their short, stiff wings like flippers.' },
      { skill: 'read.fact', prompt: 'Where do most penguins live?', answer: 'In the Southern Hemisphere', wrong: ['On ice near the North Pole', 'In the Northern Hemisphere', 'Only on cold, icy land'], explain: 'The text says most live in the Southern Hemisphere.' },
      { skill: 'read.main', prompt: 'What is this passage mostly about?', answer: 'How penguins live and swim', wrong: ['How birds learn to fly', 'Where all penguins live', 'Why ice is so cold'], explain: 'It tells how penguins swim, where they live and stay warm.' },
    ],
  },
  {
    id: 'r2-loose-tooth', title: 'A loose tooth', kind: 'story',
    text: 'Leo’s front tooth had been wobbly for a week. At dinner, he bit into a slice of apple and felt it come loose. He held it up in his palm, and his little sister Maya stared at it. “Does it hurt?” she asked. “No,” said Leo, “but my tongue keeps going to the gap.” That night he put the tooth in a small cup beside his bed.',
    questions: [
      { skill: 'read.detail', prompt: 'What was Leo eating when the tooth came loose?', answer: 'A slice of apple', wrong: ['A piece of toast', 'A carrot stick', 'A slice of pear'], explain: 'The story says he bit into a slice of apple.' },
      { skill: 'read.sequence', prompt: 'What did Leo do that night?', answer: 'Put the tooth in a cup', wrong: ['Showed the tooth to Maya', 'Threw the tooth away', 'Bit into an apple'], explain: 'That night he put the tooth in a small cup by his bed.' },
      { skill: 'read.vocab', prompt: 'What does “wobbly” mean in this story?', answer: 'Loose and moving', wrong: ['Hard and sharp', 'Small and white', 'Hurting a lot'], explain: 'The tooth was wobbly and then came loose.' },
    ],
  },
  {
    id: 'r2-magnets', title: 'Magnets', kind: 'nonfiction',
    text: 'A magnet can pull on things made of iron or steel, such as a paper clip. It does not pull on wood, plastic or glass. Every magnet has two ends called poles, a north pole and a south pole. The north pole of one magnet pulls toward the south pole of another magnet. Two north poles push away from each other.',
    questions: [
      { skill: 'read.detail', prompt: 'What can a magnet pull on?', answer: 'A paper clip', wrong: ['A glass cup', 'A rubber ball', 'A plastic toy'], explain: 'A paper clip is made of steel, which a magnet pulls on.' },
      { skill: 'read.fact', prompt: 'What happens when two north poles meet?', answer: 'They push away', wrong: ['They pull together', 'They stop working', 'They turn to iron'], explain: 'The text says two north poles push away from each other.' },
      { skill: 'read.vocab', prompt: 'What are poles?', answer: 'The two ends of a magnet', wrong: ['Things a magnet pulls on', 'Pieces of iron or steel', 'Long metal sticks'], explain: 'The text says every magnet has two ends called poles.' },
    ],
  },
  {
    id: 'r2-spill', title: 'The blue spill', kind: 'story',
    text: 'Xavi was painting a yellow sun when his elbow knocked over the blue water cup. Blue water ran across the paper and turned the sun green. Xavi groaned and reached for a towel. Then Yara, at the next desk, said, “That looks like a pond.” Xavi tilted his head, added three white dots for water lilies, and painted a frog sitting on one.',
    questions: [
      { skill: 'read.detail', prompt: 'What knocked over the blue water cup?', answer: 'His elbow', wrong: ['A paintbrush', 'A paint jar', 'The towel'], explain: 'The story says his elbow knocked over the cup.' },
      { skill: 'read.sequence', prompt: 'What did Xavi do after Yara spoke?', answer: 'Added water lilies', wrong: ['Reached for a towel', 'Painted a yellow sun', 'Started a new painting'], explain: 'After Yara spoke, he added white dots for water lilies.' },
      { skill: 'read.infer', prompt: 'Why did the sun turn green?', answer: 'Blue water mixed with yellow paint', wrong: ['Xavi painted over it with green', 'The paper was green already', 'Yara added green paint'], explain: 'Blue water ran over the yellow sun and turned it green.' },
    ],
  },
  {
    id: 'r2-seasons', title: 'Why we have seasons', kind: 'nonfiction',
    text: 'Earth is tilted as it travels around the sun, and that tilt gives us seasons. When your part of Earth tilts toward the sun, it gets more direct sunlight for more hours each day, so it is summer. Six months later, your part tilts away, the days are shorter, and it is winter. Places near the equator have much smaller changes in their seasons.',
    questions: [
      { skill: 'read.detail', prompt: 'How long is it from summer to winter?', answer: 'About six months', wrong: ['About one month', 'About a year', 'About two months'], explain: 'The text says six months later it is winter.' },
      { skill: 'read.fact', prompt: 'What gives us the seasons?', answer: 'Earth tilting as it travels', wrong: ['Earth moving closer to the sun', 'The sun getting hotter', 'Places near the equator'], explain: 'The text says Earth’s tilt gives us seasons.' },
      { skill: 'read.infer', prompt: 'Which place has the smallest change in its seasons?', answer: 'A place near the equator', wrong: ['A place far from the equator', 'A place with tall mountains', 'A place with the longest days'], explain: 'Places near the equator have much smaller seasonal changes.' },
    ],
  },
  {
    id: 'r2-signing', title: 'Signing at dinner', kind: 'story',
    text: 'At dinner, Eli signed that he wanted more rice, and Dara passed the bowl. Their grandfather, who was learning to sign, copied the movement slowly. Eli laughed and moved his grandfather’s thumb to the right place. “Again,” Eli signed. This time Grandpa got it right, and he held up the rice bowl as if it were a trophy.',
    questions: [
      { skill: 'read.detail', prompt: 'What did Eli ask for?', answer: 'More rice', wrong: ['The bowl', 'More bread', 'More water'], explain: 'The story says Eli signed that he wanted more rice.' },
      { skill: 'read.sequence', prompt: 'What did Eli sign after fixing the thumb?', answer: 'Again', wrong: ['Thanks', 'Stop', 'Rice'], explain: 'After he fixed the thumb, Eli signed, “Again.”' },
      { skill: 'read.infer', prompt: 'Why did Grandpa copy the movement slowly?', answer: 'He was still learning', wrong: ['He was very tired', 'He did not want rice', 'He could not see Eli'], explain: 'The story says he was learning to sign.' },
    ],
  },
  {
    id: 'r2-teeth', title: 'Baby and adult teeth', kind: 'nonfiction',
    text: 'Children grow twenty baby teeth. Around age six, these begin to fall out one at a time, and adult teeth grow in their place. Adults usually have thirty-two teeth. Each tooth is covered in enamel, the hardest material in the body. Brushing twice a day removes sticky plaque, which can wear enamel down. Enamel cannot grow back once it is gone.',
    questions: [
      { skill: 'read.detail', prompt: 'How many teeth do adults usually have?', answer: 'Thirty-two', wrong: ['Twenty', 'Thirty-six', 'Twenty-two'], explain: 'The text says adults usually have thirty-two teeth.' },
      { skill: 'read.fact', prompt: 'What is the hardest material in the body?', answer: 'Enamel', wrong: ['Plaque', 'Bone', 'Muscle'], explain: 'The text calls enamel the hardest material in the body.' },
      { skill: 'read.infer', prompt: 'Why does brushing help teeth?', answer: 'It removes plaque that wears enamel', wrong: ['It makes teeth grow faster', 'It turns baby teeth into adult ones', 'It makes enamel grow back'], explain: 'Brushing removes plaque, which can wear enamel down.' },
    ],
  },
  {
    id: 'r2-stairs', title: 'Moving day', kind: 'story',
    text: 'The new apartment was empty except for boxes. Uma wrote “kitchen” on the biggest one, and her brother Vik wrote “books” on the heaviest. They carried the boxes up three flights of stairs because the elevator was broken. At the top, Uma flopped on the floor and said she would never carry a book again. Vik opened the first box and began to read aloud.',
    questions: [
      { skill: 'read.detail', prompt: 'Why did they use the stairs?', answer: 'The elevator was broken', wrong: ['The boxes were too wide', 'Uma liked the stairs', 'The door was locked'], explain: 'They used the stairs because the elevator was broken.' },
      { skill: 'read.sequence', prompt: 'What did Uma do at the top of the stairs?', answer: 'Flopped on the floor', wrong: ['Wrote on a box', 'Opened the first box', 'Carried up more books'], explain: 'At the top, Uma flopped on the floor.' },
      { skill: 'read.infer', prompt: 'How did Uma feel after carrying the boxes?', answer: 'Worn out', wrong: ['Excited', 'Bored', 'Scared'], explain: 'She flopped down and said she would never carry a book again.' },
    ],
  },
  {
    id: 'r2-leaves', title: 'How leaves work', kind: 'nonfiction',
    text: 'A leaf makes food for a plant, using sunlight. Roots take in water from the soil and send it up the stem to the leaves. The leaves take in a gas called carbon dioxide from the air. Using the energy of sunlight, a leaf turns the water and the gas into sugar, which is the plant’s food. This also gives off oxygen, the gas that people and animals need to breathe.',
    questions: [
      { skill: 'read.detail', prompt: 'What do roots take in?', answer: 'Water from the soil', wrong: ['Gas from the air', 'Food from the soil', 'Sugar from the leaves'], explain: 'The text says roots take in water from the soil.' },
      { skill: 'read.fact', prompt: 'What does a leaf use to make sugar?', answer: 'Water, carbon dioxide and sunlight', wrong: ['Water, oxygen and sunlight', 'Soil, water and sunlight', 'Water and carbon dioxide only'], explain: 'A leaf turns water and carbon dioxide into sugar using sunlight.' },
      { skill: 'read.infer', prompt: 'Why are plants useful to people and animals?', answer: 'Plants give off the gas we breathe', wrong: ['Plants take in the gas we breathe', 'Plants make soil for us to use', 'Plants make water for us to drink'], explain: 'Plants give off oxygen, which people and animals breathe.' },
    ],
  },
  {
    id: 'r2-umbrella', title: 'One umbrella', kind: 'story',
    text: 'Finn and Isla walked home from school in the rain. Isla had an umbrella, but Finn had left his by the door. They stood close together under hers, and still the water ran down Finn’s collar. At the corner they ran through a puddle on purpose, laughing so hard they had to stop.',
    questions: [
      { skill: 'read.detail', prompt: 'Where had Finn left his umbrella?', answer: 'By the door', wrong: ['On the bus', 'At school', 'At the corner'], explain: 'The story says Finn had left his by the door.' },
      { skill: 'read.feel', prompt: 'How did Finn and Isla feel at the corner?', answer: 'Cheerful', wrong: ['Angry', 'Lonely', 'Worried'], explain: 'They ran through a puddle on purpose, laughing, so they felt cheerful.' },
      { skill: 'read.infer', prompt: 'Why did water run down Finn’s collar?', answer: 'He was sharing a small umbrella', wrong: ['He fell into a puddle', 'Isla splashed him on purpose', 'His own umbrella had a hole'], explain: 'They stood close under one umbrella, and it did not cover him fully.' },
    ],
  },
]
