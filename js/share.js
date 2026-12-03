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
  let reconnectTimer = null;
  let liveRequested = false;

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

  function participantId() {
    return `draw-follow-participant-${crypto.randomUUID().replaceAll("-", "")}`;
  }

  function clearConnection() {
    clearInterval(timer);
    clearTimeout(reconnectTimer);
    timer = null;
    reconnectTimer = null;
    if (connection?.open) connection.close();
    connection = null;
    if (peer && !peer.destroyed) peer.destroy();
    peer = null;
  }

  function setStopped(message) {
    liveRequested = false;
    clearConnection();
    button.disabled = false;
    button.textContent = "Go live";
    button.classList.remove("active");
    status.textContent = message;
  }

  function sendFrame() {
    if (!liveRequested || !connection?.open) return;
    if (connection.bufferSize > 1) return;

    const scale = Math.min(1, 720 / canvas.width);
    preview.width = Math.max(1, Math.round(canvas.width * scale));
    preview.height = Math.max(1, Math.round(canvas.height * scale));
    previewContext.fillStyle = "#f2f0e8";
    previewContext.fillRect(0, 0, preview.width, preview.height);
    previewContext.drawImage(canvas, 0, 0, preview.width, preview.height);

    connection.send({
      type: "frame",
      name: projectName.value.trim() || "UNTITLED",
      image: preview.toDataURL("image/jpeg", 0.58),
      sentAt: Date.now()
    });
  }

  function reconnect() {
    if (!liveRequested || reconnectTimer) return;
    clearInterval(timer);
    timer = null;
    button.classList.remove("active");
    status.textContent = "MASTER CONNECTION LOST. RECONNECTING...";
    reconnectTimer = setTimeout(createPeer, 1500);
  }

  function connectToMaster() {
    connection = peer.connect(masterId(), {
      reliable: false,
      serialization: "binary",
      metadata: { participantId: peer.id }
    });

    connection.on("open", () => {
      button.disabled = false;
      button.textContent = "Stop live";
      button.classList.add("active");
      status.textContent = "LIVE ON MASTER SCREEN.";
      sendFrame();
      timer = setInterval(sendFrame, 350);
    });

    connection.on("data", message => {
      if (message?.type === "full") setStopped("MASTER IS FULL: 6 SCREENS ARE ALREADY LIVE.");
    });

    connection.on("close", reconnect);
    connection.on("error", reconnect);
  }

  function createPeer() {
    if (!liveRequested) return;
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
    if (connection?.open) connection.close();
    if (peer && !peer.destroyed) peer.destroy();
    connection = null;
    peer = new Peer(participantId());
    status.textContent = "CONNECTING TO MASTER...";
    peer.on("open", connectToMaster);
    peer.on("error", reconnect);
    peer.on("disconnected", reconnect);
  }

  function start() {
    liveRequested = true;
    button.disabled = true;
    button.textContent = "Stop live";
    createPeer();
  }

  button.addEventListener("click", () => {
    if (liveRequested) setStopped("LIVE SHARING STOPPED.");
    else start();
  });

  addEventListener("beforeunload", clearConnection);
})();
