import { Camera } from 'lucide-react';
import { useRef, type ReactNode } from 'react';

import { Button } from '@/components/ui';

interface CameraImageButtonProps {
  children: ReactNode;
  disabled?: boolean;
  size?: 'default' | 'sm';
  onSelect: (files: FileList | null) => void;
}

/** Keep native camera capture separate from the normal gallery picker. */
export function CameraImageButton({
  children,
  disabled = false,
  size = 'default',
  onSelect,
}: CameraImageButtonProps): React.JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        disabled={disabled}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const input = event.currentTarget;
          if (!disabled && input.files?.length) {
            onSelect(input.files);
          }
          input.value = '';
        }}
      />
      <Button
        type="button"
        variant="outline"
        size={size}
        disabled={disabled}
        onClick={() => {
          if (!disabled) inputRef.current?.click();
        }}
      >
        <Camera className="h-4 w-4" aria-hidden="true" />
        {children}
      </Button>
    </>
  );
}
