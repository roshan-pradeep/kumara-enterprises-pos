import React, { useState, useEffect } from "react";
import { db } from "./firebase";
import {
  collection,
  addDoc,
  getDocs,
  query,
  doc,
  updateDoc,
  orderBy,
  where,
} from "firebase/firestore";
import { showRoundAlert } from "./alerts";

export default function Leaves() {
  const [employees, setEmployees] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");

  // 1. ඉහළ Table එක සඳහා වන මුල් නිවාඩු ලැයිස්තුව
  const [leavesList, setLeavesList] = useState([]);

  // 2. පහළින් ඇති Search/Filter කොටස සඳහා වෙනම දිනයක් සහ ඩේටා ලැයිස්තුවක් (පරණ නිවාඩු සෙවීම සඳහා)
  const [filterDate, setFilterDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [filteredLeavesList, setFilteredLeavesList] = useState([]);

  // සේවක ලැයිස්තුව Firebase එකෙන් ලබා ගැනීම
  useEffect(() => {
    const fetchEmployees = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, "employees"));
        const list = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setEmployees(list);
        if (list.length > 0) setSelectedEmployee(list[0].id);
      } catch (error) {
        console.error("Error fetching employees: ", error);
      }
    };
    fetchEmployees();
  }, []);

  // මෑතකදී කළ සියලුම නිවාඩු ඉල්ලීම් ලබා ගැනීම (ඉහළ Table එක සඳහා)
  const fetchLeaves = async () => {
    try {
      const q = query(collection(db, "leaves"), orderBy("startDate", "desc"));
      const querySnapshot = await getDocs(q);
      const list = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setLeavesList(list);
    } catch (error) {
      console.error("Error fetching leaves: ", error);
    }
  };

  useEffect(() => {
    fetchLeaves();
  }, []);

  // පහළින් ඇති Search කොටසට අදාළ දිනයේ නිවාඩු ලබා ගැනීම
  const fetchFilteredLeaves = async () => {
    try {
      const q = query(
        collection(db, "leaves"),
        where("startDate", "==", filterDate)
      );
      const querySnapshot = await getDocs(q);
      const list = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setFilteredLeavesList(list);
    } catch (error) {
      console.error("Error fetching filtered leaves: ", error);
    }
  };

  useEffect(() => {
    if (filterDate) fetchFilteredLeaves();
  }, [filterDate]);

  // අලුත් නිවාඩු ඉල්ලීමක් Firebase එකට ඇතුළත් කිරීම (Submit)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEmployee || !startDate || !endDate || !reason) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර සියලුම විස්තර නිවැරදිව පුරවන්න!",
      });
      return;
    }

    try {
      await addDoc(collection(db, "leaves"), {
        employeeId: selectedEmployee,
        startDate,
        endDate,
        reason,
        status: "PENDING", // මුලින්ම නිවාඩු ඉල්ලීම PENDING ලෙස හැදේ
        createdAt: new Date(),
      });

      // ෆෝම් එක හිස් කිරීම
      setStartDate("");
      setEndDate("");
      setReason("");

      // ලැයිස්තු දෙකම යාවත්කාලීන කිරීම
      fetchLeaves();
      fetchFilteredLeaves();

      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: "නිවාඩු ඉල්ලීම සාර්ථකව යොමු විය!",
      });
    } catch (error) {
      console.error("Error adding leave: ", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "දෝෂයක් සිදු විය. කරුණාකර නැවත උත්සාහ කරන්න.",
      });
    }
  };

  // නිවාඩු ඉල්ලීමේ තත්ත්වය (Approved / Rejected) වෙනස් කිරීම
  const updateLeaveStatus = async (id, newStatus) => {
    try {
      const leaveRef = doc(db, "leaves", id);
      await updateDoc(leaveRef, { status: newStatus });

      // ලැයිස්තු දෙකම යාවත්කාලීන කිරීම
      fetchLeaves();
      fetchFilteredLeaves();

      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: `නිවාඩු ඉල්ලීම ${newStatus} ලෙස යාවත්කාලීන විය!`,
      });
    } catch (error) {
      console.error("Error updating leave status: ", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "තත්ත්වය යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය.",
      });
    }
  };

  // සේවක ID එක මඟින් නම සොයා ගැනීම සඳහා හෙල්පර් ෆන්ක්ෂන් එකක්
  const getEmployeeName = (empId) => {
    const emp = employees.find((e) => e.id === empId);
    return emp ? emp.name : "Unknown";
  };

  return (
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
        නිවාඩු කළමනාකරණය (Leaves Management)
      </h2>

      {/* නිවාඩු ඉල්ලුම්පත්‍රය (Form එක) */}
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
            සේවකයා (Employee):
          </label>
          <select
            value={selectedEmployee}
            onChange={(e) => setSelectedEmployee(e.target.value)}
            style={{
              padding: "10px",
              background: "#333",
              color: "#fff",
              border: "1px solid #555",
              width: "100%",
              borderRadius: "4px",
            }}
          >
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.role})
              </option>
            ))}
          </select>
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
              පටන් ගන්නා දිනය (Start Date):
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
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
              අවසන් වන දිනය (End Date):
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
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

        <div>
          <label style={{ display: "block", marginBottom: "5px" }}>
            හේතුව (Reason):
          </label>
          <input
            type="text"
            placeholder="නිවාඩු ගැනීමට හේතුව සඳහන් කරන්න"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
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
          නිවාඩු ඉල්ලීම යොමු කරන්න
        </button>
      </form>

      {/* 1. මුල් නිවාඩු ඉල්ලීම් පෙන්වන Table එක */}
      <h3 style={{ marginBottom: "15px" }}>නිවාඩු ඉල්ලීම් ලැයිස්තුව</h3>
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
            fontSize: "0.9rem",
          }}
        >
          <thead>
            <tr style={{ background: "#333" }}>
              <th>සේවකයා (Employee)</th>
              <th>කාලය (Duration)</th>
              <th>හේතුව (Reason)</th>
              <th>තත්ත්වය (Status)</th>
              <th>ක්‍රියාමාර්ග (Actions)</th>
            </tr>
          </thead>
          <tbody>
            {leavesList.length > 0 ? (
              leavesList.map((leave) => (
                <tr key={leave.id}>
                  <td>{getEmployeeName(leave.employeeId)}</td>
                  <td>
                    {leave.startDate} සිට {leave.endDate} දක්වා
                  </td>
                  <td>{leave.reason}</td>
                  <td
                    style={{
                      color:
                        leave.status === "APPROVED"
                          ? "#66ff66"
                          : leave.status === "REJECTED"
                          ? "#ff4d4d"
                          : "#ffaa00",
                      fontWeight: "bold",
                    }}
                  >
                    {leave.status}
                  </td>
                  <td>
                    {leave.status === "PENDING" && (
                      <div
                        style={{
                          display: "flex",
                          gap: "5px",
                          justifyContent: "center",
                        }}
                      >
                        <button
                          onClick={() => updateLeaveStatus(leave.id, "APPROVED")}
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
                          Approve
                        </button>
                        <button
                          onClick={() => updateLeaveStatus(leave.id, "REJECTED")}
                          style={{
                            background: "#cc0000",
                            color: "#fff",
                            border: "1px solid #555",
                            padding: "6px 10px",
                            cursor: "pointer",
                            fontSize: "0.8rem",
                            borderRadius: "4px",
                          }}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan="5"
                  style={{ textAlign: "center", padding: "15px" }}
                >
                  නිවාඩු ඉල්ලීම් නොමැත.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 2. පහළින් අලුතින් එකතු කළ කොටස: ඕනෑම දිනයක් තෝරා පරණ නිවාඩු වාර්තා බැලීමේ පහසුකම (History / Filter View) */}
      <div
        style={{
          background: "#1e1e1e",
          padding: "20px",
          borderRadius: "8px",
          border: "1px solid #444",
        }}
      >
        <h3 style={{ marginBottom: "15px", color: "#ffaa00" }}>
          📅 දින අනුව නිවාඩු වාර්තා සෙවීම (History Filter)
        </h3>

        <div style={{ marginBottom: "20px" }}>
          <label style={{ display: "block", marginBottom: "5px" }}>
            බැලීමට අවශ්‍ය ආරම්භක දිනය තෝරන්න (Select Start Date):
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
              fontSize: "0.9rem",
            }}
          >
            <thead>
              <tr style={{ background: "#333" }}>
                <th>සේවකයා (Employee)</th>
                <th>කාලය (Duration)</th>
                <th>හේතුව (Reason)</th>
                <th>තත්ත්වය (Status)</th>
                <th>ක්‍රියාමාර්ග (Actions)</th>
              </tr>
            </thead>
            <tbody>
              {filteredLeavesList.length > 0 ? (
                filteredLeavesList.map((leave) => (
                  <tr key={leave.id}>
                    <td>{getEmployeeName(leave.employeeId)}</td>
                    <td>
                      {leave.startDate} සිට {leave.endDate} දක්වා
                    </td>
                    <td>{leave.reason}</td>
                    <td
                      style={{
                        color:
                          leave.status === "APPROVED"
                            ? "#66ff66"
                            : leave.status === "REJECTED"
                            ? "#ff4d4d"
                            : "#ffaa00",
                        fontWeight: "bold",
                      }}
                    >
                      {leave.status}
                    </td>
                    <td>
                      {leave.status === "PENDING" && (
                        <div
                          style={{
                            display: "flex",
                            gap: "5px",
                            justifyContent: "center",
                          }}
                        >
                          <button
                            onClick={() =>
                              updateLeaveStatus(leave.id, "APPROVED")
                            }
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
                            Approve
                          </button>
                          <button
                            onClick={() =>
                              updateLeaveStatus(leave.id, "REJECTED")
                            }
                            style={{
                              background: "#cc0000",
                              color: "#fff",
                              border: "1px solid #555",
                              padding: "6px 10px",
                              cursor: "pointer",
                              fontSize: "0.8rem",
                              borderRadius: "4px",
                            }}
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="5"
                    style={{ textAlign: "center", padding: "15px" }}
                  >
                    {filterDate} දිනට අදාළ නිවාඩු වාර්තා කිසිවක් හමු නොවීය.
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