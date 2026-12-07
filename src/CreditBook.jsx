import { useState } from "react";
import { db } from "./firebase";
import {
  collection,
  query,
  where,
  getDocs,
  deleteDoc,
  doc,
  writeBatch,
} from "firebase/firestore";
import { showRoundAlert, showRoundConfirm } from "./alerts";

function CreditBook() {
  const [customerIdInput, setCustomerIdInput] = useState("");
  const [searchedId, setSearchedId] = useState("");
  const [creditItems, setCreditItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [settlingId, setSettlingId] = useState(null);
  const [settlingAll, setSettlingAll] = useState(false);

  const fetchCustomerCredits = async (targetId) => {
    const cleanId = (targetId || "").trim();
    if (!cleanId) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර Customer ID හෝ Phone Number එක ඇතුළත් කරන්න!",
      });
      return;
    }

    setLoading(true);
    try {
      const q = query(
        collection(db, "credits"),
        where("customerId", "==", cleanId)
      );
      const snap = await getDocs(q);
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ...d.data(),
        }))
        .sort((a, b) => (a.billNo || 0) - (b.billNo || 0));

      setSearchedId(cleanId);
      setCreditItems(list);
    } catch (err) {
      console.error("Error loading credits:", err);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "Credit දත්ත ලබාගැනීමේදී දෝෂයක් ඇති විය: " + err.message,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchCustomerCredits(customerIdInput);
  };

  // තනි බිලක Credit එක Pay කිරීම (එම බිල ඉවත් වී Total එකෙන් අඩු වේ)
  const handlePaySingleCredit = async (item) => {
    const amount = Number(item.creditAmount || 0);
    const ok = await showRoundConfirm({
      title: "Credit Settle කිරීම තහවුරු කරන්න",
      text: `Bill No: ${item.billNo} (Rs. ${amount.toFixed(2)}) Credit එක Settle කරන්නද?`,
      confirmButtonText: "ඔව්, Settle කරන්න",
      cancelButtonText: "අවලංගු කරන්න",
    });
    if (!ok) return;

    setSettlingId(item.id);
    try {
      await deleteDoc(doc(db, "credits", item.id));
      setCreditItems((prev) => prev.filter((c) => c.id !== item.id));
      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: `Bill No: ${item.billNo} Credit එක සාර්ථකව Settle කරන ලදී!`,
      });
    } catch (err) {
      console.error("Error paying single credit:", err);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "Credit settle කිරීමේදී දෝෂයක් ඇති විය: " + err.message,
      });
    } finally {
      setSettlingId(null);
    }
  };

  // සියලුම Credit එකවර Settle කිරීම (සියලුම unpaid credit ඉවත් වේ)
  const handleSettleAllCredits = async () => {
    if (creditItems.length === 0) return;

    const totalAmt = creditItems.reduce(
      (sum, item) => sum + Number(item.creditAmount || 0),
      0
    );

    const ok = await showRoundConfirm({
      title: "සියලු Credit Settle කිරීම තහවුරු කරන්න",
      text: `Customer (${searchedId}) ගේ සියලුම Credit (Total: Rs. ${totalAmt.toFixed(
        2
      )}) එකවර Settle කරන්නද?`,
      confirmButtonText: "ඔව්, සියල්ල Settle කරන්න",
      cancelButtonText: "අවලංගු කරන්න",
    });
    if (!ok) return;

    setSettlingAll(true);
    try {
      const batch = writeBatch(db);
      creditItems.forEach((item) => {
        batch.delete(doc(db, "credits", item.id));
      });
      await batch.commit();
      setCreditItems([]);
      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: `Customer (${searchedId}) ගේ සියලුම Credit සාර්ථකව Settle කරන ලදී!`,
      });
    } catch (err) {
      console.error("Error settling all credits:", err);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "සියලු Credit settle කිරීමේදී දෝෂයක් ඇති විය: " + err.message,
      });
    } finally {
      setSettlingAll(false);
    }
  };

  const totalCreditPrice = creditItems.reduce(
    (sum, item) => sum + Number(item.creditAmount || 0),
    0
  );

  return (
    <div
      style={{
        padding: "24px",
        backgroundColor: "#f4f6f8",
        minHeight: "100vh",
        fontFamily: "sans-serif",
      }}
    >
      <h2 style={{ margin: "0 0 20px 0", fontSize: "26px", color: "#111" }}>
        Credit Book
      </h2>

      {/* Customer ID Search Bar */}
      <form
        onSubmit={handleSearchSubmit}
        style={{
          display: "flex",
          flexDirection: "column",
          maxWidth: "560px",
          marginBottom: "24px",
        }}
      >
        <label
          style={{
            fontWeight: "bold",
            marginBottom: "6px",
            fontSize: "14px",
            color: "#222",
          }}
        >
          Customer ID
        </label>
        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <input
            type="text"
            value={customerIdInput}
            onChange={(e) => setCustomerIdInput(e.target.value)}
            placeholder="Enter Customer ID or Phone Number..."
            style={{
              flex: 1,
              padding: "10px 12px",
              backgroundColor: "#d9d9d9",
              border: "2px solid #5c7cfa",
              borderRadius: "2px",
              fontSize: "15px",
              outline: "none",
            }}
          />
          <button
            type="submit"
            disabled={loading}
            style={{
              padding: "10px 26px",
              backgroundColor: "#00d646",
              color: "#000",
              border: "none",
              borderRadius: "2px",
              fontWeight: "bold",
              fontSize: "15px",
              cursor: "pointer",
            }}
          >
            {loading ? "Searching..." : "Search"}
          </button>
        </div>
      </form>

      {/* Results Area: Left = Bill Cards, Right = Total Credit Summary */}
      {searchedId && (
        <div
          style={{
            display: "flex",
            gap: "28px",
            alignItems: "flex-start",
            flexWrap: "wrap",
          }}
        >
          {/* Left Column: Individual Credit Bills */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "18px",
              flex: "1 1 360px",
              maxWidth: "440px",
            }}
          >
            {creditItems.length === 0 ? (
              <div
                style={{
                  backgroundColor: "#fff",
                  border: "1px solid #ccc",
                  padding: "20px",
                  borderRadius: "4px",
                  color: "#444",
                  fontWeight: "bold",
                }}
              >
                Customer ({searchedId}) සඳහා දැනට Credit කිසිවක් නැත.
              </div>
            ) : (
              creditItems.map((item) => (
                <div
                  key={item.id}
                  style={{
                    backgroundColor: "#d9d9d9",
                    border: "1px solid #b55a5a",
                    padding: "16px 20px",
                    borderRadius: "2px",
                  }}
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "110px 1fr",
                      rowGap: "8px",
                      fontSize: "16px",
                      fontWeight: "bold",
                      color: "#111",
                      marginBottom: "14px",
                    }}
                  >
                    <span>Bill No</span>
                    <span>{item.billNo}</span>

                    <span>Date</span>
                    <span>{item.date}</span>

                    <span>Credit Price</span>
                    <span>Rs {Number(item.creditAmount || 0).toFixed(0)}/=</span>
                  </div>

                  <button
                    type="button"
                    disabled={settlingId === item.id || settlingAll}
                    onClick={() => handlePaySingleCredit(item)}
                    style={{
                      padding: "9px 18px",
                      backgroundColor: "#00d646",
                      color: "#000",
                      border: "none",
                      borderRadius: "2px",
                      fontWeight: "bold",
                      fontSize: "14px",
                      cursor: "pointer",
                    }}
                  >
                    {settlingId === item.id ? "Paying..." : "Pay Credit"}
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Right Column: Total Credit Box */}
          <div
            style={{
              backgroundColor: "#d9d9d9",
              border: "1px solid #b55a5a",
              padding: "18px 26px",
              minWidth: "240px",
              textAlign: "center",
              borderRadius: "2px",
            }}
          >
            <div
              style={{
                fontSize: "17px",
                fontWeight: "bold",
                color: "#111",
                marginBottom: "12px",
              }}
            >
              Total Credit Price
            </div>

            <div
              style={{
                fontSize: "18px",
                fontWeight: "bold",
                color: "#111",
                marginBottom: "16px",
              }}
            >
              Rs {totalCreditPrice.toFixed(0)}/=
            </div>

            <button
              type="button"
              disabled={creditItems.length === 0 || settlingAll}
              onClick={handleSettleAllCredits}
              style={{
                padding: "9px 18px",
                backgroundColor:
                  creditItems.length === 0 ? "#88c999" : "#00d646",
                color: "#000",
                border: "none",
                borderRadius: "2px",
                fontWeight: "bold",
                fontSize: "14px",
                cursor: creditItems.length === 0 ? "not-allowed" : "pointer",
              }}
            >
              {settlingAll ? "Settling..." : "Settle Credit"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default CreditBook;