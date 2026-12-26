/** The text inside a Wi-Fi QR code, in the format phone cameras understand. Special characters need a backslash. */
const escape = (text) => text.replace(/([\\;,":])/g, '\\$1');

export const wifiText = (name, password) =>
  `WIFI:T:${password ? 'WPA' : 'nopass'};S:${escape(name)};${password ? `P:${escape(password)};` : ''};`;
