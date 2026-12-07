import React, { useState, useEffect } from "react";
import { db } from "./firebase";
import { collection, addDoc, getDocs, query, orderBy } from "firebase/firestore";
import { showRoundAlert } from "./alerts";

export default function Employees() {
  const [employeesList, setEmployeesList] = useState([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("Cashier");
  const [joinedDate, setJoinedDate] = useState("");

  // 1. Firebase එකෙන් සේවක ලැයිස්තුව ලබා ගැනීම
  const fetchEmployees = async () => {
    try {
      const q = query(
        collection(db, "employees"),
        orderBy("joinedDate", "desc")
      );
      const querySnapshot = await getDocs(q);
      const list = querySnapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      setEmployeesList(list);
    } catch (error) {
      console.error("Error fetching employees: ", error);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  // 2. අලුත් සේවකයෙකු ඇතුළත් කිරීම (Submit)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name || !phone || !role || !joinedDate) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර සියලුම විස්තර පුරවන්න!",
      });
      return;
    }

    try {
      await addDoc(collection(db, "employees"), {
        name,
        phone,
        role,
        joinedDate,
        createdAt: new Date(),
      });

      // ෆෝම් එක හිස් කිරීම
      setName("");
      setPhone("");
      setRole("Cashier");
      setJoinedDate("");
      fetchEmployees();

      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: "සේවකයා සාර්ථකව එකතු කරන ලදී!",
      });
    } catch (error) {
      console.error("Error adding employee: ", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "දෝෂයක් සිදු විය. කරුණාකර නැවත උත්සාහ කරන්න.",
      });
    }
  };

  return (
    /* මුළු කන්ටේනර් එකම මධ්‍යයට (Center) ගැනීමට සහ ලස්සනට පෙන්වීමට */
    <div
      style={{
        padding: "20px",
        maxWidth: "900px",
        margin: "40px auto",
        color: "#fff",
        background: "#121212",
        borderRadius: "8px",
        boxSizing: "border-box",
      }}
    >
      {/* පිටුවේ ප්‍රධාන මාතෘකාව */}
      <h2 style={{ textAlign: "center", marginBottom: "20px" }}>
        සේවක කළමනාකරණය (Employees Management)
      </h2>

      {/* සේවක තොරතුරු ඇතුළත් කරන Form එක */}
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
            <label>සේවකයාගේ නම:</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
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
            <label>දුරකථන අංකය:</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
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

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "15px",
          }}
        >
          <div>
            <label>තනතුර (Role):</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              style={{
                padding: "10px",
                background: "#333",
                color: "#fff",
                border: "1px solid #555",
                width: "100%",
                borderRadius: "4px",
              }}
            >
              <option value="Cashier">Cashier</option>
              <option value="Stock Keeper">Stock Keeper</option>
              <option value="Manager">Manager</option>
              <option value="Helper">Helper</option>
            </select>
          </div>
          <div>
            <label>වැඩට පටන්ගත් දිනය (Joined Date):</label>
            <input
              type="date"
              value={joinedDate}
              onChange={(e) => setJoinedDate(e.target.value)}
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
          සේවකයා ඇතුළත් කරන්න
        </button>
      </form>

      {/* සේවක ලැයිස්තු වගුව (Table) */}
      <h3 style={{ marginBottom: "15px" }}>සේවක ලැයිස්තුව</h3>
      <div style={{ overflowX: "auto" }}>
        <table
          border="1"
          cellPadding="10"
          style={{
            width: "100%",
            borderCollapse: "collapse",
            background: "#1a1a1a",
            color: "#fff",
            textAlign: "center",
          }}
        >
          <thead>
            <tr style={{ background: "#333" }}>
              <th>නම</th>
              <th>දුරකථන අංකය</th>
              <th>තනතුර</th>
              <th>පටන්ගත් දිනය</th>
            </tr>
          </thead>
          <tbody>
            {employeesList.length > 0 ? (
              employeesList.map((emp) => (
                <tr key={emp.id}>
                  <td>{emp.name}</td>
                  <td>{emp.phone}</td>
                  <td>{emp.role}</td>
                  <td>{emp.joinedDate}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan="4"
                  style={{ textAlign: "center", padding: "15px" }}
                >
                  සේවකයන් නැත.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}