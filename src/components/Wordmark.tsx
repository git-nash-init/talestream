/** The TaleStream name, set in the poster face with its red full stop. */
export default function Wordmark({ className = "text-[1.75rem]" }: { className?: string }) {
  return (
    <span className={`font-display leading-none ${className}`}>
      TaleStream<span className="text-accent">.</span>
    </span>
  );
}
