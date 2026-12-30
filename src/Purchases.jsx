import React, { useState, useEffect, useMemo, useRef } from "react";
import { db } from "./firebase";
import {
  collection,
  getDocs,
  addDoc,
  query,
  where,
  updateDoc,
  doc,
} from "firebase/firestore";
import { showRoundAlert } from "./alerts";
import "./Stock.css";

// Leading zeros (004, 033) ignore කරලා Invoice No numeric value එකෙන් sort කිරීමට
const parseInvoiceNo = (val) => {
  const digits = String(val ?? "").replace(/\D+/g, "");
  if (!digits) return 0;
  const num = Number(digits);
  return Number.isNaN(num) ? 0 : num;
};

// Self-contained Camera Barcode Scanner Modal (BarcodeDetector + getUserMedia fallback)
function CameraScannerModal({ onClose, onDetected }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const [statusText, setStatusText] = useState("Camera open වෙමින් පවතී...");
  const [manualCode, setManualCode] = useState("");

  useEffect(() => {
    let active = true;

    const stopScanner = () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };

    const startScanner = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (active) {
          setStatusText("මෙම browser එකේ camera access නැත. Code එක manual දමන්න.");
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const hasBarcodeDetector =
          typeof window !== "undefined" && "BarcodeDetector" in window;
        if (!hasBarcodeDetector) {
          if (active) {
            setStatusText(
              "Camera open වුණා. Auto-detect නැත්නම් code එක type කරන්න."
            );
          }
          return;
        }

        const detector = new window.BarcodeDetector({
          formats: [
            "code_128",
            "code_39",
            "code_93",
            "ean_13",
            "ean_8",
            "upc_a",
            "upc_e",
            "qr_code",
          ],
        });

        if (active) {
          setStatusText("Barcode එක camera ඉදිරියට අල්ලන්න...");
        }

        const scanFrame = async () => {
          if (!active) return;
          try {
            if (videoRef.current && videoRef.current.readyState >= 2) {
              const codes = await detector.detect(videoRef.current);
              if (codes && codes.length > 0) {
                const rawValue = String(codes[0].rawValue || "").trim();
                if (rawValue) {
                  stopScanner();
                  onDetected(rawValue);
                  return;
                }
              }
            }
          } catch {
            // Frame scan error ignore
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      } catch (err) {
        console.error("Camera scanner error:", err);
        if (active) {
          setStatusText(
            "Camera permission ලැබුණේ නෑ හෝ camera busy. Code එක manual දමන්න."
          );
        }
      }
    };

    startScanner();

    return () => {
      active = false;
      stopScanner();
    };
  }, [onDetected]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (clean) onDetected(clean);
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.85)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 2000,
        padding: "16px",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          background: "#18181b",
          color: "#fff",
          borderRadius: "10px",
          padding: "18px",
          width: "100%",
          maxWidth: "420px",
          boxShadow: "0 18px 40px rgba(0,0,0,0.65)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "10px",
          }}
        >
          <h3 style={{ margin: 0, fontSize: "17px" }}>Scan Barcode</h3>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "#ef4444",
              color: "#fff",
              border: "none",
              borderRadius: "4px",
              padding: "6px 12px",
              fontWeight: "bold",
              cursor: "pointer",
            }}
          >
            Close
          </button>
        </div>

        <div
          style={{
            background: "#000",
            borderRadius: "8px",
            overflow: "hidden",
            aspectRatio: "4 / 3",
            marginBottom: "10px",
          }}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              display: "block",
            }}
          />
        </div>

        <div
          style={{ fontSize: "13px", color: "#d4d4d8", marginBottom: "12px" }}
        >
          {statusText}
        </div>

        <form onSubmit={handleManualSubmit} style={{ display: "flex", gap: "8px" }}>
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Manual barcode..."
            style={{
              flex: 1,
              padding: "8px 10px",
              borderRadius: "4px",
              border: "1px solid #52525b",
              background: "#27272a",
              color: "#fff",
            }}
          />
          <button
            type="submit"
            style={{
              background: "#22c55e",
              color: "#000",
              border: "none",
              borderRadius: "4px",
              padding: "8px 14px",
              fontWeight: "bold",
              cursor: "pointer",
            }}
          >
            Use
          </button>
        </form>
      </div>
    </div>
  );
}

export default function Purchases() {
  const [purchasesList, setPurchasesList] = useState([]);
  const [productsMap, setProductsMap] = useState({});
  const [showModal, setShowModal] = useState(false);
  const [sortDirection, setSortDirection] = useState("asc"); // "asc" | "desc"

  // Search Item Modal states
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchBarcode, setSearchBarcode] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);

  // Edit Purchase Modal states
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [editPrice, setEditPrice] = useState("");
  const [editQty, setEditQty] = useState("");
  const [editRemark, setEditRemark] = useState("");
  const [syncProductCost, setSyncProductCost] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  // Camera scanner target: null | "purchase" | "search"
  const [scannerTarget, setScannerTarget] = useState(null);

  // Form එකේ ඉන්පුට් සඳහා අවශ්‍ය State ටික
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [barcode, setBarcode] = useState("");
  const [itemName, setItemName] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("");
  const [remark, setRemark] = useState("");

  // පේජ් එක ලෝඩ් වන විට ඩේටා ෆෙච් කරගැනීම
  useEffect(() => {
    fetchData();
  }, []);

  // ඩේටාබේස් එකෙන් ඩේටා ලබා ගැනීම (Products සහ Purchases)
  const fetchData = async () => {
    try {
      const prodSnapshot = await getDocs(collection(db, "products"));
      const map = {};
      prodSnapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const code = data.upc_code?.trim();
        if (code) {
          map[code] = data.item_name_si
            ? `${data.item_name_si} (${data.item_name_en || data.item_name})`
            : data.item_name_en || data.item_name;
        }
      });
      setProductsMap(map);

      const purSnapshot = await getDocs(collection(db, "purchases"));
      const list = purSnapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      setPurchasesList(list);
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  };

  // Invoice No පිළිවෙළට sort කළ list එක
  const sortedPurchasesList = useMemo(() => {
    const copy = [...purchasesList];
    copy.sort((a, b) => {
      const numA = parseInvoiceNo(a.invoiceNo);
      const numB = parseInvoiceNo(b.invoiceNo);
      if (numA !== numB) {
        return sortDirection === "asc" ? numA - numB : numB - numA;
      }
      const rawCmp = String(a.invoiceNo ?? "").localeCompare(
        String(b.invoiceNo ?? ""),
        undefined,
        { numeric: true }
      );
      return sortDirection === "asc" ? rawCmp : -rawCmp;
    });
    return copy;
  }, [purchasesList, sortDirection]);

  const toggleInvoiceSort = () => {
    setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
  };

  // Edit Modal Open කිරීම
  const openEditPurchase = (item) => {
    if (!item?.id) return;
    setEditingPurchase(item);
    setEditPrice(String(item.price ?? item.cost ?? 0));
    setEditQty(String(item.qty ?? 0));
    setEditRemark(item.remark ?? "");
    setSyncProductCost(true);
  };

  // Edit Purchase Save කිරීම (Firestore + Local State + Search Results)
  const handleSavePurchaseEdit = async (e) => {
    e.preventDefault();
    if (!editingPurchase?.id) return;

    const parsedPrice = parseFloat(editPrice);
    const parsedQty = parseInt(editQty, 10);

    if (
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0 ||
      !Number.isFinite(parsedQty) ||
      parsedQty <= 0
    ) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "නිවැරදි Price සහ Qty (1ට වැඩි) ඇතුළත් කරන්න!",
      });
      return;
    }

    const newTotal = parsedPrice * parsedQty;
    setSavingEdit(true);

    try {
      await updateDoc(doc(db, "purchases", editingPurchase.id), {
        price: parsedPrice,
        cost: parsedPrice,
        qty: parsedQty,
        total: newTotal,
        remark: editRemark,
      });

      if (syncProductCost && editingPurchase.barcode) {
        const trimmedBarcode = String(editingPurchase.barcode).trim();
        const q = query(
          collection(db, "products"),
          where("upc_code", "==", trimmedBarcode)
        );
        const querySnapshot = await getDocs(q);
        if (!querySnapshot.empty) {
          const productDoc = querySnapshot.docs[0];
          await updateDoc(doc(db, "products", productDoc.id), {
            cost: parsedPrice,
          });
        }
      }

      const patchRow = (row) =>
        row.id === editingPurchase.id
          ? {
              ...row,
              price: parsedPrice,
              cost: parsedPrice,
              qty: parsedQty,
              total: newTotal,
              remark: editRemark,
            }
          : row;

      setPurchasesList((prev) => prev.map(patchRow));
      setSearchResults((prev) => prev.map(patchRow));
      setEditingPurchase(null);

      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: "Purchase record එක සාර්ථකව Update විය!",
      });
    } catch (error) {
      console.error("Error updating purchase:", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "Update කිරීමේදී දෝෂයක් ඇති විය.",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  // Search Modal එක Open කිරීම
  const handleOpenSearchModal = () => {
    setSearchBarcode("");
    setSearchResults([]);
    setHasSearched(false);
    setShowSearchModal(true);
  };

  // Barcode එකෙන් Purchase History සෙවීම
  const runSearchByBarcode = async (rawCode) => {
    const trimmedCode = String(rawCode || "").trim();

    if (!trimmedCode) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර Barcode එක ඇතුළත් කරන්න!",
      });
      return;
    }

    try {
      const q = query(
        collection(db, "purchases"),
        where("barcode", "==", trimmedCode)
      );
      const querySnapshot = await getDocs(q);
      const matches = querySnapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));

      matches.sort((a, b) =>
        String(b.invoiceDate || "").localeCompare(String(a.invoiceDate || ""))
      );

      setSearchResults(matches);
      setHasSearched(true);

      if (matches.length === 0) {
        await showRoundAlert({
          icon: "info",
          title: "වාර්තා නොමැත",
          text: `"${trimmedCode}" Barcode එකට අදාළ Purchase වාර්තා හමු නොවීය.`,
        });
      }
    } catch (error) {
      console.error("Error searching purchase history:", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "Purchase විස්තර සෙවීමේදී දෝෂයක් ඇති විය.",
      });
    }
  };

  const handleSearchByBarcode = async (e) => {
    if (e) e.preventDefault();
    await runSearchByBarcode(searchBarcode);
  };

  const applyBarcodeValue = (code) => {
    const val = String(code || "");
    setBarcode(val);
    const trimmedCode = val.trim();
    if (productsMap[trimmedCode]) {
      setItemName(productsMap[trimmedCode]);
    } else {
      setItemName("");
    }
  };

  const handleBarcodeChange = (e) => {
    applyBarcodeValue(e.target.value);
  };

  const openCameraScanner = async (target) => {
    const isLocalhost =
      typeof window !== "undefined" &&
      (window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1");

    if (
      typeof window !== "undefined" &&
      !window.isSecureContext &&
      !isLocalhost
    ) {
      await showRoundAlert({
        icon: "warning",
        title: "HTTPS අවශ්‍යයි",
        text: "Camera scanner වැඩ කිරීමට HTTPS හෝ localhost අවශ්‍යයි.",
      });
      return;
    }
    setScannerTarget(target);
  };

  const handleScannedCode = (scannedCode) => {
    const clean = String(scannedCode || "").trim();
    const target = scannerTarget;
    setScannerTarget(null);
    if (!clean) return;

    if (target === "purchase") {
      applyBarcodeValue(clean);
    } else if (target === "search") {
      setSearchBarcode(clean);
      runSearchByBarcode(clean);
    }
  };

  const handleClear = () => {
    setInvoiceNo("");
    setInvoiceDate("");
    setBarcode("");
    setItemName("");
    setPrice("");
    setQty("");
    setRemark("");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!invoiceNo || !barcode || !price || !qty) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර අවශ්‍ය සියලුම තොරතුරු ඇතුළත් කරන්න!",
      });
      return;
    }

    try {
      const parsedPrice = parseFloat(price);
      const parsedQty = parseInt(qty, 10);
      const total = parsedPrice * parsedQty;
      const trimmedBarcode = barcode.trim();

      await addDoc(collection(db, "purchases"), {
        invoiceNo,
        invoiceDate: invoiceDate || new Date().toISOString().split("T")[0],
        barcode: trimmedBarcode,
        itemName: itemName || "Unknown Item",
        price: parsedPrice,
        cost: parsedPrice,
        qty: parsedQty,
        total,
        remark,
      });

      const q = query(
        collection(db, "products"),
        where("upc_code", "==", trimmedBarcode)
      );
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        const productDoc = querySnapshot.docs[0];
        await updateDoc(doc(db, "products", productDoc.id), {
          cost: parsedPrice,
        });
      }

      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: "සාර්ථකව Save විය!",
      });
      handleClear();
      setShowModal(false);
      fetchData();
    } catch (error) {
      console.error("Error saving purchase:", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "ඩේටා සේව් කිරීමේදී දෝෂයක් ඇති විය.",
      });
    }
  };

  const previewEditTotal =
    (parseFloat(editPrice) || 0) * (parseInt(editQty, 10) || 0);

  return (
    <div style={{ width: "100%", color: "#fff" }}>
      {/* ඉහළ ශීර්ෂය සහ බොත්තම් */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "10px",
          background: "#262626",
          padding: "15px 20px",
          borderRadius: "6px",
          marginBottom: "20px",
        }}
      >
        <h2 style={{ margin: 0 }}>Purches Products</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            style={{
              background: "#e53935",
              color: "#fff",
              border: "none",
              padding: "10px 20px",
              fontWeight: "bold",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            Purches Item
          </button>
          <button
            type="button"
            onClick={handleOpenSearchModal}
            style={{
              background: "#ffb300",
              color: "#000",
              border: "none",
              padding: "10px 20px",
              fontWeight: "bold",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            Search
          </button>
        </div>
      </div>

      {/* Purchases පෙන්වන වගුව (Table) */}
      <div
        style={{
          background: "#262626",
          padding: "15px",
          borderRadius: "6px",
          overflowX: "auto",
        }}
      >
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            textAlign: "left",
          }}
        >
          <thead>
            <tr style={{ background: "#111" }}>
              <th
                onClick={toggleInvoiceSort}
                title="Click to sort by Invoice No"
                style={{
                  padding: "12px",
                  borderBottom: "1px solid #444",
                  cursor: "pointer",
                  userSelect: "none",
                }}
              >
                Invoice No {sortDirection === "asc" ? "▲" : "▼"}
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Invoice Date
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Barcode
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Item Name
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Price
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Qty
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Total
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Remark
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedPurchasesList.length > 0 ? (
              sortedPurchasesList.map((item, index) => (
                <tr key={item.id || index}>
                  <td style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                    {item.invoiceNo}
                  </td>
                  <td style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                    {item.invoiceDate}
                  </td>
                  <td style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                    {item.barcode}
                  </td>
                  <td style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                    {item.itemName}
                  </td>
                  <td
                    onClick={() => openEditPurchase(item)}
                    title="Click to edit Price / Qty"
                    style={{
                      padding: "12px",
                      borderBottom: "1px solid #444",
                      cursor: "pointer",
                      color: "#93c5fd",
                      fontWeight: "600",
                    }}
                  >
                    {item.price}
                  </td>
                  <td
                    onClick={() => openEditPurchase(item)}
                    title="Click to edit Price / Qty"
                    style={{
                      padding: "12px",
                      borderBottom: "1px solid #444",
                      cursor: "pointer",
                      color: "#93c5fd",
                      fontWeight: "600",
                    }}
                  >
                    {item.qty}
                  </td>
                  <td style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                    {item.total}
                  </td>
                  <td style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                    {item.remark}
                  </td>
                  <td style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                    <button
                      type="button"
                      onClick={() => openEditPurchase(item)}
                      style={{
                        background: "#2563eb",
                        color: "#fff",
                        border: "none",
                        borderRadius: "4px",
                        padding: "6px 10px",
                        fontSize: "12px",
                        fontWeight: "700",
                        cursor: "pointer",
                      }}
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="9" style={{ textAlign: "center", padding: "20px" }}>
                  No purchases found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Edit Purchase Modal (Price & Qty Correction) */}
      {editingPurchase && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.8)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 1500,
            padding: "16px",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              background: "#1f2937",
              color: "#fff",
              padding: "24px",
              borderRadius: "8px",
              width: "100%",
              maxWidth: "440px",
              boxShadow: "0 16px 36px rgba(0,0,0,0.65)",
              boxSizing: "border-box",
            }}
          >
            <h3 style={{ marginTop: 0, marginBottom: "6px" }}>Edit Purchase</h3>
            <div
              style={{
                fontSize: "13px",
                color: "#d1d5db",
                marginBottom: "16px",
              }}
            >
              Invoice: <b>{editingPurchase.invoiceNo}</b> |{" "}
              {editingPurchase.itemName || editingPurchase.barcode}
            </div>

            <form onSubmit={handleSavePurchaseEdit}>
              <div style={{ marginBottom: "12px" }}>
                <label
                  style={{ display: "block", fontWeight: "700", marginBottom: "5px" }}
                >
                  Price
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  required
                  style={{
                    width: "100%",
                    padding: "9px 10px",
                    borderRadius: "4px",
                    border: "1px solid #4b5563",
                    background: "#111827",
                    color: "#fff",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ marginBottom: "12px" }}>
                <label
                  style={{ display: "block", fontWeight: "700", marginBottom: "5px" }}
                >
                  Qty
                </label>
                <input
                  type="number"
                  min="1"
                  value={editQty}
                  onChange={(e) => setEditQty(e.target.value)}
                  required
                  style={{
                    width: "100%",
                    padding: "9px 10px",
                    borderRadius: "4px",
                    border: "1px solid #4b5563",
                    background: "#111827",
                    color: "#fff",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ marginBottom: "12px" }}>
                <label
                  style={{ display: "block", fontWeight: "700", marginBottom: "5px" }}
                >
                  Remark
                </label>
                <input
                  type="text"
                  value={editRemark}
                  onChange={(e) => setEditRemark(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "9px 10px",
                    borderRadius: "4px",
                    border: "1px solid #4b5563",
                    background: "#111827",
                    color: "#fff",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  fontSize: "13px",
                  color: "#e5e7eb",
                  marginBottom: "14px",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={syncProductCost}
                  onChange={(e) => setSyncProductCost(e.target.checked)}
                />
                Also update Product Cost in products collection
              </label>

              <div
                style={{
                  background: "#111827",
                  padding: "10px 12px",
                  borderRadius: "4px",
                  marginBottom: "16px",
                  fontWeight: "700",
                  color: "#4ade80",
                }}
              >
                New Total: Rs. {previewEditTotal.toFixed(2)}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <button
                  type="button"
                  onClick={() => setEditingPurchase(null)}
                  style={{
                    background: "#6b7280",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                    padding: "9px 16px",
                    fontWeight: "700",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  style={{
                    background: "#22c55e",
                    color: "#000",
                    border: "none",
                    borderRadius: "4px",
                    padding: "9px 18px",
                    fontWeight: "700",
                    cursor: "pointer",
                  }}
                >
                  {savingEdit ? "Saving..." : "Save Update"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Search Item Pop-up Modal Box */}
      {showSearchModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            background: "rgba(0,0,0,0.75)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 1000,
            padding: "16px",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              background: "#e2e2e2",
              color: "#111",
              padding: "26px 30px",
              borderRadius: "6px",
              width: "100%",
              maxWidth: searchResults.length > 0 ? "820px" : "560px",
              boxShadow: "0 15px 35px rgba(0,0,0,0.6)",
              maxHeight: "88vh",
              overflowY: "auto",
            }}
          >
            <h2
              style={{
                marginTop: 0,
                marginBottom: "22px",
                fontSize: "24px",
                fontWeight: "700",
                color: "#111",
              }}
            >
              Search Item
            </h2>

            <form onSubmit={handleSearchByBarcode}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "18px",
                  marginBottom: "22px",
                  flexWrap: "wrap",
                }}
              >
                <label
                  htmlFor="purchase-search-barcode"
                  style={{
                    fontWeight: "700",
                    fontSize: "16px",
                    color: "#111",
                    minWidth: "105px",
                  }}
                >
                  Search Item
                </label>

                <div
                  style={{
                    flex: 1,
                    minWidth: "220px",
                    display: "flex",
                    alignItems: "center",
                    background: "#fff",
                    border: "1px solid #888",
                    borderRadius: "4px",
                    overflow: "hidden",
                  }}
                >
                  <input
                    id="purchase-search-barcode"
                    type="text"
                    value={searchBarcode}
                    onChange={(e) => setSearchBarcode(e.target.value)}
                    placeholder="Enter Barcode..."
                    autoFocus
                    style={{
                      flex: 1,
                      padding: "10px 12px",
                      fontSize: "16px",
                      background: "#fff",
                      color: "#111",
                      border: "none",
                      outline: "none",
                      minWidth: 0,
                    }}
                  />
                  <button
                    type="button"
                    className="mobile-cam-btn"
                    onClick={() => openCameraScanner("search")}
                    title="Scan Barcode with Camera"
                    aria-label="Scan Barcode with Camera"
                    style={{
                      background: "#1f2937",
                      color: "#fff",
                      border: "none",
                      padding: "10px 12px",
                      fontSize: "16px",
                      cursor: "pointer",
                    }}
                  >
                    📷
                  </button>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "12px",
                }}
              >
                <button
                  type="submit"
                  style={{
                    background: "#2196f3",
                    color: "#fff",
                    border: "none",
                    padding: "10px 20px",
                    fontWeight: "700",
                    fontSize: "15px",
                    borderRadius: "4px",
                    cursor: "pointer",
                  }}
                >
                  Search Item
                </button>
                <button
                  type="button"
                  onClick={() => setShowSearchModal(false)}
                  style={{
                    background: "#f44336",
                    color: "#fff",
                    border: "none",
                    padding: "10px 22px",
                    fontWeight: "700",
                    fontSize: "15px",
                    borderRadius: "4px",
                    cursor: "pointer",
                  }}
                >
                  EXIT
                </button>
              </div>
            </form>

            {/* Barcode Purchase History Results Table */}
            {hasSearched && searchResults.length > 0 && (
              <div
                style={{
                  marginTop: "24px",
                  background: "#1e1e1e",
                  color: "#fff",
                  padding: "16px",
                  borderRadius: "6px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "10px",
                    marginBottom: "14px",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "15px", fontWeight: "700" }}>
                      {searchResults[0].itemName ||
                        productsMap[searchBarcode.trim()] ||
                        "Unknown Item"}
                    </div>
                    <div style={{ fontSize: "13px", color: "#bbb" }}>
                      Barcode: <b>{searchBarcode.trim()}</b> | Total Purchases:{" "}
                      <b>{searchResults.length}</b>
                    </div>
                  </div>
                  <div style={{ fontSize: "13px", color: "#ffb300" }}>
                    Total Qty:{" "}
                    <b>
                      {searchResults.reduce(
                        (sum, r) => sum + (Number(r.qty) || 0),
                        0
                      )}
                    </b>
                  </div>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      textAlign: "left",
                      fontSize: "14px",
                    }}
                  >
                    <thead>
                      <tr style={{ background: "#111" }}>
                        <th style={{ padding: "10px", borderBottom: "1px solid #444" }}>
                          Invoice No
                        </th>
                        <th style={{ padding: "10px", borderBottom: "1px solid #444" }}>
                          Purchase Date
                        </th>
                        <th style={{ padding: "10px", borderBottom: "1px solid #444" }}>
                          Qty
                        </th>
                        <th style={{ padding: "10px", borderBottom: "1px solid #444" }}>
                          Purchase Price
                        </th>
                        <th style={{ padding: "10px", borderBottom: "1px solid #444" }}>
                          Total
                        </th>
                        <th style={{ padding: "10px", borderBottom: "1px solid #444" }}>
                          Remark
                        </th>
                        <th style={{ padding: "10px", borderBottom: "1px solid #444" }}>
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {searchResults.map((row, idx) => (
                        <tr key={row.id || idx}>
                          <td style={{ padding: "10px", borderBottom: "1px solid #333" }}>
                            {row.invoiceNo}
                          </td>
                          <td style={{ padding: "10px", borderBottom: "1px solid #333" }}>
                            {row.invoiceDate}
                          </td>
                          <td style={{ padding: "10px", borderBottom: "1px solid #333" }}>
                            {row.qty}
                          </td>
                          <td
                            style={{
                              padding: "10px",
                              borderBottom: "1px solid #333",
                              color: "#4ade80",
                              fontWeight: "700",
                            }}
                          >
                            {row.price}
                          </td>
                          <td style={{ padding: "10px", borderBottom: "1px solid #333" }}>
                            {row.total}
                          </td>
                          <td style={{ padding: "10px", borderBottom: "1px solid #333" }}>
                            {row.remark || "-"}
                          </td>
                          <td style={{ padding: "10px", borderBottom: "1px solid #333" }}>
                            <button
                              type="button"
                              onClick={() => openEditPurchase(row)}
                              style={{
                                background: "#2563eb",
                                color: "#fff",
                                border: "none",
                                borderRadius: "4px",
                                padding: "4px 8px",
                                fontSize: "12px",
                                fontWeight: "700",
                                cursor: "pointer",
                              }}
                            >
                              Edit
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* අයිතම එකතු කිරීමට පෙන්වන Pop-up Modal එක */}
      {showModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            background: "rgba(0,0,0,0.7)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 1000,
            padding: "16px",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              background: "linear-gradient(135deg, #f06292, #ab47bc, #7e57c2)",
              padding: "30px",
              borderRadius: "10px",
              width: "480px",
              maxWidth: "100%",
              maxHeight: "92vh",
              overflowY: "auto",
              boxShadow: "0 15px 30px rgba(0,0,0,0.5)",
              color: "#fff",
              boxSizing: "border-box",
            }}
          >
            <h2
              style={{
                textAlign: "center",
                marginTop: 0,
                marginBottom: "20px",
                color: "#000",
              }}
            >
              Kumara Enterprises
            </h2>

            <form onSubmit={handleSave}>
              <div
                style={{
                  display: "flex",
                  marginBottom: "12px",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "6px",
                }}
              >
                <label style={{ width: "130px", fontWeight: "bold", color: "#000" }}>
                  Invoice No
                </label>
                <input
                  type="text"
                  value={invoiceNo}
                  onChange={(e) => setInvoiceNo(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: "180px",
                    padding: "8px",
                    background: "#333",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                  }}
                  required
                />
              </div>

              <div
                style={{
                  display: "flex",
                  marginBottom: "12px",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "6px",
                }}
              >
                <label style={{ width: "130px", fontWeight: "bold", color: "#000" }}>
                  Invoice Date
                </label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: "180px",
                    padding: "8px",
                    background: "#333",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                  }}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  marginBottom: "12px",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "6px",
                }}
              >
                <label style={{ width: "130px", fontWeight: "bold", color: "#000" }}>
                  Barcode
                </label>
                <div
                  style={{
                    flex: 1,
                    minWidth: "180px",
                    display: "flex",
                    alignItems: "center",
                    background: "#333",
                    borderRadius: "4px",
                    overflow: "hidden",
                  }}
                >
                  <input
                    type="text"
                    value={barcode}
                    onChange={handleBarcodeChange}
                    placeholder="Enter Barcode..."
                    style={{
                      flex: 1,
                      padding: "8px",
                      background: "#333",
                      color: "#fff",
                      border: "none",
                      outline: "none",
                      minWidth: 0,
                    }}
                    required
                  />
                  <button
                    type="button"
                    className="mobile-cam-btn"
                    onClick={() => openCameraScanner("purchase")}
                    title="Scan Barcode with Camera"
                    aria-label="Scan Barcode with Camera"
                    style={{
                      background: "#111827",
                      color: "#fff",
                      border: "none",
                      padding: "8px 11px",
                      fontSize: "15px",
                      cursor: "pointer",
                    }}
                  >
                    📷
                  </button>
                </div>
              </div>

             <div
                style={{
                  display: "flex",
                  marginBottom: "12px",
                  alignItems: "flex-start",
                  flexWrap: "wrap",
                  gap: "6px",
                }}
              >
                <label
                  style={{
                    width: "130px",
                    fontWeight: "bold",
                    color: "#000",
                    paddingTop: "8px",
                  }}
                >
                  Item Name
                </label>
                <div
                  style={{
                    flex: 1,
                    minWidth: "180px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  <input
                    type="text"
                    value={itemName}
                    readOnly
                    placeholder="Auto-filled..."
                    style={{
                      width: "100%",
                      padding: "8px",
                      background: "#444",
                      color: "#fff",
                      border: "none",
                      borderRadius: "4px",
                      boxSizing: "border-box",
                    }}
                  />
                  <div
                    style={{
                      fontSize: "11.5px",
                      fontWeight: 600,
                      color: "#111827",
                      background: "rgba(255, 255, 255, 0.78)",
                      padding: "5px 8px",
                      borderRadius: "4px",
                      lineHeight: 1.35,
                    }}
                  >
                    මෙතැනට ලබාදිය යුත්තේ ආයතනයෙන් ඔබට භාණ්ඩය ලබාදෙන මිලයි (Selling Price නොවේ)
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  marginBottom: "12px",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "6px",
                }}
              >
                <label style={{ width: "130px", fontWeight: "bold", color: "#000" }}>
                  Price
                </label>
                <input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: "180px",
                    padding: "8px",
                    background: "#333",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                  }}
                  required
                />
              </div>

              <div
                style={{
                  display: "flex",
                  marginBottom: "12px",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "6px",
                }}
              >
                <label style={{ width: "130px", fontWeight: "bold", color: "#000" }}>
                  Qty
                </label>
                <input
                  type="number"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: "180px",
                    padding: "8px",
                    background: "#333",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                  }}
                  required
                />
              </div>

              <div
                style={{
                  display: "flex",
                  marginBottom: "20px",
                  alignItems: "flex-start",
                  flexWrap: "wrap",
                  gap: "6px",
                }}
              >
                <label
                  style={{
                    width: "130px",
                    fontWeight: "bold",
                    color: "#000",
                    paddingTop: "8px",
                  }}
                >
                  Remark
                </label>
                <textarea
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  rows="3"
                  style={{
                    flex: 1,
                    minWidth: "180px",
                    padding: "8px",
                    background: "#333",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                    resize: "none",
                  }}
                ></textarea>
              </div>

              {/* පාලන බොත්තම් */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "10px",
                }}
              >
                <button
                  type="submit"
                  style={{
                    flex: 1,
                    background: "#f44336",
                    color: "#fff",
                    border: "none",
                    padding: "10px",
                    fontWeight: "bold",
                    borderRadius: "4px",
                    cursor: "pointer",
                  }}
                >
                  SAVE
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  style={{
                    flex: 1,
                    background: "#ffeb3b",
                    color: "#000",
                    border: "none",
                    padding: "10px",
                    fontWeight: "bold",
                    borderRadius: "4px",
                    cursor: "pointer",
                  }}
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  style={{
                    flex: 1,
                    background: "#a5d6a7",
                    color: "#000",
                    border: "none",
                    padding: "10px",
                    fontWeight: "bold",
                    borderRadius: "4px",
                    cursor: "pointer",
                  }}
                >
                  EXIT
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 📷 Camera Barcode Scanner Modal */}
      {scannerTarget && (
        <CameraScannerModal
          onClose={() => setScannerTarget(null)}
          onDetected={handleScannedCode}
        />
      )}
    </div>
  );
}