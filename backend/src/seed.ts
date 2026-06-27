import { PrismaClient, ChemicalType } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // 1. Seed Pool Settings if not exists
  const settingsCount = await prisma.poolSettings.count();
  if (settingsCount === 0) {
    await prisma.poolSettings.create({
      data: {
        volumeM3: 25.0, // Default volume 25 m3
        targetPh: 7.2,
        targetChlorine: 1.0
      }
    });
    console.log('Created default pool settings.');
  }

  // 2. Seed default chemicals if not exists
  const chemicalCount = await prisma.chemical.count();
  if (chemicalCount === 0) {
    await prisma.chemical.createMany({
      data: [
        {
          name: 'pH-Minus Granulat',
          type: ChemicalType.PH_MINUS,
          currentStock: 5000, // 5kg
          unit: 'g',
          capacity: 5000,
          dosePerM3: 10.0 // 10g per m3 to lower pH by 0.1
        },
        {
          name: 'pH-Plus Granulat',
          type: ChemicalType.PH_PLUS,
          currentStock: 3000, // 3kg
          unit: 'g',
          capacity: 3000,
          dosePerM3: 10.0 // 10g per m3 to raise pH by 0.1
        },
        {
          name: 'Chlor-Granulat (Schnellchlor)',
          type: ChemicalType.CHLORINE,
          currentStock: 3000, // 3kg
          unit: 'g',
          capacity: 3000,
          dosePerM3: 60.0 // 60% active chlorine
        },
        {
          name: 'Flockmittel Kartuschen',
          type: ChemicalType.FLOCCULANT,
          currentStock: 8, // 8 cartridges
          unit: 'Stück',
          capacity: 8,
          dosePerM3: 0.02 // 1 cartridge per 50m3 (1/50 = 0.02)
        },
        {
          name: 'Algezid (Flüssig)',
          type: ChemicalType.ALGAECIDE,
          currentStock: 1000, // 1000ml (1L)
          unit: 'ml',
          capacity: 1000,
          dosePerM3: 10.0 // 10ml per m3 weekly maintenance (default config)
        }
      ]
    });
    console.log('Created default chemical inventory.');
  }

  console.log('Seeding finished!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
