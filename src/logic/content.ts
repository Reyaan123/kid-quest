import type { Video } from './types'

/**
 * Fallback list used only when stored data has no video list at all (legacy saves).
 * New children get their videos from the curated library when the parent app creates them.
 */
export const STARTER_VIDEOS: readonly Video[] = [
  { id: '75NQK-Sm1YY', title: 'The Very Hungry Caterpillar' },
  { id: 'hq3yfQnllfQ', title: 'Phonics Song – A for Apple' },
  { id: 'pZw9veQ76fo', title: 'Five Little Ducks' },
  { id: 'e_04ZrNroTo', title: 'Wheels on the Bus' },
  { id: 'XqZsoesa55w', title: 'Baby Shark Dance' },
]
