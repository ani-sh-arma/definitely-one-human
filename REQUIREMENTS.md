# DEFINITELY ONE HUMAN — Three Raccoons in a Trench Coat

> **Category:** Maximum-Absurdity Viral Physics & Social-Stealth Comedy Game  
> **Platform:** Modern Desktop & Mobile Browsers (60 FPS, Canvas 2D + Rapier2D/Matter.js)  
> **Target Session:** 90 seconds – 3 minutes per scenario (3 escalating scenarios + Endless "Humanity Exam" + Shareable PNG Rejection Card)

---

## 1. High Concept & Viral Hook

You have the most important afternoon of your life—a corporate job interview, a grocery store checkout, and a fancy first date—**except you are actually three physics-linked raccoons stacked inside an oversized beige trench coat, desperately pretending to be "Hugh Mann, Normal Adult."**

- **3-Second Premise:** Instant laugh on sight. One tall wobbly trench coat with suspiciously tiny gloved hands, a slightly crooked fedora, and occasional furry paws poking through the buttons.
- **Deadpan Serious Framing:** Everyone in the world treats this like a completely serious prestige life simulator—interviewer takes solemn notes, polite elevator jazz plays, and every failure ends with a brutal, deadpan printable **Official HR Rejection Letter / Human Verification Certificate** designed to be screenshotted and posted straight to TikTok, X, or group chats.

---

## 2. Core Gameplay Loop

1. **Enter the Social Situation:** Stand/waddle into a high-stakes mundane setting (e.g., *Scenario 1: Senior Synergy Manager Interview*).
2. **Juggle 3 Raccoons at Once (Controlled Chaos):**
   - **Bottom Raccoon (Legs & Balance):** Keep the 3-raccoon stack upright while walking, sitting down, or leaning.
   - **Middle Raccoon (Two Ragdoll Arms):** Operate two catastrophically wobbly arms to perform simple "normal human tasks"—shake the CEO's hand, pour hot coffee, sign an NDA, or scan groceries—without shattering the desk.
   - **Top Raccoon (Head & Dialogue):** Answer rapid-fire small-talk questions before the awkward-silence timer expires (*"What is your biggest weakness?"* → pick *"I work too hard"* instead of *"I hiss at raccoons in dumpsters behind Wendy's"*).
3. **Survive Raccoon Instinct Hijacks:** Periodically, someone drops a shiny pen, crinkles a chip bag, or sets down a plate of cheese. One of the raccoons enters **FERAL DISTRACTION MODE**, momentarily pulling your arm toward the shiny object or making the trench coat violently rustle unless you mash **`SPACE` (SHUSH COAT!)** to restore discipline.
4. **Beat the Suspicion Meter:** Complete 5 mundane human tasks before the NPC's **Suspicion Meter** hits `100%` (at which point the trench coat bursts open and three raccoons scatter dramatically out the window).
5. **Shareable Verdict Card:** Win or lose, generate an instant, crisp **Downloadable/Copyable PNG Scorecard** featuring your exact failure photo snapshot + deadpan AI-style/template HR commentary (e.g., *"Candidate maintained eye contact for 0.4s, shattered 3 mugs, attempted to eat a stapler, and hissed when asked about 401(k) matching. Verdict: 14% Human."*).

---

## 3. Signature Mechanics & Systems

### 3.1 The 3-Raccoon Physics Stack
Simulated with real 2D rigid-body joints (Rapier2D or Matter.js):
- **Stacked Spring-Joint Spine:** Bottom Raccoon (`feet/hips`), Middle Raccoon (`torso + 2 multi-segment ragdoll arms`), Top Raccoon (`shoulders + bobbing head + fedora`).
- Leaning too far shifts the stack's center of mass; rapid turns make the fedora fly off (massive suspicion spike unless you catch it or smoothly pretend you meant to!).
- **Trench Coat Cloak:** Procedurally rendered cloth polygon stretching dynamically around the 3 raccoon bodies—so when Middle Raccoon lunges for a donut, a hilarious raccoon-shaped bulge juts out of your stomach!
- **Zipper / Button Integrity:** Violent physics jolts pop coat buttons one by one (3 buttons total). At 0 buttons, a furry tail pokes out permanently and Suspicion rises continuously.

### 3.2 Control Scheme (Intuitively Cursed, Immediately Funny)
Designed so players understand it in 5 seconds, yet laugh uncontrollably trying to execute simple tasks:
- **`A / D`** — Lean & waddle Bottom Raccoon (keeps the stack balanced; tap rhythmically to walk).
- **Mouse Move + Left Click (Hold)** — Guide Middle Raccoon's **Right Arm** to grab/pour/shake/sign; **Right Click** grabs with **Left Arm** (for two-handed tasks like carrying a coffee tray).
- **`1 / 2 / 3` Keys (or click bubbles)** — Top Raccoon selects dialogue responses while the interviewer is talking (while you're *simultaneously* trying not to spill coffee!).
- **`SPACE`** — **INTERNAL SHUSH:** Slaps the inside of the trench coat to snap a distracted raccoon out of Feral Mode (causes a tiny suspicious *thump* and coat wiggle—spamming it raises suspicion!).

### 3.3 Feral Instinct Interruptions (The Comedy Engine)
Triggered dynamically during tasks:
1. **SHINY OBJECT:** A silver watch, foil wrapper, or golden trophy glints → Middle Raccoon's arm magnetically drifts toward grabbing it.
2. **FORBIDDEN SNACK:** A croissant, trash bin, or loose grape appears → Bottom Raccoon aggressively waddles toward the trash can.
3. **SNEEZE / HISS:** Dust floats by → Top Raccoon inflates cheeks; hit `SPACE` in a tight rhythm window or unleash an unmistakable feral raccoon chittering noise.
4. **INTERNAL BICKERING:** Middle and Bottom Raccoon start fighting inside the coat → coat shakes violently like a washing machine until shushed.

### 3.4 Suspicion Meter & Deadpan NPC Reactions
- NPCs have live procedural facial expressions (Polite Smile → Slight Squint → Concerned Brow → Deep Existential Dread → Calling Security) and deadpan subtitle lines reacting to *specific* physics failures:
  - *Spill coffee on CEO:* `"Bold power move. Very assertive."` (`+18% Suspicion`)
  - *Knock over lamp:* `"Are you... vibrating?"` (`+15% Suspicion`)
  - *Pick terrible dialogue:* `"I too enjoy consuming unwashed aluminum foil... wait, what?"` (`+25% Suspicion`)
  - *Fedora falls off revealing raccoon ears:* `"Hmm. Interesting hairline."` (`+35% Suspicion`)
  - *Catch falling mug mid-air:* `"Impressive reflexes!"` (`-10% Suspicion`)

---

## 4. Content Plan (3 Escalating Scenarios + Viral Scorecard)

### Scenario 1: *The Job Interview ("Synergy Corp")*
- **Tasks:**
  1. Firm Handshake with the Hiring Manager (match grip & vertical pump without ripping his sleeve).
  2. Sit Down Normally in the Swivel Chair (don't tip backward!).
  3. Pour Yourself a Cup of Water from the Pitcher.
  4. Sign the Contract with a Slippery Pen (draw inside the signature box while your arm wobbles).
  5. Answer 3 Rapid-Fire HR Questions (*"Where do you see yourself in 5 years?"*).

### Scenario 2: *The Grocery Checkout ("NormalMart")*
- **Tasks:**
  1. Place 4 "Normal Human Groceries" on the belt (milk, bread, tax forms—resist grabbing the open rotisserie chicken!).
  2. Tap Your Credit Card on the Tiny Reader (arm wobble nightmare).
  3. Pack the Paper Bag Without Crushing the Eggs.
  4. Make Casual Weather Small-Talk with the Cashier while a shiny coin rolls across the floor.

### Scenario 3: *The Fancy First Date ("Chez Bistro")*
- **Tasks:**
  1. Pull Out Your Date's Chair Without Flinging It Across the Restaurant.
  2. Toast Champagne Flutes Gently (too fast = glass shatters!).
  3. Eat a Single Plate of Spaghetti Using a Fork (not your face!).
  4. Survive the Waiter Dropping a Whole Cheese Wheel Near Your Table.
  5. Deliver a Charming Goodbye Compliment.

### Viral End-of-Run Artifact: *The Official Human Audit Card*
- Automatically captures an in-game canvas screenshot of the **peak chaos frame** (highest angular velocity / crash moment!) and composites it onto a crisp printable **HR Rejection Letter / Human Certification Card**:
  - **Humanity Score:** e.g., `23% HUMAN (SUSPECTED MARSUPIAL CLUSTER)`
  - **Peak Incident Photo:** Freeze-frame of coat mid-collapse with mug airborne
  - **Bullet-Point Incident Report:** Generated dynamically from actual telemetry (e.g., *"• Broke 2 chairs • Attempted to pocket the interviewer's stapler • Claimed favorite hobby was 'nocturnal foraging'"*)
  - **One-Click `Download PNG` & `Copy Share Text` buttons.**

---

## 5. Physics & Simulation Specification

- **Physics Engine:** **Rapier2D (`@dimforge/rapier2d-compat`)** or **Matter.js** at `60 Hz` fixed timestep.
- **Trench Coat Stack:** 3 linked bodies with tunable spring-damper angular motors so the stack feels delightfully top-heavy and recoverable (never unfairly instant-fail, always right on the edge of disaster).
- **Grab & Pour Physics:** Holding Left-Click creates a spring constraint between the gloved hand and nearby grabbable objects; tilting a pitcher spawns small physical water/coffee droplets that actually splash onto desks and NPCs!
- **Shatterable Props:** Mugs, champagne glasses, and lamps track impact impulse and burst into comedic shatter particles + sound when dropped hard.

---

## 6. Visual Direction, UI & HUD

- **Aesthetic:** Expressive **Editorial New-Yorker-Meets-Untitled-Goose-Game Vector Cartoon**—clean warm paper textures, flat bold shapes with crisp ink outlines, hilarious contrast between hyper-mundane beige offices/bistros and chaotic googly-eyed raccoons peeking out of collars.
- **Visual Comedy Details:**
  - Every time you press `SPACE` (Shush), two tiny angry raccoon eyes briefly peek between the trench-coat buttons, then zip shut.
  - Speech bubbles shake violently if your balance tilt exceeds `20°`.
  - When Suspicion hits `100%`, the coat explodes cleanly into 3 individual bouncing raccoons fleeing in opposite directions while papers fly everywhere.
- **HUD Layout:**
  - **Top-Center:** Huge expressive **SUSPICION METER** (thermometer/eye icon that gradually opens wider from sleepy → wide-eyed shock).
  - **Top-Left:** Current Task Checklist (`[✓] Shake Hand`, `[ ] Pour Water`, etc.).
  - **Bottom-Right:** Tiny **Raccoon Status Trio** (3 adorable raccoon portraits showing each one's mood: `CALM`, `SWEATING`, `EYES ON SHINY OBJECT!`).
  - **Dialogue Popups:** Snappy 3-button dialogue choices with shrinking awkward-silence timer bar.

---

## 7. Audio Design (Procedural WebAudio)

- **Voice Acting (Animal Crossing / Sims-style Gibberish):**
  - NPCs speak in pompous low-pitched corporate murmur tones.
  - Hugh Mann speaks in suspiciously nervous pitched voice... occasionally slipping into a high-pitched raccoon chitter!
- **Foley Comedy:**
  - Trench coat fabric rustle, button *POP!*, ceramic mug smash, liquid glug-glug, aggressive chair squeak, frantic tiny paws pattering on linoleum.
- **Music:** Deadpan **polite corporate elevator bossa nova** (synthesized Rhodes chords + brush snare) that subtly speeds up and detunes slightly as Suspicion climbs past `70%`.

---

## 8. Technical Architecture & Browser Stack

- **Stack:** Vite + TypeScript + **Rapier2D (`@dimforge/rapier2d-compat`)** + HTML5 Canvas 2D + Web Audio API. Zero external assets required—100% procedural vector art, expressive animations, and synthesized comedy audio.
- **Recommended Directory Layout:**
  ```text
  src/
    physics/
      world.ts            # Rapier2D world, ragdoll stack, arm spring-IK, liquid droplets
      trenchCoat.ts       # 3-raccoon stack controller, balance motor, button integrity, coat bulge mesh
      props.ts            # Mugs, pitchers, pens, chairs, champagne flutes, breakable impulse logic
    gameplay/
      instincts.ts        # Feral distraction system (shiny, snack, sneeze, internal bickering)
      dialogue.ts         # Timed normal-vs-feral dialogue bank & suspicion evaluator
      scenarios.ts        # Job Interview, Grocery Checkout, Fancy Date task state machines
      chaosCapture.ts     # Automatic peak-chaos frame snapshotter for the viral scorecard
    render/
      renderer.ts         # Stylized vector scenes, expressive NPCs, trench coat cloth, particles
      scorecard.ts        # Offscreen Canvas PNG generator for the HR Rejection / Human Audit Card
    audio/
      comedyAudio.ts      # Procedural bossa nova loop, gibberish voices, smash/chitter SFX
    ui/
      hud.ts              # Suspicion eye meter, raccoon mood trio, dialogue overlay, share modal
    main.ts
  ```

---

## 9. Acceptance Criteria & Verification Checklist

- [ ] **3-Raccoon Physics Feel Funny Yet Learnable:** Players can genuinely pass tasks with skill, yet every slip creates hilarious recoverable slapstick rather than frustrating insta-death.
- [ ] **All 3 Scenarios Playable End-to-End:** Job Interview, Grocery Checkout, and Fancy First Date each feature distinct interactive physics props and custom dialogue trees.
- [ ] **Feral Hijacks Actively Disrupt Controls:** Shiny objects and snacks visibly pull limbs/balance and trigger the `SPACE` shush counterplay + peeking raccoon eyes.
- [ ] **Peak-Chaos Viral Scorecard Works:** Every run (win or lose) captures an actual chaotic screenshot frame, renders a deadpan personalized HR/Human Audit PNG card, and supports one-click Download PNG + Copy Share Text.
- [ ] **Explosion Finale at 100% Suspicion:** Losing pops the trench coat open and scatters 3 physics-simulated raccoons across the room.
- [ ] **Automated Tests:** Unit tests covering scenario task completion transitions, suspicion clamping, dialogue scoring, and scorecard telemetry summary generation.
