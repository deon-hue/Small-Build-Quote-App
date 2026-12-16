// "What this covers" for each Back Office sub-phase, in plain words, so the AI quote can tell which sub-phase a piece of work belongs to
// (and which it does NOT). The company's own wording (the "What this covers (for the AI)" box in Phases & Tasks, stored in
// bo_sub_phases.ai_hint) always wins; these are the starting suggestions for the built-in sub-phases. Keyed by canonical id.

const HINTS: Record<string, string> = {
  // External walls (calculators)
  'ew-cav-partial': 'new external cavity wall: facing brick or block outer leaf, cavity with partial-fill rigid insulation, block inner leaf, DPC to wall plate',
  'ew-cav-full': 'new external cavity wall with full-fill mineral wool in the cavity, brick or block outer leaf, block inner leaf',
  'ew-blockwork-100': 'single-leaf 100mm concrete blockwork wall (not a cavity wall)',
  'ew-blockwork-215': 'single-leaf 215mm concrete block wall laid flat (not a cavity wall)',
  'ew-garden-room-timber': 'timber-frame garden room wall',
  'ew-dwarf-wall': 'dwarf / load-bearing wall below floor level',
  'ew-sleeper-wall': 'sleeper wall under a block-and-beam floor',
  'ew-parapet-wall': 'parapet wall at roof edge',
  'ew-solid-brick': 'solid brick external wall, 225mm thick',
  'ew-solid-brick-victorian': 'old-fashioned solid brick wall as on a Victorian house, one, one and a half or two bricks thick with no cavity, laid in lime or cement mortar (not a cavity wall)',
  'ew-timber-frame-brick': "an external timber frame wall with a brick outer leaf (a timber frame extension or new house): half-brick facing brickwork with a cavity and ties, the timber stud frame with insulation between the studs, a vapour control layer and plasterboard inside, with steel lintels, cavity trays and cavity barriers over the openings. Use it for a timber frame wall faced in brick; not a cavity wall of brick and block, not a timber garden room clad in timber, not a solid brick wall",
  'ew-single-skin-brick-piers': 'single skin half-brick wall (102mm) built with brick piers, as a single skin garage, outbuilding, store, or a garden or boundary wall, not insulated and not a cavity wall',
  'ew-timber-frame': 'timber-frame external wall',
  // Foundations
  'fnd-strip': 'strip foundation: a trench dug and part-filled with concrete, with solid blockwork built up from it to the DPC. Not a raft, pad or piled foundation',
  'fnd-trench-fill': 'trench fill foundation: a trench dug and filled with concrete up to about 150mm below ground, with a short wall up to the DPC. Not a traditional strip, raft, pad or piled foundation',
  'fnd-raft': 'raft foundation: one reinforced concrete slab under the whole building on hardcore, with a membrane and edge insulation. Not a strip, trench fill, pad or piled foundation',
  'fnd-pad': 'pad foundations: separate blocks of concrete in their own pits, usually under columns or steel posts, counted by number. Not a continuous strip, trench fill, raft or piled foundation',
  'fnd-piled': 'piled foundation: piles driven or bored into the ground along the wall with a reinforced concrete ground beam on top. Not a strip, trench fill, raft or pad foundation',
  'fnd-underpin': 'underpinning: deepening the foundation under an existing wall, a short section (pin) at a time, dug by hand and filled with mass concrete. Not a new foundation for new work',
  // Electrics
  'elec-install': 'the whole electrical installation priced room by room: sockets, switches, lights, kitchen and bathroom electrics, oven, hob and appliance connections, boiler and heating wiring, special light fittings such as chandeliers, consumer unit, circuits, a report on the existing wiring (EICR) and the electrical certificate. Priced per point by an electrician',
  // Internal walls
  'iw-stud-partition': 'internal timber stud partition wall',
  'iw-metal-stud': 'internal metal stud partition wall',
  'iw-block-masonry': 'internal blockwork partition wall',
  'iw-party-wall': 'work to party walls, including fire stopping',
  // Roof
  'roof-flat': 'complete flat roof (structure, covering and gutters together)',
  'roof-structure': 'roof structure: flat, mono-pitch, gable or hip roof timbers',
  'roof-covering': 'roof covering: GRP, EPDM, TPO, tiles or slate',
  'roof-rainwater': 'gutters and downpipes',
  'roof-rooflights': 'rooflights, lanterns, roof windows, domes and hatches',
  'roof-fascia-soffit': 'fascias, soffits and barge boards',
  'roof-flashings': 'lead and other flashings, abutments and weathering details',
  // Site setup
  site_scaffold: 'scaffolding erected, hired and dismantled for the job',
  site_hoarding: 'site fencing, hoarding, security and signage',
  site_welfare: 'welfare unit, temporary electric and water, initial site clearance',
  site_access: 'skips, floor and surface protection, temporary access road',
  'site-scaffold-calc': 'scaffolding for the job: a scaffold along a wall, round a chimney, a mobile tower, an internal crash deck, roof edge protection or a temporary roof, with the weeks of hire, ladder or stair access, loading bay, netting, brick guards and the council licence. Use this for any scaffold work',
  'site-setup-calc': 'setting up the site: mesh fencing or timber hoarding, gates, signs, alarm, site toilet, welfare cabin, storage container, temporary power, water and lighting, floor protection, dust screens, temporary doors, weather sheeting, track mats, parking permits and the first site clearance. Not skips (Waste & Skips) or scaffold (Scaffolding)',
  site_disposal_waste: 'rubbish removal and disposal from site',
  // Plastering and boarding
  'plaster-rooms': 'all the internal plastering and boarding priced room by room: skim coats, two-coat plaster to masonry, plasterboard dabbed or fixed and skimmed, taped and jointed board, ceilings, beads, coving and access hatches. Not vaulted ceilings, external render, partitions or floor screeds',
  'plaster-render': 'rendering the outside walls, wall by wall: sand and cement scratch and float coats, monocouche, thin-coat silicone render, beads, movement joints and masonry paint. Not external wall insulation boards, internal plastering, brick repairs or taking the old render off (that is Render Hack-Off)',
  'plaster-render-hackoff': 'hacking off or removing existing external render, wall by wall: sand and cement, pebbledash, monocouche, thin-coat or lime render taken off with a power chisel or by hand, brushing down the bare masonry, repointing and the rubble. The same calculator is under Demolition: use either, never both. Not the new render',
  'plaster-insul-wall': 'insulating and lining walls from the inside, wall by wall: PIR insulated plasterboard, PIR between battens or mineral wool between studs with plasterboard over, vapour control layer, insulated reveals, metal lath to steelwork or soffits and timber backing for heavy fixings. Not external wall insulation or the skim over the board',
  // Windows and doors
  'wd-schedule': "all the windows and doors priced as a schedule, one line per opening: casement, tilt-and-turn, fixed, sash and bay windows; front, back, French, bi-fold, sliding and garage doors; internal doors, fire doors, double and pocket doors; with the cill or window board, lining, architrave, ironmongery and taking out the old one. Not the lintel, cavity closers or reveals, which are priced with the wall",
  'wd-windows': "the windows priced as a schedule, one line per opening: casement, tilt-and-turn, fixed, sash and bay windows in uPVC, aluminium, timber or composite, and the big glazed bi-fold and sliding patio door systems; with the cill or window board, glazing, colour, supplied by us, a provisional sum, or the client. Not other doors (the doors line), the lintels, cavity closers and reveals (priced with the wall)",
  'wd-doors': "the doors priced as a schedule, one line per door: front, back, composite, security (PAS 24 or steel), French and garage doors, glazed door side panels, and internal doors, fire doors, double and pocket doors; supplied by us, a provisional sum or the client, with the lining or an internal door fitted to a frame already in the wall (trimmed to fit it), architrave and ironmongery. Not windows or bi-fold and sliding patio doors (the windows line), or the lintels, cavity closers and reveals (priced with the wall)",
  // Joinery and fixtures
  'join-skirting-rooms': "all the skirting boards, architraves, dado rail, picture rail and scotia priced room by room: the profile (MDF, softwood or oak), the length of wall less the doors, the corners, architraves to windows and to doors not on the windows and doors schedule, supplied by us or by the client. Not taking off the old skirting (demolition strip-out), the door units, or painting",
  'join-flooring-rooms': "floor coverings priced room by room: laminate, engineered wood, solid hardwood, LVT or vinyl plank, sheet vinyl and carpet (new, floating, glued, nailed or on gripper rods, straight or herringbone), the preparation under them (levelling compound, a plywood overlay, a damp-proof membrane), underlay, door bars, supplied by us or by the client, and sanding and refinishing existing floorboards. Not tiles (floor tiling), skirting or scotia (skirtings and trim), screeds, or taking up the old floor (strip-out)",
  'join-stairs-calc': "each staircase priced one at a time: straight, quarter or half turn with a landing or winders, or spiral; its floor-to-floor height, width, made staircase or built on site or supplied by the client; the balustrade, also on its own for stairs that are there already (timber or chrome spindles, glass or stainless rods, newel posts, timber or metal handrails on the open and wall sides, guarding along a landing) and boarding the underside. Not the stairwell opening in the floor, taking out the old stairs (demolition strip-out), or painting",
  'join-kitchen-fit': "fitting a whole kitchen priced one kitchen at a time: the base, wall, tall and corner units (supplied by the client or the supplier, by us, or a provisional sum, flat-packed or ready built), the worktops (laminate or timber cut and fitted by us, quartz or granite by a specialist) with joints and cut-outs, upstand, plinth, cornice, end panels, handles, and fitting integrated appliances. Not the sink and appliance plumbing, the wiring, the splashback tiling, or taking out the old kitchen",
  'join-furniture-calc': "fitted furniture priced one run at a time: a fitted wardrobe with hinged or sliding doors, alcove shelving or a bookcase, an under-stair cupboard, a media unit or desk; built on site from the sizes (board, doors, shelves, rails, drawers, plinth, ceiling filler, handles), a bought kit system we fit, or supplied by the client or supplier and fitted by us. Not painting or spraying, lights or sockets inside, or taking out old furniture",
  'join-secondfix-calc': "the small carpentry jobs priced one item at a time: boxing in pipes, a boiler or services with access panels, casing a steel beam in fire-resisting board, shelves (on brackets, floating or on battens in an alcove), bath panels, radiator covers, a loft hatch with or without a ladder, ironmongery and small fixings, and other second-fix carpentry by the hour. Not the plumbing or wiring behind boxing, painting, or skirting, stairs, kitchens and fitted wardrobes, which have their own lines",
  // Tiling and finishes
  'tile-floor-rooms': "all the floor tiling priced room by room: tile size and layout, our supply at an allowance or the client's own, flexible adhesive, grout, trims and thresholds, tiled skirting, movement joints, sealing. Not the base under it (levelling, backer board, waterproofing) or underfloor heating",
  'tile-wall-rooms': "all the wall tiling priced room by room: bath surrounds, shower walls, splashbacks or whole walls, tile size and layout, our supply at an allowance or the client's own, grout, edge and corner trims, niches, silicone. Not the backer board or waterproofing behind it",
  'tile-prep-rooms': 'preparing floors, walls and ceilings for tiling room by room: primer, self-levelling compound, tile backer board to floors and walls, decoupling mat, waterproofing (tanking) with tape collars and cuffs, moisture-resistant plasterboard or backer board to the ceiling',
  'tile-ufh-electric': "electric underfloor heating under tiles room by room: heating mats or loose cable, thermostat with floor sensor, insulation board under the mat, primer, levelling over the mat, the electrician's connection. Not water underfloor heating, which is under Plumbing",
  'plaster-internal': 'plastering internal walls: skim, hard wall plaster, patching',
  'plaster-ceiling': 'ceiling boarding and plastering or skimming',
  'plaster-drylining': 'plasterboard drylining and metal stud lining to walls (lining, not new masonry)',
  'plaster-external-render': 'rendering the outside of walls: sand and cement, monocouche',
  'plaster-floor-levelling': 'self-levelling compound and screeds to floors',
  'plaster-insulation': 'insulation fixed to walls: PIR boards, internal wall insulation and backing',
  // Structural frame
  'sf-steelwork': 'structural steel beams (RSJs), columns and padstones',
  'sf-timber-frame': 'timber frame and studwork forming the structure',
  'sf-masonry': 'general structural masonry and repairs. Not a new external wall: use the External Walls calculators for that',
  'sf-openings': 'a quick allowance for forming an opening in an existing wall with propping and needles, for example a knock-through, when the scope gives no sizes or steel; when it gives the opening sizes, the wall and the steel use Structural Openings (by opening) instead',
  'sf-openings-calc': "openings cut through an existing wall, or formed in a new wall, priced one opening at a time with the steelwork over them: steel beams sized from the span and the load above, steel posts on concrete pads, padstones, needles and props, cutting out and rubble away, making good the jambs, fire protection to the steel, the structural engineer and the Building Control notice. Use it when the scope gives an opening's width (a knock-through, a new door or opening in a load-bearing wall, a steel beam). Not the door or window and its frame (Windows & Doors), taking out a whole wall (Demolition), or plastering the reveals",
  // Windows and doors
  'wd-upvc-windows': 'uPVC windows supplied and fitted',
  'wd-aluminium-windows': 'aluminium windows supplied and fitted',
  'wd-ext-doors': 'external doors: front, back, French, bifold and sliding doors',
  'wd-internal-doors': 'internal doors, frames and ironmongery',
  // Drainage
  'drain-underground': 'underground foul and surface water drainage, manholes and sewer connections',
  'drain-above-ground': 'soil and waste pipes above ground, stacks and vents',
  'drain-cap-off': 'capping off, diverting or moving existing drains and services',
  'drain-rainwater': 'rainwater and surface water disposal at ground level: soakaways and drains',
  'drain-runs': 'new underground drain runs priced by length and trench depth: foul, surface water or combined drains, with a CCTV survey (the inspection chambers, manholes, gullies and connections to the sewer are their own line, Chambers Gullies and Connections)',
  'drain-chambers-gullies': 'inspection chambers, manholes, rodding eyes, trapped, yard and road gullies, and connections to an existing drain or the public sewer, counted one by one with their depth and cover (the pipe between them is Underground Drainage by run)',
  'drain-soakaway': 'a soakaway sized from the roof and paved areas that drain to it, with channel drains, yard gullies, downpipe connections and water butts',
  'drain-services': 'new utility connections: water, gas, electricity and telecoms supplies to the building, with the trench, duct, meter box and the utility company charge',
  // Demolition (calculators)
  'demo-wall-removal-calc': 'taking out or knocking through a wall, or forming a wider opening in one: stud, block, brick or thick walls, with the props, steel beam, rubble and making good when it is load-bearing',
  'demo-chimney-calc': 'removing a chimney breast or taking down a chimney stack: which floors it comes out on, the beam or gallows brackets holding the chimney left above or the stack taken down and the roof made good, props, rubble, making good, engineer and Building Control. Use this for any chimney removal, not the wall removal line',
  'demo-strip-out-calc': 'stripping out rooms back to the shell, room by room: floor coverings, ceilings, wall finishes and tiles, kitchens, bathrooms, doors, skirting and radiators, with disconnection and the skips for those rooms',
  'demo-waste-skips-calc': 'waste and skips on their own, where the scope gives volumes of waste to clear: skips, grab lorries and hazardous waste. The strip-out calculator already includes the skips for the rooms it strips',
  'demo-external-calc': 'the older single line for demolishing outbuildings and external structures together (prefer the separate Outbuildings and External Works lines)',
  'demo-outbuildings-calc': 'demolishing outbuildings: sheds, summerhouses, garages, conservatories and lean-tos, with their concrete bases, asbestos roofs and the rubble',
  'demo-external-works-calc': 'breaking out external hard surfaces and taking down garden walls and fences: concrete, tarmac, paving slabs and block paving, boundary and garden walls, fencing. Not outbuildings or taking off render',
  'demo-render-hackoff-calc': 'hacking off or removing existing external render, wall by wall: sand and cement, pebbledash, monocouche, thin-coat or lime render taken off with a power chisel or by hand, brushing down the bare masonry, repointing and the rubble. The same calculator is under Plastering & Boarding: use either, never both',
  // Heating, joinery, tiling, decoration
  'plumb-boiler-heating': 'system boilers with an unvented cylinder, heat pumps and other heating plant (a gas combi boiler is the Heating Plant line, and radiators are in the plumbing rooms)',
  'plumb-install': 'the plumbing priced room by room: baths, showers, basins, WCs, kitchen and utility sinks, appliance connections, gas hob or cooker connection, radiators and towel rails, freestanding baths and wet rooms, pressure test',
  'plumb-heating-plant': 'replacing or installing a gas combi boiler with its flue, controls, filter, system clean and commissioning (radiators are in the plumbing rooms)',
  'plumb-ufh': 'warm water underfloor heating by zone: pipe, loops, manifold, thermostats and commissioning (the screed over it is a screed line)',
  'plumb-pipework': 'pipework by length that the scope states in metres: long hot, cold, heating, gas, waste and soil runs',
  'join-staircase': 'new staircase and balustrade',
  'join-fitted-furniture': 'fitted wardrobes and bespoke furniture',
  'join-kitchen': 'fitting a kitchen: units, worktops and appliance installation',
  'join-skirting-arch': 'skirting boards, architraves and trim',
  'tile-wall': 'wall tiling in bathrooms, kitchens and splashbacks',
  'tile-floor': 'floor tiling',
  'tile-surface-prep': 'preparing surfaces for tiling: boarding, waterproofing and levelling',
  'deco-internal-walls': 'all internal decoration, room by room: preparation (stripping wallpaper, filling, sanding), painting the walls and ceilings, painting skirting boards, architraves, picture rails, doors and window frames. Not wallpapering or specialist finishes, external painting or floor finishes',
  'deco-specialist': 'specialist finishes: wallpaper, feature walls, decorative plaster',
  'deco-external': 'painting and finishing the outside: masonry paint and woodwork',
  'deco-floor-finishes': 'floor coverings: carpet, vinyl, LVT, laminate and timber flooring',
  // External works
  'ext-excavation-prep': 'excavation and ground preparation for external works',
  'ext-paving-driveways': 'paving, driveways and patios',
  'ext-retaining-boundary': 'retaining walls, fences and boundary walls',
  'ext-soft-landscaping': 'turf, planting, topsoil and soft landscaping',
  'ext-drainage-drainage': 'drainage and services in external areas',
  // Floors and screeds
  'fs-block-beam': 'block and beam ground floor: beams, blocks, grouting and insulation',
  'fs-concrete-slab': 'concrete ground floor slab with hardcore, DPM and insulation',
  'fs-suspended-timber': 'suspended timber floor: joists and decking',
  'fs-insulated-concrete': 'insulated concrete ground floor',
  'fs-screeded-floor': 'sand and cement or liquid screed',
  'fs-ufh-screed': 'screed over underfloor heating',
  'fs-floor-overlay': 'new floor build-up over an existing floor',
  // General preliminaries
  'prelim-projects-manager': "project manager's time on the job",
  'prelim-quantity-surveyor': "quantity surveyor's time",
  'prelim-foreman-supervisor': 'foreman or site supervisor',
  'prelim-general-labourers': 'general labourers on site',
  'prelim-sign-boards': 'site sign boards',
  'prelim-health-safety': 'health and safety: file, signage, first aid and CDM',
  'prelim-parking-permits': 'parking permits and suspensions',
  'prelim-congestion-charge': 'congestion charge costs',
  'prelim-temporary-services': 'temporary electricity, water and toilets',
  'prelim-site-accommodation': 'site cabins and accommodation',
  'prelim-cleaning': 'cleaning on site and the final clean',
  'prelim-fuel': 'fuel costs',
  'prelim-travel-cost': 'travel costs',
  'prelim-insurance-fees': 'insurance, building control and other fees, and compliance costs',
}

/** The suggested "what this covers" for a built-in sub-phase. Room-based electrics, plumbing and demolition ones are worded from their name. '' when there is none. */
export function defaultHintFor(canonicalId: string | null | undefined, name: string): string {
  if (!canonicalId) return ''
  if (HINTS[canonicalId]) return HINTS[canonicalId]
  const n = (name || '').trim().toLowerCase()
  if (canonicalId.startsWith('elec-')) return `electrical first and second fix for the ${n}`
  if (canonicalId.startsWith('plumb-')) return `plumbing and heating pipework and fittings for the ${n}`
  if (canonicalId.startsWith('demo-')) return `demolition and strip-out: ${n}`
  return ''
}

/** What the AI is told for a sub-phase: the company's own wording if it has written some, otherwise the suggestion. */
export function hintForAi(own: string | null | undefined, canonicalId: string | null | undefined, name: string): string {
  const mine = (own ?? '').trim()
  return mine || defaultHintFor(canonicalId, name)
}
