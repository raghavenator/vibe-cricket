# Vibe Cricket

A side-on cricket batting game for the browser. Your mouse, or your finger, is the bat.

**Play: https://raghavenator.github.io/vibe-cricket/**

## Ways to play

Eight teams of six (Blue, Coral, Gold, Purple, Teal, Black, White, Pink), five overs and five wickets a side, apart from the longer solo matches.

- **Training Nets**: one click and you are batting. No overs, no innings, nothing saved over. Switch fielders on or off, and pick the bowler and the length, while you play (`F`, `B`, `L`).
- **Exhibition**: any two teams, by day or by night. Bat for both, or for one and let the other be simulated.
- **Solo Exhibition**: one match as one batter. Give a name, a batting position, a length and day or night, and you are dropped into two made-up teams with a coin toss. Five overs is six a side; ten overs, twenty overs and Test matches are eleven a side (still six in the field). You bat once an innings and the rest is simulated. Tests have two innings each, declarations, follow-ons (200 behind) and draws, and a checkbox for free hits, which real Tests don't have.
- **Tournaments**: a league or a league with playoffs for three to eight teams, or a knockout cup for four or eight. Pick who you bat for; play or simulate the rest. Every batter's and bowler's figures are kept, and each team's last five results show as recent form. Playoffs work like the IPL: 1st v 2nd for a place in the final, 3rd v 4th to stay in, then the loser of the first plays the winner of the second. With three teams, the top two play a final. Some matches are by day and some by night, with every league side getting a mix of both; finals are always at night.
- **Career**: create one batter and enter tournaments with a team. You play as that one batter, and once you are out the innings is simulated. Stats are kept per tournament and overall.

Night matches are played under floodlights with a white ball, or a pink one in Tests. They play the same as day matches.

Tournament and career matches start with a toss: call it, and choose to bat or bowl if you win. Progress, including a match you leave halfway, is saved in your browser.

## How to bat

Your pointer drags the bat by its blade, and the bat has real weight, so it lags, swings and follows through. In close, the blade follows the pointer. Further out, the arms stretch and the bat points at it. Start the swing a little early. On a phone, slide a finger anywhere on the screen; the bat copies the movement, so your thumb never covers it.

- **Match the height of the ball**: low to drive, chest high to pull.
- **Hit it late** and the ball stays on the ground.
- **Hit it out in front** to send it into the air.
- **Hold the pointer still in front of you** to block; the blade hangs straight down at that height.

Early contact also drags the ball to leg, late contact sends it to the off side. Swing speed is shot power. The bowler changes every over (medium, spin, fast), and variety and pace build as you go.

Keys: `P` or `Esc` to pause, `M` to mute.

## Real cricket, and where it cheats

| | Real | Here |
|---|---|---|
| Pitch and stumps | 20.12 m, 0.711 m | the same |
| Boundary from the striker | about 60 to 80 m | 65 m straight, 45 m behind |
| Bowling speeds | 78 to 147 km/h | the same, with time slowed during the delivery |
| Ball | 3.6 cm radius | 6.5 cm, so you can see it |
| Full toss over the waist | no-ball, then a free hit | the same |
| A day of Test cricket | 90 overs | 70, so that about one Test in six is still drawn |
| LBW, run-outs, wides | yes | no |

## Run it locally

```
npm start      # http://localhost:5188, no install needed
npm test       # match rules and physics
npm run stamp    # refresh file versions in index.html before committing
npm run balance  # bots play hundreds of innings and print the scoring mix
```

There is no build step. `src/sim.js` is the whole match with no graphics in it; `figure.js` animates the people, `bat.js` makes the bat, `world.js` builds the ground, `crowd.js` fills the stands, `teams.js` holds the teams, `season.js` runs tournaments and stats, `menu.js` draws the screens outside a match, `crest.js` draws the team badges, `store.js` saves, and `main.js` ties it together. Three.js is vendored in `vendor/` (MIT licence).
