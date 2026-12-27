/**
 * @module SoAParticlePool
 * @description Pool de partículas y cuerpos ligeros 2.5D `(x, y, z)` implementado en Estructura
 * de Arreglos (`Float32Array` + `Uint8Array`) contiguos en memoria caché L1 con borrado
 * *swap-with-last* O(1). Garantiza 0 alocaciones por frame (Zero-GC) para:
 * - `EssenceOrbPool` (cristales físicos con balística 2.5D, rebote inelástico y magnetismo crítico)
 * - `CaveDropPool` (goteras subterráneas con caída libre y ondas elípticas 2:1)
 * - `QTEParticlePool` (chispas de forja, polen de esporas, escombros de basalto y polvo estelar)
 * @author Be a Legend Team
 * @version 1.0.0
 */

/**
 * Constantes de estado genérico de ranura en el pool.
 */
export const POOL_STATE = {
  INACTIVE: 0,
  BALLISTIC: 1,
  RESTING: 2,
  MAGNETIC: 3,
  RING: 4
};

export class SoAParticlePool {
  /**
   * @param {number} [capacity=64] - Capacidad máxima fija del pool
   */
  constructor(capacity = 64) {
    this.capacity = Math.max(8, capacity | 0);
    this.count = 0;

    // Arreglos tipados contiguos (0 objetos JS en tiempo de ejecución)
    this.x = new Float32Array(this.capacity);
    this.y = new Float32Array(this.capacity);
    this.z = new Float32Array(this.capacity);
    this.vx = new Float32Array(this.capacity);
    this.vy = new Float32Array(this.capacity);
    this.vz = new Float32Array(this.capacity);
    this.age = new Float32Array(this.capacity);
    this.maxAge = new Float32Array(this.capacity);
    this.value = new Float32Array(this.capacity);
    this.size = new Float32Array(this.capacity);
    this.state = new Uint8Array(this.capacity);
    this.kind = new Uint8Array(this.capacity);
    this.colorIdx = new Uint8Array(this.capacity);
  }

  /**
   * Limpia todas las ranuras activas en O(1) sin liberar buffers.
   */
  clear() {
    this.count = 0;
  }

  /**
   * Reserva e inicializa una nueva ranura en O(1). Si el pool está lleno, recicla la ranura 0
   * consolidando opcionalmente su valor en la ranura 1 (evita perder Esencia física).
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {number} vx
   * @param {number} vy
   * @param {number} vz
   * @param {number} maxAge
   * @param {number} [value=0]
   * @param {number} [kind=0]
   * @param {number} [colorIdx=0]
   * @param {number} [size=2]
   * @param {number} [state=1]
   * @returns {number} Índice asignado
   */
  spawn(x, y, z, vx, vy, vz, maxAge, value = 0, kind = 0, colorIdx = 0, size = 2, state = POOL_STATE.BALLISTIC) {
    let idx = this.count;
    if (idx >= this.capacity) {
      // Consolidar valor si existe antes de reciclar el más antiguo
      if (this.value[0] > 0 && this.capacity > 1) {
        this.value[1] += this.value[0];
      }
      idx = 0;
    } else {
      this.count++;
    }

    this.x[idx] = x;
    this.y[idx] = y;
    this.z[idx] = z;
    this.vx[idx] = vx;
    this.vy[idx] = vy;
    this.vz[idx] = vz;
    this.age[idx] = 0;
    this.maxAge[idx] = maxAge;
    this.value[idx] = value;
    this.size[idx] = size;
    this.state[idx] = state;
    this.kind[idx] = kind;
    this.colorIdx[idx] = colorIdx;
    return idx;
  }

  /**
   * Elimina la ranura `idx` en O(1) mediante intercambio con la última ranura activa (*swap-with-last*).
   * @param {number} idx
   */
  removeAt(idx) {
    const last = this.count - 1;
    if (idx < 0 || idx > last) return;
    if (idx !== last) {
      this.x[idx] = this.x[last];
      this.y[idx] = this.y[last];
      this.z[idx] = this.z[last];
      this.vx[idx] = this.vx[last];
      this.vy[idx] = this.vy[last];
      this.vz[idx] = this.vz[last];
      this.age[idx] = this.age[last];
      this.maxAge[idx] = this.maxAge[last];
      this.value[idx] = this.value[last];
      this.size[idx] = this.size[last];
      this.state[idx] = this.state[last];
      this.kind[idx] = this.kind[last];
      this.colorIdx[idx] = this.colorIdx[last];
    }
    this.count = last;
  }

  /**
   * Simula física balística 2.5D (Euler semi-implícito con gravedad, arrastre aéreo exponencial
   * y rebote inelástico contra `z = 0`).
   * @param {number} dt - Delta de tiempo en segundos
   * @param {Object} [opts]
   * @param {number} [opts.gravity=680]
   * @param {number} [opts.airDrag=2.4]
   * @param {number} [opts.restitution=0.46]
   * @param {number} [opts.groundFriction=0.72]
   * @param {boolean} [opts.expireOnMaxAge=true]
   * @param {((idx: number, impactSpeed: number) => void)|null} [opts.onBounce=null]
   */
  stepBallistics(dt, opts = null) {
    if (this.count === 0 || dt <= 0) return;
    const g = opts?.gravity ?? 680;
    const drag = Math.exp(-(opts?.airDrag ?? 2.4) * dt);
    const e = opts?.restitution ?? 0.46;
    const gFric = opts?.groundFriction ?? 0.72;
    const expire = opts?.expireOnMaxAge !== false;
    const onBounce = opts?.onBounce || null;

    for (let i = this.count - 1; i >= 0; i--) {
      this.age[i] += dt;
      if (expire && this.maxAge[i] > 0 && this.age[i] >= this.maxAge[i]) {
        this.removeAt(i);
        continue;
      }

      const st = this.state[i];
      if (st !== POOL_STATE.BALLISTIC) continue;

      this.vz[i] -= g * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      this.z[i] += this.vz[i] * dt;
      this.vx[i] *= drag;
      this.vy[i] *= drag;

      if (this.z[i] <= 0) {
        const impactSpeed = -this.vz[i];
        this.z[i] = 0;
        if (impactSpeed > 28) {
          this.vz[i] = impactSpeed * e;
          this.vx[i] *= gFric;
          this.vy[i] *= gFric;
          if (onBounce) onBounce(i, impactSpeed);
        } else {
          this.vz[i] = 0;
          this.vx[i] = 0;
          this.vy[i] = 0;
          this.state[i] = POOL_STATE.RESTING;
        }
      }
    }
  }
}
