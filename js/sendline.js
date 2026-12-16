"use strict";

window.XYTransport = (() => {
  const CHANNEL = 0;
  const X_MSB = 20;
  const X_LSB = 52;
  const Y_MSB = 21;
  const Y_LSB = 53;
  const MOUSE_NOTE = 60;

  let access = null;
  let output = null;
  let connecting = null;
  let onChange = null;

  function availableOutputs() {
    return access ? [...access.outputs.values()].filter(port => port.state === "connected") : [];
  }

  function chooseOutput() {
    const ports = availableOutputs();
    const previous = output;
    const stillAvailable = ports.find(port => port.id === previous?.id);
    const isMac = /Macintosh|Mac OS X/i.test(navigator.userAgent);

    output = stillAvailable ||
      (isMac ? ports.find(port => /IAC/i.test(port.name || "")) : null) ||
      ports[0] || null;

    if (previous?.id !== output?.id) {
      console.info(output ? `XY MIDI output: ${output.name}` : "XY MIDI output disconnected");
      if (onChange) onChange(output ? output.name : null);
    }
    return output;
  }

  async function connect() {
    if (!navigator.requestMIDIAccess) {
      throw new Error("Web MIDI is unavailable. Use Chrome or Edge over HTTPS or localhost.");
    }

    if (!access) {
      if (!connecting) {
        connecting = navigator.requestMIDIAccess({ sysex: false }).then(result => {
          access = result;
          access.addEventListener("statechange", chooseOutput);
          return result;
        }).finally(() => { connecting = null; });
      }
      await connecting;
    }

    const selected = chooseOutput();
    if (!selected) {
      throw new Error("No MIDI output found. Connect or enable a MIDI output (for example, loopMIDI on Windows or IAC on macOS).");
    }
    if (selected.connection !== "open") await selected.open();
    return selected.name;
  }

  function sendMessage(bytes) {
    if (!output || output.state !== "connected") return;
    try {
      output.send(bytes);
    } catch (error) {
      console.warn("MIDI send failed:", error);
      chooseOutput();
    }
  }

  function cc(number, value) {
    sendMessage([0xB0 | CHANNEL, number, Math.max(0, Math.min(127, value | 0))]);
  }

  function value14(value) {
    const n = Math.round(Math.max(0, Math.min(100, value)) / 100 * 16383);
    return { msb: (n >> 7) & 127, lsb: n & 127 };
  }

  function send(x, y) {
    const xv = value14(x);
    const yv = value14(y);
    cc(X_MSB, xv.msb);
    cc(X_LSB, xv.lsb);
    cc(Y_MSB, yv.msb);
    cc(Y_LSB, yv.lsb);
  }

  function selectLine(lineNumber) {
    if (!Number.isInteger(lineNumber) || lineNumber < 0 || lineNumber > 127) return;
    sendMessage([0xC0 | CHANNEL, lineNumber]);
  }

  function press() {
    sendMessage([0x90 | CHANNEL, MOUSE_NOTE, 127]);
  }

  function release() {
    sendMessage([0x80 | CHANNEL, MOUSE_NOTE, 0]);
  }

  function setChangeHandler(handler) {
    onChange = handler;
  }

  return { connect, send, selectLine, press, release, setChangeHandler };
})();
