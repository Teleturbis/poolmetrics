import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient, ChemicalType } from '@prisma/client';

dotenv.config();

const app = express();
const prisma = new PrismaClient();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Helper to calculate chemical recommendations
interface Recommendation {
  chemicalId?: string;
  chemicalName: string;
  chemicalType: ChemicalType;
  amountNeeded: number;
  unit: string;
  message: string;
  stockAvailable: number;
  canFulfill: boolean;
}

async function getRecommendations(ph: number, chlorine: number, cloudy: boolean) {
  // Get pool settings
  let settings = await prisma.poolSettings.findFirst();
  if (!settings) {
    settings = await prisma.poolSettings.create({
      data: { volumeM3: 25.0, targetPh: 7.2, targetChlorine: 1.0 }
    });
  }

  const { volumeM3, targetPh, targetChlorine } = settings;
  const chemicals = await prisma.chemical.findMany();
  const recommendations: Recommendation[] = [];

  // 1. pH Adjustment
  if (ph > targetPh + 0.05) {
    const diff = ph - targetPh;
    const phMinusChem = chemicals.find(c => c.type === ChemicalType.PH_MINUS);
    
    // Default dose: 10g per m3 to lower pH by 0.1
    const doseFactor = phMinusChem ? phMinusChem.dosePerM3 : 10.0;
    const amount = diff * 10 * doseFactor * volumeM3; // (diff/0.1) * doseFactor * volume
    
    recommendations.push({
      chemicalId: phMinusChem?.id,
      chemicalName: phMinusChem?.name || 'pH-Minus Granulat (Standard)',
      chemicalType: ChemicalType.PH_MINUS,
      amountNeeded: Math.round(amount * 10) / 10,
      unit: phMinusChem?.unit || 'g',
      message: `Der pH-Wert (${ph}) ist höher als der Zielwert (${targetPh}). Füge ${Math.round(amount)}g pH-Minus hinzu.`,
      stockAvailable: phMinusChem ? phMinusChem.currentStock : 0,
      canFulfill: phMinusChem ? phMinusChem.currentStock >= amount : false
    });
  } else if (ph < targetPh - 0.05) {
    const diff = targetPh - ph;
    const phPlusChem = chemicals.find(c => c.type === ChemicalType.PH_PLUS);
    
    // Default dose: 10g per m3 to raise pH by 0.1
    const doseFactor = phPlusChem ? phPlusChem.dosePerM3 : 10.0;
    const amount = diff * 10 * doseFactor * volumeM3;
    
    recommendations.push({
      chemicalId: phPlusChem?.id,
      chemicalName: phPlusChem?.name || 'pH-Plus Granulat (Standard)',
      chemicalType: ChemicalType.PH_PLUS,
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
    const chlorineChem = chemicals.find(c => c.type === ChemicalType.CHLORINE);
    
    // For chlorine: dosePerM3 represents the active ingredient percentage (e.g. 60 for 60%).
    // 1 ppm in 1 m3 requires 1g of active chlorine.
    // Product needed = 1g / (activePercentage / 100) = 100 / activePercentage.
    const activePercentage = (chlorineChem && chlorineChem.dosePerM3 > 0) ? chlorineChem.dosePerM3 : 33.3; // 33.3% gives 3g fallback
    const doseFactor = 100.0 / activePercentage;
    const amount = diff * doseFactor * volumeM3;
    
    recommendations.push({
      chemicalId: chlorineChem?.id,
      chemicalName: chlorineChem?.name || 'Chlor-Granulat (Standard)',
      chemicalType: ChemicalType.CHLORINE,
      amountNeeded: Math.round(amount * 10) / 10,
      unit: chlorineChem?.unit || 'g',
      message: `Der Chlor-Wert (${chlorine} mg/l) ist niedriger als der Zielwert (${targetChlorine} mg/l). Füge ${Math.round(amount)}g Chlor hinzu.`,
      stockAvailable: chlorineChem ? chlorineChem.currentStock : 0,
      canFulfill: chlorineChem ? chlorineChem.currentStock >= amount : false
    });
  }

  // 3. Flocculant (Flockmittel)
  if (cloudy) {
    const flocChem = chemicals.find(c => c.type === ChemicalType.FLOCCULANT);
    let amount = 1;
    let unit = 'Stück';
    
    if (flocChem) {
      unit = flocChem.unit;
      if (unit.toLowerCase() === 'ml') {
        // Liquid flocculant: approx 50ml per 10m3
        amount = (volumeM3 / 10) * flocChem.dosePerM3; // dosePerM3 defaults to 50ml
      } else {
        // Cartridge: 1 cartridge per 50m3, min 1
        amount = Math.max(1, Math.round(volumeM3 * flocChem.dosePerM3)); // dosePerM3 defaults to 0.02
      }
    } else {
      // Default: 1 cartridge
      amount = volumeM3 > 50 ? Math.ceil(volumeM3 / 50) : 1;
    }

    recommendations.push({
      chemicalId: flocChem?.id,
      chemicalName: flocChem?.name || 'Flockmittel (Standard)',
      chemicalType: ChemicalType.FLOCCULANT,
      amountNeeded: Math.round(amount * 10) / 10,
      unit: unit,
      message: `Das Wasser ist trüb. Füge ${Math.round(amount * 10) / 10} ${unit} Flockmittel hinzu.`,
      stockAvailable: flocChem ? flocChem.currentStock : 0,
      canFulfill: flocChem ? flocChem.currentStock >= amount : false
    });
  }

  return recommendations;
}

// --- Endpoints ---

// 1. Settings Endpoints
app.get('/api/pool-settings', async (req: Request, res: Response) => {
  try {
    let settings = await prisma.poolSettings.findFirst();
    if (!settings) {
      settings = await prisma.poolSettings.create({
        data: { volumeM3: 25.0, targetPh: 7.2, targetChlorine: 1.0 }
      });
    }
    res.json(settings);
  } catch (error) {
    console.error('Error fetching pool settings:', error);
    res.status(500).json({ error: 'Server error fetching settings' });
  }
});

app.put('/api/pool-settings', async (req: Request, res: Response) => {
  try {
    const { volumeM3, targetPh, targetChlorine } = req.body;
    let settings = await prisma.poolSettings.findFirst();

    if (settings) {
      settings = await prisma.poolSettings.update({
        where: { id: settings.id },
        data: {
          volumeM3: parseFloat(volumeM3),
          targetPh: parseFloat(targetPh),
          targetChlorine: parseFloat(targetChlorine)
        }
      });
    } else {
      settings = await prisma.poolSettings.create({
        data: {
          volumeM3: parseFloat(volumeM3),
          targetPh: parseFloat(targetPh),
          targetChlorine: parseFloat(targetChlorine)
        }
      });
    }
    res.json(settings);
  } catch (error) {
    console.error('Error updating pool settings:', error);
    res.status(500).json({ error: 'Server error updating settings' });
  }
});

// 2. Logging Endpoints
app.get('/api/logs', async (req: Request, res: Response) => {
  try {
    const logs = await prisma.poolLog.findMany({
      orderBy: { timestamp: 'desc' },
      take: 50 // Limit to last 50 logs for display
    });
    res.json(logs);
  } catch (error) {
    console.error('Error fetching logs:', error);
    res.status(500).json({ error: 'Server error fetching logs' });
  }
});

app.post('/api/logs', async (req: Request, res: Response) => {
  try {
    const { ph, chlorine, temperature, cloudy, notes } = req.body;
    
    const parsedPh = parseFloat(ph);
    const parsedChlorine = parseFloat(chlorine);
    const parsedTemp = temperature ? parseFloat(temperature) : null;

    const log = await prisma.poolLog.create({
      data: {
        ph: parsedPh,
        chlorine: parsedChlorine,
        temperature: parsedTemp,
        cloudy: !!cloudy,
        notes: notes || null
      }
    });

    const recommendations = await getRecommendations(parsedPh, parsedChlorine, !!cloudy);

    res.status(201).json({ log, recommendations });
  } catch (error) {
    console.error('Error creating log:', error);
    res.status(500).json({ error: 'Server error creating log' });
  }
});

// Endpoint to get recommendations for the latest values without adding a log
app.get('/api/logs/latest-recommendations', async (req: Request, res: Response) => {
  try {
    const latestLog = await prisma.poolLog.findFirst({
      orderBy: { timestamp: 'desc' }
    });

    if (!latestLog) {
      return res.json({ log: null, recommendations: [] });
    }

    const recommendations = await getRecommendations(latestLog.ph, latestLog.chlorine, latestLog.cloudy);
    res.json({ log: latestLog, recommendations });
  } catch (error) {
    console.error('Error getting latest recommendations:', error);
    res.status(500).json({ error: 'Server error getting recommendations' });
  }
});

// 3. Inventory (Chemicals) Endpoints
app.get('/api/inventory', async (req: Request, res: Response) => {
  try {
    const chemicals = await prisma.chemical.findMany({
      orderBy: { name: 'asc' }
    });
    res.json(chemicals);
  } catch (error) {
    console.error('Error fetching chemicals:', error);
    res.status(500).json({ error: 'Server error fetching chemicals' });
  }
});

app.post('/api/inventory', async (req: Request, res: Response) => {
  try {
    const { name, type, currentStock, unit, capacity, dosePerM3 } = req.body;

    const chemical = await prisma.chemical.create({
      data: {
        name,
        type: type as ChemicalType,
        currentStock: parseFloat(currentStock),
        unit,
        capacity: parseFloat(capacity),
        dosePerM3: parseFloat(dosePerM3)
      }
    });

    res.status(201).json(chemical);
  } catch (error) {
    console.error('Error creating chemical:', error);
    res.status(500).json({ error: 'Server error creating chemical' });
  }
});

app.put('/api/inventory/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, currentStock, unit, capacity, dosePerM3, type } = req.body;

    const chemical = await prisma.chemical.update({
      where: { id },
      data: {
        name,
        type: type as ChemicalType,
        currentStock: parseFloat(currentStock),
        unit,
        capacity: parseFloat(capacity),
        dosePerM3: parseFloat(dosePerM3)
      }
    });

    res.json(chemical);
  } catch (error) {
    console.error('Error updating chemical:', error);
    res.status(500).json({ error: 'Server error updating chemical' });
  }
});

app.delete('/api/inventory/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.chemical.delete({
      where: { id }
    });
    res.json({ message: 'Chemical deleted successfully' });
  } catch (error) {
    console.error('Error deleting chemical:', error);
    res.status(500).json({ error: 'Server error deleting chemical' });
  }
});

// 4. Chemical Dosing Endpoints (Usage History)
app.get('/api/doses', async (req: Request, res: Response) => {
  try {
    const doses = await prisma.chemicalDose.findMany({
      include: {
        chemical: true
      },
      orderBy: { timestamp: 'desc' },
      take: 50
    });
    res.json(doses);
  } catch (error) {
    console.error('Error fetching doses:', error);
    res.status(500).json({ error: 'Server error fetching doses' });
  }
});

app.post('/api/doses', async (req: Request, res: Response) => {
  try {
    const { chemicalId, quantity, notes } = req.body;
    const parsedQuantity = parseFloat(quantity);

    // 1. Create the dose log
    const dose = await prisma.chemicalDose.create({
      data: {
        chemicalId,
        quantity: parsedQuantity,
        notes: notes || null
      },
      include: {
        chemical: true
      }
    });

    // 2. Deduct from chemical inventory stock
    await prisma.chemical.update({
      where: { id: chemicalId },
      data: {
        currentStock: {
          decrement: parsedQuantity
        }
      }
    });

    res.status(201).json(dose);
  } catch (error) {
    console.error('Error creating dose:', error);
    res.status(500).json({ error: 'Server error creating dose' });
  }
});

app.listen(port, () => {
  console.log(`PoolMetrics server running on port ${port}`);
});
