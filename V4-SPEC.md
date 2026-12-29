# Stomp and Boogie — V4 Pivot Spec
_Written 2026-12-28 from Chris's direction. Status: SPEC ONLY — no build started. Chris's go starts slice 1._

## The pivot (Chris's words, organized)
Stop centering the separate 3D dancer. **The player's own mapped body on screen is the character.** The neon skeleton preview is what the kids actually loved most — V4 makes it the star, with themed skins/costumes drawn over the player's skeleton, and keeps the characters/customization they also liked.

## Requirements
1. **Player-mapped body on screen** — your skeleton drives your on-screen character live. Neon skeleton is a first-class mode, not a debug preview.
2. **Themes with real depth (10x)** — astronaut; monster trucks / mudding / off-road backgrounds and content; princess features 10x deeper; boy-stuff themes equally deep. Per-theme: stage/background, costume/skin set, move flavor, song picks.
3. **Player height adjustment** — manual size control plus auto-fit from measured body proportions (kids vs adults on the same screen).
4. **Multiplayer: co-op AND competitive, 1–2 and 1–4 players.** Wide-angle camera fits a lot of people.
5. **No identity swaps (hard requirement)** — with several people on screen, each character stays attached to its person, even when people stand close or cross. Chris's mechanism: **a photo check-in before the song** — each player gets photographed/enrolled, and the system uses that to keep identities straight.
6. **Keep from V3:** characters + customization options (kids liked them), 11 songs, offline-only, webcam on localhost.

## Identity-lock design (the no-swap problem)
MediaPipe returns poses per frame with NO persistent identity — raw multi-pose WILL swap people when they cross. V4 layers three defenses:
- **Photo check-in (Chris's idea):** before the song, each player steps in one at a time, gets a snapshot + a color/appearance signature (shirt colors per body region) tied to their character, name, and slot.
- **Continuity matching:** frame to frame, each new skeleton is matched to the previous frame's by joint positions (nearest-match assignment), so identity rides on movement continuity, not detection order.
- **Re-acquisition:** if a player is lost (occlusion, left frame), the appearance signature from check-in re-matches them when they reappear instead of stealing someone else's character.
- **Play zones (supporting):** optional floor lanes per player slot; crossing out of zone is allowed, zones just bias the matching.
Honest limit: with heavy, sustained occlusion (two kids hugging in front of the camera) a brief mix-up is still possible; the design goal is swaps are rare, self-correct within a second, and never permanent for the rest of the song.

## Tracker upgrade path (from the V3 diagnosis)
- Now: pose_landmarker_lite, 1 pose, no smoothing.
- V4: pose_landmarker_full (or heavy for 1–2P), numPoses up to 4, landmark smoothing (One Euro filter) to kill jitter.
- Performance rule: model size adapts to player count (heavy for 1–2P, full/lite for 3–4P) so frame rate holds on a normal laptop.
- Alternative evaluated in research: TFJS MoveNet MultiPose (has built-in track IDs) — fewer landmarks (17 vs 33), no z-depth. MediaPipe stays primary unless testing says otherwise.

## Build slices (recommended order)
1. **Multiplayer neon skeleton + identity lock** — multi-pose tracking, smoothing, photo check-in, continuity matching, height scaling. This is the pivot's core and the part the kids already love.
2. **Themed skins + stages** — astronaut, monster-truck/mudding, princess packs drawn over the skeleton; backgrounds per theme.
3. **Co-op + competitive modes** — shared combo/team score vs per-player scoring, results screen per player.
4. **Chart/mapping polish** — per-song move mapping tuned to the new tracker.

## Open (parked, not blocking slice 1)
- 3D rigged character (Meshy) — demoted by the pivot; the menu dancer can stay as-is.
- Song additions per theme (licensing = Chris's own files only, as now).
