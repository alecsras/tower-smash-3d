# Character mode: decisions

## D-001: No question round; defaults taken
- Date: 2026-12-05
- Context: Alec said "Proceed with the next build" and has delegated open product decisions.
- Chosen: third person by default, sandbox with no health or missions, hammer fixed in slot 1.
- Reversible: yes

## D-002: Engine character controller, not a physical body
- Options: Rapier's kinematic character controller; a dynamic capsule; a camera with no body.
- Chosen: the controller. It steps up 1 m blocks and rubble without Jump and never snags. Cost: blasts do not move it, so the game adds knock-back (`footBlast`).
- Reversible: yes, behind `P.chr*`.

## D-003: The controller's built-in pushing is off
- Context: blocks in this game are light (a 1 m stone cube has mass 2.2). With pushing on, the character bulldozed whole walls.
- Chosen: the engine kicks only things under mass 1 (rubble). Walking never moves a block.
- Reversible: yes

## D-004: No separate mantle
- Context: the controller steps up in the air as well, so a 1.4 m jump already reaches a ledge up to 2.5 m. An added mantle hop sent the character over the wall.
- Chosen: none; the rest of the jump is dropped once a step has lifted the character, so it lands on the ledge.
- Reversible: yes

## D-005: Default loadout uses free weapons
- Context: Rocket, Grenade and Sticky bomb cost coins, and a locked weapon cannot be in a slot.
- Chosen: Sledgehammer, Cannonball, Bomb, Bowling ball, Brick, Boulder.
- Reversible: yes

## D-006: The player's shots pass through the character
- Chosen: projectile colliders ignore the character's collision group, so a throw can never be stopped by, or lift, the character.
- Reversible: yes
