import React, { useEffect, useRef, useState } from "react";
import { findBillByNumber, processItemReturn } from "../utils/itemReturn";
import { showRoundAlert, showRoundConfirm } from "../alerts";

export default function ItemReturnModal({
  isOpen,
  onClose,
  cashier = "Cashier",
  onReturnSuccess,
}) {
  const [billNoInput, setBillNoInput] = useState("");
  const [showSearchBox, setShowSearchBox] = useState(true);
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [hideModalForAlert, setHideModalForAlert] = useState(false);
  const [bill, setBill] = useState(null);
  const [reason, setReason] = useState("");
  // { [itemIndex]: { returnQty: number, condition: "good" | "damaged" } }
  const [selections, setSelections] = useState({});

  const billInputRef = useRef(null);
  const searchBtnRef = useRef(null);

  const resetAndClose = () => {
    setBill(null);
    setBillNoInput("");
    setShowSearchBox(true);
    setReason("");
    setSelections({});
    setHideModalForAlert(false);
    onClose?.();
  };

  const handleOpenChangeBill = () => {
    setShowSearchBox(true);
    setTimeout(() => {
      billInputRef.current?.focus();
    }, 30);
  };

  // Modal open වුණ ගමන් Bill No input එකට focus කිරීම
  useEffect(() => {
    if (!isOpen) return;
    setShowSearchBox(true);
    setHideModalForAlert(false);
    const timer = setTimeout(() => {
      billInputRef.current?.focus();
    }, 30);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // Modal open වෙලා තියෙද්දී Esc key එකෙන් close කිරීම
  useEffect(() => {
    if (!isOpen) return;

    const handleEscClose = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (!submitting && !hideModalForAlert) {
          resetAndClose();
        }
      }
    };

    window.addEventListener("keydown", handleEscClose, true);
    return () => window.removeEventListener("keydown", handleEscClose, true);
  }, [isOpen, submitting, hideModalForAlert]);

  if (!isOpen) return null;

  const handleSearchBill = async (e) => {
    e?.preventDefault?.();
    if (!billNoInput.trim()) {
      showRoundAlert("warning", "කරුණාකර බිල්පත් අංකය ඇතුළත් කරන්න.");
      setTimeout(() => billInputRef.current?.focus(), 50);
      return;
    }

    setSearching(true);
    setBill(null);
    setSelections({});

    try {
      const foundBill = await findBillByNumber(billNoInput.trim());
      if (!foundBill) {
        const missingBillNo = billNoInput.trim();
        resetAndClose();
        showRoundAlert(
          "error",
          `"${missingBillNo}" අංකයට අදාළ බිල්පත හමු නොවීය.`
        );
        return;
      }

      setBill(foundBill);
      setShowSearchBox(false);

      const initialSel = {};
      (foundBill.items || []).forEach((item, idx) => {
        initialSel[idx] = {
          returnQty: 0,
          condition: "good",
        };
      });
      setSelections(initialSel);
    } catch (err) {
      resetAndClose();
      showRoundAlert(
        "error",
        err?.message || "බිල්පත සෙවීමේදී දෝෂයක් ඇති විය."
      );
    } finally {
      setSearching(false);
    }
  };

  const handleBillInputKeyDown = (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      searchBtnRef.current?.focus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      handleSearchBill(e);
    }
  };

  const handleSearchBtnKeyDown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      billInputRef.current?.focus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      handleSearchBill(e);
    }
  };

  const handleQtyChange = (idx, rawVal, maxAvailable) => {
    const parsed = Math.max(0, Math.min(maxAvailable, Number(rawVal) || 0));
    setSelections((prev) => ({
      ...prev,
      [idx]: {
        ...(prev[idx] || { condition: "good" }),
        returnQty: parsed,
      },
    }));
  };

  const handleConditionChange = (idx, condition) => {
    setSelections((prev) => ({
      ...prev,
      [idx]: {
        ...(prev[idx] || { returnQty: 0 }),
        condition,
      },
    }));
  };

  const calculatePreviewRefund = () => {
    if (!bill?.items) return 0;
    return bill.items.reduce((sum, item, idx) => {
      const qty = Number(selections[idx]?.returnQty) || 0;
      const unitPrice =
        Number(
          item?.ourPrice ?? item?.sellingPrice ?? item?.price ?? item?.mktPrice ?? 0
        ) || 0;
      return sum + qty * unitPrice;
    }, 0);
  };

  const handleSubmitReturn = async () => {
    if (!bill?.docId) return;

    const payloadSelections = Object.entries(selections).map(([idx, val]) => ({
      itemIndex: Number(idx),
      returnQty: Number(val?.returnQty) || 0,
      condition: val?.condition === "damaged" ? "damaged" : "good",
    }));

    const hasAnyQty = payloadSelections.some((s) => s.returnQty > 0);
    if (!hasAnyQty) {
      showRoundAlert(
        "warning",
        "Return කිරීමට අවම වශයෙන් එක් item එකක Qty එකක්වත් දාන්න."
      );
      return;
    }

    const totalRefund = calculatePreviewRefund();
    setHideModalForAlert(true);

    const confirmed = await showRoundConfirm({
      title: "Return තහවුරු කරන්න",
      text: `බිල්පත් අංක ${bill.bill_no} සඳහා රු. ${totalRefund.toFixed(
        2
      )} ක Return එක සිදු කරන්නද?`,
      icon: "question",
      confirmButtonText: "ඔව්, Return කරන්න",
      cancelButtonText: "අවලංගු කරන්න",
    });

    if (!confirmed) {
      setHideModalForAlert(false);
      return;
    }

    setSubmitting(true);
    try {
      const res = await processItemReturn({
        billDocId: bill.docId,
        returnSelections: payloadSelections,
        cashier,
        reason,
      });

      await showRoundAlert(
        "success",
        `Return සාර්ථකයි! Refund Amount: රු. ${res.refundAmount.toFixed(2)}`
      );

      if (typeof onReturnSuccess === "function") {
        onReturnSuccess(res);
      }

      resetAndClose();
    } catch (err) {
      setHideModalForAlert(false);
      showRoundAlert(
        "error",
        err?.message || "Return කිරීමේදී දෝෂයක් ඇති විය."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const previewRefund = calculatePreviewRefund();

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) resetAndClose();
      }}
      style={{
        display: hideModalForAlert ? "none" : "flex",
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        inset: 0,
        zIndex: 999,
        backgroundColor: "rgba(0, 0, 0, 0.6)",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        overflowY: "auto",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "#ffffff",
          color: "#1f2937",
          width: "100%",
          maxWidth: "740px",
          maxHeight: "90vh",
          overflowY: "auto",
          borderRadius: "14px",
          padding: "24px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.45)",
          position: "relative",
          boxSizing: "border-box",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid #e5e7eb",
            paddingBottom: "12px",
          }}
        >
          <h2 style={{ margin: 0, fontSize: "18px", fontWeight: "700" }}>
            Item Return (භාණ්ඩ ආපසු ලබා ගැනීම)
          </h2>
          <button
            type="button"
            onClick={resetAndClose}
            style={{
              padding: "4px 10px",
              fontSize: "14px",
              fontWeight: "600",
              color: "#4b5563",
              backgroundColor: "transparent",
              border: "1px solid #d1d5db",
              borderRadius: "8px",
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>

        {/* Bill Search Input Row / Box */}
        {showSearchBox && (
          <form
            onSubmit={handleSearchBill}
            style={{
              marginTop: "16px",
              display: "flex",
              gap: "8px",
              alignItems: "center",
            }}
          >
            <input
              ref={billInputRef}
              type="text"
              value={billNoInput}
              onChange={(e) => setBillNoInput(e.target.value)}
              onKeyDown={handleBillInputKeyDown}
              placeholder="බිල්පත් අංකය (උදා: 1003)"
              style={{
                flex: 1,
                padding: "8px 12px",
                fontSize: "14px",
                border: "1px solid #d1d5db",
                borderRadius: "8px",
                outline: "none",
                boxSizing: "border-box",
              }}
            />
            <button
              ref={searchBtnRef}
              type="submit"
              disabled={searching}
              onKeyDown={handleSearchBtnKeyDown}
              style={{
                padding: "8px 16px",
                fontSize: "14px",
                fontWeight: "600",
                backgroundColor: "#2563eb",
                color: "#ffffff",
                border: "none",
                borderRadius: "8px",
                cursor: searching ? "not-allowed" : "pointer",
                opacity: searching ? 0.5 : 1,
              }}
            >
              {searching ? "සොයමින්..." : "බිල්පත සොයන්න"}
            </button>
          </form>
        )}

        {/* Bill Items Table */}
        {bill && (
          <div
            style={{
              marginTop: "16px",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                backgroundColor: "#f3f4f6",
                padding: "8px 12px",
                borderRadius: "8px",
                fontSize: "12px",
              }}
            >
              <span>
                <strong>Bill No:</strong> {bill.bill_no}
              </span>
              <span>
                <strong>Date:</strong> {bill.date || "-"}
              </span>
              <span>
                <strong>Payment:</strong> {bill.paymentType || "-"}
              </span>
              <span>
                <strong>Bill Total:</strong> රු.{" "}
                {Number(bill.total || 0).toFixed(2)}
              </span>
              {!showSearchBox && (
                <button
                  type="button"
                  onClick={handleOpenChangeBill}
                  style={{
                    padding: "4px 10px",
                    fontSize: "12px",
                    fontWeight: "600",
                    backgroundColor: "#e5e7eb",
                    color: "#1f2937",
                    border: "1px solid #d1d5db",
                    borderRadius: "6px",
                    cursor: "pointer",
                  }}
                >
                  Change Bill
                </button>
              )}
            </div>

            <div
              style={{
                maxHeight: "260px",
                overflowY: "auto",
                border: "1px solid #e5e7eb",
                borderRadius: "8px",
              }}
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  textAlign: "left",
                  fontSize: "14px",
                }}
              >
                <thead
                  style={{
                    backgroundColor: "#f9fafb",
                    fontSize: "12px",
                    textTransform: "uppercase",
                    color: "#4b5563",
                    position: "sticky",
                    top: 0,
                  }}
                >
                  <tr>
                    <th style={{ padding: "8px 12px", borderBottom: "1px solid #e5e7eb" }}>
                      Item
                    </th>
                    <th style={{ padding: "8px 12px", borderBottom: "1px solid #e5e7eb" }}>
                      Sold
                    </th>
                    <th style={{ padding: "8px 12px", borderBottom: "1px solid #e5e7eb" }}>
                      Returned
                    </th>
                    <th style={{ padding: "8px 12px", borderBottom: "1px solid #e5e7eb" }}>
                      Return Qty
                    </th>
                    <th style={{ padding: "8px 12px", borderBottom: "1px solid #e5e7eb" }}>
                      Condition
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(bill.items || []).map((item, idx) => {
                    const soldQty =
                      Number(item?.qty ?? item?.quantity ?? 0) || 0;
                    const alreadyReturned = Number(item?.returnedQty ?? 0) || 0;
                    const maxAvailable = Math.max(0, soldQty - alreadyReturned);
                    const sel = selections[idx] || {
                      returnQty: 0,
                      condition: "good",
                    };
                    const itemLabel =
                      item?.nameSi || item?.nameEn || item?.name || "Item";

                    return (
                      <tr key={idx} style={{ borderBottom: "1px solid #f3f4f6" }}>
                        <td style={{ padding: "8px 12px" }}>
                          <div style={{ fontWeight: "500" }}>{itemLabel}</div>
                          <div style={{ fontSize: "12px", color: "#6b7280" }}>
                            රු.{" "}
                            {Number(
                              item?.ourPrice ??
                                item?.sellingPrice ??
                                item?.price ??
                                0
                            ).toFixed(2)}
                          </div>
                        </td>
                        <td style={{ padding: "8px 12px" }}>{soldQty}</td>
                        <td style={{ padding: "8px 12px" }}>{alreadyReturned}</td>
                        <td style={{ padding: "8px 12px" }}>
                          <input
                            type="number"
                            min={0}
                            max={maxAvailable}
                            disabled={maxAvailable === 0 || submitting}
                            value={sel.returnQty}
                            onChange={(e) =>
                              handleQtyChange(idx, e.target.value, maxAvailable)
                            }
                            style={{
                              width: "76px",
                              padding: "4px 8px",
                              fontSize: "14px",
                              border: "1px solid #d1d5db",
                              borderRadius: "6px",
                              backgroundColor:
                                maxAvailable === 0 || submitting
                                  ? "#f3f4f6"
                                  : "#ffffff",
                            }}
                          />
                        </td>
                        <td style={{ padding: "8px 12px" }}>
                          <select
                            disabled={maxAvailable === 0 || submitting}
                            value={sel.condition}
                            onChange={(e) =>
                              handleConditionChange(idx, e.target.value)
                            }
                            style={{
                              padding: "4px 8px",
                              fontSize: "14px",
                              border: "1px solid #d1d5db",
                              borderRadius: "6px",
                              backgroundColor:
                                maxAvailable === 0 || submitting
                                  ? "#f3f4f6"
                                  : "#ffffff",
                            }}
                          >
                            <option value="good">Good (Stock එකට)</option>
                            <option value="damaged">Damaged</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "12px",
                  fontWeight: "500",
                  color: "#4b5563",
                }}
              >
                හේතුව (Optional)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="උදා: Size/Item change, Damaged..."
                style={{
                  marginTop: "4px",
                  width: "100%",
                  padding: "6px 12px",
                  fontSize: "14px",
                  border: "1px solid #d1d5db",
                  borderRadius: "8px",
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderTop: "1px solid #e5e7eb",
                paddingTop: "12px",
                gap: "12px",
                flexWrap: "wrap",
              }}
            >
              <div style={{ fontSize: "16px", fontWeight: "700" }}>
                Refund Amount:{" "}
                <span style={{ color: "#059669" }}>
                  රු. {previewRefund.toFixed(2)}
                </span>
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  onClick={resetAndClose}
                  style={{
                    padding: "8px 16px",
                    fontSize: "14px",
                    fontWeight: "500",
                    backgroundColor: "#ffffff",
                    color: "#1f2937",
                    border: "1px solid #d1d5db",
                    borderRadius: "8px",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting || previewRefund <= 0}
                  onClick={handleSubmitReturn}
                  style={{
                    padding: "8px 16px",
                    fontSize: "14px",
                    fontWeight: "600",
                    backgroundColor: "#059669",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "8px",
                    cursor:
                      submitting || previewRefund <= 0
                        ? "not-allowed"
                        : "pointer",
                    opacity: submitting || previewRefund <= 0 ? 0.5 : 1,
                  }}
                >
                  {submitting ? "Saving..." : "Confirm Return"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
