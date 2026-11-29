import { useEffect, useState } from 'react';

export async function contractPdf(response: Promise<Blob>): Promise<Blob> {
  const blob = await response;
  if (blob.type.split(';', 1)[0] !== 'application/pdf') {
    throw new Error('Expected a PDF response.');
  }
  return blob;
}

export function documentError(error: unknown): string {
  const request = error as { status?: number; response?: { status?: number } } | null;
  switch (request?.response?.status ?? request?.status) {
    case 401: return 'Your session has expired. Please sign in again.';
    case 403: return 'You do not have permission to view this document.';
    case 404: return 'The contract document was not found.';
    default: return 'Unable to load the contract document. Please try again.';
  }
}

export function saveDocument(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function useDocumentPreview(id: string | undefined, load: (id: string) => Promise<Blob>) {
  const [preview, setPreview] = useState<{ id: string; signal: AbortSignal; url?: string; error?: string } | null>(null);

  useEffect(() => {
    if (!id) return;
    const lifetime = new AbortController();
    const { signal } = lifetime;
    let url: string | undefined;

    void load(id).then((blob) => {
      if (signal.aborted) return;
      url = URL.createObjectURL(blob);
      setPreview({ id, signal, url });
    }).catch((error: unknown) => {
      if (!signal.aborted) setPreview({ id, signal, error: documentError(error) });
    });

    return () => {
      lifetime.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, load]);

  return id && preview?.id === id && !preview.signal.aborted ? preview : null;
}
