import { useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/FormField';
import { Sheet } from '../../components/ui/Sheet';
import { errorMessage, fieldErrors } from '../../lib/errors';
import { requestGuidanceSchedule } from '../../lib/guidanceApi';
import { nowWibInputValue } from './scheduleShared';

const TOPIC_MIN = 3;
const TOPIC_MAX = 200;
const LOCATION_MAX = 255;

function tomorrowWib(): string {
  return new Date(Date.now() + 31 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export interface ScheduleFormSheetProps {
  open: boolean;
  thesisId: string;
  supervisorName: string;
  onClose: () => void;
  onCreated: () => void;
}

/** Form ajukan sesi bimbingan (mahasiswa). Waktu dibaca sebagai WIB. */
export function ScheduleFormSheet({ open, thesisId, supervisorName, onClose, onCreated }: ScheduleFormSheetProps) {
  const [date, setDate] = useState(tomorrowWib);
  const [time, setTime] = useState('10:00');
  const [topic, setTopic] = useState('');
  const [location, setLocation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setDate(tomorrowWib());
      setTime('10:00');
      setTopic('');
      setLocation('');
      setError(null);
      setErrors({});
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedTopic = topic.trim();
    const local: Record<string, string> = {};
    if (!date) local.date = 'Pilih tanggal.';
    if (!time) local.time = 'Pilih waktu.';
    if (trimmedTopic.length < TOPIC_MIN) local.topic = `Topik minimal ${TOPIC_MIN} karakter.`;
    const scheduledAt = `${date}T${time}:00+07:00`;
    if (!local.date && !local.time && new Date(scheduledAt).getTime() <= Date.now()) {
      local.time = 'Waktu bimbingan harus di masa depan.';
    }
    if (Object.keys(local).length > 0) {
      setErrors(local);
      return;
    }
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await requestGuidanceSchedule(thesisId, {
        topic: trimmedTopic,
        scheduledAt,
        ...(location.trim() ? { locationOrLink: location.trim() } : {}),
      });
      onCreated();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err, 'Pengajuan jadwal gagal dikirim.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Ajukan Jadwal Bimbingan"
      description={`Permintaan dikirim ke ${supervisorName} untuk dikonfirmasi.`}
      busy={busy}
      dirty={Boolean(topic.trim() || location.trim())}
      onSubmit={submit}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy} className="mr-auto">
            Batal
          </Button>
          <Button type="submit" loading={busy}>
            {!busy && <Send size={16} aria-hidden="true" />} Kirim Permintaan
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Tanggal"
            type="date"
            required
            min={nowWibInputValue().slice(0, 10)}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            error={errors.date}
          />
          <Input
            label="Jam mulai (WIB)"
            type="time"
            required
            value={time}
            onChange={(event) => setTime(event.target.value)}
            error={errors.time ?? errors.scheduledAt}
          />
        </div>
        <Textarea
          label="Topik atau agenda"
          required
          rows={3}
          maxLength={TOPIC_MAX}
          hint={`${topic.trim().length}/${TOPIC_MAX}`}
          placeholder="Contoh: Pembahasan rancangan metode penelitian"
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
          error={errors.topic}
          data-autofocus
        />
        <Input
          label="Lokasi atau tautan"
          hint="Opsional"
          maxLength={LOCATION_MAX}
          placeholder="Ruang dosen atau URL pertemuan daring"
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          error={errors.locationOrLink}
        />
        <Alert tone="info">
          Setiap sesi berdurasi 60 menit. Sistem memeriksa bentrok dengan jadwal pembimbing yang sudah terkonfirmasi.
        </Alert>
      </div>
    </Sheet>
  );
}
