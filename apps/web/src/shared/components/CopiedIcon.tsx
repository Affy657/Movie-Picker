import { useLayoutEffect, useRef } from 'react';
import { Check, type LucideIcon } from 'lucide-react';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { popElementIn } from '@/shared/utils/motion';

interface CopiedIconProps {
  copied: boolean;
  idle: LucideIcon;
  size?: number;
}

export default function CopiedIcon({
  copied,
  idle: Idle,
  size = ICON_SIZE.md,
}: Readonly<CopiedIconProps>) {
  const checkRef = useRef<SVGSVGElement>(null);
  const wasCopied = useRef(copied);

  useLayoutEffect(() => {
    if (copied && !wasCopied.current) popElementIn(checkRef.current);
    wasCopied.current = copied;
  }, [copied]);

  if (copied) return <Check ref={checkRef} size={size} aria-hidden />;
  return <Idle size={size} aria-hidden />;
}
