import {
  AfterViewInit,
  Component,
  ElementRef,
  HostBinding,
  NgZone,
  OnDestroy,
  ViewChild,
  signal,
} from '@angular/core';
import type * as THREE from 'three';
import {GameDTO} from '../dtos/gameDTO';
import {GameDTOService} from '../services/game-dto.service';
import {ViewModeService} from '../services/view-mode.service';
import {blockShade} from '../iso/zone-shades';
import {BLOCKS_PER_PARCEL, parcelOrigin} from '../iso/iso-projection';
import {CABLE_SAG, POLE_HEIGHT} from '../services/power-network.service';
import {
  FrontageSide,
  deriveFootpaths,
  deriveRoadSegments,
  frontageSideFor,
  sidewalkRects,
} from '../services/road-network.service';
import {mapDefFor} from '../iso/building-catalog';
import {footprintAnchor} from '../iso/iso-projection';
import {
  Aabb,
  BLOCK_WORLD_SIZE,
  BuildingPlacement3D,
  EYE_HEIGHT,
  METERS_PER_ISO_PX,
  WORLD_DEPTH,
  WORLD_WIDTH,
  isWalkable,
  placementsFor,
  seaParcelIds,
  spawnPoint,
  terrainBlocks,
} from './walk-projection';

interface LightPreset {
  sky: string;
  ambient: string;
  ambientIntensity: number;
  sun: string;
  sunIntensity: number;
  /** unit direction the sun shines FROM */
  sunFrom: [number, number, number];
  /** multiplied into billboard art so sprites match the scene mood */
  artTint: string;
}

const LIGHT_PRESETS: Record<string, LightPreset> = {
  morning: {sky: '#bcd6ea', ambient: '#c4d2e0', ambientIntensity: 1.0, sun: '#ffe8c0', sunIntensity: 2.2, sunFrom: [1, 0.5, 0.3], artTint: '#fff2dd'},
  afternoon: {sky: '#9ec8e8', ambient: '#aebfd0', ambientIntensity: 1.2, sun: '#ffffff', sunIntensity: 2.8, sunFrom: [0.4, 1, 0.25], artTint: '#ffffff'},
  evening: {sky: '#e8b48a', ambient: '#8d8ba8', ambientIntensity: 0.85, sun: '#ff9a5a', sunIntensity: 2.0, sunFrom: [-1, 0.35, 0.2], artTint: '#ffd9b8'},
  night: {sky: '#141d33', ambient: '#2a3550', ambientIntensity: 0.7, sun: '#8fa8ff', sunIntensity: 0.6, sunFrom: [-0.3, 1, 0.4], artTint: '#6a76a8'},
};

const MOVE_SPEED = 12; // m/s — the map is 200×160 m
const PLAYER_RADIUS = 0.45;
const MOUSE_SENSITIVITY = 0.0022;

/**
 * First-person walk mode: a Three.js scene built once from a snapshot of the
 * GameDTO taken the moment the mode is entered (SSE updates are ignored until
 * the player returns to iso view). Terrain reuses the iso palette per block;
 * stamp buildings are Y-axis billboards of their SVG art with invisible AABB
 * collision; catalog-box buildings are real extruded boxes. Everything is
 * disposed when the component is destroyed.
 */
@Component({
  selector: 'app-walk-view',
  standalone: true,
  templateUrl: './walk-view.component.html',
  styleUrl: './walk-view.component.css',
})
export class WalkViewComponent implements AfterViewInit, OnDestroy {

  @ViewChild('glCanvas', {static: true}) glCanvas!: ElementRef<HTMLCanvasElement>;

  locked = signal(false);
  ready = signal(false);

  @HostBinding('attr.data-buildings') buildingCount: number | null = null;
  @HostBinding('attr.data-terrain-blocks') terrainBlockCount: number | null = null;
  @HostBinding('attr.data-roads') roadCount: number | null = null;
  /** player position, refreshed when pointer lock releases (debug/tests) */
  @HostBinding('attr.data-pos') posAttr: string | null = null;

  private snapshot: GameDTO | null = null;

  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private billboards: { mesh: THREE.Mesh; x: number; z: number }[] = [];
  private disposables: { dispose(): void }[] = [];
  private rafId: number | null = null;
  private resizeObserver?: ResizeObserver;
  private destroyed = false;

  // player state
  private posX = 0;
  private posZ = 0;
  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  private collisionBoxes: Aabb[] = [];
  private sea = new Set<number>();
  private lastFrame = 0;

  private onKeyDown = (e: KeyboardEvent) => this.handleKey(e, true);
  private onKeyUp = (e: KeyboardEvent) => this.handleKey(e, false);
  private onMouseMove = (e: MouseEvent) => this.handleMouseMove(e);
  private onLockChange = () => this.handleLockChange();
  private onEscapeWhileUnlocked = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !this.locked()) {
      this.zone.run(() => this.viewMode.set('iso'));
    }
  };

  constructor(private gameDTOService: GameDTOService,
              private viewMode: ViewModeService,
              private zone: NgZone) {
  }

  ngAfterViewInit() {
    this.snapshot = this.gameDTOService.getGameDTO();
    if (!this.snapshot) {
      return;
    }
    this.zone.runOutsideAngular(() => {
      this.init().catch(err => console.error('walk-view init failed:', err));
    });
  }

  ngOnDestroy() {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    document.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    document.removeEventListener('keydown', this.onEscapeWhileUnlocked);
    this.resizeObserver?.disconnect();
    if (document.pointerLockElement === this.glCanvas.nativeElement) {
      document.exitPointerLock();
    }
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
    this.scene?.clear();
    this.renderer?.dispose();
    this.renderer = undefined;
    this.scene = undefined;
    this.camera = undefined;
    this.billboards = [];
  }

  exitToMap() {
    this.viewMode.set('iso');
  }

  lock() {
    this.glCanvas.nativeElement.requestPointerLock?.();
  }

  // -------------------------------------------------------------- scene

  private async init() {
    const T = await import('three');
    if (this.destroyed || !this.snapshot) {
      return;
    }
    const tiles = this.snapshot.tiles;
    const canvas = this.glCanvas.nativeElement;
    const host = canvas.parentElement!;

    const renderer = new T.WebGLRenderer({canvas, antialias: true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    this.renderer = renderer;

    const preset = LIGHT_PRESETS[this.snapshot.timeOfDay] ?? LIGHT_PRESETS['afternoon'];
    const dimWeather = this.snapshot.weatherType === 'overcast' || this.snapshot.weatherType === 'rainy';

    const scene = new T.Scene();
    scene.background = new T.Color(preset.sky);
    scene.fog = new T.Fog(new T.Color(preset.sky).getHex(), 70, 380);
    this.scene = scene;

    const camera = new T.PerspectiveCamera(70, host.clientWidth / host.clientHeight, 0.1, 600);
    this.camera = camera;

    // lights from the snapshot's time of day / weather
    const ambient = new T.AmbientLight(preset.ambient, preset.ambientIntensity * (dimWeather ? 1.15 : 1));
    scene.add(ambient);
    const sun = new T.DirectionalLight(preset.sun, preset.sunIntensity * (dimWeather ? 0.5 : 1));
    sun.position.set(preset.sunFrom[0] * 100, preset.sunFrom[1] * 100, preset.sunFrom[2] * 100);
    scene.add(sun);

    this.buildTerrain(T, scene, tiles);
    this.buildRoads(T, scene, tiles);
    this.buildBuildings(T, scene, tiles, preset);
    this.buildPowerNetwork(T, scene, tiles);

    // player
    this.sea = seaParcelIds(tiles);
    this.collisionBoxes = placementsFor(tiles).map(p => p.aabb);
    const spawn = spawnPoint(tiles);
    this.posX = spawn.x;
    this.posZ = spawn.z;
    this.yaw = spawn.yaw;
    this.pitch = 0;

    // listeners
    document.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onLockChange);
    document.addEventListener('keydown', this.onEscapeWhileUnlocked);
    this.resizeObserver = new ResizeObserver(() => {
      if (!this.renderer || !this.camera) {
        return;
      }
      this.renderer.setSize(host.clientWidth, host.clientHeight, false);
      this.camera.aspect = host.clientWidth / host.clientHeight;
      this.camera.updateProjectionMatrix();
    });
    this.resizeObserver.observe(host);

    this.zone.run(() => this.ready.set(true));
    this.lastFrame = performance.now();
    this.animate();
  }

  private buildTerrain(T: typeof THREE, scene: THREE.Scene, tiles: GameDTO['tiles']) {
    const blocks = terrainBlocks(tiles);
    this.zone.run(() => this.terrainBlockCount = blocks.length);
    // one merged mesh, two triangles per block, per-vertex color
    const positions = new Float32Array(blocks.length * 6 * 3);
    const colors = new Float32Array(blocks.length * 6 * 3);
    const normals = new Float32Array(blocks.length * 6 * 3);
    const color = new T.Color();
    let i = 0;
    for (const block of blocks) {
      const x0 = block.u * BLOCK_WORLD_SIZE;
      const z0 = block.v * BLOCK_WORLD_SIZE;
      const x1 = x0 + BLOCK_WORLD_SIZE;
      const z1 = z0 + BLOCK_WORLD_SIZE;
      color.set(blockShade(block.zoneType, block.u, block.v));
      // two CCW-from-above triangles: (x0,z0)(x0,z1)(x1,z1) and (x0,z0)(x1,z1)(x1,z0)
      const verts = [x0, z0, x0, z1, x1, z1, x0, z0, x1, z1, x1, z0];
      for (let k = 0; k < 6; k++) {
        positions[i] = verts[k * 2];
        positions[i + 1] = 0;
        positions[i + 2] = verts[k * 2 + 1];
        colors[i] = color.r;
        colors[i + 1] = color.g;
        colors[i + 2] = color.b;
        normals[i] = 0;
        normals[i + 1] = 1;
        normals[i + 2] = 0;
        i += 3;
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
    geometry.setAttribute('normal', new T.BufferAttribute(normals, 3));
    const material = new T.MeshLambertMaterial({vertexColors: true});
    this.disposables.push(geometry, material);
    scene.add(new T.Mesh(geometry, material));
  }

  /** flat ground strip helper for roads, sidewalks and footpaths */
  private addGroundStrip(T: typeof THREE, scene: THREE.Scene, material: THREE.Material,
                         u0: number, v0: number, w: number, d: number, y: number) {
    const geometry = new T.PlaneGeometry(w * BLOCK_WORLD_SIZE, d * BLOCK_WORLD_SIZE);
    this.disposables.push(geometry);
    const mesh = new T.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((u0 + w / 2) * BLOCK_WORLD_SIZE, y, (v0 + d / 2) * BLOCK_WORLD_SIZE);
    scene.add(mesh);
  }

  /** Streets between buildings: sidewalks, footpaths, asphalt + center line. */
  private buildRoads(T: typeof THREE, scene: THREE.Scene, tiles: GameDTO['tiles']) {
    const segments = deriveRoadSegments(tiles);
    this.zone.run(() => this.roadCount = segments.length);
    if (segments.length === 0) {
      return;
    }
    const asphalt = new T.MeshLambertMaterial({color: '#6e7175'});
    const paint = new T.MeshLambertMaterial({color: '#e8e4d8'});
    const concrete = new T.MeshLambertMaterial({color: '#b9bcc0'});
    const gravel = new T.MeshLambertMaterial({color: '#cfc3a8'});
    this.disposables.push(asphalt, paint, concrete, gravel);

    // sidewalks flanking every street, just under the asphalt so junction
    // crossings stay clean
    for (const rect of segments.flatMap(sidewalkRects)) {
      this.addGroundStrip(T, scene, concrete, rect.u0, rect.v0, rect.w, rect.d, 0.016);
    }
    // walkways from each connected building's facade to its street
    const footpaths = deriveFootpaths(tiles, segments, tile => {
      if (!tile.building) {
        return null;
      }
      const def = mapDefFor(tile.building.id, tile.building.category);
      const anchor = footprintAnchor(tile.id, def.w, def.d);
      return {u: anchor.u, v: anchor.v, w: def.w, d: def.d};
    });
    for (const rect of footpaths) {
      this.addGroundStrip(T, scene, gravel, rect.u0, rect.v0, rect.w, rect.d, 0.014);
    }
    const DASH_LENGTH = 1.6;
    const DASH_GAP = 1.9;
    const DASH_WIDTH = 0.22;
    for (const seg of segments) {
      const width = seg.w * BLOCK_WORLD_SIZE;
      const depth = seg.d * BLOCK_WORLD_SIZE;
      const cx = (seg.u0 + seg.w / 2) * BLOCK_WORLD_SIZE;
      const cz = (seg.v0 + seg.d / 2) * BLOCK_WORLD_SIZE;
      const surface = new T.PlaneGeometry(width, depth);
      this.disposables.push(surface);
      const mesh = new T.Mesh(surface, asphalt);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(cx, 0.02, cz); // just above the terrain, no z-fighting
      scene.add(mesh);
      // dashed center line along the road axis
      const runLength = (seg.axis === 'u' ? seg.w : seg.d) * BLOCK_WORLD_SIZE;
      const stride = DASH_LENGTH + DASH_GAP;
      for (let offset = stride / 2; offset + DASH_LENGTH / 2 < runLength; offset += stride) {
        const dashGeometry = seg.axis === 'u'
          ? new T.PlaneGeometry(DASH_LENGTH, DASH_WIDTH)
          : new T.PlaneGeometry(DASH_WIDTH, DASH_LENGTH);
        this.disposables.push(dashGeometry);
        const dash = new T.Mesh(dashGeometry, paint);
        dash.rotation.x = -Math.PI / 2;
        const along = offset - runLength / 2;
        dash.position.set(
          seg.axis === 'u' ? cx + along : cx,
          0.035,
          seg.axis === 'u' ? cz : cz + along,
        );
        scene.add(dash);
      }
    }
  }

  private buildBuildings(T: typeof THREE, scene: THREE.Scene,
                         tiles: GameDTO['tiles'], preset: LightPreset) {
    const placements = placementsFor(tiles);
    this.zone.run(() => this.buildingCount = placements.length);
    const textureCache = new Map<string, Promise<THREE.Texture>>();
    const roadIds = new Set(deriveRoadSegments(tiles).map(seg => seg.id));
    for (const placement of placements) {
      if (placement.kind === 'billboard') {
        this.addBillboard(T, scene, placement, preset, textureCache);
      } else {
        this.addBox(T, scene, placement, frontageSideFor(placement.tileId, roadIds));
      }
    }
  }

  private addBillboard(T: typeof THREE, scene: THREE.Scene, p: BuildingPlacement3D,
                       preset: LightPreset, cache: Map<string, Promise<THREE.Texture>>) {
    if (!cache.has(p.stampUrl!)) {
      cache.set(p.stampUrl!, this.loadStampTexture(T, p.stampUrl!));
    }
    cache.get(p.stampUrl!)!.then(texture => {
      if (this.destroyed || !this.scene) {
        return;
      }
      const geometry = new T.PlaneGeometry(p.quadWidth!, p.quadHeight!);
      const material = new T.MeshBasicMaterial({
        map: texture,
        transparent: true,
        alphaTest: 0.15,
        side: T.DoubleSide,
      });
      material.color.set(preset.artTint);
      this.disposables.push(geometry, material);
      const mesh = new T.Mesh(geometry, material);
      mesh.position.set(p.centerX, p.quadCenterY!, p.centerZ);
      this.scene.add(mesh);
      this.billboards.push({mesh, x: p.centerX, z: p.centerZ});
    }).catch(err => console.error('stamp texture failed:', p.stampUrl, err));
  }

  private addBox(T: typeof THREE, scene: THREE.Scene, p: BuildingPlacement3D,
                 frontage: FrontageSide | null) {
    const geometry = new T.BoxGeometry(p.boxW!, p.boxH!, p.boxD!);
    const material = new T.MeshLambertMaterial({color: '#d6d0c2'});
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(p.centerX, p.boxH! / 2, p.centerZ);
    scene.add(mesh);
    // thin accent cap in the building's color, mirroring the iso accent band
    const accent = p.color && p.color.trim() !== '' ? p.color : '#7d8a96';
    const capH = Math.min(1.2, p.boxH! * 0.15);
    const capGeometry = new T.BoxGeometry(p.boxW! * 1.001, capH, p.boxD! * 1.001);
    const capMaterial = new T.MeshLambertMaterial({color: accent});
    const cap = new T.Mesh(capGeometry, capMaterial);
    cap.position.set(p.centerX, p.boxH! - capH / 2, p.centerZ);
    scene.add(cap);
    this.disposables.push(geometry, material, capGeometry, capMaterial);
    // road-aware orientation: the entrance faces the building's street
    if (frontage) {
      const doorGeometry = new T.PlaneGeometry(1.4, Math.min(2.4, p.boxH! * 0.8));
      const doorMaterial = new T.MeshLambertMaterial({color: '#4a3b28'});
      this.disposables.push(doorGeometry, doorMaterial);
      const door = new T.Mesh(doorGeometry, doorMaterial);
      const doorY = Math.min(2.4, p.boxH! * 0.8) / 2;
      const gap = 0.03;
      if (frontage === 'E') {
        door.position.set(p.centerX + p.boxW! / 2 + gap, doorY, p.centerZ);
        door.rotation.y = Math.PI / 2;
      } else if (frontage === 'W') {
        door.position.set(p.centerX - p.boxW! / 2 - gap, doorY, p.centerZ);
        door.rotation.y = -Math.PI / 2;
      } else if (frontage === 'S') {
        door.position.set(p.centerX, doorY, p.centerZ + p.boxD! / 2 + gap);
      } else {
        door.position.set(p.centerX, doorY, p.centerZ - p.boxD! / 2 - gap);
        door.rotation.y = Math.PI;
      }
      scene.add(door);
    }
  }

  /** Rasterize a stamp SVG (viewBox-only, so size it explicitly) to a texture. */
  private async loadStampTexture(T: typeof THREE, url: string): Promise<THREE.Texture> {
    const svgText = await (await fetch(url)).text();
    const viewBox = svgText.match(/viewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number) ?? [0, 0, 300, 200];
    const width = 512;
    const height = Math.max(1, Math.round(width * viewBox[3] / viewBox[2]));
    const sized = svgText.replace('<svg ', `<svg width="${width}" height="${height}" `);
    const blobUrl = URL.createObjectURL(new Blob([sized], {type: 'image/svg+xml'}));
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = blobUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')!.drawImage(image, 0, 0, width, height);
      const texture = new T.CanvasTexture(canvas);
      texture.colorSpace = T.SRGBColorSpace;
      texture.anisotropy = 4;
      this.disposables.push(texture);
      return texture;
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  }

  private buildPowerNetwork(T: typeof THREE, scene: THREE.Scene, tiles: GameDTO['tiles']) {
    const powered = tiles.filter(tile => tile.hasPowerLine).map(tile => tile.id);
    if (powered.length === 0) {
      return;
    }
    const poleHeight = POLE_HEIGHT * METERS_PER_ISO_PX; // 9 m
    const poleGeometry = new T.CylinderGeometry(0.09, 0.13, poleHeight, 6);
    const armGeometry = new T.BoxGeometry(2.2, 0.14, 0.14);
    const poleMaterial = new T.MeshLambertMaterial({color: '#5b4a38'});
    this.disposables.push(poleGeometry, armGeometry, poleMaterial);

    const half = BLOCKS_PER_PARCEL / 2;
    const topOf = (id: number) => {
      const o = parcelOrigin(id);
      return {x: (o.u + half) * BLOCK_WORLD_SIZE, z: (o.v + half) * BLOCK_WORLD_SIZE};
    };
    for (const id of powered) {
      const {x, z} = topOf(id);
      const pole = new T.Mesh(poleGeometry, poleMaterial);
      pole.position.set(x, poleHeight / 2, z);
      scene.add(pole);
      const arm = new T.Mesh(armGeometry, poleMaterial);
      arm.position.set(x, poleHeight - 0.7, z);
      scene.add(arm);
    }

    const poweredSet = new Set(powered);
    const cableMaterial = new T.LineBasicMaterial({color: '#3a3f45'});
    this.disposables.push(cableMaterial);
    const sag = CABLE_SAG * METERS_PER_ISO_PX;
    for (const id of powered) {
      for (const nb of [id + 1, id + 10]) {
        const sameRow = nb === id + 1 && Math.floor(nb / 10) === Math.floor(id / 10);
        const below = nb === id + 10 && nb < 80;
        if (!poweredSet.has(nb) || !(sameRow || below)) {
          continue;
        }
        const a = topOf(id);
        const b = topOf(nb);
        const curve = new T.QuadraticBezierCurve3(
          new T.Vector3(a.x, poleHeight, a.z),
          new T.Vector3((a.x + b.x) / 2, poleHeight - sag, (a.z + b.z) / 2),
          new T.Vector3(b.x, poleHeight, b.z),
        );
        const geometry = new T.BufferGeometry().setFromPoints(curve.getPoints(16));
        this.disposables.push(geometry);
        scene.add(new T.Line(geometry, cableMaterial));
      }
    }
  }

  // ------------------------------------------------------------ controls

  private handleKey(e: KeyboardEvent, down: boolean) {
    const code = e.code;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      if (down) {
        this.keys.add(code);
        if (this.locked()) {
          e.preventDefault();
        }
      } else {
        this.keys.delete(code);
      }
    }
  }

  private handleMouseMove(e: MouseEvent) {
    if (!this.locked()) {
      return;
    }
    this.yaw -= e.movementX * MOUSE_SENSITIVITY;
    this.pitch -= e.movementY * MOUSE_SENSITIVITY; // mouse up → look up
    const limit = Math.PI / 2 - 0.08;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }

  private handleLockChange() {
    const isLocked = document.pointerLockElement === this.glCanvas.nativeElement;
    this.zone.run(() => {
      this.locked.set(isLocked);
      this.posAttr = `${this.posX.toFixed(1)},${this.posZ.toFixed(1)}`;
    });
  }

  private animate = () => {
    if (this.destroyed || !this.renderer || !this.scene || !this.camera) {
      return;
    }
    const now = performance.now();
    const dt = Math.min((now - this.lastFrame) / 1000, 0.1);
    this.lastFrame = now;

    if (this.locked()) {
      this.step(dt);
    }

    // Y-axis billboards face the player
    for (const b of this.billboards) {
      b.mesh.rotation.y = Math.atan2(this.posX - b.x, this.posZ - b.z);
    }

    const cosP = Math.cos(this.pitch);
    this.camera.position.set(this.posX, EYE_HEIGHT, this.posZ);
    this.camera.lookAt(
      this.posX + Math.sin(this.yaw) * cosP,
      EYE_HEIGHT + Math.sin(this.pitch),
      this.posZ + Math.cos(this.yaw) * cosP,
    );

    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.animate);
  };

  private step(dt: number) {
    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;
    if (forward === 0 && strafe === 0) {
      return;
    }
    const length = Math.hypot(forward, strafe);
    const speed = MOVE_SPEED * dt / length;
    // forward = (sin yaw, cos yaw); right = forward × up = (-cos yaw, sin yaw)
    const dx = (Math.sin(this.yaw) * forward - Math.cos(this.yaw) * strafe) * speed;
    const dz = (Math.cos(this.yaw) * forward + Math.sin(this.yaw) * strafe) * speed;
    // axis-separated sliding collision
    const nx = this.clampX(this.posX + dx);
    if (!this.blocked(nx, this.posZ)) {
      this.posX = nx;
    }
    const nz = this.clampZ(this.posZ + dz);
    if (!this.blocked(this.posX, nz)) {
      this.posZ = nz;
    }
  }

  private clampX(x: number): number {
    return Math.max(PLAYER_RADIUS, Math.min(WORLD_WIDTH - PLAYER_RADIUS, x));
  }

  private clampZ(z: number): number {
    return Math.max(PLAYER_RADIUS, Math.min(WORLD_DEPTH - PLAYER_RADIUS, z));
  }

  private blocked(x: number, z: number): boolean {
    if (!isWalkable(x, z, this.sea)) {
      return true;
    }
    for (const box of this.collisionBoxes) {
      if (x > box.minX - PLAYER_RADIUS && x < box.maxX + PLAYER_RADIUS
        && z > box.minZ - PLAYER_RADIUS && z < box.maxZ + PLAYER_RADIUS) {
        return true;
      }
    }
    return false;
  }
}
