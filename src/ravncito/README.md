# Ravncito

Ravn's mascot, as a vector puppet. `puppet.js`, `shapes.js`, `anim.js`, `stage.js` and the two sneaker images are copied unchanged from the Ravn `video-intelligence` plugin (`skills/animated-video/assets/ravncito/`), where they were traced from the Ravncito sticker and written at Ravn. Read that plugin's `ravncito/README.md` for the full API.

The app only uses them through `src/buddy.js`, which draws him in a small canvas on the reading bar and maps app events (reading, listening, a graded sentence, a finished story) to his animations.

To update him, copy the four files and `parts/legL.png`, `parts/legR.png` from the plugin again.
