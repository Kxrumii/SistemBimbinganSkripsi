import { ClipboardList } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonClassName } from '../../lib/buttonStyles';

export interface GuidanceCardLinkProps {
  thesisId: string;
  size?: 'sm' | 'md';
  label?: string;
}

/** Tautan ke kartu bimbingan yang dapat dicetak (CLR-010). */
export function GuidanceCardLink({ thesisId, size = 'sm', label = 'Kartu Bimbingan' }: GuidanceCardLinkProps) {
  return (
    <Link to={`/app/progres/${thesisId}/kartu`} className={buttonClassName('outline', size)}>
      <ClipboardList size={size === 'sm' ? 14 : 16} /> {label}
    </Link>
  );
}
