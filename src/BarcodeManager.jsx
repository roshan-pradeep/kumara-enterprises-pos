import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom"; // Fallback print grid එක document.body වෙත render කිරීමට
import JsBarcode from "jsbarcode";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "./firebase"; // ඔයාගේ firebase config path එකට ගැලපෙන ලෙස මාරු කරන්න

const SHOP_FOOTER_LINES = [
  "Kumara Enterprises & Service Centre",
  "Miriswatta, Bentota",
  "Tel: 0774231250",
];

// Real Android touch device detection (PC DevTools mobile view එකේදී RawBT branch එකට නොයෑමට)
const isAndroidMobile = () => {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const hasAndroidUa = /Android/i.test(ua);
  const hasTouch =
    (typeof navigator.maxTouchPoints === "number" && navigator.maxTouchPoints > 0) ||
    "ontouchstart" in window;
  return hasAndroidUa && hasTouch;
};

// Self-contained RawBT fallback (external import අවශ්‍ය නෑ)
const printHtmlViaRawBt = async (htmlContent) => {
  const cleanHtml = String(htmlContent || "").trim();
  if (!cleanHtml) return;

  const globalFn =
    typeof window !== "undefined" &&
    (window.printHtmlElementViaRawBt || window.sendToRawBT);

  if (typeof globalFn === "function") {
    const tempHost = document.createElement("div");
    tempHost.innerHTML = cleanHtml;
    await globalFn(tempHost, 240);
    return;
  }

  // RawBT intent / deep-link fallback
  const intentUrl = `intent:${encodeURIComponent(
    cleanHtml
  )}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end`;
  window.location.href = intentUrl;
};

// HTML injection වළක්වා popup window එකට text safely දැමීමට helper
const escapeHtml = (str) =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Real scannable CODE128 SVG Barcode helper (JsBarcode)
const BarcodeBars = ({ value, height = 46, forPrint = false }) => {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!svgRef.current) return;
    const cleanValue = String(value || "").trim();
    if (!cleanValue) return;

    try {
      JsBarcode(svgRef.current, cleanValue, {
        format: "CODE128",
        width: forPrint ? 1.15 : 2,
        height: forPrint ? 22 : height,
        displayValue: true,
        fontSize: forPrint ? 9 : 12,
        margin: forPrint ? 1 : 6,
        background: "#ffffff",
        lineColor: "#000000",
      });
    } catch (err) {
      console.error("JsBarcode render error:", err);
    }
  }, [value, height, forPrint]);

  return (
    <div
      style={{
        textAlign: "center",
        background: "#ffffff",
        padding: forPrint ? "0" : "6px 8px",
        borderRadius: forPrint ? "0" : "4px",
      }}
    >
      <svg
        ref={svgRef}
        style={{
          width: "100%",
          maxWidth: forPrint ? "100%" : "240px",
          height: "auto",
          display: "block",
          margin: "0 auto",
        }}
      />
    </div>
  );
};

// Popup print window එකට real scannable CODE128 SVG HTML එක සෑදීම
const buildScannableBarcodeSvg = (code) => {
  const cleanCode = String(code || "").trim();
  if (!cleanCode) return "";

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  try {
    JsBarcode(svg, cleanCode, {
      format: "CODE128",
      width: 1.15,
      height: 22,
      displayValue: true,
      fontSize: 9,
      margin: 1,
      background: "#ffffff",
      lineColor: "#000000",
    });
    svg.setAttribute("style", "width:100%;height:auto;display:block;margin:0 auto;");
    return svg.outerHTML;
  } catch (err) {
    console.error("Print barcode error:", err);
    return `<div class="code">${escapeHtml(cleanCode)}</div>`;
  }
};

// අලුත් unique barcode අංකයක් සෑදීම
const generateUniqueBarcode = () => {
  const rand = Math.floor(10000000 + Math.random() * 90000000);
  return `CM${rand}`;
};

// Form එකේ හිස් අගයන්
const emptyForm = {
  modelNumber: "",
  barcode: "",
  nameSinhala: "",
  nameEnglish: "",
  price: "",
};

export default function BarcodeManager({ lang = "si", showRoundAlert }) {
  const [barcodes, setBarcodes] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [activeSearch, setActiveSearch] = useState("");

  // Create / Edit modal state
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  // Save / Delete කරන්න කලින් තාවකාලිකව හැදෙන draft barcode එක
  const [draftBarcode, setDraftBarcode] = useState(null);

  // Card එකක් click කළ විට එන Action menu (Print / Edit / Delete)
  const [selectedCard, setSelectedCard] = useState(null);

  // Sticker print copies ගණන සහ modal state
  const [printCopies, setPrintCopies] = useState(1);
  const [printModalItem, setPrintModalItem] = useState(null);

  // Fallback print preview target ({ item, copies })
  const [printTarget, setPrintTarget] = useState(null);
  const printRef = useRef(null);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const notify = (type, siMsg, enMsg) => {
    const msg = lang === "si" ? siMsg : enMsg;
    if (typeof showRoundAlert === "function") {
      showRoundAlert(type, msg);
      return;
    }
    setToast({ type, message: msg });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 2600);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const q = query(collection(db, "barcodes"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setBarcodes(list);
      },
      (err) => {
        console.error("Barcode load error:", err);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!showFormModal || !editingId) return;
    setDraftBarcode((prev) => ({
      ...(prev || {}),
      id: editingId,
      modelNumber: form.modelNumber,
      barcode: form.barcode || prev?.barcode || "",
      nameSinhala: form.nameSinhala,
      nameEnglish: form.nameEnglish,
      price: Number(form.price || 0),
    }));
  }, [
    showFormModal,
    editingId,
    form.modelNumber,
    form.barcode,
    form.nameSinhala,
    form.nameEnglish,
    form.price,
  ]);

  const filteredBarcodes = useMemo(() => {
    const term = activeSearch.trim().toLowerCase();
    if (!term) return barcodes;
    return barcodes.filter(
      (b) =>
        String(b.barcode || "").toLowerCase().includes(term) ||
        String(b.modelNumber || "").toLowerCase().includes(term) ||
        String(b.nameEnglish || "").toLowerCase().includes(term) ||
        String(b.nameSinhala || "").toLowerCase().includes(term)
    );
  }, [barcodes, activeSearch]);

  const handleSearch = (e) => {
    e?.preventDefault();
    setActiveSearch(searchText);
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setDraftBarcode(null);
    setShowFormModal(true);
  };

  const openEditModal = (item) => {
    setSelectedCard(null);
    setEditingId(item.id);
    setForm({
      modelNumber: item.modelNumber || "",
      barcode: item.barcode || "",
      nameSinhala: item.nameSinhala || "",
      nameEnglish: item.nameEnglish || "",
      price: item.price ?? "",
    });
    setDraftBarcode(item);
    setShowFormModal(true);
  };

  const handleGenerateDraft = (e) => {
    e.preventDefault();
    if (!form.modelNumber.trim() && !form.nameEnglish.trim() && !form.nameSinhala.trim()) {
      notify(
        "warning",
        "කරුණාකර Part Number හෝ Name ඇතුළත් කරන්න!",
        "Please enter Part Number or Name!"
      );
      return;
    }
    const code = form.barcode?.trim() || draftBarcode?.barcode?.trim() || generateUniqueBarcode();
    setForm((prev) => ({ ...prev, barcode: code }));
    setDraftBarcode({
      ...form,
      barcode: code,
      price: Number(form.price || 0),
    });
  };

  const handleSaveDraft = async () => {
    const source = editingId
      ? {
          modelNumber: form.modelNumber,
          barcode: form.barcode || draftBarcode?.barcode || "",
          nameSinhala: form.nameSinhala,
          nameEnglish: form.nameEnglish,
          price: form.price,
        }
      : draftBarcode;

    if (!source) return;

    const code = String(source.barcode || "").trim() || generateUniqueBarcode();

    try {
      const payload = {
        modelNumber: String(source.modelNumber || "").trim(),
        barcode: code,
        nameSinhala: String(source.nameSinhala || "").trim(),
        nameEnglish: String(source.nameEnglish || "").trim(),
        price: Number(source.price || 0),
        updatedAt: serverTimestamp(),
      };

      if (editingId) {
        await updateDoc(doc(db, "barcodes", editingId), payload);
        setBarcodes((prev) =>
          prev.map((b) => (b.id === editingId ? { ...b, ...payload } : b))
        );
        notify("success", "Barcode යාවත්කාලීන වුණා!", "Barcode updated!");
      } else {
        await addDoc(collection(db, "barcodes"), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        notify("success", "Barcode save වුණා!", "Barcode saved!");
      }

      setShowFormModal(false);
      setDraftBarcode(null);
      setEditingId(null);
      setForm(emptyForm);
    } catch (err) {
      console.error("Save barcode error:", err);
      notify("error", "Save කිරීමේදී දෝෂයක්!", "Failed to save barcode!");
    }
  };

  const handleDiscardDraft = () => {
    setDraftBarcode(null);
  };

  const handleDeleteSaved = async (item) => {
    setSelectedCard(null);
    try {
      await deleteDoc(doc(db, "barcodes", item.id));
      notify("success", "Barcode මකා දැමුණා!", "Barcode deleted!");
    } catch (err) {
      console.error("Delete barcode error:", err);
      notify("error", "Delete කිරීමේදී දෝෂයක්!", "Failed to delete barcode!");
    }
  };

  // PC print + Android mobile RawBT fallback (40mm roll / 30mm x 20mm stickers)
  const triggerStickerPrint = (item, copies = 1) => {
    const safeCount = Math.max(1, Math.min(200, Number(copies) || 1));
    setPrintModalItem(null);
    setSelectedCard(null);

    const footerHtml = SHOP_FOOTER_LINES.map(
      (line) => `<div class="footer-line">${escapeHtml(line)}</div>`
    ).join("");

    const barcodeSvgHtml = buildScannableBarcodeSvg(item.barcode);

    const labelsHtml = Array.from({ length: safeCount })
      .map(
        () => `
          <div class="sticker-label">
            <div class="model">${escapeHtml(item.modelNumber || "")}</div>
            <div class="barcode-box">${barcodeSvgHtml}</div>
            <div class="meta">
              <div class="names">
                ${item.nameSinhala ? `<div class="si">${escapeHtml(item.nameSinhala)}</div>` : ""}
                ${item.nameEnglish ? `<div class="en">${escapeHtml(item.nameEnglish)}</div>` : ""}
              </div>
              <b class="price">LKR.${Number(item.price || 0).toFixed(2)}</b>
            </div>
            <div class="shop-footer">${footerHtml}</div>
          </div>
        `
      )
      .join("");

    if (isAndroidMobile()) {
      const rawBtHtml = `
        <div style="width:240px;background:#fff;color:#000;padding:4px;font-family:Arial,sans-serif;">
          <style>
            *, *::before, *::after { box-sizing: border-box; }
            .grid { display: flex; flex-direction: column; gap: 6px; }
            .sticker-label {
              width: 100%;
              border: 1px dashed #000;
              padding: 4px;
              background: #fff;
              color: #000;
              display: flex;
              flex-direction: column;
              overflow: hidden;
            }
            .model { font-size: 10px; font-weight: 700; text-align: center; }
            .barcode-box { text-align: center; background: #fff; }
            .barcode-box svg { width: 100%; height: auto; display: block; margin: 0 auto; }
            .meta { display: flex; justify-content: space-between; align-items: flex-end; gap: 4px; margin-top: 2px; }
            .names { min-width: 0; flex: 1; }
            .si { font-size: 9px; font-weight: 700; line-height: 1.1; }
            .en { font-size: 9px; line-height: 1.1; }
            .price { font-size: 10px; white-space: nowrap; }
            .shop-footer { margin-top: 2px; text-align: center; }
            .footer-line { font-size: 8px; line-height: 1.1; }
          </style>
          <div class="grid">${labelsHtml}</div>
        </div>
      `;

      printHtmlViaRawBt(rawBtHtml).catch((err) => {
        console.error("RawBT sticker print error:", err);
        setPrintTarget({ item, copies: safeCount });
        setTimeout(() => window.print(), 200);
      });
      return;
    }

    const printWin = window.open("", "_blank", "width=950,height=750");
    if (!printWin) {
      setPrintTarget({ item, copies: safeCount });
      const handleAfterPrint = () => {
        setPrintTarget(null);
        window.removeEventListener("afterprint", handleAfterPrint);
      };
      window.addEventListener("afterprint", handleAfterPrint);
      setTimeout(() => window.print(), 200);
      return;
    }

    printWin.document.open();
    printWin.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Barcode Labels (40mm Roll - 30x20mm)</title>
          <style>
            @page {
              size: 40mm 20mm;
              margin: 0;
            }
            *, *::before, *::after { box-sizing: border-box; }
            html, body {
              margin: 0;
              padding: 0;
              width: 40mm;
              background: #fff;
              color: #000;
              font-family: Arial, sans-serif;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .grid {
              display: flex;
              flex-direction: column;
              align-items: center;
              width: 40mm;
              margin: 0;
              padding: 0;
            }
            .sticker-label {
              width: 30mm;
              height: 20mm;
              margin-left: 7mm;
              margin-right: auto;
              padding: 1.4mm 1mm 0.2mm 1mm;
              justify-content: flex-start !important;
              border: none;
              display: flex;
              flex-direction: column;
              overflow: hidden;
              break-inside: avoid;
              page-break-inside: avoid;
              break-after: page;
              page-break-after: always;
            }
            .sticker-label:last-child {
              break-after: auto;
              page-break-after: auto;
            }
            .model {
              font-size: 6.5px;
              font-weight: 700;
              text-align: center;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
              line-height: 1.05;
              margin-bottom: 0.2mm;
            }
            .barcode-box {
              text-align: center;
              margin-bottom: 0.2mm;
              background: #fff;
            }
            .barcode-box svg {
              width: 100%;
              height: auto;
              display: block;
              margin: 0 auto;
            }
            .code {
              font-size: 5.8px;
              font-weight: 700;
              letter-spacing: 0.5px;
              margin-top: 0.2mm;
              line-height: 1;
            }
            .meta {
              display: flex;
              justify-content: space-between;
              align-items: flex-end;
              gap: 2px;
              line-height: 1;
              margin-bottom: 0.25mm;
            }
            .names {
              min-width: 0;
              flex: 1;
            }
            .si {
              font-size: 5px;
              font-weight: 700;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .en {
              font-size: 5px;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .price {
              font-size: 7px;
              white-space: nowrap;
            }
            .shop-footer {
              margin-top: auto;
              padding-top: 0.3mm;
              text-align: center;
              line-height: 1.2;
              transform: none;
            }
            .footer-line {
              font-size: 5px;
              font-weight: 600;
              letter-spacing: 0.1px;
              color: #000;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
          </style>
        </head>
        <body>
          <div class="grid">${labelsHtml}</div>
          <script>
            let printed = false;
            function closeAfterDelay() {
              setTimeout(function () {
                if (!window.closed) window.close();
              }, 150);
            }
            window.onload = function () {
              setTimeout(function () {
                printed = true;
                window.print();
              }, 200);
            };
            window.onafterprint = function () {
              closeAfterDelay();
            };
            setTimeout(function () {
              if (printed && document.hasFocus()) {
                closeAfterDelay();
              }
            }, 2500);
          </script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <div style={{ padding: "24px", background: "#f8fafc", minHeight: "100%" }}>
      {toast && (
        <div
          style={{
            position: "fixed",
            top: "20px",
            right: "20px",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "12px 18px",
            borderRadius: "999px",
            background:
              toast.type === "success"
                ? "#065f46"
                : toast.type === "warning"
                ? "#92400e"
                : "#991b1b",
            color: "#ffffff",
            border:
              toast.type === "success"
                ? "1px solid #34d399"
                : toast.type === "warning"
                ? "1px solid #fbbf24"
                : "1px solid #f87171",
            boxShadow: "0 14px 32px rgba(0, 0, 0, 0.28)",
            fontSize: "13.5px",
            fontWeight: 700,
            letterSpacing: "0.2px",
          }}
        >
          <span
            style={{
              width: "22px",
              height: "22px",
              borderRadius: "50%",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(255, 255, 255, 0.18)",
              fontSize: "12px",
            }}
          >
            {toast.type === "success" ? "✓" : toast.type === "warning" ? "!" : "✕"}
          </span>
          <span>{toast.message}</span>
        </div>
      )}

      <style>{`
        .barcode-print-area {
          display: none;
        }

        @media print {
          @page {
            size: 40mm 20mm;
            margin: 0;
          }

          html,
          body {
            width: 40mm;
            height: auto;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }

          body > *:not(.barcode-print-portal) {
            display: none !important;
          }

          .app-container,
          .sidebar,
          .main-content,
          .no-print {
            display: none !important;
          }

          .barcode-print-area {
            display: flex !important;
            flex-direction: column;
            width: 40mm;
            margin: 0 !important;
            padding: 0 !important;
            position: static !important;
            background: #fff !important;
            color: #000 !important;
          }

          .sticker-label {
            width: 30mm;
            height: 20mm;
            margin-left: 7mm;
            margin-right: auto;
            padding: 0.5mm 1.2mm 0.3mm 1.2mm;
            box-sizing: border-box;
            border: none;
            display: flex;
            flex-direction: column;
            justify-content: flex-start !important;
            overflow: hidden;
            page-break-inside: avoid;
            break-inside: avoid;
            page-break-after: always;
            break-after: page;
            background: #fff !important;
            color: #000 !important;
          }

          .sticker-label:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>

      <h2 style={{ margin: "0 0 18px 0", fontSize: "24px", fontWeight: 800, color: "#111827" }}>
        Barcode / Barcode Generate
      </h2>

      <form
        onSubmit={handleSearch}
        style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap", marginBottom: "18px" }}
      >
        <input
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Search barcode / model / name..."
          style={{
            width: "320px",
            maxWidth: "100%",
            padding: "10px 12px",
            border: "1px solid #374151",
            borderRadius: "4px",
            background: "#fff",
            fontSize: "14px",
          }}
        />
        <button
          type="submit"
          style={{
            background: "#1d4ed8",
            color: "#fff",
            border: "none",
            padding: "10px 18px",
            borderRadius: "4px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Search Barcode
        </button>
        {activeSearch && (
          <button
            type="button"
            onClick={() => {
              setSearchText("");
              setActiveSearch("");
            }}
            style={{
              background: "#6b7280",
              color: "#fff",
              border: "none",
              padding: "10px 14px",
              borderRadius: "4px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Clear
          </button>
        )}
        <button
          type="button"
          onClick={openCreateModal}
          style={{
            background: "#dc2626",
            color: "#fff",
            border: "none",
            padding: "10px 18px",
            borderRadius: "4px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Barcode Generate
        </button>
      </form>

      <div style={{ fontSize: "13px", fontWeight: 600, color: "#374151", marginBottom: "14px" }}>
        (Saved barcodes — Print / Edit / Delete සඳහා කොටුවක් click කරන්න)
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
          gap: "16px",
        }}
      >
        {filteredBarcodes.length === 0 ? (
          <div
            style={{
              gridColumn: "1 / -1",
              background: "#e5e7eb",
              padding: "32px",
              textAlign: "center",
              borderRadius: "6px",
              color: "#374151",
              fontWeight: 600,
            }}
          >
            {activeSearch ? "No matching barcode found." : "No barcodes generated yet."}
          </div>
        ) : (
          filteredBarcodes.map((item, idx) => (
            <div
              key={item.id}
              onClick={() => setSelectedCard(item)}
              style={{
                background: "#e5e7eb",
                border: "1px solid #cbd5e1",
                borderRadius: "6px",
                padding: "12px",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "8px",
                color: "#000",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "2px",
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#111827",
                }}
              >
                <span style={{ fontSize: "11px", color: "#000" }}>#{idx + 1}</span>
                <span style={{ fontSize: "14px", fontWeight: 800, color: "#000" }}>
                  {item.modelNumber}
                </span>
              </div>

              <BarcodeBars value={item.barcode} height={42} />

              <div
                style={{
                  fontSize: "12px",
                  lineHeight: 1.4,
                  textAlign: "center",
                  color: "#000",
                }}
              >
                {item.nameSinhala && (
                  <div style={{ fontWeight: 700, color: "#000000" }}>
                    {item.nameSinhala}
                  </div>
                )}
                {item.nameEnglish && (
                  <div style={{ color: "#000" }}>{item.nameEnglish}</div>
                )}
                <div style={{ fontWeight: 800, marginTop: "4px", color: "#000" }}>
                  LKR. {Number(item.price || 0).toFixed(2)}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {selectedCard && (
        <div
          onClick={() => setSelectedCard(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 999,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff",
              borderRadius: "8px",
              padding: "20px",
              width: "300px",
              maxWidth: "calc(100vw - 24px)",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              boxShadow: "0 12px 30px rgba(0,0,0,0.25)",
            }}
          >
            <div style={{ fontWeight: 800, fontSize: "15px", textAlign: "center", color: "#000" }}>
              {selectedCard.barcode}
            </div>
            <button
              type="button"
              onClick={() => {
                setPrintModalItem(selectedCard);
                setSelectedCard(null);
              }}
              style={{ padding: "10px", background: "#000", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
            >
              Print
            </button>
            <button
              type="button"
              onClick={() => openEditModal(selectedCard)}
              style={{ padding: "10px", background: "#2563eb", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => handleDeleteSaved(selectedCard)}
              style={{ padding: "10px", background: "#dc2626", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setSelectedCard(null)}
              style={{ padding: "8px", background: "#e5e7eb", color: "#111827", border: "none", borderRadius: "6px", fontWeight: 600, cursor: "pointer" }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {showFormModal && (
        <div
          onClick={() => setShowFormModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "16px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff",
              borderRadius: "8px",
              padding: "22px",
              width: "460px",
              maxWidth: "100%",
              maxHeight: "92vh",
              overflowY: "auto",
              boxShadow: "0 16px 40px rgba(0,0,0,0.3)",
            }}
          >
            <h3 style={{ margin: "0 0 14px 0" }}>
              {editingId ? "Edit Barcode" : "Generate Barcode"}
            </h3>

            <form onSubmit={handleGenerateDraft} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <input
                type="text"
                placeholder="Part Number"
                value={form.modelNumber}
                onChange={(e) => setForm({ ...form, modelNumber: e.target.value })}
                style={{ padding: "9px 10px", border: "1px solid #9ca3af", borderRadius: "4px" }}
              />
              <input
                type="text"
                placeholder="Model"
                value={form.nameSinhala}
                onChange={(e) => setForm({ ...form, nameSinhala: e.target.value })}
                style={{ padding: "9px 10px", border: "1px solid #000205", borderRadius: "4px" }}
              />
              <input
                type="text"
                placeholder="Name English"
                value={form.nameEnglish}
                onChange={(e) => setForm({ ...form, nameEnglish: e.target.value })}
                style={{ padding: "9px 10px", border: "1px solid #000308", borderRadius: "4px" }}
              />
              <input
                type="number"
                step="0.01"
                placeholder="Price (LKR.)"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                style={{ padding: "9px 10px", border: "1px solid #9ca3af", borderRadius: "4px" }}
              />
              {!editingId && (
                <button
                  type="submit"
                  style={{
                    padding: "10px",
                    background: "#dc2626",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Generate
                </button>
              )}
            </form>

            {draftBarcode && (
              <div style={{ marginTop: "18px" }}>
                <div
                  style={{
                    border: "1.5px solid #111827",
                    padding: "12px",
                    borderRadius: "4px",
                    background: "#fff",
                  }}
                >
                  <div style={{ textAlign: "center", fontWeight: 700, fontSize: "14px", marginBottom: "8px" }}>
                    {draftBarcode.modelNumber || "Part Number"}
                  </div>
                  <BarcodeBars value={draftBarcode.barcode} height={48} />
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-end",
                      marginTop: "10px",
                      fontSize: "13px",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>{draftBarcode.nameSinhala || "Model"}</div>
                      <div>{draftBarcode.nameEnglish || "Name English"}</div>
                    </div>
                    <div style={{ fontWeight: 800 }}>
                      LKR. {Number(draftBarcode.price || 0).toFixed(2)}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "12px" }}>
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    style={{
                      flex: 1,
                      padding: "10px",
                      background: "#16a34a",
                      color: "#fff",
                      border: "none",
                      borderRadius: "4px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={handleDiscardDraft}
                    style={{
                      flex: 1,
                      padding: "10px",
                      background: "#dc2626",
                      color: "#fff",
                      border: "none",
                      borderRadius: "4px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {printModalItem && (
        <div
          onClick={() => setPrintModalItem(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1001,
            padding: "12px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff",
              borderRadius: "8px",
              padding: "20px",
              width: "320px",
              maxWidth: "100%",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <h4 style={{ margin: 0 }}>Print Stickers (30mm × 20mm / 40mm Roll)</h4>
            <div style={{ fontSize: "13px", fontWeight: 700 }}>{printModalItem.barcode}</div>
            <input
              type="number"
              min="1"
              max="200"
              value={printCopies}
              onChange={(e) => setPrintCopies(e.target.value)}
              style={{ padding: "8px 10px", border: "1px solid #9ca3af", borderRadius: "4px" }}
            />
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                onClick={() => triggerStickerPrint(printModalItem, printCopies)}
                style={{
                  flex: 1,
                  padding: "10px",
                  background: "#111827",
                  color: "#fff",
                  border: "none",
                  borderRadius: "4px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Print Roll
              </button>
              <button
                type="button"
                onClick={() => setPrintModalItem(null)}
                style={{
                  padding: "10px 14px",
                  background: "#e5e7eb",
                  border: "none",
                  borderRadius: "4px",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {printTarget &&
        createPortal(
          <div ref={printRef} className="barcode-print-area barcode-print-portal">
            {Array.from({ length: printTarget.copies }).map((_, i) => (
              <div key={i} className="sticker-label">
                <div
                  style={{
                    fontSize: "6.5px",
                    fontWeight: 700,
                    textAlign: "center",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    lineHeight: 1.05,
                    marginBottom: "0.25mm",
                    color: "#000",
                  }}
                >
                  {printTarget.item.modelNumber || printTarget.item.nameEnglish}
                </div>
                <BarcodeBars value={printTarget.item.barcode} height={16} forPrint />
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-end",
                    fontSize: "5px",
                    gap: "2px",
                    lineHeight: 1.05,
                    marginBottom: "0.35mm",
                    color: "#000",
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    {printTarget.item.nameSinhala && (
                      <div style={{ fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {printTarget.item.nameSinhala}
                      </div>
                    )}
                    {printTarget.item.nameEnglish && (
                      <div style={{ fontSize: "4.8px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {printTarget.item.nameEnglish}
                      </div>
                    )}
                  </div>
                  <b style={{ fontSize: "6px", whiteSpace: "nowrap" }}>
                    LKR. {Number(printTarget.item.price || 0).toFixed(2)}
                  </b>
                </div>
                <div
                  style={{
                    marginTop: "auto",
                    paddingTop: "0.25mm",
                    borderTop: "0.15mm solid #9ca3af",
                    textAlign: "center",
                    lineHeight: 1.08,
                    transform: "translateY(0.4mm)",
                    color: "#000",
                  }}
                >
                  {SHOP_FOOTER_LINES.map((line, li) => (
                    <div
                      key={li}
                      style={{
                        fontSize: "5px",
                        fontWeight: 800,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {line}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}