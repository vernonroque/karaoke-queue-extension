import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { guestUrl } from './api';

export function JoinCode({ code }: { code: string }) {
  const [image, setImage] = useState('');
  const url = guestUrl(code);
  useEffect(() => {
    void QRCode.toDataURL(url, { width: 640, margin: 2 }).then(setImage);
  }, [url]);

  return (
    <div className="join-code">
      {image && <img src={image} alt={`QR code to join at ${url}`} />}
      <p>
        Room code <strong>{code}</strong>
      </p>
    </div>
  );
}
