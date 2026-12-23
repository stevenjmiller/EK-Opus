// lessons.js: the project book. Parts are listed in build order as
// [id, type, value, "where", options?, "why"]. "where" is strips (U12 = column 12 a-e, L12 = f-j), rails, or @anchor for fixed shapes.
import { footprint, layout } from './board.js';

const CHAPTERS = ['First circuits', 'Transistors', '555 timers', 'Digital logic', 'Sound', 'Power', 'Code'];
const B9 = ['B1', 'bat', 9, 'T+3 T-3', 'Red lead to the top + rail, black lead to the − rail. Every hole along a rail is joined, so this powers the whole edge of the board.'];
const JP = ['WP', 'wire', 0, 'T+5 B+5', 'Carries + to the bottom rail.'], JN = ['WN', 'wire', 0, 'T-4 B-4', 'Carries − to the bottom rail, so both edges are powered.'];

const LESSONS = [
{ id: 'first-light', ch: 0, title: 'First light', blurb: 'Light an LED, then find out why it needs a resistor.',
  parts: [B9,
    ['R1', 'r', 470, 'T+ U12', 'The resistor limits the current. Without it the LED would take everything the battery can give and burn out.'],
    ['D1', 'led', 'red', 'U12 U14', 'The long leg (anode) goes to the resistor. Current only flows one way through an LED.'],
    ['W1', 'wire', 0, 'U14 T-', 'This closes the loop. The LED lights the moment you place it.']],
  how: ['Current leaves the battery at +, squeezes through the resistor, lights the LED and returns to −. Break the loop anywhere and it all stops.',
    'The LED holds about 1.9 V. The other 7.1 V is dropped across the resistor, so the current is 7.1 V ÷ 470 Ω = 15 mA. That sum is Ohm’s law, and you will use it in every circuit here.'],
  tries: [['Swap the resistor for 4.7 kΩ. A tenth of the current, and much dimmer.', { val: ['R1', 4700] }], ['Turn the LED around. Nothing is damaged, but no light.', { flip: 'D1' }], ['Replace the resistor with plain wire and see what the resistor was for.', { val: ['R1', 10] }]],
  probes: ['T+', 'U12'], span: .02 },

{ id: 'dimmer', ch: 0, title: 'Dimmer', blurb: 'Control brightness with a knob.',
  parts: [B9,
    ['R1', 'r', 330, 'T+ U16', 'Sets the brightest the LED can go, so the knob can never destroy it.'],
    ['P1', 'pot', 10000, '@a14', { pos: .8 }, 'A resistor with a sliding contact. We use pin 3 and the wiper, so turning it changes the resistance between them.'],
    ['D1', 'led', 'green', 'U15 U19', 'Long leg to the wiper.'],
    ['W1', 'wire', 0, 'U19 T-', 'Back to the battery. Now drag the knob.']],
  how: ['Turning the knob clockwise moves the wiper towards pin 3, so there is less resistance in the loop and more current.', 'Your eye sees ratios, not amounts. Going from 1 mA to 2 mA looks like a bigger jump than 15 mA to 16 mA, which is why the dimming feels bunched up at one end.'],
  tries: [['Turn the knob right down. A few hundred microamps still glows.', { par: ['P1', 'pos', 0] }], ['Turn it all the way up.', { par: ['P1', 'pos', 1] }], ['Try a 100 kΩ pot. Most of the travel is now nearly dark.', { val: ['P1', 100000] }]], probes: ['U15', 'T+'], span: .02 },

{ id: 'fade', ch: 0, title: 'Slow fade', blurb: 'A capacitor remembers your button press.',
  parts: [B9,
    ['SW1', 'btn', undefined, '@e10', 'It straddles the gap. Pressing it joins the left side to the right side.'],
    ['W1', 'wire', 0, 'T+ U10', '+ to one side of the button.'],
    ['C1', 'ecap', 1e-3, 'U12 T-', 'The big reservoir. The plain leg is +, the striped side goes to −. Backwards, it bursts.'],
    ['R1', 'r', 1000, 'U12 U17', 'Lets the stored charge out slowly.'],
    ['D1', 'led', 'orange', 'U17 U19', 'Long leg to the resistor.'],
    ['W2', 'wire', 0, 'U19 T-', 'Now press the button and let go.']],
  how: ['Pressing the button fills the capacitor almost at once. Let go, and the LED is powered by that stored charge alone.', 'The voltage falls by the same fraction every second. Resistance times capacitance, 1 kΩ × 1000 µF, gives 1 second for it to fall to 37%. That one idea sets the timing of nearly every oscillator in this kit.'],
  tries: [['Press the button and watch the scope draw the discharge curve.', { press: 'SW1' }], ['Use 100 µF and the fade is ten times shorter.', { val: ['C1', 1e-4] }], ['Use 4.7 kΩ. Dimmer, but it lasts far longer.', { val: ['R1', 4700] }]], probes: ['U12', 'U17'], span: 5 },

{ id: 'card', ch: 0, title: 'Singing card', blurb: 'The chip from a musical greeting card, playing Beethoven.',
  parts: [['B1', 'bat', 3, 'T+3 T-3', 'Only 3 V this time. The melody chip is rated to about 4.5 V.'],
    ['U1', 'um66', 'UM66T', '@c10', 'Three pins: out, +, −. One tune is burned into it.'],
    ['W1', 'wire', 0, 'U11 T+', '+ for the chip.'], ['W2', 'wire', 0, 'U12 T-', '− for the chip.'],
    ['Q1', 'bjt', '2N3904', '@c17', 'The chip is too weak to drive a speaker, so this transistor does the heavy lifting.'],
    ['R1', 'r', 1000, 'U10 U18', 'Feeds the tune to the transistor’s base.'],
    ['W3', 'wire', 0, 'U17 T-', 'Emitter to −.'],
    ['LS1', 'spk', 8, 'T+ U19', 'From + to the collector. The tune starts as soon as it is in.']],
  how: ['The chip’s output is a square wave that flips hundreds of times a second. Each flip switches the transistor, which pulls current through the speaker coil and moves the cone.', 'Pitch is simply how often that happens. The first note is 659 flips a second, an E.'],
  tries: [['Give it 1.5 V. It still plays, more quietly.', { val: ['B1', 1.5] }], ['Give it 9 V and the chip dies. Small chips are fussy about voltage.', { val: ['B1', 9] }]], probes: ['U10', 'U19'], span: .01 },

{ id: 'touch', ch: 1, title: 'Touch switch', blurb: 'Your finger carries enough current to switch a light.',
  parts: [B9,
    ['Q1', 'bjt', '2N3904', '@c14', 'Pins from the left: emitter, base, collector, with the flat side facing you.'],
    ['Q2', 'bjt', '2N3904', '@c18', 'A second one, to amplify the first.'],
    ['W1', 'wire', 0, 'U14 U19', 'First emitter to second base. This pairing is called a Darlington.'],
    ['W2', 'wire', 0, 'U16 U20', 'Collectors together.'],
    ['W3', 'wire', 0, 'U18 T-', 'Second emitter to −.'],
    ['R2', 'r', 470, 'T+ U23', 'Current limit for the LED.'],
    ['D1', 'led', 'yellow', 'U23 U20', 'Long leg to the resistor, short leg to the collectors.'],
    ['R1', 'r', 10000, 'U10 U15', 'Protects the base if someone shorts the pads with metal.'],
    ['TP1', 'touch', undefined, 'T+ U10', 'Two bare pads. Hold them and your skin completes the circuit.']],
  how: ['Dry skin is roughly 600 kΩ, so about 13 µA flows through your finger. That is a thousand times too little for an LED.', 'A transistor lets through about 200 times its base current. Two in a row multiply, 200 × 200 = 40,000, which is far more than enough.'],
  tries: [['Hold the pads.', { hold: 'TP1' }], ['Select Q1, then Q2, and compare the base and collector currents in the inspector. Each stage multiplies.', { select: 'Q1' }]], probes: ['U15', 'U20'], span: .05 },

{ id: 'night', ch: 1, title: 'Night light', blurb: 'Comes on by itself when the room gets dark.',
  parts: [B9,
    ['R1', 'r', 220000, 'T+ U10', 'Top half of a voltage divider.'],
    ['LDR1', 'ldr', undefined, 'U10 T-', 'Bottom half. Its resistance rises as the light fades.'],
    ['Q1', 'bjt', '2N3904', '@c14', 'Switches on when its base reaches about 0.6 V.'],
    ['W1', 'wire', 0, 'U10 U15', 'The divider’s midpoint drives the base.'],
    ['W2', 'wire', 0, 'U14 T-', 'Emitter to −.'],
    ['R2', 'r', 470, 'T+ U19', 'LED current limit.'],
    ['D1', 'led', 'white', 'U19 U16', 'Short leg to the collector. Now cover the sensor, or turn the room light down.']],
  how: ['In bright light the sensor is a few thousand ohms, so it holds the base near 0 V and the transistor stays off.', 'As it gets dark its resistance climbs past about 17 kΩ, the base reaches 0.6 V, and the LED comes on. The sensor and resistor are a voltage divider, the usual way to turn any changing resistance into a changing voltage.'],
  tries: [['Dim the room.', { room: .1 }], ['Change R1 to 47 kΩ. Now it has to be much darker before the light comes on.', { val: ['R1', 47000] }], ['Lights back up.', { room: .65 }]], probes: ['U15', 'U16'], span: 1 },

{ id: 'flasher', ch: 1, title: 'Two-LED flasher', blurb: 'Two transistors pass the turn back and forth.',
  parts: [B9,
    ['Q1', 'bjt', '2N3904', '@c14', 'Left transistor.'], ['Q2', 'bjt', '2N3904', '@c26', 'Right transistor.'],
    ['W1', 'wire', 0, 'U14 T-', 'Q1 emitter to −.'], ['W2', 'wire', 0, 'U26 T-', 'Q2 emitter to −.'],
    ['R1', 'r', 470, 'T+ U19', 'Current limit for the red LED.'], ['D1', 'led', 'red', 'U19 U16', 'Lights when Q1 is on.'],
    ['R4', 'r', 470, 'T+ U31', 'Current limit for the green LED.'], ['D2', 'led', 'green', 'U31 U28', 'Lights when Q2 is on.'],
    ['R2', 'r', 47000, 'T+ U15', 'Wants to turn Q1 on.'], ['R3', 'r', 47000, 'T+ U27', 'Wants to turn Q2 on.'],
    ['C1', 'ecap', 1e-5, 'U16 U21', '+ to Q1’s collector. The other end goes to Q2’s base.'], ['W3', 'wire', 0, 'U21 U27', 'Finishes that path.'],
    ['C2', 'ecap', 1e-5, 'U28 U24', '+ to Q2’s collector. The other end goes to Q1’s base.'], ['W4', 'wire', 0, 'U24 U15', 'Finishes the loop, and it starts flashing.']],
  how: ['When Q1 switches on, its collector drops by about 7 V. The capacitor cannot change its charge instantly, so it drags Q2’s base down with it, well below zero, and Q2 is forced off.', 'Then R3 slowly refills that capacitor. When Q2’s base reaches 0.6 V, Q2 switches on and does the same thing to Q1. Neither state lasts, so this is called an astable multivibrator.', 'What decides who goes first? Tiny differences between the parts. This kit gives every part its own tolerance, as real ones have.'],
  tries: [['Fit 1 µF capacitors and it runs ten times faster. Your eye starts to blur it, but the scope does not.', { val: ['C1', 1e-6, 'C2', 1e-6] }], ['Make one side 100 kΩ and the flashing becomes lopsided.', { val: ['R3', 100000] }], ['Slow time right down and watch the base go negative.', { speed: .1 }]], probes: ['U16', 'U27'], span: 2 },

{ id: 'siren', ch: 1, title: 'Wailing siren', blurb: 'Hold the button and the pitch climbs. Let go and it dies away.',
  parts: [B9,
    ['SW1', 'btn', undefined, '@e8', 'The siren’s crank handle.'], ['W1', 'wire', 0, 'T+ U8', '+ to the button.'],
    ['R1', 'r', 22000, 'U10 U14', 'Makes the pitch rise gradually rather than jump.'],
    ['C1', 'ecap', 4.7e-5, 'U14 T-', 'Holds the “wind”. As it charges the pitch goes up.'], ['R4', 'r', 47000, 'U14 T-', 'Lets the wind die down after you let go.'],
    ['Q1', 'bjt', '2N3904', '@c18', 'NPN. Turns on first.'], ['W2', 'wire', 0, 'U18 T-', 'Emitter to −.'],
    ['R2', 'r', 1e6, 'U14 U19', 'Trickles a tiny current from C1 into Q1’s base.'],
    ['Q2', 'bjt', '2N3906', '@c24', 'PNP this time, the mirror image. Its emitter goes to +.'], ['W3', 'wire', 0, 'T+ U24', 'Emitter to +.'],
    ['R3', 'r', 2200, 'U20 U25', 'Q1 switches Q2 on through this.'], ['R6', 'r', 4700, 'T+ U25', 'Switches Q2 off again when Q1 lets go.'],
    ['R7', 'r', 47, 'U26 U32', 'Keeps the speaker current sensible.'], ['LS1', 'spk', 8, 'U32 T-', 'The loudspeaker.'],
    ['C2', 'cap', 1e-9, 'U26 U29', 'The feedback that makes it oscillate.'], ['R5', 'r', 47000, 'U29 U22', 'Sets how long each click lasts.'], ['W4', 'wire', 0, 'U22 U19', 'Back to the first base. Hold the button.']],
  how: ['Q1 turns on a little, which turns Q2 on, which raises the voltage at Q2’s collector. C2 passes that rise straight back to Q1’s base and turns it on harder. The pair snaps fully on and kicks the speaker.', 'Then C2 fills up through R5, the push fades and the pair snaps off. C2 has to drain through R2 before the next click. The more voltage on C1, the faster that happens and the higher the note.'],
  tries: [['Hold the button for two seconds, then let go.', { hold: 'SW1' }], ['A 47 nF feedback capacitor turns it into a motorbike.', { val: ['C2', 4.7e-8] }], ['A 470 µF reservoir gives an air-raid siren that takes ages to wind up and down.', { val: ['C1', 4.7e-4] }]], probes: ['U26', 'U14'], span: .01 },

{ id: 'blinker', ch: 2, title: 'The 555 timer', blurb: 'One of the best-selling chips ever made, doing what it does best.',
  parts: [B9, JN,
    ['U1', 'ne555', '555', '@f20', 'It straddles the gap with the notch on the left. Pin 1 is at the lower left, and the pins count anticlockwise.'],
    ['W1', 'wire', 0, 'U20 T+', 'Pin 8, power.'], ['W2', 'wire', 0, 'L20 B-', 'Pin 1, ground.'], ['W3', 'wire', 0, 'L23 T+', 'Pin 4, reset. Held high so the timer runs.'],
    ['W4', 'wire', 0, 'L21 U22', 'Joins pin 2 to pin 6, so the chip watches one capacitor with both comparators.'],
    ['R1', 'r', 1000, 'T+ U21', 'Charges the capacitor, and protects pin 7.'],
    ['P1', 'pot', 500000, '@a26', { pos: .85 }, 'Sets the speed.'], ['R2', 'r', 4700, 'U21 U28', 'A minimum, so the pot cannot reach zero.'], ['W5', 'wire', 0, 'U27 U22', 'Wiper to the timing pins.'],
    ['C1', 'ecap', 1e-5, 'L21 B-', 'The timing capacitor.'],
    ['R3', 'r', 470, 'L22 L27', 'From the output, pin 3.'], ['D1', 'led', 'red', 'L27 L29', 'Long leg to the resistor.'], ['W6', 'wire', 0, 'L29 B-', 'And it blinks.']],
  how: ['Inside are three equal resistors, which is how it knows a third and two thirds of the supply. The capacitor charges up through R1, R2 and P1. At two thirds, the chip turns pin 7 on and drains it. At one third, it lets it charge again.', 'So the voltage on pin 6 is a sawtooth between 3 V and 6 V, and the output flips at each corner. The frequency is 1.44 ÷ ((R1 + 2 × Rtiming) × C).', 'The supply voltage cancels out of that formula, so a tired battery does not change the speed. That is why the 555 has been in production since 1972.'],
  tries: [['Look at the scope: the sawtooth on pin 6 and the square output.'], ['Fit a 1 µF capacitor instead. A tenth of the charge to move, so ten times the speed.', { val: ['C1', 1e-6] }], ['Turn the speed right up.', { par: ['P1', 'pos', 1] }]], probes: ['L21', 'L22'], span: 2 },

{ id: 'light-organ', ch: 2, title: 'Light theremin', blurb: 'Wave your hand over the sensor to play it.',
  parts: [B9, JN,
    ['U1', 'ne555', '555', '@f20', 'The same timer, now running at audio speed.'], ['W1', 'wire', 0, 'U20 T+', 'Pin 8, power.'], ['W2', 'wire', 0, 'L20 B-', 'Pin 1, ground.'], ['W3', 'wire', 0, 'L23 T+', 'Pin 4, reset.'], ['W4', 'wire', 0, 'L21 U22', 'Pins 2 and 6 together.'],
    ['R1', 'r', 1000, 'T+ U21', 'Charging resistor.'],
    ['W5', 'wire', 0, 'U21 U26', 'Brings pin 7 over to where there is room.'], ['LDR1', 'ldr', undefined, 'U26 U28', 'The sensor replaces the pot, so light sets the pitch.'], ['W6', 'wire', 0, 'U28 U22', 'Back to the timing pins.'],
    ['C1', 'cap', 4.7e-8, 'L21 B-', '47 nF puts it in the audible range.'],
    ['C2', 'ecap', 1e-5, 'L22 L25', '+ to the output. Blocks steady current so the speaker only gets the wiggle.'], ['R2', 'r', 100, 'L25 L30', 'Keeps the volume reasonable.'], ['LS1', 'spk', 8, 'L30 B-', 'Move the room light and listen.']],
  how: ['More light means less resistance, so the capacitor charges faster and the note is higher. Because the sensor covers a range of about 1000 to 1, the pitch goes from slow clicks to a shriek.'],
  tries: [['Cover the sensor with your finger.', { hold: 'LDR1' }], ['Lights down.', { room: .3 }], ['Lights up.', { room: .8 }], ['Use 470 nF and it drops more than three octaves.', { val: ['C1', 4.7e-7] }]], probes: ['L21', 'L22'], span: .01 },

{ id: 'punk', ch: 2, title: 'Atari punk console', blurb: 'Two timers, two knobs and a lot of attitude.',
  parts: [B9, JP, JN,
    ['U1', 'ne555', '555', '@f14', 'Timer one makes a steady stream of pulses.'], ['U2', 'ne555', '555', '@f30', 'Timer two makes one pulse each time it is triggered.'],
    ['W1', 'wire', 0, 'U14 T+', 'U1 power.'], ['W2', 'wire', 0, 'L14 B-', 'U1 ground.'], ['W3', 'wire', 0, 'L17 B+', 'U1 reset, held high.'], ['W4', 'wire', 0, 'U30 T+', 'U2 power.'], ['W5', 'wire', 0, 'L30 B-', 'U2 ground.'], ['W6', 'wire', 0, 'L33 B+', 'U2 reset, held high.'],
    ['W7', 'wire', 0, 'L15 U16', 'U1 pins 2 and 6 together.'], ['R2', 'r', 4700, 'U15 U16', 'Discharge path, stood on end between pins 7 and 6.'], ['C1', 'cap', 1e-8, 'L15 B-', 'U1 timing.'],
    ['P1', 'pot', 500000, '@a21', { pos: .55 }, 'Pitch of timer one.'], ['R1', 'r', 1000, 'T+ U23', 'Safety resistor for the pot.'], ['W8', 'wire', 0, 'U22 U15', 'Wiper to pin 7.'],
    ['W9', 'wire', 0, 'L16 L31', 'Timer one’s output triggers timer two.'],
    ['P2', 'pot', 500000, '@a37', { pos: .8 }, 'Length of timer two’s pulse.'], ['R3', 'r', 1000, 'T+ U39', 'Safety resistor.'], ['W10', 'wire', 0, 'U38 U31', 'Wiper to pin 7.'], ['W11', 'wire', 0, 'U31 U32', 'Pins 6 and 7 together makes it a one-shot.'], ['C2', 'cap', 1e-7, 'U32 T-', 'Pulse length.'],
    ['C3', 'ecap', 1e-5, 'L32 L35', '+ to the output.'], ['R4', 'r', 100, 'L35 L40', 'Volume limit.'], ['LS1', 'spk', 8, 'L40 B-', 'Now turn both knobs.']],
  how: ['Timer two ignores new triggers while its own pulse is still running. If the pulse is longer than one period of timer one, it answers only every second trigger, or every third, or fourth.', 'So as you turn the second knob the pitch does not slide, it jumps between subharmonics. That stepping is the sound. Forrest Mims published this circuit in 1980 as a “Sound Synthesizer”, and it was nicknamed after the console later.'],
  tries: [['Sweep the pulse knob slowly and count the jumps.', { par: ['P2', 'pos', .55] }], ['Low growl.', { par: ['P1', 'pos', .15] }], ['Put a light sensor where P1 is and play it with your hands.']], probes: ['L16', 'L32'], span: .02 },

{ id: 'piano', ch: 2, title: 'Eight-key organ', blurb: 'One timer, eight buttons, a proper scale.',
  parts: [['B1', 'bat', 9, 'T+3 B-3', '+ to the top rail and − to the bottom rail.'],
    ['U1', 'ne555', '555', '@f56', 'On the right, so the keys can run low to high from the left.'], ['W1', 'wire', 0, 'U56 T+', 'Power.'], ['W2', 'wire', 0, 'L56 B-', 'Ground.'], ['W3', 'wire', 0, 'L59 T+', 'Reset, held high.'],
    ['W4', 'wire', 0, 'L57 B+', 'The bottom + rail is not power here. We use it as a long wire that joins every key to the timing pins.'], ['W5', 'wire', 0, 'U58 L57', 'Pins 6 and 2 together.'],
    ['R0', 'r', 1000, 'T+ U57', 'Charging resistor.'], ['C1', 'cap', 1e-7, 'L57 B-', 'Timing capacitor.'],
    ['C2', 'ecap', 1e-5, 'L58 L61', '+ to the output.'], ['LS1', 'spk', 8, 'L61 B-', 'Speaker.'],
    ...['C', 'D', 'E', 'F', 'G', 'A', 'B', 'high C'].map((n, i) => ['K' + (i + 1), 'btn', undefined, '@e' + (6 + 6 * i), { key: String(i + 1) }, `Key for ${n}. On your keyboard it is ${i + 1}.`]),
    ['R8', 'r', 6200, 'U48 U57', 'The highest note has the least resistance.'],
    ...[[7, 470, 42, 48], [6, 910, 36, 42], [5, 1000, 30, 36], [4, 1100, 24, 30], [3, 620, 18, 24], [2, 1300, 12, 18], [1, 1500, 6, 12]].map(([i, v, a, b]) => ['R' + i, 'r', v, `U${a} U${b}`, 'Each key adds a little more resistance, which lowers the note.']),
    ...Array.from({ length: 8 }, (_, i) => ['WK' + (i + 1), 'wire', 0, `L${8 + 6 * i} B+`, `Key ${i + 1} to the timing wire.`])],
  how: ['Pressing a key connects the timing pins to one point along a chain of resistors. The left keys go through the whole chain and play low. The right keys skip most of it.', 'A scale is a set of ratios. Each semitone is 5.9% higher than the last, so the resistor steps get bigger towards the bottom. The parts are within a few percent, so like any cheap organ it is slightly out of tune.'],
  tries: [['Play 1 1 5 5 6 6 5 on your keyboard.', { play: ['K1', 'K1', 'K5', 'K5', 'K6', 'K6', 'K5'] }], ['Drop it an octave.', { val: ['C1', 2.2e-7] }], ['Hold two keys at once. You only hear the higher one. Work out why from the chain.']], probes: ['L57', 'L58'], span: .01 },

{ id: 'police', ch: 2, title: 'Two-tone siren', blurb: 'One timer tells another what to play.',
  parts: [B9, JP, JN,
    ['U1', 'ne555', '555', '@f14', 'The slow timer. It decides when to change note.'], ['U2', 'ne555', '555', '@f32', 'The fast one makes the note.'],
    ['W1', 'wire', 0, 'U14 T+', 'U1 power.'], ['W2', 'wire', 0, 'L14 B-', 'U1 ground.'], ['W3', 'wire', 0, 'L17 B+', 'U1 reset.'], ['W4', 'wire', 0, 'U32 T+', 'U2 power.'], ['W5', 'wire', 0, 'L32 B-', 'U2 ground.'], ['W6', 'wire', 0, 'L35 B+', 'U2 reset.'],
    ['W7', 'wire', 0, 'L15 U16', 'U1 pins 2 and 6.'], ['R1', 'r', 10000, 'T+ U15', 'Slow timing.'], ['R2', 'r', 47000, 'U15 U16', 'Slow timing.'], ['C1', 'ecap', 1e-5, 'L15 B-', 'About one change a second.'],
    ['W8', 'wire', 0, 'L33 U34', 'U2 pins 2 and 6.'], ['R3', 'r', 10000, 'T+ U33', 'Note timing.'], ['R4', 'r', 47000, 'U33 U34', 'Note timing.'], ['C2', 'cap', 2.2e-8, 'L33 B-', 'Audio range.'],
    ['R5', 'r', 10000, 'L16 L22', 'From the slow output…'], ['W9', 'wire', 0, 'L22 U35', '…to U2’s pin 5, the control voltage.'],
    ['C3', 'ecap', 1e-5, 'L34 L37', '+ to the output.'], ['R6', 'r', 100, 'L37 L42', 'Volume limit.'], ['LS1', 'spk', 8, 'L42 B-', 'Nee-naw.']],
  how: ['Pin 5 lets you move the chip’s upper threshold. When the slow timer’s output is high it pulls that threshold up, the capacitor has further to climb, and the note drops. When it goes low the note jumps up.', 'Using one oscillator to steer another is the foundation of synthesizers. Here the control is a square wave, so you hear two notes.'],
  tries: [['Speed it up with a 1 µF capacitor for a phaser.', { val: ['C1', 1e-6] }], ['A 2.2 kΩ link makes the two notes further apart.', { val: ['R5', 2200] }], ['Faster still: 100 nF, and the two pitches merge into a new, rough tone.', { val: ['C1', 1e-6, 'R2', 4700, 'R1', 1000] }]], probes: ['L16', 'U34'], span: 2 },

{ id: 'chaser', ch: 3, title: 'Light chaser', blurb: 'Ten LEDs take turns.',
  parts: [B9, JN,
    ['U1', 'ne555', '555', '@f8', 'The clock.'], ['W1', 'wire', 0, 'U8 T+', 'Power.'], ['W2', 'wire', 0, 'L8 B-', 'Ground.'], ['W3', 'wire', 0, 'L11 T+', 'Reset, held high.'], ['W4', 'wire', 0, 'L9 U10', 'Pins 2 and 6.'],
    ['R1', 'r', 1000, 'T+ U9', 'Charging resistor.'], ['P1', 'pot', 100000, '@a14', { pos: .7 }, 'Speed.'], ['R2', 'r', 4700, 'U9 U16', 'Minimum resistance.'], ['W5', 'wire', 0, 'U15 U10', 'Wiper to the timing pins.'], ['C1', 'ecap', 2.2e-6, 'L9 B-', 'Timing.'],
    ['U2', 'cd4017', 'CD4017', '@f22', 'The counter. Its ten outputs go high one after another.'], ['W6', 'wire', 0, 'U22 T+', 'Pin 16, power.'], ['W7', 'wire', 0, 'L29 B-', 'Pin 8, ground.'], ['W8', 'wire', 0, 'U23 T-', 'Pin 15, reset. Low lets it count.'], ['W9', 'wire', 0, 'U25 T-', 'Pin 13, hold. Low lets it count.'], ['W10', 'wire', 0, 'L10 U24', 'The clock from the 555 into pin 14.'],
    ...[[39, 'L24'], [40, 'L23'], [41, 'L25'], [42, 'L28'], [43, 'U28'], [45, 'L22'], [46, 'L26'], [47, 'L27'], [48, 'U29'], [49, 'U27']].flatMap(([c, q], i) => [['D' + (i + 1), 'led', ['red', 'red', 'orange', 'orange', 'yellow', 'yellow', 'green', 'green', 'blue', 'blue'][i], `j${c} B-${c}`, 'Long leg in row j, short leg in the − rail.'], ['WQ' + i, 'wire', 0, `${q} L${c}`, `Output ${i} to LED ${i + 1}.`]])],
  how: ['Every time the clock rises, the counter switches off one output and switches on the next. After output 9 it wraps back to 0.', 'Where are the LED resistors? Inside. A CD4017 output has about 400 Ω of its own at 9 V, so it limits the current by itself. A stronger chip would need real resistors.'],
  tries: [['Full speed. Your eye blends them into a line.', { par: ['P1', 'pos', 1] }], ['Join output 6 to reset and it becomes an electronic dice.'], ['Slow motion.', { speed: .1 }]], probes: ['L10', 'L24'], span: 1 },

{ id: 'memory', ch: 3, title: 'One-bit memory', blurb: 'Two gates that hold each other’s answer.',
  parts: [B9, JP, JN,
    ['U1', 'cd4011', 'CD4011', '@f16', 'Four NAND gates. We use two. A NAND output is low only if both inputs are high.'], ['W1', 'wire', 0, 'U16 T+', 'Pin 14, power.'], ['W2', 'wire', 0, 'L22 B-', 'Pin 7, ground.'],
    ['W3', 'wire', 0, 'L18 L20', 'Gate 1’s output into gate 2.'], ['W4', 'wire', 0, 'L19 L17', 'Gate 2’s output into gate 1. Now each holds the other in place.'],
    ['R1', 'r', 10000, 'L16 B+', 'Holds the “set” input high.'], ['R2', 'r', 10000, 'L21 B+', 'Holds the “reset” input high.'],
    ['SW1', 'btn', undefined, '@e8', { key: '1' }, 'Set.'], ['W5', 'wire', 0, 'L10 L16', 'Button to gate 1.'], ['W6', 'wire', 0, 'L8 B-', 'Pressing pulls it low.'],
    ['SW2', 'btn', undefined, '@e26', { key: '2' }, 'Reset.'], ['W7', 'wire', 0, 'L26 L21', 'Button to gate 2.'], ['W8', 'wire', 0, 'L28 B-', 'Pressing pulls it low.'],
    ['R3', 'r', 1000, 'L18 L32', 'From gate 1’s output.'], ['D1', 'led', 'green', 'L32 L34', 'Lit means it remembers a 1.'], ['W9', 'wire', 0, 'L34 B-', 'LED to −.'],
    ['R4', 'r', 1000, 'L19 U31', 'From gate 2’s output.'], ['D2', 'led', 'red', 'U31 U33', 'Lit means it remembers a 0.'], ['W10', 'wire', 0, 'U33 T-', 'Press one button, then the other.']],
  how: ['Tap “set” and gate 1’s output goes high. That feeds gate 2, whose output goes low, which holds gate 1 high even after you let go. The circuit remembers.', 'This is a latch. The fast memory inside a processor is billions of loops like this one, a pair of inverting gates each.'],
  tries: [['Tap set.', { press: 'SW1' }], ['Tap reset.', { press: 'SW2' }], ['Hold both, and both outputs go high. That is the one combination a latch cannot remember.']], probes: ['L18', 'L16'], span: 2 },

{ id: 'adder', ch: 3, title: 'It can add', blurb: 'Two switches, two gates, and 1 + 1 = 10.',
  parts: [B9, JN,
    ['S1', 'sw', undefined, '@c6', { pos: 1 }, 'The first number, A. Left is 0, right is 1.'], ['W1', 'wire', 0, 'U6 T-', '0 V on the left.'], ['W2', 'wire', 0, 'U8 T+', '+ on the right.'],
    ['S2', 'sw', undefined, '@c12', { pos: 1 }, 'The second number, B.'], ['W3', 'wire', 0, 'U12 T-', '0 V on the left.'], ['W4', 'wire', 0, 'U14 T+', '+ on the right.'],
    ['U1', 'cd4070', 'CD4070', '@f18', 'XOR: high when the inputs differ.'], ['W5', 'wire', 0, 'U18 T+', 'Power.'], ['W6', 'wire', 0, 'L24 B-', 'Ground.'],
    ['U2', 'cd4081', 'CD4081', '@f32', 'AND: high when both are high.'], ['W7', 'wire', 0, 'U32 T+', 'Power.'], ['W8', 'wire', 0, 'L38 B-', 'Ground.'],
    ['W9', 'wire', 0, 'U7 L18', 'A to XOR.'], ['W10', 'wire', 0, 'U13 L19', 'B to XOR.'], ['W11', 'wire', 0, 'L18 L32', 'A to AND.'], ['W12', 'wire', 0, 'L19 L33', 'B to AND.'],
    ['R1', 'r', 1000, 'L20 L27', 'Sum output.'], ['D1', 'led', 'green', 'L27 L29', 'The ones digit.'], ['W13', 'wire', 0, 'L29 B-', 'To −.'],
    ['R2', 'r', 1000, 'L34 L43', 'Carry output.'], ['D2', 'led', 'red', 'L43 L45', 'The twos digit.'], ['W14', 'wire', 0, 'L45 B-', 'Flip the switches and read the answer in binary.']],
  how: ['There are only four sums to learn: 0+0=0, 0+1=1, 1+0=1 and 1+1=2, which is 10 in binary. The ones digit is 1 when the inputs differ, which is XOR. The carry is 1 when both are 1, which is AND.', 'Chain 64 of these, each passing its carry along, and you have the adder at the centre of a modern processor.'],
  tries: [['0 + 1', { par: ['S1', 'pos', 0, 'S2', 'pos', 1] }], ['1 + 1', { par: ['S1', 'pos', 1, 'S2', 'pos', 1] }], ['0 + 0', { par: ['S1', 'pos', 0, 'S2', 'pos', 0] }]], probes: ['L20', 'L34'], span: .1 },

{ id: 'counter', ch: 3, title: 'Press counter', blurb: 'Counts your presses, and catches a switch lying.',
  parts: [B9, JP, JN,
    ['U1', 'cd4026', 'CD4026', '@f14', 'Counts pulses and works out which segments to light.'], ['W1', 'wire', 0, 'U14 T+', 'Pin 16, power.'], ['W2', 'wire', 0, 'L21 B-', 'Pin 8, ground.'], ['W3', 'wire', 0, 'L15 B-', 'Pin 2, hold. Low lets it count.'], ['W4', 'wire', 0, 'L16 B+', 'Pin 3, show. High turns the digit on.'],
    ['DS1', 'seg7', 'red', '@g30', 'Eight LEDs in one block, sharing one − connection.'], ['W5', 'wire', 0, 'L32 B-', 'The shared − pin.'],
    ['WA', 'wire', 0, 'U20 U33', 'Segment a.'], ['WB', 'wire', 0, 'U18 U34', 'Segment b.'], ['WC', 'wire', 0, 'U17 L33', 'Segment c.'], ['WD', 'wire', 0, 'U21 L31', 'Segment d.'], ['WE', 'wire', 0, 'U19 L30', 'Segment e.'], ['WF', 'wire', 0, 'L19 U31', 'Segment f.'], ['WG', 'wire', 0, 'L20 U30', 'Segment g.'],
    ['SW2', 'btn', undefined, '@e24', { key: '2' }, 'Reset to zero.'], ['W6', 'wire', 0, 'U26 T+', '+ to the reset button.'], ['W7', 'wire', 0, 'U24 U15', 'To pin 15.'], ['R2', 'r', 10000, 'U15 T-', 'Keeps reset low until you press.'],
    ['SW1', 'btn', undefined, '@e7', { key: '1' }, 'The count button.'], ['W8', 'wire', 0, 'U7 T+', '+ to the button.'], ['W9', 'wire', 0, 'L9 L14', 'To the clock, pin 1.'], ['R1', 'r', 10000, 'L9 B-', 'Keeps the clock low until you press. Now press it a few times.']],
  how: ['It miscounts! One press often adds two, three or more. The metal contacts of a real switch bounce for a few milliseconds, and the counter is fast enough to see every bounce. The kit’s buttons do it too.', 'The cure is a 1 µF capacitor from column 9 to −. It charges at the first touch and takes about 10 ms to drain, which is longer than any bounce.'],
  tries: [['Press the button and watch it skip.', { press: 'SW1' }], ['Add the 1 µF capacitor. Now each press counts once.', { add: ['C1', 'cap', 1e-6, 'L9 B-'] }], ['Reset.', { press: 'SW2' }]], probes: ['L14', 'L18'], span: .01 },

{ id: 'clap', ch: 3, title: 'Clap switch', blurb: 'Clap once for on, again for off.',
  parts: [B9, JP, JN,
    ['MIC1', 'mic', undefined, '@c7', 'An electret microphone. Sound changes the current it draws.'], ['W1', 'wire', 0, 'U8 T-', 'Mic −.'], ['R1', 'r', 10000, 'T+ U7', 'Powers the mic and turns its current into a voltage.'],
    ['C1', 'cap', 1e-7, 'U7 U12', 'Passes the sound and blocks the steady voltage.'],
    ['Q1', 'bjt', '2N3904', '@c11', 'Amplifies the clap.'], ['W2', 'wire', 0, 'U11 T-', 'Emitter to −.'], ['R3', 'r', 4700, 'T+ U13', 'Collector load.'], ['R2', 'r', 1000000, 'U13 U12', 'From collector to base. It settles the transistor half on.'],
    ['C2', 'cap', 1e-7, 'U13 U17', 'On to the next stage.'], ['R4', 'r', 100000, 'U17 T-', 'Keeps the second transistor off in the quiet.'],
    ['Q2', 'bjt', '2N3904', '@c16', 'Only a loud sound turns this on.'], ['W3', 'wire', 0, 'U16 T-', 'Emitter to −.'], ['R5', 'r', 10000, 'T+ U18', 'Collector pull-up.'],
    ['U1', 'ne555', '555', '@f24', 'Turns the messy burst of a clap into one clean pulse.'], ['W4', 'wire', 0, 'U24 T+', 'Power.'], ['W5', 'wire', 0, 'L24 B-', 'Ground.'], ['W6', 'wire', 0, 'L27 B+', 'Reset, held high.'], ['W7', 'wire', 0, 'U18 L25', 'The clap triggers pin 2.'], ['W8', 'wire', 0, 'U25 U26', 'Pins 6 and 7 together: one-shot mode.'], ['R6', 'r', 47000, 'T+ U25', 'Pulse length.'], ['C3', 'ecap', 4.7e-6, 'U26 T-', 'About a quarter of a second.'],
    ['U2', 'cd4013', 'CD4013', '@f36', 'A flip-flop. It swaps state on each pulse.'], ['W9', 'wire', 0, 'U36 T+', 'Power.'], ['W10', 'wire', 0, 'L42 B-', 'Ground.'], ['W11', 'wire', 0, 'L26 L38', 'The pulse into the clock.'], ['W12', 'wire', 0, 'L37 L40', 'Inverted output back to data. That is what makes it toggle.'], ['W13', 'wire', 0, 'L39 B-', 'Reset off.'], ['W14', 'wire', 0, 'L41 B-', 'Set off.'],
    ['R7', 'r', 470, 'L36 L46', 'From the output.'], ['D1', 'led', 'white', 'L46 L48', 'The light.'], ['W15', 'wire', 0, 'L48 B-', 'Now clap. Click the microphone, or use a real one from the inspector.']],
  how: ['A clap is not one event but a ragged 50 ms burst. If it went straight to the flip-flop it would toggle dozens of times and end up anywhere. The 555 fires at the first spike and ignores the rest.', 'Then the flip-flop copies its own opposite. D is wired to the inverted output, so every pulse stores the reverse of what was there.'],
  tries: [['Clap.', { press: 'MIC1' }], ['Clap again.', { press: 'MIC1' }], ['Put channel 1 on Q1’s collector to see the raw clap.', { probe: [0, 'U13'] }]], probes: ['U18', 'L26'], span: .5 },

{ id: 'sine', ch: 4, title: 'Pure tone', blurb: 'One transistor, three capacitors, a smooth sine wave.',
  parts: [B9,
    ['Q1', 'bjt', '2N3904', '@c18', 'The amplifier.'], ['R1', 'r', 120000, 'T+ U19', 'Bias, top.'], ['R2', 'r', 18000, 'U19 T-', 'Bias, bottom. Together they hold the base at about 1.1 V.'], ['R3', 'r', 470, 'U18 T-', 'Steadies the operating point.'], ['C4', 'ecap', 1e-4, 'U18 T-', 'Lets the signal bypass that resistor, for full gain.'], ['R4', 'r', 4700, 'T+ U20', 'Collector load.'],
    ['C1', 'cap', 2.2e-8, 'U20 U24', 'First shift stage…'], ['R5', 'r', 10000, 'U24 T-', '…with its resistor.'], ['C2', 'cap', 2.2e-8, 'U24 U27', 'Second stage…'], ['R6', 'r', 10000, 'U27 T-', '…and resistor.'], ['C3', 'cap', 2.2e-8, 'U27 U30', 'Third stage. The base bias acts as its resistor.'], ['W1', 'wire', 0, 'U30 U19', 'Back to the base. Watch the scope as it builds up.'],
    ['BZ1', 'piezo', undefined, '@a35', 'A piezo disc hardly loads the circuit.'], ['W2', 'wire', 0, 'U20 U35', 'Signal to the disc.'], ['W3', 'wire', 0, 'U38 T-', 'And back to −.']],
  how: ['The transistor turns the signal upside down, which is half a turn or 180°. Each capacitor and resistor pair shifts it a little more. At exactly one frequency the three pairs add up to another 180°, and the signal arrives back in step with itself.', 'It starts from nothing: the jolt of switching on contains every frequency, and only this one is reinforced. It grows until the transistor runs out of voltage, which is why the peaks are slightly squashed.'],
  tries: [['Look at the spectrum on the scope: one tall spike with small harmonics.', { view: 'spectrum' }], ['10 nF capacitors raise the pitch.', { val: ['C1', 1e-8, 'C2', 1e-8, 'C3', 1e-8] }], ['Cut the gain with a 1 kΩ load. Now each trip round the loop loses more than it gains, and the tone dies.', { val: ['R4', 1000] }]], probes: ['U20', 'U19'], span: .02 },

{ id: 'waves', ch: 4, title: 'Wave generator', blurb: 'Build your own bench instrument: triangle and square.',
  parts: [B9, JN,
    ['R1', 'r', 10000, 'T+ U10', 'Splits the battery in half…'], ['R2', 'r', 10000, 'U10 T-', '…to give a 4.5 V midpoint.'], ['C1', 'ecap', 1e-5, 'U10 T-', 'Holds the midpoint steady.'],
    ['U1', 'opamp', 'LM358', '@f20', 'Two op-amps. A will be a snap-action switch, B will draw ramps.'], ['W1', 'wire', 0, 'U20 T+', 'Pin 8, power.'], ['W2', 'wire', 0, 'L23 B-', 'Pin 4, ground.'], ['W3', 'wire', 0, 'U10 L21', 'Midpoint to A’s − input.'], ['W4', 'wire', 0, 'U10 U23', 'Midpoint to B’s + input.'],
    ['R3', 'r', 22000, 'L20 L22', 'A’s output back to its own + input. Positive feedback makes it snap.'], ['R4', 'r', 10000, 'L22 L27', 'The triangle also feeds that input…'], ['W5', 'wire', 0, 'L27 U21', '…from B’s output.'],
    ['C2', 'cap', 4.7e-8, 'U21 U22', 'Across B. This makes it an integrator.'],
    ['P1', 'pot', 100000, '@a27', { pos: .7 }, 'Frequency.'], ['R5', 'r', 2200, 'U29 U34', 'Minimum resistance.'], ['W6', 'wire', 0, 'L20 U34', 'The square wave drives the ramp.'], ['W7', 'wire', 0, 'U28 U22', 'Wiper to B’s − input.'],
    ['S1', 'sw', undefined, '@c39', { pos: 0 }, 'Choose which wave to hear.'], ['W8', 'wire', 0, 'L27 U39', 'Triangle on the left.'], ['W9', 'wire', 0, 'U34 U41', 'Square on the right.'],
    ['BZ1', 'piezo', undefined, '@a45', 'To listen.'], ['W10', 'wire', 0, 'U40 U45', 'From the switch.'], ['W11', 'wire', 0, 'U48 T-', 'Back to −.']],
  how: ['An integrator adds up its input over time. Feed it a steady voltage and its output climbs in a straight line. Reverse the input and the line comes back down.', 'Op-amp A watches the line. When it gets high enough A flips and reverses the ramp, and when it gets low enough A flips back. One gives you a perfect triangle, the other a square, locked together.'],
  tries: [['Listen to the square wave. Same note, much brighter, because it is full of harmonics.', { par: ['S1', 'pos', 1] }], ['Back to the triangle.', { par: ['S1', 'pos', 0] }], ['Turn the frequency up until the LM358 cannot keep up and the square’s sides start to lean.', { par: ['P1', 'pos', 1] }]], probes: ['L27', 'L20'], span: .01 },

{ id: 'amp', ch: 4, title: 'Audio amplifier', blurb: 'Plug in some music and fill the room.',
  parts: [B9, JN,
    ['P1', 'pot', 10000, '@a12', { pos: .35, log: 1 }, 'Volume.'], ['IN1', 'jack', undefined, 'U14 T-', { src: 'tune', level: 1, play: 1 }, 'The music, about a third of a volt.'], ['W1', 'wire', 0, 'U12 T-', 'Bottom of the volume control.'],
    ['U1', 'lm386', 'LM386', '@f22', 'A complete audio amplifier.'], ['W2', 'wire', 0, 'U13 L24', 'Volume wiper to the + input, pin 3.'], ['W3', 'wire', 0, 'L23 B-', 'The − input to ground.'], ['W4', 'wire', 0, 'L25 B-', 'Pin 4, ground.'], ['W5', 'wire', 0, 'U24 T+', 'Pin 6, power.'],
    ['C2', 'ecap', 1e-4, 'T+ T-', 'A reservoir across the supply. Loud notes take gulps of current.'], ['C1', 'ecap', 2.2e-4, 'U25 U29', '+ to the output. The output rests at 4.5 V, and this keeps that away from the speaker.'], ['LS1', 'spk', 8, 'U29 T-', 'Turn up the volume.']],
  how: ['The music player gives a third of a volt at almost no current. The LM386 multiplies the voltage by 20 and can push hundreds of milliamps, which is what it takes to move a speaker cone.', 'Turn it up too far and the output hits the supply rails. The scope shows the wave tops sliced flat. That is clipping, and you will hear it as harshness.'],
  tries: [['Too loud on purpose: watch the tops flatten.', { par: ['P1', 'pos', .9] }], ['Add 10 µF from pin 1 to pin 8 for a gain of 200.', { add: ['C3', 'ecap', 1e-5, 'L22 U22'] }], ['Play drums.', { par: ['IN1', 'src', 'drums'] }], ['Swap the coupling capacitor for 10 µF and the bass vanishes.', { val: ['C1', 1e-5] }]], probes: ['U25', 'U13'], span: .02 },

{ id: 'fuzz', ch: 4, title: 'Fuzz pedal', blurb: 'The two-transistor sound of 1966, with a built-in amp.',
  parts: [B9, JN,
    ['IN1', 'jack', undefined, 'U6 T-', { src: 'guitar', level: 1, play: 1 }, 'A guitar pickup: a tenth of a volt.'], ['C1', 'ecap', 2.2e-6, 'U10 U6', '+ to the transistor side.'],
    ['Q1', 'bjt', '2N3904', '@c9', 'First gain stage.'], ['W1', 'wire', 0, 'U9 T-', 'Emitter to −.'], ['R1', 'r', 33000, 'T+ U11', 'Q1’s load.'],
    ['Q2', 'bjt', '2N3904', '@c16', 'Second stage, joined directly.'], ['W2', 'wire', 0, 'U11 U17', 'Q1’s collector drives Q2’s base.'], ['R2', 'r', 100000, 'U16 U10', 'Feedback that sets both transistors’ resting points.'],
    ['P1', 'pot', 1000, '@a21', { pos: .85 }, 'Fuzz.'], ['W3', 'wire', 0, 'U16 U23', 'Q2’s emitter to the pot.'], ['W4', 'wire', 0, 'U21 T-', 'Pot to −.'], ['C2', 'ecap', 2.2e-5, 'U22 U26', 'The further up the wiper, the more gain.'], ['W11', 'wire', 0, 'U26 T-', 'Capacitor to −.'],
    ['R3', 'r', 8200, 'U18 U28', 'Q2’s load…'], ['R4', 'r', 470, 'T+ U28', '…split, so we take only a small part of a very big signal.'], ['C3', 'cap', 1e-7, 'U28 U31', 'Output coupling.'],
    ['P2', 'pot', 100000, '@a34', { pos: .3, log: 1 }, 'Volume.'], ['W5', 'wire', 0, 'U31 U36', 'Signal to the top of the pot.'], ['W6', 'wire', 0, 'U34 T-', 'Bottom to −.'],
    ['U1', 'lm386', 'LM386', '@f42', 'Speaker amplifier.'], ['W7', 'wire', 0, 'U35 L44', 'Volume wiper to the + input.'], ['W8', 'wire', 0, 'L43 B-', '− input to ground.'], ['W9', 'wire', 0, 'L45 B-', 'Ground.'], ['W10', 'wire', 0, 'U44 T+', 'Power.'], ['C4', 'ecap', 2.2e-4, 'U45 U49', '+ to the output.'], ['LS1', 'spk', 8, 'U49 T-', 'Crank it.']],
  how: ['Two high-gain stages push the guitar far past what the supply allows, so the smooth string vibration is crushed into a rough square. All those sharp corners are extra harmonics, and that is the fuzz.', 'The original used germanium transistors that drifted with temperature. This silicon version is steadier and a little brighter.'],
  tries: [['Clean it up: fuzz to zero.', { par: ['P1', 'pos', 0] }], ['Full fuzz.', { par: ['P1', 'pos', 1] }], ['Feed it drums instead.', { par: ['IN1', 'src', 'drums'] }]], probes: ['U18', 'U6'], span: .02 },

{ id: 'drone', ch: 4, title: 'Drone synth', blurb: 'Four oscillators, four knobs, one glorious racket.',
  parts: [B9, JN,
    ['U1', 'cd40106', 'CD40106', '@f20', 'Six snap-action inverters. Four become oscillators.'], ['W1', 'wire', 0, 'U20 T+', 'Pin 14, power.'], ['W2', 'wire', 0, 'L26 B-', 'Pin 7, ground.'], ['W3', 'wire', 0, 'L24 B-', 'Unused input, tied down.'], ['W4', 'wire', 0, 'U21 T-', 'Unused input, tied down.'],
    ['P1', 'pot', 100000, '@j29', { pos: .02 }, 'Voice 1.'], ['W5', 'wire', 0, 'L21 L31', 'Output to the pot…'], ['W6', 'wire', 0, 'L30 L20', '…and back to its own input.'], ['C1', 'cap', 1e-7, 'L20 B-', 'Voice 1 timing.'],
    ['P2', 'pot', 100000, '@j35', { pos: .396 }, 'Voice 2.'], ['W7', 'wire', 0, 'L23 L37', 'Output to the pot…'], ['W8', 'wire', 0, 'L36 L22', '…and back.'], ['C2', 'cap', 1e-7, 'L22 B-', 'Voice 2 timing.'],
    ['P3', 'pot', 100000, '@a29', { pos: .5265 }, 'Voice 3.'], ['W9', 'wire', 0, 'U26 U31', 'Output to the pot…'], ['W10', 'wire', 0, 'U30 U25', '…and back.'], ['C3', 'cap', 1e-7, 'U25 T-', 'Voice 3 timing.'],
    ['P4', 'pot', 100000, '@a35', { pos: .521 }, 'Voice 4, tuned very close to voice 3.'], ['W11', 'wire', 0, 'U24 U37', 'Output to the pot…'], ['W12', 'wire', 0, 'U36 U23', '…and back.'], ['C4', 'cap', 1e-7, 'U23 T-', 'Voice 4 timing.'],
    ['RA', 'r', 100000, 'L31 L43', 'The four outputs meet through resistors…'], ['RB', 'r', 100000, 'L37 L43', '…so they mix…'], ['RC', 'r', 100000, 'U31 U43', '…without fighting…'], ['RD', 'r', 100000, 'U37 U43', '…each other.'], ['W13', 'wire', 0, 'L43 U43', 'All four together.'],
    ['P5', 'pot', 1000, '@a46', { pos: .3 }, 'Volume.'], ['W14', 'wire', 0, 'U43 U48', 'Mix to the pot.'], ['W15', 'wire', 0, 'U46 T-', 'Pot to −.'],
    ['U2', 'lm386', 'LM386', '@f51', 'Speaker amplifier.'], ['W16', 'wire', 0, 'U47 L53', 'Wiper to the + input.'], ['W17', 'wire', 0, 'L52 B-', '− input to ground.'], ['W18', 'wire', 0, 'L54 B-', 'Ground.'], ['W19', 'wire', 0, 'U53 T+', 'Power.'], ['C5', 'ecap', 2.2e-4, 'U54 U58', '+ to the output.'], ['LS1', 'spk', 8, 'U58 T-', 'Now play it.']],
  how: ['A Schmitt inverter flips when its input climbs past about 60% of the supply, and flips back below about 37%. Feed its output to its own input through a resistor, with a capacitor to slow things down, and it can never settle.', 'Voices 3 and 4 are almost, but not quite, in tune. They drift in and out of step a few times a second, and you hear that as a slow throb called beating.'],
  tries: [['Detune voice 4 a little more. The throb speeds up.', { par: ['P4', 'pos', .54] }], ['Make voice 1 a helicopter.', { val: ['C1', 1e-6] }], ['Look at the mix on the scope.', { probe: [0, 'U43'] }]], probes: ['U43', 'U26'], span: .05 },

{ id: 'sequencer', ch: 4, title: 'Step sequencer', blurb: 'Eight knobs, eight notes, looping for ever.',
  parts: [['B1', 'bat', 9, 'T+3 T-3', '+ and − to the top rails.'], ['WN', 'wire', 0, 'T-5 B-5', '− to the bottom rail too. The bottom + rail will carry the notes, so leave it alone.'],
    ['U1', 'ne555', '555', '@f2', 'The clock. It sets the tempo.'], ['W1', 'wire', 0, 'U2 T+', 'Power.'], ['W2', 'wire', 0, 'L2 B-', 'Ground.'], ['W3', 'wire', 0, 'L5 T+', 'Reset, held high.'], ['W4', 'wire', 0, 'L3 U4', 'Pins 2 and 6.'], ['R1', 'r', 1000, 'T+ U3', 'Charging resistor.'], ['R2', 'r', 10000, 'U3 U8', 'Fastest tempo limit.'],
    ['P0', 'pot', 100000, '@j8', { pos: .72 }, 'Tempo.'], ['W5', 'wire', 0, 'U8 L10', 'Into the pot.'], ['W6', 'wire', 0, 'L9 L3', 'Wiper to the timing pins.'], ['C1', 'ecap', 4.7e-6, 'L3 B-', 'Clock timing.'],
    ['U2', 'cd4017', 'CD4017', '@f13', 'Steps through its outputs, one per beat.'], ['W7', 'wire', 0, 'U13 T+', 'Power.'], ['W8', 'wire', 0, 'L20 B-', 'Ground.'], ['W9', 'wire', 0, 'U16 T-', 'Hold off.'], ['W10', 'wire', 0, 'L4 U15', 'Clock in.'], ['W11', 'wire', 0, 'U20 U14', 'Output 8 to reset, so the pattern is eight steps long.'],
    ...[['L15', .85], ['L14', .6], ['L16', .72], ['L19', .3], ['U19', .85], ['L13', .5], ['L17', .72], ['L18', .92]].flatMap(([q, pos], i) => { const c = 23 + 4 * i; return [['P' + (i + 1), 'pot', 100000, '@a' + c, { pos }, `Pitch of step ${i + 1}.`], ['WQ' + (i + 1), 'wire', 0, `${q} U${c + 2}`, `Counter output ${i} powers this step.`], ['D' + (i + 1), 'led', ['red', 'orange', 'yellow', 'green'][i % 4], `U${c + 1} L${c + 1}`, 'Shows the step, and stops it leaking into the others.'], ['WB' + (i + 1), 'wire', 0, `L${c + 1} B+`, 'On to the note rail.']]; }),
    ['U3', 'ne555', '555', '@f57', 'The voice.'], ['W12', 'wire', 0, 'U57 T+', 'Power.'], ['W13', 'wire', 0, 'L57 B-', 'Ground.'], ['W14', 'wire', 0, 'L60 T+', 'Reset, held high.'], ['W15', 'wire', 0, 'L58 U59', 'Pins 2 and 6.'],
    ['R3', 'r', 1000, 'B+ L55', 'The note rail feeds the voice.'], ['W16', 'wire', 0, 'L55 U58', 'Into pin 7.'], ['R4', 'r', 10000, 'U58 U59', 'Discharge resistor.'], ['C2', 'cap', 4.7e-8, 'L58 B-', 'Voice timing.'],
    ['C3', 'ecap', 1e-5, 'L59 L62', '+ to the output.'], ['LS1', 'spk', 8, 'L62 B-', 'Now write a tune.']],
  how: ['The clock pushes the counter along one step at a time. Only the active step has power, so only its knob feeds current to the voice, and that current decides how fast the voice’s capacitor charges.', 'This layout, a counter scanning a row of knobs, was the heart of the big modular synthesizers. The diodes matter: without them every knob would be joined to every other, and the notes would blur together.'],
  tries: [['Double the tempo.', { par: ['P0', 'pos', .92] }], ['Drop the bass: a 100 nF capacitor on the voice.', { val: ['C2', 1e-7] }], ['Randomise the tune.', { random: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'] }]], probes: ['L59', 'L4'], span: .02 },

{ id: 'joule', ch: 5, title: 'Joule thief', blurb: 'Squeeze light out of a battery that is too weak to give any.',
  parts: [['B1', 'bat', 1.5, 'T+3 T-3', 'One cell. A white LED needs about 3 V, so this should be impossible.'], JP,
    ['T1', 'xfmr', 4.7e-3, '@e14', 'Two windings on one core.'], ['W1', 'wire', 0, 'U14 T+', 'Winding A starts at +.'], ['W2', 'wire', 0, 'L16 B+', 'Winding B is connected the other way round, so its end is at +.'],
    ['Q1', 'bjt', '2N3904', '@c20', 'The switch.'], ['W3', 'wire', 0, 'U16 U22', 'Winding A to the collector.'], ['W4', 'wire', 0, 'U20 T-', 'Emitter to −.'], ['R1', 'r', 2200, 'L14 L21', 'Winding B to the base…'], ['W5', 'wire', 0, 'L21 U21', '…across the gap.'],
    ['D1', 'led', 'white', 'U22 U26', 'Long leg to the collector.'], ['W6', 'wire', 0, 'U26 T-', 'And it lights.']],
  how: ['The transistor turns on and current builds up in winding A, storing energy in the core’s magnetic field. Winding B feeds back and holds the transistor hard on, until the base can no longer support the rising current.', 'Then it switches off. An inductor will not let its current stop dead, so the voltage leaps until it finds a way out, and the only way is through the LED. The scope shows it jumping past 3 V from a 1.5 V cell, about two thousand times a second.'],
  tries: [['Look at the collector voltage against the battery’s 1.5 V.'], ['Take the LED out and see how high the kick goes with nowhere to go.', { remove: 'D1' }], ['Slow it down 100 times and watch the current build and dump.', { speed: .01 }]], probes: ['U22', 'U21'], span: .005 },

{ id: 'motor', ch: 5, title: 'Motor speed control', blurb: 'Full power, but only some of the time.',
  parts: [['B1', 'bat', 6, 'T+3 T-3', 'Four AA cells. A motor needs more current than a 9 V battery likes to give.'], JP, JN,
    ['U1', 'ne555', '555', '@f10', 'Makes the pulses.'], ['W1', 'wire', 0, 'U10 T+', 'Power.'], ['W2', 'wire', 0, 'L10 B-', 'Ground.'], ['W3', 'wire', 0, 'L13 B+', 'Reset, held high.'], ['W4', 'wire', 0, 'L11 U12', 'Pins 2 and 6.'], ['C1', 'cap', 2.2e-9, 'L11 B-', 'About four thousand pulses a second.'],
    ['P1', 'pot', 100000, '@a20', { pos: .6 }, 'Speed.'], ['W5', 'wire', 0, 'L12 U16', 'The output charges and discharges its own capacitor.'], ['D1', 'd', '1N4148', 'U16 U20', 'Charging goes this way…'], ['D2', 'd', '1N4148', 'U22 U16', '…discharging goes that way. So the two times are set separately.'], ['W6', 'wire', 0, 'U21 U12', 'Wiper to the timing pins.'],
    ['Q1', 'fet', 'IRLZ44N', '@h30', 'A power MOSFET that switches amps. Pins: gate, drain, source.'], ['R1', 'r', 100, 'L12 L30', 'Output to the gate.'], ['W7', 'wire', 0, 'L32 B-', 'Source to −.'],
    ['D3', 'd', '1N5819', 'L31 B+', 'Band to +. When the MOSFET switches off, the motor’s coil kicks. This gives the kick somewhere safe to go.'], ['M1', 'motor', undefined, 'T+ L31', 'Between + and the drain. Turn the knob.']],
  how: ['A resistor would slow the motor too, but it would waste power as heat and leave the motor weak. Instead the MOSFET is always fully on or fully off, thousands of times a second, so it hardly warms up.', 'The motor is too heavy to follow individual pulses. It responds to the average, which is the fraction of time the switch is on. This is pulse-width modulation, and it runs everything from drones to electric cars.'],
  tries: [['A quarter speed.', { par: ['P1', 'pos', .25] }], ['Flat out.', { par: ['P1', 'pos', .98] }], ['Remove the flyback diode D3 and see the spikes on channel 1.', { remove: 'D3' }]], probes: ['L31', 'L12'], span: .001 },

{ id: 'alarm', ch: 5, title: 'Trip-wire alarm', blurb: 'Cut the wire and it screams. Fixing the wire does not help.',
  parts: [B9,
    ['BZ1', 'abuz', undefined, '@a10', 'A buzzer with its own oscillator.'], ['W1', 'wire', 0, 'U10 T+', 'Buzzer +.'],
    ['Q1', 'bjt', '2N3906', '@c18', 'PNP. The top half of the latch.'], ['W2', 'wire', 0, 'U13 U18', 'Buzzer − to its emitter.'], ['Q2', 'bjt', '2N3904', '@c24', 'NPN. The bottom half.'], ['W3', 'wire', 0, 'U24 T-', 'Emitter to −.'],
    ['W4', 'wire', 0, 'U20 U25', 'Q1 turns Q2 on…'], ['W5', 'wire', 0, 'U26 U19', '…and Q2 turns Q1 on. Once started they hold each other.'], ['R3', 'r', 10000, 'U18 U19', 'Soaks up leakage so it does not start by itself.'], ['R2', 'r', 10000, 'U25 T-', 'The same for Q2.'],
    ['TRIP', 'wire', 0, 'U31 T-', { trip: 1 }, 'The trip wire. While it is in place it holds the trigger at zero.'], ['R1', 'r', 22000, 'T+ U31', 'Wants to trigger the alarm.'], ['R4', 'r', 10000, 'U31 U25', 'Into the latch.'],
    ['SW1', 'btn', undefined, '@e36', 'Silence button.'], ['W6', 'wire', 0, 'U18 U36', 'Across the latch.'], ['W7', 'wire', 0, 'U38 T-', 'Shorting the latch starves it, so it lets go.']],
  how: ['The two transistors form a loop. Each supplies the other’s base current, so once either one conducts they lock on together. This pair behaves like a thyristor, the part used in crowbars, dimmers and motor drives.', 'Putting the wire back only removes the trigger, not the current already circulating in the loop. The latch forgets only when its supply is taken away, which is what the button does.'],
  tries: [['Cut the trip wire.', { remove: 'TRIP' }], ['Put it back. Still screaming.', { restore: 'TRIP' }], ['Press silence.', { press: 'SW1' }]], probes: ['U25', 'U18'], span: 1 },

{ id: 'instrument', ch: 6, title: 'Programmable instrument', blurb: 'A chip that does whatever you type.',
  parts: [['B1', 'bat', 4.5, 'T+3 T-3', 'Three AA cells. This chip dies above 6 V.'], JN,
    ['U1', 'mcu', 'ATtiny85', '@f16', { code: `// Light plays a pentatonic scale
int scale[] = {131, 147, 165, 196, 220, 262, 294, 330, 392, 440, 523};
int last = -1;

void setup() {
  pinMode(0, OUTPUT);   // speaker
  pinMode(1, OUTPUT);   // LED
}

void loop() {
  int light = analogRead(A1);
  int note = map(light, 200, 1000, 0, 10);
  note = constrain(note, 0, 10);
  if (note != last) {
    tone(0, scale[note]);
    last = note;
  }
  digitalWrite(1, HIGH);
  delay(60);
  digitalWrite(1, LOW);
  delay(60);
}
` }, 'A whole computer: processor, memory and inputs, in eight pins.'], ['W1', 'wire', 0, 'U16 T+', 'Pin 8, power.'], ['W2', 'wire', 0, 'L19 B-', 'Pin 4, ground.'],
    ['LDR1', 'ldr', undefined, 'T+ U17', 'More light, higher voltage on input A1.'], ['R1', 'r', 10000, 'U17 T-', 'The other half of the divider.'],
    ['R2', 'r', 330, 'U18 U24', 'From output 1.'], ['D1', 'led', 'blue', 'U24 U26', 'Status light.'], ['W3', 'wire', 0, 'U26 T-', 'To −.'],
    ['W4', 'wire', 0, 'U19 L25', 'Output 0, the sound.'], ['C1', 'ecap', 1e-5, 'L25 L28', '+ to the chip.'], ['R3', 'r', 100, 'L28 L33', 'Protects the chip’s output.'], ['LS1', 'spk', 8, 'L33 B-', 'Now move the light, then open the code and change it.']],
  how: ['The 555 version could only slide between notes. Here the chip measures the light, decides which note of the scale is nearest, and plays exactly that. Musical judgement, in one line of code.', 'Select the chip to edit the program. It is ordinary Arduino code, and the same sketch will run on a real ATtiny85.'],
  tries: [['Lights down.', { room: .35 }], ['Lights up.', { room: .85 }], ['Open the chip’s code. Change the scale to 262, 294, 330, 349 and so on for a major scale.', { select: 'U1' }]], probes: ['U19', 'U17'], span: .02 },

{ id: 'dice', ch: 6, title: 'Electronic dice', blurb: 'Seven LEDs, one button, honest odds.',
  parts: [['B1', 'bat', 4.5, 'T+3 T-3', 'Three AA cells.'], JN,
    ['U1', 'mcu', 'ATtiny85', '@f14', { code: `// Pins: 0 = centre dot, 1 = two corners,
//       2 = other corners, 4 = middle sides, 3 = button
int face = 1;

void show(int n) {
  digitalWrite(0, n % 2);     // centre: 1 3 5
  digitalWrite(1, n > 1);     // corners: 2 and up
  digitalWrite(2, n > 3);     // other corners: 4 and up
  digitalWrite(4, n == 6);    // sides: 6 only
}

void setup() {
  pinMode(0, OUTPUT);
  pinMode(1, OUTPUT);
  pinMode(2, OUTPUT);
  pinMode(4, OUTPUT);
  pinMode(3, INPUT_PULLUP);
  show(6);
}

void loop() {
  if (digitalRead(3) == LOW) {
    randomSeed(micros());     // your timing is the randomness
    for (int i = 0; i < 14; i++) {
      face = random(1, 7);
      show(face);
      delay(40 + i * i * 2);  // slows down like a real roll
    }
    Serial.print("Rolled ");
    Serial.println(face);
  }
}
` }, 'The brain.'], ['W1', 'wire', 0, 'U14 T+', 'Power.'], ['W2', 'wire', 0, 'L17 B-', 'Ground.'],
    ['SW1', 'btn', undefined, '@e6', { key: '1' }, 'Roll.'], ['W3', 'wire', 0, 'L8 L15', 'Button to input 3.'], ['W4', 'wire', 0, 'L6 B-', 'Pressing pulls it low.'],
    ['D1', 'led', 'red', 'd26 d27', 'Top left corner.'], ['D2', 'led', 'red', 'd36 d37', 'Top right corner.'], ['D3', 'led', 'red', 'g26 g27', 'Lower left corner.'], ['D4', 'led', 'red', 'g36 g37', 'Lower right corner.'], ['D5', 'led', 'red', 'e31 e32', 'Centre.'], ['D6', 'led', 'red', 'c28 c29', 'Left side.'], ['D7', 'led', 'red', 'c34 c35', 'Right side.'],
    ['R1', 'r', 330, 'U16 U26', 'Output 1 to one corner.'], ['R4', 'r', 330, 'U16 L36', 'Output 1 to the opposite corner.'], ['R2', 'r', 330, 'U15 U36', 'Output 2 to the other pair.'], ['R3', 'r', 330, 'U15 L26', 'Output 2 to the other pair.'], ['R5', 'r', 330, 'U17 U31', 'Output 0 to the centre.'], ['R6', 'r', 330, 'L16 U28', 'Output 4 to the sides.'], ['R7', 'r', 330, 'L16 U34', 'Output 4 to the sides.'],
    ['W5', 'wire', 0, 'U27 T-', 'To −.'], ['W6', 'wire', 0, 'U37 T-', 'To −.'], ['W7', 'wire', 0, 'L27 B-', 'To −.'], ['W8', 'wire', 0, 'L37 B-', 'To −.'], ['W9', 'wire', 0, 'U32 T-', 'To −.'], ['W10', 'wire', 0, 'U29 T-', 'To −.'], ['W11', 'wire', 0, 'U35 T-', 'To −. Now press the button.']],
  how: ['A die has only seven dot positions, and they always light in pairs, apart from the centre one. So four outputs are enough for all six faces.', 'A computer cannot invent randomness. This one uses you: the exact microsecond you press the button picks the starting point.'],
  tries: [['Roll.', { press: 'SW1' }], ['Open the code and load the dice so it always lands on 6.', { select: 'U1' }]], probes: ['U16', 'U17'], span: 1 },
];

// Expand a lesson into placed parts plus one instruction per part
function buildLesson(L) {
  const spec = L.parts.map(a => { const [id, type, val, at] = a, par = a.find((x, i) => i > 3 && typeof x === 'object'), why = a.find((x, i) => i > 3 && typeof x === 'string'); return { id, type, val, par: par ? { ...par } : {}, why, at: at[0] === '@' ? footprint(type, at.slice(1)) || (() => { throw new Error(`${L.id} ${id}: does not fit at ${at}`); })() : at.split(' ') }; });
  try { return layout(spec); } catch (e) { throw new Error(`${L.id}: ${e.message}`); }
}

export { LESSONS, CHAPTERS, buildLesson };
