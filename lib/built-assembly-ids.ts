// The canonical_ids that have a real, working assembly calculator today — the plain-data
// half of lib/built-assemblies.tsx, split out so non-UI code (the Back Office sync below)
// can check membership without importing that file's React components. Keep this in sync
// with BUILT_ASSEMBLY_CANON_IDS's keys in lib/built-assemblies.tsx — that file imports this
// same set rather than redeclaring it, so there's one list, not two.
export const BUILT_ASSEMBLY_CANONICAL_IDS = new Set<string>([
  'iw-stud-partition',
  'iw-metal-stud',
  'iw-block-masonry',
  'ew-blockwork-100',
  'ew-blockwork-215',
  'ew-solid-brick-victorian',
  'ew-single-skin-brick-piers',
  'ew-timber-frame-brick',
  'ew-garden-room-timber',
  'ew-dwarf-wall',
  'ew-sleeper-wall',
  'roof-flat',
  'roof-structure',
  'roof-covering',
  'roof-rainwater',
  'roof-rooflights',
  'roof-fascia-soffit',
  'ew-parapet-wall',
  'ew-cav-partial',
  'ew-cav-full',
  'fnd-strip',
  'fnd-trench-fill',
  'fnd-raft',
  'fnd-pad',
  'fnd-piled',
  'fnd-underpin',
  'elec-install',
  'deco-internal-walls',
  'plaster-rooms',
  'plaster-render',
  'plaster-render-hackoff',
  'plaster-insul-wall',
  'fs-screeded-floor',
  'fs-floor-overlay',
  'fs-concrete-slab',
  'fs-block-beam',
  'fs-suspended-timber',
  'fs-insulated-concrete',
  'plumb-install',
  'plumb-heating-plant',
  'plumb-ufh',
  'plumb-pipework',
  'drain-runs',
  'drain-chambers-gullies',
  'drain-soakaway',
  'drain-services',
  'demo-wall-removal-calc',
  'demo-strip-out-calc',
  'demo-waste-skips-calc',
  'demo-external-calc',
  'demo-outbuildings-calc',
  'demo-external-works-calc',
  'demo-render-hackoff-calc',
  'demo-chimney-calc',
  'tile-floor-rooms',
  'tile-wall-rooms',
  'tile-prep-rooms',
  'tile-ufh-electric',
  'wd-schedule',
  'wd-windows',
  'wd-doors',
  'join-skirting-rooms',
  'join-flooring-rooms',
  'join-stairs-calc',
  'join-kitchen-fit',
  'join-furniture-calc',
  'join-secondfix-calc',
  'sf-openings-calc',
  'site-scaffold-calc',
  'site-setup-calc',
  'sf-steel-calc',
])

// Bridges Take-off's External Walls "Build-up Type" system (keyed by WALL_MAKEUPS/
// bo_wall_types ids — see lib/takeoff-types.ts) to the real bo_sub_phases canonical_id used
// everywhere else. These are two separately-synced systems that happen to describe the same
// wall types under different ids (Internal Walls doesn't have this problem — Take-off's
// Sub-Phase picker there is already keyed by the real bo_sub_phases id). Exists only so
// Take-off can tell whether a given build-up type also has a real assembly calculator.
export const WALL_MAKEUP_TO_SUBPHASE_CANONICAL: Record<string, string> = {
  // Roof build-up types (ROOF_MAKEUPS) pair with the Roof Structure calculator the same way (the covering and the
  // gutters are sub-phases of their own, listed under "Calculators"). Warm is listed first so that picking the
  // "Roof Structure" sub-phase before drawing arrives as the warm roof.
  warm_flat_roof: 'roof-structure',
  cold_flat_roof: 'roof-structure',
  cav_wall_partial: 'ew-cav-partial',
  cav_wall_full: 'ew-cav-full',
  solid_brick_225: 'ew-solid-brick',
  timber_frame_wall: 'ew-timber-frame',
  blockwork_100: 'ew-blockwork-100',
  // Foundation build-ups: Take-off's Foundation Type on a drawn foundation line pairs with its calculator the same way.
  strip_found: 'fnd-strip',
  trench_fill: 'fnd-trench-fill',
  raft_found: 'fnd-raft',
  pad_found: 'fnd-pad',
  piled_found: 'fnd-piled',
  // Underpinning has no build-up in FOUNDATION_MAKEUPS; Take-off's Foundation Type 'Underpinning' pairs with its calculator through this key.
  underpin: 'fnd-underpin',
  // Floor build-ups (FLOOR_MAKEUPS): a drawn floor's Build-Up Type pairs with its calculator the same way.
  screeded_floor: 'fs-screeded-floor',
  floor_overlay: 'fs-floor-overlay',
  concrete_slab: 'fs-concrete-slab',
  block_beam: 'fs-block-beam',
  suspended_timber: 'fs-suspended-timber',
  insulated_concrete: 'fs-insulated-concrete',
}
