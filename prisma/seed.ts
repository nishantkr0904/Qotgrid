import { PrismaClient, RfqStatus } from "@prisma/client";

const prisma = new PrismaClient();

const DEMO_RFQ_SLUG = "demo-office-hardware-q1";

type SeedItemSpec = {
  key: "laptop" | "monitor" | "chair";
  name: string;
  specs: string;
  quantity: number;
  unit: string;
};

const DEMO_ITEMS: SeedItemSpec[] = [
  {
    key: "laptop",
    name: "14-inch Business Laptop",
    specs: "16GB RAM, 512GB NVMe SSD, Intel Core Ultra 5 or equivalent, 3-yr NBD warranty",
    quantity: 50,
    unit: "unit",
  },
  {
    key: "monitor",
    name: "27-inch 4K USB-C Monitor",
    specs: "IPS panel, 65W+ USB-C power delivery, height-adjustable stand",
    quantity: 50,
    unit: "unit",
  },
  {
    key: "chair",
    name: "Ergonomic Task Office Chair",
    specs: "Mesh back, adjustable lumbar support, 4D armrests, BIFMA certified",
    quantity: 50,
    unit: "unit",
  },
];

const DEMO_BIDS: Array<{
  vendorName: string;
  vendorEmail: string;
  leadTimeDays: number;
  notes: string;
  unitPrices: Record<SeedItemSpec["key"], number>;
}> = [
  {
    vendorName: "Apex Office Supply",
    vendorEmail: "quotes@apexofficesupply.example.com",
    leadTimeDays: 18,
    notes: "Volume bundle discount applied across all three SKUs. Standard freight included.",
    unitPrices: {
      laptop: 980,
      monitor: 340,
      chair: 290,
    },
  },
  {
    vendorName: "RapidTech Procurement",
    vendorEmail: "bids@rapidtech.example.com",
    leadTimeDays: 7,
    notes: "In-stock at regional warehouse; expedited 7-day fulfillment guaranteed.",
    unitPrices: {
      laptop: 1080,
      monitor: 390,
      chair: 350,
    },
  },
  {
    vendorName: "Meridian Workplace Partners",
    vendorEmail: "rfq@meridianworkplace.example.com",
    leadTimeDays: 12,
    notes: "White-glove inside delivery and packaging removal included; 3-year chair warranty.",
    unitPrices: {
      laptop: 1025,
      monitor: 365,
      chair: 310,
    },
  },
];

async function main() {
  const existing = await prisma.rfq.findUnique({
    where: { slug: DEMO_RFQ_SLUG },
    select: { id: true, slug: true },
  });

  if (existing) {
    console.log(`Seed skipped: demo RFQ "${existing.slug}" (${existing.id}) already exists.`);
    return;
  }

  const result = await prisma.$transaction(async (tx) => {
    const rfq = await tx.rfq.create({
      data: {
        slug: DEMO_RFQ_SLUG,
        title: "50 laptops, 50 monitors, office chairs — due March 15",
        companyName: "Acme Operations Inc.",
        deliveryLocation: "Austin, TX (HQ Receiving Dock)",
        deadline: new Date("2027-03-15T17:00:00.000Z"),
        notes:
          "Deliveries must arrive palletized with serial number manifests. Net-30 terms preferred.",
        status: RfqStatus.OPEN,
      },
    });

    const itemIdByKey: Record<SeedItemSpec["key"], string> = {
      laptop: "",
      monitor: "",
      chair: "",
    };
    const quantityByKey: Record<SeedItemSpec["key"], number> = {
      laptop: 0,
      monitor: 0,
      chair: 0,
    };

    for (const item of DEMO_ITEMS) {
      const createdItem = await tx.rfqItem.create({
        data: {
          rfqId: rfq.id,
          name: item.name,
          specs: item.specs,
          quantity: item.quantity,
          unit: item.unit,
        },
      });
      itemIdByKey[item.key] = createdItem.id;
      quantityByKey[item.key] = createdItem.quantity;
    }

    for (const bid of DEMO_BIDS) {
      const itemPricesJson: Record<string, number> = {};
      let totalPrice = 0;

      for (const item of DEMO_ITEMS) {
        const itemId = itemIdByKey[item.key];
        const unitPrice = bid.unitPrices[item.key];
        itemPricesJson[itemId] = unitPrice;
        totalPrice += unitPrice * quantityByKey[item.key];
      }

      await tx.vendorBid.create({
        data: {
          rfqId: rfq.id,
          vendorName: bid.vendorName,
          vendorEmail: bid.vendorEmail,
          leadTimeDays: bid.leadTimeDays,
          notes: bid.notes,
          totalPrice,
          itemPricesJson,
        },
      });
    }

    return rfq;
  });

  console.log(`Seeded demo RFQ "${result.slug}" (${result.id}) with 3 items and 3 vendor bids.`);
}

main()
  .catch((err) => {
    console.error("Failed to seed database:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
