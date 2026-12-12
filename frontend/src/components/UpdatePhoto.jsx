import { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { fetchProtectedBlob } from '../services/api';

export default function UpdatePhoto({ update, className = 'h-48 w-full rounded-xl', alt }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    let active = true;
    let url = null;
    setSrc(null);

    if (!update?.id || !update?.photo_key) {
      return () => {
        active = false;
      };
    }

    fetchProtectedBlob(`/updates/${update.id}/photo`)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => {
        if (active) setSrc(null);
      });

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [update?.id, update?.photo_key]);

  if (!src) {
    return (
      <div className={`flex items-center justify-center bg-[#F5F5F7] text-[#86868B] ${className}`}>
        <ImageIcon className="h-6 w-6" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || update?.title || 'Construction Photo'}
      className={`object-cover bg-[#F5F5F7] ${className}`}
    />
  );
}
