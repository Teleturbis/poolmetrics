import AsyncStorage from '@react-native-async-storage/async-storage';

// --- Keys ---
const KEYS = {
  SETTINGS: '@poolmetrics_settings',
  LOGS: '@poolmetrics_logs',
  INVENTORY: '@poolmetrics_inventory',
  DOSES: '@poolmetrics_doses',
};

// --- Interfaces ---
export interface PoolSettings {
  id: number;
  volumeM3: number;
  targetPh: number;
  targetChlorine: number;
  updatedAt: string;
}

export interface PoolLog {
  id: string;
  timestamp: string;
  ph: number;
  chlorine: number;
  cya: number;
  temperature: number | null;
  cloudy: boolean;
  notes: string | null;
}

export type ChemicalType = 'PH_MINUS' | 'PH_PLUS' | 'CHLORINE' | 'FLOCCULANT' | 'ALGAECIDE' | 'OTHER';

export interface Chemical {
  id: string;
  name: string;
  type: ChemicalType;
  currentStock: number;
  unit: string;
  capacity: number;
  dosePerM3: number;
}

export interface ChemicalDose {
  id: string;
  timestamp: string;
  chemicalId: string;
  chemical?: Chemical;
  quantity: number;
  notes: string | null;
}

export interface Recommendation {
  chemicalId?: string;
  chemicalName: string;
  chemicalType: ChemicalType;
  amountNeeded: number;
  unit: string;
  message: string;
  stockAvailable: number;
  canFulfill: boolean;
}

export interface LogResponse {
  log: PoolLog;
  recommendations: Recommendation[];
}

export interface LatestRecommendationsResponse {
  log: PoolLog | null;
  recommendations: Recommendation[];
}

// --- Helpers ---
async function getJson<T>(key: string): Promise<T | null> {
  try {
    const val = await AsyncStorage.getItem(key);
    return val ? JSON.parse(val) : null;
  } catch (e) {
    console.error(`Error reading ${key} from AsyncStorage`, e);
    return null;
  }
}

async function setJson<T>(key: string, val: T): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(val));
  } catch (e) {
    console.error(`Error writing ${key} to AsyncStorage`, e);
  }
}

function generateUuid(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

// --- Default Seed Data ---
const DEFAULT_SETTINGS: PoolSettings = {
  id: 1,
  volumeM3: 25.0,
  targetPh: 7.2,
  targetChlorine: 1.0,
  updatedAt: new Date().toISOString(),
};

const DEFAULT_INVENTORY: Chemical[] = [
  {
    id: 'seed-ph-minus',
    name: 'pH-Minus Granulat',
    type: 'PH_MINUS',
    currentStock: 5000,
    unit: 'g',
    capacity: 5000,
    dosePerM3: 10.0, // 10g per m3 to lower pH by 0.1
  },
  {
    id: 'seed-ph-plus',
    name: 'pH-Plus Granulat',
    type: 'PH_PLUS',
    currentStock: 3000,
    unit: 'g',
    capacity: 3000,
    dosePerM3: 10.0, // 10g per m3 to raise pH by 0.1
  },
  {
    id: 'seed-chlorine',
    name: 'Chlor-Granulat (Schnellchlor)',
    type: 'CHLORINE',
    currentStock: 3000,
    unit: 'g',
    capacity: 3000,
    dosePerM3: 60.0, // 60% active chlorine
  },
  {
    id: 'seed-flocculant',
    name: 'Flockmittel Kartuschen',
    type: 'FLOCCULANT',
    currentStock: 8,
    unit: 'Stück',
    capacity: 8,
    dosePerM3: 0.02, // 1 cartridge per 50m3 (0.02)
  },
  {
    id: 'seed-algaecide',
    name: 'Algezid (Flüssig)',
    type: 'ALGAECIDE',
    currentStock: 1000,
    unit: 'ml',
    capacity: 1000,
    dosePerM3: 10.0, // 10ml per m3 weekly
  },
];

// --- Recommendation Engine ---
function calculateRecommendations(
  ph: number,
  chlorine: number,
  cya: number,
  cloudy: boolean,
  settings: PoolSettings,
  chemicals: Chemical[]
): Recommendation[] {
  const { volumeM3, targetPh, targetChlorine } = settings;
  const recommendations: Recommendation[] = [];

  // 1. pH Adjustment
  if (ph > targetPh + 0.05) {
    const diff = ph - targetPh;
    const phMinusChem = chemicals.find(c => c.type === 'PH_MINUS');
    const doseFactor = phMinusChem ? phMinusChem.dosePerM3 : 10.0;
    const amount = diff * 10 * doseFactor * volumeM3;
    
    recommendations.push({
      chemicalId: phMinusChem?.id,
      chemicalName: phMinusChem?.name || 'pH-Minus Granulat (Standard)',
      chemicalType: 'PH_MINUS',
      amountNeeded: Math.round(amount * 10) / 10,
      unit: phMinusChem?.unit || 'g',
      message: `Der pH-Wert (${ph}) ist höher als der Zielwert (${targetPh}). Füge ${Math.round(amount)}g pH-Minus hinzu.`,
      stockAvailable: phMinusChem ? phMinusChem.currentStock : 0,
      canFulfill: phMinusChem ? phMinusChem.currentStock >= amount : false
    });
  } else if (ph < targetPh - 0.05) {
    const diff = targetPh - ph;
    const phPlusChem = chemicals.find(c => c.type === 'PH_PLUS');
    const doseFactor = phPlusChem ? phPlusChem.dosePerM3 : 10.0;
    const amount = diff * 10 * doseFactor * volumeM3;
    
    recommendations.push({
      chemicalId: phPlusChem?.id,
      chemicalName: phPlusChem?.name || 'pH-Plus Granulat (Standard)',
      chemicalType: 'PH_PLUS',
      amountNeeded: Math.round(amount * 10) / 10,
      unit: phPlusChem?.unit || 'g',
      message: `Der pH-Wert (${ph}) ist niedriger als der Zielwert (${targetPh}). Füge ${Math.round(amount)}g pH-Plus hinzu.`,
      stockAvailable: phPlusChem ? phPlusChem.currentStock : 0,
      canFulfill: phPlusChem ? phPlusChem.currentStock >= amount : false
    });
  }

  // 2. Chlorine Adjustment
  if (chlorine < targetChlorine) {
    const diff = targetChlorine - chlorine;
    const chlorineChem = chemicals.find(c => c.type === 'CHLORINE');
    const activePercentage = (chlorineChem && chlorineChem.dosePerM3 > 0) ? chlorineChem.dosePerM3 : 33.3;
    const doseFactor = 100.0 / activePercentage;
    const amount = diff * doseFactor * volumeM3;
    
    recommendations.push({
      chemicalId: chlorineChem?.id,
      chemicalName: chlorineChem?.name || 'Chlor-Granulat (Standard)',
      chemicalType: 'CHLORINE',
      amountNeeded: Math.round(amount * 10) / 10,
      unit: chlorineChem?.unit || 'g',
      message: `Der Chlor-Wert (${chlorine} mg/l) ist niedriger als der Zielwert (${targetChlorine} mg/l). Füge ${Math.round(amount)}g Chlor hinzu.`,
      stockAvailable: chlorineChem ? chlorineChem.currentStock : 0,
      canFulfill: chlorineChem ? chlorineChem.currentStock >= amount : false
    });
  }

  // 3. Flocculant
  if (cloudy) {
    const flocChem = chemicals.find(c => c.type === 'FLOCCULANT');
    let amount = 1;
    let unit = 'Stück';
    
    if (flocChem) {
      unit = flocChem.unit;
      if (unit.toLowerCase() === 'ml') {
        amount = (volumeM3 / 10) * flocChem.dosePerM3;
      } else {
        amount = Math.max(1, Math.round(volumeM3 * flocChem.dosePerM3));
      }
    } else {
      amount = volumeM3 > 50 ? Math.ceil(volumeM3 / 50) : 1;
    }

    recommendations.push({
      chemicalId: flocChem?.id,
      chemicalName: flocChem?.name || 'Flockmittel (Standard)',
      chemicalType: 'FLOCCULANT',
      amountNeeded: Math.round(amount * 10) / 10,
      unit: unit,
      message: `Das Wasser ist trüb. Füge ${Math.round(amount * 10) / 10} ${unit} Flockmittel hinzu.`,
      stockAvailable: flocChem ? flocChem.currentStock : 0,
      canFulfill: flocChem ? flocChem.currentStock >= amount : false
    });
  }

  // 4. Cyanursäure (CYA) Adjustment
  if (cya > 40) {
    const waterChangePercent = ((cya - 25) / cya) * 100;
    const roundedPercent = Math.round(waterChangePercent);
    recommendations.push({
      chemicalName: 'Teilwasserwechsel (Frischwasser)',
      chemicalType: 'OTHER',
      amountNeeded: roundedPercent,
      unit: '%',
      message: `Die Cyanursäure (${cya} ppm) ist hoch (>40 ppm). Führe einen Teilwasserwechsel von ca. ${roundedPercent}% durch und steige auf anorganisches Chlor um, um den Wert langfristig zu senken.`,
      stockAvailable: 0,
      canFulfill: true
    });
  } else if (cya > 30) {
    recommendations.push({
      chemicalName: 'Anorganisches Chlor verwenden',
      chemicalType: 'OTHER',
      amountNeeded: 0,
      unit: '',
      message: `Die Cyanursäure ist erhöht (${cya} ppm). Verwende ab jetzt anorganisches Chlor (ohne Stabilisator), um einen weiteren Anstieg zu verhindern und große Wasserwechsel zu vermeiden.`,
      stockAvailable: 0,
      canFulfill: true
    });
  }

  return recommendations;
}

// --- API Client ---
export const api = {
  // 1. Settings
  async getSettings(): Promise<PoolSettings> {
    let settings = await getJson<PoolSettings>(KEYS.SETTINGS);
    if (!settings) {
      settings = DEFAULT_SETTINGS;
      await setJson(KEYS.SETTINGS, settings);
    }
    return settings;
  },

  async updateSettings(settings: Omit<PoolSettings, 'id' | 'updatedAt'>): Promise<PoolSettings> {
    const updated: PoolSettings = {
      id: 1,
      volumeM3: parseFloat(settings.volumeM3 as any),
      targetPh: parseFloat(settings.targetPh as any),
      targetChlorine: parseFloat(settings.targetChlorine as any),
      updatedAt: new Date().toISOString(),
    };
    await setJson(KEYS.SETTINGS, updated);
    return updated;
  },

  // 2. Logs
  async getLogs(): Promise<PoolLog[]> {
    const logs = await getJson<PoolLog[]>(KEYS.LOGS);
    if (!logs) return [];
    return logs.map(log => ({
      ...log,
      cya: log.cya !== undefined && log.cya !== null ? log.cya : 0
    }));
  },

  async addLog(log: Omit<PoolLog, 'id' | 'timestamp'>): Promise<LogResponse> {
    const logs = await this.getLogs();
    const parsedCya = parseFloat(log.cya as any);
    const newLog: PoolLog = {
      id: generateUuid(),
      timestamp: new Date().toISOString(),
      ph: parseFloat(log.ph as any),
      chlorine: parseFloat(log.chlorine as any),
      cya: isNaN(parsedCya) ? 0 : parsedCya,
      temperature: log.temperature ? parseFloat(log.temperature as any) : null,
      cloudy: !!log.cloudy,
      notes: log.notes || null,
    };

    const updatedLogs = [newLog, ...logs];
    await setJson(KEYS.LOGS, updatedLogs);

    const settings = await this.getSettings();
    const chemicals = await this.getInventory();
    const recommendations = calculateRecommendations(
      newLog.ph,
      newLog.chlorine,
      newLog.cya,
      newLog.cloudy,
      settings,
      chemicals
    );

    return { log: newLog, recommendations };
  },

  async getLatestRecommendations(): Promise<LatestRecommendationsResponse> {
    const logs = await this.getLogs();
    if (logs.length === 0) {
      return { log: null, recommendations: [] };
    }
    const latest = logs[0];
    const settings = await this.getSettings();
    const chemicals = await this.getInventory();
    const recommendations = calculateRecommendations(
      latest.ph,
      latest.chlorine,
      latest.cya !== undefined ? latest.cya : 0,
      latest.cloudy,
      settings,
      chemicals
    );

    return { log: latest, recommendations };
  },

  // 3. Inventory (Chemicals)
  async getInventory(): Promise<Chemical[]> {
    let chemicals = await getJson<Chemical[]>(KEYS.INVENTORY);
    if (!chemicals) {
      chemicals = DEFAULT_INVENTORY;
      await setJson(KEYS.INVENTORY, chemicals);
    }
    return chemicals;
  },

  async addChemical(chemical: Omit<Chemical, 'id' | 'createdAt' | 'updatedAt'>): Promise<Chemical> {
    const inventory = await this.getInventory();
    const newChem: Chemical = {
      id: generateUuid(),
      name: chemical.name,
      type: chemical.type,
      currentStock: parseFloat(chemical.currentStock as any),
      unit: chemical.unit,
      capacity: parseFloat(chemical.capacity as any),
      dosePerM3: parseFloat(chemical.dosePerM3 as any),
    };
    const updated = [...inventory, newChem];
    await setJson(KEYS.INVENTORY, updated);
    return newChem;
  },

  async updateChemical(id: string, chemical: Omit<Chemical, 'id' | 'createdAt' | 'updatedAt'>): Promise<Chemical> {
    const inventory = await this.getInventory();
    const index = inventory.findIndex(c => c.id === id);
    if (index === -1) throw new Error('Chemical not found');

    const updatedChem: Chemical = {
      id,
      name: chemical.name,
      type: chemical.type,
      currentStock: parseFloat(chemical.currentStock as any),
      unit: chemical.unit,
      capacity: parseFloat(chemical.capacity as any),
      dosePerM3: parseFloat(chemical.dosePerM3 as any),
    };

    inventory[index] = updatedChem;
    await setJson(KEYS.INVENTORY, inventory);
    return updatedChem;
  },

  async deleteChemical(id: string): Promise<{ message: string }> {
    const inventory = await this.getInventory();
    const filtered = inventory.filter(c => c.id !== id);
    await setJson(KEYS.INVENTORY, filtered);
    return { message: 'Chemical deleted successfully' };
  },

  // 4. Dosing (Usage)
  async getDoses(): Promise<ChemicalDose[]> {
    const doses = await getJson<ChemicalDose[]>(KEYS.DOSES);
    if (!doses) return [];
    
    // Join with chemicals to get details
    const inventory = await this.getInventory();
    return doses.map(d => ({
      ...d,
      chemical: inventory.find(c => c.id === d.chemicalId),
    }));
  },

  async logDose(chemicalId: string, quantity: number, notes?: string): Promise<ChemicalDose> {
    const inventory = await this.getInventory();
    const chemIndex = inventory.findIndex(c => c.id === chemicalId);
    if (chemIndex === -1) throw new Error('Chemical not found');

    // Deduct stock
    const chemical = inventory[chemIndex];
    chemical.currentStock = Math.max(0, chemical.currentStock - parseFloat(quantity as any));
    await setJson(KEYS.INVENTORY, inventory);

    // Save dose log
    const doses = await getJson<ChemicalDose[]>(KEYS.DOSES) || [];
    const newDose: ChemicalDose = {
      id: generateUuid(),
      timestamp: new Date().toISOString(),
      chemicalId,
      quantity: parseFloat(quantity as any),
      notes: notes || null,
    };
    await setJson(KEYS.DOSES, [newDose, ...doses]);

    return {
      ...newDose,
      chemical,
    };
  },

  // 5. Backups: Export and Import
  async exportData(): Promise<string> {
    const settings = await this.getSettings();
    const logs = await this.getLogs();
    const inventory = await this.getInventory();
    const doses = await getJson<any[]>(KEYS.DOSES) || [];

    const backup = {
      version: 1,
      settings,
      logs,
      inventory,
      doses,
    };

    return JSON.stringify(backup, null, 2);
  },

  async importData(jsonString: string): Promise<void> {
    const backup = JSON.parse(jsonString);

    if (!backup || typeof backup !== 'object') {
      throw new Error('Ungültiges Backup-Format.');
    }

    // Basic structure validation
    if (!backup.settings || !Array.isArray(backup.inventory)) {
      throw new Error('Fehlende Pflichtdaten (Einstellungen/Lager) in Backup-Datei.');
    }

    // Map logs to ensure cya property is populated
    const logs = Array.isArray(backup.logs)
      ? backup.logs.map((log: any) => ({
          ...log,
          cya: log.cya !== undefined && log.cya !== null ? log.cya : 0,
        }))
      : [];

    await setJson(KEYS.SETTINGS, backup.settings);
    await setJson(KEYS.INVENTORY, backup.inventory);
    await setJson(KEYS.LOGS, logs);
    await setJson(KEYS.DOSES, backup.doses || []);
  },

  async clearAllData(): Promise<void> {
    await AsyncStorage.multiRemove([
      KEYS.SETTINGS,
      KEYS.LOGS,
      KEYS.INVENTORY,
      KEYS.DOSES,
      '@poolmetrics_onboarding_completed'
    ]);
  },
};
