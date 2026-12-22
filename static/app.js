
const $ = id => document.getElementById(id);

let port = null;
let reader = null;
let writer = null;
let reading = false;
let buffer = "";
let latest = null;
let events = [];

let readableClosed = null;
let connectInProgress = false;
let disconnectInProgress = false;

const titles = {
  dashboard: "Overview",
  camera: "AI Camera",
  objects: "Object Recognition",
  reader: "Text Reader",
  scene: "Scene Description",
  obstacles: "Obstacle Monitor",
  scan: "Directional Scan",
  sensors: "Sensor Data",
  history: "Alert History"
};

document.querySelectorAll(".side-nav button").forEach(b =>
  b.addEventListener("click", () => openTab(b.dataset.tab))
);

document.querySelectorAll("[data-open]").forEach(b =>
  b.addEventListener("click", () => openTab(b.dataset.open))
);

function openTab(id) {
  document.querySelectorAll(".side-nav button").forEach(x =>
    x.classList.toggle("active", x.dataset.tab === id)
  );

  document.querySelectorAll(".tab").forEach(x =>
    x.classList.toggle("show", x.id === id)
  );

  $("pageTitle").textContent = titles[id] || "Overview";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function dist(v) {
  return Number.isFinite(Number(v)) && Number(v) >= 0
    ? Number(v).toFixed(1) + " cm"
    : "No echo";
}

function event(msg, bad = false) {
  events.unshift({
    msg,
    bad,
    time: new Date().toLocaleTimeString()
  });

  events = events.slice(0, 70);
  renderEvents();
}

function renderEvents() {
  let recent = $("recent");
  if (!recent) return;

  recent.innerHTML = events.length ? "" : "No events yet.";

  events.forEach(e => {
    let d = document.createElement("p");
    d.textContent = e.time + " · " + e.msg;
    d.style.color = e.bad ? "#ff8799" : "#b9d9d0";
    recent.append(d);
  });
}

function say(s) {
  if (!("speechSynthesis" in window)) return;

  speechSynthesis.cancel();
  speechSynthesis.speak(new SpeechSynthesisUtterance(s));
}

function setText(id, value) {
  let el = $(id);
  if (el) el.textContent = value;
}

function update(d) {
  latest = d;

  let ready = d.servo_ready === true;
  let gas = Number(d.mq2);
  let smoke = !!d.smoke;
  let f = Number(d.front);
  let a = Number(d.angled);

  setText("front", dist(f));
  setText("angled", dist(a));
  setText("mq", gas);

  setText("front2", dist(f));
  setText("angled2", dist(a));
  setText("mq2", gas);

  setText("gas", gas);

  $("meter").style.width =
    Math.max(0, Math.min(100, gas / 500 * 100)) + "%";

  setText(
    "gasState",
    smoke ? "WARNING: smoke/gas threshold crossed" : "Normal"
  );

  $("gasState").style.color =
    smoke ? "#ff7187" : "#58e0a6";

  setText("servo", ready ? "Installed · active" : "Not installed");

  setText(
    "servoInfo",
    ready
      ? "Servo scan data received."
      : "Directional scanning awaits physical servo installation."
  );

  setText(
    "scanState",
    !ready
      ? "Directional scan unavailable — servo not installed."
      : d.scan_enabled
        ? "Scanning left, centre and right."
        : "Scan stopped · servo held at centre."
  );

  if ($("startScan"))
    $("startScan").disabled = !ready || !port || !!d.scan_enabled;

  if ($("stopScan"))
    $("stopScan").disabled = !ready || !port || !d.scan_enabled;

  for (let [key, val] of [
    ["left", d.left],
    ["center", d.center],
    ["right", d.right]
  ]) {
    let v = ready ? dist(Number(val)) : "—";
    setText(key, v);
    setText("s" + (key === "center" ? "c" : key[0]), v);
  }

  ["sls", "scs", "srs"].forEach(id =>
    setText(id, ready ? "Live measurement" : "Servo not installed")
  );

  let candidates = [];

  if (f >= 0) candidates.push({ name: "front", v: f });
  if (a >= 0) candidates.push({ name: "angled", v: a });

  if (ready) {
    for (let [name, v] of [
      ["left", Number(d.left)],
      ["centre", Number(d.center)],
      ["right", Number(d.right)]
    ]) {
      if (v >= 0) candidates.push({ name, v });
    }
  }

  candidates.sort((x, y) => x.v - y.v);

  let n = candidates[0];

  setText("closest", n ? n.v.toFixed(1) + " cm" : "—");

  setText(
    "direction",
    n ? "Direction: " + n.name : "No valid reading"
  );

  setText(
    "advice",
    n && n.v <= 20
      ? "Obstacle within 20 cm. Stop and proceed carefully."
      : n
        ? "Measured distance only; this does not guarantee a clear path."
        : "Waiting for valid distance readings."
  );

  let warn = !!d.warning || smoke;

  setText("system", warn ? "ALERT ACTIVE" : "SENSORS ACTIVE");
  setText("sys2", warn ? "ALERT ACTIVE" : "SENSORS ACTIVE");

  $("system").style.color =
    $("sys2").style.color = warn ? "#ff7187" : "#58e0a6";

  setText(
    "systemInfo",
    warn ? "A warning condition is active." : "Receiving Arduino sensor data."
  );

  setText(
    "sysInfo2",
    warn ? "A warning condition is active." : "Receiving Arduino sensor data."
  );

  setText("serial", "Connected · 9600 baud");
  setText("ser2", "Connected · 9600 baud");

  let rows = [
    ["Front ultrasonic", dist(f), f >= 0 ? "Measured" : "No echo"],
    ["Angled ultrasonic", dist(a), a >= 0 ? "Measured" : "No echo"],
    ["Servo left", ready ? dist(Number(d.left)) : "Unavailable", ready ? "Live" : "Servo absent"],
    ["Servo centre", ready ? dist(Number(d.center)) : "Unavailable", ready ? "Live" : "Servo absent"],
    ["Servo right", ready ? dist(Number(d.right)) : "Unavailable", ready ? "Live" : "Servo absent"],
    ["MQ-2", gas, smoke ? "Warning" : "Reading received"]
  ];

  $("rows").innerHTML = rows.map(r =>
    "<tr>" + r.map(x => "<td>" + x + "</td>").join("") + "</tr>"
  ).join("");

  if (smoke && !window.wasSmoke) {
    event("MQ-2 smoke/gas warning: " + gas, true);

    if ($("autovoice").checked)
      say("Warning. Smoke or gas detected.");
  }

  window.wasSmoke = smoke;

  let near = n && n.v <= 20;

  if (near && !window.wasNear) {
    event(
      "Close obstacle detected: " +
      n.name + " " + n.v.toFixed(1) + " centimetres",
      true
    );

    if ($("autovoice").checked)
      say("Obstacle detected " + n.name + ", " + n.v.toFixed(0) + " centimetres.");
  }

  window.wasNear = near;
}

async function connect() {
  if (connectInProgress || port) {
    alert("A serial connection is already open. Disconnect it first.");
    return;
  }

  if (!("serial" in navigator)) {
    alert("Web Serial needs desktop Chrome or Edge.");
    return;
  }

  connectInProgress = true;

  try {
    port = await navigator.serial.requestPort();

    await port.open({ baudRate: 9600 });

    writer = port.writable.getWriter();

    $("connect").disabled = true;
    $("disconnect").disabled = false;

    setText("conn", "● Arduino connected");
    event("Arduino connected by USB");

    reading = true;

    const dec = new TextDecoderStream();

    readableClosed = port.readable.pipeTo(dec.writable).catch(() => {});

    reader = dec.readable.getReader();

    while (reading) {
      const { value, done } = await reader.read();

      if (done) break;

      buffer += value;

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop();

      for (const line of lines) {
        if (!line.trim()) continue;

        let data;

        try {
          data = JSON.parse(line);
        } catch (e) {
          event("JSON parsing failed: " + e.message, true);
          continue;
        }

        try {
          update(data);
        } catch (e) {
          event("Dashboard update failed: " + e.message, true);
          console.error("Dashboard update error:", e, data);
        }
      }
    }

  } catch (e) {
    event("Serial connection error: " + e.message, true);

    alert(
      "Serial connection failed: " +
      e.message +
      ". Make sure no other app or browser tab is using the Arduino."
    );

  } finally {
    connectInProgress = false;

    if (!reading && port)
      await finishSerialClose();
    else if (!port)
      disconnectUI();
  }
}

async function finishSerialClose() {
  if (disconnectInProgress) return;

  disconnectInProgress = true;
  reading = false;

  if (reader) {
    try {
      await reader.cancel();
    } catch (e) {}

    try {
      reader.releaseLock();
    } catch (e) {}

    reader = null;
  }

  if (readableClosed) {
    try {
      await readableClosed;
    } catch (e) {}

    readableClosed = null;
  }

  if (writer) {
    try {
      writer.releaseLock();
    } catch (e) {}

    writer = null;
  }

  if (port) {
    const p = port;
    port = null;

    try {
      await p.close();
    } catch (e) {
      event("Port close warning: " + e.message, true);
    }
  }

  buffer = "";

  disconnectUI();
  disconnectInProgress = false;
}

async function disconnect() {
  reading = false;
  await finishSerialClose();
  event("Arduino disconnected");
}

function disconnectUI() {
  $("connect").disabled = false;
  $("disconnect").disabled = true;

  if ($("startScan")) $("startScan").disabled = true;
  if ($("stopScan")) $("stopScan").disabled = true;

  setText("conn", "● Arduino not connected");
  setText("serial", "Disconnected");
  setText("ser2", "Disconnected");
}

async function sendScanCommand(command) {
  if (!writer) {
    alert("Connect Arduino first.");
    return;
  }

  try {
    await writer.write(
      new TextEncoder().encode(command + "\n")
    );
  } catch (e) {
    alert("Could not send scan command: " + e.message);
  }
}

$("startScan").onclick = () => sendScanCommand("SCAN:START");
$("stopScan").onclick = () => sendScanCommand("SCAN:STOP");

$("connect").onclick = connect;
$("disconnect").onclick = disconnect;

$("speak").onclick = () => {
  if (!latest) return say("No sensor readings received yet.");

  say(
    "Front sensor " +
    dist(Number(latest.front)) +
    ". " +
    $("advice").textContent +
    ". MQ two reading " +
    latest.mq2 +
    ". " +
    (latest.smoke
      ? "Smoke or gas warning active."
      : "No smoke or gas warning.")
  );
};

$("stop").onclick = () => speechSynthesis.cancel();

$("clear").onclick = () => {
  events = [];
  renderEvents();
};

if (!window.isSecureContext || !("serial" in navigator)) {
  setText(
    "notice",
    "Use the latest Chrome or Edge on your laptop and open this page at http://localhost:5000. Do not double-click the HTML file."
  );
}
