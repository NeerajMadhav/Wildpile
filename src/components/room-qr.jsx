/**
 * QR codes for joining. Made in the browser, only when this opens.
 * The Wi-Fi password is typed, turned into a picture here, and never sent, saved or logged.
 */
import { useEffect, useState } from 'react';
import { wifiText } from '../client/wifi.js';
import { Sheet } from './sheet.jsx';
import { useToast } from './shell.jsx';

function QrPicture({ text, label }) {
  const [source, setSource] = useState(null);
  useEffect(() => {
    let isCurrent = true;
    import('qrcode').then((file) => (file.default ?? file).toDataURL(text, { margin: 2, width: 480, errorCorrectionLevel: 'M' })).then((url) => isCurrent && setSource(url));
    return () => (isCurrent = false);
  }, [text]);
  return source ? <img className="qr" src={source} alt={label} width={240} height={240} /> : <div className="qr" />;
}

/** On the host computer the page address is "localhost", which friends can't open, so ask for the real one. */
export function useJoinLink(code) {
  const [info, setInfo] = useState({ nearby: false });
  const [chosen, setChosen] = useState(null);
  useEffect(() => {
    const load = () => document.visibilityState === 'visible' && fetch('/api/host').then((r) => r.json()).then(setInfo).catch(() => {});
    load();
    const timer = setInterval(load, 15_000);
    return () => clearInterval(timer);
  }, []);
  const addresses = info.addresses ?? [];
  const address = addresses.find((a) => a.address === chosen) ?? addresses[0];
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const origin = isLocal && address ? `http://${address.address}:${info.port}` : location.origin;
  return { link: `${origin}/room?code=${code}`, origin, addresses, address, setChosen, nearby: info.nearby, isHost: Boolean(info.addresses), isUnreachable: isLocal && !address };
}

/** Everything a friend needs to get in. Shown in a panel on phones and right in the lobby on big screens. */
export function Invite({ code }) {
  const { link, origin, addresses, address, setChosen, nearby, isHost, isUnreachable } = useJoinLink(code);
  const [wifi, setWifi] = useState({ name: '', password: '' });
  const [showWifi, setShowWifi] = useState(false);
  const toast = useToast();

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Wildpile', text: `Join my table: ${code}`, url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast('Link copied');
      }
    } catch (error) {
      if (error.name !== 'AbortError') toast('Copy the address shown under the code');
    }
  };

  return (
    <>
      {isUnreachable ? <p className="error">No network found yet. Turn on your hotspot or join a Wi-Fi, and the code appears here. Hotspot already on? On a friend’s phone, open the details of that Wi-Fi: the address called “Gateway” or “Router”, followed by :{location.port}, opens the game.</p> : <QrPicture text={link} label={`QR code to join table ${code}`} />}
      <p className="center">{isUnreachable ? 'Table code: ' : <>Or open <strong>{origin.replace(/^https?:\/\//, '')}</strong><br />and enter </>}<strong className="code">{code}</strong></p>
      {!isUnreachable && <button type="button" className="button" onClick={share}>Share the link</button>}

      {isHost && addresses.length > 1 && (
        <label className="field">Network your friends are on
          <select value={address?.address} onChange={(event) => setChosen(event.target.value)}>
            {addresses.map((a) => <option key={a.address} value={a.address}>{a.name} ({a.address}){a.likely ? '' : ' - unlikely'}</option>)}
          </select>
        </label>
      )}
      {nearby && (
        <details open={showWifi} onToggle={(event) => setShowWifi(event.currentTarget.open)}>
          <summary>Make a QR code for the Wi-Fi too</summary>
          <div className="stack">
            <label className="field">Wi-Fi or hotspot name<input value={wifi.name} onChange={(e) => setWifi({ ...wifi, name: e.target.value })} autoComplete="off" /></label>
            <label className="field">Password<input value={wifi.password} onChange={(e) => setWifi({ ...wifi, password: e.target.value })} autoComplete="off" spellCheck={false} /><small>Stays on this screen. It is never sent or saved.</small></label>
            {wifi.name && <QrPicture text={wifiText(wifi.name, wifi.password)} label={`QR code to join the Wi-Fi ${wifi.name}`} />}
          </div>
        </details>
      )}
      {nearby && (
        <details>
          <summary>Can’t connect?</summary>
          <ul className="tips">
            <li>Be on the same Wi-Fi or hotspot as the host. If your phone says it has no internet, choose to stay connected.</li>
            <li>Turn mobile data off if the page doesn’t load.</li>
            <li>On the host’s Windows computer, allow Wildpile (Node.js) on <strong>private networks</strong> when the firewall asks.</li>
            <li>Guest and office Wi-Fi often keep devices apart. Use a phone’s hotspot instead.</li>
            <li>A hotspot only takes a few devices. For big groups, use a Wi-Fi router; it doesn’t need internet.</li>
            <li>Keep the host computer or phone plugged in and awake.</li>
          </ul>
        </details>
      )}
    </>
  );
}

export const InviteSheet = ({ code, onClose }) => <Sheet title="Invite friends" onClose={onClose}><Invite code={code} /></Sheet>;
