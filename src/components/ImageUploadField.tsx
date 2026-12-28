import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2, Upload } from 'lucide-react';
import { uploadImageFile } from '../lib/apiClient';
import { ArchImage } from './ArchImage';

interface SingleImageUploadFieldProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  aspect?: 'square' | 'landscape';
  helperText?: string;
}

export function SingleImageUploadField({
  label,
  value,
  onChange,
  aspect = 'landscape',
  helperText = 'JPEG, PNG, WebP, or GIF · Max 5 MB',
}: SingleImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const uploaded = await uploadImageFile(file);
      onChange(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <span className="block text-xs text-[#9A968F]">{label}</span>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`flex flex-col gap-4 border p-4 transition-colors sm:flex-row sm:items-center ${
          dragging
            ? 'border-[#C9A96E] bg-[#181611]'
            : 'border-white/[0.12] bg-[#0F0F11]'
        }`}
      >
        <div
          className={`shrink-0 overflow-hidden border border-white/[0.1] bg-[#151517] ${
            aspect === 'square' ? 'h-20 w-20' : 'aspect-[4/3] w-32'
          }`}
        >
          {value ? (
            <ArchImage
              src={value}
              alt={label}
              fallbackTitle="Preview"
              className="h-full w-full"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[#9A968F]/60">
              <ImagePlus className="h-5 w-5" strokeWidth={1.5} />
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 bg-[#C9A96E] px-4 py-2 text-xs font-medium text-[#080808] transition-colors hover:bg-[#D8BA82] disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {uploading
                ? 'Uploading...'
                : value
                ? 'Replace Image'
                : 'Upload Image'}
            </button>

            {value && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 border border-white/15 px-3 py-2 text-xs text-[#9A968F] transition-colors hover:border-red-400/50 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            )}
          </div>

          <p className="text-[11px] text-[#9A968F]">{helperText}</p>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
        </div>
      </div>

      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Or paste an image URL (https://...)"
        aria-label={`${label} URL`}
        className="w-full border border-white/[0.1] bg-[#0B0B0D] px-3 py-2 text-xs text-[#F4F2EE] placeholder-[#9A968F]/70 focus:border-[#C9A96E] focus:outline-none"
      />

      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
}

interface MultiImageUploadFieldProps {
  label: string;
  values: string[];
  maxImages?: number;
  onChange: (nextUrls: string[]) => void;
}

export function MultiImageUploadField({
  label,
  values,
  maxImages = 6,
  onChange,
}: MultiImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remaining = maxImages - values.length;
    if (remaining <= 0) {
      setError(`Maximum of ${maxImages} gallery images reached.`);
      return;
    }

    const files = Array.from(fileList).slice(0, remaining);
    setError(null);
    setUploading(true);
    const added: string[] = [];
    const failures: string[] = [];

    for (const file of files) {
      try {
        const res = await uploadImageFile(file);
        added.push(res.url);
      } catch (err) {
        failures.push(
          `${file.name}: ${err instanceof Error ? err.message : 'failed'}`
        );
      }
    }

    if (added.length > 0) {
      onChange([...values, ...added].slice(0, maxImages));
    }
    if (failures.length > 0) {
      setError(failures[0]);
    }
    setUploading(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleRemove = (index: number) => {
    onChange(values.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-[#9A968F]">
          {label} ({values.length}/{maxImages})
        </span>
        {values.length < maxImages && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 border border-white/15 px-3 py-1.5 text-xs text-[#F4F2EE] transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E] disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            {uploading ? 'Uploading...' : 'Add Photos'}
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />

      {values.length === 0 ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="flex w-full items-center justify-center gap-2 border border-dashed border-white/[0.16] bg-[#0F0F11] px-4 py-6 text-xs text-[#9A968F] transition-colors hover:border-[#C9A96E] hover:text-[#F4F2EE]"
        >
          <ImagePlus className="h-4 w-4" strokeWidth={1.5} />
          Click to upload additional gallery images
        </button>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          {values.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="group relative aspect-[4/3] overflow-hidden border border-white/[0.1] bg-[#141416]"
            >
              <ArchImage
                src={url}
                alt={`Gallery ${idx + 1}`}
                fallbackTitle={`${idx + 1}`}
                className="h-full w-full"
              />
              <button
                type="button"
                aria-label={`Remove gallery image ${idx + 1}`}
                onClick={() => handleRemove(idx)}
                className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center bg-[#080808]/85 text-[#F4F2EE] transition-colors hover:text-red-300"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
