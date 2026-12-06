import { useEffect, useState } from "react";

type ImageState = { src: string; image: HTMLImageElement | null; error: boolean };

/** Loads an image for canvas drawing; `image` is null until it has loaded. */
export function useHtmlImage(src: string): { image: HTMLImageElement | null; error: boolean } {
  const [state, setState] = useState<ImageState>({ src, image: null, error: false });

  useEffect(() => {
    const img = new window.Image();
    // Cloudinary uploads (Milestone 10) are cross-origin; posters are same-origin.
    img.crossOrigin = "anonymous";
    img.onload = () => setState({ src, image: img, error: false });
    img.onerror = () => setState({ src, image: null, error: true });
    img.src = src;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [src]);

  // Never hand out the previous poster while the next one loads.
  return state.src === src ? state : { image: null, error: false };
}
