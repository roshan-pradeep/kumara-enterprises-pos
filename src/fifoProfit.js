// src/fifoProfit.js

function getLocalDateString(dateObj = new Date()) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getItemCode(item) {
  return String(
    item?.barcode ?? item?.upc_code ?? item?.upc ?? item?.id ?? ""
  ).trim();
}

function getSortTimestamp(record, dateFields = []) {
  for (const field of dateFields) {
    const val = record?.[field];
    if (!val) continue;

    if (typeof val?.toMillis === "function") {
      return val.toMillis();
    }
    if (typeof val?.seconds === "number") {
      return val.seconds * 1000;
    }
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
      return val.getTime();
    }
    if (typeof val === "string" || typeof val === "number") {
      const parsed = Date.parse(String(val));
      if (!Number.isNaN(parsed)) {
        return parsed;
      }
    }
  }
  return 0;
}

/**
 * purchasesList සහ salesList මත පදනම්ව FIFO Profit ගණනය කරයි.
 * Bill item එකක `returnedQty` තිබේ නම් `effectiveQty = originalQty - returnedQty` ලෙස ගණනය කරයි.
 *
 * @param {Array} purchasesList - Firestore `purchases` docs ({ barcode/upc_code/upc, price/cost, qty, invoiceDate, createdAt, invoiceNo })
 * @param {Array} salesList - Sales/Bills docs ({ date/createdAt, items: [{ barcode/upc_code/upc, qty, returnedQty, price/sellingPrice/ourPrice }] })
 * @param {Object} fallbackCostMap - { [barcode]: number } (purchase record නොමැති අවස්ථාවලට)
 * @returns {{
 *   totalProfit: number,
 *   todayProfit: number,
 *   getMonthlyProfit: (yearMonth: string) => number,
 *   itemBreakdown: Array
 * }}
 */
export function calculateFifoProfit(
  purchasesList = [],
  salesList = [],
  fallbackCostMap = {}
) {
  // 1. Barcode / UPC අනුව Purchase Batches සකස් කිරීම (පරණම එක මුලින් එන සේ)
  const batchesByBarcode = {};

  const sortedPurchases = [...purchasesList].sort((a, b) => {
    const timeA = getSortTimestamp(a, ["invoiceDate", "date", "createdAt"]);
    const timeB = getSortTimestamp(b, ["invoiceDate", "date", "createdAt"]);
    if (timeA !== timeB) return timeA - timeB;

    const invA = String(a?.invoiceNo || "");
    const invB = String(b?.invoiceNo || "");
    return invA.localeCompare(invB, undefined, { numeric: true });
  });

  for (const p of sortedPurchases) {
    const code = getItemCode(p);
    const qty = Number(p?.qty) || 0;
    const unitCost = Number(p?.price ?? p?.cost) || 0;

    if (!code || qty <= 0) continue;

    if (!batchesByBarcode[code]) {
      batchesByBarcode[code] = [];
    }

    batchesByBarcode[code].push({
      remainingQty: qty,
      unitCost,
      invoiceNo: p?.invoiceNo || "",
      invoiceDate: p?.invoiceDate || "",
    });
  }

  // 2. Sales පිළිවෙළට සකස් කිරීම (පරණම sale එක මුලින් එන සේ)
  const sortedSales = [...salesList].sort((a, b) => {
    const timeA = getSortTimestamp(a, ["date", "saleDate", "createdAt"]);
    const timeB = getSortTimestamp(b, ["date", "saleDate", "createdAt"]);
    return timeA - timeB;
  });

  const todayStr = getLocalDateString();
  let totalProfit = 0;
  let todayProfit = 0;
  const monthlyProfitMap = {};
  const itemBreakdown = [];

  for (const sale of sortedSales) {
    const rawDate =
      sale?.date ||
      sale?.saleDate ||
      (typeof sale?.createdAt?.toDate === "function"
        ? getLocalDateString(sale.createdAt.toDate())
        : "");
    const saleDateStr = String(rawDate).slice(0, 10) || todayStr;
    const monthKey = saleDateStr.slice(0, 7); // "YYYY-MM"

    // sale එකේ items array එකක් තිබේ නම් ඒක ගන්න; නැතිනම් sale record එකම single item ලෙස සලකන්න
    const lineItems = Array.isArray(sale?.items) ? sale.items : [sale];

    for (const item of lineItems) {
      const code = getItemCode(item);
      const originalQty = Number(item?.qty ?? item?.quantity) || 0;
      const returnedQty = Math.max(
        0,
        Math.min(originalQty, Number(item?.returnedQty ?? 0) || 0)
      );
      const effectiveQty = Math.max(0, originalQty - returnedQty);

      let neededQty = effectiveQty;
      const sellingPrice =
        Number(
          item?.sellingPrice ?? item?.ourPrice ?? item?.price ?? item?.unitPrice
        ) || 0;

      if (!code || neededQty <= 0) continue;

      const queue = batchesByBarcode[code] || [];
      let itemProfit = 0;
      let itemCostTotal = 0;

      // FIFO batches වලින් neededQty පරිභෝජනය කිරීම
      for (const batch of queue) {
        if (neededQty <= 0) break;
        if (batch.remainingQty <= 0) continue;

        const takeQty = Math.min(batch.remainingQty, neededQty);
        batch.remainingQty -= takeQty;
        neededQty -= takeQty;

        const lineCost = takeQty * batch.unitCost;
        const lineRevenue = takeQty * sellingPrice;
        itemCostTotal += lineCost;
        itemProfit += lineRevenue - lineCost;
      }

      // Batch stock ඉවර වී තවත් qty ඉතිරි නම් fallback cost පාවිච්චි කිරීම
      if (neededQty > 0) {
        const fallbackCost = Number(fallbackCostMap[code]) || 0;
        const extraCost = neededQty * fallbackCost;
        const extraRevenue = neededQty * sellingPrice;
        itemCostTotal += extraCost;
        itemProfit += extraRevenue - extraCost;
      }

      const netSoldQty = effectiveQty - neededQty;
      const totalRevenue = netSoldQty * sellingPrice;

      totalProfit += itemProfit;

      if (saleDateStr === todayStr) {
        todayProfit += itemProfit;
      }

      if (monthKey && monthKey.length === 7) {
        monthlyProfitMap[monthKey] = (monthlyProfitMap[monthKey] || 0) + itemProfit;
      }

      itemBreakdown.push({
        saleDate: saleDateStr,
        barcode: code,
        originalQty,
        returnedQty,
        soldQty: netSoldQty,
        sellingPrice,
        costTotal: itemCostTotal,
        revenueTotal: totalRevenue,
        profit: itemProfit,
      });
    }
  }

  return {
    totalProfit,
    todayProfit,
    getMonthlyProfit: (yearMonth) => monthlyProfitMap[yearMonth] || 0,
    itemBreakdown,
  };
}