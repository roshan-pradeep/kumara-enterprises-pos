import { useState, useRef } from "react";
import { db } from "./firebase";
import { collection, addDoc } from "firebase/firestore";
import { useAuth } from "./AuthContext";
import { useNavigate } from "react-router-dom";

function BillPay() {
  const { isDarkMode, cashier } = useAuth();
  const navigate = useNavigate();
  const receiptRef = useRef();

  // Modal Visibility State
  const [showModal, setShowModal] = useState(false);

  // Form & Receipt States
  const [refNo, setRefNo] = useState("10003");
  const [date, setDate] = useState("2025-10-10 15:06");
  const [billType, setBillType] = useState("");
  const [accountNo, setAccountNo] = useState("");
  const [telephoneNo, setTelephoneNo] = useState("");
  const [customerName, setCustomerName] = useState("");
  
  const [billAmount, setBillAmount] = useState("");
  const [serviceFee, setServiceFee] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [balance, setBalance] = useState("");

  // මුළු එකතුව ස්වයංක්‍රීයව ගණනය කිරීම
  const handleAmountChange = (bAmt, sFee) => {
    const b = parseFloat(bAmt) || 0;
    const s = parseFloat(sFee) || 0;
    const total = b + s;
    setTotalAmount(total > 0 ? total.toFixed(2) : "");
    
    const paid = parseFloat(paidAmount) || 0;
    if (paid > 0) {
      setBalance((paid - total).toFixed(2));
    }
  };

  const handlePaidChange = (val) => {
    setPaidAmount(val);
    const paid = parseFloat(val) || 0;
    const total = parseFloat(totalAmount) || 0;
    setBalance((paid - total).toFixed(2));
  };

  // බිල්පත් විස්තර සෙවීම (Search Bill Details)
  const handleSearchBill = () => {
    alert(`Ref No: ${refNo} සඳහා දත්ත සොයමින් පවතී...`);
  };

  // මෝඩල් එකේ SAVE බොත්තම එබූ විට
  const handleSaveModalData = async () => {
    if (!billAmount || !billType) {
      alert("කරුණාකර බිල්පත් වර්ගය සහ මුදල ඇතුළත් කරන්න!");
      return;
    }

    // මුළු එකතුව ස්වයංක්‍රීයව සැකසීම
    const b = parseFloat(billAmount) || 0;
    const s = parseFloat(serviceFee) || 0;
    const total = (b + s).toFixed(2);
    setTotalAmount(total);

    try {
      // Firebase වෙත දත්ත සුරැකීම
      await addDoc(collection(db, "utility_bills"), {
        refNo,
        date,
        billType,
        accountNo,
        telephoneNo,
        customerName,
        billAmount: b,
        serviceFee: s,
        totalAmount: parseFloat(total),
        timestamp: new Date()
      });
      
      alert("බිල්පත් විස්තර සාර්ථකව එකතු කරන ලදී!");
      setShowModal(false); // මෝඩල් එක වසා දමයි
    } catch (error) {
      console.error("Error saving bill pay:", error);
      alert("දෝෂයක් ඇති විය!");
    }
  };

  // බිල්පත ප්‍රින්ට් කිරීම (Print)
  const handlePrint = () => {
    window.print();
  };

  // බිල්පත Clear කිරීම
  const handleClear = () => {
    setBillType("");
    setAccountNo("");
    setTelephoneNo("");
    setCustomerName("");
    setBillAmount("");
    setServiceFee("");
    setTotalAmount("");
    setPaidAmount("");
    setBalance("");
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#d5f5e3", color: "#000", fontFamily: "sans-serif", position: "relative" }}>
      
      {/* වම් පැත්තේ මුದ್ರණය වන රිසිට්පත (Receipt Preview) */}
      <div style={{ width: "400px", background: "#fff", padding: "20px", borderRight: "2px dashed #ccc", boxSizing: "border-box" }} ref={receiptRef}>
        <div style={{ textAlign: "center", marginBottom: "20px" }}>
          <h2 style={{ margin: "0 0 5px 0", fontSize: "22px", fontWeight: "bold" }}>THARINDU STORES</h2>
          <p style={{ margin: 0, fontSize: "12px" }}>Korakeena, Uragasmanhandiya.</p>
          <p style={{ margin: 0, fontSize: "12px" }}>0770291911</p>
        </div>

        <hr style={{ border: "none", borderTop: "1px dashed #000", margin: "10px 0" }} />
        
        <div style={{ fontSize: "13px", lineHeight: "1.8" }}>
          <div>යොමු අංකය / Ref No: <b>{refNo}</b></div>
          <div>දිනය / Date: <b>{date}</b></div>
          <div>බිල්පත් වර්ගය / Bill Type: <b>{billType}</b></div>
          <div>ගිණුම් අංකය / Account No: <b>{accountNo}</b></div>
          <div>දුරකථන අංකය / Telephone No: <b>{telephoneNo}</b></div>
          <div>පාරිභෝගිකයාගේ නම / Customer Name: <b>{customerName}</b></div>
        </div>

        <hr style={{ border: "none", borderTop: "1px dashed #000", margin: "15px 0" }} />

        <div style={{ fontSize: "13px", lineHeight: "1.8" }}>
          <div>බිල්පතෙහි සඳහන් මුදල: Rs. {billAmount || "0.00"}</div>
          <div>බිල්පතකට අයකරන මුදල: Rs. {serviceFee || "0.00"}</div>
          <div><b>මුළු එකතුව: Rs. {totalAmount || "0.00"}</b></div>
          <div>ගෙවූ මුදල: Rs. {paidAmount || "0.00"}</div>
          <div>ඉතිරි මුදල: Rs. {balance || "0.00"}</div>
        </div>
      </div>

      {/* දකුණු පැත්තේ පාලන පෝරමය (Control Panel & Inputs) */}
      <div style={{ flex: 1, padding: "30px", boxSizing: "box-sizing" }}>
        
        {/* ඉහළ බොත්තම් (PAY BILL & Search) */}
        <div style={{ display: "flex", gap: "15px", marginBottom: "30px" }}>
          <button 
            onClick={() => setShowModal(true)} // මෙතැනින් මෝඩල් එක ඕපන් කරයි
            style={{ padding: "12px 25px", background: "#2980b9", color: "#fff", border: "none", borderRadius: "6px", fontWeight: "bold", fontSize: "16px", cursor: "pointer" }}
          >
            PAY BILL
          </button>
          <button 
            onClick={handleSearchBill}
            style={{ padding: "12px 25px", background: "#e74c3c", color: "#fff", border: "none", borderRadius: "6px", fontWeight: "bold", fontSize: "16px", cursor: "pointer" }}
          >
            Search Bill Details
          </button>
        </div>

        {/* Input Fields */}
        <div style={{ display: "flex", flexDirection: "column", gap: "15px", maxWidth: "600px" }}>
          
          <div style={{ display: "flex", alignItems: "center", background: "#48c9b0", borderRadius: "6px", overflow: "hidden" }}>
            <span style={{ padding: "12px 15px", width: "220px", fontWeight: "bold", fontSize: "14px" }}>බිල්පතෙහි සඳහන් මුදල</span>
            <input 
              type="number" 
              value={billAmount} 
              onChange={(e) => { setBillAmount(e.target.value); handleAmountChange(e.target.value, serviceFee); }}
              style={{ flex: 1, padding: "12px", background: "#f1c40f", border: "none", outline: "none", fontSize: "16px", fontWeight: "bold" }} 
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", background: "#48c9b0", borderRadius: "6px", overflow: "hidden" }}>
            <span style={{ padding: "12px 15px", width: "220px", fontWeight: "bold", fontSize: "14px" }}>බිල්පතකට අයකරන මුදල</span>
            <input 
              type="number" 
              value={serviceFee} 
              onChange={(e) => { setServiceFee(e.target.value); handleAmountChange(billAmount, e.target.value); }}
              style={{ flex: 1, padding: "12px", background: "#f1c40f", border: "none", outline: "none", fontSize: "16px", fontWeight: "bold" }} 
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", background: "#48c9b0", borderRadius: "6px", overflow: "hidden" }}>
            <span style={{ padding: "12px 15px", width: "220px", fontWeight: "bold", fontSize: "14px" }}>මුළු එකතුව</span>
            <input 
              type="text" 
              readOnly 
              value={totalAmount} 
              style={{ flex: 1, padding: "12px", background: "#f1c40f", border: "none", outline: "none", fontSize: "16px", fontWeight: "bold" }} 
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", background: "#48c9b0", borderRadius: "6px", overflow: "hidden" }}>
            <span style={{ padding: "12px 15px", width: "220px", fontWeight: "bold", fontSize: "14px" }}>ගෙවූ මුදල</span>
            <input 
              type="number" 
              value={paidAmount} 
              onChange={(e) => handlePaidChange(e.target.value)}
              style={{ flex: 1, padding: "12px", background: "#f1c40f", border: "none", outline: "none", fontSize: "16px", fontWeight: "bold" }} 
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", background: "#48c9b0", borderRadius: "6px", overflow: "hidden" }}>
            <span style={{ padding: "12px 15px", width: "220px", fontWeight: "bold", fontSize: "14px" }}>ඉතිරි මුදල</span>
            <input 
              type="text" 
              readOnly 
              value={balance} 
              style={{ flex: 1, padding: "12px", background: "#f1c40f", border: "none", outline: "none", fontSize: "16px", fontWeight: "bold" }} 
            />
          </div>

        </div>

        {/* Print & Clear Buttons */}
        <div style={{ display: "flex", gap: "15px", marginTop: "30px" }}>
          <button 
            onClick={handlePrint}
            style={{ padding: "10px 30px", background: "#f1c40f", color: "#000", border: "2px solid #000", borderRadius: "6px", fontWeight: "bold", fontSize: "16px", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}
          >
            🖨️ PRINT
          </button>
          <button 
            onClick={handleClear}
            style={{ padding: "10px 30px", background: "#f1c40f", color: "#000", border: "2px solid #000", borderRadius: "6px", fontWeight: "bold", fontSize: "16px", cursor: "pointer" }}
          >
            CLEAR BILL
          </button>
        </div>

      </div>

      {/* PAY BILL ක්ලික් කළ විට මතුවන Modal Popup එක (202608113.jpg පින්තූරයේ හැඩයට) */}
      {showModal && (
        <div style={{
          position: "fixed", top: 0, left: 0, width: "100%", height: "100%",
          background: "rgba(0, 0, 0, 0.5)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000
        }}>
          <div style={{
            background: "#82efee", padding: "30px", borderRadius: "10px", width: "500px",
            boxShadow: "0px 4px 15px rgba(0,0,0,0.3)", position: "relative", border: "2px solid #fff"
          }}>
            <h2 style={{ textAlign: "center", color: "#000", marginBottom: "25px", fontSize: "24px" }}>Tharindu Stores</h2>
            
            {/* Modal Fields */}
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              
              <div style={{ display: "flex", alignItems: "center" }}>
                <span style={{ background: "#f1c40f", padding: "10px", width: "180px", fontWeight: "bold", border: "1px solid #ccc" }}>බිල්පත් වර්ගය</span>
                <select 
                  value={billType} 
                  onChange={(e) => setBillType(e.target.value)}
                  style={{ flex: 1, padding: "10px", border: "1px solid #ccc", background: "#fff", outline: "none" }}
                >
                  <option value="">තෝරන්න</option>
                  <option value="Electricity (CEB/LECO)">විදුලි බිල (Electricity)</option>
                  <option value="Water (NWSDB)">ජල බිල (Water)</option>
                  <option value="Dialog/Mobitel">දුරකථන බිල් (Dialog/Mobitel)</option>
                </select>
              </div>

              <div style={{ display: "flex", alignItems: "center" }}>
                <span style={{ background: "#f1c40f", padding: "10px", width: "180px", fontWeight: "bold", border: "1px solid #ccc" }}>ගිණුම් අංකය</span>
                <input 
                  type="text" 
                  value={accountNo} 
                  onChange={(e) => setAccountNo(e.target.value)}
                  style={{ flex: 1, padding: "10px", border: "1px solid #ccc", background: "#fff", outline: "none" }} 
                />
              </div>

              <div style={{ display: "flex", alignItems: "center" }}>
                <span style={{ background: "#f1c40f", padding: "10px", width: "180px", fontWeight: "bold", border: "1px solid #ccc" }}>දුරකථන අංකය</span>
                <input 
                  type="text" 
                  value={telephoneNo} 
                  onChange={(e) => setTelephoneNo(e.target.value)}
                  style={{ flex: 1, padding: "10px", border: "1px solid #ccc", background: "#fff", outline: "none" }} 
                />
              </div>

              <div style={{ display: "flex", alignItems: "center" }}>
                <span style={{ background: "#f1c40f", padding: "10px", width: "180px", fontWeight: "bold", border: "1px solid #ccc" }}>පාරිභෝගිකයාගේ නම</span>
                <input 
                  type="text" 
                  value={customerName} 
                  onChange={(e) => setCustomerName(e.target.value)}
                  style={{ flex: 1, padding: "10px", border: "1px solid #ccc", background: "#fff", outline: "none" }} 
                />
              </div>

              <div style={{ display: "flex", alignItems: "center" }}>
                <span style={{ background: "#f1c40f", padding: "10px", width: "180px", fontWeight: "bold", border: "1px solid #ccc" }}>බිල්පතෙහි සඳහන් මුදල</span>
                <input 
                  type="number" 
                  value={billAmount} 
                  onChange={(e) => setBillAmount(e.target.value)}
                  style={{ flex: 1, padding: "10px", border: "1px solid #ccc", background: "#fff", outline: "none" }} 
                />
              </div>

              <div style={{ display: "flex", alignItems: "center" }}>
                <span style={{ background: "#f1c40f", padding: "10px", width: "180px", fontWeight: "bold", border: "1px solid #ccc" }}>බිල්පතකට අය කිරීම</span>
                <input 
                  type="number" 
                  value={serviceFee} 
                  onChange={(e) => setServiceFee(e.target.value)}
                  style={{ flex: 1, padding: "10px", border: "1px solid #ccc", background: "#fff", outline: "none" }} 
                />
              </div>

            </div>

            {/* Modal Buttons (SAVE & EXIT) */}
            <div style={{ display: "flex", justifyContent: "center", gap: "20px", marginTop: "25px" }}>
              <button 
                onClick={handleSaveModalData}
                style={{ padding: "10px 30px", background: "#2980b9", color: "#fff", border: "none", borderRadius: "5px", fontWeight: "bold", fontSize: "16px", cursor: "pointer" }}
              >
                SAVE
              </button>
              <button 
                onClick={() => setShowModal(false)}
                style={{ padding: "10px 30px", background: "#e74c3c", color: "#fff", border: "none", borderRadius: "5px", fontWeight: "bold", fontSize: "16px", cursor: "pointer" }}
              >
                EXIT
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

export default BillPay;