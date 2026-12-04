# Telegrf website

**Deploying:** every push to `main` on GitHub is built and deployed by Cloudflare (Workers Builds on the
`telegrf` worker, settings in `wrangler.toml`). Nothing is pasted by hand any more. To go back to an earlier
version, use Deployments in the worker's Cloudflare page. Build locally with `npm run build`.

The Pantha Labs website (panthalabs.com) lives in `panthalabs/`, deployed the same way by its own worker.

# Telegrf

Rebuilt on November 27, 2026 from the version 117 website file (telegrf-site-v117.txt), after the working copy was lost.

- `www/`: the web app, taken unchanged from the version 117 website file.
- `worker-v117-original.js`: the version 117 website file itself. Its server part (passes, numbers, support, admin) is reused unchanged by the build tool.
- `tools/make-site-worker.mjs`: builds the website file from `www/` (writes `cher-site-worker.js`). `--local <origin> <peerHost> <peerPort>` makes a test copy with raised limits. Never upload a test copy.
- `tools/translations/v117/`, `v118/`: translation scripts.
- Not recovered yet: the Android and iPhone projects and the Android signing key. They can be rebuilt from Telegrf-11.7.apk with a new signing key, which is fine because the app isn't in the stores yet.
- The full change history before v118 was in the old README. `README-early.md` is an early copy.

## v124: what to expect when calling abroad
- Terms of Service, section 5: new item "Calls in other countries and on restricted networks" (the relay gets
  through ordinary network blocks, not deliberate ones; local laws and licensing are the user's to follow; no
  promise it works everywhere). Effective date now December 4, 2026.
- Guide: new help item "Calls won't connect in another country".

## v123: voice calls
- A Voice call button beside Video (in the round buttons on phones, under the Video button on larger screens)
  starts the same call with only the microphone. A blank picture stands in for the camera, so anyone can turn
  theirs on later without the call restarting. The call is marked `voice: 1` so the other side is asked
  "Join" (voice only, the main button) or "Join with video". Older pages just see an ordinary video invite.

## v122: typing in the same line together
- A typed line goes on the board with its first letter and stays there while it's typed or changed; nobody's
  typing hides it any more. Each change is a small edit (insert / delete) sent as `tco` to the person showing the
  board, who orders the edits, adjusts any that crossed (operational transform: `coTp`/`coXl`), and passes them on
  as `tcs`; `tcz` restarts someone who fell behind. Each text mark carries a version (`tv`). Each person has at most
  one edit waiting at a time, the rest wait behind it, so everyone ends with the same line.
- Esc now just stops typing (the change is kept, as it is for everyone else); Undo puts the old words back.
- v120's `dtyp` live preview is still shown when it comes from an older page, but isn't sent any more.

## v121: editing typed lines, party games move on, no more reopened calls
- Chalkboard and documents: click a typed line with T (or double-click it with the pointer or move tool) to edit it
  in place, caret where you clicked. Others see the edit live. Enter or choosing another tool keeps the change, Esc
  puts the line back, clearing the whole line removes it. Undo/Redo treat an edit as one step.
- Would You Rather and Trivia: once everyone has answered, the host's page moves to the next question after 5 or 6
  seconds; anyone (not only the host) can press Next question then. Moves carry the round number so two presses
  never skip two questions.
- Calls: `staleCheck()` ends a call when nobody in it has been heard from for AWAY_T()[1] + 30 s (4.5 minutes). It
  runs every tick (including on a hidden page), when the page comes back (visibilitychange, pageshow, focus, online,
  resume), and when a reconnect opens. Before, a computer that slept, or a page on a hidden or locked screen,
  kept the call and reconnected when one side came back, reopening a call the other person had walked away from.

## v120: working together on the chalkboard, Redo, switching games
- Chalkboard and documents: typing shows on everyone's screen as it is typed (a new `dtyp` message; older versions
  ignore it and still get the finished line). Unfinished words show with a cursor, are left out of saved PDFs, and go
  away if the typist presses Esc or leaves the call. So a teacher can type "10 + 10 =" and a student can finish it.
- Redo button beside Undo (also Ctrl+Y and Ctrl+Shift+Z). Undo and Redo each give back the step that reverses them.
- Games: opening Game mode always shows the list of games (with Back to the game), so a finished game no longer stays
  on screen. After a game is over or you've left it, anyone (not just the host) can start the next one, and the old
  host's screen switches to it.

## v119: laptops with a touchpad and no mouse
- Live reactions: on laptops and computers the box is wider (8 or 10 across) and taller, with group buttons above it
  (Signals, Reactions, Hype...) that jump straight to a group. The arrow keys move between reactions; opening it from
  the keyboard puts you on the first one.
- Every row that scrolls sideways (effects, filter options, document tabs, class bar, broadcast tabs, contact labels)
  now moves with an ordinary two-finger up/down swipe, and shows a thin scrollbar that can be dragged. The Showtime
  messages and the desktop side panel show a thin scrollbar too. Phones are unchanged.

## v118: sharper video from Android phones, connection details
- With no effect on, video calls and Showtime now send the camera's own video to the other person, instead of the copy redrawn by the effects layer. Redrawing every frame through WebGL was too heavy for some Android phones (OnePlus Open in Chrome), which then sent small, blurry video. The effects copy is sent only while an effect is on, and senders switch on every effect change (FX 'change' event, `fxRoute()`).
- With no effect, the effects layer does a plain 2D copy for your own preview instead of the full WebGL pass (`fx.js` `frame()`).
- Video senders use degradationPreference 'balanced', and one-on-one calls get up to 2.5 Mbps (class mode keeps its own limits).
- Tap the green status at the top of a call for Connection details: the size, fps, data rate and video format sent and received, and whether the sending phone is held back by its processor or by the connection (from `getStats`).
- 9 new strings in 19 languages. Guide: "Video is frozen or blurry" explains Connection details.
- Test: qa2/vq.mjs (local website + PeerJS server + fake camera). It checks the camera's own video goes out at 1280×720, switches to the effects copy and back, the other side receives 1280×720, and the details panel.
