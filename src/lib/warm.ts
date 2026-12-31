/**
 * Loads every lazily loaded picture inside `el` once the section is within a screen and a half of
 * the window. A held stage shows its pictures one after another in the same place, or carries them
 * in from the side, so left to themselves they would start loading only as each one appears.
 * Returns the clean-up for an effect.
 */
export function warm(el: HTMLElement): () => void {
  const go = () => el.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((img) => (img.loading = "eager"));
  if (typeof IntersectionObserver === "undefined") {
    go();
    return () => {};
  }
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      go();
      io.disconnect();
    },
    { rootMargin: "150% 0px" },
  );
  io.observe(el);
  return () => io.disconnect();
}
