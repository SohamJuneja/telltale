# Telltale

Rubber feet for sticks, poles and chairs that show red when they are worn out.

**Try it: https://sohamjuneja.github.io/telltale/**

[![A stick tip wears down. The worn face goes from black to yellow to red.](media/wear.gif)](https://sohamjuneja.github.io/telltale/)

## The problem

Rubber feet wear out underneath, where nobody looks.

An NHS safety leaflet tells people to check the rubber end of a walking stick regularly. It says the end should have a tread like a car tyre, and that it can become dangerous if it is smooth. ([Wrightington, Wigan and Leigh NHS leaflet, PDF](https://www.wwl.nhs.uk/media/.leaflets/63bc1ca6d58f75.96351362.pdf))

The link between worn tips and falls is not proven. A post on the British Geriatrics Society site says there is no evidence yet that worn tips are linked to more falls. ([British Geriatrics Society](https://www.bgs.org.uk/comment/1240))

So Telltale makes one small claim. It makes wear easy to see. It does not claim to prevent falls.

## How it works

![A tip cut open. A red layer wraps the end of the stick. A yellow layer wraps the red one. Black rubber covers both.](media/cut.png)

The tip is black rubber with two hidden layers inside.

- **Black:** good.
- **Yellow:** 5.5 mm of rubber left. Change it soon.
- **Red:** 4.0 mm of rubber left. Change it now.

"Rubber left" is the shortest distance from the worn face to the stick.

The layers curve around the end of the stick. Every point on the outside of the red layer is 4 mm from the stick. So red shows at 4 mm, whatever angle the stick is used at.

## Flat or curved

A flat red layer is simpler. But people lean their sticks, so tips wear at a slant. A slanted cut reaches the edge of a flat layer too early, and good rubber gets thrown away.

![Two tips with the same wear at 14 degrees. The curved one still says Good. The flat one already says Change it now.](media/compare.png)

This is the rubber left when red first shows. The numbers come from `npm run report`, for a 19 mm stick.

| Walking angle | Flat layer | Curved layer |
|---:|---:|---:|
| 0° | 4.00 mm | 4.00 mm |
| 2° | 4.35 mm | 4.00 mm |
| 4° | 4.69 mm | 4.00 mm |
| 6° | 5.02 mm | 4.00 mm |
| 8° | 5.35 mm | 4.00 mm |
| 10° | 5.68 mm | 4.00 mm |
| 12° | 5.99 mm | 4.00 mm |
| 14° | 6.30 mm | 4.00 mm |
| 16° | 6.60 mm | 4.00 mm |
| 18° | 6.89 mm | 4.00 mm |
| 20° | 7.18 mm | 4.00 mm |

In the picture, the side of the flat tip is drawn black to keep it simple. A real full-width layer would also show as a coloured band on the side.

## Why it needs separate toolheads

The layers curve, so one printed layer often holds more than one colour. This is the count for a 19 mm tip in 0.2 mm layers:

| Colours in the layer | Layers |
|---|---:|
| One | 172 |
| Two | 8 |
| Three | 20 |
| **Total** | **200** |

That is at least 48 colour changes for one tip. A printer with one nozzle has to unload and reload soft filament each time. The Snapmaker U1 has a separate toolhead for each colour, so it swaps toolheads instead.

The file sliced in Snapmaker Orca agrees. It has the same 8 layers, the same 20 layers, and 48 toolhead changes.

![The 6 mm layer: red in the middle, a yellow ring, black outside. All solid.](media/layer.png)

This is the 6 mm layer, drawn from that sliced file.

## What is tested, and what is not

**Nothing has been printed.**

Tested in software:

- The three parts are closed solids. They do not overlap, and they add up to the whole tip.
- No red or yellow shows on the outside of a new tip.
- Red shows at 4.0 mm, within 0.1 mm, at every angle from 0 to 20 degrees.
- This holds for sticks of 12, 16, 19, 22 and 25 mm.
- The 3MF file from the website passes the same checks as the one made on a computer.

Tested in Snapmaker Orca 2.4.3, with the stock U1 0.20 mm profile and Generic TPU:

- The file loads with black, yellow and red on toolheads 1, 2 and 3.
- Our first version came out as a hollow grid, because that is the default infill. Worn rubber would have shown holes.
- The file now asks for solid rubber by itself. The new slice has no sparse infill anywhere in the tip.
- Orca estimates 2 h 44 min and 34 g of TPU for one 19 mm tip. That includes the prime tower.

Not tested:

- Printing with three soft filaments
- The bond between the colours
- Grip on any floor
- How fast the tip wears
- Fit on a real stick

The plan for the first week with a real printer is in [docs/TEST_PLAN.md](docs/TEST_PLAN.md).

## Run it yourself

You need Node 22.18 or newer.

```sh
git clone https://github.com/SohamJuneja/telltale.git
cd telltale
npm ci
npm run dev      # the website, on your computer
npm test         # all tests (needs Google Chrome)
npm run report   # part volumes, flat against curved, colours per layer
```

Make a 3MF file for a stick, a pole or a chair:

```sh
npm run export -- --preset hikingPole --out out/pole.3mf
```

The presets are `walkingStick` (19 mm), `hikingPole` (12 mm) and `chairLeg` (25 mm). They are starting sizes, not standards. Measure your own stick.

Check a sliced file. This fails if the tip is not solid:

```sh
npm run gcode -- path/to/file.gcode
```

`npm run media` makes the pictures again. It needs Google Chrome and ffmpeg.

## Prior art

Showing wear with a hidden layer is not a new idea.

- **Car tyres** have wear bars in the tread.
- **[US patent 11,292,197](https://patents.google.com/patent/US11292197B2/en)** (Hewlett-Packard) describes 3D print data with nested shells that act as a wear indicator.
- **[WearSense, part of FusionLab](https://github.com/sunnythedogstudent/fusionlab)** adds a three-stage wear patch to an existing model. It was also made for the Snapmaker U1.

What is different here: the layers follow the end of the stick. So the warning comes at the same rubber thickness at any walking angle.

## Safety

This is a prototype. It has not been printed, and its grip has not been tested. Do not walk on it. Do not use it in place of a shop-bought tip.

Check the rubber feet you already use. If they are smooth, change them.

## License

[MIT](LICENSE)
