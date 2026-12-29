import { useState, useEffect, useRef, useCallback } from "react";
import { db } from "./firebase";
import { collection, getDocs, doc, getDoc, setDoc } from "firebase/firestore";
import { showRoundAlert, showRoundConfirm } from "./alerts";
import "./Stock.css";

// =========================================================================
// 🔒 DEVELOPER CONTROL: Clear Stock Button (Customer ට toggle / shortcut නැත)
// true  = Clear Stock button පේනවා
// false = Clear Stock button සැඟවෙනවා
// =========================================================================
const SHOW_CLEAR_STOCK_BUTTON = false;
// =========================================================================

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
      if (videoRef.current) {
        videoRef.current.srcObject = null;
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
          try {
            await videoRef.current.play();
          } catch (playErr) {
            if (playErr?.name !== "AbortError") {
              console.error("Video play error:", playErr);
            }
          }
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

export default function Stock() {
  const [stockList, setStockList] = useState([]);
  const [filteredStock, setFilteredStock] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchBox, setShowSearchBox] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  // Search Item Modal States
  const [showItemSearchModal, setShowItemSearchModal] = useState(false);
  const [itemBarcodeQuery, setItemBarcodeQuery] = useState("");
  const [searchResultModal, setSearchResultModal] = useState(null);

  // Camera scanner target: null | "stockBar" | "searchModal"
  const [scannerTarget, setScannerTarget] = useState(null);

  useEffect(() => {
    calculateStock();
  }, []);

  const getDocTimestampMs = (data) => {
    if (!data) return 0;
    if (data.completedAt?.toMillis) return data.completedAt.toMillis();
    if (data.createdAt?.toMillis) return data.createdAt.toMillis();
    if (data.timestamp?.toMillis) return data.timestamp.toMillis();
    if (data.completedAt?.seconds) return data.completedAt.seconds * 1000;
    if (data.createdAt?.seconds) return data.createdAt.seconds * 1000;
    if (data.timestamp?.seconds) return data.timestamp.seconds * 1000;
    const dateStr = data.date || data.invoiceDate || data.invoice_date;
    if (dateStr) {
      const normalized = String(dateStr).trim().replace(/\//g, "-");
      const timeStr = String(data.time || "").trim();
      if (timeStr) {
        const parsedWithTime = Date.parse(`${normalized} ${timeStr}`);
        if (!Number.isNaN(parsedWithTime)) return parsedWithTime;
      }
      const parsedEndOfDay = Date.parse(`${normalized}T23:59:59.999`);
      if (!Number.isNaN(parsedEndOfDay)) return parsedEndOfDay;
    }
    return 0;
  };

  const calculateStock = async () => {
    try {
      // 0. Stock Reset Cutoff Timestamp එක ලබා ගැනීම
      let resetCutoffMs = Number(localStorage.getItem("pos_stock_reset_ms") || 0);
      try {
        const resetSnap = await getDoc(doc(db, "settings", "stock_reset"));
        if (resetSnap.exists()) {
          const serverCutoff = Number(resetSnap.data()?.resetAtMs || 0);
          if (serverCutoff > resetCutoffMs) {
            resetCutoffMs = serverCutoff;
            localStorage.setItem("pos_stock_reset_ms", String(serverCutoff));
          }
        }
      } catch (_) {}

      // 1. Products (දැනට ඩේටාබේස් එකේ පවතින භාණ්ඩ ලැයිස්තුව පමණක්)
      const productsSnapshot = await getDocs(collection(db, "products"));
      const productsMap = {};
      const productIdToBarcode = {};

      productsSnapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const barcode = (data.upc_code || data.barcode)?.trim();
        if (barcode) {
          productIdToBarcode[docSnap.id] = barcode;
          productsMap[barcode] = {
            en: data.item_name_en || data.item_name || "Unknown Item",
            si: data.item_name_si || data.item_name || "",
            rackNo: data.rack_no || data.rackNo || "-",
          };
        }
      });

      // 2. Purchases (Reset කළ වේලාවට පසු මිලදී ගත් තොග)
      const purchasesSnapshot = await getDocs(collection(db, "purchases"));
      const purchaseTotals = {};
      purchasesSnapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        if (resetCutoffMs > 0) {
          const docMs = getDocTimestampMs(data);
          if (docMs > 0 && docMs < resetCutoffMs) return;
        }
        const barcode = (data.barcode || data.upc)?.trim();
        const qty = parseFloat(data.qty || data.quantity) || 0;
        if (barcode && productsMap[barcode]) {
          purchaseTotals[barcode] = (purchaseTotals[barcode] || 0) + qty;
        }
      });

      // 3. Bills / Sales (Reset කළ වේලාවට පසු විකුණුම් - Return වූ Qty අඩු කර Net Sold Qty ගනී)
      const billsSnapshot = await getDocs(collection(db, "bills"));
      const salesTotals = {};
      const convertedJobIds = new Set();
      const convertedJobNos = new Set();

      billsSnapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.jobCardId) convertedJobIds.add(String(data.jobCardId));
        if (data.jobNo) convertedJobNos.add(String(data.jobNo));

        if (resetCutoffMs > 0) {
          const docMs = getDocTimestampMs(data);
          if (docMs > 0 && docMs < resetCutoffMs) return;
        }
        if (data.items && Array.isArray(data.items)) {
          data.items.forEach((item) => {
            const barcode = (item.upc || item.barcode)?.trim();
            const soldQty = parseFloat(item.qty || item.quantity) || 0;
            const returnedQty = parseFloat(item.returnedQty) || 0;
            const netSoldQty = Math.max(0, soldQty - returnedQty);
            if (barcode && productsMap[barcode]) {
              salesTotals[barcode] = (salesTotals[barcode] || 0) + netSoldQty;
            }
          });
        }
      });

      // 3b. Synced Job Cards (`sales` collection, source === "job_card") double-count නොවෙන්න එකතු කිරීම
      try {
        const salesSnapshot = await getDocs(collection(db, "sales"));
        const seenJobKeys = new Set();

        salesSnapshot.docs.forEach((docSnap) => {
          const sale = docSnap.data();
          if (sale.source !== "job_card") return;

          const jobCardId = String(
            sale.jobCardId || docSnap.id.replace(/^jobcard_/, "")
          );
          const jobNo = String(sale.jobNo || "");

          if (
            convertedJobIds.has(jobCardId) ||
            (jobNo && convertedJobNos.has(jobNo))
          ) {
            return;
          }

          const dedupKey = `jobcard_${jobCardId}`;
          if (seenJobKeys.has(dedupKey)) return;
          seenJobKeys.add(dedupKey);

          if (resetCutoffMs > 0) {
            const docMs = getDocTimestampMs(sale);
            if (docMs > 0 && docMs < resetCutoffMs) return;
          }

          if (Array.isArray(sale.items)) {
            sale.items.forEach((item) => {
              if (item?.type === "labor") return;
              const barcode =
                (item.barcode || item.upc || item.code)?.trim() ||
                (item.productId ? productIdToBarcode[item.productId] : "");
              const soldQty = parseFloat(item.qty || item.quantity) || 0;
              const returnedQty = parseFloat(item.returnedQty) || 0;
              const netSoldQty = Math.max(0, soldQty - returnedQty);
              if (barcode && productsMap[barcode] && netSoldQty > 0) {
                salesTotals[barcode] = (salesTotals[barcode] || 0) + netSoldQty;
              }
            });
          }
        });
      } catch (e) {
        console.log("Sales collection read skipped in Stock:", e);
      }

      const calculatedList = Object.keys(productsMap).map((barcode) => {
        const purQty = purchaseTotals[barcode] || 0;
        const saleQty = salesTotals[barcode] || 0;
        const currentStock = purQty - saleQty;
        const info = productsMap[barcode];

        return {
          barcode: barcode,
          itemNameEn: info.en,
          itemNameSi: info.si,
          rackNo: info.rackNo,
          purchasesQty: purQty,
          saleQty: saleQty,
          stock: currentStock,
        };
      });

      setStockList(calculatedList);
      setFilteredStock(calculatedList);
    } catch (error) {
      console.error("Error calculating stock:", error);
    }
  };

  // සියලුම පරණ Stock ගණන් Reset / Clear කිරීම
  const handleClearStock = async () => {
    const ok = await showRoundConfirm({
      title: "Stock Clear කිරීම තහවුරු කරන්න",
      text: "ඔබට විශ්වාසද? දැනට තියෙන සියලුම Stock ගණන් (Purchases / Sales Qty) 0 බවට Reset කර, Delete කරපු අයිතම ඉවත් කරනු ලැබේ!",
      confirmButtonText: "ඔව්, Clear කරන්න",
      cancelButtonText: "අවලංගු කරන්න",
    });
    if (!ok) return;

    setResetLoading(true);
    try {
      const nowMs = Date.now();
      localStorage.setItem("pos_stock_reset_ms", String(nowMs));
      await setDoc(doc(db, "settings", "stock_reset"), {
        resetAtMs: nowMs,
        updatedAt: new Date(),
      });
      await calculateStock();
      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: "Stock සාර්ථකව Clear / Reset කළා!",
      });
    } catch (error) {
      console.error("Error resetting stock:", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "Stock Reset කිරීමේදී දෝෂයක් ඇති විය.",
      });
    } finally {
      setResetLoading(false);
    }
  };

  const handleRefresh = () => {
    setSearchQuery("");
    setShowSearchBox(false);
    setShowItemSearchModal(false);
    setSearchResultModal(null);
    calculateStock();
  };

  const applyStockFilter = (value, sourceList = stockList) => {
    setSearchQuery(value);

    if (!value.trim()) {
      setFilteredStock(sourceList);
      return;
    }

    const queryText = value.toLowerCase();
    const filtered = sourceList.filter(
      (item) =>
        item.barcode.toLowerCase().includes(queryText) ||
        item.itemNameEn.toLowerCase().includes(queryText) ||
        item.itemNameSi.toLowerCase().includes(queryText)
    );

    setFilteredStock(filtered);
  };

  const handleSearchChange = (e) => {
    applyStockFilter(e.target.value);
  };

  const runItemBarcodeSearch = async (rawCode) => {
    const trimmed = String(rawCode || "").trim();
    if (!trimmed) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර Barcode එකක් ඇතුළත් කරන්න!",
      });
      return;
    }

    const foundItem = stockList.find(
      (item) => item.barcode.toLowerCase() === trimmed.toLowerCase()
    );

    if (foundItem) {
      setSearchResultModal({
        stock: foundItem.stock,
        rack: foundItem.rackNo,
      });
    } else {
      setSearchResultModal({
        stock: 0,
        rack: "Not Found",
      });
    }
    setShowItemSearchModal(false);
  };

  const handleExecuteItemSearch = async (e) => {
    e.preventDefault();
    await runItemBarcodeSearch(itemBarcodeQuery);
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

  const handleScannedCode = useCallback(
    (scannedCode) => {
      const clean = String(scannedCode || "").trim();
      const target = scannerTarget;
      setScannerTarget(null);
      if (!clean) return;

      if (target === "stockBar") {
        setShowSearchBox(true);
        applyStockFilter(clean);
      } else if (target === "searchModal") {
        setItemBarcodeQuery(clean);
        runItemBarcodeSearch(clean);
      }
    },
    [scannerTarget, stockList]
  );

  return (
    <div className="st-main-container" style={{ width: "100%" }}>
      <div className="st-content-wrapper" style={{ width: "100%" }}>
        <div className="st-header-bar" style={{ flexWrap: "wrap", gap: "10px" }}>
          <h2 className="st-title">Stock</h2>
          <div className="st-btn-group" style={{ flexWrap: "wrap" }}>
            <button className="st-btn-refresh" onClick={handleRefresh}>
              Refresh
            </button>
            <button
              className="st-btn-search-stock"
              onClick={() => {
                setShowSearchBox(!showSearchBox);
                setShowItemSearchModal(false);
              }}
            >
              Search Stock
            </button>
            <button
              className="st-btn-search-item-btn"
              onClick={() => {
                setShowItemSearchModal(true);
                setShowSearchBox(false);
              }}
            >
              Search Item
            </button>
            {SHOW_CLEAR_STOCK_BUTTON && (
              <button
                type="button"
                onClick={handleClearStock}
                disabled={resetLoading}
                style={{
                  backgroundColor: "#e53935",
                  color: "#fff",
                  border: "none",
                  padding: "8px 16px",
                  borderRadius: "5px",
                  fontWeight: "bold",
                  cursor: "pointer",
                }}
              >
                {resetLoading ? "Clearing..." : "Clear Stock"}
              </button>
            )}
          </div>
        </div>

        {/* Search Stock Input Bar */}
        {showSearchBox && (
          <div
            className="st-search-box-popup"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              flexWrap: "wrap",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                width: "360px",
                maxWidth: "100%",
                borderRadius: "4px",
                border: "1px solid #ccc",
                background: "#222",
                overflow: "hidden",
              }}
            >
              <input
                type="text"
                placeholder="Type Barcode or Item Name (Sinhala/English)..."
                value={searchQuery}
                onChange={handleSearchChange}
                autoFocus
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: "8px 12px",
                  border: "none",
                  background: "#222",
                  color: "#fff",
                  outline: "none",
                }}
              />
              <button
                type="button"
                className="mobile-cam-btn"
                onClick={() => openCameraScanner("stockBar")}
                title="Scan Barcode with Camera"
                aria-label="Scan Barcode with Camera"
                style={{
                  background: "#1f2937",
                  color: "#fff",
                  border: "none",
                  borderLeft: "1px solid #444",
                  padding: "8px 12px",
                  fontSize: "15px",
                  cursor: "pointer",
                }}
              >
                📷
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setFilteredStock(stockList);
                setShowSearchBox(false);
              }}
              style={{
                padding: "8px 12px",
                background: "#ccc",
                color: "#000",
                border: "none",
                fontWeight: "bold",
                cursor: "pointer",
                borderRadius: "4px",
              }}
            >
              Close
            </button>
          </div>
        )}

        {/* POPUP 1: Search Item Modal */}
        {showItemSearchModal && (
          <div className="st-modal-overlay">
            <div className="st-modal-card">
              <h3 className="st-modal-title">Search Item</h3>
              <form onSubmit={handleExecuteItemSearch}>
                <div className="st-modal-input-group">
                  <label>Search Item</label>
                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      alignItems: "center",
                      background: "#fff",
                      border: "1px solid #777",
                      borderRadius: "2px",
                      overflow: "hidden",
                    }}
                  >
                    <input
                      type="text"
                      value={itemBarcodeQuery}
                      onChange={(e) => setItemBarcodeQuery(e.target.value)}
                      placeholder="Enter Barcode..."
                      autoFocus
                      style={{
                        flex: 1,
                        minWidth: 0,
                        padding: "8px",
                        background: "#fff",
                        border: "none",
                        fontSize: "16px",
                        outline: "none",
                        color: "#000",
                      }}
                    />
                    <button
                      type="button"
                      className="mobile-cam-btn"
                      onClick={() => openCameraScanner("searchModal")}
                      title="Scan Barcode with Camera"
                      aria-label="Scan Barcode with Camera"
                      style={{
                        background: "#1f2937",
                        color: "#fff",
                        border: "none",
                        padding: "8px 12px",
                        fontSize: "15px",
                        cursor: "pointer",
                      }}
                    >
                      📷
                    </button>
                  </div>
                </div>
                <div className="st-modal-btn-row">
                  <button type="submit" className="st-modal-btn-blue">
                    Search Item
                  </button>
                  <button
                    type="button"
                    className="st-modal-btn-red"
                    onClick={() => {
                      setShowItemSearchModal(false);
                      setItemBarcodeQuery("");
                    }}
                  >
                    EXIT
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* POPUP 2: Available Stock Result Modal */}
        {searchResultModal && (
          <div className="st-modal-overlay">
            <div className="st-modal-card">
              <h3 className="st-modal-title">Available Stock</h3>
              <div className="st-result-grid">
                <div className="st-result-box">
                  <input type="text" readOnly value={searchResultModal.stock} />
                </div>
                <div className="st-result-rack">
                  <label>Rack No</label>
                  <input type="text" readOnly value={searchResultModal.rack} />
                </div>
              </div>
              <div
                className="st-modal-btn-row"
                style={{ justifyContent: "center", marginTop: "20px" }}
              >
                <button
                  type="button"
                  className="st-modal-btn-red"
                  onClick={() => {
                    setSearchResultModal(null);
                    setItemBarcodeQuery("");
                  }}
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Stock Table */}
        <div className="st-table-container">
          <table className="st-table">
            <thead>
              <tr>
                <th>Barcode</th>
                <th>Item Name</th>
                <th>Purchases Qty</th>
                <th>Sale Qty</th>
                <th>Stock</th>
              </tr>
            </thead>
            <tbody>
              {filteredStock.length > 0 ? (
                filteredStock.map((item, index) => (
                  <tr key={index}>
                    <td>{item.barcode}</td>
                    <td>
                      {item.itemNameSi
                        ? `${item.itemNameSi} (${item.itemNameEn})`
                        : item.itemNameEn}
                    </td>
                    <td>{item.purchasesQty}</td>
                    <td>{item.saleQty}</td>
                    <td
                      style={{
                        fontWeight: "bold",
                        color: item.stock < 0 ? "#ff5252" : "#69f0ae",
                      }}
                    >
                      {item.stock}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" style={{ textAlign: "center", padding: "20px" }}>
                    No matching stock found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Camera Barcode Scanner Modal */}
      {scannerTarget && (
        <CameraScannerModal
          onClose={() => setScannerTarget(null)}
          onDetected={handleScannedCode}
        />
      )}
    </div>
  );
}