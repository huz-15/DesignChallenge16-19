import React, { useEffect, useState, useRef, useCallback } from "react";
import { initializeApp } from "firebase/app";
import { getDatabase, ref, onValue, set } from "firebase/database";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import "./App.css";

// ── Firebase config ──────────────────────────────────────────────────────────
const firebaseConfig = {
  apiKey: "AIzaSyCklT8p8s6zezoY0Ey1HjDilwlGw3bEwjg",
  authDomain: "smart-env-monitoring-3128e.firebaseapp.com",
  databaseURL: "https://smart-env-monitoring-3128e-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "smart-env-monitoring-3128e",
  storageBucket: "smart-env-monitoring-3128e.firebasestorage.app",
  messagingSenderId: "1000075629431",
  appId: "1:1000075629431:web:fa8f1a43cd73fea6390772",
  measurementId: "G-LZGCS7NY7F"
};

const app = initializeApp(firebaseConfig);
const db  = getDatabase(app);

const MAX_POINTS = 20;

function pushPoint(arr, value) {
  const ts = new Date().toLocaleTimeString([], {
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  const next = [...arr, { t: ts, v: value }];
  return next.length > MAX_POINTS ? next.slice(next.length - MAX_POINTS) : next;
}

// ── Custom tooltip ────────────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload, label, unit }) => {
  if (active && payload && payload.length) {
    return (
      <div className="chart-tooltip">
        <p className="tooltip-time">{label}</p>
        <p className="tooltip-value">
          {payload[0].value}
          <span className="tooltip-unit"> {unit}</span>
        </p>
      </div>
    );
  }
  return null;
};

// ── Sensor Card ───────────────────────────────────────────────────────────────
function SensorCard({ label, value, unit, history, color, icon, threshold }) {
  const isAlert = threshold !== null && value !== null && value > threshold;

  return (
    <div className={`sensor-card${isAlert ? " alert" : ""}`} style={{ "--accent": color }}>
      <div className="card-header">
        <span className="card-icon">{icon}</span>
        <div className="card-meta">
          <h2 className="card-label">{label}</h2>
          {threshold !== null && (
            <span className={`threshold-badge${isAlert ? " over" : ""}`}>
              Max: {threshold}{unit}
            </span>
          )}
        </div>
      </div>

      <div className="card-value">
        <span className="value-number">{value ?? "–"}</span>
        <span className="value-unit">{unit}</span>
      </div>

      {isAlert && <div className="alert-banner">⚠ Threshold exceeded!</div>}

      <div className="chart-wrap">
        <ResponsiveContainer width="100%" height={120}>
          <LineChart data={history} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
            <XAxis dataKey="t" hide />
            <YAxis tick={{ fill: "rgba(255,255,255,0.35)", fontSize: 10 }} />
            <Tooltip content={<CustomTooltip unit={unit} />} />
            <Line
              type="monotone"
              dataKey="v"
              stroke={color}
              strokeWidth={2.5}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ── LED Control ───────────────────────────────────────────────────────────────
function LedControl({ ledState }) {
  const toggle = () =>
    set(ref(db, "Devices/device_01/controls/led"), ledState ? 0 : 1);

  return (
    <div className={`led-card${ledState ? " on" : " off"}`}>
      <div className="led-header">
        <span className="led-label">LED Control</span>
        <span className={`led-status-pill${ledState ? " on" : ""}`}>
          {ledState ? "ON" : "OFF"}
        </span>
      </div>
      <div className="led-orb-wrap" onClick={toggle} title="Click to toggle">
        <div className="led-orb">
          <div className="led-inner" />
          {ledState && <div className="led-glow" />}
        </div>
        <p className="led-hint">Click orb to toggle</p>
      </div>
      <button className={`led-btn${ledState ? " on" : ""}`} onClick={toggle}>
        {ledState ? "Turn OFF" : "Turn ON"}
      </button>
    </div>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────
export default function App() {
  const [temp, setTemp]         = useState(null);
  const [humidity, setHumidity] = useState(null);
  const [led, setLed]           = useState(0);
  const [thresholds, setThresholds] = useState({ max_temp: null, max_humidity: null });

  const tempHistory = useRef([]);
  const humHistory  = useRef([]);
  const [, forceRender] = useState(0);
  const bump = useCallback(() => forceRender((n) => n + 1), []);

  useEffect(() => {
    const unsubs = [];

    unsubs.push(
      onValue(ref(db, "Devices/device_01/sensors/temperature"), (snap) => {
        const v = snap.val() ?? 0;
        setTemp(v);
        tempHistory.current = pushPoint(tempHistory.current, v);
        bump();
      })
    );

    unsubs.push(
      onValue(ref(db, "Devices/device_01/sensors/humidity"), (snap) => {
        const v = snap.val() ?? 0;
        setHumidity(v);
        humHistory.current = pushPoint(humHistory.current, v);
        bump();
      })
    );

    unsubs.push(
      onValue(ref(db, "Devices/device_01/controls/led"), (snap) => setLed(snap.val() ?? 0))
    );

    unsubs.push(
      onValue(ref(db, "Devices/device_01/thresholds"), (snap) => {
        const d = snap.val() ?? {};
        setThresholds({ max_temp: d.max_temp ?? null, max_humidity: d.max_humidity ?? null });
      })
    );

    return () => unsubs.forEach((u) => u());
  }, [bump]);

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-left">
          <div className="live-dot" />
          <span className="header-title">IoT&nbsp;Monitor</span>
        </div>
        <span className="header-device">device_01 · live</span>
      </header>

      <main className="dashboard-grid">
        <LedControl ledState={!!led} />

        <SensorCard
          label="Temperature"
          value={temp}
          unit="°C"
          history={tempHistory.current}
          color="#ff6b6b"
          icon="🌡"
          threshold={thresholds.max_temp}
        />

        <SensorCard
          label="Humidity"
          value={humidity}
          unit="%"
          history={humHistory.current}
          color="#4ecdc4"
          icon="💧"
          threshold={thresholds.max_humidity}
        />
      </main>

      <footer className="app-footer">
        Firebase Realtime DB · {new Date().getFullYear()}
      </footer>
    </div>
  );
}
