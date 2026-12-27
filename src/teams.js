// The eight teams. Six players each, in batting order. `bat` and `bowl` (0 to 1) only
// matter when a ball is simulated; when you bat, it is all down to your hands.
const p = (name, bat, extra) => ({ name, bat, ...extra });
const side = (names, bat, bowl) => names.map((n, i) => p(n, bat[i], i === 1 ? { keeper: true } : i > 2 ? { kind: ['fast', 'spin', 'medium'][i - 3], bowl: bowl[i - 3] } : {}));

export const TEAMS = [
  { name: 'Blue', color: '#2456a6', ink: '#ffffff', dot: '#8fc0ff', kit: { shirt: 0x2456a6, trousers: 0x1c4588, trim: 0xf59a3c, cap: 0x16305f },
    squad: side(['A Vale', 'T Hollis', 'D Marlow', 'K Osei', 'S Rourke', 'O Finch'], [0.75, 0.65, 0.7, 0.45, 0.35, 0.25], [0.6, 0.5, 0.45]) },
  { name: 'Coral', color: '#f26b3a', ink: '#2a0f04', dot: '#ff9a6e', kit: { shirt: 0xf0673a, trousers: 0xd9552b, trim: 0xfff1d6, cap: 0x8f2f1c },
    squad: side(['Z Brook', 'I Dale', 'L Castell', 'J Thorne', 'N Quill', 'M Adair'], [0.7, 0.7, 0.6, 0.5, 0.3, 0.35], [0.55, 0.6, 0.45]) },
  { name: 'Gold', color: '#f2c230', ink: '#2b2004', dot: '#ffe27a', kit: { shirt: 0xf2c230, trousers: 0xd9a81c, trim: 0x1f6b45, cap: 0x1f6b45 },
    squad: side(['R Sandhu', 'E Whitlock', 'C Mbeki', 'P Garrick', 'V Rao', 'H Lomax'], [0.85, 0.6, 0.65, 0.4, 0.3, 0.2], [0.55, 0.45, 0.5]) },
  { name: 'Purple', color: '#7a3fb0', ink: '#ffffff', dot: '#c79af0', kit: { shirt: 0x7a3fb0, trousers: 0x5f2f8c, trim: 0xf6d04d, cap: 0x43206a },
    squad: side(['J Achebe', 'M Penrose', 'F Dacosta', 'W Stroud', 'A Nazari', 'B Keane'], [0.65, 0.6, 0.7, 0.35, 0.4, 0.3], [0.65, 0.65, 0.4]) },
  { name: 'Teal', color: '#1fb3a6', ink: '#04211e', dot: '#7deee2', kit: { shirt: 0x1fb3a6, trousers: 0x168c82, trim: 0xffffff, cap: 0x0c4f4a },
    squad: side(['G Tamura', 'L Fenwick', 'S Okoro', 'D Harrow', 'I Pires', 'T Munro'], [0.7, 0.75, 0.6, 0.55, 0.25, 0.3], [0.5, 0.55, 0.55]) },
  { name: 'Black', color: '#2b2f38', ink: '#ffffff', dot: '#0d1015', kit: { shirt: 0x24272f, trousers: 0x17191f, trim: 0xd9dde4, cap: 0x101216 },
    squad: side(['N Tui', 'B Calder', 'K Rahimi', 'E Voss', 'R Lindqvist', 'C Amos'], [0.6, 0.65, 0.65, 0.5, 0.35, 0.4], [0.75, 0.45, 0.5]) },
  { name: 'White', color: '#eef1f6', ink: '#14235c', dot: '#ffffff', kit: { shirt: 0xf1f3f7, trousers: 0xdfe4ec, trim: 0x1d3a8a, cap: 0x1d3a8a },
    squad: side(['H Ashdown', 'P Joubert', 'Y Tanaka', 'R Mistry', 'C Hale', 'D Sorley'], [0.8, 0.65, 0.6, 0.4, 0.35, 0.25], [0.5, 0.6, 0.5]) },
  { name: 'Pink', color: '#e23c8c', ink: '#ffffff', dot: '#ff5fae', kit: { shirt: 0xe23c8c, trousers: 0xb92a6e, trim: 0xffe3f0, cap: 0x5e1238 },
    squad: side(['L Farrow', 'O Banerjee', 'W Kruger', 'T Ellery', 'M Zaman', 'J Pike'], [0.65, 0.7, 0.7, 0.45, 0.4, 0.2], [0.6, 0.5, 0.55]) },
];

/** A team's six, with the career batter taking a specialist batter's place at `pos` (0 is opener). */
export function squadFor(team, career) {
  const six = TEAMS[team].squad;
  if (!career) return six;
  const rest = six.filter((_, i) => i !== 2);
  return [...rest.slice(0, career.pos), { name: career.name, bat: 0.7, you: true }, ...rest.slice(career.pos)];
}

const SURNAMES = ['Abara', 'Aldous', 'Barlow', 'Basra', 'Beckett', 'Bhatt', 'Bishop', 'Cardew', 'Chanda', 'Cobb', 'Coyle', 'Dalal', 'Denholm', 'Dube', 'Eastman', 'Ekwueme', 'Fairley', 'Fonseka', 'Gill', 'Grady', 'Haque', 'Hobday', 'Imran', 'Ingram', 'Jansen', 'Jarrett', 'Kapoor', 'Kemp', 'Khumalo', 'Lachlan', 'Langa', 'Leary', 'Maddox', 'Mahmud', 'Merrick', 'Naidoo', 'Nash', 'Oakes', 'Olivier', 'Parrish', 'Perera', 'Pocock', 'Qureshi', 'Radley', 'Rampaul', 'Reeve', 'Saleem', 'Selby', 'Shand', 'Sutcliff', 'Tait', 'Tanvir', 'Thapa', 'Umar', 'Venn', 'Verma', 'Wadey', 'Winslow', 'Yardley', 'Zondi'];
// Batting order for a side of six or eleven. In an eleven the last five bowl, quickest last.
const SHAPE = {
  6: [[0.75], [0.65, 'keeper'], [0.65], [0.45, 'fast', 0.6], [0.35, 'spin', 0.55], [0.25, 'medium', 0.5]],
  11: [[0.8], [0.75], [0.75], [0.7], [0.6], [0.5, 'keeper'], [0.42, 'spin', 0.45], [0.32, 'medium', 0.55], [0.22, 'spin', 0.6], [0.14, 'fast', 0.62], [0.08, 'fast', 0.66]],
};
/**
 * Two teams made up on the spot, for a one-off match as a single batter: match options with a random pair of
 * colours, new names all round, and you at `pos` (0 is opener) for one of them. The coin decides who bats first.
 */
export function drawTeams({ name, pos, size }, rng = Math.random) {
  const any = (n) => Math.floor(rng() * n), pool = SURNAMES.filter((s) => !name.toLowerCase().includes(s.toLowerCase()));
  const a = any(TEAMS.length), sides = [a, (a + 1 + any(TEAMS.length - 1)) % TEAMS.length], side = any(2);
  const squads = [0, 1].map((i) => {
    const order = SHAPE[size].map(([bat, job, bowl]) => {
      const wobble = (v) => Math.min(0.95, Math.max(0.04, v + (rng() - 0.5) * 0.14));
      const who = `${'ABCDEFGHIJKLMNPRSTVWYZ'[any(22)]} ${pool.splice(any(pool.length), 1)[0]}`;
      return p(who, wobble(bat), job === 'keeper' ? { keeper: true } : job ? { kind: job, bowl: wobble(bowl) } : {});
    });
    if (i !== side) return order;
    order.splice(2, 1); // you take a specialist batter's place
    order.splice(pos, 0, { name, bat: 0.7, you: true });
    return order;
  });
  return { sides, you: [false, false], career: { side, name, pos }, squads };
}
