import React, { useState, useEffect } from "react";
import { db } from "./firebase";
import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  doc,
  updateDoc,
} from "firebase/firestore";
import { showRoundAlert } from "./alerts";

export default function ChequeManager() {
  const [chequesList, setChequesList] = useState([]);
  const [chequeNo, setChequeNo] = useState("");
  const [bankName, setBankName] = useState("HNB"); // මුලින්ම පෙන්වන බැංකුව
  const [amount, setAmount] = useState("");
  const [type, setType] = useState("RECEIVED");
  const [partyName, setPartyName] = useState("");
  const [dueDate, setDueDate] = useState("");

  // 1. ඩේටා Firebase එකෙන් dueDate එක අනුව පෙළගස්වා ලබා ගැනීම
  const fetchCheques = async () => {
    try {
      const q = query(collection(db, "cheques"), orderBy("dueDate", "asc"));
      const querySnapshot = await getDocs(q);
      const list = querySnapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      setChequesList(list);
    } catch (error) {
      console.error("Error fetching cheques: ", error);
    }
  };

  useEffect(() => {
    fetchCheques();
  }, []);

  // 2. අලුත් චෙක්පතක් Firebase එකට ඇතුළත් කිරීම (Submit)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!chequeNo || !bankName || !amount || !partyName || !dueDate) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර සියලුම විස්තර නිවැරදිව පුරවන්න!",
      });
      return;
    }

    try {
      await addDoc(collection(db, "cheques"), {
        chequeNo,
        bankName,
        amount: Number(amount),
        type,
        partyName,
        dueDate,
        status: "PENDING", // මුලින්ම චෙක්පත PENDING ලෙස හැදේ
        createdAt: new Date(),
      });

      // ෆෝම් එක හිස් කිරීම
      setChequeNo("");
      setBankName("HNB");
      setAmount("");
      setPartyName("");
      setDueDate("");
      fetchCheques();

      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: "චෙක්පත් විස්තර සාර්ථකව එකතු විය!",
      });
    } catch (error) {
      console.error("Error adding cheque: ", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "දෝෂයක් සිදු විය. කරුණාකර නැවත උත්සාහ කරන්න.",
      });
    }
  };

  // 3. චෙක්පතක ස්ටේටස් එක (Realized / Bounced) වෙනස් කිරීම
  const updateStatus = async (id, newStatus) => {
    try {
      const chequeRef = doc(db, "cheques", id);
      await updateDoc(chequeRef, { status: newStatus });
      fetchCheques();

      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: `චෙක්පතේ තත්ත්වය ${newStatus} ලෙස යාවත්කාලීන විය!`,
      });
    } catch (error) {
      console.error("Error updating status: ", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "තත්ත්වය යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය.",
      });
    }
  };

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
        චෙක්පත් කළමනාකරණය (Cheques Management)
      </h2>

      {/* චෙක්පත් ඇතුළත් කරන Form එක */}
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
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "15px",
          }}
        >
          <div>
            <label style={{ display: "block", marginBottom: "5px" }}>
              චෙක්පත් අංකය (Cheque No):
            </label>
            <input
              type="text"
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
              required
            />
          </div>
          <div>
            <label style={{ display: "block", marginBottom: "5px" }}>
              Bank Name (බැංකුවේ නම):
            </label>
            <select
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              style={{
                padding: "10px",
                background: "#333",
                color: "#fff",
                border: "1px solid #555",
                width: "100%",
                borderRadius: "4px",
              }}
            >
              <option value="HNB">HNB</option>
              <option value="NDB">NDB</option>
              <option value="BOC">BOC</option>
              <option value="Sampath Bank">Sampath Bank</option>
            </select>
          </div>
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
              මුදල (Amount Rs.):
            </label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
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
              වර්ගය (Type):
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              style={{
                padding: "10px",
                background: "#333",
                color: "#fff",
                border: "1px solid #555",
                width: "100%",
                borderRadius: "4px",
              }}
            >
              <option value="RECEIVED">ලැබුණු (Received from Customer)</option>
              <option value="ISSUED">දුන් (Issued to Supplier)</option>
            </select>
          </div>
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
              පාර්ශ්වයේ නම (Party Name):
            </label>
            <input
              type="text"
              placeholder="Customer හෝ Supplier නම"
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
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
              මාරු වන දිනය (Due Date):
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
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
          චෙක්පත ඇතුළත් කරන්න
        </button>
      </form>

      {/* චෙක්පත් පෙන්වන Table එක */}
      <h3 style={{ marginBottom: "15px" }}>චෙක්පත් ලැයිස්තුව</h3>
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
              <th>දිනය (Due Date)</th>
              <th>වර්ගය (Type)</th>
              <th>පාර්ශ්වය (Party)</th>
              <th>බැංකුව & අංකය</th>
              <th>මුදල (Rs.)</th>
              <th>තත්ත්වය (Status)</th>
              <th>ක්‍රියාමාර්ග (Actions)</th>
            </tr>
          </thead>
          <tbody>
            {chequesList.length > 0 ? (
              chequesList.map((item) => (
                <tr key={item.id}>
                  <td>{item.dueDate}</td>
                  <td>
                    <span
                      style={{
                        color: item.type === "RECEIVED" ? "#66ff66" : "#ffcc00",
                        fontWeight: "bold",
                      }}
                    >
                      {item.type}
                    </span>
                  </td>
                  <td>{item.partyName}</td>
                  <td>
                    {item.bankName} ({item.chequeNo})
                  </td>
                  <td>{item.amount?.toLocaleString()}</td>
                  <td>
                    <span
                      style={{
                        color:
                          item.status === "REALIZED"
                            ? "#66ff66"
                            : item.status === "BOUNCED"
                            ? "#ff4d4d"
                            : "#ffaa00",
                        fontWeight: "bold",
                      }}
                    >
                      {item.status}
                    </span>
                  </td>
                  <td>
                    {item.status === "PENDING" && (
                      <div
                        style={{
                          display: "flex",
                          gap: "5px",
                          justifyContent: "center",
                        }}
                      >
                        <button
                          onClick={() => updateStatus(item.id, "REALIZED")}
                          style={{
                            background: "#00aa55",
                            color: "#fff",
                            border: "none",
                            padding: "6px 10px",
                            cursor: "pointer",
                            fontSize: "0.8rem",
                            borderRadius: "4px",
                          }}
                        >
                          Realized
                        </button>
                        <button
                          onClick={() => updateStatus(item.id, "BOUNCED")}
                          style={{
                            background: "#cc0000",
                            color: "#fff",
                            border: "none",
                            padding: "6px 10px",
                            cursor: "pointer",
                            fontSize: "0.8rem",
                            borderRadius: "4px",
                          }}
                        >
                          Bounced
                        </button>
                      </div>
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
                  චෙක්පත් වාර්තා කිසිවක් නැත.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}