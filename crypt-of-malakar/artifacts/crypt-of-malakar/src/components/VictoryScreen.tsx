export function VictoryScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="absolute left-1/2 -translate-x-1/2 bottom-[10%] flex flex-col items-center gap-2">
      <button
        onClick={(event) => {
          event.stopPropagation();
          onRetry();
        }}
        className="font-pixel text-[10px] sm:text-xs px-5 py-2 rounded-sm bg-[color:var(--color-blood)] text-primary-foreground border-2 border-[color:var(--color-gold)] shadow-[0_4px_0_rgba(0,0,0,0.5)] active:translate-y-[2px] active:shadow-none"
      >
        RETRY
      </button>
    </div>
  );
}
