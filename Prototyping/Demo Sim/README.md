# Hexxer gait simulator

Open **index.html** directly in a recent Edge, Chrome or Firefox browser. Keep the CSS and JavaScript files alongside it. The demo runs offline with no build or server.

## Try these experiments

1. Press **S** to stand. Switch to **Side**, open **Layers** and turn on the joint skeleton. At 110 mm hip height and 227.3 mm foot radius, femur pitch should be about −1.1° and knee flexion 85.7°.
2. Select **Tripod** and **Top**. Watch the shaded support triangle. Swap to Wave, Ripple or Tetrapod and compare the timing bars. Purple bars show scheduled support. Orange rings mark swinging feet.
3. Drag the cycle chart to pause. Select L1 in the chart or viewport, then open **Joint angles**. Use the arrow keys to inspect adjacent frames. Space resumes playback.
4. Try a 60 mm step with a 30 mm lift. Open **Analysis** and click either minimum to jump to that sample. Increase the foot radius until the reach reserve crosses zero. A red marker shows an unreachable target.
5. Set step length to zero and turn per stance to 10° for rotation in place. Combine a nonzero step with turning to walk an arc.
6. Scroll down the controls to edit geometry or open **Live diagnostics** to export a CSV. Each export has 120 samples × 6 legs, including the settings used.

Drag to orbit, Shift-drag or right-drag to pan, scroll or pinch to zoom, and use the fit button to recenter. Click a purple value to enter a number. Double-click a slider to restore its default. Reset all restores the initial tripod setup.

## Model and assumptions

Positions use millimetres. X points right, Y forward and Z up. The grid moves beneath a body-centered camera. Legs are numbered front to back on each side. The six coxa axes are 60° apart at a radius of 108.3 mm. Link lengths are 49, 81.55 and 108.99 mm. Tibia length runs straight from the knee axis to the tip. The CAD tip offset is atan2(17.46, 107.58), about 9.22°. The plate top sits 8.4 mm above the hip plane in this model, and the provisional plate is 8 mm thick.

The solver uses radial yaw and the knee-up branch of planar two-link inverse kinematics. Knee flexion is measured down from the flat CAD reference. All reported angles are geometric. A nominal 180° servo range alone cannot establish absolute joint limits, horn indexing or servo command angles.

Step length and clockwise turn specify the body transform over one stance. Direction is clockwise from forward. A constant body twist keeps supporting tips fixed in the world for unchanged settings. Swing uses a quintic blend for horizontal progress and a squared sine for lift. Gait and parameter changes apply immediately, without transition planning.

| Gait | Duty factor | Scheduled contacts |
| --- | --- | --- |
| Tripod | 1/2 | 3 |
| Wave | 5/6 | 5 |
| Ripple | 2/3 | 4, staggered |
| Tetrapod | 2/3 | 4, paired |
| Stand | 1 | 6 |

Reach reserve is the smaller distance to full folding or extension of the femur and tibia. Unreachable targets are clamped for drawing and excluded from support. Static margin is the minimum signed distance from the body center projection to the edges of the reachable contact hull. These are level-ground kinematic checks using point feet. The 120-sample scan can miss extrema between samples.

## Using the CAD model

WebGL displays the supplied meshes by default. Switch **Layers → CAD meshes** off for a simpler view. Changing link geometry or using a browser without WebGL selects the schematic. **Geometry → Restore CAD dimensions** returns to the production dimensions without changing gait or posture.

The five millimetre STL exports have independent origins. The build uses the plate center, shaft axes, horn recesses and mounting faces to place them. Each coxa servo case stays on the plate as its output horn and connector yaw. Both pitch servo cases ride the femur. Their output hardware follows the adjoining bracket or tibia. Colors are illustrative. The measured knee-to-foot contact point remains the IK target.

At the original dimensions, **Live diagnostics** and the CSV column `cad_bracket_clearance_mm` report the minimum height among vertices of the six coxa connectors. On a level body this is hip height minus 27.25 mm. This measures only the connectors. Edited geometry uses a 21 mm schematic drop and leaves that CSV column empty.

This model does not resolve part collisions, ground compliance, mass distribution, inertia, traction, torque, electrical limits or hardware stops. Do not send exported angles directly to motors.

## Files

- **kinematics.js** contains the geometry, trajectories, IK and support calculations.
- **renderer.js** draws the model with WebGL or a Canvas fallback.
- **app.js** synchronizes controls, charts and export.
- **cad.js** places the rigid parts and prepares indexed meshes for the GPU.
- **cad-meshes.js** is a generated offline cache. **build-cad.js** reads the original binary files in **assets/** and rebuilds it with `node build-cad.js`. Servo detail is simplified and concealed thread sections are omitted. Shell boundaries and pivot coordinates are specific to this export. Recheck them before rebuilding from other revisions.
- Run `node --test kinematics.test.js cad.test.js` for the geometry and motion checks. Node is only needed for testing or rebuilding.
