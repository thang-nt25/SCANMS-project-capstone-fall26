import { useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';

export function kolEmbedUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase();
    if (host === 'tiktok.com' || host === 'www.tiktok.com') {
      const id = /\/(?:video|player\/v1)\/(\d+)/.exec(url.pathname)?.[1];
      return id ? `https://www.tiktok.com/player/v1/${id}?autoplay=0&description=0&music_info=0` : null;
    }
    if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(host)) {
      const id = host === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v') || /\/(?:shorts|embed)\/([^/]+)/.exec(url.pathname)?.[1];
      return id && /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=0&rel=0` : null;
    }
  } catch { /* Invalid or unsupported social link uses the source action. */ }
  return null;
}

export function KolReviewPlayer({ url, poster, title }: {url:string;poster?:string;title:string}) {
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const embed = kolEmbedUrl(url);
  const social = /^https:\/\/([^/]+\.)?(tiktok\.com|youtube\.com|youtu\.be|facebook\.com|fb\.watch|instagram\.com)\//i.test(url);
  if (!social && !failed) return <video src={url} poster={poster} controls playsInline preload="metadata" aria-label={`Video đánh giá ${title}`} onError={()=>setFailed(true)}/>;
  if (embed && playing) return <iframe className="kol-video-embed" src={embed} title={`Video đánh giá ${title}`} allow="fullscreen; encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>;
  const content=<>{poster && <img src={poster} alt="" onError={event=>{event.currentTarget.style.display='none';}}/>}<span className="kol-video-play-symbol"><Play size={26}/></span><strong>{embed ? 'Phát video' : 'Xem video trên kênh CTV'}</strong><small>{embed ? 'Video từ kênh gốc của CTV' : <>Mở liên kết gốc <ExternalLink size={12}/></>}</small></>;
  return embed ? <button type="button" className="kol-video-poster" onClick={()=>setPlaying(true)}>{content}</button> : <a className="kol-video-poster" href={url} target="_blank" rel="noopener noreferrer">{content}</a>;
}
