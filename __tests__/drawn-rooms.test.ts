// A room drawn inside a space the walls make is a room of its own. Run with: npx tsx __tests__/drawn-rooms.test.ts
import { detectRooms, madeByWalls, shareInside, roomsAroundDrawn, pointClearOf, pointInPolygon, roomFromPolygon, roomIndexAt, labelIndexForRooms, sortRooms, shapeColour, nextRoomColour, ROOM_COLOURS, roomTextFit, ROOM_TEXT_MIN, ROOM_TEXT_MAX } from '../lib/rooms-from-walls'
import { reanchorLabels } from '../lib/room-follow'
import type { RoomLabel } from '../lib/rooms-from-walls'

let passed = 0, failed = 0
const check = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++
  else { failed++; console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want)) }
}
const near = (name: string, got: number, want: number, within: number) => check(`${name} (${got.toFixed(2)} ~ ${want})`, Math.abs(got - want) <= within, true)

const mpp = 0.01   // 100 plan pixels to the metre
type P = { x: number; y: number }
const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]
// a wall as a filled band
const wall = (x0: number, y0: number, x1: number, y1: number): P[][] => [rect(x0, y0, x1, y1)]
// a house 10m x 6m inside, walls 20 pixels thick
const house = [wall(80, 80, 1120, 100), wall(80, 700, 1120, 720), wall(80, 80, 100, 720), wall(1100, 80, 1120, 720)]

const whole = detectRooms(house, { mpp }).rooms
check('one space to start with', whole.length, 1)
near('its floor', whole[0].areaM2, 60, 0.5)

// ── a kitchen drawn over the left part ──
const kitchen = rect(100, 100, 500, 700)   // 4m x 6m
check('a part of a space is not a room the walls make', madeByWalls(kitchen, whole), false)
check('a drawing of the whole space is', madeByWalls(rect(100, 100, 1100, 700), whole), true)
check('a rough drawing round it (on the wall lines) is too', madeByWalls(rect(90, 90, 1110, 710), whole), true)
check('a drawing a little inside it is too', madeByWalls(rect(130, 130, 1070, 670), whole), true)
check('half of it is not', madeByWalls(rect(100, 100, 700, 700), whole), false)
check('a big drawing taking in a small walled room is not made of it', madeByWalls(rect(0, 0, 2400, 1400), whole), false)
near('share inside: all', shareInside(kitchen, whole[0].polygon), 1, 0.01)
near('share inside: half', shareInside(rect(500, 100, 1700, 700), whole[0].polygon), 0.5, 0.03)

const around = roomsAroundDrawn(house, whole, { mpp, cuts: [kitchen] })
check('what is left is one room', around.length, 1)
near('the rest of the floor', around[0].areaM2, 36, 0.5)
check('the rest does not hold the kitchen', pointInPolygon({ x: 300, y: 400 }, around[0].polygon), false)
check('no cuts, no change', roomsAroundDrawn(house, whole, { mpp, cuts: [] }), whole)

// drawn a little short of the walls: the thin slivers are not rooms, and are not joined into new ones
const short = roomsAroundDrawn(house, whole, { mpp, cuts: [rect(106, 106, 500, 694)] })
check('slivers beside it make no extra room', short.length, 1)
// a drawing that stops 60mm short of the walls: what is left is measured to its edge, without the strips beside the drawing
const rest = short[0]
near('the rest, floor', rest.areaM2, 36, 0.3)
near('the rest, length', rest.lengthM, 6, 0.05)
near('the rest, width', rest.widthM, 6, 0.05)
near('the rest, wall length', rest.perimeterM, 24, 0.3)
// a drawing that stops half a metre short leaves that floor in the rest
near('a real gap is floor left over', roomsAroundDrawn(house, whole, { mpp, cuts: [rect(150, 150, 500, 650)] })[0].areaM2, 60 - 17.5, 0.4)

// a middle piece splits the rest in two
const middle = roomsAroundDrawn(house, whole, { mpp, cuts: [rect(500, 100, 700, 700)] })
check('a strip across it leaves two rooms', middle.length, 2)

// the whole of the rest drawn as two rooms leaves nothing over
const both = roomsAroundDrawn(house, whole, { mpp, cuts: [kitchen, rect(500, 100, 1100, 700)] })
check('drawn right across, nothing is left over', both.length, 0)

// an island drawn in the middle of the floor keeps the space round it
const island = rect(400, 300, 700, 500)
const ringed = roomsAroundDrawn(house, whole, { mpp, cuts: [island] })
check('a room in the middle: one space round it', ringed.length, 1)
const kIsland = roomFromPolygon(island, mpp, 'g')!
check('a point in the middle room finds it, not the space round it', roomIndexAt([ringed[0], kIsland], { x: 550, y: 400 }), 1)
check('a point outside it finds the space', roomIndexAt([ringed[0], kIsland], { x: 200, y: 200 }), 0)

// a walled room standing inside a big drawn one stays
const twoRooms = [...house, wall(800, 100, 820, 700)]
const w2 = detectRooms(twoRooms, { mpp }).rooms
check('two walled rooms', w2.length, 2)
const bigDraw = rect(90, 90, 815, 710)
const kept = roomsAroundDrawn(twoRooms, w2, { mpp, cuts: [rect(100, 100, 400, 700), rect(815, 90, 1115, 710)] })
check('the room the second outline covers is not cut away', kept.length, 2)
check('a drawing over a whole walled room is that room', madeByWalls(bigDraw, w2), true)

// a small walled room with the outline drawn round the outside of its walls is still that room
const small = detectRooms([wall(80, 80, 320, 100), wall(80, 300, 320, 320), wall(80, 80, 100, 320), wall(300, 80, 320, 320)], { mpp }).rooms
const outside = rect(70, 70, 330, 330)
check('drawn round the outside, no scale: not matched by area alone', madeByWalls(outside, small), false)
check('drawn round the outside, with the scale: the same room', madeByWalls(outside, small, mpp), true)
check('the scale does not turn a part of a big space into it', madeByWalls(kitchen, whole, mpp), false)
check('nor a drawing a metre bigger than a small room', madeByWalls(rect(0, 0, 420, 420), small, mpp), false)

// ── names ──
const kRoom = roomFromPolygon(kitchen, mpp, 'k')!
const rooms = sortRooms([around[0], kRoom], mpp)
const labels: RoomLabel[] = [
  { id: 'rest', name: 'Living', x: 900, y: 400 } as RoomLabel,
  { id: 'kit', name: 'Kitchen', x: kRoom.labelAt.x, y: kRoom.labelAt.y } as RoomLabel,
]
const names = labelIndexForRooms(rooms, labels).map(i => labels[i]?.name ?? '')
check('each room keeps its own name', rooms.map((r, i) => `${r.drawnId ? 'drawn' : 'found'}:${names[i]}`).sort(), ['drawn:Kitchen', 'found:Living'])
const onlyKit = [labels[1]]
check('naming the drawn room leaves the space unnamed', labelIndexForRooms(rooms, onlyKit).map(i => onlyKit[i]?.name ?? '').filter(Boolean), ['Kitchen'])
check('the drawn room takes the name nearest its middle', (() => {
  const ls = [{ id: 'old', name: 'Old', x: 150, y: 150 } as RoomLabel, { id: 'new', name: 'New', x: kRoom.labelAt.x + 1, y: kRoom.labelAt.y } as RoomLabel]
  return ls[labelIndexForRooms([kRoom], ls)[0]].name
})(), 'New')

// a name moved off the new room goes into what is left
const clear = pointClearOf(whole[0].polygon, [kitchen])!
check('a clear point is in the space and out of the drawn room', [pointInPolygon(clear, whole[0].polygon), pointInPolygon(clear, kitchen)], [true, false])
check('nothing left, no point', pointClearOf(whole[0].polygon, [rect(0, 0, 1200, 800)]), null)

// the walls' change never carries a drawn room's name away
const drawnName = [{ id: 'kit', name: 'Kitchen', x: 300, y: 400 } as RoomLabel]
const moved = reanchorLabels(drawnName, whole, around, () => true)
check('a drawn room\'s name stays', moved, null)
check('without that it would be moved', !!reanchorLabels(drawnName, whole, around), true)

// ── the name in a room, at any zoom (100 plan pixels to the metre) ──
const big = rect(0, 0, 500, 400), tinyRoom = rect(0, 0, 120, 90), narrow = rect(0, 0, 100, 400)
const words = ['Bathroom', '5.4 m²']
check('a big room: the biggest writing', roomTextFit(words, big, 1)!.size, ROOM_TEXT_MAX)
check('zoomed out the writing gets smaller', roomTextFit(words, big, 0.15)!.size < ROOM_TEXT_MAX, true)
check('zoomed in it grows back', roomTextFit(words, tinyRoom, 0.5)!.size < roomTextFit(words, tinyRoom, 1.5)!.size, true)
check('a small room still has its name', [roomTextFit(words, tinyRoom, 0.3)!.size, roomTextFit(words, tinyRoom, 0.3)!.turned], [ROOM_TEXT_MIN, false])
const fits = roomTextFit(words, tinyRoom, 0.8)!
check('and it fits when there is room', [fits.size > ROOM_TEXT_MIN, fits.widthPx <= 96, fits.heightPx <= 72], [true, true, true])
check('a narrow deep room: written on its side', roomTextFit(words, narrow, 0.5)!.turned, true)
check('the same room zoomed right in: flat again', roomTextFit(words, narrow, 3)!.turned, false)
check('a speck on the screen has none', roomTextFit(words, tinyRoom, 0.05), null)
check('three lines need more height', roomTextFit([...words, '3.00 × 1.80 m'], tinyRoom, 0.6)!.size <= roomTextFit(words, tinyRoom, 0.6)!.size, true)

// ── colours ──
const none = [{ id: 'a' }, { id: 'b' }]
check('rooms saved before colours get different ones', [shapeColour(none, 'a'), shapeColour(none, 'b')], [ROOM_COLOURS[0].value, ROOM_COLOURS[1].value])
check('a new one takes a colour not in use', nextRoomColour(none), ROOM_COLOURS[2].value)
check('the first room', nextRoomColour([]), ROOM_COLOURS[0].value)
check('a chosen colour is kept', shapeColour([{ id: 'a', colour: '#ef4444' }], 'a'), '#ef4444')
check('rubbish is not used as a colour', shapeColour([{ id: 'a', colour: 'red" onload="x' }], 'a'), ROOM_COLOURS[0].value)
check('a freed colour is used again', nextRoomColour([{ id: 'b', colour: ROOM_COLOURS[1].value }]), ROOM_COLOURS[0].value)
check('more rooms than colours still get one', ROOM_COLOURS.some(c => c.value === nextRoomColour(ROOM_COLOURS.map((c, i) => ({ id: 's' + i, colour: c.value })))), true)

console.log(`${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
