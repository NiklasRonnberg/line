"use strict";
(() => {
  const button = document.getElementById("liveButton");
  const status = document.getElementById("status");
  const canvas = document.getElementById("drawingCanvas");
  const projectName = document.getElementById("projectName");
  const preview = document.createElement("canvas");
  const previewContext = preview.getContext("2d", { alpha: false });
  let peer = null;
  let connection = null;
  let timer = null;
  let live = false;

  function hash(text) {
    let value = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      value ^= text.charCodeAt(index);
      value = Math.imul(value, 16777619);
    }
    return (value >>> 0).toString(36);
  }

  function projectRoot() {
    const path = location.pathname.replace(/\/master\/?(?:index\.html)?$/, "/").replace(/index\.html$/, "");
    return `${location.origin}${path}`;
  }

  function masterId() {
    return `draw-follow-master-${hash(projectRoot())}`;
  }

  function setStopped(message) {
    live = false;
    clearInterval(timer);
    timer = null;
    if (connection) connection.close();
    if (peer) peer.destroy();
    connection = null;
    peer = null;
    button.textContent = "Go live";
    button.classList.remove("active");
    status.textContent = message;
  }

  function sendFrame() {
    if (!live || !connection || !connection.open) return;
    const sourceWidth = canvas.width;
    const sourceHeight = canvas.height;
    const scale = Math.min(1, 960 / sourceWidth);
    preview.width = Math.max(1, Math.round(sourceWidth * scale));
    preview.height = Math.max(1, Math.round(sourceHeight * scale));
    previewContext.fillStyle = "#f2f0e8";
    previewContext.fillRect(0, 0, preview.width, preview.height);
    previewContext.drawImage(canvas, 0, 0, preview.width, preview.height);
    connection.send({
      type: "frame",
      name: projectName.value.trim() || "UNTITLED",
      image: preview.toDataURL("image/jpeg", 0.68),
      sentAt: Date.now()
    });
  }

  function start() {
    button.disabled = true;
    status.textContent = "CONNECTING TO MASTER...";
    peer = new Peer();
    peer.on("open", () => {
      connection = peer.connect(masterId(), { reliable: false, serialization: "json" });
      connection.on("open", () => {
        live = true;
        button.disabled = false;
        button.textContent = "Stop live";
        button.classList.add("active");
        status.textContent = "LIVE ON MASTER SCREEN.";
        sendFrame();
        timer = setInterval(sendFrame, 200);
      });
      connection.on("data", message => {
        if (message && message.type === "full") setStopped("MASTER IS FULL: 9 SCREENS ARE ALREADY LIVE.");
      });
      connection.on("close", () => setStopped("MASTER CONNECTION CLOSED."));
      connection.on("error", () => setStopped("COULD NOT CONNECT TO MASTER."));
    });
    peer.on("error", () => {
      button.disabled = false;
      setStopped("OPEN THE MASTER PAGE FIRST, THEN PRESS GO LIVE AGAIN.");
    });
  }

  button.addEventListener("click", () => {
    if (live || peer) setStopped("LIVE SHARING STOPPED.");
    else start();
  });
})();
