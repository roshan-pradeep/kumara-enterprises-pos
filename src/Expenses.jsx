import React, { useState, useEffect } from "react";
import { db } from "./firebase";
import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  where,
} from "firebase/firestore";
import { showRoundAlert } from "./alerts";

export default function Expenses() {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");

  // 1. ඉහළ Form එක සඳහා වන දිනය
  const [date, setDate] = useState("");
  const [expensesList, setExpensesList] = useState([]);

  // 2. පහළින් ඇති Search/Filter කොටස සඳහා වෙනම දිනයක් සහ ඩේටා ලැයිස්තුවක් (පරණ වියදම් සෙවීම සඳහා)
  const [filterDate, setFilterDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [filteredExpensesList, setFilteredExpensesList] = useState([]);

  // නිතර පාවිච්චි කරන වියදම් විස්තර ලැයිස්තුව (Dropdown 1 සඳහා)
  const commonTitles = [
    "Electricity Bill (කරන්ට් බිල්)",
    "Water Bill (වතුර බිල්)",
    "Salary (වැටුප්)",
    "Shop Rent (කඩ කුලී)",
    "Transport (ප්‍රවාහන වියදම්)",
    "Tea & Meals (තේ සහ කෑම)",
  ];

  // වියදම් කාණ්ඩ (Dropdown 2 සඳහා)
  const categories = [
    "Utilities",
    "Salary",
    "Rent",
    "Transport",
    "Maintenance",
    "Other",
  ];

  // 1. Firebase එකෙන් මෑතකදී කළ සියලුම වියදම් ලැයිස්තුව ලබා ගැනීම (ඉහළ Table එක සඳහා)
  const fetchExpenses = async () => {
    try {
      const q = query(collection(db, "expenses"), orderBy("date", "desc"));
      const querySnapshot = await getDocs(q);
      const list = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setExpensesList(list);
    } catch (error) {
      console.error("Error fetching expenses: ", error);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, []);

  // 2. පහළින් ඇති Search කොටසට අදාළ දිනයේ වියදම් වෙනම ලබා ගැනීම (පරණ වාර්තා බැලීමට)
  const fetchFilteredExpenses = async () => {
    try {
      const q = query(
        collection(db, "expenses"),
        where("date", "==", filterDate)
      );
      const querySnapshot = await getDocs(q);
      const list = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setFilteredExpensesList(list);
    } catch (error) {
      console.error("Error fetching filtered expenses: ", error);
    }
  };

  useEffect(() => {
    if (filterDate) fetchFilteredExpenses();
  }, [filterDate]);

  // 3. අලුත් වියදමක් ඇතුළත් කිරීම (Submit)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title || !amount || !category || !date) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර සියලුම විස්තර පුරවන්න!",
      });
      return;
    }

    try {
      await addDoc(collection(db, "expenses"), {
        title,
        amount: Number(amount),
        category,
        date,
        createdAt: new Date(),
      });

      // ෆෝම් එක හිස් කිරීම
      setTitle("");
      setAmount("");
      setCategory("");
      setDate("");

      // ලැයිස්තු දෙකම යාවත්කාලීන කිරීම
      fetchExpenses();
      fetchFilteredExpenses();

      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: "වියදම සාර්ථකව ඇතුළත් විය!",
      });
    } catch (error) {
      console.error("Error adding expense: ", error);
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
        වියදම් කළමනාකරණය (Expense Management)
      </h2>

      {/* වියදම් ඇතුළත් කරන Form එක */}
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
        {/* අංක 1: විස්තරය සඳහා Dropdown */}
        <div>
          <label style={{ display: "block", marginBottom: "5px" }}>
            වියදමේ විස්තරය:
          </label>
          <select
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{
              padding: "10px",
              background: "#333",
              color: "#fff",
              border: "1px solid #555",
              width: "100%",
              borderRadius: "4px",
            }}
            required
          >
            <option value="">-- විස්තරයක් තෝරන්න --</option>
            {commonTitles.map((item, index) => (
              <option key={index} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: "block", marginBottom: "5px" }}>
            මුදල (Rs.):
          </label>
          <input
            type="number"
            placeholder="Rs."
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

        {/* අංක 2: කාණ්ඩය සඳහා Dropdown */}
        <div>
          <label style={{ display: "block", marginBottom: "5px" }}>
            කාණ්ඩය (Category):
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            style={{
              padding: "10px",
              background: "#333",
              color: "#fff",
              border: "1px solid #555",
              width: "100%",
              borderRadius: "4px",
            }}
            required
          >
            <option value="">-- කාණ්ඩයක් තෝරන්න --</option>
            {categories.map((cat, index) => (
              <option key={index} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: "block", marginBottom: "5px" }}>දිනය:</label>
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
          වියදම ඇතුළත් කරන්න
        </button>
      </form>

      {/* 1. මෑතකදී කළ වියදම් ලැයිස්තු වගුව (Table) */}
      <h3 style={{ marginBottom: "15px" }}>මෑතකදී කළ වියදම්</h3>
      <div style={{ overflowX: "auto", marginBottom: "40px" }}>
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
              <th>දිනය</th>
              <th>විස්තරය</th>
              <th>කාණ්ඩය</th>
              <th>මුදල (Rs.)</th>
            </tr>
          </thead>
          <tbody>
            {expensesList.length > 0 ? (
              expensesList.map((exp) => (
                <tr key={exp.id}>
                  <td>{exp.date}</td>
                  <td>{exp.title}</td>
                  <td>{exp.category}</td>
                  <td>{exp.amount.toLocaleString()}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan="4"
                  style={{ textAlign: "center", padding: "15px" }}
                >
                  වියදම් කිසිවක් ඇතුළත් කර නැත.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 2. පහළින් අලුතින් එකතු කළ කොටස: ඕනෑම දිනයක් තෝරා පරණ වියදම් බැලීමේ පහසුකම (History / Filter View) */}
      <div
        style={{
          background: "#1e1e1e",
          padding: "20px",
          borderRadius: "8px",
          border: "1px solid #444",
        }}
      >
        <h3 style={{ marginBottom: "15px", color: "#ffaa00" }}>
          📅 දින අනුව වියදම් වාර්තා සෙවීම (History Filter)
        </h3>

        <div style={{ marginBottom: "20px" }}>
          <label style={{ display: "block", marginBottom: "5px" }}>
            බැලීමට අවශ්‍ය දිනය තෝරන්න (Select Date to View):
          </label>
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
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
                <th>දිනය</th>
                <th>විස්තරය</th>
                <th>කාණ්ඩය</th>
                <th>මුදල (Rs.)</th>
              </tr>
            </thead>
            <tbody>
              {filteredExpensesList.length > 0 ? (
                filteredExpensesList.map((exp) => (
                  <tr key={exp.id}>
                    <td>{exp.date}</td>
                    <td>{exp.title}</td>
                    <td>{exp.category}</td>
                    <td>{exp.amount.toLocaleString()}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="4"
                    style={{ textAlign: "center", padding: "15px" }}
                  >
                    {filterDate} දිනට වියදම් වාර්තා කිසිවක් හමු නොවීය.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}