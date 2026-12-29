// Stomp and Boogie: Shredded Rug Edition (v2) — True Three.js 3D Stage & Articulated Dancer Engine
import * as THREE from "../vendor/three.module.js";
import {
  SKIN_TONES,
  COSTUMES,
  RUG_COLORS,
  STAGES,
  HAIR_COLORS,
  QUALITY_PRESETS
} from "./data.js";

function findById(list, id) {
  return list.find((x) => x.id === id) || list[0];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function damp(cur, target, lambda, dt) {
  return lerp(cur, target, 1 - Math.exp(-lambda * dt));
}

export class Dancer3DScene {
  constructor(containerEl, options = {}) {
    this.container = containerEl;
    this.interactive = !!options.interactive;
    this.qualityId = options.quality || "high";
    this.targetFps = options.targetFps || "auto";
    this._fpsAccum = 0;
    this.profile = options.profile || null;
    this.stageId = options.stageId || "disco";
    this.active = true;
    this.rafId = null;
    this.lastTime = performance.now();
    this.elapsed = 0;
    this.beatPhase = 0;
    this.beatPulse = 0;

    // Pose state
    this.currentMove = "idle";
    this.moveTimer = 0;
    this.moveDuration = 0.55;
    this.celebrateTimer = 0;
    this.orbitYaw = 0;
    this.targetOrbitYaw = 0;
    this.autoSpin = false;

    // Scene setup
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 100);
    this.camera.position.set(0, 1.55, 5.2);
    this.camera.lookAt(0, 1.15, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance"
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    this.container.innerHTML = "";
    this.container.appendChild(canvas);

    // Groups
    this.stageGroup = new THREE.Group();
    this.scene.add(this.stageGroup);
    this.dancerRoot = new THREE.Group();
    this.scene.add(this.dancerRoot);
    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);

    this.particles = [];
    this.beatRings = [];
    this.ambientMotes = [];
    this.animatedStageProps = [];
    this.spotCones = [];
    this.joints = {};
    this.livePose = null;
    this.moveBlend = 0;
    this.blinkTimer = 2.4;
    this.blinkPhase = 0;
    this.smileBoost = 0;
    this.outerGlowRing = null;

    this._setupLights();
    this.applyQuality(this.qualityId);
    this.setStage(this.stageId);
    if (this.profile) {
      this.setProfile(this.profile);
    }

    // Interactive 360 orbit in Backstage
    if (this.interactive) {
      this._bindOrbit(canvas);
    }

    // Rock-solid aspect ratio lock on every resize / fullscreen change
    this._onResize = () => this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    window.addEventListener("resize", this._onResize);
    document.addEventListener("fullscreenchange", this._onResize);
    this.resize();
    this._startLoop();
  }

  _bindOrbit(canvas) {
    let dragging = false;
    let lastX = 0;
    canvas.style.cursor = "grab";
    const down = (e) => {
      dragging = true;
      lastX = e.clientX ?? (e.touches && e.touches[0]?.clientX) ?? 0;
      canvas.style.cursor = "grabbing";
    };
    const move = (e) => {
      if (!dragging) return;
      const x = e.clientX ?? (e.touches && e.touches[0]?.clientX) ?? lastX;
      const dx = x - lastX;
      lastX = x;
      this.targetOrbitYaw += dx * 0.012;
    };
    const up = () => {
      dragging = false;
      canvas.style.cursor = "grab";
    };
    canvas.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    this._cleanupOrbit = () => {
      canvas.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xdce8ff, 0x2a1842, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff6e5, 1.55);
    this.keyLight.position.set(2.8, 6.2, 4.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 16;
    this.keyLight.shadow.camera.left = -2.8;
    this.keyLight.shadow.camera.right = 2.8;
    this.keyLight.shadow.camera.top = 3.2;
    this.keyLight.shadow.camera.bottom = -1.2;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.rimLightA = new THREE.PointLight(0xffb703, 2.2, 12);
    this.rimLightA.position.set(-2.6, 2.9, -1.8);
    this.scene.add(this.rimLightA);

    this.rimLightB = new THREE.PointLight(0xf15bb5, 2.2, 12);
    this.rimLightB.position.set(2.6, 2.8, -1.6);
    this.scene.add(this.rimLightB);

    this.fillLight = new THREE.PointLight(0xfff5eb, 1.4, 12);
    this.fillLight.position.set(0, 1.65, 3.8);
    this.scene.add(this.fillLight);

    // Warm golden back-rim light for crisp 3D silhouette separation
    this.warmRimLight = new THREE.DirectionalLight(0xffd27d, 1.05);
    this.warmRimLight.position.set(0, 4.2, -4.5);
    this.scene.add(this.warmRimLight);
  }

  setTargetFps(fps) {
    const n = fps === "auto" ? "auto" : Number(fps);
    this.targetFps = n === 30 || n === 60 || n === 120 ? n : "auto";
    this._fpsAccum = 0;
  }

  applyQuality(qualityId) {
    this.qualityId = QUALITY_PRESETS[qualityId] ? qualityId : "high";
    const q = QUALITY_PRESETS[this.qualityId];
    const dpr = Math.min(window.devicePixelRatio || 1, q.pixelRatioCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = q.shadows;
    this.keyLight.castShadow = q.shadows;
    if (q.shadows) {
      this.keyLight.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
    }
    for (const cone of this.spotCones) {
      cone.visible = q.spotCones;
    }
    this.resize();
  }

  resize() {
    if (!this.container) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(160, Math.floor(rect.width));
    const h = Math.max(120, Math.floor(rect.height));
    const aspect = w / h;
    this.camera.aspect = aspect;

    // Auto-frame full head-to-toe dancer + Shredded Rug cleanly with headroom at ANY aspect ratio
    const baseDist = this.interactive ? 4.55 : 5.25;
    const dist = aspect < 1.35 ? baseDist * (1.35 / Math.max(0.7, aspect)) : baseDist;
    this.camera.position.set(0, this.interactive ? 1.42 : 1.52, dist);
    this.camera.lookAt(0, this.interactive ? 1.12 : 1.08, 0);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _clearGroup(group) {
    while (group.children.length > 0) {
      const child = group.children.pop();
      child.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
  }

  setStage(stageId, rugColorId) {
    this.stageId = stageId || "disco";
    const st = findById(STAGES, this.stageId);
    const rugHex = findById(RUG_COLORS, rugColorId || this.profile?.rugColor || "gold").hex;

    this._clearGroup(this.stageGroup);
    this.animatedStageProps = [];
    this.spotCones = [];

    this.scene.background = new THREE.Color(st.skyTop);
    this.scene.fog = new THREE.FogExp2(st.fog, 0.048);
    this.rimLightA.color.set(st.spotA);
    this.rimLightB.color.set(st.spotB);

    // Gradient sky backdrop dome
    const skyCanvas = document.createElement("canvas");
    skyCanvas.width = 4;
    skyCanvas.height = 256;
    const sctx = skyCanvas.getContext("2d");
    const grad = sctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, st.skyTop);
    grad.addColorStop(0.65, st.skyBottom);
    grad.addColorStop(1, st.floorColor);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(24, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    this.stageGroup.add(skyDome);

    // Reflective main stage floor
    const floorMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(st.floorColor),
      roughness: 0.24,
      metalness: 0.15,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22
    });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.0, 0.3, 48), floorMat);
    floor.position.y = -0.15;
    floor.receiveShadow = true;
    this.stageGroup.add(floor);

    // Outer glowing stage rim
    const stageRim = new THREE.Mesh(
      new THREE.TorusGeometry(4.4, 0.055, 12, 64),
      new THREE.MeshStandardMaterial({
        color: st.accent,
        emissive: st.accent,
        emissiveIntensity: 0.75,
        roughness: 0.2
      })
    );
    stageRim.rotation.x = Math.PI / 2;
    stageRim.position.y = 0.02;
    this.stageGroup.add(stageRim);

    // Reactive secondary glowing floor ring around the Shredded Rug
    this.outerGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.032, 10, 64),
      new THREE.MeshStandardMaterial({
        color: st.accent,
        emissive: st.accent,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.8,
        roughness: 0.2
      })
    );
    this.outerGlowRing.rotation.x = Math.PI / 2;
    this.outerGlowRing.position.y = 0.025;
    this.stageGroup.add(this.outerGlowRing);

    // Floating ambient stage dust / sparkle motes
    this.ambientMotes = [];
    const qMotes = QUALITY_PRESETS[this.qualityId]?.particles ?? 1;
    const moteCount = Math.max(10, Math.round(28 * qMotes));
    const moteColors = [st.spotA, st.spotB, st.accent, "#FFFFFF"];
    for (let i = 0; i < moteCount; i++) {
      const mMat = new THREE.MeshBasicMaterial({
        color: moteColors[i % moteColors.length],
        transparent: true,
        opacity: 0.45 + Math.random() * 0.35
      });
      const mMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.024 + Math.random() * 0.018, 0), mMat);
      const ang = Math.random() * Math.PI * 2;
      const rad = 1.1 + Math.random() * 3.4;
      const baseY = 0.35 + Math.random() * 3.2;
      mMesh.position.set(Math.cos(ang) * rad, baseY, Math.sin(ang) * rad - 0.5);
      this.stageGroup.add(mMesh);
      this.ambientMotes.push({
        mesh: mMesh,
        ang,
        rad,
        speedY: 0.16 + Math.random() * 0.22,
        drift: 0.35 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2
      });
    }

    // The Iconic SHREDDED RUG (woven layered disc + glowing fringe + inner pattern!)
    const rugGroup = new THREE.Group();
    const rugBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.62, 1.66, 0.05, 48),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(rugHex).multiplyScalar(0.35),
        roughness: 0.85,
        metalness: 0.05
      })
    );
    rugBase.position.y = 0.025;
    rugBase.receiveShadow = true;
    rugGroup.add(rugBase);

    const rugInner = new THREE.Mesh(
      new THREE.CylinderGeometry(1.36, 1.38, 0.056, 48),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(st.floorColor).lerp(new THREE.Color(rugHex), 0.32),
        roughness: 0.75
      })
    );
    rugInner.position.y = 0.028;
    rugInner.receiveShadow = true;
    rugGroup.add(rugInner);

    this.rugGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.56, 0.048, 14, 64),
      new THREE.MeshStandardMaterial({
        color: rugHex,
        emissive: rugHex,
        emissiveIntensity: 0.95,
        roughness: 0.2
      })
    );
    this.rugGlowRing.rotation.x = Math.PI / 2;
    this.rugGlowRing.position.y = 0.052;
    rugGroup.add(this.rugGlowRing);

    // Subtle shredded fringe tassels around the rug edge
    const fringeMat = new THREE.MeshStandardMaterial({
      color: rugHex,
      emissive: rugHex,
      emissiveIntensity: 0.35,
      roughness: 0.7
    });
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const tassel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.045), fringeMat);
      tassel.position.set(Math.cos(a) * 1.71, 0.018, Math.sin(a) * 1.71);
      tassel.rotation.y = -a;
      rugGroup.add(tassel);
    }
    this.stageGroup.add(rugGroup);

    // Volumetric-style animated spotlight cones
    const q = QUALITY_PRESETS[this.qualityId];
    const makeCone = (x, colorHex, tiltZ) => {
      const coneGeo = new THREE.ConeGeometry(1.55, 6.2, 24, 1, true);
      coneGeo.translate(0, -3.1, 0);
      const coneMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.11,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(x, 5.4, -1.8);
      cone.rotation.z = tiltZ;
      cone.visible = q.spotCones;
      this.stageGroup.add(cone);
      this.spotCones.push(cone);
      return cone;
    };
    makeCone(-2.9, st.spotA, 0.42);
    makeCone(2.9, st.spotB, -0.42);

    // Stage-specific 3D environment props
    this._buildStageProps(st);
  }

  _buildStageProps(st) {
    const id = st.id;
    // Stage backdrop truss / arch
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x2a2444,
      metalness: 0.65,
      roughness: 0.35
    });

    if (id === "disco" || id === "neon") {
      // Glowing neon rings & spinning disco ball
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(3.4, 0.11, 14, 48, Math.PI),
        new THREE.MeshStandardMaterial({
          color: st.spotA,
          emissive: st.spotA,
          emissiveIntensity: 0.65,
          metalness: 0.5,
          roughness: 0.2
        })
      );
      arch.position.set(0, 0.1, -3.1);
      this.stageGroup.add(arch);

      const innerArch = new THREE.Mesh(
        new THREE.TorusGeometry(2.75, 0.06, 12, 48, Math.PI),
        new THREE.MeshStandardMaterial({
          color: st.spotB,
          emissive: st.spotB,
          emissiveIntensity: 0.75,
          roughness: 0.2
        })
      );
      innerArch.position.set(0, 0.1, -2.95);
      this.stageGroup.add(innerArch);

      const discoBall = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.42, 1),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          metalness: 0.95,
          roughness: 0.12,
          emissive: st.accent,
          emissiveIntensity: 0.22,
          flatShading: true
        })
      );
      discoBall.position.set(0, 3.25, -1.6);
      this.stageGroup.add(discoBall);
      this.animatedStageProps.push({ mesh: discoBall, type: "spinY", speed: 0.9 });

      // Light columns
      for (const sx of [-3.3, -2.2, 2.2, 3.3]) {
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 3.6, 12),
          new THREE.MeshStandardMaterial({
            color: sx < 0 ? st.spotA : st.spotB,
            emissive: sx < 0 ? st.spotA : st.spotB,
            emissiveIntensity: 0.55,
            roughness: 0.25
          })
        );
        col.position.set(sx, 1.8, -3.2);
        this.stageGroup.add(col);
      }
    } else if (id === "winter") {
      // Crystal Winter Hall — faceted icy crystal pillars
      const iceMat = new THREE.MeshPhysicalMaterial({
        color: 0x90e0ef,
        emissive: 0x1a5e85,
        emissiveIntensity: 0.35,
        roughness: 0.12,
        metalness: 0.1,
        clearcoat: 1.0,
        flatShading: true
      });
      const coords = [
        [-3.4, 2.5, -3.0, 0.45],
        [-2.2, 1.9, -3.4, 0.36],
        [2.3, 2.2, -3.3, 0.38],
        [3.5, 2.8, -2.8, 0.48]
      ];
      for (const [x, h, z, r] of coords) {
        const crystal = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), iceMat);
        crystal.position.set(x, h / 2, z);
        this.stageGroup.add(crystal);
      }
      // Floating snowflake gems
      for (let i = 0; i < 10; i++) {
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.12, 0),
          new THREE.MeshStandardMaterial({ color: 0xe0fbfc, emissive: 0x90e0ef, emissiveIntensity: 0.8 })
        );
        gem.position.set((i - 4.5) * 0.85, 1.8 + (i % 3) * 0.6, -2.4 - (i % 2) * 0.8);
        this.stageGroup.add(gem);
        this.animatedStageProps.push({ mesh: gem, type: "float", baseY: gem.position.y, phase: i });
      }
    } else if (id === "tiki") {
      // Sunny Beach Boardwalk — stylized palm trees & warm tiki lanterns
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.85 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x2ec4b6, roughness: 0.5 });
      for (const side of [-1, 1]) {
        const palm = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 3.2, 10), trunkMat);
        trunk.position.y = 1.6;
        trunk.rotation.z = side * -0.14;
        palm.add(trunk);
        for (let k = 0; k < 5; k++) {
          const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.4, 5), leafMat);
          leaf.position.set(side * 0.25, 3.1, 0);
          leaf.rotation.z = Math.PI / 2.4;
          leaf.rotation.y = (k / 5) * Math.PI * 2;
          palm.add(leaf);
        }
        palm.position.set(side * 3.1, 0, -2.6);
        this.stageGroup.add(palm);
      }
      // Glowing sunset sun behind stage
      const sun = new THREE.Mesh(
        new THREE.SphereGeometry(1.15, 24, 24),
        new THREE.MeshBasicMaterial({ color: 0xffd166 })
      );
      sun.position.set(0, 2.3, -6.5);
      this.stageGroup.add(sun);
    } else if (id === "treehouse") {
      // Enchanted Treehouse — warm tree trunks & glowing fairy fireflies
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
      const canopyMat = new THREE.MeshStandardMaterial({ color: 0x40916c, roughness: 0.65 });
      for (const sx of [-3.2, 3.2]) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 4.2, 10), barkMat);
        t.position.set(sx, 2.1, -2.8);
        this.stageGroup.add(t);
        const c = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 1), canopyMat);
        c.position.set(sx * 0.85, 3.8, -2.7);
        this.stageGroup.add(c);
      }
      for (let i = 0; i < 12; i++) {
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 10, 10),
          new THREE.MeshStandardMaterial({ color: 0xffe66d, emissive: 0xffe66d, emissiveIntensity: 1.0 })
        );
        orb.position.set((i - 5.5) * 0.65, 1.3 + (i % 4) * 0.55, -2.2 - (i % 2) * 0.9);
        this.stageGroup.add(orb);
        this.animatedStageProps.push({ mesh: orb, type: "float", baseY: orb.position.y, phase: i * 0.9 });
      }
    } else {
      // Hero / Wacky Arena — stylized skyline / festival towers
      for (let i = -3; i <= 3; i++) {
        const h = 1.6 + ((Math.abs(i * 3) + 2) % 3) * 0.95;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.75, h, 0.65), archMat);
        tower.position.set(i * 1.15, h / 2, -3.9);
        this.stageGroup.add(tower);
        const beacon = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.12, 0.68),
          new THREE.MeshStandardMaterial({
            color: i % 2 === 0 ? st.spotA : st.spotB,
            emissive: i % 2 === 0 ? st.spotA : st.spotB,
            emissiveIntensity: 0.9
          })
        );
        beacon.position.set(i * 1.15, h - 0.25, -3.9);
        this.stageGroup.add(beacon);
      }
    }
  }

  setProfile(profile) {
    this.profile = { ...profile };
    this._buildDancer(this.profile);
    this.setStage(this.profile.stage || this.stageId, this.profile.rugColor);
  }

  _buildDancer(profile) {
    this._clearGroup(this.dancerRoot);
    this.joints = {};

    const isFemale = (profile.bodyType || "female") === "female";
    const skin = findById(SKIN_TONES, profile.skin);
    const costume = findById(COSTUMES, profile.costume);
    const hairColor = findById(HAIR_COLORS, profile.hairColor).hex;
    const hairstyle = profile.hairstyle || (isFemale ? "ponytail" : "spiky");
    const hatId = profile.hat || "none";
    const accId = profile.accessory || "none";

    // Rich PBR materials with skin sheen & outfit reflections
    const skinMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(skin.fill),
      roughness: 0.42,
      metalness: 0.02,
      clearcoat: 0.24,
      clearcoatRoughness: 0.45
    });
    const primaryMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(costume.primary),
      roughness: 0.36,
      metalness: 0.14
    });
    const secondaryMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(costume.secondary),
      roughness: 0.32,
      metalness: 0.22
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(costume.accent),
      roughness: 0.38,
      metalness: 0.25
    });
    const bootMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(costume.boots),
      roughness: 0.25,
      metalness: 0.18,
      clearcoat: 0.6
    });
    const hairMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(hairColor),
      roughness: 0.38,
      metalness: 0.08,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x16141f, roughness: 0.2 });

    const castAll = (mesh) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    // === HIERARCHICAL 18-JOINT SKELETON ===
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.94, 0);
    this.dancerRoot.add(pelvis);
    this.joints.pelvis = pelvis;

    // Sculpted Pelvis / Hips
    const hipMesh = castAll(
      new THREE.Mesh(
        new THREE.SphereGeometry(isFemale ? 0.21 : 0.20, 20, 16),
        accentMat
      )
    );
    hipMesh.scale.set(isFemale ? 1.12 : 1.05, 0.78, 0.88);
    pelvis.add(hipMesh);

    // Belt / Waist trim
    const belt = castAll(
      new THREE.Mesh(new THREE.TorusGeometry(isFemale ? 0.185 : 0.195, 0.032, 10, 28), secondaryMat)
    );
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.08;
    pelvis.add(belt);

    // Flared stylish tunic / dance skirt hem for female silhouette
    if (isFemale) {
      const skirt = castAll(
        new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.31, 0.26, 24), primaryMat)
      );
      skirt.position.y = -0.04;
      pelvis.add(skirt);
      const skirtTrim = castAll(
        new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.022, 10, 32), secondaryMat)
      );
      skirtTrim.rotation.x = Math.PI / 2;
      skirtTrim.position.y = -0.16;
      pelvis.add(skirtTrim);
    }

    // Lower Spine -> Upper Chest
    const lowerSpine = new THREE.Group();
    lowerSpine.position.set(0, 0.12, 0);
    pelvis.add(lowerSpine);
    this.joints.lowerSpine = lowerSpine;

    const waistMesh = castAll(
      new THREE.Mesh(
        new THREE.CylinderGeometry(isFemale ? 0.175 : 0.205, isFemale ? 0.155 : 0.19, 0.22, 20),
        primaryMat
      )
    );
    waistMesh.position.y = 0.10;
    lowerSpine.add(waistMesh);

    const upperChest = new THREE.Group();
    upperChest.position.set(0, 0.22, 0);
    lowerSpine.add(upperChest);
    this.joints.upperChest = upperChest;

    // Sculpted Chest / Torso
    const chestGeo = new THREE.CapsuleGeometry(isFemale ? 0.185 : 0.215, 0.16, 10, 20);
    const chestMesh = castAll(new THREE.Mesh(chestGeo, primaryMat));
    chestMesh.scale.set(isFemale ? 1.05 : 1.16, 1.0, 0.84);
    chestMesh.position.y = 0.15;
    upperChest.add(chestMesh);

    // Chest Emblem / Collar Accent
    const emblem = castAll(new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), secondaryMat));
    emblem.scale.set(1.1, 1.1, 0.35);
    emblem.position.set(0, 0.17, isFemale ? 0.17 : 0.19);
    upperChest.add(emblem);

    const collar = castAll(new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.028, 10, 24), secondaryMat));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.31;
    upperChest.add(collar);

    // === NECK & SCULPTED EXPRESSIVE HEAD ===
    const neck = new THREE.Group();
    neck.position.set(0, 0.33, 0);
    upperChest.add(neck);
    this.joints.neck = neck;

    const neckMesh = castAll(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.10, 14), skinMat));
    neckMesh.position.y = 0.04;
    neck.add(neckMesh);

    const head = new THREE.Group();
    head.position.set(0, 0.09, 0);
    neck.add(head);
    this.joints.head = head;

    // Smooth Pixar-clean stylized head
    const headMesh = castAll(new THREE.Mesh(new THREE.SphereGeometry(0.245, 28, 24), skinMat));
    headMesh.scale.set(0.96, 1.04, 0.96);
    headMesh.position.y = 0.22;
    head.add(headMesh);

    // Ears
    for (const side of [-1, 1]) {
      const ear = castAll(new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 12), skinMat));
      ear.scale.set(0.65, 1.0, 0.75);
      ear.position.set(side * 0.23, 0.21, 0);
      head.add(ear);
    }

    // Expressive glossy eyes with colored iris, dual catchlights, natural blinking eyelids & animated smile
    const irisMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(isFemale ? "#3b82f6" : "#6b4f3a"),
      roughness: 0.15,
      metalness: 0.1,
      clearcoat: 0.9
    });
    this.joints.eyelids = [];
    for (const side of [-1, 1]) {
      const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.051, 18, 16), whiteMat);
      eyeWhite.scale.set(0.96, 1.14, 0.56);
      eyeWhite.position.set(side * 0.088, 0.242, 0.214);
      head.add(eyeWhite);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 14), irisMat);
      iris.scale.set(1.0, 1.06, 0.52);
      iris.position.set(side * 0.088, 0.242, 0.232);
      head.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.021, 14, 12), darkMat);
      pupil.scale.set(1.0, 1.05, 0.52);
      pupil.position.set(side * 0.088, 0.242, 0.241);
      head.add(pupil);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), whiteMat);
      glint.position.set(side * 0.099, 0.258, 0.251);
      head.add(glint);

      const glint2 = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 8), whiteMat);
      glint2.position.set(side * 0.077, 0.228, 0.249);
      head.add(glint2);

      // Blinking upper eyelid
      const eyelid = new THREE.Mesh(
        new THREE.SphereGeometry(0.054, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        skinMat
      );
      eyelid.scale.set(0.98, 1.12, 0.6);
      eyelid.position.set(side * 0.088, 0.244, 0.216);
      eyelid.rotation.x = -Math.PI * 0.42; // open by default
      head.add(eyelid);
      this.joints.eyelids.push(eyelid);

      const brow = new THREE.Mesh(
        new THREE.CapsuleGeometry(isFemale ? 0.011 : 0.016, 0.05, 4, 8),
        hairMat
      );
      brow.rotation.z = Math.PI / 2 + side * -0.12;
      brow.position.set(side * 0.088, 0.312, 0.215);
      head.add(brow);

      if (isFemale) {
        const lash = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.009, 0.012), darkMat);
        lash.position.set(side * 0.126, 0.278, 0.222);
        lash.rotation.z = side * 0.34;
        head.add(lash);
      }

      const cheek = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xff7aa2, roughness: 0.6, transparent: true, opacity: 0.48 })
      );
      cheek.scale.set(1.25, 0.68, 0.35);
      cheek.position.set(side * 0.136, 0.184, 0.205);
      head.add(cheek);
    }

    // Nose & animated joyful smile
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.023, 12, 10), skinMat);
    nose.scale.set(0.95, 0.88, 1.05);
    nose.position.set(0, 0.20, 0.243);
    head.add(nose);

    const smileGroup = new THREE.Group();
    smileGroup.position.set(0, 0.162, 0.226);
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.058, 0.0135, 8, 22, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xe04868, roughness: 0.3 })
    );
    smile.rotation.z = Math.PI;
    smileGroup.add(smile);
    const teeth = new THREE.Mesh(
      new THREE.CircleGeometry(0.048, 16, Math.PI, Math.PI),
      whiteMat
    );
    teeth.position.set(0, -0.004, -0.002);
    smileGroup.add(teeth);
    head.add(smileGroup);
    this.joints.smile = smileGroup;

    // === 8 DISTINCT 3D SCULPTED HAIRSTYLES ===
    const hairGroup = new THREE.Group();
    head.add(hairGroup);
    this.joints.hair = hairGroup;
    this._buildHairstyle(hairGroup, hairstyle, hairMat, secondaryMat);

    // === 7 DISTINCT 3D HATS ===
    if (hatId !== "none") {
      this._buildHat(head, hatId, primaryMat, secondaryMat, accentMat);
    }

    // Shades accessory on head
    if (accId === "shades") {
      const shades = new THREE.Group();
      for (const side of [-1, 1]) {
        const lens = new THREE.Mesh(
          new THREE.BoxGeometry(0.095, 0.058, 0.022),
          new THREE.MeshPhysicalMaterial({ color: 0x111122, metalness: 0.85, roughness: 0.1, clearcoat: 1 })
        );
        lens.position.set(side * 0.088, 0.24, 0.252);
        shades.add(lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.015, 0.02), secondaryMat);
      bridge.position.set(0, 0.25, 0.252);
      shades.add(bridge);
      head.add(shades);
    }

    // === ARMS (Shoulder -> UpperArm -> Elbow -> Forearm -> Wrist/Hand) ===
    const shoulderX = isFemale ? 0.235 : 0.275;
    for (const side of [-1, 1]) {
      const prefix = side < 0 ? "left" : "right";
      const shoulder = new THREE.Group();
      shoulder.position.set(side * shoulderX, 0.255, 0);
      upperChest.add(shoulder);
      this.joints[prefix + "Shoulder"] = shoulder;

      const shoulderCap = castAll(new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), secondaryMat));
      shoulder.add(shoulderCap);

      const upperArm = castAll(
        new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.052 : 0.062, 0.18, 8, 14), primaryMat)
      );
      upperArm.position.y = -0.14;
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.24, 0);
      shoulder.add(elbow);
      this.joints[prefix + "Elbow"] = elbow;
      const elbowCap = castAll(new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.048 : 0.056, 12, 10), skinMat));
      elbow.add(elbowCap);

      const forearm = castAll(
        new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.045 : 0.054, 0.17, 8, 14), skinMat)
      );
      forearm.position.y = -0.12;
      elbow.add(forearm);

      if (accId === "bands") {
        const band = castAll(new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.018, 8, 18), secondaryMat));
        band.rotation.x = Math.PI / 2;
        band.position.y = -0.19;
        elbow.add(band);
      }

      const wrist = new THREE.Group();
      wrist.position.set(0, -0.24, 0);
      elbow.add(wrist);
      this.joints[prefix + "Wrist"] = wrist;

      const hand = castAll(new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), skinMat));
      hand.scale.set(0.95, 1.1, 0.72);
      wrist.add(hand);

      // Star Wand in right hand
      if (accId === "wand" && side > 0) {
        const wand = new THREE.Group();
        const stick = castAll(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 8), whiteMat));
        stick.position.y = -0.18;
        wand.add(stick);
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.085, 0),
          new THREE.MeshStandardMaterial({ color: 0xffe66d, emissive: 0xffb703, emissiveIntensity: 0.9 })
        );
        star.position.y = -0.40;
        wand.add(star);
        wrist.add(wand);
      }
    }

    // Back Accessories (Cape / Sparkle Wings)
    if (accId === "cape") {
      const capePivot = new THREE.Group();
      capePivot.position.set(0, 0.28, -0.16);
      upperChest.add(capePivot);
      const capeMesh = castAll(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.72, 0.03),
          new THREE.MeshStandardMaterial({ color: costume.secondary, roughness: 0.45, side: THREE.DoubleSide })
        )
      );
      capeMesh.position.set(0, -0.36, -0.05);
      capeMesh.rotation.x = 0.16;
      capePivot.add(capeMesh);
      this.joints.backProp = capePivot;
    } else if (accId === "wings") {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(0, 0.20, -0.16);
      upperChest.add(wingPivot);
      const wingMat = new THREE.MeshPhysicalMaterial({
        color: 0xe0fbfc,
        emissive: costume.primary,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.82,
        roughness: 0.15,
        clearcoat: 1
      });
      for (const side of [-1, 1]) {
        const upperW = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), wingMat);
        upperW.scale.set(1.3, 0.85, 0.12);
        upperW.position.set(side * 0.30, 0.10, -0.04);
        upperW.rotation.z = side * 0.35;
        wingPivot.add(upperW);
        const lowerW = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), wingMat);
        lowerW.scale.set(1.1, 0.75, 0.12);
        lowerW.position.set(side * 0.22, -0.10, -0.04);
        lowerW.rotation.z = side * -0.25;
        wingPivot.add(lowerW);
      }
      this.joints.backProp = wingPivot;
    }

    // === LEGS (Hip -> Thigh -> Knee -> Shin -> Ankle/Sneaker) ===
    const hipX = isFemale ? 0.12 : 0.135;
    for (const side of [-1, 1]) {
      const prefix = side < 0 ? "left" : "right";
      const hip = new THREE.Group();
      hip.position.set(side * hipX, -0.06, 0);
      pelvis.add(hip);
      this.joints[prefix + "Hip"] = hip;

      const thigh = castAll(
        new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.072 : 0.080, 0.24, 8, 14), accentMat)
      );
      thigh.position.y = -0.19;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.33, 0);
      hip.add(knee);
      this.joints[prefix + "Knee"] = knee;

      const kneeCap = castAll(new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.066 : 0.074, 14, 12), accentMat));
      knee.add(kneeCap);

      const shin = castAll(
        new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.062 : 0.070, 0.24, 8, 14), accentMat)
      );
      shin.position.y = -0.17;
      knee.add(shin);

      const ankle = new THREE.Group();
      ankle.position.set(0, -0.34, 0);
      knee.add(ankle);
      this.joints[prefix + "Ankle"] = ankle;

      // Sculpted Modern Dance Sneaker / Boot
      const shoe = castAll(new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.12, 8, 14), bootMat));
      shoe.rotation.x = Math.PI / 2;
      shoe.position.set(0, -0.04, 0.045);
      ankle.add(shoe);

      const sole = castAll(new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.036, 0.25), whiteMat));
      sole.position.set(0, -0.085, 0.045);
      ankle.add(sole);
    }
  }

  _buildHairstyle(group, style, hairMat, bandMat) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.256, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.48), hairMat);
    cap.position.set(0, 0.255, -0.042);
    cap.rotation.x = -0.36;
    cap.castShadow = true;
    group.add(cap);
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.246, 20, 16), hairMat);
    backHair.scale.set(0.96, 0.92, 0.72);
    backHair.position.set(0, 0.22, -0.085);
    backHair.castShadow = true;
    group.add(backHair);

    if (style === "ponytail") {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.024, 10, 18), bandMat);
      tie.position.set(0, 0.42, -0.17);
      tie.rotation.x = 0.65;
      group.add(tie);
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.30, 10, 16), hairMat);
      tail.position.set(0, 0.31, -0.29);
      tail.rotation.x = 0.42;
      tail.castShadow = true;
      group.add(tail);
      const bangs = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), hairMat);
      bangs.scale.set(1.35, 0.45, 0.75);
      bangs.position.set(0, 0.40, 0.13);
      group.add(bangs);
    } else if (style === "spiky") {
      const spikes = [
        [0, 0.50, 0.06, 0.12, 0.26, 0.2, 0],
        [-0.12, 0.47, 0.02, 0.10, 0.22, 0.1, 0.42],
        [0.12, 0.47, 0.02, 0.10, 0.22, 0.1, -0.42],
        [0, 0.48, -0.09, 0.11, 0.22, -0.35, 0],
        [-0.16, 0.40, -0.06, 0.09, 0.18, -0.2, 0.65],
        [0.16, 0.40, -0.06, 0.09, 0.18, -0.2, -0.65]
      ];
      for (const [x, y, z, r, h, rx, rz] of spikes) {
        const s = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), hairMat);
        s.position.set(x, y, z);
        s.rotation.set(rx, 0, rz);
        s.castShadow = true;
        group.add(s);
      }
    } else if (style === "curly") {
      const puffs = [
        [0, 0.46, 0, 0.16],
        [-0.17, 0.41, 0.04, 0.14],
        [0.17, 0.41, 0.04, 0.14],
        [-0.21, 0.29, -0.05, 0.13],
        [0.21, 0.29, -0.05, 0.13],
        [0, 0.40, -0.17, 0.15],
        [-0.13, 0.31, -0.19, 0.13],
        [0.13, 0.31, -0.19, 0.13],
        [0, 0.43, 0.13, 0.12]
      ];
      for (const [x, y, z, r] of puffs) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), hairMat);
        p.position.set(x, y, z);
        p.castShadow = true;
        group.add(p);
      }
    } else if (style === "pigtails") {
      for (const side of [-1, 1]) {
        const tie = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.02, 8, 16), bandMat);
        tie.position.set(side * 0.25, 0.34, -0.04);
        tie.rotation.y = Math.PI / 2;
        group.add(tie);
        const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.24, 8, 14), hairMat);
        tail.position.set(side * 0.33, 0.21, -0.06);
        tail.rotation.z = side * 0.32;
        tail.castShadow = true;
        group.add(tail);
      }
    } else if (style === "bob") {
      const back = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.28, 22, 1, false, Math.PI * 0.22, Math.PI * 1.56), hairMat);
      back.position.set(0, 0.19, -0.02);
      back.rotation.y = Math.PI;
      back.castShadow = true;
      group.add(back);
      const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.10), hairMat);
      fringe.position.set(0, 0.36, 0.17);
      group.add(fringe);
    } else if (style === "long") {
      const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.36, 10, 18), hairMat);
      back.scale.set(1.18, 1.0, 0.55);
      back.position.set(0, 0.08, -0.15);
      back.castShadow = true;
      group.add(back);
      for (const side of [-1, 1]) {
        const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.30, 8, 12), hairMat);
        lock.position.set(side * 0.22, 0.10, 0.01);
        lock.castShadow = true;
        group.add(lock);
      }
    } else if (style === "buns") {
      for (const side of [-1, 1]) {
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), hairMat);
        bun.position.set(side * 0.21, 0.44, -0.04);
        bun.castShadow = true;
        group.add(bun);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.02, 8, 18), bandMat);
        ring.position.set(side * 0.19, 0.41, -0.04);
        ring.rotation.z = side * -0.5;
        ring.rotation.x = Math.PI / 2;
        group.add(ring);
      }
    } else {
      // Classic Side-Part
      const swoop = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.22, 8, 14), hairMat);
      swoop.rotation.z = Math.PI / 2.2;
      swoop.position.set(0.04, 0.41, 0.12);
      swoop.castShadow = true;
      group.add(swoop);
      const sideTrim = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), hairMat);
      sideTrim.scale.set(1.2, 0.7, 0.9);
      sideTrim.position.set(-0.14, 0.37, 0.06);
      group.add(sideTrim);
    }
  }

  _buildHat(head, hatId, primaryMat, secondaryMat, accentMat) {
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.45, 0);
    head.add(hatGroup);

    if (hatId === "tiara") {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 10, 24, Math.PI), secondaryMat);
      band.position.set(0, -0.01, 0.08);
      hatGroup.add(band);
      for (let i = -1; i <= 1; i++) {
        const gem = new THREE.Mesh(new THREE.ConeGeometry(0.036, i === 0 ? 0.13 : 0.09, 5), primaryMat);
        gem.position.set(i * 0.08, i === 0 ? 0.06 : 0.04, 0.16);
        hatGroup.add(gem);
      }
    } else if (hatId === "mask") {
      const mask = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.085, 0.04), accentMat);
      mask.position.set(0, -0.21, 0.235);
      hatGroup.add(mask);
    } else if (hatId === "dino") {
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), primaryMat);
      hood.position.set(0, -0.20, -0.01);
      hatGroup.add(hood);
      for (let i = 0; i < 4; i++) {
        const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 6), secondaryMat);
        ridge.position.set(0, 0.06 - i * 0.04, 0.04 - i * 0.09);
        ridge.rotation.x = -0.3 * i;
        hatGroup.add(ridge);
      }
    } else if (hatId === "safari") {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.03, 24), secondaryMat);
      hatGroup.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.17, 18), primaryMat);
      crown.position.y = 0.09;
      hatGroup.add(crown);
    } else if (hatId === "flower") {
      const colors = [0xff4d8d, 0xffb703, 0x00f5d4, 0xc77dff, 0xff758f, 0xfee440];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const fl = new THREE.Mesh(
          new THREE.SphereGeometry(0.048, 10, 10),
          new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.35 })
        );
        fl.position.set(Math.cos(a) * 0.22, -0.02, Math.sin(a) * 0.22);
        hatGroup.add(fl);
      }
    } else if (hatId === "helmet") {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
        new THREE.MeshPhysicalMaterial({ color: 0xe63946, roughness: 0.15, clearcoat: 1 })
      );
      dome.position.set(0, -0.18, 0);
      hatGroup.add(dome);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.44), secondaryMat);
      stripe.position.set(0, 0.05, 0);
      hatGroup.add(stripe);
    }
  }

  setLivePose(pose) {
    this.livePose = pose && pose.active ? pose : null;
  }

  triggerMove(moveId, quality = "good") {
    this.currentMove = moveId;
    this.moveTimer = this.moveDuration;
    if (quality === "perfect" || quality === "great") {
      this.celebrateTimer = 0.55;
      this.smileBoost = 1.0;
      this.spawnBurst(quality === "perfect" ? 0xffb703 : 0x00f5d4, quality === "perfect" ? 32 : 20);
      this.spawnBeatRing(quality === "perfect" ? 0xffb703 : 0x00f5d4);
    }
  }

  pulseBeat() {
    this.beatPulse = 1.0;
    this.spawnBeatRing(findById(RUG_COLORS, this.profile?.rugColor || "gold").hex, 0.55);
  }

  spawnBeatRing(colorHex, startOpacity = 0.85) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(1.48, 1.62, 48),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: startOpacity,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.06;
    this.fxGroup.add(mesh);
    this.beatRings.push({ mesh, age: 0, maxAge: 0.55, startOpacity });
  }

  spawnBurst(colorHex, count = 20) {
    const q = QUALITY_PRESETS[this.qualityId];
    const n = Math.max(4, Math.round(count * q.particles));
    const palette = [colorHex, 0xffb703, 0xff4d8d, 0x00f5d4, 0xffffff];
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length],
        transparent: true,
        opacity: 1
      });
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), mat);
      mesh.position.set((Math.random() - 0.5) * 0.7, 1.2 + Math.random() * 0.6, (Math.random() - 0.5) * 0.5);
      this.fxGroup.add(mesh);
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.2 + Math.random() * 2.4;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: 1.6 + Math.random() * 2.6,
        vz: Math.sin(angle) * speed,
        age: 0,
        maxAge: 0.7 + Math.random() * 0.35
      });
    }
  }

  _updatePose(dt) {
    const j = this.joints;
    if (!j.pelvis) return;

    const t = this.elapsed;
    const groove = Math.sin(t * 4.4);
    const bounce = Math.abs(Math.sin(t * 4.4)) * 0.055;

    // Default lively idle pose
    let pelvisY = 0.94 + bounce;
    let pelvisX = groove * 0.055;
    let pelvisRotY = groove * 0.09;
    let spineRotZ = -groove * 0.05;
    let headRotZ = groove * 0.08;
    let headRotY = Math.sin(t * 2.2) * 0.1;

    let lShZ = -0.36 + groove * 0.09;
    let rShZ = 0.36 + groove * 0.09;
    let lShX = -0.10;
    let rShX = -0.10;
    let lElbX = -0.45;
    let rElbX = -0.45;

    let lHipX = groove * 0.06;
    let rHipX = -groove * 0.06;
    let lHipZ = 0.05;
    let rHipZ = -0.05;
    let lKneeX = Math.max(0, -groove) * 0.14;
    let rKneeX = Math.max(0, groove) * 0.14;

    // Continuous real-time player body mirroring (so Elena & Greg see the 3D character react instantly!)
    if (this.livePose && this.livePose.active) {
      const lp = this.livePose;
      const mirrorWeight = this.moveTimer > 0 ? 0.25 : 0.92;
      const mLShZ = -0.35 - Math.max(0, lp.leftArmRaise) * 2.35 - lp.leftArmOut * 1.15;
      const mRShZ = 0.35 + Math.max(0, lp.rightArmRaise) * 2.35 + lp.rightArmOut * 1.15;
      const mClapX = -lp.clapEnergy * 1.15;

      lShZ = lShZ * (1 - mirrorWeight) + mLShZ * mirrorWeight;
      rShZ = rShZ * (1 - mirrorWeight) + mRShZ * mirrorWeight;
      lShX += mClapX * mirrorWeight;
      rShX += mClapX * mirrorWeight;
      lElbX += (-0.25 - lp.clapEnergy * 0.75) * mirrorWeight;
      rElbX += (-0.25 - lp.clapEnergy * 0.75) * mirrorWeight;
      headRotZ += lp.headTilt * 0.42 * mirrorWeight;
      headRotY += lp.headTilt * 0.28 * mirrorWeight;
      spineRotZ += lp.torsoShift * 0.22 * mirrorWeight;
      pelvisX += lp.torsoShift * 0.22 * mirrorWeight;
      if (lp.stompEnergy > 0.2) {
        const lift = Math.min(0.9, lp.stompEnergy * 0.85) * mirrorWeight;
        if (lp.kneeLift >= 0) {
          rHipX -= lift;
          rKneeX += lift * 1.25;
        } else {
          lHipX -= lift;
          lKneeX += lift * 1.25;
        }
      }
    }

    // Smooth crossfade blend for triggered dance moves
    const targetBlend = this.moveTimer > 0 && this.currentMove ? 1 : 0;
    this.moveBlend = damp(this.moveBlend, targetBlend, 14, dt);

    if (this.moveTimer > 0) {
      this.moveTimer = Math.max(0, this.moveTimer - dt);
      const p = 1 - this.moveTimer / this.moveDuration; // 0 -> 1
      const env = Math.sin(p * Math.PI); // smooth peak in middle

      switch (this.currentMove) {
        case "up":
          pelvisY = 0.94 + env * 0.18;
          lShZ = -2.72 * env - 0.36 * (1 - env);
          rShZ = 2.72 * env + 0.36 * (1 - env);
          lElbX = -0.12;
          rElbX = -0.12;
          headRotZ = 0;
          break;
        case "left":
          pelvisX = -0.26 * env;
          pelvisRotY = -0.28 * env;
          spineRotZ = 0.16 * env;
          lShZ = -1.58 * env;
          lElbX = -0.08;
          rShZ = 0.58;
          rElbX = -1.05;
          lHipZ = -0.24 * env;
          break;
        case "right":
          pelvisX = 0.26 * env;
          pelvisRotY = 0.28 * env;
          spineRotZ = -0.16 * env;
          rShZ = 1.58 * env;
          rElbX = -0.08;
          lShZ = -0.58;
          lElbX = -1.05;
          rHipZ = 0.24 * env;
          break;
        case "clap":
          pelvisY = 0.94 + env * 0.08;
          lShX = -1.15 * env;
          rShX = -1.15 * env;
          lShZ = 0.32 * env;
          rShZ = -0.32 * env;
          lElbX = -0.82 * env;
          rElbX = -0.82 * env;
          break;
        case "stomp":
          pelvisY = 0.94 - env * 0.09;
          rHipX = -0.95 * env;
          rKneeX = 1.25 * env;
          lShZ = -0.95 * env;
          rShZ = 0.95 * env;
          break;
        case "spin":
          pelvisRotY = p * Math.PI * 2;
          pelvisY = 0.94 + env * 0.14;
          lShZ = -1.48 * env;
          rShZ = 1.48 * env;
          lElbX = -0.12;
          rElbX = -0.12;
          break;
        case "sway": {
          const w = Math.sin(p * Math.PI * 2.5);
          headRotZ = w * 0.52;
          headRotY = w * 0.36;
          spineRotZ = w * 0.18;
          lShZ = -0.72 + w * 0.24;
          rShZ = 0.72 + w * 0.24;
          break;
        }
      }
    }

    const s = 14;
    j.pelvis.position.y = damp(j.pelvis.position.y, pelvisY, s, dt);
    j.pelvis.position.x = damp(j.pelvis.position.x, pelvisX, s, dt);
    if (this.currentMove === "spin" && this.moveTimer > 0) {
      j.pelvis.rotation.y = pelvisRotY;
    } else {
      j.pelvis.rotation.y = damp(j.pelvis.rotation.y, pelvisRotY, s, dt);
    }

    j.lowerSpine.rotation.z = damp(j.lowerSpine.rotation.z, spineRotZ, s, dt);
    j.head.rotation.z = damp(j.head.rotation.z, headRotZ, s, dt);
    j.head.rotation.y = damp(j.head.rotation.y, headRotY, s, dt);

    j.leftShoulder.rotation.z = damp(j.leftShoulder.rotation.z, lShZ, s, dt);
    j.rightShoulder.rotation.z = damp(j.rightShoulder.rotation.z, rShZ, s, dt);
    j.leftShoulder.rotation.x = damp(j.leftShoulder.rotation.x, lShX, s, dt);
    j.rightShoulder.rotation.x = damp(j.rightShoulder.rotation.x, rShX, s, dt);
    j.leftElbow.rotation.x = damp(j.leftElbow.rotation.x, lElbX, s, dt);
    j.rightElbow.rotation.x = damp(j.rightElbow.rotation.x, rElbX, s, dt);

    j.leftHip.rotation.x = damp(j.leftHip.rotation.x, lHipX, s, dt);
    j.rightHip.rotation.x = damp(j.rightHip.rotation.x, rHipX, s, dt);
    j.leftHip.rotation.z = damp(j.leftHip.rotation.z, lHipZ, s, dt);
    j.rightHip.rotation.z = damp(j.rightHip.rotation.z, rHipZ, s, dt);
    j.leftKnee.rotation.x = damp(j.leftKnee.rotation.x, lKneeX, s, dt);
    j.rightKnee.rotation.x = damp(j.rightKnee.rotation.x, rKneeX, s, dt);

    if (j.backProp) {
      j.backProp.rotation.x = 0.08 + Math.sin(t * 7) * 0.08;
    }

    // Natural periodic blinking
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkPhase = 1.0;
      this.blinkTimer = 2.8 + Math.random() * 2.4;
    }
    if (this.blinkPhase > 0) {
      this.blinkPhase = Math.max(0, this.blinkPhase - dt * 7.5);
    }
    const blinkClose = Math.sin(this.blinkPhase * Math.PI);
    if (j.eyelids && j.eyelids.length) {
      for (const lid of j.eyelids) {
        lid.rotation.x = -Math.PI * 0.42 + blinkClose * (Math.PI * 0.48);
      }
    }

    // Joyful animated smile (widens on GREAT/PERFECT hits + gentle groove)
    this.smileBoost = Math.max(0, this.smileBoost - dt * 1.6);
    if (j.smile) {
      const sx = 1.0 + this.smileBoost * 0.32 + Math.abs(groove) * 0.04;
      const sy = 1.0 + this.smileBoost * 0.38;
      j.smile.scale.set(sx, sy, 1);
    }

    // Interactive orbit rotation
    if (this.autoSpin) {
      this.targetOrbitYaw += dt * 0.7;
    }
    this.orbitYaw = damp(this.orbitYaw, this.targetOrbitYaw, 10, dt);
    this.dancerRoot.rotation.y = this.orbitYaw;
  }

  _updateFX(dt) {
    this.beatPulse = Math.max(0, this.beatPulse - dt * 2.8);
    if (this.rugGlowRing) {
      this.rugGlowRing.material.emissiveIntensity = 0.85 + this.beatPulse * 1.25;
    }
    if (this.outerGlowRing) {
      this.outerGlowRing.material.emissiveIntensity = 0.45 + this.beatPulse * 1.05;
      const rsc = 1 + this.beatPulse * 0.035;
      this.outerGlowRing.scale.set(rsc, rsc, 1);
    }
    for (const m of this.ambientMotes) {
      m.mesh.position.y += m.speedY * dt;
      if (m.mesh.position.y > 3.9) m.mesh.position.y = 0.25;
      m.mesh.position.x = Math.cos(m.ang + this.elapsed * 0.14 * m.drift) * m.rad;
      m.mesh.rotation.y += dt * 1.6;
      m.mesh.rotation.x += dt * 1.1;
    }
    this.rimLightA.intensity = 2.0 + this.beatPulse * 1.4;
    this.rimLightB.intensity = 2.0 + this.beatPulse * 1.4;

    // Animate spotlights
    if (this.spotCones.length >= 2) {
      this.spotCones[0].rotation.z = 0.42 + Math.sin(this.elapsed * 1.1) * 0.12;
      this.spotCones[1].rotation.z = -0.42 - Math.cos(this.elapsed * 1.1) * 0.12;
    }

    // Stage props
    for (const p of this.animatedStageProps) {
      if (p.type === "spinY") {
        p.mesh.rotation.y += dt * p.speed;
      } else if (p.type === "float") {
        p.mesh.position.y = p.baseY + Math.sin(this.elapsed * 1.8 + p.phase) * 0.16;
        p.mesh.rotation.y += dt * 0.6;
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      if (pt.age >= pt.maxAge) {
        this.fxGroup.remove(pt.mesh);
        pt.mesh.geometry.dispose();
        pt.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= 5.8 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += dt * 5;
      pt.mesh.rotation.y += dt * 4;
      pt.mesh.material.opacity = 1 - pt.age / pt.maxAge;
    }

    // Beat rings
    for (let i = this.beatRings.length - 1; i >= 0; i--) {
      const r = this.beatRings[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.fxGroup.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.beatRings.splice(i, 1);
        continue;
      }
      const k = r.age / r.maxAge;
      const sc = 1 + k * 0.75;
      r.mesh.scale.set(sc, sc, 1);
      r.mesh.material.opacity = r.startOpacity * (1 - k);
    }
  }

  _startLoop() {
    const tick = (now) => {
      if (!this.active) return;
      this.rafId = requestAnimationFrame(tick);
      const deltaMs = Math.min(100, Math.max(0, now - this.lastTime));
      this.lastTime = now;

      if (this.targetFps !== "auto") {
        const frameIntervalMs = 1000 / this.targetFps;
        this._fpsAccum += deltaMs;
        if (this._fpsAccum < frameIntervalMs - 0.5) return;
        const stepMs = Math.min(100, this._fpsAccum);
        this._fpsAccum = this._fpsAccum % frameIntervalMs;
        const dt = Math.min(0.06, Math.max(0.001, stepMs / 1000));
        this.elapsed += dt;
        this._updatePose(dt);
        this._updateFX(dt);
        this.renderer.render(this.scene, this.camera);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
      this.elapsed += dt;
      this._updatePose(dt);
      this._updateFX(dt);
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  setVisible(visible) {
    this.active = visible;
    if (visible && !this.rafId) {
      this.lastTime = performance.now();
      this.resize();
      this._startLoop();
    } else if (!visible && this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  dispose() {
    this.active = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    window.removeEventListener("resize", this._onResize);
    document.removeEventListener("fullscreenchange", this._onResize);
    if (this._cleanupOrbit) this._cleanupOrbit();
    this._clearGroup(this.stageGroup);
    this._clearGroup(this.dancerRoot);
    this._clearGroup(this.fxGroup);
    this.renderer.dispose();
  }
}
