// Stomp and Boogie: Shredded Rug Edition (Version 3)
// 100% Offline MediaPipe PoseLandmarker + Live 3D Character Mirroring + Neon Skeleton Overlay
// Automatic fallback to Calibrated 7-Zone + Head-Sway Motion Detection when MediaPipe/WebGL2 is unavailable

const SKELETON_CONNECTIONS = [
  [11, 12], // shoulders
  [11, 13], [13, 15], // left arm
  [12, 14], [14, 16], // right arm
  [11, 23], [12, 24], [23, 24], // torso
  [23, 25], [25, 27], // left leg
  [24, 26], [26, 28], // right leg
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class MotionTracker {
  constructor() {
    this.stream = null;
    this.track = null;
    this.videoEl = null;
    this.active = false;
    this.status = "idle"; // idle | ready | no-camera | denied
    this.errorMsg = "";
    this.deviceId = "";
    this.zoomCaps = null;

    // Offline MediaPipe Pose state
    this.poseLandmarker = null;
    this.poseLoading = null;
    this.poseReady = false;
    this.poseError = "";
    this.mode = "zones"; // "mediapipe" | "zones"
    this.lastVideoTime = -1;
    this.landmarks = null; // mirrored normalized landmarks [{x, y, z, visibility}]
    this.prevLm = null;

    // Smoothed live player pose angles for continuous 3D dancer mirroring
    this.livePose = {
      active: false,
      leftArmRaise: 0,   // -1 (down) .. 0 (level) .. +1 (high up)
      rightArmRaise: 0,  // -1 .. +1
      leftArmOut: 0,     // 0 .. 1 (pointing left on mirrored screen)
      rightArmOut: 0,    // 0 .. 1 (pointing right on mirrored screen)
      headTilt: 0,       // -1 .. +1
      torsoShift: 0,     // -1 .. +1
      clapEnergy: 0,     // 0 .. 1
      stompEnergy: 0,    // 0 .. 1
      kneeLift: 0        // -1 (left) .. +1 (right)
    };

    // Offscreen low-res work canvas (160x90 exact 16:9 for ultra-fast CPU calibration & fallback)
    this.w = 160;
    this.h = 90;
    this.workCanvas = document.createElement("canvas");
    this.workCanvas.width = this.w;
    this.workCanvas.height = this.h;
    this.workCtx = this.workCanvas.getContext("2d", { willReadFrequently: true });
    this.prevFrame = null;

    // Calibrated normalized rug box [0..1]
    this.box = { x: 0.18, y: 0.08, w: 0.64, h: 0.84 };
    this.sensitivity = 1.0;

    // Zone energies (used by Floor Setup meters & fallback detector)
    this.zones = {
      head: 0,
      top: 0,
      left: 0,
      right: 0,
      center: 0,
      bottom: 0,
      full: 0
    };
    this.lastHeadCentroidX = 0.5;
    this.headSwayEnergy = 0;

    // Live full-frame motion bounds (for working 3-step Rug Calibration!)
    this.activeBounds = {
      active: false,
      minX: 0.5,
      maxX: 0.5,
      minY: 0.5,
      maxY: 0.5,
      cx: 0.5,
      cy: 0.5,
      energy: 0
    };

    // Cooldowns per move
    this.cooldowns = {};
    this.lastDetectedMove = null;
    this.lastDetectedAt = 0;
    this._prevShoulderWidth = 0;
    this._prevWristDist = 0.5;
  }

  async initPoseLandmarker() {
    if (this.poseReady && this.poseLandmarker) return true;
    if (this.poseLoading) return this.poseLoading;

    this.poseLoading = (async () => {
      try {
        const mod = await import("../vendor/mediapipe/vision_bundle.mjs");
        const { FilesetResolver, PoseLandmarker } = mod;
        const vision = await FilesetResolver.forVisionTasks("vendor/mediapipe/wasm");

        const createWithDelegate = async (delegate) =>
          PoseLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: "vendor/mediapipe/pose_landmarker_lite.task",
              delegate
            },
            runningMode: "VIDEO",
            numPoses: 1,
            minPoseDetectionConfidence: 0.42,
            minPosePresenceConfidence: 0.42,
            minTrackingConfidence: 0.42
          });

        try {
          this.poseLandmarker = await createWithDelegate("GPU");
        } catch {
          this.poseLandmarker = await createWithDelegate("CPU");
        }

        this.poseReady = true;
        this.mode = "mediapipe";
        this.poseError = "";
        return true;
      } catch (err) {
        this.poseReady = false;
        this.mode = "zones";
        this.poseError = err?.message || "Offline pose model fallback active";
        return false;
      } finally {
        this.poseLoading = null;
      }
    })();

    return this.poseLoading;
  }

  setProfile(profile) {
    if (!profile) return;
    this.box = {
      x: clamp(Number(profile.x ?? 0.18), 0.02, 0.85),
      y: clamp(Number(profile.y ?? 0.08), 0.02, 0.85),
      w: clamp(Number(profile.w ?? 0.64), 0.15, 0.96),
      h: clamp(Number(profile.h ?? 0.84), 0.15, 0.96)
    };
    this.sensitivity = clamp(Number(profile.sensitivity ?? 1.0), 0.4, 2.2);
  }

  async listCameras() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return [];
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices
        .filter((d) => d.kind === "videoinput")
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Webcam ${idx + 1}`
        }));
    } catch {
      return [];
    }
  }

  async start(deviceId = "", videoEl = null) {
    this.stop();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.status = "no-camera";
      this.errorMsg = "Camera API not available in this browser.";
      return false;
    }
    this.deviceId = deviceId || "";
    const videoConstraints = {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      aspectRatio: { ideal: 16 / 9 },
      facingMode: "user"
    };
    if (this.deviceId) {
      videoConstraints.deviceId = { exact: this.deviceId };
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
      this.track = this.stream.getVideoTracks()[0] || null;
      this.zoomCaps = null;

      // Default to widest hardware zoom if Logitech camera supports it
      if (this.track && typeof this.track.getCapabilities === "function") {
        try {
          const caps = this.track.getCapabilities();
          if (caps && caps.zoom && typeof caps.zoom.min === "number" && typeof caps.zoom.max === "number") {
            this.zoomCaps = {
              min: caps.zoom.min,
              max: caps.zoom.max,
              step: caps.zoom.step || 0.1,
              value: caps.zoom.min
            };
            await this.setZoom(caps.zoom.min);
          }
        } catch {}
      }

      if (videoEl) this.attachVideo(videoEl);
      this.active = true;
      this.status = "ready";
      this.errorMsg = "";
      this.prevFrame = null;
      this.lastVideoTime = -1;

      // Kick off offline MediaPipe Pose initialization in background
      this.initPoseLandmarker();
      return true;
    } catch (err) {
      this.status = err && err.name === "NotAllowedError" ? "denied" : "no-camera";
      this.errorMsg = err?.message || "No webcam detected (keyboard fallback ready).";
      this.active = false;
      return false;
    }
  }

  getZoomCapabilities() {
    return this.zoomCaps;
  }

  async setZoom(val) {
    if (!this.track || !this.zoomCaps) return false;
    const clamped = clamp(Number(val), this.zoomCaps.min, this.zoomCaps.max);
    try {
      await this.track.applyConstraints({ advanced: [{ zoom: clamped }] });
      this.zoomCaps.value = clamped;
      return true;
    } catch {
      return false;
    }
  }

  attachVideo(videoEl) {
    this.videoEl = videoEl;
    if (videoEl && this.stream) {
      if (videoEl.srcObject !== this.stream) {
        videoEl.srcObject = this.stream;
      }
      videoEl.muted = true;
      videoEl.playsInline = true;
      const p = videoEl.play();
      if (p && p.catch) p.catch(() => {});
    }
  }

  stop() {
    this.active = false;
    if (this.stream) {
      for (const t of this.stream.getTracks()) t.stop();
      this.stream = null;
      this.track = null;
    }
    this.zoomCaps = null;
    this.prevFrame = null;
    this.landmarks = null;
    this.prevLm = null;
    this.livePose.active = false;
  }

  getLivePose() {
    return this.livePose;
  }

  sample(nowMs = performance.now()) {
    if (!this.active || !this.videoEl || this.videoEl.readyState < 2) {
      this.activeBounds.active = false;
      this.livePose.active = false;
      return null;
    }

    // 1. Always run fast 160x90 zone pass (keeps 3-step Auto Calibration bounds & fallback meters alive)
    const zoneMove = this._sampleZones(nowMs);

    // 2. Run Offline MediaPipe PoseLandmarker when ready
    if (this.poseReady && this.poseLandmarker) {
      const vt = this.videoEl.currentTime;
      if (vt !== this.lastVideoTime) {
        this.lastVideoTime = vt;
        try {
          const result = this.poseLandmarker.detectForVideo(this.videoEl, nowMs);
          const raw = result?.landmarks?.[0] || null;
          if (raw && raw.length >= 29) {
            // Mirror X so it matches the mirrored webcam living-room view
            const mirrored = raw.map((lm) => ({
              x: 1 - lm.x,
              y: lm.y,
              z: lm.z || 0,
              visibility: lm.visibility ?? 1
            }));
            this.landmarks = mirrored;
            const poseMove = this._analyzePose(mirrored, nowMs);
            this.prevLm = mirrored;
            if (poseMove) return poseMove;
            // Allow zone stomp/clap assist if lower body is cropped out of webcam frame
            if (zoneMove === "stomp" && (mirrored[27].visibility < 0.4 && mirrored[28].visibility < 0.4)) {
              return "stomp";
            }
            return null;
          } else {
            this.landmarks = null;
            this.livePose.active = false;
          }
        } catch {
          // If MediaPipe errors on a frame, silently fall back to zone move
        }
      }
      return null;
    }

    // 3. Fallback: derive approximate livePose from 7-zone energies so 3D dancer still reacts!
    const z = this.zones;
    this.livePose.active = (z.top + z.left + z.right + z.center + z.bottom + z.head) > 0.15;
    this.livePose.leftArmRaise = lerp(this.livePose.leftArmRaise, z.top * 0.9 + z.left * 0.4 - 0.15, 0.25);
    this.livePose.rightArmRaise = lerp(this.livePose.rightArmRaise, z.top * 0.9 + z.right * 0.4 - 0.15, 0.25);
    this.livePose.leftArmOut = lerp(this.livePose.leftArmOut, z.left, 0.25);
    this.livePose.rightArmOut = lerp(this.livePose.rightArmOut, z.right, 0.25);
    this.livePose.headTilt = lerp(this.livePose.headTilt, (this.lastHeadCentroidX - 0.5) * 2.2, 0.25);
    this.livePose.torsoShift = lerp(this.livePose.torsoShift, (z.right - z.left) * 0.8, 0.2);
    this.livePose.clapEnergy = lerp(this.livePose.clapEnergy, z.center, 0.3);
    this.livePose.stompEnergy = lerp(this.livePose.stompEnergy, z.bottom, 0.3);

    return zoneMove;
  }

  _analyzePose(lm, nowMs) {
    // Key mirrored landmarks:
    // 0: nose, 7/8: ears, 11/12: shoulders (in mirrored view: 12 is viewer-left, 11 is viewer-right!)
    // Let's sort shoulders by screen X so left/right ALWAYS match the player's living-room mirror view!
    const nose = lm[0];
    const sA = lm[11], sB = lm[12];
    const eA = lm[13], eB = lm[14];
    const wA = lm[15], wB = lm[16];
    const hA = lm[23], hB = lm[24];
    const kA = lm[25], kB = lm[26];
    const aA = lm[27], aB = lm[28];

    // Screen-left = smaller x, screen-right = larger x
    const aIsLeft = sA.x <= sB.x;
    const lSh = aIsLeft ? sA : sB;
    const rSh = aIsLeft ? sB : sA;
    const lEl = aIsLeft ? eA : eB;
    const rEl = aIsLeft ? eB : eA;
    const lWr = aIsLeft ? wA : wB;
    const rWr = aIsLeft ? wB : wA;
    const lHip = aIsLeft ? hA : hB;
    const rHip = aIsLeft ? hB : hA;
    const lKnee = aIsLeft ? kA : kB;
    const rKnee = aIsLeft ? kB : kA;
    const lAnk = aIsLeft ? aA : aB;
    const rAnk = aIsLeft ? aB : aA;

    const shoulderMidX = (lSh.x + rSh.x) * 0.5;
    const shoulderMidY = (lSh.y + rSh.y) * 0.5;
    const shoulderW = Math.max(0.06, Math.abs(rSh.x - lSh.x));
    const hipMidY = (lHip.y + rHip.y) * 0.5;

    // Normalized live pose metrics for 3D character mirroring
    const lRaiseRaw = clamp((lSh.y - lWr.y) / (shoulderW * 1.45), -0.9, 1.15);
    const rRaiseRaw = clamp((rSh.y - rWr.y) / (shoulderW * 1.45), -0.9, 1.15);
    const lOutRaw = clamp((lSh.x - lWr.x) / (shoulderW * 1.35), 0, 1.2);
    const rOutRaw = clamp((rWr.x - rSh.x) / (shoulderW * 1.35), 0, 1.2);
    const headTiltRaw = clamp((nose.x - shoulderMidX) / (shoulderW * 0.55), -1, 1);
    const torsoShiftRaw = clamp((shoulderMidX - (this.box.x + this.box.w * 0.5)) / Math.max(0.15, this.box.w * 0.45), -1, 1);

    const wristDist = Math.hypot(lWr.x - rWr.x, lWr.y - rWr.y) / shoulderW;
    const wristClosing = Math.max(0, this._prevWristDist - wristDist);
    this._prevWristDist = wristDist;
    const clapRaw = wristDist < 0.72 && lWr.y < hipMidY + 0.05 && rWr.y < hipMidY + 0.05
      ? clamp((0.85 - wristDist) * 1.4 + wristClosing * 2.0, 0, 1)
      : 0;

    // Knee / Ankle stomp detection
    let stompRaw = 0;
    let kneeLiftRaw = 0;
    if (this.prevLm) {
      const pKA = this.prevLm[25], pKB = this.prevLm[26];
      const pAA = this.prevLm[27], pAB = this.prevLm[28];
      const pLAnk = aIsLeft ? pAA : pAB;
      const pRAnk = aIsLeft ? pAB : pAA;
      const pLKnee = aIsLeft ? pKA : pKB;
      const pRKnee = aIsLeft ? pKB : pKA;

      const ankVel = Math.max(
        lAnk.visibility > 0.35 ? Math.abs(lAnk.y - pLAnk.y) : 0,
        rAnk.visibility > 0.35 ? Math.abs(rAnk.y - pRAnk.y) : 0
      );
      const kneeVel = Math.max(
        lKnee.visibility > 0.35 ? Math.abs(lKnee.y - pLKnee.y) : 0,
        rKnee.visibility > 0.35 ? Math.abs(rKnee.y - pRKnee.y) : 0
      );
      const hipBounce = Math.abs(hipMidY - (this.prevLm[23].y + this.prevLm[24].y) * 0.5);
      stompRaw = clamp((ankVel * 14 + kneeVel * 11 + hipBounce * 8) * this.sensitivity, 0, 1.2);
      if (lKnee.visibility > 0.35 && rKnee.visibility > 0.35) {
        kneeLiftRaw = clamp((rKnee.y - lKnee.y) / (shoulderW * 0.7), -1, 1);
      }
    }

    // Smooth livePose for buttery 3D dancer mirroring
    const sm = 0.34;
    this.livePose.active = true;
    this.livePose.leftArmRaise = lerp(this.livePose.leftArmRaise, lRaiseRaw, sm);
    this.livePose.rightArmRaise = lerp(this.livePose.rightArmRaise, rRaiseRaw, sm);
    this.livePose.leftArmOut = lerp(this.livePose.leftArmOut, lOutRaw, sm);
    this.livePose.rightArmOut = lerp(this.livePose.rightArmOut, rOutRaw, sm);
    this.livePose.headTilt = lerp(this.livePose.headTilt, headTiltRaw, sm);
    this.livePose.torsoShift = lerp(this.livePose.torsoShift, torsoShiftRaw, 0.22);
    this.livePose.clapEnergy = lerp(this.livePose.clapEnergy, clapRaw, 0.4);
    this.livePose.stompEnergy = lerp(this.livePose.stompEnergy, stompRaw, 0.4);
    this.livePose.kneeLift = lerp(this.livePose.kneeLift, kneeLiftRaw, 0.3);

    // Update zone meters so Floor Setup UI stays informative in MediaPipe mode too
    this.zones.top = clamp((Math.max(0, lRaiseRaw) + Math.max(0, rRaiseRaw)) * 0.55, 0, 1);
    this.zones.left = clamp(lOutRaw, 0, 1);
    this.zones.right = clamp(rOutRaw, 0, 1);
    this.zones.center = clamp(clapRaw, 0, 1);
    this.zones.bottom = clamp(Math.max(stompRaw, this.zones.bottom * 0.6), 0, 1);
    this.zones.head = clamp(Math.abs(headTiltRaw), 0, 1);

    // Spin detection: rapid shoulder-width collapse (turning sideways)
    const shDrop = this._prevShoulderWidth > 0.08 ? (this._prevShoulderWidth - shoulderW) / this._prevShoulderWidth : 0;
    this._prevShoulderWidth = lerp(this._prevShoulderWidth || shoulderW, shoulderW, 0.25);

    // Move trigger rules with kid-friendly thresholds & sensitivity scaling
    const sens = this.sensitivity;
    const canFire = (m, cd = 340) => nowMs - (this.cooldowns[m] || 0) > cd;
    let detected = null;

    const handsUp = lRaiseRaw > 0.48 / sens && rRaiseRaw > 0.48 / sens;
    const clapHit = clapRaw > 0.56 / sens && (wristClosing > 0.06 || wristDist < 0.42);
    const pointLeft = lOutRaw > 0.65 / sens && lOutRaw > rOutRaw + 0.25 && !handsUp;
    const pointRight = rOutRaw > 0.65 / sens && rOutRaw > lOutRaw + 0.25 && !handsUp;
    const stompHit = stompRaw > 0.52 / sens;
    const spinHit = (shDrop > 0.36 / sens && shoulderW < 0.14) || (this.zones.full > 0.72 && lOutRaw > 0.4 && rOutRaw > 0.4);
    let headSwayHit = false;
    if (this.prevLm && !handsUp) {
      const noseVel = Math.abs(nose.x - this.prevLm[0].x) / shoulderW;
      headSwayHit = Math.abs(headTiltRaw) > 0.48 / sens || noseVel > 0.16 / sens;
    }

    if (spinHit && canFire("spin", 600)) detected = "spin";
    else if (handsUp && canFire("up", 380)) detected = "up";
    else if (clapHit && canFire("clap", 350)) detected = "clap";
    else if (stompHit && canFire("stomp", 360)) detected = "stomp";
    else if (pointLeft && canFire("left", 340)) detected = "left";
    else if (pointRight && canFire("right", 340)) detected = "right";
    else if (headSwayHit && canFire("sway", 400)) detected = "sway";

    if (detected) {
      this.cooldowns[detected] = nowMs;
      this.lastDetectedMove = detected;
      this.lastDetectedAt = nowMs;
    }
    return detected;
  }

  _sampleZones(nowMs) {
    const ctx = this.workCtx;
    // Draw mirrored so left/right matches player's living room view
    ctx.save();
    ctx.translate(this.w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(this.videoEl, 0, 0, this.w, this.h);
    ctx.restore();

    const frame = ctx.getImageData(0, 0, this.w, this.h).data;
    if (!this.prevFrame) {
      this.prevFrame = new Uint8ClampedArray(frame);
      return null;
    }

    const prev = this.prevFrame;
    const bx = Math.floor(this.box.x * this.w);
    const by = Math.floor(this.box.y * this.h);
    const bw = Math.max(8, Math.floor(this.box.w * this.w));
    const bh = Math.max(8, Math.floor(this.box.h * this.h));

    let topL = 0, topR = 0, topCnt = 0;
    let leftSum = 0, leftCnt = 0;
    let rightSum = 0, rightCnt = 0;
    let centerSum = 0, centerCnt = 0;
    let botSum = 0, botCnt = 0;
    let headSum = 0, headCnt = 0, headWeightedX = 0;

    let fMinX = 1, fMaxX = 0, fMinY = 1, fMaxY = 0;
    let fWeight = 0, fSumX = 0, fSumY = 0;

    const pixDiffThreshold = 26 / Math.max(0.5, this.sensitivity);

    for (let y = 0; y < this.h; y += 2) {
      for (let x = 0; x < this.w; x += 2) {
        const idx = (y * this.w + x) * 4;
        const diff =
          (Math.abs(frame[idx] - prev[idx]) +
            Math.abs(frame[idx + 1] - prev[idx + 1]) +
            Math.abs(frame[idx + 2] - prev[idx + 2])) /
          3;
        prev[idx] = frame[idx];
        prev[idx + 1] = frame[idx + 1];
        prev[idx + 2] = frame[idx + 2];

        const activePix = diff > pixDiffThreshold ? diff : 0;

        if (activePix > 0) {
          const fx = x / this.w;
          const fy = y / this.h;
          if (fx < fMinX) fMinX = fx;
          if (fx > fMaxX) fMaxX = fx;
          if (fy < fMinY) fMinY = fy;
          if (fy > fMaxY) fMaxY = fy;
          fSumX += fx * activePix;
          fSumY += fy * activePix;
          fWeight += activePix;
        }

        if (x >= bx && x < bx + bw && y >= by && y < by + bh) {
          const rx = (x - bx) / bw;
          const ry = (y - by) / bh;

          if (ry < 0.27 && rx >= 0.30 && rx <= 0.70) {
            headSum += activePix;
            headWeightedX += rx * activePix;
            headCnt++;
          }
          if (ry < 0.30) {
            if (rx < 0.5) topL += activePix;
            else topR += activePix;
            topCnt++;
          }
          if (rx < 0.32 && ry >= 0.20 && ry <= 0.74) {
            leftSum += activePix;
            leftCnt++;
          }
          if (rx > 0.68 && ry >= 0.20 && ry <= 0.74) {
            rightSum += activePix;
            rightCnt++;
          }
          if (rx >= 0.30 && rx <= 0.70 && ry >= 0.28 && ry <= 0.64) {
            centerSum += activePix;
            centerCnt++;
          }
          if (ry > 0.72) {
            botSum += activePix;
            botCnt++;
          }
        }
      }
    }

    if (fWeight > 280) {
      this.activeBounds = {
        active: true,
        minX: fMinX,
        maxX: fMaxX,
        minY: fMinY,
        maxY: fMaxY,
        cx: fSumX / fWeight,
        cy: fSumY / fWeight,
        energy: Math.min(1, fWeight / 12000)
      };
    } else {
      this.activeBounds.active = false;
      this.activeBounds.energy = 0;
    }

    const scale = 0.055 * this.sensitivity;
    const zTop = ((topL + topR) / Math.max(1, topCnt)) * scale;
    const zLeft = (leftSum / Math.max(1, leftCnt)) * scale;
    const zRight = (rightSum / Math.max(1, rightCnt)) * scale;
    const zCenter = (centerSum / Math.max(1, centerCnt)) * scale;
    const zBottom = (botSum / Math.max(1, botCnt)) * scale;
    const zHead = (headSum / Math.max(1, headCnt)) * scale;

    if (headSum > 140) {
      const hcx = headWeightedX / headSum;
      const shift = Math.abs(hcx - this.lastHeadCentroidX);
      this.lastHeadCentroidX = hcx;
      this.headSwayEnergy = Math.min(1.5, this.headSwayEnergy * 0.6 + shift * 8.5 * this.sensitivity);
    } else {
      this.headSwayEnergy *= 0.78;
    }

    const zFull = (zLeft + zCenter + zRight + zTop) / 4;
    this.zones = {
      head: Math.min(1, Math.max(zHead * 0.5, this.headSwayEnergy)),
      top: Math.min(1, zTop),
      left: Math.min(1, zLeft),
      right: Math.min(1, zRight),
      center: Math.min(1, zCenter),
      bottom: Math.min(1, zBottom),
      full: Math.min(1, zFull)
    };

    const canFire = (m, cd = 320) => nowMs - (this.cooldowns[m] || 0) > cd;
    let detected = null;

    if (zFull > 0.68 && zLeft > 0.45 && zRight > 0.45 && canFire("spin", 550)) {
      detected = "spin";
    } else if (zTop > 0.52 && topL > 90 && topR > 90 && canFire("up", 340)) {
      detected = "up";
    } else if (this.headSwayEnergy > 0.52 && zTop < 0.42 && canFire("sway", 380)) {
      detected = "sway";
    } else if (zBottom > 0.50 && canFire("stomp", 340)) {
      detected = "stomp";
    } else if (zLeft > 0.48 && zLeft > zRight * 1.25 && canFire("left", 320)) {
      detected = "left";
    } else if (zRight > 0.48 && zRight > zLeft * 1.25 && canFire("right", 320)) {
      detected = "right";
    } else if (zCenter > 0.52 && canFire("clap", 320)) {
      detected = "clap";
    }

    if (detected) {
      this.cooldowns[detected] = nowMs;
      this.lastDetectedMove = detected;
      this.lastDetectedAt = nowMs;
    }
    return detected;
  }

  drawSkeleton(canvasEl, activeMove = null) {
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const cw = Math.max(160, Math.round(rect.width || 240));
    const ch = Math.max(90, Math.round(rect.height || 135));
    if (canvasEl.width !== cw || canvasEl.height !== ch) {
      canvasEl.width = cw;
      canvasEl.height = ch;
    }
    const ctx = canvasEl.getContext("2d");
    ctx.clearRect(0, 0, cw, ch);

    const lm = this.landmarks;
    if (!lm || lm.length < 29) return;

    const glowColor = activeMove ? "#FFB703" : "#00F5D4";
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = activeMove ? 14 : 8;

    // Draw bones
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = Math.max(2.2, cw * 0.013);
    for (const [a, b] of SKELETON_CONNECTIONS) {
      const pA = lm[a];
      const pB = lm[b];
      if (!pA || !pB || pA.visibility < 0.25 || pB.visibility < 0.25) continue;
      ctx.beginPath();
      ctx.moveTo(pA.x * cw, pA.y * ch);
      ctx.lineTo(pB.x * cw, pB.y * ch);
      ctx.stroke();
    }

    // Draw glowing head circle
    const nose = lm[0];
    if (nose && nose.visibility > 0.25) {
      ctx.beginPath();
      ctx.arc(nose.x * cw, nose.y * ch, Math.max(6, cw * 0.042), 0, Math.PI * 2);
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = Math.max(2, cw * 0.01);
      ctx.stroke();
    }

    // Draw key joints
    const keyJoints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
    for (const idx of keyJoints) {
      const p = lm[idx];
      if (!p || p.visibility < 0.25) continue;
      ctx.beginPath();
      ctx.arc(p.x * cw, p.y * ch, Math.max(2.6, cw * 0.015), 0, Math.PI * 2);
      ctx.fillStyle = idx === 15 || idx === 16 ? "#FFB703" : "#FFFFFF";
      ctx.fill();
    }
    ctx.restore();
  }

  getActiveMotionBounds() {
    return this.activeBounds;
  }
}
