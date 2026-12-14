import { AsciiSkeleton } from 'ascii-reveal';

export function AsciiLoading({ seed = 1, reduced = false }: { seed?: number; reduced?: boolean }) {
  return <div className="event-skeleton ascii-event-skeleton" aria-hidden="true">
    <AsciiSkeleton variant="dither" rows={8} height="100%" className="ascii-poster-skeleton" seed={seed} animate={!reduced}/>
    <div className="ascii-copy-skeleton">
      <AsciiSkeleton variant="scan" lines={2} widths={['88%', '62%']} seed={seed + 11} animate={!reduced}/>
      <AsciiSkeleton variant="dither" lines={3} widths={['76%', '90%', '48%']} seed={seed + 21} animate={!reduced}/>
    </div>
  </div>;
}
