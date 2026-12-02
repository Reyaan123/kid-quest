import type { Video } from './types'

export interface SpellingWord {
  readonly word: string
  readonly emoji: string
}

export interface Passage {
  readonly passage: string
  readonly question: string
  readonly answer: string
  readonly wrong: readonly string[]
  readonly emoji: string
}

export const SPELLING_WORDS: readonly SpellingWord[] = [
  { word: 'apple', emoji: '🍎' },
  { word: 'banana', emoji: '🍌' },
  { word: 'rabbit', emoji: '🐰' },
  { word: 'turtle', emoji: '🐢' },
  { word: 'rocket', emoji: '🚀' },
  { word: 'flower', emoji: '🌸' },
  { word: 'pencil', emoji: '✏️' },
  { word: 'castle', emoji: '🏰' },
  { word: 'dragon', emoji: '🐉' },
  { word: 'rainbow', emoji: '🌈' },
  { word: 'pizza', emoji: '🍕' },
  { word: 'school', emoji: '🏫' },
  { word: 'planet', emoji: '🪐' },
  { word: 'monkey', emoji: '🐒' },
  { word: 'garden', emoji: '🌻' },
  { word: 'guitar', emoji: '🎸' },
  { word: 'cookie', emoji: '🍪' },
  { word: 'bridge', emoji: '🌉' },
  { word: 'friend', emoji: '🤝' },
  { word: 'water', emoji: '💧' },
  { word: 'tiger', emoji: '🐯' },
  { word: 'butterfly', emoji: '🦋' },
]

export const PASSAGES: readonly Passage[] = [
  {
    emoji: '🐶',
    passage: 'Max is a small brown dog. Every morning he runs to the park with his ball. He likes to splash in the pond too.',
    question: 'What color is Max?',
    answer: 'Brown',
    wrong: ['Black', 'White', 'Orange'],
  },
  {
    emoji: '🌧️',
    passage: 'It was raining, so Lily put on her yellow boots. She jumped in every puddle on the way to school.',
    question: 'Why did Lily wear boots?',
    answer: 'It was raining',
    wrong: ['It was snowing', 'She was at the beach', 'Her shoes were lost'],
  },
  {
    emoji: '🐝',
    passage: 'Bees fly from flower to flower. They collect nectar and take it back to the hive, where they make honey.',
    question: 'What do bees make in the hive?',
    answer: 'Honey',
    wrong: ['Milk', 'Bread', 'Jam'],
  },
  {
    emoji: '🎂',
    passage: 'Sam turned seven today. His grandma baked a chocolate cake with seven candles. Sam blew them all out at once!',
    question: 'How old is Sam now?',
    answer: 'Seven',
    wrong: ['Five', 'Six', 'Eight'],
  },
  {
    emoji: '🐢',
    passage: 'Tia the turtle walks very slowly. When she gets scared, she hides inside her hard shell until it is safe.',
    question: 'Where does Tia hide?',
    answer: 'In her shell',
    wrong: ['Under a rock', 'In a tree', 'In the water'],
  },
  {
    emoji: '🌙',
    passage: 'At night, Noor looks out of her window. She sees the moon and counts the stars before she falls asleep.',
    question: 'When does Noor look at the stars?',
    answer: 'At night',
    wrong: ['In the morning', 'At lunch', 'After school'],
  },
  {
    emoji: '🍎',
    passage: 'Leo picked five red apples from the tree. He gave two to his sister and kept the rest for a pie.',
    question: 'Who did Leo give apples to?',
    answer: 'His sister',
    wrong: ['His teacher', 'His dog', 'His friend'],
  },
  {
    emoji: '🐧',
    passage: 'Penguins are birds, but they cannot fly. Instead, they are great swimmers and dive into the cold sea for fish.',
    question: 'What can penguins NOT do?',
    answer: 'Fly',
    wrong: ['Swim', 'Eat fish', 'Dive'],
  },
]

/** Shape tokens ("shape:<form>:<colour>") drawn as SVG by the quiz screen. */
export const PATTERN_SHAPES: readonly string[] = [
  'shape:circle:orange',
  'shape:square:green',
  'shape:triangle:sun',
  'shape:diamond:sky',
  'shape:circle:brown',
  'shape:square:sun',
  'shape:triangle:orange',
  'shape:diamond:green',
]

export const STARTER_VIDEOS: readonly Video[] = [
  { id: '75NQK-Sm1YY', title: 'The Very Hungry Caterpillar' },
  { id: 'hq3yfQnllfQ', title: 'Phonics Song – A for Apple' },
  { id: 'pZw9veQ76fo', title: 'Five Little Ducks' },
  { id: 'e_04ZrNroTo', title: 'Wheels on the Bus' },
  { id: 'XqZsoesa55w', title: 'Baby Shark Dance' },
]
