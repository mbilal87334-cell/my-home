import { useEffect, useState } from 'react';
import { Home } from 'lucide-react';
import { fetchProtectedBlob } from '../services/api';

export default function ProjectPhoto({ project, className = 'h-10 w-10 rounded-xl', iconClass = 'h-5 w-5' }) {
  const [blobUrl, setBlobUrl] = useState(null);

  useEffect(() => {
    let active = true;
    let createdUrl = null;
    setBlobUrl(null);

    if (!project?.id || !project?.project_image_key) {
      return () => {
        active = false;
      };
    }

    fetchProtectedBlob(`/projects/${project.id}/photo`)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
      })
      .catch(() => {
        if (active) setBlobUrl(null);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [project?.id, project?.project_image_key]);

  if (blobUrl) {
    return (
      <img
        src={blobUrl}
        alt={project?.project_name || 'House'}
        className={`object-cover shrink-0 bg-[#F5F5F7] ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex items-center justify-center shrink-0 bg-gradient-to-br from-[#1D1D1F] to-[#3A3A3C] text-white ${className}`}
    >
      <Home className={iconClass} />
    </div>
  );
}
