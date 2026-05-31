import Database from 'better-sqlite3'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const dbPath = path.join(__dirname, '..', 'chromatography.db')
const db = new Database(dbPath)

db.pragma('journal_mode = WAL')

export interface SimulationParams {
  id?: number
  flowRate: number
  gradientStart: number
  gradientEnd: number
  gradientDuration: number
  columnLength: number
  particleSize: number
  created_at?: string
}

export interface PeakParameters {
  retentionTime: number
  peakHeight: number
  peakWidth: number
  peakArea: number
  asymmetry: number
  plates: number
}

export interface PeakBroadeningInfo {
  eddyDiffusion: number
  molecularDiffusion: number
  massTransferContribution: number
  totalHETP: number
  flowRate: number
}

export interface SeparationSnapshot {
  id?: number
  params_id: number
  time: number
  concentrationData: string
  resolution: number
  breakthroughData: string
  peakParameters: string
  overloadFactor: number
  theoreticalPlates: number
  HETP: number
  peakBroadening: string
  created_at?: string
}

export interface Protein {
  name: string
  color: string
  kA: number
  molecularWeight: number
}

export const PROTEINS: Protein[] = [
  { name: 'Protein A', color: '#ef4444', kA: 0.8, molecularWeight: 25000 },
  { name: 'Protein B', color: '#3b82f6', kA: 1.5, molecularWeight: 45000 },
  { name: 'Protein C', color: '#22c55e', kA: 2.5, molecularWeight: 65000 },
  { name: 'Protein D', color: '#f59e0b', kA: 3.8, molecularWeight: 150000 },
]

function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS simulation_params (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      flow_rate REAL NOT NULL,
      gradient_start REAL NOT NULL,
      gradient_end REAL NOT NULL,
      gradient_duration REAL NOT NULL,
      column_length REAL NOT NULL,
      particle_size REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS separation_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      params_id INTEGER NOT NULL,
      time REAL NOT NULL,
      concentration_data TEXT NOT NULL,
      resolution REAL NOT NULL,
      breakthrough_data TEXT NOT NULL,
      peak_parameters TEXT,
      overload_factor REAL DEFAULT 0,
      theoretical_plates REAL DEFAULT 0,
      hetp REAL DEFAULT 0,
      peak_broadening TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (params_id) REFERENCES simulation_params(id)
    )
  `)

  const pragma = db.pragma("table_info(separation_snapshots)") as Array<{ name: string }>
  const columns = pragma.map(c => c.name)
  
  if (!columns.includes('peak_parameters')) {
    db.exec('ALTER TABLE separation_snapshots ADD COLUMN peak_parameters TEXT')
  }
  if (!columns.includes('overload_factor')) {
    db.exec('ALTER TABLE separation_snapshots ADD COLUMN overload_factor REAL DEFAULT 0')
  }
  if (!columns.includes('theoretical_plates')) {
    db.exec('ALTER TABLE separation_snapshots ADD COLUMN theoretical_plates REAL DEFAULT 0')
  }
  if (!columns.includes('hetp')) {
    db.exec('ALTER TABLE separation_snapshots ADD COLUMN hetp REAL DEFAULT 0')
  }
  if (!columns.includes('peak_broadening')) {
    db.exec('ALTER TABLE separation_snapshots ADD COLUMN peak_broadening TEXT')
  }
}

initDatabase()

export function saveParams(params: Omit<SimulationParams, 'id' | 'created_at'>): number {
  const stmt = db.prepare(`
    INSERT INTO simulation_params 
    (flow_rate, gradient_start, gradient_end, gradient_duration, column_length, particle_size)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  const result = stmt.run(
    params.flowRate,
    params.gradientStart,
    params.gradientEnd,
    params.gradientDuration,
    params.columnLength,
    params.particleSize,
  )
  return Number(result.lastInsertRowid)
}

export function getParamsById(id: number): SimulationParams | null {
  const stmt = db.prepare(`
    SELECT 
      id,
      flow_rate as flowRate,
      gradient_start as gradientStart,
      gradient_end as gradientEnd,
      gradient_duration as gradientDuration,
      column_length as columnLength,
      particle_size as particleSize,
      created_at as createdAt
    FROM simulation_params WHERE id = ?
  `)
  const row = stmt.get(id) as SimulationParams | undefined
  return row || null
}

export function getAllParams(limit: number = 20): SimulationParams[] {
  const stmt = db.prepare(`
    SELECT 
      id,
      flow_rate as flowRate,
      gradient_start as gradientStart,
      gradient_end as gradientEnd,
      gradient_duration as gradientDuration,
      column_length as columnLength,
      particle_size as particleSize,
      created_at as createdAt
    FROM simulation_params 
    ORDER BY created_at DESC 
    LIMIT ?
  `)
  return stmt.all(limit) as SimulationParams[]
}

export function saveSnapshot(snapshot: Omit<SeparationSnapshot, 'id' | 'created_at'>): number {
  const stmt = db.prepare(`
    INSERT INTO separation_snapshots 
    (params_id, time, concentration_data, resolution, breakthrough_data, peak_parameters, overload_factor, theoretical_plates, hetp, peak_broadening)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const result = stmt.run(
    snapshot.params_id,
    snapshot.time,
    snapshot.concentrationData,
    snapshot.resolution,
    snapshot.breakthroughData,
    snapshot.peakParameters,
    snapshot.overloadFactor,
    snapshot.theoreticalPlates,
    snapshot.HETP,
    snapshot.peakBroadening,
  )
  return Number(result.lastInsertRowid)
}

export function getSnapshotsByParamsId(paramsId: number): SeparationSnapshot[] {
  const stmt = db.prepare(`
    SELECT 
      id,
      params_id as paramsId,
      time,
      concentration_data as concentrationData,
      resolution,
      breakthrough_data as breakthroughData,
      peak_parameters as peakParameters,
      overload_factor as overloadFactor,
      theoretical_plates as theoreticalPlates,
      hetp as HETP,
      peak_broadening as peakBroadening,
      created_at as createdAt
    FROM separation_snapshots 
    WHERE params_id = ? 
    ORDER BY time ASC
  `)
  return stmt.all(paramsId) as SeparationSnapshot[]
}

export function deleteParams(id: number): void {
  const deleteSnapshots = db.prepare('DELETE FROM separation_snapshots WHERE params_id = ?')
  const deleteParams = db.prepare('DELETE FROM simulation_params WHERE id = ?')
  
  const transaction = db.transaction(() => {
    deleteSnapshots.run(id)
    deleteParams.run(id)
  })
  
  transaction()
}

export default db
