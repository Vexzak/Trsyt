/** Loopy and Nailong, cut out from the pictures in public/stickers. */
export function Couple({ className }: { className?: string }) {
  return (
    <div className={`relative flex items-end justify-center ${className ?? ''}`} aria-hidden="true">
      <img src="/stickers/loopy.png" alt="" className="-mr-[4%] w-[52%] -rotate-3" draggable={false} />
      <img src="/stickers/nailong.png" alt="" className="relative w-[52%] rotate-3" draggable={false} />
      <svg viewBox="0 0 24 24" className="floaty absolute -top-2 left-1/2 w-[15%] -translate-x-1/2">
        <path
          d="M12 21C5 16 2 12.500 2 8.500A5 5 0 0 1 12 6a5 5 0 0 1 10 2.500c0 4-3 7.500-10 12.500z"
          fill="#FF5C97"
          stroke="#fff"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}
