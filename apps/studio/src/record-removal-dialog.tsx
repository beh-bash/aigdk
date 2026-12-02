import { useState } from 'react';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import type { RecordRemoval, RemovalResult } from '@aigdk/devkit/project';
import { Button } from './button.tsx';
import { studioPost } from './studio-api.ts';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';

export type RemovalRequest = { record: RecordRemoval; title: string };

export function RecordRemovalDialog({ gameId, request, close, removed }: {
  gameId: string; request: RemovalRequest; close: () => void; removed: (result: RemovalResult) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const { record, title } = request;
  const description = record.kind === 'asset' ? 'Remove this asset from the game registry. Its original files stay on disk. Check any references in custom game code.'
    : record.kind === 'scene' ? 'Remove the scene, its variants, and its hotspots. Studio checks for links from other game records. Check any references in custom game code.'
      : record.kind === 'route' ? (record.routeKind === 'entrance' ? 'Remove the entrance that defines this route.' : 'Remove this transition. The hotspot and its other actions stay in the scene.')
        : 'Remove this record from the game.';

  async function confirm() {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const response = await studioPost('remove-record', { gameId, ...record });
      removed(await response.json() as RemovalResult);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not delete the record.');
    } finally { setPending(false); }
  }

  return <AlertDialog.Root open onOpenChange={(open) => { if (!open && !pending) close(); }}>
    <AlertDialog.Portal>
      <AlertDialog.Backdrop className="studio-backdrop" />
      <AlertDialog.Popup className="studio-dialog">
        <header><AlertDialog.Title className="text-sm font-semibold">Delete {title}?</AlertDialog.Title></header>
        <div className="studio-dialog-body">
          <AlertDialog.Description className="text-sm text-muted-foreground">{description}</AlertDialog.Description>
          {error && <ErrorAlert className="mt-2">{error}</ErrorAlert>}
        </div>
        <footer className="studio-dialog-footer">
          <AlertDialog.Close render={<Button variant="ghost" disabled={pending} />}>Cancel</AlertDialog.Close>
          <Button variant="destructive" disabled={pending} onClick={() => void confirm()}>
            {pending && <Spinner />}{pending ? 'Deleting…' : 'Delete'}
          </Button>
        </footer>
      </AlertDialog.Popup>
    </AlertDialog.Portal>
  </AlertDialog.Root>;
}
