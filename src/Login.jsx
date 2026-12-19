import React, { useState } from "react";
import { useAuth } from "./AuthContext";
import { db } from "./firebase";
import { collection, getDocs, query, where } from "firebase/firestore";
import { showRoundAlert } from "./alerts";

export default function Login() {
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const { login } = useAuth();

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!userId.trim() || !password.trim()) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර User ID එක සහ Password එක ඇතුළත් කරන්න!",
      });
      return;
    }

    try {
      // 1. Firebase එකේ 'users' collection එකෙන් අදාළ ID එක සහ Password එක සොයයි
      const q = query(
        collection(db, "users"),
        where("id", "==", userId.trim()),
        where("password", "==", password.trim())
      );

      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        // යුසර් කෙනෙක් හමු වුණොත්, ඔහුගේ ඩේටා ලබා ගැනීම (Admin ද සාමාන්‍ය Cashier ද කියා බැලීමට)
        const userDoc = querySnapshot.docs[0].data();

        // ලොගින් ෆੰක්ෂන් එකට යුසර්ගේ විස්තර යැවීම
        login({
          id: userDoc.id,
          role: userDoc.role || "user", // Admin නම් 'admin', නැත්නම් 'user' ලෙස වැටේ
        });
      } else {
        await showRoundAlert({
          icon: "error",
          title: "ලොගින් අසාර්ථකයි",
          text: "වැරදි User ID එකක් හෝ Password එකක්! කරුණාකර නැවත උත්සාහ කරන්න.",
        });
      }
    } catch (error) {
      console.error("Login error:", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "ලොගින් වීමේදී දෝෂයක් ඇති විය.",
      });
    }
  };

  return (
    <div className="login-overlay">
      <div className="login-card">
        <h2>Kumara Enterprises - Login</h2>
        <form onSubmit={handleLogin}>
          <input
            type="text"
            placeholder="User ID (උදා: admin)"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button type="submit">LOGIN</button>
        </form>
      </div>
    </div>
  );
}