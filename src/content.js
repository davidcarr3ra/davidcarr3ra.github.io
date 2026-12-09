// Copy for each view, as plain data so the typewriter (Typewriter.jsx) can type
// and delete it character by character. A view is a list of blocks; each block
// is a paragraph ('p') or list item ('li') made of text parts; a part can be
// muted, a link (href, optionally muted), or a video (a VIDEOS key; opens the
// player overlay).

const BOOKS = [
  ['Antifragile', 'Nassim Taleb'],
  ['Letters from a Stoic', 'Seneca'],
  ['Superintelligence', 'Nick Bostrom'],
  ['Security Analysis', 'Benjamin Graham and David Dodd'],
  ['Deep Work', 'Cal Newport'],
  ['The Alchemist', 'Paulo Coelho'],
  ['Steve Jobs', 'Walter Isaacson'],
];

// Self-hosted recordings: public/videos/<key>.mp4 with a <key>.jpg poster,
// played in the overlay (VideoPlayer in App.jsx). `source` is the performance
// the solo was transcribed from.
export const VIDEOS = {
  'jazzy-minor': {
    label: 'Gypsy jazz solo over “Minor Swing”',
    source: 'https://www.youtube.com/watch?v=GhhdhqH1aLE',
  },
  'timeless-melody': {
    label: 'Melodic solo over a clean rhythm part',
    source: 'https://www.youtube.com/watch?v=9lJZn8_hAJI&t=208s',
  },
};
// shown after the label in the player
export const VIDEO_CREDIT = 'Synyster Gates, transcribed by ear. 2019.';

export const VIEWS = {
  about: [
    {
      type: 'p',
      parts: [
        {
          text:
            'David Carrera is a former technical lead at Palantir Technologies, where he ' +
            'led AI deployments for enterprise clients across the US and South Korea, ' +
            'including ',
        },
        { text: 'United Airlines', href: 'https://www.youtube.com/watch?v=51OH0x8ZPYQ' },
        { text: ', ' },
        { text: 'PG&E', href: 'https://www.palantir.com/impact/partner-in-crises/' },
        { text: ', and ' },
        { text: 'Hyundai', href: 'https://www.youtube.com/watch?v=ydUdlXftKXI' },
        {
          text:
            ', among others. He holds a B.S. in Computer Science with a concentration in ' +
            'Artificial Intelligence from Columbia University.',
        },
      ],
    },
    { type: 'p', parts: [{ text: 'Currently working on something new.' }] },
  ],
  music: [
    { type: 'p', parts: [{ text: 'Music has been a constant since I was a kid.' }] },
    {
      type: 'p',
      parts: [
        {
          text:
            'Below are two recordings from 2019. They are covers of two solos Synyster Gates ' +
            'played once while teaching. There were no tabs for either, so I transcribed ' +
            'them by ear.',
        },
      ],
    },
    ...Object.entries(VIDEOS).map(([video, { label, source }]) => ({
      type: 'li',
      parts: [
        { text: label, video },
        { text: ' · ', muted: true },
        { text: 'original', href: source, muted: true },
      ],
    })),
  ],
  bookshelf: [
    { type: 'p', parts: [{ text: 'Some books that have influenced me over the years:' }] },
    ...BOOKS.map(([title, author]) => ({
      type: 'li',
      parts: [{ text: title }, { text: ` — ${author}`, muted: true }],
    })),
  ],
};

export const blockLength = (block) => block.parts.reduce((n, p) => n + p.text.length, 0);
export const viewLength = (key) => (key ? VIEWS[key].reduce((n, b) => n + blockLength(b), 0) : 0);
