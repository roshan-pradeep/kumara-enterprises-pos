import React, { useState, useEffect } from "react";
import { db } from "./firebase";
import { collection, addDoc, getDocs, query, where } from "firebase/firestore";
import { showRoundAlert } from "./alerts";

export default function Attendance() {
  const [employees, setEmployees] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState("");

  // 1. ඉහළ Form එක සඳහා වන දිනය (අද දවස)
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [status, setStatus] = useState("PRESENT");
  const [attendanceList, setAttendanceList] = useState([]);

  // 2. පහළින් ඇති Search/Filter කොටස සඳහා වෙනම දිනයක් සහ ඩේටා ලැයිස්තුවක් (පරණ වාර්තා බැලීමට)
  const [filterDate, setFilterDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [filteredAttendanceList, setFilteredAttendanceList] = useState([]);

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

  // ඉහළ Form එකට අදාළ දිනයේ පැමිණීම් ලබා ගැනීම
  const fetchAttendance = async () => {
    try {
      const q = query(collection(db, "attendance"), where("date", "==", date));
      const querySnapshot = await getDocs(q);
      const list = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setAttendanceList(list);
    } catch (error) {
      console.error("Error fetching attendance: ", error);
    }
  };

  useEffect(() => {
    if (date) fetchAttendance();
  }, [date]);

  // පහළින් ඇති Search කොටසට අදාළ දිනයේ පැමිණීම් වෙනම ලබා ගැනීම (පරණ වාර්තා බැලීමට)
  const fetchFilteredAttendance = async () => {
    try {
      const q = query(
        collection(db, "attendance"),
        where("date", "==", filterDate)
      );
      const querySnapshot = await getDocs(q);
      const list = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setFilteredAttendanceList(list);
    } catch (error) {
      console.error("Error fetching filtered attendance: ", error);
    }
  };

  useEffect(() => {
    if (filterDate) fetchFilteredAttendance();
  }, [filterDate]);

  // සේවක පැමිණීම Firebase එකට ඇතුළත් කිරීම (Submit)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEmployee || !date || !status) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර සියලුම විස්තර තෝරන්න!",
      });
      return;
    }

    try {
      await addDoc(collection(db, "attendance"), {
        employeeId: selectedEmployee,
        date,
        status,
        createdAt: new Date(),
      });

      fetchAttendance();
      fetchFilteredAttendance(); // සේව් කළ පසු පහළ ලැයිස්තුවත් යාවත්කාලීන වේ

      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: "පැමිණීම සාර්ථකව සටහන් විය!",
      });
    } catch (error) {
      console.error("Error adding attendance: ", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "දෝෂයක් සිදු විය. කරුණාකර නැවත උත්සාහ කරන්න.",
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
        පැමිණීම කළමනාකරණය (Attendance)
      </h2>

      {/* පැමිණීම සටහන් කරන Form එක */}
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
          <div>
            <label style={{ display: "block", marginBottom: "5px" }}>
              දිනය (Date):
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
        </div>

        <div>
          <label style={{ display: "block", marginBottom: "5px" }}>
            තත්ත්වය (Status):
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            style={{
              padding: "10px",
              background: "#333",
              color: "#fff",
              border: "1px solid #555",
              width: "100%",
              borderRadius: "4px",
            }}
          >
            <option value="PRESENT">PRESENT (පැමිණ ඇත)</option>
            <option value="ABSENT">ABSENT (පැමිණ නැත)</option>
          </select>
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
          පැමිණීම සටහන් කරන්න
        </button>
      </form>

      {/* 1. අදාළ දිනයේ පැමිණීම් පෙන්වන මුල් Table එක */}
      <h3 style={{ marginBottom: "15px" }}>{date} දින පැමිණීමේ වාර්තා</h3>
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
              <th>සේවකයාගේ නම (Employee Name)</th>
              <th>දිනය (Date)</th>
              <th>තත්ත්වය (Status)</th>
            </tr>
          </thead>
          <tbody>
            {attendanceList.length > 0 ? (
              attendanceList.map((att) => (
                <tr key={att.id}>
                  <td>{getEmployeeName(att.employeeId)}</td>
                  <td>{att.date}</td>
                  <td
                    style={{
                      color: att.status === "PRESENT" ? "#66ff66" : "#ff4d4d",
                      fontWeight: "bold",
                    }}
                  >
                    {att.status}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan="3"
                  style={{ textAlign: "center", padding: "15px" }}
                >
                  මෙම දිනයට වාර්තා නොමැත.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 2. පහළින් අලුතින් එකතු කළ කොටස: ඕනෑම දිනයක් තෝරා පරණ වාර්තා බැලීමේ පහසුකම (History / Filter View) */}
      <div
        style={{
          background: "#1e1e1e",
          padding: "20px",
          borderRadius: "8px",
          border: "1px solid #444",
        }}
      >
        <h3 style={{ marginBottom: "15px", color: "#ffaa00" }}>
          📅 දින අනුව පැමිණීම් වාර්තා සෙවීම (History Filter)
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
                <th>සේවකයාගේ නම (Employee Name)</th>
                <th>දිනය (Date)</th>
                <th>තත්ත්වය (Status)</th>
              </tr>
            </thead>
            <tbody>
              {filteredAttendanceList.length > 0 ? (
                filteredAttendanceList.map((att) => (
                  <tr key={att.id}>
                    <td>{getEmployeeName(att.employeeId)}</td>
                    <td>{att.date}</td>
                    <td
                      style={{
                        color: att.status === "PRESENT" ? "#66ff66" : "#ff4d4d",
                        fontWeight: "bold",
                      }}
                    >
                      {att.status}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="3"
                    style={{ textAlign: "center", padding: "15px" }}
                  >
                    {filterDate} දිනට වාර්තා කිසිවක් හමු නොවීය.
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