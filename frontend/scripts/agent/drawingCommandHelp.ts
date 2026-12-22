// What `thinkspc drawing ... --help` says. Kept apart from capabilityRunner.ts,
// which is long enough.

export const DRAWING_COMMAND_EXAMPLES: Record<string, string[]> = {
  'drawing.new': ['thinkspc drawing new jet-engine --to "<domain>/AI Synthesis/Reference/Concepts/<Subject>"'],
  'drawing.check': [
    'thinkspc drawing check jet-engine',
    'thinkspc drawing check jet-engine --steps 3-5 --themes dark --cover 4',
    'thinkspc drawing check some/page.html',
    'thinkspc drawing check http://127.0.0.1:8130 --press "Structure,Function"',
  ],
  'drawing.build': ['thinkspc drawing build jet-engine'],
  'drawing.adopt': ['thinkspc drawing adopt transistor-3d', 'thinkspc drawing adopt "<folder>/transistor-3d.html"'],
  'drawing.components': ['thinkspc drawing components', 'thinkspc drawing components gpt-with-lora', 'thinkspc drawing components --page "<folder>/gpt-with-lora.html"'],
  'drawing.add': ['thinkspc drawing add gpt-block --drawing gpt-with-lora', 'thinkspc drawing add token-strip --new --drawing gpt-with-lora'],
  'drawing.update': ['thinkspc drawing update gpt-block --drawing gpt-with-lora', 'thinkspc drawing update gpt-block --page "<folder>/gpt-with-lora.html"'],
  'drawing.share': ['thinkspc drawing share token-strip --drawing gpt-with-lora'],
}

export const DRAWING_COMMAND_FIELDS: Record<string, Array<{ flag: string; required: boolean; note?: string }>> = {
  'drawing.new': [
    { flag: 'name', required: true, note: 'lowercase words joined by hyphens; the flag itself can be left out' },
    { flag: 'to', required: false, note: 'the subject folder the finished page goes in' },
    { flag: 'title', required: false },
    { flag: 'three', required: false, note: 'a whole three.js version; the latest unless given' },
  ],
  'drawing.build': [
    { flag: 'name', required: true },
    { flag: 'in', required: false, note: 'which Concepts folder, when two drawings share a name' },
    { flag: 'to', required: false, note: 'another folder for the finished page' },
    { flag: 'kit', required: false, note: '"latest" replaces the page\'s copy of the kit' },
    { flag: 'standalone', required: false, note: 'a page with kit.transformer: put the model\'s weights inside it and write it outside the vault (they never go in the vault)' },
    { flag: 'again', required: false, note: 'a page with kit.answers: record every answer on its list again, from the live source running now' },
  ],
  'drawing.check': [
    { flag: 'name', required: true, note: 'a drawing, the path of a page, or an address' },
    { flag: 'in', required: false, note: 'which Concepts folder, when two drawings share a name' },
    { flag: 'steps', required: false, note: 'only these, like 3 or 2-5,9; 0 is the page as it opens; "all" for every step with --cover; also visits #step= on a page that names none' },
    { flag: 'press', required: false, note: 'buttons to press, each with a picture, like "Structure,Function": their words, without a number, or a part naming one' },
    { flag: 'themes', required: false, note: 'light,dark unless given' },
    { flag: 'size', required: false, note: 'width,height; 1400,900 unless given' },
    { flag: 'cover', required: false, note: 'writes cover.jpg: a step number or name, a time ("3s"), buttons ("press Run"), or several in order ("press Next x5, 2s")' },
    { flag: 'hide', required: false, note: 'for the cover: "stage" (only the drawing itself), "all" (every canvas and svg) or CSS selectors, like "#panel,.card"' },
    { flag: 'quick', required: false, note: 'leaves the speed test out' },
    { flag: 'out', required: false, note: 'where the pictures go; a temporary folder unless given' },
    { flag: 'chrome', required: false, note: 'which Chrome to use' },
  ],
  'drawing.adopt': [
    { flag: 'name', required: true, note: 'a finished page by name, or its path' },
    { flag: 'in', required: false, note: 'the folder to look in, when two pages share a name' },
  ],
  'drawing.components': [
    { flag: 'name', required: false, note: 'a drawing: what it holds, and whether the shelf has newer (same as --drawing)' },
    { flag: 'page', required: false, note: 'a finished page: the components inside it' },
  ],
  'drawing.add': [
    { flag: 'name', required: true, note: 'the component, lowercase words joined by hyphens; the page calls it kit.<camelCase name>()' },
    { flag: 'drawing', required: true, note: 'the drawing that gets its own copy' },
    { flag: 'new', required: false, note: 'start a new component in the drawing, not shared yet ("local")' },
    { flag: 'version', required: false, note: 'a version on the shelf; the newest unless given' },
    { flag: 'in', required: false, note: 'which Concepts folder, when two drawings share a name' },
  ],
  'drawing.update': [
    { flag: 'name', required: true, note: 'the component' },
    { flag: 'drawing', required: false, note: "the drawing whose copy moves to the newest version" },
    { flag: 'page', required: false, note: 'or a finished page: swaps only that block' },
    { flag: 'force', required: false, note: 'move on over a changed copy; the changed copy stays where it is, unused. Never for --page: a change made in a finished page is never written over' },
  ],
  'drawing.share': [
    { flag: 'name', required: true, note: 'the component' },
    { flag: 'drawing', required: true, note: "the drawing whose copy goes on the shelf as the next version" },
    { flag: 'message', required: false, note: "what changed, for the drawing kit repo's history" },
  ],
}
