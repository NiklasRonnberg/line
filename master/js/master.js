"use strict";
(() => {
  const screensElement = document.getElementById("screens");
  const status = document.getElementById("status");
  const slots = [];
  const connections = new Map();
  const MAX_SCREENS = 6;
  function hash(text) {
    let value = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      value ^= text.charCodeAt(index);
      value = Math.imul(value, 16777619);
    }
    return (value >>> 0).toString(36);
  }
  function projectRoot() {
    const path = location.pathname.replace(/\/master\/?(?:index\.html)?$/, "/");
    return `${location.origin}${path}`;
  }
  for (let index = 0; index < MAX_SCREENS; index += 1) {
    const element = document.createElement("section");
    const image = document.createElement("img");
    const number = document.createElement("div");
    const name = document.createElement("div");
    element.className = "screen empty";
    image.alt = "";
    image.addEventListener("error", () => {
      image.removeAttribute("src");
      name.textContent = "";
      element.classList.add("empty");
    });
    number.className = "screen-number";
    number.textContent = String(index + 1);
    name.className = "screen-name";
    element.append(image, number, name);
    screensElement.appendChild(element);
    slots.push({ element, image, name, connection: null });
  }
  function updateStatus() {
    status.textContent = `${connections.size} / ${MAX_SCREENS} LIVE`;
  }
  function release(connection) {
    const slotIndex = connections.get(connection);
    if (slotIndex === undefined) return;
    const slot = slots[slotIndex];
    connections.delete(connection);
    slot.connection = null;
    slot.image.removeAttribute("src");
    slot.name.textContent = "";
    slot.element.classList.add("empty");
    updateStatus();
  }
  const peerId = `draw-follow-master-${hash(projectRoot())}`;
  const peer = new Peer(peerId);
  peer.on("open", () => {
    updateStatus();
  });
  peer.on("connection", connection => {
    const slotIndex = slots.findIndex(slot => !slot.connection);
    if (slotIndex < 0) {
      connection.on("open", () => {
        connection.send({ type: "full" });
        connection.close();
      });
      return;
    }
    const slot = slots[slotIndex];
    slot.connection = connection;
    connections.set(connection, slotIndex);
    updateStatus();
    connection.on("data", message => {
      if (!message || message.type !== "frame" || typeof message.image !== "string") return;
      if (!message.image.trim()) {
        slot.image.removeAttribute("src");
        slot.name.textContent = "";
        slot.element.classList.add("empty");
        return;
      }
      slot.image.src = message.image;
      slot.name.textContent = message.name || "UNTITLED";
      slot.element.classList.remove("empty");
    });
    connection.on("close", () => release(connection));
    connection.on("error", error => {
      console.error("Participant connection error", error);
      release(connection);
    });
  });
  peer.on("disconnected", () => {
    status.textContent = "MASTER RECONNECTING";
    if (!peer.destroyed) peer.reconnect();
  });
  peer.on("error", error => {
    console.error(error);
    status.textContent = error.type === "unavailable-id" ? "MASTER ALREADY OPEN" : `MASTER ERROR: ${error.type || "UNKNOWN"}`;
  });
})();
