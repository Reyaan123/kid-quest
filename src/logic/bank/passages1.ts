import type { Passage } from './types'

/** 24 short passages for kindergarten to grade 1. Two questions each. */
export const PASSAGES_1: readonly Passage[] = [
  {
    id: 'r1-red-hat', title: 'The red hat', kind: 'story',
    text: 'Ana has a red hat. It is too big for her. The hat slips down over her eyes. Ana laughs and pushes it back up.',
    questions: [
      { skill: 'read.detail', prompt: 'Where did the hat slip?', answer: 'Over her eyes', wrong: ['Too big for her', 'Off her head', 'Down her back'], explain: 'The story says the hat slips down over her eyes.' },
      { skill: 'read.feel', prompt: 'How did Ana feel?', answer: 'Happy', wrong: ['Sad', 'Scared', 'Cross'], explain: 'Ana laughed, so she felt happy.' },
    ],
  },
  {
    id: 'r1-big-dog', title: 'Mud and a bath', kind: 'story',
    text: 'Ben has a big dog. The dog is tan and soft. It likes to dig in the mud. Ben gives it a bath and the dog shakes.',
    questions: [
      { skill: 'read.detail', prompt: 'What does the dog like to do?', answer: 'Dig in the mud', wrong: ['Take a bath', 'Run in the sun', 'Dig in the sand'], explain: 'The story says the dog likes to dig in the mud.' },
      { skill: 'read.sequence', prompt: 'What happens after the bath?', answer: 'The dog shakes', wrong: ['Ben gives it a bath', 'The dog runs off', 'The dog digs more'], explain: 'Ben gives the bath, and then the dog shakes.' },
    ],
  },
  {
    id: 'r1-cat-nap', title: 'The cat naps', kind: 'story',
    text: 'The cat is on the mat. It naps and does not move. Gus sits on a rug by the cat. Soon the cat purrs.',
    questions: [
      { skill: 'read.detail', prompt: 'Where is the cat?', answer: 'On the mat', wrong: ['On a rug', 'In a box', 'On the bed'], explain: 'The story says the cat is on the mat.' },
      { skill: 'read.sequence', prompt: 'What does the cat do last?', answer: 'Purrs', wrong: ['Naps', 'Runs', 'Hides'], explain: 'The story ends with the cat purring.' },
    ],
  },
  {
    id: 'r1-kite', title: 'Chen’s kite', kind: 'story',
    text: 'Chen has a kite. The wind is strong today. Chen runs and the kite goes up. It is high in the sky. Chen smiles.',
    questions: [
      { skill: 'read.detail', prompt: 'What goes up in the sky?', answer: 'The kite', wrong: ['The wind', 'A bird', 'A cloud'], explain: 'The story says the kite goes up and is high in the sky.' },
      { skill: 'read.sequence', prompt: 'What happens after Chen runs?', answer: 'The kite goes up', wrong: ['The wind stops', 'Chen has a kite', 'Chen falls down'], explain: 'Chen runs, and then the kite goes up.' },
    ],
  },
  {
    id: 'r1-rain', title: 'Rain on the glass', kind: 'story',
    text: 'Dara looks out the window. Rain taps on the glass. She can not go out to play. So she gets a book and sits on the bed.',
    questions: [
      { skill: 'read.detail', prompt: 'What does Dara get?', answer: 'A book', wrong: ['A glass', 'A coat', 'A toy'], explain: 'The story says she gets a book.' },
      { skill: 'read.sequence', prompt: 'What does Dara do last?', answer: 'Sits on the bed', wrong: ['Looks out the window', 'Goes out to play', 'Gets a book'], explain: 'She gets a book and then sits on the bed.' },
    ],
  },
  {
    id: 'r1-bus', title: 'The bus stop', kind: 'story',
    text: 'Eli and Mom wait at the stop. The bus comes and stops with a hiss. Eli steps on and finds a seat by the window.',
    questions: [
      { skill: 'read.detail', prompt: 'Where does Eli sit?', answer: 'By the window', wrong: ['At the stop', 'Next to Mom', 'By the door'], explain: 'The story says Eli finds a seat by the window.' },
      { skill: 'read.sequence', prompt: 'What happens first?', answer: 'Eli and Mom wait', wrong: ['The bus comes', 'Eli finds a seat', 'The bus stops'], explain: 'They wait at the stop, and then the bus comes.' },
    ],
  },
  {
    id: 'r1-tadpole', title: 'From egg to frog', kind: 'nonfiction',
    text: 'A frog starts as an egg in a pond. Then a tadpole hatches. The tadpole grows legs. At last it is a frog.',
    questions: [
      { skill: 'read.detail', prompt: 'Where does a frog start?', answer: 'In a pond', wrong: ['As an egg', 'In the mud', 'On a log'], explain: 'The text says a frog starts as an egg in a pond.' },
      { skill: 'read.sequence', prompt: 'What comes after the egg?', answer: 'A tadpole', wrong: ['A frog', 'A pond', 'A baby bug'], explain: 'The tadpole hatches after the egg.' },
    ],
  },
  {
    id: 'r1-pip', title: 'Pip the fish', kind: 'story',
    text: 'Femi has a pet fish named Pip. Each day, Femi gives Pip a pinch of food. Pip swims up to eat. Then Femi taps the glass and Pip swims off.',
    questions: [
      { skill: 'read.detail', prompt: 'What does Femi give Pip?', answer: 'A pinch of food', wrong: ['A new bowl', 'A tap on the glass', 'A pinch of sand'], explain: 'The story says Femi gives Pip a pinch of food.' },
      { skill: 'read.sequence', prompt: 'What happens after Pip eats?', answer: 'Femi taps the glass', wrong: ['Femi gives Pip food', 'Pip goes to sleep', 'Femi cleans the bowl'], explain: 'After Pip eats, Femi taps the glass.' },
    ],
  },
  {
    id: 'r1-lost-toy', title: 'The lost bear', kind: 'story',
    text: 'Gita can not find her toy bear. She looks under the bed and in the box. Then Gran calls, “Look on the shelf.” Gita grins and hugs the bear.',
    questions: [
      { skill: 'read.detail', prompt: 'Where was the bear?', answer: 'On the shelf', wrong: ['Under the bed', 'In the box', 'On the chair'], explain: 'Gran said to look on the shelf.' },
      { skill: 'read.feel', prompt: 'How did Gita feel at the end?', answer: 'Glad', wrong: ['Sad', 'Cross', 'Bored'], explain: 'Gita grinned and hugged the bear, so she was glad.' },
    ],
  },
  {
    id: 'r1-soup', title: 'Soup for lunch', kind: 'story',
    text: 'Hana and Dad make soup. Dad cuts the carrots. Hana stirs the pot. The soup smells good and they sit down to eat.',
    questions: [
      { skill: 'read.detail', prompt: 'Who stirs the pot?', answer: 'Hana', wrong: ['Dad', 'Gran', 'Mom'], explain: 'The story says Hana stirs the pot.' },
      { skill: 'read.sequence', prompt: 'What do they do last?', answer: 'Sit down to eat', wrong: ['Cut the carrots', 'Stir the pot', 'Make more soup'], explain: 'They sit down to eat at the end.' },
    ],
  },
  {
    id: 'r1-sun', title: 'Day and night', kind: 'nonfiction',
    text: 'The sun is a star. It gives us light and heat. When our side of Earth faces the sun, it is day. When it turns away, it is night.',
    questions: [
      { skill: 'read.detail', prompt: 'What does the sun give us?', answer: 'Light and heat', wrong: ['Rain and wind', 'Day and night', 'Light and cold'], explain: 'The text says the sun gives us light and heat.' },
      { skill: 'read.sequence', prompt: 'What happens when Earth turns away?', answer: 'It is night', wrong: ['It is day', 'It gets hot', 'The sun is gone'], explain: 'When our side turns away from the sun, it is night.' },
    ],
  },
  {
    id: 'r1-swing', title: 'On the swing', kind: 'story',
    text: 'Isla runs to the swing. Her dad gives a push. She goes up, up, up. Her feet touch the sky. Then the swing slows and Isla jumps off.',
    questions: [
      { skill: 'read.detail', prompt: 'Who gives Isla a push?', answer: 'Her dad', wrong: ['Her gran', 'A big kid', 'The swing'], explain: 'The story says her dad gives a push.' },
      { skill: 'read.sequence', prompt: 'What does Isla do last?', answer: 'Jumps off', wrong: ['Runs to it', 'Gets a push', 'Goes up'], explain: 'The swing slows, and then Isla jumps off.' },
    ],
  },
  {
    id: 'r1-ant', title: 'Ants at work', kind: 'nonfiction',
    text: 'Ants are tiny, but they are strong. They live in a nest under the ground. First, some ants go out to look for food. Then they carry it back to the nest.',
    questions: [
      { skill: 'read.detail', prompt: 'What do some ants look for?', answer: 'Food', wrong: ['Jobs', 'Nests', 'Sand'], explain: 'The text says some ants go out to look for food.' },
      { skill: 'read.sequence', prompt: 'What happens after ants find food?', answer: 'They carry it back', wrong: ['They go out to look', 'They eat it all', 'They hide it'], explain: 'The text says they carry the food back to the nest.' },
    ],
  },
  {
    id: 'r1-boat', title: 'Cold water', kind: 'story',
    text: 'Jonah and his aunt sit in a small boat. The boat rocks on the lake. Jonah drops his hand in the water. It is cold, so he pulls it out fast.',
    questions: [
      { skill: 'read.detail', prompt: 'Where is the boat?', answer: 'On the lake', wrong: ['On a river', 'At the beach', 'In a shed'], explain: 'The story says the boat rocks on the lake.' },
      { skill: 'read.sequence', prompt: 'What does Jonah do last?', answer: 'Pulls his hand out', wrong: ['Sits in the boat', 'Drops his hand in', 'Jumps in the lake'], explain: 'The water is cold, so he pulls his hand out.' },
    ],
  },
  {
    id: 'r1-plums', title: 'Two plums', kind: 'story',
    text: 'Kofi has two plums. He eats one and gives one to his sister. She says, “Thank you.” Kofi smiles. They sit on the step in the sun.',
    questions: [
      { skill: 'read.detail', prompt: 'How many plums does Kofi have?', answer: 'Two', wrong: ['One', 'Six', 'Four'], explain: 'The story says Kofi has two plums.' },
      { skill: 'read.feel', prompt: 'How does Kofi feel at the end?', answer: 'Happy', wrong: ['Cross', 'Scared', 'Lonely'], explain: 'Kofi smiles and sits in the sun, so he is happy.' },
    ],
  },
  {
    id: 'r1-tent', title: 'The yard tent', kind: 'story',
    text: 'Mateo and Nia set up a tent in the yard. They put a blanket and a lamp inside. When it gets dark, they crawl in and tell jokes until they feel sleepy.',
    questions: [
      { skill: 'read.detail', prompt: 'What is inside the tent?', answer: 'A blanket and a lamp', wrong: ['A blanket and a cat', 'A pillow and a book', 'A tent in the yard'], explain: 'They put a blanket and a lamp inside.' },
      { skill: 'read.sequence', prompt: 'What do they do when it is dark?', answer: 'Crawl in and tell jokes', wrong: ['Set up the tent', 'Go in and sleep', 'Play in the yard'], explain: 'When it gets dark, they crawl in and tell jokes.' },
    ],
  },
  {
    id: 'r1-hen', title: 'Hen and eggs', kind: 'nonfiction',
    text: 'A hen sits on her eggs to keep them warm. After about three weeks, the eggs crack. Out come the chicks. They are small and fluffy.',
    questions: [
      { skill: 'read.detail', prompt: 'Why does a hen sit on eggs?', answer: 'To keep them warm', wrong: ['After three weeks', 'To keep them clean', 'To hide them'], explain: 'The text says a hen sits on her eggs to keep them warm.' },
      { skill: 'read.sequence', prompt: 'What happens after three weeks?', answer: 'The eggs crack', wrong: ['The hen sits down', 'The hen goes away', 'The chicks fly off'], explain: 'After about three weeks, the eggs crack.' },
    ],
  },
  {
    id: 'r1-shell', title: 'Shell on sand', kind: 'story',
    text: 'Noor finds a shell on the sand. She holds it to her ear and hears a soft hum. Noor puts the shell in her bag to keep.',
    questions: [
      { skill: 'read.detail', prompt: 'Where does Noor find the shell?', answer: 'On the sand', wrong: ['In the sea', 'In her bag', 'On a rock'], explain: 'The story says Noor finds a shell on the sand.' },
      { skill: 'read.sequence', prompt: 'What does Noor do last?', answer: 'Puts it in her bag', wrong: ['Hears a soft hum', 'Finds a shell', 'Holds it to her ear'], explain: 'The story ends with Noor putting the shell in her bag.' },
    ],
  },
  {
    id: 'r1-fall', title: 'Bike fall', kind: 'story',
    text: 'Omar rides his bike down the path. His wheel hits a rock and he falls. His knee hurts. Mom gives him a hug and a bandage. Soon Omar can ride again.',
    questions: [
      { skill: 'read.detail', prompt: 'What does the wheel hit?', answer: 'A rock', wrong: ['A path', 'A tree', 'A log'], explain: 'The story says the wheel hits a rock.' },
      { skill: 'read.sequence', prompt: 'What happens first?', answer: 'Omar rides his bike', wrong: ['Omar falls down', 'Mom gives a hug', 'His knee gets a bandage'], explain: 'The story starts with Omar riding his bike.' },
    ],
  },
  {
    id: 'r1-seed', title: 'How a seed grows', kind: 'nonfiction',
    text: 'A seed needs water. First, it drinks and gets soft. Next, a root grows down. Last, a shoot grows up to the sun.',
    questions: [
      { skill: 'read.detail', prompt: 'What does a seed need?', answer: 'Water', wrong: ['A shoot', 'Wind', 'Sand'], explain: 'The text says a seed needs water.' },
      { skill: 'read.sequence', prompt: 'What grows after the seed is soft?', answer: 'A root', wrong: ['A shoot', 'A leaf', 'A flower'], explain: 'Next, a root grows down. The shoot comes last.' },
    ],
  },
  {
    id: 'r1-moon-night', title: 'Counting stars', kind: 'story',
    text: 'Priya can not sleep. She looks out her window and sees the moon, round and bright. She counts the stars she can see. She counts to ten, and then her eyes close.',
    questions: [
      { skill: 'read.detail', prompt: 'How high does Priya count?', answer: 'To ten', wrong: ['To five', 'To six', 'To nine'], explain: 'The story says she counts to ten.' },
      { skill: 'read.sequence', prompt: 'What happens last?', answer: 'Her eyes close', wrong: ['She sees the moon', 'She counts stars', 'She can not sleep'], explain: 'She counts to ten, and then her eyes close.' },
    ],
  },
  {
    id: 'r1-snow', title: 'White yard', kind: 'story',
    text: 'Quinn wakes up and the yard is white. Snow fell in the night. Quinn puts on boots and a hat. Then Quinn rolls a big ball of snow.',
    questions: [
      { skill: 'read.detail', prompt: 'What does Quinn put on?', answer: 'Boots and a hat', wrong: ['A coat and a scarf', 'A big ball of snow', 'Boots and gloves'], explain: 'The story says Quinn puts on boots and a hat.' },
      { skill: 'read.sequence', prompt: 'What does Quinn do last?', answer: 'Rolls a big snowball', wrong: ['Puts on a hat', 'Looks at the yard', 'Falls in the snow'], explain: 'Then Quinn rolls a big ball of snow.' },
    ],
  },
  {
    id: 'r1-market', title: 'Apples from the market', kind: 'story',
    text: 'Rosa and Papa go to the market. Rosa picks six red apples. Papa pays the man and puts them in a bag. At home they wash the apples and eat two.',
    questions: [
      { skill: 'read.detail', prompt: 'How many apples does Rosa pick?', answer: 'Six', wrong: ['Two', 'Ten', 'Four'], explain: 'The story says Rosa picks six red apples.' },
      { skill: 'read.sequence', prompt: 'What do they do first at home?', answer: 'Wash the apples', wrong: ['Eat two apples', 'Go to the market', 'Pay the man'], explain: 'At home they wash the apples, and then eat two.' },
    ],
  },
  {
    id: 'r1-turtle', title: 'The turtle', kind: 'story',
    text: 'Tomas finds a turtle by the path. The turtle pulls its head into its shell. Tomas waits and does not touch it. Soon the head comes out and the turtle walks off slowly.',
    questions: [
      { skill: 'read.detail', prompt: 'Where does Tomas find the turtle?', answer: 'By the path', wrong: ['In its shell', 'In the grass', 'By a pond'], explain: 'The story says Tomas finds a turtle by the path.' },
      { skill: 'read.sequence', prompt: 'What does the turtle do first?', answer: 'Pulls in its head', wrong: ['Walks off slowly', 'Puts its head out', 'Sits by the path'], explain: 'The turtle first pulls its head into its shell.' },
    ],
  },
]
