import React, { useState, useEffect } from "react";
import { db } from "./firebase";
import { collection, addDoc, getDocs, query, orderBy } from "firebase/firestore";
import { showRoundAlert } from "./alerts";

export default function SupplierCredits() {
  const [creditsList, setCreditsList] = useState([]);
  const [supplierName, setSupplierName] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [paymentType, setPaymentType] = useState("Cash");
  const [chequeNo, setChequeNo] = useState("");
  const [chequeDate, setChequeDate] = useState("");
  const [date, setDate] = useState("");

  // 1. ඩේටා Firebase එකෙන් Fetch කරගැනීම
  const fetchCredits = async () => {
    try {
      const q = query(
        collection(db, "supplier_credits"),
        orderBy("date", "desc")
      );
      const querySnapshot = await getDocs(q);
      const list = querySnapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      setCreditsList(list);
    } catch (error) {
      console.error("Error fetching supplier credits: ", error);
    }
  };

  useEffect(() => {
    fetchCredits();
  }, []);

  // 2. ඩේටා ඇතුළත් කිරීම (Submit)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!supplierName || !totalAmount || !date) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර සපයන්නාගේ නම, මුළු මුදල සහ දිනය ඇතුළත් කරන්න!",
      });
      return;
    }

    const total = Number(totalAmount) || 0;
    const paid = Number(paidAmount) || 0;
    const balance = total - paid; // ඉතිරි ණය මුදල ස්වයංක්‍රීයව ගැණේ

    try {
      await addDoc(collection(db, "supplier_credits"), {
        supplierName,
        totalAmount: total,
        paidAmount: paid,
        balance,
        paymentType,
        chequeNo: paymentType === "Cheque" ? chequeNo : "",
        chequeDate: paymentType === "Cheque" ? chequeDate : "",
        date,
        createdAt: new Date(),
      });

      // ෆෝම් එක හිස් කිරීම
      setSupplierName("");
      setTotalAmount("");
      setPaidAmount("");
      setPaymentType("Cash");
      setChequeNo("");
      setChequeDate("");
      setDate("");
      fetchCredits();

      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: "සපයන්නාගේ ණය සහ ගෙවීම් විස්තර සාර්ථකව එකතු විය!",
      });
    } catch (error) {
      console.error("Error adding credit record: ", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "දෝෂයක් සිදු විය. කරුණාකර නැවත උත්සාහ කරන්න.",
      });
    }
  };

  // අද දිනය ලබා ගැනීම (YYYY-MM-DD හැඩතලයට)
  const todayDate = new Date().toISOString().split("T")[0];

  // අද දිනට බැංකුවෙන් මාරු වීමට නියමිත චෙක්පත් ෆිල්ටර් කිරීම
  const todayCheques = creditsList.filter(
    (item) => item.paymentType === "Cheque" && item.chequeDate === todayDate
  );

  return (
    /* මුළු කන්ටේනර් එකම මධ්‍යයට (Center) ගැනීමට සහ ලස්සනට පෙන්වීමට */
    <div
      style={{
        padding: "20px",
        maxWidth: "1000px",
        margin: "40px auto",
        color: "#fff",
        background: "#121212",
        borderRadius: "8px",
        boxSizing: "border-box",
      }}
    >
      {/* පිටුවේ ප්‍රධාන මාතෘකාව */}
      <h2 style={{ textAlign: "center", marginBottom: "20px" }}>
        සපයන්නන්ගේ ණය සහ චෙක්පත් කළමනාකරණය (Supplier Credits &amp; Cheques)
      </h2>

      {/* අද දිනට මාරු වීමට ඇති චෙක්පත් සඳහා Notification Box එක */}
      {todayCheques.length > 0 && (
        <div
          style={{
            background: "#ff3333",
            color: "#fff",
            padding: "15px",
            borderRadius: "8px",
            marginBottom: "20px",
            border: "2px solid #ff9999",
          }}
        >
          <h3 style={{ margin: "0 0 10px 0" }}>
            🚨 විශේෂ දැනුම්දීමයි: අද දිනට බැංකුවෙන් මාරු වීමට නියමිත චෙක්පත් ඇත!
          </h3>
          <ul style={{ margin: 0, paddingLeft: "20px" }}>
            {todayCheques.map((ch, idx) => (
              <li key={idx} style={{ marginBottom: "5px" }}>
                සපයන්නා: <b>{ch.supplierName}</b> | චෙක් අංකය:{" "}
                <b>{ch.chequeNo}</b> | මුදල: Rs.{" "}
                {ch.totalAmount?.toLocaleString()}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Form එක */}
      <form
        onSubmit={handleSubmit}
        style={{
          display: "grid",
          gap: "15px",
          marginBottom: "30px",
          background: "#1e1e1e",
          padding: "20px",
          borderRadius: "8px",
        }}
      >
        <div>
          <label style={{ display: "block", marginBottom: "5px" }}>
            සපයන්නාගේ නම (Supplier Name):
          </label>
          <input
            type="text"
            placeholder="උදා: Acme Distributors"
            value={supplierName}
            onChange={(e) => setSupplierName(e.target.value)}
            style={{
              padding: "10px",
              background: "#333",
              color: "#fff",
              border: "1px solid #555",
              width: "100%",
              borderRadius: "4px",
            }}
            required
          />
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "15px",
          }}
        >
          <div>
            <label style={{ display: "block", marginBottom: "5px" }}>
              මුළු බිල් මුදල (Total Amount Rs.):
            </label>
            <input
              type="number"
              placeholder="0"
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
              style={{
                padding: "10px",
                background: "#333",
                color: "#fff",
                border: "1px solid #555",
                width: "100%",
                borderRadius: "4px",
              }}
              required
            />
          </div>
          <div>
            <label style={{ display: "block", marginBottom: "5px" }}>
              ගෙවූ මුදල (Paid Amount Rs.):
            </label>
            <input
              type="number"
              placeholder="0"
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
              style={{
                padding: "10px",
                background: "#333",
                color: "#fff",
                border: "1px solid #555",
                width: "100%",
                borderRadius: "4px",
              }}
            />
          </div>
        </div>

        <div>
          <label style={{ display: "block", marginBottom: "5px" }}>
            ගෙවූ ක්‍රමය (Payment Type):
          </label>
          <select
            value={paymentType}
            onChange={(e) => setPaymentType(e.target.value)}
            style={{
              padding: "10px",
              background: "#333",
              color: "#fff",
              border: "1px solid #555",
              width: "100%",
              borderRadius: "4px",
            }}
          >
            <option value="Cash">මුදලින් (Cash)</option>
            <option value="Cheque">චෙක්පතින් (Cheque)</option>
          </select>
        </div>

        {/* paymentType එක Cheque නම් පමණක් චෙක් අංකය සහ දිනය පෙන්වයි */}
        {paymentType === "Cheque" && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "15px",
              background: "#252525",
              padding: "15px",
              borderRadius: "5px",
            }}
          >
            <div>
              <label style={{ display: "block", marginBottom: "5px" }}>
                චෙක් අංකය (Cheque No):
              </label>
              <input
                type="text"
                placeholder="උදා: CHQ-123456"
                value={chequeNo}
                onChange={(e) => setChequeNo(e.target.value)}
                style={{
                  padding: "10px",
                  background: "#333",
                  color: "#fff",
                  border: "1px solid #555",
                  width: "100%",
                  borderRadius: "4px",
                }}
              />
            </div>
            <div>
              <label style={{ display: "block", marginBottom: "5px" }}>
                චෙක්පතේ දිනය (Cheque Date):
              </label>
              <input
                type="date"
                value={chequeDate}
                onChange={(e) => setChequeDate(e.target.value)}
                style={{
                  padding: "10px",
                  background: "#333",
                  color: "#fff",
                  border: "1px solid #555",
                  width: "100%",
                  borderRadius: "4px",
                }}
              />
            </div>
          </div>
        )}

        <div>
          <label style={{ display: "block", marginBottom: "5px" }}>
            බිල්පතේ දිනය (Bill Date):
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            style={{
              padding: "10px",
              background: "#333",
              color: "#fff",
              border: "1px solid #555",
              width: "100%",
              borderRadius: "4px",
            }}
            required
          />
        </div>

        <button
          type="submit"
          style={{
            background: "#00cc66",
            color: "white",
            padding: "12px",
            border: "none",
            cursor: "pointer",
            fontWeight: "bold",
            marginTop: "10px",
            borderRadius: "4px",
          }}
        >
          ණය / ගෙවීම් විස්තර ඇතුළත් කරන්න
        </button>
      </form>

      {/* Table එක */}
      <h3 style={{ marginBottom: "15px" }}>
        සපයන්නන්ගේ ණය සහ චෙක්පත් වාර්තා
      </h3>
      <div style={{ overflowX: "auto" }}>
        <table
          border="1"
          cellPadding="10"
          style={{
            width: "100%",
            borderCollapse: "collapse",
            background: "#1a1a1a",
            color: "#fff",
            fontSize: "0.9rem",
            textAlign: "center",
          }}
        >
          <thead>
            <tr style={{ background: "#333" }}>
              <th>දිනය</th>
              <th>සපයන්නා</th>
              <th>මුළු මුදල (Rs.)</th>
              <th>ගෙවූ මුදල (Rs.)</th>
              <th>ඉතිරි ණය (Rs.)</th>
              <th>ක්‍රමය</th>
              <th>චෙක් විස්තර</th>
            </tr>
          </thead>
          <tbody>
            {creditsList.length > 0 ? (
              creditsList.map((item) => (
                <tr key={item.id}>
                  <td>{item.date}</td>
                  <td>{item.supplierName}</td>
                  <td>{item.totalAmount?.toLocaleString()}</td>
                  <td>{item.paidAmount?.toLocaleString()}</td>
                  <td
                    style={{
                      color: item.balance > 0 ? "#ff6666" : "#66ff66",
                      fontWeight: "bold",
                    }}
                  >
                    {item.balance?.toLocaleString()}
                  </td>
                  <td>{item.paymentType}</td>
                  <td>
                    {item.paymentType === "Cheque" ? (
                      <span style={{ color: "#ffcc00" }}>
                        {item.chequeNo} ({item.chequeDate})
                      </span>
                    ) : (
                      "-"
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan="7"
                  style={{ textAlign: "center", padding: "15px" }}
                >
                  වාර්තා කිසිවක් ඇතුළත් කර නැත.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}