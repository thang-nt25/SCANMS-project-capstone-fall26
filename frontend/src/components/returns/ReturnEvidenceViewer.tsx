import { useState } from 'react';
import { ExternalLink, ImageIcon, Video } from 'lucide-react';

type Props = { images: string[]; videoUrl?: string | null; shopFiles: string[] };

export function ReturnEvidenceViewer({ images, videoUrl, shopFiles }: Props) {
  const customer = new Set([...images, ...(videoUrl ? [videoUrl] : [])]);
  const shop = new Set(shopFiles);
  const filesByType = { images: [] as string[], videos: [] as string[] };
  for (const file of new Set([...customer, ...shop])) {
    const isVideo = file === videoUrl || /\.(mp4|webm|mov|m4v)(?:[?#]|$)|\/video\/upload\//i.test(file);
    if (file) filesByType[isVideo ? 'videos' : 'images'].push(file);
  }
  const [video, setVideo] = useState(false);
  const showVideo = filesByType.videos.length > 0 && (video || !filesByType.images.length);
  const files = showVideo ? filesByType.videos : filesByType.images;
  if (!files.length) return <p className="case-no-files">Chưa có ảnh hoặc video.</p>;

  return <div className="case-media">
    <div className="case-media-tools" role="group" aria-label="Loại bằng chứng">
      <button type="button" disabled={!filesByType.images.length} aria-pressed={!showVideo} onClick={()=>setVideo(false)}>
        <ImageIcon size={15}/>Ảnh ({filesByType.images.length})
      </button>
      <button type="button" disabled={!filesByType.videos.length} aria-pressed={showVideo} onClick={()=>setVideo(true)}>
        <Video size={15}/>{filesByType.videos.length === 1 && videoUrl ? 'Video mở hộp' : 'Video (' + filesByType.videos.length + ')'}
      </button>
    </div>
    <div className="case-media-grid">
      {files.map((url, i) => {
        const source = customer.has(url) ? (shop.has(url) ? 'Khách hàng và cửa hàng' : 'Khách hàng') : 'Cửa hàng';
        const label = (showVideo ? 'Video' : 'Ảnh') + ' bằng chứng ' + (i + 1) + ' · ' + source;
        return <EvidencePreview key={url} url={url} label={label} showVideo={showVideo}/>;
      })}
    </div>
  </div>;
}

function EvidencePreview({url, label, showVideo}: {url:string; label:string; showVideo:boolean}) {
  const [failed, setFailed] = useState(false);
  return <div className="case-media-preview" title={label}>
      {failed ?
        <a href={url} target="_blank" rel="noopener noreferrer">Mở tệp gốc <ExternalLink size={15}/></a>
        : showVideo ?
          <video src={url} aria-label={label} controls playsInline preload="metadata" onError={()=>setFailed(true)}/>
        : <a href={url} target="_blank" rel="noopener noreferrer" aria-label={'Xem lớn · '+label}>
            <img src={url} alt={label} onError={()=>setFailed(true)}/>
            <ExternalLink size={15}/>
          </a>}
  </div>;
}
