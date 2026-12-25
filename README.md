# Vibe Cricket

A side-on cricket batting game for the browser. Your mouse, or your finger, is the bat.

**Play: https://raghavenator.github.io/vibe-cricket/**

## How to bat

Your pointer drags the bat by its blade, and the bat has real weight, so it lags, swings and follows through. In close, the blade follows the pointer. Further out, the arms stretch and the bat points at it. Start the swing a little early. On a phone, slide a finger anywhere on the screen; the bat copies the movement, so your thumb never covers it.

- **Match the height of the ball**: low to drive, chest high to pull.
- **Hit it late** and the ball stays on the ground.
- **Hit it out in front** to send it into the air.
- **Hold the pointer still in front of you** to block; the blade hangs straight down at that height.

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
