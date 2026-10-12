import React, { useEffect, useState } from 'react';
import axios from 'axios';

interface AuthImageProps {
  photoId: string;
  alt?: string;
  className?: string;
  onClick?: () => void;
}

export const AuthImage: React.FC<AuthImageProps> = ({ photoId, alt = 'Arrivo', className, onClick }) => {
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchImage = async () => {
      try {
        const token = localStorage.getItem('access_token');
        const res = await axios.get(
          `${import.meta.env.VITE_API_URL || 'http://api.sail.local'}/api/finish-photos/${photoId}/image`,
          {
            responseType: 'blob',
            headers: { Authorization: `Bearer ${token}` }
          }
        );
        if (active) {
          const url = URL.createObjectURL(res.data);
          setImgSrc(url);
          setLoading(false);
        }
      } catch (err) {
        if (active) setLoading(false);
      }
    };

    fetchImage();
    return () => {
      active = false;
      if (imgSrc) URL.revokeObjectURL(imgSrc);
    };
  }, [photoId]);

  if (loading) {
    return <div className={`bg-slate-800 animate-pulse flex items-center justify-center text-xs text-slate-500 ${className}`}>Caricamento...</div>;
  }

  if (!imgSrc) {
    return <div className={`bg-slate-800 flex items-center justify-center text-xs text-red-400 ${className}`}>Errore foto</div>;
  }

  return <img src={imgSrc} alt={alt} className={className} onClick={onClick} />;
};