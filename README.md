# Vibe Cricket

A side-on cricket batting game for the browser. Your mouse, or your finger, is the bat.

**Play: https://raghavenator.github.io/vibe-cricket/**

## How to bat

The bat points out from the batter's shoulder towards your pointer, so sweep it round in an arc to swing. On a phone, slide a finger anywhere on the screen; the bat copies the movement, so your thumb never covers it.

- **Play it late** and the ball stays on the ground.
- **Meet it under your eyes** for a flat, hard drive.
- **Reach out in front** to hit it in the air.
- **Bring the pointer in close and lift it** to raise your hands for short balls; lower it to dig out yorkers.

Early contact also drags the ball to leg, late contact sends it to the off side. Swing speed is shot power. You bat for both teams: set a total with Blue, then chase it with Coral, five overs and five wickets each, with a full scorecard for both innings. The bowler changes every over (medium, spin, fast), and variety and pace build as you go.

Keys: `P` or `Esc` to pause, `M` to mute.

## Real cricket, and where it cheats

| | Real | Here |
|---|---|---|
| Pitch and stumps | 20.12 m, 0.711 m | the same |
| Boundary from the striker | about 60 to 80 m | 65 m straight, 45 m behind |
| Bowling speeds | 78 to 147 km/h | the same, with time slowed during the delivery |
| Ball | 3.6 cm radius | 6.5 cm, so you can see it |
| LBW, run-outs, wides | yes | no |

## Run it locally

```
npm start      # http://localhost:5188, no install needed
npm test       # match rules and physics
npm run stamp    # refresh file versions in index.html before committing
npm run balance  # bots play hundreds of innings and print the scoring mix
```

There is no build step. `src/sim.js` is the whole match with no graphics in it; `figure.js` animates the people, `world.js` builds the ground, `main.js` ties it together. Three.js is vendored in `vendor/` (MIT licence).
