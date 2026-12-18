import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom"; // Fallback print grid එක document.body වෙත render කිරීමට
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

// HTML injection වළක්වා popup window එකට text safely දැමීමට helper
const escapeHtml = (str) =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// SVG Barcode helper (බාහිර library නැතුව barcode රූපය + අංකය පෙන්වීමට)
const BarcodeBars = ({ value, height = 46 }) => {
  const bars = useMemo(() => {
    const str = String(value || "00000000");
    const pattern = [];
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      pattern.push((code % 3) + 1, ((code >> 1) % 2) + 1, (i % 2) + 1);
    }
    return pattern;
  }, [value]);

  let x = 4;
  return (
    <div style={{ textAlign: "center", background: "#e5e7eb", padding: "6px 8px", borderRadius: "4px" }}>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${Math.max(160, bars.length * 4 + 12)} ${height}`}
        preserveAspectRatio="none"
      >
        <rect x="0" y="0" width="100%" height={height} fill="#e5e7eb" />
        {bars.map((w, idx) => {
          const rectX = x;
          x += w * 2 + 1;
          return idx % 2 === 0 ? (
            <rect key={idx} x={rectX} y="4" width={w * 1.6} height={height - 8} fill="#111827" />
          ) : null;
        })}
      </svg>
      <div style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "1.5px", color: "#111827", marginTop: "2px" }}>
        {value}
      </div>
    </div>
  );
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
  const [printCopies, setPrintCopies] = useState(12);
  const [printModalItem, setPrintModalItem] = useState(null);

  // Fallback print preview target ({ item, copies })
  const [printTarget, setPrintTarget] = useState(null);
  const printRef = useRef(null);

  // Alert helper (සිංහල / ඉංග්‍රීසි)
  const notify = (type, siMsg, enMsg) => {
    const msg = lang === "si" ? siMsg : enMsg;
    if (typeof showRoundAlert === "function") {
      showRoundAlert(type, msg);
    } else {
      alert(msg);
    }
  };

  // Firestore වෙතින් real-time barcodes load කිරීම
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

  // Search filter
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

  // අලුත් barcode modal එක විවෘත කිරීම
  const openCreateModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setDraftBarcode(null);
    setShowFormModal(true);
  };

  // පවතින barcode එකක් Edit කිරීමට modal එක විවෘත කිරීම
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

  // "4" modal එකේ barcode හැර අනිත් විස්තර දාලා Generate දුන් විට draft එක සෑදීම
  const handleGenerateDraft = (e) => {
    e.preventDefault();
    if (!form.modelNumber.trim() && !form.nameEnglish.trim() && !form.nameSinhala.trim()) {
      notify(
        "warning",
        "කරුණාකර Model Number හෝ Name ඇතුළත් කරන්න!",
        "Please enter Model Number or Name!"
      );
      return;
    }
    const code = form.barcode?.trim() || generateUniqueBarcode();
    setDraftBarcode({
      ...form,
      barcode: code,
      price: Number(form.price || 0),
    });
  };

  // Draft barcode එක Firestore වෙත Save / Update කිරීම
  const handleSaveDraft = async () => {
    if (!draftBarcode) return;
    try {
      const payload = {
        modelNumber: draftBarcode.modelNumber.trim(),
        barcode: draftBarcode.barcode.trim(),
        nameSinhala: draftBarcode.nameSinhala.trim(),
        nameEnglish: draftBarcode.nameEnglish.trim(),
        price: Number(draftBarcode.price || 0),
        updatedAt: serverTimestamp(),
      };

      if (editingId) {
        await updateDoc(doc(db, "barcodes", editingId), payload);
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

  // Save නොකර draft එක ඉවත් කිරීම
  const handleDiscardDraft = () => {
    setDraftBarcode(null);
  };

  // Save වී ඇති barcode එකක් Firestore වෙතින් මකා දැමීම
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

  // 50mm x 25mm sticker grid එක අලුත් popup window එකකින් print කිරීම (popup block වුණොත් fallback print)
  const triggerStickerPrint = (item, copies = 1) => {
    const safeCount = Math.max(1, Math.min(200, Number(copies) || 1));
    setPrintModalItem(null);
    setSelectedCard(null);

    const printWin = window.open("", "_blank", "width=900,height=700");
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

    // Sinhala Name + English Name + Price තුනම 50mm x 25mm sticker එකේ පෙන්වීම
    const labelsHtml = Array.from({ length: safeCount })
      .map(
        () => `
          <div class="sticker-label">
            <div class="model">${escapeHtml(item.modelNumber || "")}</div>
            <div class="barcode-box">
              <div class="bars"></div>
              <div class="code">${escapeHtml(item.barcode || "")}</div>
            </div>
            <div class="meta">
              <div class="names">
                ${item.nameSinhala ? `<div class="si">${escapeHtml(item.nameSinhala)}</div>` : ""}
                ${item.nameEnglish ? `<div class="en">${escapeHtml(item.nameEnglish)}</div>` : ""}
              </div>
              <b class="price">Rs.${Number(item.price || 0).toFixed(0)}</b>
            </div>
          </div>
        `
      )
      .join("");

    printWin.document.open();
    printWin.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Barcode Labels</title>
          <style>
            @page {
              size: A4 portrait; /* Sticker roll printer නම් '50mm 25mm' ලෙස මාරු කරන්න */
              margin: 5mm;
            }
            * { box-sizing: border-box; }
            body {
              margin: 0;
              padding: 0;
              background: #fff;
              color: #000;
              font-family: Arial, sans-serif;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .grid {
              display: grid;
              grid-template-columns: repeat(4, 50mm);
              gap: 2mm;
            }
            .sticker-label {
              width: 50mm;
              height: 25mm;
              padding: 1mm 1.8mm;
              border: 0.3mm dashed #6b7280; /* Roll එකේ cut line අවශ්‍ය නැත්නම් border: none කරන්න */
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              overflow: hidden;
              break-inside: avoid;
              page-break-inside: avoid;
            }
            .model {
              font-size: 8.5px;
              font-weight: 700;
              text-align: center;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
              line-height: 1.1;
            }
            .barcode-box {
              text-align: center;
            }
            .bars {
              height: 8.5mm;
              background: repeating-linear-gradient(
                90deg,
                #000 0px,
                #000 1.5px,
                transparent 1.5px,
                transparent 3px,
                #000 3px,
                #000 4px,
                transparent 4px,
                transparent 6.5px
              );
            }
            .code {
              font-size: 7.5px;
              font-weight: 700;
              letter-spacing: 0.8px;
              margin-top: 0.4mm;
              line-height: 1.1;
            }
            .meta {
              display: flex;
              justify-content: space-between;
              align-items: flex-end;
              gap: 3px;
              line-height: 1.1;
            }
            .names {
              min-width: 0;
              flex: 1;
            }
            .si {
              font-size: 7px;
              font-weight: 700;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .en {
              font-size: 7px;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .price {
              font-size: 7.5px;
              white-space: nowrap;
            }
          </style>
        </head>
        <body>
          <div class="grid">${labelsHtml}</div>
          <script>
            window.onload = function () {
              setTimeout(function () {
                window.print();
              }, 200);
            };
          </script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <div style={{ padding: "24px", background: "#f8fafc", minHeight: "100%" }}>
      {/* Fallback Print CSS (popup block වුණොත් පමණක් භාවිතා වේ) */}
      <style>{`
        .barcode-print-area {
          display: none;
        }

        @media print {
          @page {
            size: A4 portrait;
            margin: 5mm;
          }

          html,
          body {
            width: 100%;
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
            display: grid !important;
            grid-template-columns: repeat(4, 50mm);
            gap: 2mm;
            width: 100%;
            position: static !important;
            background: #fff !important;
            color: #000 !important;
          }

          .sticker-label {
            width: 50mm;
            height: 25mm;
            padding: 1.5mm 2mm;
            box-sizing: border-box;
            border: 0.3mm dashed #6b7280;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            overflow: hidden;
            page-break-inside: avoid;
            break-inside: avoid;
            background: #fff !important;
            color: #000 !important;
          }
        }
      `}</style>

      {/* Header */}
      <h2 style={{ margin: "0 0 18px 0", fontSize: "24px", fontWeight: 800, color: "#111827" }}>
        Barcode / Barcode Generate
      </h2>

      {/* Search + Generate Bar */}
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

      {/* 4-Column Grid ("2" image style) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, minmax(180px, 1fr))",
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
                color: "#111827", // Card එකේ සියලුම text black කරයි
              }}
            >
              {/* #1 සහ Model Number එක මැදට (center) */}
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
                <span style={{ fontSize: "11px", color: "#374151" }}>#{idx + 1}</span>
                <span style={{ fontSize: "14px", fontWeight: 800, color: "#111827" }}>
                  {item.modelNumber}
                </span>
              </div>

              <BarcodeBars value={item.barcode} height={42} />

              {/* Sinhala Name, English Name සහ Price මැදට */}
              <div
                style={{
                  fontSize: "12px",
                  lineHeight: 1.4,
                  textAlign: "center",
                  color: "#111827",
                }}
              >
                {item.nameSinhala && (
                  <div style={{ fontWeight: 700, color: "#111827" }}>
                    {item.nameSinhala}
                  </div>
                )}
                {item.nameEnglish && (
                  <div style={{ color: "#111827" }}>{item.nameEnglish}</div>
                )}
                <div style={{ fontWeight: 800, marginTop: "4px", color: "#111827" }}>
                  Rs. {Number(item.price || 0).toFixed(2)}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Card Click Menu: Print / Edit / Delete */}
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
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              boxShadow: "0 12px 30px rgba(0,0,0,0.25)",
            }}
          >
            <div style={{ fontWeight: 800, fontSize: "15px", textAlign: "center" }}>
              {selectedCard.barcode}
            </div>
            <button
              onClick={() => {
                setPrintModalItem(selectedCard);
                setSelectedCard(null);
              }}
              style={{ padding: "10px", background: "#111827", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
            >
              Print
            </button>
            <button
              onClick={() => openEditModal(selectedCard)}
              style={{ padding: "10px", background: "#2563eb", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
            >
              Edit
            </button>
            <button
              onClick={() => handleDeleteSaved(selectedCard)}
              style={{ padding: "10px", background: "#dc2626", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
            >
              Delete
            </button>
            <button
              onClick={() => setSelectedCard(null)}
              style={{ padding: "8px", background: "#e5e7eb", color: "#111827", border: "none", borderRadius: "6px", fontWeight: 600, cursor: "pointer" }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Generate / Edit Modal ("4" layout + Save / Delete menu) */}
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
              boxShadow: "0 16px 40px rgba(0,0,0,0.3)",
            }}
          >
            <h3 style={{ margin: "0 0 14px 0" }}>
              {editingId ? "Edit Barcode" : "Generate Barcode"}
            </h3>

            <form onSubmit={handleGenerateDraft} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <input
                type="text"
                placeholder="Model Number"
                value={form.modelNumber}
                onChange={(e) => setForm({ ...form, modelNumber: e.target.value })}
                style={{ padding: "9px 10px", border: "1px solid #9ca3af", borderRadius: "4px" }}
              />
              <input
                type="text"
                placeholder="Name Sinhala"
                value={form.nameSinhala}
                onChange={(e) => setForm({ ...form, nameSinhala: e.target.value })}
                style={{ padding: "9px 10px", border: "1px solid #9ca3af", borderRadius: "4px" }}
              />
              <input
                type="text"
                placeholder="Name English"
                value={form.nameEnglish}
                onChange={(e) => setForm({ ...form, nameEnglish: e.target.value })}
                style={{ padding: "9px 10px", border: "1px solid #9ca3af", borderRadius: "4px" }}
              />
              <input
                type="number"
                step="0.01"
                placeholder="Price (Rs.)"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                style={{ padding: "9px 10px", border: "1px solid #9ca3af", borderRadius: "4px" }}
              />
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
            </form>

            {/* "4" Preview Card + Save / Delete menu */}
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
                    {draftBarcode.modelNumber || "Model Number"}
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
                      <div style={{ fontWeight: 700 }}>{draftBarcode.nameSinhala || "Name Sinhala"}</div>
                      <div>{draftBarcode.nameEnglish || "Name English"}</div>
                    </div>
                    <div style={{ fontWeight: 800 }}>
                      Rs. {Number(draftBarcode.price || 0).toFixed(2)}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px", marginTop: "12px" }}>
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

      {/* Sticker Copies Modal (50mm x 25mm) */}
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
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff",
              borderRadius: "8px",
              padding: "20px",
              width: "320px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <h4 style={{ margin: 0 }}>Print Stickers (50mm × 25mm)</h4>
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
                Print Grid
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

      {/* Portal Fallback Print Grid (50mm x 25mm labels) */}
      {printTarget &&
        createPortal(
          <div ref={printRef} className="barcode-print-area barcode-print-portal">
            {Array.from({ length: printTarget.copies }).map((_, i) => (
              <div key={i} className="sticker-label">
                <div
                  style={{
                    fontSize: "8.5px",
                    fontWeight: 700,
                    textAlign: "center",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    color: "#000",
                  }}
                >
                  {printTarget.item.modelNumber || printTarget.item.nameEnglish}
                </div>
                <BarcodeBars value={printTarget.item.barcode} height={24} />
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-end",
                    fontSize: "8px",
                    gap: "4px",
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
                      <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {printTarget.item.nameEnglish}
                      </div>
                    )}
                  </div>
                  <b style={{ whiteSpace: "nowrap" }}>
                    Rs.{Number(printTarget.item.price || 0).toFixed(0)}
                  </b>
                </div>
              </div>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}