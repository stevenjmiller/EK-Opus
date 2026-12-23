# Electronics kit

A virtual electronics kit that behaves like a real one. Plug parts into a 3D breadboard and the circuit is simulated in real time. You hear what the speaker would play, and parts burn out if you overload them.

![A step sequencer running on the breadboard, with its circuit diagram and oscilloscope](docs/screenshot.jpg)

## Run it

Download [electronics-kit.html](electronics-kit.html) and open it in a browser. It is one self-contained file, so there is nothing to install. It works offline too, but then uses your system's fonts. The browser needs WebGL.

## What's in it

- **44 part types:** resistors, pots, capacitors, coils, diodes, LEDs, transistors, MOSFETs, speakers, buzzers, a motor, a relay, switches, light, heat and touch sensors, a microphone, 555 timers, op-amps, an audio amplifier, CMOS logic, a 7-segment display, a signal generator, and a chip you program with a subset of Arduino C++.
- **29 projects**, each with step-by-step building, a circuit diagram, an explanation and experiments to try.
- **Instruments:** a four-channel oscilloscope, a spectrum view, and voltage and current views on the board.
- **Circuit diagrams** that redraw themselves as you build.

| Chapter | Projects |
| --- | --- |
| First circuits | First light, Dimmer, Slow fade, Singing card |
| Transistors | Touch switch, Night light, Two-LED flasher, Wailing siren |
| 555 timers | The 555 timer, Light theremin, Atari punk console, Eight-key organ, Two-tone siren |
| Digital logic | Light chaser, One-bit memory, It can add, Press counter, Clap switch |
| Sound | Pure tone, Wave generator, Audio amplifier, Fuzz pedal, Drone synth, Step sequencer |
| Power | Joule thief, Motor speed control, Trip-wire alarm |
| Code | Programmable instrument, Electronic dice |

## Controls

| Do this | To |
| --- | --- |
| Drag from a hole | Run a wire to another hole |
| Drag a part | Move it |
| Right-click a part | See everything you can do with it, including disabling it |
| Hold a button | Press it |
| Drag the mat | Turn the view |
| Right-drag, or use the Pan button | Slide the view |
| Scroll | Zoom |
| `W` `R` `X` `Delete` | Take a wire, turn a part round, disable it, remove it |
| `Space` | Power on or off |
| `Ctrl+Z` | Undo |

On a touch screen, tap to place parts, press and hold a part for its menu, and use two fingers to slide and zoom.

## Work on it

You need [Node.js](https://nodejs.org) (built with version 24). There are no packages to install.

```sh
node build.mjs      # packs src/ and vendor/ into electronics-kit.html
sh test/all.sh      # runs the checks; on Windows, use Git Bash
```

Edit the files in `src/`, not `electronics-kit.html`, which the build overwrites.

| File | What it does |
| --- | --- |
| `src/solver.js` | Transient circuit solver, in the style of SPICE but fast enough for audio |
| `src/devices.js` | Electrical models of the parts |
| `src/host.js`, `src/runner.js` | Run a circuit in step with the clock, in a Web Worker |
| `src/sketch.js` | Compiles and runs the Arduino-style code |
| `src/board.js` | The breadboard, the parts catalogue, and turning holes into a circuit |
| `src/lessons.js` | The projects |
| `src/models.js`, `src/stage.js` | 3D parts, camera and bench |
| `src/schematic.js`, `src/diagrams.js` | Circuit diagrams |
| `src/scope.js`, `src/sim.js`, `src/app.js` | Instruments, sound, and the app itself |

## Limits

- Part models are simplified. They follow typical datasheet behaviour, not a particular manufacturer's part.
- None of the projects has been built with physical parts. Check pin orders against the datasheets first, because real parts are less forgiving.

## Licence

[MIT](LICENSE), copyright 2026 Steve Miller.

3D drawing is by [three.js](https://threejs.org) r180, included in `vendor/` under the [MIT licence](vendor/three-LICENSE.txt).
