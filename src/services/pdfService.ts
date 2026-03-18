import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { Move, InventoryItem } from "../types";

export const generateQuotePDF = (move: Move, items: InventoryItem[]) => {
  const doc = new jsPDF();

  // Header
  doc.setFontSize(22);
  doc.setTextColor(90, 90, 64); // #5A5A40
  doc.text("MoveScan AI - Quote Summary", 14, 22);

  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`Generated on: ${new Date().toLocaleDateString()}`, 14, 30);

  // Move Details
  doc.setFontSize(14);
  doc.setTextColor(26, 26, 26); // #1a1a1a
  doc.text("Move Details", 14, 45);

  const totalRooms = new Set(items.map(i => i.room)).size;

  doc.setFontSize(10);
  const moveDetails = [
    ["Origin", move.origin],
    ["Destination", move.destination],
    ["Home Size", move.homeSize],
    ["Status", move.status],
    ["Total Rooms", totalRooms.toString()],
    ["Total Items", items.length.toString()],
    ["Total Volume", `${move.totalVolume.toFixed(2)} m³`],
    ["Total Chargeable Weight", `${move.totalChargeableWeight?.toFixed(2) || 0} kg`],
  ];

  autoTable(doc, {
    startY: 50,
    head: [["Property", "Value"]],
    body: moveDetails,
    theme: 'striped',
    headStyles: { fillColor: [90, 90, 64] },
  });

  // Cost Estimation
  const costEstimation = move.costEstimation || {
    base_rate_per_kg: 1.50,
    fuel_surcharge_percent: 0.12,
    fixed_fees: {
      residential_pickup: 50.00,
      liftgate_service: 25.00
    },
    estimated_total_cost: ((move.totalChargeableWeight || 0) * 1.50 * 1.12) + 50 + 25
  };

  const startY = (doc as any).lastAutoTable.finalY + 15;
  doc.setFontSize(14);
  doc.text("Financial Logic (Cost Estimation)", 14, startY);

  const costDetails = [
    ["Base Rate per kg", `$${costEstimation.base_rate_per_kg.toFixed(2)}`],
    ["Fuel Surcharge", `${(costEstimation.fuel_surcharge_percent * 100).toFixed(0)}%`],
    ["Residential Pickup", `$${costEstimation.fixed_fees.residential_pickup.toFixed(2)}`],
    ["Liftgate Service", `$${costEstimation.fixed_fees.liftgate_service.toFixed(2)}`],
    ["Estimated Total Cost", `$${costEstimation.estimated_total_cost.toFixed(2)}`],
  ];

  autoTable(doc, {
    startY: startY + 5,
    head: [["Fee Type", "Amount"]],
    body: costDetails,
    theme: 'grid',
    headStyles: { fillColor: [90, 90, 64] },
    styles: { fontStyle: 'bold' },
  });

  // Inventory Table
  const startYInventory = (doc as any).lastAutoTable.finalY + 15;
  doc.setFontSize(14);
  doc.text("Inventory Items", 14, startYInventory);

  const inventoryData = items.map(item => [
    item.name,
    item.room,
    item.category || "N/A",
    item.size,
    `${item.volume.toFixed(2)} m³`,
    `${item.aiMetadata?.weight_logic?.chargeable_weight_kg.toFixed(2) || 0} kg`,
    item.isFragile ? "Yes" : "No"
  ]);

  autoTable(doc, {
    startY: startYInventory + 5,
    head: [["Item", "Room", "Category", "Size", "Volume", "Weight", "Fragile"]],
    body: inventoryData,
    theme: 'striped',
    headStyles: { fillColor: [90, 90, 64] },
  });

  // Footer
  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text(
      `MoveScan AI - Confidential Quote Summary - Page ${i} of ${pageCount}`,
      105,
      doc.internal.pageSize.height - 10,
      { align: "center" }
    );
  }

  doc.save(`MoveScan_Quote_${move.origin}_to_${move.destination}.pdf`);
};
