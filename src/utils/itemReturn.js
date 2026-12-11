import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { db } from "../firebase";

const STOCK_COLLECTION = "products";

function getFormattedDateTime() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const date = `${year}-${month}-${day}`;
  const time = now.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  return { date, time };
}

function getItemUnitPrice(item) {
  const price = Number(
    item?.ourPrice ??
      item?.our_price ??
      item?.sellingPrice ??
      item?.price ??
      item?.mktPrice ??
      0
  );
  return Number.isFinite(price) && price > 0 ? price : 0;
}

function getItemDisplayName(item) {
  return (
    item?.nameSi ||
    item?.item_name_si ||
    item?.nameEn ||
    item?.item_name_en ||
    item?.name ||
    item?.upc ||
    item?.upc_code ||
    "Item"
  );
}

function getItemCode(item) {
  return String(
    item?.upc ?? item?.upc_code ?? item?.barcode ?? item?.code ?? ""
  ).trim();
}

function detectStockField(stockData = {}) {
  if (typeof stockData.qty === "number") return "qty";
  const candidates = ["qty", "stock", "quantity", "availableQty", "inStock"];
  for (const field of candidates) {
    const val = stockData[field];
    if (
      typeof val === "number" ||
      (typeof val === "string" &&
        val.trim() !== "" &&
        !Number.isNaN(Number(val)))
    ) {
      return field;
    }
  }
  return "qty";
}

async function findProductDocIdByCode(code) {
  const cleanCode = String(code ?? "").trim();
  if (!cleanCode) return "";

  const fieldsToCheck = ["upc_code", "upc", "barcode", "code"];
  for (const field of fieldsToCheck) {
    const snap = await getDocs(
      query(collection(db, STOCK_COLLECTION), where(field, "==", cleanCode))
    );
    if (!snap.empty) {
      return snap.docs[0].id;
    }
  }

  // Fallback: case-insensitive / trimmed match across products
  const allSnap = await getDocs(collection(db, STOCK_COLLECTION));
  const targetLower = cleanCode.toLowerCase();
  for (const d of allSnap.docs) {
    const data = d.data() || {};
    for (const field of fieldsToCheck) {
      const val = String(data[field] ?? "").trim().toLowerCase();
      if (val && val === targetLower) {
        return d.id;
      }
    }
  }

  return "";
}

/**
 * bill_no මඟින් "bills" collection එකෙන් bill document එක සොයා ගනී
 */
export async function findBillByNumber(billNo) {
  const cleanBillNo = String(billNo ?? "").trim();
  if (!cleanBillNo) {
    return null;
  }

  const q = query(collection(db, "bills"), where("bill_no", "==", cleanBillNo));
  let snap = await getDocs(q);

  if (snap.empty && !Number.isNaN(Number(cleanBillNo))) {
    const qNum = query(
      collection(db, "bills"),
      where("bill_no", "==", Number(cleanBillNo))
    );
    snap = await getDocs(qNum);
  }

  if (snap.empty) {
    return null;
  }

  const firstDoc = snap.docs[0];
  return {
    docId: firstDoc.id,
    ...firstDoc.data(),
  };
}

/**
 * තෝරාගත් items return කර "bills", "products" (good නම්) සහ "returns" collections update කරයි
 */
export async function processItemReturn({
  billDocId,
  returnSelections,
  cashier = "Cashier",
  reason = "",
}) {
  if (!billDocId) {
    throw new Error("Bill ID සොයාගත නොහැක.");
  }

  const activeSelections = (returnSelections || []).filter(
    (s) => Number(s.returnQty) > 0
  );

  if (activeSelections.length === 0) {
    throw new Error(
      "Return කිරීමට අවම වශයෙන් එක් item එකක quantity එකක්වත් ඇතුළත් කරන්න."
    );
  }

  const { date, time } = getFormattedDateTime();

  const preBillSnap = await getDoc(doc(db, "bills", billDocId));
  const preBillItems = preBillSnap.exists()
    ? preBillSnap.data()?.items || []
    : [];

  const resolvedDocIdByKey = {};
  for (const sel of activeSelections) {
    if (sel.condition === "damaged") continue;
    const target = preBillItems[Number(sel.itemIndex)];
    if (!target) continue;

    const code = getItemCode(target);
    const directId = String(
      target.id || target.productId || target.itemId || ""
    ).trim();

    if (directId) {
      const directSnap = await getDoc(doc(db, STOCK_COLLECTION, directId));
      if (directSnap.exists()) {
        resolvedDocIdByKey[directId] = directSnap.id;
        if (code) resolvedDocIdByKey[code] = directSnap.id;
        continue;
      }
    }

    if (code && !resolvedDocIdByKey[code]) {
      const matchedId = await findProductDocIdByCode(code);
      if (matchedId) {
        resolvedDocIdByKey[code] = matchedId;
      }
    }
  }

  const result = await runTransaction(db, async (transaction) => {
    const billRef = doc(db, "bills", billDocId);
    const billSnap = await transaction.get(billRef);

    if (!billSnap.exists()) {
      throw new Error("අදාළ බිල්පත Firestore හි නොමැත.");
    }

    const billData = billSnap.data() || {};
    const billItems = Array.isArray(billData.items) ? [...billData.items] : [];

    const restockQtyByDocId = {};
    const returnedEntries = [];
    let refundAmount = 0;

    for (const sel of activeSelections) {
      const idx = Number(sel.itemIndex);
      const reqQty = Number(sel.returnQty) || 0;
      const condition = sel.condition === "damaged" ? "damaged" : "good";

      if (idx < 0 || idx >= billItems.length) {
        throw new Error("තෝරාගත් item එක බිල්පතේ නොමැත.");
      }

      const targetItem = billItems[idx] || {};
      const displayName = getItemDisplayName(targetItem);
      const soldQty = Number(targetItem.qty ?? targetItem.quantity ?? 0) || 0;
      const prevReturnedQty = Number(targetItem.returnedQty ?? 0) || 0;
      const maxAvailable = Math.max(0, soldQty - prevReturnedQty);

      if (reqQty <= 0 || reqQty > maxAvailable) {
        throw new Error(
          `"${displayName}" සඳහා return කළ හැකි උපරිම ප්‍රමාණය ${maxAvailable} පමණි.`
        );
      }

      const unitPrice = getItemUnitPrice(targetItem);
      const lineRefund = reqQty * unitPrice;
      refundAmount += lineRefund;

      const newReturnedQty = prevReturnedQty + reqQty;
      billItems[idx] = {
        ...targetItem,
        returnedQty: newReturnedQty,
        lastReturnedAt: `${date} ${time}`,
      };

      const itemCode = getItemCode(targetItem);
      const rawId = String(
        targetItem.id || targetItem.productId || targetItem.itemId || ""
      ).trim();
      const productDocId =
        resolvedDocIdByKey[rawId] || resolvedDocIdByKey[itemCode] || rawId;

      if (condition === "good") {
        if (!productDocId) {
          throw new Error(
            `"${displayName}" item එකට අදාළ product document එක inventory ("products") තුළ සොයාගත නොහැක.`
          );
        }
        restockQtyByDocId[productDocId] =
          (restockQtyByDocId[productDocId] || 0) + reqQty;
      }

      returnedEntries.push({
        productId: productDocId,
        itemId: productDocId,
        nameSi: targetItem.nameSi || targetItem.item_name_si || "",
        nameEn: targetItem.nameEn || targetItem.item_name_en || "",
        name: displayName,
        upc: itemCode,
        returnQty: reqQty,
        unitPrice,
        lineRefund,
        condition,
        cost: Number(targetItem.cost ?? targetItem.purchasePrice ?? 0) || 0,
      });
    }

    // 1. All transaction reads first
    const stockUpdates = [];
    for (const [productDocId, addQty] of Object.entries(restockQtyByDocId)) {
      if (!addQty || addQty <= 0) continue;

      const stockRef = doc(db, STOCK_COLLECTION, productDocId);
      const stockSnap = await transaction.get(stockRef);

      if (!stockSnap.exists()) {
        throw new Error(
          `Product ID "${productDocId}" සඳහා inventory document එක Firestore හි නොමැත.`
        );
      }

      const stockData = stockSnap.data() || {};
      const stockField = detectStockField(stockData);
      const currentStock = Number(stockData[stockField] ?? 0) || 0;

      stockUpdates.push({
        ref: stockRef,
        docId: productDocId,
        field: stockField,
        previousStock: currentStock,
        addedQty: addQty,
        nextVal: currentStock + addQty,
      });
    }

    console.log(
      "[STOCK UPDATES PLAN]",
      stockUpdates.map((u) => ({
        docId: u.docId,
        field: u.field,
        previousStock: u.previousStock,
        addedQty: u.addedQty,
        nextVal: u.nextVal,
      }))
    );

    const totalReturnedAcrossBill = billItems.reduce(
      (sum, it) => sum + (Number(it.returnedQty) || 0),
      0
    );
    const totalSoldAcrossBill = billItems.reduce(
      (sum, it) => sum + (Number(it.qty ?? it.quantity) || 0),
      0
    );

    const returnStatus =
      totalSoldAcrossBill > 0 && totalReturnedAcrossBill >= totalSoldAcrossBill
        ? "full_return"
        : "partial_return";

    // 2. All transaction writes after reads
    transaction.update(billRef, {
      items: billItems,
      returnStatus,
      updatedAt: serverTimestamp(),
    });

    for (const upd of stockUpdates) {
      transaction.update(upd.ref, {
        [upd.field]: upd.nextVal,
        updatedAt: serverTimestamp(),
      });
    }

    const returnDocRef = doc(collection(db, "returns"));
    const returnRecord = {
      bill_no: billData.bill_no ?? "",
      billDocId,
      customer_id: billData.customer_id ?? null,
      paymentType: billData.paymentType ?? "Cash",
      items: returnedEntries,
      refund_amount: refundAmount,
      reason: String(reason || "").trim(),
      cashier,
      date,
      time,
      createdAt: serverTimestamp(),
    };

    transaction.set(returnDocRef, returnRecord);

    return {
      returnId: returnDocRef.id,
      refundAmount,
      restockedCount: stockUpdates.length,
      stockUpdates,
      returnRecord,
    };
  });

  return result;
}