import { useCallback, useState } from 'react';
import { ImageIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/utils/cnUtils';

interface PhotoProps {
  src: string;
  alt: string;
  className?: string;
}

export const Photo = (props: PhotoProps) => <PhotoFrame key={props.src} {...props} />;

const PhotoFrame = ({ src, alt, className }: PhotoProps) => {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  const imgRef = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0) setStatus('loaded');
  }, []);

  if (status === 'error') return null;
  const loaded = status === 'loaded';

  return (
    <div aria-busy={!loaded} className={cn('relative overflow-hidden', !loaded && 'aspect-[4/3]', className)}>
      {!loaded && (
        <Skeleton
          aria-hidden
          className="absolute inset-0 flex animate-none items-center justify-center overflow-hidden rounded-none bg-gray-200"
        >
          <ImageIcon className="h-10 w-10 text-gray-400" strokeWidth={1.5} />
          <span className="absolute inset-0 animate-wave-down bg-linear-to-b from-transparent via-white/60 to-transparent motion-reduce:hidden" />
        </Skeleton>
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading="lazy"
        onLoad={() => setStatus('loaded')}
        onError={() => setStatus('error')}
        className={cn(
          'w-full object-cover transition-none duration-300',
          loaded ? 'opacity-100' : 'absolute inset-0 h-full opacity-0',
        )}
      />
    </div>
  );
};
