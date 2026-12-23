// A made-up vault and what a person would type to find a note in it, for vaultSearchQuality.test.ts.
// The searches were written before the order was changed: when one fails, look at the ranking first.

export interface MadeUpNote { path: string; body: string; title?: string; tags?: string[]; daysOld?: number }

const note = (path: string, body: string, more: Omit<MadeUpNote, 'path' | 'body'> = {}): MadeUpNote => ({ path: `${path}.md`, body, daysOld: 200, ...more })

const NOTES: MadeUpNote[] = [
  note('house/The leak in the roof', 'Water came through above the stairs. The slater found two cracked tiles near the chimney.', { tags: ['repairs'] }),
  note('house/Roof insulation quotes', 'Three firms came. The cheapest wants to blow in cellulose.'),
  note('house/Boiler service', 'Pressure drops every few weeks. The expansion vessel was flat.', { tags: ['repairs'] }),
  note('house/Paint colours', 'Hallway in pale green, kitchen stays white.', { daysOld: 2 }),
  note('house/insurance/Claim for the water damage', 'Reference and photos sent. They pay for the ceiling, not the tiles.'),
  note('recipes/Lasagne', 'Ragù for three hours, béchamel, then the oven.', { tags: ['dinner', 'italian'] }),
  note('recipes/Crème brûlée', 'Six yolks, half a litre of cream, a vanilla pod. Burn the sugar at the table.', { tags: ['dessert'] }),
  note('recipes/Sourdough starter', 'Feed it equal parts flour and water. It doubles in five hours at 24 degrees.', { tags: ['bread'] }),
  note('recipes/Dal with spinach', 'Temper cumin and garlic in ghee, pour it over at the end.', { tags: ['dinner', 'indian'] }),
  note('recipes/Art of plating', 'Odd numbers look better than even ones.', { daysOld: 1 }),
  note('reading/Seeing Like a State', 'Scott on legibility: the scientific forest that died in its second generation.', { tags: ['book', 'politics'] }),
  note('reading/The Design of Everyday Things', 'Affordances, signifiers, and why doors confuse people.', { tags: ['book', 'design'] }),
  note('reading/thinking-in-systems', 'Stocks and flows. A bathtub explains most of it.', { title: 'Thinking in Systems', tags: ['book'] }),
  note('reading/meadows-2008-notes', 'Leverage points, from weakest to strongest.', { title: 'Where to intervene in a system' }),
  note('reading/How to read a paper', 'Three passes. The first takes ten minutes and only decides whether there is a second.'),
  note('reading/Being mortal', 'What a good day looks like to the person whose day it is.', { tags: ['book'] }),
  note('travel/Lisbon 2025', 'Tram 28 is full by nine. Stay in Graça, eat in Campo de Ourique.', { tags: ['trip'] }),
  note('travel/Kyoto in autumn', 'Go to the moss garden on a weekday and write the postcard in advance.', { tags: ['trip'] }),
  note('travel/São Paulo', 'Pinacoteca on Saturday, free entry. The market sandwich is for two.', { tags: ['trip'] }),
  note('travel/Packing list', 'Adapter, rain jacket, the small towel.', { daysOld: 20 }),
  note('work/Planning', 'What we said we would do this quarter, and who does it.', { daysOld: 5 }),
  note('work/Plan', 'One page. The three things that matter.', { daysOld: 300 }),
  note('work/Planner comparison', 'Four calendar apps side by side.', { daysOld: 1 }),
  note('work/Meeting', 'How we run them: an agenda, a decision, a name.', { daysOld: 400 }),
  note('work/meetings/Budget review with finance', 'Travel is cut by a third. Hiring freeze until the spring.', { daysOld: 40 }),
  note('work/meetings/Budget', 'Old numbers.', { daysOld: 900 }),
  note('work/Onboarding checklist', 'Laptop, accounts, a first small task, lunch with the team.'),
  note('work/Interview questions', 'Ask what they changed their mind about.'),
  note('work/Salary negotiation', 'Name the range first. Silence after the number.', { tags: ['career'] }),
  note('work/projects/Apollo/Overview', 'Moves the billing system off the old database.'),
  note('work/projects/Apollo/Risks', 'The import has never been run on a full copy.'),
  note('work/projects/Hermes/Overview', 'One inbox for every message a customer sends.'),
  note('work/projects/Hermes/Risks', 'Two teams own the same queue.'),
  note('work/Architecture decision records', 'Short, dated, never edited. A new one replaces an old one.'),
  note('health/Knee physio', 'Slow squats against the wall, three sets. Ice when it swells.', { tags: ['exercise'] }),
  note('health/Sleep', 'No screens after ten. The room at eighteen degrees.'),
  note('health/Blood test results', 'Ferritin low, vitamin D fine.'),
  note('health/Restaurants for allergies', 'The ones that take a nut allergy seriously.'),
  note('ideas/Modern art as an investment', 'It is not one.'),
  note('ideas/A canvas that zooms', 'Distance should mean something.'),
  note('ideas/Learning rate of a person', 'Practice falls off as a power law, and so does forgetting.'),
  note('ideas/to-read', 'Articles for the train.'),
  note('people/Zoë Müller', 'Met at the conference. Works on soil sensors.'),
  note('people/Priya', 'Birthday in May. Allergic to peanuts.'),
  note('garden/Tomatoes', 'Blight in August. Water at the root, never on the leaves.'),
  note('garden/Compost', 'Too wet. More cardboard, fewer peelings.'),
  note('garden/Pruning the apple tree', 'In February, before the buds. An open middle, like a bowl.'),
  note('journal/2026-03-14', 'Rain all day. Finished the shed roof with a borrowed ladder.'),
  note('journal/2026-03-15', 'Sore. Read the meeting notes twice.'),
  note('journal/2025-03-14', 'Pie for lunch, for the obvious reason.'),
  note('money/Taxes 2025', 'The accountant wants the receipts by the end of April.', { tags: ['taxes'] }),
  note('money/Taxes 2024', 'Refund came in June.', { tags: ['taxes'], daysOld: 500 }),
  note('money/Pension', 'Move the old one over; the fee is lower.'),
]

const WORDS = 'meeting week budget team call follow draft review email project update customer number question answer monday friday report change market price paper table garden water kitchen window train letter morning evening city street music lesson school group result system early later small large better simple open close light heavy north south river mountain bread cream sugar design forest'.split(' ')

/** The notes above among many plain ones, in which every common word turns up again and again. */
export function madeUpVault(fillers: number): MadeUpNote[] {
  let seed = 11
  const next = (below: number) => (seed = (seed * 16807) % 2147483647) % below
  const some = (count: number) => Array.from({ length: count }, () => WORDS[next(WORDS.length)]).join(' ')
  return [...NOTES, ...Array.from({ length: fillers }, (_, i): MadeUpNote => ({
    path: `${['archive', 'work/log', 'inbox', 'journal/old'][i % 4]}/${some(2 + (i % 3))} ${i}.md`, body: some(60), daysOld: next(700),
  }))]
}

/** What is typed, and the note that should come first. */
export const SEARCHES: Array<[kind: string, typed: string, wanted: string]> = [
  ['title', 'lasagne', 'recipes/Lasagne'],
  ['title', 'thinking in systems', 'reading/thinking-in-systems'],
  ['title', 'the design of everyday things', 'reading/The Design of Everyday Things'],
  ['title', 'to read', 'ideas/to-read'],
  ['title', 'plan', 'work/Plan'],
  ['title', 'meeting', 'work/Meeting'],
  ['title', 'budget', 'work/meetings/Budget'],
  ['title', 'intervene in a system', 'reading/meadows-2008-notes'],
  ['half a title', 'seeing state', 'reading/Seeing Like a State'],
  ['half a title', 'leak roof', 'house/The leak in the roof'],
  ['half a title', 'everyday design', 'reading/The Design of Everyday Things'],
  ['half a title', 'how to read papers', 'reading/How to read a paper'],
  ['half a title', 'art', 'recipes/Art of plating'],
  ['half a title', 'modern art', 'ideas/Modern art as an investment'],
  ['half a title', 'rest', 'health/Restaurants for allergies'],
  ['small words', 'what to do about the leak in the roof', 'house/The leak in the roof'],
  ['small words', 'the trip to kyoto', 'travel/Kyoto in autumn'],
  ['small words', 'the insurance claim', 'house/insurance/Claim for the water damage'],
  ['from the middle', 'cracked tiles', 'house/The leak in the roof'],
  ['from the middle', 'moss garden', 'travel/Kyoto in autumn'],
  ['from the middle', 'vanilla yolks', 'recipes/Crème brûlée'],
  ['from the middle', 'borrowed ladder', 'journal/2026-03-14'],
  ['from the middle', 'scientific forest', 'reading/Seeing Like a State'],
  ['from the middle', 'hiring freeze', 'work/meetings/Budget review with finance'],
  ['misspelled', 'lasanga', 'recipes/Lasagne'],
  ['misspelled', 'insulaton', 'house/Roof insulation quotes'],
  ['misspelled', 'salery negotiation', 'work/Salary negotiation'],
  ['misspelled', 'architechture decision', 'work/Architecture decision records'],
  ['accent', 'creme brulee', 'recipes/Crème brûlée'],
  ['accent', 'crème', 'recipes/Crème brûlée'],
  ['accent', 'sao paulo', 'travel/São Paulo'],
  ['accent', 'zoe muller', 'people/Zoë Müller'],
  ['date', '2026-03-14', 'journal/2026-03-14'],
  ['date', 'march 14 2026', 'journal/2026-03-14'],
  ['folder', 'apollo risks', 'work/projects/Apollo/Risks'],
  ['folder', 'recipes bread', 'recipes/Sourdough starter'],
  ['tag', '#dessert', 'recipes/Crème brûlée'],
  ['tag', 'book politics', 'reading/Seeing Like a State'],
  ['tag', 'taxes 2025', 'money/Taxes 2025'],
  ['common word', 'meeting agenda', 'work/Meeting'],
  ['common word', 'garden compost', 'garden/Compost'],
  ['common word', 'water tomatoes', 'garden/Tomatoes'],
  ['punctuation', 'budget, finance', 'work/meetings/Budget review with finance'],
  ['punctuation', '"packing list"', 'travel/Packing list'],
]
