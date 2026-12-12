import type { ReactNode } from 'react';
import { stageLabel, THESIS_STATUS_LABEL } from '../../lib/labels';
import type { ThesisStage } from '../../types';
import { StatusBadge, type StatusTone } from './StatusBadge';

type ThesisStatus = keyof typeof THESIS_STATUS_LABEL;

function stageTone(stage: ThesisStage): StatusTone {
  if (stage === 'COMPLETED') return 'success';
  if (stage === 'TITLE_APPROVED') return 'warning';
  return 'info';
}

/**
 * Badge tahap skripsi, ditambah badge status bila skripsi tidak lagi aktif.
 * Skripsi selesai cukup satu badge "Selesai" karena tahap dan statusnya sama.
 */
export function ThesisStageBadges({ stage, status, children }: { stage: ThesisStage; status: ThesisStatus; children?: ReactNode }) {
  const statusLabel = THESIS_STATUS_LABEL[status];
  const showStatus = status !== 'ACTIVE' && statusLabel !== stageLabel(stage);
  return (
    <div className="flex flex-col items-start gap-1">
      <StatusBadge label={stageLabel(stage)} tone={stageTone(stage)} />
      {showStatus && <StatusBadge label={statusLabel} tone={status === 'CANCELLED' ? 'danger' : 'success'} />}
      {children}
    </div>
  );
}
