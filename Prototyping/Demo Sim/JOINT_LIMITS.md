# Hexxer joint angles for assembly and firmware

**Hardware calibration is pending for all 18 servos.** The table below gives the first simulated collisions. Keep these values separate from firmware command limits. A nominal 180° servo cannot cover the full simulated femur or knee range, and its installed zero depends on horn alignment.

## Standing pose and first collisions

All six legs gave the same results to 0.1°. Each sweep starts from the level standing pose at **110 mm hip height** and **227.3 mm foot radius**. The other 17 joints stay fixed. Each endpoint is already interfering.

| Joint | Standing angle | First hit, decreasing | First hit, increasing | Parts that intersect |
| --- | ---: | ---: | ---: | --- |
| Coxa yaw | 0.00° | −78.3° | +78.8° | Moving tibia and neighboring coxa connector |
| Femur pitch | −1.14° | −111.5° | +111.5° | Coxa connector and femur assembly |
| Knee flexion | +85.72° | −126.1° | +126.1° | Femur assembly and tibia |

These bounds depend on the pose. For example, when L1 rotates in the negative direction its tibia meets the R1 connector. In the positive direction it meets L2. Moving either neighbor can change the first contact angle.

## Angle conventions

All angles below are in degrees. Body axes are +X right, +Y forward and +Z up. Legs 1, 2 and 3 are front, middle and rear on each side.

| Simulator CSV field | Zero | Positive direction |
| --- | --- | --- |
| `coxa_deg` | Leg points radially out from its mount | Counterclockwise viewed from above |
| `femur_deg` | Femur horizontal in the body frame | Knee rises |
| `knee_from_flat_deg` | Tibia in the original flat CAD pose relative to the femur | Tibia folds downward relative to the femur |

The curved foot places the knee-to-tip line **9.2186° below** the straight reference at zero knee flexion. The simulator computes this offset as `atan2(17.46, 107.58)` converted to degrees. For forward kinematics, the knee-to-tip elevation in the leg plane is `femur_deg − knee_from_flat_deg − 9.2186°`. The exported knee angle already accounts for the offset.

Simulator array order, with radial headings measured counterclockwise from +X:

| Index | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Leg | L1 | R1 | R2 | R3 | L3 | L2 |
| Heading | 120° | 60° | 0° | −60° | −120° | −180° |

## Travel required for the default gaits

The ranges combine all six legs over 720 evenly spaced phases per gait. The body is level, moving forward with no turn. Hip height is 110 mm, foot radius 227.3 mm, step length 40 mm, lift 20 mm and cycle rate 0.65 Hz. All sampled targets were reachable and no mesh crossings were detected.

| Gait | Coxa yaw | Femur pitch | Knee flexion |
| --- | ---: | ---: | ---: |
| Tripod | −11.34° to +11.34° | −3.39° to +13.22° | +76.06° to +101.96° |
| Wave | −9.74° to +9.74° | −3.33° to +13.20° | +76.69° to +100.85° |
| Ripple | −10.26° to +10.26° | −3.34° to +13.21° | +76.54° to +101.26° |
| Tetrapod | −10.26° to +10.26° | −3.34° to +13.21° | +76.54° to +101.26° |

**Regression case.** Change only hip height to 100 mm and lift to 60 mm. Tripod reaches +126.49° knee flexion and produces femur–tibia crossings in 92 of 720 phases. Wave peaks at +125.30° and ripple and tetrapod at +125.73°. Those three showed no sampled crossings, but all came within 1° of the standing knee contact estimate.

## Assembly and firmware checklist

1. Record a separate calibration for each leg and joint. Include the controller channel, measured direction, reference pose angle and corresponding pulse width, measured pulse-to-angle mapping, and usable lower and upper angles. Keep unknown values unset.
2. Check that each installed servo covers the required gait travel in both directions. Verify clearance with the actual horns, fasteners, wiring and neighboring legs in place. Record the clearance allowance used to select conservative software limits.
3. Check the complete pose as well as individual joint ranges. A valid angle on one leg can still cause a collision with another leg. Recheck turns, body tilt, different stance widths and gait transitions before using them on hardware.
4. Use the standing angles above as an IK regression check. At the default stance, all six feet should lie on the ground plane. Do not send simulator angles directly to servos.

## Reproducing the measurements

Source revision `92beb48` uses a 108.3 mm mount radius and 49 / 81.55 / 108.99 mm coxa, femur and effective tibia lengths. The reference uses the saved [CAD meshes](cad-meshes.js), [kinematics](kinematics.js) and [collision solver](collision.js).

- In [the simulator](index.html), choose **Reset all**, press **S** to stand, then open **Collisions → Joint limits**. The search steps by 1° and refines the first detected crossing by bisection.
- **Collisions → Gait scan** uses 120 samples per gait. For the 720-sample results above, evaluate `Hex.frame(settings, i / 720)` for indices 0 through 719, then check `HexCollision.pairs(HexCAD.transforms(settings, frame))`. Count each phase with one or more hits once.
- The solver checks surface crossings on the plate, connectors, bridges, simplified servo cases and tibias. It excludes fixed mounting fits, horns, fasteners, cables, ground contact, servo stops, deflection and manufacturing tolerances. Sampling can miss brief contact. Repeat the checks after geometry or mounting changes.
