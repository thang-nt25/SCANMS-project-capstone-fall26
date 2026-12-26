import { useState } from 'react';

export function NotificationAvatar({ data, large }: {
  data: { actorName: string; actorImageUrl?: string | null };
  large?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  const src = data.actorImageUrl;
  const words = data.actorName.trim().split(/\s+/);
  const initials = (words[0].charAt(0) + (words.length > 1 ? words[words.length - 1].charAt(0) : '')).toUpperCase();
  return (
    <span title={data.actorName} aria-hidden="true"
      className={`grid shrink-0 place-items-center overflow-hidden rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] text-xs font-semibold text-[#8A642C] ${large ? 'w-full aspect-square' : 'size-[29px]'}`}>
      {src && src !== failed && /^(https?:\/\/|\/(?!\/))/i.test(src) ? (
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover"
          onError={() => setFailed(src)}
          onLoad={({ currentTarget: img }) => { if (img.naturalWidth <= 2 || img.naturalHeight <= 2) setFailed(src); }} />
      ) : initials}
    </span>
  );
}
