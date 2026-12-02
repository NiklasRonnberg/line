"use strict";

window.XYTransport = (() => {
  const DEVICE_HINT = "IAC";
  const CHANNEL = 0;

  const X_MSB = 20;
  const X_LSB = 52;
  const Y_MSB = 21;
  const Y_LSB = 53;

  const MOUSE_NOTE = 60;

  let output = null;

  async function connect() {
    if (!navigator.requestMIDIAccess) {
      throw new Error("Web MIDI is unavailable. Use Chrome or Edge.");
    }

    const access = await navigator.requestMIDIAccess({ sysex: false });
    const outputs = [...access.outputs.values()];

    output =
      outputs.find(port =>
        port.name.toLowerCase().includes(DEVICE_HINT.toLowerCase())
      ) ||
      outputs[0] ||
      null;

    if (!output) {
      throw new Error("No MIDI output found. Enable the macOS IAC Driver.");
    }

    console.info(`XY MIDI output: ${output.name}`);
    return output.name;
  }

  function cc(number, value) {
    if (!output) return;

    output.send([
      0xB0 | CHANNEL,
      number,
      Math.max(0, Math.min(127, value | 0))
    ]);
  }

  function value14(value) {
    const n = Math.round(
      Math.max(0, Math.min(100, value)) / 100 * 16383
    );

    return {
      msb: (n >> 7) & 127,
      lsb: n & 127
    };
  }

  function send(x, y) {
    if (!output) return;

    const xv = value14(x);
    const yv = value14(y);

    cc(X_MSB, xv.msb);
    cc(X_LSB, xv.lsb);
    cc(Y_MSB, yv.msb);
    cc(Y_LSB, yv.lsb);
  }

  function selectLine(lineNumber) {
    if (!output || !Number.isInteger(lineNumber) || lineNumber < 0 || lineNumber > 127) return;

    output.send([0xC0 | CHANNEL, lineNumber]);
  }

  function press() {
    if (!output) return;

    output.send([
      0x90 | CHANNEL,
      MOUSE_NOTE,
      127
    ]);
  }

  function release() {
    if (!output) return;

    output.send([
      0x80 | CHANNEL,
      MOUSE_NOTE,
      0
    ]);
  }

  return {
    connect,
    send,
    selectLine,
    press,
    release
  };
})();
