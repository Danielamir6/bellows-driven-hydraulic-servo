# Phase 2 design: bellows-driven hydraulic servo (Figure 2)

Status: approved by the user on 2026-12-02, with both written formats requested.

## Intent
Deliver Phase 2 of the control project except step 6 (MATLAB/Simulink), which the user does themselves.
Deadline: 2026-12-12 23:59 Cairo. Phases 3 and 4 will verify the sandbox, so the model must be traceable.

## Goals
- Interactive sandbox in plain HTML, CSS and JavaScript. No React.
- Blueprint look taken from the reference image: navy grid, white-blue edges, translucent blue faces, yellow lettered callouts.
- Recognisable real component shapes. Where a detailed part would hide others, use a simpler or cutaway version.
- Animated system, parameter controls, unit-step plot, transient and steady-state values, interactive Bode magnitude and phase. Everything updates when a parameter changes.
- Written sections A, B and C5 in two formats: a site page that prints to PDF, and an editable Word report.

## Non-goals / anti-goals
- No MATLAB or Simulink files, and no invented MATLAB results. The report marks where step 6 goes.
- No sliders for a and b: the arms are equal, so they cancel.
- Nothing that needs an internet connection or a server. It must open by double-clicking.

## Model
- Force balance at the massless left node: A_b p_i = k (x + y), so x = A_b p_i / k - y.
- Equal top arms: spool lift = x. Spool up connects supply to the upper chamber, so the piston moves down (y > 0). Feedback is negative.
- Valve: q = K1 x - K2 dP. Continuity: q = A_p y'. Load: m y'' + f y' = A_p dP.
- G(s) = Y/X = A_p K1 / ( s [ m K2 s + (f K2 + A_p^2) ] )
- T(s) = Y/P_i = (A_b/k) A_p K1 / ( m K2 s^2 + (f K2 + A_p^2) s + A_p K1 )
- States: y and y'.

Neglected: bellows stiffness, oil compressibility, valve leakage, the spring's reaction on the piston, spool mass and flow forces, joint friction and lever mass. Small lever angles. Motion is measured from equilibrium, so weight only moves the operating point. The size of the spring reaction is checked numerically.

Input unit: kPa. Unit step = 1 kPa. The animation's magnification and slow motion are labelled on screen.

## Approaches
- **3D: Three.js with a bundled local copy (chosen).** Real shapes and rotation, works offline. SVG is simpler but flat. Hand-written 3D adds work and risk.
- **Written work: both (the user's choice).** A site page alone is easy to keep consistent; Word is easier to edit. Doing both risks drift, so both read one shared parameter file and reuse the same figures.

## AI-generated render
An image of the AI-built 3D model, not output from an image generator, because those often get mechanisms wrong. The documents say so.

## Left to the builder
File layout, parameter values (with justification), slider ranges, chart drawing, camera and callout positions.
