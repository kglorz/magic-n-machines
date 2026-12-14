# Audio Forge

To listen, open **Settings → Audio → Enable sound**. The existing default is off. With sound enabled, a click, tap or key press unlocks the browser audio device. Master, Music and Effects start at 75%, 48% and 80%. The existing `epoch_settings_v1` key and exported settings store the switch and levels. Older saves inherit missing levels.

## Rebuild from source

Use Node 24 from the repository root. Generation uses only Node built-ins and the local scores. No browser, credentials, downloaded samples, DAW or audio service is involved.

```sh
npm run audio-forge
npm run audio-forge -- --check
```

The first command writes the registered WAVs to [generated](../../src/assets/audio/generated/) and replaces the [registry](../../src/assets/audio/manifest.json). The second regenerates in memory and fails on a missing or changed file or registry entry. Review renamed files separately since the generator does not delete old assets. Commit the sources, generated WAVs and registry together. The game loads those files through the existing Vite asset copy. The generator runs only from the developer CLI.

- [synth.mjs](../../tools/audio-forge/synth.mjs) renders 24 kHz, signed 16-bit little-endian PCM. The renderer seeds its own noise from the take name, mixes floating-point voices, normalizes peaks with headroom and writes RIFF headers. Each loop wraps sustained notes and echoes through frame zero.
- [effects.mjs](../../tools/audio-forge/effects.mjs) combines plucked strings, bells, breath and filtered impacts for Humanity. Machines use short gated pulses, frequency modulation, pitched servos and circuitry noise. Each class has an instrument register and its own attack, passive and super patterns. Movement, damage and death use the class register and faction instruments.
- [music.mjs](../../tools/audio-forge/music.mjs) contains four original 16-bar arrangements. Edit the chord progression, two-bar phrases, tempo or accompaniment there. Music uses stereo PCM, effects use mono PCM for positioning.

| Loop | Scene | BPM | Duration | Lead |
| --- | --- | ---: | ---: | --- |
| `music.menu` | Title and slot selection | 96 | 40 s | Flute |
| `music.preparation` | Deployment and preparation | 112 | 34.29 s | Plucked string |
| `music.combat` | Battle and replay | 144 | 26.67 s | Chip synth |
| `music.result` | Report and Epoch summary | 80 | 48 s | Bell |

## Registry

The registry maps each key to one or more relative files. There are 86 keys and 146 WAVs totaling 17,094,988 bytes. The bank has 120 unit takes, 22 other effects and four music loops.

Unit keys follow `<faction>.<class>.<action>`. Choose `humanity` or `machines`, then a class below and one of `attack`, `passive`, `super`, `impact`, `move` or `death`. Two takes alternate independently for each key.

| Class | Humanity | Machines | Attack and ability motifs |
| --- | --- | --- | --- |
| `knight` | Knight | E-403 | Ringing cut, guard call and ascending shield chord |
| `barbarian` | Barbarian | rzr | Heavy chop, rising frenzy and repeated sweeps |
| `assassin` | Assassin | .exe | Double slash, fading cloak and execution strike |
| `archer` | Archer | ==> | Bow twang or pulse, accelerating notes and five-shot barrage |
| `mage` | Mage | Z4P | Fire or discharge, cascading notes and layered area burst |

Additional faction keys are `deploy`, `upgrade`, `synergy`, `decloak`, `reflect` and `retaliation`, each prefixed by the faction. Global keys are `ui.click`, `ui.back`, `ui.error`, `battle`, `sudden`, `drain`, `victory`, `defeat`, `epoch` and `him`. The last cue is a nonverbal radio signature played when a quoted H.I.M. transmission appears.

## Playback boundaries

[AudioManager](../../src/game/audio/AudioManager.ts) owns one interactive Web Audio context, master and category gains, a compressor and a decoded buffer cache. It warms common sounds on the menu and unit takes during planning, then preloads the next battle or report loop. Scene changes crossfade over 720 ms. A scene revision rejects late decodes. A cold effect is skipped while loading so it cannot play against a later event. The existing prologue keeps its scene markers and oscillator score on the Music bus.

The manager allows 16 simultaneous sampled effects, at most two copies of a battle cue and one copy of each UI or drain cue. Important cues can displace quieter movement and impacts. Music and the prologue score are separate from that limit.

[GameApp](../../src/game/GameApp.tsx) handles button clicks, invalid placements, upgrade errors and outcomes. [useGameAudio](../../src/game/audio/useGameAudio.ts) compares committed planning formations, detects synergy rank increases and follows the displayed battle or replay. [battleCues](../../src/game/audio/battleCues.ts) reads the same snapshots as the canvas. It follows attack counters, cast starts, new effect IDs through their initial TTL, status changes, position, hit flashes and deaths. It resolves the unit's actual faction and mirrors stereo positions in Machine command. The Sudden Death banner sounds once. A quieter pulse marks quarter-health crossings during the drain.

Pausing or changing battles stops battle effects. Seeking, stepping while paused and extending terminal visual effects do not synthesize new actions. Simulation, training, GA, PSO, benchmark and worker code have no playback calls. The mixer never calls gameplay RNG or advances a tick.

## Verification and listening notes

```sh
npm test -- src/game/audio/audio.test.ts
npm run build
npm run test:browser-audio
```

The focused suite checks PCM structure, energy, distinct takes, seams, settings migration and replay gating. Twelve seeded WebAssembly battles exercise all 60 class actions and both faction mappings. The production browser test uses Chromium DevTools and the built game. It enables sound in Settings, changes Music, checks every decoded filename, observes the running Web Audio sources through the report and verifies that an additional headless batch starts no sounds. Set `MNM_BROWSER` to a Chromium executable if needed.

For listening review, compare a full army at 1× and 2×, reverse factions, scrub a replay, and listen across a full loop boundary. Check whether repeated reflection bursts mask attacks, whether the radio signature competes with the result jingle, and whether the low drain pulse carries on phone speakers. Automated signal and playback tests cannot judge these perceptual details. Slow connections may skip early one-shots while their samples load.
