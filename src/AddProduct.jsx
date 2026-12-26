import { useState, useEffect, useRef, useCallback } from "react";
import { db } from "./firebase";
import {
  collection,
  addDoc,
  query,
  where,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
} from "firebase/firestore";
import { showRoundAlert, showRoundConfirm } from "./alerts";

import "./AddProduct.css";

const SHOW_MRP_AND_SAVINGS = false;

// Self-contained Camera Barcode Scanner Modal (BarcodeDetector + getUserMedia fallback)
function CameraScannerModal({ onClose, onDetected, lang = "si" }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const [statusText, setStatusText] = useState(
    lang === "si" ? "Camera open වෙමින් පවතී..." : "Opening camera..."
  );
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
          setStatusText(
            lang === "si"
              ? "මෙම browser එකේ camera access නැත. Code එක manual දමන්න."
              : "Camera access unavailable. Enter code manually."
          );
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
              lang === "si"
                ? "Camera open වුණා. Auto-detect නැත්නම් code එක type කරන්න."
                : "Camera open. Type code if auto-detect is unsupported."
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
          setStatusText(
            lang === "si"
              ? "Barcode එක camera ඉදිරියට අල්ලන්න..."
              : "Point camera at barcode..."
          );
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
            lang === "si"
              ? "Camera permission ලැබුණේ නෑ හෝ camera busy. Code එක manual දමන්න."
              : "Camera permission denied or busy. Enter code manually."
          );
        }
      }
    };

    startScanner();

    return () => {
      active = false;
      stopScanner();
    };
  }, [onDetected, lang]);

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
          boxSizing: "border-box",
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
          <h3 style={{ margin: 0, fontSize: "17px" }}>
            {lang === "si" ? "Scan Barcode" : "Scan Barcode"}
          </h3>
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
              minWidth: 0,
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

function AddProduct() {
  // භාෂාව සඳහා State එක (සිංහල / English)
  const [lang, setLang] = useState("si");

  // භාණ්ඩයේ දත්ත සඳහා State එක (keywords ක්ෂේත්‍රයද සමඟ)
  const [product, setProduct] = useState({
    upc_code: "",
    item_name_si: "",
    item_name_en: "",
    price: "",
    our_price: "",
    bulk_price: "",
    wholesale_price: "",
    rack_no: "",
    keywords: "",
  });

  // ඩොකියුමන්ට් අංකය (Update/Delete සඳහා)
  const [docId, setDocId] = useState(null);

  // Mobile camera scanner modal state
  const [showScanner, setShowScanner] = useState(false);

  // Input Fields වල අගයන් වෙනස් වන විට State එක යාවත්කාලීන කිරීම
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (name === "bulk_price") {
      setProduct((prev) => ({
        ...prev,
        bulk_price: value,
        wholesale_price: value,
      }));
    } else {
      setProduct((prev) => ({ ...prev, [name]: value }));
    }
  };

  // භාෂාව මාරු කිරීමේ බොත්තම ක්‍රියාත්මක කිරීම (Toggle)
  const toggleLanguage = () => {
    setLang(lang === "si" ? "en" : "si");
  };

  // 1. භාණ්ඩයක් සෙවීම (Search by Barcode button)
  const handleSearchProduct = async (overrideCode) => {
    const codeToSearch = String(
      overrideCode !== undefined ? overrideCode : product.upc_code
    ).trim();

    if (!codeToSearch) {
      await showRoundAlert({
        icon: "warning",
        title: lang === "si" ? "දැනුම්දීමයි" : "Notice",
        text:
          lang === "si"
            ? "කරුණාකර Barcode අංකයක් ඇතුළත් කරන්න!"
            : "Please enter a barcode number!",
      });
      return;
    }

    try {
      const q = query(
        collection(db, "products"),
        where("upc_code", "==", codeToSearch)
      );
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        const docSnap = querySnapshot.docs[0];
        const data = docSnap.data() || {};
        const wholesaleVal = data.bulk_price ?? data.wholesale_price ?? "";
        setDocId(docSnap.id);
        setProduct({
          upc_code: data.upc_code || "",
          item_name_si: data.item_name_si || "",
          item_name_en: data.item_name_en || "",
          price: data.price || "",
          our_price: data.our_price || "",
          bulk_price: wholesaleVal,
          wholesale_price: wholesaleVal,
          rack_no: data.rack_no || "",
          keywords: data.keywords || "",
        });

        await showRoundAlert({
          icon: "success",
          title: lang === "si" ? "සාර්ථකයි" : "Success",
          text:
            lang === "si"
              ? "භාණ්ඩය සාර්ථකව සොයා ගන්නා ලදී!"
              : "Product found successfully!",
        });
      } else {
        await showRoundAlert({
          icon: "warning",
          title: lang === "si" ? "හමු නොවීය" : "Not Found",
          text:
            lang === "si"
              ? "එම Barcode අංකයට අදාළ භාණ්ඩයක් හමු නොවීය!"
              : "Product not found!",
        });
      }
    } catch (error) {
      console.error("Error searching product:", error);
      await showRoundAlert({
        icon: "error",
        title: lang === "si" ? "දෝෂයකි" : "Error",
        text:
          lang === "si"
            ? "සෙවීමේදී දෝෂයක් ඇති විය."
            : "Error searching product.",
      });
    }
  };

  const openCameraScanner = async () => {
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
    setShowScanner(true);
  };

  const handleScannedBarcode = useCallback(
    (scannedCode) => {
      const clean = String(scannedCode || "").trim();
      setShowScanner(false);
      if (!clean) return;
      setProduct((prev) => ({ ...prev, upc_code: clean }));
      handleSearchProduct(clean);
    },
    [lang]
  );

  // 2. අලුත් භාණ්ඩයක් එකතු කිරීම (Add Product)
  const handleAddProduct = async () => {
    if (!product.upc_code || !product.item_name_en || !product.our_price) {
      await showRoundAlert({
        icon: "warning",
        title: lang === "si" ? "අනිවාර්ය දත්ත" : "Required Fields",
        text:
          lang === "si"
            ? "අනිවාර්ය දත්ත (Barcode, Name, Price) පුරවන්න!"
            : "Please fill required fields!",
      });
      return;
    }

    try {
      const q = query(
        collection(db, "products"),
        where("upc_code", "==", product.upc_code.trim())
      );
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        await showRoundAlert({
          icon: "warning",
          title: lang === "si" ? "අවවාදයයි" : "Warning",
          text:
            lang === "si"
              ? "මෙම Barcode එක දැනටමත් ඩේටාබේස් එකේ පවතී!"
              : "This barcode already exists in the database!",
        });
        return;
      }

      const wholesaleNum =
        parseFloat(product.bulk_price || product.wholesale_price) || 0;

      await addDoc(collection(db, "products"), {
        ...product,
        upc_code: product.upc_code.trim(),
        price: parseFloat(product.price) || 0,
        our_price: parseFloat(product.our_price) || 0,
        bulk_price: wholesaleNum,
        wholesale_price: wholesaleNum,
      });

      await showRoundAlert({
        icon: "success",
        title: lang === "si" ? "සාර්ථකයි" : "Success",
        text:
          lang === "si"
            ? "භාණ්ඩය සාර්ථකව එකතු විය!"
            : "Product added successfully!",
      });
      handleClear();
    } catch (error) {
      console.error("Error adding product:", error);
      await showRoundAlert({
        icon: "error",
        title: lang === "si" ? "දෝෂයකි" : "Error",
        text:
          lang === "si"
            ? "එකතු කිරීමේදී දෝෂයක් ඇති විය."
            : "Error adding product.",
      });
    }
  };

  // 3. වෙනස්කම් යාවත්කාලීන කිරීම (Update Product)
  const handleUpdateProduct = async () => {
    if (!docId) {
      await showRoundAlert({
        icon: "warning",
        title: lang === "si" ? "දැනුම්දීමයි" : "Notice",
        text:
          lang === "si"
            ? "පළමුව භාණ්ඩයක් සෙවීම (Search) කළ යුතුය!"
            : "Please search for a product first!",
      });
      return;
    }

    try {
      const wholesaleNum =
        parseFloat(product.bulk_price || product.wholesale_price) || 0;
      const productRef = doc(db, "products", docId);
      await updateDoc(productRef, {
        ...product,
        price: parseFloat(product.price) || 0,
        our_price: parseFloat(product.our_price) || 0,
        bulk_price: wholesaleNum,
        wholesale_price: wholesaleNum,
      });

      await showRoundAlert({
        icon: "success",
        title: lang === "si" ? "සාර්ථකයි" : "Success",
        text:
          lang === "si"
            ? "භාණ්ඩය සාර්ථකව යාවත්කාලීන විය!"
            : "Product updated successfully!",
      });
    } catch (error) {
      console.error("Error updating product:", error);
      await showRoundAlert({
        icon: "error",
        title: lang === "si" ? "දෝෂයකි" : "Error",
        text:
          lang === "si"
            ? "යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය."
            : "Error updating product.",
      });
    }
  };

  // 4. Delete බොත්තම එබූ විට Round Confirm එක පෙන්වා මකා දැමීම
  const handleDeleteClick = async () => {
    if (!docId) {
      await showRoundAlert({
        icon: "warning",
        title: lang === "si" ? "දැනුම්දීමයි" : "Notice",
        text:
          lang === "si"
            ? "පළමුව මකා දැමිය යුතු භාණ්ඩය සෙවීම (Search) කළ යුතුය!"
            : "Please search for a product to delete!",
      });
      return;
    }

    const ok = await showRoundConfirm({
      title: t.deleteConfirmTitle,
      text: t.deleteConfirmMsg,
      confirmButtonText: t.btnYes,
      cancelButtonText: t.btnCancel,
    });

    if (!ok) return;

    try {
      await deleteDoc(doc(db, "products", docId));
      await showRoundAlert({
        icon: "success",
        title: lang === "si" ? "සාර්ථකයි" : "Success",
        text:
          lang === "si"
            ? "භාණ්ඩය සාර්ථකව මකා දමන ලදී!"
            : "Product deleted successfully!",
      });
      handleClear();
    } catch (error) {
      console.error("Error deleting product:", error);
      await showRoundAlert({
        icon: "error",
        title: lang === "si" ? "දෝෂයකි" : "Error",
        text:
          lang === "si"
            ? "මකා දැමීමේදී දෝෂයක් ඇති විය."
            : "Error deleting product.",
      });
    }
  };

  // 5. Form එක හිස් කිරීම (Clear)
  const handleClear = () => {
    setProduct({
      upc_code: "",
      item_name_si: "",
      item_name_en: "",
      price: "",
      our_price: "",
      bulk_price: "",
      wholesale_price: "",
      rack_no: "",
      keywords: "",
    });
    setDocId(null);
  };

  const labels = {
    si: {
      title: "භාණ්ඩ එකතු කිරීම / කළමනාකරණය",
      barcode: "Barcode අංකය",
      nameSi: "භාණ්ඩයේ නම (සිංහල)",
      nameEn: "භාණ්ඩයේ නම (English)",
      keywords: "සෙවුම් වචන / Singlish Keywords (උදා: oil, brekoil)",
      mktPrice: "සඳහන් මිල",
      ourPrice: "අපේ මිල",
      bulkPrice: "තොග මිල",
      rackNo: "Rack No",
      btnSearch: "Search",
      btnClear: "Clear",
      btnDelete: "Delete",
      btnAdd: "Add Product",
      btnUpdate: "Save Update",
      btnExit: "Exit",
      btnLang: "English",
      phBarcode: "Scan UPC...",
      deleteConfirmTitle: "භාණ්ඩය මකා දැමීම තහවුරු කරන්න",
      deleteConfirmMsg:
        "ඔබට මෙම භාණ්ඩය ඩේටාබේස් එකෙන් ඉවත් කිරීමට අවශ්‍යම ද?",
      btnYes: "ඔව්, මකන්න",
      btnCancel: "අවලංගු කරන්න",
    },
    en: {
      title: "Add & Manage Products",
      barcode: "Barcode Number",
      nameSi: "Item Name (Sinhala)",
      nameEn: "Item Name (English)",
      keywords: "Search Keywords / Singlish (e.g., oil, break oil)",
      mktPrice: "Market Price",
      ourPrice: "Our Price",
      bulkPrice: "Bulk Price",
      rackNo: "Rack No",
      btnSearch: "Search",
      btnClear: "Clear",
      btnDelete: "Delete",
      btnAdd: "Add Product",
      btnUpdate: "Save Update",
      btnExit: "Exit",
      btnLang: "සිංහල",
      phBarcode: "Scan or type UPC...",
      deleteConfirmTitle: "Confirm Deletion",
      deleteConfirmMsg:
        "Are you sure you want to delete this product from the database?",
      btnYes: "Yes, Delete",
      btnCancel: "Cancel",
    },
  };

  const t = labels[lang];
  const priceColClass = SHOW_MRP_AND_SAVINGS ? "col-4" : "col-6";

  return (
    <div className="main-container ap-page-wrap">
      <style>{`
        .mobile-cam-btn {
          display: none;
        }
        .ap-page-wrap,
        .ap-page-wrap * {
          box-sizing: border-box;
        }
        @media (max-width: 768px) {
          .mobile-cam-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
          }
          .ap-page-wrap .content-wrapper {
            padding: 10px !important;
            width: 100% !important;
            max-width: 100% !important;
            overflow-x: hidden;
          }
          .ap-page-wrap .form-card {
            padding: 14px !important;
          }
          .ap-page-wrap .search-row {
            flex-wrap: wrap !important;
          }
          .ap-page-wrap .btn-search {
            width: 100%;
          }
          .ap-page-wrap .form-action-panel,
          .ap-page-wrap .main-action-panel {
            flex-wrap: wrap !important;
            justify-content: stretch !important;
          }
          .ap-page-wrap .form-action-panel button,
          .ap-page-wrap .main-action-panel button {
            flex: 1 1 auto;
          }
        }
      `}</style>

      <div className="content-wrapper">
        <div className="header-row">
          <h1 className="store-title">Kumara Enterprises</h1>
          <button
            type="button"
            onClick={toggleLanguage}
            className="nav-link btn-lang"
          >
            {t.btnLang}
          </button>
        </div>

        {/* ප්‍රධාන Form Card එක */}
        <div className="form-card">
          <h2 className="form-title">{t.title}</h2>

          <div className="form-grid" style={{ position: "relative" }}>
            {/* Barcode සහ Search row එක */}
            <div
              className="form-group full-width search-row"
              style={{
                display: "flex",
                flexDirection: "row",
                gap: "10px",
                alignItems: "flex-end",
                position: "relative",
              }}
            >
              <div style={{ flex: 1, minWidth: 0, position: "relative" }}>
                <label>{t.barcode}</label>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    background: "#fff",
                    border: "1px solid #cbd5e1",
                    borderRadius: "4px",
                    overflow: "hidden",
                    height: "45px",
                  }}
                >
                  <input
                    type="text"
                    name="upc_code"
                    value={product.upc_code}
                    onChange={handleInputChange}
                    placeholder={t.phBarcode}
                    autoComplete="off"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      height: "100%",
                      border: "none",
                      outline: "none",
                      padding: "0 12px",
                    }}
                  />
                  <button
                    type="button"
                    className="mobile-cam-btn"
                    onClick={openCameraScanner}
                    title="Scan Barcode with Camera"
                    aria-label="Scan Barcode with Camera"
                    style={{
                      background: "#1f2937",
                      color: "#fff",
                      border: "none",
                      height: "100%",
                      padding: "0 12px",
                      fontSize: "16px",
                      cursor: "pointer",
                    }}
                  >
                    📷
                  </button>
                </div>
              </div>

              {/* SEARCH BUTTON (Orange) */}
              <button
                type="button"
                onClick={() => handleSearchProduct()}
                className="nav-link btn-search"
                style={{
                  backgroundColor: "#e67e22",
                  color: "white",
                  height: "45px",
                }}
              >
                {t.btnSearch}
              </button>
            </div>

            {/* සිංහල නම */}
            <div className="form-group col-6">
              <label>{t.nameSi}</label>
              <input
                type="text"
                name="item_name_si"
                value={product.item_name_si}
                onChange={handleInputChange}
                placeholder="සිංහලෙන් නම (උදා: බ්‍රෙක් ඔයිල්)..."
              />
            </div>

            {/* ඉංග්‍රීසි නම */}
            <div className="form-group col-6">
              <label>
                {t.nameEn} <span className="required">*</span>
              </label>
              <input
                type="text"
                name="item_name_en"
                value={product.item_name_en}
                onChange={handleInputChange}
                placeholder="English name (e.g., Break Oil)..."
              />
            </div>

            {/* Singlish Keywords / Tags (පහසුවෙන් සෙවීම සඳහා) */}
            <div className="form-group full-width">
              <label>{t.keywords}</label>
              <input
                type="text"
                name="keywords"
                value={product.keywords}
                onChange={handleInputChange}
                placeholder="oil, thel, brekoil..."
              />
            </div>

            {/* මිල ගණන් (Prices) */}
            {SHOW_MRP_AND_SAVINGS && (
              <div className="form-group col-4">
                <label>{t.mktPrice}</label>
                <input
                  type="number"
                  name="price"
                  value={product.price}
                  onChange={handleInputChange}
                  placeholder="0.00"
                />
              </div>
            )}

            <div className={`form-group ${priceColClass}`}>
              <label>
                {t.ourPrice} <span className="required">*</span>
              </label>
              <input
                type="number"
                name="our_price"
                value={product.our_price}
                onChange={handleInputChange}
                placeholder="0.00"
              />
            </div>

            <div className={`form-group ${priceColClass}`}>
              <label>{t.bulkPrice}</label>
              <input
                type="number"
                name="bulk_price"
                value={product.bulk_price}
                onChange={handleInputChange}
                placeholder="0.00"
              />
            </div>

            {/* Rack No */}
            <div
              className="form-group full-width"
              style={{ maxWidth: "200px", width: "100%" }}
            >
              <label>{t.rackNo}</label>
              <input
                type="text"
                name="rack_no"
                value={product.rack_no}
                onChange={handleInputChange}
                placeholder="Rack No"
              />
            </div>
          </div>
        </div>

        {/* Clear සහ Delete පාලක බොත්තම් */}
        <div
          className="form-action-panel"
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "10px",
            marginTop: "10px",
            padding: "10px 0",
          }}
        >
          <button
            type="button"
            onClick={handleClear}
            className="nav-link btn-clear"
            style={{
              backgroundColor: "#00bcd4",
              color: "white",
              padding: "10px 25px",
            }}
          >
            {t.btnClear}
          </button>
          <button
            type="button"
            onClick={handleDeleteClick}
            className="nav-link btn-delete"
            style={{
              backgroundColor: "#e74c3c",
              color: "white",
              padding: "10px 25px",
            }}
          >
            {t.btnDelete}
          </button>
        </div>

        {/* ප්‍රධාන ක්‍රියාකාරී බොත්තම් (Add - Green, Update - Blue, Exit - Red) */}
        <div
          className="main-action-panel"
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "10px",
            marginTop: "20px",
            padding: "20px",
            background: "white",
            borderRadius: "8px",
            boxShadow: "0 2px 5px rgba(0,0,0,0.05)",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={handleAddProduct}
            className="nav-link btn-add"
            style={{ backgroundColor: "#27ae60", color: "white" }}
          >
            {t.btnAdd}
          </button>
          <button
            type="button"
            onClick={handleUpdateProduct}
            className="nav-link btn-save-update"
            style={{ backgroundColor: "#3498db", color: "white" }}
          >
            {t.btnUpdate}
          </button>
          <button
            type="button"
            onClick={() => window.history.back()}
            className="nav-link btn-exit"
            style={{ backgroundColor: "#e74c3c", color: "white" }}
          >
            {t.btnExit}
          </button>
        </div>
      </div>

      {/* Mobile Camera Barcode Scanner Modal */}
      {showScanner && (
        <CameraScannerModal
          lang={lang}
          onClose={() => setShowScanner(false)}
          onDetected={handleScannedBarcode}
        />
      )}
    </div>
  );
}

export default AddProduct;